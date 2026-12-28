"""Community Buying (Collective Bulk Purchase) API.

Mounted under ``/api/v1/buying``. Allows society administrators to organize
bulk-buy campaigns with multiple products, collect resident orders, track
minimum purchase thresholds per product, make product-level purchase/cancel
decisions, notify affected residents, and track delivery & payments.
"""

from __future__ import annotations

import uuid
from datetime import date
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

router = APIRouter(prefix="/buying", tags=["community-buying"])


def _is_admin(principal: Any) -> bool:
    return Role.SOCIETY_ADMIN in principal.roles


def _require_admin(principal: Any) -> None:
    if not _is_admin(principal):
        raise ResourceForbiddenError("Only Society Admins can perform this action.")


async def _ensure_tables(tenant: AsyncSession) -> None:
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_buying_campaigns (
                id UUID PRIMARY KEY,
                title VARCHAR(180) NOT NULL,
                description TEXT,
                status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
                order_open_date VARCHAR(20) NOT NULL DEFAULT '',
                order_close_date VARCHAR(20) NOT NULL DEFAULT '',
                purchase_date VARCHAR(20) NOT NULL DEFAULT '',
                expected_delivery_date VARCHAR(20) NOT NULL DEFAULT '',
                created_by UUID NOT NULL,
                created_by_name VARCHAR(150) NOT NULL,
                published_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_buying_products (
                id UUID PRIMARY KEY,
                campaign_id UUID NOT NULL REFERENCES community_buying_campaigns(id) ON DELETE CASCADE,
                name VARCHAR(150) NOT NULL,
                description TEXT,
                image_url TEXT,
                price NUMERIC(12, 2) NOT NULL DEFAULT 0,
                price_unit VARCHAR(32) NOT NULL DEFAULT 'kg',
                min_quantity NUMERIC(12, 2) NOT NULL DEFAULT 1,
                max_quantity NUMERIC(12, 2),
                category VARCHAR(60) NOT NULL DEFAULT 'Groceries',
                decision_status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_buying_orders (
                id UUID PRIMARY KEY,
                campaign_id UUID NOT NULL REFERENCES community_buying_campaigns(id) ON DELETE CASCADE,
                resident_id UUID NOT NULL,
                resident_name VARCHAR(150) NOT NULL,
                status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
                payment_status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (campaign_id, resident_id)
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_buying_order_items (
                id UUID PRIMARY KEY,
                order_id UUID NOT NULL REFERENCES community_buying_orders(id) ON DELETE CASCADE,
                product_id UUID NOT NULL REFERENCES community_buying_products(id) ON DELETE CASCADE,
                quantity NUMERIC(12, 2) NOT NULL DEFAULT 0,
                unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (order_id, product_id)
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_buying_decisions (
                id UUID PRIMARY KEY,
                campaign_id UUID NOT NULL REFERENCES community_buying_campaigns(id) ON DELETE CASCADE,
                product_id UUID NOT NULL REFERENCES community_buying_products(id) ON DELETE CASCADE,
                decision VARCHAR(32) NOT NULL,
                requested_qty NUMERIC(12, 2) NOT NULL DEFAULT 0,
                min_qty NUMERIC(12, 2) NOT NULL DEFAULT 0,
                note TEXT,
                decided_by UUID NOT NULL,
                decided_by_name VARCHAR(150) NOT NULL,
                decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS community_buying_notifications (
                id UUID PRIMARY KEY,
                campaign_id UUID NOT NULL REFERENCES community_buying_campaigns(id) ON DELETE CASCADE,
                product_id UUID,
                user_id UUID NOT NULL,
                title VARCHAR(200) NOT NULL,
                body TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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


async def _notify_user(
    tenant: AsyncSession,
    *,
    campaign_id: uuid.UUID,
    product_id: uuid.UUID | None,
    user_id: uuid.UUID,
    title: str,
    body: str,
) -> None:
    nid = uuid.uuid4()
    await tenant.execute(
        text(
            """
            INSERT INTO community_buying_notifications (id, campaign_id, product_id, user_id, title, body)
            VALUES (:id, :cid, :pid, :uid, :title, :body)
            """
        ),
        {
            "id": nid,
            "cid": campaign_id,
            "pid": product_id,
            "uid": user_id,
            "title": title,
            "body": body,
        },
    )
    await tenant.execute(
        text(
            """
            INSERT INTO community_notifications (id, user_id, kind, title, body, ref_id, is_read)
            VALUES (:id, :uid, 'COMMUNITY_BUYING', :title, :body, :ref_id, FALSE)
            """
        ),
        {
            "id": uuid.uuid4(),
            "uid": user_id,
            "title": title,
            "body": body,
            "ref_id": campaign_id,
        },
    )


# --------------------------------------------------------------------------- #
# Schemas
# --------------------------------------------------------------------------- #


class ProductInput(BaseModel):
    name: Annotated[str, Field(min_length=2, max_length=150)]
    description: Annotated[str | None, Field(max_length=1000)] = None
    image_url: Annotated[str | None, Field(max_length=2000)] = None
    price: Annotated[float, Field(ge=0)]
    price_unit: Annotated[str, Field(max_length=32)] = "kg"
    min_quantity: Annotated[float, Field(gt=0)] = 1
    max_quantity: Annotated[float | None, Field(gt=0)] = None
    category: Annotated[str, Field(max_length=60)] = "Groceries"


class CampaignCreate(BaseModel):
    title: Annotated[str, Field(min_length=2, max_length=180)]
    description: Annotated[str | None, Field(max_length=1500)] = None
    order_open_date: str = ""
    order_close_date: str = ""
    purchase_date: str = ""
    expected_delivery_date: str = ""
    products: Annotated[list[ProductInput], Field(min_length=1)]
    publish_now: bool = True


class OrderItemInput(BaseModel):
    product_id: uuid.UUID
    quantity: Annotated[float, Field(ge=0)]


class OrderSubmitBody(BaseModel):
    items: list[OrderItemInput]


class ProductDecisionBody(BaseModel):
    decision: Literal["CONFIRM", "PROCEED_BELOW_THRESHOLD", "CANCEL"]
    note: Annotated[str | None, Field(max_length=500)] = None


class CampaignStatusUpdate(BaseModel):
    status: Literal[
        "DRAFT",
        "OPEN",
        "CLOSED",
        "AWAITING_CONFIRMATION",
        "CONFIRMED",
        "CANCELLED",
        "PURCHASED",
        "DELIVERED",
        "COMPLETED",
    ]


class OrderUpdateBody(BaseModel):
    status: Literal["ACTIVE", "DELIVERED", "CANCELLED"] | None = None
    payment_status: Literal["PENDING", "PAID", "REFUNDED"] | None = None


# --------------------------------------------------------------------------- #
# Endpoints
# --------------------------------------------------------------------------- #


@router.get("/campaigns", response_model=Envelope[list[dict]], summary="List community buying campaigns")
async def list_campaigns(
    tenant: TenantSession,
    principal: SocietyMember,
    bucket: Literal["all", "active", "upcoming", "past"] = "all",
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    is_admin = _is_admin(principal)
    today_str = date.today().isoformat()

    rows = (
        await tenant.execute(
            text("SELECT * FROM community_buying_campaigns ORDER BY created_at DESC LIMIT 100")
        )
    ).mappings().all()

    result: list[dict[str, Any]] = []
    for c in rows:
        cid = c["id"]
        st = c["status"]
        if not is_admin and st == "DRAFT":
            continue

        open_d = c["order_open_date"] or ""
        is_upcoming = st == "DRAFT" or (st == "OPEN" and open_d != "" and open_d > today_str)
        is_past = st in {"COMPLETED", "DELIVERED", "CANCELLED"}
        is_active = not is_upcoming and not is_past

        if bucket == "active" and not is_active:
            continue
        if bucket == "upcoming" and not is_upcoming:
            continue
        if bucket == "past" and not is_past:
            continue

        products = (
            await tenant.execute(
                text(
                    """
                    SELECT
                        p.*,
                        COALESCE(SUM(CASE WHEN o.status IN ('ACTIVE', 'DELIVERED') THEN oi.quantity ELSE 0 END), 0) AS requested_qty,
                        COUNT(DISTINCT CASE WHEN o.status IN ('ACTIVE', 'DELIVERED') AND oi.quantity > 0 THEN o.resident_id END) AS order_count,
                        COALESCE(MAX(CASE WHEN o.resident_id = :uid AND o.status IN ('ACTIVE', 'DELIVERED') THEN oi.quantity ELSE 0 END), 0) AS my_qty
                    FROM community_buying_products p
                    LEFT JOIN community_buying_order_items oi ON oi.product_id = p.id
                    LEFT JOIN community_buying_orders o ON o.id = oi.order_id
                    WHERE p.campaign_id = :cid
                    GROUP BY p.id
                    ORDER BY p.created_at ASC
                    """
                ),
                {"cid": cid, "uid": uid},
            )
        ).mappings().all()

        prod_list = []
        for p in products:
            req_qty = float(p["requested_qty"] or 0)
            min_qty = float(p["min_quantity"] or 1)
            pct = round(min(100.0, (req_qty / min_qty) * 100.0), 1) if min_qty > 0 else 100.0
            prod_list.append(
                {
                    "id": str(p["id"]),
                    "name": p["name"],
                    "description": p["description"],
                    "image_url": p["image_url"],
                    "price": float(p["price"] or 0),
                    "price_unit": p["price_unit"],
                    "min_quantity": min_qty,
                    "max_quantity": float(p["max_quantity"]) if p["max_quantity"] is not None else None,
                    "category": p["category"],
                    "decision_status": p["decision_status"],
                    "requested_qty": req_qty,
                    "order_count": int(p["order_count"] or 0),
                    "my_qty": float(p["my_qty"] or 0),
                    "threshold_reached": req_qty >= min_qty,
                    "threshold_pct": pct,
                    "shortfall_qty": max(0.0, round(min_qty - req_qty, 2)),
                }
            )

        my_order = (
            await tenant.execute(
                text(
                    "SELECT id, status, payment_status FROM community_buying_orders "
                    "WHERE campaign_id = :cid AND resident_id = :uid LIMIT 1"
                ),
                {"cid": cid, "uid": uid},
            )
        ).mappings().first()

        result.append(
            {
                "id": str(cid),
                "title": c["title"],
                "description": c["description"],
                "status": st,
                "order_open_date": c["order_open_date"],
                "order_close_date": c["order_close_date"],
                "purchase_date": c["purchase_date"],
                "expected_delivery_date": c["expected_delivery_date"],
                "created_by_name": c["created_by_name"],
                "is_admin": is_admin,
                "my_order_status": my_order["status"] if my_order else None,
                "my_payment_status": my_order["payment_status"] if my_order else None,
                "products": prod_list,
                "created_at": c["created_at"].isoformat(),
            }
        )

    return ok(result)


@router.post(
    "/campaigns",
    response_model=Envelope[dict],
    status_code=status.HTTP_201_CREATED,
    summary="Create a new Community Buying campaign (Admin)",
)
async def create_campaign(
    payload: CampaignCreate,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    _require_admin(principal)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Admin account required.")

    cid = uuid.uuid4()
    initial_status = "OPEN" if payload.publish_now else "DRAFT"
    await tenant.execute(
        text(
            """
            INSERT INTO community_buying_campaigns
                (id, title, description, status, order_open_date, order_close_date,
                 purchase_date, expected_delivery_date, created_by, created_by_name, published_at)
            VALUES
                (:id, :title, :description, :status, :open_d, :close_d,
                 :purchase_d, :delivery_d, :uid, :uname, CASE WHEN :pub THEN NOW() ELSE NULL END)
            """
        ),
        {
            "id": cid,
            "title": payload.title.strip(),
            "description": payload.description.strip() if payload.description else None,
            "status": initial_status,
            "open_d": payload.order_open_date.strip(),
            "close_d": payload.order_close_date.strip(),
            "purchase_d": payload.purchase_date.strip(),
            "delivery_d": payload.expected_delivery_date.strip(),
            "uid": uid,
            "uname": principal.display_name or principal.email,
            "pub": payload.publish_now,
        },
    )

    for prod in payload.products:
        await tenant.execute(
            text(
                """
                INSERT INTO community_buying_products
                    (id, campaign_id, name, description, image_url, price, price_unit,
                     min_quantity, max_quantity, category, decision_status)
                VALUES
                    (:id, :cid, :name, :description, :image_url, :price, :unit,
                     :min_q, :max_q, :category, 'PENDING')
                """
            ),
            {
                "id": uuid.uuid4(),
                "cid": cid,
                "name": prod.name.strip(),
                "description": prod.description.strip() if prod.description else None,
                "image_url": prod.image_url.strip() if prod.image_url else None,
                "price": Decimal(str(prod.price)),
                "unit": prod.price_unit.strip() or "kg",
                "min_q": Decimal(str(prod.min_quantity)),
                "max_q": Decimal(str(prod.max_quantity)) if prod.max_quantity is not None else None,
                "category": prod.category.strip() or "Groceries",
            },
        )

    if payload.publish_now:
        residents = (
            await tenant.execute(text("SELECT id FROM users WHERE is_active IS TRUE"))
        ).mappings().all()
        for r in residents:
            await _notify_user(
                tenant,
                campaign_id=cid,
                product_id=None,
                user_id=r["id"],
                title=f"New Community Buying: {payload.title.strip()}",
                body=f"Bulk purchase open for orders! Expected delivery: {payload.expected_delivery_date or 'TBD'}.",
            )

    await tenant.flush()
    return ok({"id": str(cid), "status": initial_status}, message="Campaign created.")


@router.post(
    "/campaigns/{campaign_id}/orders",
    response_model=Envelope[dict],
    summary="Submit or update resident order quantities",
)
async def submit_order(
    campaign_id: uuid.UUID,
    payload: OrderSubmitBody,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Only society members can order.")

    camp = (
        await tenant.execute(
            text("SELECT id, status, order_close_date FROM community_buying_campaigns WHERE id = :id"),
            {"id": campaign_id},
        )
    ).mappings().first()
    if camp is None:
        raise NotFoundError("Campaign")
    if camp["status"] != "OPEN":
        raise ValidationError("This campaign is not currently open for orders.")
    close_date = (camp["order_close_date"] or "").strip()
    if close_date and close_date < date.today().isoformat():
        raise ValidationError("The order closing date has passed.")

    existing_order = (
        await tenant.execute(
            text(
                "SELECT id FROM community_buying_orders "
                "WHERE campaign_id = :cid AND resident_id = :uid LIMIT 1"
            ),
            {"cid": campaign_id, "uid": uid},
        )
    ).mappings().first()

    if existing_order:
        order_id = existing_order["id"]
        await tenant.execute(
            text("UPDATE community_buying_orders SET updated_at = NOW(), status = 'ACTIVE' WHERE id = :id"),
            {"id": order_id},
        )
    else:
        order_id = uuid.uuid4()
        await tenant.execute(
            text(
                """
                INSERT INTO community_buying_orders (id, campaign_id, resident_id, resident_name, status, payment_status)
                VALUES (:id, :cid, :uid, :uname, 'ACTIVE', 'PENDING')
                """
            ),
            {
                "id": order_id,
                "cid": campaign_id,
                "uid": uid,
                "uname": principal.display_name or principal.email,
            },
        )

    for item in payload.items:
        prod = (
            await tenant.execute(
                text(
                    "SELECT id, price, max_quantity, decision_status "
                    "FROM community_buying_products WHERE id = :pid AND campaign_id = :cid"
                ),
                {"pid": item.product_id, "cid": campaign_id},
            )
        ).mappings().first()
        if prod is None or prod["decision_status"] == "CANCELLED":
            continue
        if item.quantity <= 0:
            await tenant.execute(
                text("DELETE FROM community_buying_order_items WHERE order_id = :oid AND product_id = :pid"),
                {"oid": order_id, "pid": item.product_id},
            )
        else:
            if prod["max_quantity"] is not None and item.quantity > float(prod["max_quantity"]):
                raise ValidationError("Requested quantity exceeds the available limit.")
            await tenant.execute(
                text(
                    """
                    INSERT INTO community_buying_order_items (id, order_id, product_id, quantity, unit_price)
                    VALUES (:id, :oid, :pid, :qty, :price)
                    ON CONFLICT (order_id, product_id) DO UPDATE
                        SET quantity = EXCLUDED.quantity,
                            unit_price = EXCLUDED.unit_price,
                            updated_at = NOW()
                    """
                ),
                {
                    "id": uuid.uuid4(),
                    "oid": order_id,
                    "pid": item.product_id,
                    "qty": Decimal(str(item.quantity)),
                    "price": prod["price"],
                },
            )

    await tenant.flush()
    return ok({"order_id": str(order_id)}, message="Order saved.")


@router.get(
    "/campaigns/{campaign_id}/summary",
    response_model=Envelope[dict],
    summary="Consolidated supplier shopping list and resident orders (Admin)",
)
async def campaign_summary(
    campaign_id: uuid.UUID,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    _require_admin(principal)

    orders = (
        await tenant.execute(
            text(
                """
                SELECT o.id, o.resident_id, o.resident_name, o.status, o.payment_status, o.updated_at
                FROM community_buying_orders o
                WHERE o.campaign_id = :cid
                ORDER BY o.resident_name ASC
                """
            ),
            {"cid": campaign_id},
        )
    ).mappings().all()

    order_list = []
    for o in orders:
        items = (
            await tenant.execute(
                text(
                    """
                    SELECT p.name, p.price_unit, oi.quantity, oi.unit_price
                    FROM community_buying_order_items oi
                    JOIN community_buying_products p ON p.id = oi.product_id
                    WHERE oi.order_id = :oid AND oi.quantity > 0
                    """
                ),
                {"oid": o["id"]},
            )
        ).mappings().all()
        total = sum(float(i["quantity"]) * float(i["unit_price"]) for i in items)
        order_list.append(
            {
                "id": str(o["id"]),
                "resident_id": str(o["resident_id"]),
                "resident_name": o["resident_name"],
                "status": o["status"],
                "payment_status": o["payment_status"],
                "total_amount": round(total, 2),
                "items": [
                    {
                        "name": i["name"],
                        "unit": i["price_unit"],
                        "quantity": float(i["quantity"]),
                        "amount": round(float(i["quantity"]) * float(i["unit_price"]), 2),
                    }
                    for i in items
                ],
            }
        )

    return ok({"orders": order_list})


@router.post(
    "/campaigns/{campaign_id}/products/{product_id}/decide",
    response_model=Envelope[dict],
    summary="Admin product-level confirm / proceed / cancel decision",
)
async def decide_product(
    campaign_id: uuid.UUID,
    product_id: uuid.UUID,
    payload: ProductDecisionBody,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    _require_admin(principal)
    uid = principal.tenant_user_id
    if uid is None:
        raise ResourceForbiddenError("Admin account required.")

    camp = (
        await tenant.execute(
            text("SELECT id, title, expected_delivery_date FROM community_buying_campaigns WHERE id = :id"),
            {"id": campaign_id},
        )
    ).mappings().first()
    if camp is None:
        raise NotFoundError("Campaign")

    prod = (
        await tenant.execute(
            text(
                """
                SELECT p.*,
                    COALESCE(SUM(CASE WHEN o.status IN ('ACTIVE','DELIVERED') THEN oi.quantity ELSE 0 END), 0) AS requested_qty
                FROM community_buying_products p
                LEFT JOIN community_buying_order_items oi ON oi.product_id = p.id
                LEFT JOIN community_buying_orders o ON o.id = oi.order_id
                WHERE p.id = :pid AND p.campaign_id = :cid
                GROUP BY p.id
                """
            ),
            {"pid": product_id, "cid": campaign_id},
        )
    ).mappings().first()
    if prod is None:
        raise NotFoundError("Product")

    status_map = {
        "CONFIRM": "CONFIRMED",
        "PROCEED_BELOW_THRESHOLD": "PROCEEDED_BELOW_THRESHOLD",
        "CANCEL": "CANCELLED",
    }
    new_decision = status_map[payload.decision]
    await tenant.execute(
        text("UPDATE community_buying_products SET decision_status = :st WHERE id = :pid"),
        {"st": new_decision, "pid": product_id},
    )
    await tenant.execute(
        text(
            """
            INSERT INTO community_buying_decisions
                (id, campaign_id, product_id, decision, requested_qty, min_qty, note, decided_by, decided_by_name)
            VALUES
                (:id, :cid, :pid, :dec, :req, :minq, :note, :by, :byname)
            """
        ),
        {
            "id": uuid.uuid4(),
            "cid": campaign_id,
            "pid": product_id,
            "dec": new_decision,
            "req": prod["requested_qty"],
            "minq": prod["min_quantity"],
            "note": payload.note,
            "by": uid,
            "byname": principal.display_name or principal.email,
        },
    )

    # Notify ONLY residents who ordered this specific product
    buyers = (
        await tenant.execute(
            text(
                """
                SELECT o.resident_id, oi.quantity, oi.unit_price
                FROM community_buying_order_items oi
                JOIN community_buying_orders o ON o.id = oi.order_id
                WHERE oi.product_id = :pid AND oi.quantity > 0 AND o.status IN ('ACTIVE','DELIVERED')
                """
            ),
            {"pid": product_id},
        )
    ).mappings().all()

    for b in buyers:
        qty = float(b["quantity"])
        amt = round(qty * float(b["unit_price"]), 2)
        if new_decision == "CANCELLED":
            title = f"Community Buying Cancelled: {prod['name']}"
            body = f"The bulk purchase for {prod['name']} ({qty} {prod['price_unit']}) has been cancelled by the Society Admin."
        else:
            title = f"Community Buying Confirmed: {prod['name']}"
            body = (
                f"Your order for {prod['name']} ({qty} {prod['price_unit']}, ₹{amt}) is confirmed! "
                f"Expected delivery: {camp['expected_delivery_date'] or 'TBD'}."
            )
        await _notify_user(
            tenant,
            campaign_id=campaign_id,
            product_id=product_id,
            user_id=b["resident_id"],
            title=title,
            body=body,
        )

    await tenant.flush()
    return ok(
        {"product_id": str(product_id), "decision_status": new_decision, "notified": len(buyers)},
        message=f"Decision saved. Notified {len(buyers)} resident(s).",
    )


@router.patch(
    "/campaigns/{campaign_id}/status",
    response_model=Envelope[dict],
    summary="Update campaign lifecycle status (Admin)",
)
async def update_campaign_status(
    campaign_id: uuid.UUID,
    payload: CampaignStatusUpdate,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    _require_admin(principal)
    await tenant.execute(
        text(
            "UPDATE community_buying_campaigns SET status = :st, updated_at = NOW() WHERE id = :id"
        ),
        {"st": payload.status, "id": campaign_id},
    )
    await tenant.flush()
    return ok({"id": str(campaign_id), "status": payload.status}, message="Status updated.")


@router.patch(
    "/orders/{order_id}",
    response_model=Envelope[dict],
    summary="Update resident order delivery or payment status (Admin)",
)
async def update_order(
    order_id: uuid.UUID,
    payload: OrderUpdateBody,
    tenant: TenantSession,
    principal: SocietyMember,
) -> dict[str, Any]:
    await _ensure_tables(tenant)
    _require_admin(principal)
    updates: list[str] = ["updated_at = NOW()"]
    params: dict[str, Any] = {"id": order_id}
    if payload.status is not None:
        updates.append("status = :status")
        params["status"] = payload.status
    if payload.payment_status is not None:
        updates.append("payment_status = :payment_status")
        params["payment_status"] = payload.payment_status

    await tenant.execute(
        text(f"UPDATE community_buying_orders SET {', '.join(updates)} WHERE id = :id"),
        params,
    )
    await tenant.flush()
    return ok({"id": str(order_id)}, message="Order updated.")
