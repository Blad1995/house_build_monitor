"""add floor_plans"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c3d4e5f6a7b8"
down_revision: str | Sequence[str] | None = "bbf0e1d927d9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "floor_plans",
        sa.Column("floor_id", sa.String(length=32), nullable=False),
        sa.Column("document", sa.JSON(), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "floor_id IN ('ground', 'upper')",
            name="ck_floor_plans_floor_id",
        ),
        sa.PrimaryKeyConstraint("floor_id"),
    )


def downgrade() -> None:
    op.drop_table("floor_plans")