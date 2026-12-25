import { CheckCircle2, Eye, EyeOff, Mail, Save, Send, ShieldCheck } from "lucide-react";
import * as React from "react";

import {
  NFButton,
  NFCard,
  NFCardBody,
  NFCardHeader,
  NFField,
  NFInput,
  NFSelect,
  NFStatusBadge,
} from "@/components/nestflow/primitives";
import { ApiError, api } from "@/services/api";

type EncryptionMode = "starttls" | "ssl" | "none";

interface SmtpConfig {
  enabled: boolean;
  host: string;
  port: string;
  encryption: EncryptionMode;
  domain: string;
  username: string;
  password: string;
  fromName: string;
  fromEmail: string;
}

const STORAGE_KEY = "nf.platform.smtp.v2";

const DEFAULT_SMTP: SmtpConfig = {
  enabled: true,
  host: "smtp.gmail.com",
  port: "587",
  encryption: "starttls",
  domain: "gmail.com",
  username: "nishag619@gmail.com",
  password: "",
  fromName: "NestFlow",
  fromEmail: "nishag619@gmail.com",
};

function readStoredConfig(): SmtpConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SMTP;
    return { ...DEFAULT_SMTP, ...(JSON.parse(raw) as Partial<SmtpConfig>) };
  } catch {
    return DEFAULT_SMTP;
  }
}

