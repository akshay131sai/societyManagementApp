import { KeyRound, Pencil, Plus, Shield, Trash2, Users } from "lucide-react";
import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import Select, { type StylesConfig } from "react-select";

import {
  NFConfirmDialog,
  NFDataTable,
  NFDialog,
  NFPagination,
  NFSearch,
  type Column,
} from "@/components/nestflow/data";
import {
  NFAvatar,
  NFButton,
  NFCard,
  NFEmptyState,
  NFField,
  NFInput,
  NFPageHeader,
  NFStatusBadge,
} from "@/components/nestflow/primitives";
import { ApiError, api, type Page } from "@/services/api";
import { useAppSelector } from "@/store";
import type { Role, TenantUser } from "@/types";
import { formatDate, formatPhone } from "@/utils/format";
import { hasPermission } from "@/utils/permissions";

import RolesDialog, { syncLegacyCustomRoles } from "./RolesDialog";

interface CreateForm {
  email: string;
  full_name: string;
  phone: string;
  role_code: string;
}

interface RoleOption {
  value: string;
  label: string;
}

const roleSelectStyles: StylesConfig<RoleOption, false> = {
  menuPortal: (base) => ({ ...base, zIndex: 9999 }),
  control: (base, state) => ({
    ...base,
    minHeight: "40px",
    borderRadius: "var(--nf-radius-sm)",
    borderColor: state.isFocused ? "var(--nf-primary)" : "var(--nf-border)",
    boxShadow: state.isFocused ? "0 0 0 1px var(--nf-primary)" : "none",
    backgroundColor: "var(--nf-surface)",
    fontSize: "0.875rem",
    "&:hover": { borderColor: "var(--nf-border-strong)" },
  }),
  option: (base, state) => ({
    ...base,
    fontSize: "0.875rem",
    backgroundColor: state.isSelected
      ? "var(--nf-primary)"
      : state.isFocused
        ? "var(--nf-primary-subtle)"
        : "var(--nf-surface)",
    color: state.isSelected ? "var(--nf-primary-foreground)" : "var(--nf-text)",
  }),
  menu: (base) => ({
    ...base,
    zIndex: 60,
    borderRadius: "var(--nf-radius-sm)",
    border: "1px solid var(--nf-border)",
    backgroundColor: "var(--nf-surface)",
    boxShadow: "var(--nf-shadow-md)",
  }),
  singleValue: (base) => ({ ...base, color: "var(--nf-text)" }),
  input: (base) => ({ ...base, color: "var(--nf-text)" }),
  placeholder: (base) => ({ ...base, color: "var(--nf-text-muted)" }),
};

