"""Expense invoices and line items."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261206_expense"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "invoices",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("category", sa.String(length=200), nullable=False),
        sa.Column("note", sa.String(length=2000), nullable=True),
        sa.Column("price_without_vat", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("vat_rate_percent", sa.Numeric(precision=5, scale=2), nullable=False),
        sa.Column("paid_amount", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column(
            "mortgage_can_cover",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
        sa.Column("payment_date", sa.Date(), nullable=True),
        sa.CheckConstraint(
            "length(trim(category)) > 0",
            name="ck_invoices_category_not_blank",
        ),
        sa.CheckConstraint("price_without_vat >= 0", name="ck_invoices_net_non_negative"),
        sa.CheckConstraint("vat_rate_percent >= 0", name="ck_invoices_vat_non_negative"),
        sa.CheckConstraint("paid_amount >= 0", name="ck_invoices_paid_non_negative"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "invoice_lines",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("invoice_id", sa.Integer(), nullable=False),
        sa.Column("label", sa.String(length=200), nullable=False),
        sa.Column("price_without_vat", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.CheckConstraint(
            "length(trim(label)) > 0",
            name="ck_invoice_lines_label_not_blank",
        ),
        sa.CheckConstraint(
            "price_without_vat >= 0",
            name="ck_invoice_lines_net_non_negative",
        ),
        sa.ForeignKeyConstraint(
            ["invoice_id"],
            ["invoices.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("invoice_lines")
    op.drop_table("invoices")
