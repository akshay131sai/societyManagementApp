"""Billing endpoints: templates, versions, assignments, runs, bills, payments."""

from __future__ import annotations

import calendar
from datetime import date
from decimal import Decimal
import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from app.api.deps import TenantSession, require_permission
from app.auth.principal import Principal
from app.core.permissions import Permission
from app.engines.formula import catalogue, validator
from app.models.tenant import (
    BillBuilderV2Bill,
    BillBuilderV2Formula,
    BillBuilderV2Link,
    BillBuilderV2Variable,
    BillStatus,
    Block,
    Building,
    Flat,
    Floor,
    OccupancyStatus,
    PaymentStatus,
)
from app.schemas.billing import (
    AssignmentCreate,
    AssignmentRead,
    BillBuilderV2BillRead,
    BillBuilderV2Create,
    BillBuilderV2GenerateRequest,
    BillBuilderV2LinkCreate,
    BillBuilderV2LinkRead,
    BillBuilderV2Read,
    BillBuilderV2UpcomingRead,
    BillBuilderV2Update,
    BillBuilderV2VariableCreate,
    BillBuilderV2VariableRead,
    BillBuilderV2VariableUpdate,
    BillCalculation,
    BillDetail,
    BillingSummary,
    BillRead,
    BillVoidRequest,
    FieldSpecRead,
    FormulaValidateRequest,
    FormulaValidateResponse,
    PaymentCreate,
    PaymentRead,
    PeriodOption,
    PreviewRequest,
    RunCreate,
    RunRead,
    TemplateCreate,
    TemplateDetail,
    TemplateRead,
    TemplateUpdate,
    VersionCreate,
    VersionRead,
    VersionUpdate,
)
from app.schemas.common import Envelope, Page, PageParams, ok
from app.services.billing import (
    AssignmentService,
    BillingRunService,
    BillService,
    PaymentService,
    TemplateService,
    TemplateVersionService,
)

router = APIRouter(tags=["billing"])

PageDep = Annotated[PageParams, Depends()]


def _rid(request: Request) -> str | None:
    return getattr(request.state, "request_id", None)


# --------------------------------------------------------------------------- #
# The field catalogue — drives the Bill Builder palette
# --------------------------------------------------------------------------- #


