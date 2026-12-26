/**
 * Assigns a bill template to flats using the backend's scope-based rules
 * (`ALL`, `BUILDING`, `BLOCK`, `FLAT_TYPE`, `FLAT`). Most specific scope wins;
 * `priority` breaks ties.
 */

import { Plus, Trash2 } from "lucide-react";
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
import type {
  AssignmentScope,
  Block,
  Building,
  Flat,
  TemplateAssignment,
} from "@/types";

const SCOPE_OPTIONS: { value: AssignmentScope; label: string }[] = [
  { value: "ALL", label: "All active flats" },
  { value: "BUILDING", label: "Building" },
  { value: "BLOCK", label: "Block" },
  { value: "FLAT_TYPE", label: "Flat type" },
  { value: "FLAT", label: "Specific flat" },
];

export function TemplateAssignmentsCard({
  templateId,
  assignments,
  flats,
  onChanged,
}: {
  templateId?: string;
  assignments: TemplateAssignment[];
  flats: Flat[];
  onChanged: (next: TemplateAssignment[]) => void;
}) {
  const [buildings, setBuildings] = React.useState<Building[]>([]);
  const [blocks, setBlocks] = React.useState<Block[]>([]);

  const [scope, setScope] = React.useState<AssignmentScope>("ALL");
  const [buildingId, setBuildingId] = React.useState("");
  const [blockId, setBlockId] = React.useState("");
  const [flatType, setFlatType] = React.useState("");
  const [flatId, setFlatId] = React.useState("");
  const [priority, setPriority] = React.useState("0");

  const [busy, setBusy] = React.useState(false);
  const [removingId, setRemovingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!templateId) return;
    let active = true;
    Promise.all([
      api.get<Building[]>("/buildings"),
      api.get<Block[]>("/blocks"),
    ])
      .then(([b, blk]) => {
        if (!active) return;
        setBuildings(b);
        setBlocks(blk);
        setBuildingId((cur) => cur || b[0]?.id || "");
        setBlockId((cur) => cur || blk[0]?.id || "");
      })
      .catch(() => {
        /* ignore — selects will stay empty and surface via form validation */
      });
    return () => {
      active = false;
    };
  }, [templateId]);

  React.useEffect(() => {
    setFlatId((cur) => cur || flats[0]?.id || "");
  }, [flats]);

  const flatTypes = React.useMemo(() => {
    const set = new Set<string>();
    for (const f of flats) {
      if (f.flat_type) set.add(f.flat_type);
    }
    return Array.from(set).sort();
  }, [flats]);

  const buildingMap = React.useMemo(
    () => new Map(buildings.map((b) => [b.id, b])),
    [buildings],
  );
  const blockMap = React.useMemo(
    () => new Map(blocks.map((b) => [b.id, b])),
    [blocks],
  );
  const flatMap = React.useMemo(
    () => new Map(flats.map((f) => [f.id, f])),
    [flats],
  );

  function describeAssignment(a: TemplateAssignment): { scope: string; target: string } {
    switch (a.scope) {
      case "ALL":
        return { scope: "All", target: "All active flats" };
      case "BUILDING": {
        const b = a.building_id ? buildingMap.get(a.building_id) : undefined;
        return { scope: "Building", target: b ? b.name : (a.building_id ?? "—") };
      }
      case "BLOCK": {
        const blk = a.block_id ? blockMap.get(a.block_id) : undefined;
        const label = blk
          ? blk.building_name
            ? `${blk.building_name} · ${blk.name}`
            : blk.name
          : (a.block_id ?? "—");
        return { scope: "Block", target: label };
      }
      case "FLAT_TYPE":
        return { scope: "Flat type", target: a.flat_type ?? "—" };
      case "FLAT": {
        const f = a.flat_id ? flatMap.get(a.flat_id) : undefined;
        return {
          scope: "Flat",
          target: f ? `Flat ${f.flat_number}` : (a.flat_id ?? "—"),
        };
      }
    }
  }

  function canAdd(): boolean {
    if (!templateId || busy) return false;
    switch (scope) {
      case "ALL":
        return true;
      case "BUILDING":
        return Boolean(buildingId);
      case "BLOCK":
        return Boolean(blockId);
      case "FLAT_TYPE":
        return flatType.trim().length > 0;
      case "FLAT":
        return Boolean(flatId);
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!templateId || !canAdd()) return;
    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        template_id: templateId,
        scope,
        priority: Math.max(0, Math.min(1000, Number.parseInt(priority, 10) || 0)),
      };
      if (scope === "BUILDING") payload.building_id = buildingId;
      if (scope === "BLOCK") payload.block_id = blockId;
      if (scope === "FLAT_TYPE") payload.flat_type = flatType.trim();
      if (scope === "FLAT") payload.flat_id = flatId;

      const created = await api.post<TemplateAssignment>("/bill-assignments", payload);
      onChanged([...assignments, created]);
      setFlatType("");
      setPriority("0");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add assignment.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setRemovingId(id);
    setError(null);
    try {
      await api.delete(`/bill-assignments/${id}`);
      onChanged(assignments.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove assignment.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <NFCard>
      <NFCardHeader
        title="Applies to"
        description="Which flats are billed under this template. Most specific scope wins."
      />
      <NFCardBody className="space-y-3">
        {!templateId ? (
          <p className="text-[12px] text-[var(--nf-text-muted)]">
            Create this template first, then assign it to all flats, a building, a block, a flat
            type, or specific flats.
          </p>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/30 bg-[var(--nf-danger-subtle)] px-3 py-2 text-[12px] text-[var(--nf-danger)]"
              >
                {error}
              </div>
            )}

            {assignments.length === 0 ? (
              <p className="rounded-[var(--nf-radius-sm)] border border-dashed border-[var(--nf-border)] px-3 py-2.5 text-[12px] text-[var(--nf-text-muted)]">
                No rules assigned yet. If no template has assignments, billing runs apply to all
                active flats.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--nf-border)] rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)]">
                {assignments.map((a) => {
                  const info = describeAssignment(a);
                  return (
                    <li key={a.id} className="flex items-center gap-2 px-3 py-2 text-[12px]">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-[var(--nf-text)]">{info.target}</p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <NFStatusBadge status={info.scope} tone="info" />
                          {a.priority > 0 && (
                            <span className="text-[11px] text-[var(--nf-text-muted)]">
                              P{a.priority}
                            </span>
                          )}
                        </div>
                      </div>
                      <NFButton
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${info.target}`}
                        disabled={removingId === a.id}
                        onClick={() => handleDelete(a.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </NFButton>
                    </li>
                  );
                })}
              </ul>
            )}

            <form onSubmit={handleAdd} className="space-y-2.5 border-t border-[var(--nf-border)] pt-3">
              <NFField label="Add scope" htmlFor="asgn-scope">
                <NFSelect
                  id="asgn-scope"
                  value={scope}
                  onChange={(e) => setScope(e.target.value as AssignmentScope)}
                >
                  {SCOPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </NFSelect>
              </NFField>

              {scope === "BUILDING" && (
                <NFField label="Building" htmlFor="asgn-building">
                  <NFSelect
                    id="asgn-building"
                    value={buildingId}
                    onChange={(e) => setBuildingId(e.target.value)}
                  >
                    {buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </NFSelect>
                </NFField>
              )}

              {scope === "BLOCK" && (
                <NFField label="Block" htmlFor="asgn-block">
                  <NFSelect
                    id="asgn-block"
                    value={blockId}
                    onChange={(e) => setBlockId(e.target.value)}
                  >
                    {blocks.map((blk) => (
                      <option key={blk.id} value={blk.id}>
                        {blk.building_name ? `${blk.building_name} · ${blk.name}` : blk.name}
                      </option>
                    ))}
                  </NFSelect>
                </NFField>
              )}

              {scope === "FLAT_TYPE" && (
                <NFField label="Flat type" htmlFor="asgn-flat-type">
                  <NFInput
                    id="asgn-flat-type"
                    list="asgn-flat-types"
                    placeholder="e.g. 2BHK"
                    value={flatType}
                    onChange={(e) => setFlatType(e.target.value)}
                  />
                  <datalist id="asgn-flat-types">
                    {flatTypes.map((ft) => (
                      <option key={ft} value={ft} />
                    ))}
                  </datalist>
                </NFField>
              )}

              {scope === "FLAT" && (
                <NFField label="Flat" htmlFor="asgn-flat">
                  <NFSelect
                    id="asgn-flat"
                    value={flatId}
                    onChange={(e) => setFlatId(e.target.value)}
                  >
                    {flats.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.flat_number}
                        {f.flat_type ? ` · ${f.flat_type}` : ""}
                      </option>
                    ))}
                  </NFSelect>
                </NFField>
              )}

              <div className="flex items-end gap-2">
                <div className="w-24 shrink-0">
                  <NFField label="Priority" htmlFor="asgn-priority">
                    <NFInput
                      id="asgn-priority"
                      type="number"
                      min={0}
                      max={1000}
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                    />
                  </NFField>
                </div>
                <NFButton type="submit" size="sm" className="flex-1" loading={busy} disabled={!canAdd()}>
                  <Plus /> Add rule
                </NFButton>
              </div>
            </form>
          </>
        )}
      </NFCardBody>
    </NFCard>
  );
}
