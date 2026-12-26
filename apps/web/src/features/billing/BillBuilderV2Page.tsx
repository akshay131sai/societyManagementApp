import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  addEdge,
  getBezierPath,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  ArrowLeft,
  ArrowRight,
  Braces,
  Calendar,
  Check,
  Copy,
  Flag,
  FolderOpen,
  GitBranch,
  Link2,
  List,
  Play,
  Plus,
  ReceiptIndianRupee,
  Save,
  Search,
  Sigma,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import * as React from "react";
import { useNavigate } from "react-router-dom";

import { LinkFormulaV2Dialog } from "@/features/billing/LinkFormulaV2Dialog";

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
import type { FieldSpec } from "@/types";
import { cn } from "@/utils/cn";

/* -------------------------------------------------------------------------- */
/* Node Data & Custom Flow Nodes                                              */
/* -------------------------------------------------------------------------- */

export interface ReturnPair {
  id: string;
  key: string;
  label?: string;
  mode: "calculated" | "hardcoded";
  value: string;
}

type FlowNodeKind = "start" | "operation" | "condition" | "return" | "end";

type FlowNodeData = {
  kind: FlowNodeKind;
  // Operation node
  targetVar?: string;
  leftOperand?: string;
  operator?: string;
  rightOperand?: string;
  // Condition node
  condition?: string;
  // Return node
  returnPairs?: ReturnPair[];
  // Runtime callbacks & context
  selectedKeys?: string[];
  availableVars?: string[];
  onUpdate?: (id: string, patch: Partial<FlowNodeData>) => void;
  onDelete?: (id: string) => void;
};

type FlowNode = Node<FlowNodeData, "flowNode">;

function FlowNodeComponent({ id, data, selected }: NodeProps<FlowNode>) {
  const { kind } = data;
  const isStart = kind === "start";
  const isOp = kind === "operation";
  const isCond = kind === "condition";
  const isReturn = kind === "return";
  const isEnd = kind === "end";

  const update = (patch: Partial<FlowNodeData>) => data.onUpdate?.(id, patch);

  const pairs = data.returnPairs ?? [];

  const updatePair = (pairId: string, patch: Partial<ReturnPair>) => {
    update({
      returnPairs: pairs.map((p) => (p.id === pairId ? { ...p, ...patch } : p)),
    });
  };

  const addPair = () => {
    update({
      returnPairs: [
        ...pairs,
        {
          id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          key: "",
          label: "",
          mode: "calculated",
          value: "",
        },
      ],
    });
  };

  const removePair = (pairId: string) => {
    update({ returnPairs: pairs.filter((p) => p.id !== pairId) });
  };

  return (
    <div
      className={cn(
        "rounded-[var(--nf-radius)] border bg-[var(--nf-surface)] p-3 shadow-sm transition-colors",
        selected
          ? "border-[var(--nf-primary)] ring-2 ring-[var(--nf-primary)]/20"
          : "border-[var(--nf-border)]",
        isStart && "min-w-[180px] border-l-4 border-l-emerald-500",
        isOp && "min-w-[260px] border-l-4 border-l-blue-500",
        isCond && "min-w-[240px] border-l-4 border-l-amber-500",
        isReturn && "min-w-[320px] border-l-4 border-l-purple-500",
        isEnd && "min-w-[140px] border-l-4 border-l-rose-500",
      )}
    >
      {/* Incoming Handle (all except Start) */}
      {!isStart && (
        <Handle
          type="target"
          position={Position.Left}
          className="!size-3 !border-2 !border-[var(--nf-surface)] !bg-[var(--nf-primary)]"
        />
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {isStart && <Play className="size-3.5 text-emerald-500" aria-hidden />}
          {isOp && <Sigma className="size-3.5 text-blue-500" aria-hidden />}
          {isCond && <GitBranch className="size-3.5 text-amber-500" aria-hidden />}
          {isReturn && <Braces className="size-3.5 text-purple-500" aria-hidden />}
          {isEnd && <Flag className="size-3.5 text-rose-500" aria-hidden />}
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--nf-text)]">
            {isStart && "Start"}
            {isOp && "Operation"}
            {isCond && "If / Else"}
            {isReturn && "Return JSON"}
            {isEnd && "End"}
          </span>
        </div>

        {!isStart && !isEnd && data.onDelete && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              data.onDelete?.(id);
            }}
            className="rounded p-0.5 text-[var(--nf-text-muted)] hover:bg-[var(--nf-danger-subtle)] hover:text-[var(--nf-danger)]"
            aria-label="Delete node"
          >
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>

      {/* Start Body */}
      {isStart && (
        <div className="mt-2 space-y-1">
          <p className="text-[11px] text-[var(--nf-text-muted)]">
            Input variables ({data.selectedKeys?.length ?? 0}):
          </p>
          <div className="flex max-w-[200px] flex-wrap gap-1">
            {(data.selectedKeys ?? []).slice(0, 4).map((k) => (
              <code
                key={k}
                className="truncate rounded bg-[var(--nf-background)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--nf-text)]"
              >
                {k}
              </code>
            ))}
            {(data.selectedKeys?.length ?? 0) > 4 && (
              <span className="text-[10px] text-[var(--nf-text-muted)]">
                +{(data.selectedKeys?.length ?? 0) - 4} more
              </span>
            )}
          </div>
        </div>
      )}

      {/* Operation Body */}
      {isOp && (
        <div className="nodrag mt-2 space-y-2">
          <div className="flex items-center gap-1.5">
            <span className="w-10 text-[10px] font-medium text-[var(--nf-text-muted)]">
              Save as
            </span>
            <input
              type="text"
              value={data.targetVar ?? "result"}
              onChange={(e) => update({ targetVar: e.target.value })}
              placeholder="var_name"
              className="flex-1 rounded border border-[var(--nf-border)] bg-[var(--nf-background)] px-2 py-1 font-mono text-xs text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-[1fr_56px_1fr] gap-1.5">
            <input
              type="text"
              value={data.leftOperand ?? ""}
              onChange={(e) => update({ leftOperand: e.target.value })}
              placeholder="var / num"
              className="w-full rounded border border-[var(--nf-border)] bg-[var(--nf-background)] px-2 py-1 font-mono text-xs text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
            />
            <select
              value={data.operator ?? "*"}
              onChange={(e) => update({ operator: e.target.value })}
              className="w-full rounded border border-[var(--nf-border)] bg-[var(--nf-background)] px-1 py-1 text-center font-mono text-xs font-semibold text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
            >
              <option value="+">+</option>
              <option value="-">-</option>
              <option value="*">×</option>
              <option value="/">÷</option>
              <option value="%">%</option>
            </select>
            <input
              type="text"
              value={data.rightOperand ?? ""}
              onChange={(e) => update({ rightOperand: e.target.value })}
              placeholder="var / num"
              className="w-full rounded border border-[var(--nf-border)] bg-[var(--nf-background)] px-2 py-1 font-mono text-xs text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
            />
          </div>
          <p className="rounded bg-[var(--nf-background)] px-2 py-1 font-mono text-[10px] text-[var(--nf-text-muted)]">
            {data.targetVar || "result"} = {data.leftOperand || "a"} {data.operator || "*"}{" "}
            {data.rightOperand || "b"}
          </p>
        </div>
      )}

      {/* Condition Body */}
      {isCond && (
        <div className="nodrag mt-2 space-y-2">
          <input
            type="text"
            value={data.condition ?? ""}
            onChange={(e) => update({ condition: e.target.value })}
            placeholder="e.g. area_sqft > 1200"
            className="w-full rounded border border-[var(--nf-border)] bg-[var(--nf-background)] px-2 py-1 font-mono text-xs text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
          />
          <div className="space-y-1 text-right text-[10px] font-medium">
            <div className="flex items-center justify-end gap-1.5 text-emerald-600 dark:text-emerald-400">
              TRUE <span className="size-2 rounded-full bg-emerald-500" />
            </div>
            <div className="flex items-center justify-end gap-1.5 text-rose-600 dark:text-rose-400">
              FALSE <span className="size-2 rounded-full bg-rose-500" />
            </div>
          </div>
        </div>
      )}

      {/* Return JSON Body */}
      {isReturn && (
        <div className="nodrag mt-2 space-y-2">
          {pairs.map((p) => (
            <div
              key={p.id}
              className="space-y-1 rounded border border-[var(--nf-border)]/70 bg-[var(--nf-background)]/40 p-1.5"
            >
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={p.key}
                  onChange={(e) => updatePair(p.id, { key: e.target.value })}
                  placeholder="key"
                  className="w-24 rounded border border-[var(--nf-border)] bg-[var(--nf-background)] px-1.5 py-1 font-mono text-[11px] text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  value={p.label ?? ""}
                  onChange={(e) => updatePair(p.id, { label: e.target.value })}
                  placeholder="label (e.g. Total Amount)"
                  className="min-w-0 flex-1 rounded border border-[var(--nf-border)] bg-[var(--nf-background)] px-1.5 py-1 text-[11px] text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => removePair(p.id)}
                  className="rounded p-0.5 text-[var(--nf-text-muted)] hover:text-[var(--nf-danger)]"
                  aria-label="Remove field"
                >
                  <X className="size-3" />
                </button>
              </div>
              <div className="flex items-center gap-1">
                <select
                  value={p.mode}
                  onChange={(e) =>
                    updatePair(p.id, { mode: e.target.value as "calculated" | "hardcoded" })
                  }
                  className="rounded border border-[var(--nf-border)] bg-[var(--nf-background)] px-1 py-1 text-[10px] text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
                >
                  <option value="calculated">Calc</option>
                  <option value="hardcoded">Fixed</option>
                </select>
                <input
                  type="text"
                  list={p.mode === "calculated" ? `vars-${id}` : undefined}
                  value={p.value}
                  onChange={(e) => updatePair(p.id, { value: e.target.value })}
                  placeholder={p.mode === "calculated" ? "save_as var" : "value"}
                  className="min-w-0 flex-1 rounded border border-[var(--nf-border)] bg-[var(--nf-background)] px-1.5 py-1 font-mono text-[11px] text-[var(--nf-text)] focus:border-[var(--nf-primary)] focus:outline-none"
                />
                {p.mode === "calculated" && (
                  <datalist id={`vars-${id}`}>
                    {(data.availableVars ?? []).map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={addPair}
            className="flex w-full items-center justify-center gap-1 rounded border border-dashed border-[var(--nf-border)] py-1 text-[10px] font-medium text-[var(--nf-text-muted)] hover:border-[var(--nf-primary)] hover:text-[var(--nf-primary)]"
          >
            <Plus className="size-3" /> Add return field
          </button>
        </div>
      )}

      {/* End Body */}
      {isEnd && (
        <p className="mt-1 text-[11px] text-[var(--nf-text-muted)]">
          Calculation finished
        </p>
      )}

      {/* Outgoing Handles */}
      {(isStart || isOp || isReturn) && (
        <Handle
          type="source"
          position={Position.Right}
          className="!size-3 !border-2 !border-[var(--nf-surface)] !bg-[var(--nf-primary)]"
        />
      )}

      {isCond && (
        <>
          <Handle
            type="source"
            id="true"
            position={Position.Right}
            style={{ top: "64%" }}
            className="!size-3 !border-2 !border-[var(--nf-surface)] !bg-emerald-500"
          />
          <Handle
            type="source"
            id="false"
            position={Position.Right}
            style={{ top: "86%" }}
            className="!size-3 !border-2 !border-[var(--nf-surface)] !bg-rose-500"
          />
        </>
      )}
    </div>
  );
}

const nodeTypes = {
  flowNode: FlowNodeComponent,
};

type DeletableEdgeData = {
  onDeleteEdge?: (id: string) => void;
};

type DeletableEdge = Edge<DeletableEdgeData, "deletable">;

function DeletableEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  data,
  selected,
}: EdgeProps<DeletableEdge>) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          ...style,
          stroke: selected ? "var(--nf-primary)" : undefined,
          strokeWidth: selected ? 2.5 : undefined,
        }}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: "absolute",
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: "all",
          }}
          className="nodrag nopan"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              data?.onDeleteEdge?.(id);
            }}
            title="Delete connection"
            aria-label="Delete connection"
            className="flex size-5 items-center justify-center rounded-full border border-[var(--nf-border)] bg-[var(--nf-surface)] text-[var(--nf-text-muted)] shadow-sm transition-colors hover:border-[var(--nf-danger)] hover:bg-[var(--nf-danger-subtle)] hover:text-[var(--nf-danger)]"
          >
            <X className="size-3" />
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const edgeTypes = {
  deletable: DeletableEdgeComponent,
};

