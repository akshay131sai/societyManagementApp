"""utility integrations (gas, flat meters, configs, sync logs)

Revision ID: f1a2b3c4d5e6
Revises: e7b3d5a1c9f2
Create Date: 2026-12-26 19:42:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "f1a2b3c4d5e6"
down_revision: str | None = "e7b3d5a1c9f2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Add source & external_ref to existing reading tables
    for tbl in ("water_readings", "electricity_readings"):
        op.add_column(
            tbl,
            sa.Column("source", sa.String(length=20), server_default="MANUAL", nullable=False),
        )
        op.add_column(tbl, sa.Column("external_ref", sa.String(length=120), nullable=True))

    # Gas readings table (mirrors water_readings)
    op.create_table(
        "gas_readings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "flat_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("flats.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("reading_date", sa.Date(), nullable=False),
        sa.Column("period_key", sa.String(length=20), nullable=True),
        sa.Column("previous_reading", sa.Numeric(14, 3), nullable=True),
        sa.Column("current_reading", sa.Numeric(14, 3), nullable=False),
        sa.Column(
            "consumption",
            sa.Numeric(14, 3),
            sa.Computed("current_reading - COALESCE(previous_reading, 0)", persisted=True),
            nullable=False,
        ),
        sa.Column("meter_number", sa.String(length=40), nullable=True),
        sa.Column("source", sa.String(length=20), server_default="MANUAL", nullable=False),
        sa.Column("external_ref", sa.String(length=120), nullable=True),
        sa.Column("remarks", sa.Text(), nullable=True),
        sa.Column(
            "recorded_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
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
        sa.UniqueConstraint("flat_id", "reading_date", name="uq_gas_readings_gas_flat_date"),
        sa.CheckConstraint("current_reading >= 0", name="ck_gas_readings_reading_non_negative"),
        sa.CheckConstraint(
            "previous_reading IS NULL OR current_reading >= previous_reading",
            name="ck_gas_readings_monotonic",
        ),
    )
    op.create_index("ix_gas_flat_date", "gas_readings", ["flat_id", "reading_date"])
    op.create_index("ix_gas_period", "gas_readings", ["period_key"])

    # Flat meters mapping (supports multiple meters per flat across utilities)
    op.create_table(
        "flat_meters",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "flat_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("flats.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("utility_type", sa.String(length=20), nullable=False),
        sa.Column("meter_number", sa.String(length=60), nullable=False),
        sa.Column("label", sa.String(length=80), nullable=True),
        sa.Column("unit", sa.String(length=20), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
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
        sa.UniqueConstraint(
            "utility_type", "meter_number", name="ux_flat_meters_type_number"
        ),
        sa.CheckConstraint(
            "utility_type IN ('WATER', 'ELECTRICITY', 'GAS')",
            name="ck_flat_meters_utility_type",
        ),
    )
    op.create_index("ix_flat_meters_flat", "flat_meters", ["flat_id"])

    # Per-utility integration configuration
    op.create_table(
        "utility_integration_configs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("utility_type", sa.String(length=20), nullable=False, unique=True),
        sa.Column("mode", sa.String(length=20), server_default="MANUAL", nullable=False),
        sa.Column("adapter", sa.String(length=40), server_default="GENERIC_REST", nullable=False),
        sa.Column("endpoint_url", sa.String(length=500), nullable=True),
        sa.Column("auth_type", sa.String(length=20), server_default="NONE", nullable=False),
        sa.Column(
            "auth_header",
            sa.String(length=80),
            server_default="Authorization",
            nullable=True,
        ),
        sa.Column("auth_secret", sa.Text(), nullable=True),
        sa.Column("webhook_secret", sa.String(length=120), nullable=True),
        sa.Column("field_mapping", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "sync_frequency", sa.String(length=20), server_default="DAILY", nullable=False
        ),
        sa.Column("is_enabled", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_sync_status", sa.String(length=20), nullable=True),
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
        sa.CheckConstraint(
            "utility_type IN ('WATER', 'ELECTRICITY', 'GAS')",
            name="ck_utility_cfg_type",
        ),
        sa.CheckConstraint(
            "mode IN ('MANUAL', 'AUTO', 'HYBRID')",
            name="ck_utility_cfg_mode",
        ),
        sa.CheckConstraint(
            "auth_type IN ('NONE', 'BEARER', 'API_KEY', 'BASIC')",
            name="ck_utility_cfg_auth_type",
        ),
        sa.CheckConstraint(
            "sync_frequency IN ('HOURLY', 'DAILY', 'MONTHLY')",
            name="ck_utility_cfg_freq",
        ),
    )

    # Sync audit logs
    op.create_table(
        "utility_sync_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("utility_type", sa.String(length=20), nullable=False),
        sa.Column("trigger", sa.String(length=20), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("records_received", sa.Integer(), server_default="0", nullable=False),
        sa.Column("records_saved", sa.Integer(), server_default="0", nullable=False),
        sa.Column("records_skipped", sa.Integer(), server_default="0", nullable=False),
        sa.Column("records_failed", sa.Integer(), server_default="0", nullable=False),
        sa.Column("error_details", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_utility_sync_logs_type_started", "utility_sync_logs", ["utility_type", "started_at"]
    )


def downgrade() -> None:
    op.drop_index("ix_utility_sync_logs_type_started", table_name="utility_sync_logs")
    op.drop_table("utility_sync_logs")
    op.drop_table("utility_integration_configs")
    op.drop_index("ix_flat_meters_flat", table_name="flat_meters")
    op.drop_table("flat_meters")
    op.drop_index("ix_gas_period", table_name="gas_readings")
    op.drop_index("ix_gas_flat_date", table_name="gas_readings")
    op.drop_table("gas_readings")
    for tbl in ("electricity_readings", "water_readings"):
        op.drop_column(tbl, "external_ref")
        op.drop_column(tbl, "source")
