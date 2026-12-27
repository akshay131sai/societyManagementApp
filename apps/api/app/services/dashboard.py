"""The resident dashboard.

One endpoint assembles the whole screen. A phone on a lift-lobby connection
should not make eight round trips to render a home page, and the numbers on it
(outstanding, next due, charge mix) must agree with each other — which they can
only be relied on to do if they were read in one transaction.

Nothing here is society-wide: every query is filtered to
``principal.flat_ids``, which was resolved server-side from the tenant
database, never from the request.
"""

from __future__ import annotations

import uuid
from datetime import date, timedelta
from decimal import Decimal
from typing import Any

import structlog
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth.principal import Principal
from app.models.tenant import (
    BillLineItem,
    BillStatus,
    Block,
    ElectricityReading,
    FamilyMember,
    FamilyMemberVaccination,
    Flat,
    Floor,
    MaintenanceBill,
    ParkingSlot,
    Payment,
    PaymentStatus,
    Pet,
    Resident,
    Vehicle,
    WaterReading,
)
from app.services.utilities import ReadingService

log = structlog.get_logger(__name__)

ZERO = Decimal("0")


def _bill_dict(bill: MaintenanceBill, today: date) -> dict[str, Any]:
    balance = bill.total - bill.amount_paid
    return {
        "id": bill.id,
        "bill_number": bill.bill_number,
        "period_label": bill.period_label,
        "total_amount": bill.total,
        "amount_paid": bill.amount_paid,
        "balance": balance,
        "due_date": bill.due_date,
        "status": str(bill.payment_status),
        "is_overdue": balance > ZERO and bill.due_date < today,
        "days_until_due": (bill.due_date - today).days,
    }


