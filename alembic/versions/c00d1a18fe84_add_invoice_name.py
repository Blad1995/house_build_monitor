"""Add invoice name column."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c00d1a18fe84"
down_revision: str | Sequence[str] | None = "20261206_expense"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("invoices", schema=None) as batch_op:
        batch_op.add_column(sa.Column("name", sa.String(length=200), nullable=True))

    op.execute("UPDATE invoices SET name = category WHERE name IS NULL")

    with op.batch_alter_table("invoices", schema=None) as batch_op:
        batch_op.alter_column("name", existing_type=sa.String(length=200), nullable=False)
        batch_op.create_check_constraint(
            "ck_invoices_name_not_blank",
            "length(trim(name)) > 0",
        )


def downgrade() -> None:
    with op.batch_alter_table("invoices", schema=None) as batch_op:
        batch_op.drop_constraint("ck_invoices_name_not_blank", type_="check")
        batch_op.drop_column("name")
