"""Society-scoped endpoints.

Every route here operates on the caller's own tenant session. There is no
society parameter anywhere in this module — by construction.
"""

from __future__ import annotations

import uuid
from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request

from app.api.deps import (
    CentralSession,
    ContextDep,
    SocietyMember,
    TenantSession,
    require_permission,
)
from app.auth.principal import Principal
from app.core.permissions import Permission
from app.schemas.common import Envelope, Page, PageParams, ok
from app.schemas.society import (
    RoleCreate,
    RoleUpdate,
    RoleWithPermissions,
    SocietyDashboard,
    SocietySettingsRead,
    SocietySettingsUpdate,
    TenantUserCreate,
    TenantUserRead,
    TenantUserUpdate,
    UserRolesUpdate,
)
from app.schemas.theme import ThemePresets, ThemeRead, ThemeUpdate
from app.services.society import (
    RoleService,
    SocietyDashboardService,
    SocietySettingsService,
    TenantUserService,
    ThemeService,
)

router = APIRouter(tags=["society"])

PageDep = Annotated[PageParams, Depends()]


def _rid(request: Request) -> str | None:
    return getattr(request.state, "request_id", None)


# --------------------------------------------------------------------------- #
# Society
# --------------------------------------------------------------------------- #


@router.get("/society", response_model=Envelope[dict], summary="Current society")
async def get_society(context: ContextDep) -> dict[str, Any]:
    society = context.society
    if society is None:
        return ok(None)
    return ok(
        {
            "id": society.id,
            "name": society.name,
            "slug": society.slug,
            "status": society.status,
            "city": society.city,
            "state": society.state,
            "pincode": society.pincode,
            "contact_email": society.contact_email,
            "contact_phone": society.contact_phone,
            "timezone": society.timezone,
            "total_flats": society.total_flats,
        }
    )


@router.get(
    "/society/dashboard", response_model=Envelope[SocietyDashboard], summary="Society dashboard"
)
async def society_dashboard(
    context: ContextDep,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.SOCIETY_READ))],
) -> dict[str, Any]:
    data = await SocietyDashboardService(tenant).build(principal)
    sub = context.subscription
    data["subscription_status"] = sub.status.value if sub else "NONE"
    data["subscription_days_remaining"] = (
        max((sub.end_date - date.today()).days, 0) if sub else 0
    )
    data["provisioned_at"] = context.society.created_at if context.society else None
    return ok(data)


@router.get(
    "/society/settings",
    response_model=Envelope[SocietySettingsRead],
    summary="Society settings",
)
async def get_settings(
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.SOCIETY_READ))],
) -> dict[str, Any]:
    settings = await SocietySettingsService(tenant).get()
    return ok(SocietySettingsRead.model_validate(settings))


@router.put(
    "/society/settings",
    response_model=Envelope[SocietySettingsRead],
    summary="Update society settings",
)
async def update_settings(
    body: SocietySettingsUpdate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.SOCIETY_SETTINGS_MANAGE))
    ],
) -> dict[str, Any]:
    settings = await SocietySettingsService(tenant).update(
        body, principal, request_id=_rid(request)
    )
    return ok(SocietySettingsRead.model_validate(settings), message="Settings updated.")


# --------------------------------------------------------------------------- #
# Theme
# --------------------------------------------------------------------------- #


@router.get("/theme", response_model=Envelope[ThemeRead], summary="Current society theme")
async def get_theme(
    context: ContextDep,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    if not principal.has_any(Permission.THEME_READ, Permission.THEME_UPDATE):
        from app.core.errors import ResourceForbiddenError

        raise ResourceForbiddenError("You do not have permission to perform this action.")
    theme = await ThemeService(tenant).get()
    payload = ThemeRead.model_validate(theme).model_dump()
    payload["society_name"] = context.society.name if context.society else None
    return ok(payload)


@router.put("/theme", response_model=Envelope[ThemeRead], summary="Update the society theme")
async def update_theme(
    body: ThemeUpdate,
    request: Request,
    context: ContextDep,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.THEME_UPDATE))],
) -> dict[str, Any]:
    theme = await ThemeService(tenant).update(body, principal, request_id=_rid(request))
    payload = ThemeRead.model_validate(theme).model_dump()
    payload["society_name"] = context.society.name if context.society else None
    return ok(payload, message="Appearance updated.")


@router.post("/theme/reset", response_model=Envelope[ThemeRead], summary="Reset to default theme")
async def reset_theme(
    request: Request,
    context: ContextDep,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.THEME_UPDATE))],
) -> dict[str, Any]:
    theme = await ThemeService(tenant).reset(principal, request_id=_rid(request))
    payload = ThemeRead.model_validate(theme).model_dump()
    payload["society_name"] = context.society.name if context.society else None
    return ok(payload, message="Appearance reset to default.")


