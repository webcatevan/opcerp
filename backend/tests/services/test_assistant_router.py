"""Assistant router: rules matching, arg merge, execute guards."""
from types import SimpleNamespace

from app.services.assistant.handlers import handle_navigate
from app.services.assistant.router_service import (
    CONFIDENCE_MIN,
    match_rules,
    merge_tool_args,
)


def _tool(**kwargs):
    defaults = {
        "tool_id": "t",
        "handler_key": "buy_list",
        "keywords": [],
        "example_utterances": [],
        "args_schema": {},
        "risk_level": "read",
    }
    defaults.update(kwargs)
    return SimpleNamespace(**defaults)


class TestMatchRules:
    def test_chip_buy_list_phrases(self):
        tools = [
            _tool(
                tool_id="buy_list",
                handler_key="buy_list",
                keywords=[
                    "缺料",
                    "缺什么",
                    "买什么",
                    "buy list",
                    "what should i buy",
                ],
            )
        ]
        for phrase in ("缺什么 / 买什么", "What should I buy?", "缺料"):
            hit = match_rules(phrase, tools)
            assert hit is not None
            assert hit["tool"] == "buy_list"
            assert hit["confidence"] >= CONFIDENCE_MIN

    def test_create_po_english_title(self):
        tools = [
            _tool(
                tool_id="navigate_create_po",
                handler_key="navigate",
                keywords=["新建采购", "create po", "create purchase order"],
                args_schema={
                    "default_path": "/admin/purchasing?tab=orders&create_po=true"
                },
            )
        ]
        hit = match_rules("Create purchase order", tools)
        assert hit is not None
        assert hit["args"].get("path", "").startswith("/admin/purchasing")


class TestMergeToolArgs:
    def test_llm_navigate_gets_default_path(self):
        row = _tool(
            tool_id="navigate_shipping",
            handler_key="navigate",
            args_schema={"default_path": "/admin/shipping"},
        )
        merged = merge_tool_args(row, {})
        assert merged["path"] == "/admin/shipping"

    def test_llm_path_preserved(self):
        row = _tool(
            tool_id="navigate_shipping",
            handler_key="navigate",
            args_schema={"default_path": "/admin/shipping"},
        )
        merged = merge_tool_args(row, {"path": "/admin/orders"})
        assert merged["path"] == "/admin/orders"


class TestExecuteGuards:
    def test_bare_handler_rejected(self):
        from app.services.assistant.router_service import execute_tool

        class FakeDb:
            def query(self, *a, **k):
                raise AssertionError("must not query without tool_id")

        out = execute_tool(FakeDb(), tool_id=None, handler_key="buy_list")
        assert out["ok"] is False
        assert out["error"] == "tool_required"


class TestNavigateHandler:
    def test_intent_id_maps(self):
        out = handle_navigate(None, {"intent_id": "orders"})
        assert out["kind"] == "navigate"
        assert out["path"] == "/admin/orders"
        assert "error" not in out

    def test_navigate_tool_id_maps(self):
        out = handle_navigate(None, {"intent_id": "navigate_quotes"})
        assert out["path"] == "/admin/quotes"

    def test_rejects_external(self):
        out = handle_navigate(None, {"path": "https://evil.example"})
        assert out.get("error") == "invalid_path"