@router.get(
    "/billing/fields",
    response_model=Envelope[list[FieldSpecRead]],
    summary="Fields a formula may reference",
    description="Generated from the engine's field registry, so the palette "
    "cannot offer a field the validator would reject.",
)
async def list_fields(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    return ok(catalogue())


@router.post(
    "/billing/validate",
    response_model=Envelope[FormulaValidateResponse],
    summary="Validate a formula without saving",
)
async def validate_formula(
    body: FormulaValidateRequest,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    errors = validator.validate(body.formula)
    return ok({"valid": not errors, "errors": [e.as_dict() for e in errors]})


@router.post(
    "/billing/preview",
    response_model=Envelope[dict],
    summary="Evaluate a formula against a real flat",
    description=(
        "Runs the same engine and the same context builder the real billing run "
        "uses, against one real flat, and persists nothing. This is what makes "
        "the Bill Builder preview trustworthy rather than an approximation."
    ),
)
async def preview_formula(
    body: PreviewRequest,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    result = await TemplateVersionService(tenant).preview(
        None, body.formula, body.parameters, body.flat_id, principal
    )
    return ok(result)


# --------------------------------------------------------------------------- #
# Templates
# --------------------------------------------------------------------------- #


@router.get(
    "/bill-templates", response_model=Envelope[list[TemplateRead]], summary="List templates"
)
async def list_templates(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
    include_inactive: Annotated[bool, Query()] = False,
) -> dict[str, Any]:
    return ok(await TemplateService(tenant).list(include_inactive=include_inactive))


@router.post(
    "/bill-templates",
    response_model=Envelope[TemplateDetail],
    status_code=201,
    summary="Create a template",
)
async def create_template(
    body: TemplateCreate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    template = await TemplateService(tenant).create(
        name=body.name,
        description=body.description,
        frequency=body.frequency,
        formula=body.formula,
        parameters=body.parameters,
        principal=principal,
        request_id=_rid(request),
    )
    return ok(template, message="Template created.")


@router.get(
    "/bill-templates/{template_id}",
    response_model=Envelope[TemplateDetail],
    summary="Template with its versions and assignments",
)
async def get_template(
    template_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    return ok(await TemplateService(tenant).get(template_id))


@router.patch(
    "/bill-templates/{template_id}",
    response_model=Envelope[TemplateDetail],
    summary="Rename or deactivate a template",
)
async def update_template(
    template_id: uuid.UUID,
    body: TemplateUpdate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    values = body.model_dump(exclude_unset=True)
    return ok(
        await TemplateService(tenant).update(
            template_id, values, principal, request_id=_rid(request)
        ),
        message="Template updated.",
    )


@router.delete(
    "/bill-templates/{template_id}", response_model=Envelope[dict], summary="Delete a template"
)
async def delete_template(
    template_id: uuid.UUID,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await TemplateService(tenant).delete(template_id, principal, request_id=_rid(request))
    return ok({"deleted": True}, message="Template deleted.")


# --------------------------------------------------------------------------- #
# Versions
# --------------------------------------------------------------------------- #


@router.post(
    "/bill-templates/{template_id}/versions",
    response_model=Envelope[VersionRead],
    status_code=201,
    summary="Add a version",
    description="Append-only. Existing versions are never modified, so bills "
    "generated from them stay reproducible forever.",
)
async def create_version(
    template_id: uuid.UUID,
    body: VersionCreate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    version = await TemplateVersionService(tenant).create(
        template_id,
        formula=body.formula,
        parameters=body.parameters,
        notes=body.notes,
        activate=body.activate,
        principal=principal,
        request_id=_rid(request),
    )
    return ok(version, message=f"Version {version['version_number']} created.")


@router.patch(
    "/bill-template-versions/{version_id}",
    response_model=Envelope[VersionRead],
    summary="Edit an unpublished version",
)
async def update_version(
    version_id: uuid.UUID,
    body: VersionUpdate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    return ok(
        await TemplateVersionService(tenant).update_draft(
            version_id,
            formula=body.formula,
            parameters=body.parameters,
            notes=body.notes,
            principal=principal,
            request_id=_rid(request),
        ),
        message="Version updated.",
    )


@router.post(
    "/bill-template-versions/{version_id}/activate",
    response_model=Envelope[VersionRead],
    summary="Make this the version future runs use",
)
async def activate_version(
    version_id: uuid.UUID,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    return ok(
        await TemplateVersionService(tenant).activate(
            version_id, principal, request_id=_rid(request)
        ),
        message="Version activated.",
    )


# --------------------------------------------------------------------------- #
# Assignments
# --------------------------------------------------------------------------- #


@router.get(
    "/bill-assignments", response_model=Envelope[list[AssignmentRead]], summary="List assignments"
)
async def list_assignments(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
    template_id: Annotated[uuid.UUID | None, Query()] = None,
) -> dict[str, Any]:
    return ok(await AssignmentService(tenant).list(template_id=template_id))


@router.post(
    "/bill-assignments",
    response_model=Envelope[AssignmentRead],
    status_code=201,
    summary="Assign a template to flats",
)
async def create_assignment(
    body: AssignmentCreate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    values = {
        "template_id": body.template_id,
        "scope": body.scope,
        "priority": body.priority,
        **body.targets(),
    }
    return ok(
        await AssignmentService(tenant).create(values, principal, request_id=_rid(request)),
        message="Assignment created.",
    )


@router.delete(
    "/bill-assignments/{assignment_id}",
    response_model=Envelope[dict],
    summary="Remove an assignment",
)
async def delete_assignment(
    assignment_id: uuid.UUID,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await AssignmentService(tenant).delete(assignment_id, principal, request_id=_rid(request))
    return ok({"deleted": True}, message="Assignment removed.")


@router.get(
    "/bill-assignments/explain/{flat_id}",
    response_model=Envelope[dict],
    summary="Why this flat bills under this template",
)
async def explain_assignment(
    flat_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    return ok(await AssignmentService(tenant).explain_for_flat(flat_id))


# --------------------------------------------------------------------------- #
# Runs
# --------------------------------------------------------------------------- #


@router.get("/billing/runs", response_model=Envelope[Page[RunRead]], summary="List billing runs")
async def list_runs(
    tenant: TenantSession,
    params: PageDep,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_READ_ALL))],
    template_id: Annotated[uuid.UUID | None, Query()] = None,
) -> dict[str, Any]:
    rows, total = await BillingRunService(tenant).list(
        page=params.page, limit=params.limit, template_id=template_id
    )
    return ok(Page.build(rows, page=params.page, limit=params.limit, total=total))


@router.get(
    "/billing/periods/{template_id}",
    response_model=Envelope[list[PeriodOption]],
    summary="Recent periods, and whether each is already billed",
)
async def list_periods(
    template_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_CREATE))],
) -> dict[str, Any]:
    return ok(await BillingRunService(tenant).periods_for(template_id))


@router.post(
    "/billing/runs",
    response_model=Envelope[RunRead],
    status_code=201,
    summary="Generate draft bills",
    description=(
        "Generates DRAFT bills for every applicable flat. **Nothing is "
        "published** — a human reviews and publishes. A flat whose calculation "
        "fails is recorded as FAILED and the rest of the run continues."
    ),
)
async def create_run(
    body: RunCreate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_CREATE))],
) -> dict[str, Any]:
    run = await BillingRunService(tenant).create(
        template_id=body.template_id,
        period_key=body.period_key,
        principal=principal,
        request_id=_rid(request),
    )
    return ok(
        run,
        message=f"{run['bills_generated']} draft bill(s) generated for {run['period_label']}.",
    )


@router.get("/billing/runs/{run_id}", response_model=Envelope[RunRead], summary="Run detail")
async def get_run(
    run_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_READ_ALL))],
) -> dict[str, Any]:
    return ok(await BillingRunService(tenant).get(run_id))


@router.post(
    "/billing/runs/{run_id}/publish",
    response_model=Envelope[RunRead],
    summary="Publish a run",
    description="Irreversible. Published bills become immutable — a wrong bill "
    "is corrected with a credit note, never an edit.",
)
async def publish_run(
    run_id: uuid.UUID,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_PUBLISH))],
) -> dict[str, Any]:
    run = await BillingRunService(tenant).publish(run_id, principal, request_id=_rid(request))
    return ok(run, message=f"{run['bills_generated']} bill(s) published.")


@router.delete(
    "/billing/runs/{run_id}", response_model=Envelope[dict], summary="Discard a draft run"
)
async def delete_run(
    run_id: uuid.UUID,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_CREATE))],
) -> dict[str, Any]:
    await BillingRunService(tenant).delete_draft(run_id, principal, request_id=_rid(request))
    return ok({"deleted": True}, message="Draft run discarded.")


# --------------------------------------------------------------------------- #
# Bills
# --------------------------------------------------------------------------- #


@router.get(
    "/billing/summary", response_model=Envelope[BillingSummary], summary="Collection summary"
)
async def billing_summary(
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_READ_ALL))],
) -> dict[str, Any]:
    return ok(await BillService(tenant).summary())


