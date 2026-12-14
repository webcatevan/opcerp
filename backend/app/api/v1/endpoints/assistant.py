"""Smart Apps assistant: resolve intent + execute whitelisted tools."""
from typing import Any, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_staff_user
from app.db.session import get_db
from app.models.user import User
from app.services.assistant.router_service import execute_tool, resolve_intent

router = APIRouter(
    prefix="/assistant",
    tags=["assistant"],
    dependencies=[Depends(get_current_staff_user)],
)


class ResolveRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    locale: Optional[str] = None


class ResolveResponse(BaseModel):
    tool: str
    handler_key: Optional[str] = None
    args: dict[str, Any] = Field(default_factory=dict)
    confidence: float = 0
    source: str = "none"
    reply_hint: str = ""
    risk_level: Optional[str] = None
    ai_configured: bool = False


class ExecuteRequest(BaseModel):
    tool: str = Field(..., min_length=1, max_length=64)
    args: dict[str, Any] = Field(default_factory=dict)
    confirmed: bool = False


class ExecuteResponse(BaseModel):
    ok: bool
    error: Optional[str] = None
    data: Optional[Any] = None


class RunRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    locale: Optional[str] = None
    confirmed: bool = False


@router.post("/resolve", response_model=ResolveResponse)
def assistant_resolve(
    body: ResolveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_staff_user),
):
    result = resolve_intent(db, body.text)
    return ResolveResponse(**result)


@router.post("/execute", response_model=ExecuteResponse)
def assistant_execute(
    body: ExecuteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_staff_user),
):
    result = execute_tool(
        db,
        tool_id=body.tool,
        args=body.args or {},
        confirmed=body.confirmed,
    )
    return ExecuteResponse(**result)


@router.post("/run")
def assistant_run(
    body: RunRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_staff_user),
):
    """Resolve then execute (confirm_write requires confirmed=true)."""
    resolution = resolve_intent(db, body.text)
    if resolution.get("tool") in (None, "none"):
        return {"resolution": resolution, "result": None}

    result = execute_tool(
        db,
        tool_id=resolution.get("tool"),
        args=resolution.get("args") or {},
        confirmed=body.confirmed,
    )
    return {"resolution": resolution, "result": result}
