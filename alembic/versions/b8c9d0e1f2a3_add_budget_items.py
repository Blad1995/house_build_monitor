"""add budget items and links"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b8c9d0e1f2a3"
down_revision: str | Sequence[str] | None = "a7b8c9d0e1f2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "budget_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("category", sa.String(length=200), nullable=False),
        sa.Column("note", sa.String(length=2000), nullable=True),
        sa.Column(
            "planned_price",
            sa.Numeric(precision=12, scale=2),
            nullable=False,
        ),
        sa.CheckConstraint(
            "length(trim(name)) > 0",
            name="ck_budget_items_name_not_blank",
        ),
        sa.CheckConstraint(
            "length(trim(category)) > 0",
            name="ck_budget_items_category_not_blank",
        ),
        sa.CheckConstraint(
            "planned_price >= 0",
            name="ck_budget_items_planned_non_negative",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "budget_item_links",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("budget_item_id", sa.Integer(), nullable=False),
        sa.Column("invoice_id", sa.Integer(), nullable=False),
        sa.Column("invoice_line_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(
            ["budget_item_id"],
            ["budget_items.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["invoice_id"],
            ["invoices.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["invoice_line_id"],
            ["invoice_lines.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "uq_budget_links_line",
        "budget_item_links",
        ["invoice_line_id"],
        unique=True,
        sqlite_where=sa.text("invoice_line_id IS NOT NULL"),
        postgresql_where=sa.text("invoice_line_id IS NOT NULL"),
    )
    op.create_index(
        "uq_budget_links_header",
        "budget_item_links",
        ["invoice_id"],
        unique=True,
        sqlite_where=sa.text("invoice_line_id IS NULL"),
        postgresql_where=sa.text("invoice_line_id IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("uq_budget_links_header", table_name="budget_item_links")
    op.drop_index("uq_budget_links_line", table_name="budget_item_links")
    op.drop_table("budget_item_links")
    op.drop_table("budget_items")