class ResidentDashboardService:
    def __init__(self, tenant: AsyncSession) -> None:
        self.tenant = tenant

    async def build(self, principal: Principal) -> dict[str, Any]:
        today = date.today()
        flat_ids = sorted(principal.flat_ids)

        if not flat_ids:
            # A committee member with no flat of their own still gets a valid,
            # empty dashboard rather than an error.
            return {
                "flats": [],
                "outstanding": ZERO,
                "overdue_count": 0,
                "next_due": None,
                "recent_bills": [],
                "recent_payments": [],
                "charge_breakdown": [],
                "water": None,
                "electricity": None,
                "vehicles": 0,
                "parking_slots": 0,
                "pets": 0,
                "paid_this_year": ZERO,
                "residents_count": 0,
                "family_members_count": 0,
                "household_members_count": 0,
                "active_roles": sorted(str(r) for r in principal.roles),
                "vaccination_summary": {
                    "infants_count": 0,
                    "total": 0,
                    "completed": 0,
                    "overdue": 0,
                    "due_soon": 0,
                    "upcoming": 0,
                },
                "important_items": [],
            }

        flats = list(
            await self.tenant.scalars(
                select(Flat)
                .where(Flat.id.in_(flat_ids))
                .options(selectinload(Flat.floor).selectinload(Floor.block).selectinload(Block.building))
                .order_by(Flat.flat_number)
            )
        )

        bills = list(
            await self.tenant.scalars(
                select(MaintenanceBill)
                .where(
                    MaintenanceBill.flat_id.in_(flat_ids),
                    MaintenanceBill.status == BillStatus.PUBLISHED,
                )
                .order_by(MaintenanceBill.period_start.desc())
                .limit(12)
            )
        )

        outstanding = Decimal(
            str(
                await self.tenant.scalar(
                    select(
                        func.coalesce(
                            func.sum(MaintenanceBill.total - MaintenanceBill.amount_paid), 0
                        )
                    ).where(
                        MaintenanceBill.flat_id.in_(flat_ids),
                        MaintenanceBill.status == BillStatus.PUBLISHED,
                        MaintenanceBill.payment_status != PaymentStatus.PAID,
                    )
                )
                or 0
            )
        )

        overdue_count = int(
            await self.tenant.scalar(
                select(func.count())
                .select_from(MaintenanceBill)
                .where(
                    MaintenanceBill.flat_id.in_(flat_ids),
                    MaintenanceBill.status == BillStatus.PUBLISHED,
                    MaintenanceBill.payment_status != PaymentStatus.PAID,
                    MaintenanceBill.due_date < today,
                )
            )
            or 0
        )

        # The oldest unpaid bill is what the resident actually owes next —
        # not the newest, which is what a naive "latest bill" card would show.
        next_due_bill = await self.tenant.scalar(
            select(MaintenanceBill)
            .where(
                MaintenanceBill.flat_id.in_(flat_ids),
                MaintenanceBill.status == BillStatus.PUBLISHED,
                MaintenanceBill.payment_status != PaymentStatus.PAID,
            )
            .order_by(MaintenanceBill.due_date)
            .limit(1)
        )

        payments = list(
            await self.tenant.scalars(
                select(Payment)
                .where(
                    Payment.flat_id.in_(flat_ids),
                    Payment.status == PaymentStatus.SUCCESS,
                )
                .options(selectinload(Payment.bill))
                .order_by(Payment.paid_at.desc().nullslast(), Payment.created_at.desc())
                .limit(6)
            )
        )

        residents_count = await self._count(Resident, flat_ids)
        family_members_count = int(
            await self.tenant.scalar(
                select(func.count())
                .select_from(FamilyMember)
                .join(Resident, Resident.id == FamilyMember.resident_id)
                .where(
                    Resident.flat_id.in_(flat_ids),
                    Resident.is_active.is_(True),
                    FamilyMember.is_active.is_(True),
                )
            )
            or 0
        )

        vac_summary, important_items = await self._important_items(
            flat_ids, today, next_due_bill
        )

        return {
            "flats": [
                {
                    "id": f.id,
                    "flat_number": f.flat_number,
                    "building_name": f.floor.block.building.name if f.floor else None,
                    "block_name": f.floor.block.name if f.floor else None,
                    "floor_name": f.floor.name if f.floor else None,
                    "area_sqft": f.area_sqft,
                }
                for f in flats
            ],
            "outstanding": outstanding,
            "overdue_count": overdue_count,
            "next_due": _bill_dict(next_due_bill, today) if next_due_bill else None,
            "recent_bills": [_bill_dict(b, today) for b in bills[:6]],
            "recent_payments": [
                {
                    "id": p.id,
                    "amount": p.amount,
                    "paid_on": (p.paid_at.date() if p.paid_at else p.created_at.date()),
                    "method": str(p.method),
                    "reference": p.reference_number,
                    "bill_number": p.bill.bill_number if p.bill else None,
                }
                for p in payments
            ],
            "charge_breakdown": await self._charge_breakdown(bills),
            "water": await self._trend(flat_ids[0], principal, "water"),
            "electricity": await self._trend(flat_ids[0], principal, "electricity"),
            "vehicles": await self._count(Vehicle, flat_ids),
            "parking_slots": await self._count(ParkingSlot, flat_ids),
            "pets": await self._count(Pet, flat_ids),
            "paid_this_year": await self._paid_this_year(flat_ids, today),
            "residents_count": residents_count,
            "family_members_count": family_members_count,
            "household_members_count": residents_count + family_members_count,
            "active_roles": sorted(str(r) for r in principal.roles),
            "vaccination_summary": vac_summary,
            "important_items": important_items,
        }

    async def _important_items(
        self,
        flat_ids: list[uuid.UUID],
        today: date,
        next_due_bill: MaintenanceBill | None,
    ) -> tuple[dict[str, int], list[dict[str, Any]]]:
        """Unified important household status feed: bills, infant & pet vaccines."""
        items: list[dict[str, Any]] = []
        soon_cutoff = today + timedelta(days=30)

        # 1. Next due maintenance bill
        if next_due_bill is not None:
            bal = next_due_bill.total - next_due_bill.amount_paid
            if bal > ZERO:
                st = (
                    "OVERDUE"
                    if next_due_bill.due_date < today
                    else "DUE_SOON"
                    if next_due_bill.due_date <= soon_cutoff
                    else "UPCOMING"
                )
                items.append(
                    {
                        "category": "BILL",
                        "title": f"Maintenance Bill · {next_due_bill.period_label}",
                        "subtitle": f"Balance ₹{bal:,.2f} ({next_due_bill.bill_number})",
                        "due_date": next_due_bill.due_date,
                        "status": st,
                        "link": "/app/bills",
                    }
                )

        # 2. Infant (<5 yrs) family member vaccinations
        fm_rows = list(
            await self.tenant.scalars(
                select(FamilyMember)
                .join(Resident, Resident.id == FamilyMember.resident_id)
                .where(
                    Resident.flat_id.in_(flat_ids),
                    Resident.is_active.is_(True),
                    FamilyMember.is_active.is_(True),
                )
            )
        )
        infants = 0
        for fm in fm_rows:
            if fm.date_of_birth is None or fm.date_of_birth > today:
                continue
            try:
                fifth = fm.date_of_birth.replace(year=fm.date_of_birth.year + 5)
            except ValueError:
                fifth = fm.date_of_birth.replace(year=fm.date_of_birth.year + 5, month=2, day=28)
            if today < fifth:
                infants += 1

        fm_map = {fm.id: fm.full_name for fm in fm_rows}
        vac_rows = (
            list(
                await self.tenant.scalars(
                    select(FamilyMemberVaccination)
                    .where(FamilyMemberVaccination.family_member_id.in_(list(fm_map.keys())))
                    .order_by(FamilyMemberVaccination.due_date)
                )
            )
            if fm_map
            else []
        )

        total = completed = overdue = due_soon = upcoming = 0
        for v in vac_rows:
            total += 1
            if v.administered_date is not None:
                completed += 1
                st = "COMPLETED"
            elif v.due_date < today:
                overdue += 1
                st = "OVERDUE"
            elif v.due_date <= soon_cutoff:
                due_soon += 1
                st = "DUE_SOON"
            else:
                upcoming += 1
                st = "UPCOMING"

            child_name = fm_map.get(v.family_member_id, "Family Member")
            if st in ("OVERDUE", "DUE_SOON", "UPCOMING"):
                items.append(
                    {
                        "category": "VACCINATION",
                        "title": f"{v.vaccine_name}" + (f" · {v.dose_label}" if v.dose_label else ""),
                        "subtitle": child_name,
                        "due_date": v.due_date,
                        "status": st,
                        "link": "/app/family",
                    }
                )

        # 3. Pet vaccination expiry status
        pet_rows = list(
            await self.tenant.scalars(
                select(Pet).where(
                    Pet.flat_id.in_(flat_ids),
                    Pet.is_active.is_(True),
                    Pet.vaccination_expiry.is_not(None),
                )
            )
        )
        for p in pet_rows:
            exp = p.vaccination_expiry
            assert exp is not None
            st = (
                "OVERDUE"
                if exp < today
                else "DUE_SOON"
                if exp <= soon_cutoff
                else "UPCOMING"
            )
            items.append(
                {
                    "category": "PET_VACCINATION",
                    "title": f"Pet Vaccine · {p.name}",
                    "subtitle": f"{str(p.pet_type).title()} vaccination expiry",
                    "due_date": exp,
                    "status": st,
                    "link": "/app/pets",
                }
            )

        # Sort: OVERDUE first, then DUE_SOON, UPCOMING, COMPLETED; then by due_date
        order = {"OVERDUE": 0, "DUE_SOON": 1, "UPCOMING": 2, "COMPLETED": 3}
        items.sort(key=lambda x: (order.get(x["status"], 9), x["due_date"] or date.max))

        return (
            {
                "infants_count": infants,
                "total": total,
                "completed": completed,
                "overdue": overdue,
                "due_soon": due_soon,
                "upcoming": upcoming,
            },
            items[:12],
        )

    async def _charge_breakdown(
        self, bills: list[MaintenanceBill]
    ) -> list[dict[str, Any]]:
        """Where the money goes, from the most recent bill only.

        Summing several periods would mix a quarterly charge with a monthly one
        and produce a chart nobody can act on.
        """
        if not bills:
            return []
        rows = await self.tenant.execute(
            select(
                BillLineItem.label,
                func.sum(BillLineItem.amount),
            )
            .where(
                BillLineItem.bill_id == bills[0].id,
                BillLineItem.is_credit.is_(False),
            )
            .group_by(BillLineItem.label)
            .order_by(func.sum(BillLineItem.amount).desc())
        )
        return [{"label": label, "amount": Decimal(str(amount))} for label, amount in rows]

    async def _trend(
        self, flat_id: uuid.UUID, principal: Principal, utility: str
    ) -> dict[str, Any] | None:
        service = ReadingService(self.tenant, utility=utility)
        if not principal.has(service.read_permission):
            return None
        trend = await service.trend(flat_id, principal, limit=12)
        return trend if trend["points"] else None

    async def _count(self, model: Any, flat_ids: list[uuid.UUID]) -> int:
        return int(
            await self.tenant.scalar(
                select(func.count())
                .select_from(model)
                .where(model.flat_id.in_(flat_ids), model.is_active.is_(True))
            )
            or 0
        )

    async def _paid_this_year(self, flat_ids: list[uuid.UUID], today: date) -> Decimal:
        """Indian financial year: April to March."""
        fy_start = date(today.year if today.month >= 4 else today.year - 1, 4, 1)
        total = await self.tenant.scalar(
            select(func.coalesce(func.sum(Payment.amount), 0)).where(
                Payment.flat_id.in_(flat_ids),
                Payment.status == PaymentStatus.SUCCESS,
                func.coalesce(Payment.paid_at, Payment.created_at) >= fy_start,
            )
        )
        return Decimal(str(total or 0))


