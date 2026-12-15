"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Filter,
  Plus,
  Search,
  Sparkles,
  Terminal,
} from "lucide-react";
import {
  CANONICAL_PATTERN_TRACKS,
  CURATED_CATALOG_META,
  type CanonicalPatternId,
} from "@/lib/curated-catalog";
import { loadSavedRowsRaw } from "@/lib/local-db";
import type { WorkbenchProblem } from "@/lib/schemas";

export interface ProblemsHubClientProps {
  initialPatternFilter?: string;
}

export function ProblemsHubClient({ initialPatternFilter = "all" }: ProblemsHubClientProps) {
  const [selectedPattern, setSelectedPattern] = useState<string>(initialPatternFilter || "all");
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState<"all" | "easy" | "medium" | "hard">("all");
  const [savedProblems, setSavedProblems] = useState<WorkbenchProblem[]>([]);
  const [nowMs, setNowMs] = useState<number>(0);
  const searchRef = useRef<HTMLInputElement | null>(null);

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

  const customByopList = useMemo(
    () => savedProblems.filter((p) => p.sourceRef === "Custom BYOP" || p.id.startsWith("byop-")),
    [savedProblems]
  );

  const filteredCurated = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CURATED_CATALOG_META.filter((item) => {
      if (selectedPattern !== "all" && item.patternId !== selectedPattern) return false;
      if (difficulty !== "all" && item.difficulty !== difficulty) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.patternTag.toLowerCase().includes(q) ||
        item.oneLiner.toLowerCase().includes(q)
      );
    });
  }, [selectedPattern, difficulty, query]);

  const activeTrack = CANONICAL_PATTERN_TRACKS.find(
    (t) => t.id === (selectedPattern as CanonicalPatternId)
  );

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <ArrowLeft className="size-3.5" />
              <span>Overview</span>
            </Link>
            <h1 className="text-base font-semibold tracking-tight sm:text-lg">
              14-Pattern Training &amp; Mastery Hub
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/studio"
              className="hidden items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] sm:inline-flex"
            >
              <Sparkles className="size-3.5 text-[var(--accent-brand)]" />
              <span>Graphics Studio</span>
            </Link>
            <Link
              href="/solve/byop"
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-brand)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
            >
              <Plus className="size-3.5" />
              <span>Paste Custom Problem (BYOP)</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        {/* Due Spaced-Repetition Review Alert */}
        {dueReviews.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs">
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-amber-700 dark:text-amber-400" />
              <span>
                <strong>{dueReviews.length} problem(s) due for Day-3 unseen test check:</strong>{" "}
                verify you remember the invariant without hints.
              </span>
            </div>
            <Link
              href={`/solve/${dueReviews[0]!.id}`}
              className="rounded bg-amber-700 px-3 py-1 font-semibold text-white"
            >
              Resume Review &rarr;
            </Link>
          </div>
        ) : null}

        {/* Filter & Search Bar */}
        <div className="flex flex-col gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[260px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-[var(--ink-muted)]" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search pattern, bug trap, or algorithm title... (Ctrl+K)"
                aria-label="Search problems"
                className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] py-2 pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-brand)] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5" role="group" aria-label="Filter difficulty">
              <Filter className="size-3.5 text-[var(--ink-muted)]" />
              {(["all", "easy", "medium", "hard"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDifficulty(lvl)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                    difficulty === lvl
                      ? "bg-[var(--ink-primary)] text-[var(--bg-canvas)]"
                      : "border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-secondary)]"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* 14-Pattern Filter Pills */}
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Canonical pattern tracks">
            <button
              type="button"
              role="tab"
              aria-selected={selectedPattern === "all"}
              onClick={() => setSelectedPattern("all")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                selectedPattern === "all"
                  ? "bg-[var(--accent-brand)] text-white"
                  : "border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              All 14 Tracks ({CURATED_CATALOG_META.length})
            </button>
            {CANONICAL_PATTERN_TRACKS.map((track) => {
              const active = selectedPattern === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedPattern(track.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    active
                      ? "bg-[var(--accent-brand)] text-white"
                      : "border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {track.label}
                </button>
              );
            })}
          </div>

          {activeTrack ? (
            <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
              <strong className="text-[var(--ink-primary)]">{activeTrack.label}:</strong>{" "}
              {activeTrack.coreMechanism} &bull;{" "}
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                Best Visual: {activeTrack.visualSignature} ({activeTrack.targetComplexity})
              </span>
            </div>
          ) : null}
        </div>

        {/* Problem Grid (`Operate` clarity: zero nested card slop, clear scannable signals) */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filteredCurated.map((item) => {
            const saved = progressById.get(item.id);
            const solved = Boolean(saved?.solvedUnaided);

            return (
              <Link
                key={item.id}
                href={`/solve/${item.id}`}
                className="group flex flex-col justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 transition-colors hover:border-[var(--border-strong)]"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-0.5 font-medium text-[var(--ink-secondary)]">
                      {item.patternTag}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {solved ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="size-3.5" /> Solved
                        </span>
                      ) : null}
                      <span
                        className={`uppercase font-semibold ${
                          item.difficulty === "easy"
                            ? "text-emerald-700 dark:text-emerald-400"
                            : item.difficulty === "medium"
                              ? "text-amber-700 dark:text-amber-400"
                              : "text-rose-700 dark:text-rose-400"
                        }`}
                      >
                        {item.difficulty}
                      </span>
                    </div>
                  </div>

                  <h2 className="text-base font-semibold tracking-tight group-hover:text-[var(--accent-brand)]">
                    {item.title}
                  </h2>

                  <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {item.oneLiner}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3 font-mono text-[11px] text-[var(--ink-muted)]">
                  <span>
                    {item.timeTarget} &bull; {item.chaffCount} Chaffs
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent-brand)]">
                    <span>Open Workbench</span>
                    <ArrowRight className="size-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        {filteredCurated.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-panel)] p-8 text-center">
            <p className="text-sm text-[var(--ink-secondary)]">
              No curated problems matched your filter. Reset filters or paste your own custom Python problem in BYOP.
            </p>
            <div className="mt-3 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSelectedPattern("all");
                  setDifficulty("all");
                }}
                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-medium"
              >
                Reset Filters
              </button>
              <Link
                href="/solve/byop"
                className="rounded bg-[var(--accent-brand)] px-3 py-1.5 text-xs font-medium text-white"
              >
                Open BYOP Mode
              </Link>
            </div>
          </div>
        ) : null}

        {/* Saved Custom BYOP Problems */}
        {customByopList.length > 0 ? (
          <section className="space-y-3 border-t border-[var(--border-hairline)] pt-6">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Terminal className="size-4 text-[var(--accent-brand)]" />
              <span>Your Custom Saved Problems (IndexedDB)</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {customByopList.map((prob) => (
                <Link
                  key={prob.id}
                  href={`/solve/${prob.id}`}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 hover:border-[var(--border-strong)]"
                >
                  <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                    BYOP Custom &bull; {prob.patternTag}
                  </div>
                  <div className="mt-1 text-sm font-semibold">{prob.title}</div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
