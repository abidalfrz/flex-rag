"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "flexrag-theme";

function applyThemeWithoutSmear(isDark: boolean) {
  const root = document.documentElement;
  root.classList.add("theme-switching");
  root.classList.toggle("dark", isDark);
  void window.getComputedStyle(root).backgroundColor;
  requestAnimationFrame(() => {
    root.classList.remove("theme-switching");
  });
}

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const initialDark = stored ? stored === "dark" : prefersDark;
    setIsDark(initialDark);
    document.documentElement.classList.toggle("dark", initialDark);
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    window.localStorage.setItem(STORAGE_KEY, nextDark ? "dark" : "light");
    applyThemeWithoutSmear(nextDark);
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="btn-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
    >
      <span className="relative flex h-4 w-4 items-center justify-center">
        <Sun
          aria-hidden="true"
          strokeWidth={1.75}
          className={`absolute h-4 w-4 transition-[opacity,transform,filter] duration-300 ease-out ${
            isDark
              ? "scale-100 opacity-100 blur-0"
              : "scale-25 opacity-0 blur-[4px]"
          }`}
        />
        <Moon
          aria-hidden="true"
          strokeWidth={1.75}
          className={`absolute h-4 w-4 transition-[opacity,transform,filter] duration-300 ease-out ${
            isDark
              ? "scale-25 opacity-0 blur-[4px]"
              : "scale-100 opacity-100 blur-0"
          }`}
        />
      </span>
    </button>
  );
}
