"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, BookOpen, Code2, Moon, Sun } from "lucide-react";
import { CodeAtelierLogo } from "@/components/ui/CodeAtelierLogo";
import type { ThemeMode } from "@/lib/viz-tokens";

const THEME_STORAGE_KEY = "codeatelier-theme";
const themeListeners = new Set<() => void>();

function readStudioTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // ignore storage access issues
  }
  const attr = document.documentElement.dataset.theme;
  if (attr === "light" || attr === "dark") return attr;
  return "dark";
}

function subscribeStudioTheme(onStoreChange: () => void): () => void {
  themeListeners.add(onStoreChange);
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === THEME_STORAGE_KEY) onStoreChange();
  };
  const mo = new MutationObserver(() => onStoreChange());
  mo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  window.addEventListener("storage", onStorage);
  return () => {
    themeListeners.delete(onStoreChange);
    mo.disconnect();
    window.removeEventListener("storage", onStorage);
  };
}

const LazyAnimationLab = dynamic(
  () => import("./AnimationLab").then((m) => m.AnimationLab),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        className="flex min-h-[460px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 font-mono-code text-xs text-[var(--ink-secondary)]"
      >
        Initializing Graphics Canvas, Verlet Physics &amp; Shader Sandbox...
      </div>
    ),
  }
);

export function StudioRouteClient() {
  const theme = useSyncExternalStore<ThemeMode>(
    subscribeStudioTheme,
    readStudioTheme,
    () => "dark"
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage write restrictions
    }
    document.documentElement.dataset.theme = next;
    themeListeners.forEach((notify) => notify());
  };

  return (
    <div className="min-h-dvh w-full overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <header className="sticky top-0 z-30 h-12 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              href="/"
              aria-label="CodeAtelier Home"
              className="inline-flex shrink-0 items-center rounded-md py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
            >
              <CodeAtelierLogo size={24} showWordmark className="hidden sm:inline-flex" />
              <CodeAtelierLogo size={24} showWordmark={false} className="inline-flex sm:hidden" />
            </Link>

            <Link
              href="/"
              className="btn-tactile inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-inset)] px-2 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)] sm:px-2.5"
            >
              <ArrowLeft className="size-3.5 shrink-0" />
              <span>Overview</span>
            </Link>
          </div>

          <nav aria-label="Studio navigation" className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link
              href="/problems"
              className="btn-tactile inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)] sm:px-2.5"
            >
              <BookOpen className="size-3.5 shrink-0" />
              <span className="hidden sm:inline">Curriculum Hub</span>
              <span className="sm:hidden">Hub</span>
            </Link>

            <Link
              href="/solve/two-sum-index-lookup"
              className="btn-tactile inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-2.5 text-xs font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)] sm:px-3"
            >
              <Code2 className="size-3.5 shrink-0" />
              <span className="hidden sm:inline">Open Workbench</span>
              <span className="sm:hidden">Workbench</span>
            </Link>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={
                theme === "dark"
                  ? "Switch to Blueprint Porcelain light theme"
                  : "Switch to Nocturnal Obsidian dark theme"
              }
              title={theme === "dark" ? "Blueprint Porcelain (Light)" : "Nocturnal Obsidian (Dark)"}
              className="btn-tactile inline-flex h-8 min-w-[32px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-inset)] px-2 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
            >
              {theme === "dark" ? (
                <Sun className="size-3.5 shrink-0 text-[var(--accent-compare)]" />
              ) : (
                <Moon className="size-3.5 shrink-0 text-[var(--accent-primary)]" />
              )}
              <span className="hidden md:inline">{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-5">
        <div className="mb-4 flex flex-col gap-1.5 border-b border-[var(--border-subtle)] pb-3.5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono-code text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
              Graphics, Physics &amp; Shader Sandbox (Categories A&ndash;G)
            </p>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-[28px]">
              Programmatic Graphics &amp; Shader Studio
            </h1>
          </div>
          <p className="max-w-[65ch] text-xs leading-relaxed text-[var(--ink-secondary)]">
            Experiment with spring oscillators, spatial-hash boids, Verlet cloth, parametric 3D waves, and live GLSL shaders linked to DSA algorithms.
          </p>
        </div>

        <LazyAnimationLab />
      </main>
    </div>
  );
}
