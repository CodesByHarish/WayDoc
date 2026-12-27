"use client";

import { useState, type MouseEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  Cpu,
  Globe,
  Lock,
  PanelRight,
  ScanLine,
  Sparkles,
  SunMedium,
} from "lucide-react";

interface WorkflowCard {
  id: string;
  badge: string;
  title: string;
  summary: string;
  meta: string;
  accent: "rose" | "amber" | "emerald";
  icon: typeof Globe;
  details: string[];
}

const PIPELINE_STEPS: WorkflowCard[] = [
  {
    id: "portal",
    badge: "Step 1",
    title: "Govt Portal",
    summary:
      "Targets any live .gov.in page (PAN, Passport, Post, e-Khata) across KN, HI, and EN.",
    meta: "HTML · CSS · Live DOM",
    accent: "emerald",
    icon: Globe,
    details: [
      "Any .gov.in / Web Page",
      "PAN, Passport, Post, e-Khata",
      "Multilingual pages (KN, HI, EN)",
    ],
  },
  {
    id: "content",
    badge: "Step 2",
    title: "Content Script",
    summary:
      "Scans visible inputs, modals, and language in real time while skipping hidden masks.",
    meta: "DOM & MutationObserver",
    accent: "emerald",
    icon: ScanLine,
    details: [
      "extension/content.js",
      "Builds (y, x) FLOW & groups",
      "Modal-aware; script & lang detection",
    ],
  },
  {
    id: "worker",
    badge: "Step 3",
    title: "Service Worker",
    summary:
      "Relays scan, AI, and highlight messages with automatic per-tab zoom and restore.",
    meta: "Manifest V3 · Tabs API",
    accent: "amber",
    icon: Cpu,
    details: [
      "extension/background.js",
      "Auto Full-View zoom (per-tab)",
      "Restores 100% zoom when closed",
    ],
  },
  {
    id: "proxy",
    badge: "Step 4",
    title: "Groq AI Proxy",
    summary:
      "Keeps GROQ_API_KEY private on the server with 429 fallback and low-token mode.",
    meta: "Node.js · qwen3.8-27b",
    accent: "amber",
    icon: Sparkles,
    details: [
      "server/groq-proxy.js + .env",
      "Zero-skip safety net & title sync",
      "429 fallback + low token mode",
    ],
  },
  {
    id: "sidepanel",
    badge: "Step 5",
    title: "Side Panel UI",
    summary:
      "Streams multilingual guidance with inline Click / Prev / Next and 0-token cache.",
    meta: "Chrome Side Panel API",
    accent: "emerald",
    icon: PanelRight,
    details: [
      "sidepanel.html / css / js",
      "Prompt + lang + smart choices",
      "0-token cache & live sync",
    ],
  },
];

const ACTION_CARDS: WorkflowCard[] = [
  {
    id: "highlight",
    badge: "Action",
    title: "Ring Highlight & Live Sync",
    summary:
      "Locks a selector ring onto the exact DOM input, prunes hidden fields, and auto-advances on focus or dropdown selection.",
    meta: "Highlight & Watch -> Govt Portal",
    accent: "amber",
    icon: SunMedium,
    details: [
      "Exact selector & radio box",
      "Prunes hidden & adds new",
      "Auto-advances dropdown/radio",
      "Field-focus marks filled",
    ],
  },
  {
    id: "autofill",
    badge: "Auto-Fill",
    title: "Safe Profile & Form Auto-Fill",
    summary:
      "Stores profile data strictly in chrome.storage.local (never uploaded), previews fields, skips OTP/CAPTCHA, and never auto-submits.",
    meta: "Inject Values & Events -> Content Script",
    accent: "emerald",
    icon: Lock,
    details: [
      "Disambiguated label mapper",
      "Preview before filling fields",
      "Skips OTP, CAPTCHA & uploads",
      "Dispatches input/change; never submits",
    ],
  },
];

const ACCENT_STYLES = {
  rose: {
    iconWrap: "border-rose-500/25 bg-rose-500/10 text-rose-400",
    badge: "border-rose-500/25 bg-rose-500/10 text-rose-300",
    glow: "hover:border-rose-500/40",
    activeRing: "border-rose-500/45 ring-1 ring-rose-500/25",
    spotlight: "rgba(244, 63, 94, 0.12)",
  },
  amber: {
    iconWrap: "border-amber-500/25 bg-amber-500/10 text-amber-400",
    badge: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    glow: "hover:border-amber-500/40",
    activeRing: "border-amber-500/45 ring-1 ring-amber-500/25",
    spotlight: "rgba(245, 158, 11, 0.12)",
  },
  emerald: {
    iconWrap: "border-emerald-500/25 bg-emerald-500/10 text-emerald-400",
    badge: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    glow: "hover:border-emerald-500/40",
    activeRing: "border-emerald-500/45 ring-1 ring-emerald-500/25",
    spotlight: "rgba(16, 185, 129, 0.12)",
  },
};

