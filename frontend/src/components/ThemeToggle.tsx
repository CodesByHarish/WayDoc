"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "waydoc-theme";

export function ThemeToggle() {
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return localStorage.getItem(STORAGE_KEY) === "light" ? "light" : "dark";
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "light") {
      root.classList.remove("dark");
      root.classList.add("light");
    } else {
      root.classList.remove("light");
      root.classList.add("dark");
    }
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const isDark = theme === "dark";

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={!isDark}
      onClick={toggleTheme}
      aria-label={
        isDark ? "Switch to light theme" : "Switch to dark theme"
      }
      title={
        isDark ? "Dark theme (slide for Light)" : "Light theme (slide for Dark)"
      }
      className={`theme-toggle-btn relative inline-flex h-7 w-14 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors duration-300 ${
        isDark
          ? "border-white/15 bg-zinc-900/90"
          : "border-slate-300 bg-slate-200"
      }`}
    >
      <span className="pointer-events-none flex w-full items-center justify-between px-1.5">
        <Moon
          className={`h-3 w-3 transition-opacity ${
            isDark ? "opacity-0" : "text-slate-400 opacity-60"
          }`}
        />
        <Sun
          className={`h-3 w-3 transition-opacity ${
            isDark ? "text-zinc-500 opacity-60" : "opacity-0"
          }`}
        />
      </span>

      <motion.span
        layout
        transition={{ type: "spring", stiffness: 500, damping: 32 }}
        className={`absolute flex h-5.5 w-5.5 items-center justify-center rounded-full shadow-md ${
          isDark
            ? "left-0.5 bg-zinc-800 text-emerald-400 ring-1 ring-white/15"
            : "right-0.5 bg-white text-amber-500 ring-1 ring-slate-200"
        }`}
      >
        {isDark ? (
          <Moon className="h-3.5 w-3.5" />
        ) : (
          <Sun className="h-3.5 w-3.5" />
        )}
      </motion.span>
    </button>
  );
}
