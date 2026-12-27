"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  FileText,
  Home,
  Receipt,
  ShieldCheck,
  Sparkles,
  Unlock,
} from "lucide-react";

type LoopMode = "blocked" | "unlocked";

interface NodeItem {
  id: string;
  title: string;
  authority: string;
  requires: string;
  exceptionText: string;
  stepOrder: string;
  icon: typeof Receipt;
}

const NODES: NodeItem[] = [
  {
    id: "income",
    title: "Income Certificate",
    authority: "Tehsildar / Revenue Dept",
    requires: "Requires Ration Card",
    exceptionText: "Unlocked via Self-Declaration + Pay Slip",
    stepOrder: "Step 1",
    icon: Receipt,
  },
  {
    id: "residence",
    title: "Residence Certificate",
    authority: "District Magistrate Office",
    requires: "Requires Income Certificate",
    exceptionText: "Issued using Income Certificate",
    stepOrder: "Step 2",
    icon: Home,
  },
  {
    id: "ration",
    title: "Ration Card",
    authority: "Food & Civil Supplies",
    requires: "Requires Residence Certificate",
    exceptionText: "Completed via Residence Certificate",
    stepOrder: "Step 3",
    icon: FileText,
  },
];

export function LoopPreviewCard() {
  const [mode, setMode] = useState<LoopMode>("blocked");
  const isBlocked = mode === "blocked";

  return (
    <motion.div
      id="sample-case"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto mt-14 w-full max-w-4xl"
    >
      {/* Subtle ambient glow behind card */}
      <div
        className={`pointer-events-none absolute -inset-px rounded-2xl opacity-50 blur-2xl transition-colors duration-700 ${
          isBlocked
            ? "bg-gradient-to-r from-rose-500/15 via-amber-500/10 to-rose-500/15"
            : "bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-emerald-500/15"
        }`}
      />

      <div className="glass-panel relative overflow-hidden rounded-2xl border border-white/10 shadow-2xl">
        {/* Card Header Bar */}
        <div className="flex flex-col gap-4 border-b border-white/10 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
              <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
              <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
            </div>
            <div className="h-4 w-px bg-white/10" />
            <span className="font-mono text-xs text-zinc-400">
              case://rahul-sharma-state-portal
            </span>
          </div>

          {/* Animated Mode Toggle */}
          <div className="relative inline-flex items-center rounded-xl border border-white/10 bg-zinc-950/80 p-1">
            <button
              type="button"
              onClick={() => setMode("blocked")}
              className={`relative z-10 flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                isBlocked ? "text-rose-200" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {isBlocked && (
                <motion.span
                  layoutId="loopTogglePill"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="absolute inset-0 -z-10 rounded-lg border border-rose-500/40 bg-rose-500/15"
                />
              )}
              <AlertOctagon className="h-3.5 w-3.5 text-rose-400" />
              <span>Blocked Loop</span>
            </button>

            <button
              type="button"
              onClick={() => setMode("unlocked")}
              className={`relative z-10 flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                !isBlocked
                  ? "text-emerald-200"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {!isBlocked && (
                <motion.span
                  layoutId="loopTogglePill"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="absolute inset-0 -z-10 rounded-lg border border-emerald-500/40 bg-emerald-500/15"
                />
              )}
              <Unlock className="h-3.5 w-3.5 text-emerald-400" />
              <span>Exception Unlocked</span>
            </button>
          </div>
        </div>

        {/* Interactive Graph Body */}
        <div className="p-6 sm:p-8">
          {/* Status Banner */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-zinc-950/60 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  isBlocked
                    ? "bg-rose-500 shadow-[0_0_10px_#F43F5E]"
                    : "bg-emerald-500 shadow-[0_0_10px_#10B981]"
                }`}
              />
              <AnimatePresence mode="wait">
                <motion.span
                  key={mode}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="text-xs font-medium text-zinc-200"
                >
                  {isBlocked
                    ? "Cycle Detected: 3-node circular dependency blocks every application"
                    : "Loop Broken: Revenue Circular §4(b) waives Ration Card for Income Certificate"}
                </motion.span>
              </AnimatePresence>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                isBlocked
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-300"
              }`}
            >
              {isBlocked ? (
                <>
                  <span>DEADLOCK</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3 w-3" />
                  <span>GAZETTE EXCEPTION #4B</span>
                </>
              )}
            </span>
          </div>

          {/* 3-Node Flow */}
          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
            {NODES.map((node, index) => {
              const Icon = node.icon;
              const isEntryNode = index === 0;

              return (
                <div key={node.id} className="contents">
                  <motion.div
                    layout
                    transition={{ duration: 0.3 }}
                    className={`group relative rounded-xl border p-4 transition-colors duration-300 ${
                      isBlocked
                        ? "border-rose-500/25 bg-zinc-900/75 hover:border-rose-500/45"
                        : isEntryNode
                          ? "border-amber-500/35 bg-zinc-900/80 hover:border-amber-500/55"
                          : "border-emerald-500/30 bg-zinc-900/75 hover:border-emerald-500/50"
                    }`}
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                          isBlocked
                            ? "border-rose-500/25 bg-rose-500/10 text-rose-400"
                            : isEntryNode
                              ? "border-amber-500/30 bg-amber-500/10 text-amber-400"
                              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${
                          isBlocked
                            ? "bg-rose-500/10 text-rose-300"
                            : isEntryNode
                              ? "bg-amber-500/10 text-amber-300"
                              : "bg-emerald-500/10 text-emerald-300"
                        }`}
                      >
                        {isBlocked ? "Blocked" : node.stepOrder}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-white">
                      {node.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {node.authority}
                    </p>

                    <div className="mt-3 border-t border-white/10 pt-2.5">
                      <AnimatePresence mode="wait">
                        <motion.p
                          key={`${node.id}-${mode}`}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className={`flex items-center gap-1.5 text-xs font-medium ${
                            isBlocked
                              ? "text-rose-300/90"
                              : isEntryNode
                                ? "text-amber-300"
                                : "text-emerald-300"
                          }`}
                        >
                          {isBlocked ? (
                            <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                          ) : isEntryNode ? (
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>
                            {isBlocked ? node.requires : node.exceptionText}
                          </span>
                        </motion.p>
                      </AnimatePresence>
                    </div>
                  </motion.div>

                  {index < NODES.length - 1 && (
                    <div className="flex items-center justify-center py-1 md:py-0">
                      <motion.div
                        animate={{
                          x: isBlocked ? [0, 3, 0] : [0, 5, 0],
                        }}
                        transition={{
                          repeat: Infinity,
                          duration: 2.2,
                          ease: "easeInOut",
                        }}
                        className={`flex h-7 w-7 rotate-90 items-center justify-center rounded-full border md:rotate-0 ${
                          isBlocked
                            ? "border-rose-500/25 bg-rose-500/10 text-rose-400"
                            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                        }`}
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </motion.div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Closing Loop Edge Indicator */}
          <div className="mt-4 flex items-center justify-center">
            <AnimatePresence mode="wait">
              {isBlocked ? (
                <motion.div
                  key="loop-closed"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="inline-flex items-center gap-2 rounded-full border border-rose-500/25 bg-rose-500/10 px-3.5 py-1.5 text-xs text-rose-300"
                >
                  <span className="font-mono text-[11px]">
                    Ration Card → Income Certificate
                  </span>
                  <span className="text-rose-400/70">•</span>
                  <span>Circular dependency closes the loop</span>
                </motion.div>
              ) : (
                <motion.div
                  key="loop-broken"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-1.5 text-xs text-emerald-300"
                >
                  <span className="font-mono text-[11px]">
                    Ration Card ✕→ Income Certificate
                  </span>
                  <span className="text-emerald-400/70">•</span>
                  <span>Edge severed via Form-16 / Self-Declaration</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
