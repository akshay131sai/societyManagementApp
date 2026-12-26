import {
  Calendar,
  Check,
  Link2,
  Play,
  ReceiptIndianRupee,
  Search,
  Trash2,
  X,
} from "lucide-react";
import * as React from "react";
import { useNavigate } from "react-router-dom";

import {
  NFButton,
  NFEmptyState,
  NFInput,
  NFSkeleton,
} from "@/components/nestflow/primitives";
import { ApiError, api } from "@/services/api";
import { cn } from "@/utils/cn";

interface BuildingOption {
  id: string;
  name: string;
}

interface BlockOption {
  id: string;
  name: string;
  building_id: string;
}

interface FlatOption {
  id: string;
  flat_number: string;
  building_id: string;
  block_id: string | null;
  flat_type: string | null;
}

interface PageResult<T> {
  items: T[];
  total: number;
}

export interface FormulaLinkV2 {
  id: string;
  formula_id: string;
  scope: "ALL" | "BUILDING" | "BLOCK" | "FLAT_TYPE" | "FLAT";
  building_id: string | null;
  block_id: string | null;
  flat_type: string | null;
  flat_ids: string[];
  duration_type: "MONTHLY" | "HALF_YEARLY" | "SPECIFIC_DAY";
  billing_day: number | null;
  specific_date: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  building_name: string | null;
  block_name: string | null;
  flat_numbers: string[];
}

interface LinkFormulaV2DialogProps {
  formulaId: string;
  formulaName: string;
  onClose: () => void;
}

function formatScope(link: FormulaLinkV2): string {
  switch (link.scope) {
    case "ALL":
      return "All Flats";
    case "BUILDING":
      return `Building: ${link.building_name ?? "Unknown"}`;
    case "BLOCK":
      return `Block: ${link.block_name ?? "Unknown"}${link.building_name ? ` (${link.building_name})` : ""}`;
    case "FLAT_TYPE":
      return `Flat Type: ${link.flat_type ?? "Unknown"}`;
    case "FLAT":
      return `Custom Flats (${link.flat_numbers.length || link.flat_ids.length}): ${
        link.flat_numbers.slice(0, 5).join(", ") || link.flat_ids.length + " selected"
      }${link.flat_numbers.length > 5 ? "…" : ""}`;
    default:
      return link.scope;
  }
}

function formatDuration(link: FormulaLinkV2): string {
  if (link.duration_type === "MONTHLY") {
    return `Monthly once · Day ${link.billing_day ?? 1}`;
  }
  if (link.duration_type === "HALF_YEARLY") {
    return `Six months once · Day ${link.billing_day ?? 1}`;
  }
  return `Specific day · ${link.specific_date ?? "Not set"}`;
}

