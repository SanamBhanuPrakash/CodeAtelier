"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  HelpCircle,
  Layers,
  ListChecks,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Terminal,
  XCircle,
} from "lucide-react";
import { CodeAtelierLogo } from "@/components/ui/CodeAtelierLogo";
import { RichCodeProse, stripProseMarkers } from "@/components/ui/RichCodeProse";
import {
  FOUNDATION_CATEGORIES,
  FOUNDATION_DEPTH_META,
  FOUNDATION_MODULES,
  LEARN_COMPLETED_STORAGE_KEY,
  MISCONCEPTION_DIAGNOSTIC_ITEMS,
  getFoundationCategoryLabel,
  type FoundationCategory,
  type FoundationDepth,
  type FoundationModule,
} from "@/lib/foundations-curriculum";
import type { ThemeMode } from "@/lib/viz-tokens";

const THEME_STORAGE_KEY = "codeatelier-theme";
const themeListeners = new Set<() => void>();
const completedListeners = new Set<() => void>();

function readClientTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // Ignore storage access restrictions cleanly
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

function readCompletedRaw(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(LEARN_COMPLETED_STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function subscribeCompleted(onStoreChange: () => void): () => void {
  completedListeners.add(onStoreChange);
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === LEARN_COMPLETED_STORAGE_KEY) onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    completedListeners.delete(onStoreChange);
    window.removeEventListener("storage", onStorage);
  };
}

function parseCompletedIds(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(FOUNDATION_MODULES.map((m) => m.id));
    return parsed.filter((id): id is string => typeof id === "string" && validIds.has(id));
  } catch {
    return [];
  }
}

function writeCompletedIds(nextIds: string[]): void {
  try {
    window.localStorage.setItem(LEARN_COMPLETED_STORAGE_KEY, JSON.stringify(nextIds));
  } catch {
    // Ignore storage quota / sandbox restrictions cleanly
  }
  completedListeners.forEach((notify) => notify());
}

const OPTION_LETTERS = ["A", "B", "C"] as const;

type CategoryFilterId = FoundationCategory | "all";

interface CodeBlockProps {
  code: string;
  label: string;
  tone?: "neutral" | "danger" | "success";
  copyable?: boolean;
}

