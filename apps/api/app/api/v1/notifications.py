"""Notifications and the realtime socket.

The WebSocket carries no data the REST API does not. It exists so a screen that
is already open updates without polling — a guard's board, a resident waiting
on a visitor approval, an admin watching a billing run. Every event it delivers
has a durable counterpart in PostgreSQL, so a client that missed one while its
laptop was asleep loses nothing by reloading.

**Why the token is a query parameter here.** The browser WebSocket API cannot
set an ``Authorization`` header. The token is short-lived, the connection is
TLS, and the handshake URL is not logged with query strings in this deployment
(see docs/deployment/deployment.md). The same verifier and the same
``PrincipalResolver`` run as on every REST request — the socket is not a way
around a guard, and a locked society or an expired subscription is refused at
the handshake.
"""

from __future__ import annotations

import asyncio
import contextlib
from typing import Annotated, Any

import structlog
from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from app.api.deps import TenantSession, require_permission
from app.auth.principal import Principal
from app.core.errors import NestFlowError
from app.core.firebase import get_token_verifier
from app.core.permissions import Permission
from app.database.central import get_central_sessionmaker
from app.database.manager import get_tenant_manager
from app.realtime.hub import Connection, get_hub
from app.schemas.common import Envelope, Page, PageParams, ok
from app.schemas.notifications import (
    MarkReadRequest,
    MarkReadResult,
    NotificationFeed,
    NotificationRead,
    RealtimeStatus,
)
from app.services.notifications import NotificationService

log = structlog.get_logger(__name__)

router = APIRouter(tags=["notifications"])

PageDep = Annotated[PageParams, Depends()]

HEARTBEAT_SECONDS = 25
"""Below the 30-second idle timeout of every proxy worth deploying behind."""

WS_POLICY_VIOLATION = 1008
WS_INTERNAL_ERROR = 1011


# --------------------------------------------------------------------------- #
# REST
# --------------------------------------------------------------------------- #


@router.get(
    "/notifications",
    response_model=Envelope[Page[NotificationRead]],
    summary="List notifications",
)
async def list_notifications(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.NOTIFICATION_READ))
    ],
    params: PageDep,
    unread_only: bool = False,
) -> dict[str, Any]:
    items, total = await NotificationService(tenant).list(
        principal, page=params.page, limit=params.limit, unread_only=unread_only
    )
    return ok(Page.build(items, page=params.page, limit=params.limit, total=total))


@router.get(
    "/notifications/feed",
    response_model=Envelope[NotificationFeed],
    summary="The bell menu: recent items and the unread count",
    description=(
        "One call rather than two, so the list and the badge cannot disagree "
        "while somebody else is working through the same queue."
    ),
)
async def notification_feed(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.NOTIFICATION_READ))
    ],
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> dict[str, Any]:
    return ok(await NotificationService(tenant).feed(principal, limit=limit))


@router.post(
    "/notifications/read",
    response_model=Envelope[MarkReadResult],
    summary="Mark specific notifications read",
)
async def mark_read(
    payload: MarkReadRequest,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.NOTIFICATION_READ))
    ],
) -> dict[str, Any]:
    return ok(await NotificationService(tenant).mark_read(payload.ids, principal))


@router.post(
    "/notifications/read-all",
    response_model=Envelope[MarkReadResult],
    summary="Mark everything read",
)
async def mark_all_read(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.NOTIFICATION_READ))
    ],
) -> dict[str, Any]:
    result = await NotificationService(tenant).mark_all_read(principal)
    return ok(result, f"{result['marked']} notification(s) marked read.")


class PushTokenRegisterRequest(BaseModel):
    token: str = Field(min_length=5, max_length=255)
    platform: str = Field(default="unknown", max_length=20)
    device_name: str | None = Field(default=None, max_length=120)


class PushTokenDeleteRequest(BaseModel):
    token: str = Field(min_length=5, max_length=255)


