"""Upcoming Service Requests API.

Mounted under ``/api/v1/service-requests``. Only Society Admins can create or
finalize upcoming service campaigns (e.g. Painting, AC Servicing, Water
Purifier Servicing). All community members can request slots, confirm the
finalized rate, or request a callback for a better quote (which notifies the
Society Admin).
"""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Annotated, Any, Literal

from fastapi import APIRouter, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import SocietyMember, TenantSession
from app.core.errors import NotFoundError, ResourceForbiddenError, ValidationError
from app.core.permissions import Role
from app.schemas.common import Envelope, ok

router = APIRouter(prefix="/service-requests", tags=["service-requests"])


def _is_admin(principal: Any) -> bool:
    return Role.SOCIETY_ADMIN in principal.roles


def _require_admin(principal: Any) -> None:
    if not _is_admin(principal):
        raise ResourceForbiddenError("Only Society Admins can perform this action.")


async def _ensure_tables(tenant: AsyncSession) -> None:
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_service_campaigns (
                id UUID PRIMARY KEY,
                title VARCHAR(150) NOT NULL,
                service_type VARCHAR(80) NOT NULL DEFAULT 'General',
                description TEXT,
                avg_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
                price_variance NUMERIC(12, 2) NOT NULL DEFAULT 0,
                finalized_price NUMERIC(12, 2),
                max_slots INT NOT NULL DEFAULT 10,
                confirm_by_date VARCHAR(20) NOT NULL DEFAULT '',
                status VARCHAR(24) NOT NULL DEFAULT 'OPEN',
                created_by UUID NOT NULL,
                created_by_name VARCHAR(150) NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_service_bookings (
                id UUID PRIMARY KEY,
                service_id UUID NOT NULL REFERENCES community_service_campaigns(id) ON DELETE CASCADE,
                user_id UUID NOT NULL,
                user_name VARCHAR(150) NOT NULL,
                status VARCHAR(24) NOT NULL DEFAULT 'REQUESTED',
                note TEXT,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (service_id, user_id)
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_notifications (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL,
                kind VARCHAR(40) NOT NULL DEFAULT 'SERVICE_UPDATE',
                title VARCHAR(200) NOT NULL,
                body TEXT NOT NULL DEFAULT '',
                ref_id UUID,
                is_read BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """
        )
    )


async def _push_notification(
    tenant: AsyncSession,
    *,
    user_id: uuid.UUID,
    kind: str,
    title: str,
    body: str,
    ref_id: uuid.UUID,
) -> None:
    await tenant.execute(
        text(
            """
            INSERT INTO community_notifications (id, user_id, kind, title, body, ref_id, is_read)
            VALUES (:id, :uid, :kind, :title, :body, :ref_id, FALSE)
            """
        ),
        {
            "id": uuid.uuid4(),
            "uid": user_id,
            "kind": kind,
            "title": title,
            "body": body,
            "ref_id": ref_id,
        },
    )


class ServiceCreateBody(BaseModel):
    title: Annotated[str, Field(min_length=2, max_length=150)]
    service_type: Annotated[str, Field(max_length=80)] = "General"
    description: Annotated[str | None, Field(max_length=1200)] = None
    avg_price: Annotated[float, Field(ge=0)]
    price_variance: Annotated[float, Field(ge=0)] = 0
    max_slots: Annotated[int, Field(ge=1, le=500)] = 10
    confirm_by_date: str = ""


class ServiceFinalizeBody(BaseModel):
    finalized_price: Annotated[float, Field(ge=0)]


class ServiceRespondBody(BaseModel):
    action: Literal["CONFIRM", "CONTACT_ADMIN", "CANCEL"]


@router.get("", response_model=Envelope[list[dict]], summary="List upcoming service requests")
async def list_services(
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id

    rows = (
        await tenant.execute(
            text(
                """
                SELECT
                    s.*,
                    (SELECT COUNT(*) FROM community_service_bookings b
                     WHERE b.service_id = s.id AND b.status IN ('REQUESTED', 'CONFIRMED', 'CONTACT_REQUESTED')) AS occupied_slots,
                    (SELECT b.status FROM community_service_bookings b
                     WHERE b.service_id = s.id AND b.user_id = :uid LIMIT 1) AS my_status
                FROM community_service_campaigns s
                ORDER BY s.created_at DESC
                LIMIT 100
                """
            ),
            {"uid": uid},
        )
    ).mappings().all()

    return ok(
        [
            {
                "id": str(r["id"]),
                "title": r["title"],
                "service_type": r["service_type"],
                "description": r["description"],
                "avg_price": float(r["avg_price"] or 0),
                "price_variance": float(r["price_variance"] or 0),
                "finalized_price": float(r["finalized_price"]) if r["finalized_price"] is not None else None,
                "max_slots": int(r["max_slots"] or 0),
                "occupied_slots": int(r["occupied_slots"] or 0),
                "slots_left": max(0, int(r["max_slots"] or 0) - int(r["occupied_slots"] or 0)),
                "confirm_by_date": r["confirm_by_date"],
                "status": r["status"],
                "created_by_name": r["created_by_name"],
                "my_status": r["my_status"],
                "is_admin": _is_admin(principal),
                "created_at": r["created_at"].isoformat(),
            }
            for r in rows
        ]
    )


@router.post(
    "",
    response_model=Envelope[dict],
    status_code=status.HTTP_201_CREATED,
    summary="Create an upcoming service request (Admin only)",
)
async def create_service(
    payload: ServiceCreateBody,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    _require_admin(principal)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Admin account required.")

    sid = uuid.uuid4()
    await tenant.execute(
        text(
            """
            INSERT INTO community_service_campaigns
                (id, title, service_type, description, avg_price, price_variance,
                 max_slots, confirm_by_date, status, created_by, created_by_name)
            VALUES
                (:id, :title, :service_type, :description, :avg_price, :price_variance,
                 :max_slots, :confirm_by_date, 'OPEN', :uid, :uname)
            """
        ),
        {
            "id": sid,
            "title": payload.title.strip(),
            "service_type": payload.service_type.strip() or "General",
            "description": payload.description.strip() if payload.description else None,
            "avg_price": Decimal(str(payload.avg_price)),
            "price_variance": Decimal(str(payload.price_variance)),
            "max_slots": payload.max_slots,
            "confirm_by_date": payload.confirm_by_date.strip(),
            "uid": uid,
            "uname": principal.display_name or principal.email,
        },
    )
    await tenant.flush()
    return ok({"id": str(sid)}, message="Service request created.")


@router.post(
    "/{service_id}/request",
    response_model=Envelope[dict],
    summary="Request a slot for an upcoming service",
)
async def request_service_slot(
    service_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only community members can request services.")

    svc = (
        await tenant.execute(
            text(
                """
                SELECT s.*,
                    (SELECT COUNT(*) FROM community_service_bookings b
                     WHERE b.service_id = s.id AND b.status IN ('REQUESTED','CONFIRMED','CONTACT_REQUESTED')) AS occupied
                FROM community_service_campaigns s WHERE s.id = :id
                """
            ),
            {"id": service_id},
        )
    ).mappings().first()
    if svc is None:
        raise NotFoundError("Service request")
    if int(svc["occupied"] or 0) >= int(svc["max_slots"] or 0):
        raise ValidationError("All slots for this service are already occupied.")

    await tenant.execute(
        text(
            """
            INSERT INTO community_service_bookings (id, service_id, user_id, user_name, status)
            VALUES (:id, :sid, :uid, :uname, 'REQUESTED')
            ON CONFLICT (service_id, user_id) DO UPDATE
                SET status = 'REQUESTED', updated_at = NOW()
            """
        ),
        {
            "id": uuid.uuid4(),
            "sid": service_id,
            "uid": uid,
            "uname": principal.display_name or principal.email,
        },
    )
    await tenant.flush()
    return ok({"status": "REQUESTED"}, message="Slot requested.")


@router.post(
    "/{service_id}/finalize",
    response_model=Envelope[dict],
    summary="Finalize service price and notify all residents (Admin only)",
)
async def finalize_service(
    service_id: uuid.UUID,
    payload: ServiceFinalizeBody,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    _require_admin(principal)

    svc = (
        await tenant.execute(
            text("SELECT id, title FROM community_service_campaigns WHERE id = :id"),
            {"id": service_id},
        )
    ).mappings().first()
    if svc is None:
        raise NotFoundError("Service request")

    await tenant.execute(
        text(
            "UPDATE community_service_campaigns SET finalized_price = :price, status = 'FINALIZED' WHERE id = :id"
        ),
        {"id": service_id, "price": Decimal(str(payload.finalized_price))},
    )

    residents = (
        await tenant.execute(text("SELECT id FROM users WHERE is_active IS TRUE"))
    ).mappings().all()
    for r in residents:
        await _push_notification(
            tenant,
            user_id=r["id"],
            kind="SERVICE_FINALIZED",
            title=f"Service Rate Finalized: {svc['title']}",
            body=(
                f"Are you sure you want to proceed with {svc['title']} at ₹{payload.finalized_price}? "
                "Open Upcoming Services to confirm, or contact the customer service person for a better quote."
            ),
            ref_id=service_id,
        )

    await tenant.flush()
    return ok(
        {"finalized_price": payload.finalized_price, "notified": len(residents)},
        message=f"Finalized and notified {len(residents)} resident(s).",
    )


@router.post(
    "/{service_id}/respond",
    response_model=Envelope[dict],
    summary="Confirm rate, request callback for better quote, or cancel slot",
)
async def respond_to_service(
    service_id: uuid.UUID,
    payload: ServiceRespondBody,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only community members can respond.")

    svc = (
        await tenant.execute(
            text("SELECT id, title, created_by, finalized_price FROM community_service_campaigns WHERE id = :id"),
            {"id": service_id},
        )
    ).mappings().first()
    if svc is None:
        raise NotFoundError("Service request")

    status_map = {
        "CONFIRM": "CONFIRMED",
        "CONTACT_ADMIN": "CONTACT_REQUESTED",
        "CANCEL": "CANCELLED",
    }
    next_status = status_map[payload.action]

    await tenant.execute(
        text(
            """
            INSERT INTO community_service_bookings (id, service_id, user_id, user_name, status)
            VALUES (:id, :sid, :uid, :uname, :st)
            ON CONFLICT (service_id, user_id) DO UPDATE
                SET status = EXCLUDED.status, updated_at = NOW()
            """
        ),
        {
            "id": uuid.uuid4(),
            "sid": service_id,
            "uid": uid,
            "uname": principal.display_name or principal.email,
            "st": next_status,
        },
    )

    if payload.action == "CONTACT_ADMIN":
        await _push_notification(
            tenant,
            user_id=svc["created_by"],
            kind="SERVICE_QUOTE_REQUEST",
            title=f"Better Quote Request: {svc['title']}",
            body=f"{principal.display_name or principal.email} wants to contact customer service for a better quote on '{svc['title']}'.",
            ref_id=service_id,
        )

    await tenant.flush()
    return ok({"status": next_status}, message="Response saved.")
