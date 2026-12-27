"""Expo Push Notification sender.

Uses Expo's HTTPS Push API (https://exp.host/--/api/v2/push/send) so mobile
clients in Expo Go and standalone builds receive native OS push notifications
with zero extra Firebase/APNs setup.

All dispatches are fire-and-forget after DB commit: a slow push gateway never
blocks or rolls back an API request.
"""

from __future__ import annotations

import asyncio
import uuid
from collections.abc import Iterable
from typing import Any

import httpx
import structlog
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tenant import PushToken

log = structlog.get_logger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
BATCH_SIZE = 100


async def active_tokens_for_users(
    tenant: AsyncSession,
    user_ids: Iterable[uuid.UUID] | None = None,
) -> list[str]:
    """Active Expo push tokens for specific users, or the whole society if None."""
    stmt = select(PushToken.token).where(PushToken.is_active.is_(True))
    if user_ids is not None:
        ids = list(dict.fromkeys(user_ids))
        if not ids:
            return []
        stmt = stmt.where(PushToken.user_id.in_(ids))
    return [t for t in await tenant.scalars(stmt) if t]


async def send_expo_push(
    tokens: list[str],
    *,
    title: str,
    body: str | None = None,
    data: dict[str, Any] | None = None,
    society_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    """Send push messages in batches of 100 via Expo Push Service."""
    valid_tokens = [
        t
        for t in dict.fromkeys(tokens)
        if t.startswith("ExponentPushToken[") or t.startswith("ExpoPushToken[")
    ]
    if not valid_tokens:
        return {"sent": 0, "failed": 0, "invalid_tokens": []}

    sent = 0
    failed = 0
    invalid_tokens: list[str] = []

    async with httpx.AsyncClient(timeout=10.0) as client:
        for i in range(0, len(valid_tokens), BATCH_SIZE):
            chunk = valid_tokens[i : i + BATCH_SIZE]
            messages = [
                {
                    "to": token,
                    "title": title,
                    "body": body or "",
                    "sound": "default",
                    "priority": "high",
                    "channelId": "default",
                    "data": data or {},
                }
                for token in chunk
            ]
            try:
                resp = await client.post(
                    EXPO_PUSH_URL,
                    json=messages,
                    headers={"Accept": "application/json", "Content-Type": "application/json"},
                )
                if resp.status_code >= 400:
                    failed += len(chunk)
                    log.warning("push.expo.http_error", status=resp.status_code, body=resp.text[:200])
                    continue
                result = resp.json().get("data", [])
                for token, item in zip(chunk, result):
                    if item.get("status") == "ok":
                        sent += 1
                    else:
                        failed += 1
                        details = item.get("details") or {}
                        if details.get("error") == "DeviceNotRegistered":
                            invalid_tokens.append(token)
            except Exception as exc:
                failed += len(chunk)
                log.warning("push.expo.send_failed", error=str(exc))

    if invalid_tokens and society_id is not None:
        try:
            from app.database.manager import get_tenant_manager

            async with get_tenant_manager().session(society_id) as tenant:
                await tenant.execute(
                    update(PushToken)
                    .where(PushToken.token.in_(invalid_tokens))
                    .values(is_active=False)
                )
                await tenant.commit()
        except Exception:
            log.warning("push.expo.deactivate_failed", count=len(invalid_tokens))

    log.info("push.expo.completed", sent=sent, failed=failed, deactivated=len(invalid_tokens))
    return {"sent": sent, "failed": failed, "invalid_tokens": invalid_tokens}


def schedule_push(
    tokens: list[str],
    *,
    title: str,
    body: str | None = None,
    data: dict[str, Any] | None = None,
    society_id: uuid.UUID | None = None,
) -> None:
    """Schedule non-blocking push delivery on the running event loop."""
    if not tokens:
        return
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    loop.create_task(
        send_expo_push(tokens, title=title, body=body, data=data, society_id=society_id)
    )
