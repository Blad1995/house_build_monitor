"""add mortgage rate periods"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a7b8c9d0e1f2"
down_revision: str | Sequence[str] | None = "f1a2b3c4d5e6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "mortgage_rate_periods",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("mortgage_id", sa.Integer(), nullable=False),
        sa.Column("effective_from", sa.Date(), nullable=False),
        sa.Column("effective_until", sa.Date(), nullable=False),
        sa.Column(
            "annual_interest_percent",
            sa.Numeric(precision=6, scale=3),
            nullable=False,
        ),
        sa.Column(
            "fixed_monthly_payment",
            sa.Numeric(precision=12, scale=2),
            nullable=False,
        ),
        sa.CheckConstraint(
            "effective_from <= effective_until",
            name="ck_mortgage_rate_periods_date_order",
        ),
        sa.CheckConstraint(
            "annual_interest_percent >= 0 AND annual_interest_percent <= 100",
            name="ck_mortgage_rate_periods_annual_interest_range",
        ),
        sa.CheckConstraint(
            "fixed_monthly_payment > 0",
            name="ck_mortgage_rate_periods_payment_positive",
        ),
        sa.ForeignKeyConstraint(
            ["mortgage_id"],
            ["mortgages.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("mortgage_rate_periods")
