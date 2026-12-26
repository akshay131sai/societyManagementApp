import {
  Archive,
  ArrowLeft,
  Check,
  Database,
  ImagePlus,
  Lock,
  RefreshCw,
  Trash2,
  Unlock,
  Users,
} from "lucide-react";
import * as React from "react";
import { Link, useParams } from "react-router-dom";

import { NFConfirmDialog, NFStatCard } from "@/components/nestflow/data";
import {
  NFButton,
  NFCard,
  NFCardBody,
  NFCardHeader,
  NFField,
  NFInput,
  NFPageHeader,
  NFSkeleton,
  NFStatusBadge,
  NFTextarea,
} from "@/components/nestflow/primitives";
import { ApiError, api } from "@/services/api";
import type { SocietyDetail } from "@/types";
import { formatDate, formatNumber, formatPhone } from "@/utils/format";

type Action = "lock" | "unlock" | "archive" | "retry" | null;

export default function SocietyDetailPage() {
  const { societyId = "" } = useParams();
  const [society, setSociety] = React.useState<SocietyDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [action, setAction] = React.useState<Action>(null);
  const [busy, setBusy] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [brandName, setBrandName] = React.useState("");
  const [brandSaving, setBrandSaving] = React.useState(false);
  const [brandSaved, setBrandSaved] = React.useState(false);
  const [logoBusy, setLogoBusy] = React.useState(false);
  const logoInputRef = React.useRef<HTMLInputElement>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const detail = await api.get<SocietyDetail>(`/platform/societies/${societyId}`);
      setSociety(detail);
      setBrandName(detail.name);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load this society.");
    } finally {
      setLoading(false);
    }
  }, [societyId]);

  async function saveBrandName(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = brandName.trim();
    if (trimmed.length < 3) {
      setError("Apartment name must be at least 3 characters.");
      return;
    }
    setBrandSaving(true);
    setError(null);
    try {
      await api.patch(`/platform/societies/${societyId}`, { name: trimmed });
      setSociety((prev) => (prev ? { ...prev, name: trimmed } : prev));
      setBrandSaved(true);
      setTimeout(() => setBrandSaved(false), 2000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update apartment name.");
    } finally {
      setBrandSaving(false);
    }
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLogoBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await api.post<{ logo_url: string | null }>(
        `/platform/societies/${societyId}/logo`,
        form,
      );
      setSociety((prev) => (prev ? { ...prev, logo_url: res.logo_url } : prev));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not upload logo.");
    } finally {
      setLogoBusy(false);
    }
  }

  async function handleLogoRemove() {
    setLogoBusy(true);
    setError(null);
    try {
      await api.delete(`/platform/societies/${societyId}/logo`);
      setSociety((prev) => (prev ? { ...prev, logo_url: null } : prev));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove logo.");
    } finally {
      setLogoBusy(false);
    }
  }

  async function toggleUtilitySync(
    field: "water_auto_sync_enabled" | "electricity_auto_sync_enabled" | "gas_auto_sync_enabled",
    nextValue: boolean,
  ) {
    setError(null);
    try {
      await api.patch(`/platform/societies/${societyId}`, { [field]: nextValue });
      setSociety((prev) => (prev ? { ...prev, [field]: nextValue } : prev));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update utility sync setting.");
    }
  }

  React.useEffect(() => {
    void load();
  }, [load]);

  async function runAction() {
    if (!action) return;
    setBusy(true);
    setError(null);
    try {
      const base = `/platform/societies/${societyId}`;
      if (action === "lock") await api.post(`${base}/lock`, { reason });
      if (action === "unlock") await api.post(`${base}/unlock`);
      if (action === "archive") await api.post(`${base}/archive`);
      if (action === "retry") await api.post(`${base}/retry-provisioning`);
      setAction(null);
      setReason("");
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That action could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  if (loading && !society) {
    return (
      <div className="space-y-4">
        <NFSkeleton className="h-9 w-64" />
        <div className="grid gap-4 sm:grid-cols-3">
          <NFSkeleton className="h-28" />
          <NFSkeleton className="h-28" />
          <NFSkeleton className="h-28" />
        </div>
        <NFSkeleton className="h-64" />
      </div>
    );
  }

  if (!society) {
    return (
      <NFCard className="p-8 text-center">
        <p className="text-sm text-[var(--nf-text-muted)]">{error ?? "Society not found."}</p>
        <NFButton className="mt-5" variant="secondary" asChild>
          <Link to="/admin/societies">Back to societies</Link>
        </NFButton>
      </NFCard>
    );
  }

  const isLocked = society.status === "LOCKED" || society.status === "SUSPENDED";
  const needsRetry = society.status === "PROVISIONING_FAILED";

  return (
    <>
      <NFPageHeader
        title={society.name}
        description={`${society.city}, ${society.state} · ${society.slug}`}
        breadcrumb={
          <Link
            to="/admin/societies"
            className="inline-flex items-center gap-1.5 text-[13px] text-[var(--nf-text-muted)] hover:text-[var(--nf-primary)]"
          >
            <ArrowLeft className="size-3.5" aria-hidden /> Societies
          </Link>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <NFStatusBadge status={society.status} />
            {needsRetry && (
              <NFButton size="sm" onClick={() => setAction("retry")}>
                <RefreshCw /> Retry setup
              </NFButton>
            )}
            {isLocked ? (
              <NFButton size="sm" variant="secondary" onClick={() => setAction("unlock")}>
                <Unlock /> Unlock
              </NFButton>
            ) : (
              society.status === "ACTIVE" && (
                <NFButton size="sm" variant="secondary" onClick={() => setAction("lock")}>
                  <Lock /> Lock
                </NFButton>
              )
            )}
            {society.status !== "ARCHIVED" && (
              <NFButton size="sm" variant="ghost" onClick={() => setAction("archive")}>
                <Archive /> Archive
              </NFButton>
            )}
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-[var(--nf-radius)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] p-3.5 text-sm text-[var(--nf-text)]"
        >
          {error}
        </div>
      )}

      {society.locked_reason && isLocked && (
        <div className="mb-5 rounded-[var(--nf-radius)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] p-3.5">
          <p className="text-[13px] font-semibold text-[var(--nf-danger)]">Locked</p>
          <p className="mt-0.5 text-sm text-[var(--nf-text)]">{society.locked_reason}</p>
        </div>
      )}

      {society.registry?.provisioning_error && (
        <div className="mb-5 rounded-[var(--nf-radius)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] p-3.5">
          <p className="text-[13px] font-semibold text-[var(--nf-danger)]">
            Setup failed at “{society.registry.provisioning_step}”
          </p>
          <p className="mt-1 font-mono text-[12px] leading-relaxed text-[var(--nf-text-muted)]">
            {society.registry.provisioning_error}
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <NFStatCard label="Users" value={formatNumber(society.user_count)} icon={<Users />} />
        <NFStatCard label="Flats" value={formatNumber(society.total_flats)} icon={<Database />} tone="info" />
        <NFStatCard
          label="Subscription"
          value={society.subscription?.status ?? "None"}
          hint={
            society.subscription
              ? `${society.subscription.plan_name ?? "—"} · until ${formatDate(society.subscription.end_date)}`
              : undefined
          }
          icon={<RefreshCw />}
          tone={society.subscription?.status === "ACTIVE" ? "success" : "warning"}
        />
      </div>

      <NFCard className="mt-5">
        <NFCardHeader
          title="Apartment branding"
          description="Shown in the sidebar for everyone in this society. Logo files are stored locally under var/uploads and the URL is saved in theme_settings."
        />
        <NFCardBody className="grid gap-6 sm:grid-cols-2">
          <form onSubmit={saveBrandName} className="space-y-3">
            <NFField label="Apartment / society name" htmlFor="brand-name" required>
              <NFInput
                id="brand-name"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="e.g. Green Valley Residency"
              />
            </NFField>
            <NFButton type="submit" size="sm" loading={brandSaving}>
              {brandSaved ? (
                <>
                  <Check /> Saved
                </>
              ) : (
                "Save name"
              )}
            </NFButton>
          </form>

          <div className="space-y-3">
            <p className="text-sm font-medium text-[var(--nf-text)]">Logo</p>
            <div className="flex items-center gap-4">
              {society.logo_url ? (
                <img
                  src={society.logo_url}
                  alt={`${society.name} logo`}
                  className="size-14 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] object-cover"
                />
              ) : (
                <div className="flex size-14 items-center justify-center rounded-[var(--nf-radius-sm)] border border-dashed border-[var(--nf-border-strong)] text-xs text-[var(--nf-text-muted)]">
                  No logo
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
                <NFButton
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={logoBusy}
                  onClick={() => logoInputRef.current?.click()}
                >
                  <ImagePlus /> Upload logo
                </NFButton>
                {society.logo_url && (
                  <NFButton
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={logoBusy}
                    onClick={handleLogoRemove}
                    className="text-[var(--nf-danger)] hover:bg-[var(--nf-danger-subtle)]"
                  >
                    <Trash2 /> Remove
                  </NFButton>
                )}
              </div>
            </div>
            <p className="text-xs text-[var(--nf-text-muted)]">
              PNG, JPG, WEBP, or SVG up to 2 MB.
            </p>
          </div>
        </NFCardBody>
      </NFCard>

      <NFCard className="mt-5">
        <NFCardHeader
          title="Automatic utility meter sync"
          description="Allow this society's admin to connect smart-meter APIs or webhooks for each utility. Societies can still enter readings manually either way."
        />
        <NFCardBody className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ["water_auto_sync_enabled", "Water"],
              ["electricity_auto_sync_enabled", "Electricity"],
              ["gas_auto_sync_enabled", "Gas"],
            ] as const
          ).map(([field, label]) => {
            const checked = Boolean(society[field]);
            return (
              <label
                key={field}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] px-4 py-3 text-sm"
              >
                <span className="font-medium text-[var(--nf-text)]">{label}</span>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => toggleUtilitySync(field, e.target.checked)}
                  className="size-4 accent-[var(--nf-primary)]"
                />
              </label>
            );
          })}
        </NFCardBody>
      </NFCard>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <NFCard>
          <NFCardHeader title="Contact" />
          <NFCardBody>
            <DefinitionList
              rows={[
                ["Office email", society.contact_email],
                ["Office phone", formatPhone(society.contact_phone)],
                ["Address", society.address_line1 ?? "—"],
                ["PIN code", society.pincode],
                ["Registration", society.registration_number ?? "—"],
                ["Timezone", society.timezone],
                ["Created", formatDate(society.created_at)],
              ]}
            />
          </NFCardBody>
        </NFCard>

        <NFCard>
          <NFCardHeader
            title="Tenant database"
            description="This society's data lives in its own PostgreSQL database."
          />
          <NFCardBody>
            {society.registry ? (
              <DefinitionList
                mono
                rows={[
                  ["Database", society.registry.database_name],
                  ["Sequence", String(society.registry.sequence_number)],
                  ["State", society.registry.provisioning_state],
                  ["Schema revision", society.registry.alembic_revision ?? "—"],
                  ["Migrated", formatDate(society.registry.migrated_at)],
                ]}
              />
            ) : (
              <p className="text-sm text-[var(--nf-text-muted)]">
                No database has been registered for this society.
              </p>
            )}
          </NFCardBody>
        </NFCard>
      </div>

      {/* Confirmations */}
      <NFConfirmDialog
        open={action === "lock"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Lock this society?"
        description="Everyone in this society will lose access immediately. Their data is untouched."
        confirmLabel="Lock society"
        destructive
        loading={busy}
        onConfirm={runAction}
      >
        <NFField label="Reason" htmlFor="lock-reason" required>
          <NFTextarea
            id="lock-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Shown to the society's users when they try to sign in."
          />
        </NFField>
      </NFConfirmDialog>

      <NFConfirmDialog
        open={action === "unlock"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Unlock this society?"
        description="Access is restored immediately for every user in this society."
        confirmLabel="Unlock"
        loading={busy}
        onConfirm={runAction}
      />

      <NFConfirmDialog
        open={action === "archive"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Archive this society?"
        description="The society is hidden and all access is revoked. The tenant database is retained, so this is reversible by an operator."
        confirmLabel="Archive"
        destructive
        loading={busy}
        onConfirm={runAction}
      />

      <NFConfirmDialog
        open={action === "retry"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Retry provisioning?"
        description="Setup resumes from the first incomplete step. Anything already created is reused rather than duplicated."
        confirmLabel="Retry setup"
        loading={busy}
        onConfirm={runAction}
      />
    </>
  );
}

function DefinitionList({ rows, mono }: { rows: [string, string][]; mono?: boolean }) {
  return (
    <dl className="space-y-3 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-2">
          <dt className="text-[var(--nf-text-muted)]">{label}</dt>
          <dd
            className={
              mono
                ? "font-mono text-[13px] text-[var(--nf-text)]"
                : "text-right text-[var(--nf-text)]"
            }
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
