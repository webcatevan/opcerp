"""Add weight_unit to company_settings (oz | g).

Revision ID: 112
Revises: 111
"""
from alembic import op
import sqlalchemy as sa


revision = "112"
down_revision = "111"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    cols = {c["name"] for c in inspector.get_columns("company_settings")}
    if "weight_unit" in cols:
        return

    op.add_column(
        "company_settings",
        sa.Column(
            "weight_unit",
            sa.String(length=5),
            nullable=True,
            server_default="oz",
        ),
    )
    op.execute("UPDATE company_settings SET weight_unit = 'oz' WHERE weight_unit IS NULL")


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    cols = {c["name"] for c in inspector.get_columns("company_settings")}
    if "weight_unit" not in cols:
        return
    op.drop_column("company_settings", "weight_unit")
