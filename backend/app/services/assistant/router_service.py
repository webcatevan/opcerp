"""
Unified assistant router: rules → LLM intent → validate → execute handler.

Extension point: add handler_key in handlers.ALLOWED_HANDLER_KEYS + DB row.
"""
from __future__ import annotations

from typing import Any, Optional

from sqlalchemy.orm import Session

from app.logging_config import get_logger
from app.models.assistant_api_tool import AssistantApiTool
from app.services.assistant.handlers import (
    ALLOWED_HANDLER_KEYS,
    run_handler,
)
from app.services.assistant.llm_intent import ai_is_configured, llm_resolve_tool

logger = get_logger(__name__)

CONFIDENCE_MIN = 0.55


def list_handler_keys() -> list[str]:
    return sorted(ALLOWED_HANDLER_KEYS)


def _tool_to_dict(row: AssistantApiTool) -> dict:
    return {
        "id": row.id,
        "tool_id": row.tool_id,
        "name": row.name,
        "description": row.description or "",
        "handler_key": row.handler_key,
        "http_method": row.http_method,
        "api_path": row.api_path,
        "args_schema": row.args_schema or {},
        "keywords": row.keywords or [],
        "example_utterances": row.example_utterances or [],
        "risk_level": row.risk_level,
        "enabled": row.enabled,
        "sort_order": row.sort_order,
    }


def load_enabled_tools(db: Session) -> list[AssistantApiTool]:
    return (
        db.query(AssistantApiTool)
        .filter(AssistantApiTool.enabled.is_(True))
        .order_by(AssistantApiTool.sort_order.asc(), AssistantApiTool.id.asc())
        .all()
    )


def merge_tool_args(row: AssistantApiTool, args: Optional[dict]) -> dict:
    """Fill defaults from args_schema (e.g. navigate default_path) after LLM resolve."""
    merged: dict[str, Any] = dict(args or {})
    schema = row.args_schema if isinstance(row.args_schema, dict) else {}

    if row.handler_key == "navigate":
        if not str(merged.get("path") or "").strip() and schema.get("default_path"):
            merged["path"] = schema["default_path"]
        if not str(merged.get("path") or "").strip():
            intent = str(
                merged.get("intent_id") or merged.get("page") or ""
            ).strip()
            if not intent:
                tid = row.tool_id or ""
                if tid.startswith("navigate_"):
                    intent = tid[len("navigate_") :]
                else:
                    intent = tid
                if intent:
                    merged["intent_id"] = intent
    return merged


def match_rules(text: str, tools: list[AssistantApiTool]) -> Optional[dict]:
    """Keyword / utterance scoring against configured tools."""
    q = (text or "").strip().lower()
    if not q:
        return None

    # Stock-like: prefer stock_query when stock cues + leftover search term
    stock_cue = any(
        c in q
        for c in (
            "库存",
            "庫存",
            "在手",
            "stock",
            "inventory",
            "on hand",
            "有多少",
            "还剩",
            "還剩",
        )
    )

    scored: list[tuple[float, AssistantApiTool, dict]] = []
    for tool in tools:
        score = 0.0
        for kw in tool.keywords or []:
            k = str(kw).lower()
            if not k:
                continue
            if q == k:
                score += 10
            elif k in q:
                score += 5
            elif q in k and len(q) >= 2:
                score += 2
        for ex in tool.example_utterances or []:
            e = str(ex).lower()
            if e and (e in q or q in e):
                score += 3
        if score <= 0:
            continue
        args: dict[str, Any] = {}
        if tool.handler_key == "stock_query" and stock_cue:
            # Strip cues for search term
            search = text
            for token in (
                "目前",
                "现在",
                "現在",
                "当前",
                "當前",
                "的",
                "库存",
                "庫存",
                "在手",
                "stock",
                "inventory",
                "on hand",
                "有多少",
                "还剩",
                "還剩",
                "多少",
                "查询",
                "查詢",
                "查一下",
            ):
                search = search.replace(token, " ")
            search = " ".join(search.split())
            args = {"q": search} if search else {}
        elif tool.handler_key == "navigate":
            args = merge_tool_args(tool, {})
        scored.append((score, tool, args))

    if not scored:
        # Bare stock cue with product name → stock_query tool if enabled
        if stock_cue:
            stock_tool = next(
                (t for t in tools if t.handler_key == "stock_query"), None
            )
            if stock_tool:
                search = text
                for token in (
                    "目前",
                    "现在",
                    "現在",
                    "库存",
                    "庫存",
                    "在手",
                    "stock",
                    "inventory",
                ):
                    search = search.replace(token, " ")
                search = " ".join(search.split())
                if search:
                    return {
                        "tool": stock_tool.tool_id,
                        "handler_key": stock_tool.handler_key,
                        "args": {"q": search},
                        "confidence": 0.9,
                        "source": "rules",
                        "reply_hint": "",
                        "risk_level": stock_tool.risk_level,
                    }
        return None

    scored.sort(key=lambda x: x[0], reverse=True)
    score, tool, args = scored[0]
    confidence = min(0.99, 0.5 + score / 20.0)
    return {
        "tool": tool.tool_id,
        "handler_key": tool.handler_key,
        "args": args,
        "confidence": confidence,
        "source": "rules",
        "reply_hint": "",
        "risk_level": tool.risk_level,
    }


