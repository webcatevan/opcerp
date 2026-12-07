"""Admin maintenance for material types (PLA, PETG, and the rest of the dropdown)."""
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_admin_user
from app.db.session import get_db
from app.logging_config import get_logger
from app.models.material import MaterialType
from app.models.user import User

logger = get_logger(__name__)

router = APIRouter(
    prefix="/material-types",
    tags=["Admin - Material Types"],
    dependencies=[Depends(get_current_admin_user)],
)


class MaterialTypeAdmin(BaseModel):
    id: int
    code: str
    name: str
    base_material: str
    description: str | None = None
    density: float
    base_price_per_kg: float
    filament_diameter: float
    requires_enclosure: bool
    is_customer_visible: bool
    display_order: int
    active: bool

    model_config = ConfigDict(from_attributes=True)


class MaterialTypeCreate(BaseModel):
    code: str = Field(..., min_length=1, max_length=50)
    name: str = Field(..., min_length=1, max_length=100)
    base_material: str = Field(..., min_length=1, max_length=20)
    description: str | None = None
    density: float = 1.24
    base_price_per_kg: float = 0
    filament_diameter: float = 1.75
    requires_enclosure: bool = False
    is_customer_visible: bool = True
    display_order: int = 100
    active: bool = True


class MaterialTypeUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    base_material: str = Field(..., min_length=1, max_length=20)
    description: str | None = None
    density: float = 1.24
    base_price_per_kg: float = 0
    filament_diameter: float = 1.75
    requires_enclosure: bool = False
    is_customer_visible: bool = True
    display_order: int = 100
    active: bool = True


def _normalize_code(code: str) -> str:
    return code.strip().upper().replace(" ", "_").replace("-", "_")


def _check_numbers(density: float, price: float, diameter: float) -> None:
    if density <= 0:
        raise HTTPException(status_code=400, detail="密度必须大于 0")
    if price < 0:
        raise HTTPException(status_code=400, detail="每千克价格不能为负数")
    if diameter not in (1.75, 2.85):
        raise HTTPException(status_code=400, detail="线径只能是 1.75 或 2.85")


def _to_response(row: MaterialType) -> MaterialTypeAdmin:
    return MaterialTypeAdmin(
        id=row.id,
        code=row.code,
        name=row.name,
        base_material=row.base_material,
        description=row.description,
        density=float(row.density),
        base_price_per_kg=float(row.base_price_per_kg),
        filament_diameter=float(row.filament_diameter),
        requires_enclosure=bool(row.requires_enclosure),
        is_customer_visible=bool(row.is_customer_visible),
        display_order=row.display_order or 0,
        active=bool(row.active),
    )


@router.get("", response_model=list[MaterialTypeAdmin])
def list_material_types(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
) -> list[MaterialTypeAdmin]:
    """List every material type, including inactive ones."""
    rows = (
        db.query(MaterialType)
        .order_by(MaterialType.display_order, MaterialType.code)
        .all()
    )
    return [_to_response(row) for row in rows]


@router.post("", response_model=MaterialTypeAdmin, status_code=status.HTTP_201_CREATED)
def create_material_type(
    body: MaterialTypeCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
) -> MaterialTypeAdmin:
    code = _normalize_code(body.code)
    if not code.replace("_", "").isalnum():
        raise HTTPException(status_code=400, detail="编码只能包含字母、数字和下划线")
    _check_numbers(body.density, body.base_price_per_kg, body.filament_diameter)
    if db.query(MaterialType).filter(MaterialType.code == code).first():
        raise HTTPException(status_code=400, detail=f"编码 {code} 已存在")

    now = datetime.now(timezone.utc)
    row = MaterialType(
        code=code,
        name=body.name.strip(),
        base_material=body.base_material.strip().upper(),
        process_type="FDM",
        description=(body.description or "").strip() or None,
        density=Decimal(str(body.density)),
        base_price_per_kg=Decimal(str(body.base_price_per_kg)),
        filament_diameter=Decimal(str(body.filament_diameter)),
        requires_enclosure=body.requires_enclosure,
        is_customer_visible=body.is_customer_visible,
        display_order=body.display_order,
        active=body.active,
        price_multiplier=Decimal("1.0"),
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    logger.info("Created material type %s", row.code)
    return _to_response(row)


@router.put("/{code}", response_model=MaterialTypeAdmin)
def update_material_type(
    code: str,
    body: MaterialTypeUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
) -> MaterialTypeAdmin:
    row = db.query(MaterialType).filter(MaterialType.code == code).first()
    if not row:
        raise HTTPException(status_code=404, detail=f"物料类型不存在：{code}")
    _check_numbers(body.density, body.base_price_per_kg, body.filament_diameter)

    row.name = body.name.strip()
    row.base_material = body.base_material.strip().upper()
    row.description = (body.description or "").strip() or None
    row.density = Decimal(str(body.density))
    row.base_price_per_kg = Decimal(str(body.base_price_per_kg))
    row.filament_diameter = Decimal(str(body.filament_diameter))
    row.requires_enclosure = body.requires_enclosure
    row.is_customer_visible = body.is_customer_visible
    row.display_order = body.display_order
    row.active = body.active
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    logger.info("Updated material type %s", row.code)
    return _to_response(row)
