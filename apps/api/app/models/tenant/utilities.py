"""Water and electricity readings.

``consumption`` is a **generated column**, so it can never disagree with the
readings it derives from — not via a repository that forgets, not via a
correction applied to only one of the two numbers.

The monotonic ``CHECK`` catches a transposed meter entry at write time rather
than as a negative charge on a resident's bill.
"""

from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Computed,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import TenantBase, TimestampMixin, UUIDPrimaryKeyMixin


class _ReadingMixin:
    reading_date: Mapped[date] = mapped_column(Date, nullable=False)
    period_key: Mapped[str | None] = mapped_column(String(20))
    """Which billing period this reading belongs to. Set by the reader UI so a
    late-entered reading still lands in the right bill."""

    previous_reading: Mapped[Decimal | None] = mapped_column(Numeric(14, 3))
    current_reading: Mapped[Decimal] = mapped_column(Numeric(14, 3), nullable=False)

    meter_number: Mapped[str | None] = mapped_column(String(40))
    source: Mapped[str] = mapped_column(String(20), nullable=False, server_default="MANUAL")
    external_ref: Mapped[str | None] = mapped_column(String(120))
    remarks: Mapped[str | None] = mapped_column(Text)


class WaterReading(_ReadingMixin, UUIDPrimaryKeyMixin, TimestampMixin, TenantBase):
    __tablename__ = "water_readings"

    flat_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("flats.id", ondelete="CASCADE"), nullable=False
    )
    consumption: Mapped[Decimal] = mapped_column(
        Numeric(14, 3),
        Computed("current_reading - COALESCE(previous_reading, 0)", persisted=True),
    )
    recorded_by: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL")
    )

    flat: Mapped["object"] = relationship("Flat", lazy="selectin")

    __table_args__ = (
        # Named per table: a unique constraint is backed by an index, and index
        # names live in the schema namespace, not the table's.
        UniqueConstraint("flat_id", "reading_date", name="water_flat_date"),
        CheckConstraint("current_reading >= 0", name="reading_non_negative"),
        CheckConstraint(
            "previous_reading IS NULL OR current_reading >= previous_reading",
            name="monotonic",
        ),
        Index("ix_water_flat_date", "flat_id", "reading_date"),
        Index("ix_water_period", "period_key"),
    )

    def __repr__(self) -> str:
        return f"<WaterReading {self.reading_date} {self.consumption}>"


class ElectricityReading(_ReadingMixin, UUIDPrimaryKeyMixin, TimestampMixin, TenantBase):
    __tablename__ = "electricity_readings"

    flat_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("flats.id", ondelete="CASCADE"), nullable=False
    )
    consumption: Mapped[Decimal] = mapped_column(
        Numeric(14, 3),
        Computed("current_reading - COALESCE(previous_reading, 0)", persisted=True),
    )
    amount: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    """Set when the society is billed by the utility and passes the amount
    through rather than applying its own tariff."""

    recorded_by: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL")
    )

    flat: Mapped["object"] = relationship("Flat", lazy="selectin")

    __table_args__ = (
        UniqueConstraint("flat_id", "reading_date", name="electricity_flat_date"),
        CheckConstraint("current_reading >= 0", name="reading_non_negative"),
        CheckConstraint(
            "previous_reading IS NULL OR current_reading >= previous_reading",
            name="monotonic",
        ),
        CheckConstraint("amount IS NULL OR amount >= 0", name="amount_non_negative"),
        Index("ix_elec_flat_date", "flat_id", "reading_date"),
        Index("ix_elec_period", "period_key"),
    )

    def __repr__(self) -> str:
        return f"<ElectricityReading {self.reading_date} {self.consumption}>"


