import {
  ChevronDown,
  ChevronRight,
  Eye,
  ReceiptIndianRupee,
  Search,
  Trash2,
  X,
} from "lucide-react";
import * as React from "react";

import {
  NFButton,
  NFCard,
  NFCardBody,
  NFCardHeader,
  NFEmptyState,
  NFInput,
  NFPageHeader,
  NFSkeleton,
} from "@/components/nestflow/primitives";
import { ApiError, api } from "@/services/api";

interface BillV2Item {
  key: string;
  label: string;
  value: unknown;
  numeric_value?: number | null;
}

interface BillV2Record {
  id: string;
  bill_number: string;
  formula_id: string | null;
  formula_name: string;
  link_id: string | null;
  flat_id: string;
  flat_number: string;
  building_name: string | null;
  block_name: string | null;
  duration_type: string;
  billing_day: number | null;
  specific_date: string | null;
  period_label: string;
  due_date: string | null;
  items: BillV2Item[];
  input_snapshot: Record<string, unknown>;
  trace: string[];
  total: string | number;
  status: string;
  created_at: string;
  updated_at: string;
}

function parseNumericValue(value: unknown): number | null {
  if (typeof value === "boolean" || value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const cleaned = value.trim().replaceAll(",", "");
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function formatDisplayValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? value.toLocaleString("en-IN")
      : value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return String(value);
}

function formatSchedule(bill: BillV2Record): string {
  if (bill.duration_type === "MONTHLY") {
    return `Monthly once (Day ${bill.billing_day ?? 1})`;
  }
  if (bill.duration_type === "HALF_YEARLY") {
    return `Six months once (Day ${bill.billing_day ?? 1})`;
  }
  return `Specific day${bill.specific_date ? ` (${bill.specific_date})` : ""}`;
}

export function BillsV2Page() {
  const [bills, setBills] = React.useState<BillV2Record[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [selectedFormula, setSelectedFormula] = React.useState("ALL");
  const [selectedBill, setSelectedBill] = React.useState<BillV2Record | null>(null);
  const [showTrace, setShowTrace] = React.useState(false);

  const fetchBills = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<BillV2Record[]>("/bill-builder-v2/bills");
      setBills(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load Bills V2.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchBills();
  }, [fetchBills]);

  const formulaNames = React.useMemo(() => {
    const names = new Set<string>();
    for (const b of bills) names.add(b.formula_name);
    return Array.from(names).sort();
  }, [bills]);

  const filteredBills = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((b) => {
      if (selectedFormula !== "ALL" && b.formula_name !== selectedFormula) return false;
      if (!q) return true;
      return (
        b.bill_number.toLowerCase().includes(q) ||
        b.formula_name.toLowerCase().includes(q) ||
        b.flat_number.toLowerCase().includes(q) ||
        (b.building_name ?? "").toLowerCase().includes(q) ||
        b.period_label.toLowerCase().includes(q)
      );
    });
  }, [bills, search, selectedFormula]);

  const handleDeleteBill = async (id: string) => {
    try {
      await api.delete(`/bill-builder-v2/bills/${id}`);
      setBills((prev) => prev.filter((b) => b.id !== id));
      if (selectedBill?.id === id) setSelectedBill(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not delete bill.");
    }
  };

  const detailTotal = React.useMemo(() => {
    if (!selectedBill) return 0;
    return (selectedBill.items ?? []).reduce((sum, item) => {
      const n = parseNumericValue(item.value);
      return n !== null ? sum + n : sum;
    }, 0);
  }, [selectedBill]);

  return (
    <div className="space-y-6">
      <NFPageHeader
        title="Bills V2"
        description="View all bills generated with Bill Builder V2 formulas. Click any bill to see its labeled breakdown and total."
      />

      <NFCard>
        <NFCardHeader
          title={`Generated Bills (${filteredBills.length})`}
          description="Each bill total is the sum of all numeric return values (including numeric strings)."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedFormula}
                onChange={(e) => setSelectedFormula(e.target.value)}
                className="h-9 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] px-2.5 text-xs text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
              >
                <option value="ALL">All Formulas</option>
                {formulaNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--nf-text-muted)]"
                  aria-hidden
                />
                <NFInput
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search bill, flat, formula…"
                  className="h-9 w-56 pl-8 text-xs"
                />
              </div>
            </div>
          }
        />
        <NFCardBody>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <NFSkeleton key={i} className="h-14 rounded-[var(--nf-radius)]" />
              ))}
            </div>
          ) : error ? (
            <NFEmptyState title="Could not load bills" description={error} />
          ) : filteredBills.length === 0 ? (
            <NFEmptyState
              icon={<ReceiptIndianRupee className="size-6" />}
              title="No V2 bills yet"
              description="Open Bill Builder V2 → Saved Formulas → Link & Schedule to link a formula and generate bills."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--nf-border)] text-left text-xs font-medium uppercase tracking-wider text-[var(--nf-text-muted)]">
                    <th className="py-2.5 pr-4">Bill #</th>
                    <th className="py-2.5 pr-4">Formula</th>
                    <th className="py-2.5 pr-4">Flat</th>
                    <th className="py-2.5 pr-4">Period</th>
                    <th className="py-2.5 pr-4 text-right">Total</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--nf-border)]">
                  {filteredBills.map((bill) => {
                    const rowSum = (bill.items ?? []).reduce((sum, item) => {
                      const n = parseNumericValue(item.value);
                      return n !== null ? sum + n : sum;
                    }, 0);
                    return (
                      <tr
                        key={bill.id}
                        className="cursor-pointer transition-colors hover:bg-[var(--nf-background)]"
                        onClick={() => {
                          setSelectedBill(bill);
                          setShowTrace(false);
                        }}
                      >
                        <td className="py-3 pr-4 font-mono text-xs font-semibold text-[var(--nf-text)]">
                          {bill.bill_number}
                        </td>
                        <td className="py-3 pr-4 text-[var(--nf-text)]">
                          {bill.formula_name}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="font-mono font-semibold text-[var(--nf-text)]">
                            {bill.flat_number}
                          </span>
                          {bill.building_name && (
                            <span className="ml-1.5 text-xs text-[var(--nf-text-muted)]">
                              · {bill.building_name}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[var(--nf-text-muted)]">
                          {bill.period_label}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono font-semibold text-[var(--nf-text)]">
                          {rowSum.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td
                          className="py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <NFButton
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedBill(bill);
                                setShowTrace(false);
                              }}
                            >
                              <Eye className="size-3.5" aria-hidden />
                              View
                            </NFButton>
                            <NFButton
                              variant="outline"
                              size="sm"
                              onClick={() => void handleDeleteBill(bill.id)}
                            >
                              <Trash2
                                className="size-3.5 text-[var(--nf-danger)]"
                                aria-hidden
                              />
                            </NFButton>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </NFCardBody>
      </NFCard>

      {/* Bill Detail Modal */}
      {selectedBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[var(--nf-radius)] border border-[var(--nf-border)] bg-[var(--nf-surface)] shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--nf-border)] px-5 py-4">
              <div>
                <p className="font-mono text-xs font-medium text-[var(--nf-text-muted)]">
                  {selectedBill.bill_number}
                </p>
                <h2 className="mt-0.5 text-base font-semibold text-[var(--nf-text)]">
                  {selectedBill.formula_name}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--nf-text-muted)]">
                  Flat {selectedBill.flat_number}
                  {selectedBill.building_name ? ` · ${selectedBill.building_name}` : ""}
                  {selectedBill.block_name ? ` · ${selectedBill.block_name}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBill(null)}
                className="rounded p-1 text-[var(--nf-text-muted)] hover:bg-[var(--nf-text)]/5 hover:text-[var(--nf-text)]"
                aria-label="Close bill detail"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="nf-scroll flex-1 space-y-5 overflow-y-auto p-5">
              {/* Metadata summary */}
              <div className="grid grid-cols-2 gap-3 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-background)] p-3 text-xs">
                <div>
                  <p className="text-[var(--nf-text-muted)]">Period</p>
                  <p className="mt-0.5 font-medium text-[var(--nf-text)]">
                    {selectedBill.period_label}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--nf-text-muted)]">Schedule</p>
                  <p className="mt-0.5 font-medium text-[var(--nf-text)]">
                    {formatSchedule(selectedBill)}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--nf-text-muted)]">Status</p>
                  <p className="mt-0.5 font-medium text-[var(--nf-text)]">
                    {selectedBill.status}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--nf-text-muted)]">Generated On</p>
                  <p className="mt-0.5 font-medium text-[var(--nf-text)]">
                    {new Date(selectedBill.created_at).toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Label / Value Breakdown */}
              <div className="overflow-hidden rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)]">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--nf-border)] bg-[var(--nf-background)] text-left text-xs font-medium uppercase tracking-wider text-[var(--nf-text-muted)]">
                      <th className="px-4 py-2.5">Label</th>
                      <th className="px-4 py-2.5 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--nf-border)]">
                    {(selectedBill.items ?? []).length === 0 ? (
                      <tr>
                        <td
                          colSpan={2}
                          className="px-4 py-6 text-center text-xs text-[var(--nf-text-muted)]"
                        >
                          No return items recorded for this bill.
                        </td>
                      </tr>
                    ) : (
                      selectedBill.items.map((item, idx) => (
                        <tr key={`${item.key}-${idx}`}>
                          <td className="px-4 py-3 text-[var(--nf-text)]">
                            {item.label || item.key}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-[var(--nf-text)]">
                            {formatDisplayValue(item.value)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[var(--nf-border)] bg-[var(--nf-background)] font-semibold">
                      <td className="px-4 py-3 text-[var(--nf-text)]">Total</td>
                      <td className="px-4 py-3 text-right font-mono text-base text-[var(--nf-text)]">
                        {detailTotal.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Collapsible Calculation Trace */}
              {(selectedBill.trace ?? []).length > 0 && (
                <div className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)]">
                  <button
                    type="button"
                    onClick={() => setShowTrace((v) => !v)}
                    className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-[var(--nf-text-muted)] hover:text-[var(--nf-text)]"
                  >
                    <span>Calculation Steps ({selectedBill.trace.length})</span>
                    {showTrace ? (
                      <ChevronDown className="size-3.5" />
                    ) : (
                      <ChevronRight className="size-3.5" />
                    )}
                  </button>
                  {showTrace && (
                    <ol className="space-y-1 border-t border-[var(--nf-border)] bg-[var(--nf-background)] px-4 py-2.5 font-mono text-[11px] text-[var(--nf-text)]">
                      {selectedBill.trace.map((line, i) => (
                        <li key={i}>
                          {i + 1}. {line}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-[var(--nf-border)] px-5 py-3">
              <NFButton variant="outline" size="sm" onClick={() => setSelectedBill(null)}>
                Close
              </NFButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
