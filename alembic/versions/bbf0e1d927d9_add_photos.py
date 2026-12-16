"""add photos"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "bbf0e1d927d9"
down_revision: str | Sequence[str] | None = "c9d0e1f2a3b4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "photos",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("description", sa.String(length=2000), nullable=True),
        sa.Column("place", sa.String(length=100), nullable=True),
        sa.Column("phase_id", sa.Integer(), nullable=True),
        sa.Column("trade_id", sa.Integer(), nullable=True),
        sa.Column("original_key", sa.Text(), nullable=False),
        sa.Column("display_key", sa.Text(), nullable=False),
        sa.Column("content_type", sa.String(length=100), nullable=False),
        sa.Column("display_width", sa.Integer(), nullable=False),
        sa.Column("display_height", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.CheckConstraint("kind IN ('photo')", name="ck_photos_kind"),
        sa.CheckConstraint(
            "description IS NULL OR length(trim(description)) > 0",
            name="ck_photos_description_not_blank",
        ),
        sa.CheckConstraint("display_height > 0", name="ck_photos_display_height_positive"),
        sa.CheckConstraint("display_width > 0", name="ck_photos_display_width_positive"),
        sa.CheckConstraint(
            "length(trim(content_type)) > 0",
            name="ck_photos_content_type_not_blank",
        ),
        sa.CheckConstraint(
            "length(trim(display_key)) > 0",
            name="ck_photos_display_key_not_blank",
        ),
        sa.CheckConstraint("length(trim(name)) > 0", name="ck_photos_name_not_blank"),
        sa.CheckConstraint(
            "length(trim(original_key)) > 0",
            name="ck_photos_original_key_not_blank",
        ),
        sa.CheckConstraint(
            "place IS NULL OR length(trim(place)) > 0",
            name="ck_photos_place_not_blank",
        ),
        sa.CheckConstraint(
            "trade_id IS NULL OR phase_id IS NOT NULL",
            name="ck_photos_trade_requires_phase",
        ),
        sa.ForeignKeyConstraint(
            ["phase_id"],
            ["schedule_phases.id"],
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["trade_id"],
            ["schedule_trades.id"],
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("photos", schema=None) as batch_op:
        batch_op.create_index("ix_photos_phase_id", ["phase_id"], unique=False)
        batch_op.create_index("ix_photos_place", ["place"], unique=False)
        batch_op.create_index("ix_photos_trade_id", ["trade_id"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("photos", schema=None) as batch_op:
        batch_op.drop_index("ix_photos_trade_id")
        batch_op.drop_index("ix_photos_place")
        batch_op.drop_index("ix_photos_phase_id")

    op.drop_table("photos")
