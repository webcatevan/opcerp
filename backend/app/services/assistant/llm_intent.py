"""Call company-configured LLM to map natural language → tool JSON."""
from __future__ import annotations

import json
import re
from typing import Any, Optional
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from sqlalchemy.orm import Session

from app.logging_config import get_logger
from app.models.company_settings import CompanySettings
from app.services import openai_compatible_ai as openai_ai

logger = get_logger(__name__)


def _get_settings(db: Session) -> Optional[CompanySettings]:
    return db.query(CompanySettings).order_by(CompanySettings.id.asc()).first()


def ai_is_configured(db: Session) -> bool:
    s = _get_settings(db)
    if not s or not s.ai_provider:
        return False
    if s.ai_provider == "ollama":
        return True
    if s.external_ai_blocked and s.ai_provider != "ollama":
        return False
    return bool(s.ai_api_key)


def _extract_json(text: str) -> Optional[dict]:
    raw = (text or "").strip()
    if not raw:
        return None
    # Strip markdown fences
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", raw)
    if fence:
        raw = fence.group(1).strip()
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else None
    except json.JSONDecodeError:
        m = re.search(r"\{[\s\S]*\}", raw)
        if not m:
            return None
        try:
            data = json.loads(m.group(0))
            return data if isinstance(data, dict) else None
        except json.JSONDecodeError:
            return None


def _chat_openai_compatible(
    *,
    base_url: str,
    api_key: str,
    model: str,
    system: str,
    user: str,
    timeout: float = 45.0,
) -> str:
    url = base_url.rstrip("/") + "/chat/completions"
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": 0,
        "max_tokens": 400,
    }
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    request = Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urlopen(request, timeout=timeout) as response:
        body = json.loads(response.read().decode("utf-8"))
    return (
        body.get("choices", [{}])[0]
        .get("message", {})
        .get("content", "")
    )


def _chat_anthropic(*, api_key: str, model: str, system: str, user: str) -> str:
    import anthropic

    client = anthropic.Anthropic(api_key=api_key)
    msg = client.messages.create(
        model=model or "claude-sonnet-4-20250514",
        max_tokens=400,
        temperature=0,
        system=system,
        messages=[{"role": "user", "content": user}],
    )
    parts = []
    for block in msg.content:
        text = getattr(block, "text", None)
        if text:
            parts.append(text)
    return "\n".join(parts)


def _chat_ollama(*, base_url: str, model: str, system: str, user: str) -> str:
    root = (base_url or "http://127.0.0.1:11434").rstrip("/")
    url = root + "/api/chat"
    payload = {
        "model": model or "llama3.2",
        "stream": False,
        "options": {"temperature": 0},
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
    }
    request = Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urlopen(request, timeout=60) as response:
        body = json.loads(response.read().decode("utf-8"))
    return body.get("message", {}).get("content", "")


def build_tool_prompt(tools: list[dict]) -> str:
    lines = [
        "You are an ERP assistant intent router. Pick exactly one tool from the list.",
        "Reply with ONLY a JSON object: "
        '{"tool":"<tool_id>|none","args":{},"confidence":0.0,"reply_hint":"..."}',
        "Do not invent tools. Do not compute inventory numbers. args must match the tool.",
        "Tools:",
    ]
    for t in tools:
        lines.append(
            f"- id={t['tool_id']}: {t.get('description') or t.get('name')} "
            f"handler={t.get('handler_key')} args_schema={json.dumps(t.get('args_schema') or {}, ensure_ascii=False)}"
        )
    return "\n".join(lines)


def llm_resolve_tool(
    db: Session,
    *,
    text: str,
    tools: list[dict],
) -> tuple[Optional[dict], Optional[str]]:
    """
    Returns (parsed_dict, error_message).
    parsed_dict keys: tool, args, confidence, reply_hint
    """
    s = _get_settings(db)
    if not s or not s.ai_provider:
        return None, "ai_not_configured"
    if s.external_ai_blocked and s.ai_provider != "ollama":
        return None, "external_ai_blocked"

    system = build_tool_prompt(tools)
    user = f"User request:\n{text.strip()}"

    try:
        if s.ai_provider == "anthropic":
            if not s.ai_api_key:
                return None, "ai_not_configured"
            content = _chat_anthropic(
                api_key=s.ai_api_key,
                model=s.ai_anthropic_model or "claude-sonnet-4-20250514",
                system=system,
                user=user,
            )
        elif s.ai_provider == "ollama":
            content = _chat_ollama(
                base_url=s.ai_ollama_url or "http://127.0.0.1:11434",
                model=s.ai_ollama_model or "llama3.2",
                system=system,
                user=user,
            )
        elif s.ai_provider in openai_ai.OPENAI_COMPATIBLE_PROVIDER_IDS:
            if not s.ai_api_key:
                return None, "ai_not_configured"
            base = openai_ai.resolve_base_url(s.ai_provider, s.ai_openai_base_url)
            model = openai_ai.resolve_model(s.ai_provider, s.ai_openai_model)
            content = _chat_openai_compatible(
                base_url=base,
                api_key=s.ai_api_key,
                model=model,
                system=system,
                user=user,
            )
        else:
            return None, f"unknown_provider:{s.ai_provider}"
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:200]
        logger.warning("assistant llm HTTP error: %s %s", exc.code, detail)
        return None, f"llm_http_{exc.code}"
    except URLError as exc:
        logger.warning("assistant llm URL error: %s", exc.reason)
        return None, "llm_unreachable"
    except Exception as exc:  # noqa: BLE001
        logger.warning("assistant llm failed: %s", exc)
        return None, "llm_failed"

    parsed = _extract_json(content)
    if not parsed:
        return None, "llm_bad_json"
    return parsed, None
