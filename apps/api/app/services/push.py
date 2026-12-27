"""Push Notification sender (Expo Push API + Firebase Cloud Messaging HTTP v1).

Supports both token formats stored in ``push_tokens``:
- **Expo push tokens** (``ExponentPushToken[...]`` / ``ExpoPushToken[...]``)
  delivered via https://exp.host/--/api/v2/push/send (with ``priority="high"``,
  ``sound="default"``, ``channelId="default"``).
- **Native FCM device tokens** delivered directly through Firebase Admin SDK
  (HTTP v1) using ``FCM_CREDENTIALS_PATH``, ``apps/api/firebase-adminsdk-*.json``,
  or ``FIREBASE_PROJECT_ID`` / ``FIREBASE_CLIENT_EMAIL`` / ``FIREBASE_PRIVATE_KEY``.

All background dispatches are fire-and-forget after DB commit so a slow push
gateway never blocks or rolls back an API request. Direct test sends can call
``send_push()`` to inspect delivery counts immediately.
"""

from __future__ import annotations

import asyncio
import json
import uuid
from collections.abc import Iterable
from pathlib import Path
from typing import Any

import httpx
import structlog
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.tenant import PushToken

log = structlog.get_logger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
BATCH_SIZE = 100
_FCM_APP_NAME = "nestflow-fcm"
_fcm_init_attempted = False
_fcm_app: Any = None
_fcm_meta: dict[str, Any] = {
    "configured": False,
    "project_id": None,
    "client_email": None,
    "source": None,
    "error": None,
}


def _find_service_account_file() -> Path | None:
    settings = get_settings()
    if settings.FCM_CREDENTIALS_PATH:
        p = Path(settings.FCM_CREDENTIALS_PATH)
        if p.is_file():
            return p
        return None
    # Auto-detect gitignored service account JSON placed in apps/api/.
    api_root = Path(__file__).resolve().parents[2]
    matches = sorted(api_root.glob("firebase-adminsdk*.json"))
    if matches:
        return matches[0]
    matches = sorted(api_root.glob("*-service-account*.json"))
    return matches[0] if matches else None


def _ensure_fcm_app() -> Any:
    """Lazily initialize a dedicated Firebase Admin app for FCM HTTP v1."""
    global _fcm_init_attempted, _fcm_app, _fcm_meta
    if _fcm_init_attempted:
        return _fcm_app
    _fcm_init_attempted = True

    try:
        import firebase_admin
        from firebase_admin import credentials
    except ImportError as exc:
        _fcm_meta["error"] = f"firebase-admin not installed: {exc}"
        return None

    try:
        _fcm_app = firebase_admin.get_app(_FCM_APP_NAME)
        _fcm_meta["configured"] = True
        return _fcm_app
    except ValueError:
        pass

    sa_file = _find_service_account_file()
    settings = get_settings()
    try:
        if sa_file is not None:
            raw = json.loads(sa_file.read_text(encoding="utf-8"))
            cred = credentials.Certificate(str(sa_file))
            _fcm_app = firebase_admin.initialize_app(cred, name=_FCM_APP_NAME)
            _fcm_meta = {
                "configured": True,
                "project_id": raw.get("project_id"),
                "client_email": raw.get("client_email"),
                "source": sa_file.name,
                "error": None,
            }
            log.info(
                "push.fcm.initialized",
                project_id=_fcm_meta["project_id"],
                source=_fcm_meta["source"],
            )
            return _fcm_app

        if (
            settings.FIREBASE_PROJECT_ID
            and settings.FIREBASE_CLIENT_EMAIL
            and settings.FIREBASE_PRIVATE_KEY
        ):
            cred = credentials.Certificate(
                {
                    "type": "service_account",
                    "project_id": settings.FIREBASE_PROJECT_ID,
                    "client_email": settings.FIREBASE_CLIENT_EMAIL,
                    "private_key": settings.FIREBASE_PRIVATE_KEY,
                    "token_uri": "https://oauth2.googleapis.com/token",
                }
            )
            _fcm_app = firebase_admin.initialize_app(cred, name=_FCM_APP_NAME)
            _fcm_meta = {
                "configured": True,
                "project_id": settings.FIREBASE_PROJECT_ID,
                "client_email": settings.FIREBASE_CLIENT_EMAIL,
                "source": "env",
                "error": None,
            }
            log.info(
                "push.fcm.initialized",
                project_id=_fcm_meta["project_id"],
                source="env",
            )
            return _fcm_app

        _fcm_meta["error"] = "No Firebase service account credentials found."
        return None
    except Exception as exc:
        _fcm_meta["error"] = str(exc)
        log.warning("push.fcm.init_failed", error=str(exc))
        return None


def fcm_status() -> dict[str, Any]:
    """Safe status summary of FCM HTTP v1 configuration (never exposes secrets)."""
    _ensure_fcm_app()
    return dict(_fcm_meta)