@router.get(
    "/billing/bills",
    response_model=Envelope[Page[BillRead]],
    summary="List bills",
    description="A resident sees only their own flats' bills.",
)
async def list_bills(
    tenant: TenantSession,
    params: PageDep,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_READ))],
    flat_id: Annotated[uuid.UUID | None, Query()] = None,
    run_id: Annotated[uuid.UUID | None, Query()] = None,
    period_key: Annotated[str | None, Query(max_length=20)] = None,
    status: Annotated[BillStatus | None, Query()] = None,
    payment_status: Annotated[PaymentStatus | None, Query()] = None,
) -> dict[str, Any]:
    rows, total = await BillService(tenant).list(
        principal,
        page=params.page,
        limit=params.limit,
        q=params.q,
        flat_id=flat_id,
        run_id=run_id,
        period_key=period_key,
        status=status,
        payment_status=payment_status,
    )
    return ok(Page.build(rows, page=params.page, limit=params.limit, total=total))


@router.get(
    "/billing/bills/{bill_id}", response_model=Envelope[BillDetail], summary="Bill with line items"
)
async def get_bill(
    bill_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_READ))],
) -> dict[str, Any]:
    return ok(await BillService(tenant).get(bill_id, principal))


@router.get(
    "/billing/bills/{bill_id}/calculation",
    response_model=Envelope[BillCalculation],
    summary="How was this calculated?",
    description=(
        "Served entirely from the stored snapshot — the formula, the inputs and "
        "the step-by-step trace as they were at generation time. Nothing is "
        "re-evaluated, so a bill from years ago explains itself unchanged."
    ),
)
async def bill_calculation(
    bill_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_READ))],
) -> dict[str, Any]:
    return ok(await BillService(tenant).calculation(bill_id, principal))


@router.post(
    "/billing/bills/{bill_id}/void", response_model=Envelope[BillRead], summary="Void a bill"
)
async def void_bill(
    bill_id: uuid.UUID,
    body: BillVoidRequest,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_UPDATE))],
) -> dict[str, Any]:
    return ok(
        await BillService(tenant).void(bill_id, body.reason, principal, request_id=_rid(request)),
        message="Bill voided.",
    )


# --------------------------------------------------------------------------- #
# Payments
# --------------------------------------------------------------------------- #


@router.get("/payments", response_model=Envelope[Page[PaymentRead]], summary="List payments")
async def list_payments(
    tenant: TenantSession,
    params: PageDep,
    principal: Annotated[Principal, Depends(require_permission(Permission.PAYMENT_READ))],
    flat_id: Annotated[uuid.UUID | None, Query()] = None,
    bill_id: Annotated[uuid.UUID | None, Query()] = None,
) -> dict[str, Any]:
    rows, total = await PaymentService(tenant).list(
        principal, page=params.page, limit=params.limit, flat_id=flat_id, bill_id=bill_id
    )
    return ok(Page.build(rows, page=params.page, limit=params.limit, total=total))


@router.post(
    "/payments",
    response_model=Envelope[PaymentRead],
    status_code=201,
    summary="Record a payment",
)
async def record_payment(
    body: PaymentCreate,
    request: Request,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.PAYMENT_RECORD))],
) -> dict[str, Any]:
    payment = await PaymentService(tenant).record(
        bill_id=body.bill_id,
        flat_id=body.flat_id,
        amount=body.amount,
        method=body.method,
        reference_number=body.reference_number,
        paid_at=body.paid_at,
        notes=body.notes,
        principal=principal,
        request_id=_rid(request),
    )
    return ok(payment, message="Payment recorded.")


# --------------------------------------------------------------------------- #
# Bill Builder V2 Formulas (separate table: bill_builder_v2_formulas)
# --------------------------------------------------------------------------- #


