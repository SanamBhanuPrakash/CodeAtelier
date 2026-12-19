"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Cpu,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  Terminal,
  X,
} from "lucide-react";
import { CodeAtelierLogo } from "@/components/ui/CodeAtelierLogo";
import { RichCodeProse } from "@/components/ui/RichCodeProse";
import {
  CANONICAL_PATTERN_TRACKS,
  CURATED_CATALOG_META,
  type CanonicalPatternId,
} from "@/lib/curated-catalog";
import { loadSavedRowsRaw } from "@/lib/local-db";
import type { WorkbenchProblem } from "@/lib/schemas";
import { SEMANTIC_MARKERS, type ThemeMode } from "@/lib/viz-tokens";

export type GoalPresetId = "all" | "interviews" | "cs_fundamentals" | "graphics_3d";
export type DifficultyFilter = "all" | "easy" | "medium" | "hard";
export type MasteryStatusFilter = "all" | "solved" | "due" | "unsolved";

export interface ProblemsHubClientProps {
  initialPatternFilter?: string;
  initialGoalFilter?: string;
  initialDifficultyFilter?: string;
  initialQuery?: string;
}

interface GoalPresetMeta {
  id: Exclude<GoalPresetId, "all">;
  label: string;
  summary: string;
  allowedPatterns: ReadonlySet<CanonicalPatternId>;
  ctaLabel: string;
  ctaHref: string;
}

const GOAL_PRESETS: Record<Exclude<GoalPresetId, "all">, GoalPresetMeta> = {
  interviews: {
    id: "interviews",
    label: "Goal: DSA Interviews",
    summary:
      "Focusing on the 13 core interview pattern tracks, Probe-and-Catch counterexamples, and Day-3 unseen checks.",
    allowedPatterns: new Set<CanonicalPatternId>([
      "arrays-hashing",
      "two-pointers",
      "sliding-window",
      "stack",
      "binary-search",
      "linked-list",
      "trees",
      "tries",
      "heap",
      "backtracking",
      "graphs",
      "1d-dp",
      "2d-dp-intervals",
    ]),
    ctaLabel: "Open Live Trace",
    ctaHref: "/solve/trapping-rain-water-hard",
  },
  cs_fundamentals: {
    id: "cs_fundamentals",
    label: "Goal: CS Foundations",
    summary:
      "Focusing on Foundations & I/O, Arrays, Two Pointers, LIFO Stacks, Binary Search, Linked Lists, and Tree recursion.",
    allowedPatterns: new Set<CanonicalPatternId>([
      "foundations",
      "arrays-hashing",
      "two-pointers",
      "stack",
      "binary-search",
      "linked-list",
      "trees",
    ]),
    ctaLabel: "Launch Input & Replay Lab",
    ctaHref: "/solve/input-replay-concept-demo",
  },
  graphics_3d: {
    id: "graphics_3d",
    label: "Goal: 3D & Shaders",
    summary:
      "Highlighting spatial geometry, grid BFS/DFS, backtracking, and 2D lattice problems alongside the standalone GLSL & Three.js Studio.",
    allowedPatterns: new Set<CanonicalPatternId>([
      "two-pointers",
      "graphs",
      "backtracking",
      "2d-dp-intervals",
    ]),
    ctaLabel: "Open 3D & Shader Studio",
    ctaHref: "/studio",
  },
};

function normalizePatternFilter(raw: string | undefined): string {
  if (!raw || raw === "all") return "all";
  const found = CANONICAL_PATTERN_TRACKS.some((t) => t.id === raw);
  return found ? raw : "all";
}

function normalizeGoalFilter(raw: string | undefined): GoalPresetId {
  if (raw === "interviews" || raw === "cs_fundamentals" || raw === "graphics_3d") {
    return raw;
  }
  return "all";
}

function normalizeDifficultyFilter(raw: string | undefined): DifficultyFilter {
  if (raw === "easy" || raw === "medium" || raw === "hard") {
    return raw;
  }
  return "all";
}

const THEME_STORAGE_KEY = "codeatelier-theme";
const themeListeners = new Set<() => void>();

function readClientTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // Ignore storage restriction cleanly
  }
  const attr = document.documentElement.dataset.theme;
  if (attr === "dark" || attr === "light") return attr;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribeClientTheme(onStoreChange: () => void): () => void {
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

export function ProblemsHubClient({
  initialPatternFilter = "all",
  initialGoalFilter = "all",
  initialDifficultyFilter = "all",
  initialQuery = "",
}: ProblemsHubClientProps) {
  const [selectedPattern, setSelectedPattern] = useState<string>(() =>
    normalizePatternFilter(initialPatternFilter)
  );
  const [goalFilter, setGoalFilter] = useState<GoalPresetId>(() =>
    normalizeGoalFilter(initialGoalFilter)
  );
  const [query, setQuery] = useState(initialQuery);
  const [difficulty, setDifficulty] = useState<DifficultyFilter>(() =>
    normalizeDifficultyFilter(initialDifficultyFilter)
  );
  const [statusFilter, setStatusFilter] = useState<MasteryStatusFilter>("all");
  const [savedProblems, setSavedProblems] = useState<WorkbenchProblem[]>([]);
  const [nowMs, setNowMs] = useState<number>(0);
  const theme = useSyncExternalStore<ThemeMode>(
    subscribeClientTheme,
    readClientTheme,
    () => "light"
  );
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    let active = true;
    loadSavedRowsRaw()
      .then((rows) => {
        if (active) {
          setSavedProblems(rows);
          setNowMs(Date.now());
        }
      })
      .catch(() => {
        // Ignore IndexedDB error cleanly
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage restriction cleanly
    }
    document.documentElement.dataset.theme = next;
    themeListeners.forEach((notify) => notify());
  };

  const progressById = useMemo(() => {
    const map = new Map<string, WorkbenchProblem>();
    for (const row of savedProblems) {
      map.set(row.id, row);
    }
    return map;
  }, [savedProblems]);

  const dueReviews = useMemo(() => {
    if (nowMs <= 0) return [];
    return savedProblems.filter(
      (p) => p.nextReviewAtIso && new Date(p.nextReviewAtIso).getTime() <= nowMs
    );
  }, [savedProblems, nowMs]);

  const activeSolveHref = useMemo(() => {
    if (dueReviews.length > 0) {
      return `/solve/${dueReviews[0]!.id}`;
    }
    const dirtyRow = savedProblems.find((p) => p.userCode && p.userCode !== p.starterCode);
    if (dirtyRow) {
      return `/solve/${dirtyRow.id}`;
    }
    return "/solve/trapping-rain-water-hard";
  }, [dueReviews, savedProblems]);

  const customByopList = useMemo(
    () => savedProblems.filter((p) => p.sourceRef === "Custom BYOP" || p.id.startsWith("byop-")),
    [savedProblems]
  );

  // Per-track solved count & total count (`x / y`)
  const { totalSolved, trackStats } = useMemo(() => {
    let solvedAll = 0;
    const stats = new Map<CanonicalPatternId, { solved: number; total: number }>();
    for (const track of CANONICAL_PATTERN_TRACKS) {
      stats.set(track.id, { solved: 0, total: 0 });
    }
    for (const item of CURATED_CATALOG_META) {
      const entry = stats.get(item.patternId);
      const isSolved = Boolean(progressById.get(item.id)?.solvedUnaided);
      if (isSolved) solvedAll += 1;
      if (entry) {
        entry.total += 1;
        if (isSolved) entry.solved += 1;
      }
    }
    return { totalSolved: solvedAll, trackStats: stats };
  }, [progressById]);

  const indexedCatalog = useMemo(
    () =>
      CURATED_CATALOG_META.map((item, idx) => ({
        item,
        indexNumber: idx + 1,
      })),
    []
  );

  const activeGoal = goalFilter !== "all" ? GOAL_PRESETS[goalFilter] : null;

  const filteredCurated = useMemo(() => {
    const q = query.trim().toLowerCase();
    return indexedCatalog.filter(({ item }) => {
      if (selectedPattern !== "all" && item.patternId !== selectedPattern) return false;
      if (selectedPattern === "all" && activeGoal && !activeGoal.allowedPatterns.has(item.patternId)) {
        return false;
      }
      if (difficulty !== "all" && item.difficulty !== difficulty) return false;

      const saved = progressById.get(item.id);
      const isDue = Boolean(
        nowMs > 0 && saved?.nextReviewAtIso && new Date(saved.nextReviewAtIso).getTime() <= nowMs
      );
      const isSolved = Boolean(saved?.solvedUnaided);

      if (statusFilter === "solved" && !isSolved) return false;
      if (statusFilter === "due" && !isDue) return false;
      if (statusFilter === "unsolved" && isSolved) return false;

      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.patternTag.toLowerCase().includes(q) ||
        item.oneLiner.toLowerCase().includes(q)
      );
    });
  }, [indexedCatalog, selectedPattern, activeGoal, difficulty, statusFilter, query, progressById, nowMs]);

  const activeTrack = CANONICAL_PATTERN_TRACKS.find(
    (t) => t.id === (selectedPattern as CanonicalPatternId)
  );

  const handleSelectPattern = (patternId: string) => {
    setSelectedPattern(patternId);
    if (patternId === "all") {
      setGoalFilter("all");
    }
  };

  const resetAllFilters = () => {
    setQuery("");
    setSelectedPattern("all");
    setGoalFilter("all");
    setDifficulty("all");
    setStatusFilter("all");
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)] overflow-x-hidden">
      {/* Single Sticky 48px Top Header (wraps cleanly on <1024px mobile without overflowing) */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 lg:h-12 lg:flex-nowrap lg:px-5 lg:py-0">
          {/* Brand Logo */}
          <Link
            href="/"
            className="inline-flex min-h-[36px] shrink-0 items-center rounded-md px-1"
          >
            <CodeAtelierLogo size={24} showWordmark />
          </Link>

          {/* Single Search Input (Ctrl+K / Cmd+K) */}
          <div className="relative order-last w-full lg:order-none lg:w-auto lg:min-w-[180px] lg:flex-1 lg:max-w-[260px]">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title or ID... (⌘K)"
              aria-label="Search problems"
              className="h-9 w-full rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] pl-8 pr-2.5 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-none lg:h-8"
            />
          </div>

          {/* Difficulty Segmented Filter + Status Select */}
          <div className="order-last flex flex-wrap items-center gap-1.5 lg:order-none lg:flex-nowrap">
            <div
              className="inline-flex rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] p-0.5"
              role="group"
              aria-label="Filter difficulty"
            >
              {(["all", "easy", "medium", "hard"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDifficulty(lvl)}
                  aria-pressed={difficulty === lvl}
                  className={`min-h-[28px] rounded px-2 text-[11px] font-semibold capitalize transition-colors ${
                    difficulty === lvl
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as MasteryStatusFilter)}
              aria-label="Filter mastery status"
              className="h-8 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--ink-primary)]"
            >
              <option value="all">Status: All</option>
              <option value="solved">Solved</option>
              <option value="due">Due Review</option>
              <option value="unsolved">Unsolved</option>
            </select>
          </div>

          {/* Theme Toggle + Studio & Active Solve Links */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="btn-tactile inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              {theme === "dark" ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
            </button>

            <Link
              href="/learn"
              className="btn-tactile hidden min-h-[32px] items-center gap-1.5 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] sm:inline-flex"
            >
              <span>Learn</span>
            </Link>

            <Link
              href="/studio"
              className="btn-tactile hidden min-h-[32px] items-center gap-1.5 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] sm:inline-flex"
            >
              <Sparkles className="size-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span className="hidden xl:inline">Animation Studio</span>
              <span className="xl:hidden">Studio</span>
            </Link>

            <Link
              href={activeSolveHref}
              className="btn-tactile inline-flex min-h-[32px] items-center gap-1 rounded-md bg-[var(--accent-primary)] px-2.5 text-xs font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)]"
            >
              <span className="hidden xl:inline">Open Active Solve</span>
              <span className="xl:hidden">Open Solve</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      {/* Body Split: Left 240px Sticky Pillar Sidebar + Right Curriculum Main */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col lg:flex-row">
        {/* Desktop 240px Sticky Pillar Navigation Sidebar */}
        <aside
          aria-label="Curriculum track navigation"
          className="hidden lg:flex lg:w-[240px] lg:shrink-0 lg:flex-col lg:sticky lg:top-12 lg:h-[calc(100vh-48px)] lg:border-r lg:border-[var(--border-subtle)] lg:bg-[var(--bg-surface)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Pattern Tracks
            </span>
            <span className="font-mono-code tabular-nums text-[11px] font-semibold text-[var(--ink-secondary)]">
              {totalSolved}/{CURATED_CATALOG_META.length}
            </span>
          </div>

          <div
            role="tablist"
            aria-orientation="vertical"
            aria-label="Canonical pattern tracks"
            className="flex-1 space-y-0.5 overflow-y-auto p-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedPattern === "all"}
              onClick={() => handleSelectPattern("all")}
              className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                selectedPattern === "all"
                  ? "bg-[var(--ember-soft)] font-semibold text-[var(--accent-primary-hover)] dark:text-[var(--accent-primary)]"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <span className="truncate">All {CURATED_CATALOG_META.length} Problems</span>
              <span className="font-mono-code tabular-nums text-[11px] shrink-0">
                {totalSolved}/{CURATED_CATALOG_META.length}
              </span>
            </button>

            {CANONICAL_PATTERN_TRACKS.map((track) => {
              const active = selectedPattern === track.id;
              const stats = trackStats.get(track.id) ?? { solved: 0, total: 0 };
              const complete = stats.total > 0 && stats.solved === stats.total;

              return (
                <button
                  key={track.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectPattern(track.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--ember-soft)] font-semibold text-[var(--accent-primary-hover)] dark:text-[var(--accent-primary)]"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <span className="truncate">{track.label}</span>
                  <span
                    className={`font-mono-code tabular-nums text-[11px] shrink-0 ${
                      complete
                        ? "font-semibold text-[var(--accent-success-cta)] dark:text-[var(--accent-success)]"
                        : ""
                    }`}
                  >
                    {stats.solved}/{stats.total}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-[var(--border-subtle)] p-2.5">
            <Link
              href="/solve/byop"
              className="btn-tactile flex w-full items-center justify-between rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Plus className="size-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>BYOP Debugger</span>
              </span>
              <ArrowRight className="size-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
            </Link>
          </div>
        </aside>

        {/* Main Curriculum Table Workspace */}
        <main id="main-content" className="min-w-0 flex-1 space-y-4 px-3 py-5 sm:px-6 sm:py-6">
          {/* Page H1 & BYOP Quick Launch */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-2xl">
                14-Pattern Training &amp; Mastery Hub
              </h1>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)] tabular-nums">
                Showing {filteredCurated.length} of {CURATED_CATALOG_META.length} curated problems
                &bull; {totalSolved} solved unaided locally
              </p>
            </div>

            <Link
              href="/solve/byop"
              className="btn-tactile inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
            >
              <Plus className="size-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Open BYOP Debugger &rarr;</span>
            </Link>
          </div>

          {/* Mobile/Tablet (<1024px) Single-Row Compact Track Selector (No 15-pill wrap explosion) */}
          <div className="flex items-center gap-2 lg:hidden">
            <label htmlFor="mobile-track-select" className="sr-only">
              Filter by pattern track
            </label>
            <select
              id="mobile-track-select"
              value={selectedPattern}
              onChange={(e) => handleSelectPattern(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)]"
            >
              <option value="all">
                All {CURATED_CATALOG_META.length} Problems ({totalSolved}/
                {CURATED_CATALOG_META.length})
              </option>
              {CANONICAL_PATTERN_TRACKS.map((track) => {
                const stats = trackStats.get(track.id) ?? { solved: 0, total: 0 };
                return (
                  <option key={track.id} value={track.id}>
                    {track.label} ({stats.solved}/{stats.total})
                  </option>
                );
              })}
            </select>
            <Link
              href="/learn"
              className="inline-flex h-10 shrink-0 items-center rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)]"
            >
              <span>Learn</span>
            </Link>
            <Link
              href="/studio"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)]"
            >
              <Sparkles className="size-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Studio</span>
            </Link>
          </div>

          {/* FTUE Goal Context Strip (only when ?goal=... preset active) */}
          {activeGoal ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-primary)]">
                  <Cpu className="size-3.5" aria-hidden="true" />
                  <span>{activeGoal.label}</span>
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">{activeGoal.summary}</p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={activeGoal.ctaHref}
                  className="btn-tactile inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 text-xs font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)]"
                >
                  <span>{activeGoal.ctaLabel}</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => setGoalFilter("all")}
                  aria-label="Clear goal filter"
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
                >
                  <X className="size-3.5" aria-hidden="true" />
                  <span>Show All 44</span>
                </button>
              </div>
            </div>
          ) : null}

          {/* SM-2 Due Review Banner (shown strictly when real IDB progress has due items) */}
          {dueReviews.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--accent-compare)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
              <div className="flex items-center gap-2">
                <Clock className="size-4 text-[var(--accent-compare-ink)]" aria-hidden="true" />
                <span>
                  <strong className="text-[var(--ink-primary)]">
                    {dueReviews.length} problem(s) due for Day-3 unseen check:
                  </strong>{" "}
                  <span className="text-[var(--ink-secondary)]">
                    verify you retain the invariant without hints.
                  </span>
                </span>
              </div>
              <Link
                href={`/solve/${dueReviews[0]!.id}`}
                className="btn-tactile inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)]"
              >
                <span>Resume Review</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : null}

          {/* Active Track Mechanism Context */}
          {activeTrack ? (
            <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-4 py-2.5 text-xs text-[var(--ink-secondary)]">
              <strong className="text-[var(--ink-primary)]">{activeTrack.label}: </strong>
              <RichCodeProse text={activeTrack.coreMechanism} /> &bull;{" "}
              <span className="font-mono-code text-[11px] text-[var(--ink-muted)]">
                {activeTrack.visualSignature} ({activeTrack.targetComplexity})
              </span>
            </div>
          ) : null}

          {/* Desktop/Tablet Crisp Dense Table (Zero Double-Bezel Cards) */}
          {filteredCurated.length > 0 ? (
            <div className="overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <table className="hidden w-full border-collapse text-left md:table">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    <th scope="col" className="w-12 px-3.5 py-2.5">
                      #
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Problem &amp; Pattern
                    </th>
                    <th scope="col" className="w-28 px-3.5 py-2.5">
                      Difficulty
                    </th>
                    <th scope="col" className="w-28 px-3.5 py-2.5">
                      Status
                    </th>
                    <th scope="col" className="w-36 px-3.5 py-2.5">
                      Target
                    </th>
                    <th scope="col" className="w-28 px-3.5 py-2.5 text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {filteredCurated.map(({ item, indexNumber }) => {
                    const saved = progressById.get(item.id);
                    const isDue = Boolean(
                      nowMs > 0 &&
                        saved?.nextReviewAtIso &&
                        new Date(saved.nextReviewAtIso).getTime() <= nowMs
                    );
                    const isSolved = Boolean(saved?.solvedUnaided);

                    return (
                      <tr
                        key={item.id}
                        className="min-h-[44px] transition-colors hover:bg-[var(--bg-inset)]/60"
                      >
                        <td className="px-3.5 py-2.5 align-top font-mono-code tabular-nums text-xs text-[var(--ink-muted)]">
                          {String(indexNumber).padStart(2, "0")}
                        </td>
                        <td className="px-3.5 py-2.5 align-top">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/solve/${item.id}`}
                              className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-primary)] hover:underline"
                            >
                              {item.title}
                            </Link>
                            <span className="font-mono-code rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                              {item.patternTag}
                            </span>
                          </div>
                          <p className="mt-0.5 max-w-[65ch] text-xs leading-relaxed text-[var(--ink-secondary)]">
                            <RichCodeProse text={item.oneLiner} />
                          </p>
                        </td>
                        <td className="px-3.5 py-2.5 align-top">
                          <span
                            className={`font-mono-code inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] font-semibold capitalize ${
                              item.difficulty === "easy"
                                ? "text-[var(--accent-success-cta)] dark:text-[var(--accent-success)]"
                                : item.difficulty === "medium"
                                  ? "text-[var(--accent-compare-ink)]"
                                  : "text-[var(--accent-danger-ink)]"
                            }`}
                          >
                            <span aria-hidden="true">
                              {item.difficulty === "easy"
                                ? "●"
                                : item.difficulty === "medium"
                                  ? "◆"
                                  : "▲"}
                            </span>
                            <span>{item.difficulty}</span>
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 align-top">
                          {isDue ? (
                            <span className="font-mono-code inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-compare-ink)]">
                              <span aria-hidden="true">{SEMANTIC_MARKERS.retry.glyph}</span>
                              <span>Due</span>
                            </span>
                          ) : isSolved ? (
                            <span className="font-mono-code inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-success-cta)] dark:text-[var(--accent-success)]">
                              <span aria-hidden="true">{SEMANTIC_MARKERS.success.glyph}</span>
                              <span>Solved</span>
                            </span>
                          ) : (
                            <span className="font-mono-code inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
                              <span aria-hidden="true">○</span>
                              <span>New</span>
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 align-top font-mono-code text-xs text-[var(--ink-secondary)]">
                          <div>{item.timeTarget}</div>
                          <div className="text-[11px] text-[var(--ink-muted)]">{item.spaceTarget}</div>
                        </td>
                        <td className="px-3.5 py-2.5 align-top text-right">
                          <Link
                            href={`/solve/${item.id}`}
                            aria-label={`Solve ${item.title}`}
                            className="btn-tactile inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
                          >
                            <span>Solve</span>
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Mobile (<768px) Zero-Overflow Dense List */}
              <ul className="divide-y divide-[var(--border-subtle)] md:hidden">
                {filteredCurated.map(({ item, indexNumber }) => {
                  const saved = progressById.get(item.id);
                  const isDue = Boolean(
                    nowMs > 0 &&
                      saved?.nextReviewAtIso &&
                      new Date(saved.nextReviewAtIso).getTime() <= nowMs
                  );
                  const isSolved = Boolean(saved?.solvedUnaided);

                  return (
                    <li key={item.id} className="space-y-2 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)]">
                              {String(indexNumber).padStart(2, "0")}
                            </span>
                            <span className="font-mono-code rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                              {item.patternTag}
                            </span>
                            <span
                              className={`font-mono-code text-[11px] font-semibold capitalize ${
                                item.difficulty === "easy"
                                  ? "text-[var(--accent-success-cta)] dark:text-[var(--accent-success)]"
                                  : item.difficulty === "medium"
                                    ? "text-[var(--accent-compare-ink)]"
                                    : "text-[var(--accent-danger-ink)]"
                              }`}
                            >
                              {item.difficulty}
                            </span>
                          </div>

                          <Link
                            href={`/solve/${item.id}`}
                            className="block text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-primary)]"
                          >
                            {item.title}
                          </Link>
                        </div>

                        <div className="shrink-0 text-right">
                          {isDue ? (
                            <span className="font-mono-code text-[11px] font-semibold text-[var(--accent-compare-ink)]">
                              {SEMANTIC_MARKERS.retry.glyph} Due
                            </span>
                          ) : isSolved ? (
                            <span className="font-mono-code text-[11px] font-semibold text-[var(--accent-success-cta)] dark:text-[var(--accent-success)]">
                              {SEMANTIC_MARKERS.success.glyph} Solved
                            </span>
                          ) : (
                            <span className="font-mono-code text-[11px] text-[var(--ink-muted)]">
                              ○ New
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                        <RichCodeProse text={item.oneLiner} />
                      </p>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="font-mono-code text-[11px] text-[var(--ink-muted)]">
                          {item.timeTarget} &bull; {item.spaceTarget}
                        </span>
                        <Link
                          href={`/solve/${item.id}`}
                          className="btn-tactile inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] px-3 text-xs font-semibold text-[var(--ink-primary)]"
                        >
                          <span>Solve</span>
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <div className="rounded-[10px] border border-dashed border-[var(--border-control)] bg-[var(--bg-surface)] p-8 text-center">
              <p className="text-sm text-[var(--ink-secondary)]">
                No curated problems matched your current filters. Reset filters or paste your own
                custom Python prompt inside BYOP.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="btn-tactile inline-flex min-h-[36px] items-center rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] px-3 text-xs font-semibold text-[var(--ink-primary)]"
                >
                  Reset Filters
                </button>
                <Link
                  href="/solve/byop"
                  className="btn-tactile inline-flex min-h-[36px] items-center rounded-md bg-[var(--accent-primary)] px-3 text-xs font-semibold text-[var(--accent-primary-ink)]"
                >
                  Open BYOP Debugger
                </Link>
              </div>
            </div>
          )}

          {/* Saved Custom BYOP Problems (IndexedDB) */}
          {customByopList.length > 0 ? (
            <section
              aria-labelledby="custom-byop-heading"
              className="space-y-3 border-t border-[var(--border-subtle)] pt-5"
            >
              <h2
                id="custom-byop-heading"
                className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]"
              >
                <Terminal className="size-4 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>Your Saved Custom Problems (IndexedDB)</span>
              </h2>
              <div className="overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {customByopList.map((prob) => (
                    <li key={prob.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <div className="font-mono-code text-[11px] uppercase text-[var(--ink-muted)]">
                          BYOP Custom &bull; {prob.patternTag}
                        </div>
                        <Link
                          href={`/solve/${prob.id}`}
                          className="truncate text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-primary)]"
                        >
                          {prob.title}
                        </Link>
                      </div>
                      <Link
                        href={`/solve/${prob.id}`}
                        className="btn-tactile inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--ink-primary)]"
                      >
                        <span>Open</span>
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : null}
        </main>
      </div>
    </div>
  );
}