export default function UsersPage() {
  const principal = useAppSelector((s) => s.auth.principal);
  const canCreate = hasPermission(principal, "user.create");
  const canUpdate = hasPermission(principal, "user.update");
  const canAssignRoles = hasPermission(principal, "role.assign");
  const canDelete = hasPermission(principal, "user.delete");

  const [data, setData] = React.useState<Page<TenantUser> | null>(null);
  const [roles, setRoles] = React.useState<Role[]>([]);
  const [rolesOpen, setRolesOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [q, setQ] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState("");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TenantUser | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editPhone, setEditPhone] = React.useState("");
  const [editRole, setEditRole] = React.useState("");
  const [editBusy, setEditBusy] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [resetTarget, setResetTarget] = React.useState<TenantUser | null>(null);
  const [newPassword, setNewPassword] = React.useState("");
  const [resetBusy, setResetBusy] = React.useState(false);
  const [resetError, setResetError] = React.useState<string | null>(null);
  const [resetResult, setResetResult] = React.useState<{
    message: string;
    setupUrl?: string | null;
  } | null>(null);
  const [deleting, setDeleting] = React.useState<TenantUser | null>(null);
  const [deleteBusy, setDeleteBusy] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [refreshKey, setRefreshKey] = React.useState(0);

  const [debouncedQ, setDebouncedQ] = React.useState("");
  React.useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  React.useEffect(() => {
    if (canAssignRoles || canCreate) {
      api
        .get<Role[]>("/roles")
        .then((fetched) => (canAssignRoles ? syncLegacyCustomRoles(fetched) : fetched))
        .then(setRoles)
        .catch(() => setRoles([]));
    }
  }, [canAssignRoles, canCreate]);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api
      .get<Page<TenantUser>>(
        "/users",
        { page, limit: 25, q: debouncedQ, role: roleFilter },
        controller.signal,
      )
      .then(setData)
      .catch((e) => {
        if ((e as Error).name !== "AbortError") setData(null);
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [page, debouncedQ, roleFilter, refreshKey]);

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateForm>({ defaultValues: { role_code: "" } });

  const onCreate = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await api.post("/users", {
        email: values.email,
        full_name: values.full_name,
        phone: values.phone || null,
        role_codes: [values.role_code],
      });
      setCreateOpen(false);
      reset();
      setRefreshKey((k) => k + 1);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not create this user.");
    }
  });

  const roleOptions = React.useMemo<RoleOption[]>(() => {
    const sorted = [...roles].sort((a, b) => {
      if (a.is_system !== b.is_system) return a.is_system ? 1 : -1;
      return a.name.localeCompare(b.name);
    });
    return sorted.map((r) => ({
      value: r.code,
      label: r.is_system ? r.name : `${r.name} (Custom)`,
    }));
  }, [roles]);

  const columns: Column<TenantUser>[] = [
    {
      key: "user",
      header: "Member",
      render: (u) => (
        <div className="flex min-w-0 items-center gap-3">
          <NFAvatar name={u.full_name} src={u.avatar_url} size={34} />
          <div className="min-w-0">
            <p className="truncate font-medium text-[var(--nf-text)]">{u.full_name}</p>
            <p className="truncate text-xs text-[var(--nf-text-muted)]">{u.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: "roles",
      header: "Roles",
      render: (u) => (
        <div className="flex flex-wrap gap-1">
          {u.roles.map((r) => (
            <span
              key={r}
              className="rounded-full bg-[var(--nf-primary-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--nf-primary)]"
            >
              {r.replace(/_/g, " ")}
            </span>
          ))}
        </div>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      hideOnMobile: true,
      render: (u) => (
        <span className="text-[var(--nf-text-muted)]">{formatPhone(u.phone)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => <NFStatusBadge status={u.is_active ? "ACTIVE" : "SUSPENDED"} />,
    },
    {
      key: "last_login",
      header: "Last sign-in",
      hideOnMobile: true,
      render: (u) => (
        <span className="text-[var(--nf-text-muted)]">
          {u.last_login_at ? formatDate(u.last_login_at) : "Never"}
        </span>
      ),
    },
    ...(canUpdate || canAssignRoles || canDelete
      ? [
          {
            key: "actions",
            header: "Actions",
            render: (u: TenantUser) => {
              const isSelf = u.email === principal?.email;
              return (
                <div className="flex items-center gap-1">
                  {(canUpdate || canAssignRoles) && (
                    <NFButton
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit ${u.full_name}`}
                      title={`Edit ${u.full_name}`}
                      onClick={() => openEdit(u)}
                    >
                      <Pencil className="size-4" />
                    </NFButton>
                  )}
                  {canUpdate && (
                    <NFButton
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Reset password for ${u.full_name}`}
                      title={`Reset password for ${u.full_name}`}
                      onClick={() => openResetPassword(u)}
                    >
                      <KeyRound className="size-4" />
                    </NFButton>
                  )}
                  {canDelete && (
                    <NFButton
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={isSelf}
                      aria-label={`Delete ${u.full_name}`}
                      title={
                        isSelf
                          ? "You cannot delete your own account"
                          : `Delete ${u.full_name}`
                      }
                      onClick={() => setDeleting(u)}
                      className="text-[var(--nf-danger)] hover:bg-[var(--nf-danger-subtle)] disabled:opacity-40"
                    >
                      <Trash2 className="size-4" />
                    </NFButton>
                  )}
                </div>
              );
            },
          },
        ]
      : []),
  ];

  function openEdit(u: TenantUser) {
    setEditing(u);
    setEditName(u.full_name);
    setEditPhone(u.phone ?? "");
    setEditRole(u.roles[0] ?? "");
    setEditError(null);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setEditBusy(true);
    setEditError(null);
    try {
      if (canUpdate) {
        await api.patch(`/users/${editing.id}`, {
          full_name: editName.trim(),
          phone: editPhone.trim() || null,
        });
      }
      if (canAssignRoles && editRole && editRole !== editing.roles[0]) {
        await api.put(`/users/${editing.id}/roles`, { role_codes: [editRole] });
      }
      setEditing(null);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : "Could not update this user.");
    } finally {
      setEditBusy(false);
    }
  }

  function openResetPassword(u: TenantUser) {
    setResetTarget(u);
    setNewPassword("");
    setResetError(null);
    setResetResult(null);
  }

  async function handleDirectReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    if (newPassword.length < 8) {
      setResetError("Password must be at least 8 characters.");
      return;
    }
    setResetBusy(true);
    setResetError(null);
    setResetResult(null);
    try {
      await api.post(`/users/${resetTarget.id}/reset-password`, {
        password: newPassword,
      });
      setNewPassword("");
      setResetResult({ message: `Password updated for ${resetTarget.email}.` });
    } catch (err) {
      setResetError(err instanceof ApiError ? err.message : "Could not reset password.");
    } finally {
      setResetBusy(false);
    }
  }

  async function handleSendResetEmail() {
    if (!resetTarget) return;
    setResetBusy(true);
    setResetError(null);
    setResetResult(null);
    try {
      const res = await api.post<{ email_sent: boolean; setup_url?: string | null }>(
        `/users/${resetTarget.id}/reset-password`,
        { send_email: true },
      );
      setResetResult({
        message: res.email_sent
          ? `Reset link sent to ${resetTarget.email}.`
          : "SMTP is not configured. Copy the reset link below and share it directly:",
        setupUrl: res.setup_url,
      });
    } catch (err) {
      setResetError(err instanceof ApiError ? err.message : "Could not send reset link.");
    } finally {
      setResetBusy(false);
    }
  }

  async function confirmDeleteUser() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.delete(`/users/${deleting.id}`);
      setDeleting(null);
      setRefreshKey((k) => k + 1);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not delete this user.");
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <>
      <NFPageHeader
        title="Users & roles"
        description="Everyone who can sign in to this society, and what they are allowed to do."
        actions={
          canCreate ? (
            <div className="flex flex-wrap items-center gap-2">
              <NFButton variant="secondary" onClick={() => setRolesOpen(true)}>
                <Shield className="size-4" /> Manage roles
              </NFButton>
              <NFButton onClick={() => setCreateOpen(true)}>
                <Plus /> Add member
              </NFButton>
            </div>
          ) : undefined
        }
      />

      <NFCard>
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--nf-border)] p-4">
          <NFSearch value={q} onChange={setQ} placeholder="Search by name or email…" />
          <div className="w-full sm:w-64">
            <Select<RoleOption, false>
              inputId="role_filter"
              aria-label="Filter by role"
              isSearchable
              isClearable
              placeholder="All roles — search…"
              options={roleOptions}
              value={roleOptions.find((o) => o.value === roleFilter) ?? null}
              onChange={(opt) => {
                setRoleFilter(opt?.value ?? "");
                setPage(1);
              }}
              menuPortalTarget={typeof document !== "undefined" ? document.body : null}
              styles={roleSelectStyles}
            />
          </div>
        </div>

        <NFDataTable
          caption="Society members and their roles"
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(u) => u.id}
          loading={loading}
          empty={
            <NFEmptyState
              icon={<Users />}
              title={q || roleFilter ? "No matching members" : "No members yet"}
              description={
                q || roleFilter
                  ? "Try a different search term or clear the role filter."
                  : "Add residents, staff and guards so they can sign in."
              }
              action={
                canCreate && !q && !roleFilter ? (
                  <NFButton onClick={() => setCreateOpen(true)}>
                    <Plus /> Add the first member
                  </NFButton>
                ) : undefined
              }
            />
          }
        />

        {data && (
          <NFPagination
            page={data.page}
            pages={data.pages}
            total={data.total}
            limit={data.limit}
            onPageChange={setPage}
          />
        )}
      </NFCard>

      <NFDialog
        open={createOpen}
        onOpenChange={(o) => {
          setCreateOpen(o);
          if (!o) {
            reset();
            setFormError(null);
          }
        }}
        title="Add a member"
        description="They can sign in with this email once their identity provider account exists."
        footer={
          <>
            <NFButton variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </NFButton>
            <NFButton onClick={onCreate} loading={isSubmitting}>
              Add member
            </NFButton>
          </>
        }
      >
        <form onSubmit={onCreate} className="space-y-4" noValidate>
          {formError && (
            <p
              role="alert"
              className="rounded-[var(--nf-radius-sm)] bg-[var(--nf-danger-subtle)] px-3 py-2 text-[13px] text-[var(--nf-danger)]"
            >
              {formError}
            </p>
          )}

          <NFField label="Full name" htmlFor="full_name" error={errors.full_name?.message} required>
            <NFInput
              id="full_name"
              placeholder="Sneha Kulkarni"
              invalid={!!errors.full_name}
              {...register("full_name", { required: "Enter their full name." })}
            />
          </NFField>

          <NFField label="Email address" htmlFor="email" error={errors.email?.message} required>
            <NFInput
              id="email"
              type="email"
              placeholder="resident@society.in"
              invalid={!!errors.email}
              {...register("email", {
                required: "Enter their email address.",
                pattern: { value: /^\S+@\S+\.\S+$/, message: "Not a valid email address." },
              })}
            />
          </NFField>

          <NFField label="Phone" htmlFor="phone" error={errors.phone?.message}>
            <NFInput
              id="phone"
              inputMode="tel"
              maxLength={10}
              placeholder="9822012345"
              invalid={!!errors.phone}
              {...register("phone", {
                pattern: { value: /^[6-9][0-9]{9}$/, message: "Ten digits, starting with 6–9." },
              })}
            />
          </NFField>

          <NFField label="Role" htmlFor="role_code" required>
            <Controller
              name="role_code"
              control={control}
              rules={{ required: true }}
              render={({ field }) => {
                const selected = roleOptions.find((o) => o.value === field.value) ?? null;
                return (
                  <Select<RoleOption, false>
                    inputId="role_code"
                    isSearchable
                    placeholder={
                      roleOptions.length === 0
                        ? "No saved roles yet — add one in Manage roles"
                        : "Select or search a role…"
                    }
                    options={roleOptions}
                    value={selected}
                    onChange={(opt) => field.onChange(opt?.value ?? "")}
                    menuPlacement="top"
                    maxMenuHeight={220}
                    styles={roleSelectStyles}
                  />
                );
              }}
            />
          </NFField>
        </form>
      </NFDialog>
      <RolesDialog
        open={rolesOpen}
        roles={roles}
        onClose={() => setRolesOpen(false)}
        onChanged={setRoles}
      />
      <NFDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title="Edit member"
        description={editing?.email}
        footer={
          <>
            <NFButton variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </NFButton>
            <NFButton type="submit" form="edit-user-form" loading={editBusy}>
              Save changes
            </NFButton>
          </>
        }
      >
        <form id="edit-user-form" onSubmit={saveEdit} className="space-y-4">
          {editError && (
            <div
              role="alert"
              className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] p-3 text-sm text-[var(--nf-text)]"
            >
              {editError}
            </div>
          )}

          {canUpdate && (
            <>
              <NFField label="Full name" htmlFor="edit_full_name" required>
                <NFInput
                  id="edit_full_name"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </NFField>
              <NFField label="Phone" htmlFor="edit_phone">
                <NFInput
                  id="edit_phone"
                  inputMode="tel"
                  maxLength={10}
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                />
              </NFField>
            </>
          )}

          {canAssignRoles && (
            <NFField label="Role" htmlFor="edit_role_code" required>
              <Select<RoleOption, false>
                inputId="edit_role_code"
                isSearchable
                placeholder="Select or search a role…"
                options={roleOptions}
                value={roleOptions.find((o) => o.value === editRole) ?? null}
                onChange={(opt) => setEditRole(opt?.value ?? "")}
                menuPlacement="top"
                maxMenuHeight={220}
                styles={roleSelectStyles}
              />
            </NFField>
          )}
        </form>
      </NFDialog>
      <NFDialog
        open={resetTarget !== null}
        onOpenChange={(o) => !o && setResetTarget(null)}
        title="Reset password"
        description={resetTarget ? `${resetTarget.full_name} · ${resetTarget.email}` : undefined}
        footer={
          <NFButton variant="secondary" onClick={() => setResetTarget(null)}>
            Close
          </NFButton>
        }
      >
        <div className="space-y-4">
          {resetError && (
            <div
              role="alert"
              className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] p-3 text-sm text-[var(--nf-danger)]"
            >
              {resetError}
            </div>
          )}

          {resetResult && (
            <div className="space-y-2 rounded-[var(--nf-radius-sm)] border border-[var(--nf-success)]/30 bg-[var(--nf-success-subtle)] p-3 text-sm text-[var(--nf-text)]">
              <p>{resetResult.message}</p>
              {resetResult.setupUrl && (
                <NFInput
                  readOnly
                  value={resetResult.setupUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="font-mono text-xs"
                />
              )}
            </div>
          )}

          <form onSubmit={handleDirectReset} className="space-y-3">
            <NFField
              label="Set a new password directly"
              htmlFor="admin_new_password"
              hint="Minimum 8 characters"
            >
              <NFInput
                id="admin_new_password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
              />
            </NFField>
            <div className="flex flex-wrap gap-2">
              <NFButton type="submit" size="sm" loading={resetBusy} disabled={!newPassword}>
                Save new password
              </NFButton>
              <NFButton
                type="button"
                variant="secondary"
                size="sm"
                loading={resetBusy}
                onClick={handleSendResetEmail}
              >
                Send reset link email
              </NFButton>
            </div>
          </form>
        </div>
      </NFDialog>
      <NFConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.full_name ?? "user"}?`}
        description="This permanently removes the user account and their login record from both the society and platform databases. This cannot be undone."
        confirmLabel="Delete permanently"
        destructive
        loading={deleteBusy}
        onConfirm={confirmDeleteUser}
      />
    </>
  );
}
