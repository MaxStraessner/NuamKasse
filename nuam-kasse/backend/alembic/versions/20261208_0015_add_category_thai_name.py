"""Add an optional Thai name to categories."""

import sqlalchemy as sa
from alembic import op


revision = "20261208_0015"
down_revision = "20260918_0014"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("categories", sa.Column("name_thai", sa.String(100), nullable=True))


def downgrade() -> None:
    op.drop_column("categories", "name_thai")