class GasReading(_ReadingMixin, UUIDPrimaryKeyMixin, TimestampMixin, TenantBase):
    __tablename__ = "gas_readings"

    flat_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("flats.id", ondelete="CASCADE"), nullable=False
    )
    consumption: Mapped[Decimal] = mapped_column(
        Numeric(14, 3),
        Computed("current_reading - COALESCE(previous_reading, 0)", persisted=True),
    )
    recorded_by: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL")
    )

    flat: Mapped["object"] = relationship("Flat", lazy="selectin")

    __table_args__ = (
        UniqueConstraint("flat_id", "reading_date", name="gas_flat_date"),
        CheckConstraint("current_reading >= 0", name="reading_non_negative"),
        CheckConstraint(
            "previous_reading IS NULL OR current_reading >= previous_reading",
            name="monotonic",
        ),
        Index("ix_gas_flat_date", "flat_id", "reading_date"),
        Index("ix_gas_period", "period_key"),
    )

    def __repr__(self) -> str:
        return f"<GasReading {self.reading_date} {self.consumption}>"


class FlatMeter(UUIDPrimaryKeyMixin, TimestampMixin, TenantBase):
    """Maps a physical utility meter number to a flat (supports multiple meters per flat)."""

    __tablename__ = "flat_meters"

    flat_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("flats.id", ondelete="CASCADE"), nullable=False
    )
    utility_type: Mapped[str] = mapped_column(String(20), nullable=False)
    meter_number: Mapped[str] = mapped_column(String(60), nullable=False)
    label: Mapped[str | None] = mapped_column(String(80))
    unit: Mapped[str | None] = mapped_column(String(20))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")

    flat: Mapped["object"] = relationship("Flat", lazy="selectin")

    __table_args__ = (
        UniqueConstraint("utility_type", "meter_number", name="ux_flat_meters_type_number"),
        CheckConstraint(
            "utility_type IN ('WATER', 'ELECTRICITY', 'GAS')",
            name="ck_flat_meters_utility_type",
        ),
        Index("ix_flat_meters_flat", "flat_id"),
    )


class UtilityIntegrationConfig(UUIDPrimaryKeyMixin, TimestampMixin, TenantBase):
    """Per-utility automatic/manual reading configuration for this society."""

    __tablename__ = "utility_integration_configs"

    utility_type: Mapped[str] = mapped_column(String(20), nullable=False, unique=True)
    mode: Mapped[str] = mapped_column(String(20), nullable=False, server_default="MANUAL")
    adapter: Mapped[str] = mapped_column(
        String(40), nullable=False, server_default="GENERIC_REST"
    )
    endpoint_url: Mapped[str | None] = mapped_column(String(500))
    auth_type: Mapped[str] = mapped_column(String(20), nullable=False, server_default="NONE")
    auth_header: Mapped[str | None] = mapped_column(
        String(80), server_default="Authorization"
    )
    auth_secret: Mapped[str | None] = mapped_column(Text)
    webhook_secret: Mapped[str | None] = mapped_column(String(120))
    field_mapping: Mapped[dict | None] = mapped_column(JSONB)
    sync_frequency: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default="DAILY"
    )
    is_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    last_synced_at: Mapped[object | None] = mapped_column(DateTime(timezone=True))
    last_sync_status: Mapped[str | None] = mapped_column(String(20))

    __table_args__ = (
        CheckConstraint(
            "utility_type IN ('WATER', 'ELECTRICITY', 'GAS')",
            name="ck_utility_cfg_type",
        ),
        CheckConstraint(
            "mode IN ('MANUAL', 'AUTO', 'HYBRID')",
            name="ck_utility_cfg_mode",
        ),
        CheckConstraint(
            "auth_type IN ('NONE', 'BEARER', 'API_KEY', 'BASIC')",
            name="ck_utility_cfg_auth_type",
        ),
        CheckConstraint(
            "sync_frequency IN ('HOURLY', 'DAILY', 'MONTHLY')",
            name="ck_utility_cfg_freq",
        ),
    )


class UtilitySyncLog(UUIDPrimaryKeyMixin, TenantBase):
    """Audit log of every scheduled poll, manual sync, or webhook push."""

    __tablename__ = "utility_sync_logs"

    utility_type: Mapped[str] = mapped_column(String(20), nullable=False)
    trigger: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    records_received: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    records_saved: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    records_skipped: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    records_failed: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    error_details: Mapped[list | None] = mapped_column(JSONB)
    started_at: Mapped[object] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    finished_at: Mapped[object | None] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        Index("ix_utility_sync_logs_type_started", "utility_type", "started_at"),
    )
