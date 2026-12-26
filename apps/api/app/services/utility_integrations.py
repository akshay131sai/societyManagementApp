"""Unified utility integration adapters & ingestion service (WATER | ELECTRICITY | GAS).

Every source — manual API pull via GenericRestAdapter, real-time IoT push via
WebhookAdapter, or future vendor-specific adapters — normalizes payloads into
``IncomingReading`` and passes them through ``UtilityIngestionService`` so
meter-to-flat resolution, monotonic checks, MANUAL protection, and sync logs
stay consistent across all utilities and societies.
"""

from __future__ import annotations

import secrets
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tenant.utilities import (
    ElectricityReading,
    FlatMeter,
    GasReading,
    UtilityIntegrationConfig,
    UtilitySyncLog,
    WaterReading,
)

UTILITY_TYPES = ("WATER", "ELECTRICITY", "GAS")

READING_MODEL_BY_TYPE: dict[str, type[Any]] = {
    "WATER": WaterReading,
    "ELECTRICITY": ElectricityReading,
    "GAS": GasReading,
}

DEFAULT_UNITS: dict[str, str] = {
    "WATER": "KL",
    "ELECTRICITY": "kWh",
    "GAS": "SCM",
}

DEFAULT_FIELD_MAPPING: dict[str, str] = {
    "items_path": "readings",
    "meter_number": "meter_number",
    "current_reading": "reading",
    "reading_date": "reading_date",
    "external_ref": "id",
}


def mask_secret(value: str | None) -> str | None:
    if not value:
        return None
    if len(value) <= 6:
        return "••••••"
    return f"••••{value[-4:]}"


def generate_webhook_secret() -> str:
    return secrets.token_urlsafe(32)


@dataclass(slots=True)
class IncomingReading:
    utility_type: str
    meter_number: str
    current_reading: Decimal
    reading_date: date
    source: str
    external_ref: str | None = None
    remarks: str | None = None


def _extract_path(obj: Any, path: str | None) -> Any:
    if not path:
        return obj
    cur = obj
    for part in path.split("."):
        if isinstance(cur, dict):
            cur = cur.get(part)
        else:
            return None
    return cur


def _parse_date(val: Any) -> date:
    if isinstance(val, date) and not isinstance(val, datetime):
        return val
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, str):
        cleaned = val.strip()[:10]
        return date.fromisoformat(cleaned)
    return date.today()


