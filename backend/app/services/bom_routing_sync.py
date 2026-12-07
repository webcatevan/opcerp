"""
One-way sync: routing -> BOM lines.

A BOM with ``routing_id`` set is *derived* from that routing. Its lines are
regenerated from the operation materials of the routing's active operations,
so they must not be edited directly (edit the routing instead). A BOM with
``routing_id`` NULL is independent and its lines are edited by hand.

Routing writes call ``sync_boms_for_routing`` inside their own transaction, so
a routing change and the BOM regeneration commit (or roll back) together.

If the routing cannot be expressed as BOM lines (e.g. the same component has
two different units), the BOM keeps its previous lines and ``routing_sync_error``
explains why. The routing save itself is never blocked by BOM problems.
"""
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.logging_config import get_logger
from app.models.bom import BOM, BOMLine
from app.models.manufacturing import Routing, RoutingOperation, RoutingOperationMaterial

logger = get_logger(__name__)

_QTY_QUANT = Decimal("0.0001")  # BOMLine.quantity is Numeric(18, 4)


class RoutingSyncError(Exception):
    """The routing cannot be turned into BOM lines. Message is user-facing."""


# ---------------------------------------------------------------------------
# Routing -> desired BOM lines
# ---------------------------------------------------------------------------


def _build_desired_lines(db: Session, routing: Routing) -> list[dict]:
    """Aggregate active routing materials by component into BOM line specs."""
    if not routing.is_active:
        raise RoutingSyncError("关联的工艺路线已停用，无法同步物料清单")

    rows = (
        db.query(RoutingOperationMaterial)
        .join(
            RoutingOperation,
            RoutingOperationMaterial.routing_operation_id == RoutingOperation.id,
        )
        .options(joinedload(RoutingOperationMaterial.component))
        .filter(
            RoutingOperation.routing_id == routing.id,
            RoutingOperation.is_active.is_(True),
        )
        .order_by(RoutingOperation.sequence, RoutingOperation.id, RoutingOperationMaterial.id)
        .all()
    )

    merged: dict[int, dict] = {}
    for mat in rows:
        label = mat.component.sku if mat.component else f"#{mat.component_id}"
        quantity_per = mat.quantity_per or "unit"
        if quantity_per != "unit":
            raise RoutingSyncError(
                f"物料 {label} 的用量基准为 {quantity_per}（按批/按订单），"
                "物料清单只能同步按单件用量的物料"
            )

        unit = (mat.unit or "EA").upper()
        scrap = Decimal(mat.scrap_factor or 0)
        cost_only = bool(mat.is_cost_only)
        qty = Decimal(mat.quantity or 0)

        entry = merged.get(mat.component_id)
        if entry is None:
            merged[mat.component_id] = {
                "component_id": mat.component_id,
                "label": label,
                "quantity": qty,
                "unit": unit,
                "scrap_factor": scrap,
                "is_cost_only": cost_only,
            }
            continue

        if entry["unit"] != unit:
            raise RoutingSyncError(
                f"物料 {label} 在不同工序上的单位不一致（{entry['unit']} / {unit}），请统一后再同步"
            )
        if entry["scrap_factor"] != scrap:
            raise RoutingSyncError(f"物料 {label} 在不同工序上的损耗率不一致，请统一后再同步")
        if entry["is_cost_only"] != cost_only:
            raise RoutingSyncError(f"物料 {label} 在不同工序上的「仅计成本」设置不一致，请统一后再同步")
        entry["quantity"] += qty

    desired = []
    for entry in merged.values():
        entry["quantity"] = entry["quantity"].quantize(_QTY_QUANT, rounding=ROUND_HALF_UP)
        if entry["quantity"] <= 0:
            continue
        desired.append(entry)
    return desired


def _apply_desired_lines(db: Session, bom: BOM, desired: list[dict]) -> None:
    """Make bom_lines match ``desired``, keeping existing line rows where possible."""
    existing = {
        line.component_id: line
        for line in db.query(BOMLine).filter(BOMLine.bom_id == bom.id).all()
    }
    wanted_ids = {spec["component_id"] for spec in desired}

    for component_id, line in existing.items():
        if component_id not in wanted_ids:
            db.delete(line)

    for seq, spec in enumerate(desired, start=1):
        line = existing.get(spec["component_id"])
        if line is None:
            db.add(
                BOMLine(
                    bom_id=bom.id,
                    component_id=spec["component_id"],
                    sequence=seq,
                    quantity=spec["quantity"],
                    unit=spec["unit"],
                    consume_stage="production",
                    is_cost_only=spec["is_cost_only"],
                    scrap_factor=spec["scrap_factor"],
                )
            )
        else:
            line.sequence = seq
            line.quantity = spec["quantity"]
            line.unit = spec["unit"]
            line.scrap_factor = spec["scrap_factor"]
            line.is_cost_only = spec["is_cost_only"]
    db.flush()


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def sync_bom_from_routing(db: Session, bom: BOM) -> None:
    """Regenerate ``bom``'s lines from its linked routing (no-op if unlinked).

    Does not commit. On RoutingSyncError the lines are left untouched and the
    reason is stored in ``routing_sync_error``.
    """
    # Local import: bom_management_service imports this module at top level.
    from app.services.bom_management_service import recalculate_bom_cost

    if bom.routing_id is None:
        bom.routing_sync_error = None
        bom.routing_synced_at = None
        db.flush()
        return

    routing = db.query(Routing).filter(Routing.id == bom.routing_id).first()
    try:
        if routing is None:
            raise RoutingSyncError("关联的工艺路线不存在，无法同步物料清单")
        desired = _build_desired_lines(db, routing)
    except RoutingSyncError as exc:
        bom.routing_sync_error = str(exc)
        db.flush()
        logger.warning(
            "BOM routing sync failed",
            extra={"bom_id": bom.id, "routing_id": bom.routing_id, "reason": str(exc)},
        )
        return

    _apply_desired_lines(db, bom, desired)
    db.expire(bom, ["lines"])
    bom.total_cost = recalculate_bom_cost(bom, db)
    bom.routing_sync_error = None
    bom.routing_synced_at = datetime.now(timezone.utc)
    db.flush()


def sync_boms_for_routing(db: Session, routing_id: int) -> None:
    """Re-sync every BOM linked to ``routing_id``. Call before the routing commit.

    Flushes first so the queries below see the routing write in progress.
    """
    db.flush()
    boms = db.query(BOM).filter(BOM.routing_id == routing_id).all()
    for bom in boms:
        sync_bom_from_routing(db, bom)


def validate_routing_link(db: Session, product_id: int, routing_id: int) -> None:
    """Ensure a BOM may be linked to this routing. Raises HTTPException."""
    routing = db.query(Routing).filter(Routing.id == routing_id).first()
    if routing is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="工艺路线不存在")
    if routing.is_template or routing.product_id != product_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="只能同步本产品的工艺路线",
        )
    if not routing.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="工艺路线已停用，无法同步",
        )


def assert_bom_lines_editable(bom: BOM) -> None:
    """Block manual edits to lines of a BOM that is synced from a routing."""
    if bom.routing_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="该物料清单已同步工艺路线，物料由工艺路线生成，请在工艺路线中修改；如需手动编辑，请先取消同步",
        )