function CodeBlock({ code, label, tone = "neutral", copyable = false }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const lines = code.split("\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const borderClass =
    tone === "danger"
      ? "border-[#FCA5A5] dark:border-[#7F1D1D]"
      : tone === "success"
        ? "border-[#6EE7B7] dark:border-[#065F46]"
        : "border-[var(--border-subtle)]";

  const headerBgClass =
    tone === "danger"
      ? "bg-[#FEF2F2] dark:bg-[#2A1215]"
      : tone === "success"
        ? "bg-[#ECFDF5] dark:bg-[#0B241E]"
        : "bg-[var(--bg-inset)]";

  const headerTextClass =
    tone === "danger"
      ? "text-[#B91C1C] dark:text-[#FCA5A5]"
      : tone === "success"
        ? "text-[#047857] dark:text-[#34D399]"
        : "text-[var(--ink-secondary)]";

  return (
    <div className={`min-w-0 max-w-full overflow-hidden rounded-lg border ${borderClass} bg-[var(--bg-surface)]`}>
      <div className={`flex items-center justify-between gap-2 border-b ${borderClass} ${headerBgClass} px-3 py-1.5`}>
        <span className={`font-mono-code text-[11px] font-semibold tracking-wide uppercase ${headerTextClass}`}>
          {label}
        </span>
        {copyable ? (
          <button
            type="button"
            onClick={handleCopy}
            aria-label={copied ? "Code copied" : "Copy Python snippet"}
            className="btn-tactile inline-flex min-h-[28px] items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
          >
            {copied ? (
              <>
                <Check className="size-3 text-[#047857] dark:text-[#34D399]" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3 text-[var(--ink-secondary)]" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        ) : null}
      </div>
      <div className="max-w-full overflow-x-auto bg-[var(--bg-canvas)] p-3">
        <pre className="font-mono-code text-[12.5px] leading-6 text-[var(--ink-primary)]">
          <code>
            {lines.map((line, idx) => (
              <div key={idx} className="flex">
                <span
                  aria-hidden="true"
                  className="mr-3 inline-block w-5 shrink-0 select-none text-right tabular-nums text-[var(--ink-muted)]"
                >
                  {idx + 1}
                </span>
                <span className="whitespace-pre">{line || " "}</span>
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}

export function LearnHubClient() {
  const theme = useSyncExternalStore<ThemeMode>(subscribeClientTheme, readClientTheme, () => "light");
  const completedRaw = useSyncExternalStore<string>(subscribeCompleted, readCompletedRaw, () => "[]");

  const completedIds = useMemo(() => parseCompletedIds(completedRaw), [completedRaw]);
  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterId>("all");
  const [activeModuleId, setActiveModuleId] = useState<string>(FOUNDATION_MODULES[0]!.id);
  const [depth, setDepth] = useState<FoundationDepth>("standard");
  const [mobileUnitListOpen, setMobileUnitListOpen] = useState(false);

  // Per-module PRIMM Predict selections
  const [predictChoices, setPredictChoices] = useState<Record<string, number>>({});

  // Misconception Diagnostic Quiz state
  const [diagnosticOpen, setDiagnosticOpen] = useState(false);
  const [activeDiagIndex, setActiveDiagIndex] = useState(0);
  const [diagChoices, setDiagChoices] = useState<Record<string, number>>({});

  const playerHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const categoryTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const depthTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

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

  const modulesById = useMemo(() => {
    const map = new Map<string, FoundationModule>();
    for (const mod of FOUNDATION_MODULES) {
      map.set(mod.id, mod);
    }
    return map;
  }, []);

  const filteredModules = useMemo(() => {
    if (categoryFilter === "all") return FOUNDATION_MODULES;
    return FOUNDATION_MODULES.filter((m) => m.category === categoryFilter);
  }, [categoryFilter]);

  const activeModule = useMemo(() => {
    const foundInAll = modulesById.get(activeModuleId);
    return foundInAll ?? FOUNDATION_MODULES[0]!;
  }, [activeModuleId, modulesById]);

  const activeOrderIndex = useMemo(
    () => FOUNDATION_MODULES.findIndex((m) => m.id === activeModule.id),
    [activeModule.id]
  );

  const prevModule = activeOrderIndex > 0 ? FOUNDATION_MODULES[activeOrderIndex - 1] ?? null : null;
  const nextModule =
    activeOrderIndex >= 0 && activeOrderIndex < FOUNDATION_MODULES.length - 1
      ? FOUNDATION_MODULES[activeOrderIndex + 1] ?? null
      : null;

  const totalUnits = FOUNDATION_MODULES.length;
  const completedCount = completedSet.size;
  const progressPct = Math.round((completedCount / totalUnits) * 100);
  const totalMinutes = useMemo(
    () => FOUNDATION_MODULES.reduce((sum, m) => sum + m.estimatedMinutes, 0),
    []
  );
  const remainingMinutes = useMemo(
    () =>
      FOUNDATION_MODULES.filter((m) => !completedSet.has(m.id)).reduce(
        (sum, m) => sum + m.estimatedMinutes,
        0
      ),
    [completedSet]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilterId, { total: number; done: number }> = {
      all: { total: FOUNDATION_MODULES.length, done: 0 },
      core_model: { total: 0, done: 0 },
      memory_data: { total: 0, done: 0 },
      control_oop: { total: 0, done: 0 },
      internals: { total: 0, done: 0 },
    };
    for (const m of FOUNDATION_MODULES) {
      counts[m.category].total += 1;
      if (completedSet.has(m.id)) {
        counts[m.category].done += 1;
        counts.all.done += 1;
      }
    }
    return counts;
  }, [completedSet]);

  const diagStats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    const missedIds: string[] = [];
    for (const item of MISCONCEPTION_DIAGNOSTIC_ITEMS) {
      const picked = diagChoices[item.id];
      if (picked !== undefined) {
        answered += 1;
        if (picked === item.correctIndex) {
          correct += 1;
        } else {
          missedIds.push(item.id);
        }
      }
    }
    return { answered, correct, total: MISCONCEPTION_DIAGNOSTIC_ITEMS.length, missedIds };
  }, [diagChoices]);

  const activeDiagItem = MISCONCEPTION_DIAGNOSTIC_ITEMS[activeDiagIndex] ?? MISCONCEPTION_DIAGNOSTIC_ITEMS[0]!;
  const activeDiagChoice = diagChoices[activeDiagItem.id];
  const activeDiagRemediation = modulesById.get(activeDiagItem.remediationModuleId);

  const handleToggleComplete = useCallback(
    (moduleId: string) => {
      const next = new Set(completedSet);
      if (next.has(moduleId)) {
        next.delete(moduleId);
      } else {
        next.add(moduleId);
      }
      writeCompletedIds(Array.from(next));
    },
    [completedSet]
  );

  const handleResetProgress = () => {
    writeCompletedIds([]);
  };

  const jumpToModule = useCallback(
    (moduleId: string, options?: { closeDiagnostic?: boolean; scrollToPlayer?: boolean }) => {
      const target = modulesById.get(moduleId);
      if (!target) return;
      if (categoryFilter !== "all" && target.category !== categoryFilter) {
        setCategoryFilter("all");
      }
      setActiveModuleId(moduleId);
      setMobileUnitListOpen(false);
      if (options?.closeDiagnostic) {
        setDiagnosticOpen(false);
      }
      if (options?.scrollToPlayer) {
        window.requestAnimationFrame(() => {
          document.getElementById("module-player")?.scrollIntoView({ behavior: "smooth", block: "start" });
          playerHeadingRef.current?.focus({ preventScroll: true });
        });
      }
    },
    [categoryFilter, modulesById]
  );

  const handleCategoryChange = (nextCat: CategoryFilterId) => {
    setCategoryFilter(nextCat);
    const matching =
      nextCat === "all"
        ? FOUNDATION_MODULES
        : FOUNDATION_MODULES.filter((m) => m.category === nextCat);
    if (matching.length > 0 && !matching.some((m) => m.id === activeModuleId)) {
      setActiveModuleId(matching[0]!.id);
    }
  };

  const handleCategoryKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const count = FOUNDATION_CATEGORIES.length;
    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % count;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + count) % count;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = count - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const targetCat = FOUNDATION_CATEGORIES[nextIdx]!;
      handleCategoryChange(targetCat.id);
      categoryTabRefs.current[nextIdx]?.focus();
    }
  };

  const handleDepthKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const count = FOUNDATION_DEPTH_META.length;
    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % count;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + count) % count;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = count - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      setDepth(FOUNDATION_DEPTH_META[nextIdx]!.id);
      depthTabRefs.current[nextIdx]?.focus();
    }
  };

  const activePredictChoice = predictChoices[activeModule.id];
  const isCompleted = completedSet.has(activeModule.id);

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-5 lg:h-14 lg:flex-nowrap lg:py-0">
          <Link
            href="/"
            className="inline-flex min-h-[36px] shrink-0 items-center rounded-md px-1"
          >
            <CodeAtelierLogo size={26} showWordmark />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="flex flex-wrap items-center gap-1 text-xs font-medium sm:gap-1.5"
          >
            <Link
              href="/"
              className="inline-flex min-h-[32px] items-center rounded-md px-2.5 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]"
            >
              Home
            </Link>
            <Link
              href="/problems"
              className="inline-flex min-h-[32px] items-center rounded-md px-2.5 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]"
            >
              Curriculum
            </Link>
            <Link
              href="/learn"
              aria-current="page"
              className="inline-flex min-h-[32px] items-center rounded-md bg-[var(--accent-primary)] px-2.5 font-semibold text-[var(--accent-primary-ink)]"
            >
              Learn
            </Link>
            <Link
              href="/studio"
              className="inline-flex min-h-[32px] items-center rounded-md px-2.5 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]"
            >
              Studio
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="btn-tactile inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
            >
              {theme === "dark" ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-5 sm:px-5 sm:py-6">
        {/* Pillar I Blueprint Masthead + Overall Progress */}
        <section
          aria-labelledby="learn-page-title"
          className="blueprint-stage-paper surface-card mb-5 p-4 sm:p-6"
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 max-w-2xl space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 font-mono-code text-[11px] font-semibold text-[#1D4ED8] dark:text-[#7DD3FC]">
                <Layers className="size-3.5" aria-hidden="true" />
                <span>PILLAR I &middot; PROGRAMMING FOUNDATIONS</span>
              </div>
              <h1
                id="learn-page-title"
                className="font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl"
              >
                Interactive Foundations Academy
              </h1>
              <p className="font-reading text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
                Twenty PRIMM-guided Python units bridging the notional machine, memory graphs, OOP layouts, and CPython bytecode directly into live debugging sandboxes.
              </p>
            </div>

            {/* Right Telemetry & Diagnostic Launcher */}
            <div className="flex w-full shrink-0 flex-col gap-3 sm:max-w-md lg:w-[360px]">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--ink-primary)]">Pillar I Progress</span>
                  <span className="font-mono-code font-semibold tabular-nums text-[#1D4ED8] dark:text-[#7DD3FC]">
                    {completedCount} / {totalUnits} ({progressPct}%)
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Pillar I completed units"
                  aria-valuenow={completedCount}
                  aria-valuemin={0}
                  aria-valuemax={totalUnits}
                  className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      completedCount === totalUnits
                        ? "bg-[#047857] dark:bg-[#34D399]"
                        : "bg-[var(--accent-primary)]"
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ink-muted)]">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="size-3.5" aria-hidden="true" />
                    {completedCount === totalUnits
                      ? `All ${totalMinutes} min mastered`
                      : `${remainingMinutes} min remaining of ${totalMinutes} min`}
                  </span>
                  {completedCount > 0 ? (
                    <button
                      type="button"
                      onClick={handleResetProgress}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded px-1.5 font-medium text-[var(--ink-secondary)] underline underline-offset-2 hover:text-[var(--ink-primary)]"
                    >
                      <RotateCcw className="size-3" aria-hidden="true" />
                      Reset
                    </button>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                aria-expanded={diagnosticOpen}
                aria-controls="diagnostic-quiz-panel"
                onClick={() => setDiagnosticOpen((open) => !open)}
                className="btn-tactile flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
              >
                <span className="inline-flex items-center gap-2">
                  <ListChecks className="size-4 text-[#1D4ED8] dark:text-[#7DD3FC]" aria-hidden="true" />
                  <span>Misconception Diagnostic Quiz (10)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  {diagStats.answered > 0 ? (
                    <span className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-code text-[11px] font-semibold tabular-nums text-[var(--ink-primary)]">
                      {diagStats.correct}/{diagStats.answered}
                    </span>
                  ) : null}
                  {diagnosticOpen ? (
                    <ChevronUp className="size-4 text-[var(--ink-secondary)]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="size-4 text-[var(--ink-secondary)]" aria-hidden="true" />
                  )}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Toggleable Misconception Diagnostic Quiz Panel */}
        {diagnosticOpen ? (
          <section
            id="diagnostic-quiz-panel"
            aria-label="Python Misconception Diagnostic Quiz"
            className="surface-card mb-5 p-4 sm:p-5"
          >
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[var(--ink-primary)]">
                  Misconception Diagnostic Check
                </h2>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Ten rapid Python mental-model probes inspired by classic programming misconceptions. Missed items link directly to their remediation unit.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 font-mono-code text-xs font-semibold tabular-nums text-[var(--ink-primary)]">
                  Score: {diagStats.correct} / {diagStats.total} ({diagStats.answered} answered)
                </span>
                {diagStats.answered > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDiagChoices({});
                      setActiveDiagIndex(0);
                    }}
                    className="btn-tactile inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    Reset Quiz
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setDiagnosticOpen(false)}
                  className="btn-tactile inline-flex min-h-[32px] items-center rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Question Navigator Strip */}
            <div className="mb-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Diagnostic questions">
              {MISCONCEPTION_DIAGNOSTIC_ITEMS.map((item, idx) => {
                const picked = diagChoices[item.id];
                const isCurrent = idx === activeDiagIndex;
                const isRight = picked !== undefined && picked === item.correctIndex;
                const isWrong = picked !== undefined && picked !== item.correctIndex;

                let btnStyle =
                  "border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--ink-primary)] hover:border-[var(--border-control)]";
                if (isCurrent) {
                  btnStyle = "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]";
                } else if (isRight) {
                  btnStyle = "border-[#047857] bg-[#ECFDF5] text-[#047857] dark:border-[#34D399] dark:bg-[#0B241E] dark:text-[#34D399]";
                } else if (isWrong) {
                  btnStyle = "border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#F87171] dark:bg-[#2A1215] dark:text-[#FCA5A5]";
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveDiagIndex(idx)}
                    aria-current={isCurrent ? "step" : undefined}
                    aria-label={`Question ${idx + 1}: ${stripProseMarkers(item.concept)}${isRight ? " (correct)" : isWrong ? " (incorrect)" : ""}`}
                    className={`btn-tactile inline-flex h-8 min-w-[34px] items-center justify-center rounded-md border px-2 font-mono-code text-xs font-semibold tabular-nums ${btnStyle}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Active Question Grid */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-6">
                <CodeBlock
                  code={activeDiagItem.code}
                  label={`Probe ${activeDiagIndex + 1} of ${diagStats.total} · ${stripProseMarkers(activeDiagItem.concept)}`}
                />
              </div>

              <div className="min-w-0 space-y-3 lg:col-span-6">
                <p className="text-sm font-semibold text-[var(--ink-primary)]">
                  <RichCodeProse text={activeDiagItem.question} />
                </p>

                <div className="space-y-2">
                  {activeDiagItem.options.map((option, optIdx) => {
                    const selected = activeDiagChoice === optIdx;
                    const answered = activeDiagChoice !== undefined;
                    const isAnswer = optIdx === activeDiagItem.correctIndex;

                    let cardCls =
                      "border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]";
                    if (answered && isAnswer) {
                      cardCls =
                        "border-[#047857] bg-[#ECFDF5] text-[#0F172A] dark:border-[#34D399] dark:bg-[#0B241E] dark:text-[#F8FAFC]";
                    } else if (answered && selected && !isAnswer) {
                      cardCls =
                        "border-[#B91C1C] bg-[#FEF2F2] text-[#0F172A] dark:border-[#F87171] dark:bg-[#2A1215] dark:text-[#F8FAFC]";
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() =>
                          setDiagChoices((prev) => ({ ...prev, [activeDiagItem.id]: optIdx }))
                        }
                        className={`btn-tactile flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs sm:text-sm ${cardCls}`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border-control)] bg-[var(--bg-inset)] font-mono-code text-[11px] font-bold text-[var(--ink-primary)]">
                            {OPTION_LETTERS[optIdx]}
                          </span>
                          <span className="font-medium">
                            <RichCodeProse text={option} />
                          </span>
                        </span>
                        {answered && isAnswer ? (
                          <CheckCircle2
                            className="size-4 shrink-0 text-[#047857] dark:text-[#34D399]"
                            aria-hidden="true"
                          />
                        ) : answered && selected && !isAnswer ? (
                          <XCircle
                            className="size-4 shrink-0 text-[#B91C1C] dark:text-[#FCA5A5]"
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {activeDiagChoice !== undefined ? (
                  <div
                    role="status"
                    className={`rounded-lg border p-3 text-xs leading-relaxed sm:text-[13px] ${
                      activeDiagChoice === activeDiagItem.correctIndex
                        ? "border-[#047857] bg-[#ECFDF5] text-[#0F172A] dark:border-[#34D399] dark:bg-[#0B241E] dark:text-[#F8FAFC]"
                        : "border-[#B91C1C] bg-[#FEF2F2] text-[#0F172A] dark:border-[#F87171] dark:bg-[#2A1215] dark:text-[#F8FAFC]"
                    }`}
                  >
                    <p
                      className={`mb-1 font-semibold ${
                        activeDiagChoice === activeDiagItem.correctIndex
                          ? "text-[#047857] dark:text-[#34D399]"
                          : "text-[#B91C1C] dark:text-[#FCA5A5]"
                      }`}
                    >
                      {activeDiagChoice === activeDiagItem.correctIndex
                        ? "Accurate mental model"
                        : "Misconception detected"}
                    </p>
                    <p className="text-[var(--ink-primary)]">
                      <RichCodeProse text={activeDiagItem.explanation} />
                    </p>
                    {activeDiagRemediation ? (
                      <button
                        type="button"
                        onClick={() =>
                          jumpToModule(activeDiagRemediation.id, {
                            closeDiagnostic: true,
                            scrollToPlayer: true,
                          })
                        }
                        className="btn-tactile mt-2.5 inline-flex min-h-[32px] items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)]"
                      >
                        <span>
                          Review Unit {String(activeDiagRemediation.order).padStart(2, "0")}:{" "}
                          {activeDiagRemediation.title}
                        </span>
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={activeDiagIndex === 0}
                    onClick={() => setActiveDiagIndex((i) => Math.max(0, i - 1))}
                    className="btn-tactile inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:bg-[var(--bg-inset)] disabled:text-[var(--ink-muted)]"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    Prev Probe
                  </button>
                  <button
                    type="button"
                    disabled={activeDiagIndex === MISCONCEPTION_DIAGNOSTIC_ITEMS.length - 1}
                    onClick={() =>
                      setActiveDiagIndex((i) =>
                        Math.min(MISCONCEPTION_DIAGNOSTIC_ITEMS.length - 1, i + 1)
                      )
                    }
                    className="btn-tactile inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:bg-[var(--bg-inset)] disabled:text-[var(--ink-muted)]"
                  >
                    Next Probe
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {diagStats.missedIds.length > 0 ? (
              <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                <p className="mb-2 text-xs font-semibold text-[var(--ink-primary)]">
                  Targeted Remediation Queue ({diagStats.missedIds.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {Array.from(
                    new Set(
                      diagStats.missedIds
                        .map((id) => MISCONCEPTION_DIAGNOSTIC_ITEMS.find((q) => q.id === id)?.remediationModuleId)
                        .filter((id): id is string => Boolean(id))
                    )
                  ).map((modId) => {
                    const mod = modulesById.get(modId);
                    if (!mod) return null;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() =>
                          jumpToModule(mod.id, { closeDiagnostic: true, scrollToPlayer: true })
                        }
                        className="btn-tactile inline-flex min-h-[30px] items-center gap-1.5 rounded-md border border-[#B91C1C] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] dark:border-[#F87171] dark:text-[#FCA5A5] dark:hover:bg-[#2A1215]"
                      >
                        <span>
                          Unit {String(mod.order).padStart(2, "0")}: {mod.title}
                        </span>
                        <ArrowRight className="size-3" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Category Filter Tabs */}
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Foundation curriculum categories"
            className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
          >
            {FOUNDATION_CATEGORIES.map((cat, idx) => {
              const selected = categoryFilter === cat.id;
              const stats = categoryCounts[cat.id];
              return (
                <button
                  key={cat.id}
                  ref={(el) => {
                    categoryTabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => handleCategoryChange(cat.id)}
                  onKeyDown={(e) => handleCategoryKeyDown(e, idx)}
                  className={`btn-tactile inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                    selected
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono-code text-[10.5px] tabular-nums ${
                      selected
                        ? "bg-[var(--bg-surface)] text-[var(--ink-primary)]"
                        : "bg-[var(--bg-inset)] text-[var(--ink-muted)]"
                    }`}
                  >
                    {stats.done}/{stats.total}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[var(--ink-muted)]">
            Showing <span className="font-semibold tabular-nums text-[var(--ink-primary)]">{filteredModules.length}</span>{" "}
            unit{filteredModules.length === 1 ? "" : "s"} &middot; Progress saves automatically in your browser
          </p>
        </div>

        {/* Mobile Collapsible Unit Selector (< lg) */}
        <div className="mb-4 lg:hidden">
          <button
            type="button"
            aria-expanded={mobileUnitListOpen}
            onClick={() => setMobileUnitListOpen((v) => !v)}
            className="surface-card flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
          >
            <div className="min-w-0">
              <p className="font-mono-code text-[11px] font-semibold uppercase tracking-wide text-[#1D4ED8] dark:text-[#7DD3FC]">
                Unit {String(activeModule.order).padStart(2, "0")} of 20
              </p>
              <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                {activeModule.title}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-inset)] px-2 py-1 text-xs font-medium text-[var(--ink-primary)]">
              <span>Units</span>
              {mobileUnitListOpen ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
            </span>
          </button>

          {mobileUnitListOpen ? (
            <div className="surface-card mt-2 max-h-[320px] overflow-y-auto p-2">
              <ul className="space-y-1">
                {filteredModules.map((mod) => {
                  const isActive = mod.id === activeModule.id;
                  const done = completedSet.has(mod.id);
                  return (
                    <li key={mod.id}>
                      <button
                        type="button"
                        onClick={() => jumpToModule(mod.id)}
                        className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs ${
                          isActive
                            ? "bg-[var(--accent-primary)] font-semibold text-[var(--accent-primary-ink)]"
                            : "text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="font-mono-code tabular-nums shrink-0">
                            {String(mod.order).padStart(2, "0")}
                          </span>
                          <span className="truncate">{mod.title}</span>
                        </span>
                        {done ? (
                          <CheckCircle2
                            className={`size-4 shrink-0 ${
                              isActive ? "text-[var(--accent-primary-ink)]" : "text-[#047857] dark:text-[#34D399]"
                            }`}
                            aria-label="Completed"
                          />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>

        {/* Main Workspace: Desktop Sticky Unit Rail + PRIMM Module Player */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Desktop Unit Sidebar */}
          <aside
            aria-label="Foundation units list"
            className="hidden lg:sticky lg:top-[72px] lg:block lg:w-[300px] lg:shrink-0"
          >
            <div className="surface-card max-h-[calc(100dvh-96px)] overflow-y-auto p-2.5">
              <div className="mb-2 flex items-center justify-between px-2 py-1">
                <span className="font-mono-code text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                  Syllabus Units
                </span>
                <span className="font-mono-code text-[11px] tabular-nums text-[var(--ink-muted)]">
                  {filteredModules.length} shown
                </span>
              </div>
              <ul className="space-y-1">
                {filteredModules.map((mod) => {
                  const isActive = mod.id === activeModule.id;
                  const done = completedSet.has(mod.id);
                  return (
                    <li key={mod.id}>
                      <button
                        type="button"
                        onClick={() => jumpToModule(mod.id)}
                        aria-current={isActive ? "step" : undefined}
                        className={`btn-tactile flex w-full items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          isActive
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                            : "border-transparent bg-transparent text-[var(--ink-primary)] hover:border-[var(--border-subtle)] hover:bg-[var(--bg-inset)]"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono-code text-[11px] font-bold tabular-nums ${
                                isActive
                                  ? "text-[var(--accent-primary-ink)]"
                                  : "text-[#1D4ED8] dark:text-[#7DD3FC]"
                              }`}
                            >
                              {String(mod.order).padStart(2, "0")}
                            </span>
                            <span className="truncate text-[12.5px] font-semibold leading-snug">
                              {mod.title}
                            </span>
                          </div>
                          <div
                            className={`mt-0.5 flex items-center gap-2 pl-5 text-[11px] ${
                              isActive
                                ? "text-[var(--accent-primary-ink)]"
                                : "text-[var(--ink-muted)]"
                            }`}
                          >
                            <span>{getFoundationCategoryLabel(mod.category)}</span>
                            <span>&middot;</span>
                            <span className="tabular-nums">{mod.estimatedMinutes} min</span>
                          </div>
                        </div>
                        {done ? (
                          <CheckCircle2
                            className={`mt-0.5 size-4 shrink-0 ${
                              isActive
                                ? "text-[var(--accent-primary-ink)]"
                                : "text-[#047857] dark:text-[#34D399]"
                            }`}
                            aria-label="Completed"
                          />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>

          {/* PRIMM Interactive Module Player */}
          <article
            id="module-player"
            aria-labelledby="active-module-heading"
            className="surface-card min-w-0 flex-1 scroll-mt-20 overflow-hidden"
          >
            {/* PRIMM Stage Ribbon */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-4 py-2 font-mono-code text-[11px] font-medium text-[var(--ink-secondary)] sm:px-6">
              <span className="font-bold text-[var(--ink-primary)]">PRIMM FLOW:</span>
              <span>01 Read</span>
              <span>02 Inspect</span>
              <span>03 Predict</span>
              <span>04 Trap vs Fix</span>
              <span>05 Practice</span>
            </div>

            {/* Module Masthead */}
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 max-w-3xl space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                    <span className="rounded bg-[var(--bg-inset)] px-2 py-0.5 font-mono-code font-bold tabular-nums text-[#1D4ED8] dark:text-[#7DD3FC]">
                      UNIT {String(activeModule.order).padStart(2, "0")} / 20
                    </span>
                    <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-medium text-[var(--ink-secondary)]">
                      {getFoundationCategoryLabel(activeModule.category)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium tabular-nums text-[var(--ink-muted)]">
                      <Clock className="size-3.5" aria-hidden="true" />
                      {activeModule.estimatedMinutes} min
                    </span>
                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1 rounded border border-[#047857] bg-[#ECFDF5] px-2 py-0.5 font-semibold text-[#047857] dark:border-[#34D399] dark:bg-[#0B241E] dark:text-[#34D399]">
                        <Check className="size-3" aria-hidden="true" />
                        Completed
                      </span>
                    ) : null}
                  </div>

                  <h2
                    id="active-module-heading"
                    ref={playerHeadingRef}
                    tabIndex={-1}
                    className="font-display text-xl font-bold tracking-tight text-[var(--ink-primary)] focus:outline-none sm:text-2xl"
                  >
                    {activeModule.title}
                  </h2>

                  <p className="font-reading text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
                    <RichCodeProse text={activeModule.summary} />
                  </p>

                  {activeModule.prerequisites.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                      <span className="font-medium text-[var(--ink-muted)]">Prerequisites:</span>
                      {activeModule.prerequisites.map((preId) => {
                        const preMod = modulesById.get(preId);
                        if (!preMod) return null;
                        const preDone = completedSet.has(preMod.id);
                        return (
                          <button
                            key={preId}
                            type="button"
                            onClick={() => jumpToModule(preMod.id)}
                            className="btn-tactile inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 text-[11.5px] font-medium text-[var(--ink-primary)] hover:border-[var(--border-control)]"
                          >
                            {preDone ? (
                              <Check className="size-3 text-[#047857] dark:text-[#34D399]" aria-hidden="true" />
                            ) : null}
                            <span>
                              {String(preMod.order).padStart(2, "0")}. {preMod.title}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleComplete(activeModule.id)}
                    className={`btn-tactile inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3.5 text-xs font-semibold transition-colors ${
                      isCompleted
                        ? "bg-[#047857] text-white hover:bg-[#065F46]"
                        : "border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
                    }`}
                  >
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                    <span>{isCompleted ? "Completed" : "Mark Complete"}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-6 p-4 sm:p-6">
              {/* Stage 1: Explanation Depth Switcher */}
              <section aria-labelledby="stage-read-heading" className="space-y-3">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <h3
                    id="stage-read-heading"
                    className="inline-flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]"
                  >
                    <BookOpen className="size-4 text-[#1D4ED8] dark:text-[#7DD3FC]" aria-hidden="true" />
                    <span>1. Concept Explanation</span>
                  </h3>

                  <div
                    role="tablist"
                    aria-label="Explanation depth"
                    className="inline-flex flex-wrap rounded-lg border border-[var(--border-control)] bg-[var(--bg-inset)] p-0.5"
                  >
                    {FOUNDATION_DEPTH_META.map((d, idx) => {
                      const active = depth === d.id;
                      return (
                        <button
                          key={d.id}
                          ref={(el) => {
                            depthTabRefs.current[idx] = el;
                          }}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          tabIndex={active ? 0 : -1}
                          onClick={() => setDepth(d.id)}
                          onKeyDown={(e) => handleDepthKeyDown(e, idx)}
                          className={`btn-tactile min-h-[30px] rounded-md px-3 text-xs font-semibold transition-colors ${
                            active
                              ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  role="tabpanel"
                  aria-label={`${FOUNDATION_DEPTH_META.find((d) => d.id === depth)?.label ?? "Standard"} explanation`}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4"
                >
                  <p className="font-reading text-[14.5px] leading-7 text-[var(--ink-primary)]">
                    <RichCodeProse text={activeModule.depths[depth]} />
                  </p>
                </div>

                <div className="flex items-start gap-2.5 rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-2.5 dark:border-[#92400E] dark:bg-[#231B0B]">
                  <Sparkles
                    className="mt-0.5 size-4 shrink-0 text-[#92400E] dark:text-[#FBBF24]"
                    aria-hidden="true"
                  />
                  <p className="text-xs leading-relaxed text-[#0F172A] dark:text-[#F8FAFC] sm:text-[13px]">
                    <span className="font-bold text-[#92400E] dark:text-[#FBBF24]">Key Takeaway: </span>
                    <RichCodeProse text={activeModule.keyTakeaway} />
                  </p>
                </div>
              </section>

              {/* Stage 2: Inspect Code */}
              <section aria-labelledby="stage-inspect-heading" className="space-y-3">
                <h3
                  id="stage-inspect-heading"
                  className="inline-flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]"
                >
                  <Code2 className="size-4 text-[#1D4ED8] dark:text-[#7DD3FC]" aria-hidden="true" />
                  <span>2. Inspect Code</span>
                </h3>
                <CodeBlock
                  code={activeModule.codeSnippet}
                  label={`unit_${String(activeModule.order).padStart(2, "0")}.py`}
                  copyable
                />
              </section>

              {/* Stage 3: PRIMM Predict Check */}
              <section aria-labelledby="stage-predict-heading" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3
                    id="stage-predict-heading"
                    className="inline-flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]"
                  >
                    <HelpCircle className="size-4 text-[#1D4ED8] dark:text-[#7DD3FC]" aria-hidden="true" />
                    <span>3. Predict Output Before Running</span>
                  </h3>
                  {activePredictChoice !== undefined ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPredictChoices((prev) => {
                          const next = { ...prev };
                          delete next[activeModule.id];
                          return next;
                        })
                      }
                      className="btn-tactile inline-flex min-h-[28px] items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
                    >
                      <RotateCcw className="size-3" aria-hidden="true" />
                      Try Again
                    </button>
                  ) : null}
                </div>

                <p className="text-sm font-medium text-[var(--ink-primary)]">
                  <RichCodeProse text={activeModule.predict.prompt} />
                </p>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {activeModule.predict.options.map((opt, idx) => {
                    const chosen = activePredictChoice === idx;
                    const answered = activePredictChoice !== undefined;
                    const correct = idx === activeModule.predict.correctIndex;

                    let cardCls =
                      "border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]";
                    if (answered && correct) {
                      cardCls =
                        "border-[#047857] bg-[#ECFDF5] text-[#0F172A] dark:border-[#34D399] dark:bg-[#0B241E] dark:text-[#F8FAFC]";
                    } else if (answered && chosen && !correct) {
                      cardCls =
                        "border-[#B91C1C] bg-[#FEF2F2] text-[#0F172A] dark:border-[#F87171] dark:bg-[#2A1215] dark:text-[#F8FAFC]";
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setPredictChoices((prev) => ({
                            ...prev,
                            [activeModule.id]: idx,
                          }))
                        }
                        className={`btn-tactile flex min-h-[48px] items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs sm:text-[13px] ${cardCls}`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border-control)] bg-[var(--bg-inset)] font-mono-code text-[11px] font-bold text-[var(--ink-primary)]">
                            {OPTION_LETTERS[idx]}
                          </span>
                          <span className="font-mono-code font-medium break-words">
                            <RichCodeProse text={opt} />
                          </span>
                        </span>
                        {answered && correct ? (
                          <CheckCircle2
                            className="size-4 shrink-0 text-[#047857] dark:text-[#34D399]"
                            aria-hidden="true"
                          />
                        ) : answered && chosen && !correct ? (
                          <XCircle
                            className="size-4 shrink-0 text-[#B91C1C] dark:text-[#FCA5A5]"
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {activePredictChoice !== undefined ? (
                  <div
                    role="status"
                    className={`rounded-lg border p-3.5 text-xs leading-relaxed sm:text-[13.5px] ${
                      activePredictChoice === activeModule.predict.correctIndex
                        ? "border-[#047857] bg-[#ECFDF5] text-[#0F172A] dark:border-[#34D399] dark:bg-[#0B241E] dark:text-[#F8FAFC]"
                        : "border-[#B91C1C] bg-[#FEF2F2] text-[#0F172A] dark:border-[#F87171] dark:bg-[#2A1215] dark:text-[#F8FAFC]"
                    }`}
                  >
                    <p
                      className={`mb-1 font-bold ${
                        activePredictChoice === activeModule.predict.correctIndex
                          ? "text-[#047857] dark:text-[#34D399]"
                          : "text-[#B91C1C] dark:text-[#FCA5A5]"
                      }`}
                    >
                      {activePredictChoice === activeModule.predict.correctIndex
                        ? "Correct prediction!"
                        : "Not quite — inspect the trace reasoning:"}
                    </p>
                    <p>
                      <RichCodeProse text={activeModule.predict.explanation} />
                    </p>
                  </div>
                ) : null}
              </section>

              {/* Stage 4: Common Trap vs Fix (Red / Emerald Diff) */}
              <section aria-labelledby="stage-trap-heading" className="space-y-3">
                <div className="space-y-1">
                  <h3
                    id="stage-trap-heading"
                    className="inline-flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]"
                  >
                    <AlertTriangle className="size-4 text-[#B91C1C] dark:text-[#FCA5A5]" aria-hidden="true" />
                    <span>4. Common Trap vs Clean Fix</span>
                  </h3>
                  <p className="text-xs font-medium text-[var(--ink-secondary)] sm:text-[13px]">
                    <RichCodeProse text={activeModule.trap.title} />
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="min-w-0 space-y-2.5">
                    <CodeBlock
                      code={activeModule.trap.buggyCode}
                      label="Common Trap (Buggy)"
                      tone="danger"
                    />
                    <p className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs leading-relaxed text-[#0F172A] dark:border-[#7F1D1D] dark:bg-[#2A1215] dark:text-[#F8FAFC] sm:text-[12.5px]">
                      <span className="font-bold text-[#B91C1C] dark:text-[#FCA5A5]">Why it breaks: </span>
                      <RichCodeProse text={activeModule.trap.whyWrong} />
                    </p>
                  </div>

                  <div className="min-w-0 space-y-2.5">
                    <CodeBlock
                      code={activeModule.trap.fixCode}
                      label="Clean Fix (Idiomatic)"
                      tone="success"
                    />
                    <p className="rounded-lg border border-[#6EE7B7] bg-[#ECFDF5] px-3 py-2 text-xs leading-relaxed text-[#0F172A] dark:border-[#065F46] dark:bg-[#0B241E] dark:text-[#F8FAFC] sm:text-[12.5px]">
                      <span className="font-bold text-[#047857] dark:text-[#34D399]">Why it holds: </span>
                      <RichCodeProse text={activeModule.trap.fixExplain} />
                    </p>
                  </div>
                </div>
              </section>

              {/* Stage 5: Action & Live Sandbox Bridge Footer */}
              <section
                aria-label="Unit actions and live sandbox link"
                className="flex flex-col gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono-code text-[11px] font-semibold uppercase tracking-wide text-[#1D4ED8] dark:text-[#7DD3FC]">
                    5. Bridge to Live Execution
                  </p>
                  <p className="text-sm font-semibold text-[var(--ink-primary)]">
                    Practice in WASM Tracer: {activeModule.bridgeProblemTitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleComplete(activeModule.id)}
                    className={`btn-tactile inline-flex min-h-[40px] items-center gap-1.5 rounded-md px-3.5 text-xs font-semibold transition-colors ${
                      isCompleted
                        ? "bg-[#047857] text-white hover:bg-[#065F46]"
                        : "border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                    <span>{isCompleted ? "Completed" : "Mark Complete"}</span>
                  </button>

                  <Link
                    href={`/solve/${activeModule.bridgeProblemId}`}
                    className="btn-tactile inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-4 text-xs font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)]"
                  >
                    <Terminal className="size-4" aria-hidden="true" />
                    <span>Open Live Sandbox</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </section>

              {/* Bottom Unit Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4">
                {prevModule ? (
                  <button
                    type="button"
                    onClick={() => jumpToModule(prevModule.id, { scrollToPlayer: true })}
                    className="btn-tactile inline-flex min-h-[38px] max-w-full items-center gap-2 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-left text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
                  >
                    <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      Unit {String(prevModule.order).padStart(2, "0")}: {prevModule.title}
                    </span>
                  </button>
                ) : (
                  <span className="text-xs text-[var(--ink-muted)]">Start of Pillar I</span>
                )}

                {nextModule ? (
                  <button
                    type="button"
                    onClick={() => jumpToModule(nextModule.id, { scrollToPlayer: true })}
                    className="btn-tactile inline-flex min-h-[38px] max-w-full items-center gap-2 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-left text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
                  >
                    <span className="truncate">
                      Unit {String(nextModule.order).padStart(2, "0")}: {nextModule.title}
                    </span>
                    <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                  </button>
                ) : (
                  <Link
                    href="/problems"
                    className="btn-tactile inline-flex min-h-[38px] items-center gap-2 rounded-md bg-[#047857] px-3.5 text-xs font-semibold text-white hover:bg-[#065F46]"
                  >
                    <span>Continue to Pillar II–IV Curriculum</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          </article>
        </div>
      </main>
    </div>
  );
}
