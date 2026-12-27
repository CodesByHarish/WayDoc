"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "reactflow";
import {
  AlertCircle,
  AlertOctagon,
  CheckCircle2,
  Flag,
  Sparkles,
  Wallet,
} from "lucide-react";
import type { GraphNodeData } from "@/types/workspace";

const STATUS_CONFIG = {
  owned: {
    pill: "OWNED",
    pillClass: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
    borderClass:
      "border-emerald-500/40 shadow-[0_0_24px_rgba(16,185,129,0.12)]",
    icon: Wallet,
    iconClass: "text-emerald-400",
  },
  unlocked: {
    pill: "UNLOCKED",
    pillClass: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
    borderClass:
      "border-emerald-500/40 shadow-[0_0_24px_rgba(16,185,129,0.12)]",
    icon: CheckCircle2,
    iconClass: "text-emerald-400",
  },
  exception: {
    pill: "UNLOCKED",
    pillClass: "border-amber-500/35 bg-amber-500/15 text-amber-300",
    borderClass:
      "border-amber-500/50 shadow-[0_0_28px_rgba(245,158,11,0.16)]",
    icon: Sparkles,
    iconClass: "text-amber-400",
  },
  loop_blocked: {
    pill: "BLOCKED LOOP",
    pillClass: "border-rose-500/35 bg-rose-500/15 text-rose-300",
    borderClass:
      "border-rose-500/45 shadow-[0_0_24px_rgba(244,63,94,0.14)]",
    icon: AlertOctagon,
    iconClass: "text-rose-400",
  },
  blocked: {
    pill: "BLOCKED",
    pillClass: "border-amber-500/35 bg-amber-500/15 text-amber-300",
    borderClass:
      "border-amber-500/35 shadow-[0_0_20px_rgba(245,158,11,0.10)]",
    icon: AlertCircle,
    iconClass: "text-amber-400",
  },
  goal_reached: {
    pill: "GOAL",
    pillClass: "border-emerald-500/40 bg-emerald-500/20 text-emerald-200",
    borderClass:
      "border-emerald-400/60 shadow-[0_0_30px_rgba(16,185,129,0.2)]",
    icon: Flag,
    iconClass: "text-emerald-300",
  },
  goal_blocked: {
    pill: "GOAL",
    pillClass: "border-rose-500/35 bg-rose-500/15 text-rose-300",
    borderClass:
      "border-rose-500/45 shadow-[0_0_24px_rgba(244,63,94,0.14)]",
    icon: Flag,
    iconClass: "text-rose-400",
  },
} as const;

function DocumentNodeComponent({
  id,
  data,
  selected,
}: NodeProps<GraphNodeData>) {
  let configKey: keyof typeof STATUS_CONFIG = "blocked";
  if (data.status === "goal") {
    configKey = data.is_owned
      ? "owned"
      : data.is_obtained
        ? "goal_reached"
        : "goal_blocked";
  } else if (data.status === "owned") {
    configKey = "owned";
  } else if (data.status === "unlocked") {
    configKey = data.is_exception_exit ? "exception" : "unlocked";
  } else if (data.status === "loop_blocked") {
    configKey = "loop_blocked";
  }

  const cfg = STATUS_CONFIG[configKey];
  const Icon = cfg.icon;
  const isMissingWithSubGraph =
    (data.status === "blocked" || data.status === "loop_blocked") &&
    data.has_sub_graph;

  return (
    <div
      className={`min-w-[215px] max-w-[240px] rounded-xl border bg-zinc-950/90 px-3.5 py-3 backdrop-blur-xl transition-all duration-200 ${
        cfg.borderClass
      } ${selected ? "ring-2 ring-white/40" : "hover:border-white/25"}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-zinc-950 !bg-zinc-400"
      />

      <div className="mb-2 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${cfg.pillClass}`}
        >
          <Icon className={`h-3 w-3 ${cfg.iconClass}`} />
          <span>{cfg.pill}</span>
        </span>
        {data.is_exception_exit && (
          <span className="font-mono text-[10px] text-amber-300/90">
            EXCEPTION
          </span>
        )}
      </div>

      <p className="text-sm font-semibold leading-snug text-white">
        {data.label}
      </p>
      {data.authority && (
        <p className="mt-0.5 truncate text-[11px] text-zinc-400">
          {data.authority}
        </p>
      )}

      {data.citation && (
        <p className="mt-2 truncate border-t border-white/10 pt-1.5 font-mono text-[10px] text-zinc-400">
          {data.citation}
        </p>
      )}

      {isMissingWithSubGraph && (
        <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-white/10 pt-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              data.onDrillDown?.(id);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-200 transition-colors hover:border-amber-500/40 hover:bg-zinc-800 hover:text-white"
          >
            <span>How to get →</span>
          </button>
          {data.sub_graph_has_loop && (
            <span className="rounded-full border border-rose-500/35 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-rose-300">
              Loop
            </span>
          )}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-zinc-950 !bg-zinc-400"
      />
    </div>
  );
}

export const DocumentNode = memo(DocumentNodeComponent);