/* -------------------------------------------------------------------------- */
/* Flow Test Runner                                                           */
/* -------------------------------------------------------------------------- */

function resolveValue(token: string, scope: Record<string, unknown>): unknown {
  const trimmed = token.trim();
  if (!trimmed) return 0;
  if (trimmed in scope) return scope[trimmed];
  const num = Number(trimmed);
  if (!Number.isNaN(num)) return num;
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  return trimmed.replace(/^['"]|['"]$/g, "");
}

function evalCondition(expr: string, scope: Record<string, unknown>): boolean {
  const match = expr.trim().match(/^(.+?)\s*(===|!==|>=|<=|==|!=|>|<)\s*(.+)$/);
  if (!match) return Boolean(resolveValue(expr, scope));
  const [, rawL, op, rawR] = match;
  const l = resolveValue(rawL, scope);
  const r = resolveValue(rawR, scope);
  const nl = Number(l);
  const nr = Number(r);
  const bothNum = !Number.isNaN(nl) && !Number.isNaN(nr) && l !== "" && r !== "";
  switch (op) {
    case ">":
      return bothNum ? nl > nr : String(l) > String(r);
    case "<":
      return bothNum ? nl < nr : String(l) < String(r);
    case ">=":
      return bothNum ? nl >= nr : String(l) >= String(r);
    case "<=":
      return bothNum ? nl <= nr : String(l) <= String(r);
    case "==":
    case "===":
      return bothNum ? nl === nr : String(l) === String(r);
    case "!=":
    case "!==":
      return bothNum ? nl !== nr : String(l) !== String(r);
    default:
      return false;
  }
}

function runFlowTest(
  nodes: FlowNode[],
  edges: Edge[],
  inputs: Record<string, string>,
): { output: Record<string, unknown>; trace: string[]; scope: Record<string, unknown> } {
  const scope: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(inputs)) {
    const num = Number(v);
    scope[k] = v.trim() !== "" && !Number.isNaN(num) ? num : v;
  }

  const trace: string[] = [];
  let output: Record<string, unknown> = {};
  const startNode = nodes.find((n) => n.data.kind === "start");
  if (!startNode) return { output, trace, scope };

  const executed = new Set<string>();
  const deferredReturns: FlowNode[] = [];
  let endNode: FlowNode | undefined;

  const visit = (node: FlowNode) => {
    if (executed.has(node.id)) return;
    const { kind } = node.data;

    if (kind === "return") {
      if (!deferredReturns.some((n) => n.id === node.id)) {
        deferredReturns.push(node);
      }
      return;
    }

    if (kind === "end") {
      endNode = node;
      return;
    }

    executed.add(node.id);

    if (kind === "start") {
      trace.push("Start");
      const nextEdges = edges.filter((e) => e.source === node.id);
      for (const edge of nextEdges) {
        const next = nodes.find((n) => n.id === edge.target);
        if (next) visit(next);
      }
      return;
    }

    if (kind === "operation") {
      const target = (node.data.targetVar || "result").trim();
      const l = Number(resolveValue(node.data.leftOperand || "0", scope));
      const r = Number(resolveValue(node.data.rightOperand || "0", scope));
      const op = node.data.operator || "+";
      let res = 0;
      if (op === "+") res = l + r;
      else if (op === "-") res = l - r;
      else if (op === "*") res = l * r;
      else if (op === "/") res = r === 0 ? 0 : l / r;
      else if (op === "%") res = (l * r) / 100;
      scope[target] = Number.isFinite(res) ? Math.round(res * 10000) / 10000 : 0;
      trace.push(`${target} = ${l} ${op} ${r} → ${scope[target]}`);
      const nextEdges = edges.filter((e) => e.source === node.id);
      for (const edge of nextEdges) {
        const next = nodes.find((n) => n.id === edge.target);
        if (next) visit(next);
      }
      return;
    }

    if (kind === "condition") {
      const cond = node.data.condition || "";
      const passed = evalCondition(cond, scope);
      trace.push(`If (${cond || "empty"}) → ${passed ? "TRUE" : "FALSE"}`);
      const handleId = passed ? "true" : "false";
      const nextEdges = edges.filter(
        (e) => e.source === node.id && e.sourceHandle === handleId,
      );
      for (const edge of nextEdges) {
        const next = nodes.find((n) => n.id === edge.target);
        if (next) visit(next);
      }
    }
  };

  visit(startNode);

  for (const retNode of deferredReturns) {
    if (executed.has(retNode.id)) continue;
    executed.add(retNode.id);
    const obj: Record<string, { label: string; value: unknown }> = {};
    for (const p of retNode.data.returnPairs ?? []) {
      const k = p.key.trim();
      if (!k) continue;
      let resolvedValue: unknown;
      if (p.mode === "calculated") {
        resolvedValue = resolveValue(p.value, scope);
      } else {
        const num = Number(p.value);
        if (p.value.trim() !== "" && !Number.isNaN(num)) resolvedValue = num;
        else if (p.value === "true" || p.value === "false") resolvedValue = p.value === "true";
        else resolvedValue = p.value;
      }
      obj[k] = {
        label: (p.label ?? "").trim() || k,
        value: resolvedValue,
      };
    }
    output = obj;
    trace.push(
      `Return JSON (${Object.keys(obj).length} field${Object.keys(obj).length === 1 ? "" : "s"})`,
    );
    const nextEdges = edges.filter((e) => e.source === retNode.id);
    for (const edge of nextEdges) {
      const next = nodes.find((n) => n.id === edge.target);
      if (next && next.data.kind === "end") endNode = next;
    }
  }

  if (endNode) {
    trace.push("End");
  }

  return { output, trace, scope };
}

/* -------------------------------------------------------------------------- */
/* Initial Flow                                                               */
/* -------------------------------------------------------------------------- */

const INITIAL_NODES: FlowNode[] = [
  {
    id: "start",
    type: "flowNode",
    position: { x: 40, y: 180 },
    data: { kind: "start" },
  },
  {
    id: "op-1",
    type: "flowNode",
    position: { x: 280, y: 165 },
    data: {
      kind: "operation",
      targetVar: "base_amount",
      leftOperand: "",
      operator: "*",
      rightOperand: "2",
    },
  },
  {
    id: "return-1",
    type: "flowNode",
    position: { x: 600, y: 165 },
    data: {
      kind: "return",
      returnPairs: [
        { id: "r-1", key: "total", label: "Total Amount", mode: "calculated", value: "base_amount" },
        { id: "r-2", key: "currency", label: "Currency", mode: "hardcoded", value: "INR" },
      ],
    },
  },
  {
    id: "end",
    type: "flowNode",
    position: { x: 960, y: 190 },
    data: { kind: "end" },
  },
];

const INITIAL_EDGES: Edge[] = [
  { id: "e-start-op1", source: "start", target: "op-1", animated: true },
  { id: "e-op1-ret1", source: "op-1", target: "return-1", animated: true },
  { id: "e-ret1-end", source: "return-1", target: "end", animated: true },
];

/* -------------------------------------------------------------------------- */
/* Saved Formula Type                                                         */
/* -------------------------------------------------------------------------- */

interface SavedFormulaV2 {
  id: string;
  name: string;
  description: string | null;
  selected_keys: string[];
  nodes: FlowNode[];
  edges: Edge[];
  return_preview: Record<string, unknown> | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface UpcomingBillV2 {
  id: string;
  formula_id: string;
  formula_name: string;
  scope: "ALL" | "BUILDING" | "BLOCK" | "FLAT_TYPE" | "FLAT";
  building_name: string | null;
  block_name: string | null;
  flat_type: string | null;
  flat_ids: string[];
  flat_numbers: string[];
  duration_type: "MONTHLY" | "HALF_YEARLY" | "SPECIFIC_DAY";
  billing_day: number | null;
  specific_date: string | null;
  next_run_date: string | null;
  days_until: number | null;
}

function formatUpcomingScope(item: UpcomingBillV2): string {
  switch (item.scope) {
    case "ALL":
      return "All Flats";
    case "BUILDING":
      return `Building: ${item.building_name ?? "Unknown"}`;
    case "BLOCK":
      return `Block: ${item.block_name ?? "Unknown"}${item.building_name ? ` (${item.building_name})` : ""}`;
    case "FLAT_TYPE":
      return `Flat Type: ${item.flat_type ?? "Unknown"}`;
    case "FLAT":
      return `Custom Flats (${item.flat_numbers.length || item.flat_ids.length}): ${
        item.flat_numbers.slice(0, 5).join(", ") || `${item.flat_ids.length} selected`
      }${item.flat_numbers.length > 5 ? "…" : ""}`;
    default:
      return item.scope;
  }
}

function formatUpcomingDuration(item: UpcomingBillV2): string {
  if (item.duration_type === "MONTHLY") {
    return `Monthly once · Day ${item.billing_day ?? 1}`;
  }
  if (item.duration_type === "HALF_YEARLY") {
    return `Six months once · Day ${item.billing_day ?? 1}`;
  }
  return `Specific day · ${item.specific_date ?? "Not set"}`;
}

interface CustomVarV2 {
  id: string;
  key: string;
  label: string | null;
  value: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

function formatDaysUntil(days: number | null): string {
  if (days === null) return "—";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 0) return `${Math.abs(days)}d overdue`;
  return `In ${days} days`;
}

/* -------------------------------------------------------------------------- */
/* Main Page                                                                  */
/* -------------------------------------------------------------------------- */

export default function BillBuilderV2Page() {
  const [activeTab, setActiveTab] = React.useState<"builder" | "list" | "upcoming" | "variables">("builder");
  const [step, setStep] = React.useState<"select" | "flow">("select");
  const [fields, setFields] = React.useState<FieldSpec[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [selectedKeys, setSelectedKeys] = React.useState<string[]>([]);

  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(INITIAL_NODES);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(INITIAL_EDGES);
  const [copied, setCopied] = React.useState(false);

  const [formulaId, setFormulaId] = React.useState<string | null>(null);
  const [formulaName, setFormulaName] = React.useState("");
  const [formulaDescription, setFormulaDescription] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [saveMessage, setSaveMessage] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  const navigate = useNavigate();
  const [savedFormulas, setSavedFormulas] = React.useState<SavedFormulaV2[]>([]);
  const [listLoading, setListLoading] = React.useState(false);
  const [listError, setListError] = React.useState<string | null>(null);
  const [linkingFormula, setLinkingFormula] = React.useState<SavedFormulaV2 | null>(null);
  const [upcomingBills, setUpcomingBills] = React.useState<UpcomingBillV2[]>([]);
  const [upcomingLoading, setUpcomingLoading] = React.useState(false);
  const [upcomingError, setUpcomingError] = React.useState<string | null>(null);
  const [upcomingMessage, setUpcomingMessage] = React.useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [generatingLinkId, setGeneratingLinkId] = React.useState<string | null>(null);
  const [customVars, setCustomVars] = React.useState<CustomVarV2[]>([]);
  const [varsLoading, setVarsLoading] = React.useState(false);
  const [varsMessage, setVarsMessage] = React.useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [newVarKey, setNewVarKey] = React.useState("");
  const [newVarLabel, setNewVarLabel] = React.useState("");
  const [newVarValue, setNewVarValue] = React.useState("");
  const [newVarDesc, setNewVarDesc] = React.useState("");
  const [savingVar, setSavingVar] = React.useState(false);

  const [testInputs, setTestInputs] = React.useState<Record<string, string>>({});
  const [testResult, setTestResult] = React.useState<{
    output: Record<string, unknown>;
    trace: string[];
  } | null>(null);

  const idCounter = React.useRef(2);

  const fetchSavedFormulas = React.useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const data = await api.get<SavedFormulaV2[]>("/bill-builder-v2/formulas");
      setSavedFormulas(data);
    } catch (e) {
      setListError(e instanceof ApiError ? e.message : "Could not load saved formulas.");
    } finally {
      setListLoading(false);
    }
  }, []);

  const fetchUpcomingBills = React.useCallback(async () => {
    setUpcomingLoading(true);
    setUpcomingError(null);
    try {
      const data = await api.get<UpcomingBillV2[]>("/bill-builder-v2/upcoming");
      setUpcomingBills(data);
    } catch (e) {
      setUpcomingError(
        e instanceof ApiError ? e.message : "Could not load upcoming bills.",
      );
    } finally {
      setUpcomingLoading(false);
    }
  }, []);

  const fetchCustomVars = React.useCallback(async () => {
    setVarsLoading(true);
    try {
      const data = await api.get<CustomVarV2[]>("/bill-builder-v2/variables");
      setCustomVars(data);
      // Pre-fill test inputs with saved values when not already typed by user
      setTestInputs((prev) => {
        const next = { ...prev };
        for (const v of data) {
          if (next[v.key] === undefined) next[v.key] = v.value;
        }
        return next;
      });
    } catch (e) {
      setVarsMessage({
        type: "err",
        text: e instanceof ApiError ? e.message : "Could not load custom values.",
      });
    } finally {
      setVarsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchSavedFormulas();
    void fetchUpcomingBills();
    void fetchCustomVars();
  }, [fetchSavedFormulas, fetchUpcomingBills, fetchCustomVars]);

  const handleCreateCustomVar = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedKey = newVarKey.trim().replace(/\s+/g, "_");
    if (!cleanedKey || !newVarValue.trim()) {
      setVarsMessage({ type: "err", text: "Both key and value are required." });
      return;
    }
    setSavingVar(true);
    setVarsMessage(null);
    try {
      await api.post<CustomVarV2>("/bill-builder-v2/variables", {
        key: cleanedKey,
        label: newVarLabel.trim() || null,
        value: newVarValue.trim(),
        description: newVarDesc.trim() || null,
      });
      setNewVarKey("");
      setNewVarLabel("");
      setNewVarValue("");
      setNewVarDesc("");
      setVarsMessage({ type: "ok", text: `Saved custom value "${cleanedKey}".` });
      await fetchCustomVars();
    } catch (err) {
      setVarsMessage({
        type: "err",
        text: err instanceof ApiError ? err.message : "Could not save custom value.",
      });
    } finally {
      setSavingVar(false);
    }
  };

  const handleDeleteCustomVar = async (id: string) => {
    setVarsMessage(null);
    try {
      await api.delete(`/bill-builder-v2/variables/${id}`);
      setCustomVars((prev) => prev.filter((v) => v.id !== id));
    } catch (err) {
      setVarsMessage({
        type: "err",
        text: err instanceof ApiError ? err.message : "Could not delete custom value.",
      });
    }
  };

  const handleGenerateUpcomingBill = async (item: UpcomingBillV2) => {
    setUpcomingMessage(null);
    setGeneratingLinkId(item.id);
    try {
      const created = await api.post<unknown[]>(
        `/bill-builder-v2/links/${item.id}/generate-bills`,
        {},
      );
      setUpcomingMessage({
        type: "ok",
        text: `Generated ${created.length} bill(s) for "${item.formula_name}".`,
      });
    } catch (e) {
      setUpcomingMessage({
        type: "err",
        text: e instanceof ApiError ? e.message : "Could not generate bills.",
      });
    } finally {
      setGeneratingLinkId(null);
    }
  };

  const handleDeleteUpcomingLink = async (id: string) => {
    setUpcomingMessage(null);
    try {
      await api.delete(`/bill-builder-v2/links/${id}`);
      setUpcomingBills((prev) => prev.filter((x) => x.id !== id));
    } catch (e) {
      setUpcomingMessage({
        type: "err",
        text: e instanceof ApiError ? e.message : "Could not remove scheduled bill.",
      });
    }
  };

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await api.get<FieldSpec[]>("/billing/fields");
        if (active) setFields(data);
      } catch (e) {
        if (active) {
          setError(
            e instanceof ApiError ? e.message : "Could not load billing field keywords.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleDeleteNode = React.useCallback(
    (nodeId: string) => {
      setNodes((nds) => nds.filter((n) => n.id !== nodeId));
      setEdges((eds) => eds.filter((e) => e.source !== nodeId && e.target !== nodeId));
    },
    [setNodes, setEdges],
  );

  const handleDeleteEdge = React.useCallback(
    (edgeId: string) => {
      setEdges((eds) => eds.filter((e) => e.id !== edgeId));
    },
    [setEdges],
  );

  const handleDeleteSelected = React.useCallback(() => {
    const selectedNodeIds = new Set(
      nodes
        .filter((n) => n.selected && n.data.kind !== "start" && n.data.kind !== "end")
        .map((n) => n.id),
    );
    const selectedEdgeIds = new Set(edges.filter((e) => e.selected).map((e) => e.id));
    if (selectedNodeIds.size === 0 && selectedEdgeIds.size === 0) return;

    setNodes((nds) => nds.filter((n) => !selectedNodeIds.has(n.id)));
    setEdges((eds) =>
      eds.filter(
        (e) =>
          !selectedEdgeIds.has(e.id) &&
          !selectedNodeIds.has(e.source) &&
          !selectedNodeIds.has(e.target),
      ),
    );
  }, [nodes, edges, setNodes, setEdges]);

  const handleUpdateNode = React.useCallback(
    (nodeId: string, patch: Partial<FlowNodeData>) => {
      setNodes((nds) =>
        nds.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n)),
      );
    },
    [setNodes],
  );

  const onConnect = React.useCallback(
    (params: Connection) => {
      setEdges((eds) => addEdge({ ...params, animated: true }, eds));
    },
    [setEdges],
  );

  const availableVars = React.useMemo(() => {
    const savedVars = nodes
      .filter((n) => n.data.kind === "operation")
      .map((n) => (n.data.targetVar || "").trim())
      .filter(Boolean);
    return Array.from(new Set([...savedVars, ...selectedKeys]));
  }, [nodes, selectedKeys]);

  const nodesWithHandlers = React.useMemo(
    () =>
      nodes.map((n) => ({
        ...n,
        deletable: n.data.kind !== "start" && n.data.kind !== "end",
        data: {
          ...n.data,
          selectedKeys,
          availableVars,
          onUpdate: handleUpdateNode,
          onDelete: handleDeleteNode,
        },
      })),
    [nodes, selectedKeys, availableVars, handleUpdateNode, handleDeleteNode],
  );

  const edgesWithHandlers = React.useMemo(
    () =>
      edges.map((e) => ({
        ...e,
        type: "deletable",
        data: {
          onDeleteEdge: handleDeleteEdge,
        },
      })),
    [edges, handleDeleteEdge],
  );

  const hasSelection =
    nodes.some((n) => n.selected && n.data.kind !== "start" && n.data.kind !== "end") ||
    edges.some((e) => e.selected);

  const addOperationNode = (leftOperand = "") => {
    const id = `op-${idCounter.current++}`;
    const offset = (idCounter.current % 5) * 30;
    setNodes((nds) => [
      ...nds,
      {
        id,
        type: "flowNode",
        position: { x: 280 + offset, y: 80 + offset },
        data: {
          kind: "operation",
          targetVar: `calc_${idCounter.current}`,
          leftOperand,
          operator: "*",
          rightOperand: "1",
        },
      },
    ]);
  };

  const addConditionNode = () => {
    const id = `cond-${idCounter.current++}`;
    const offset = (idCounter.current % 5) * 30;
    setNodes((nds) => [
      ...nds,
      {
        id,
        type: "flowNode",
        position: { x: 420 + offset, y: 260 + offset },
        data: {
          kind: "condition",
          condition: "",
        },
      },
    ]);
  };

  const addReturnNode = () => {
    const id = `return-${idCounter.current++}`;
    const offset = (idCounter.current % 5) * 30;
    setNodes((nds) => [
      ...nds,
      {
        id,
        type: "flowNode",
        position: { x: 600 + offset, y: 260 + offset },
        data: {
          kind: "return",
          returnPairs: [
            {
              id: `p-${Date.now()}`,
              key: "total",
              label: "Total Amount",
              mode: "calculated",
              value: "",
            },
          ],
        },
      },
    ]);
  };

  const copyKeyword = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
    } catch {
      // ignore
    }
  };

  const flowJsonPreview = React.useMemo(() => {
    const returnNodes = nodes.filter((n) => n.data.kind === "return");
    const output: Record<string, unknown> = {};
    for (const rn of returnNodes) {
      const obj: Record<string, { label: string; value: string | number | boolean }> = {};
      for (const p of rn.data.returnPairs ?? []) {
        const k = p.key.trim();
        if (!k) continue;
        let previewValue: string | number | boolean;
        if (p.mode === "calculated") {
          previewValue = p.value ? `{{ ${p.value} }}` : "";
        } else {
          const num = Number(p.value);
          if (p.value.trim() !== "" && !Number.isNaN(num)) previewValue = num;
          else if (p.value === "true" || p.value === "false") previewValue = p.value === "true";
          else previewValue = p.value;
        }
        obj[k] = {
          label: (p.label ?? "").trim() || k,
          value: previewValue,
        };
      }
      if (returnNodes.length === 1) return JSON.stringify(obj, null, 2);
      output[rn.id] = obj;
    }
    return JSON.stringify(output, null, 2);
  }, [nodes]);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(flowJsonPreview);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleRunTest = () => {
    const res = runFlowTest(nodes, edges, testInputs);
    setTestResult({ output: res.output, trace: res.trace });
  };

  const handleSaveFormula = async () => {
    const trimmedName = formulaName.trim();
    if (!trimmedName) {
      setSaveMessage({ type: "err", text: "Please enter a formula name before saving." });
      return;
    }
    setSaving(true);
    setSaveMessage(null);
    let parsedPreview: Record<string, unknown> | null = null;
    try {
      parsedPreview = JSON.parse(flowJsonPreview) as Record<string, unknown>;
    } catch {
      parsedPreview = null;
    }
    const cleanNodes = nodes.map((n) => ({
      id: n.id,
      type: n.type,
      position: n.position,
      data: {
        kind: n.data.kind,
        targetVar: n.data.targetVar,
        leftOperand: n.data.leftOperand,
        operator: n.data.operator,
        rightOperand: n.data.rightOperand,
        condition: n.data.condition,
        returnPairs: n.data.returnPairs,
      },
    }));
    const cleanEdges = edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle,
      targetHandle: e.targetHandle,
      animated: e.animated,
    }));

    try {
      if (formulaId) {
        const updated = await api.patch<SavedFormulaV2>(
          `/bill-builder-v2/formulas/${formulaId}`,
          {
            name: trimmedName,
            description: formulaDescription.trim() || null,
            selected_keys: selectedKeys,
            nodes: cleanNodes,
            edges: cleanEdges,
            return_preview: parsedPreview,
          },
        );
        setFormulaId(updated.id);
        setSaveMessage({ type: "ok", text: `Updated "${updated.name}".` });
      } else {
        const created = await api.post<SavedFormulaV2>("/bill-builder-v2/formulas", {
          name: trimmedName,
          description: formulaDescription.trim() || null,
          selected_keys: selectedKeys,
          nodes: cleanNodes,
          edges: cleanEdges,
          return_preview: parsedPreview,
        });
        setFormulaId(created.id);
        setSaveMessage({ type: "ok", text: `Saved "${created.name}".` });
      }
      await fetchSavedFormulas();
      setActiveTab("list");
    } catch (e) {
      setSaveMessage({
        type: "err",
        text: e instanceof ApiError ? e.message : "Could not save formula.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenFormula = (formula: SavedFormulaV2) => {
    setFormulaId(formula.id);
    setFormulaName(formula.name);
    setFormulaDescription(formula.description ?? "");
    setSelectedKeys(formula.selected_keys ?? []);
    setNodes((formula.nodes ?? INITIAL_NODES) as FlowNode[]);
    setEdges((formula.edges ?? INITIAL_EDGES) as Edge[]);
    setSaveMessage(null);
    setTestResult(null);
    setActiveTab("builder");
    setStep("flow");
  };

  const handleNewFormula = () => {
    setFormulaId(null);
    setFormulaName("");
    setFormulaDescription("");
    setSelectedKeys([]);
    setNodes(INITIAL_NODES);
    setEdges(INITIAL_EDGES);
    setSaveMessage(null);
    setTestResult(null);
    setActiveTab("builder");
    setStep("select");
  };

  const handleDeleteSavedFormula = async (id: string) => {
    try {
      await api.delete(`/bill-builder-v2/formulas/${id}`);
      if (formulaId === id) {
        setFormulaId(null);
      }
      await fetchSavedFormulas();
      setActiveTab("list");
    } catch (e) {
      setListError(e instanceof ApiError ? e.message : "Could not delete formula.");
    }
  };

  const toggleField = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const allFields = React.useMemo<FieldSpec[]>(() => {
    const customSpecs: FieldSpec[] = customVars.map((cv) => ({
      key: cv.key,
      label: cv.label || cv.key,
      kind: Number.isNaN(Number(cv.value)) ? "TEXT" : "MONEY",
      unit: null,
      description: cv.description
        ? `${cv.description} (Default: ${cv.value})`
        : `Custom saved value: ${cv.value}`,
      group: "Custom Values",
    }));
    return [...fields, ...customSpecs];
  }, [fields, customVars]);

  const filteredFields = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allFields;
    return allFields.filter(
      (f) =>
        f.key.toLowerCase().includes(q) ||
        f.label.toLowerCase().includes(q) ||
        f.group.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q),
    );
  }, [allFields, search]);

  const groupedFields = React.useMemo(() => {
    const groups = new Map<string, FieldSpec[]>();
    for (const field of filteredFields) {
      const list = groups.get(field.group) ?? [];
      list.push(field);
      groups.set(field.group, list);
    }
    return Array.from(groups.entries());
  }, [filteredFields]);

  const selectedFields = React.useMemo(
    () => allFields.filter((f) => selectedKeys.includes(f.key)),
    [allFields, selectedKeys],
  );

  return (
    <div className="space-y-6">
      <NFPageHeader
        title="Bill Builder V2"
        description={
          activeTab === "list"
            ? "Browse, link, open, or delete formulas saved from Bill Builder V2."
            : activeTab === "upcoming"
              ? "All upcoming scheduled bills linked to Bill Builder V2 formulas."
              : activeTab === "variables"
                ? "Define reusable key/value fields stored in the database and selectable in every formula."
                : step === "select"
                  ? "Step 1: Select the flat, vehicle, utility, custom value, and billing field keywords you want to use."
                  : "Step 2: Build your flow from Start → Operations → If/Else → Return JSON → End."
        }
        actions={
          activeTab === "list" || activeTab === "upcoming" || activeTab === "variables" ? (
            <NFButton onClick={handleNewFormula}>
              <Plus className="size-4" aria-hidden />
              New Formula
            </NFButton>
          ) : step === "select" ? (
            <NFButton
              onClick={() => setStep("flow")}
              disabled={selectedFields.length === 0}
            >
              Build Formula
              <ArrowRight className="size-4" aria-hidden />
            </NFButton>
          ) : (
            <NFButton variant="outline" onClick={() => setStep("select")}>
              <ArrowLeft className="size-4" aria-hidden />
              Edit Keywords ({selectedFields.length})
            </NFButton>
          )
        }
      />

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--nf-border)]">
        <button
          type="button"
          onClick={() => setActiveTab("builder")}
          className={cn(
            "inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            activeTab === "builder"
              ? "border-[var(--nf-primary)] text-[var(--nf-primary)]"
              : "border-transparent text-[var(--nf-text-muted)] hover:text-[var(--nf-text)]",
          )}
        >
          <GitBranch className="size-4" aria-hidden />
          Formula Builder
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("list");
            void fetchSavedFormulas();
          }}
          className={cn(
            "inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            activeTab === "list"
              ? "border-[var(--nf-primary)] text-[var(--nf-primary)]"
              : "border-transparent text-[var(--nf-text-muted)] hover:text-[var(--nf-text)]",
          )}
        >
          <List className="size-4" aria-hidden />
          Saved Formulas ({savedFormulas.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("upcoming");
            void fetchUpcomingBills();
          }}
          className={cn(
            "inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            activeTab === "upcoming"
              ? "border-[var(--nf-primary)] text-[var(--nf-primary)]"
              : "border-transparent text-[var(--nf-text-muted)] hover:text-[var(--nf-text)]",
          )}
        >
          <Calendar className="size-4" aria-hidden />
          Upcoming Bills ({upcomingBills.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("variables");
            void fetchCustomVars();
          }}
          className={cn(
            "inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            activeTab === "variables"
              ? "border-[var(--nf-primary)] text-[var(--nf-primary)]"
              : "border-transparent text-[var(--nf-text-muted)] hover:text-[var(--nf-text)]",
          )}
        >
          <SlidersHorizontal className="size-4" aria-hidden />
          Custom Values ({customVars.length})
        </button>
      </div>

      {activeTab === "variables" ? (
        <div className="space-y-4">
          <NFCard>
            <NFCardHeader
              title="Add Custom Key / Value"
              description="Stored in the separate bill_builder_v2_variables table. Automatically appears as a selectable field under 'Custom Values' when building any formula."
            />
            <NFCardBody>
              <form
                onSubmit={(e) => void handleCreateCustomVar(e)}
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.2fr_auto] lg:items-end"
              >
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--nf-text)]">Key</label>
                  <NFInput
                    value={newVarKey}
                    onChange={(e) => setNewVarKey(e.target.value)}
                    placeholder="e.g. per_sqft_rate"
                    className="h-9 font-mono text-xs"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--nf-text)]">Value</label>
                  <NFInput
                    value={newVarValue}
                    onChange={(e) => setNewVarValue(e.target.value)}
                    placeholder="e.g. 3.5"
                    className="h-9 font-mono text-xs"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--nf-text)]">
                    Label (optional)
                  </label>
                  <NFInput
                    value={newVarLabel}
                    onChange={(e) => setNewVarLabel(e.target.value)}
                    placeholder="e.g. Per Sqft Rate"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--nf-text)]">
                    Description (optional)
                  </label>
                  <NFInput
                    value={newVarDesc}
                    onChange={(e) => setNewVarDesc(e.target.value)}
                    placeholder="Rate applied per sqft"
                    className="h-9 text-xs"
                  />
                </div>
                <NFButton type="submit" size="sm" disabled={savingVar} className="h-9">
                  <Save className="size-3.5" aria-hidden />
                  {savingVar ? "Saving…" : "Save Value"}
                </NFButton>
              </form>
              {varsMessage && (
                <p
                  className={cn(
                    "mt-3 rounded-[var(--nf-radius-sm)] border px-3 py-2 text-xs",
                    varsMessage.type === "ok"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
                  )}
                >
                  {varsMessage.text}
                </p>
              )}
            </NFCardBody>
          </NFCard>

          <NFCard>
            <NFCardHeader
              title={`Saved Custom Values (${customVars.length})`}
              description="These values are automatically injected when generating bills from any V2 formula."
            />
            <NFCardBody>
              {varsLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <NFSkeleton key={i} className="h-12 rounded-[var(--nf-radius-sm)]" />
                  ))}
                </div>
              ) : customVars.length === 0 ? (
                <NFEmptyState
                  icon={<SlidersHorizontal className="size-5" />}
                  title="No custom values yet"
                  description="Add a key and value above to make it selectable inside Formula Builder."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[var(--nf-border)] text-left text-xs font-medium uppercase tracking-wider text-[var(--nf-text-muted)]">
                        <th className="py-2 pr-4">Key</th>
                        <th className="py-2 pr-4">Label</th>
                        <th className="py-2 pr-4">Value</th>
                        <th className="py-2 pr-4">Description</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--nf-border)]">
                      {customVars.map((cv) => (
                        <tr key={cv.id}>
                          <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-[var(--nf-text)]">
                            {cv.key}
                          </td>
                          <td className="py-2.5 pr-4 text-[var(--nf-text)]">
                            {cv.label || cv.key}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-[var(--nf-primary)]">
                            {cv.value}
                          </td>
                          <td className="py-2.5 pr-4 text-xs text-[var(--nf-text-muted)]">
                            {cv.description || "—"}
                          </td>
                          <td className="py-2.5 text-right">
                            <NFButton
                              variant="outline"
                              size="sm"
                              onClick={() => void handleDeleteCustomVar(cv.id)}
                            >
                              <Trash2
                                className="size-3.5 text-[var(--nf-danger)]"
                                aria-hidden
                              />
                            </NFButton>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </NFCardBody>
          </NFCard>
        </div>
      ) : activeTab === "upcoming" ? (
        <NFCard>
          <NFCardHeader
            title="Upcoming Scheduled Bills"
            description="Every linked formula schedule sorted by its next billing date."
            action={
              <NFButton
                variant="outline"
                size="sm"
                onClick={() => navigate("/app/bills-v2")}
              >
                <ReceiptIndianRupee className="size-3.5" aria-hidden />
                View Bills V2
              </NFButton>
            }
          />
          <NFCardBody className="space-y-3">
            {upcomingMessage && (
              <div
                className={cn(
                  "flex items-center justify-between gap-3 rounded-[var(--nf-radius-sm)] border px-3 py-2 text-xs",
                  upcomingMessage.type === "ok"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
                )}
              >
                <span>{upcomingMessage.text}</span>
                {upcomingMessage.type === "ok" && (
                  <NFButton
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("/app/bills-v2")}
                  >
                    <ReceiptIndianRupee className="size-3.5" aria-hidden />
                    Open Bills V2
                  </NFButton>
                )}
              </div>
            )}

            {upcomingLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <NFSkeleton key={i} className="h-16 rounded-[var(--nf-radius)]" />
                ))}
              </div>
            ) : upcomingError ? (
              <NFEmptyState title="Could not load upcoming bills" description={upcomingError} />
            ) : upcomingBills.length === 0 ? (
              <NFEmptyState
                icon={<Calendar className="size-6" />}
                title="No upcoming bills scheduled"
                description="Go to Saved Formulas and click Link & Schedule to assign a formula to flats with a monthly, half-yearly, or specific-day schedule."
              />
            ) : (
              <div className="space-y-3">
                {upcomingBills.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--nf-radius)] border border-[var(--nf-border)] bg-[var(--nf-background)] p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-[var(--nf-text)]">
                          {item.formula_name}
                        </p>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-medium",
                            item.days_until !== null && item.days_until < 0
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : item.days_until === 0
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-[var(--nf-primary-subtle)] text-[var(--nf-primary)]",
                          )}
                        >
                          {formatDaysUntil(item.days_until)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--nf-text)]">
                        {formatUpcomingScope(item)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--nf-text-muted)]">
                        {formatUpcomingDuration(item)}
                        {item.next_run_date ? ` · Next date: ${item.next_run_date}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <NFButton
                        size="sm"
                        disabled={generatingLinkId === item.id}
                        onClick={() => void handleGenerateUpcomingBill(item)}
                      >
                        <Play className="size-3.5" aria-hidden />
                        {generatingLinkId === item.id ? "Generating…" : "Generate Now"}
                      </NFButton>
                      <NFButton
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const match = savedFormulas.find((f) => f.id === item.formula_id);
                          if (match) setLinkingFormula(match);
                        }}
                      >
                        <Link2 className="size-3.5" aria-hidden />
                        Manage
                      </NFButton>
                      <NFButton
                        variant="outline"
                        size="sm"
                        onClick={() => void handleDeleteUpcomingLink(item.id)}
                      >
                        <Trash2 className="size-3.5 text-[var(--nf-danger)]" aria-hidden />
                      </NFButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </NFCardBody>
        </NFCard>
      ) : activeTab === "list" ? (
        <NFCard>
          <NFCardHeader
            title="Saved Formulas"
            description="Stored in the separate bill_builder_v2_formulas table."
            action={
              <NFButton
                variant="outline"
                size="sm"
                onClick={() => navigate("/app/bills-v2")}
              >
                <ReceiptIndianRupee className="size-3.5" aria-hidden />
                View Bills V2
              </NFButton>
            }
          />
          <NFCardBody>
            {listLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <NFSkeleton key={i} className="h-16 rounded-[var(--nf-radius)]" />
                ))}
              </div>
            ) : listError ? (
              <NFEmptyState title="Could not load formulas" description={listError} />
            ) : savedFormulas.length === 0 ? (
              <NFEmptyState
                icon={<List className="size-6" />}
                title="No saved formulas yet"
                description="Build a formula in the Formula Builder tab and click Save Formula."
              />
            ) : (
              <div className="space-y-3">
                {savedFormulas.map((f) => (
                  <div
                    key={f.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--nf-radius)] border border-[var(--nf-border)] bg-[var(--nf-background)] p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--nf-text)]">
                        {f.name}
                      </p>
                      {f.description && (
                        <p className="mt-0.5 truncate text-xs text-[var(--nf-text-muted)]">
                          {f.description}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--nf-text-muted)]">
                        <span className="rounded-full bg-[var(--nf-text)]/[0.06] px-2 py-0.5">
                          {f.selected_keys?.length ?? 0} keyword(s)
                        </span>
                        <span className="rounded-full bg-[var(--nf-text)]/[0.06] px-2 py-0.5">
                          {f.nodes?.length ?? 0} node(s)
                        </span>
                        <span>
                          Updated {new Date(f.updated_at).toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <NFButton
                        size="sm"
                        onClick={() => setLinkingFormula(f)}
                      >
                        <Link2 className="size-3.5" aria-hidden />
                        Link &amp; Schedule
                      </NFButton>
                      <NFButton
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenFormula(f)}
                      >
                        <FolderOpen className="size-3.5" aria-hidden />
                        Open
                      </NFButton>
                      <NFButton
                        variant="outline"
                        size="sm"
                        onClick={() => void handleDeleteSavedFormula(f.id)}
                      >
                        <Trash2 className="size-3.5 text-[var(--nf-danger)]" aria-hidden />
                        Delete
                      </NFButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </NFCardBody>
        </NFCard>
      ) : step === "select" ? (
        <>
          {/* Selected keywords summary */}
          <NFCard>
            <NFCardHeader
              title={`Selected Keywords (${selectedFields.length})`}
              description="Selected keywords will appear on the right panel of the flow builder."
              action={
                selectedFields.length > 0 ? (
                  <NFButton
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedKeys([])}
                  >
                    Clear all
                  </NFButton>
                ) : undefined
              }
            />
            <NFCardBody>
              {selectedFields.length === 0 ? (
                <p className="text-sm text-[var(--nf-text-muted)]">
                  No keywords selected yet. Click any keyword below to add it.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {selectedFields.map((field) => (
                    <button
                      key={field.key}
                      type="button"
                      onClick={() => toggleField(field.key)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--nf-primary)]/30 bg-[var(--nf-primary-subtle)] px-3 py-1 text-xs font-medium text-[var(--nf-primary)] transition-colors hover:bg-[var(--nf-primary)]/15"
                    >
                      <code className="font-mono">{field.key}</code>
                      <X className="size-3.5" aria-hidden />
                    </button>
                  ))}
                </div>
              )}
            </NFCardBody>
          </NFCard>

          {/* Search */}
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--nf-text-muted)]"
              aria-hidden
            />
            <NFInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search keywords (e.g. area, vehicle, water)..."
              className="pl-9"
            />
          </div>

          {/* Keyword groups */}
          {loading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <NFSkeleton key={i} className="h-24 rounded-[var(--nf-radius)]" />
              ))}
            </div>
          ) : error ? (
            <NFCard>
              <NFEmptyState title="Could not load keywords" description={error} />
            </NFCard>
          ) : groupedFields.length === 0 ? (
            <NFCard>
              <NFEmptyState
                title="No matching keywords"
                description="Try a different search term."
              />
            </NFCard>
          ) : (
            <div className="space-y-6">
              {groupedFields.map(([group, groupFields]) => (
                <NFCard key={group}>
                  <NFCardHeader
                    title={group}
                    description={`${groupFields.length} available keyword${groupFields.length === 1 ? "" : "s"}`}
                  />
                  <NFCardBody>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {groupFields.map((field) => {
                        const isSelected = selectedKeys.includes(field.key);
                        return (
                          <button
                            key={field.key}
                            type="button"
                            onClick={() => toggleField(field.key)}
                            aria-pressed={isSelected}
                            className={cn(
                              "flex flex-col items-start gap-1.5 rounded-[var(--nf-radius)] border p-3.5 text-left transition-colors",
                              isSelected
                                ? "border-[var(--nf-primary)] bg-[var(--nf-primary-subtle)]"
                                : "border-[var(--nf-border)] bg-[var(--nf-surface)] hover:border-[var(--nf-primary)]/50 hover:bg-[var(--nf-primary-subtle)]/40",
                            )}
                          >
                            <div className="flex w-full items-start justify-between gap-2">
                              <code className="rounded bg-[var(--nf-text)]/[0.06] px-1.5 py-0.5 font-mono text-xs font-medium text-[var(--nf-text)]">
                                {field.key}
                              </code>
                              <span
                                className={cn(
                                  "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                                  isSelected
                                    ? "border-[var(--nf-primary)] bg-[var(--nf-primary)] text-[var(--nf-primary-foreground)]"
                                    : "border-[var(--nf-border)] bg-transparent",
                                )}
                              >
                                {isSelected && <Check className="size-3" aria-hidden />}
                              </span>
                            </div>
                            <span className="text-sm font-medium text-[var(--nf-text)]">
                              {field.label}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--nf-text-muted)]">
                              <span className="rounded-full bg-[var(--nf-text)]/[0.06] px-2 py-0.5 font-medium">
                                {field.kind}
                              </span>
                              {field.unit && (
                                <span className="rounded-full bg-[var(--nf-text)]/[0.06] px-2 py-0.5">
                                  {field.unit}
                                </span>
                              )}
                            </div>
                            {field.description && (
                              <p className="line-clamp-2 text-xs text-[var(--nf-text-muted)]">
                                {field.description}
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </NFCardBody>
                </NFCard>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {/* Save Formula Bar */}
          <NFCard>
            <NFCardBody className="flex flex-wrap items-center gap-3 py-3">
              <NFInput
                value={formulaName}
                onChange={(e) => setFormulaName(e.target.value)}
                placeholder="Formula name (e.g. Standard Maintenance V2)"
                className="min-w-[220px] flex-1"
              />
              <NFInput
                value={formulaDescription}
                onChange={(e) => setFormulaDescription(e.target.value)}
                placeholder="Optional description"
                className="min-w-[220px] flex-1"
              />
              <NFButton onClick={() => void handleSaveFormula()} disabled={saving}>
                <Save className="size-4" aria-hidden />
                {saving ? "Saving..." : formulaId ? "Update Formula" : "Save Formula"}
              </NFButton>
              {saveMessage && (
                <span
                  className={cn(
                    "w-full text-xs font-medium",
                    saveMessage.type === "ok"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-[var(--nf-danger)]",
                  )}
                >
                  {saveMessage.text}
                </span>
              )}
            </NFCardBody>
          </NFCard>

          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            {/* React Flow Canvas */}
            <NFCard className="overflow-hidden">
              <div className="flex items-center justify-between gap-4 border-b border-[var(--nf-border)] px-4 py-2.5">
                <span className="text-sm font-medium text-[var(--nf-text)]">
                  Formula Flow (Start → Operation → If/Else → Return → End)
                </span>
                <NFButton
                  variant="outline"
                  size="sm"
                  onClick={handleDeleteSelected}
                  disabled={!hasSelection}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  Delete Selected
                </NFButton>
              </div>
              <div className="h-[580px] w-full bg-[var(--nf-background)]">
                <ReactFlow
                  nodes={nodesWithHandlers}
                  edges={edgesWithHandlers}
                  onNodesChange={onNodesChange}
                  onEdgesChange={onEdgesChange}
                  onConnect={onConnect}
                  nodeTypes={nodeTypes}
                  edgeTypes={edgeTypes}
                  deleteKeyCode={["Backspace", "Delete"]}
                  fitView
                >
                  <Background />
                  <Controls />
                </ReactFlow>
              </div>
            </NFCard>

            {/* Right Sidebar */}
            <div className="space-y-4">
              <NFCard>
                <NFCardHeader
                  title="Add Flow Nodes"
                  description="Connect nodes from Start to End."
                />
                <NFCardBody className="space-y-2">
                  <NFButton
                    variant="outline"
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => addOperationNode()}
                  >
                    <Sigma className="size-3.5 text-blue-500" aria-hidden />
                    Add Operation (+, -, ×, ÷, %)
                  </NFButton>
                  <NFButton
                    variant="outline"
                    size="sm"
                    className="w-full justify-start"
                    onClick={addConditionNode}
                  >
                    <GitBranch className="size-3.5 text-amber-500" aria-hidden />
                    Add If / Else Condition
                  </NFButton>
                  <NFButton
                    variant="outline"
                    size="sm"
                    className="w-full justify-start"
                    onClick={addReturnNode}
                  >
                    <Braces className="size-3.5 text-purple-500" aria-hidden />
                    Add Return JSON Node
                  </NFButton>
                </NFCardBody>
              </NFCard>

              <NFCard>
                <NFCardHeader
                  title="Selected Keywords"
                  description="Click to create an operation using the keyword, or copy it."
                />
                <NFCardBody className="max-h-[260px] space-y-2 overflow-y-auto nf-scroll">
                  {selectedFields.map((field) => (
                    <div
                      key={field.key}
                      className="flex items-center justify-between gap-2 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-surface)] p-2"
                    >
                      <button
                        type="button"
                        onClick={() => addOperationNode(field.key)}
                        className="min-w-0 flex-1 text-left"
                        title="Add operation using this variable"
                      >
                        <code className="block truncate font-mono text-xs font-semibold text-[var(--nf-text)]">
                          {field.key}
                        </code>
                        <span className="block truncate text-[11px] text-[var(--nf-text-muted)]">
                          {field.label}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copyKeyword(field.key)}
                        className="rounded p-1 text-[var(--nf-text-muted)] hover:bg-[var(--nf-primary-subtle)] hover:text-[var(--nf-primary)]"
                        title="Copy keyword"
                        aria-label={`Copy ${field.key}`}
                      >
                        <Copy className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  ))}
                </NFCardBody>
              </NFCard>
            </div>
          </div>

          {/* Test with Input Values */}
          <NFCard>
            <NFCardHeader
              title="Test with Input Values"
              description="Enter sample values for your selected keywords and run the flow to see the calculated JSON output."
              action={
                <NFButton size="sm" onClick={handleRunTest}>
                  <Play className="size-3.5" aria-hidden />
                  Run Test
                </NFButton>
              }
            />
            <NFCardBody>
              <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
                <div className="space-y-2.5">
                  {selectedFields.map((field) => (
                    <div
                      key={field.key}
                      className="flex items-center gap-3 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-background)] px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <code className="block truncate font-mono text-xs font-semibold text-[var(--nf-text)]">
                          {field.key}
                        </code>
                        <span className="block truncate text-[11px] text-[var(--nf-text-muted)]">
                          {field.label}
                          {field.unit ? ` (${field.unit})` : ""}
                        </span>
                      </div>
                      <NFInput
                        value={testInputs[field.key] ?? ""}
                        onChange={(e) =>
                          setTestInputs((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        placeholder="0"
                        className="w-32 font-mono text-xs"
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-3">
                  {testResult ? (
                    <>
                      <div>
                        <p className="mb-1 text-xs font-medium text-[var(--nf-text-muted)]">
                          Execution Trace
                        </p>
                        <ol className="space-y-1 rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-background)] p-2.5 font-mono text-[11px] text-[var(--nf-text)]">
                          {testResult.trace.map((stepLine, idx) => (
                            <li key={idx}>
                              {idx + 1}. {stepLine}
                            </li>
                          ))}
                        </ol>
                      </div>
                      <div>
                        <p className="mb-1 text-xs font-medium text-[var(--nf-text-muted)]">
                          Output JSON
                        </p>
                        <pre className="nf-scroll max-h-[180px] overflow-auto rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-background)] p-3 font-mono text-xs text-[var(--nf-text)]">
                          {JSON.stringify(testResult.output, null, 2)}
                        </pre>
                      </div>
                    </>
                  ) : (
                    <div className="flex h-full min-h-[120px] items-center justify-center rounded-[var(--nf-radius-sm)] border border-dashed border-[var(--nf-border)] p-4 text-center text-sm text-[var(--nf-text-muted)]">
                      Enter sample values and click &quot;Run Test&quot; to execute your flow.
                    </div>
                  )}
                </div>
              </div>
            </NFCardBody>
          </NFCard>

          {/* Live Return JSON Preview */}
          <NFCard>
            <NFCardHeader
              title="Return JSON Preview"
              description="Combined output defined in your Return JSON node(s)."
              action={
                <NFButton variant="outline" size="sm" onClick={handleCopyJson}>
                  {copied ? (
                    <Check className="size-3.5" aria-hidden />
                  ) : (
                    <Copy className="size-3.5" aria-hidden />
                  )}
                  {copied ? "Copied" : "Copy JSON"}
                </NFButton>
              }
            />
            <NFCardBody>
              <pre className="nf-scroll max-h-[220px] overflow-auto rounded-[var(--nf-radius-sm)] border border-[var(--nf-border)] bg-[var(--nf-background)] p-3 font-mono text-xs text-[var(--nf-text)]">
                {flowJsonPreview}
              </pre>
            </NFCardBody>
          </NFCard>
        </div>
      )}

      {linkingFormula && (
        <LinkFormulaV2Dialog
          formulaId={linkingFormula.id}
          formulaName={linkingFormula.name}
          onClose={() => {
            setLinkingFormula(null);
            void fetchUpcomingBills();
          }}
        />
      )}
    </div>
  );
}