class BroadcastRequest(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    body: str = Field(min_length=1, max_length=1000)
    link: str | None = Field(default="/app/notices", max_length=500)


class TestPushRequest(BaseModel):
    target: str = Field(default="self", pattern=r"^(self|all)$")
    title: str | None = Field(default=None, max_length=200)
    body: str | None = Field(default=None, max_length=1000)


@router.get(
    "/notifications/push-status",
    response_model=Envelope[dict[str, Any]],
    summary="Firebase FCM HTTP v1 status and registered device token counts",
)
async def push_status(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.NOTIFICATION_READ))
    ],
) -> dict[str, Any]:
    from app.services.push import active_tokens_for_users, fcm_status

    status = fcm_status()
    own_tokens = await active_tokens_for_users(tenant, [principal.tenant_user_id])
    society_tokens = (
        await active_tokens_for_users(tenant, None)
        if principal.has(Permission.NOTIFICATION_SEND)
        else []
    )
    return ok(
        {
            "fcm_configured": bool(status.get("configured")),
            "fcm_project_id": status.get("project_id"),
            "fcm_source": status.get("source"),
            "fcm_error": status.get("error"),
            "own_devices": len(own_tokens),
            "society_devices": len(society_tokens),
        }
    )


@router.post(
    "/notifications/push-tokens",
    response_model=Envelope[dict[str, Any]],
    summary="Register an Expo mobile push token for the signed-in user",
)
async def register_push_token(
    payload: PushTokenRegisterRequest,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.NOTIFICATION_READ))
    ],
) -> dict[str, Any]:
    result = await NotificationService(tenant).register_push_token(
        principal,
        token=payload.token,
        platform=payload.platform,
        device_name=payload.device_name,
    )
    return ok(result, "Push token registered.")


@router.delete(
    "/notifications/push-tokens",
    response_model=Envelope[dict[str, bool]],
    summary="Deactivate a push token on sign-out",
)
async def delete_push_token(
    payload: PushTokenDeleteRequest,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.NOTIFICATION_READ))
    ],
) -> dict[str, Any]:
    removed = await NotificationService(tenant).unregister_push_token(
        payload.token, principal
    )
    return ok({"removed": removed})


@router.post(
    "/notifications/broadcast",
    response_model=Envelope[dict[str, int]],
    summary="Broadcast a push + in-app announcement to everyone in the society",
)
async def broadcast_notification(
    payload: BroadcastRequest,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.NOTIFICATION_SEND))
    ],
) -> dict[str, Any]:
    count = await NotificationService(tenant).broadcast_with_inbox(
        title=payload.title.strip(),
        body=payload.body.strip(),
        link=payload.link,
        exclude=principal.tenant_user_id,
    )
    return ok({"recipients": count}, f"Broadcast sent to {count} member(s).")


@router.post(
    "/notifications/run-vaccination-reminders",
    response_model=Envelope[dict[str, int]],
    summary="Trigger infant vaccination reminder push notifications now",
)
async def run_vaccination_reminders(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.NOTIFICATION_SEND))
    ],
) -> dict[str, Any]:
    count = await NotificationService(tenant).send_vaccination_reminders()
    return ok({"recipients": count}, f"Sent vaccination reminders to {count} flat admin(s).")


@router.post(
    "/notifications/test-push",
    response_model=Envelope[dict[str, Any]],
    summary="Send a test notification to yourself or all society members (desktop + FCM/Expo mobile)",
)
async def test_push_notification(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.NOTIFICATION_READ))
    ],
    payload: TestPushRequest | None = None,
) -> dict[str, Any]:
    from app.core.errors import ResourceForbiddenError
    from app.services.push import active_tokens_for_users, fcm_status, send_expo_push

    req = payload or TestPushRequest()
    title = (req.title or "").strip() or "NestFlow Test Notification"
    body = (req.body or "").strip() or (
        "Firebase FCM / Expo push notifications are enabled and working!"
    )

    if req.target == "all":
        if not principal.has(Permission.NOTIFICATION_SEND):
            raise ResourceForbiddenError("Only admins can send a test push to all members.")
        recipients = await NotificationService(tenant).broadcast_with_inbox(
            title=title,
            body=body,
            link="/app/dashboard",
            exclude=None,
            dispatch_push=False,
        )
        tokens = await active_tokens_for_users(tenant, None)
    else:
        recipients = await NotificationService(tenant).notify(
            [principal.tenant_user_id],
            category="system.test",
            title=title,
            body=body,
            link="/app/dashboard",
            dispatch_push=False,
        )
        tokens = await active_tokens_for_users(tenant, [principal.tenant_user_id])

    push_result = await send_expo_push(
        tokens,
        title=title,
        body=body,
        data={"link": "/app/dashboard", "category": "system.test"},
        society_id=principal.society_id,
    )
    status = fcm_status()
    return ok(
        {
            "recipients": recipients,
            "target": req.target,
            "devices_targeted": len(tokens),
            "expo_sent": push_result.get("expo_sent", 0),
            "fcm_sent": push_result.get("fcm_sent", 0),
            "failed": push_result.get("failed", 0),
            "fcm_configured": bool(status.get("configured")),
            "fcm_project_id": status.get("project_id"),
        },
        "Test push notification sent.",
    )


