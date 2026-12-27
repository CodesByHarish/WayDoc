"use client";

import { useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  motion,
  AnimatePresence,
  useScroll,
  useTransform,
} from "framer-motion";
import {
  AlertCircle,
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Flag,
  GitBranch,
  PanelRight,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Wallet,
} from "lucide-react";
import { BentoGrid } from "@/components/BentoGrid";
import { ExtensionWorkflow } from "@/components/ExtensionWorkflow";
import { ThemeToggle } from "@/components/ThemeToggle";

const EXTENSION_DOWNLOAD_URL =
  "https://github.com/TEJAS-creator/WayDoc-Govt/releases/latest/download/waydoc-govt.zip";

interface ScenarioNode {
  id: string;
  label: string;
  inLoop?: boolean;
  subProofs?: string[];
  sourceNote?: string;
}

interface ScenarioConfig {
  id: "passport" | "income" | "license";
  tabLabel: string;
  urlSlug: string;
  prompt: string;
  goalTitle: string;
  citation: string;
  portalName: string;
  portalUrl: string;
  estFee: string;
  processingTime: string;
  hasLoop?: boolean;
  loopBreakHint?: string;
  prereqs: ScenarioNode[];
}

const SCENARIOS: Record<ScenarioConfig["id"], ScenarioConfig> = {
  passport: {
    id: "passport",
    tabLabel: "Passport",
    urlSlug: "passport-case-84f2",
    prompt: "I need to make a passport",
    goalTitle: "Passport",
    citation: "Seva Kendra Guidelines, p. 5",
    portalName: "Passport Seva",
    portalUrl: "https://www.passportindia.gov.in/psp",
    estFee: "Rs. 1,500",
    processingTime: "7–21 working days",
    prereqs: [
      { id: "passport_application_form", label: "Passport Application Form" },
      { id: "passport_photograph", label: "Passport Photograph" },
      {
        id: "proof_of_identity",
        label: "Proof Of Identity",
        sourceNote: "Passport Seva Document Matrix · Table 1",
        subProofs: [
          "Aadhaar Card",
          "PAN Card",
          "Voter ID (EPIC)",
          "Driving License",
        ],
      },
      {
        id: "proof_of_address",
        label: "Proof Of Address",
        sourceNote: "Passport Seva Document Matrix · Table 2",
        subProofs: [
          "Aadhaar Card",
          "Electricity Bill",
          "Water Bill",
          "Registered Rent Agreement",
        ],
      },
      {
        id: "proof_of_date_of_birth",
        label: "Proof Of Date Of Birth",
        sourceNote: "Passport Seva Document Matrix · Table 3",
        subProofs: [
          "Birth Certificate",
          "School Leaving Certificate",
          "PAN Card",
          "Aadhaar Card",
        ],
      },
      { id: "passport_fee_receipt", label: "Passport Fee Receipt" },
    ],
  },
  income: {
    id: "income",
    tabLabel: "Income Certificate",
    urlSlug: "income-loop-3b91",
    prompt: "I need an income certificate for a scholarship",
    goalTitle: "Income Certificate",
    citation: "Revenue Rules 2025, p. 4",
    portalName: "Nadakacheri (AJSK)",
    portalUrl: "http://www.nadakacheri.karnataka.gov.in",
    estFee: "Rs. 25–40",
    processingTime: "7–15 working days",
    hasLoop: true,
    loopBreakHint:
      "Exception: Electricity Bill + School Leaving Certificate waives Ration Card (Circular p. 7)",
    prereqs: [
      {
        id: "residence_certificate",
        label: "Residence Certificate",
        inLoop: true,
        sourceNote: "Circular Exception · p. 7",
        subProofs: [
          "Electricity Bill",
          "School Leaving Certificate",
          "Rent Agreement",
          "Bank Passbook",
        ],
      },
      {
        id: "ration_card",
        label: "Ration Card",
        inLoop: true,
        sourceNote: "PDS Guidelines 2025 · p. 11",
        subProofs: [
          "Residence Certificate",
          "Head of Family Aadhaar",
          "Gas Connection Book",
          "Self-Declaration",
        ],
      },
      { id: "electricity_bill", label: "Electricity Bill" },
      { id: "student_id", label: "Student ID Card" },
    ],
  },
  license: {
    id: "license",
    tabLabel: "Driving License",
    urlSlug: "parivahan-dl-19c4",
    prompt: "I need a permanent driving license",
    goalTitle: "Driving License",
    citation: "Parivahan Rules, p. 3",
    portalName: "Parivahan",
    portalUrl: "https://parivahan.gov.in/",
    estFee: "Rs. 200–700",
    processingTime: "7–14 working days",
    prereqs: [
      {
        id: "learners_license",
        label: "Learner's License (30+ days)",
        sourceNote: "Motor Vehicles Act · Form 3",
        subProofs: [
          "Aadhaar e-KYC",
          "Age Proof (PAN / Birth Cert)",
          "Address Proof",
          "Form 1 Self-Declaration",
        ],
      },
      { id: "aadhaar_card", label: "Aadhaar Card" },
      { id: "form_1a_medical", label: "Form 1A Medical Certificate" },
      { id: "driving_test_slot", label: "RTO Driving Test Receipt" },
    ],
  },
};

