"""Purchasing: marketplace (Taobao) paste → PO one-click import."""
from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_staff_user
from app.db.session import get_db
from app.models.user import User
from app.services import marketplace_po_import_service as svc

router = APIRouter(
    prefix="/purchase-orders/marketplace-import",
    tags=["purchasing"],
)


class PreviewRequest(BaseModel):
    text: str = Field(..., min_length=10, max_length=20000)


class CommitOverrides(BaseModel):
    shop_name: Optional[str] = None
    product_title: Optional[str] = None
    spec: Optional[str] = None
    quantity: Optional[float] = None
    unit_price: Optional[float] = None
    shipping_cost: Optional[float] = None
    order_number: Optional[str] = None
    channel: Optional[str] = None
    order_date: Optional[str] = None
    expected_date: Optional[str] = None


class CommitRequest(BaseModel):
    text: str = Field(..., min_length=10, max_length=20000)
    overrides: Optional[CommitOverrides] = None
    vendor_id: Optional[int] = None
    product_id: Optional[int] = None
    create_vendor: bool = True
    create_product: bool = True
    receive_now: bool = False


class VisionPreviewRequest(BaseModel):
    image_base64: str = Field(..., min_length=32, max_length=12_000_000)
    mime_type: str = Field("image/png", max_length=64)


@router.post("/preview")
def preview_marketplace_import(
    body: PreviewRequest,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_staff_user),
) -> dict[str, Any]:
    """Parse pasted order text and suggest vendor/product matches."""
    return svc.preview_marketplace_import(db, body.text)


@router.post("/vision-preview")
def vision_preview_marketplace_import(
    body: VisionPreviewRequest,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_staff_user),
) -> dict[str, Any]:
    """Screenshot → company vision LLM → same preview shape as /preview."""
    from app.services import marketplace_vision_service as vision

    fields = vision.extract_order_fields_from_image(
        db,
        image_base64=body.image_base64,
        mime_type=body.mime_type,
    )
    return svc.preview_marketplace_import_from_fields(db, fields, source="vision")


@router.post("/commit")
def commit_marketplace_import(
    body: CommitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_staff_user),
) -> dict[str, Any]:
    """Create vendor/item if needed, PO (ordered), optionally receive to inventory."""
    return svc.commit_marketplace_import(
        db,
        text=body.text,
        overrides=body.overrides.model_dump(exclude_none=True) if body.overrides else None,
        receive_now=body.receive_now,
        create_vendor=body.create_vendor,
        create_product=body.create_product,
        vendor_id=body.vendor_id,
        product_id=body.product_id,
        user_id=current_user.id,
        user_email=current_user.email or str(current_user.id),
    )
