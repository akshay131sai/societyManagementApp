import {
  Check,
  Droplets,
  Flame,
  KeyRound,
  Plug,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Zap,
} from "lucide-react";
import * as React from "react";

import {
  NFButton,
  NFCard,
  NFCardBody,
  NFCardHeader,
  NFField,
  NFInput,
  NFPageHeader,
  NFSelect,
  NFSkeleton,
  NFStatusBadge,
  NFTextarea,
} from "@/components/nestflow/primitives";
import { ApiError, api, type Page } from "@/services/api";
import type { Flat } from "@/types";
import { cn } from "@/utils/cn";
import { formatDateTime } from "@/utils/format";

type UtilityType = "WATER" | "ELECTRICITY" | "GAS";
type SyncMode = "MANUAL" | "AUTO" | "HYBRID";
type AdapterType = "GENERIC_REST" | "WEBHOOK";
type AuthType = "NONE" | "BEARER" | "API_KEY" | "BASIC";
type SyncFreq = "HOURLY" | "DAILY" | "MONTHLY";

interface IntegrationConfig {
  utility_type: UtilityType;
  mode: SyncMode;
  adapter: AdapterType;
  endpoint_url: string | null;
  auth_type: AuthType;
  auth_header: string;
  has_auth_secret: boolean;
  auth_secret_masked: string | null;
  has_webhook_secret: boolean;
  webhook_secret_masked: string | null;
  webhook_path: string;
  field_mapping: Record<string, string>;
  sync_frequency: SyncFreq;
  is_enabled: boolean;
  last_synced_at: string | null;
  last_sync_status: string | null;
  allowed_by_platform: boolean;
}

interface MeterMapping {
  id: string;
  flat_id: string;
  flat_number: string | null;
  utility_type: UtilityType;
  meter_number: string;
  label: string | null;
  unit: string | null;
  is_active: boolean;
}

interface SyncLog {
  id: string;
  utility_type: UtilityType;
  trigger: string;
  status: string;
  records_received: number;
  records_saved: number;
  records_skipped: number;
  records_failed: number;
  error_details: { meter_number?: string; error?: string }[] | null;
  started_at: string | null;
  finished_at: string | null;
}

const TABS: { type: UtilityType; label: string; unit: string; icon: React.ReactNode }[] = [
  { type: "WATER", label: "Water", unit: "KL", icon: <Droplets className="size-4" /> },
  { type: "ELECTRICITY", label: "Electricity", unit: "kWh", icon: <Zap className="size-4" /> },
  { type: "GAS", label: "Gas", unit: "SCM", icon: <Flame className="size-4" /> },
];

