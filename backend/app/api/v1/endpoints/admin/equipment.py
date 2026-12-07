"""Admin CRUD for the equipment ledger (设备台账)."""
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_admin_user
from app.db.session import get_db
from app.logging_config import get_logger
from app.models.equipment import Equipment
from app.models.user import User

logger = get_logger(__name__)

router = APIRouter(
    prefix="/equipment",
    tags=["Admin - Equipment"],
    dependencies=[Depends(get_current_admin_user)],
)

CATEGORIES = {
    "printer",
    "soldering",
    "metering",
    "hand_tool",
    "esd",
    "storage",
    "lighting",
    "other",
}
PRIORITIES = {"required", "recommended", "optional"}
STATUSES = {"in_service", "spare", "maintenance", "retired"}


class EquipmentOut(BaseModel):
    id: int
    code: str
    name: str
    category: str
    spec: str | None = None
    quantity: int
    unit_cost: float | None = None
    priority: str
    purchase_channel: str | None = None
    location: str | None = None
    serial_number: str | None = None
    status: str
    purchase_date: date | None = None
    notes: str | None = None
    active: bool
    display_order: int

    model_config = ConfigDict(from_attributes=True)


class EquipmentCreate(BaseModel):
    code: str = Field(..., min_length=1, max_length=50)
    name: str = Field(..., min_length=1, max_length=255)
    category: str = "other"
    spec: str | None = None
    quantity: int = 1
    unit_cost: float | None = None
    priority: str = "optional"
    purchase_channel: str | None = None
    location: str | None = None
    serial_number: str | None = None
    status: str = "in_service"
    purchase_date: date | None = None
    notes: str | None = None
    active: bool = True
    display_order: int = 100


class EquipmentUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    category: str = "other"
    spec: str | None = None
    quantity: int = 1
    unit_cost: float | None = None
    priority: str = "optional"
    purchase_channel: str | None = None
    location: str | None = None
    serial_number: str | None = None
    status: str = "in_service"
    purchase_date: date | None = None
    notes: str | None = None
    active: bool = True
    display_order: int = 100


def _normalize_code(code: str) -> str:
    return code.strip().upper().replace(" ", "-")


def _validate_enums(category: str, priority: str, status_value: str) -> None:
    if category not in CATEGORIES:
        raise HTTPException(status_code=400, detail=f"无效分类：{category}")
    if priority not in PRIORITIES:
        raise HTTPException(status_code=400, detail=f"无效优先级：{priority}")
    if status_value not in STATUSES:
        raise HTTPException(status_code=400, detail=f"无效状态：{status_value}")


def _parse_cost(value: float | None) -> Decimal | None:
    if value is None:
        return None
    try:
        cost = Decimal(str(value))
    except (InvalidOperation, ValueError) as exc:
        raise HTTPException(status_code=400, detail="参考单价格式无效") from exc
    if cost < 0:
        raise HTTPException(status_code=400, detail="参考单价不能为负数")
    return cost


def _to_out(row: Equipment) -> EquipmentOut:
    return EquipmentOut(
        id=row.id,
        code=row.code,
        name=row.name,
        category=row.category,
        spec=row.spec,
        quantity=row.quantity or 1,
        unit_cost=float(row.unit_cost) if row.unit_cost is not None else None,
        priority=row.priority,
        purchase_channel=row.purchase_channel,
        location=row.location,
        serial_number=row.serial_number,
        status=row.status,
        purchase_date=row.purchase_date,
        notes=row.notes,
        active=bool(row.active),
        display_order=row.display_order or 0,
    )


@router.get("", response_model=list[EquipmentOut])
def list_equipment(
    active_only: bool = Query(False),
    category: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
) -> list[EquipmentOut]:
    q = db.query(Equipment)
    if active_only:
        q = q.filter(Equipment.active.is_(True))
    if category:
        q = q.filter(Equipment.category == category)
    if status_filter:
        q = q.filter(Equipment.status == status_filter)
    rows = q.order_by(Equipment.display_order, Equipment.code).all()
    return [_to_out(row) for row in rows]


@router.post("", response_model=EquipmentOut, status_code=status.HTTP_201_CREATED)
def create_equipment(
    body: EquipmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
) -> EquipmentOut:
    code = _normalize_code(body.code)
    if not code.replace("-", "").replace("_", "").isalnum():
        raise HTTPException(status_code=400, detail="编码只能包含字母、数字、下划线和连字符")
    _validate_enums(body.category, body.priority, body.status)
    if body.quantity < 1:
        raise HTTPException(status_code=400, detail="数量至少为 1")
    if db.query(Equipment).filter(Equipment.code == code).first():
        raise HTTPException(status_code=400, detail=f"编码 {code} 已存在")

    now = datetime.now(timezone.utc)
    row = Equipment(
        code=code,
        name=body.name.strip(),
        category=body.category,
        spec=(body.spec or "").strip() or None,
        quantity=body.quantity,
        unit_cost=_parse_cost(body.unit_cost),
        priority=body.priority,
        purchase_channel=(body.purchase_channel or "").strip() or None,
        location=(body.location or "").strip() or None,
        serial_number=(body.serial_number or "").strip() or None,
        status=body.status,
        purchase_date=body.purchase_date,
        notes=(body.notes or "").strip() or None,
        active=body.active,
        display_order=body.display_order,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    logger.info("Created equipment %s", row.code)
    return _to_out(row)


@router.put("/{code}", response_model=EquipmentOut)
def update_equipment(
    code: str,
    body: EquipmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
) -> EquipmentOut:
    row = db.query(Equipment).filter(Equipment.code == code).first()
    if not row:
        raise HTTPException(status_code=404, detail=f"设备不存在：{code}")
    _validate_enums(body.category, body.priority, body.status)
    if body.quantity < 1:
        raise HTTPException(status_code=400, detail="数量至少为 1")

    row.name = body.name.strip()
    row.category = body.category
    row.spec = (body.spec or "").strip() or None
    row.quantity = body.quantity
    row.unit_cost = _parse_cost(body.unit_cost)
    row.priority = body.priority
    row.purchase_channel = (body.purchase_channel or "").strip() or None
    row.location = (body.location or "").strip() or None
    row.serial_number = (body.serial_number or "").strip() or None
    row.status = body.status
    row.purchase_date = body.purchase_date
    row.notes = (body.notes or "").strip() or None
    row.active = body.active
    row.display_order = body.display_order
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    logger.info("Updated equipment %s", row.code)
    return _to_out(row)
