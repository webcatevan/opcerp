"""Deterministic tool handlers (handler_key whitelist — no free-form URLs)."""
from __future__ import annotations

from datetime import date
from typing import Callable, Optional

from sqlalchemy.orm import Session

HandlerFn = Callable[[Session, dict], dict]

ALLOWED_HANDLER_KEYS = frozenset(
    {
        "stock_query",
        "buy_list",
        "low_stock",
        "capacity_load",
        "command_summary",
        "navigate",
    }
)

_NAV_ALLOW = (
    "/admin",
    "/admin/purchasing",
    "/admin/production",
    "/admin/shipping",
    "/admin/orders",
    "/admin/quotes",
    "/admin/customers",
    "/admin/items",
    "/admin/bom",
    "/admin/invoices",
    "/admin/scrap-reasons",
    "/admin/integrations",
    "/admin/dashboard",
    "/admin/analytics",
)

_INTENT_PATHS = {
    "buy_list": "/admin/purchasing?tab=buy-list",
    "low_stock": "/admin/purchasing?tab=low-stock",
    "create_po": "/admin/purchasing?tab=orders&create_po=true",
    "production": "/admin/production",
    "capacity": "/admin/production?view=capacity",
    "shipping": "/admin/shipping",
    "orders": "/admin/orders",
    "quotes": "/admin/quotes",
    "customers": "/admin/customers",
    "items": "/admin/items",
    "bom": "/admin/bom",
    "invoices": "/admin/invoices",
    "scrap": "/admin/scrap-reasons",
    "scrap_reasons": "/admin/scrap-reasons",
    "command": "/admin",
    "dashboard": "/admin/dashboard",
    "analytics": "/admin/analytics",
    "integrations_ai": "/admin/integrations",
    "integrations": "/admin/integrations",
    # tool_id forms used by catalog / LLM
    "navigate_create_po": "/admin/purchasing?tab=orders&create_po=true",
    "navigate_production": "/admin/production",
    "navigate_shipping": "/admin/shipping",
    "navigate_orders": "/admin/orders",
    "navigate_quotes": "/admin/quotes",
    "navigate_customers": "/admin/customers",
    "navigate_items": "/admin/items",
    "navigate_bom": "/admin/bom",
    "navigate_invoices": "/admin/invoices",
    "navigate_scrap": "/admin/scrap-reasons",
    "navigate_dashboard": "/admin/dashboard",
    "navigate_integrations": "/admin/integrations",
    "navigate_capacity": "/admin/production?view=capacity",
    "navigate_buy_list": "/admin/purchasing?tab=buy-list",
}


def _nav_ok(path: str) -> bool:
    p = (path or "").split("?", 1)[0]
    if p == "/admin":
        return True
    if not p.startswith("/admin/"):
        return False
    return any(p == root or p.startswith(root + "/") for root in _NAV_ALLOW)


def handle_stock_query(db: Session, args: dict) -> dict:
    from app.services import item_service

    q = str(args.get("q") or args.get("search") or "").strip()
    if not q:
        return {"kind": "stock", "search": "", "items": [], "error": "missing_q"}
    items_data, _total = item_service.list_items(
        db,
        search=q,
        active_only=True,
        limit=8,
        offset=0,
    )
    items = [
        {
            "id": it["id"],
            "sku": it["sku"],
            "name": it["name"],
            "unit": it.get("unit") or "EA",
            "on_hand_qty": float(it.get("on_hand_qty") or 0),
            "available_qty": float(
                it.get("available_qty") or it.get("on_hand_qty") or 0
            ),
            "needs_reorder": bool(it.get("needs_reorder")),
        }
        for it in items_data
    ]
    return {"kind": "stock", "search": q, "items": items}


def handle_buy_list(db: Session, args: dict) -> dict:
    from app.services.buy_list_service import get_buy_list

    resp = get_buy_list(db)
    summary = resp.summary
    return {
        "kind": "buy_list",
        "components_short": summary.components_short,
        "total_estimated_buy_value": float(summary.total_estimated_buy_value or 0),
        "open_sales_orders_included": summary.open_sales_orders_included,
        "open_production_orders_included": summary.open_production_orders_included,
    }


def handle_low_stock(db: Session, args: dict) -> dict:
    from app.services import item_service

    items = item_service.get_low_stock_items(db)
    if isinstance(items, dict):
        rows = items.get("items") or items.get("details") or []
    else:
        rows = items or []
    return {"kind": "low_stock", "count": len(rows)}


def handle_capacity_load(db: Session, args: dict) -> dict:
    from app.services.capacity_planning_service import (
        build_capacity_load_report,
        report_to_dict,
    )

    start = args.get("start_date")
    end = args.get("end_date")
    start_d = date.fromisoformat(start) if start else date.today()
    end_d = date.fromisoformat(end) if end else None
    report = build_capacity_load_report(db, start_date=start_d, end_date=end_d)
    data = report_to_dict(report)
    return {
        "kind": "capacity",
        "overloaded_count": data.get("overloaded_count", 0),
        "total_overload_hours": data.get("total_overload_hours", 0),
        "window_days": data.get("window_days", 0),
    }


def handle_command_summary(db: Session, args: dict) -> dict:
    from app.services.command_center import get_today_summary

    summary = get_today_summary(db)
    if hasattr(summary, "model_dump"):
        data = summary.model_dump()
    elif hasattr(summary, "dict"):
        data = summary.dict()
    else:
        data = summary
    return {"kind": "command", "summary": data}


def handle_navigate(db: Session, args: dict) -> dict:
    path = str(args.get("path") or "").strip()
    if not path:
        intent = str(args.get("intent_id") or args.get("page") or "").strip()
        path = _INTENT_PATHS.get(intent, "")
        if not path and intent.startswith("navigate_"):
            path = _INTENT_PATHS.get(intent[len("navigate_") :], "")
    if not path or not _nav_ok(path):
        return {"kind": "navigate", "error": "invalid_path", "path": path}
    return {"kind": "navigate", "path": path}


HANDLERS: dict[str, HandlerFn] = {
    "stock_query": handle_stock_query,
    "buy_list": handle_buy_list,
    "low_stock": handle_low_stock,
    "capacity_load": handle_capacity_load,
    "command_summary": handle_command_summary,
    "navigate": handle_navigate,
}


def run_handler(
    handler_key: str, db: Session, args: Optional[dict] = None
) -> dict:
    key = (handler_key or "").strip()
    if key not in ALLOWED_HANDLER_KEYS:
        return {"kind": "error", "error": "unknown_handler", "handler_key": key}
    fn = HANDLERS.get(key)
    if not fn:
        return {
            "kind": "error",
            "error": "handler_not_implemented",
            "handler_key": key,
        }
    try:
        return fn(db, args or {})
    except Exception as exc:  # noqa: BLE001
        return {
            "kind": "error",
            "error": "handler_failed",
            "detail": str(exc)[:240],
        }
