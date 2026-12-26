"""Platform endpoints — SUPER_ADMIN only, central database.

``POST /platform/societies`` is the only endpoint in the API that accepts
society identity as input, because it is creating one. Everywhere else the
society is resolved from the principal.
"""

from __future__ import annotations

import uuid
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Query, Request, UploadFile
from pydantic import BaseModel, Field

from app.api.deps import CentralSession, SuperAdmin, TenantManager
from app.core.config import get_settings
from app.core.errors import NestFlowError, NotFoundError, ValidationError
from app.models.central import SocietyStatus
from app.repositories.tenant import ThemeRepository
from app.schemas.common import Envelope, Page, PageParams, ok
from app.schemas.platform import (
    PlanCreate,
    PlanRead,
    PlanUpdate,
    SocietyCreate,
    SocietyDetail,
    SocietyLockRequest,
    SocietyProvisionResult,
    SocietyRead,
    SocietyUpdate,
    SubscriptionAssign,
    SubscriptionExtend,
    SubscriptionRead,
)
from app.services.platform import (
    PlanService,
    PlatformAuditService,
    PlatformUserService,
    SocietyService,
    SubscriptionService,
)

router = APIRouter(prefix="/platform", tags=["platform"])

PageDep = Annotated[PageParams, Depends()]


def _rid(request: Request) -> str | None:
    return getattr(request.state, "request_id", None)


# --------------------------------------------------------------------------- #
# Dashboard
# --------------------------------------------------------------------------- #


@router.get("/dashboard", response_model=Envelope[dict], summary="Platform dashboard")
async def dashboard(
    principal: SuperAdmin, central: CentralSession, manager: TenantManager
) -> dict[str, Any]:
    return ok(await SocietyService(central, manager).dashboard())


# --------------------------------------------------------------------------- #
# Societies
# --------------------------------------------------------------------------- #


@router.get("/societies", response_model=Envelope[Page[SocietyRead]], summary="List societies")
async def list_societies(
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
    params: PageDep,
    status: Annotated[SocietyStatus | None, Query()] = None,
    include_archived: Annotated[bool, Query()] = False,
) -> dict[str, Any]:
    service = SocietyService(central, manager)
    rows, total = await service.societies.list(
        page=params.page,
        limit=params.limit,
        q=params.q,
        status=status,
        include_archived=include_archived,
    )
    return ok(
        Page.build(
            [SocietyRead.model_validate(r) for r in rows],
            page=params.page,
            limit=params.limit,
            total=total,
        )
    )


