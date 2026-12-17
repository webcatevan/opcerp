"""Smart Apps assistant: resolve intent + execute whitelisted tools.

When OPCERP_AGENT_ENABLED is true, /run forwards natural language to
opcerp-agent (BFF) with the end-user access token.
"""
import json
from typing import Any, Iterator, Optional

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_staff_user
from app.db.session import get_db
from app.models.user import User
from app.services.assistant.agent_client import (
    agent_enabled,
    iter_agent_events,
    query_agent,
)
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
    thread_id: Optional[str] = None
    clarify_answers: Optional[dict[str, str]] = None
    # Force local router even when agent is enabled (chips / confirm flows)
    local_only: bool = False


def _extract_access_token(request: Request) -> Optional[str]:
    cookie = request.cookies.get("access_token")
    if cookie:
        return cookie
    auth = request.headers.get("Authorization") or ""
    if auth.lower().startswith("bearer "):
        return auth.split(" ", 1)[1].strip()
    return None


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
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_staff_user),
):
    """Resolve then execute; or forward to opcerp-agent when enabled."""
    if agent_enabled() and not body.local_only:
        token = _extract_access_token(request)
        if not token:
            return {
                "source": "agent",
                "agent": {
                    "status": "failed",
                    "error_code": "unauthenticated",
                    "message": "missing access token for agent forward",
                },
                "resolution": None,
                "result": None,
            }
        agent = query_agent(
            message=body.text,
            access_token=token,
            locale=body.locale,
            thread_id=body.thread_id,
            clarify_answers=body.clarify_answers,
        )
        return {
            "source": "agent",
            "agent": agent,
            "resolution": {
                "tool": "opcerp_agent",
                "source": "agent",
                "path": agent.get("path"),
                "confidence": 1.0,
            },
            "result": None,
        }

    resolution = resolve_intent(db, body.text)
    if resolution.get("tool") in (None, "none"):
        return {"source": "local", "resolution": resolution, "result": None}

    result = execute_tool(
        db,
        tool_id=resolution.get("tool"),
        args=resolution.get("args") or {},
        confirmed=body.confirmed,
    )
    return {"source": "local", "resolution": resolution, "result": result}


def _sse(event: str, data: dict[str, Any]) -> bytes:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False, default=str)}\n\n".encode(
        "utf-8"
    )


@router.post("/run/stream")
def assistant_run_stream(
    body: RunRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_staff_user),
):
    """SSE：思考过程 + 最终结果。Agent 启用时透传 opcerp-agent；否则本地路由并合成 thinking。"""

    def local_gen() -> Iterator[bytes]:
        yield _sse(
            "thinking",
            {"id": "understand", "title": "理解问题", "detail": body.text[:120]},
        )
        resolution = resolve_intent(db, body.text)
        tool = resolution.get("tool")
        yield _sse(
            "thinking",
            {
                "id": "route",
                "title": "本地意图识别",
                "detail": f"{resolution.get('source') or 'rules'} → {tool or 'none'}",
            },
        )
        if tool in (None, "none"):
            payload = {"source": "local", "resolution": resolution, "result": None}
            yield _sse("end", payload)
            return
        yield _sse(
            "thinking",
            {"id": "tool", "title": "执行工具", "detail": str(tool)},
        )
        result = execute_tool(
            db,
            tool_id=tool,
            args=resolution.get("args") or {},
            confirmed=body.confirmed,
        )
        yield _sse(
            "thinking",
            {
                "id": "done",
                "title": "生成回答",
                "detail": "完成" if result.get("ok") else (result.get("error") or "失败"),
            },
        )
        yield _sse(
            "end",
            {"source": "local", "resolution": resolution, "result": result},
        )

    if agent_enabled() and not body.local_only:
        token = _extract_access_token(request)
        if not token:
            def err_gen() -> Iterator[bytes]:
                yield _sse(
                    "error",
                    {
                        "error_code": "unauthenticated",
                        "message": "missing access token for agent forward",
                    },
                )
                yield _sse(
                    "end",
                    {
                        "source": "agent",
                        "agent": {
                            "status": "failed",
                            "error_code": "unauthenticated",
                            "message": "missing access token for agent forward",
                        },
                    },
                )

            return StreamingResponse(err_gen(), media_type="text/event-stream")

        if body.clarify_answers and body.thread_id:
            # clarify 暂无同步再包一层 SSE（agent clarify 无独立 stream）
            def clarify_gen() -> Iterator[bytes]:
                yield _sse(
                    "thinking",
                    {"id": "clarify", "title": "提交澄清", "detail": "继续执行"},
                )
                agent = query_agent(
                    message=body.text,
                    access_token=token,
                    locale=body.locale,
                    thread_id=body.thread_id,
                    clarify_answers=body.clarify_answers,
                )
                for step in agent.get("thinking") or []:
                    yield _sse("thinking", step)
                yield _sse(
                    "end",
                    {
                        "source": "agent",
                        "agent": agent,
                        "resolution": {
                            "tool": "opcerp_agent",
                            "source": "agent",
                            "path": agent.get("path"),
                            "confidence": 1.0,
                        },
                        "result": None,
                    },
                )

            return StreamingResponse(clarify_gen(), media_type="text/event-stream")

        def agent_gen() -> Iterator[bytes]:
            for event_name, data in iter_agent_events(
                message=body.text,
                access_token=token,
                locale=body.locale,
                thread_id=body.thread_id,
            ):
                if event_name == "end":
                    yield _sse(
                        "end",
                        {
                            "source": "agent",
                            "agent": data,
                            "resolution": {
                                "tool": "opcerp_agent",
                                "source": "agent",
                                "path": data.get("path"),
                                "confidence": 1.0,
                            },
                            "result": None,
                        },
                    )
                else:
                    yield _sse(event_name, data)

        return StreamingResponse(agent_gen(), media_type="text/event-stream")

    return StreamingResponse(local_gen(), media_type="text/event-stream")