const TECH_STACK = [
  { label: "Chrome Manifest V3", targetId: "worker" },
  { label: "Side Panel & Tabs API", targetId: "sidepanel" },
  { label: "HTML5 · CSS3 · Vanilla JS", targetId: "portal" },
  { label: "MutationObserver", targetId: "content" },
  { label: "Node.js Proxy (.env)", targetId: "proxy" },
  { label: "Groq API (qwen3.8-27b / gpt-oss-20b)", targetId: "proxy" },
  { label: "chrome.storage.local", targetId: "autofill" },
] as const;

export function ExtensionWorkflow() {
  const [activeId, setActiveId] = useState<string | null>(null);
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

  const renderCard = (card: WorkflowCard, index: number, compact = false) => {
    const Icon = card.icon;
    const styles = ACCENT_STYLES[card.accent];
    const isExpanded = activeId === card.id;
    const isSpotlit = spotlight?.id === card.id;

    return (
      <motion.div
        key={card.id}
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{
          duration: 0.42,
          delay: index * 0.06,
          ease: [0.22, 1, 0.36, 1],
        }}
        whileHover={{ y: -3 }}
        whileTap={{ scale: 0.99 }}
        onMouseMove={(e) => handleMouseMove(card.id, e)}
        onMouseLeave={() => setSpotlight(null)}
        onClick={() => {
          setActiveId((prev) => (prev === card.id ? null : card.id));
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setActiveId((prev) => (prev === card.id ? null : card.id));
          }
        }}
        className={`glass-panel group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-white/10 transition-colors duration-300 select-none ${
          compact ? "p-5" : "p-6"
        } ${isExpanded ? styles.activeRing : styles.glow}`}
      >
        {isSpotlit && spotlight && (
          <div
            className="pointer-events-none absolute -inset-px transition-opacity duration-300"
            style={{
              background: `radial-gradient(260px circle at ${spotlight.x}px ${spotlight.y}px, ${styles.spotlight}, transparent 70%)`,
            }}
          />
        )}

        <div className="relative z-10">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-transform duration-300 group-hover:scale-105 ${styles.iconWrap}`}
            >
              <Icon className="h-4 w-4" />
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
          <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
            {card.summary}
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
                  {card.details.map((line) => (
                    <div key={line} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
                      <span>{line}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="relative z-10 mt-5 flex items-center justify-between border-t border-white/10 pt-3.5 text-xs text-zinc-500">
          <span className="truncate font-mono text-[11px]">{card.meta}</span>
          <span className="shrink-0 pl-2 text-zinc-400 transition-transform group-hover:translate-x-0.5">
            {isExpanded ? "Hide" : "Inspect ->"}
          </span>
        </div>
      </motion.div>
    );
  };

  return (
    <section
      id="architecture"
      className="mx-auto mt-24 w-full max-w-6xl scroll-mt-24 px-6"
    >
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            Extension Architecture
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Step-by-step Chrome Side-Panel workflow.
          </h2>
        </div>

        <p className="max-w-md text-sm text-zinc-400">
          Click any module to inspect how WayDoc Govt guides &amp; safely
          auto-fills live portals.
        </p>
      </motion.div>

      {/* 5-Step Pipeline */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {PIPELINE_STEPS.map((card, i) => renderCard(card, i, true))}
      </div>

      {/* 2 Action & Auto-Fill Cards */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        {ACTION_CARDS.map((card, i) => renderCard(card, i + 5, false))}
      </div>

      {/* Subtle Tech Stack Pills */}
      <div className="mt-6 flex flex-wrap items-center gap-2 text-xs">
        <span className="mr-1 font-mono text-[10px] uppercase tracking-widest text-zinc-500">
          Tech Stack
        </span>
        {TECH_STACK.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              setActiveId(item.targetId);
            }}
            className={`rounded-full border px-3 py-1 font-mono text-[11px] transition-colors ${
              activeId === item.targetId
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-white/10 bg-zinc-900/60 text-zinc-400 hover:border-white/20 hover:text-zinc-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </section>
  );
}