const LEGEND_INFO = {
  unlocked: "Unlocked / Owned: Document is in your wallet or satisfied by prerequisites.",
  exception: "Exception: Published circular or affidavit waives a standard blocking proof.",
  blocked: "Blocked / Loop: Missing prerequisite or circular dependency halting filing.",
} as const;

export default function HomePage() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress } = useScroll();

  const heroY = useTransform(scrollYProgress, [0, 0.35], [0, -28]);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.35], [1, 0.85]);
  const previewScale = useTransform(scrollYProgress, [0, 0.25], [0.985, 1]);
  const previewY = useTransform(scrollYProgress, [0, 0.3], [10, 0]);

  const [activeScenarioId, setActiveScenarioId] =
    useState<ScenarioConfig["id"]>("passport");
  const [customPrompt, setCustomPrompt] = useState(
    SCENARIOS.passport.prompt
  );
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [activeSubViewId, setActiveSubViewId] = useState<string | null>(null);
  const [selectedProofs, setSelectedProofs] = useState<Record<string, string>>(
    {}
  );
  const [windowSpotlight, setWindowSpotlight] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [activeLegend, setActiveLegend] = useState<
    keyof typeof LEGEND_INFO | null
  >(null);

  const scenario = SCENARIOS[activeScenarioId];
  const totalCount = scenario.prereqs.length;
  const ownedCount = ownedIds.filter((id) =>
    scenario.prereqs.some((p) => p.id === id)
  ).length;
  const isReady = ownedCount === totalCount;
  const missingCount = totalCount - ownedCount;
  const hasActiveLoop =
    Boolean(scenario.hasLoop) &&
    scenario.prereqs.some((p) => p.inLoop && !ownedIds.includes(p.id));

  const handleStartNewInvestigation = () => {
    try {
      sessionStorage.clear();
      for (const key of Object.keys(localStorage)) {
        if (
          key.toLowerCase().includes("waydoc") ||
          key.toLowerCase().includes("workspace") ||
          key.toLowerCase().includes("case")
        ) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access errors
    }
    router.push(`/workspace?new=${Date.now()}`);
  };

  const handleSelectScenario = (id: ScenarioConfig["id"]) => {
    setActiveScenarioId(id);
    setCustomPrompt(SCENARIOS[id].prompt);
    setOwnedIds([]);
    setActiveSubViewId(null);
  };

  const togglePrereq = (id: string) => {
    setOwnedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const markAllOwned = () => {
    setOwnedIds(scenario.prereqs.map((p) => p.id));
    setActiveSubViewId(null);
  };

  const resetOwned = () => {
    setOwnedIds([]);
    setSelectedProofs({});
    setActiveSubViewId(null);
  };

  const handleWindowMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setWindowSpotlight({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const activeSubNode = scenario.prereqs.find((n) => n.id === activeSubViewId);

  return (
    <div
      ref={containerRef}
      className="mesh-gradient relative flex min-h-screen flex-col overflow-x-hidden bg-[#09090B]"
    >
      {/* Minimal Top Navbar + Scroll Progress Hairline */}
      <motion.header
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="sticky top-0 z-50 w-full border-b border-white/10 bg-[#09090B]/80 backdrop-blur-xl"
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link
            href="/"
            className="group flex items-center gap-2.5 text-sm font-semibold tracking-tight text-white"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-zinc-900/90 shadow-inner transition-all group-hover:scale-105 group-hover:border-emerald-500/40 group-hover:bg-zinc-900">
              <GitBranch className="h-4 w-4 text-emerald-400" />
            </span>
            <span>WayDoc Govt</span>
          </Link>

          <nav className="hidden items-center gap-8 text-sm text-zinc-400 md:flex">
            <a
              href="#how-it-works"
              className="transition-colors hover:text-zinc-100"
            >
              How It Works
            </a>
            <a
              href="#live-preview"
              className="transition-colors hover:text-zinc-100"
            >
              Live Preview
            </a>
            <a
              href="#architecture"
              className="transition-colors hover:text-zinc-100"
            >
              Architecture
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleStartNewInvestigation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white px-3.5 py-2 text-xs font-medium text-zinc-950 shadow-sm transition-colors hover:bg-zinc-200"
            >
              <span>Start Investigation</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </motion.button>
          </div>
        </div>
      </motion.header>

      <main className="flex-1 pb-24">
        {/* Hero Section: Single Headline + Side-by-Side Dual-Track Cards */}
        <section className="mx-auto max-w-6xl px-6 pt-16 sm:pt-20">
          <motion.div
            style={{ y: heroY, opacity: heroOpacity }}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto max-w-4xl text-center"
          >
            <motion.div
              whileHover={{ scale: 1.03 }}
              className="mb-5 inline-flex cursor-default items-center gap-2 rounded-full border border-white/10 bg-zinc-900/80 px-3.5 py-1 text-xs font-medium text-zinc-300 backdrop-blur-md"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              <span>Your way through govt documents</span>
            </motion.div>

            <h1 className="bg-gradient-to-b from-white via-white to-zinc-400 bg-clip-text text-4xl font-semibold tracking-tight text-transparent sm:text-6xl">
              Break the Circular Document Loop.
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
              Map conflicting certificate requirements, uncover published legal
              exceptions, and navigate live government portals step-by-step.
            </p>

            {/* Symmetric 2-Track Action Cards */}
            <div className="mt-10 grid grid-cols-1 gap-4 text-left md:grid-cols-2">
              {/* Track 1: Web Dependency Workspace */}
              <motion.div
                whileHover={{ y: -3 }}
                className="glass-panel flex flex-col justify-between rounded-2xl border border-white/10 p-6 transition-colors hover:border-emerald-500/35"
              >
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                      <GitBranch className="h-4 w-4" />
                    </span>
                    <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-emerald-300">
                      Web Workspace
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight text-white">
                    Dependency &amp; Roadmap Engine
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                    Detect circular loops, inspect circular citations, and
                    export an A4 counter submission checklist.
                  </p>
                </div>

                <div className="mt-6 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <motion.a
                      href="#live-preview"
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-zinc-900/80 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white"
                    >
                      <span>Live Interactive Preview</span>
                      <ArrowRight className="h-3 w-3" />
                    </motion.a>
                    <motion.a
                      href="#how-it-works"
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-zinc-900/80 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white"
                    >
                      <span>How it works</span>
                      <ArrowRight className="h-3 w-3" />
                    </motion.a>
                  </div>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleStartNewInvestigation}
                    className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-medium text-zinc-950 shadow-[0_0_24px_rgba(255,255,255,0.12)] transition-colors hover:bg-zinc-200"
                  >
                    <Plus className="h-4 w-4 text-zinc-700" />
                    <span>Start New Investigation</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </motion.button>
                </div>
              </motion.div>

              {/* Track 2: Chrome Side-Panel Extension */}
              <motion.div
                whileHover={{ y: -3 }}
                className="glass-panel flex flex-col justify-between rounded-2xl border border-white/10 p-6 transition-colors hover:border-amber-500/35"
              >
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
                      <PanelRight className="h-4 w-4" />
                    </span>
                    <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-amber-300">
                      Chrome Extension
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight text-white">
                    Side-Panel Portal Co-Pilot
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                    Need assistance navigating government websites? Get
                    multilingual guidance and safe local-only auto-fill.
                  </p>
                </div>

                <div className="mt-6 space-y-2.5">
                  <motion.a
                    href="#architecture"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-white/10 bg-zinc-900/80 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white"
                  >
                    <span>How it works</span>
                    <ArrowRight className="h-3 w-3" />
                  </motion.a>

                  <motion.a
                    href={EXTENSION_DOWNLOAD_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-medium text-zinc-950 shadow-[0_0_24px_rgba(255,255,255,0.12)] transition-colors hover:bg-zinc-200"
                  >
                    <Download className="h-4 w-4 text-zinc-700" />
                    <span>Download Extension</span>
                  </motion.a>
                </div>
              </motion.div>
            </div>
          </motion.div>

          {/* Dedicated Live Interactive Preview Section */}
          <motion.div
            id="live-preview"
            style={{ scale: previewScale, y: previewY }}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.55,
              delay: 0.15,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative mx-auto mt-24 w-full max-w-5xl scroll-mt-24"
          >
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
                  Live Interactive Preview
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Test real document graphs.
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                <span>Try scenario:</span>
                {(["passport", "income", "license"] as const).map((id) => {
                  const s = SCENARIOS[id];
                  const active = activeScenarioId === id;
                  return (
                    <motion.button
                      key={id}
                      type="button"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => handleSelectScenario(id)}
                      className={`rounded-full border px-3 py-1 font-mono text-[11px] transition-all ${
                        active
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.18)]"
                          : "border-white/10 bg-zinc-900/70 text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                      }`}
                    >
                      {s.tabLabel}
                    </motion.button>
                  );
                })}
              </div>
            </div>
            <div
              className={`pointer-events-none absolute -inset-px rounded-2xl opacity-50 blur-2xl transition-colors duration-700 ${
                isReady
                  ? "bg-gradient-to-r from-emerald-500/20 via-teal-500/10 to-emerald-500/20"
                  : hasActiveLoop
                    ? "bg-gradient-to-r from-rose-500/15 via-amber-500/10 to-rose-500/15"
                    : "bg-gradient-to-r from-amber-500/15 via-zinc-500/10 to-amber-500/15"
              }`}
            />

            <div
              onMouseMove={handleWindowMouseMove}
              onMouseLeave={() => setWindowSpotlight(null)}
              className="glass-panel relative overflow-hidden rounded-2xl border border-white/10 shadow-2xl"
            >
              {windowSpotlight && (
                <div
                  className="pointer-events-none absolute -inset-px transition-opacity duration-300"
                  style={{
                    background: `radial-gradient(420px circle at ${windowSpotlight.x}px ${windowSpotlight.y}px, rgba(16, 185, 129, 0.07), transparent 70%)`,
                  }}
                />
              )}

              {/* Preview Header */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-zinc-950/75 px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                  </div>
                  <div className="h-4 w-px bg-white/10" />
                  <button
                    type="button"
                    onClick={handleStartNewInvestigation}
                    className="font-mono text-xs text-zinc-400 transition-colors hover:text-emerald-300"
                  >
                    waydoc.gov/workspace/{scenario.urlSlug}
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="hidden text-[11px] text-zinc-500 sm:inline">
                    Click any node to toggle
                  </span>
                  <motion.span
                    layout
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold transition-colors ${
                      isReady
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : hasActiveLoop
                          ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                          : "border-amber-500/35 bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {isReady ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Ready to Apply</span>
                      </>
                    ) : hasActiveLoop ? (
                      <>
                        <AlertOctagon className="h-3.5 w-3.5 text-rose-400" />
                        <span>Loop Blocked: {missingCount} missing</span>
                      </>
                    ) : ownedCount === 0 ? (
                      <>
                        <AlertCircle className="h-3.5 w-3.5 text-amber-400" />
                        <span>Blocked: {missingCount} missing</span>
                      </>
                    ) : (
                      <>
                        <Wallet className="h-3.5 w-3.5 text-amber-400" />
                        <span>
                          Owned: {ownedCount}/{totalCount}
                        </span>
                      </>
                    )}
                  </motion.span>
                </div>
              </div>

              {/* Preview Canvas */}
              <div className="relative z-10 p-5 sm:p-7">
                {/* Editable Search Bar */}
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-zinc-950/85 px-4 py-2 shadow-inner focus-within:border-emerald-500/40">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Search className="h-4 w-4 shrink-0 text-zinc-400" />
                    <input
                      type="text"
                      value={customPrompt}
                      onChange={(e) => setCustomPrompt(e.target.value)}
                      placeholder="Type any document goal..."
                      className="w-full bg-transparent text-sm text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
                    />
                  </div>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={handleStartNewInvestigation}
                    className="shrink-0 rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition-colors hover:border-emerald-500/40 hover:text-white"
                  >
                    Open in Workspace →
                  </motion.button>
                </div>

                {scenario.loopBreakHint && !isReady && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-5 flex items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-200"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>{scenario.loopBreakHint}</span>
                    </span>
                  </motion.div>
                )}

                <AnimatePresence mode="wait">
                  {activeSubNode ? (
                    <motion.div
                      key={activeSubNode.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      className="rounded-xl border border-white/10 bg-zinc-950/80 p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                        <div className="flex items-center gap-3">
                          <motion.button
                            type="button"
                            whileHover={{ x: -2 }}
                            whileTap={{ scale: 0.97 }}
                            onClick={() => setActiveSubViewId(null)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>Back to {scenario.goalTitle}</span>
                          </motion.button>
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
                              Click a proof you have
                            </p>
                            <h3 className="text-sm font-semibold text-white">
                              How to get: {activeSubNode.label}
                            </h3>
                          </div>
                        </div>
                        {activeSubNode.sourceNote && (
                          <span className="font-mono text-[11px] text-zinc-500">
                            {activeSubNode.sourceNote}
                          </span>
                        )}
                      </div>

                      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-4">
                        {(activeSubNode.subProofs || []).map((proof) => {
                          const isProofSelected =
                            selectedProofs[activeSubNode.id] === proof;
                          return (
                            <motion.button
                              key={proof}
                              type="button"
                              whileHover={{ y: -2 }}
                              whileTap={{ scale: 0.97 }}
                              onClick={() =>
                                setSelectedProofs((prev) => ({
                                  ...prev,
                                  [activeSubNode.id]: proof,
                                }))
                              }
                              className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left transition-all ${
                                isProofSelected
                                  ? "border-emerald-400/60 bg-emerald-500/15 shadow-[0_0_20px_rgba(16,185,129,0.16)]"
                                  : "border-emerald-500/20 bg-emerald-500/5 hover:border-emerald-500/40"
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <FileText className="h-4 w-4 shrink-0 text-emerald-400" />
                                <span className="text-xs font-medium text-zinc-200">
                                  {proof}
                                </span>
                              </span>
                              {isProofSelected && (
                                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                              )}
                            </motion.button>
                          );
                        })}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 text-xs text-zinc-400">
                        <span>
                          {selectedProofs[activeSubNode.id] ? (
                            <>
                              Selected{" "}
                              <strong className="text-emerald-300">
                                {selectedProofs[activeSubNode.id]}
                              </strong>{" "}
                              for {activeSubNode.label}.
                            </>
                          ) : (
                            <>
                              Any accepted proof above unlocks{" "}
                              <strong className="text-zinc-200">
                                {activeSubNode.label}
                              </strong>
                              .
                            </>
                          )}
                        </span>
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.97 }}
                          onClick={() => {
                            if (!ownedIds.includes(activeSubNode.id)) {
                              togglePrereq(activeSubNode.id);
                            }
                            setActiveSubViewId(null);
                          }}
                          className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 font-mono text-[11px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25"
                        >
                          Mark as Owned &amp; Return
                        </motion.button>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`graph-${scenario.id}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[1fr_auto_260px]"
                    >
                      {/* Left: Direct Prerequisite Nodes */}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {scenario.prereqs.map((node) => {
                          const isOwned = ownedIds.includes(node.id);
                          const isLoop = Boolean(node.inLoop) && !isOwned;
                          return (
                            <motion.div
                              key={node.id}
                              whileHover={{ y: -2, scale: 1.01 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={() => togglePrereq(node.id)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  togglePrereq(node.id);
                                }
                              }}
                              className={`group cursor-pointer rounded-xl border bg-zinc-950/90 px-3.5 py-3 transition-all duration-200 select-none ${
                                isOwned
                                  ? "border-emerald-500/45 shadow-[0_0_22px_rgba(16,185,129,0.14)]"
                                  : isLoop
                                    ? "border-rose-500/45 shadow-[0_0_20px_rgba(244,63,94,0.12)] hover:border-rose-500/65"
                                    : "border-amber-500/35 shadow-[0_0_18px_rgba(245,158,11,0.08)] hover:border-amber-500/55"
                              }`}
                            >
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${
                                    isOwned
                                      ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                                      : isLoop
                                        ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                                        : "border-amber-500/35 bg-amber-500/15 text-amber-300"
                                  }`}
                                >
                                  {isOwned ? (
                                    <>
                                      <Wallet className="h-3 w-3 text-emerald-400" />
                                      <span>OWNED</span>
                                    </>
                                  ) : isLoop ? (
                                    <>
                                      <AlertOctagon className="h-3 w-3 text-rose-400" />
                                      <span>BLOCKED LOOP</span>
                                    </>
                                  ) : (
                                    <>
                                      <AlertCircle className="h-3 w-3 text-amber-400" />
                                      <span>BLOCKED</span>
                                    </>
                                  )}
                                </span>

                                {node.subProofs && !isOwned && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveSubViewId(node.id);
                                    }}
                                    className="rounded-md border border-white/15 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-200 transition-colors hover:border-amber-500/40 hover:bg-zinc-800 hover:text-white"
                                  >
                                    How to get →
                                  </button>
                                )}
                              </div>

                              <p className="text-xs font-semibold text-white">
                                {node.label}
                              </p>
                            </motion.div>
                          );
                        })}
                      </div>

                      {/* Center: Connecting Line + Citation */}
                      <div className="flex flex-col items-center justify-center gap-1.5 py-2 lg:px-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`hidden h-px w-10 transition-colors lg:block ${
                              isReady ? "bg-emerald-500" : "bg-zinc-700"
                            }`}
                          />
                          <span className="rounded-full border border-white/10 bg-zinc-950/90 px-2.5 py-1 font-mono text-[10px] text-zinc-400">
                            {scenario.citation}
                          </span>
                          <motion.span
                            animate={{ x: isReady ? [0, 4, 0] : 0 }}
                            transition={{
                              repeat: isReady ? Infinity : 0,
                              duration: 1.4,
                            }}
                          >
                            <ArrowRight
                              className={`h-4 w-4 transition-colors ${
                                isReady ? "text-emerald-400" : "text-zinc-500"
                              }`}
                            />
                          </motion.span>
                        </div>
                      </div>

                      {/* Right: Goal Node */}
                      <motion.div
                        whileHover={{ y: -2 }}
                        className={`rounded-xl border bg-zinc-950/90 p-4 backdrop-blur-xl transition-all duration-300 ${
                          isReady
                            ? "border-emerald-400/60 shadow-[0_0_30px_rgba(16,185,129,0.2)]"
                            : hasActiveLoop
                              ? "border-rose-500/45 shadow-[0_0_24px_rgba(244,63,94,0.14)]"
                              : "border-amber-500/40 shadow-[0_0_24px_rgba(245,158,11,0.12)]"
                        }`}
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${
                              isReady
                                ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-200"
                                : hasActiveLoop
                                  ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                                  : "border-amber-500/35 bg-amber-500/15 text-amber-300"
                            }`}
                          >
                            <Flag
                              className={`h-3 w-3 ${
                                isReady
                                  ? "text-emerald-300"
                                  : hasActiveLoop
                                    ? "text-rose-400"
                                    : "text-amber-400"
                              }`}
                            />
                            <span>GOAL</span>
                          </span>
                          <span className="font-mono text-[10px] text-zinc-500">
                            {ownedCount}/{totalCount}
                          </span>
                        </div>

                        <p className="text-base font-semibold text-white">
                          {scenario.goalTitle}
                        </p>
                        <p className="mt-1 text-xs text-zinc-400">
                          {isReady
                            ? `All ${totalCount} prerequisites satisfied. Ready to submit.`
                            : `Requires ${missingCount} more prerequisite document${
                                missingCount === 1 ? "" : "s"
                              }.`}
                        </p>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Preview Footer Strip: Portal Info + Quick Controls */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs">
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-zinc-400">
                    <span>Est. Fee: {scenario.estFee}</span>
                    <span className="text-zinc-700">|</span>
                    <span>Timeline: {scenario.processingTime}</span>
                    <span className="text-zinc-700">|</span>
                    <a
                      href={scenario.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-300 transition-colors hover:text-emerald-200"
                    >
                      <span>{scenario.portalName}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  <div className="flex items-center gap-2">
                    {!isReady ? (
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={markAllOwned}
                        className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300 transition-colors hover:bg-emerald-500/20"
                      >
                        Simulate All Owned
                      </motion.button>
                    ) : (
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={resetOwned}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reset</span>
                      </motion.button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Interactive Bento Cards */}
        <BentoGrid />

        {/* Interactive Extension Workflow / Architecture */}
        <ExtensionWorkflow />
      </main>

      <footer className="border-t border-white/10 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-xs text-zinc-500 sm:flex-row">
          <span>WayDoc Govt — Your way through govt documents</span>
          <div className="flex flex-col items-center gap-2 sm:items-end">
            <div className="flex items-center gap-3 font-mono">
              {(
                [
                  { id: "unlocked", label: "Unlocked", dot: "bg-emerald-500" },
                  { id: "exception", label: "Exception", dot: "bg-amber-500" },
                  { id: "blocked", label: "Blocked", dot: "bg-rose-500" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setActiveLegend((prev) =>
                      prev === item.id ? null : item.id
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 transition-colors ${
                    activeLegend === item.id
                      ? "border-white/25 bg-zinc-900 text-zinc-200"
                      : "border-transparent hover:border-white/10 hover:text-zinc-300"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
            <AnimatePresence>
              {activeLegend && (
                <motion.p
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  className="text-[11px] text-zinc-400"
                >
                  {LEGEND_INFO[activeLegend]}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </div>
      </footer>
    </div>
  );
}
