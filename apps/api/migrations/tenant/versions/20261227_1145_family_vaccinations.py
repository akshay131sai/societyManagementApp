"""Add family_member_vaccinations table for infant (<5 yrs) tracking.

Revision ID: b3c4d5e6f7a8
Revises: a2b3c4d5e6f7
Create Date: 2026-12-27 11:45:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "b3c4d5e6f7a8"
down_revision: str | None = "a2b3c4d5e6f7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "family_member_vaccinations",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            nullable=False,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "family_member_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("family_members.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("vaccine_name", sa.String(length=120), nullable=False),
        sa.Column("dose_label", sa.String(length=60), nullable=True),
        sa.Column("due_date", sa.Date(), nullable=False),
        sa.Column("administered_date", sa.Date(), nullable=True),
        sa.Column("provider_name", sa.String(length=120), nullable=True),
        sa.Column("batch_number", sa.String(length=60), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("source", sa.String(length=30), nullable=False, server_default="MANUAL"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_fm_vaccinations_member", "family_member_vaccinations", ["family_member_id"]
    )
    op.create_index(
        "ix_fm_vaccinations_due", "family_member_vaccinations", ["due_date"]
    )


def downgrade() -> None:
    op.drop_index("ix_fm_vaccinations_due", table_name="family_member_vaccinations")
    op.drop_index("ix_fm_vaccinations_member", table_name="family_member_vaccinations")
    op.drop_table("family_member_vaccinations")