export default function SmtpConfigCard() {
  const [config, setConfig] = React.useState<SmtpConfig>(() => readStoredConfig());
  const [showPassword, setShowPassword] = React.useState(false);
  const [testEmail, setTestEmail] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [status, setStatus] = React.useState<{
    tone: "success" | "danger" | "info";
    message: string;
  } | null>(null);

  const update = <K extends keyof SmtpConfig>(key: K, value: SmtpConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    if (status) setStatus(null);
  };

  const handleEncryptionChange = (value: EncryptionMode) => {
    setConfig((prev) => ({
      ...prev,
      encryption: value,
      port:
        prev.port === "587" || prev.port === "465" || prev.port === "25" || !prev.port
          ? value === "ssl"
            ? "465"
            : value === "starttls"
              ? "587"
              : "25"
          : prev.port,
    }));
    if (status) setStatus(null);
  };

  const validate = (): string | null => {
    if (!config.host.trim()) return "SMTP host is required.";
    const portNum = Number(config.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return "Enter a valid port number (1–65535).";
    }
    if (!config.fromEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.fromEmail.trim())) {
      return "Enter a valid From Email address.";
    }
    return null;
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validate();
    if (err) {
      setStatus({ tone: "danger", message: err });
      return;
    }

    setSaving(true);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      setStatus({
        tone: "success",
        message: "SMTP settings saved locally. Connect a backend /platform/settings/smtp endpoint to persist server-side.",
      });
    } catch {
      setStatus({ tone: "danger", message: "Could not save SMTP settings in this browser." });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    const err = validate();
    if (err) {
      setStatus({ tone: "danger", message: err });
      return;
    }
    if (!testEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail.trim())) {
      setStatus({ tone: "danger", message: "Enter a valid recipient email to send a test." });
      return;
    }

    setTesting(true);
    setStatus(null);
    try {
      await api.post("/platform/settings/smtp/test", {
        to_email: testEmail.trim(),
        host: config.host.trim(),
        port: Number(config.port),
        encryption: config.encryption,
        username: config.username.trim() || undefined,
        password: config.password || undefined,
        from_name: config.fromName.trim() || undefined,
        from_email: config.fromEmail.trim(),
      });
      setStatus({
        tone: "success",
        message: `Test email sent successfully to ${testEmail.trim()} via ${config.host.trim()}:${config.port} (${config.encryption.toUpperCase()}).`,
      });
    } catch (e) {
      setStatus({
        tone: "danger",
        message: e instanceof ApiError ? e.message : "Failed to send test email via SMTP.",
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <NFCard className="mt-4">
      <NFCardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <Mail className="size-4 text-[var(--nf-primary)]" aria-hidden />
            SMTP Email Configuration
          </span>
        }
        description="Configure outbound SMTP settings for transactional emails, invites, billing alerts, and notifications."
        actions={
          <NFStatusBadge
            status={config.enabled ? "ENABLED" : "DISABLED"}
            tone={config.enabled ? "success" : "info"}
          />
        }
      />

      <NFCardBody>
        <form onSubmit={handleSave} className="space-y-5">
          {status && (
            <div
              role="status"
              className={
                status.tone === "success"
                  ? "flex items-start gap-2.5 rounded-[var(--nf-radius-sm)] border border-[var(--nf-success)]/25 bg-[var(--nf-success-subtle)] px-4 py-3 text-sm text-[var(--nf-success)]"
                  : status.tone === "danger"
                    ? "rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/25 bg-[var(--nf-danger-subtle)] px-4 py-3 text-sm text-[var(--nf-danger)]"
                    : "rounded-[var(--nf-radius-sm)] border border-[var(--nf-info)]/25 bg-[var(--nf-info-subtle)] px-4 py-3 text-sm text-[var(--nf-info)]"
              }
            >
              {status.tone === "success" && (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
              )}
              <span>{status.message}</span>
            </div>
          )}

          {/* Enable toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-sidebar)] px-4 py-3">
            <div>
              <p className="text-sm font-medium text-[var(--nf-text)]">Enable SMTP email triggering</p>
              <p className="text-xs text-[var(--nf-text-muted)]">
                Allow NestFlow to dispatch automated emails using this mail server.
              </p>
            </div>
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => update("enabled", e.target.checked)}
              className="size-4 accent-[var(--nf-primary)]"
            />
          </label>

          {/* Server details */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <NFField label="SMTP Host" required>
                <NFInput
                  placeholder="smtp.gmail.com"
                  value={config.host}
                  onChange={(e) => update("host", e.target.value)}
                />
              </NFField>
            </div>

            <NFField label="Port" required>
              <NFInput
                type="number"
                min={1}
                max={65535}
                placeholder="587"
                value={config.port}
                onChange={(e) => update("port", e.target.value)}
              />
            </NFField>

            <NFField label="Encryption">
              <NFSelect
                value={config.encryption}
                onChange={(e) => handleEncryptionChange(e.target.value as EncryptionMode)}
              >
                <option value="starttls">STARTTLS (587)</option>
                <option value="ssl">SSL / TLS (465)</option>
                <option value="none">None (25)</option>
              </NFSelect>
            </NFField>
          </div>

          {/* Sending domain */}
          <NFField
            label="Sending Domain"
            hint="Your verified Mailgun / SMTP sending domain (e.g. mail.yourdomain.com)."
          >
            <NFInput
              placeholder="gmail.com"
              value={config.domain}
              onChange={(e) => update("domain", e.target.value)}
            />
          </NFField>

          {/* Credentials */}
          <div className="grid gap-4 sm:grid-cols-2">
            <NFField label="SMTP Username" hint="Usually your full email address or API key user.">
              <NFInput
                autoComplete="username"
                placeholder="notifications@yourdomain.com"
                value={config.username}
                onChange={(e) => update("username", e.target.value)}
              />
            </NFField>

            <NFField label="SMTP Password" hint="For Gmail, use a 16-character App Password.">
              <div className="relative">
                <NFInput
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="••••••••••••"
                  value={config.password}
                  onChange={(e) => update("password", e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--nf-text-muted)] transition-colors hover:bg-[var(--nf-text)]/[0.06] hover:text-[var(--nf-text)]"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </NFField>
          </div>

          {/* Sender details */}
          <div className="grid gap-4 sm:grid-cols-2">
            <NFField label="From Name">
              <NFInput
                placeholder="NestFlow"
                value={config.fromName}
                onChange={(e) => update("fromName", e.target.value)}
              />
            </NFField>

            <NFField label="From Email" required>
              <NFInput
                type="email"
                placeholder="no-reply@nestflow.in"
                value={config.fromEmail}
                onChange={(e) => update("fromEmail", e.target.value)}
              />
            </NFField>
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-4 border-t border-[var(--nf-border)] pt-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-1 flex-col gap-2 sm:max-w-md sm:flex-row sm:items-end">
              <div className="flex-1">
                <NFField label="Send test email to">
                  <NFInput
                    type="email"
                    placeholder="admin@yourdomain.com"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                  />
                </NFField>
              </div>
              <NFButton
                type="button"
                variant="secondary"
                onClick={handleSendTest}
                loading={testing}
              >
                <Send className="size-4" aria-hidden /> Test
              </NFButton>
            </div>

            <div className="flex items-center justify-end gap-2">
              <NFButton
                type="button"
                variant="ghost"
                onClick={() => {
                  setConfig(DEFAULT_SMTP);
                  setStatus(null);
                }}
              >
                Reset
              </NFButton>
              <NFButton type="submit" loading={saving}>
                <Save className="size-4" aria-hidden /> Save SMTP Settings
              </NFButton>
            </div>
          </div>

          <p className="flex items-center gap-1.5 text-xs text-[var(--nf-text-muted)]">
            <ShieldCheck className="size-3.5 shrink-0 text-[var(--nf-text-subtle)]" aria-hidden />
            UI is currently saved in browser storage; wire to a backend SMTP endpoint before production use.
          </p>
        </form>
      </NFCardBody>
    </NFCard>
  );
}
