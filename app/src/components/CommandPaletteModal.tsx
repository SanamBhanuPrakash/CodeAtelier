"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Code2, Command, LayoutGrid, Maximize2, Search, Sparkles, X } from "lucide-react";
import type { SupportedLanguage } from "@/lib/language-config";
import { SUPPORTED_LANGUAGES } from "@/lib/language-config";
import type { WorkbenchProblem } from "@/lib/schemas";
import { VISUAL_ENGINES, type VisualEngineId } from "@/components/visuals/EngineRegistry";

export type PaletteWindowLayout =
  | "all"
  | "code-visual"
  | "problem-code"
  | "code"
  | "statement"
  | "stage";

export interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  problems: WorkbenchProblem[];
  activeProblemId: string;
  onSelectProblem: (id: string) => void;
  activeLanguage: SupportedLanguage;
  onSelectLanguage: (lang: SupportedLanguage) => void;
  activeEngine: VisualEngineId;
  onSelectEngine: (engine: VisualEngineId) => void;
  onSelectWindowLayout: (layout: PaletteWindowLayout) => void;
  dueProblemIds?: Set<string> | undefined;
}

const DIFFICULTY_BADGE_CLASSES: Record<WorkbenchProblem["difficulty"], string> = {
  easy: "border-[var(--accent-success)]/40 bg-[var(--accent-success)]/10 text-[var(--accent-success)]",
  medium: "border-[var(--accent-compare)]/40 bg-[var(--accent-compare)]/10 text-[var(--accent-compare-ink)]",
  hard: "border-[var(--accent-danger)]/40 bg-[var(--accent-danger)]/10 text-[var(--accent-danger-ink)]",
};

const WINDOW_LAYOUT_ITEMS: Array<{ id: PaletteWindowLayout; label: string; hint: string }> = [
  { id: "all", label: "All 3 Panes", hint: "3-col" },
  { id: "code-visual", label: "Code + Visual", hint: "2-col" },
  { id: "problem-code", label: "Problem + Code", hint: "2-col" },
  { id: "code", label: "Focus Code (F11)", hint: "F11" },
  { id: "statement", label: "Focus Problem", hint: "Max" },
  { id: "stage", label: "Focus Visual", hint: "Stage" },
];

export function CommandPaletteModal({
  open,
  onClose,
  problems,
  activeProblemId,
  onSelectProblem,
  activeLanguage,
  onSelectLanguage,
  activeEngine,
  onSelectEngine,
  onSelectWindowLayout,
  dueProblemIds,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      setQuery("");
      inputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedProblems = problems
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.patternTag.toLowerCase().includes(q) ||
          p.difficulty.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q)
      )
      .slice(0, 10);
    const matchedLangs = SUPPORTED_LANGUAGES.filter(
      (l) => !q || l.label.toLowerCase().includes(q) || l.id.includes(q) || l.shortLabel.toLowerCase().includes(q)
    );
    const matchedEngines = VISUAL_ENGINES.filter(
      (e) =>
        !q ||
        e.shortLabel.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q) ||
        e.technique.toLowerCase().includes(q) ||
        e.code.includes(q)
    ).slice(0, 10);
    return { matchedProblems, matchedLangs, matchedEngines };
  }, [problems, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 px-4 pt-14 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Switcher"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 44+ problems, pattern, difficulty, language, or visual engine..."
            aria-label="Search commands, problems, languages, and visual engines"
            className="flex-1 bg-transparent text-sm text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)]"
          />
          <kbd className="hidden sm:inline-block rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-code text-[10px] text-[var(--ink-muted)]">
            Esc
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[440px] space-y-4 overflow-y-auto p-3.5">
          {/* Quick Window Layouts */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Workspace Layouts</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {WINDOW_LAYOUT_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectWindowLayout(item.id);
                    onClose();
                  }}
                  className="btn-tactile flex items-center justify-between gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Maximize2 className="h-3 w-3 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono-code text-[10px] text-[var(--ink-muted)]">{item.hint}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Problems */}
          {filtered.matchedProblems.length > 0 ? (
            <div>
              <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Command className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Problems ({filtered.matchedProblems.length})</span>
                </span>
                <span className="font-normal normal-case">Click to load into studio</span>
              </div>
              <div className="space-y-1">
                {filtered.matchedProblems.map((p) => {
                  const isActive = p.id === activeProblemId;
                  const isDue = dueProblemIds?.has(p.id) ?? false;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelectProblem(p.id);
                        onClose();
                      }}
                      className={`btn-tactile flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs ${
                        isActive
                          ? "border-[var(--accent-primary)] bg-[var(--ember-soft)] font-semibold text-[var(--accent-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--border-control)]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {isDue ? (
                          <span className="shrink-0 rounded border border-[var(--accent-compare)]/50 bg-[var(--accent-compare)]/15 px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-[var(--accent-compare-ink)]">
                            Due
                          </span>
                        ) : null}
                        <span className="truncate">{p.title}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold capitalize ${
                            DIFFICULTY_BADGE_CLASSES[p.difficulty]
                          }`}
                        >
                          {p.difficulty}
                        </span>
                        <span className="hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[10px] text-[var(--ink-secondary)] sm:inline-block">
                          {p.patternTag}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Languages */}
          {filtered.matchedLangs.length > 0 ? (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Language Runtime</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {filtered.matchedLangs.map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => {
                      onSelectLanguage(lang.id);
                      onClose();
                    }}
                    className={`btn-tactile flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                      activeLanguage === lang.id
                        ? "border-[var(--accent-primary)] bg-[var(--ember-soft)] font-semibold text-[var(--accent-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--border-control)]"
                    }`}
                  >
                    <span>{lang.label}</span>
                    <span className="font-mono-code text-[10px] text-[var(--ink-muted)]">{lang.shortLabel}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Visual Engines */}
          {filtered.matchedEngines.length > 0 ? (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Visual Stage Engine</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {filtered.matchedEngines.map((eng) => (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => {
                      onSelectEngine(eng.id);
                      onClose();
                    }}
                    className={`btn-tactile flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                      activeEngine === eng.id
                        ? "border-[var(--accent-primary)] bg-[var(--ember-soft)] font-semibold text-[var(--accent-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--border-control)]"
                    }`}
                  >
                    <span className="truncate">
                      {eng.code} · {eng.shortLabel}
                    </span>
                    <span className="ml-2 max-w-[140px] truncate text-[10px] text-[var(--ink-muted)]">
                      {eng.technique}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {filtered.matchedProblems.length === 0 &&
          filtered.matchedLangs.length === 0 &&
          filtered.matchedEngines.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--border-control)] p-6 text-center text-xs text-[var(--ink-muted)]">
              No matching problem, language, or visual engine for &ldquo;{query}&rdquo;.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
