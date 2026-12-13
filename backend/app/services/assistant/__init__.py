"""Smart Apps assistant: tool catalog, intent routing, and execution."""

from app.services.assistant.router_service import (
    execute_tool,
    list_handler_keys,
    resolve_intent,
)

__all__ = ["execute_tool", "list_handler_keys", "resolve_intent"]
