import { Pencil, Plus, Trash2, UserCog } from "lucide-react";
import * as React from "react";

import {
  NFConfirmDialog,
  NFDataTable,
  NFDialog,
  NFPagination,
  NFSearch,
  type Column,
} from "@/components/nestflow/data";
import {
  NFButton,
  NFCard,
  NFCardBody,
  NFCardHeader,
  NFEmptyState,
  NFField,
  NFInput,
  NFPageHeader,
  NFSelect,
  NFStatusBadge,
} from "@/components/nestflow/primitives";
import { ApiError, api, type Page } from "@/services/api";
import type { TenantUser } from "@/types";

const LIMIT = 20;

type MaintRole = "MAINTENANCE" | "MAINTENANCE_ADMIN";

function roleLabel(roles: string[]): string {
  if (roles.includes("MAINTENANCE_ADMIN")) return "Maintenance Admin";
  return "Maintenance Staff";
}

export default function MaintenanceStaffPage() {
  const [page, setPage] = React.useState(1);
  const [q, setQ] = React.useState("");
  const [includeInactive, setIncludeInactive] = React.useState(false);
  const [rows, setRows] = React.useState<Page<TenantUser> | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [reload, setReload] = React.useState(0);

  const [adding, setAdding] = React.useState(false);
  const [editing, setEditing] = React.useState<TenantUser | null>(null);
  const [deleting, setDeleting] = React.useState<TenantUser | null>(null);
  const [busyDelete, setBusyDelete] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api
      .get<Page<TenantUser>>(
        "/maintenance/staff",
        {
          page,
          limit: LIMIT,
          q: q || undefined,
          include_inactive: includeInactive || undefined,
        },
        controller.signal,
      )
      .then(setRows)
      .catch(() => undefined)
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [page, q, includeInactive, reload]);

  const columns: Column<TenantUser>[] = [
    {
      key: "name",
      header: "Staff Member",
      render: (u) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-[var(--nf-text)]">{u.full_name}</p>
          <p className="truncate text-xs text-[var(--nf-text-muted)]">{u.email}</p>
        </div>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      hideOnMobile: true,
      render: (u) => u.phone ?? "—",
    },
    {
      key: "role",
      header: "Role",
      render: (u) => (
        <NFStatusBadge
          status={roleLabel(u.roles)}
          tone={u.roles.includes("MAINTENANCE_ADMIN") ? "primary" : "info"}
        />
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => (
        <NFStatusBadge
          status={u.is_active ? "Active" : "Inactive"}
          tone={u.is_active ? "success" : "neutral"}
        />
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (u) => (
        <div className="flex justify-end gap-1">
          <NFButton
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit ${u.full_name}`}
            onClick={(e) => {
              e.stopPropagation();
              setEditing(u);
            }}
          >
            <Pencil />
          </NFButton>
          <NFButton
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete ${u.full_name}`}
            onClick={(e) => {
              e.stopPropagation();
              setDeleting(u);
            }}
          >
            <Trash2 />
          </NFButton>
        </div>
      ),
    },
  ];

  async function confirmDelete() {
    if (!deleting) return;
    setBusyDelete(true);
    setBanner(null);
    try {
      await api.delete(`/maintenance/staff/${deleting.id}`);
      setDeleting(null);
      setReload((n) => n + 1);
    } catch (e) {
      setBanner(e instanceof ApiError ? e.message : "Could not delete staff member.");
      setDeleting(null);
    } finally {
      setBusyDelete(false);
    }
  }

  return (
    <>
      <NFPageHeader
        title="Maintenance Staff"
        description="Manage maintenance admins and staff who can be assigned complaints and maintenance tasks."
        actions={
          <NFButton onClick={() => setAdding(true)}>
            <Plus /> Add staff member
          </NFButton>
        }
      />

      {banner && (
        <p
          role="alert"
          className="mb-4 rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] px-3 py-2 text-[13px] text-[var(--nf-danger)]"
        >
          {banner}
        </p>
      )}

      <NFCard>
        <NFCardHeader
          title="Staff Roster"
          action={
            <div className="flex flex-wrap items-center gap-3">
              <NFSearch
                value={q}
                onChange={(val) => {
                  setQ(val);
                  setPage(1);
                }}
                placeholder="Name or email"
              />
              <label className="flex items-center gap-2 text-xs text-[var(--nf-text-muted)]">
                <input
                  type="checkbox"
                  checked={includeInactive}
                  onChange={(e) => {
                    setIncludeInactive(e.target.checked);
                    setPage(1);
                  }}
                  className="accent-[var(--nf-primary)]"
                />
                Show inactive
              </label>
            </div>
          }
        />
        <NFCardBody className="px-0 pb-0">
          <NFDataTable
            caption="Maintenance staff"
            columns={columns}
            rows={rows?.items ?? []}
            rowKey={(u) => u.id}
            loading={loading}
            onRowClick={(u) => setEditing(u)}
            empty={
              <div className="px-5 pb-5">
                <NFEmptyState
                  icon={<UserCog />}
                  title="No maintenance staff yet"
                  description="Add maintenance staff members here so complaints and tasks can be assigned to them."
                  action={
                    <NFButton onClick={() => setAdding(true)}>
                      <Plus /> Add staff member
                    </NFButton>
                  }
                />
              </div>
            }
          />
          {rows && rows.total > 0 && (
            <div className="px-5 py-4">
              <NFPagination
                page={rows.page}
                pages={rows.pages}
                total={rows.total}
                limit={rows.limit}
                onPageChange={setPage}
              />
            </div>
          )}
        </NFCardBody>
      </NFCard>

      <StaffFormDialog
        open={adding || editing !== null}
        editing={editing}
        onClose={() => {
          setAdding(false);
          setEditing(null);
        }}
        onSaved={() => {
          setAdding(false);
          setEditing(null);
          setReload((n) => n + 1);
        }}
      />

      <NFConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Remove ${deleting?.full_name ?? "staff member"}?`}
        description="They will lose access to the society portal and no longer appear in assignment lists."
        confirmLabel="Delete"
        destructive
        loading={busyDelete}
        onConfirm={confirmDelete}
      />
    </>
  );
}

function StaffFormDialog({
  open,
  editing,
  onClose,
  onSaved,
}: {
  open: boolean;
  editing: TenantUser | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [roleCode, setRoleCode] = React.useState<MaintRole>("MAINTENANCE");
  const [isActive, setIsActive] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setFullName(editing.full_name);
      setEmail(editing.email);
      setPhone(editing.phone ?? "");
      setRoleCode(
        editing.roles.includes("MAINTENANCE_ADMIN") ? "MAINTENANCE_ADMIN" : "MAINTENANCE",
      );
      setIsActive(editing.is_active);
    } else {
      setFullName("");
      setEmail("");
      setPhone("");
      setRoleCode("MAINTENANCE");
      setIsActive(true);
    }
  }, [open, editing]);

  async function submit() {
    if (fullName.trim().length < 2) {
      setError("Enter the staff member's full name.");
      return;
    }
    if (!editing && !email.trim()) {
      setError("Enter an email address.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await api.patch(`/maintenance/staff/${editing.id}`, {
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          role_code: roleCode,
          is_active: isActive,
        });
      } else {
        await api.post("/maintenance/staff", {
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim() || null,
          role_code: roleCode,
        });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save staff member.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <NFDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={editing ? "Edit staff member" : "Add maintenance staff"}
      description={
        editing
          ? "Update contact details, maintenance role, or active status."
          : "Creates a login for maintenance tasks and complaint handling."
      }
      footer={
        <div className="flex justify-end gap-2">
          <NFButton variant="secondary" onClick={onClose}>
            Cancel
          </NFButton>
          <NFButton onClick={submit} loading={saving}>
            {editing ? "Save changes" : "Add staff"}
          </NFButton>
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <p
            role="alert"
            className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] px-3 py-2 text-[13px] text-[var(--nf-danger)]"
          >
            {error}
          </p>
        )}

        <NFField label="Full name" htmlFor="ms-name" required>
          <NFInput
            id="ms-name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Rajesh Kumar"
            autoFocus
          />
        </NFField>

        {!editing && (
          <NFField label="Email" htmlFor="ms-email" required>
            <NFInput
              id="ms-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rajesh.maint@society.in"
            />
          </NFField>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <NFField label="Mobile number" htmlFor="ms-phone" hint="Optional, 10 digits">
            <NFInput
              id="ms-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={10}
              placeholder="9876543210"
            />
          </NFField>

          <NFField label="Role" htmlFor="ms-role" required>
            <NFSelect
              id="ms-role"
              value={roleCode}
              onChange={(e) => setRoleCode(e.target.value as MaintRole)}
            >
              <option value="MAINTENANCE">Maintenance Staff</option>
              <option value="MAINTENANCE_ADMIN">Maintenance Admin</option>
            </NFSelect>
          </NFField>
        </div>

        {editing && (
          <label className="flex items-center gap-2 text-sm text-[var(--nf-text)]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-[var(--nf-primary)]"
            />
            Active (can sign in and be assigned work)
          </label>
        )}
      </div>
    </NFDialog>
  );
}
