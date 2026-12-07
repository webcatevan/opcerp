"""Add OpenAI-compatible AI provider fields for DeepSeek / Bailian / Volcano.

Revision ID: 108
Revises: 107
"""
from alembic import op
import sqlalchemy as sa


revision = "108"
down_revision = "107"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    columns = {c["name"] for c in inspector.get_columns("company_settings")}

    if "ai_openai_base_url" not in columns:
        op.add_column(
            "company_settings",
            sa.Column("ai_openai_base_url", sa.String(length=255), nullable=True),
        )
    if "ai_openai_model" not in columns:
        op.add_column(
            "company_settings",
            sa.Column("ai_openai_model", sa.String(length=100), nullable=True),
        )

    # Provider codes like openai_compatible need a bit more room than 20.
    op.alter_column(
        "company_settings",
        "ai_provider",
        existing_type=sa.String(length=20),
        type_=sa.String(length=40),
        existing_nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        "company_settings",
        "ai_provider",
        existing_type=sa.String(length=40),
        type_=sa.String(length=20),
        existing_nullable=True,
    )
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    columns = {c["name"] for c in inspector.get_columns("company_settings")}
    if "ai_openai_model" in columns:
        op.drop_column("company_settings", "ai_openai_model")
    if "ai_openai_base_url" in columns:
        op.drop_column("company_settings", "ai_openai_base_url")
