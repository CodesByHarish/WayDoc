"use client";

import { useMemo } from "react";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  type Edge,
  type Node,
} from "reactflow";
import "reactflow/dist/style.css";
import {
  AlertCircle,
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { DocumentNode } from "./DocumentNode";
import type { GraphNodeData, SolveResult } from "@/types/workspace";

interface DependencyGraphProps {
  solution: SolveResult | null;
  isRunning: boolean;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  mainTargetDoc: string;
  focusDoc: string | null;
  isFocusDocOwned: boolean;
  onDrillDown: (nodeId: string) => void;
  onBackToMain: () => void;
  emptyMessage?: string;
}

function toLabel(id: string): string {
  return id
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

const nodeTypes = {
  documentNode: DocumentNode,
};

export function DependencyGraph({
  solution,
  isRunning,
  selectedNodeId,
  onSelectNode,
  mainTargetDoc,
  focusDoc,
  isFocusDocOwned,
  onDrillDown,
  onBackToMain,
  emptyMessage = 'Click "Run Investigation" to map certificate dependencies and detect loops.',
}: DependencyGraphProps) {
  const exceptionTargets = useMemo(() => {
    const set = new Set<string>();
    if (!solution) return set;
    for (const step of solution.steps) {
      if (step.winning_rule?.type === "exception") {
        set.add(step.document);
      }
    }
    return set;
  }, [solution]);

  const nodes: Node<GraphNodeData>[] = useMemo(() => {
    if (!solution) return [];
    return solution.graph_data.nodes.map((n) => ({
      id: n.id,
      type: "documentNode",
      position: n.position,
      selected: n.id === selectedNodeId,
      data: {
        ...n.data,
        is_exception_exit: exceptionTargets.has(n.id),
        onDrillDown,
      },
    }));
  }, [solution, selectedNodeId, exceptionTargets, onDrillDown]);

  const edges: Edge[] = useMemo(() => {
    if (!solution) return [];
    return solution.graph_data.edges.map((e) => {
      const isWinning = e.data.is_winning_edge;
      const isCycle = (e.data.is_cycle ?? e.data.in_cycle) && !isWinning;

      const stroke = isWinning
        ? "#10B981"
        : isCycle
          ? "#F43F5E"
          : "rgba(161, 161, 170, 0.35)";

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        animated: isWinning || isCycle,
        type: "smoothstep",
        style: {
          stroke,
          strokeWidth: isWinning ? 2.4 : isCycle ? 2 : 1.4,
          strokeDasharray: isCycle ? "6 4" : undefined,
        },
        labelStyle: {
          fill: isWinning ? "#A7F3D0" : isCycle ? "#FDA4AF" : "#A1A1AA",
          fontSize: 10,
          fontFamily: "var(--font-mono), monospace",
        },
        labelBgStyle: {
          fill: "#09090B",
          fillOpacity: 0.85,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
          width: 16,
          height: 16,
        },
      };
    });
  }, [solution]);

  return (
    <div className="glass-panel relative flex h-full min-h-[460px] flex-col overflow-hidden rounded-2xl border border-white/10">
      {/* Breadcrumb Bar */}
      {(solution || focusDoc || mainTargetDoc) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-zinc-950/90 px-4 py-2 text-xs">
          {focusDoc ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onBackToMain}
                className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>
                  Back to {toLabel(mainTargetDoc || "Main Goal")}
                </span>
              </button>
              <span className="text-zinc-600">/</span>
              <span className="font-mono text-[11px] text-amber-300">
                How to get: {toLabel(focusDoc)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-300">
              <span className="text-zinc-500">Goal:</span>
              <span className="font-semibold text-white">
                {toLabel(
                  mainTargetDoc || solution?.target_doc || "Target Certificate"
                )}
              </span>
            </div>
          )}

          {focusDoc && isFocusDocOwned && (
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                OWNED
              </span>
              <button
                type="button"
                onClick={onBackToMain}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 transition-colors hover:bg-emerald-500/25"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>Back to Main Graph</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Top Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-zinc-950/75 px-4 py-3">
        {isRunning ? (
          <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Running live dependency &amp; cycle analysis...</span>
          </div>
        ) : solution ? (
          solution.reachable ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>
                {solution.cycles_detected.length > 0
                  ? `LOOP BROKEN — ${solution.steps.length}-Step Route Ready`
                  : `ROUTE READY — ${solution.steps.length} Steps`}
              </span>
            </div>
          ) : solution.cycles_detected.length > 0 ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
              <AlertOctagon className="h-4 w-4 text-rose-400" />
              <span>LOOP BLOCKED — Circular Dependency</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <AlertCircle className="h-4 w-4 text-amber-400" />
              <span>BLOCKED — Missing Required Documents</span>
            </div>
          )
        ) : (
          <div className="text-xs text-zinc-400">
            Dependency Graph awaiting investigation
          </div>
        )}

        <div className="flex items-center gap-3 font-mono text-[10px] text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Winning Path
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Blocked Cycle
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Exception
          </span>
        </div>
      </div>

      {/* React Flow Canvas */}
      <div className="relative flex-1 bg-[#09090B]/60">
        {solution ? (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodeClick={(_, node) => onSelectNode(node.id)}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={20}
              size={1}
              color="rgba(255,255,255,0.08)"
            />
            <Controls className="!border !border-white/10 !bg-zinc-900/90 !fill-zinc-300 [&>button]:!border-white/10 [&>button]:!bg-zinc-900 [&>button:hover]:!bg-zinc-800" />
          </ReactFlow>
        ) : (
          <div className="flex h-full items-center justify-center p-8 text-center text-sm text-zinc-400">
            <p className="max-w-sm leading-relaxed">{emptyMessage}</p>
          </div>
        )}
      </div>
    </div>
  );
}