def _is_expo_token(token: str) -> bool:
    return token.startswith("ExponentPushToken[") or token.startswith("ExpoPushToken[")


async def active_tokens_for_users(
    tenant: AsyncSession,
    user_ids: Iterable[uuid.UUID] | None = None,
) -> list[str]:
    """Active push tokens for specific users, or the whole society if None."""
    stmt = select(PushToken.token).where(PushToken.is_active.is_(True))
    if user_ids is not None:
        ids = list(dict.fromkeys(user_ids))
        if not ids:
            return []
        stmt = stmt.where(PushToken.user_id.in_(ids))
    return [t for t in await tenant.scalars(stmt) if t]


async def _deactivate_tokens(society_id: uuid.UUID | None, invalid_tokens: list[str]) -> None:
    if not invalid_tokens or society_id is None:
        return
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
        log.warning("push.deactivate_failed", count=len(invalid_tokens))


async def _send_expo_tokens(
    expo_tokens: list[str],
    *,
    title: str,
    body: str | None = None,
    data: dict[str, Any] | None = None,
) -> tuple[int, int, list[str]]:
    if not expo_tokens:
        return 0, 0, []

    sent = 0
    failed = 0
    invalid_tokens: list[str] = []

    async with httpx.AsyncClient(timeout=10.0) as client:
        for i in range(0, len(expo_tokens), BATCH_SIZE):
            chunk = expo_tokens[i : i + BATCH_SIZE]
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

    return sent, failed, invalid_tokens


def _send_fcm_tokens_sync(
    fcm_tokens: list[str],
    *,
    title: str,
    body: str | None = None,
    data: dict[str, Any] | None = None,
) -> tuple[int, int, list[str]]:
    app = _ensure_fcm_app()
    if app is None or not fcm_tokens:
        return 0, len(fcm_tokens) if fcm_tokens else 0, []

    from firebase_admin import messaging

    # FCM data payloads must contain string values only.
    str_data = {str(k): str(v) for k, v in (data or {}).items() if v is not None}

    sent = 0
    failed = 0
    invalid_tokens: list[str] = []

    for i in range(0, len(fcm_tokens), 500):
        chunk = fcm_tokens[i : i + 500]
        msg = messaging.MulticastMessage(
            tokens=chunk,
            notification=messaging.Notification(title=title, body=body or ""),
            data=str_data,
            android=messaging.AndroidConfig(
                priority="high",
                notification=messaging.AndroidNotification(
                    sound="default",
                    channel_id="default",
                    default_vibrate_timings=True,
                    priority="max",
                ),
            ),
            apns=messaging.APNSConfig(
                payload=messaging.APNSPayload(
                    aps=messaging.Aps(sound="default", badge=1),
                )
            ),
        )
        try:
            response = messaging.send_each_for_multicast(msg, app=app)
            sent += response.success_count
            failed += response.failure_count
            for token, send_resp in zip(chunk, response.responses):
                if send_resp.success:
                    continue
                err = send_resp.exception
                if err is not None and err.__class__.__name__ in (
                    "UnregisteredError",
                    "SenderIdMismatchError",
                    "InvalidArgumentError",
                ):
                    invalid_tokens.append(token)
                log.warning(
                    "push.fcm.token_failed",
                    error=str(err) if err else "unknown",
                )
        except Exception as exc:
            failed += len(chunk)
            log.warning("push.fcm.send_failed", error=str(exc))

    return sent, failed, invalid_tokens


async def send_expo_push(
    tokens: list[str],
    *,
    title: str,
    body: str | None = None,
    data: dict[str, Any] | None = None,
    society_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    """Dispatch notifications across both Expo Push Service and FCM HTTP v1."""
    unique = [t.strip() for t in dict.fromkeys(tokens) if t and t.strip()]
    expo_tokens = [t for t in unique if _is_expo_token(t)]
    fcm_tokens = [t for t in unique if not _is_expo_token(t)]

    expo_sent, expo_failed, expo_invalid = await _send_expo_tokens(
        expo_tokens, title=title, body=body, data=data
    )

    fcm_sent = 0
    fcm_failed = 0
    fcm_invalid: list[str] = []
    if fcm_tokens:
        fcm_sent, fcm_failed, fcm_invalid = await asyncio.to_thread(
            _send_fcm_tokens_sync, fcm_tokens, title=title, body=body, data=data
        )

    invalid_tokens = expo_invalid + fcm_invalid
    await _deactivate_tokens(society_id, invalid_tokens)

    total_sent = expo_sent + fcm_sent
    total_failed = expo_failed + fcm_failed
    log.info(
        "push.completed",
        expo_sent=expo_sent,
        fcm_sent=fcm_sent,
        failed=total_failed,
        deactivated=len(invalid_tokens),
    )
    return {
        "sent": total_sent,
        "expo_sent": expo_sent,
        "fcm_sent": fcm_sent,
        "failed": total_failed,
        "invalid_tokens": invalid_tokens,
    }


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
