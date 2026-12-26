"""Utility integration endpoints: configs, meter mappings, sync logs, webhook.

Supports WATER, ELECTRICITY, and GAS uniformly. Each society independently
chooses MANUAL, AUTO, or HYBRID mode and its own adapter/credentials/mapping.
Super Admin controls per-society permission via ``*_auto_sync_enabled`` on the
central ``societies`` table.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Header, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import CentralSession, TenantManager, TenantSession, require_permission
from app.auth.principal import Principal
from app.core.errors import NotFoundError, ResourceForbiddenError as ForbiddenError, ValidationError
from app.core.permissions import Permission
from app.models.central import Society
from app.models.tenant.structure import Flat
from app.models.tenant.utilities import (
    FlatMeter,
    UtilityIntegrationConfig,
    UtilitySyncLog,
)
from app.schemas.common import Envelope, ok
from app.services.utility_integrations import (
    DEFAULT_FIELD_MAPPING,
    DEFAULT_UNITS,
    UTILITY_TYPES,
    GenericRestAdapter,
    UtilityIngestionService,
    generate_webhook_secret,
    mask_secret,
    normalize_payload,
)

router = APIRouter(tags=["utility-integrations"])

UtilityTypeParam = Literal["WATER", "ELECTRICITY", "GAS"]


# --------------------------------------------------------------------------- #
# Schemas
# --------------------------------------------------------------------------- #


class ConfigUpdate(BaseModel):
    mode: Literal["MANUAL", "AUTO", "HYBRID"] = "MANUAL"
    adapter: Literal["GENERIC_REST", "WEBHOOK"] = "GENERIC_REST"
    endpoint_url: Annotated[str | None, Field(max_length=500)] = None
    auth_type: Literal["NONE", "BEARER", "API_KEY", "BASIC"] = "NONE"
    auth_header: Annotated[str | None, Field(max_length=80)] = "Authorization"
    auth_secret: str | None = None
    field_mapping: dict[str, Any] | None = None
    sync_frequency: Literal["HOURLY", "DAILY", "MONTHLY"] = "DAILY"
    is_enabled: bool = False


class MeterCreate(BaseModel):
    flat_id: uuid.UUID
    utility_type: UtilityTypeParam
    meter_number: Annotated[str, Field(min_length=1, max_length=60)]
    label: Annotated[str | None, Field(max_length=80)] = None
    unit: Annotated[str | None, Field(max_length=20)] = None


def _allowed_map(society: Society) -> dict[str, bool]:
    return {
        "WATER": bool(society.water_auto_sync_enabled),
        "ELECTRICITY": bool(society.electricity_auto_sync_enabled),
        "GAS": bool(society.gas_auto_sync_enabled),
    }


def _config_dict(
    utility_type: str,
    cfg: UtilityIntegrationConfig | None,
    *,
    society: Society,
) -> dict[str, Any]:
    allowed = _allowed_map(society)[utility_type]
    webhook_path = f"/api/v1/integrations/utilities/webhook/{society.slug}/{utility_type}"
    if cfg is None:
        return {
            "utility_type": utility_type,
            "mode": "MANUAL",
            "adapter": "GENERIC_REST",
            "endpoint_url": None,
            "auth_type": "NONE",
            "auth_header": "Authorization",
            "has_auth_secret": False,
            "auth_secret_masked": None,
            "has_webhook_secret": False,
            "webhook_secret_masked": None,
            "webhook_path": webhook_path,
            "field_mapping": dict(DEFAULT_FIELD_MAPPING),
            "sync_frequency": "DAILY",
            "is_enabled": False,
            "last_synced_at": None,
            "last_sync_status": None,
            "allowed_by_platform": allowed,
        }
    return {
        "utility_type": utility_type,
        "mode": cfg.mode,
        "adapter": cfg.adapter,
        "endpoint_url": cfg.endpoint_url,
        "auth_type": cfg.auth_type,
        "auth_header": cfg.auth_header or "Authorization",
        "has_auth_secret": bool(cfg.auth_secret),
        "auth_secret_masked": mask_secret(cfg.auth_secret),
        "has_webhook_secret": bool(cfg.webhook_secret),
        "webhook_secret_masked": mask_secret(cfg.webhook_secret),
        "webhook_path": webhook_path,
        "field_mapping": cfg.field_mapping or dict(DEFAULT_FIELD_MAPPING),
        "sync_frequency": cfg.sync_frequency,
        "is_enabled": cfg.is_enabled,
        "last_synced_at": cfg.last_synced_at.isoformat() if cfg.last_synced_at else None,
        "last_sync_status": cfg.last_sync_status,
        "allowed_by_platform": allowed,
    }


async def _current_society(central: CentralSession, principal: Principal) -> Society:
    if principal.society_id is None:
        raise ForbiddenError("No society is associated with this account.")
    society = await central.get(Society, principal.society_id)
    if society is None:
        raise NotFoundError("Society")
    return society


# --------------------------------------------------------------------------- #
# Society Admin — Configs
# --------------------------------------------------------------------------- #


@router.get(
    "/utility-integrations/configs",
    response_model=Envelope[list[dict[str, Any]]],
    summary="List integration configs for WATER, ELECTRICITY, and GAS",
)
async def list_configs(
    central: CentralSession,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.SOCIETY_SETTINGS_MANAGE))
    ],
) -> dict[str, Any]:
    society = await _current_society(central, principal)
    rows = (await tenant.execute(select(UtilityIntegrationConfig))).scalars().all()
    by_type = {r.utility_type: r for r in rows}
    return ok([_config_dict(u, by_type.get(u), society=society) for u in UTILITY_TYPES])


@router.put(
    "/utility-integrations/configs/{utility_type}",
    response_model=Envelope[dict[str, Any]],
    summary="Update integration config for a utility",
)
async def update_config(
    utility_type: UtilityTypeParam,
    body: ConfigUpdate,
    central: CentralSession,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.SOCIETY_SETTINGS_MANAGE))
    ],
) -> dict[str, Any]:
    society = await _current_society(central, principal)
    allowed = _allowed_map(society)[utility_type]
    if body.mode in ("AUTO", "HYBRID") and body.is_enabled and not allowed:
        raise ForbiddenError(
            f"Automatic {utility_type.lower()} sync is not enabled for this society. "
            "Ask your Super Admin to enable it."
        )

    stmt = select(UtilityIntegrationConfig).where(
        UtilityIntegrationConfig.utility_type == utility_type
    )
    cfg = (await tenant.execute(stmt)).scalar_one_or_none()
    if cfg is None:
        cfg = UtilityIntegrationConfig(utility_type=utility_type)
        tenant.add(cfg)

    cfg.mode = body.mode
    cfg.adapter = body.adapter
    cfg.endpoint_url = body.endpoint_url.strip() if body.endpoint_url else None
    cfg.auth_type = body.auth_type
    cfg.auth_header = (body.auth_header or "Authorization").strip()
    # Keep existing secret if blank or masked placeholder sent back
    if body.auth_secret and not body.auth_secret.startswith("••••"):
        cfg.auth_secret = body.auth_secret
    elif body.auth_secret == "":
        cfg.auth_secret = None
    if body.adapter == "WEBHOOK" and not cfg.webhook_secret:
        cfg.webhook_secret = generate_webhook_secret()
    cfg.field_mapping = body.field_mapping or dict(DEFAULT_FIELD_MAPPING)
    cfg.sync_frequency = body.sync_frequency
    cfg.is_enabled = body.is_enabled

    await tenant.commit()
    await tenant.refresh(cfg)
    return ok(_config_dict(utility_type, cfg, society=society), message="Configuration saved.")


@router.post(
    "/utility-integrations/configs/{utility_type}/rotate-webhook-secret",
    response_model=Envelope[dict[str, str]],
    summary="Generate a new webhook secret (returned once)",
)
async def rotate_webhook_secret(
    utility_type: UtilityTypeParam,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.SOCIETY_SETTINGS_MANAGE))
    ],
) -> dict[str, Any]:
    stmt = select(UtilityIntegrationConfig).where(
        UtilityIntegrationConfig.utility_type == utility_type
    )
    cfg = (await tenant.execute(stmt)).scalar_one_or_none()
    if cfg is None:
        cfg = UtilityIntegrationConfig(utility_type=utility_type, adapter="WEBHOOK")
        tenant.add(cfg)
    new_secret = generate_webhook_secret()
    cfg.webhook_secret = new_secret
    await tenant.commit()
    return ok({"webhook_secret": new_secret}, message="Webhook secret rotated.")


@router.post(
    "/utility-integrations/configs/{utility_type}/test",
    response_model=Envelope[dict[str, Any]],
    summary="Test connection for a utility REST integration",
)
async def test_connection(
    utility_type: UtilityTypeParam,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.SOCIETY_SETTINGS_MANAGE))
    ],
) -> dict[str, Any]:
    cfg = await UtilityIngestionService(tenant).get_config(utility_type)
    if cfg is None:
        raise ValidationError("Save the configuration before testing.")
    if cfg.adapter == "WEBHOOK":
        return ok(
            {
                "ok": bool(cfg.webhook_secret),
                "status_code": None,
                "message": (
                    "Webhook secret is configured and ready to receive pushes."
                    if cfg.webhook_secret
                    else "Generate a webhook secret first."
                ),
            }
        )
    return ok(await GenericRestAdapter.test_connection(cfg))


@router.post(
    "/utility-integrations/configs/{utility_type}/sync",
    response_model=Envelope[dict[str, Any]],
    summary="Trigger an immediate pull sync for a utility",
)
async def trigger_sync(
    utility_type: UtilityTypeParam,
    central: CentralSession,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.SOCIETY_SETTINGS_MANAGE))
    ],
) -> dict[str, Any]:
    society = await _current_society(central, principal)
    if not _allowed_map(society)[utility_type]:
        raise ForbiddenError(
            f"Automatic {utility_type.lower()} sync is not enabled by the platform."
        )

    service = UtilityIngestionService(tenant)
    cfg = await service.get_config(utility_type)
    if cfg is None or cfg.adapter != "GENERIC_REST":
        raise ValidationError("Configure a Generic REST endpoint first.")

    try:
        readings, parse_errors = await GenericRestAdapter.fetch(cfg)
    except Exception as exc:
        log = UtilitySyncLog(
            utility_type=utility_type,
            trigger="MANUAL_SYNC",
            status="FAILED",
            records_received=0,
            records_saved=0,
            records_skipped=0,
            records_failed=0,
            error_details=[{"error": str(exc)}],
            started_at=datetime.now(timezone.utc),
            finished_at=datetime.now(timezone.utc),
        )
        tenant.add(log)
        cfg.last_synced_at = log.finished_at
        cfg.last_sync_status = "FAILED"
        await tenant.commit()
        await tenant.refresh(log)
        return ok(_log_dict(log), message=f"Sync failed: {exc}")

    log = await service.ingest(
        utility_type, readings, trigger="MANUAL_SYNC", parse_errors=parse_errors
    )
    return ok(_log_dict(log), message="Sync completed.")


# --------------------------------------------------------------------------- #
# Society Admin — Sync Logs
# --------------------------------------------------------------------------- #


def _log_dict(log: UtilitySyncLog) -> dict[str, Any]:
    return {
        "id": str(log.id),
        "utility_type": log.utility_type,
        "trigger": log.trigger,
        "status": log.status,
        "records_received": log.records_received,
        "records_saved": log.records_saved,
        "records_skipped": log.records_skipped,
        "records_failed": log.records_failed,
        "error_details": log.error_details,
        "started_at": log.started_at.isoformat() if log.started_at else None,
        "finished_at": log.finished_at.isoformat() if log.finished_at else None,
    }


@router.get(
    "/utility-integrations/logs",
    response_model=Envelope[list[dict[str, Any]]],
    summary="Recent sync logs",
)
async def list_logs(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.SOCIETY_SETTINGS_MANAGE))
    ],
    utility_type: Annotated[UtilityTypeParam | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
) -> dict[str, Any]:
    stmt = select(UtilitySyncLog).order_by(UtilitySyncLog.started_at.desc()).limit(limit)
    if utility_type:
        stmt = stmt.where(UtilitySyncLog.utility_type == utility_type)
    rows = (await tenant.execute(stmt)).scalars().all()
    return ok([_log_dict(r) for r in rows])


# --------------------------------------------------------------------------- #
# Society Admin — Flat Meter Mappings
# --------------------------------------------------------------------------- #


@router.get(
    "/utility-integrations/meters",
    response_model=Envelope[list[dict[str, Any]]],
    summary="List flat-to-meter mappings",
)
async def list_meters(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.SOCIETY_SETTINGS_MANAGE))
    ],
    utility_type: Annotated[UtilityTypeParam | None, Query()] = None,
) -> dict[str, Any]:
    stmt = select(FlatMeter).order_by(FlatMeter.utility_type, FlatMeter.meter_number)
    if utility_type:
        stmt = stmt.where(FlatMeter.utility_type == utility_type)
    rows = (await tenant.execute(stmt)).scalars().all()
    return ok(
        [
            {
                "id": str(m.id),
                "flat_id": str(m.flat_id),
                "flat_number": getattr(m.flat, "flat_number", None),
                "utility_type": m.utility_type,
                "meter_number": m.meter_number,
                "label": m.label,
                "unit": m.unit,
                "is_active": m.is_active,
            }
            for m in rows
        ]
    )


@router.post(
    "/utility-integrations/meters",
    response_model=Envelope[dict[str, Any]],
    status_code=201,
    summary="Create a flat meter mapping",
)
async def create_meter(
    body: MeterCreate,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.SOCIETY_SETTINGS_MANAGE))
    ],
) -> dict[str, Any]:
    flat = await tenant.get(Flat, body.flat_id)
    if flat is None:
        raise NotFoundError("Flat")

    meter_no = body.meter_number.strip()
    existing_stmt = select(FlatMeter).where(
        FlatMeter.utility_type == body.utility_type,
        FlatMeter.meter_number == meter_no,
    )
    existing = (await tenant.execute(existing_stmt)).scalar_one_or_none()
    if existing is not None:
        existing.flat_id = body.flat_id
        existing.label = body.label
        existing.unit = body.unit or DEFAULT_UNITS[body.utility_type]
        existing.is_active = True
        meter = existing
    else:
        meter = FlatMeter(
            flat_id=body.flat_id,
            utility_type=body.utility_type,
            meter_number=meter_no,
            label=body.label,
            unit=body.unit or DEFAULT_UNITS[body.utility_type],
        )
        tenant.add(meter)

    await tenant.commit()
    await tenant.refresh(meter)
    return ok(
        {
            "id": str(meter.id),
            "flat_id": str(meter.flat_id),
            "flat_number": flat.flat_number,
            "utility_type": meter.utility_type,
            "meter_number": meter.meter_number,
            "label": meter.label,
            "unit": meter.unit,
            "is_active": meter.is_active,
        },
        message="Meter mapped.",
    )


@router.delete(
    "/utility-integrations/meters/{meter_id}",
    response_model=Envelope[dict[str, bool]],
    summary="Delete a flat meter mapping",
)
async def delete_meter(
    meter_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.SOCIETY_SETTINGS_MANAGE))
    ],
) -> dict[str, Any]:
    meter = await tenant.get(FlatMeter, meter_id)
    if meter is None:
        raise NotFoundError("Meter mapping")
    await tenant.delete(meter)
    await tenant.commit()
    return ok({"deleted": True}, message="Meter mapping removed.")


# --------------------------------------------------------------------------- #
# Public Webhook Push Endpoint (authenticated by X-Webhook-Secret header)
# --------------------------------------------------------------------------- #


@router.post(
    "/integrations/utilities/webhook/{society_slug}/{utility_type}",
    response_model=Envelope[dict[str, Any]],
    summary="Receive pushed meter readings from an IoT gateway / vendor webhook",
)
async def receive_webhook(
    society_slug: str,
    utility_type: UtilityTypeParam,
    request: Request,
    central: CentralSession,
    manager: TenantManager,
    x_webhook_secret: Annotated[str | None, Header(alias="X-Webhook-Secret")] = None,
) -> dict[str, Any]:
    stmt = select(Society).where(Society.slug == society_slug)
    society = (await central.execute(stmt)).scalar_one_or_none()
    if society is None:
        raise NotFoundError("Society")
    if not _allowed_map(society)[utility_type]:
        raise ForbiddenError(
            f"Automatic {utility_type.lower()} sync is not enabled for this society."
        )

    payload = await request.json()
    async with manager.session(society.id) as tenant:
        service = UtilityIngestionService(tenant)
        cfg = await service.get_config(utility_type)
        if cfg is None or not cfg.is_enabled or cfg.mode == "MANUAL":
            raise ForbiddenError("Webhook ingestion is disabled for this utility.")
        if not cfg.webhook_secret or x_webhook_secret != cfg.webhook_secret:
            raise ForbiddenError("Invalid webhook secret.")
        readings, parse_errors = normalize_payload(
            utility_type, payload, cfg.field_mapping, source="WEBHOOK"
        )
        log = await service.ingest(
            utility_type, readings, trigger="WEBHOOK", parse_errors=parse_errors
        )
        return ok(_log_dict(log), message="Webhook processed.")