async def _ensure_v2_table(tenant: TenantSession) -> None:
    """Create bill_builder_v2_formulas in the tenant DB if it does not exist yet."""
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS bill_builder_v2_formulas (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                name VARCHAR(120) NOT NULL,
                description TEXT,
                selected_keys JSONB NOT NULL DEFAULT '[]'::jsonb,
                nodes JSONB NOT NULL DEFAULT '[]'::jsonb,
                edges JSONB NOT NULL DEFAULT '[]'::jsonb,
                return_preview JSONB,
                is_active BOOLEAN NOT NULL DEFAULT true,
                created_by UUID REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            ALTER TABLE bill_builder_v2_formulas
            ALTER COLUMN id SET DEFAULT gen_random_uuid()
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE UNIQUE INDEX IF NOT EXISTS ux_bill_builder_v2_formulas_name
            ON bill_builder_v2_formulas (lower(name))
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS bill_builder_v2_links (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                formula_id UUID NOT NULL REFERENCES bill_builder_v2_formulas(id) ON DELETE CASCADE,
                scope VARCHAR(20) NOT NULL DEFAULT 'ALL',
                building_id UUID REFERENCES buildings(id) ON DELETE CASCADE,
                block_id UUID REFERENCES blocks(id) ON DELETE CASCADE,
                flat_type VARCHAR(40),
                flat_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
                duration_type VARCHAR(20) NOT NULL DEFAULT 'MONTHLY',
                billing_day INTEGER,
                specific_date DATE,
                is_active BOOLEAN NOT NULL DEFAULT true,
                created_by UUID REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS bill_builder_v2_bills (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                bill_number VARCHAR(40) NOT NULL UNIQUE,
                formula_id UUID REFERENCES bill_builder_v2_formulas(id) ON DELETE SET NULL,
                formula_name VARCHAR(120) NOT NULL,
                link_id UUID REFERENCES bill_builder_v2_links(id) ON DELETE SET NULL,
                flat_id UUID NOT NULL REFERENCES flats(id) ON DELETE CASCADE,
                flat_number VARCHAR(40) NOT NULL,
                building_name VARCHAR(120),
                block_name VARCHAR(120),
                duration_type VARCHAR(20) NOT NULL,
                billing_day INTEGER,
                specific_date DATE,
                period_label VARCHAR(80) NOT NULL,
                due_date DATE,
                items JSONB NOT NULL DEFAULT '[]'::jsonb,
                input_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
                trace JSONB NOT NULL DEFAULT '[]'::jsonb,
                total NUMERIC(14, 2) NOT NULL DEFAULT 0,
                status VARCHAR(20) NOT NULL DEFAULT 'GENERATED',
                created_by UUID REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS bill_builder_v2_variables (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                key VARCHAR(80) NOT NULL,
                label VARCHAR(120),
                value TEXT NOT NULL,
                description TEXT,
                created_by UUID REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
    )
    await tenant.execute(
        text(
            """
            CREATE UNIQUE INDEX IF NOT EXISTS ux_bill_builder_v2_variables_key
            ON bill_builder_v2_variables (lower(key))
            """
        )
    )


def _is_unique_name_violation(exc: IntegrityError) -> bool:
    orig = getattr(exc, "orig", None)
    sqlstate = getattr(orig, "sqlstate", None) or getattr(orig, "pgcode", None)
    if sqlstate == "23505":
        return True
    return "ux_bill_builder_v2_formulas_name" in str(exc)


@router.get(
    "/bill-builder-v2/formulas",
    response_model=Envelope[list[BillBuilderV2Read]],
    summary="List saved Bill Builder V2 formulas",
)
async def list_v2_formulas(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    stmt = select(BillBuilderV2Formula).order_by(BillBuilderV2Formula.updated_at.desc())
    rows = (await tenant.execute(stmt)).scalars().all()
    return ok(rows)


@router.post(
    "/bill-builder-v2/formulas",
    response_model=Envelope[BillBuilderV2Read],
    status_code=201,
    summary="Save a new Bill Builder V2 formula",
)
async def create_v2_formula(
    body: BillBuilderV2Create,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    row = BillBuilderV2Formula(
        name=body.name,
        description=body.description,
        selected_keys=body.selected_keys,
        nodes=body.nodes,
        edges=body.edges,
        return_preview=body.return_preview,
        created_by=principal.tenant_user_id,
    )
    tenant.add(row)
    try:
        await tenant.flush()
        await tenant.refresh(row)
    except IntegrityError as exc:
        await tenant.rollback()
        if _is_unique_name_violation(exc):
            raise HTTPException(status_code=409, detail="A formula with this name already exists.")
        raise
    return ok(row, message="Formula saved.")


@router.get(
    "/bill-builder-v2/formulas/{formula_id}",
    response_model=Envelope[BillBuilderV2Read],
    summary="Get a saved Bill Builder V2 formula",
)
async def get_v2_formula(
    formula_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    row = await tenant.get(BillBuilderV2Formula, formula_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Formula not found.")
    return ok(row)


@router.patch(
    "/bill-builder-v2/formulas/{formula_id}",
    response_model=Envelope[BillBuilderV2Read],
    summary="Update a saved Bill Builder V2 formula",
)
async def update_v2_formula(
    formula_id: uuid.UUID,
    body: BillBuilderV2Update,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    row = await tenant.get(BillBuilderV2Formula, formula_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Formula not found.")
    for field in (
        "name",
        "description",
        "selected_keys",
        "nodes",
        "edges",
        "return_preview",
        "is_active",
    ):
        if field in body.model_fields_set:
            val = getattr(body, field)
            if field == "name" and val is None:
                continue
            if field in ("selected_keys", "nodes", "edges", "is_active") and val is None:
                continue
            setattr(row, field, val.strip() if field == "name" and isinstance(val, str) else val)
    try:
        await tenant.flush()
        await tenant.refresh(row)
    except IntegrityError as exc:
        await tenant.rollback()
        if _is_unique_name_violation(exc):
            raise HTTPException(status_code=409, detail="A formula with this name already exists.")
        raise
    return ok(row, message="Formula updated.")


@router.delete(
    "/bill-builder-v2/formulas/{formula_id}",
    response_model=Envelope[dict[str, str]],
    summary="Delete a saved Bill Builder V2 formula",
)
async def delete_v2_formula(
    formula_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    row = await tenant.get(BillBuilderV2Formula, formula_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Formula not found.")
    await tenant.delete(row)
    await tenant.flush()
    return ok({"deleted": str(formula_id)}, message="Formula deleted.")


# --------------------------------------------------------------------------- #
# Bill Builder V2 Formula Links & Bill Generation
# --------------------------------------------------------------------------- #


def _to_number(value: Any) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float, Decimal)):
        num = float(value)
        return num if num == num and num not in (float("inf"), float("-inf")) else None
    if isinstance(value, str):
        cleaned = value.strip().replace(",", "")
        if not cleaned:
            return None
        try:
            num = float(cleaned)
            return num if num == num and num not in (float("inf"), float("-inf")) else None
        except ValueError:
            return None
    return None


def _resolve_v2_value(raw: Any, scope: dict[str, Any]) -> Any:
    if not isinstance(raw, str):
        return raw
    s = raw.strip()
    if not s:
        return 0
    if s in scope:
        return scope[s]
    num = _to_number(s)
    if num is not None:
        return num
    if s.lower() == "true":
        return True
    if s.lower() == "false":
        return False
    return s


def _eval_v2_condition(expr: str, scope: dict[str, Any]) -> bool:
    parts = expr.strip()
    if not parts:
        return False
    for op in ("===", "!==", "==", "!=", ">=", "<=", ">", "<"):
        if op in parts:
            left_raw, right_raw = parts.split(op, 1)
            l_val = _resolve_v2_value(left_raw, scope)
            r_val = _resolve_v2_value(right_raw, scope)
            l_num = _to_number(l_val)
            r_num = _to_number(r_val)
            both_num = l_num is not None and r_num is not None
            if op == ">":
                return (l_num > r_num) if both_num else str(l_val) > str(r_val)
            if op == ">=":
                return (l_num >= r_num) if both_num else str(l_val) >= str(r_val)
            if op == "<":
                return (l_num < r_num) if both_num else str(l_val) < str(r_val)
            if op == "<=":
                return (l_num <= r_num) if both_num else str(l_val) <= str(r_val)
            if op in ("==", "==="):
                return (l_num == r_num) if both_num else str(l_val) == str(r_val)
            if op in ("!=", "!=="):
                return (l_num != r_num) if both_num else str(l_val) != str(r_val)
    val = _resolve_v2_value(parts, scope)
    return bool(val)


def _evaluate_v2_formula(
    nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
    inputs: dict[str, Any],
) -> tuple[list[dict[str, Any]], Decimal, list[str]]:
    scope: dict[str, Any] = dict(inputs)
    trace: list[str] = []
    node_map = {str(n.get("id")): n for n in nodes if n.get("id") is not None}
    start_node = next((n for n in nodes if (n.get("data") or {}).get("kind") == "start"), None)
    if not start_node:
        return [], Decimal("0"), ["No start node found."]

    executed: set[str] = set()
    deferred_returns: list[dict[str, Any]] = []
    end_seen = False

    def visit(node: dict[str, Any]) -> None:
        nonlocal end_seen
        nid = str(node.get("id"))
        if nid in executed:
            return
        data = node.get("data") or {}
        kind = data.get("kind")

        if kind == "return":
            if not any(str(r.get("id")) == nid for r in deferred_returns):
                deferred_returns.append(node)
            return
        if kind == "end":
            end_seen = True
            return

        executed.add(nid)

        if kind == "start":
            trace.append("Start")
            for edge in edges:
                if str(edge.get("source")) == nid:
                    nxt = node_map.get(str(edge.get("target")))
                    if nxt:
                        visit(nxt)
            return

        if kind == "operation":
            target = str(data.get("targetVar") or "result").strip()
            l_val = _to_number(_resolve_v2_value(data.get("leftOperand") or "0", scope)) or 0.0
            r_val = _to_number(_resolve_v2_value(data.get("rightOperand") or "0", scope)) or 0.0
            op = str(data.get("operator") or "+")
            if op == "+":
                res = l_val + r_val
            elif op == "-":
                res = l_val - r_val
            elif op == "*":
                res = l_val * r_val
            elif op == "/":
                res = 0.0 if r_val == 0 else l_val / r_val
            elif op == "%":
                res = (l_val * r_val) / 100.0
            else:
                res = 0.0
            rounded = round(res, 4)
            scope[target] = rounded
            trace.append(f"{target} = {l_val} {op} {r_val} -> {rounded}")
            for edge in edges:
                if str(edge.get("source")) == nid:
                    nxt = node_map.get(str(edge.get("target")))
                    if nxt:
                        visit(nxt)
            return

        if kind == "condition":
            cond = str(data.get("condition") or "")
            passed = _eval_v2_condition(cond, scope)
            trace.append(f"If ({cond or 'empty'}) -> {'TRUE' if passed else 'FALSE'}")
            handle_id = "true" if passed else "false"
            for edge in edges:
                if (
                    str(edge.get("source")) == nid
                    and str(edge.get("sourceHandle") or "") == handle_id
                ):
                    nxt = node_map.get(str(edge.get("target")))
                    if nxt:
                        visit(nxt)

    visit(start_node)

    items: list[dict[str, Any]] = []
    total_float = 0.0
    for ret_node in deferred_returns:
        data = ret_node.get("data") or {}
        for pair in data.get("returnPairs") or []:
            key = str(pair.get("key") or "").strip()
            if not key:
                continue
            label = str(pair.get("label") or "").strip() or key
            mode = str(pair.get("mode") or "calculated")
            raw_val = pair.get("value")
            if mode == "calculated":
                resolved = _resolve_v2_value(raw_val, scope)
            else:
                num = _to_number(raw_val)
                if num is not None:
                    resolved = int(num) if num.is_integer() else num
                elif isinstance(raw_val, str) and raw_val.strip().lower() in ("true", "false"):
                    resolved = raw_val.strip().lower() == "true"
                else:
                    resolved = raw_val
            numeric_val = _to_number(resolved)
            if numeric_val is not None:
                total_float += numeric_val
            items.append(
                {
                    "key": key,
                    "label": label,
                    "value": resolved,
                    "numeric_value": round(numeric_val, 2) if numeric_val is not None else None,
                }
            )
        trace.append(f"Return ({len(items)} field(s))")
        for edge in edges:
            if str(edge.get("source")) == str(ret_node.get("id")):
                nxt = node_map.get(str(edge.get("target")))
                if nxt and (nxt.get("data") or {}).get("kind") == "end":
                    end_seen = True

    if end_seen:
        trace.append("End")

    return items, Decimal(str(round(total_float, 2))), trace


async def _enrich_v2_link(tenant: TenantSession, link: BillBuilderV2Link) -> dict[str, Any]:
    building_name = None
    block_name = None
    flat_numbers: list[str] = []
    if link.building_id:
        b = await tenant.get(Building, link.building_id)
        building_name = b.name if b else None
    if link.block_id:
        blk = await tenant.get(Block, link.block_id)
        block_name = blk.name if blk else None
    if link.flat_ids:
        uuids: list[uuid.UUID] = []
        for fid in link.flat_ids:
            try:
                uuids.append(uuid.UUID(str(fid)))
            except ValueError:
                pass
        if uuids:
            res = await tenant.execute(select(Flat.flat_number).where(Flat.id.in_(uuids)))
            flat_numbers = [r[0] for r in res.all()]
    return {
        "id": link.id,
        "formula_id": link.formula_id,
        "scope": link.scope,
        "building_id": link.building_id,
        "block_id": link.block_id,
        "flat_type": link.flat_type,
        "flat_ids": list(link.flat_ids or []),
        "duration_type": link.duration_type,
        "billing_day": link.billing_day,
        "specific_date": link.specific_date,
        "is_active": link.is_active,
        "created_at": link.created_at,
        "updated_at": link.updated_at,
        "building_name": building_name,
        "block_name": block_name,
        "flat_numbers": flat_numbers,
    }


def _flat_to_v2_context(flat: Flat, floor_number: int | None) -> dict[str, Any]:
    area = float(flat.area_sqft) if flat.area_sqft is not None else 0.0
    carpet = float(flat.carpet_area_sqft) if flat.carpet_area_sqft is not None else 0.0
    base_maint = (
        float(flat.base_maintenance_override)
        if flat.base_maintenance_override is not None
        else 0.0
    )
    occ = flat.occupancy_status.value if flat.occupancy_status else "VACANT"
    return {
        "flat_area": area,
        "carpet_area": carpet,
        "floor_number": floor_number or 0,
        "flat_type": flat.flat_type or "",
        "occupancy_status": occ,
        "is_vacant": flat.occupancy_status == OccupancyStatus.VACANT,
        "is_rented": flat.occupancy_status == OccupancyStatus.RENTED,
        "base_maintenance": base_maint,
        "water_consumption": 0,
        "water_previous": 0,
        "water_current": 0,
        "electricity_units": 0,
        "electricity_amount": 0,
        "parking_slot_count": 0,
        "parking_charge_total": 0,
        "vehicle_count": 0,
        "two_wheeler_count": 0,
        "four_wheeler_count": 0,
        "pet_count": 0,
        "pet_fee_total": 0,
        "resident_count": 0,
        "outstanding_balance": 0,
        "days_overdue": 0,
    }


def _compute_next_run_date(link: BillBuilderV2Link, today: date | None = None) -> date | None:
    ref = today or date.today()
    if link.duration_type == "SPECIFIC_DAY":
        return link.specific_date
    day = max(1, min(int(link.billing_day or 1), 31))
    if link.duration_type == "MONTHLY":
        max_day = calendar.monthrange(ref.year, ref.month)[1]
        candidate = date(ref.year, ref.month, min(day, max_day))
        if candidate >= ref:
            return candidate
        year = ref.year + (1 if ref.month == 12 else 0)
        month = 1 if ref.month == 12 else ref.month + 1
        max_day_next = calendar.monthrange(year, month)[1]
        return date(year, month, min(day, max_day_next))
    if link.duration_type == "HALF_YEARLY":
        max_day = calendar.monthrange(ref.year, ref.month)[1]
        candidate = date(ref.year, ref.month, min(day, max_day))
        if candidate >= ref:
            return candidate
        total_months = (ref.year * 12 + (ref.month - 1)) + 6
        year, month_idx = divmod(total_months, 12)
        month = month_idx + 1
        max_day_next = calendar.monthrange(year, month)[1]
        return date(year, month, min(day, max_day_next))
    return None


@router.get(
    "/bill-builder-v2/upcoming",
    response_model=Envelope[list[BillBuilderV2UpcomingRead]],
    summary="List all upcoming scheduled bills for Bill Builder V2",
)
async def list_v2_upcoming_bills(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    today = date.today()
    links = (
        await tenant.execute(
            select(BillBuilderV2Link).where(BillBuilderV2Link.is_active.is_(True))
        )
    ).scalars().all()
    formulas = {
        f.id: f.name
        for f in (await tenant.execute(select(BillBuilderV2Formula))).scalars().all()
    }
    results: list[dict[str, Any]] = []
    for link in links:
        formula_name = formulas.get(link.formula_id)
        if not formula_name:
            continue
        enriched = await _enrich_v2_link(tenant, link)
        next_date = _compute_next_run_date(link, today)
        enriched["formula_name"] = formula_name
        enriched["next_run_date"] = next_date
        enriched["days_until"] = (next_date - today).days if next_date else None
        results.append(enriched)
    results.sort(key=lambda r: (r["next_run_date"] is None, r["next_run_date"] or date.max))
    return ok(results)


@router.get(
    "/bill-builder-v2/formulas/{formula_id}/links",
    response_model=Envelope[list[BillBuilderV2LinkRead]],
    summary="List flat/building links for a Bill Builder V2 formula",
)
async def list_v2_formula_links(
    formula_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    rows = (
        await tenant.execute(
            select(BillBuilderV2Link)
            .where(BillBuilderV2Link.formula_id == formula_id)
            .order_by(BillBuilderV2Link.created_at.desc())
        )
    ).scalars().all()
    enriched = [await _enrich_v2_link(tenant, r) for r in rows]
    return ok(enriched)


@router.post(
    "/bill-builder-v2/formulas/{formula_id}/links",
    response_model=Envelope[BillBuilderV2LinkRead],
    status_code=201,
    summary="Link a Bill Builder V2 formula to flats/building and schedule",
)
async def create_v2_formula_link(
    formula_id: uuid.UUID,
    body: BillBuilderV2LinkCreate,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    formula = await tenant.get(BillBuilderV2Formula, formula_id)
    if formula is None:
        raise HTTPException(status_code=404, detail="Formula not found.")

    if body.scope == "BUILDING" and not body.building_id:
        raise HTTPException(status_code=422, detail="Select a building.")
    if body.scope == "BLOCK" and not body.block_id:
        raise HTTPException(status_code=422, detail="Select a block.")
    if body.scope == "FLAT_TYPE" and not (body.flat_type or "").strip():
        raise HTTPException(status_code=422, detail="Select a flat type.")
    if body.scope == "FLAT" and not body.flat_ids:
        raise HTTPException(status_code=422, detail="Select at least one flat.")
    if body.duration_type in ("MONTHLY", "HALF_YEARLY") and body.billing_day is None:
        raise HTTPException(status_code=422, detail="Specify the billing day of the month (1-31).")
    if body.duration_type == "SPECIFIC_DAY" and body.specific_date is None:
        raise HTTPException(status_code=422, detail="Specify the exact billing date.")

    link = BillBuilderV2Link(
        formula_id=formula_id,
        scope=body.scope,
        building_id=body.building_id if body.scope in ("BUILDING", "BLOCK") else None,
        block_id=body.block_id if body.scope == "BLOCK" else None,
        flat_type=(body.flat_type or "").strip() if body.scope == "FLAT_TYPE" else None,
        flat_ids=[str(fid) for fid in body.flat_ids] if body.scope == "FLAT" else [],
        duration_type=body.duration_type,
        billing_day=body.billing_day if body.duration_type in ("MONTHLY", "HALF_YEARLY") else None,
        specific_date=body.specific_date if body.duration_type == "SPECIFIC_DAY" else None,
        created_by=principal.tenant_user_id,
    )
    tenant.add(link)
    await tenant.flush()
    await tenant.refresh(link)
    return ok(await _enrich_v2_link(tenant, link), message="Formula linked.")


@router.delete(
    "/bill-builder-v2/links/{link_id}",
    response_model=Envelope[dict[str, str]],
    summary="Delete a Bill Builder V2 formula link",
)
async def delete_v2_formula_link(
    link_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    link = await tenant.get(BillBuilderV2Link, link_id)
    if link is None:
        raise HTTPException(status_code=404, detail="Link not found.")
    await tenant.delete(link)
    await tenant.flush()
    return ok({"deleted": str(link_id)}, message="Link removed.")


@router.post(
    "/bill-builder-v2/links/{link_id}/generate-bills",
    response_model=Envelope[list[BillBuilderV2BillRead]],
    status_code=201,
    summary="Generate Bills V2 from a formula link",
)
async def generate_v2_bills_from_link(
    link_id: uuid.UUID,
    body: BillBuilderV2GenerateRequest,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    link = await tenant.get(BillBuilderV2Link, link_id)
    if link is None:
        raise HTTPException(status_code=404, detail="Link not found.")
    formula = await tenant.get(BillBuilderV2Formula, link.formula_id)
    if formula is None:
        raise HTTPException(status_code=404, detail="Formula not found.")

    stmt = select(Flat).where(Flat.is_active.is_(True))
    if link.scope == "BUILDING" and link.building_id:
        stmt = stmt.where(Flat.building_id == link.building_id)
    elif link.scope == "BLOCK" and link.block_id:
        stmt = stmt.where(Flat.block_id == link.block_id)
    elif link.scope == "FLAT_TYPE" and link.flat_type:
        stmt = stmt.where(func.lower(Flat.flat_type) == link.flat_type.lower())
    elif link.scope == "FLAT":
        uuids: list[uuid.UUID] = []
        for fid in link.flat_ids or []:
            try:
                uuids.append(uuid.UUID(str(fid)))
            except ValueError:
                pass
        if not uuids:
            raise HTTPException(status_code=422, detail="No valid flats linked.")
        stmt = stmt.where(Flat.id.in_(uuids))

    flats = (await tenant.execute(stmt.order_by(Flat.flat_number))).scalars().all()
    if not flats:
        raise HTTPException(status_code=404, detail="No matching active flats found.")

    today = date.today()
    if body.period_label:
        period_label = body.period_label.strip()
    elif link.duration_type == "MONTHLY":
        period_label = f"{today.strftime('%b %Y')} (Day {link.billing_day or 1})"
    elif link.duration_type == "HALF_YEARLY":
        period_label = f"Half-Yearly {today.strftime('%b %Y')} (Day {link.billing_day or 1})"
    else:
        period_label = (
            f"Specific Date {link.specific_date.isoformat()}"
            if link.specific_date
            else today.isoformat()
        )

    buildings = {
        b.id: b.name for b in (await tenant.execute(select(Building))).scalars().all()
    }
    blocks = {blk.id: blk.name for blk in (await tenant.execute(select(Block))).scalars().all()}
    floors = {
        fl.id: fl.number for fl in (await tenant.execute(select(Floor))).scalars().all()
    }
    custom_vars = (await tenant.execute(select(BillBuilderV2Variable))).scalars().all()
    custom_var_ctx: dict[str, Any] = {}
    for cv in custom_vars:
        num = _to_number(cv.value)
        if num is not None:
            custom_var_ctx[cv.key] = int(num) if num.is_integer() else num
        elif cv.value.strip().lower() in ("true", "false"):
            custom_var_ctx[cv.key] = cv.value.strip().lower() == "true"
        else:
            custom_var_ctx[cv.key] = cv.value

    created_bills: list[BillBuilderV2Bill] = []
    for flat in flats:
        ctx = _flat_to_v2_context(flat, floors.get(flat.floor_id))
        ctx.update(custom_var_ctx)
        items, total, trace = _evaluate_v2_formula(
            list(formula.nodes or []),
            list(formula.edges or []),
            ctx,
        )
        suffix = uuid.uuid4().hex[:6].upper()
        bill_no = f"BFV2-{today.strftime('%Y%m')}-{suffix}"
        bill = BillBuilderV2Bill(
            bill_number=bill_no,
            formula_id=formula.id,
            formula_name=formula.name,
            link_id=link.id,
            flat_id=flat.id,
            flat_number=flat.flat_number,
            building_name=buildings.get(flat.building_id),
            block_name=blocks.get(flat.block_id),
            duration_type=link.duration_type,
            billing_day=link.billing_day,
            specific_date=link.specific_date,
            period_label=period_label,
            due_date=body.due_date or link.specific_date,
            items=items,
            input_snapshot=ctx,
            trace=trace,
            total=total,
            status="GENERATED",
            created_by=principal.tenant_user_id,
        )
        tenant.add(bill)
        created_bills.append(bill)

    await tenant.flush()
    for bill in created_bills:
        await tenant.refresh(bill)
    return ok(
        created_bills,
        message=f"Generated {len(created_bills)} bill(s) for \"{formula.name}\".",
    )


@router.get(
    "/bill-builder-v2/bills",
    response_model=Envelope[list[BillBuilderV2BillRead]],
    summary="List all Bills V2 generated from Bill Builder V2 formulas",
)
async def list_v2_bills(
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_READ))],
    formula_id: Annotated[uuid.UUID | None, Query()] = None,
    flat_id: Annotated[uuid.UUID | None, Query()] = None,
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    stmt = select(BillBuilderV2Bill)
    if formula_id:
        stmt = stmt.where(BillBuilderV2Bill.formula_id == formula_id)
    if flat_id:
        stmt = stmt.where(BillBuilderV2Bill.flat_id == flat_id)
    rows = (
        await tenant.execute(stmt.order_by(BillBuilderV2Bill.created_at.desc()))
    ).scalars().all()
    return ok(rows)


@router.get(
    "/bill-builder-v2/bills/{bill_id}",
    response_model=Envelope[BillBuilderV2BillRead],
    summary="Get Bill V2 detail",
)
async def get_v2_bill(
    bill_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[Principal, Depends(require_permission(Permission.BILLING_READ))],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    row = await tenant.get(BillBuilderV2Bill, bill_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Bill not found.")
    return ok(row)


@router.delete(
    "/bill-builder-v2/bills/{bill_id}",
    response_model=Envelope[dict[str, str]],
    summary="Delete a Bill V2 record",
)
async def delete_v2_bill(
    bill_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    row = await tenant.get(BillBuilderV2Bill, bill_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Bill not found.")
    await tenant.delete(row)
    await tenant.flush()
    return ok({"deleted": str(bill_id)}, message="Bill deleted.")


# --------------------------------------------------------------------------- #
# Bill Builder V2 Custom Variables (separate table: bill_builder_v2_variables)
# --------------------------------------------------------------------------- #


@router.get(
    "/bill-builder-v2/variables",
    response_model=Envelope[list[BillBuilderV2VariableRead]],
    summary="List saved Bill Builder V2 custom key/value variables",
)
async def list_v2_variables(
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    rows = (
        await tenant.execute(
            select(BillBuilderV2Variable).order_by(BillBuilderV2Variable.key.asc())
        )
    ).scalars().all()
    return ok(rows)


@router.post(
    "/bill-builder-v2/variables",
    response_model=Envelope[BillBuilderV2VariableRead],
    status_code=201,
    summary="Create a reusable Bill Builder V2 custom key/value variable",
)
async def create_v2_variable(
    body: BillBuilderV2VariableCreate,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    row = BillBuilderV2Variable(
        key=body.key,
        label=(body.label or "").strip() or body.key,
        value=body.value.strip(),
        description=(body.description or "").strip() or None,
        created_by=principal.tenant_user_id,
    )
    tenant.add(row)
    try:
        await tenant.flush()
        await tenant.refresh(row)
    except IntegrityError as exc:
        await tenant.rollback()
        if _is_unique_name_violation(exc):
            raise HTTPException(
                status_code=409,
                detail=f'A custom value with key "{body.key}" already exists.',
            )
        raise
    return ok(row, message="Custom value saved.")


@router.patch(
    "/bill-builder-v2/variables/{var_id}",
    response_model=Envelope[BillBuilderV2VariableRead],
    summary="Update a Bill Builder V2 custom variable",
)
async def update_v2_variable(
    var_id: uuid.UUID,
    body: BillBuilderV2VariableUpdate,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    row = await tenant.get(BillBuilderV2Variable, var_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Custom value not found.")
    if "value" in body.model_fields_set and body.value is not None:
        row.value = body.value.strip()
    if "label" in body.model_fields_set:
        row.label = (body.label or "").strip() or row.key
    if "description" in body.model_fields_set:
        row.description = (body.description or "").strip() or None
    await tenant.flush()
    await tenant.refresh(row)
    return ok(row, message="Custom value updated.")


@router.delete(
    "/bill-builder-v2/variables/{var_id}",
    response_model=Envelope[dict[str, str]],
    summary="Delete a Bill Builder V2 custom variable",
)
async def delete_v2_variable(
    var_id: uuid.UUID,
    tenant: TenantSession,
    principal: Annotated[
        Principal, Depends(require_permission(Permission.BILLING_MANAGE_TEMPLATE))
    ],
) -> dict[str, Any]:
    await _ensure_v2_table(tenant)
    row = await tenant.get(BillBuilderV2Variable, var_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Custom value not found.")
    await tenant.delete(row)
    await tenant.flush()
    return ok({"deleted": str(var_id)}, message="Custom value deleted.")