def resolve_intent(db: Session, text: str) -> dict:
    """
    Resolve user text to a tool call plan.
    source: rules | llm | none
    """
    tools = load_enabled_tools(db)
    if not tools:
        return {
            "tool": "none",
            "args": {},
            "confidence": 0,
            "source": "none",
            "reply_hint": "no_tools_configured",
            "ai_configured": ai_is_configured(db),
        }

    ruled = match_rules(text, tools)
    if ruled and ruled.get("confidence", 0) >= CONFIDENCE_MIN:
        ruled["ai_configured"] = ai_is_configured(db)
        return ruled

    if not ai_is_configured(db):
        return {
            "tool": "none",
            "args": {},
            "confidence": 0,
            "source": "none",
            "reply_hint": "ai_not_configured",
            "ai_configured": False,
        }

    catalog = [_tool_to_dict(t) for t in tools]
    parsed, err = llm_resolve_tool(db, text=text, tools=catalog)
    if err or not parsed:
        return {
            "tool": "none",
            "args": {},
            "confidence": 0,
            "source": "llm",
            "reply_hint": err or "llm_failed",
            "ai_configured": True,
        }

    tool_id = str(parsed.get("tool") or "none").strip()
    args = parsed.get("args") if isinstance(parsed.get("args"), dict) else {}
    try:
        confidence = float(parsed.get("confidence") or 0)
    except (TypeError, ValueError):
        confidence = 0.0
    reply_hint = str(parsed.get("reply_hint") or "")

    if tool_id in ("", "none") or confidence < CONFIDENCE_MIN:
        return {
            "tool": "none",
            "args": {},
            "confidence": confidence,
            "source": "llm",
            "reply_hint": reply_hint or "low_confidence",
            "ai_configured": True,
        }

    row = next((t for t in tools if t.tool_id == tool_id), None)
    if not row or row.handler_key not in ALLOWED_HANDLER_KEYS:
        return {
            "tool": "none",
            "args": {},
            "confidence": 0,
            "source": "llm",
            "reply_hint": "invalid_tool",
            "ai_configured": True,
        }

    return {
        "tool": row.tool_id,
        "handler_key": row.handler_key,
        "args": merge_tool_args(row, args),
        "confidence": confidence,
        "source": "llm",
        "reply_hint": reply_hint,
        "risk_level": row.risk_level,
        "ai_configured": True,
    }


def execute_tool(
    db: Session,
    *,
    tool_id: Optional[str] = None,
    handler_key: Optional[str] = None,
    args: Optional[dict] = None,
    confirmed: bool = False,
) -> dict:
    """Execute a resolved tool via the handler whitelist.

    Requires an enabled catalog ``tool_id`` (no bare handler_key bypass).
    ``confirm_write`` tools need ``confirmed=True``.
    """
    if not tool_id:
        return {
            "ok": False,
            "error": "tool_required",
            "data": {"handler_key": handler_key},
        }

    row = (
        db.query(AssistantApiTool)
        .filter(
            AssistantApiTool.tool_id == tool_id,
            AssistantApiTool.enabled.is_(True),
        )
        .first()
    )
    if not row:
        return {"ok": False, "error": "tool_disabled_or_missing", "data": None}

    if row.handler_key not in ALLOWED_HANDLER_KEYS:
        return {"ok": False, "error": "handler_not_allowed", "data": None}

    # Ignore client-supplied handler_key; catalog is source of truth
    risk = row.risk_level or "read"
    merged_args = merge_tool_args(row, args)

    if risk == "confirm_write" and not confirmed:
        return {
            "ok": False,
            "error": "confirm_required",
            "data": {
                "tool": tool_id,
                "handler_key": row.handler_key,
                "args": merged_args,
                "risk_level": risk,
                "name": row.name,
            },
        }

    result = run_handler(row.handler_key, db, merged_args)
    if result.get("kind") == "error" or result.get("error"):
        return {
            "ok": False,
            "error": result.get("error") or "handler_failed",
            "data": result,
        }
    return {"ok": True, "error": None, "data": result}
