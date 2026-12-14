"""Create assistant_api_tools catalog for Smart Apps routing.

Revision ID: 113
Revises: 112
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "113"
down_revision = "112"
branch_labels = None
depends_on = None


SEED = [
    {
        "tool_id": "stock_query",
        "name": "库存查询",
        "description": "按物料名称或 SKU 查询在手/可用库存",
        "handler_key": "stock_query",
        "http_method": "GET",
        "api_path": "/api/v1/items?search={q}",
        "args_schema": {"type": "object", "properties": {"q": {"type": "string"}}, "required": ["q"]},
        "keywords": ["库存", "庫存", "在手", "stock", "inventory"],
        "example_utterances": ["家庭镂空投影灯目前库存", "SKU-001 stock"],
        "risk_level": "read",
        "sort_order": 10,
    },
    {
        "tool_id": "buy_list",
        "name": "采购清单",
        "description": "查看净短缺采购清单摘要",
        "handler_key": "buy_list",
        "http_method": "GET",
        "api_path": "/api/v1/buy-list",
        "args_schema": {},
        "keywords": [
            "缺料", "短缺", "采购清单", "缺什么", "缺什麼", "买什么", "買什麼",
            "要买", "补货", "buy list", "what should i buy", "shortage",
        ],
        "example_utterances": ["现在缺什么料", "what should I buy", "缺什么 / 买什么"],
        "risk_level": "read",
        "sort_order": 20,
    },
    {
        "tool_id": "low_stock",
        "name": "低库存",
        "description": "低于再订货点的物料数量",
        "handler_key": "low_stock",
        "http_method": "GET",
        "api_path": "/api/v1/items/low-stock",
        "args_schema": {},
        "keywords": ["低库存", "再订货", "reorder", "low stock"],
        "example_utterances": ["有哪些低库存"],
        "risk_level": "read",
        "sort_order": 30,
    },
    {
        "tool_id": "capacity_load",
        "name": "产能负荷",
        "description": "工作中心产能负荷与超载摘要",
        "handler_key": "capacity_load",
        "http_method": "GET",
        "api_path": "/api/v1/scheduling/capacity/load-balance",
        "args_schema": {},
        "keywords": ["产能", "负荷", "超载", "capacity", "load"],
        "example_utterances": ["产能超载了吗"],
        "risk_level": "read",
        "sort_order": 40,
    },
    {
        "tool_id": "command_summary",
        "name": "今日运营",
        "description": "智能工作台今日运营摘要",
        "handler_key": "command_summary",
        "http_method": "GET",
        "api_path": "/api/v1/command-center/summary",
        "args_schema": {},
        "keywords": [
            "今天", "待办", "做什么", "现在做什么", "today", "现在",
            "what should i do", "what should i do now",
        ],
        "example_utterances": ["今天要做什么", "What should I do now?"],
        "risk_level": "read",
        "sort_order": 50,
    },
    {
        "tool_id": "navigate_production",
        "name": "打开生产",
        "description": "打开生产工单页面",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/production",
        "args_schema": {"default_path": "/admin/production"},
        "keywords": ["生产", "工单", "排产", "production"],
        "example_utterances": ["去生产页面"],
        "risk_level": "read",
        "sort_order": 60,
    },
    {
        "tool_id": "navigate_create_po",
        "name": "新建采购单",
        "description": "打开新建采购订单界面",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/purchasing?tab=orders&create_po=true",
        "args_schema": {
            "default_path": "/admin/purchasing?tab=orders&create_po=true"
        },
        "keywords": [
            "新建采购", "创建采购", "新建采购单", "create po", "new po",
            "create purchase order", "purchase order",
        ],
        "example_utterances": ["帮我开一张采购单", "Create purchase order"],
        "risk_level": "read",
        "sort_order": 70,
    },
    {
        "tool_id": "navigate_shipping",
        "name": "打开发货",
        "description": "打开发货履约页面",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/shipping",
        "args_schema": {"default_path": "/admin/shipping"},
        "keywords": ["发货", "出货", "shipping", "ship"],
        "example_utterances": ["看看发货"],
        "risk_level": "read",
        "sort_order": 80,
    },
]


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    if "assistant_api_tools" not in inspector.get_table_names():
        json_type = (
            postgresql.JSONB()
            if conn.dialect.name == "postgresql"
            else sa.JSON()
        )
        op.create_table(
            "assistant_api_tools",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("tool_id", sa.String(length=64), nullable=False),
            sa.Column("name", sa.String(length=120), nullable=False),
            sa.Column("description", sa.Text(), nullable=False, server_default=""),
            sa.Column("handler_key", sa.String(length=64), nullable=False),
            sa.Column("http_method", sa.String(length=10), nullable=False, server_default="GET"),
            sa.Column("api_path", sa.String(length=255), nullable=False, server_default=""),
            sa.Column("args_schema", json_type, nullable=False),
            sa.Column("keywords", json_type, nullable=False),
            sa.Column("example_utterances", json_type, nullable=False),
            sa.Column("risk_level", sa.String(length=20), nullable=False, server_default="read"),
            sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("sort_order", sa.Integer(), nullable=False, server_default="100"),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )
        op.create_index("ix_assistant_api_tools_tool_id", "assistant_api_tools", ["tool_id"], unique=True)
        op.create_index("ix_assistant_api_tools_handler_key", "assistant_api_tools", ["handler_key"])

    import json
    from datetime import datetime, timezone

    now = datetime.now(timezone.utc)
    tools = sa.table(
        "assistant_api_tools",
        sa.column("tool_id", sa.String),
        sa.column("name", sa.String),
        sa.column("description", sa.Text),
        sa.column("handler_key", sa.String),
        sa.column("http_method", sa.String),
        sa.column("api_path", sa.String),
        sa.column("args_schema", sa.JSON),
        sa.column("keywords", sa.JSON),
        sa.column("example_utterances", sa.JSON),
        sa.column("risk_level", sa.String),
        sa.column("enabled", sa.Boolean),
        sa.column("sort_order", sa.Integer),
        sa.column("created_at", sa.DateTime),
        sa.column("updated_at", sa.DateTime),
    )
    existing = {
        r[0]
        for r in conn.execute(sa.text("SELECT tool_id FROM assistant_api_tools")).fetchall()
    }
    rows = []
    for s in SEED:
        if s["tool_id"] in existing:
            continue
        row = dict(s)
        # JSON columns: let SQLAlchemy adapt; for raw insert use json.dumps on non-pg if needed
        if conn.dialect.name != "postgresql":
            row["args_schema"] = json.dumps(row["args_schema"])
            row["keywords"] = json.dumps(row["keywords"])
            row["example_utterances"] = json.dumps(row["example_utterances"])
        row["enabled"] = True
        row["created_at"] = now
        row["updated_at"] = now
        rows.append(row)
    if rows:
        op.bulk_insert(tools, rows)


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    if "assistant_api_tools" in inspector.get_table_names():
        op.drop_index("ix_assistant_api_tools_handler_key", table_name="assistant_api_tools")
        op.drop_index("ix_assistant_api_tools_tool_id", table_name="assistant_api_tools")
        op.drop_table("assistant_api_tools")