@router.get("/theme/presets", response_model=Envelope[ThemePresets], summary="Theme presets")
async def theme_presets(principal: SocietyMember) -> dict[str, Any]:
    return ok(ThemePresets())


# --------------------------------------------------------------------------- #
# Users & roles
# --------------------------------------------------------------------------- #


@router.get("/users", response_model=Envelope[Page[TenantUserRead]], summary="List society users")
async def list_users(
    tenant: TenantSession,
    params: PageDep,
    principal: Annotated[Principal, Depends(require_permission(Permission.USER_READ))],
    role: Annotated[str | None, Query(max_length=50)] = None,
    is_active: Annotated[bool | None, Query()] = None,
) -> dict[str, Any]:
    rows, total = await TenantUserService(tenant).list(
        page=params.page, limit=params.limit, q=params.q, role_code=role, is_active=is_active
    )
    return ok(Page.build(rows, page=params.page, limit=params.limit, total=total))


@router.post(
    "/users",
    response_model=Envelope[TenantUserRead],
    status_code=201,
    summary="Create a society user",
    description=(
        "Creates the tenant user *and* the matching central platform_users row "
        "so the account can authenticate. Both writes happen before either "
        "session commits."
    ),
)
async def create_user(
    body: TenantUserCreate,
    request: Request,
    tenant: TenantSession,
    central: CentralSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.USER_CREATE))],
) -> dict[str, Any]:
    from app.models.central import PlatformUser
    from app.repositories.central import PlatformUserRepository

    service = TenantUserService(tenant)
    user = await service.create(body, principal, request_id=_rid(request))

    # The central row is what makes this account resolvable at sign-in.
    repo = PlatformUserRepository(central)
    existing = await repo.get_by_email_in_society(str(body.email), principal.society_id)
    if existing is None:
        await repo.create(
            PlatformUser(
                firebase_uid=body.firebase_uid or f"pending:{str(body.email).lower()}",
                email=str(body.email).lower(),
                phone=body.phone,
                display_name=body.full_name,
                is_super_admin=False,
                society_id=principal.society_id,
                tenant_user_id=user["id"],
                is_active=True,
            )
        )
    else:
        existing.tenant_user_id = user["id"]

    # Send password-setup / invite email (best-effort via configured SMTP).
    from app.models.central import Society
    from app.services.email import (
        create_password_setup_token,
        load_smtp_config,
        send_member_invite_email,
    )

    society = await central.get(Society, principal.society_id) if principal.society_id else None
    society_name = society.name if society is not None else "your society"
    invite_token = create_password_setup_token(
        email=str(body.email),
        society_id=str(principal.society_id) if principal.society_id else None,
    )
    frontend_url = load_smtp_config()["frontend_url"]
    setup_url = f"{frontend_url}/set-password?token={invite_token}"
    invite_sent = await send_member_invite_email(
        to_email=str(body.email),
        display_name=body.full_name,
        society_name=society_name,
        setup_url=setup_url,
    )
    msg = (
        "User created and password setup email sent."
        if invite_sent
        else "User created. SMTP is not configured/enabled, so no email was sent."
    )
    return ok(user, message=msg)


@router.get("/users/{user_id}", response_model=Envelope[TenantUserRead], summary="User detail")
async def get_user(
    user_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.USER_READ))],
) -> dict[str, Any]:
    return ok(await TenantUserService(tenant).get(user_id))


@router.patch(
    "/users/{user_id}", response_model=Envelope[TenantUserRead], summary="Update a user"
)
async def update_user(
    user_id: uuid.UUID,
    body: TenantUserUpdate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.USER_UPDATE))],
) -> dict[str, Any]:
    user = await TenantUserService(tenant).update(
        user_id, body, principal, request_id=_rid(request)
    )
    return ok(user, message="User updated.")


@router.put(
    "/users/{user_id}/roles", response_model=Envelope[TenantUserRead], summary="Set user roles"
)
async def set_user_roles(
    user_id: uuid.UUID,
    body: UserRolesUpdate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.ROLE_ASSIGN))],
) -> dict[str, Any]:
    user = await TenantUserService(tenant).set_roles(
        user_id, body.role_codes, principal, request_id=_rid(request)
    )
    return ok(user, message="Roles updated.")


