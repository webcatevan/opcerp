"""BOM <-> routing one-way sync: link a BOM to a routing

Revision ID: 107
Revises: 106
Create Date: 2026-12-06

Adds, all nullable, to ``boms``:

- routing_id: the routing this BOM is derived from. NULL means the BOM is
  independent (lines are edited by hand, as before). Non-NULL means the BOM
  lines are generated from that routing's operation materials and must not
  be edited directly.
- routing_synced_at: when the lines were last generated from the routing.
- routing_sync_error: why the last generation failed (e.g. mixed units for
  the same component). NULL when the BOM is in sync.

ADD COLUMN only (nullable, no backfill): safe on the live brownfield.
Inspector-guarded and idempotent, so a rerun is a no-op.

Downgrade: drop the columns (never run on the live DB).
"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "107"
down_revision = "106"
branch_labels = None
depends_on = None


def _existing_columns(bind, table: str) -> set[str]:
    return {c["name"] for c in sa.inspect(bind).get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    existing = _existing_columns(bind, "boms")

    if "routing_id" not in existing:
        op.add_column("boms", sa.Column("routing_id", sa.Integer(), nullable=True))
        op.create_index("ix_boms_routing_id", "boms", ["routing_id"])
        op.create_foreign_key(
            "fk_boms_routing_id",
            "boms",
            "routings",
            ["routing_id"],
            ["id"],
            ondelete="SET NULL",
        )
    if "routing_synced_at" not in existing:
        op.add_column("boms", sa.Column("routing_synced_at", sa.DateTime(), nullable=True))
    if "routing_sync_error" not in existing:
        op.add_column("boms", sa.Column("routing_sync_error", sa.Text(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    existing = _existing_columns(bind, "boms")

    if "routing_sync_error" in existing:
        op.drop_column("boms", "routing_sync_error")
    if "routing_synced_at" in existing:
        op.drop_column("boms", "routing_synced_at")
    if "routing_id" in existing:
        op.drop_constraint("fk_boms_routing_id", "boms", type_="foreignkey")
        op.drop_index("ix_boms_routing_id", table_name="boms")
        op.drop_column("boms", "routing_id")