export function LinkFormulaV2Dialog({
  formulaId,
  formulaName,
  onClose,
}: LinkFormulaV2DialogProps) {
  const navigate = useNavigate();

  const [loading, setLoading] = React.useState(true);
  const [links, setLinks] = React.useState<FormulaLinkV2[]>([]);
  const [buildings, setBuildings] = React.useState<BuildingOption[]>([]);
  const [blocks, setBlocks] = React.useState<BlockOption[]>([]);
  const [flats, setFlats] = React.useState<FlatOption[]>([]);

  const [scope, setScope] = React.useState<FormulaLinkV2["scope"]>("ALL");
  const [buildingId, setBuildingId] = React.useState("");
  const [blockId, setBlockId] = React.useState("");
  const [flatType, setFlatType] = React.useState("");
  const [selectedFlatIds, setSelectedFlatIds] = React.useState<string[]>([]);
  const [flatSearch, setFlatSearch] = React.useState("");

  const [durationType, setDurationType] =
    React.useState<FormulaLinkV2["duration_type"]>("MONTHLY");
  const [billingDay, setBillingDay] = React.useState("1");
  const [specificDate, setSpecificDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  const [submitting, setSubmitting] = React.useState(false);
  const [generatingId, setGeneratingId] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [linksRes, buildingsRes, blocksRes, flatsRes] = await Promise.all([
        api.get<FormulaLinkV2[]>(`/bill-builder-v2/formulas/${formulaId}/links`),
        api.get<BuildingOption[]>("/buildings"),
        api.get<BlockOption[]>("/blocks"),
        api.get<PageResult<FlatOption>>("/flats?limit=200"),
      ]);
      setLinks(linksRes);
      setBuildings(buildingsRes);
      setBlocks(blocksRes);
      setFlats(Array.isArray(flatsRes) ? flatsRes : (flatsRes?.items ?? []));
    } catch (e) {
      setMessage({
        type: "err",
        text: e instanceof ApiError ? e.message : "Could not load linking data.",
      });
    } finally {
      setLoading(false);
    }
  }, [formulaId]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const flatTypes = React.useMemo(() => {
    const set = new Set<string>();
    for (const f of flats) {
      if (f.flat_type && f.flat_type.trim()) set.add(f.flat_type.trim());
    }
    return Array.from(set).sort();
  }, [flats]);

  const buildingMap = React.useMemo(
    () => new Map(buildings.map((b) => [b.id, b.name])),
    [buildings],
  );

  const filteredBlocks = React.useMemo(() => {
    if (!buildingId) return blocks;
    return blocks.filter((blk) => blk.building_id === buildingId);
  }, [blocks, buildingId]);

  const filteredFlats = React.useMemo(() => {
    const q = flatSearch.trim().toLowerCase();
    return flats.filter((f) => {
      if (buildingId && f.building_id !== buildingId) return false;
      if (!q) return true;
      const bName = buildingMap.get(f.building_id) ?? "";
      return (
        f.flat_number.toLowerCase().includes(q) ||
        bName.toLowerCase().includes(q) ||
        (f.flat_type ?? "").toLowerCase().includes(q)
      );
    });
  }, [flats, buildingId, flatSearch, buildingMap]);

  const toggleFlat = (id: string) => {
    setSelectedFlatIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);
    try {
      const payload = {
        scope,
        building_id: scope === "BUILDING" || scope === "BLOCK" ? buildingId || null : null,
        block_id: scope === "BLOCK" ? blockId || null : null,
        flat_type: scope === "FLAT_TYPE" ? flatType || null : null,
        flat_ids: scope === "FLAT" ? selectedFlatIds : [],
        duration_type: durationType,
        billing_day:
          durationType === "MONTHLY" || durationType === "HALF_YEARLY"
            ? Number(billingDay)
            : null,
        specific_date: durationType === "SPECIFIC_DAY" ? specificDate || null : null,
      };
      await api.post<FormulaLinkV2>(
        `/bill-builder-v2/formulas/${formulaId}/links`,
        payload,
      );
      setMessage({ type: "ok", text: "Formula linked and scheduled successfully." });
      setSelectedFlatIds([]);
      await loadAll();
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof ApiError ? err.message : "Could not save formula link.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteLink = async (linkId: string) => {
    setMessage(null);
    try {
      await api.delete(`/bill-builder-v2/links/${linkId}`);
      setLinks((prev) => prev.filter((l) => l.id !== linkId));
      setMessage({ type: "ok", text: "Link removed." });
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof ApiError ? err.message : "Could not remove link.",
      });
    }
  };

  const handleGenerateBills = async (link: FormulaLinkV2) => {
    setMessage(null);
    setGeneratingId(link.id);
    try {
      const created = await api.post<unknown[]>(
        `/bill-builder-v2/links/${link.id}/generate-bills`,
        {},
      );
      setMessage({
        type: "ok",
        text: `Generated ${created.length} bill(s) in Bills V2.`,
      });
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof ApiError ? err.message : "Could not generate bills.",
      });
    } finally {
      setGeneratingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--nf-radius)] border border-[var(--nf-border)] bg-[var(--nf-surface)] shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--nf-border)] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Link2 className="size-4 text-[var(--nf-primary)]" aria-hidden />
              <h2 className="truncate text-base font-semibold text-[var(--nf-text)]">
                Link &amp; Schedule: {formulaName}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--nf-text-muted)]">
              Assign this formula to all flats, a building, a block, a flat type, or custom
              flats, and choose how often bills are created.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--nf-text-muted)] hover:bg-[var(--nf-text)]/5 hover:text-[var(--nf-text)]"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="nf-scroll flex-1 space-y-5 overflow-y-auto p-5">
          {message && (
            <div
              className={cn(
                "flex items-center justify-between gap-3 rounded-[var(--nf-radius-sm)] border px-3 py-2 text-xs",
                message.type === "ok"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
              )}
            >
              <span>{message.text}</span>
              {message.type === "ok" && message.text.includes("Bills V2") && (
                <NFButton
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onClose();
                    navigate("/app/bills-v2");
                  }}
                >
                  <ReceiptIndianRupee className="size-3.5" aria-hidden />
                  Open Bills V2
                </NFButton>
              )}
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              <NFSkeleton className="h-10 rounded-[var(--nf-radius-sm)]" />
              <NFSkeleton className="h-24 rounded-[var(--nf-radius-sm)]" />
            </div>
          ) : (
            <>
              {/* Create new link form */}
              <form
                onSubmit={(e) => void handleSaveLink(e)}
                className="space-y-4 rounded-[var(--nf-radius)] border border-[var(--nf-border)] bg-[var(--nf-background)] p-4"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--nf-text-muted)]">
                  New Link &amp; Schedule
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[var(--nf-text)]">
                      Target Scope
                    </label>
                    <select
                      value={scope}
                      onChange={(e) => {
                        setScope(e.target.value as FormulaLinkV2["scope"]);
                        setBlockId("");
                      }}
                      className="h-9 w-full rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] px-2.5 text-sm text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
                    >
                      <option value="ALL">All Flats</option>
                      <option value="BUILDING">Specific Building</option>
                      <option value="BLOCK">Specific Block</option>
                      <option value="FLAT_TYPE">Group by Flat Type</option>
                      <option value="FLAT">Custom Flat(s)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[var(--nf-text)]">
                      Duration / Schedule
                    </label>
                    <select
                      value={durationType}
                      onChange={(e) =>
                        setDurationType(e.target.value as FormulaLinkV2["duration_type"])
                      }
                      className="h-9 w-full rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] px-2.5 text-sm text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
                    >
                      <option value="MONTHLY">Monthly once</option>
                      <option value="HALF_YEARLY">Six months once</option>
                      <option value="SPECIFIC_DAY">Specific day</option>
                    </select>
                  </div>
                </div>

                {/* Scope-dependent dropdowns */}
                {(scope === "BUILDING" || scope === "BLOCK" || scope === "FLAT") && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-[var(--nf-text)]">
                        {scope === "FLAT" ? "Filter by Building (optional)" : "Building"}
                      </label>
                      <select
                        value={buildingId}
                        onChange={(e) => {
                          setBuildingId(e.target.value);
                          setBlockId("");
                        }}
                        className="h-9 w-full rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] px-2.5 text-sm text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
                      >
                        <option value="">
                          {scope === "FLAT" ? "All Buildings" : "Select a building…"}
                        </option>
                        {buildings.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {scope === "BLOCK" && (
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[var(--nf-text)]">
                          Block
                        </label>
                        <select
                          value={blockId}
                          onChange={(e) => setBlockId(e.target.value)}
                          className="h-9 w-full rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] px-2.5 text-sm text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
                        >
                          <option value="">Select a block…</option>
                          {filteredBlocks.map((blk) => (
                            <option key={blk.id} value={blk.id}>
                              {blk.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {scope === "FLAT_TYPE" && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[var(--nf-text)]">
                      Flat Type
                    </label>
                    <select
                      value={flatType}
                      onChange={(e) => setFlatType(e.target.value)}
                      className="h-9 w-full rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] px-2.5 text-sm text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
                    >
                      <option value="">Select a flat type…</option>
                      {flatTypes.map((ft) => (
                        <option key={ft} value={ft}>
                          {ft}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Custom Flat multi-select checklist */}
                {scope === "FLAT" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[var(--nf-text)]">
                        Select Custom Flat(s) ({selectedFlatIds.length} selected)
                      </label>
                      {selectedFlatIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedFlatIds([])}
                          className="text-[11px] font-medium text-[var(--nf-primary)] hover:underline"
                        >
                          Clear selection
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--nf-text-muted)]"
                        aria-hidden
                      />
                      <NFInput
                        value={flatSearch}
                        onChange={(e) => setFlatSearch(e.target.value)}
                        placeholder="Search flat number, building, or type…"
                        className="h-8 pl-8 text-xs"
                      />
                    </div>
                    <div className="nf-scroll grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] p-2 sm:grid-cols-3">
                      {filteredFlats.length === 0 ? (
                        <p className="col-span-full py-4 text-center text-xs text-[var(--nf-text-muted)]">
                          No matching flats found.
                        </p>
                      ) : (
                        filteredFlats.map((flat) => {
                          const checked = selectedFlatIds.includes(flat.id);
                          return (
                            <button
                              key={flat.id}
                              type="button"
                              onClick={() => toggleFlat(flat.id)}
                              className={cn(
                                "flex items-center gap-2 rounded border px-2 py-1.5 text-left text-xs transition-colors",
                                checked
                                  ? "border-[var(--nf-primary)] bg-[var(--nf-primary-subtle)] text-[var(--nf-text)]"
                                  : "border-[var(--nf-border)] hover:bg-[var(--nf-background)] text-[var(--nf-text)]",
                              )}
                            >
                              <span
                                className={cn(
                                  "flex size-3.5 shrink-0 items-center justify-center rounded border",
                                  checked
                                    ? "border-[var(--nf-primary)] bg-[var(--nf-primary)] text-white"
                                    : "border-[var(--nf-border)]",
                                )}
                              >
                                {checked && <Check className="size-2.5" />}
                              </span>
                              <span className="min-w-0 truncate">
                                <span className="font-mono font-semibold">
                                  {flat.flat_number}
                                </span>
                                {buildingMap.get(flat.building_id) && (
                                  <span className="ml-1 text-[10px] text-[var(--nf-text-muted)]">
                                    · {buildingMap.get(flat.building_id)}
                                  </span>
                                )}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* Duration-specific day/date input */}
                {durationType === "MONTHLY" || durationType === "HALF_YEARLY" ? (
                  <div className="max-w-xs space-y-1">
                    <label className="text-xs font-medium text-[var(--nf-text)]">
                      Billing Day of Month (1–31)
                    </label>
                    <NFInput
                      type="number"
                      min={1}
                      max={31}
                      value={billingDay}
                      onChange={(e) => setBillingDay(e.target.value)}
                      className="h-9 text-sm"
                      required
                    />
                    <p className="text-[11px] text-[var(--nf-text-muted)]">
                      {durationType === "MONTHLY"
                        ? "Bills will be scheduled every month on this day."
                        : "Bills will be scheduled once every 6 months on this day."}
                    </p>
                  </div>
                ) : (
                  <div className="max-w-xs space-y-1">
                    <label className="text-xs font-medium text-[var(--nf-text)]">
                      Specific Date
                    </label>
                    <NFInput
                      type="date"
                      value={specificDate}
                      onChange={(e) => setSpecificDate(e.target.value)}
                      className="h-9 text-sm"
                      required
                    />
                  </div>
                )}

                <div className="flex justify-end">
                  <NFButton type="submit" size="sm" disabled={submitting}>
                    <Link2 className="size-3.5" aria-hidden />
                    {submitting ? "Saving…" : "Save Link"}
                  </NFButton>
                </div>
              </form>

              {/* Existing Links */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--nf-text-muted)]">
                  Linked Targets ({links.length})
                </p>
                {links.length === 0 ? (
                  <NFEmptyState
                    icon={<Calendar className="size-5" />}
                    title="No links yet"
                    description="Link this formula to a building, block, flat type, or custom flats above."
                  />
                ) : (
                  <div className="space-y-2">
                    {links.map((link) => (
                      <div
                        key={link.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-[var(--nf-text)]">
                            {formatScope(link)}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--nf-text-muted)]">
                            {formatDuration(link)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <NFButton
                            size="sm"
                            disabled={generatingId === link.id}
                            onClick={() => void handleGenerateBills(link)}
                          >
                            <Play className="size-3.5" aria-hidden />
                            {generatingId === link.id ? "Generating…" : "Generate Bills"}
                          </NFButton>
                          <NFButton
                            variant="outline"
                            size="sm"
                            onClick={() => void handleDeleteLink(link.id)}
                          >
                            <Trash2 className="size-3.5 text-[var(--nf-danger)]" aria-hidden />
                          </NFButton>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--nf-border)] px-5 py-3">
          <NFButton
            variant="outline"
            size="sm"
            onClick={() => {
              onClose();
              navigate("/app/bills-v2");
            }}
          >
            <ReceiptIndianRupee className="size-3.5" aria-hidden />
            View Bills V2
          </NFButton>
          <NFButton variant="outline" size="sm" onClick={onClose}>
            Close
          </NFButton>
        </div>
      </div>
    </div>
  );
}
