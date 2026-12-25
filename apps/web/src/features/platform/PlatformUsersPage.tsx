import * as Dialog from "@radix-ui/react-dialog";
import { Mail, Pencil, Power, ShieldCheck, Users } from "lucide-react";
import * as React from "react";

import { NFDataTable, NFPagination, NFSearch, type Column } from "@/components/nestflow/data";
import {
  NFAvatar,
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
import type { PlatformUser, Society } from "@/types";
import { formatDateTime, formatPhone, formatRelative } from "@/utils/format";

export default function PlatformUsersPage() {
  const [data, setData] = React.useState<Page<PlatformUser> | null>(null);
  const [societies, setSocieties] = React.useState<Society[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [page, setPage] = React.useState(1);
  const [q, setQ] = React.useState("");
  const [societyId, setSocietyId] = React.useState("");
  const [debouncedQ, setDebouncedQ] = React.useState("");
  const [reloadKey, setReloadKey] = React.useState(0);
  const [notice, setNotice] = React.useState<{
    tone: "success" | "danger";
    message: string;
  } | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [editingUser, setEditingUser] = React.useState<PlatformUser | null>(null);
  const [newEmail, setNewEmail] = React.useState("");
  const [savingEmail, setSavingEmail] = React.useState(false);

  React.useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  // The society filter needs names, and the list endpoint only returns ids.
  React.useEffect(() => {
    void api
      .get<Page<Society>>("/platform/societies", { page: 1, limit: 100 })
      .then((p) => setSocieties(p.items))
      .catch(() => setSocieties([]));
  }, []);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api
      .get<Page<PlatformUser>>(
        "/platform/users",
        { page, limit: 25, q: debouncedQ, society_id: societyId },
        controller.signal,
      )
      .then((p) => {
        setData(p);
        setError(null);
      })
      .catch((e) => {
        if ((e as Error).name === "AbortError") return;
        setError(e instanceof ApiError ? e.message : "Could not load platform users.");
        setData(null);
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [page, debouncedQ, societyId, reloadKey]);

  const handleResendEmail = async (u: PlatformUser) => {
    setBusyId(u.id);
    setNotice(null);
    try {
      await api.post(`/platform/users/${u.id}/resend-password-email`, {});
      setNotice({ tone: "success", message: `Password reset email sent to ${u.email}.` });
    } catch (e) {
      setNotice({
        tone: "danger",
        message: e instanceof ApiError ? e.message : "Could not send password reset email.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (u: PlatformUser) => {
    setBusyId(u.id);
    setNotice(null);
    try {
      await api.patch(`/platform/users/${u.id}`, { is_active: !u.is_active });
      setNotice({
        tone: "success",
        message: u.is_active ? `Account deactivated: ${u.email}` : `Account reactivated: ${u.email}`,
      });
      setReloadKey((k) => k + 1);
    } catch (e) {
      setNotice({
        tone: "danger",
        message: e instanceof ApiError ? e.message : "Could not update account status.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setNotice({ tone: "danger", message: "Enter a valid email address." });
      return;
    }
    setSavingEmail(true);
    setNotice(null);
    try {
      await api.patch(`/platform/users/${editingUser.id}`, { email: trimmed });
      setNotice({ tone: "success", message: `Email updated to ${trimmed}.` });
      setEditingUser(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setNotice({
        tone: "danger",
        message: err instanceof ApiError ? err.message : "Could not update email address.",
      });
    } finally {
      setSavingEmail(false);
    }
  };

  const societyName = React.useCallback(
    (id: string | null) => societies.find((s) => s.id === id)?.name ?? null,
    [societies],
  );

  const columns: Column<PlatformUser>[] = [
    {
      key: "user",
      header: "User",
      render: (u) => (
        <div className="flex min-w-0 items-center gap-3">
          <NFAvatar name={u.display_name} />
          <div className="min-w-0">
            <p className="truncate font-medium text-[var(--nf-text)]">{u.display_name}</p>
            <p className="truncate text-xs text-[var(--nf-text-muted)]">{u.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: "scope",
      header: "Scope",
      render: (u) =>
        u.is_super_admin ? (
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--nf-primary)]">
            <ShieldCheck className="size-4" aria-hidden /> Super admin
          </span>
        ) : (
          <span className="text-[13px] text-[var(--nf-text-muted)]">
            {societyName(u.society_id) ?? "Society member"}
          </span>
        ),
    },
    {
      key: "phone",
      header: "Phone",
      hideOnMobile: true,
      render: (u) => (
        <span className="text-[var(--nf-text-muted)] tabular-nums">
          {u.phone ? formatPhone(u.phone) : "—"}
        </span>
      ),
    },
    {
      key: "last_login",
      header: "Last sign-in",
      hideOnMobile: true,
      render: (u) => (
        <span className="text-[var(--nf-text-muted)]" title={formatDateTime(u.last_login_at)}>
          {u.last_login_at ? formatRelative(u.last_login_at) : "Never"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => <NFStatusBadge status={u.is_active ? "ACTIVE" : "SUSPENDED"} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (u) => (
        <div className="flex items-center justify-end gap-1">
          <NFButton
            variant="ghost"
            size="icon-sm"
            title="Resend password setup/reset email"
            aria-label={`Resend password email to ${u.email}`}
            disabled={busyId === u.id}
            onClick={() => void handleResendEmail(u)}
          >
            <Mail className="size-4" />
          </NFButton>
          <NFButton
            variant="ghost"
            size="icon-sm"
            title="Change email address"
            aria-label={`Change email for ${u.email}`}
            disabled={busyId === u.id}
            onClick={() => {
              setEditingUser(u);
              setNewEmail(u.email);
            }}
          >
            <Pencil className="size-4" />
          </NFButton>
          <NFButton
            variant="ghost"
            size="icon-sm"
            title={u.is_active ? "Deactivate account" : "Reactivate account"}
            aria-label={u.is_active ? `Deactivate ${u.email}` : `Reactivate ${u.email}`}
            disabled={busyId === u.id}
            onClick={() => void handleToggleActive(u)}
            className={u.is_active ? "text-[var(--nf-danger)] hover:bg-[var(--nf-danger-subtle)]" : "text-[var(--nf-success)] hover:bg-[var(--nf-success-subtle)]"}
          >
            <Power className="size-4" />
          </NFButton>
        </div>
      ),
    },
  ];

  return (
    <>
      <NFPageHeader
        title="Platform Users"
        description="Every account that can sign in — super admins and each society's members. Society roles are managed inside the society itself."
      />

      {notice && (
        <div
          role="status"
          className={
            notice.tone === "success"
              ? "mb-4 rounded-[var(--nf-radius-sm)] border border-[var(--nf-success)]/25 bg-[var(--nf-success-subtle)] px-4 py-3 text-sm text-[var(--nf-success)]"
              : "mb-4 rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/25 bg-[var(--nf-danger-subtle)] px-4 py-3 text-sm text-[var(--nf-danger)]"
          }
        >
          {notice.message}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/25 bg-[var(--nf-danger-subtle)] px-4 py-3 text-sm text-[var(--nf-danger)]"
        >
          {error}
        </div>
      )}

      <NFCard>
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--nf-border)] p-4">
          <NFSearch value={q} onChange={setQ} placeholder="Search by name or email…" />
          <NFSelect
            value={societyId}
            onChange={(e) => {
              setSocietyId(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by society"
            className="sm:w-56"
          >
            <option value="">All societies</option>
            {societies.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </NFSelect>
        </div>

        <NFDataTable
          caption="Platform user accounts"
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(u) => u.id}
          loading={loading}
          empty={
            <NFEmptyState
              icon={<Users />}
              title={q || societyId ? "No matching users" : "No users yet"}
              description={
                q || societyId
                  ? "Try a different search term or clear the society filter."
                  : "Accounts appear here once a society is provisioned with its first administrator."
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

      <Dialog.Root open={!!editingUser} onOpenChange={(o) => !o && setEditingUser(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--nf-radius)] border border-[var(--nf-border)] bg-[var(--nf-surface)] p-6 nf-shadow-lg">
            <Dialog.Title className="text-base font-medium text-[var(--nf-text)]">
              Change email address
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-[var(--nf-text-muted)]">
              Update the registered email for {editingUser?.display_name}.
            </Dialog.Description>
            <form onSubmit={handleSaveEmail} className="mt-4 space-y-4">
              <NFField label="New email address" required>
                <NFInput
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  required
                />
              </NFField>
              <div className="flex justify-end gap-2">
                <NFButton type="button" variant="ghost" onClick={() => setEditingUser(null)}>
                  Cancel
                </NFButton>
                <NFButton type="submit" loading={savingEmail}>
                  Save email
                </NFButton>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