class SocietyUtilityDashboardService:
    """The admin-side counterpart: society-wide consumption and asset counts."""

    def __init__(self, tenant: AsyncSession) -> None:
        self.tenant = tenant

    async def build(self, months: int = 12) -> dict[str, Any]:
        water = ReadingService(self.tenant, utility="water")
        electricity = ReadingService(self.tenant, utility="electricity")

        parking = await self.tenant.execute(
            select(func.count(), func.count(ParkingSlot.flat_id)).where(
                ParkingSlot.is_active.is_(True)
            )
        )
        total_slots, allotted = parking.first() or (0, 0)

        vehicle_rows = await self.tenant.execute(
            select(Vehicle.vehicle_type, func.count())
            .where(Vehicle.is_active.is_(True))
            .group_by(Vehicle.vehicle_type)
        )

        return {
            "water": await water.society_trend(months),
            "electricity": await electricity.society_trend(months),
            "parking": {
                "total": int(total_slots),
                "allotted": int(allotted),
                "available": int(total_slots) - int(allotted),
            },
            "vehicles_by_type": {str(t): int(c) for t, c in vehicle_rows},
            "pets": int(
                await self.tenant.scalar(
                    select(func.count()).select_from(Pet).where(Pet.is_active.is_(True))
                )
                or 0
            ),
            "flats_missing_water": await self._missing(WaterReading),
            "flats_missing_electricity": await self._missing(ElectricityReading),
        }

    async def _missing(self, model: Any) -> int:
        """Active flats that have never had a reading — the gap an admin must
        close before a consumption-based bill can be generated."""
        recorded = select(model.flat_id).distinct().subquery()
        return int(
            await self.tenant.scalar(
                select(func.count())
                .select_from(Flat)
                .outerjoin(recorded, Flat.id == recorded.c.flat_id)
                .where(Flat.is_active.is_(True), recorded.c.flat_id.is_(None))
            )
            or 0
        )
