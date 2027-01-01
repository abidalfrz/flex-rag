"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "flexrag-theme";
const THEME_EVENT = "flexrag-theme-change";

function subscribeTheme(callback: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_EVENT, callback);
  media.addEventListener("change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_EVENT, callback);
    media.removeEventListener("change", callback);
  };
}

function getThemeSnapshot(): boolean {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored) {
    return stored === "dark";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getServerThemeSnapshot(): boolean {
  return false;
}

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
  const isDark = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  const toggleTheme = () => {
    const nextDark = !isDark;
    window.localStorage.setItem(STORAGE_KEY, nextDark ? "dark" : "light");
    applyThemeWithoutSmear(nextDark);
    window.dispatchEvent(new Event(THEME_EVENT));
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
