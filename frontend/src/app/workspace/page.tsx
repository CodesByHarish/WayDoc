"use client";

import {
  Suspense,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  type Edge,
  type Node,
  type NodeProps,
} from "reactflow";
import "reactflow/dist/style.css";
import {
  AlertCircle,
  AlertOctagon,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  ExternalLink,
  FileText,
  Flag,
  GitBranch,
  ListChecks,
  Loader2,
  Mail,
  MapPin,
  PanelRight,
  Play,
  Plus,
  Printer,
  Search,
  Sparkles,
  UploadCloud,
  Wallet,
  X,
} from "lucide-react";
import type {
  ExtractedRule,
  ExtractResponse,
  GraphNodeData,
  SolveResult,
  WsEvent,
} from "@/types/workspace";
import { ThemeToggle } from "@/components/ThemeToggle";

const isLocalBrowser =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1");

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  (isLocalBrowser || typeof window === "undefined" ? "http://127.0.0.1:8000" : "")
).replace(/\/+$/, "");

const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ||
  (API_BASE
    ? `${API_BASE.replace(/^http/, "ws")}/ws/investigate`
    : typeof window !== "undefined"
      ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws/investigate`
      : "ws://127.0.0.1:8000/ws/investigate");

interface WalletDoc {
  id: string;
  label: string;
  authority: string;
}

const RAHUL_WALLET_DOCS: WalletDoc[] = [
  {
    id: "student_id",
    label: "Student ID",
    authority: "Educational Institution",
  },
  {
    id: "birth_certificate",
    label: "Birth Certificate",
    authority: "Municipal Corporation",
  },
  {
    id: "electricity_bill",
    label: "Electricity Bill",
    authority: "BESCOM",
  },
  {
    id: "school_leaving_certificate",
    label: "School Leaving Certificate",
    authority: "School / Board",
  },
  {
    id: "ration_card",
    label: "Ration Card",
    authority: "Food & Civil Supplies",
  },
];

const DEFAULT_RAHUL_DOCS = [
  "student_id",
  "birth_certificate",
  "electricity_bill",
  "school_leaving_certificate",
];

type MobilePanel = "wallet" | "graph" | "inspector";
type InspectorTab = "evidence" | "roadmap";
type PolicyInputTab = "pdf" | "text";

function toDocLabel(id: string): string {
  return id
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function formatReadableText(text: string): string {
  return text.replace(/\b[a-z0-9]+(?:_[a-z0-9]+)+\b/g, (match) =>
    toDocLabel(match)
  );
}

function toDocId(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

interface WorkspaceNodeData extends GraphNodeData {
  onToggleOwned?: (nodeId: string) => void;
}

const NODE_STATUS_CONFIG = {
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
    pillClass: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
    borderClass:
      "border-emerald-500/40 shadow-[0_0_24px_rgba(16,185,129,0.12)]",
    icon: Sparkles,
    iconClass: "text-emerald-400",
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

const WorkspaceDocumentNode = memo(function WorkspaceDocumentNode({
  id,
  data,
  selected,
}: NodeProps<WorkspaceNodeData>) {
  let configKey: keyof typeof NODE_STATUS_CONFIG = "blocked";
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

  const cfg = NODE_STATUS_CONFIG[configKey];
  const Icon = cfg.icon;
  const isPrerequisite = data.status !== "goal";
  const isOwned = data.status === "owned" || Boolean(data.is_owned);
  const isMissingWithSubGraph =
    (data.status === "blocked" || data.status === "loop_blocked") &&
    data.has_sub_graph;

  return (
    <div
      className={`min-w-[225px] max-w-[250px] rounded-xl border bg-zinc-950/90 px-3.5 py-3 backdrop-blur-xl transition-all duration-200 ${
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

        {isPrerequisite && data.onToggleOwned && (
          <button
            type="button"
            title={isOwned ? "Mark as Missing" : "Mark as Owned"}
            onClick={(e) => {
              e.stopPropagation();
              data.onToggleOwned?.(id);
            }}
            className={`relative h-4 w-7 shrink-0 rounded-full transition-colors duration-200 ease-out ${
              isOwned ? "bg-emerald-500" : "bg-zinc-700 hover:bg-zinc-600"
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-3 w-3 rounded-full bg-white shadow transition-transform duration-200 ease-out ${
                isOwned ? "translate-x-3" : "translate-x-0"
              }`}
            />
          </button>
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
});

const WORKSPACE_NODE_TYPES = {
  documentNode: WorkspaceDocumentNode,
};

function WorkspaceDependencyGraph({
  solution,
  isRunning,
  selectedNodeId,
  onSelectNode,
  mainTargetDoc,
  focusDoc,
  isFocusDocOwned,
  onDrillDown,
  onBackToMain,
  onToggleOwned,
  onOpenSidebar,
  emptyMessage,
}: {
  solution: SolveResult | null;
  isRunning: boolean;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  mainTargetDoc: string;
  focusDoc: string | null;
  isFocusDocOwned: boolean;
  onDrillDown: (nodeId: string) => void;
  onBackToMain: () => void;
  onToggleOwned: (nodeId: string) => void;
  onOpenSidebar: () => void;
  emptyMessage: string;
}) {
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

  const nodes: Node<WorkspaceNodeData>[] = useMemo(() => {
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
        onToggleOwned,
      },
    }));
  }, [solution, selectedNodeId, exceptionTargets, onDrillDown, onToggleOwned]);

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
        animated: isWinning || isCycle,
        type: "smoothstep",
        style: {
          stroke,
          strokeWidth: isWinning ? 2.4 : isCycle ? 2 : 1.4,
          strokeDasharray: isCycle ? "6 4" : undefined,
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
                <span>Back to {toDocLabel(mainTargetDoc || "Main Goal")}</span>
              </button>
              <span className="text-zinc-600">/</span>
              <span className="font-mono text-[11px] text-amber-300">
                How to get: {toDocLabel(focusDoc)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-300">
              <span className="text-zinc-500">Goal:</span>
              <span className="font-semibold text-white">
                {toDocLabel(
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

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-zinc-950/75 px-4 py-3">
        {isRunning ? (
          <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Running live dependency &amp; cycle analysis...</span>
          </div>
        ) : solution ? (
          solution.eligibility?.eligible === false ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
              <AlertOctagon className="h-4 w-4 text-rose-400" />
              <span>NOT ELIGIBLE — Minimum Age Requirement Not Met</span>
            </div>
          ) : solution.reachable ? (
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

      <div className="relative flex-1 bg-[#09090B]/60">
        {solution?.eligibility?.eligible === false ? (
          <div className="flex h-full items-center justify-center p-6">
            <div className="glass-panel max-w-md rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-center shadow-[0_0_32px_rgba(244,63,94,0.14)]">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/15 text-rose-400">
                <AlertOctagon className="h-5 w-5" />
              </div>
              <span className="rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                Not Eligible
              </span>
              <h3 className="mt-3 text-base font-semibold text-white">
                You are not eligible for {toDocLabel(solution.target_doc)}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-200">
                {solution.eligibility.reason}
              </p>
              {solution.eligibility.source && (
                <p className="mt-3 font-mono text-[11px] text-zinc-400">
                  Reference: {solution.eligibility.source}
                </p>
              )}
              <button
                type="button"
                onClick={onOpenSidebar}
                className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
              >
                <span>Edit Age or Goal</span>
              </button>
            </div>
          </div>
        ) : solution ? (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={WORKSPACE_NODE_TYPES}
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

function WorkspaceContent({ isRahulMode }: { isRahulMode: boolean }) {

  const [goalText, setGoalText] = useState(
    isRahulMode ? "I need an income certificate for a scholarship" : ""
  );
  const [jurisdiction, setJurisdiction] = useState(
    isRahulMode ? "Bengaluru Urban, Karnataka" : ""
  );
  const [age, setAge] = useState(isRahulMode ? "20" : "");
  const [targetDoc, setTargetDoc] = useState(
    isRahulMode ? "scholarship_form" : ""
  );
  const [focusDoc, setFocusDoc] = useState<string | null>(null);
  const [ownedDocs, setOwnedDocs] = useState<string[]>(
    isRahulMode ? DEFAULT_RAHUL_DOCS : []
  );
  const [customRules, setCustomRules] = useState<ExtractedRule[]>([]);
  const [manualWalletIds, setManualWalletIds] = useState<string[]>([]);
  const [newDocInput, setNewDocInput] = useState("");

  const [isCircularOpen, setIsCircularOpen] = useState(false);
  const [policyInputTab, setPolicyInputTab] = useState<PolicyInputTab>("pdf");
  const [policyText, setPolicyText] = useState("");
  const [policySourceName, setPolicySourceName] = useState("Custom Circular");

  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("graph");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("roadmap");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [isRunning, setIsRunning] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);
  const [solution, setSolution] = useState<SolveResult | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const [isExtracting, setIsExtracting] = useState(false);
  const [extractResult, setExtractResult] = useState<ExtractResponse | null>(
    null
  );

  const [isDraftingClarification, setIsDraftingClarification] = useState(false);
  const [clarificationData, setClarificationData] = useState<{
    subject: string;
    letter: string;
    tokens_used: number;
    fallback?: boolean;
  } | null>(null);
  const [clarificationOpen, setClarificationOpen] = useState(false);
  const [copiedLetter, setCopiedLetter] = useState(false);
  const [copiedChecklist, setCopiedChecklist] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const shouldCollapseOnResultRef = useRef(false);
  const lastResearchedGoalRef = useRef<string>(
    isRahulMode ? "I need an income certificate for a scholarship" : ""
  );
  const hasManualPolicyRef = useRef<boolean>(false);

  const solveViaHttpFallback = useCallback(
    async (
      docsToSolve: string[],
      currentGoal: string,
      currentJurisdiction: string,
      currentTarget: string,
      currentFocus: string | null,
      rulesToUse: ExtractedRule[],
      currentAge?: number
    ) => {
      try {
        const res = await fetch(`${API_BASE}/api/solve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            owned_docs: docsToSolve,
            target_doc: currentTarget || (isRahulMode ? "scholarship_form" : ""),
            focus_doc: currentFocus,
            custom_rules: rulesToUse.length > 0 ? rulesToUse : undefined,
            is_custom: !isRahulMode,
            goal_text: currentGoal,
            jurisdiction: currentJurisdiction || "India",
            age: currentAge,
          }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as SolveResult;
        if (data.auto_rules) {
          setCustomRules(data.auto_rules.rules);
          if (!currentTarget) {
            setTargetDoc(data.auto_rules.target_doc);
          }
        }
        setSolution(data);
        setInspectorTab("roadmap");
        if (shouldCollapseOnResultRef.current) {
          shouldCollapseOnResultRef.current = false;
          setIsSidebarCollapsed(true);
        }
        setWsError(null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Network error";
        setWsError(
          `Request failed (${msg}). Please ensure the backend service is running.`
        );
      } finally {
        setIsRunning(false);
      }
    },
    [isRahulMode]
  );

  const runInvestigation = useCallback(
    (
      docsToSolve: string[],
      currentGoal: string,
      currentJurisdiction: string,
      currentTarget: string,
      rulesToUse: ExtractedRule[],
      nextFocusDoc: string | null = null,
      currentAge?: number
    ) => {
      setIsRunning(true);
      setWsError(null);

      // On deployed Vercel / non-local origins or when custom rules are already loaded,
      // solve directly via HTTP for instant, lag-free updates without WS retry delays.
      if (!isLocalBrowser || rulesToUse.length > 0) {
        void solveViaHttpFallback(
          docsToSolve,
          currentGoal,
          currentJurisdiction,
          currentTarget,
          nextFocusDoc,
          rulesToUse,
          currentAge
        );
        return;
      }

      const payload: Record<string, unknown> = {
        owned_docs: docsToSolve,
        target_doc: currentTarget || (isRahulMode ? "scholarship_form" : ""),
        focus_doc: nextFocusDoc,
        goal_text: currentGoal,
        jurisdiction: currentJurisdiction || "India",
        age: currentAge,
        is_custom: !isRahulMode,
      };
      if (rulesToUse.length > 0) {
        payload.custom_rules = rulesToUse;
      }

      const existing = wsRef.current;
      if (existing && existing.readyState === WebSocket.OPEN) {
        existing.send(JSON.stringify(payload));
        return;
      }

      if (existing) {
        existing.close();
      }

      const connectAndSend = (retryCount: number) => {
        let didReceiveResult = false;
        let didOpen = false;
        const ws = new WebSocket(WS_URL);
        wsRef.current = ws;

        ws.onopen = () => {
          didOpen = true;
          ws.send(JSON.stringify(payload));
        };

        ws.onmessage = (msg) => {
          try {
            const parsed = JSON.parse(msg.data) as WsEvent;
            if (parsed.type === "result") {
              didReceiveResult = true;
              const resultPayload = parsed.payload as SolveResult;
              if (resultPayload.auto_rules) {
                setCustomRules(resultPayload.auto_rules.rules);
                if (!currentTarget) {
                  setTargetDoc(resultPayload.auto_rules.target_doc);
                }
              }
              setSolution(resultPayload);
              setInspectorTab("roadmap");
              if (shouldCollapseOnResultRef.current) {
                shouldCollapseOnResultRef.current = false;
                setIsSidebarCollapsed(true);
              }
              setIsRunning(false);
            }
          } catch {
            // Ignore malformed frame
          }
        };

        ws.onerror = () => {
          // Error details handled in onclose
        };

        ws.onclose = () => {
          if (wsRef.current === ws) {
            wsRef.current = null;
          }
          if (didReceiveResult) return;

          if (retryCount < 1) {
            setTimeout(() => {
              connectAndSend(retryCount + 1);
            }, 500);
            return;
          }

          void solveViaHttpFallback(
            docsToSolve,
            currentGoal,
            currentJurisdiction,
            currentTarget,
            nextFocusDoc,
            rulesToUse,
            currentAge
          );
        };
      };

      connectAndSend(0);
    },
    [isRahulMode, solveViaHttpFallback]
  );

  // Trigger Rahul's sample investigation automatically on mount; custom mode stays clean
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (isRahulMode) {
      timer = setTimeout(() => {
        runInvestigation(
          DEFAULT_RAHUL_DOCS,
          "I need an income certificate for a scholarship",
          "Bengaluru Urban, Karnataka",
          "scholarship_form",
          []
        );
      }, 0);
    }

    return () => {
      if (timer) clearTimeout(timer);
      wsRef.current?.close();
    };
  }, [isRahulMode, runInvestigation]);

  const discoveredWalletDocs: WalletDoc[] = useMemo(() => {
    if (isRahulMode && customRules.length === 0) {
      return RAHUL_WALLET_DOCS;
    }

    const ids = new Set<string>();
    for (const rule of customRules) {
      if (rule.document) ids.add(rule.document);
      for (const req of rule.requires_all || []) {
        if (req) ids.add(req);
      }
      for (const altGroup of rule.alternatives || []) {
        for (const alt of altGroup || []) {
          if (alt) ids.add(alt);
        }
      }
    }
    for (const manualId of manualWalletIds) {
      ids.add(manualId);
    }
    for (const owned of ownedDocs) {
      ids.add(owned);
    }

    return Array.from(ids)
      .filter((id) => id !== targetDoc)
      .map((id) => ({
        id,
        label: toDocLabel(id),
        authority: "Discovered / Custom",
      }));
  }, [isRahulMode, customRules, manualWalletIds, ownedDocs, targetDoc]);

  const extractedTargetOptions = useMemo(() => {
    const targets = new Set<string>();
    for (const rule of customRules) {
      if (rule.document) targets.add(rule.document);
    }
    return Array.from(targets);
  }, [customRules]);

  const handleToggleDoc = (docId: string) => {
    const next = ownedDocs.includes(docId)
      ? ownedDocs.filter((d) => d !== docId)
      : [...ownedDocs, docId];
    setOwnedDocs(next);

    if (isRahulMode || customRules.length > 0 || goalText.trim()) {
      runInvestigation(
        next,
        goalText,
        jurisdiction,
        targetDoc,
        customRules,
        focusDoc
      );
    }
  };

  const handleAddCustomDocument = () => {
    const id = toDocId(newDocInput);
    if (!id || id === targetDoc) return;
    if (!manualWalletIds.includes(id)) {
      setManualWalletIds((prev) => [...prev, id]);
    }
    const nextOwned = ownedDocs.includes(id) ? ownedDocs : [...ownedDocs, id];
    setOwnedDocs(nextOwned);
    setNewDocInput("");

    if (isRahulMode || customRules.length > 0 || goalText.trim()) {
      runInvestigation(
        nextOwned,
        goalText,
        jurisdiction,
        targetDoc,
        customRules,
        focusDoc
      );
    }
  };

  const handleDrillDown = useCallback(
    (nodeId: string) => {
      setFocusDoc(nodeId);
      setSelectedNodeId(null);
      runInvestigation(
        ownedDocs,
        goalText,
        jurisdiction,
        targetDoc,
        customRules,
        nodeId
      );
    },
    [ownedDocs, goalText, jurisdiction, targetDoc, customRules, runInvestigation]
  );

  const handleBackToMain = useCallback(() => {
    setFocusDoc(null);
    setSelectedNodeId(null);
    runInvestigation(
      ownedDocs,
      goalText,
      jurisdiction,
      targetDoc,
      customRules,
      null
    );
  }, [ownedDocs, goalText, jurisdiction, targetDoc, customRules, runInvestigation]);

  const handleSelectNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    setInspectorTab("evidence");
    setMobilePanel("inspector");
  };

  const applyExtractedRules = (data: ExtractResponse) => {
    setExtractResult(data);
    if (data.rules && data.rules.length > 0) {
      hasManualPolicyRef.current = true;
      setCustomRules(data.rules);
      if (!targetDoc.trim()) {
        setTargetDoc(data.rules[0].document);
      }
    }
  };

  const handlePdfUpload = async (file: File) => {
    setIsExtracting(true);
    setExtractResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("source_name", file.name);

      const res = await fetch(`${API_BASE}/api/extract`, {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as ExtractResponse;
      applyExtractedRules(data);
    } catch {
      setExtractResult({
        rules: [],
        tokens_used: 0,
        error: "Failed to reach POST /api/extract on 127.0.0.1:8000.",
      });
    } finally {
      setIsExtracting(false);
    }
  };

  const handleTextExtract = async () => {
    if (!policyText.trim()) return;
    setIsExtracting(true);
    setExtractResult(null);
    try {
      const res = await fetch(`${API_BASE}/api/extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: policyText,
          source_name: policySourceName.trim() || "Custom Policy",
          page_number: 1,
        }),
      });
      const data = (await res.json()) as ExtractResponse;
      applyExtractedRules(data);
    } catch {
      setExtractResult({
        rules: [],
        tokens_used: 0,
        error: "Failed to reach POST /api/extract on 127.0.0.1:8000.",
      });
    } finally {
      setIsExtracting(false);
    }
  };

  const handleDraftClarification = async () => {
    if (!solution) return;
    setIsDraftingClarification(true);
    setCopiedLetter(false);
    try {
      const res = await fetch(`${API_BASE}/api/draft-clarification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal_text: goalText || `Obtain ${targetDoc}`,
          missing_docs: solution.blocked_by,
          cycles_detected: solution.cycles_detected,
          target_doc: solution.target_doc,
        }),
      });
      const data = await res.json();
      setClarificationData(data);
      setClarificationOpen(true);
    } catch {
      setClarificationData({
        subject: "Request for Alternative Proof Clarification",
        letter:
          "Unable to reach /api/draft-clarification. Ensure FastAPI is running on 127.0.0.1:8000.",
        tokens_used: 0,
        fallback: true,
      });
      setClarificationOpen(true);
    } finally {
      setIsDraftingClarification(false);
    }
  };

  const handleCopyLetter = async () => {
    if (!clarificationData) return;
    try {
      await navigator.clipboard.writeText(clarificationData.letter);
      setCopiedLetter(true);
      setTimeout(() => setCopiedLetter(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const selectedNodeEvidence = useMemo(() => {
    if (!solution || !selectedNodeId) return null;
    const node = solution.graph_data.nodes.find((n) => n.id === selectedNodeId);
    if (!node) return null;
    const step = solution.steps.find((s) => s.document === selectedNodeId);
    const incomingEdges = solution.graph_data.edges.filter(
      (e) => e.target === selectedNodeId
    );
    return { node, step, incomingEdges };
  }, [solution, selectedNodeId]);

  const canRunInvestigation =
    isRahulMode || goalText.trim().length > 0 || customRules.length > 0;

  const checklistData = useMemo(() => {
    const goalLabel =
      goalText.trim() || toDocLabel(targetDoc || "Target Document");
    const jurisdictionLabel = jurisdiction.trim() || "India";
    const generatedDate = new Date().toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });

    let overallStatus = "PENDING INVESTIGATION";
    if (solution) {
      if (solution.reachable) {
        overallStatus = "READY TO APPLY";
      } else if (solution.cycles_detected.length > 0) {
        overallStatus = "LOOP BLOCKED";
      } else {
        overallStatus = "BLOCKED - Missing Documents";
      }
    }

    const ownedItems = ownedDocs.map((id) => toDocLabel(id));

    const missingMap = new Map<
      string,
      { label: string; hint: string }
    >();
    if (solution) {
      for (const node of solution.graph_data.nodes) {
        if (
          node.data.status === "blocked" ||
          node.data.status === "loop_blocked"
        ) {
          const ai = node.data.action_info;
          let hint = "";
          if (ai) {
            const fee = (ai.estimated_fee || "").replace(/₹/g, "Rs. ");
            const time = ai.processing_time || "";
            if (ai.portal_url) {
              hint = `Apply at ${ai.portal_name}${fee || time ? ` (${[fee, time].filter(Boolean).join(", ")})` : ""}`;
            } else if (ai.portal_name) {
              hint = `${ai.portal_name}${fee || time ? ` (${[fee, time].filter(Boolean).join(", ")})` : ""}`;
            }
          }
          missingMap.set(node.id, { label: node.data.label, hint });
        }
      }
      for (const docId of solution.blocked_by) {
        if (!missingMap.has(docId) && docId !== solution.target_doc) {
          missingMap.set(docId, { label: toDocLabel(docId), hint: "" });
        }
      }
    }
    const missingItems = Array.from(missingMap.values());

    const sequenceSteps = (solution?.steps || []).map((s) => ({
      step: s.step,
      label: s.label,
      citation: s.citation,
      condition: s.winning_rule.condition,
    }));

    const exceptionNotes = (solution?.steps || [])
      .filter((s) => s.winning_rule.type === "exception")
      .map((s) => ({
        document: s.label,
        citation: s.citation || s.winning_rule.source || "Official Circular",
        condition: s.winning_rule.condition || "",
      }));

    const lines: string[] = [
      "WayDoc Govt - Counter Submission Checklist",
      "==========================================",
      `Goal: ${goalLabel}`,
      `Jurisdiction: ${jurisdictionLabel}`,
      `Generated Date: ${generatedDate}`,
      `Overall Status: ${overallStatus}`,
      "",
      "1. DOCUMENTS YOU ALREADY HAVE:",
      ...(ownedItems.length > 0
        ? ownedItems.map((item) => `  [x] ${item}`)
        : ["  None yet"]),
      "",
      "2. MISSING DOCUMENTS TO BRING / ARRANGE FIRST:",
      ...(missingItems.length > 0
        ? missingItems.map(
            (m) => `  [ ] ${m.label}${m.hint ? ` - ${m.hint}` : ""}`
          )
        : ["  None - all required documents available"]),
      "",
      "3. EXACT APPLICATION SEQUENCE:",
      ...(sequenceSteps.length > 0
        ? sequenceSteps.map(
            (s) =>
              `  ${s.step}. ${s.label}${s.citation ? ` (${s.citation})` : ""}`
          )
        : ["  No complete sequence available yet."]),
    ];

    if (exceptionNotes.length > 0) {
      lines.push("", "4. EXCEPTION / CIRCULAR NOTE (SHOW OFFICER IF ASKED):");
      for (const note of exceptionNotes) {
        lines.push(
          `  * ${note.document} [${note.citation}]: ${note.condition}`
        );
      }
    }

    lines.push(
      "",
      "------------------------------------------",
      "Generated by WayDoc Govt - Your way through govt documents. Verify fees and rules on the official portal."
    );

    return {
      goalLabel,
      jurisdictionLabel,
      generatedDate,
      overallStatus,
      ownedItems,
      missingItems,
      sequenceSteps,
      exceptionNotes,
      plainText: lines.join("\n"),
    };
  }, [goalText, jurisdiction, targetDoc, ownedDocs, solution]);

  const handleCopyChecklist = async () => {
    try {
      await navigator.clipboard.writeText(checklistData.plainText);
      setCopiedChecklist(true);
      setTimeout(() => setCopiedChecklist(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handlePrintChecklist = () => {
    window.print();
  };

  return (
    <div className="mesh-gradient flex min-h-screen flex-col bg-[#09090B] text-zinc-100 print:block print:bg-white print:text-black">
      {/* Top Workspace Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#09090B]/85 backdrop-blur-xl print:hidden">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900/70 px-2.5 py-1.5 text-xs text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Home</span>
            </Link>
            <Link
              href="/"
              className="flex items-center gap-2 text-sm font-semibold tracking-tight text-white transition-opacity hover:opacity-85"
            >
              <GitBranch className="h-4 w-4 text-emerald-400" />
              <span>WayDoc Govt</span>
              <span className="hidden rounded-md border border-white/10 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline">
                WORKSPACE
              </span>
            </Link>
          </div>

          {/* Mobile Panel Switcher */}
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-zinc-900/80 p-0.5 lg:hidden">
            {(["wallet", "graph", "inspector"] as const).map((panel) => (
              <button
                key={panel}
                type="button"
                onClick={() => setMobilePanel(panel)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                  mobilePanel === panel
                    ? "bg-white text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {panel}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-zinc-900/80 px-3 py-1 font-mono text-[11px] text-zinc-300 lg:flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  wsError
                    ? "bg-rose-500 shadow-[0_0_8px_#F43F5E]"
                    : isRunning
                      ? "animate-pulse bg-amber-400 shadow-[0_0_8px_#F59E0B]"
                      : "bg-emerald-500 shadow-[0_0_8px_#10B981]"
                }`}
              />
              <span>
                {wsError
                  ? "WS Disconnected"
                  : isRunning
                    ? "Streaming Pipeline..."
                    : "Engine Ready"}
              </span>
            </div>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* 3-Column IDE Grid */}
      <main
        className={`mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-4 p-4 transition-all duration-300 ease-in-out lg:h-[calc(100vh-3.5rem)] lg:overflow-hidden lg:p-5 print:hidden ${
          isSidebarCollapsed
            ? "lg:grid-cols-[48px_1fr_370px]"
            : "lg:grid-cols-[340px_1fr_370px]"
        }`}
      >
        {/* LEFT PANEL: Document Wallet & Goal (Collapsible on Desktop) */}
        <section
          className={`glass-panel relative flex flex-col rounded-2xl border border-white/10 transition-all duration-300 ease-in-out lg:h-full ${
            isSidebarCollapsed
              ? "lg:items-center lg:overflow-hidden lg:p-2"
              : "custom-scrollbar gap-4 p-4 lg:overflow-y-auto"
          } ${mobilePanel === "wallet" ? "flex" : "hidden lg:flex"}`}
        >
          {isSidebarCollapsed ? (
            <div className="hidden h-full flex-col items-center justify-between py-2 lg:flex">
              <button
                type="button"
                title="Edit Goal & Wallet"
                onClick={() => setIsSidebarCollapsed(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-zinc-900/90 text-zinc-300 transition-colors hover:border-emerald-500/40 hover:bg-zinc-800 hover:text-white"
              >
                <ChevronsRight className="h-4 w-4" />
              </button>
              <span
                title="Edit Goal & Wallet"
                className="cursor-pointer font-mono text-[10px] tracking-widest text-zinc-500 [writing-mode:vertical-rl] hover:text-zinc-300"
                onClick={() => setIsSidebarCollapsed(false)}
              >
                GOAL &amp; WALLET
              </span>
              <span className="h-2 w-2 rounded-full bg-emerald-500/60" />
            </div>
          ) : (
            <>
              {/* Goal & Jurisdiction */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    Citizen Goal
                  </span>
                  <div className="flex items-center gap-1.5">
                    {isRahulMode && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                        <MapPin className="h-3 w-3" />
                        Bengaluru Urban · Student
                      </span>
                    )}
                    <button
                      type="button"
                      title="Collapse sidebar"
                      onClick={() => setIsSidebarCollapsed(true)}
                      className="hidden h-6 w-6 items-center justify-center rounded-md border border-white/10 bg-zinc-900/80 text-zinc-400 transition-colors hover:border-white/25 hover:text-white lg:inline-flex"
                    >
                      <ChevronsLeft className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
            <textarea
              rows={2}
              value={goalText}
              onChange={(e) => {
                const nextGoal = e.target.value;
                setGoalText(nextGoal);
                if (
                  !isRahulMode &&
                  !hasManualPolicyRef.current &&
                  nextGoal.trim() !== lastResearchedGoalRef.current
                ) {
                  setTargetDoc("");
                }
              }}
              className="w-full resize-none rounded-xl border border-white/10 bg-zinc-950/80 px-3 py-2 text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none"
              placeholder="e.g., I need a caste certificate for admission"
            />

            {!isRahulMode && (
              <div className="space-y-2">
                <div className="grid grid-cols-[1fr_76px] gap-2">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      Jurisdiction
                    </label>
                    <input
                      type="text"
                      value={jurisdiction}
                      onChange={(e) => setJurisdiction(e.target.value)}
                      placeholder="e.g., Bengaluru Urban"
                      className="w-full rounded-xl border border-white/10 bg-zinc-950/80 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      Age
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={age}
                      onChange={(e) => {
                        setAge(e.target.value);
                        if (!hasManualPolicyRef.current) {
                          setTargetDoc("");
                        }
                      }}
                      placeholder="24"
                      className="w-full rounded-xl border border-white/10 bg-zinc-950/80 px-2.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Target Document
                  </label>
                  <input
                    type="text"
                    value={targetDoc}
                    onChange={(e) => setTargetDoc(e.target.value)}
                    list="extracted-targets"
                    placeholder="Auto-detected from goal"
                    className="w-full rounded-xl border border-white/10 bg-zinc-950/80 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none"
                  />
                  <datalist id="extracted-targets">
                    {extractedTargetOptions.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>
              </div>
            )}
          </div>

          {/* Optional Circular Accordion (PDF Upload or Paste Text) */}
          <div className="border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => setIsCircularOpen((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-zinc-950/60 px-3 py-2 text-left text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
            >
              <span>Have a specific circular? (Optional)</span>
              <ChevronDown
                className={`h-4 w-4 text-zinc-400 transition-transform ${
                  isCircularOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {isCircularOpen && (
              <div className="mt-2.5">
                <div className="mb-2.5 grid grid-cols-2 rounded-lg border border-white/10 bg-zinc-950/70 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPolicyInputTab("pdf")}
                    className={`rounded-md py-1.5 text-[11px] font-medium transition-colors ${
                      policyInputTab === "pdf"
                        ? "bg-zinc-800 text-white"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    Upload Policy PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setPolicyInputTab("text")}
                    className={`rounded-md py-1.5 text-[11px] font-medium transition-colors ${
                      policyInputTab === "text"
                        ? "bg-zinc-800 text-white"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    Paste Policy Text
                  </button>
                </div>

                {policyInputTab === "pdf" ? (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePdfUpload(f);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const f = e.dataTransfer.files?.[0];
                        if (f) handlePdfUpload(f);
                      }}
                      className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-zinc-950/60 px-3 py-3.5 text-center transition-colors hover:border-amber-500/40 hover:bg-zinc-900/70"
                    >
                      {isExtracting ? (
                        <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
                      ) : (
                        <UploadCloud className="h-5 w-5 text-zinc-400" />
                      )}
                      <span className="text-xs font-medium text-zinc-200">
                        {isExtracting
                          ? "Extracting rules via Groq Cloud..."
                          : "Upload Policy PDF"}
                      </span>
                      <span className="text-[11px] text-zinc-500">
                        POST /api/extract · PyMuPDF + Groq
                      </span>
                    </button>
                  </>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={policySourceName}
                      onChange={(e) => setPolicySourceName(e.target.value)}
                      placeholder="Source name (e.g., Revenue Circular 2026)"
                      className="w-full rounded-xl border border-white/10 bg-zinc-950/80 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/50 focus:outline-none"
                    />
                    <textarea
                      rows={3}
                      value={policyText}
                      onChange={(e) => setPolicyText(e.target.value)}
                      placeholder="Paste circular rules, e.g.: Caste certificate requires residence proof and parent ID. Exception: School bonafide certificate + utility bill waives residence proof."
                      className="w-full resize-none rounded-xl border border-white/10 bg-zinc-950/80 px-3 py-2 text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/50 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isExtracting || !policyText.trim()}
                      onClick={handleTextExtract}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/25 disabled:opacity-50"
                    >
                      {isExtracting ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Extracting Rules...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Extract Rules via Groq</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {extractResult && (
                  <div className="mt-2.5 rounded-xl border border-white/10 bg-zinc-950/80 p-3 text-[11px]">
                    {extractResult.error ? (
                      <div className="flex items-start gap-2 text-amber-300">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{extractResult.error}</span>
                      </div>
                    ) : (
                      <div className="space-y-1 text-zinc-300">
                        <div className="flex items-center justify-between font-mono text-emerald-300">
                          <span>
                            Extracted {extractResult.rules.length} rule(s)
                          </span>
                          <span>{extractResult.tokens_used} tokens</span>
                        </div>
                        {extractResult.rules.slice(0, 3).map((r, i) => (
                          <p key={i} className="truncate text-zinc-400">
                            • {r.document} ({r.status})
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Wallet Document Toggles */}
          <div className="flex-1 border-t border-white/10 pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                Document Wallet ({ownedDocs.length}/
                {discoveredWalletDocs.length})
              </span>
              <span className="text-[11px] text-zinc-500">
                Auto-solves on toggle
              </span>
            </div>

            {discoveredWalletDocs.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 bg-zinc-950/50 p-3 text-center text-[11px] text-zinc-500">
                Extract rules above or add documents below to populate your
                wallet.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {discoveredWalletDocs.map((doc) => {
                  const enabled = ownedDocs.includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleToggleDoc(doc.id)}
                      className={`group flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-all ${
                        enabled
                          ? "border-emerald-500/35 bg-emerald-500/10 hover:border-emerald-500/50"
                          : "border-white/10 bg-zinc-900/60 hover:border-white/20"
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate text-xs font-medium text-white">
                          {doc.label}
                        </p>
                        <p className="truncate font-mono text-[10px] text-zinc-500">
                          {doc.id}
                        </p>
                      </div>

                      <div
                        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                          enabled ? "bg-emerald-500" : "bg-zinc-700"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                            enabled ? "left-[18px]" : "left-0.5"
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* + Add Document Input */}
            <div className="mt-2.5 flex gap-1.5">
              <input
                type="text"
                value={newDocInput}
                onChange={(e) => setNewDocInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCustomDocument();
                  }
                }}
                placeholder="Add owned doc (e.g., aadhaar)"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-zinc-950/80 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCustomDocument}
                disabled={!newDocInput.trim()}
                className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-zinc-800 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Run Investigation CTA */}
          <button
            type="button"
            disabled={isRunning || !canRunInvestigation}
            onClick={() => {
              const trimmedGoal = goalText.trim();
              const parsedAge = age.trim() ? Number(age.trim()) : undefined;
              const researchKey = `${trimmedGoal}|${age.trim()}`;
              shouldCollapseOnResultRef.current = true;

              if (
                !isRahulMode &&
                !hasManualPolicyRef.current &&
                researchKey !== lastResearchedGoalRef.current
              ) {
                setCustomRules([]);
                setTargetDoc("");
                setOwnedDocs([]);
                setManualWalletIds([]);
                setFocusDoc(null);
                setSelectedNodeId(null);
                setSolution(null);
                lastResearchedGoalRef.current = researchKey;
                runInvestigation(
                  [],
                  goalText,
                  jurisdiction,
                  "",
                  [],
                  null,
                  parsedAge
                );
                return;
              }

              lastResearchedGoalRef.current = researchKey;
              setFocusDoc(null);
              runInvestigation(
                ownedDocs,
                goalText,
                jurisdiction,
                targetDoc,
                customRules,
                null,
                parsedAge
              );
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-zinc-950 shadow-sm transition-all hover:bg-zinc-200 active:scale-[0.98] disabled:opacity-50"
          >
            {isRunning ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Investigating...</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Run Investigation</span>
              </>
            )}
          </button>

          {wsError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-[11px] text-rose-200">
              {wsError}
            </div>
          )}
            </>
          )}
        </section>

        {/* CENTER PANEL: Dependency Graph (React Flow) */}
        <section
          className={`min-h-[520px] lg:h-full lg:min-h-0 ${
            mobilePanel === "graph" ? "block" : "hidden lg:block"
          }`}
        >
          <WorkspaceDependencyGraph
            solution={solution}
            isRunning={isRunning}
            selectedNodeId={selectedNodeId}
            onSelectNode={handleSelectNode}
            mainTargetDoc={targetDoc}
            focusDoc={focusDoc}
            isFocusDocOwned={Boolean(focusDoc && ownedDocs.includes(focusDoc))}
            onDrillDown={handleDrillDown}
            onBackToMain={handleBackToMain}
            onToggleOwned={handleToggleDoc}
            onOpenSidebar={() => {
              setIsSidebarCollapsed(false);
              setMobilePanel("wallet");
            }}
            emptyMessage={
              isRahulMode
                ? 'Click "Run Investigation" to map certificate dependencies and detect loops.'
                : "Enter your goal and jurisdiction, then click Run Investigation to map requirements automatically"
            }
          />
        </section>

        {/* RIGHT PANEL: Evidence & Roadmap Inspector */}
        <section
          className={`glass-panel flex flex-col overflow-hidden rounded-2xl border border-white/10 lg:h-full ${
            mobilePanel === "inspector" ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* Inspector Tabs */}
          <div className="grid grid-cols-2 border-b border-white/10 bg-zinc-950/75 p-1">
            {(
              [
                { id: "evidence", label: "Evidence", icon: Search },
                { id: "roadmap", label: "Roadmap", icon: ListChecks },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = inspectorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInspectorTab(tab.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors ${
                    active
                      ? "bg-zinc-800 text-white shadow-sm"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          <div className="custom-scrollbar flex-1 overflow-y-auto p-4">

            {inspectorTab === "evidence" && (
              <div>
                {selectedNodeEvidence ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-white/10 bg-zinc-950/75 p-4">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                        Selected Document
                      </span>
                      <h3 className="mt-1 text-base font-semibold text-white">
                        {selectedNodeEvidence.node.data.label}
                      </h3>
                      {selectedNodeEvidence.node.data.authority && (
                        <p className="text-xs text-zinc-400">
                          {selectedNodeEvidence.node.data.authority}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <span className="rounded-full border border-white/10 bg-zinc-900 px-2.5 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                          Status: {selectedNodeEvidence.node.data.status}
                        </span>
                        {selectedNodeEvidence.node.data.in_cycle && (
                          <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 font-mono text-[10px] text-rose-300">
                            In Cycle
                          </span>
                        )}
                      </div>

                      {selectedNodeEvidence.node.data.has_sub_graph && (
                        <button
                          type="button"
                          onClick={() =>
                            handleDrillDown(selectedNodeEvidence.node.id)
                          }
                          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
                        >
                          <GitBranch className="h-3.5 w-3.5" />
                          <span>Open Sub-Graph (How to Get)</span>
                        </button>
                      )}
                    </div>

                    {selectedNodeEvidence.step ? (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>
                              Winning Rule (
                              {toDocLabel(
                                selectedNodeEvidence.step.winning_rule.type
                              )}
                              )
                            </span>
                          </div>
                        </div>
                        {selectedNodeEvidence.step.winning_rule.condition && (
                          <p className="mt-2 text-xs text-zinc-200">
                            {formatReadableText(
                              selectedNodeEvidence.step.winning_rule.condition
                            )}
                          </p>
                        )}
                        <div className="mt-3 space-y-1 border-t border-white/10 pt-2.5 text-[11px] text-zinc-400">
                          <p>
                            Source:{" "}
                            <span className="text-zinc-200">
                              {selectedNodeEvidence.step.winning_rule.source}
                            </span>
                          </p>
                          <p>
                            Page:{" "}
                            <span className="text-zinc-200">
                              p. {selectedNodeEvidence.step.winning_rule.page}
                            </span>
                          </p>
                          <p>
                            Requires (AND):{" "}
                            <span className="text-zinc-200">
                              {selectedNodeEvidence.step.requires
                                .map(toDocLabel)
                                .join(", ")}
                            </span>
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-4 text-xs text-zinc-400">
                        {selectedNodeEvidence.node.data.status === "owned"
                          ? "This document is already in your wallet."
                          : "No satisfied winning rule yet. Check incoming dependency conditions below."}
                      </div>
                    )}

                    {selectedNodeEvidence.incomingEdges.length > 0 && (
                      <div className="space-y-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                          Published Rules Targeting This Node
                        </span>
                        {selectedNodeEvidence.incomingEdges.map((edge) => (
                          <div
                            key={edge.id}
                            className="rounded-xl border border-white/10 bg-zinc-950/60 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span
                                className={
                                  edge.data.rule_type === "exception"
                                    ? "font-medium text-amber-300"
                                    : "font-medium text-zinc-400"
                                }
                              >
                                {toDocLabel(edge.data.rule_type)}
                              </span>
                              <span className="text-zinc-500">
                                {edge.data.source}, p. {edge.data.page}
                              </span>
                            </div>
                            <p className="mt-1.5 font-medium text-zinc-200">
                              Requires {toDocLabel(edge.source)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Next Step — Apply Online Card */}
                    {selectedNodeEvidence.node.data.action_info && (
                      <div className="glass-panel rounded-xl border border-white/10 bg-zinc-950/80 p-4">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
                          Next Step — Apply Online
                        </span>

                        <div className="mt-3 grid grid-cols-2 gap-2.5">
                          <div className="rounded-lg border border-white/10 bg-zinc-900/70 px-3 py-2">
                            <span className="block font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                              EST. FEE
                            </span>
                            <span className="mt-0.5 block text-xs font-semibold text-white">
                              {
                                selectedNodeEvidence.node.data.action_info
                                  .estimated_fee
                              }
                            </span>
                          </div>
                          <div className="rounded-lg border border-white/10 bg-zinc-900/70 px-3 py-2">
                            <span className="block font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                              PROCESSING TIME
                            </span>
                            <span className="mt-0.5 block text-xs font-semibold text-white">
                              {
                                selectedNodeEvidence.node.data.action_info
                                  .processing_time
                              }
                            </span>
                          </div>
                        </div>

                        {selectedNodeEvidence.node.data.action_info
                          .portal_url ? (
                          <a
                            href={
                              selectedNodeEvidence.node.data.action_info
                                .portal_url
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 hover:text-white"
                          >
                            <span>
                              Apply at{" "}
                              {
                                selectedNodeEvidence.node.data.action_info
                                  .portal_name
                              }
                            </span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <p className="mt-3 rounded-lg border border-white/10 bg-zinc-900/60 px-3 py-2 text-[11px] text-zinc-400">
                            Complete offline at a local notary / photo studio /
                            Seva Kendra.
                          </p>
                        )}

                        <p className="mt-2.5 text-center text-[10px] text-zinc-500">
                          Fees and timelines are estimates—verify on the
                          official portal.
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <FileText className="mb-2 h-6 w-6 text-zinc-600" />
                    <p className="text-xs text-zinc-400">
                      Click any node in the Dependency Graph to inspect its
                      source, page number, and AND/OR conditions.
                    </p>
                  </div>
                )}
              </div>
            )}

            {inspectorTab === "roadmap" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    Application Sequence
                  </span>
                  {solution && (
                    <span
                      className={`font-mono text-[11px] ${
                        solution.eligibility?.eligible === false
                          ? "text-rose-400"
                          : solution.reachable
                            ? "text-emerald-400"
                            : "text-rose-400"
                      }`}
                    >
                      {solution.eligibility?.eligible === false
                        ? "NOT ELIGIBLE"
                        : solution.reachable
                          ? "READY"
                          : "BLOCKED"}
                    </span>
                  )}
                </div>

                {/* Exportable Go-to-Counter Checklist Bar */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!solution}
                    onClick={handlePrintChecklist}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-zinc-900/80 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:bg-zinc-800 hover:text-white disabled:opacity-40"
                  >
                    <Printer className="h-3.5 w-3.5 text-zinc-300" />
                    <span>Print / Save PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={!solution}
                    onClick={handleCopyChecklist}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-zinc-900/80 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-emerald-500/40 hover:bg-zinc-800 hover:text-white disabled:opacity-40"
                  >
                    {copiedChecklist ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-zinc-300" />
                        <span>Copy Checklist</span>
                      </>
                    )}
                  </button>
                </div>

                {solution?.eligibility?.eligible === false ? (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
                      <AlertOctagon className="h-4 w-4 text-rose-400" />
                      <span>Not Eligible</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-zinc-200">
                      {solution.eligibility.reason}
                    </p>
                    {solution.eligibility.source && (
                      <p className="mt-2 font-mono text-[10px] text-zinc-400">
                        Reference: {solution.eligibility.source}
                      </p>
                    )}
                  </div>
                ) : solution && !solution.reachable ? (
                  <div className="rounded-xl border border-amber-500/35 bg-gradient-to-br from-rose-500/10 via-zinc-950/80 to-amber-500/10 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                      <AlertOctagon className="h-4 w-4 text-rose-400" />
                      <span>When No Route Works — Recovery Action</span>
                    </div>

                    <div className="mt-3 space-y-2 text-xs">
                      <div>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                          Missing Evidence
                        </span>
                        <p className="mt-0.5 font-medium text-rose-200">
                          {solution.blocked_by.length > 0
                            ? solution.blocked_by.map(toDocLabel).join(", ")
                            : "Required supporting proof"}
                        </p>
                      </div>

                      {solution.cycles_detected.length > 0 && (
                        <div>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                            Conflicting Cycle
                          </span>
                          <p className="mt-0.5 text-xs font-medium text-amber-200/90">
                            {solution.cycles_detected[0]
                              .concat(solution.cycles_detected[0][0])
                              .map(toDocLabel)
                              .join(" → ")}
                          </p>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isDraftingClarification}
                      onClick={handleDraftClarification}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 disabled:opacity-60"
                    >
                      {isDraftingClarification ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Drafting via Groq Cloud...</span>
                        </>
                      ) : (
                        <>
                          <Mail className="h-3.5 w-3.5" />
                          <span>Draft Clarification Request</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : solution && solution.steps.length > 0 ? (
                  <div className="space-y-2.5">
                    {solution.steps.map((step) => (
                      <div
                        key={step.document}
                        className={`rounded-xl border p-3.5 ${
                          step.winning_rule.type === "exception"
                            ? "border-amber-500/35 bg-amber-500/10"
                            : "border-emerald-500/30 bg-emerald-500/5"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[11px] font-semibold text-white">
                            {step.step}. {step.label}
                          </span>
                          <CheckCircle2
                            className={`h-4 w-4 ${
                              step.winning_rule.type === "exception"
                                ? "text-amber-400"
                                : "text-emerald-400"
                            }`}
                          />
                        </div>
                        <p className="mt-1 text-xs text-zinc-300">
                          {step.winning_rule.condition}
                        </p>
                        {step.citation && (
                          <p className="mt-2 font-mono text-[10px] text-zinc-400">
                            Citation: {step.citation}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-4 text-xs text-zinc-400">
                    Run an investigation to view the ordered application
                    roadmap.
                  </div>
                )}

                <div className="border-t border-white/10 pt-3">
                  <a
                    href="https://github.com/TEJAS-creator/WayDoc-Govt/releases/latest/download/waydoc-govt.zip"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-zinc-100 transition-colors hover:border-emerald-500/40 hover:bg-zinc-800"
                  >
                    <PanelRight className="h-4 w-4 text-emerald-400" />
                    <span>Guide Me (Chrome)</span>
                  </a>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Clarification Letter Modal */}
      {clarificationOpen && clarificationData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm print:hidden">
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="glass-panel flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-zinc-950/95 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
                  Official Clarification Draft
                </span>
                <h3 className="mt-0.5 text-sm font-semibold text-white">
                  {clarificationData.subject}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setClarificationOpen(false)}
                className="rounded-lg border border-white/10 p-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="custom-scrollbar flex-1 overflow-y-auto p-5">
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-zinc-200">
                {clarificationData.letter}
              </pre>
            </div>

            <div className="flex items-center justify-between border-t border-white/10 px-5 py-3.5">
              <span className="font-mono text-[11px] text-zinc-500">
                {clarificationData.fallback
                  ? "Deterministic template"
                  : `Groq Cloud · ${clarificationData.tokens_used} tokens`}
              </span>
              <button
                type="button"
                onClick={handleCopyLetter}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
              >
                {copiedLetter ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy to Clipboard</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Dedicated A4 Counter Checklist Print View */}
      <section className="hidden bg-white p-2 text-black print:block">
        <div className="border-b-2 border-black pb-4">
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-600">
            WayDoc Govt — Counter Submission Checklist
          </p>
          <h1 className="mt-1 text-2xl font-bold text-black">
            {checklistData.goalLabel}
          </h1>
          <div className="mt-3 grid grid-cols-3 gap-4 text-xs">
            <div>
              <span className="font-semibold">Jurisdiction:</span>{" "}
              {checklistData.jurisdictionLabel}
            </div>
            <div>
              <span className="font-semibold">Generated Date:</span>{" "}
              {checklistData.generatedDate}
            </div>
            <div>
              <span className="font-semibold">Overall Status:</span>{" "}
              <span className="font-bold">{checklistData.overallStatus}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-6 text-sm">
          <div>
            <h2 className="border-b border-zinc-300 pb-1 text-xs font-bold uppercase tracking-wider text-zinc-700">
              Documents You Already Have
            </h2>
            {checklistData.ownedItems.length > 0 ? (
              <ul className="mt-2 space-y-1.5 font-mono text-xs">
                {checklistData.ownedItems.map((item) => (
                  <li key={item}>[x] {item}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-zinc-600">None yet</p>
            )}
          </div>

          <div>
            <h2 className="border-b border-zinc-300 pb-1 text-xs font-bold uppercase tracking-wider text-zinc-700">
              Missing Documents to Bring / Arrange First
            </h2>
            {checklistData.missingItems.length > 0 ? (
              <ul className="mt-2 space-y-1.5 font-mono text-xs">
                {checklistData.missingItems.map((item) => (
                  <li key={item.label}>
                    [ ] {item.label}
                    {item.hint ? ` - ${item.hint}` : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-zinc-600">
                None — all required documents available.
              </p>
            )}
          </div>

          <div>
            <h2 className="border-b border-zinc-300 pb-1 text-xs font-bold uppercase tracking-wider text-zinc-700">
              Exact Application Sequence
            </h2>
            {checklistData.sequenceSteps.length > 0 ? (
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs">
                {checklistData.sequenceSteps.map((step) => (
                  <li key={step.step}>
                    <span className="font-semibold">{step.label}</span>
                    {step.citation ? ` (${step.citation})` : ""}
                    {step.condition ? ` — ${step.condition}` : ""}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-xs text-zinc-600">
                No complete sequence available yet.
              </p>
            )}
          </div>

          {checklistData.exceptionNotes.length > 0 && (
            <div className="rounded border-2 border-black p-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-black">
                Exception / Circular Note (To Show the Officer if Asked)
              </h2>
              <ul className="mt-2 space-y-2 text-xs">
                {checklistData.exceptionNotes.map((note) => (
                  <li key={note.document}>
                    <span className="font-semibold">{note.document}</span> [
                    {note.citation}]: {note.condition}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <footer className="mt-8 border-t border-zinc-300 pt-3 text-[11px] text-zinc-600">
          Generated by WayDoc Govt — Your way through govt documents. Verify
          fees and rules on the official portal.
        </footer>
      </section>
    </div>
  );
}

function WorkspaceRouter() {
  const searchParams = useSearchParams();
  const isRahulMode = searchParams.get("sample") === "rahul";
  const newToken = searchParams.get("new") ?? "default";
  return (
    <WorkspaceContent
      key={isRahulMode ? "rahul" : `custom-${newToken}`}
      isRahulMode={isRahulMode}
    />
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#09090B] p-12 text-center text-sm text-zinc-500">
          Loading WayDoc Govt Workspace...
        </div>
      }
    >
      <WorkspaceRouter />
    </Suspense>
  );
}
