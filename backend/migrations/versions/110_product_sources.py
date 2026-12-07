"""Product purchase sources (Taobao / vendor listings).

Revision ID: 110
Revises: 109
"""
from alembic import op
import sqlalchemy as sa


revision = "110"
down_revision = "109"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    if "product_sources" in inspector.get_table_names():
        return

    op.create_table(
        "product_sources",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("product_id", sa.Integer(), sa.ForeignKey("products.id", ondelete="CASCADE"), nullable=False),
        sa.Column("vendor_id", sa.Integer(), sa.ForeignKey("vendors.id", ondelete="SET NULL"), nullable=True),
        sa.Column("channel", sa.String(length=30), nullable=False, server_default="taobao"),
        sa.Column("shop_name", sa.String(length=200), nullable=True),
        sa.Column("product_title", sa.String(length=500), nullable=True),
        sa.Column("product_url", sa.String(length=1000), nullable=True),
        sa.Column("shop_url", sa.String(length=1000), nullable=True),
        sa.Column("vendor_sku", sa.String(length=100), nullable=True),
        sa.Column("unit_cost", sa.Numeric(18, 4), nullable=True),
        sa.Column("currency_code", sa.String(length=10), nullable=False, server_default="CNY"),
        sa.Column("min_order_qty", sa.Numeric(18, 4), nullable=True),
        sa.Column("lead_time_days", sa.Integer(), nullable=True),
        sa.Column("is_preferred", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="100"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )
    op.create_index("ix_product_sources_id", "product_sources", ["id"])
    op.create_index("ix_product_sources_product_id", "product_sources", ["product_id"])
    op.create_index("ix_product_sources_vendor_id", "product_sources", ["vendor_id"])
    op.create_index("ix_product_sources_channel", "product_sources", ["channel"])


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    if "product_sources" not in inspector.get_table_names():
        return
    op.drop_index("ix_product_sources_channel", table_name="product_sources")
    op.drop_index("ix_product_sources_vendor_id", table_name="product_sources")
    op.drop_index("ix_product_sources_product_id", table_name="product_sources")
    op.drop_index("ix_product_sources_id", table_name="product_sources")
    op.drop_table("product_sources")