@router.delete("/users/{user_id}", response_model=Envelope[dict], summary="Delete a user")
async def delete_user(
    user_id: uuid.UUID,
    request: Request,
    tenant: TenantSession,
    central: CentralSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.USER_DELETE))],
) -> dict[str, Any]:
    from app.repositories.central import PlatformUserRepository

    deleted = await TenantUserService(tenant).delete(
        user_id, principal, request_id=_rid(request)
    )
    if principal.society_id is not None:
        repo = PlatformUserRepository(central)
        central_user = await repo.get_by_email_in_society(deleted["email"], principal.society_id)
        if central_user is not None and not central_user.is_super_admin:
            await central.delete(central_user)
            await central.flush()
    return ok({"deleted": True}, message="User deleted.")


from pydantic import BaseModel as _BaseModel, Field as _Field


class AdminResetPasswordRequest(_BaseModel):
    password: Annotated[str | None, _Field(min_length=8, max_length=128)] = None
    send_email: bool = False


@router.post(
    "/users/{user_id}/reset-password",
    response_model=Envelope[dict[str, Any]],
    summary="Admin reset a member's password or send a reset link email",
)
async def reset_user_password(
    user_id: uuid.UUID,
    body: AdminResetPasswordRequest,
    tenant: TenantSession,
    central: CentralSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.USER_UPDATE))],
) -> dict[str, Any]:
    import base64
    import hashlib
    import os
    from datetime import datetime, timezone

    from app.core.errors import NotFoundError, ValidationError
    from app.models.central import Society
    from app.repositories.central import PlatformUserRepository
    from app.services.email import (
        create_password_setup_token,
        load_smtp_config,
        send_member_invite_email,
    )

    user = await TenantUserService(tenant).get(user_id)
    email = str(user["email"]).lower()
    repo = PlatformUserRepository(central)
    central_user = (
        await repo.get_by_email_in_society(email, principal.society_id)
        if principal.society_id is not None
        else None
    )
    if central_user is None:
        raise NotFoundError("Account")

    if body.password:
        salt = os.urandom(16)
        derived = hashlib.scrypt(body.password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
        central_user.password_hash = (
            f"scrypt$16384$8$1${base64.b64encode(salt).decode()}"
            f"${base64.b64encode(derived).decode()}"
        )
        central_user.password_changed_at = datetime.now(timezone.utc)
        await central.flush()
        return ok(
            {"email": email, "password_reset": True, "email_sent": False, "setup_url": None},
            message="Password updated.",
        )

    if not body.send_email:
        raise ValidationError("Enter a new password or choose to send a reset link email.")

    society = await central.get(Society, principal.society_id) if principal.society_id else None
    society_name = society.name if society is not None else "your society"
    token = create_password_setup_token(
        email=email,
        society_id=str(principal.society_id) if principal.society_id else None,
    )
    frontend_url = load_smtp_config()["frontend_url"]
    setup_url = f"{frontend_url}/set-password?token={token}"
    email_sent = await send_member_invite_email(
        to_email=email,
        display_name=str(user["full_name"]),
        society_name=society_name,
        setup_url=setup_url,
    )
    return ok(
        {
            "email": email,
            "password_reset": False,
            "email_sent": email_sent,
            "setup_url": setup_url,
        },
        message=(
            "Password reset email sent."
            if email_sent
            else "SMTP is not configured/enabled. Copy the reset link below to share manually."
        ),
    )


@router.get(
    "/roles", response_model=Envelope[list[RoleWithPermissions]], summary="Roles and permissions"
)
async def list_roles(
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.USER_READ))],
) -> dict[str, Any]:
    return ok(await RoleService(tenant).list_with_permissions())


@router.post(
    "/roles",
    response_model=Envelope[RoleWithPermissions],
    status_code=201,
    summary="Create a custom society role",
)
async def create_role(
    body: RoleCreate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.ROLE_ASSIGN))],
) -> dict[str, Any]:
    role = await RoleService(tenant).create(body, principal, request_id=_rid(request))
    return ok(role, message="Role created.")


@router.put(
    "/roles/{role_id}",
    response_model=Envelope[RoleWithPermissions],
    summary="Update a custom society role",
)
async def update_role(
    role_id: uuid.UUID,
    body: RoleUpdate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.ROLE_ASSIGN))],
) -> dict[str, Any]:
    role = await RoleService(tenant).update(
        role_id, body, principal, request_id=_rid(request)
    )
    return ok(role, message="Role updated.")


@router.delete(
    "/roles/{role_id}",
    response_model=Envelope[dict],
    summary="Delete a custom society role",
)
async def delete_role(
    role_id: uuid.UUID,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.ROLE_ASSIGN))],
) -> dict[str, Any]:
    await RoleService(tenant).delete(role_id, principal, request_id=_rid(request))
    return ok({"deleted": True}, message="Role deleted.")
