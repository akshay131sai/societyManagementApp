/**
 * My Family — the flat admin's household roster.
 *
 * This screen belongs to the resident, not the society. It lists the people in
 * *their* flat and hands out app logins to them. Everything it reads is already
 * narrowed server-side by `principal.flat_ids`, so there is no flat filter here
 * and no way to page into a neighbour's household.
 *
 * Access is granted by email only. No password is set or collected anywhere —
 * the account is created with a placeholder identity that binds on first
 * sign-in.
 */

import {
  Camera,
  KeyRound,
  MessageSquareWarning,
  Pencil,
  ShieldOff,
  Syringe,
  Trash2,
  UserPlus,
  UsersRound,
} from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";

import { NFConfirmDialog, NFDialog } from "@/components/nestflow/data";
import {
  NFButton,
  NFCard,
  NFEmptyState,
  NFField,
  NFInput,
  NFPageHeader,
  NFSelect,
  NFStatusBadge,
} from "@/components/nestflow/primitives";
import { ApiError, api, type Page } from "@/services/api";
import { ComplaintDialog, RaiseDialog } from "@/features/operations/ComplaintsPage";
import { VaccinationsDialog } from "@/features/residents/VaccinationsDialog";
import { useAppSelector } from "@/store";
import {
  FAMILY_ACCESS_LEVELS,
  FAMILY_RELATIONSHIPS,
  type Complaint,
  type FamilyAccessLevel,
  type FamilyMember,
  type FamilyRelationship,
  type Resident,
} from "@/types";
import { formatDate, formatRelative } from "@/utils/format";
import { hasPermission } from "@/utils/permissions";

const ACCESS_TONE: Record<FamilyAccessLevel, "success" | "info" | "neutral" | "warning"> = {
  CO_ADMIN: "success",
  MEMBER: "info",
  CHILD: "warning",
  NONE: "neutral",
};

function accessLabel(level: FamilyAccessLevel): string {
  return FAMILY_ACCESS_LEVELS.find((l) => l.value === level)?.label ?? "No app access";
}

function relationshipLabel(value: FamilyRelationship): string {
  return FAMILY_RELATIONSHIPS.find((r) => r.value === value)?.label ?? value;
}

interface AddForm {
  full_name: string;
  relationship_to_resident: FamilyRelationship | "";
  date_of_birth: string;
  phone: string;
}

