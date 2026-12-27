/**
 * The bell, its badge, desktop push notifications, and admin broadcast modal.
 *
 * One request fills all three (`/notifications/feed` returns the items and the
 * unread count together), so the badge can never disagree with the list a
 * second after the user opens it.
 */

import { Bell, BellRing, Check, Inbox, Megaphone, Send } from "lucide-react";
import * as React from "react";
import { useNavigate } from "react-router-dom";

import { NFDialog } from "@/components/nestflow/data";
import { NFButton, NFField, NFInput, NFTextarea } from "@/components/nestflow/primitives";
import { useRealtime } from "@/hooks/useRealtime";
import { ApiError, api } from "@/services/api";
import { useAppSelector } from "@/store";
import type { NotificationFeed, RealtimeMessage } from "@/types";
import { cn } from "@/utils/cn";
import { formatRelative } from "@/utils/format";
import { hasPermission } from "@/utils/permissions";

const EMPTY: NotificationFeed = { items: [], unread: 0, total: 0 };

function supportsDesktopNotifications(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export default function NotificationBell() {
  const principal = useAppSelector((s) => s.auth.principal);
  const enabled = hasPermission(principal, "notification.read");
  const canBroadcast = hasPermission(principal, "notification.send");

  const [feed, setFeed] = React.useState<NotificationFeed>(EMPTY);
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [desktopPerm, setDesktopPerm] = React.useState<NotificationPermission>(() =>
    supportsDesktopNotifications() ? window.Notification.permission : "denied",
  );

  // Broadcast & Test Push modal state
  const [broadcastOpen, setBroadcastOpen] = React.useState(false);
  const [bcTitle, setBcTitle] = React.useState("");
  const [bcBody, setBcBody] = React.useState("");
  const [bcSending, setBcSending] = React.useState(false);
  const [bcStatus, setBcStatus] = React.useState<string | null>(null);
  const [testBusy, setTestBusy] = React.useState(false);
  const [testStatus, setTestStatus] = React.useState<string | null>(null);
  const [fcmInfo, setFcmInfo] = React.useState<{
    fcm_configured: boolean;
    fcm_project_id: string | null;
    own_devices: number;
    society_devices: number;
  } | null>(null);

  const navigate = useNavigate();
  const panelRef = React.useRef<HTMLDivElement>(null);

  const refresh = React.useCallback(() => {
    if (!enabled) return;
    api
      .get<NotificationFeed>("/notifications/feed", { limit: 15 })
      .then(setFeed)
      .catch(() => undefined);
  }, [enabled]);

  React.useEffect(refresh, [refresh]);

  const handleIncoming = React.useCallback(
    (message: RealtimeMessage) => {
      refresh();
      // Show a native OS Desktop Notification whenever permitted!
      if (supportsDesktopNotifications() && window.Notification.permission === "granted") {
        const data = (message.data ?? {}) as {
          title?: string;
          body?: string | null;
          link?: string | null;
        };
        const title = data.title || "NestFlow Update";
        try {
          const n = new window.Notification(title, {
            body: data.body || undefined,
            icon: "/favicon.svg",
          });
          n.onclick = () => {
            window.focus();
            if (data.link) navigate(data.link);
            n.close();
          };
        } catch {
          // ignore browsers that require ServiceWorkerRegistration
        }
      }
    },
    [refresh, navigate],
  );

  const { connected } = useRealtime({
    enabled,
    onNotification: handleIncoming,
    onReconnect: refresh,
  });

  React.useEffect(() => {
    if (!enabled || connected) return;
    const timer = window.setInterval(refresh, 60_000);
    return () => window.clearInterval(timer);
  }, [enabled, connected, refresh]);

  React.useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!panelRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  React.useEffect(() => {
    if (!open || !enabled) return;
    api
      .get<{
        fcm_configured: boolean;
        fcm_project_id: string | null;
        own_devices: number;
        society_devices: number;
      }>("/notifications/push-status")
      .then(setFcmInfo)
      .catch(() => undefined);
  }, [open, enabled]);

  async function runTestPush(target: "self" | "all") {
    setTestBusy(true);
    setTestStatus(null);
    try {
      const res = await api.post<{
        recipients: number;
        devices_targeted: number;
        expo_sent: number;
        fcm_sent: number;
        failed: number;
        fcm_configured: boolean;
        fcm_project_id: string | null;
      }>("/notifications/test-push", { target });
      setTestStatus(
        `Sent to ${res.recipients} user(s) · ${res.devices_targeted} device(s) (FCM: ${res.fcm_sent}, Expo: ${res.expo_sent}, failed: ${res.failed})`,
      );
      if (supportsDesktopNotifications() && window.Notification.permission === "granted") {
        new window.Notification("NestFlow Test Notification", {
          body: `Desktop + FCM push test (${res.fcm_project_id ?? "local"}) succeeded!`,
          icon: "/favicon.svg",
        });
      }
      refresh();
    } catch (err) {
      setTestStatus(err instanceof ApiError ? err.message : "Could not send test push.");
    } finally {
      setTestBusy(false);
    }
  }

  if (!enabled) return null;

  async function enableDesktopAlerts() {
    if (!supportsDesktopNotifications()) return;
    const perm = await window.Notification.requestPermission();
    setDesktopPerm(perm);
    if (perm === "granted") {
      new window.Notification("NestFlow Desktop Alerts Enabled", {
        body: "You will now receive instant visitor, notice, broadcast & vaccination reminders.",
        icon: "/favicon.svg",
      });
    }
  }

  async function markAllRead() {
    setBusy(true);
    try {
      await api.post("/notifications/read-all");
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function openNotification(id: string, link: string | null, isRead: boolean) {
    setOpen(false);
    if (!isRead) {
      await api.post("/notifications/read", { ids: [id] }).catch(() => undefined);
      refresh();
    }
    if (link) navigate(link);
  }

  async function sendBroadcast(e: React.FormEvent) {
    e.preventDefault();
    if (!bcTitle.trim() || !bcBody.trim()) return;
    setBcSending(true);
    setBcStatus(null);
    try {
      const res = await api.post<{ recipients: number }>("/notifications/broadcast", {
        title: bcTitle.trim(),
        body: bcBody.trim(),
        link: "/app/notices",
      });
      setBcStatus(`Broadcast sent to ${res.recipients} member(s).`);
      setBcTitle("");
      setBcBody("");
      refresh();
    } catch (err) {
      setBcStatus(err instanceof ApiError ? err.message : "Could not send broadcast.");
    } finally {
      setBcSending(false);
    }
  }

  const badge = feed.unread > 99 ? "99+" : String(feed.unread);

  return (
    <div className="relative" ref={panelRef}>
      <NFButton
        variant="ghost"
        size="icon-sm"
        aria-label={
          feed.unread > 0 ? `Notifications, ${feed.unread} unread` : "Notifications"
        }
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell />
        {feed.unread > 0 && (
          <span
            className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-[var(--nf-danger)] px-1 text-[10px] font-bold leading-4 text-white"
            aria-hidden
          >
            {badge}
          </span>
        )}
      </NFButton>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 z-40 mt-2 w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-[var(--nf-radius-lg)] border border-[var(--nf-border)] bg-[var(--nf-surface)] nf-shadow-lg"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--nf-border)] px-4 py-3">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-[var(--nf-text)]">Notifications</p>
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  connected ? "bg-[var(--nf-success)]" : "bg-[var(--nf-text-subtle)]",
                )}
                title={connected ? "Live" : "Reconnecting — refreshing every minute"}
                aria-hidden
              />
            </div>
            <div className="flex items-center gap-1">
              <NFButton
                variant="ghost"
                size="sm"
                loading={testBusy}
                onClick={() => void runTestPush("self")}
                title="Send a test push notification to your devices"
              >
                <BellRing className="size-3.5" /> Test
              </NFButton>
              {canBroadcast && (
                <NFButton
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setOpen(false);
                    setBcStatus(null);
                    setBroadcastOpen(true);
                  }}
                >
                  <Megaphone className="size-3.5" /> Broadcast
                </NFButton>
              )}
              {feed.unread > 0 && (
                <NFButton variant="ghost" size="sm" onClick={markAllRead} loading={busy}>
                  <Check /> Read all
                </NFButton>
              )}
            </div>
          </div>

          {fcmInfo && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--nf-border)] bg-[var(--nf-background)] px-4 py-1.5 text-[11px] text-[var(--nf-text-muted)]">
              <span>
                FCM:{" "}
                <strong className={fcmInfo.fcm_configured ? "text-[var(--nf-success)]" : "text-[var(--nf-warning)]"}>
                  {fcmInfo.fcm_configured
                    ? `Ready (${fcmInfo.fcm_project_id})`
                    : "Not configured"}
                </strong>
              </span>
              <span>
                {canBroadcast
                  ? `${fcmInfo.society_devices} registered device(s)`
                  : `${fcmInfo.own_devices} device(s)`}
              </span>
            </div>
          )}

          {testStatus && (
            <div className="border-b border-[var(--nf-border)] bg-[var(--nf-primary-subtle)] px-4 py-2 text-[11px] text-[var(--nf-primary)]">
              {testStatus}
            </div>
          )}

          {supportsDesktopNotifications() && desktopPerm !== "granted" && (
            <div className="flex items-center justify-between gap-2 border-b border-[var(--nf-border)] bg-[var(--nf-primary-subtle)] px-4 py-2 text-xs">
              <span className="flex items-center gap-1.5 text-[var(--nf-text)]">
                <BellRing className="size-3.5 text-[var(--nf-primary)]" />
                {desktopPerm === "denied"
                  ? "Desktop alerts blocked in browser"
                  : "Enable desktop push alerts"}
              </span>
              {desktopPerm !== "denied" && (
                <NFButton size="sm" onClick={() => void enableDesktopAlerts()}>
                  Enable
                </NFButton>
              )}
            </div>
          )}

          <div className="nf-scroll max-h-[26rem] overflow-y-auto">
            {feed.items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <Inbox className="size-6 text-[var(--nf-text-subtle)]" aria-hidden />
                <p className="text-[13px] text-[var(--nf-text-muted)]">
                  Nothing yet. Visitors, vaccinations, notices &amp; broadcasts show up here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--nf-border)]">
                {feed.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => void openNotification(item.id, item.link, item.is_read)}
                      className={cn(
                        "flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-[var(--nf-background)]",
                        !item.is_read && "bg-[var(--nf-primary-subtle)]/40",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-1.5 size-2 shrink-0 rounded-full",
                          item.is_read ? "bg-transparent" : "bg-[var(--nf-primary)]",
                        )}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-[var(--nf-text)]">
                          {item.title}
                        </span>
                        {item.body && (
                          <span className="mt-0.5 line-clamp-2 block text-[12px] text-[var(--nf-text-muted)]">
                            {item.body}
                          </span>
                        )}
                        <span className="mt-1 block text-[11px] text-[var(--nf-text-subtle)]">
                          {formatRelative(item.created_at)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <NFDialog
        open={broadcastOpen}
        onOpenChange={setBroadcastOpen}
        title="Send broadcast notification"
        description="Delivers an instant push notification to every member on desktop and mobile."
        footer={
          <NFButton variant="secondary" onClick={() => setBroadcastOpen(false)}>
            Close
          </NFButton>
        }
      >
        <form onSubmit={(e) => void sendBroadcast(e)} className="space-y-4">
          {bcStatus && (
            <p className="rounded-[var(--nf-radius-sm)] bg-[var(--nf-primary-subtle)] px-3 py-2 text-xs text-[var(--nf-primary)]">
              {bcStatus}
            </p>
          )}
          <NFField label="Title" htmlFor="bc-title" required>
            <NFInput
              id="bc-title"
              value={bcTitle}
              onChange={(e) => setBcTitle(e.target.value)}
              placeholder="e.g. Water Supply Maintenance Tomorrow"
              required
            />
          </NFField>
          <NFField label="Message" htmlFor="bc-body" required>
            <NFTextarea
              id="bc-body"
              rows={3}
              value={bcBody}
              onChange={(e) => setBcBody(e.target.value)}
              placeholder="Water supply will be paused from 10 AM to 1 PM."
              required
            />
          </NFField>
          <div className="flex justify-end">
            <NFButton type="submit" loading={bcSending}>
              <Send className="size-4" /> Send to all members
            </NFButton>
          </div>
        </form>
      </NFDialog>
    </div>
  );
}
