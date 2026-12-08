"""Add equipment_items catalog table."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d4e5f6a7b8c9"
down_revision: str | Sequence[str] | None = "b7c8d9e0f1a2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "equipment_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("room", sa.String(length=50), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("website", sa.String(length=2048), nullable=True),
        sa.Column("price", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("note", sa.String(length=2000), nullable=True),
        sa.Column("item_type", sa.String(length=100), nullable=True),
        sa.CheckConstraint(
            "length(trim(name)) > 0",
            name="ck_equipment_items_name_not_blank",
        ),
        sa.CheckConstraint(
            "price IS NULL OR price >= 0",
            name="ck_equipment_items_price_non_negative",
        ),
        sa.CheckConstraint(
            "item_type IS NULL OR length(trim(item_type)) > 0",
            name="ck_equipment_items_item_type_not_blank",
        ),
        sa.CheckConstraint(
            "status IN ('idea', 'shortlist', 'favorite', 'bought', 'rejected')",
            name="ck_equipment_items_status",
        ),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("equipment_items")
