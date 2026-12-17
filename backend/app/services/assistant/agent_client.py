"""HTTP client: OPCERP BFF → opcerp-agent."""
from __future__ import annotations

import json
import logging
from typing import Any, Iterator, Optional

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


def agent_enabled() -> bool:
    return bool(settings.OPCERP_AGENT_ENABLED and settings.OPCERP_AGENT_URL)


def _headers(access_token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
        "Accept": "text/event-stream, application/json",
        "X-Connector-Id": settings.OPCERP_AGENT_CONNECTOR_ID,
    }


def _query_payload(
    *,
    message: str,
    locale: Optional[str],
    thread_id: Optional[str],
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "message": message,
        "locale": locale or "zh-CN",
        "connector_id": settings.OPCERP_AGENT_CONNECTOR_ID,
        "options": {"debug": True},
    }
    if thread_id:
        payload["thread_id"] = thread_id
    return payload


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
    headers = _headers(access_token)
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
        payload = _query_payload(message=message, locale=locale, thread_id=thread_id)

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


def iter_agent_events(
    *,
    message: str,
    access_token: str,
    locale: Optional[str] = None,
    thread_id: Optional[str] = None,
) -> Iterator[tuple[str, dict[str, Any]]]:
    """
    Stream parsed SSE events from opcerp-agent /v1/agent/query/stream.
    Yields (event_name, data_dict).
    """
    base = settings.OPCERP_AGENT_URL.rstrip("/")
    url = f"{base}/v1/agent/query/stream"
    headers = _headers(access_token)
    payload = _query_payload(message=message, locale=locale, thread_id=thread_id)
    timeout = settings.OPCERP_AGENT_TIMEOUT_SECONDS

    try:
        with httpx.Client(timeout=timeout) as client:
            with client.stream("POST", url, headers=headers, json=payload) as resp:
                if resp.status_code >= 400:
                    detail = resp.read().decode("utf-8", errors="replace")[:300]
                    yield (
                        "error",
                        {"error_code": str(resp.status_code), "message": detail},
                    )
                    return
                event_name: Optional[str] = None
                data_lines: list[str] = []
                for line in resp.iter_lines():
                    if line is None:
                        continue
                    if line.startswith("event:"):
                        event_name = line[6:].strip()
                        data_lines = []
                        continue
                    if line.startswith("data:"):
                        data_lines.append(line[5:].lstrip())
                        continue
                    if line == "" and event_name is not None:
                        raw = "\n".join(data_lines)
                        try:
                            data = json.loads(raw) if raw else {}
                        except json.JSONDecodeError:
                            data = {"raw": raw}
                        if not isinstance(data, dict):
                            data = {"value": data}
                        yield event_name, data
                        event_name = None
                        data_lines = []
    except httpx.TimeoutException as e:
        logger.warning("opcerp-agent stream timeout: %s", e)
        yield ("error", {"error_code": "upstream_timeout", "message": str(e)})
    except httpx.HTTPError as e:
        logger.warning("opcerp-agent stream unreachable: %s", e)
        yield ("error", {"error_code": "upstream_unavailable", "message": str(e)})
