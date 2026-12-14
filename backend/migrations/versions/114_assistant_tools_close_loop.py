"""Expand assistant tool keywords + navigation catalog for closed-loop routing.

Revision ID: 114
Revises: 113
"""
from alembic import op
import sqlalchemy as sa
import json
from datetime import datetime, timezone

revision = "114"
down_revision = "113"
branch_labels = None
depends_on = None


KEYWORD_UPDATES = {
    "buy_list": [
        "缺料",
        "短缺",
        "采购清单",
        "買什麼",
        "缺什么",
        "缺什麼",
        "买什么",
        "要买",
        "补货",
        "buy list",
        "what should i buy",
        "shortage",
    ],
    "low_stock": ["低库存", "低庫存", "再订货", "再訂貨", "reorder", "low stock"],
    "capacity_load": [
        "产能",
        "產能",
        "负荷",
        "負荷",
        "超载",
        "超載",
        "capacity",
        "load",
        "utilization",
        "利用率",
    ],
    "command_summary": [
        "今天",
        "待办",
        "待辦",
        "做什么",
        "做什麼",
        "现在做什么",
        "現在做什麼",
        "today",
        "现在",
        "現在",
        "what should i do",
        "what should i do now",
    ],
    "navigate_production": [
        "生产",
        "生產",
        "工单",
        "工單",
        "排产",
        "排產",
        "production",
        "work order",
        "schedule",
    ],
    "navigate_create_po": [
        "新建采购",
        "新建採購",
        "创建采购",
        "創建採購",
        "新建采购单",
        "新建採購單",
        "create po",
        "new po",
        "create purchase order",
        "purchase order",
    ],
    "navigate_shipping": [
        "发货",
        "發貨",
        "出货",
        "出貨",
        "物流",
        "shipping",
        "ship",
        "fulfillment",
    ],
}

NEW_TOOLS = [
    {
        "tool_id": "navigate_orders",
        "name": "打开销售订单",
        "description": "打开销售订单列表",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/orders",
        "args_schema": {"default_path": "/admin/orders"},
        "keywords": ["销售订单", "銷售訂單", "订单", "訂單", "sales order", "orders"],
        "example_utterances": ["打开订单", "go to orders"],
        "risk_level": "read",
        "sort_order": 90,
    },
    {
        "tool_id": "navigate_quotes",
        "name": "打开报价",
        "description": "打开报价单列表",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/quotes",
        "args_schema": {"default_path": "/admin/quotes"},
        "keywords": ["报价", "報價", "报价单", "報價單", "quote", "quotes"],
        "example_utterances": ["看看报价"],
        "risk_level": "read",
        "sort_order": 100,
    },
    {
        "tool_id": "navigate_customers",
        "name": "打开客户",
        "description": "打开客户档案",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/customers",
        "args_schema": {"default_path": "/admin/customers"},
        "keywords": ["客户", "客戶", "customer", "customers"],
        "example_utterances": ["打开客户"],
        "risk_level": "read",
        "sort_order": 110,
    },
    {
        "tool_id": "navigate_items",
        "name": "打开物料",
        "description": "打开物料主数据",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/items",
        "args_schema": {"default_path": "/admin/items"},
        "keywords": ["物料", "产品", "產品", "库存物料", "items", "products", "sku"],
        "example_utterances": ["去物料页"],
        "risk_level": "read",
        "sort_order": 120,
    },
    {
        "tool_id": "navigate_bom",
        "name": "打开 BOM",
        "description": "打开物料清单",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/bom",
        "args_schema": {"default_path": "/admin/bom"},
        "keywords": ["bom", "物料清单", "物料清單", "bill of materials"],
        "example_utterances": ["打开 BOM"],
        "risk_level": "read",
        "sort_order": 130,
    },
    {
        "tool_id": "navigate_invoices",
        "name": "打开发票",
        "description": "打开应收发票",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/invoices",
        "args_schema": {"default_path": "/admin/invoices"},
        "keywords": ["发票", "發票", "应收", "應收", "invoice", "invoices", "ar"],
        "example_utterances": ["看看发票"],
        "risk_level": "read",
        "sort_order": 140,
    },
    {
        "tool_id": "navigate_scrap",
        "name": "打开报废原因",
        "description": "打开报废/缺陷原因",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/scrap-reasons",
        "args_schema": {"default_path": "/admin/scrap-reasons"},
        "keywords": ["报废", "報廢", "废品", "廢品", "scrap", "defect"],
        "example_utterances": ["报废原因"],
        "risk_level": "read",
        "sort_order": 150,
    },
    {
        "tool_id": "navigate_dashboard",
        "name": "打开仪表盘",
        "description": "打开分析仪表盘",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/dashboard",
        "args_schema": {"default_path": "/admin/dashboard"},
        "keywords": ["分析", "趋势", "趨勢", "dashboard", "analytics", "kpi"],
        "example_utterances": ["打开仪表盘"],
        "risk_level": "read",
        "sort_order": 160,
    },
    {
        "tool_id": "navigate_integrations",
        "name": "打开集成 / AI",
        "description": "打开集成与 AI 配置",
        "handler_key": "navigate",
        "http_method": "NAV",
        "api_path": "/admin/integrations",
        "args_schema": {"default_path": "/admin/integrations"},
        "keywords": [
            "配置ai",
            "配置AI",
            "ai设置",
            "AI設置",
            "集成",
            "整合",
            "integrations",
            "ai config",
        ],
        "example_utterances": ["去配置 AI"],
        "risk_level": "read",
        "sort_order": 170,
    },
]


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    if "assistant_api_tools" not in inspector.get_table_names():
        return

    now = datetime.now(timezone.utc)
    dialect = conn.dialect.name

    for tool_id, keywords in KEYWORD_UPDATES.items():
        payload = json.dumps(keywords, ensure_ascii=False) if dialect != "postgresql" else keywords
        if dialect == "postgresql":
            conn.execute(
                sa.text(
                    "UPDATE assistant_api_tools SET keywords = CAST(:kw AS jsonb), updated_at = :now "
                    "WHERE tool_id = :tid"
                ),
                {"kw": json.dumps(keywords, ensure_ascii=False), "now": now, "tid": tool_id},
            )
        else:
            conn.execute(
                sa.text(
                    "UPDATE assistant_api_tools SET keywords = :kw, updated_at = :now "
                    "WHERE tool_id = :tid"
                ),
                {"kw": payload, "now": now, "tid": tool_id},
            )

    existing = {
        r[0]
        for r in conn.execute(sa.text("SELECT tool_id FROM assistant_api_tools")).fetchall()
    }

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

    rows = []
    for s in NEW_TOOLS:
        if s["tool_id"] in existing:
            continue
        row = dict(s)
        if dialect != "postgresql":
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
    if "assistant_api_tools" not in inspector.get_table_names():
        return
    for t in NEW_TOOLS:
        conn.execute(
            sa.text("DELETE FROM assistant_api_tools WHERE tool_id = :tid"),
            {"tid": t["tool_id"]},
        )
