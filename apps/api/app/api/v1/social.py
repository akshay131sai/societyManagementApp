"""Community endpoints: groups, members directory, and blogs.

Mounted under ``/api/v1/social``. Any authenticated society member can use
these endpoints; callers who do not hold ``SOCIETY_ADMIN`` are treated as
normal users (``app_role = "USER"``).
"""

from __future__ import annotations

import mimetypes
import shutil
import subprocess
from pathlib import Path
from datetime import date
import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, File, Form, Query, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import SocietyMember, TenantSession
from app.core.errors import NotFoundError, ResourceForbiddenError, ValidationError
from app.core.permissions import Role
from app.schemas.common import Envelope, ok

router = APIRouter(prefix="/social", tags=["social"])

MEDIA_DIR = Path(__file__).resolve().parents[3] / "var" / "social_media"
ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
ALLOWED_VIDEO_EXTS = {".mp4", ".mov", ".m4v", ".webm"}
MAX_MEDIA_BYTES = 60 * 1024 * 1024


def _is_society_admin(principal: Any) -> bool:
    return Role.SOCIETY_ADMIN in principal.roles


def _app_role(principal: Any) -> str:
    return "SOCIETY_ADMIN" if _is_society_admin(principal) else "USER"


async def _ensure_tables(tenant: AsyncSession) -> None:
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_groups (
                id UUID PRIMARY KEY,
                name VARCHAR(120) NOT NULL,
                description TEXT,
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
            CREATE TABLE IF NOT EXISTS community_group_members (
                group_id UUID NOT NULL REFERENCES community_groups(id) ON DELETE CASCADE,
                user_id UUID NOT NULL,
                user_name VARCHAR(150) NOT NULL,
                user_email VARCHAR(255) NOT NULL,
                added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                PRIMARY KEY (group_id, user_id)
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_blogs (
                id UUID PRIMARY KEY,
                author_id UUID NOT NULL,
                author_name VARCHAR(150) NOT NULL,
                author_email VARCHAR(255) NOT NULL,
                caption TEXT NOT NULL DEFAULT '',
                media_type VARCHAR(16) NOT NULL DEFAULT 'NONE',
                media_url TEXT,
                visibility VARCHAR(16) NOT NULL DEFAULT 'PUBLIC',
                group_id UUID REFERENCES community_groups(id) ON DELETE CASCADE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT ck_community_blogs_media_type
                    CHECK (media_type IN ('NONE', 'IMAGE', 'VIDEO')),
                CONSTRAINT ck_community_blogs_visibility
                    CHECK (visibility IN ('PUBLIC', 'FRIENDS', 'GROUP'))
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            ALTER TABLE community_blogs
                DROP CONSTRAINT IF EXISTS ck_community_blogs_visibility
            """
        )
    )
    await tenant.execute(
        text(
            """
            ALTER TABLE community_blogs
                ADD CONSTRAINT ck_community_blogs_visibility
                CHECK (visibility IN ('PUBLIC', 'FRIENDS', 'GROUP'))
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_post_reactions (
                blog_id UUID NOT NULL REFERENCES community_blogs(id) ON DELETE CASCADE,
                user_id UUID NOT NULL,
                reaction VARCHAR(10) NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT ck_post_reaction CHECK (reaction IN ('LIKE', 'DISLIKE')),
                PRIMARY KEY (blog_id, user_id)
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_post_comments (
                id UUID PRIMARY KEY,
                blog_id UUID NOT NULL REFERENCES community_blogs(id) ON DELETE CASCADE,
                author_id UUID NOT NULL,
                author_name VARCHAR(150) NOT NULL,
                body TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_events (
                id UUID PRIMARY KEY,
                title VARCHAR(150) NOT NULL,
                description TEXT,
                event_date VARCHAR(32) NOT NULL DEFAULT '',
                event_time VARCHAR(32) NOT NULL DEFAULT '',
                location VARCHAR(200),
                visibility VARCHAR(16) NOT NULL DEFAULT 'PUBLIC',
                created_by UUID NOT NULL,
                created_by_name VARCHAR(150) NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                image_url TEXT,
                CONSTRAINT ck_community_events_vis CHECK (visibility IN ('PUBLIC', 'PRIVATE'))
            )
            """
        )
    )
    await tenant.execute(
        text("ALTER TABLE community_events ADD COLUMN IF NOT EXISTS image_url TEXT")
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_event_invites (
                event_id UUID NOT NULL REFERENCES community_events(id) ON DELETE CASCADE,
                user_id UUID NOT NULL,
                user_name VARCHAR(150) NOT NULL,
                status VARCHAR(16) NOT NULL DEFAULT 'INVITED',
                group_id UUID,
                invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT ck_event_invite_status CHECK (status IN ('INVITED', 'GOING', 'DECLINED')),
                PRIMARY KEY (event_id, user_id)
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
                kind VARCHAR(40) NOT NULL DEFAULT 'EVENT_INVITE',
                title VARCHAR(200) NOT NULL,
                body TEXT NOT NULL DEFAULT '',
                ref_id UUID,
                is_read BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_blog_likes (
                blog_id UUID NOT NULL REFERENCES community_blogs(id) ON DELETE CASCADE,
                user_id UUID NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                PRIMARY KEY (blog_id, user_id)
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_profiles (
                user_id UUID PRIMARY KEY,
                date_of_birth DATE,
                show_phone_publicly BOOLEAN NOT NULL DEFAULT FALSE,
                show_email_publicly BOOLEAN NOT NULL DEFAULT FALSE,
                show_dob_publicly BOOLEAN NOT NULL DEFAULT FALSE,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            ALTER TABLE community_profiles
                ADD COLUMN IF NOT EXISTS show_phone_publicly BOOLEAN NOT NULL DEFAULT FALSE,
                ADD COLUMN IF NOT EXISTS show_email_publicly BOOLEAN NOT NULL DEFAULT FALSE,
                ADD COLUMN IF NOT EXISTS show_dob_publicly BOOLEAN NOT NULL DEFAULT FALSE
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_friend_requests (
                id UUID PRIMARY KEY,
                sender_id UUID NOT NULL,
                receiver_id UUID NOT NULL,
                status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT ck_friend_req_status CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED')),
                CONSTRAINT ck_friend_req_not_self CHECK (sender_id <> receiver_id),
                UNIQUE (sender_id, receiver_id)
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_market_listings (
                id UUID PRIMARY KEY,
                seller_id UUID NOT NULL,
                seller_name VARCHAR(150) NOT NULL,
                title VARCHAR(150) NOT NULL,
                price NUMERIC(12, 2) NOT NULL DEFAULT 0,
                category VARCHAR(40) NOT NULL DEFAULT 'OTHER',
                condition VARCHAR(24) NOT NULL DEFAULT 'GOOD',
                description TEXT,
                location VARCHAR(120),
                image_url TEXT,
                status VARCHAR(16) NOT NULL DEFAULT 'AVAILABLE',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT ck_market_status CHECK (status IN ('AVAILABLE', 'SOLD'))
            )
            """
        )
    )


async def _is_group_member(
    tenant: AsyncSession, group_id: uuid.UUID, user_id: uuid.UUID
) -> bool:
    row = await tenant.execute(
        text(
            "SELECT 1 FROM community_group_members "
            "WHERE group_id = :gid AND user_id = :uid LIMIT 1"
        ),
        {"gid": group_id, "uid": user_id},
    )
    return row.first() is not None


class GroupCreate(BaseModel):
    name: Annotated[str, Field(min_length=2, max_length=120)]
    description: Annotated[str | None, Field(max_length=500)] = None
    member_ids: list[uuid.UUID] = []


class GroupAddMembers(BaseModel):
    member_ids: Annotated[list[uuid.UUID], Field(min_length=1)]


class BlogCreate(BaseModel):
    caption: Annotated[str, Field(max_length=2200)] = ""
    media_type: Literal["NONE", "IMAGE", "VIDEO"] = "NONE"
    media_url: Annotated[str | None, Field(max_length=2000)] = None
    visibility: Literal["PUBLIC", "GROUP"] = "PUBLIC"
    group_id: uuid.UUID | None = None


class SocialProfileUpdate(BaseModel):
    display_name: Annotated[str | None, Field(min_length=2, max_length=150)] = None
    phone: Annotated[str | None, Field(max_length=20)] = None
    bio: Annotated[str | None, Field(max_length=500)] = None
    date_of_birth: date | None = None
    interests: list[str] | None = None
    show_phone_publicly: bool | None = None
    show_email_publicly: bool | None = None
    show_dob_publicly: bool | None = None


class FriendRequestCreate(BaseModel):
    receiver_id: uuid.UUID


class FriendRequestRespond(BaseModel):
    action: Literal["ACCEPT", "REJECT"]


class MarketListingCreate(BaseModel):
    title: Annotated[str, Field(min_length=2, max_length=150)]
    price: Annotated[float, Field(ge=0)] = 0
    category: Annotated[str, Field(max_length=40)] = "OTHER"
    condition: Literal["NEW", "LIKE_NEW", "GOOD", "FAIR"] = "GOOD"
    description: Annotated[str | None, Field(max_length=1500)] = None
    location: Annotated[str | None, Field(max_length=120)] = None
    image_url: Annotated[str | None, Field(max_length=2000)] = None


class MarketListingUpdate(BaseModel):
    status: Literal["AVAILABLE", "SOLD"]


class PostCreate(BaseModel):
    caption: Annotated[str, Field(max_length=2200)] = ""
    media_type: Literal["NONE", "IMAGE", "VIDEO"] = "NONE"
    media_url: Annotated[str | None, Field(max_length=2000)] = None
    visibility: Literal["PUBLIC", "FRIENDS"] = "PUBLIC"


class PostReactionBody(BaseModel):
    reaction: Literal["LIKE", "DISLIKE"]


class PostCommentCreate(BaseModel):
    body: Annotated[str, Field(min_length=1, max_length=1000)]


class EventCreate(BaseModel):
    title: Annotated[str, Field(min_length=2, max_length=150)]
    description: Annotated[str | None, Field(max_length=1500)] = None
    event_date: Annotated[str, Field(max_length=32)] = ""
    event_time: Annotated[str, Field(max_length=32)] = ""
    location: Annotated[str | None, Field(max_length=200)] = None
    image_url: Annotated[str | None, Field(max_length=2000)] = None
    visibility: Literal["PUBLIC", "PRIVATE"] = "PUBLIC"
    invite_user_ids: list[uuid.UUID] = []
    invite_group_ids: list[uuid.UUID] = []


class EventInviteBody(BaseModel):
    user_ids: list[uuid.UUID] = []
    group_ids: list[uuid.UUID] = []


class EventRSVPBody(BaseModel):
    status: Literal["GOING", "DECLINED"]


@router.get("/me", response_model=Envelope[dict], summary="Community user profile")
async def get_social_me(
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id

    posts_count = int(
        (
            await tenant.execute(
                text("SELECT COUNT(*) FROM community_blogs WHERE author_id = :uid"),
                {"uid": uid},
            )
        ).scalar()
        or 0
    )
    groups_count = int(
        (
            await tenant.execute(
                text("SELECT COUNT(*) FROM community_group_members WHERE user_id = :uid"),
                {"uid": uid},
            )
        ).scalar()
        or 0
    )

    user_row = (
        await tenant.execute(
            text(
                "SELECT full_name, phone, avatar_url, banner_url, bio, interests "
                "FROM users WHERE id = :uid"
            ),
            {"uid": uid},
        )
    ).mappings().first()

    cp_row = (
        await tenant.execute(
            text(
                "SELECT date_of_birth, show_phone_publicly, show_email_publicly, show_dob_publicly "
                "FROM community_profiles WHERE user_id = :uid"
            ),
            {"uid": uid},
        )
    ).mappings().first()

    dob = cp_row["date_of_birth"].isoformat() if cp_row and cp_row["date_of_birth"] else None

    return ok(
        {
            "user_id": str(uid) if uid else None,
            "email": principal.email,
            "display_name": (user_row["full_name"] if user_row else None) or principal.display_name,
            "phone": user_row["phone"] if user_row else None,
            "avatar_url": user_row["avatar_url"] if user_row else None,
            "banner_url": user_row["banner_url"] if user_row else None,
            "bio": user_row["bio"] if user_row else None,
            "interests": list(user_row["interests"] or []) if user_row else [],
            "date_of_birth": dob,
            "show_phone_publicly": bool(cp_row["show_phone_publicly"]) if cp_row else False,
            "show_email_publicly": bool(cp_row["show_email_publicly"]) if cp_row else False,
            "show_dob_publicly": bool(cp_row["show_dob_publicly"]) if cp_row else False,
            "is_society_admin": _is_society_admin(principal),
            "app_role": _app_role(principal),
            "roles": sorted(r.value for r in principal.roles),
            "posts_count": posts_count,
            "groups_count": groups_count,
        }
    )


@router.get(
    "/profiles/{user_id}",
    response_model=Envelope[dict],
    summary="View another member's public Community profile",
)
async def get_public_profile(
    user_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    user_row = (
        await tenant.execute(
            text(
                "SELECT id, full_name, email, phone, avatar_url, banner_url, bio, interests "
                "FROM users WHERE id = :uid AND is_active IS TRUE"
            ),
            {"uid": user_id},
        )
    ).mappings().first()
    if user_row is None:
        raise NotFoundError("Profile")

    cp_row = (
        await tenant.execute(
            text(
                "SELECT date_of_birth, show_phone_publicly, show_email_publicly, show_dob_publicly "
                "FROM community_profiles WHERE user_id = :uid"
            ),
            {"uid": user_id},
        )
    ).mappings().first()

    is_self = user_id == principal.tenant_user_id
    show_phone = is_self or (bool(cp_row["show_phone_publicly"]) if cp_row else False)
    show_email = is_self or (bool(cp_row["show_email_publicly"]) if cp_row else False)
    show_dob = is_self or (bool(cp_row["show_dob_publicly"]) if cp_row else False)

    dob = cp_row["date_of_birth"].isoformat() if cp_row and cp_row["date_of_birth"] else None

    return ok(
        {
            "user_id": str(user_row["id"]),
            "display_name": user_row["full_name"],
            "avatar_url": user_row["avatar_url"],
            "banner_url": user_row["banner_url"],
            "bio": user_row["bio"],
            "interests": list(user_row["interests"] or []),
            "phone": user_row["phone"] if show_phone else None,
            "email": user_row["email"] if show_email else None,
            "date_of_birth": dob if show_dob else None,
            "show_phone_publicly": show_phone,
            "show_email_publicly": show_email,
            "show_dob_publicly": show_dob,
        }
    )


@router.patch(
    "/profile",
    response_model=Envelope[dict],
    summary="Update Community user profile details",
)
async def update_social_profile(
    payload: SocialProfileUpdate,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    import json
    import re

    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only society users can update their profile.")

    updates: list[str] = []
    params: dict[str, Any] = {"uid": uid}

    if payload.display_name is not None:
        clean_name = payload.display_name.strip()
        if len(clean_name) < 2:
            raise ValidationError("Name must be at least 2 characters.")
        updates.append("full_name = :full_name")
        params["full_name"] = clean_name

    if payload.phone is not None:
        raw_phone = payload.phone.strip()
        if not raw_phone:
            updates.append("phone = NULL")
        else:
            digits = re.sub(r"\D", "", raw_phone)[-10:]
            if not re.match(r"^[6-9][0-9]{9}$", digits):
                raise ValidationError("Enter a valid 10-digit Indian mobile number.")
            updates.append("phone = :phone")
            params["phone"] = digits

    if payload.bio is not None:
        updates.append("bio = :bio")
        params["bio"] = payload.bio.strip() or None

    if payload.interests is not None:
        cleaned: list[str] = []
        seen: set[str] = set()
        for raw in payload.interests:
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
        updates.append("interests = CAST(:interests AS jsonb)")
        params["interests"] = json.dumps(cleaned)

    if updates:
        await tenant.execute(
            text(f"UPDATE users SET {', '.join(updates)} WHERE id = :uid"),
            params,
        )

    if (
        "date_of_birth" in payload.model_fields_set
        or payload.show_phone_publicly is not None
        or payload.show_email_publicly is not None
        or payload.show_dob_publicly is not None
    ):
        existing_cp = (
            await tenant.execute(
                text(
                    "SELECT date_of_birth, show_phone_publicly, show_email_publicly, show_dob_publicly "
                    "FROM community_profiles WHERE user_id = :uid"
                ),
                {"uid": uid},
            )
        ).mappings().first()

        next_dob = (
            payload.date_of_birth
            if "date_of_birth" in payload.model_fields_set
            else (existing_cp["date_of_birth"] if existing_cp else None)
        )
        next_show_phone = (
            payload.show_phone_publicly
            if payload.show_phone_publicly is not None
            else (bool(existing_cp["show_phone_publicly"]) if existing_cp else False)
        )
        next_show_email = (
            payload.show_email_publicly
            if payload.show_email_publicly is not None
            else (bool(existing_cp["show_email_publicly"]) if existing_cp else False)
        )
        next_show_dob = (
            payload.show_dob_publicly
            if payload.show_dob_publicly is not None
            else (bool(existing_cp["show_dob_publicly"]) if existing_cp else False)
        )

        await tenant.execute(
            text(
                """
                INSERT INTO community_profiles
                    (user_id, date_of_birth, show_phone_publicly, show_email_publicly, show_dob_publicly, updated_at)
                VALUES
                    (:uid, :dob, :show_phone, :show_email, :show_dob, NOW())
                ON CONFLICT (user_id) DO UPDATE
                    SET date_of_birth = EXCLUDED.date_of_birth,
                        show_phone_publicly = EXCLUDED.show_phone_publicly,
                        show_email_publicly = EXCLUDED.show_email_publicly,
                        show_dob_publicly = EXCLUDED.show_dob_publicly,
                        updated_at = NOW()
                """
            ),
            {
                "uid": uid,
                "dob": next_dob,
                "show_phone": next_show_phone,
                "show_email": next_show_email,
                "show_dob": next_show_dob,
            },
        )

    await tenant.flush()
    return await get_social_me(tenant, principal)


@router.get(
    "/members",
    response_model=Envelope[list[dict]],
    summary="List society members for group selection",
)
async def list_directory_members(
    tenant: TenantSession,
    principal: SocietyMember,
    q: Annotated[str | None, Query(max_length=100)] = None,
) -> dict[str, Any]:
    params: dict[str, Any] = {}
    where = "WHERE is_active IS TRUE"
    if q and q.strip():
        where += " AND (LOWER(full_name) LIKE :pattern OR LOWER(email) LIKE :pattern)"
        params["pattern"] = f"%{q.strip().lower()}%"

    rows = (
        await tenant.execute(
            text(
                f"SELECT id, full_name, email FROM users {where} "
                "ORDER BY full_name ASC LIMIT 200"
            ),
            params,
        )
    ).mappings()

    return ok(
        [
            {
                "id": str(r["id"]),
                "full_name": r["full_name"],
                "email": r["email"],
                "is_me": r["id"] == principal.tenant_user_id,
            }
            for r in rows
        ]
    )


# --------------------------------------------------------------------------- #
# Friends & Friend Requests (Facebook-style)
# --------------------------------------------------------------------------- #


@router.get(
    "/friends/overview",
    response_model=Envelope[dict],
    summary="List incoming requests, friends, outgoing requests, and suggestions",
)
async def friends_overview(
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        return ok({"incoming_requests": [], "outgoing_requests": [], "friends": [], "suggestions": []})

    users_rows = (
        await tenant.execute(
            text(
                "SELECT id, full_name, avatar_url, bio, interests "
                "FROM users WHERE is_active IS TRUE AND id <> :uid ORDER BY full_name ASC"
            ),
            {"uid": uid},
        )
    ).mappings().all()
    users_map = {r["id"]: r for r in users_rows}

    req_rows = (
        await tenant.execute(
            text(
                """
                SELECT id, sender_id, receiver_id, status, created_at
                FROM community_friend_requests
                WHERE sender_id = :uid OR receiver_id = :uid
                ORDER BY updated_at DESC
                """
            ),
            {"uid": uid},
        )
    ).mappings().all()

    incoming: list[dict[str, Any]] = []
    outgoing: list[dict[str, Any]] = []
    friends: list[dict[str, Any]] = []
    connected_ids: set[uuid.UUID] = set()

    for r in req_rows:
        is_sender = r["sender_id"] == uid
        other_id = r["receiver_id"] if is_sender else r["sender_id"]
        u = users_map.get(other_id)
        if u is None:
            continue

        item = {
            "request_id": str(r["id"]),
            "user_id": str(other_id),
            "full_name": u["full_name"],
            "avatar_url": u["avatar_url"],
            "bio": u["bio"],
            "interests": list(u["interests"] or []),
            "status": r["status"],
            "created_at": r["created_at"].isoformat(),
        }

        if r["status"] == "ACCEPTED":
            connected_ids.add(other_id)
            friends.append(item)
        elif r["status"] == "PENDING":
            connected_ids.add(other_id)
            if is_sender:
                outgoing.append(item)
            else:
                incoming.append(item)

    suggestions = [
        {
            "user_id": str(u["id"]),
            "full_name": u["full_name"],
            "avatar_url": u["avatar_url"],
            "bio": u["bio"],
            "interests": list(u["interests"] or []),
        }
        for u in users_rows
        if u["id"] not in connected_ids
    ]

    return ok(
        {
            "incoming_requests": incoming,
            "outgoing_requests": outgoing,
            "friends": friends,
            "suggestions": suggestions,
        }
    )


@router.post(
    "/friends/request",
    response_model=Envelope[dict],
    status_code=status.HTTP_201_CREATED,
    summary="Send a friend request",
)
async def send_friend_request(
    payload: FriendRequestCreate,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only society users can send friend requests.")
    if payload.receiver_id == uid:
        raise ValidationError("You cannot send a friend request to yourself.")

    target = (
        await tenant.execute(
            text("SELECT id, full_name FROM users WHERE id = :rid AND is_active IS TRUE"),
            {"rid": payload.receiver_id},
        )
    ).mappings().first()
    if target is None:
        raise NotFoundError("Member")

    existing = (
        await tenant.execute(
            text(
                """
                SELECT id, sender_id, receiver_id, status
                FROM community_friend_requests
                WHERE (sender_id = :uid AND receiver_id = :rid)
                   OR (sender_id = :rid AND receiver_id = :uid)
                LIMIT 1
                """
            ),
            {"uid": uid, "rid": payload.receiver_id},
        )
    ).mappings().first()

    if existing is not None:
        if existing["status"] == "ACCEPTED":
            return ok({"request_id": str(existing["id"]), "status": "ACCEPTED"}, message="Already friends.")
        if existing["status"] == "PENDING":
            return ok({"request_id": str(existing["id"]), "status": "PENDING"}, message="Friend request already pending.")
        await tenant.execute(
            text(
                """
                UPDATE community_friend_requests
                SET sender_id = :uid, receiver_id = :rid, status = 'PENDING', updated_at = NOW()
                WHERE id = :id
                """
            ),
            {"id": existing["id"], "uid": uid, "rid": payload.receiver_id},
        )
        await tenant.flush()
        return ok({"request_id": str(existing["id"]), "status": "PENDING"}, message="Friend request sent.")

    req_id = uuid.uuid4()
    await tenant.execute(
        text(
            """
            INSERT INTO community_friend_requests (id, sender_id, receiver_id, status)
            VALUES (:id, :uid, :rid, 'PENDING')
            """
        ),
        {"id": req_id, "uid": uid, "rid": payload.receiver_id},
    )
    await tenant.flush()
    return ok({"request_id": str(req_id), "status": "PENDING"}, message="Friend request sent.")


@router.post(
    "/friends/{request_id}/respond",
    response_model=Envelope[dict],
    summary="Accept or reject an incoming friend request",
)
async def respond_friend_request(
    request_id: uuid.UUID,
    payload: FriendRequestRespond,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    row = (
        await tenant.execute(
            text(
                "SELECT id, receiver_id, status FROM community_friend_requests WHERE id = :id"
            ),
            {"id": request_id},
        )
    ).mappings().first()
    if row is None:
        raise NotFoundError("Friend request")
    if row["receiver_id"] != uid:
        raise ResourceForbiddenError("Only the recipient can respond to this request.")

    new_status = "ACCEPTED" if payload.action == "ACCEPT" else "REJECTED"
    await tenant.execute(
        text(
            "UPDATE community_friend_requests SET status = :status, updated_at = NOW() WHERE id = :id"
        ),
        {"id": request_id, "status": new_status},
    )
    await tenant.flush()
    return ok(
        {"request_id": str(request_id), "status": new_status},
        message="Friend request accepted." if new_status == "ACCEPTED" else "Friend request removed.",
    )


@router.delete(
    "/friends/{other_user_id}",
    response_model=Envelope[dict],
    summary="Unfriend a member or cancel a sent request",
)
async def remove_friend_or_request(
    other_user_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    await tenant.execute(
        text(
            """
            DELETE FROM community_friend_requests
            WHERE (sender_id = :uid AND receiver_id = :oid)
               OR (sender_id = :oid AND receiver_id = :uid)
            """
        ),
        {"uid": uid, "oid": other_user_id},
    )
    await tenant.flush()
    return ok({"removed": True}, message="Updated.")


# --------------------------------------------------------------------------- #
# Media upload & serving (for Marketplace images)
# --------------------------------------------------------------------------- #


@router.post(
    "/media",
    response_model=Envelope[dict],
    status_code=status.HTTP_201_CREATED,
    summary="Upload and optionally compress an image or video",
)
async def upload_social_media(
    principal: SocietyMember,
    file: UploadFile = File(...),
    compress: bool = Form(True),
) -> dict[str, Any]:
    filename = file.filename or "upload.jpg"
    ext = Path(filename).suffix.lower()
    if ext in ALLOWED_IMAGE_EXTS:
        media_type = "IMAGE"
    elif ext in ALLOWED_VIDEO_EXTS:
        media_type = "VIDEO"
    else:
        raise ValidationError(
            "Unsupported file type. Images: jpg, png, webp, gif. Videos: mp4, mov, m4v, webm."
        )

    data = await file.read()
    if not data:
        raise ValidationError("The uploaded file is empty.")
    if len(data) > MAX_MEDIA_BYTES:
        raise ValidationError("File must be 60 MB or smaller.")

    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    file_id = uuid.uuid4().hex
    original_size = len(data)
    raw_path = MEDIA_DIR / f"{file_id}_raw{ext}"
    raw_path.write_bytes(data)

    final_path = MEDIA_DIR / f"{file_id}{ext}"
    compressed = False
    out_path: Path | None = None

    ffmpeg = shutil.which("ffmpeg")
    if compress and ffmpeg:
        try:
            if media_type == "VIDEO":
                out_path = MEDIA_DIR / f"{file_id}.mp4"
                cmd = [
                    ffmpeg, "-y", "-i", str(raw_path),
                    "-vf", "scale='min(1280,iw)':-2",
                    "-c:v", "libx264", "-crf", "28", "-preset", "veryfast",
                    "-c:a", "aac", "-b:a", "96k",
                    "-movflags", "+faststart",
                    str(out_path),
                ]
                res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
                if res.returncode == 0 and out_path.is_file() and out_path.stat().st_size < original_size:
                    final_path = out_path
                    compressed = True
                    raw_path.unlink(missing_ok=True)
            else:
                out_ext = ".jpg" if ext != ".png" else ".jpg"
                out_path = MEDIA_DIR / f"{file_id}{out_ext}"
                cmd = [
                    ffmpeg, "-y", "-i", str(raw_path),
                    "-vf", "scale='min(1280,iw)':-2",
                    "-q:v", "6",
                    str(out_path),
                ]
                res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30)
                if res.returncode == 0 and out_path.is_file() and out_path.stat().st_size < original_size:
                    final_path = out_path
                    compressed = True
                    raw_path.unlink(missing_ok=True)
        except Exception:
            compressed = False

    if not compressed:
        # Discard any non-winning ffmpeg output first; `Path.rename` fails on
        # Windows when the destination already exists.
        if out_path is not None and out_path.exists():
            out_path.unlink(missing_ok=True)
        if raw_path.exists():
            raw_path.replace(final_path)

    return ok(
        {
            "media_url": f"/social/media/{final_path.name}",
            "media_type": media_type,
            "filename": final_path.name,
            "original_size": original_size,
            "stored_size": final_path.stat().st_size,
            "compressed": compressed,
        },
        message="Media uploaded." if not compressed else "Media compressed and uploaded.",
    )


@router.get("/media/{filename}", summary="Serve uploaded Community media")
async def get_social_media(filename: str) -> FileResponse:
    safe_name = Path(filename).name
    if safe_name != filename:
        raise NotFoundError("Media file")
    path = MEDIA_DIR / safe_name
    if not path.is_file():
        raise NotFoundError("Media file")
    mime, _ = mimetypes.guess_type(str(path))
    return FileResponse(path, media_type=mime or "application/octet-stream")


# --------------------------------------------------------------------------- #
# Marketplace (Facebook Marketplace-style)
# --------------------------------------------------------------------------- #


@router.get("/market", response_model=Envelope[list[dict]], summary="List marketplace items")
async def list_market_listings(
    tenant: TenantSession,
    principal: SocietyMember,
    category: Annotated[str | None, Query(max_length=40)] = None,
    q: Annotated[str | None, Query(max_length=120)] = None,
    mine: bool = False,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id

    clauses: list[str] = []
    params: dict[str, Any] = {}
    if category and category.upper() != "ALL":
        clauses.append("m.category = :category")
        params["category"] = category.upper()
    if q and q.strip():
        clauses.append("(LOWER(m.title) LIKE :pat OR LOWER(COALESCE(m.description, '')) LIKE :pat)")
        params["pat"] = f"%{q.strip().lower()}%"
    if mine:
        clauses.append("m.seller_id = :uid")
        params["uid"] = uid

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    rows = (
        await tenant.execute(
            text(
                f"""
                SELECT
                    m.id,
                    m.seller_id,
                    m.seller_name,
                    m.title,
                    m.price,
                    m.category,
                    m.condition,
                    m.description,
                    m.location,
                    m.image_url,
                    m.status,
                    m.created_at,
                    u.phone AS seller_phone,
                    u.avatar_url AS seller_avatar_url,
                    COALESCE(cp.show_phone_publicly, FALSE) AS show_phone_publicly
                FROM community_market_listings m
                LEFT JOIN users u ON u.id = m.seller_id
                LEFT JOIN community_profiles cp ON cp.user_id = m.seller_id
                {where_sql}
                ORDER BY
                    CASE WHEN m.status = 'AVAILABLE' THEN 0 ELSE 1 END,
                    m.created_at DESC
                LIMIT 100
                """
            ),
            params,
        )
    ).mappings().all()

    items: list[dict[str, Any]] = []
    for r in rows:
        is_owner = r["seller_id"] == uid
        show_phone = is_owner or bool(r["show_phone_publicly"])
        items.append(
            {
                "id": str(r["id"]),
                "seller_id": str(r["seller_id"]),
                "seller_name": r["seller_name"],
                "seller_avatar_url": r["seller_avatar_url"],
                "seller_phone": r["seller_phone"] if show_phone else None,
                "seller_phone_visible": show_phone,
                "title": r["title"],
                "price": float(r["price"] or 0),
                "category": r["category"],
                "condition": r["condition"],
                "description": r["description"],
                "location": r["location"],
                "image_url": r["image_url"],
                "status": r["status"],
                "can_manage": is_owner or _is_society_admin(principal),
                "created_at": r["created_at"].isoformat(),
            }
        )
    return ok(items)


@router.post(
    "/market",
    response_model=Envelope[dict],
    status_code=status.HTTP_201_CREATED,
    summary="Create a marketplace listing",
)
async def create_market_listing(
    payload: MarketListingCreate,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only society users can post listings.")

    listing_id = uuid.uuid4()
    title = payload.title.strip()
    category = payload.category.strip().upper() or "OTHER"
    await tenant.execute(
        text(
            """
            INSERT INTO community_market_listings
                (id, seller_id, seller_name, title, price, category, condition, description, location, image_url, status)
            VALUES
                (:id, :seller_id, :seller_name, :title, :price, :category, :condition, :description, :location, :image_url, 'AVAILABLE')
            """
        ),
        {
            "id": listing_id,
            "seller_id": uid,
            "seller_name": principal.display_name or principal.email,
            "title": title,
            "price": payload.price,
            "category": category,
            "condition": payload.condition,
            "description": payload.description.strip() if payload.description else None,
            "location": payload.location.strip() if payload.location else None,
            "image_url": payload.image_url.strip() if payload.image_url else None,
        },
    )
    await tenant.flush()
    return ok({"id": str(listing_id), "title": title}, message="Listing published.")


@router.patch(
    "/market/{listing_id}",
    response_model=Envelope[dict],
    summary="Mark a marketplace listing as sold or available",
)
async def update_market_listing(
    listing_id: uuid.UUID,
    payload: MarketListingUpdate,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    row = (
        await tenant.execute(
            text("SELECT id, seller_id FROM community_market_listings WHERE id = :id"),
            {"id": listing_id},
        )
    ).mappings().first()
    if row is None:
        raise NotFoundError("Listing")
    if row["seller_id"] != principal.tenant_user_id and not _is_society_admin(principal):
        raise ResourceForbiddenError("Only the seller can update this listing.")

    await tenant.execute(
        text("UPDATE community_market_listings SET status = :status WHERE id = :id"),
        {"id": listing_id, "status": payload.status},
    )
    await tenant.flush()
    return ok({"id": str(listing_id), "status": payload.status}, message="Listing updated.")


@router.delete(
    "/market/{listing_id}",
    response_model=Envelope[dict],
    summary="Delete a marketplace listing",
)
async def delete_market_listing(
    listing_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    row = (
        await tenant.execute(
            text("SELECT id, seller_id FROM community_market_listings WHERE id = :id"),
            {"id": listing_id},
        )
    ).mappings().first()
    if row is None:
        raise NotFoundError("Listing")
    if row["seller_id"] != principal.tenant_user_id and not _is_society_admin(principal):
        raise ResourceForbiddenError("Only the seller can delete this listing.")

    await tenant.execute(
        text("DELETE FROM community_market_listings WHERE id = :id"),
        {"id": listing_id},
    )
    await tenant.flush()
    return ok({"deleted": True}, message="Listing deleted.")


# --------------------------------------------------------------------------- #
# Posts / Blogs (Facebook-style: Public / Friends, Like / Dislike / Comments)
# --------------------------------------------------------------------------- #


async def _can_view_post(tenant: AsyncSession, post_row: Any, uid: uuid.UUID | None) -> bool:
    vis = post_row["visibility"]
    if vis == "PUBLIC":
        return True
    if uid is None:
        return False
    if post_row["author_id"] == uid:
        return True
    if vis == "FRIENDS":
        res = await tenant.execute(
            text(
                """
                SELECT 1 FROM community_friend_requests
                WHERE status = 'ACCEPTED'
                  AND ((sender_id = :uid AND receiver_id = :aid)
                    OR (sender_id = :aid AND receiver_id = :uid))
                LIMIT 1
                """
            ),
            {"uid": uid, "aid": post_row["author_id"]},
        )
        return res.first() is not None
    if vis == "GROUP" and post_row["group_id"] is not None:
        return await _is_group_member(tenant, post_row["group_id"], uid)
    return False


@router.get("/posts", response_model=Envelope[list[dict]], summary="List community posts / blogs")
async def list_posts(
    tenant: TenantSession,
    principal: SocietyMember,
    scope: Literal["all", "public", "friends", "mine"] = "all",
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id

    if scope == "public":
        where_sql = "b.visibility = 'PUBLIC'"
    elif scope == "mine":
        where_sql = "b.author_id = :uid"
    elif scope == "friends":
        where_sql = """
            b.visibility = 'FRIENDS' AND (
                b.author_id = :uid OR EXISTS (
                    SELECT 1 FROM community_friend_requests fr
                    WHERE fr.status = 'ACCEPTED'
                      AND ((fr.sender_id = :uid AND fr.receiver_id = b.author_id)
                        OR (fr.sender_id = b.author_id AND fr.receiver_id = :uid))
                )
            )
        """
    else:
        where_sql = """
            (b.visibility = 'PUBLIC'
             OR b.author_id = :uid
             OR (b.visibility = 'FRIENDS' AND EXISTS (
                 SELECT 1 FROM community_friend_requests fr
                 WHERE fr.status = 'ACCEPTED'
                   AND ((fr.sender_id = :uid AND fr.receiver_id = b.author_id)
                     OR (fr.sender_id = b.author_id AND fr.receiver_id = :uid))
             )))
        """

    rows = (
        await tenant.execute(
            text(
                f"""
                SELECT
                    b.id,
                    b.author_id,
                    b.author_name,
                    b.caption,
                    b.media_type,
                    b.media_url,
                    b.visibility,
                    b.created_at,
                    u.avatar_url AS author_avatar_url,
                    (SELECT COUNT(*) FROM community_post_reactions r WHERE r.blog_id = b.id AND r.reaction = 'LIKE') AS likes_count,
                    (SELECT COUNT(*) FROM community_post_reactions r WHERE r.blog_id = b.id AND r.reaction = 'DISLIKE') AS dislikes_count,
                    (SELECT COUNT(*) FROM community_post_comments c WHERE c.blog_id = b.id) AS comments_count,
                    (SELECT r.reaction FROM community_post_reactions r WHERE r.blog_id = b.id AND r.user_id = :uid LIMIT 1) AS my_reaction
                FROM community_blogs b
                LEFT JOIN users u ON u.id = b.author_id
                WHERE {where_sql}
                ORDER BY b.created_at DESC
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
                "author_id": str(r["author_id"]),
                "author_name": r["author_name"],
                "author_avatar_url": r["author_avatar_url"],
                "caption": r["caption"],
                "media_type": r["media_type"],
                "media_url": r["media_url"],
                "visibility": r["visibility"],
                "likes_count": int(r["likes_count"] or 0),
                "dislikes_count": int(r["dislikes_count"] or 0),
                "comments_count": int(r["comments_count"] or 0),
                "my_reaction": r["my_reaction"],
                "can_delete": r["author_id"] == uid or _is_society_admin(principal),
                "created_at": r["created_at"].isoformat(),
            }
            for r in rows
        ]
    )


@router.post(
    "/posts",
    response_model=Envelope[dict],
    status_code=status.HTTP_201_CREATED,
    summary="Create a community post / blog",
)
async def create_post(
    payload: PostCreate,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only society users can publish posts.")

    caption = payload.caption.strip()
    media_url = payload.media_url.strip() if payload.media_url else None
    if not caption and not media_url:
        raise ValidationError("Write something or attach an image/video.")

    post_id = uuid.uuid4()
    await tenant.execute(
        text(
            """
            INSERT INTO community_blogs
                (id, author_id, author_name, author_email, caption, media_type, media_url, visibility, group_id)
            VALUES
                (:id, :author_id, :author_name, :author_email, :caption, :media_type, :media_url, :visibility, NULL)
            """
        ),
        {
            "id": post_id,
            "author_id": uid,
            "author_name": principal.display_name or principal.email,
            "author_email": principal.email,
            "caption": caption,
            "media_type": payload.media_type if media_url else "NONE",
            "media_url": media_url,
            "visibility": payload.visibility,
        },
    )
    await tenant.flush()
    return ok({"id": str(post_id)}, message="Post published.")


@router.post(
    "/posts/{post_id}/react",
    response_model=Envelope[dict],
    summary="Like or dislike a post (toggles off if repeated)",
)
async def react_to_post(
    post_id: uuid.UUID,
    payload: PostReactionBody,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only society users can react to posts.")

    post_row = (
        await tenant.execute(
            text("SELECT id, author_id, visibility, group_id FROM community_blogs WHERE id = :id"),
            {"id": post_id},
        )
    ).mappings().first()
    if post_row is None:
        raise NotFoundError("Post")
    if not await _can_view_post(tenant, post_row, uid):
        raise ResourceForbiddenError("You do not have access to this post.")

    existing = (
        await tenant.execute(
            text(
                "SELECT reaction FROM community_post_reactions WHERE blog_id = :bid AND user_id = :uid"
            ),
            {"bid": post_id, "uid": uid},
        )
    ).mappings().first()

    if existing and existing["reaction"] == payload.reaction:
        await tenant.execute(
            text("DELETE FROM community_post_reactions WHERE blog_id = :bid AND user_id = :uid"),
            {"bid": post_id, "uid": uid},
        )
        my_reaction = None
    else:
        await tenant.execute(
            text(
                """
                INSERT INTO community_post_reactions (blog_id, user_id, reaction)
                VALUES (:bid, :uid, :reaction)
                ON CONFLICT (blog_id, user_id) DO UPDATE SET reaction = EXCLUDED.reaction
                """
            ),
            {"bid": post_id, "uid": uid, "reaction": payload.reaction},
        )
        my_reaction = payload.reaction

    counts = (
        await tenant.execute(
            text(
                """
                SELECT
                    COUNT(*) FILTER (WHERE reaction = 'LIKE') AS likes,
                    COUNT(*) FILTER (WHERE reaction = 'DISLIKE') AS dislikes
                FROM community_post_reactions
                WHERE blog_id = :bid
                """
            ),
            {"bid": post_id},
        )
    ).mappings().first()
    await tenant.flush()
    return ok(
        {
            "my_reaction": my_reaction,
            "likes_count": int(counts["likes"] or 0) if counts else 0,
            "dislikes_count": int(counts["dislikes"] or 0) if counts else 0,
        }
    )


@router.get(
    "/posts/{post_id}/comments",
    response_model=Envelope[list[dict]],
    summary="List comments on a post",
)
async def list_post_comments(
    post_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    post_row = (
        await tenant.execute(
            text("SELECT id, author_id, visibility, group_id FROM community_blogs WHERE id = :id"),
            {"id": post_id},
        )
    ).mappings().first()
    if post_row is None:
        raise NotFoundError("Post")
    if not await _can_view_post(tenant, post_row, uid):
        raise ResourceForbiddenError("You do not have access to this post.")

    rows = (
        await tenant.execute(
            text(
                """
                SELECT c.id, c.author_id, c.author_name, c.body, c.created_at, u.avatar_url AS author_avatar_url
                FROM community_post_comments c
                LEFT JOIN users u ON u.id = c.author_id
                WHERE c.blog_id = :bid
                ORDER BY c.created_at ASC
                """
            ),
            {"bid": post_id},
        )
    ).mappings().all()

    return ok(
        [
            {
                "id": str(r["id"]),
                "author_id": str(r["author_id"]),
                "author_name": r["author_name"],
                "author_avatar_url": r["author_avatar_url"],
                "body": r["body"],
                "can_delete": r["author_id"] == uid or _is_society_admin(principal),
                "created_at": r["created_at"].isoformat(),
            }
            for r in rows
        ]
    )


@router.post(
    "/posts/{post_id}/comments",
    response_model=Envelope[dict],
    status_code=status.HTTP_201_CREATED,
    summary="Add a comment to a post",
)
async def add_post_comment(
    post_id: uuid.UUID,
    payload: PostCommentCreate,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only society users can comment.")

    post_row = (
        await tenant.execute(
            text("SELECT id, author_id, visibility, group_id FROM community_blogs WHERE id = :id"),
            {"id": post_id},
        )
    ).mappings().first()
    if post_row is None:
        raise NotFoundError("Post")
    if not await _can_view_post(tenant, post_row, uid):
        raise ResourceForbiddenError("You do not have access to this post.")

    body = payload.body.strip()
    if not body:
        raise ValidationError("Comment cannot be empty.")

    cid = uuid.uuid4()
    await tenant.execute(
        text(
            """
            INSERT INTO community_post_comments (id, blog_id, author_id, author_name, body)
            VALUES (:id, :bid, :uid, :uname, :body)
            """
        ),
        {"id": cid, "bid": post_id, "uid": uid, "uname": principal.display_name or principal.email, "body": body},
    )
    await tenant.flush()
    return ok({"id": str(cid), "body": body}, message="Comment added.")


@router.delete(
    "/posts/{post_id}/comments/{comment_id}",
    response_model=Envelope[dict],
    summary="Delete a comment",
)
async def delete_post_comment(
    post_id: uuid.UUID,
    comment_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    row = (
        await tenant.execute(
            text("SELECT id, author_id FROM community_post_comments WHERE id = :cid AND blog_id = :bid"),
            {"cid": comment_id, "bid": post_id},
        )
    ).mappings().first()
    if row is None:
        raise NotFoundError("Comment")
    if row["author_id"] != principal.tenant_user_id and not _is_society_admin(principal):
        raise ResourceForbiddenError("Only the author can delete this comment.")

    await tenant.execute(text("DELETE FROM community_post_comments WHERE id = :cid"), {"cid": comment_id})
    await tenant.flush()
    return ok({"deleted": True}, message="Comment deleted.")


@router.delete(
    "/posts/{post_id}",
    response_model=Envelope[dict],
    summary="Delete a post",
)
async def delete_post(
    post_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    row = (
        await tenant.execute(
            text("SELECT id, author_id FROM community_blogs WHERE id = :id"),
            {"id": post_id},
        )
    ).mappings().first()
    if row is None:
        raise NotFoundError("Post")
    if row["author_id"] != principal.tenant_user_id and not _is_society_admin(principal):
        raise ResourceForbiddenError("Only the author can delete this post.")

    await tenant.execute(text("DELETE FROM community_blogs WHERE id = :id"), {"id": post_id})
    await tenant.flush()
    return ok({"deleted": True}, message="Post deleted.")


# --------------------------------------------------------------------------- #
# Events, Invitations (Users & Groups) & Community Notifications
# --------------------------------------------------------------------------- #


async def _send_event_invites(
    tenant: AsyncSession,
    *,
    event_id: uuid.UUID,
    event_title: str,
    event_date: str,
    event_location: str | None,
    inviter_id: uuid.UUID,
    inviter_name: str,
    user_ids: list[uuid.UUID],
    group_ids: list[uuid.UUID],
) -> int:
    targets: dict[uuid.UUID, tuple[str, uuid.UUID | None]] = {}

    for uid in dict.fromkeys(user_ids):
        if uid == inviter_id:
            continue
        urow = (
            await tenant.execute(
                text("SELECT id, full_name FROM users WHERE id = :uid AND is_active IS TRUE"),
                {"uid": uid},
            )
        ).mappings().first()
        if urow:
            targets[urow["id"]] = (urow["full_name"], None)

    for gid in dict.fromkeys(group_ids):
        gmembers = (
            await tenant.execute(
                text(
                    "SELECT user_id, user_name FROM community_group_members WHERE group_id = :gid"
                ),
                {"gid": gid},
            )
        ).mappings().all()
        for gm in gmembers:
            if gm["user_id"] == inviter_id:
                continue
            targets.setdefault(gm["user_id"], (gm["user_name"], gid))

    added = 0
    when_str = f" on {event_date}" if event_date else ""
    where_str = f" at {event_location}" if event_location else ""
    notif_body = f"{inviter_name} invited you to '{event_title}'{when_str}{where_str}."

    for target_uid, (target_name, from_gid) in targets.items():
        res = await tenant.execute(
            text(
                """
                INSERT INTO community_event_invites (event_id, user_id, user_name, status, group_id)
                VALUES (:eid, :uid, :uname, 'INVITED', :gid)
                ON CONFLICT (event_id, user_id) DO NOTHING
                """
            ),
            {"eid": event_id, "uid": target_uid, "uname": target_name, "gid": from_gid},
        )
        if (res.rowcount or 0) > 0:
            added += 1
            await tenant.execute(
                text(
                    """
                    INSERT INTO community_notifications (id, user_id, kind, title, body, ref_id, is_read)
                    VALUES (:id, :uid, 'EVENT_INVITE', :title, :body, :ref_id, FALSE)
                    """
                ),
                {
                    "id": uuid.uuid4(),
                    "uid": target_uid,
                    "title": f"Event Invitation: {event_title}",
                    "body": notif_body,
                    "ref_id": event_id,
                },
            )
    return added


@router.get("/events", response_model=Envelope[list[dict]], summary="List community events")
async def list_events(
    tenant: TenantSession,
    principal: SocietyMember,
    scope: Literal["all", "public", "invited"] = "all",
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id

    if scope == "public":
        where_sql = "e.visibility = 'PUBLIC'"
    elif scope == "invited":
        where_sql = """
            EXISTS (
                SELECT 1 FROM community_event_invites i
                WHERE i.event_id = e.id AND i.user_id = :uid
            )
        """
    else:
        where_sql = """
            (e.visibility = 'PUBLIC'
             OR e.created_by = :uid
             OR EXISTS (
                 SELECT 1 FROM community_event_invites i
                 WHERE i.event_id = e.id AND i.user_id = :uid
             ))
        """

    rows = (
        await tenant.execute(
            text(
                f"""
                SELECT
                    e.id,
                    e.title,
                    e.description,
                    e.event_date,
                    e.event_time,
                    e.location,
                    e.image_url,
                    e.visibility,
                    e.created_by,
                    e.created_by_name,
                    e.created_at,
                    (SELECT COUNT(*) FROM community_event_invites i WHERE i.event_id = e.id) AS invite_count,
                    (SELECT COUNT(*) FROM community_event_invites i WHERE i.event_id = e.id AND i.status = 'GOING') AS going_count,
                    (SELECT i.status FROM community_event_invites i WHERE i.event_id = e.id AND i.user_id = :uid LIMIT 1) AS my_rsvp
                FROM community_events e
                WHERE {where_sql}
                ORDER BY e.created_at DESC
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
                "description": r["description"],
                "event_date": r["event_date"],
                "event_time": r["event_time"],
                "location": r["location"],
                "image_url": r["image_url"],
                "visibility": r["visibility"],
                "created_by": str(r["created_by"]),
                "created_by_name": r["created_by_name"],
                "is_creator": r["created_by"] == uid or _is_society_admin(principal),
                "invite_count": int(r["invite_count"] or 0),
                "going_count": int(r["going_count"] or 0),
                "my_rsvp": r["my_rsvp"],
                "created_at": r["created_at"].isoformat(),
            }
            for r in rows
        ]
    )


@router.post(
    "/events",
    response_model=Envelope[dict],
    status_code=status.HTTP_201_CREATED,
    summary="Create a community event and send invitations",
)
async def create_event(
    payload: EventCreate,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only society users can create events.")

    event_id = uuid.uuid4()
    title = payload.title.strip()
    inviter_name = principal.display_name or principal.email

    await tenant.execute(
        text(
            """
            INSERT INTO community_events
                (id, title, description, event_date, event_time, location, image_url, visibility, created_by, created_by_name)
            VALUES
                (:id, :title, :description, :event_date, :event_time, :location, :image_url, :visibility, :created_by, :created_by_name)
            """
        ),
        {
            "id": event_id,
            "title": title,
            "description": payload.description.strip() if payload.description else None,
            "event_date": payload.event_date.strip(),
            "event_time": payload.event_time.strip(),
            "location": payload.location.strip() if payload.location else None,
            "image_url": payload.image_url.strip() if payload.image_url else None,
            "visibility": payload.visibility,
            "created_by": uid,
            "created_by_name": inviter_name,
        },
    )

    invited = await _send_event_invites(
        tenant,
        event_id=event_id,
        event_title=title,
        event_date=payload.event_date.strip(),
        event_location=payload.location.strip() if payload.location else None,
        inviter_id=uid,
        inviter_name=inviter_name,
        user_ids=payload.invite_user_ids,
        group_ids=payload.invite_group_ids,
    )
    await tenant.flush()
    return ok(
        {"id": str(event_id), "title": title, "invited_count": invited},
        message=f"Event created. Sent {invited} invitation(s).",
    )


@router.post(
    "/events/{event_id}/invite",
    response_model=Envelope[dict],
    summary="Invite people or a group to an existing event",
)
async def invite_to_event(
    event_id: uuid.UUID,
    payload: EventInviteBody,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only society users can invite people.")

    event_row = (
        await tenant.execute(
            text("SELECT id, title, event_date, location FROM community_events WHERE id = :id"),
            {"id": event_id},
        )
    ).mappings().first()
    if event_row is None:
        raise NotFoundError("Event")

    invited = await _send_event_invites(
        tenant,
        event_id=event_id,
        event_title=event_row["title"],
        event_date=event_row["event_date"] or "",
        event_location=event_row["location"],
        inviter_id=uid,
        inviter_name=principal.display_name or principal.email,
        user_ids=payload.user_ids,
        group_ids=payload.group_ids,
    )
    await tenant.flush()
    return ok({"invited_count": invited}, message=f"Sent {invited} invitation(s).")


@router.post(
    "/events/{event_id}/rsvp",
    response_model=Envelope[dict],
    summary="Respond Going or Declined to an event",
)
async def rsvp_event(
    event_id: uuid.UUID,
    payload: EventRSVPBody,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only society users can RSVP.")

    event_row = (
        await tenant.execute(text("SELECT id FROM community_events WHERE id = :id"), {"id": event_id})
    ).mappings().first()
    if event_row is None:
        raise NotFoundError("Event")

    await tenant.execute(
        text(
            """
            INSERT INTO community_event_invites (event_id, user_id, user_name, status)
            VALUES (:eid, :uid, :uname, :status)
            ON CONFLICT (event_id, user_id) DO UPDATE SET status = EXCLUDED.status
            """
        ),
        {
            "eid": event_id,
            "uid": uid,
            "uname": principal.display_name or principal.email,
            "status": payload.status,
        },
    )
    await tenant.flush()
    return ok({"status": payload.status}, message="RSVP saved.")


@router.delete(
    "/events/{event_id}",
    response_model=Envelope[dict],
    summary="Delete an event",
)
async def delete_event(
    event_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    row = (
        await tenant.execute(
            text("SELECT id, created_by FROM community_events WHERE id = :id"),
            {"id": event_id},
        )
    ).mappings().first()
    if row is None:
        raise NotFoundError("Event")
    if row["created_by"] != principal.tenant_user_id and not _is_society_admin(principal):
        raise ResourceForbiddenError("Only the creator can delete this event.")

    await tenant.execute(text("DELETE FROM community_events WHERE id = :id"), {"id": event_id})
    await tenant.flush()
    return ok({"deleted": True}, message="Event deleted.")


@router.get(
    "/notifications",
    response_model=Envelope[dict],
    summary="List Community notifications for the current user",
)
async def list_social_notifications(
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        return ok({"items": [], "unread_count": 0})

    rows = (
        await tenant.execute(
            text(
                """
                SELECT id, kind, title, body, ref_id, is_read, created_at
                FROM community_notifications
                WHERE user_id = :uid
                ORDER BY created_at DESC
                LIMIT 100
                """
            ),
            {"uid": uid},
        )
    ).mappings().all()

    items = [
        {
            "id": str(r["id"]),
            "kind": r["kind"],
            "title": r["title"],
            "body": r["body"],
            "ref_id": str(r["ref_id"]) if r["ref_id"] else None,
            "is_read": bool(r["is_read"]),
            "created_at": r["created_at"].isoformat(),
        }
        for r in rows
    ]
    unread = sum(1 for i in items if not i["is_read"])
    return ok({"items": items, "unread_count": unread})


@router.post(
    "/notifications/{notification_id}/read",
    response_model=Envelope[dict],
    summary="Mark a Community notification as read",
)
async def mark_social_notification_read(
    notification_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    await tenant.execute(
        text(
            "UPDATE community_notifications SET is_read = TRUE WHERE id = :id AND user_id = :uid"
        ),
        {"id": notification_id, "uid": principal.tenant_user_id},
    )
    await tenant.flush()
    return ok({"read": True})


@router.post(
    "/notifications/read-all",
    response_model=Envelope[dict],
    summary="Mark all Community notifications as read",
)
async def mark_all_social_notifications_read(
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    await tenant.execute(
        text("UPDATE community_notifications SET is_read = TRUE WHERE user_id = :uid"),
        {"uid": principal.tenant_user_id},
    )
    await tenant.flush()
    return ok({"read_all": True})


@router.get("/groups", response_model=Envelope[list[dict]], summary="List my groups")
async def list_groups(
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
                    g.id,
                    g.name,
                    g.description,
                    g.created_by,
                    g.created_by_name,
                    g.created_at,
                    (SELECT COUNT(*) FROM community_group_members m2 WHERE m2.group_id = g.id) AS member_count,
                    (SELECT COUNT(*) FROM community_blogs b WHERE b.group_id = g.id) AS post_count
                FROM community_groups g
                JOIN community_group_members m ON m.group_id = g.id
                WHERE m.user_id = :uid
                ORDER BY g.created_at DESC
                """
            ),
            {"uid": uid},
        )
    ).mappings()

    return ok(
        [
            {
                "id": str(r["id"]),
                "name": r["name"],
                "description": r["description"],
                "created_by": str(r["created_by"]),
                "created_by_name": r["created_by_name"],
                "is_creator": r["created_by"] == uid,
                "member_count": int(r["member_count"] or 0),
                "post_count": int(r["post_count"] or 0),
                "created_at": r["created_at"].isoformat(),
            }
            for r in rows
        ]
    )


@router.post(
    "/groups",
    response_model=Envelope[dict],
    status_code=status.HTTP_201_CREATED,
    summary="Create a community group",
)
async def create_group(
    payload: GroupCreate,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only society users can create groups.")

    group_id = uuid.uuid4()
    name = payload.name.strip()
    description = payload.description.strip() if payload.description else None

    await tenant.execute(
        text(
            """
            INSERT INTO community_groups (id, name, description, created_by, created_by_name)
            VALUES (:id, :name, :description, :created_by, :created_by_name)
            """
        ),
        {
            "id": group_id,
            "name": name,
            "description": description,
            "created_by": uid,
            "created_by_name": principal.display_name or principal.email,
        },
    )
    await tenant.execute(
        text(
            """
            INSERT INTO community_group_members (group_id, user_id, user_name, user_email)
            VALUES (:gid, :uid, :uname, :uemail)
            ON CONFLICT (group_id, user_id) DO NOTHING
            """
        ),
        {
            "gid": group_id,
            "uid": uid,
            "uname": principal.display_name or principal.email,
            "uemail": principal.email,
        },
    )

    added_count = await _insert_group_members(tenant, group_id, payload.member_ids)
    await tenant.flush()

    return ok(
        {
            "id": str(group_id),
            "name": name,
            "description": description,
            "created_by": str(uid),
            "created_by_name": principal.display_name or principal.email,
            "is_creator": True,
            "member_count": 1 + added_count,
            "post_count": 0,
        },
        message="Group created.",
    )


@router.get(
    "/groups/{group_id}",
    response_model=Envelope[dict],
    summary="Get group details and members",
)
async def get_group(
    group_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id

    group_row = (
        await tenant.execute(
            text(
                "SELECT id, name, description, created_by, created_by_name, created_at "
                "FROM community_groups WHERE id = :gid"
            ),
            {"gid": group_id},
        )
    ).mappings().first()
    if group_row is None:
        raise NotFoundError("Group")

    if uid is None or (
        not _is_society_admin(principal) and not await _is_group_member(tenant, group_id, uid)
    ):
        raise ResourceForbiddenError("You are not a member of this group.")

    members = (
        await tenant.execute(
            text(
                "SELECT user_id, user_name, user_email, added_at "
                "FROM community_group_members WHERE group_id = :gid ORDER BY user_name ASC"
            ),
            {"gid": group_id},
        )
    ).mappings()

    member_list = [
        {
            "user_id": str(m["user_id"]),
            "user_name": m["user_name"],
            "user_email": m["user_email"],
            "is_creator": m["user_id"] == group_row["created_by"],
            "added_at": m["added_at"].isoformat(),
        }
        for m in members
    ]

    return ok(
        {
            "id": str(group_row["id"]),
            "name": group_row["name"],
            "description": group_row["description"],
            "created_by": str(group_row["created_by"]),
            "created_by_name": group_row["created_by_name"],
            "is_creator": group_row["created_by"] == uid,
            "member_count": len(member_list),
            "created_at": group_row["created_at"].isoformat(),
            "members": member_list,
        }
    )


@router.post(
    "/groups/{group_id}/members",
    response_model=Envelope[dict],
    summary="Add members to a group",
)
async def add_group_members(
    group_id: uuid.UUID,
    payload: GroupAddMembers,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    group_row = (
        await tenant.execute(
            text("SELECT id, created_by FROM community_groups WHERE id = :gid"),
            {"gid": group_id},
        )
    ).mappings().first()
    if group_row is None:
        raise NotFoundError("Group")

    if group_row["created_by"] != principal.tenant_user_id and not _is_society_admin(principal):
        raise ResourceForbiddenError("Only the group creator can add members.")

    added = await _insert_group_members(tenant, group_id, payload.member_ids)
    await tenant.flush()
    return ok({"added": added}, message=f"Added {added} member(s).")


@router.delete(
    "/groups/{group_id}/members/{user_id}",
    response_model=Envelope[dict],
    summary="Remove a member from a group or leave",
)
async def remove_group_member(
    group_id: uuid.UUID,
    user_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    group_row = (
        await tenant.execute(
            text("SELECT id, created_by FROM community_groups WHERE id = :gid"),
            {"gid": group_id},
        )
    ).mappings().first()
    if group_row is None:
        raise NotFoundError("Group")

    is_self = user_id == principal.tenant_user_id
    is_creator = group_row["created_by"] == principal.tenant_user_id
    if not (is_self or is_creator or _is_society_admin(principal)):
        raise ResourceForbiddenError("Only the group creator can remove other members.")

    await tenant.execute(
        text("DELETE FROM community_group_members WHERE group_id = :gid AND user_id = :uid"),
        {"gid": group_id, "uid": user_id},
    )
    await tenant.flush()
    return ok({"removed": True}, message="Removed from group.")


@router.delete(
    "/groups/{group_id}",
    response_model=Envelope[dict],
    summary="Delete a group",
)
async def delete_group(
    group_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    group_row = (
        await tenant.execute(
            text("SELECT id, created_by FROM community_groups WHERE id = :gid"),
            {"gid": group_id},
        )
    ).mappings().first()
    if group_row is None:
        raise NotFoundError("Group")

    if group_row["created_by"] != principal.tenant_user_id and not _is_society_admin(principal):
        raise ResourceForbiddenError("Only the group creator can delete this group.")

    await tenant.execute(text("DELETE FROM community_groups WHERE id = :gid"), {"gid": group_id})
    await tenant.flush()
    return ok({"deleted": True}, message="Group deleted.")


async def _insert_group_members(
    tenant: AsyncSession, group_id: uuid.UUID, member_ids: list[uuid.UUID]
) -> int:
    unique_ids = list(dict.fromkeys(member_ids))
    if not unique_ids:
        return 0
    added = 0
    for mid in unique_ids:
        urow = (
            await tenant.execute(
                text("SELECT id, full_name, email FROM users WHERE id = :uid AND is_active IS TRUE"),
                {"uid": mid},
            )
        ).mappings().first()
        if urow is None:
            continue
        res = await tenant.execute(
            text(
                """
                INSERT INTO community_group_members (group_id, user_id, user_name, user_email)
                VALUES (:gid, :uid, :uname, :uemail)
                ON CONFLICT (group_id, user_id) DO NOTHING
                """
            ),
            {
                "gid": group_id,
                "uid": urow["id"],
                "uname": urow["full_name"],
                "uemail": urow["email"],
            },
        )
        added += int(res.rowcount or 0)
    return added
