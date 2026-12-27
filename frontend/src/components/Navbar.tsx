"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, GitBranch } from "lucide-react";

export function Navbar() {
  return (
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
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-zinc-900/90 shadow-inner transition-colors group-hover:border-emerald-500/40 group-hover:bg-zinc-900">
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
            href="#sample-case"
            className="transition-colors hover:text-zinc-100"
          >
            Sample Case
          </a>
          <a
            href="#architecture"
            className="transition-colors hover:text-zinc-100"
          >
            Architecture
          </a>
        </nav>

        <Link
          href="/workspace?sample=rahul"
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white px-3.5 py-2 text-xs font-medium text-zinc-950 shadow-sm transition-all hover:bg-zinc-200 active:scale-[0.98]"
        >
          <span>Try Sample Case</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </motion.header>
  );
}
