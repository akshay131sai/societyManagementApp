"""Add two-step maintenance work approval columns to complaints.

Revision ID: e6f7a8b9c0d1
Revises: d5e6f7a8b9c0
Create Date: 2026-12-27 20:55:00
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "e6f7a8b9c0d1"
down_revision = "d5e6f7a8b9c0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("complaints", sa.Column("work_status", sa.String(length=30), nullable=True))
    op.add_column("complaints", sa.Column("work_notes", sa.Text(), nullable=True))
    op.add_column(
        "complaints",
        sa.Column("work_started_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "complaints",
        sa.Column("work_completed_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("complaints", "work_completed_at")
    op.drop_column("complaints", "work_started_at")
    op.drop_column("complaints", "work_notes")
    op.drop_column("complaints", "work_status")