@router.get(
    "/realtime/status",
    response_model=Envelope[RealtimeStatus],
    summary="Live socket counts for this worker",
)
async def realtime_status(
    principal: Annotated[Principal, Depends(require_permission(Permission.AUDIT_READ))],
) -> dict[str, Any]:
    hub = get_hub()
    return ok(
        {
            "connections": hub.connection_count(),
            "users": hub.user_count(),
            "society_connections": hub.connection_count(principal.society_id),
        }
    )


# --------------------------------------------------------------------------- #
# WebSocket
# --------------------------------------------------------------------------- #


async def _authenticate(token: str) -> Principal:
    """Run the ordinary guard chain against a handshake token.

    Deliberately the same code path as a REST request: identity, account,
    society status, subscription, tenant roles. A society locked while a
    resident had a tab open cannot keep receiving events by never reconnecting,
    because the token expires and the next handshake is refused.
    """
    from app.auth.resolver import PrincipalResolver

    verifier = get_token_verifier()
    identity = verifier.verify(token)

    factory = get_central_sessionmaker()
    async with factory() as central:
        resolver = PrincipalResolver(central, get_tenant_manager())
        context = await resolver.resolve(identity, auth_provider=verifier.name)
    return context.principal


@router.websocket("/ws")
async def realtime(websocket: WebSocket, token: Annotated[str | None, Query()] = None) -> None:
    if not token:
        await websocket.close(code=WS_POLICY_VIOLATION, reason="A token is required.")
        return

    try:
        principal = await _authenticate(token)
    except NestFlowError as exc:
        await websocket.close(code=WS_POLICY_VIOLATION, reason=exc.code.value)
        return
    except Exception:  # pragma: no cover - defensive
        log.exception("realtime.handshake.failed")
        await websocket.close(code=WS_INTERNAL_ERROR)
        return

    if principal.society_id is None or principal.tenant_user_id is None:
        # A platform super admin has no society to subscribe to. Refusing is
        # clearer than a socket that will never emit anything.
        await websocket.close(
            code=WS_POLICY_VIOLATION, reason="This connection needs a society account."
        )
        return

    hub = get_hub()
    connection = hub.subscribe(principal.society_id, principal.tenant_user_id)
    await websocket.accept()
    await websocket.send_json(
        {"type": "connected", "data": {"user_id": str(principal.tenant_user_id)}}
    )
    log.info("realtime.connected", email=principal.email)

    reader = asyncio.create_task(_drain(websocket))
    try:
        await _pump(websocket, connection)
    except WebSocketDisconnect:
        pass
    except Exception:  # pragma: no cover - transport failure
        log.info("realtime.dropped", email=principal.email)
    finally:
        reader.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await reader
        hub.unsubscribe(connection)
        log.info("realtime.disconnected", email=principal.email, dropped=connection.dropped)


async def _pump(websocket: WebSocket, connection: Connection) -> None:
    """Forward queued events, with a heartbeat so idle proxies do not hang up."""
    while True:
        try:
            event = await asyncio.wait_for(connection.receive(), timeout=HEARTBEAT_SECONDS)
        except TimeoutError:
            await websocket.send_json({"type": "ping", "data": {}})
            continue
        await websocket.send_json(event)


async def _drain(websocket: WebSocket) -> None:
    """Read and discard whatever the client sends.

    The socket is one-directional by design — a client that wants to change
    something calls the API, where the guards are. Reading anyway is what makes
    a browser-side close arrive promptly rather than at the next heartbeat.
    """
    with contextlib.suppress(WebSocketDisconnect, RuntimeError):
        while True:
            await websocket.receive_text()
