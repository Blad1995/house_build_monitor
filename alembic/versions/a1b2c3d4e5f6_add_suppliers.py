"""Add suppliers table and invoice supplier_id."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a1b2c3d4e5f6"
down_revision: str | Sequence[str] | None = "c00d1a18fe84"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "suppliers",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("telephone", sa.String(length=50), nullable=True),
        sa.Column("bank_account_number", sa.String(length=50), nullable=False),
        sa.CheckConstraint("length(trim(name)) > 0", name="ck_suppliers_name_not_blank"),
        sa.CheckConstraint(
            "length(trim(bank_account_number)) > 0",
            name="ck_suppliers_bank_account_not_blank",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("invoices", schema=None) as batch_op:
        batch_op.add_column(sa.Column("supplier_id", sa.Integer(), nullable=True))
        batch_op.create_foreign_key(
            "fk_invoices_supplier_id_suppliers",
            "suppliers",
            ["supplier_id"],
            ["id"],
            ondelete="RESTRICT",
        )


def downgrade() -> None:
    with op.batch_alter_table("invoices", schema=None) as batch_op:
        batch_op.drop_constraint("fk_invoices_supplier_id_suppliers", type_="foreignkey")
        batch_op.drop_column("supplier_id")
    op.drop_table("suppliers")
