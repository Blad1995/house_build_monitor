"""drop photo display_key"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e4f5a6b7c8d9"
down_revision: str | Sequence[str] | None = "c3d4e5f6a7b8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("photos", schema=None) as batch_op:
        batch_op.drop_constraint("ck_photos_display_key_not_blank", type_="check")
        batch_op.drop_column("display_key")


def downgrade() -> None:
    with op.batch_alter_table("photos", schema=None) as batch_op:
        batch_op.add_column(sa.Column("display_key", sa.Text(), nullable=False, server_default="-"))
        batch_op.create_check_constraint(
            "ck_photos_display_key_not_blank",
            "length(trim(display_key)) > 0",
        )
