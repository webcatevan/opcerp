"""HTTP client: OPCERP BFF → opcerp-agent."""
from __future__ import annotations

import logging
from typing import Any, Optional

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


def agent_enabled() -> bool:
    return bool(settings.OPCERP_AGENT_ENABLED and settings.OPCERP_AGENT_URL)


def query_agent(
    *,
    message: str,
    access_token: str,
    locale: Optional[str] = None,
    thread_id: Optional[str] = None,
    clarify_answers: Optional[dict[str, str]] = None,
) -> dict[str, Any]:
    """
    Call opcerp-agent POST /v1/agent/query with the end-user Bearer token.

    If clarify_answers is set, calls /v1/agent/clarify instead (same thread).
    """
    base = settings.OPCERP_AGENT_URL.rstrip("/")
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
        "X-Connector-Id": settings.OPCERP_AGENT_CONNECTOR_ID,
    }
    timeout = settings.OPCERP_AGENT_TIMEOUT_SECONDS

    if clarify_answers and thread_id:
        url = f"{base}/v1/agent/clarify"
        payload: dict[str, Any] = {
            "thread_id": thread_id,
            "connector_id": settings.OPCERP_AGENT_CONNECTOR_ID,
            "answers": clarify_answers,
        }
    else:
        url = f"{base}/v1/agent/query"
        payload = {
            "message": message,
            "locale": locale or "zh-CN",
            "connector_id": settings.OPCERP_AGENT_CONNECTOR_ID,
            "options": {"debug": False},
        }
        if thread_id:
            payload["thread_id"] = thread_id

    try:
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(url, headers=headers, json=payload)
    except httpx.TimeoutException as e:
        logger.warning("opcerp-agent timeout: %s", e)
        return {
            "status": "failed",
            "error_code": "upstream_timeout",
            "message": f"opcerp-agent timeout: {e}",
        }
    except httpx.HTTPError as e:
        logger.warning("opcerp-agent unreachable: %s", e)
        return {
            "status": "failed",
            "error_code": "upstream_unavailable",
            "message": f"opcerp-agent unreachable: {e}",
        }

    try:
        data = resp.json()
    except Exception:  # noqa: BLE001
        data = {"status": "failed", "message": resp.text[:500]}

    if resp.status_code >= 400 and isinstance(data, dict):
        data.setdefault("status", "failed")
        data.setdefault("error_code", str(resp.status_code))
        data.setdefault("message", data.get("detail") or data.get("message") or resp.reason_phrase)
        data["_http_status"] = resp.status_code
    return data if isinstance(data, dict) else {"status": "failed", "message": str(data)}
