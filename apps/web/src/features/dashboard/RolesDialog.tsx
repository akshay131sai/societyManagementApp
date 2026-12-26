import { CheckSquare, Pencil, Plus, Shield, Trash2 } from "lucide-react";
import * as React from "react";

import { NFDialog } from "@/components/nestflow/data";
import {
  NFButton,
  NFField,
  NFInput,
  NFStatusBadge,
} from "@/components/nestflow/primitives";
import { ApiError, api } from "@/services/api";
import type { Role } from "@/types";

export interface ScreenPermission {
  key: string;
  label: string;
  group: string;
}

export const SCREEN_PERMISSIONS: ScreenPermission[] = [
  { key: "building.read", label: "Buildings / Structure", group: "Structure" },
  { key: "flat.read", label: "Flats", group: "Structure" },
  { key: "resident.read", label: "Residents", group: "Structure" },
  { key: "family.manage", label: "Family Members", group: "Structure" },
  { key: "billing.manage_template", label: "Bill Templates & Builder", group: "Billing" },
  { key: "billing.read", label: "Bills", group: "Billing" },
  { key: "payment.read", label: "Payments", group: "Billing" },
  { key: "water.read", label: "Water", group: "Utilities & Assets" },
  { key: "electricity.read", label: "Electricity", group: "Utilities & Assets" },
  { key: "parking.read", label: "Parking", group: "Utilities & Assets" },
  { key: "vehicle.read", label: "Vehicles", group: "Utilities & Assets" },
  { key: "pet.read", label: "Pets", group: "Utilities & Assets" },
  { key: "complaint.read", label: "Complaints", group: "Operations" },
  { key: "maintenance.read", label: "Maintenance", group: "Operations" },
  { key: "housekeeping.read", label: "Housekeeping", group: "Operations" },
  { key: "security.read", label: "Security", group: "Operations" },
  { key: "visitor.read", label: "Visitors", group: "Operations" },
  { key: "notice.read", label: "Notices", group: "Community" },
  { key: "amenity.read", label: "Amenities", group: "Community" },
  { key: "report.read", label: "Reports", group: "Administration" },
  { key: "user.read", label: "Users / Members", group: "Administration" },
  { key: "theme.update", label: "Appearance", group: "Administration" },
  { key: "society.settings.manage", label: "Society Settings", group: "Administration" },
];

interface LegacyCustomRole {
  code: string;
  name: string;
  description: string;
  permissions: string[];
}

const STORAGE_KEY = "nf.society.custom_roles";

function readLegacyCustomRoles(): LegacyCustomRole[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function clearLegacyCustomRoles() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * One-time migration for custom roles created when RolesDialog stored them only
 * in localStorage. Any role missing from the server is created via POST /roles.
 */
export async function syncLegacyCustomRoles(existingRoles: Role[]): Promise<Role[]> {
  const legacy = readLegacyCustomRoles();
  if (legacy.length === 0) return existingRoles;

  const existingCodes = new Set(existingRoles.map((r) => r.code));
  let createdAny = false;
  let allResolved = true;

  for (const lr of legacy) {
    if (!lr?.code || existingCodes.has(lr.code)) continue;
    try {
      await api.post<Role>("/roles", {
        code: lr.code,
        name: lr.name || lr.code,
        description: lr.description || null,
        permissions: Array.isArray(lr.permissions) ? lr.permissions : [],
      });
      createdAny = true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Already exists on the server.
      } else {
        allResolved = false;
      }
    }
  }

  if (allResolved) {
    clearLegacyCustomRoles();
  }
  if (!createdAny) return existingRoles;
  return api.get<Role[]>("/roles");
}

