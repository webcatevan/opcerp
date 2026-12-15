"""Tests for Smart Apps → opcerp-agent BFF client."""
from unittest.mock import MagicMock, patch

from app.services.assistant import agent_client


def test_agent_enabled_flag(monkeypatch):
    monkeypatch.setattr(agent_client.settings, "OPCERP_AGENT_ENABLED", True)
    monkeypatch.setattr(agent_client.settings, "OPCERP_AGENT_URL", "http://127.0.0.1:8090")
    assert agent_client.agent_enabled() is True
    monkeypatch.setattr(agent_client.settings, "OPCERP_AGENT_ENABLED", False)
    assert agent_client.agent_enabled() is False


def test_query_agent_success(monkeypatch):
    monkeypatch.setattr(agent_client.settings, "OPCERP_AGENT_URL", "http://agent.test")
    monkeypatch.setattr(agent_client.settings, "OPCERP_AGENT_CONNECTOR_ID", "opcerp")
    monkeypatch.setattr(agent_client.settings, "OPCERP_AGENT_TIMEOUT_SECONDS", 5.0)

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "status": "completed",
        "thread_id": "t1",
        "answer": {"markdown": "ok"},
    }

    with patch("app.services.assistant.agent_client.httpx.Client") as client_cls:
        client = client_cls.return_value.__enter__.return_value
        client.post.return_value = mock_resp
        out = agent_client.query_agent(
            message="低库存",
            access_token="tok",
            locale="zh-CN",
        )
        assert out["status"] == "completed"
        assert out["answer"]["markdown"] == "ok"
        args, kwargs = client.post.call_args
        assert args[0].endswith("/v1/agent/query")
        assert kwargs["headers"]["Authorization"] == "Bearer tok"
        assert kwargs["json"]["connector_id"] == "opcerp"
