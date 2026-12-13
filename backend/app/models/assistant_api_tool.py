"""Configurable API tools for the Smart Apps assistant (白名单)."""
from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.types import JSON

from app.db.base import Base

# JSONB on Postgres; plain JSON elsewhere (tests / sqlite).
JsonType = JSON().with_variant(JSONB(), "postgresql")


class AssistantApiTool(Base):
    """One callable tool exposed to LLM intent routing + rule matching."""

    __tablename__ = "assistant_api_tools"

    id = Column(Integer, primary_key=True, index=True)
    tool_id = Column(String(64), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    description = Column(Text, nullable=False, default="")
    # Maps to a Python handler in assistant.handlers (not a free-form URL).
    handler_key = Column(String(64), nullable=False, index=True)
    http_method = Column(String(10), nullable=False, default="GET")
    # Display / documentation path (e.g. /api/v1/items?search={q})
    api_path = Column(String(255), nullable=False, default="")
    args_schema = Column(JsonType, nullable=False, default=dict)
    keywords = Column(JsonType, nullable=False, default=list)
    example_utterances = Column(JsonType, nullable=False, default=list)
    # read | confirm_write
    risk_level = Column(String(20), nullable=False, default="read")
    enabled = Column(Boolean, nullable=False, default=True)
    sort_order = Column(Integer, nullable=False, default=100)
    created_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    def __repr__(self) -> str:
        return f"<AssistantApiTool {self.tool_id}>"