export default function FamilyPage() {
  const principal = useAppSelector((s) => s.auth.principal);
  const canManageComplaints = hasPermission(principal, "complaint.manage");
  const canRaiseComplaint = hasPermission(principal, "complaint.create");

  const [resident, setResident] = React.useState<Resident | null>(null);
  const [members, setMembers] = React.useState<FamilyMember[]>([]);
  const [complaints, setComplaints] = React.useState<Complaint[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [adding, setAdding] = React.useState(false);
  const [editing, setEditing] = React.useState<FamilyMember | null>(null);
  const [vaccinating, setVaccinating] = React.useState<FamilyMember | null>(null);
  const [granting, setGranting] = React.useState<FamilyMember | null>(null);
  const [revoking, setRevoking] = React.useState<FamilyMember | null>(null);
  const [removing, setRemoving] = React.useState<FamilyMember | null>(null);
  const [raisingComplaint, setRaisingComplaint] = React.useState(false);
  const [openComplaintId, setOpenComplaintId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      // Owner-scoped server-side: this is the caller's own flat, already.
      const page = await api.get<Page<Resident>>("/residents?limit=50");
      const primary = page.items.find((r) => r.is_primary) ?? page.items[0] ?? null;
      setResident(primary);
      setMembers(
        primary ? await api.get<FamilyMember[]>(`/residents/${primary.id}/family`) : [],
      );
      if (primary) {
        const cPage = await api
          .get<Page<Complaint>>("/complaints", { flat_id: primary.flat_id, limit: 20 })
          .catch(() => null);
        setComplaints(cPage?.items ?? []);
      } else {
        setComplaints([]);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load your household.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div>
        <NFPageHeader title="My Family" />
        <NFCard>
          <p className="px-6 py-10 text-center text-sm text-[var(--nf-text-muted)]">
            Loading your household…
          </p>
        </NFCard>
      </div>
    );
  }

  if (!resident) {
    return (
      <div>
        <NFPageHeader title="My Family" />
        <NFCard>
          <NFEmptyState
            icon={<UsersRound />}
            title="No flat is linked to your account"
            description="Your society admin needs to add you as a resident of a flat before you can manage a household."
          />
        </NFCard>
      </div>
    );
  }

  return (
    <div>
      <NFPageHeader
        title="My Family"
        description={`People living in flat ${resident.flat_number ?? ""}. Give them a login and they see this flat — and only this flat.`}
        actions={
          <div className="flex flex-wrap gap-2">
            {canRaiseComplaint && (
              <NFButton variant="secondary" onClick={() => setRaisingComplaint(true)}>
                <Camera /> Lodge Complaint
              </NFButton>
            )}
            <NFButton onClick={() => setAdding(true)}>
              <UserPlus /> Add family member
            </NFButton>
          </div>
        }
      />

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-[var(--nf-radius-sm)] bg-[var(--nf-danger-subtle)] px-3 py-2 text-[13px] text-[var(--nf-danger)]"
        >
          {error}
        </p>
      )}

      <NFCard>
        {members.length === 0 ? (
          <NFEmptyState
            icon={<UsersRound />}
            title="No family members yet"
            description="Add the people who live with you. You choose, per person, how much of the flat they can see."
            action={
              <NFButton onClick={() => setAdding(true)}>
                <UserPlus /> Add family member
              </NFButton>
            }
          />
        ) : (
          <ul className="divide-y divide-[var(--nf-border)]">
            {members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--nf-text)]">
                    {m.full_name}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--nf-text-muted)]">
                    {relationshipLabel(m.relationship_to_resident)}
                    {m.date_of_birth ? ` · born ${formatDate(m.date_of_birth)}` : ""}
                    {m.email ? ` · ${m.email}` : ""}
                  </p>
                  {m.is_infant && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <NFStatusBadge tone="info" status="Infant (<5 yrs)" />
                      {m.vaccination_summary && m.vaccination_summary.overdue > 0 ? (
                        <NFStatusBadge
                          tone="danger"
                          status={`${m.vaccination_summary.overdue} vaccination overdue`}
                        />
                      ) : m.vaccination_summary && m.vaccination_summary.due_soon > 0 ? (
                        <NFStatusBadge
                          tone="warning"
                          status={`${m.vaccination_summary.due_soon} due soon`}
                        />
                      ) : m.vaccination_summary && m.vaccination_summary.total > 0 ? (
                        <NFStatusBadge tone="success" status="Vaccinations up to date" />
                      ) : (
                        <NFStatusBadge tone="neutral" status="No vaccine records yet" />
                      )}
                    </div>
                  )}
                </div>

                <NFStatusBadge
                  tone={ACCESS_TONE[m.access_level]}
                  status={m.has_login ? accessLabel(m.access_level) : "No app access"}
                />

                <div className="flex items-center gap-1">
                  {(m.is_infant || (m.vaccination_summary?.total ?? 0) > 0) && (
                    <NFButton
                      variant="outline"
                      size="sm"
                      onClick={() => setVaccinating(m)}
                      aria-label={`Vaccinations for ${m.full_name}`}
                    >
                      <Syringe className="size-3.5" /> Vaccines
                    </NFButton>
                  )}
                  <NFButton
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Edit ${m.full_name}`}
                    onClick={() => setEditing(m)}
                  >
                    <Pencil />
                  </NFButton>
                  <NFButton
                    variant="ghost"
                    size="sm"
                    onClick={() => setGranting(m)}
                    aria-label={`${m.has_login ? "Change access for" : "Give app access to"} ${m.full_name}`}
                  >
                    <KeyRound /> {m.has_login ? "Change" : "Give access"}
                  </NFButton>
                  {m.has_login && (
                    <NFButton
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Revoke access for ${m.full_name}`}
                      onClick={() => setRevoking(m)}
                    >
                      <ShieldOff />
                    </NFButton>
                  )}
                  <NFButton
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${m.full_name}`}
                    onClick={() => setRemoving(m)}
                  >
                    <Trash2 />
                  </NFButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </NFCard>

      <NFCard className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--nf-border)] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--nf-text)]">
              Flat Complaints ({complaints.length})
            </h2>
            <p className="text-xs text-[var(--nf-text-muted)]">
              Complaints raised by your flat admin or family members — visible to Maintenance.
            </p>
          </div>
          {canRaiseComplaint && (
            <NFButton size="sm" onClick={() => setRaisingComplaint(true)}>
              <Camera /> Lodge Complaint
            </NFButton>
          )}
        </div>
        {complaints.length === 0 ? (
          <NFEmptyState
            icon={<MessageSquareWarning />}
            title="No complaints raised yet"
            description="Tap Lodge Complaint to snap a photo, describe the issue, and alert maintenance."
          />
        ) : (
          <ul className="divide-y divide-[var(--nf-border)]">
            {complaints.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setOpenComplaintId(c.id)}
                  className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-[var(--nf-background)]"
                >
                  {c.photo_url ? (
                    <img
                      src={c.photo_url}
                      alt={c.title}
                      className="size-12 shrink-0 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] object-cover"
                    />
                  ) : (
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-[var(--nf-radius-sm)] bg-[var(--nf-background)] text-[var(--nf-text-muted)]">
                      <MessageSquareWarning className="size-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[var(--nf-text)]">{c.title}</p>
                    <p className="truncate text-xs text-[var(--nf-text-muted)]">{c.description}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--nf-text-subtle)]">
                      {c.ticket_number}
                      {c.flat_number ? ` · Flat ${c.flat_number}` : ""}
                      {c.floor_name ? ` · ${c.floor_name}` : ""}
                      {` · ${formatRelative(c.created_at)}`}
                    </p>
                  </div>
                  <NFStatusBadge
                    tone={
                      c.status === "RESOLVED" || c.status === "CLOSED"
                        ? "success"
                        : c.is_overdue
                          ? "danger"
                          : "warning"
                    }
                    status={c.status.replace(/_/g, " ")}
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </NFCard>

      <RaiseDialog
        open={raisingComplaint}
        onOpenChange={setRaisingComplaint}
        onSaved={() => {
          setRaisingComplaint(false);
          void load();
        }}
      />
      {openComplaintId && (
        <ComplaintDialog
          complaintId={openComplaintId}
          canManage={canManageComplaints}
          onClose={() => setOpenComplaintId(null)}
          onChanged={() => void load()}
        />
      )}

      <MemberDialog
        open={adding || editing !== null}
        residentId={resident.id}
        member={editing}
        onClose={() => {
          setAdding(false);
          setEditing(null);
        }}
        onSaved={load}
      />
      <GrantAccessDialog
        member={granting}
        onClose={() => setGranting(null)}
        onSaved={load}
      />
      <VaccinationsDialog
        member={vaccinating}
        onClose={() => setVaccinating(null)}
        onChanged={load}
      />

      <NFConfirmDialog
        open={revoking !== null}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={`Revoke access for ${revoking?.full_name ?? ""}?`}
        description="They stay on your household list, but can no longer sign in. You can give access back at any time."
        confirmLabel="Revoke access"
        destructive
        onConfirm={async () => {
          if (revoking) {
            await api.delete(`/family-members/${revoking.id}/access`).catch(() => undefined);
            setRevoking(null);
            await load();
          }
        }}
      />

      <NFConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.full_name ?? ""}?`}
        description="They are taken off your household list. Any app access they had is revoked with them."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (removing) {
            await api.delete(`/family-members/${removing.id}`).catch(() => undefined);
            setRemoving(null);
            await load();
          }
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function MemberDialog({
  open,
  residentId,
  member,
  onClose,
  onSaved,
}: {
  open: boolean;
  residentId: string;
  member: FamilyMember | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const isEditing = member !== null;
  const [error, setError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddForm>({
    defaultValues: { full_name: "", relationship_to_resident: "", date_of_birth: "", phone: "" },
  });

  React.useEffect(() => {
    if (!open) return;
    reset({
      full_name: member?.full_name ?? "",
      relationship_to_resident: member?.relationship_to_resident ?? "",
      date_of_birth: member?.date_of_birth ?? "",
      phone: member?.phone ?? "",
    });
    setError(null);
  }, [open, member, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const payload = {
        full_name: values.full_name,
        relationship_to_resident: values.relationship_to_resident,
        date_of_birth: values.date_of_birth || null,
        phone: values.phone || null,
      };
      if (isEditing && member) {
        await api.patch(`/family-members/${member.id}`, payload);
      } else {
        await api.post("/family-members", {
          resident_id: residentId,
          ...payload,
        });
      }
      reset();
      onClose();
      await onSaved();
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : isEditing
            ? "Could not update this family member."
            : "Could not add this family member.",
      );
    }
  });

  return (
    <NFDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={isEditing ? "Edit family member" : "Add a family member"}
      description={
        isEditing
          ? "Update their details on your household roster."
          : "Record who lives with you. You can give them a login afterwards."
      }
      footer={
        <>
          <NFButton variant="secondary" onClick={onClose}>
            Cancel
          </NFButton>
          <NFButton onClick={onSubmit} loading={isSubmitting}>
            {isEditing ? "Save changes" : "Add"}
          </NFButton>
        </>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        {error && (
          <p
            role="alert"
            className="rounded-[var(--nf-radius-sm)] bg-[var(--nf-danger-subtle)] px-3 py-2 text-[13px] text-[var(--nf-danger)]"
          >
            {error}
          </p>
        )}

        <NFField label="Full name" htmlFor="fm-name" error={errors.full_name?.message} required>
          <NFInput
            id="fm-name"
            invalid={!!errors.full_name}
            {...register("full_name", {
              required: "Enter their name.",
              minLength: { value: 2, message: "Enter their name." },
            })}
          />
        </NFField>

        <NFField
          label="Relationship to you"
          htmlFor="fm-rel"
          error={errors.relationship_to_resident?.message}
          required
        >
          <NFSelect
            id="fm-rel"
            invalid={!!errors.relationship_to_resident}
            {...register("relationship_to_resident", { required: "Choose a relationship." })}
          >
            <option value="">Select…</option>
            {FAMILY_RELATIONSHIPS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </NFSelect>
        </NFField>

        <NFField label="Date of birth" htmlFor="fm-dob" hint="Optional.">
          <NFInput id="fm-dob" type="date" {...register("date_of_birth")} />
        </NFField>

        <NFField label="Phone" htmlFor="fm-phone" error={errors.phone?.message} hint="Optional.">
          <NFInput
            id="fm-phone"
            inputMode="numeric"
            invalid={!!errors.phone}
            {...register("phone", {
              pattern: { value: /^[6-9][0-9]{9}$/, message: "Enter a 10-digit mobile number." },
            })}
          />
        </NFField>
      </form>
    </NFDialog>
  );
}

/* -------------------------------------------------------------------------- */

function GrantAccessDialog({
  member,
  onClose,
  onSaved,
}: {
  member: FamilyMember | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [error, setError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string; access_level: FamilyAccessLevel | "" }>();

  React.useEffect(() => {
    setError(null);
    reset({
      email: member?.email ?? "",
      access_level: member?.access_level === "NONE" ? "" : (member?.access_level ?? ""),
    });
  }, [member, reset]);

  const chosen = watch("access_level");
  const hint = FAMILY_ACCESS_LEVELS.find((l) => l.value === chosen)?.hint;

  const onSubmit = handleSubmit(async (values) => {
    if (!member) return;
    setError(null);
    try {
      await api.post(`/family-members/${member.id}/access`, {
        access_level: values.access_level,
        email: values.email,
      });
      onClose();
      await onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not grant access.");
    }
  });

  return (
    <NFDialog
      open={member !== null}
      onOpenChange={(o) => !o && onClose()}
      title={member?.has_login ? `Change access for ${member.full_name}` : `Give ${member?.full_name ?? ""} app access`}
      description="They sign in with this email address and a password they set themselves."
      footer={
        <>
          <NFButton variant="secondary" onClick={onClose}>
            Cancel
          </NFButton>
          <NFButton onClick={onSubmit} loading={isSubmitting}>
            {member?.has_login ? "Save" : "Give access"}
          </NFButton>
        </>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        {error && (
          <p
            role="alert"
            className="rounded-[var(--nf-radius-sm)] bg-[var(--nf-danger-subtle)] px-3 py-2 text-[13px] text-[var(--nf-danger)]"
          >
            {error}
          </p>
        )}

        <NFField label="Email address" htmlFor="fa-email" error={errors.email?.message} required>
          <NFInput
            id="fa-email"
            type="email"
            autoComplete="off"
            invalid={!!errors.email}
            {...register("email", {
              required: "An email address is required to give app access.",
              pattern: { value: /^\S+@\S+\.\S+$/, message: "Enter a valid email address." },
            })}
          />
        </NFField>

        <NFField
          label="How much can they see?"
          htmlFor="fa-level"
          error={errors.access_level?.message}
          hint={hint}
          required
        >
          <NFSelect
            id="fa-level"
            invalid={!!errors.access_level}
            {...register("access_level", { required: "Choose an access level." })}
          >
            <option value="">Select…</option>
            {FAMILY_ACCESS_LEVELS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </NFSelect>
        </NFField>

        <p className="text-xs text-[var(--nf-text-subtle)]">
          Whatever you choose, they only ever see this flat.
        </p>
      </form>
    </NFDialog>
  );
}
