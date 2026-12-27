"""Authentication endpoints."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, File, Request, UploadFile

from app.api.deps import CentralSession, ContextDep, PrincipalDep, TenantManager
from app.core.config import get_settings
from app.core.errors import NotFoundError, ValidationError
from app.core.firebase import get_token_verifier
from app.models.central.audit import AuditAction
from app.repositories.central import PlatformUserRepository
from app.repositories.tenant import TenantUserRepository, ThemeRepository
from app.schemas.auth import MeResponse, ProfileRead, ProfileUpdate, SessionResponse
from app.schemas.common import Envelope, ok
from app.services.audit import AuditService
from app.services.navigation import build_navigation

router = APIRouter(prefix="/auth", tags=["auth"])

_ALLOWED_PROFILE_IMAGE_EXTS = frozenset({".png", ".jpg", ".jpeg", ".webp"})
_MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024


def _clean_interests(items: list[str]) -> list[str]:
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in items:
        label = " ".join(str(raw).strip().split())[:40]
        if not label:
            continue
        key = label.lower()
        if key in seen:
            continue
        seen.add(key)
        cleaned.append(label)
        if len(cleaned) >= 20:
            break
    return cleaned


async def _load_profile_fields(
    manager: TenantManager, principal: Any
) -> dict[str, Any]:
    if principal.society_id is None or principal.tenant_user_id is None:
        return {
            "phone": None,
            "avatar_url": None,
            "banner_url": None,
            "bio": None,
            "interests": [],
            "flat_numbers": [],
        }
    from sqlalchemy import select

    from app.models.tenant import Flat

    async with manager.session(principal.society_id) as tenant:
        user = await TenantUserRepository(tenant).get_by_id(principal.tenant_user_id)
        flat_numbers: list[str] = []
        if principal.flat_ids:
            rows = await tenant.scalars(
                select(Flat.flat_number)
                .where(Flat.id.in_(sorted(principal.flat_ids)))
                .order_by(Flat.flat_number)
            )
            flat_numbers = list(rows)
        if user is None:
            return {
                "phone": None,
                "avatar_url": None,
                "banner_url": None,
                "bio": None,
                "interests": [],
                "flat_numbers": flat_numbers,
            }
        return {
            "phone": user.phone,
            "avatar_url": user.avatar_url,
            "banner_url": user.banner_url,
            "bio": user.bio,
            "interests": list(user.interests or []),
            "flat_numbers": flat_numbers,
        }


async def _save_profile_image(
    *,
    kind: str,
    file: UploadFile,
    principal: PrincipalDep,
    manager: TenantManager,
) -> str:
    if principal.society_id is None or principal.tenant_user_id is None:
        raise ValidationError("Profile image uploads are available for society accounts.")

    ext = Path(file.filename or "").suffix.lower()
    if ext not in _ALLOWED_PROFILE_IMAGE_EXTS:
        raise ValidationError("Image must be a PNG, JPG, JPEG, or WEBP file.")

    data = await file.read()
    if not data:
        raise ValidationError("Uploaded file is empty.")
    if len(data) > _MAX_PROFILE_IMAGE_BYTES:
        raise ValidationError("Image must be 5 MB or smaller.")

    settings = get_settings()
    folder = f"profiles/{kind}s"
    target_dir = Path(settings.STORAGE_LOCAL_PATH) / folder
    target_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{principal.tenant_user_id}-{uuid.uuid4().hex[:8]}{ext}"
    (target_dir / filename).write_bytes(data)

    public_url = f"{settings.STORAGE_PUBLIC_BASE_URL.rstrip('/')}/{folder}/{filename}"
    async with manager.session(principal.society_id) as tenant:
        user = await TenantUserRepository(tenant).get_by_id(principal.tenant_user_id)
        if user is None:
            raise NotFoundError("User")
        if kind == "avatar":
            user.avatar_url = public_url
        else:
            user.banner_url = public_url
        await tenant.commit()
    return public_url


@router.get(
    "/me",
    response_model=Envelope[MeResponse],
    summary="Bootstrap the client",
    description=(
        "Returns the principal, society context, subscription, theme and "
        "navigation in one call so the shell renders without a request waterfall."
    ),
)
async def me(
    context: ContextDep,
    manager: TenantManager,
) -> dict[str, Any]:
    principal = context.principal

    society_ctx = None
    subscription_ctx = None
    theme = None

    if context.society is not None:
        society_ctx = {
            "id": context.society.id,
            "name": context.society.name,
            "slug": context.society.slug,
            "status": context.society.status,
            "city": context.society.city,
            "state": context.society.state,
            "timezone": context.society.timezone,
            "total_flats": context.society.total_flats,
        }

    if context.subscription is not None:
        sub = context.subscription
        subscription_ctx = {
            "status": sub.status,
            "plan_name": sub.plan.name if sub.plan else None,
            "start_date": sub.start_date,
            "end_date": sub.end_date,
            "days_remaining": max((sub.end_date - date.today()).days, 0),
            "is_trial": sub.status.value == "TRIAL",
        }

    if principal.society_id is not None:
        async with manager.session(principal.society_id) as tenant:
            theme_row = await ThemeRepository(tenant).get()
            if theme_row is not None:
                theme = {
                    "theme_mode": theme_row.theme_mode.value,
                    "primary_color": theme_row.primary_color,
                    "secondary_color": theme_row.secondary_color,
                    "accent_color": theme_row.accent_color,
                    "sidebar_color": theme_row.sidebar_color,
                    "border_radius": theme_row.border_radius,
                    "logo_url": theme_row.logo_url,
                    "society_name": context.society.name if context.society else None,
                    "updated_at": theme_row.updated_at,
                }

    profile_fields = await _load_profile_fields(manager, principal)

    return ok(
        {
            "principal": {
                "id": principal.platform_user_id,
                "firebase_uid": principal.firebase_uid,
                "email": principal.email,
                "display_name": principal.display_name,
                "is_super_admin": principal.is_super_admin,
                "society_id": principal.society_id,
                "tenant_user_id": principal.tenant_user_id,
                "roles": sorted(r.value for r in principal.roles),
                "permissions": sorted(p.value for p in principal.permissions),
                "flat_ids": sorted(principal.flat_ids),
                **profile_fields,
            },
            "society": society_ctx,
            "subscription": subscription_ctx,
            "theme": theme,
            "navigation": build_navigation(principal),
            "auth_provider": get_token_verifier().name,
            "server_time": datetime.now(timezone.utc),
        }
    )


@router.get(
    "/profile",
    response_model=Envelope[ProfileRead],
    summary="Read the signed-in user's profile",
)
async def get_profile(
    principal: PrincipalDep,
    manager: TenantManager,
) -> dict[str, Any]:
    fields = await _load_profile_fields(manager, principal)
    return ok(
        {
            "id": principal.platform_user_id,
            "email": principal.email,
            "display_name": principal.display_name,
            **fields,
        }
    )


@router.patch(
    "/profile",
    response_model=Envelope[ProfileRead],
    summary="Update the signed-in user's profile",
)
async def update_profile(
    body: ProfileUpdate,
    principal: PrincipalDep,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    import re

    display_name = principal.display_name
    if body.display_name is not None:
        cleaned_name = body.display_name.strip()
        if len(cleaned_name) < 2:
            raise ValidationError("Display name must be at least 2 characters.")
        display_name = cleaned_name
        p_user = await PlatformUserRepository(central).get_by_id(principal.platform_user_id)
        if p_user is not None:
            p_user.display_name = cleaned_name
            await central.flush()

    cleaned_phone: str | None = None
    if body.phone is not None:
        raw_phone = body.phone.strip()
        if raw_phone:
            digits = re.sub(r"\D", "", raw_phone)[-10:]
            if not re.match(r"^[6-9][0-9]{9}$", digits):
                raise ValidationError("Enter a valid 10-digit Indian mobile number.")
            cleaned_phone = digits

    fields = await _load_profile_fields(manager, principal)
    if principal.society_id is not None and principal.tenant_user_id is not None:
        async with manager.session(principal.society_id) as tenant:
            user = await TenantUserRepository(tenant).get_by_id(principal.tenant_user_id)
            if user is None:
                raise NotFoundError("User")
            if body.display_name is not None:
                user.full_name = display_name
            if body.phone is not None:
                user.phone = cleaned_phone
            if body.bio is not None:
                user.bio = body.bio.strip() or None
            if body.interests is not None:
                user.interests = _clean_interests(body.interests)
            await tenant.commit()
            fields = {
                "phone": user.phone,
                "avatar_url": user.avatar_url,
                "banner_url": user.banner_url,
                "bio": user.bio,
                "interests": list(user.interests or []),
            }

    return ok(
        {
            "id": principal.platform_user_id,
            "email": principal.email,
            "display_name": display_name,
            **fields,
        },
        message="Profile updated.",
    )


@router.post(
    "/profile/avatar",
    response_model=Envelope[dict[str, str | None]],
    summary="Upload profile picture",
)
async def upload_profile_avatar(
    principal: PrincipalDep,
    manager: TenantManager,
    file: Annotated[UploadFile, File(...)],
) -> dict[str, Any]:
    url = await _save_profile_image(
        kind="avatar", file=file, principal=principal, manager=manager
    )
    return ok({"avatar_url": url}, message="Profile picture updated.")


@router.delete(
    "/profile/avatar",
    response_model=Envelope[dict[str, str | None]],
    summary="Remove profile picture",
)
async def delete_profile_avatar(
    principal: PrincipalDep,
    manager: TenantManager,
) -> dict[str, Any]:
    if principal.society_id is not None and principal.tenant_user_id is not None:
        async with manager.session(principal.society_id) as tenant:
            user = await TenantUserRepository(tenant).get_by_id(principal.tenant_user_id)
            if user is not None:
                user.avatar_url = None
                await tenant.commit()
    return ok({"avatar_url": None}, message="Profile picture removed.")


@router.post(
    "/profile/banner",
    response_model=Envelope[dict[str, str | None]],
    summary="Upload profile banner image",
)
async def upload_profile_banner(
    principal: PrincipalDep,
    manager: TenantManager,
    file: Annotated[UploadFile, File(...)],
) -> dict[str, Any]:
    url = await _save_profile_image(
        kind="banner", file=file, principal=principal, manager=manager
    )
    return ok({"banner_url": url}, message="Banner image updated.")


@router.delete(
    "/profile/banner",
    response_model=Envelope[dict[str, str | None]],
    summary="Remove profile banner image",
)
async def delete_profile_banner(
    principal: PrincipalDep,
    manager: TenantManager,
) -> dict[str, Any]:
    if principal.society_id is not None and principal.tenant_user_id is not None:
        async with manager.session(principal.society_id) as tenant:
            user = await TenantUserRepository(tenant).get_by_id(principal.tenant_user_id)
            if user is not None:
                user.banner_url = None
                await tenant.commit()
    return ok({"banner_url": None}, message="Banner image removed.")


@router.post(
    "/session",
    response_model=Envelope[SessionResponse],
    summary="Record a sign-in",
)
async def record_session(
    request: Request,
    principal: PrincipalDep,
    central: CentralSession,
    manager: TenantManager,
) -> dict[str, Any]:
    repo = PlatformUserRepository(central)
    await repo.touch_login(principal.platform_user_id)

    if principal.society_id is not None and principal.tenant_user_id is not None:
        from app.repositories.tenant import TenantUserRepository

        async with manager.session(principal.society_id) as tenant:
            await TenantUserRepository(tenant).touch_login(principal.tenant_user_id)

    await AuditService.platform(
        central,
        action=AuditAction.LOGIN_SUCCESS,
        principal=principal,
        society_id=principal.society_id,
        request_id=getattr(request.state, "request_id", None),
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )

    return ok({"recorded": True, "last_login_at": datetime.now(timezone.utc)})


@router.get(
    "/permissions",
    response_model=Envelope[list[str]],
    summary="Effective permissions",
)
async def permissions(principal: PrincipalDep) -> dict[str, Any]:
    return ok(sorted(p.value for p in principal.permissions))


from pydantic import BaseModel, Field


class SetPasswordFromInviteRequest(BaseModel):
    token: str = Field(min_length=10)
    password: str = Field(min_length=8, max_length=128)


@router.post(
    "/set-password",
    response_model=Envelope[dict],
    summary="Set initial password from an invite link",
)
async def set_password_from_invite(
    body: SetPasswordFromInviteRequest,
    central: CentralSession,
) -> dict[str, Any]:
    import base64
    import hashlib
    import os
    import uuid
    from datetime import datetime, timezone

    from app.core.errors import ValidationError
    from app.services.email import verify_password_setup_token

    try:
        payload = verify_password_setup_token(body.token)
    except ValueError as exc:
        raise ValidationError(str(exc)) from exc

    email = str(payload.get("email", "")).lower()
    raw_sid = payload.get("society_id")
    society_id = uuid.UUID(raw_sid) if raw_sid else None

    user = await PlatformUserRepository(central).get_by_email_in_society(email, society_id)
    if user is None:
        raise ValidationError("No account found for this password setup link.")

    salt = os.urandom(16)
    derived = hashlib.scrypt(body.password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    user.password_hash = f"scrypt$16384$8$1${base64.b64encode(salt).decode()}${base64.b64encode(derived).decode()}"
    user.password_changed_at = datetime.now(timezone.utc)
    await central.flush()
    return ok(
        {"email": user.email, "password_set": True},
        message="Password saved. You can now sign in with your email and password.",
    )
