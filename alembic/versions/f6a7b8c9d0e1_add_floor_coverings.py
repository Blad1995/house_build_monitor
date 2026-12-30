"""add floor coverings library"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f6a7b8c9d0e1"
down_revision: str | Sequence[str] | None = "e4f5a6b7c8d9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "floor_coverings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("original_key", sa.Text(), nullable=False),
        sa.Column("content_type", sa.String(length=100), nullable=False),
        sa.Column("display_width", sa.Integer(), nullable=False),
        sa.Column("display_height", sa.Integer(), nullable=False),
        sa.Column("tile_width_mm", sa.Integer(), nullable=False),
        sa.Column("tile_height_mm", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "length(trim(name)) > 0",
            name="ck_floor_coverings_name_not_blank",
        ),
        sa.CheckConstraint(
            "length(trim(original_key)) > 0",
            name="ck_floor_coverings_original_key_not_blank",
        ),
        sa.CheckConstraint(
            "length(trim(content_type)) > 0",
            name="ck_floor_coverings_content_type_not_blank",
        ),
        sa.CheckConstraint(
            "display_width > 0",
            name="ck_floor_coverings_display_width_positive",
        ),
        sa.CheckConstraint(
            "display_height > 0",
            name="ck_floor_coverings_display_height_positive",
        ),
        sa.CheckConstraint(
            "tile_width_mm > 0",
            name="ck_floor_coverings_tile_width_positive",
        ),
        sa.CheckConstraint(
            "tile_height_mm > 0",
            name="ck_floor_coverings_tile_height_positive",
        ),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("floor_coverings")
