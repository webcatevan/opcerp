"""Create vw_agent_* read-only views for opcerp-agent Text2SQL.

Revision ID: 115
Revises: 114
"""
from alembic import op

revision = "115"
down_revision = "114"
branch_labels = None
depends_on = None


VIEWS: dict[str, str] = {
    "vw_agent_customers": """
        CREATE OR REPLACE VIEW vw_agent_customers AS
        SELECT
            c.id AS customer_id,
            c.customer_number,
            c.company_name,
            c.email,
            c.status,
            c.created_at
        FROM customers c
    """,
    "vw_agent_quotes": """
        CREATE OR REPLACE VIEW vw_agent_quotes AS
        SELECT
            q.id AS quote_id,
            q.quote_number,
            q.product_name,
            q.customer_name,
            q.status,
            q.total_price,
            q.created_at,
            q.expires_at
        FROM quotes q
    """,
    "vw_agent_quote_lines": """
        CREATE OR REPLACE VIEW vw_agent_quote_lines AS
        SELECT
            ql.id AS quote_line_id,
            ql.quote_id,
            COALESCE(ql.description, ql.product_name) AS description,
            ql.quantity AS qty,
            ql.unit_price,
            ql.total
        FROM quote_lines ql
    """,
    "vw_agent_sales_orders": """
        CREATE OR REPLACE VIEW vw_agent_sales_orders AS
        SELECT
            so.id AS order_id,
            so.order_number,
            so.customer_name,
            so.customer_name AS customer,
            so.status,
            so.fulfillment_status,
            so.grand_total AS total,
            so.grand_total AS amount,
            so.created_at AS order_date,
            so.product_name,
            so.tracking_number,
            so.shipped_at
        FROM sales_orders so
        WHERE so.status IS DISTINCT FROM 'cancelled'
    """,
    "vw_agent_sales_order_lines": """
        CREATE OR REPLACE VIEW vw_agent_sales_order_lines AS
        SELECT
            sol.id AS line_id,
            sol.sales_order_id AS order_id,
            p.sku,
            COALESCE(sol.description, p.name) AS product_name,
            sol.quantity AS qty,
            sol.shipped_quantity AS shipped_qty,
            sol.total
        FROM sales_order_lines sol
        LEFT JOIN products p ON p.id = sol.product_id
    """,
    "vw_agent_shipments": """
        CREATE OR REPLACE VIEW vw_agent_shipments AS
        SELECT
            se.id AS shipment_id,
            se.sales_order_id AS order_id,
            se.tracking_number,
            COALESCE(se.event_timestamp, se.created_at) AS shipped_at,
            se.event_type AS status,
            se.carrier,
            so.order_number,
            so.customer_name,
            so.product_name
        FROM shipping_events se
        LEFT JOIN sales_orders so ON so.id = se.sales_order_id
    """,
    "vw_agent_items": """
        CREATE OR REPLACE VIEW vw_agent_items AS
        SELECT
            p.id AS item_id,
            p.sku,
            p.name,
            p.item_type,
            p.unit,
            CASE WHEN p.active THEN 'active' ELSE 'inactive' END AS status
        FROM products p
    """,
    "vw_agent_inventory_balances": """
        CREATE OR REPLACE VIEW vw_agent_inventory_balances AS
        SELECT
            i.product_id AS item_id,
            p.sku,
            p.name AS item_name,
            i.on_hand_quantity AS on_hand,
            i.available_quantity AS available,
            i.allocated_quantity AS reserved,
            loc.code AS location_code,
            i.updated_at
        FROM inventory i
        JOIN products p ON p.id = i.product_id
        LEFT JOIN inventory_locations loc ON loc.id = i.location_id
    """,
    "vw_agent_locations": """
        CREATE OR REPLACE VIEW vw_agent_locations AS
        SELECT
            loc.id AS location_id,
            loc.code,
            loc.name
        FROM inventory_locations loc
        WHERE COALESCE(loc.active, true) = true
    """,
}


def upgrade() -> None:
    for sql in VIEWS.values():
        op.execute(sql)


def downgrade() -> None:
    for name in VIEWS:
        op.execute(f"DROP VIEW IF EXISTS {name}")
