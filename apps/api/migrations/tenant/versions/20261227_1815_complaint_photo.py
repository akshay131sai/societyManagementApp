"""Add photo_url to complaints.

Revision ID: d5e6f7a8b9c0
Revises: c4d5e6f7a8b9
Create Date: 2026-12-27 18:15:00
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "d5e6f7a8b9c0"
down_revision = "c4d5e6f7a8b9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "complaints",
        sa.Column("photo_url", sa.String(length=500), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("complaints", "photo_url")
