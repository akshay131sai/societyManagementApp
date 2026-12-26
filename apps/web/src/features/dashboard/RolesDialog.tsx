import { CheckSquare, Pencil, Plus, Shield, Trash2 } from "lucide-react";
import * as React from "react";

import { NFDialog } from "@/components/nestflow/data";
import {
  NFButton,
  NFField,
  NFInput,
  NFStatusBadge,
} from "@/components/nestflow/primitives";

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

export interface CustomRole {
  code: string;
  name: string;
  description: string;
  permissions: string[];
}

const STORAGE_KEY = "nf.society.custom_roles";

export function readCustomRoles(): CustomRole[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomRoles(roles: CustomRole[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(roles));
  } catch {
    /* ignore */
  }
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
  onClose,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  onChanged: (roles: CustomRole[]) => void;
}) {
  const [roles, setRoles] = React.useState<CustomRole[]>(() => readCustomRoles());
  const [editingCode, setEditingCode] = React.useState<string | null>(null);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [perms, setPerms] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setRoles(readCustomRoles());
    resetForm();
  }, [open]);

  function resetForm() {
    setEditingCode(null);
    setName("");
    setDescription("");
    setPerms([]);
    setError(null);
  }

  function startEdit(r: CustomRole) {
    setEditingCode(r.code);
    setName(r.name);
    setDescription(r.description);
    setPerms(r.permissions);
    setError(null);
  }

  function togglePerm(key: string) {
    setPerms((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key],
    );
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanedName = name.trim();
    if (!cleanedName) {
      setError("Enter a role name.");
      return;
    }
    const code = editingCode ?? toRoleCode(cleanedName);
    if (!code) {
      setError("Role name must contain letters or numbers.");
      return;
    }
    if (!editingCode && roles.some((r) => r.code === code)) {
      setError(`A role with code "${code}" already exists.`);
      return;
    }

    const updated: CustomRole = {
      code,
      name: cleanedName,
      description: description.trim(),
      permissions: perms,
    };

    const next = editingCode
      ? roles.map((r) => (r.code === editingCode ? updated : r))
      : [...roles, updated];

    setRoles(next);
    saveCustomRoles(next);
    onChanged(next);
    resetForm();
  }

  function handleDelete(code: string) {
    const next = roles.filter((r) => r.code !== code);
    setRoles(next);
    saveCustomRoles(next);
    onChanged(next);
    if (editingCode === code) resetForm();
  }

  const groups = Array.from(new Set(SCREEN_PERMISSIONS.map((p) => p.group)));

  return (
    <NFDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Roles & Screen Permissions"
      description="Create custom roles and choose which screens/modules members with that role can access. Roles configured here appear in the Add member dropdown."
      size="lg"
    >
      <div className="space-y-6">
        {/* Form */}
        <form onSubmit={handleSave} className="space-y-4 rounded-[var(--nf-radius)] border border-[var(--nf-border)] bg-[var(--nf-text)]/[0.03] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-2 text-sm font-medium text-[var(--nf-text)]">
              <Shield className="size-4 text-[var(--nf-primary)]" aria-hidden />
              {editingCode ? `Edit role: ${editingCode}` : "Create new role"}
            </h3>
            {editingCode && (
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
            <NFButton type="submit" size="sm">
              {editingCode ? <CheckSquare className="size-4" /> : <Plus className="size-4" />}
              {editingCode ? "Save role" : "Add role"}
            </NFButton>
          </div>
        </form>

        {/* Saved custom roles */}
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--nf-text-muted)]">
            Configured custom roles ({roles.length})
          </h3>
          {roles.length === 0 ? (
            <p className="rounded-[var(--nf-radius-sm)] border border-dashed border-[var(--nf-border)] py-6 text-center text-xs text-[var(--nf-text-muted)]">
              No custom roles yet. Create one above to make it available in the Add member dropdown.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--nf-border)] rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)]">
              {roles.map((r) => (
                <li
                  key={r.code}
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
                    >
                      <Pencil className="size-4" />
                    </NFButton>
                    <NFButton
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${r.name}`}
                      onClick={() => handleDelete(r.code)}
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
      </div>
    </NFDialog>
  );
}
