import { BadgeIndianRupee, Check, Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { NFConfirmDialog } from "@/components/nestflow/data";
import {
  NFButton,
  NFCard,
  NFCardBody,
  NFCardHeader,
  NFEmptyState,
  NFField,
  NFInput,
  NFPageHeader,
} from "@/components/nestflow/primitives";
import {
  type BaseRate,
  createBaseRateId,
  readBaseRates,
  saveBaseRates,
} from "@/features/billing/baseRates";
import { formatCurrency } from "@/utils/format";

export default function BillingMasterPage() {
  const [rates, setRates] = React.useState<BaseRate[]>(() => readBaseRates());
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [name, setName] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [deleting, setDeleting] = React.useState<BaseRate | null>(null);

  function resetForm() {
    setEditingId(null);
    setName("");
    setAmount("");
    setDescription("");
    setError(null);
  }

  function startEdit(rate: BaseRate) {
    setEditingId(rate.id);
    setName(rate.name);
    setAmount(rate.amount);
    setDescription(rate.description);
    setError(null);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanedName = name.trim();
    const cleanedAmount = amount.trim();

    if (!cleanedName) {
      setError("Enter a name for this base price.");
      return;
    }
    if (!cleanedAmount || !/^\d+(\.\d{1,4})?$/.test(cleanedAmount)) {
      setError("Enter a valid non-negative amount (e.g. 3000 or 2.50).");
      return;
    }
    if (
      rates.some(
        (r) =>
          r.id !== editingId &&
          r.name.trim().toLowerCase() === cleanedName.toLowerCase(),
      )
    ) {
      setError(`A base price named "${cleanedName}" already exists.`);
      return;
    }

    const next = editingId
      ? rates.map((r) =>
          r.id === editingId
            ? { ...r, name: cleanedName, amount: cleanedAmount, description: description.trim() }
            : r,
        )
      : [
          ...rates,
          {
            id: createBaseRateId(),
            name: cleanedName,
            amount: cleanedAmount,
            description: description.trim(),
          },
        ];

    setRates(next);
    saveBaseRates(next);
    resetForm();
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function confirmDelete() {
    if (!deleting) return;
    const next = rates.filter((r) => r.id !== deleting.id);
    setRates(next);
    saveBaseRates(next);
    if (editingId === deleting.id) resetForm();
    setDeleting(null);
  }

  return (
    <>
      <NFPageHeader
        title="Billing Master"
        description="Define named base prices once and pick them inside the Bill Builder."
        actions={
          <NFButton variant="secondary" asChild>
            <Link to="/app/bill-builder">Open Bill Builder</Link>
          </NFButton>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <NFCard className="lg:self-start">
          <NFCardHeader
            title={editingId ? "Edit base price" : "Add base price"}
            description="Enter the amount as plain text (digits with optional decimals)."
          />
          <NFCardBody>
            <form onSubmit={handleSave} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] px-3 py-2 text-xs text-[var(--nf-danger)]"
                >
                  {error}
                </div>
              )}

              <NFField label="Name" htmlFor="bm-name" required>
                <NFInput
                  id="bm-name"
                  placeholder="e.g. 2BHK Base Maintenance"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </NFField>

              <NFField
                label="Base price"
                htmlFor="bm-amount"
                hint="Example: 3000 or 2500.50"
                required
              >
                <NFInput
                  id="bm-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="3000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </NFField>

              <NFField label="Description" htmlFor="bm-desc">
                <NFInput
                  id="bm-desc"
                  placeholder="Optional note about where this rate applies"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </NFField>

              <div className="flex items-center gap-2 pt-1">
                <NFButton type="submit" size="sm">
                  {saved ? (
                    <>
                      <Check /> Saved
                    </>
                  ) : editingId ? (
                    "Save changes"
                  ) : (
                    <>
                      <Plus /> Add base price
                    </>
                  )}
                </NFButton>
                {editingId && (
                  <NFButton type="button" variant="ghost" size="sm" onClick={resetForm}>
                    Cancel
                  </NFButton>
                )}
              </div>
            </form>
          </NFCardBody>
        </NFCard>

        <NFCard>
          <NFCardHeader
            title={`Saved base prices (${rates.length})`}
            description="Available to select in the Bill Builder's Base amount card."
          />
          {rates.length === 0 ? (
            <NFEmptyState
              icon={<BadgeIndianRupee />}
              title="No base prices yet"
              description="Add a named base price on the left — for example, a standard maintenance rate or per-flat-type base price — and select it in the Bill Builder."
            />
          ) : (
            <ul className="divide-y divide-[var(--nf-border)]">
              {rates.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[var(--nf-text)]">{r.name}</p>
                    {r.description && (
                      <p className="truncate text-xs text-[var(--nf-text-muted)]">
                        {r.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold tabular-nums text-[var(--nf-primary)]">
                      {formatCurrency(r.amount, true)}
                    </span>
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
                        onClick={() => setDeleting(r)}
                        className="text-[var(--nf-danger)] hover:bg-[var(--nf-danger-subtle)]"
                      >
                        <Trash2 className="size-4" />
                      </NFButton>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </NFCard>
      </div>

      <NFConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete "${deleting?.name ?? ""}"?`}
        description="Existing bill templates keep the amount already saved on them."
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
      />
    </>
  );
}
