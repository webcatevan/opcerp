"""CRUD for product purchase sources (nested under items)."""
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.api.v1.deps import get_current_staff_user
from app.db.session import get_db
from app.logging_config import get_logger
from app.models.product import Product
from app.models.product_source import ProductSource
from app.models.user import User
from app.models.vendor import Vendor
from app.schemas.product_source import (
    ProductSourceCreate,
    ProductSourceResponse,
    ProductSourceUpdate,
)

logger = get_logger(__name__)

router = APIRouter(dependencies=[Depends(get_current_staff_user)])


def _get_product(db: Session, item_id: int) -> Product:
    product = db.query(Product).filter(Product.id == item_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Item not found")
    return product


def _get_source(db: Session, item_id: int, source_id: int) -> ProductSource:
    row = (
        db.query(ProductSource)
        .options(joinedload(ProductSource.vendor))
        .filter(ProductSource.id == source_id, ProductSource.product_id == item_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Source not found")
    return row


def _validate_vendor(db: Session, vendor_id: int | None) -> None:
    if vendor_id is None:
        return
    exists = db.query(Vendor.id).filter(Vendor.id == vendor_id).first()
    if not exists:
        raise HTTPException(status_code=400, detail="Vendor not found")


def _clear_other_preferred(db: Session, product_id: int, keep_id: int | None = None) -> None:
    q = db.query(ProductSource).filter(
        ProductSource.product_id == product_id,
        ProductSource.is_preferred.is_(True),
    )
    if keep_id is not None:
        q = q.filter(ProductSource.id != keep_id)
    for row in q.all():
        row.is_preferred = False


def _sync_preferred_vendor(db: Session, product: Product) -> None:
    """Keep Product.preferred_vendor_id aligned with the preferred source, when linked."""
    preferred = (
        db.query(ProductSource)
        .filter(
            ProductSource.product_id == product.id,
            ProductSource.is_preferred.is_(True),
            ProductSource.is_active.is_(True),
        )
        .order_by(ProductSource.display_order, ProductSource.id)
        .first()
    )
    # Only overwrite when the preferred listing is tied to a formal vendor.
    if preferred and preferred.vendor_id is not None:
        product.preferred_vendor_id = preferred.vendor_id


def _to_response(row: ProductSource) -> ProductSourceResponse:
    return ProductSourceResponse(
        id=row.id,
        product_id=row.product_id,
        vendor_id=row.vendor_id,
        vendor_name=row.vendor.name if row.vendor else None,
        channel=row.channel,
        shop_name=row.shop_name,
        product_title=row.product_title,
        product_url=row.product_url,
        shop_url=row.shop_url,
        vendor_sku=row.vendor_sku,
        unit_cost=row.unit_cost,
        currency_code=row.currency_code or "CNY",
        min_order_qty=row.min_order_qty,
        lead_time_days=row.lead_time_days,
        is_preferred=bool(row.is_preferred),
        is_active=bool(row.is_active),
        display_order=row.display_order or 100,
        notes=row.notes,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


@router.get("/{item_id}/sources", response_model=List[ProductSourceResponse])
def list_sources(item_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_staff_user)):
    _get_product(db, item_id)
    rows = (
        db.query(ProductSource)
        .options(joinedload(ProductSource.vendor))
        .filter(ProductSource.product_id == item_id)
        .order_by(ProductSource.display_order, ProductSource.id)
        .all()
    )
    return [_to_response(r) for r in rows]


@router.post("/{item_id}/sources", response_model=ProductSourceResponse, status_code=201)
def create_source(
    item_id: int,
    body: ProductSourceCreate,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_staff_user),
):
    product = _get_product(db, item_id)
    _validate_vendor(db, body.vendor_id)

    if body.is_preferred:
        _clear_other_preferred(db, item_id)

    row = ProductSource(
        product_id=item_id,
        vendor_id=body.vendor_id,
        channel=body.channel,
        shop_name=body.shop_name,
        product_title=body.product_title,
        product_url=body.product_url,
        shop_url=body.shop_url,
        vendor_sku=body.vendor_sku,
        unit_cost=body.unit_cost,
        currency_code=body.currency_code or "CNY",
        min_order_qty=body.min_order_qty,
        lead_time_days=body.lead_time_days,
        is_preferred=body.is_preferred,
        is_active=body.is_active,
        display_order=body.display_order,
        notes=body.notes,
    )
    db.add(row)
    db.flush()
    if body.is_preferred:
        _sync_preferred_vendor(db, product)
    db.commit()
    db.refresh(row)
    row = _get_source(db, item_id, row.id)
    logger.info("Created product source %s for item %s", row.id, item_id)
    return _to_response(row)


@router.patch("/{item_id}/sources/{source_id}", response_model=ProductSourceResponse)
def update_source(
    item_id: int,
    source_id: int,
    body: ProductSourceUpdate,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_staff_user),
):
    product = _get_product(db, item_id)
    row = _get_source(db, item_id, source_id)
    data = body.model_dump(exclude_unset=True)
    if "vendor_id" in data:
        _validate_vendor(db, data["vendor_id"])

    becoming_preferred = data.get("is_preferred") is True
    if becoming_preferred:
        _clear_other_preferred(db, item_id, keep_id=source_id)

    for key, value in data.items():
        setattr(row, key, value)
    row.updated_at = datetime.now(timezone.utc)

    if becoming_preferred or ("vendor_id" in data and row.is_preferred):
        _sync_preferred_vendor(db, product)

    db.commit()
    row = _get_source(db, item_id, source_id)
    return _to_response(row)


@router.delete("/{item_id}/sources/{source_id}", status_code=204)
def delete_source(
    item_id: int,
    source_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_staff_user),
):
    product = _get_product(db, item_id)
    row = _get_source(db, item_id, source_id)
    was_preferred = bool(row.is_preferred)
    db.delete(row)
    db.flush()
    if was_preferred:
        # Prefer another active source if any remains
        nxt = (
            db.query(ProductSource)
            .filter(ProductSource.product_id == item_id, ProductSource.is_active.is_(True))
            .order_by(ProductSource.display_order, ProductSource.id)
            .first()
        )
        if nxt:
            nxt.is_preferred = True
        _sync_preferred_vendor(db, product)
    db.commit()
    return None
