import { CheckCircle2, Plus, ShieldCheck, Syringe, Trash2, Pencil } from "lucide-react";
import * as React from "react";

import { NFDialog } from "@/components/nestflow/data";
import {
  NFButton,
  NFField,
  NFInput,
  NFStatusBadge,
  NFTextarea,
} from "@/components/nestflow/primitives";
import { ApiError, api } from "@/services/api";
import type {
  FamilyMember,
  VaccinationListResponse,
  VaccinationRecord,
} from "@/types";
import { formatDate } from "@/utils/format";

function statusTone(status: string): "danger" | "warning" | "info" | "success" | "neutral" {
  switch (status) {
    case "OVERDUE":
      return "danger";
    case "DUE_SOON":
      return "warning";
    case "COMPLETED":
      return "success";
    case "UPCOMING":
      return "info";
    default:
      return "neutral";
  }
}

export function VaccinationsDialog({
  member,
  onClose,
  onChanged,
}: {
  member: FamilyMember | null;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [data, setData] = React.useState<VaccinationListResponse | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<VaccinationRecord | null>(null);
  const [vaccineName, setVaccineName] = React.useState("");
  const [doseLabel, setDoseLabel] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");
  const [administeredDate, setAdministeredDate] = React.useState("");
  const [providerName, setProviderName] = React.useState("");
  const [batchNumber, setBatchNumber] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const load = React.useCallback(async () => {
    if (!member) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<VaccinationListResponse>(
        `/family-members/${member.id}/vaccinations`,
      );
      setData(res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load vaccinations.");
    } finally {
      setLoading(false);
    }
  }, [member]);

  React.useEffect(() => {
    if (member) {
      setFormOpen(false);
      setEditing(null);
      void load();
    } else {
      setData(null);
    }
  }, [member, load]);

  function openAdd() {
    setEditing(null);
    setVaccineName("");
    setDoseLabel("");
    setDueDate(new Date().toISOString().slice(0, 10));
    setAdministeredDate("");
    setProviderName("");
    setBatchNumber("");
    setNotes("");
    setFormOpen(true);
  }

  function openEdit(rec: VaccinationRecord) {
    setEditing(rec);
    setVaccineName(rec.vaccine_name);
    setDoseLabel(rec.dose_label ?? "");
    setDueDate(rec.due_date);
    setAdministeredDate(rec.administered_date ?? "");
    setProviderName(rec.provider_name ?? "");
    setBatchNumber(rec.batch_number ?? "");
    setNotes(rec.notes ?? "");
    setFormOpen(true);
  }

  async function saveEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!member || !vaccineName.trim() || !dueDate.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const payload = {
        vaccine_name: vaccineName.trim(),
        dose_label: doseLabel.trim() || null,
        due_date: dueDate.trim(),
        administered_date: administeredDate.trim() || null,
        provider_name: providerName.trim() || null,
        batch_number: batchNumber.trim() || null,
        notes: notes.trim() || null,
      };
      if (editing) {
        await api.patch(`/family-members/${member.id}/vaccinations/${editing.id}`, payload);
      } else {
        await api.post(`/family-members/${member.id}/vaccinations`, payload);
      }
      setFormOpen(false);
      setEditing(null);
      await load();
      await onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save vaccination entry.");
    } finally {
      setBusy(false);
    }
  }

  async function markCompleted(rec: VaccinationRecord) {
    if (!member) return;
    setBusy(true);
    setError(null);
    try {
      await api.patch(`/family-members/${member.id}/vaccinations/${rec.id}`, {
        administered_date: new Date().toISOString().slice(0, 10),
      });
      await load();
      await onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not mark vaccination completed.");
    } finally {
      setBusy(false);
    }
  }

  async function removeEntry(rec: VaccinationRecord) {
    if (!member) return;
    setBusy(true);
    setError(null);
    try {
      await api.delete(`/family-members/${member.id}/vaccinations/${rec.id}`);
      await load();
      await onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete vaccination entry.");
    } finally {
      setBusy(false);
    }
  }

  async function seedSchedule() {
    if (!member) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<VaccinationListResponse>(
        `/family-members/${member.id}/vaccinations/seed-schedule`,
      );
      setData(res);
      await onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load schedule.");
    } finally {
      setBusy(false);
    }
  }

  const summary = data?.summary;

  return (
    <NFDialog
      open={member !== null}
      onOpenChange={(o) => !o && onClose()}
      title={`Vaccinations · ${member?.full_name ?? ""}`}
      description={
        member?.date_of_birth
          ? `Born ${formatDate(member.date_of_birth)} · Manual tracking (ready for future govt API sync)`
          : "Manual vaccination tracking"
      }
      size="lg"
      footer={
        <NFButton variant="secondary" onClick={onClose}>
          Close
        </NFButton>
      }
    >
      <div className="space-y-4">
        {error && (
          <p
            role="alert"
            className="rounded-[var(--nf-radius-sm)] bg-[var(--nf-danger-subtle)] px-3 py-2 text-xs text-[var(--nf-danger)]"
          >
            {error}
          </p>
        )}

        {summary && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <SummaryBox label="Overdue" value={summary.overdue} tone="text-[var(--nf-danger)]" />
            <SummaryBox label="Due Soon" value={summary.due_soon} tone="text-[var(--nf-warning)]" />
            <SummaryBox label="Upcoming" value={summary.upcoming} tone="text-[var(--nf-info)]" />
            <SummaryBox label="Completed" value={summary.completed} tone="text-[var(--nf-success)]" />
          </div>
        )}

        {summary?.next_due_name && summary.next_due_date && (
          <div className="flex items-center gap-2 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-background)] px-3 py-2 text-xs">
            <Syringe className="size-4 shrink-0 text-[var(--nf-primary)]" />
            <span>
              <strong>Next due:</strong> {summary.next_due_name} ({formatDate(summary.next_due_date)})
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <NFButton size="sm" onClick={openAdd}>
            <Plus className="size-4" /> Add vaccination
          </NFButton>
          {member?.date_of_birth && (
            <NFButton
              size="sm"
              variant="secondary"
              loading={busy}
              onClick={() => void seedSchedule()}
            >
              <ShieldCheck className="size-4" /> Load standard India schedule
            </NFButton>
          )}
        </div>

        {formOpen && (
          <form
            onSubmit={(e) => void saveEntry(e)}
            className="space-y-3 rounded-[var(--nf-radius)] border border-[var(--nf-border)] bg-[var(--nf-background)] p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <NFField label="Vaccine name" htmlFor="vac-name" required>
                <NFInput
                  id="vac-name"
                  value={vaccineName}
                  onChange={(e) => setVaccineName(e.target.value)}
                  placeholder="e.g. Pentavalent-1"
                  required
                />
              </NFField>
              <NFField label="Dose / Age label" htmlFor="vac-dose">
                <NFInput
                  id="vac-dose"
                  value={doseLabel}
                  onChange={(e) => setDoseLabel(e.target.value)}
                  placeholder="e.g. 6 Weeks"
                />
              </NFField>
              <NFField label="Due date" htmlFor="vac-due" required>
                <NFInput
                  id="vac-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  required
                />
              </NFField>
              <NFField label="Given on (leave empty if pending)" htmlFor="vac-given">
                <NFInput
                  id="vac-given"
                  type="date"
                  value={administeredDate}
                  onChange={(e) => setAdministeredDate(e.target.value)}
                />
              </NFField>
              <NFField label="Clinic / Doctor" htmlFor="vac-provider">
                <NFInput
                  id="vac-provider"
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  placeholder="Optional"
                />
              </NFField>
              <NFField label="Batch number" htmlFor="vac-batch">
                <NFInput
                  id="vac-batch"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  placeholder="Optional"
                />
              </NFField>
            </div>
            <NFField label="Notes" htmlFor="vac-notes">
              <NFTextarea
                id="vac-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note"
              />
            </NFField>
            <div className="flex justify-end gap-2">
              <NFButton type="button" variant="ghost" size="sm" onClick={() => setFormOpen(false)}>
                Cancel
              </NFButton>
              <NFButton type="submit" size="sm" loading={busy}>
                {editing ? "Save changes" : "Add entry"}
              </NFButton>
            </div>
          </form>
        )}

        {loading ? (
          <p className="py-8 text-center text-sm text-[var(--nf-text-muted)]">
            Loading vaccinations…
          </p>
        ) : (data?.items.length ?? 0) === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--nf-text-muted)]">
            No vaccination records yet. Click &ldquo;Load standard India schedule&rdquo; or add an
            entry manually.
          </p>
        ) : (
          <div className="nf-scroll max-h-80 divide-y divide-[var(--nf-border)] overflow-y-auto rounded-[var(--nf-radius)] border border-[var(--nf-border)]">
            {data?.items.map((rec) => (
              <div key={rec.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-[var(--nf-text)]">
                      {rec.vaccine_name}
                    </span>
                    {rec.dose_label && (
                      <span className="text-xs text-[var(--nf-text-muted)]">
                        · {rec.dose_label}
                      </span>
                    )}
                    <NFStatusBadge tone={statusTone(rec.status)} status={rec.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--nf-text-muted)]">
                    Due: {formatDate(rec.due_date)}
                    {rec.administered_date ? ` · Given: ${formatDate(rec.administered_date)}` : ""}
                    {rec.provider_name ? ` · ${rec.provider_name}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {rec.status !== "COMPLETED" && (
                    <NFButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void markCompleted(rec)}
                    >
                      <CheckCircle2 className="size-4 text-[var(--nf-success)]" /> Mark done
                    </NFButton>
                  )}
                  <NFButton
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Edit ${rec.vaccine_name}`}
                    onClick={() => openEdit(rec)}
                  >
                    <Pencil className="size-4" />
                  </NFButton>
                  <NFButton
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${rec.vaccine_name}`}
                    onClick={() => void removeEntry(rec)}
                  >
                    <Trash2 className="size-4 text-[var(--nf-danger)]" />
                  </NFButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </NFDialog>
  );
}

function SummaryBox({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] p-2.5 text-center">
      <p className={`text-lg font-bold tabular-nums ${tone}`}>{value}</p>
      <p className="text-[11px] text-[var(--nf-text-muted)]">{label}</p>
    </div>
  );
}
