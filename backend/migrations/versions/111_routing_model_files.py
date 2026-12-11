"""Routing modeling / CAD file attachments.

Revision ID: 111
Revises: 110
"""
from alembic import op
import sqlalchemy as sa


revision = "111"
down_revision = "110"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    if "routing_model_files" in inspector.get_table_names():
        return

    op.create_table(
        "routing_model_files",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "routing_id",
            sa.Integer(),
            sa.ForeignKey("routings.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("file_name", sa.String(length=255), nullable=False),
        sa.Column("original_file_name", sa.String(length=255), nullable=True),
        sa.Column("file_path", sa.String(length=500), nullable=False),
        sa.Column("file_size", sa.Integer(), nullable=True),
        sa.Column("mime_type", sa.String(length=100), nullable=True),
        sa.Column("file_format", sa.String(length=20), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("uploaded_by", sa.String(length=100), nullable=True),
        sa.Column(
            "uploaded_at",
            sa.DateTime(),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
    )
    op.create_index("ix_routing_model_files_id", "routing_model_files", ["id"])
    op.create_index(
        "ix_routing_model_files_routing_id",
        "routing_model_files",
        ["routing_id"],
    )


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    if "routing_model_files" not in inspector.get_table_names():
        return
    op.drop_index("ix_routing_model_files_routing_id", table_name="routing_model_files")
    op.drop_index("ix_routing_model_files_id", table_name="routing_model_files")
    op.drop_table("routing_model_files")
