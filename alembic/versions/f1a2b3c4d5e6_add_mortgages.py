"""add mortgages, drawdowns, and payment marks"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f1a2b3c4d5e6"
down_revision: str | Sequence[str] | None = "566e938c2b1a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "mortgages",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("lender", sa.String(length=200), nullable=False),
        sa.Column(
            "contract_principal",
            sa.Numeric(precision=12, scale=2),
            nullable=False,
        ),
        sa.Column(
            "annual_interest_percent",
            sa.Numeric(precision=6, scale=3),
            nullable=False,
        ),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("repayment_start_date", sa.Date(), nullable=False),
        sa.Column("term_months", sa.Integer(), nullable=False),
        sa.Column("note", sa.String(length=2000), nullable=True),
        sa.CheckConstraint(
            "length(trim(name)) > 0",
            name="ck_mortgages_name_not_blank",
        ),
        sa.CheckConstraint(
            "length(trim(lender)) > 0",
            name="ck_mortgages_lender_not_blank",
        ),
        sa.CheckConstraint(
            "contract_principal > 0",
            name="ck_mortgages_contract_principal_positive",
        ),
        sa.CheckConstraint(
            "annual_interest_percent >= 0 AND annual_interest_percent <= 100",
            name="ck_mortgages_annual_interest_range",
        ),
        sa.CheckConstraint(
            "term_months >= 1 AND term_months <= 600",
            name="ck_mortgages_term_months_range",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "mortgage_drawdowns",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("mortgage_id", sa.Integer(), nullable=False),
        sa.Column("drawn_on", sa.Date(), nullable=False),
        sa.Column("amount", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("note", sa.String(length=2000), nullable=True),
        sa.CheckConstraint(
            "amount > 0",
            name="ck_mortgage_drawdowns_amount_positive",
        ),
        sa.ForeignKeyConstraint(
            ["mortgage_id"],
            ["mortgages.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "mortgage_payments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("mortgage_id", sa.Integer(), nullable=False),
        sa.Column("period_date", sa.Date(), nullable=False),
        sa.Column("paid_on", sa.Date(), nullable=False),
        sa.ForeignKeyConstraint(
            ["mortgage_id"],
            ["mortgages.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "mortgage_id",
            "period_date",
            name="uq_mortgage_payments_mortgage_period",
        ),
    )


def downgrade() -> None:
    op.drop_table("mortgage_payments")
    op.drop_table("mortgage_drawdowns")
    op.drop_table("mortgages")
