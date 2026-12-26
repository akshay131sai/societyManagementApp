"""utility auto sync flags on societies

Revision ID: a2b4c6d8e0f1
Revises: 93871550da8a
Create Date: 2026-12-26 19:42:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a2b4c6d8e0f1"
down_revision: str | None = "93871550da8a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "societies",
        sa.Column("water_auto_sync_enabled", sa.Boolean(), server_default="false", nullable=False),
    )
    op.add_column(
        "societies",
        sa.Column(
            "electricity_auto_sync_enabled", sa.Boolean(), server_default="false", nullable=False
        ),
    )
    op.add_column(
        "societies",
        sa.Column("gas_auto_sync_enabled", sa.Boolean(), server_default="false", nullable=False),
    )


def downgrade() -> None:
    op.drop_column("societies", "gas_auto_sync_enabled")
    op.drop_column("societies", "electricity_auto_sync_enabled")
    op.drop_column("societies", "water_auto_sync_enabled")