function toRoleCode(name: string): string {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

export default function RolesDialog({
  open,
  roles,
  onClose,
  onChanged,
}: {
  open: boolean;
  roles: Role[];
  onClose: () => void;
  onChanged: (roles: Role[]) => void;
}) {
  const [editingRole, setEditingRole] = React.useState<Role | null>(null);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [perms, setPerms] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const customRoles = React.useMemo(() => roles.filter((r) => !r.is_system), [roles]);
  const systemRoles = React.useMemo(() => roles.filter((r) => r.is_system), [roles]);

  React.useEffect(() => {
    if (!open) return;
    resetForm();
  }, [open]);

  function resetForm() {
    setEditingRole(null);
    setName("");
    setDescription("");
    setPerms([]);
    setError(null);
  }

  function startEdit(r: Role) {
    setEditingRole(r);
    setName(r.name);
    setDescription(r.description ?? "");
    setPerms(r.permissions);
    setError(null);
  }

  function togglePerm(key: string) {
    setPerms((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key],
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanedName = name.trim();
    if (!cleanedName) {
      setError("Enter a role name.");
      return;
    }

    setSaving(true);
    try {
      if (editingRole) {
        const updated = await api.put<Role>(`/roles/${editingRole.id}`, {
          name: cleanedName,
          description: description.trim() || null,
          permissions: perms,
        });
        onChanged(roles.map((r) => (r.id === updated.id ? updated : r)));
      } else {
        const code = toRoleCode(cleanedName);
        if (!code || code.length < 2) {
          setError("Role name must contain at least 2 letters or numbers.");
          return;
        }
        const created = await api.post<Role>("/roles", {
          code,
          name: cleanedName,
          description: description.trim() || null,
          permissions: perms,
        });
        onChanged([...roles, created].sort((a, b) => a.code.localeCompare(b.code)));
      }
      resetForm();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save this role.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(role: Role) {
    setError(null);
    setDeletingId(role.id);
    try {
      await api.delete(`/roles/${role.id}`);
      onChanged(roles.filter((r) => r.id !== role.id));
      if (editingRole?.id === role.id) resetForm();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete this role.");
    } finally {
      setDeletingId(null);
    }
  }

  const groups = Array.from(new Set(SCREEN_PERMISSIONS.map((p) => p.group)));

  return (
    <NFDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Roles & Screen Permissions"
      description="Create custom roles and choose which screens/modules members with that role can access. Roles configured here are saved to the society and appear in the Add member dropdown."
      size="lg"
    >
      <div className="space-y-6">
        {/* Form */}
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-[var(--nf-radius)] border border-[var(--nf-border)] bg-[var(--nf-text)]/[0.03] p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-2 text-sm font-medium text-[var(--nf-text)]">
              <Shield className="size-4 text-[var(--nf-primary)]" aria-hidden />
              {editingRole ? `Edit role: ${editingRole.code}` : "Create new role"}
            </h3>
            {editingRole && (
              <NFButton type="button" variant="ghost" size="sm" onClick={resetForm}>
                Cancel edit
              </NFButton>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] px-3 py-2 text-xs text-[var(--nf-danger)]"
            >
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <NFField label="Role name" required>
              <NFInput
                placeholder="e.g. Treasurer, Committee Member"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </NFField>
            <NFField label="Description">
              <NFInput
                placeholder="Short summary of this role"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </NFField>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--nf-text)]">
                Screen access permissions ({perms.length}/{SCREEN_PERMISSIONS.length})
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPerms(SCREEN_PERMISSIONS.map((p) => p.key))}
                  className="text-xs font-medium text-[var(--nf-primary)] hover:underline"
                >
                  Select all
                </button>
                <span className="text-xs text-[var(--nf-border-strong)]">|</span>
                <button
                  type="button"
                  onClick={() => setPerms([])}
                  className="text-xs font-medium text-[var(--nf-text-muted)] hover:underline"
                >
                  Clear all
                </button>
              </div>
            </div>

            <div className="max-h-56 space-y-3 overflow-y-auto rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] p-3 nf-scroll">
              {groups.map((group) => (
                <div key={group}>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--nf-text-muted)]">
                    {group}
                  </p>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {SCREEN_PERMISSIONS.filter((p) => p.group === group).map((p) => {
                      const checked = perms.includes(p.key);
                      return (
                        <label
                          key={p.key}
                          className="flex cursor-pointer items-center gap-2 rounded-[var(--nf-radius-sm)] px-2 py-1.5 text-xs text-[var(--nf-text)] transition-colors hover:bg-[var(--nf-primary-subtle)]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePerm(p.key)}
                            className="size-3.5 accent-[var(--nf-primary)]"
                          />
                          <span>{p.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <NFButton type="submit" size="sm" loading={saving}>
              {editingRole ? <CheckSquare className="size-4" /> : <Plus className="size-4" />}
              {editingRole ? "Save role" : "Add role"}
            </NFButton>
          </div>
        </form>

        {/* Saved custom roles */}
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--nf-text-muted)]">
            Configured custom roles ({customRoles.length})
          </h3>
          {customRoles.length === 0 ? (
            <p className="rounded-[var(--nf-radius-sm)] border border-dashed border-[var(--nf-border)] py-6 text-center text-xs text-[var(--nf-text-muted)]">
              No custom roles yet. Create one above to make it available in the Add member dropdown.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--nf-border)] rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)]">
              {customRoles.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium text-[var(--nf-text)]">
                        {r.name}
                      </p>
                      <NFStatusBadge status={`${r.permissions.length} screens`} tone="info" />
                    </div>
                    {r.description && (
                      <p className="truncate text-xs text-[var(--nf-text-muted)]">
                        {r.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <NFButton
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit ${r.name}`}
                      onClick={() => startEdit(r)}
                      disabled={deletingId === r.id}
                    >
                      <Pencil className="size-4" />
                    </NFButton>
                    <NFButton
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${r.name}`}
                      onClick={() => handleDelete(r)}
                      disabled={deletingId === r.id}
                      className="text-[var(--nf-danger)] hover:bg-[var(--nf-danger-subtle)]"
                    >
                      <Trash2 className="size-4" />
                    </NFButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Built-in system roles */}
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--nf-text-muted)]">
            Built-in system roles ({systemRoles.length})
          </h3>
          <ul className="divide-y divide-[var(--nf-border)] rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)]">
            {systemRoles.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--nf-text)]">{r.name}</p>
                  {r.description && (
                    <p className="truncate text-xs text-[var(--nf-text-muted)]">{r.description}</p>
                  )}
                </div>
                <NFStatusBadge status="System" tone="neutral" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </NFDialog>
  );
}