def _parse_decimal(val: Any) -> Decimal:
    if isinstance(val, Decimal):
        return val
    try:
        return Decimal(str(val).strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(f"Invalid reading value: {val!r}") from exc


def normalize_payload(
    utility_type: str,
    payload: Any,
    mapping: dict[str, Any] | None,
    *,
    source: str,
) -> tuple[list[IncomingReading], list[dict[str, Any]]]:
    """Normalize a vendor JSON payload into IncomingReading items."""
    m = {**DEFAULT_FIELD_MAPPING, **(mapping or {})}
    raw_items: Any
    if isinstance(payload, list):
        raw_items = payload
    elif isinstance(payload, dict):
        items_path = m.get("items_path")
        extracted = _extract_path(payload, items_path) if items_path else None
        if isinstance(extracted, list):
            raw_items = extracted
        elif m["meter_number"] in payload or m["current_reading"] in payload:
            raw_items = [payload]
        else:
            raw_items = []
    else:
        return [], [{"error": "Payload must be a JSON object or array."}]

    readings: list[IncomingReading] = []
    errors: list[dict[str, Any]] = []
    for idx, item in enumerate(raw_items):
        if not isinstance(item, dict):
            errors.append({"index": idx, "error": "Item is not an object."})
            continue
        meter_no = str(_extract_path(item, m["meter_number"]) or "").strip()
        raw_reading = _extract_path(item, m["current_reading"])
        if not meter_no or raw_reading is None:
            errors.append(
                {
                    "index": idx,
                    "meter_number": meter_no or None,
                    "error": f"Missing '{m['meter_number']}' or '{m['current_reading']}'.",
                }
            )
            continue
        try:
            reading_val = _parse_decimal(raw_reading)
            if reading_val < 0:
                raise ValueError("Reading cannot be negative.")
            r_date = _parse_date(_extract_path(item, m["reading_date"]))
        except ValueError as exc:
            errors.append({"index": idx, "meter_number": meter_no, "error": str(exc)})
            continue

        ext_ref_raw = _extract_path(item, m.get("external_ref"))
        readings.append(
            IncomingReading(
                utility_type=utility_type,
                meter_number=meter_no,
                current_reading=reading_val,
                reading_date=r_date,
                source=source,
                external_ref=str(ext_ref_raw) if ext_ref_raw is not None else None,
            )
        )
    return readings, errors


def _build_auth_headers(config: UtilityIntegrationConfig) -> dict[str, str]:
    headers: dict[str, str] = {"Accept": "application/json"}
    secret = config.auth_secret
    if not secret or config.auth_type == "NONE":
        return headers
    if config.auth_type == "BEARER":
        headers["Authorization"] = f"Bearer {secret}"
    elif config.auth_type == "API_KEY":
        header_name = (config.auth_header or "X-API-Key").strip()
        headers[header_name] = secret
    elif config.auth_type == "BASIC":
        headers["Authorization"] = f"Basic {secret}"
    return headers


class GenericRestAdapter:
    """Pulls meter readings from a configured REST endpoint."""

    @staticmethod
    async def test_connection(config: UtilityIntegrationConfig) -> dict[str, Any]:
        if not config.endpoint_url:
            return {"ok": False, "status_code": None, "message": "Endpoint URL is not configured."}
        headers = _build_auth_headers(config)
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(config.endpoint_url, headers=headers)
            ok = 200 <= resp.status_code < 300
            return {
                "ok": ok,
                "status_code": resp.status_code,
                "message": "Connection succeeded." if ok else f"HTTP {resp.status_code} returned.",
            }
        except Exception as exc:
            return {"ok": False, "status_code": None, "message": str(exc)}

    @staticmethod
    async def fetch(
        config: UtilityIntegrationConfig,
    ) -> tuple[list[IncomingReading], list[dict[str, Any]]]:
        if not config.endpoint_url:
            raise ValueError("Endpoint URL is not configured.")
        headers = _build_auth_headers(config)
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(config.endpoint_url, headers=headers)
            resp.raise_for_status()
            payload = resp.json()
        return normalize_payload(
            config.utility_type, payload, config.field_mapping, source="API"
        )


class UtilityIngestionService:
    """Validates and persists normalized readings into the right utility table."""

    def __init__(self, tenant: AsyncSession) -> None:
        self.tenant = tenant

    async def get_config(self, utility_type: str) -> UtilityIntegrationConfig | None:
        stmt = select(UtilityIntegrationConfig).where(
            UtilityIntegrationConfig.utility_type == utility_type
        )
        return (await self.tenant.execute(stmt)).scalar_one_or_none()

    async def ingest(
        self,
        utility_type: str,
        readings: list[IncomingReading],
        *,
        trigger: str,
        parse_errors: list[dict[str, Any]] | None = None,
    ) -> UtilitySyncLog:
        started_at = datetime.now(timezone.utc)
        errors: list[dict[str, Any]] = list(parse_errors or [])
        saved = 0
        skipped = 0
        failed = len(errors)

        model = READING_MODEL_BY_TYPE[utility_type]

        # Build meter_number -> flat_id map from flat_meters
        meters_stmt = select(FlatMeter).where(
            FlatMeter.utility_type == utility_type,
            FlatMeter.is_active.is_(True),
        )
        meter_map: dict[str, uuid.UUID] = {
            m.meter_number.strip().lower(): m.flat_id
            for m in (await self.tenant.execute(meters_stmt)).scalars().all()
        }

        for item in readings:
            flat_id = meter_map.get(item.meter_number.strip().lower())
            if flat_id is None:
                failed += 1
                errors.append(
                    {
                        "meter_number": item.meter_number,
                        "error": "Meter number is not mapped to any flat.",
                    }
                )
                continue

            # Check existing row for (flat_id, reading_date)
            existing_stmt = select(model).where(
                model.flat_id == flat_id,
                model.reading_date == item.reading_date,
            )
            existing = (await self.tenant.execute(existing_stmt)).scalar_one_or_none()
            if existing is not None:
                if existing.source == "MANUAL":
                    # Never silently overwrite a manual admin correction.
                    skipped += 1
                    continue
                if (
                    existing.previous_reading is not None
                    and item.current_reading < existing.previous_reading
                ):
                    failed += 1
                    errors.append(
                        {
                            "meter_number": item.meter_number,
                            "error": (
                                f"Reading {item.current_reading} is lower than previous "
                                f"{existing.previous_reading} (possible meter reset)."
                            ),
                        }
                    )
                    continue
                existing.current_reading = item.current_reading
                existing.meter_number = item.meter_number
                existing.source = item.source
                existing.external_ref = item.external_ref
                saved += 1
                continue

            # Resolve previous_reading from most recent prior reading for this flat
            prev_stmt = (
                select(model.current_reading)
                .where(
                    model.flat_id == flat_id,
                    model.reading_date < item.reading_date,
                )
                .order_by(model.reading_date.desc())
                .limit(1)
            )
            prev_val: Decimal | None = (await self.tenant.execute(prev_stmt)).scalar_one_or_none()
            if prev_val is not None and item.current_reading < prev_val:
                failed += 1
                errors.append(
                    {
                        "meter_number": item.meter_number,
                        "error": (
                            f"Reading {item.current_reading} is lower than previous "
                            f"{prev_val} (possible meter reset)."
                        ),
                    }
                )
                continue

            period_key = f"{item.reading_date.year:04d}-{item.reading_date.month:02d}"
            row = model(
                flat_id=flat_id,
                reading_date=item.reading_date,
                period_key=period_key,
                previous_reading=prev_val,
                current_reading=item.current_reading,
                meter_number=item.meter_number,
                source=item.source,
                external_ref=item.external_ref,
                remarks=item.remarks,
            )
            self.tenant.add(row)
            saved += 1

        total_received = len(readings) + len(parse_errors or [])
        if failed == 0:
            status = "SUCCESS"
        elif saved > 0 or skipped > 0:
            status = "PARTIAL"
        else:
            status = "FAILED"

        log = UtilitySyncLog(
            utility_type=utility_type,
            trigger=trigger,
            status=status,
            records_received=total_received,
            records_saved=saved,
            records_skipped=skipped,
            records_failed=failed,
            error_details=errors[:50] if errors else None,
            started_at=started_at,
            finished_at=datetime.now(timezone.utc),
        )
        self.tenant.add(log)

        cfg = await self.get_config(utility_type)
        if cfg is not None:
            cfg.last_synced_at = log.finished_at
            cfg.last_sync_status = status

        await self.tenant.commit()
        await self.tenant.refresh(log)
        return log
