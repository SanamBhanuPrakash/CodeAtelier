"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Code2, Command, LayoutGrid, Maximize2, Search, Sparkles, X } from "lucide-react";
import type { SupportedLanguage } from "@/lib/language-config";
import { SUPPORTED_LANGUAGES } from "@/lib/language-config";
import type { WorkbenchProblem } from "@/lib/schemas";
import { VISUAL_ENGINES, type VisualEngineId } from "@/components/visuals/EngineRegistry";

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
  onSelectWindowLayout: (layout: "all" | "code" | "statement" | "stage") => void;
}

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
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setQuery("");
      inputRef.current?.focus();
    }, 20);
    return () => clearTimeout(t);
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
      .filter((p) => !q || p.title.toLowerCase().includes(q) || p.patternTag.toLowerCase().includes(q))
      .slice(0, 6);
    const matchedLangs = SUPPORTED_LANGUAGES.filter(
      (l) => !q || l.label.toLowerCase().includes(q) || l.id.includes(q)
    );
    const matchedEngines = VISUAL_ENGINES.filter(
      (e) =>
        !q ||
        e.shortLabel.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q) ||
        e.technique.toLowerCase().includes(q)
    ).slice(0, 6);
    return { matchedProblems, matchedLangs, matchedEngines };
  }, [problems, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-16 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Switcher"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--line-control)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[var(--line)] px-3.5 py-2.5">
          <Search className="h-4 w-4 text-[var(--ember)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to problem, language (Python/JS/C++/Java/Go), 3D/2D engine, or window layout..."
            className="flex-1 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-2)]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded p-1 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-3 space-y-4">
          {/* Quick Window Layouts */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
              <LayoutGrid className="h-3 w-3" /> Workspace Windows
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { id: "all", label: "All 3 Panes" },
                  { id: "code", label: "Code Fullscreen" },
                  { id: "statement", label: "Problem Fullscreen" },
                  { id: "stage", label: "Stage Cinema" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectWindowLayout(item.id);
                    onClose();
                  }}
                  className="btn-tactile flex items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--ember)]"
                >
                  <Maximize2 className="h-3 w-3 text-[var(--ember)]" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Languages */}
          {filtered.matchedLangs.length > 0 ? (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                <Code2 className="h-3 w-3" /> Switch Language Runtime
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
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
                        ? "border-[var(--ember)] bg-[var(--ember-soft)] font-semibold text-[var(--ember)]"
                        : "border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--line-control)]"
                    }`}
                  >
                    <span>{lang.label}</span>
                    <span className="font-mono text-[10px] opacity-75">{lang.shortLabel}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Visual Engines */}
          {filtered.matchedEngines.length > 0 ? (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                <Sparkles className="h-3 w-3" /> Switch Visual Engine
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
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
                        ? "border-[var(--ember)] bg-[var(--ember-soft)] text-[var(--ember)] font-semibold"
                        : "border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--line-control)]"
                    }`}
                  >
                    <span>{eng.code} · {eng.shortLabel}</span>
                    <span className="ml-2 truncate text-[10px] opacity-75">{eng.technique}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Problems */}
          {filtered.matchedProblems.length > 0 ? (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                <Command className="h-3 w-3" /> Switch Problem
              </div>
              <div className="space-y-1">
                {filtered.matchedProblems.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectProblem(p.id);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-left text-xs ${
                      p.id === activeProblemId
                        ? "border-[var(--ember)] bg-[var(--ember-soft)] font-semibold text-[var(--ember)]"
                        : "border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--line-control)]"
                    }`}
                  >
                    <span className="truncate">{p.title}</span>
                    <span className="ml-2 shrink-0 rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] text-[var(--ink-2)]">
                      {p.patternTag}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
