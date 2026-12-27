"use client";

import { useState, type MouseEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, Network, PanelRight, Scale } from "lucide-react";

const BENTO_CARDS = [
  {
    id: "map",
    title: "1. Map & Detect Loops",
    description:
      "Ingests portal checklists and PDF circulars into a directed dependency graph, automatically isolating strongly connected circular deadlocks.",
    badge: "Graph Engine",
    accent: "rose",
    icon: Network,
    meta: "NetworkX Cycle Detection",
    interactivePreview: [
      "Income Certificate -> Residence Certificate",
      "Residence Certificate -> Ration Card",
      "Ration Card -> Income Certificate (Cycle!)",
    ],
  },
  {
    id: "exceptions",
    title: "2. Find Published Exceptions",
    description:
      "Cross-references state gazettes, revenue circulars, and affidavit clauses to surface legal alternate proofs that sever the blocking edge.",
    badge: "Exception Finder",
    accent: "amber",
    icon: Scale,
    meta: "Citation-Backed Waivers",
    interactivePreview: [
      "Circular p. 7: Electricity Bill + SLC",
      "Waives Ration Card prerequisite",
      "Marks edge as Verified / AI Inferred",
    ],
  },
  {
    id: "handoff",
    title: "3. Counter-Ready Checklist",
    description:
      "Exports a clean A4 printable PDF or plain-text checklist with official portal links, estimated fees, and officer-ready circular citations.",
    badge: "Print & Copy",
    accent: "emerald",
    icon: PanelRight,
    meta: "A4 PDF + Portal Links",
    interactivePreview: [
      "[x] Owned Documents Summary",
      "[ ] Missing Proofs + Portal Fees",
      "Official Officer Circular Note",
    ],
  },
] as const;

const ACCENT_STYLES = {
  rose: {
    iconWrap: "border-rose-500/25 bg-rose-500/10 text-rose-400",
    badge: "border-rose-500/25 bg-rose-500/10 text-rose-300",
    glow: "hover:border-rose-500/40",
    spotlight: "rgba(244, 63, 94, 0.12)",
  },
  amber: {
    iconWrap: "border-amber-500/25 bg-amber-500/10 text-amber-400",
    badge: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    glow: "hover:border-amber-500/40",
    spotlight: "rgba(245, 158, 11, 0.12)",
  },
  emerald: {
    iconWrap: "border-emerald-500/25 bg-emerald-500/10 text-emerald-400",
    badge: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    glow: "hover:border-emerald-500/40",
    spotlight: "rgba(16, 185, 129, 0.12)",
  },
};

export function BentoGrid() {
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [spotlight, setSpotlight] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);

  const handleMouseMove = (id: string, e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setSpotlight({
      id,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  return (
    <section
      id="how-it-works"
      className="mx-auto mt-24 w-full max-w-6xl scroll-mt-24 px-6"
    >
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            How It Works
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            From bureaucratic deadlock to clear sequence.
          </h2>
        </div>
        <p className="max-w-md text-sm text-zinc-400">
          Click any stage below to inspect how WayDoc Govt turns circular rules
          into an ordered, verifiable filing plan.
        </p>
      </motion.div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {BENTO_CARDS.map((card, i) => {
          const Icon = card.icon;
          const styles = ACCENT_STYLES[card.accent];
          const isExpanded = activeCardId === card.id;
          const isSpotlit = spotlight?.id === card.id;

          return (
            <motion.div
              key={card.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{
                duration: 0.45,
                delay: i * 0.08,
                ease: [0.22, 1, 0.36, 1],
              }}
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.99 }}
              onMouseMove={(e) => handleMouseMove(card.id, e)}
              onMouseLeave={() => setSpotlight(null)}
              onClick={() =>
                setActiveCardId((prev) => (prev === card.id ? null : card.id))
              }
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveCardId((prev) =>
                    prev === card.id ? null : card.id
                  );
                }
              }}
              className={`glass-panel group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-white/10 p-6 transition-colors duration-300 select-none ${styles.glow} ${
                isExpanded ? "ring-1 ring-white/25" : ""
              }`}
            >
              {isSpotlit && spotlight && (
                <div
                  className="pointer-events-none absolute -inset-px transition-opacity duration-300"
                  style={{
                    background: `radial-gradient(280px circle at ${spotlight.x}px ${spotlight.y}px, ${styles.spotlight}, transparent 70%)`,
                  }}
                />
              )}

              <div className="relative z-10">
                <div className="mb-5 flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-transform duration-300 group-hover:scale-105 ${styles.iconWrap}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${styles.badge}`}
                  >
                    {card.badge}
                  </span>
                </div>

                <h3 className="text-base font-semibold tracking-tight text-white">
                  {card.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {card.description}
                </p>

                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.22 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-4 space-y-1.5 rounded-xl border border-white/10 bg-zinc-950/80 p-3 font-mono text-[11px] text-zinc-300">
                        {card.interactivePreview.map((line) => (
                          <div key={line} className="flex items-center gap-2">
                            <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                            <span>{line}</span>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="relative z-10 mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-zinc-500">
                <span className="font-mono">{card.meta}</span>
                <span className="text-zinc-400 transition-transform group-hover:translate-x-0.5">
                  {isExpanded ? "Hide" : "Inspect ->"}
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-6 flex justify-center">
        <a
          href="https://github.com/CodesByHarish/WayDoc"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-zinc-900/80 px-4 py-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:bg-zinc-800 hover:text-white"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-4 w-4 fill-current"
          >
            <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
          </svg>
          <span>Visit GitHub for more reference</span>
        </a>
      </div>
    </section>
  );
}
