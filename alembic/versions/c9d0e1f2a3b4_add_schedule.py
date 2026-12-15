"""add schedule phases, trades, and budget links"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c9d0e1f2a3b4"
down_revision: str | Sequence[str] | None = "b8c9d0e1f2a3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_SCHEDULE_TABLE_ARGS = (
    sa.CheckConstraint(
        "length(trim(name)) > 0",
        name="ck_schedule_name_not_blank",
    ),
    sa.CheckConstraint(
        "sort_order >= 0",
        name="ck_schedule_sort_order_non_negative",
    ),
    sa.CheckConstraint(
        "planned_end >= planned_start",
        name="ck_schedule_planned_date_order",
    ),
    sa.CheckConstraint(
        "actual_end IS NULL OR actual_start IS NULL OR actual_end >= actual_start",
        name="ck_schedule_actual_date_order",
    ),
    sa.CheckConstraint(
        "status IN ('not_started', 'in_progress', 'done')",
        name="ck_schedule_status",
    ),
)


def upgrade() -> None:
    op.create_table(
        "schedule_phases",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.Column("planned_start", sa.Date(), nullable=False),
        sa.Column("planned_end", sa.Date(), nullable=False),
        sa.Column("actual_start", sa.Date(), nullable=True),
        sa.Column("actual_end", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        *_SCHEDULE_TABLE_ARGS,
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "schedule_trades",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("phase_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.Column("planned_start", sa.Date(), nullable=False),
        sa.Column("planned_end", sa.Date(), nullable=False),
        sa.Column("actual_start", sa.Date(), nullable=True),
        sa.Column("actual_end", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        *_SCHEDULE_TABLE_ARGS,
        sa.ForeignKeyConstraint(
            ["phase_id"],
            ["schedule_phases.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "schedule_phase_budget_links",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("phase_id", sa.Integer(), nullable=False),
        sa.Column("budget_item_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["phase_id"],
            ["schedule_phases.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["budget_item_id"],
            ["budget_items.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "phase_id",
            "budget_item_id",
            name="uq_schedule_phase_budget_links_phase_item",
        ),
    )
    op.create_table(
        "schedule_trade_budget_links",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("trade_id", sa.Integer(), nullable=False),
        sa.Column("budget_item_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["trade_id"],
            ["schedule_trades.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["budget_item_id"],
            ["budget_items.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "trade_id",
            "budget_item_id",
            name="uq_schedule_trade_budget_links_trade_item",
        ),
    )


def downgrade() -> None:
    op.drop_table("schedule_trade_budget_links")
    op.drop_table("schedule_phase_budget_links")
    op.drop_table("schedule_trades")
    op.drop_table("schedule_phases")
