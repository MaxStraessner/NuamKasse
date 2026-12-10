"""Store category name visibility on each user account."""

import sqlalchemy as sa
from alembic import op


revision = "20261210_0016"
down_revision = "20261208_0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("show_german_category_names", sa.Boolean(), nullable=False, server_default=sa.true()),
    )
    op.add_column(
        "users",
        sa.Column("show_thai_category_names", sa.Boolean(), nullable=False, server_default=sa.true()),
    )


def downgrade() -> None:
    op.drop_column("users", "show_thai_category_names")
    op.drop_column("users", "show_german_category_names")
