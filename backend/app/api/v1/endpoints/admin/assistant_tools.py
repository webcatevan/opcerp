"""Admin CRUD for Smart Apps API tool catalog (系统参数)."""
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_admin_user
from app.db.session import get_db
from app.models.assistant_api_tool import AssistantApiTool
from app.models.user import User
from app.services.assistant.handlers import ALLOWED_HANDLER_KEYS
from app.services.assistant.router_service import list_handler_keys

router = APIRouter(
    prefix="/assistant-tools",
    tags=["Admin - Assistant Tools"],
    dependencies=[Depends(get_current_admin_user)],
)


class AssistantToolOut(BaseModel):
    id: int
    tool_id: str
    name: str
    description: str
    handler_key: str
    http_method: str
    api_path: str
    args_schema: dict[str, Any] = Field(default_factory=dict)
    keywords: list[Any] = Field(default_factory=list)
    example_utterances: list[Any] = Field(default_factory=list)
    risk_level: str
    enabled: bool
    sort_order: int

    model_config = ConfigDict(from_attributes=True)


class AssistantToolCreate(BaseModel):
    tool_id: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=120)
    description: str = ""
    handler_key: str = Field(..., min_length=1, max_length=64)
    http_method: str = "GET"
    api_path: str = ""
    args_schema: dict[str, Any] = Field(default_factory=dict)
    keywords: list[str] = Field(default_factory=list)
    example_utterances: list[str] = Field(default_factory=list)
    risk_level: str = "read"
    enabled: bool = True
    sort_order: int = 100


class AssistantToolUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    handler_key: Optional[str] = None
    http_method: Optional[str] = None
    api_path: Optional[str] = None
    args_schema: Optional[dict[str, Any]] = None
    keywords: Optional[list[str]] = None
    example_utterances: Optional[list[str]] = None
    risk_level: Optional[str] = None
    enabled: Optional[bool] = None
    sort_order: Optional[int] = None


def _validate_handler(key: str) -> None:
    if key not in ALLOWED_HANDLER_KEYS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"handler_key must be one of: {', '.join(sorted(ALLOWED_HANDLER_KEYS))}",
        )


@router.get("/handlers")
def list_handlers(current_user: User = Depends(get_current_admin_user)):
    return {"handlers": list_handler_keys()}


@router.get("", response_model=list[AssistantToolOut])
def list_tools(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
):
    rows = (
        db.query(AssistantApiTool)
        .order_by(AssistantApiTool.sort_order.asc(), AssistantApiTool.id.asc())
        .all()
    )
    return rows


@router.post("", response_model=AssistantToolOut, status_code=status.HTTP_201_CREATED)
def create_tool(
    body: AssistantToolCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
):
    _validate_handler(body.handler_key)
    if body.risk_level not in ("read", "confirm_write"):
        raise HTTPException(status_code=400, detail="risk_level must be read|confirm_write")
    exists = (
        db.query(AssistantApiTool)
        .filter(AssistantApiTool.tool_id == body.tool_id.strip())
        .first()
    )
    if exists:
        raise HTTPException(status_code=400, detail="tool_id already exists")
    row = AssistantApiTool(
        tool_id=body.tool_id.strip(),
        name=body.name.strip(),
        description=body.description or "",
        handler_key=body.handler_key.strip(),
        http_method=(body.http_method or "GET").upper(),
        api_path=body.api_path or "",
        args_schema=body.args_schema or {},
        keywords=body.keywords or [],
        example_utterances=body.example_utterances or [],
        risk_level=body.risk_level,
        enabled=body.enabled,
        sort_order=body.sort_order,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{tool_id}", response_model=AssistantToolOut)
def update_tool(
    tool_id: str,
    body: AssistantToolUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
):
    row = (
        db.query(AssistantApiTool)
        .filter(AssistantApiTool.tool_id == tool_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Tool not found")
    data = body.model_dump(exclude_unset=True)
    if "handler_key" in data and data["handler_key"] is not None:
        _validate_handler(data["handler_key"])
    if "risk_level" in data and data["risk_level"] not in (None, "read", "confirm_write"):
        raise HTTPException(status_code=400, detail="risk_level must be read|confirm_write")
    for k, v in data.items():
        setattr(row, k, v)
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{tool_id}")
def delete_tool(
    tool_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
):
    row = (
        db.query(AssistantApiTool)
        .filter(AssistantApiTool.tool_id == tool_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Tool not found")
    db.delete(row)
    db.commit()
    return {"ok": True}