export default function UtilityIntegrationsPage() {
  const [active, setActive] = React.useState<UtilityType>("WATER");
  const [configs, setConfigs] = React.useState<IntegrationConfig[]>([]);
  const [meters, setMeters] = React.useState<MeterMapping[]>([]);
  const [logs, setLogs] = React.useState<SyncLog[]>([]);
  const [flats, setFlats] = React.useState<Flat[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  // Editable form state for active tab
  const [mode, setMode] = React.useState<SyncMode>("MANUAL");
  const [adapter, setAdapter] = React.useState<AdapterType>("GENERIC_REST");
  const [endpointUrl, setEndpointUrl] = React.useState("");
  const [authType, setAuthType] = React.useState<AuthType>("NONE");
  const [authHeader, setAuthHeader] = React.useState("Authorization");
  const [authSecret, setAuthSecret] = React.useState("");
  const [mappingText, setMappingText] = React.useState("{}");
  const [syncFrequency, setSyncFrequency] = React.useState<SyncFreq>("DAILY");
  const [isEnabled, setIsEnabled] = React.useState(false);

  const [freshWebhookSecret, setFreshWebhookSecret] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);

  // Meter mapping form
  const [meterFlatId, setMeterFlatId] = React.useState("");
  const [meterNumber, setMeterNumber] = React.useState("");
  const [meterLabel, setMeterLabel] = React.useState("");
  const [meterBusy, setMeterBusy] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [cfgs, mtrs, lgs, flatPage] = await Promise.all([
        api.get<IntegrationConfig[]>("/utility-integrations/configs"),
        api.get<MeterMapping[]>("/utility-integrations/meters"),
        api.get<SyncLog[]>("/utility-integrations/logs", { limit: 30 }),
        api.get<Page<Flat>>("/flats", { limit: 100 }),
      ]);
      setConfigs(cfgs);
      setMeters(mtrs);
      setLogs(lgs);
      setFlats(flatPage.items);
      setMeterFlatId((cur) => cur || flatPage.items[0]?.id || "");
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load utility integrations.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const currentCfg = React.useMemo(
    () => configs.find((c) => c.utility_type === active),
    [configs, active],
  );

  React.useEffect(() => {
    if (!currentCfg) return;
    setMode(currentCfg.mode);
    setAdapter(currentCfg.adapter);
    setEndpointUrl(currentCfg.endpoint_url ?? "");
    setAuthType(currentCfg.auth_type);
    setAuthHeader(currentCfg.auth_header || "Authorization");
    setAuthSecret(currentCfg.auth_secret_masked ?? "");
    setMappingText(JSON.stringify(currentCfg.field_mapping ?? {}, null, 2));
    setSyncFrequency(currentCfg.sync_frequency);
    setIsEnabled(currentCfg.is_enabled);
    setFreshWebhookSecret(null);
    setNotice(null);
  }, [currentCfg]);

  async function saveConfig(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    let parsedMapping: Record<string, string> = {};
    try {
      parsedMapping = JSON.parse(mappingText || "{}");
    } catch {
      setError("Field mapping must be valid JSON.");
      return;
    }

    setSaving(true);
    try {
      const updated = await api.put<IntegrationConfig>(
        `/utility-integrations/configs/${active}`,
        {
          mode,
          adapter,
          endpoint_url: endpointUrl.trim() || null,
          auth_type: authType,
          auth_header: authHeader.trim() || "Authorization",
          auth_secret: authSecret || null,
          field_mapping: parsedMapping,
          sync_frequency: syncFrequency,
          is_enabled: isEnabled,
        },
      );
      setConfigs((prev) =>
        prev.map((c) => (c.utility_type === active ? updated : c)),
      );
      setNotice("Configuration saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save configuration.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRotateSecret() {
    setError(null);
    try {
      const res = await api.post<{ webhook_secret: string }>(
        `/utility-integrations/configs/${active}/rotate-webhook-secret`,
      );
      setFreshWebhookSecret(res.webhook_secret);
      setNotice("New webhook secret generated. Copy it now — it won't be shown again.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not rotate webhook secret.");
    }
  }

  async function handleTest() {
    setTesting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<{ ok: boolean; message: string }>(
        `/utility-integrations/configs/${active}/test`,
      );
      if (res.ok) setNotice(res.message);
      else setError(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Connection test failed.");
    } finally {
      setTesting(false);
    }
  }

  async function handleSyncNow() {
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      const log = await api.post<SyncLog>(
        `/utility-integrations/configs/${active}/sync`,
      );
      setLogs((prev) => [log, ...prev]);
      setNotice(
        `Sync ${log.status.toLowerCase()}: ${log.records_saved} saved, ${log.records_skipped} skipped, ${log.records_failed} failed.`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sync failed.");
    } finally {
      setSyncing(false);
    }
  }

  async function handleAddMeter(e: React.FormEvent) {
    e.preventDefault();
    if (!meterFlatId || !meterNumber.trim()) return;
    setMeterBusy(true);
    setError(null);
    try {
      const tab = TABS.find((t) => t.type === active);
      const created = await api.post<MeterMapping>("/utility-integrations/meters", {
        flat_id: meterFlatId,
        utility_type: active,
        meter_number: meterNumber.trim(),
        label: meterLabel.trim() || null,
        unit: tab?.unit ?? null,
      });
      setMeters((prev) => {
        const filtered = prev.filter((m) => m.id !== created.id);
        return [...filtered, created];
      });
      setMeterNumber("");
      setMeterLabel("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not map meter.");
    } finally {
      setMeterBusy(false);
    }
  }

  async function handleDeleteMeter(id: string) {
    try {
      await api.delete(`/utility-integrations/meters/${id}`);
      setMeters((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete meter mapping.");
    }
  }

  const tabMeters = meters.filter((m) => m.utility_type === active);
  const tabLogs = logs.filter((l) => l.utility_type === active);

  if (loading) {
    return (
      <>
        <NFPageHeader title="Utility Sync" />
        <div className="space-y-4">
          <NFSkeleton className="h-12" />
          <NFSkeleton className="h-80" />
        </div>
      </>
    );
  }

  return (
    <>
      <NFPageHeader
        title="Utility Sync"
        description="Configure manual, automatic API, or hybrid meter reading sync independently for water, electricity, and gas."
      />

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-2 border-b border-[var(--nf-border)] pb-3">
        {TABS.map((t) => {
          const cfg = configs.find((c) => c.utility_type === t.type);
          const isSelected = active === t.type;
          return (
            <button
              key={t.type}
              type="button"
              onClick={() => setActive(t.type)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                isSelected
                  ? "border-[var(--nf-primary)] bg-[var(--nf-primary-subtle)] text-[var(--nf-primary)]"
                  : "border-[var(--nf-border)] bg-[var(--nf-surface)] text-[var(--nf-text-muted)] hover:text-[var(--nf-text)]",
              )}
            >
              {t.icon}
              <span>{t.label}</span>
              <span className="text-[11px] opacity-75">({cfg?.mode ?? "MANUAL"})</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-[var(--nf-radius)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] px-4 py-3 text-sm text-[var(--nf-danger)]"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 flex items-center gap-2 rounded-[var(--nf-radius)] border border-[var(--nf-success)]/30 bg-[var(--nf-success-subtle)] px-4 py-3 text-sm text-[var(--nf-success)]">
          <Check className="size-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {/* Connector configuration */}
        <NFCard>
          <NFCardHeader
            title={`${TABS.find((t) => t.type === active)?.label} integration`}
            description="Each society can use a different vendor API, webhook, or stay fully manual."
            action={
              <NFStatusBadge
                status={currentCfg?.allowed_by_platform ? "AUTO ALLOWED" : "MANUAL ONLY"}
                tone={currentCfg?.allowed_by_platform ? "success" : "warning"}
              />
            }
          />
          <NFCardBody>
            <form onSubmit={saveConfig} className="space-y-4">
              {!currentCfg?.allowed_by_platform && (
                <p className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-warning)]/30 bg-[var(--nf-warning-subtle)] px-3 py-2 text-xs text-[var(--nf-text)]">
                  Automatic {active.toLowerCase()} sync is currently disabled for this society by
                  the Super Admin. You can prepare settings now, and ask your Super Admin to enable
                  it when ready.
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <NFField label="Reading mode" htmlFor="ui-mode">
                  <NFSelect
                    id="ui-mode"
                    value={mode}
                    onChange={(e) => setMode(e.target.value as SyncMode)}
                  >
                    <option value="MANUAL">Manual entry only</option>
                    <option value="HYBRID">Hybrid (Auto + Manual override)</option>
                    <option value="AUTO">Automatic only</option>
                  </NFSelect>
                </NFField>

                <NFField label="Adapter" htmlFor="ui-adapter">
                  <NFSelect
                    id="ui-adapter"
                    value={adapter}
                    onChange={(e) => setAdapter(e.target.value as AdapterType)}
                  >
                    <option value="GENERIC_REST">Generic REST API (Pull)</option>
                    <option value="WEBHOOK">IoT Gateway / Webhook (Push)</option>
                  </NFSelect>
                </NFField>
              </div>

              {adapter === "GENERIC_REST" ? (
                <>
                  <NFField label="Endpoint URL" htmlFor="ui-url">
                    <NFInput
                      id="ui-url"
                      placeholder="https://vendor-api.example.com/v1/readings"
                      value={endpointUrl}
                      onChange={(e) => setEndpointUrl(e.target.value)}
                    />
                  </NFField>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <NFField label="Auth type" htmlFor="ui-auth-type">
                      <NFSelect
                        id="ui-auth-type"
                        value={authType}
                        onChange={(e) => setAuthType(e.target.value as AuthType)}
                      >
                        <option value="NONE">None</option>
                        <option value="BEARER">Bearer token</option>
                        <option value="API_KEY">API key header</option>
                        <option value="BASIC">Basic auth</option>
                      </NFSelect>
                    </NFField>

                    <NFField label="Header name" htmlFor="ui-auth-header">
                      <NFInput
                        id="ui-auth-header"
                        value={authHeader}
                        onChange={(e) => setAuthHeader(e.target.value)}
                        placeholder="X-API-Key"
                      />
                    </NFField>

                    <NFField label="Sync schedule" htmlFor="ui-freq">
                      <NFSelect
                        id="ui-freq"
                        value={syncFrequency}
                        onChange={(e) => setSyncFrequency(e.target.value as SyncFreq)}
                      >
                        <option value="HOURLY">Hourly</option>
                        <option value="DAILY">Daily</option>
                        <option value="MONTHLY">Monthly</option>
                      </NFSelect>
                    </NFField>
                  </div>

                  <NFField
                    label="API key / secret"
                    htmlFor="ui-secret"
                    hint={
                      currentCfg?.has_auth_secret
                        ? "Leave masked to keep the existing secret, or type a new one."
                        : "Stored securely and masked after saving."
                    }
                  >
                    <NFInput
                      id="ui-secret"
                      type="text"
                      value={authSecret}
                      onChange={(e) => setAuthSecret(e.target.value)}
                      placeholder="Paste token or API key"
                    />
                  </NFField>
                </>
              ) : (
                <div className="space-y-3 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] p-3">
                  <NFField label="Webhook URL (POST)" htmlFor="ui-webhook-url">
                    <NFInput
                      id="ui-webhook-url"
                      readOnly
                      value={`${window.location.origin}${currentCfg?.webhook_path ?? ""}`}
                      className="font-mono text-xs"
                    />
                  </NFField>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--nf-text-muted)]">
                      Header: <code className="font-mono">X-Webhook-Secret</code>{" "}
                      {currentCfg?.webhook_secret_masked && `(${currentCfg.webhook_secret_masked})`}
                    </span>
                    <NFButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleRotateSecret}
                    >
                      <KeyRound /> Rotate secret
                    </NFButton>
                  </div>
                  {freshWebhookSecret && (
                    <div className="rounded-[var(--nf-radius-sm)] bg-[var(--nf-primary-subtle)] p-2 font-mono text-xs break-all text-[var(--nf-primary)]">
                      {freshWebhookSecret}
                    </div>
                  )}
                </div>
              )}

              <NFField
                label="Field mapping (JSON)"
                htmlFor="ui-mapping"
                hint="Maps vendor JSON keys to meter_number, current_reading, and reading_date."
              >
                <NFTextarea
                  id="ui-mapping"
                  value={mappingText}
                  onChange={(e) => setMappingText(e.target.value)}
                  className="min-h-28 font-mono text-xs"
                />
              </NFField>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--nf-text)]">
                <input
                  type="checkbox"
                  checked={isEnabled}
                  onChange={(e) => setIsEnabled(e.target.checked)}
                  className="size-4 accent-[var(--nf-primary)]"
                />
                Enable this integration
              </label>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <NFButton type="submit" size="sm" loading={saving}>
                  <Save /> Save config
                </NFButton>
                <NFButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={testing}
                  onClick={handleTest}
                >
                  <Plug /> Test connection
                </NFButton>
                {adapter === "GENERIC_REST" && (
                  <NFButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={syncing}
                    disabled={!currentCfg?.allowed_by_platform}
                    onClick={handleSyncNow}
                  >
                    <RefreshCw /> Sync now
                  </NFButton>
                )}
              </div>
            </form>
          </NFCardBody>
        </NFCard>

        {/* Flat meter mappings */}
        <NFCard className="lg:self-start">
          <NFCardHeader
            title={`Meter mappings (${tabMeters.length})`}
            description="Link physical meter numbers to flats so incoming API/webhook readings match the right flat."
          />
          <NFCardBody className="space-y-4">
            <form onSubmit={handleAddMeter} className="space-y-2.5">
              <div className="grid gap-2 sm:grid-cols-2">
                <NFField label="Flat" htmlFor="mm-flat">
                  <NFSelect
                    id="mm-flat"
                    value={meterFlatId}
                    onChange={(e) => setMeterFlatId(e.target.value)}
                  >
                    {flats.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.flat_number}
                      </option>
                    ))}
                  </NFSelect>
                </NFField>
                <NFField label="Meter number" htmlFor="mm-no">
                  <NFInput
                    id="mm-no"
                    placeholder="e.g. WM-101-A"
                    value={meterNumber}
                    onChange={(e) => setMeterNumber(e.target.value)}
                  />
                </NFField>
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <NFField label="Label (optional)" htmlFor="mm-label">
                    <NFInput
                      id="mm-label"
                      placeholder="Main / Kitchen"
                      value={meterLabel}
                      onChange={(e) => setMeterLabel(e.target.value)}
                    />
                  </NFField>
                </div>
                <NFButton
                  type="submit"
                  size="sm"
                  loading={meterBusy}
                  disabled={!meterFlatId || !meterNumber.trim()}
                >
                  <Plus /> Map
                </NFButton>
              </div>
            </form>

            {tabMeters.length === 0 ? (
              <p className="rounded-[var(--nf-radius-sm)] border border-dashed border-[var(--nf-border)] py-5 text-center text-xs text-[var(--nf-text-muted)]">
                No {active.toLowerCase()} meters mapped yet.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--nf-border)] rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)]">
                {tabMeters.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-mono font-medium text-[var(--nf-text)]">
                        {m.meter_number}
                      </p>
                      <p className="text-[var(--nf-text-muted)]">
                        Flat {m.flat_number ?? "—"}
                        {m.label ? ` · ${m.label}` : ""}
                        {m.unit ? ` (${m.unit})` : ""}
                      </p>
                    </div>
                    <NFButton
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${m.meter_number}`}
                      onClick={() => handleDeleteMeter(m.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </NFButton>
                  </li>
                ))}
              </ul>
            )}
          </NFCardBody>
        </NFCard>
      </div>

      {/* Sync logs */}
      <NFCard className="mt-5">
        <NFCardHeader
          title="Recent sync logs"
          description={`Latest ${active.toLowerCase()} sync and webhook deliveries.`}
        />
        {tabLogs.length === 0 ? (
          <NFCardBody>
            <p className="py-4 text-center text-sm text-[var(--nf-text-muted)]">
              No sync activity recorded yet.
            </p>
          </NFCardBody>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--nf-border)] text-xs uppercase text-[var(--nf-text-muted)]">
                <tr>
                  <th className="px-4 py-2.5">Time</th>
                  <th className="px-4 py-2.5">Trigger</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Received</th>
                  <th className="px-4 py-2.5 text-right">Saved</th>
                  <th className="px-4 py-2.5 text-right">Skipped</th>
                  <th className="px-4 py-2.5 text-right">Failed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nf-border)]">
                {tabLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 text-xs text-[var(--nf-text-muted)]">
                      {l.started_at ? formatDateTime(l.started_at) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium">{l.trigger}</td>
                    <td className="px-4 py-2.5">
                      <NFStatusBadge
                        status={l.status}
                        tone={
                          l.status === "SUCCESS"
                            ? "success"
                            : l.status === "PARTIAL"
                              ? "warning"
                              : "danger"
                        }
                      />
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.records_received}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.records_saved}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.records_skipped}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.records_failed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </NFCard>
    </>
  );
}
