"""Read-only SQL API for opcerp-agent (Text2SQL execute)."""
from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_staff_user
from app.db.session import get_db
from app.models.user import User
from app.services.agent_sql_service import (
    DEFAULT_MAX_ROWS,
    DEFAULT_TIMEOUT_MS,
    execute_readonly_sql,
)

router = APIRouter(
    prefix="/agent",
    tags=["agent"],
    dependencies=[Depends(get_current_staff_user)],
)


class SqlReadonlyRequest(BaseModel):
    sql: str = Field(..., min_length=1, max_length=20_000)
    max_rows: int = Field(DEFAULT_MAX_ROWS, ge=1, le=2000)
    timeout_ms: int = Field(DEFAULT_TIMEOUT_MS, ge=100, le=60_000)


class SqlReadonlyResponse(BaseModel):
    ok: bool
    columns: list[str] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    row_count: int = 0
    truncated: bool = False
    sql: Optional[str] = None
    error: Optional[str] = None


@router.post("/sql/readonly", response_model=SqlReadonlyResponse)
def sql_readonly_execute(
    body: SqlReadonlyRequest,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_staff_user),
) -> SqlReadonlyResponse:
    """Execute a validated SELECT against vw_agent_* views only.

    Always HTTP 200 with ``ok`` flag so opcerp-agent can map soft failures
    to SQL_REJECTED without treating them as transport errors.
    """
    result = execute_readonly_sql(
        db,
        body.sql,
        max_rows=body.max_rows,
        timeout_ms=body.timeout_ms,
    )
    return SqlReadonlyResponse(
        ok=result.ok,
        columns=result.columns,
        rows=result.rows,
        row_count=result.row_count,
        truncated=result.truncated,
        sql=result.sql,
        error=result.error,
    )