@router.post(
    "/societies",
    response_model=Envelope[SocietyProvisionResult],
    status_code=201,
    summary="Create and provision a society",
    description=(
        "Creates the central record, allocates and creates the tenant "
        "PostgreSQL database, runs tenant migrations, seeds roles, permissions, "
        "settings and theme, creates the society admin and assigns a "
        "subscription. Idempotent and resumable via the retry endpoint."
    ),
)
async def create_society(
    body: SocietyCreate,
    request: Request,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    result = await SocietyService(central, manager).create(
        body, principal, request_id=_rid(request)
    )

    from app.services.email import (
        create_password_setup_token,
        load_smtp_config,
        send_admin_invite_email,
    )

    invite_token = create_password_setup_token(
        email=result.admin.email,
        society_id=str(result.society.id),
    )
    frontend_url = load_smtp_config()["frontend_url"]
    setup_url = f"{frontend_url}/set-password?token={invite_token}"
    invite_sent = await send_admin_invite_email(
        to_email=result.admin.email,
        display_name=result.admin.display_name,
        society_name=result.society.name,
        setup_url=setup_url,
    )

    return ok(
        {
            "society": SocietyRead.model_validate(result.society),
            "database_name": result.database_name,
            "alembic_revision": result.alembic_revision,
            "admin_email": result.admin.email,
            "admin_firebase_uid": result.admin.firebase_uid,
            "invite_email_sent": invite_sent,
            "subscription": {
                "id": result.subscription.id,
                "plan_name": result.subscription.plan.name if result.subscription.plan else None,
                "status": result.subscription.status,
                "start_date": result.subscription.start_date,
                "end_date": result.subscription.end_date,
            },
            "resumed": result.resumed,
        },
        message=(
            f"Society '{result.society.name}' provisioned successfully. "
            + (
                f"Password setup email sent to {result.admin.email}."
                if invite_sent
                else "Password setup email could not be sent (check SMTP settings)."
            )
        ),
    )


@router.get(
    "/societies/{society_id}",
    response_model=Envelope[SocietyDetail],
    summary="Society detail",
)
async def get_society(
    society_id: uuid.UUID,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    detail = await SocietyService(central, manager).detail(society_id)
    payload = SocietyDetail.model_validate(detail["society"]).model_dump()
    payload["registry"] = detail["registry"]
    payload["user_count"] = detail["user_count"]
    payload["admin_count"] = detail["admin_count"]
    payload["logo_url"] = None
    if detail["registry"] is not None:
        try:
            async with manager.session(society_id) as tenant:
                theme_row = await ThemeRepository(tenant).get()
                if theme_row is not None:
                    payload["logo_url"] = theme_row.logo_url
        except Exception:
            payload["logo_url"] = None
    if (sub := detail["subscription"]) is not None:
        from datetime import date

        payload["subscription"] = {
            "id": sub.id,
            "plan_name": sub.plan.name if sub.plan else None,
            "status": sub.status,
            "start_date": sub.start_date,
            "end_date": sub.end_date,
            "days_remaining": max((sub.end_date - date.today()).days, 0),
        }
    return ok(payload)


@router.patch(
    "/societies/{society_id}", response_model=Envelope[SocietyRead], summary="Update a society"
)
async def update_society(
    society_id: uuid.UUID,
    body: SocietyUpdate,
    request: Request,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    society = await SocietyService(central, manager).update(
        society_id, body, principal, request_id=_rid(request)
    )
    return ok(SocietyRead.model_validate(society), message="Society updated.")


_ALLOWED_LOGO_EXTS = frozenset({".png", ".jpg", ".jpeg", ".webp", ".svg"})
_MAX_LOGO_BYTES = 2 * 1024 * 1024


@router.post(
    "/societies/{society_id}/logo",
    response_model=Envelope[dict[str, str | None]],
    summary="Upload a society logo (stored locally and saved in theme_settings)",
)
async def upload_society_logo(
    society_id: uuid.UUID,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
    file: Annotated[UploadFile, File(...)],
) -> dict[str, Any]:
    await SocietyService(central, manager).get(society_id)

    ext = Path(file.filename or "").suffix.lower()
    if ext not in _ALLOWED_LOGO_EXTS:
        raise ValidationError("Logo must be a PNG, JPG, WEBP, or SVG image.")

    data = await file.read()
    if not data:
        raise ValidationError("Uploaded file is empty.")
    if len(data) > _MAX_LOGO_BYTES:
        raise ValidationError("Logo must be 2 MB or smaller.")

    settings = get_settings()
    logos_dir = Path(settings.STORAGE_LOCAL_PATH) / "logos"
    logos_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{society_id}-{uuid.uuid4().hex[:8]}{ext}"
    (logos_dir / filename).write_bytes(data)

    public_url = f"{settings.STORAGE_PUBLIC_BASE_URL.rstrip('/')}/logos/{filename}"
    try:
        async with manager.session(society_id) as tenant:
            theme_row = await ThemeRepository(tenant).get()
            if theme_row is None:
                raise NotFoundError("Society theme")
            theme_row.logo_url = public_url
            await tenant.commit()
    except NestFlowError:
        raise
    except Exception as exc:
        raise ValidationError("Could not save logo metadata to the society database.") from exc

    return ok({"logo_url": public_url}, message="Logo uploaded.")


@router.delete(
    "/societies/{society_id}/logo",
    response_model=Envelope[dict[str, str | None]],
    summary="Remove a society logo",
)
async def delete_society_logo(
    society_id: uuid.UUID,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    await SocietyService(central, manager).get(society_id)
    async with manager.session(society_id) as tenant:
        theme_row = await ThemeRepository(tenant).get()
        if theme_row is not None:
            theme_row.logo_url = None
            await tenant.commit()
    return ok({"logo_url": None}, message="Logo removed.")


@router.post(
    "/societies/{society_id}/lock",
    response_model=Envelope[SocietyRead],
    summary="Lock a society",
)
async def lock_society(
    society_id: uuid.UUID,
    body: SocietyLockRequest,
    request: Request,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    society = await SocietyService(central, manager).lock(
        society_id, body.reason, principal, request_id=_rid(request)
    )
    return ok(SocietyRead.model_validate(society), message="Society locked.")


@router.post(
    "/societies/{society_id}/unlock",
    response_model=Envelope[SocietyRead],
    summary="Unlock a society",
)
async def unlock_society(
    society_id: uuid.UUID,
    request: Request,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    society = await SocietyService(central, manager).unlock(
        society_id, principal, request_id=_rid(request)
    )
    return ok(SocietyRead.model_validate(society), message="Society unlocked.")


@router.post(
    "/societies/{society_id}/archive",
    response_model=Envelope[SocietyRead],
    summary="Archive a society",
)
async def archive_society(
    society_id: uuid.UUID,
    request: Request,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    society = await SocietyService(central, manager).archive(
        society_id, principal, request_id=_rid(request)
    )
    return ok(SocietyRead.model_validate(society), message="Society archived.")


@router.post(
    "/societies/{society_id}/retry-provisioning",
    response_model=Envelope[SocietyProvisionResult],
    summary="Resume failed provisioning",
)
async def retry_provisioning(
    society_id: uuid.UUID,
    request: Request,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    result = await SocietyService(central, manager).retry_provisioning(
        society_id, principal, request_id=_rid(request)
    )
    return ok(
        {
            "society": SocietyRead.model_validate(result.society),
            "database_name": result.database_name,
            "alembic_revision": result.alembic_revision,
            "admin_email": result.admin.email,
            "admin_firebase_uid": result.admin.firebase_uid,
            "subscription": {
                "id": result.subscription.id,
                "plan_name": result.subscription.plan.name if result.subscription.plan else None,
                "status": result.subscription.status,
                "start_date": result.subscription.start_date,
                "end_date": result.subscription.end_date,
            },
            "resumed": True,
        },
        message="Provisioning resumed successfully.",
    )


@router.get(
    "/societies/{society_id}/verify",
    response_model=Envelope[dict],
    summary="Verify tenant database contents",
    description="Diagnostic: reports the tables, roles and seeded data actually "
    "present in the society's own database.",
)
async def verify_society(
    society_id: uuid.UUID,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    from app.repositories.central import DatabaseRegistryRepository
    from app.services.provisioning import ProvisioningService

    registry = await DatabaseRegistryRepository(central).get_by_society(society_id)
    if registry is None:
        raise NotFoundError("Database registration")
    await manager.register(society_id, registry.database_name)
    return ok(await ProvisioningService(central, manager).verify_tenant(society_id))


# --------------------------------------------------------------------------- #
# Plans
# --------------------------------------------------------------------------- #


@router.get("/plans", response_model=Envelope[list[PlanRead]], summary="List plans")
async def list_plans(
    principal: SuperAdmin,
    central: CentralSession,
    active_only: Annotated[bool, Query()] = False,
) -> dict[str, Any]:
    plans = await PlanService(central).list(active_only=active_only)
    return ok([PlanRead.model_validate(p) for p in plans])


@router.post(
    "/plans", response_model=Envelope[PlanRead], status_code=201, summary="Create a plan"
)
async def create_plan(
    body: PlanCreate, request: Request, principal: SuperAdmin, central: CentralSession
) -> dict[str, Any]:
    plan = await PlanService(central).create(body, principal, request_id=_rid(request))
    return ok(PlanRead.model_validate(plan), message="Plan created.")


@router.patch("/plans/{plan_id}", response_model=Envelope[PlanRead], summary="Update a plan")
async def update_plan(
    plan_id: uuid.UUID,
    body: PlanUpdate,
    request: Request,
    principal: SuperAdmin,
    central: CentralSession,
) -> dict[str, Any]:
    plan = await PlanService(central).update(plan_id, body, principal, request_id=_rid(request))
    return ok(PlanRead.model_validate(plan), message="Plan updated.")


# --------------------------------------------------------------------------- #
# Subscriptions
# --------------------------------------------------------------------------- #


@router.get(
    "/subscriptions",
    response_model=Envelope[list[SubscriptionRead]],
    summary="Subscriptions for a society",
)
async def list_subscriptions(
    principal: SuperAdmin,
    central: CentralSession,
    society_id: Annotated[uuid.UUID, Query()],
) -> dict[str, Any]:
    from app.repositories.central import SubscriptionRepository

    rows = await SubscriptionRepository(central).list_by_society(society_id)
    return ok(
        [
            SubscriptionRead.model_validate(r).model_copy(
                update={"plan_name": r.plan.name if r.plan else None}
            )
            for r in rows
        ]
    )


@router.post(
    "/subscriptions",
    response_model=Envelope[SubscriptionRead],
    status_code=201,
    summary="Assign a subscription",
)
async def assign_subscription(
    body: SubscriptionAssign,
    request: Request,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    sub = await SubscriptionService(central, manager).assign(
        body, principal, request_id=_rid(request)
    )
    return ok(SubscriptionRead.model_validate(sub), message="Subscription assigned.")


@router.post(
    "/subscriptions/{subscription_id}/extend",
    response_model=Envelope[SubscriptionRead],
    summary="Extend a subscription",
)
async def extend_subscription(
    subscription_id: uuid.UUID,
    body: SubscriptionExtend,
    request: Request,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    sub = await SubscriptionService(central, manager).extend(
        subscription_id, body, principal, request_id=_rid(request)
    )
    return ok(SubscriptionRead.model_validate(sub), message="Subscription extended.")


@router.post(
    "/subscriptions/{subscription_id}/suspend",
    response_model=Envelope[SubscriptionRead],
    summary="Suspend a subscription",
)
async def suspend_subscription(
    subscription_id: uuid.UUID,
    request: Request,
    principal: SuperAdmin,
    central: CentralSession,
    manager: TenantManager,
    reason: Annotated[str | None, Query(max_length=500)] = None,
) -> dict[str, Any]:
    sub = await SubscriptionService(central, manager).suspend(
        subscription_id, reason, principal, request_id=_rid(request)
    )
    return ok(SubscriptionRead.model_validate(sub), message="Subscription suspended.")


# --------------------------------------------------------------------------- #
# Users & audit
# --------------------------------------------------------------------------- #


@router.get("/users", response_model=Envelope[Page[dict]], summary="List platform users")
async def list_platform_users(
    principal: SuperAdmin,
    central: CentralSession,
    params: PageDep,
    society_id: Annotated[uuid.UUID | None, Query()] = None,
) -> dict[str, Any]:
    from app.schemas.platform import PlatformUserRead

    rows, total = await PlatformUserService(central).list(
        page=params.page, limit=params.limit, q=params.q, society_id=society_id
    )
    return ok(
        Page.build(
            [PlatformUserRead.model_validate(r).model_dump() for r in rows],
            page=params.page,
            limit=params.limit,
            total=total,
        )
    )


class PlatformUserUpdateRequest(BaseModel):
    email: str | None = Field(default=None, min_length=3, max_length=255)
    is_active: bool | None = None


@router.patch(
    "/users/{user_id}",
    response_model=Envelope[dict],
    summary="Update a platform user's email or active status",
)
async def update_platform_user(
    user_id: uuid.UUID,
    body: PlatformUserUpdateRequest,
    principal: SuperAdmin,
    central: CentralSession,
) -> dict[str, Any]:
    from app.core.errors import ConflictError, ValidationError
    from app.repositories.central import PlatformUserRepository
    from app.schemas.platform import PlatformUserRead

    repo = PlatformUserRepository(central)
    user = await repo.get(user_id)
    if user is None:
        raise NotFoundError("Platform user not found.")

    if body.email is not None:
        new_email = body.email.strip().lower()
        if "@" not in new_email:
            raise ValidationError("Enter a valid email address.")
        if new_email != user.email.lower():
            existing = await repo.get_by_email_in_society(new_email, user.society_id)
            if existing is not None and existing.id != user.id:
                raise ConflictError(f"Another account already uses {new_email}.")
            user.email = new_email
            if user.firebase_uid.startswith("pending:"):
                user.firebase_uid = f"pending:{new_email}"

    if body.is_active is not None:
        if user.id == principal.platform_user_id and not body.is_active:
            raise ValidationError("You cannot deactivate your own account.")
        user.is_active = body.is_active

    await central.flush()
    return ok(
        PlatformUserRead.model_validate(user).model_dump(),
        message="User updated successfully.",
    )


@router.post(
    "/users/{user_id}/resend-password-email",
    response_model=Envelope[dict],
    summary="Resend password setup/reset email to a platform user",
)
async def resend_password_email(
    user_id: uuid.UUID,
    principal: SuperAdmin,
    central: CentralSession,
) -> dict[str, Any]:
    from app.core.errors import ValidationError
    from app.repositories.central import PlatformUserRepository, SocietyRepository
    from app.services.email import (
        create_password_setup_token,
        load_smtp_config,
        send_admin_invite_email,
    )

    user = await PlatformUserRepository(central).get(user_id)
    if user is None:
        raise NotFoundError("Platform user not found.")

    society_name = "NestFlow"
    if user.society_id is not None:
        society = await SocietyRepository(central).get(user.society_id)
        if society is not None:
            society_name = society.name

    token = create_password_setup_token(
        email=user.email,
        society_id=str(user.society_id) if user.society_id else None,
    )
    frontend_url = load_smtp_config()["frontend_url"]
    setup_url = f"{frontend_url}/set-password?token={token}"
    sent = await send_admin_invite_email(
        to_email=user.email,
        display_name=user.display_name,
        society_name=society_name,
        setup_url=setup_url,
    )
    if not sent:
        raise ValidationError("Could not send email. Check your SMTP settings.")

    return ok(
        {"sent": True, "email": user.email},
        message=f"Password setup email sent to {user.email}.",
    )


@router.get("/audit-logs", response_model=Envelope[Page[dict]], summary="Platform audit log")
async def list_audit_logs(
    principal: SuperAdmin,
    central: CentralSession,
    params: PageDep,
    society_id: Annotated[uuid.UUID | None, Query()] = None,
    action: Annotated[str | None, Query(max_length=80)] = None,
) -> dict[str, Any]:
    from app.schemas.platform import AuditLogRead

    rows, total = await PlatformAuditService(central).list(
        page=params.page, limit=params.limit, society_id=society_id, action=action
    )
    return ok(
        Page.build(
            [AuditLogRead.model_validate(r).model_dump() for r in rows],
            page=params.page,
            limit=params.limit,
            total=total,
        )
    )


# --------------------------------------------------------------------------- #
# SMTP test email
# --------------------------------------------------------------------------- #


class SmtpTestRequest(BaseModel):
    to_email: str = Field(min_length=3, max_length=255)
    host: str | None = None
    port: int | None = Field(default=None, ge=1, le=65535)
    encryption: str | None = None
    username: str | None = None
    password: str | None = None
    from_name: str | None = None
    from_email: str | None = None


def _send_smtp_email_sync(
    *,
    host: str,
    port: int,
    encryption: str,
    username: str,
    password: str,
    from_name: str,
    from_email: str,
    to_email: str,
) -> None:
    import smtplib
    import ssl
    from email.message import EmailMessage

    msg = EmailMessage()
    msg["Subject"] = "NestFlow SMTP Test Email"
    msg["From"] = f"{from_name} <{from_email}>" if from_name else from_email
    msg["To"] = to_email
    msg.set_content(
        f"This is a test email from NestFlow.\n\n"
        f"SMTP Host: {host}:{port} ({encryption.upper()})\n"
        f"From: {from_email}\n"
    )

    enc = encryption.lower()
    if enc == "ssl":
        context = ssl.create_default_context()
        with smtplib.SMTP_SSL(host, port, timeout=15, context=context) as server:
            if username and password:
                server.login(username, password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=15) as server:
            server.ehlo()
            if enc == "starttls":
                context = ssl.create_default_context()
                server.starttls(context=context)
                server.ehlo()
            if username and password:
                server.login(username, password)
            server.send_message(msg)


@router.post(
    "/settings/smtp/test",
    response_model=Envelope[dict],
    summary="Send a test email via SMTP",
)
async def test_smtp(
    body: SmtpTestRequest,
    principal: SuperAdmin,
) -> dict[str, Any]:
    import asyncio
    import os
    from pathlib import Path

    from app.core.errors import ValidationError

    # Load apps/api/.env fallback values if not already in os.environ
    env_file = Path(__file__).resolve().parents[3] / ".env"
    file_env: dict[str, str] = {}
    if env_file.exists():
        for raw_line in env_file.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            file_env[k.strip()] = v.strip()

    def cfg(key: str, default: str = "") -> str:
        return os.environ.get(key) or file_env.get(key, default)

    host = (body.host or cfg("SMTP_HOST")).strip()
    port = body.port or int(cfg("SMTP_PORT", "587"))
    encryption = (body.encryption or cfg("SMTP_ENCRYPTION", "starttls")).strip().lower()
    username = (body.username or cfg("SMTP_USERNAME")).strip()
    password = body.password if body.password else cfg("SMTP_PASSWORD")
    from_name = (body.from_name or cfg("SMTP_FROM_NAME", "NestFlow")).strip()
    from_email = (body.from_email or cfg("SMTP_FROM_EMAIL")).strip()

    if not host:
        raise ValidationError("SMTP host is not configured.")
    if not from_email:
        raise ValidationError("SMTP From Email is not configured.")

    try:
        await asyncio.to_thread(
            _send_smtp_email_sync,
            host=host,
            port=port,
            encryption=encryption,
            username=username,
            password=password,
            from_name=from_name,
            from_email=from_email,
            to_email=body.to_email.strip(),
        )
    except Exception as exc:
        raise ValidationError(f"SMTP send failed: {exc}") from exc

    return ok(
        {
            "sent": True,
            "to_email": body.to_email.strip(),
            "host": host,
            "port": port,
            "encryption": encryption,
        },
        message=f"Test email sent to {body.to_email.strip()} via {host}:{port}.",
    )
