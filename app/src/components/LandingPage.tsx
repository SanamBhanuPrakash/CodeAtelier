"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Code2,
  Cpu,
  Layers,
  ShieldAlert,
  Sparkles,
  Terminal,
  TrendingUp,
} from "lucide-react";
import { CANONICAL_PATTERN_TRACKS, CURATED_CATALOG_META } from "@/lib/curated-catalog";
import { IsometricPipelineNetwork } from "./visuals/IsometricPipelineNetwork";
import { VISUAL_ENGINES } from "./visuals/EngineRegistry";
import type { BackgroundPipelineModel } from "@/lib/trace-narration";

interface DemoBeat {
  step: number;
  line: number;
  title: string;
  caption: string;
  activeStationIdx: number;
  locals: string;
  heap: string;
}

const HERO_CODE_LINES = [
  "def two_sum(nums, target):",
  "    seen = {}",
  "    for i, val in enumerate(nums):",
  "        need = target - val",
  "        if need in seen:",
  "            return [seen[need], i]",
  "        seen[val] = i",
];

const HERO_BEATS: DemoBeat[] = [
  {
    step: 0,
    line: 2,
    title: "Allocate empty Hash Locker",
    caption: "seen = {} allocates a new dictionary object on the Heap referenced from the stack frame.",
    activeStationIdx: 3,
    locals: "nums=[2, 7, 11], target=9",
    heap: "seen: {}",
  },
  {
    step: 1,
    line: 4,
    title: "Compute complement for i=0, val=2",
    caption: "need = 9 - 2 checks 7 in O(1) without scanning all remaining pairs.",
    activeStationIdx: 2,
    locals: "i=0, val=2, need=7",
    heap: "seen: {}",
  },
  {
    step: 2,
    line: 7,
    title: "Store seen[2] = 0",
    caption: "7 isn't in seen yet, so locker key 2 stores index 0 in the Hash Map.",
    activeStationIdx: 3,
    locals: "i=0, val=2, need=7",
    heap: "seen: {2: 0}",
  },
  {
    step: 3,
    line: 6,
    title: "Match at i=1, val=7 -> [0, 1]",
    caption: "need = 9 - 7 = 2 hits existing key `2` inside `seen`, returning [0, 1] immediately.",
    activeStationIdx: 4,
    locals: "i=1, val=7, need=2 -> HIT!",
    heap: "seen: {2: 0} -> return [0, 1]",
  },
];

export function LandingPage() {
  const [beatIdx, setBeatIdx] = useState(1);
  const beat = HERO_BEATS[beatIdx] ?? HERO_BEATS[0]!;

  const heroPipeline = useMemo<BackgroundPipelineModel>(
    () => ({
      activeLine: beat.line,
      activeCode: HERO_CODE_LINES[beat.line - 1] ?? "",
      summaryText: beat.caption,
      tokensPreview: [],
      stages: [
        {
          id: "lex_ast",
          stepNumber: "01",
          title: "Parse",
          status: beat.activeStationIdx === 0 ? "active" : "done",
          metric: "AST -> Bytecode",
          detailPlain: "Python parses source into AST nodes cleanly.",
          detailStory: "Parser reads line tokens into a structured blueprint.",
        },
        {
          id: "bytecode_vm",
          stepNumber: "02",
          title: "Frame Stack",
          status: beat.activeStationIdx === 1 ? "active" : "done",
          metric: beat.locals,
          detailPlain: beat.locals,
          detailStory: beat.locals,
        },
        {
          id: "stack_frame",
          stepNumber: "03",
          title: "Expr / ALU",
          status: beat.activeStationIdx === 2 ? "active" : "done",
          metric: beat.title,
          detailPlain: beat.caption,
          detailStory: beat.caption,
        },
        {
          id: "heap_ref",
          stepNumber: "04",
          title: "Heap Store",
          status: beat.activeStationIdx === 3 ? "active" : "done",
          metric: beat.heap,
          detailPlain: beat.heap,
          detailStory: beat.heap,
        },
        {
          id: "eval_gc",
          stepNumber: "05",
          title: "Return / Out",
          status: beat.activeStationIdx === 4 ? "active" : "idle",
          metric: "Output / Ret",
          detailPlain: "Result emitted back cleanly to caller.",
          detailStory: "Final answer hands off cleanly from function frame.",
        },
      ],
    }),
    [beat]
  );

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Crisp Architectural Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="2" y="2" width="20" height="20" rx="5" fill="var(--accent-brand)" />
              <path
                d="M7.5 14.5L12 10l4.5 4.5M8.5 8.5h7"
                stroke="#ffffff"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="text-base font-bold tracking-tight">CodeAtelier</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-6 text-sm text-[var(--ink-secondary)] md:flex">
            <Link href="/problems" className="hover:text-[var(--ink-primary)]">
              14 Patterns
            </Link>
            <Link href="/solve/two-sum-index-lookup" className="hover:text-[var(--ink-primary)]">
              Workbench
            </Link>
            <Link href="/solve/byop" className="hover:text-[var(--ink-primary)]">
              BYOP Debugger
            </Link>
            <Link href="/studio" className="hover:text-[var(--ink-primary)]">
              Graphics Studio
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/problems"
              className="hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] sm:inline-flex"
            >
              Browse Catalog
            </Link>
            <Link
              href="/solve/two-sum-index-lookup"
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-brand)] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95"
            >
              <span>Launch Sandbox</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
        {/* Hero Asymmetric Composition (`Persuade + Experience`: live interactive product proof above fold) */}
        <section className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <h1 className="text-balance text-4xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-5xl">
              See code execute inside memory, 3D conductors, and CAD blueprints.
            </h1>

            <p className="text-pretty text-base leading-relaxed text-[var(--ink-secondary)]">
              Most learners stall because code stays invisible text. CodeAtelier runs Python, JavaScript, TypeScript, C++, Java, and Go step-by-step inside zero-eval browser sandboxes — paired with VS Code Monaco editing, 2D/3D/Video problem explainers, Error-Lock Autopsy, and empirical Big-O proofs.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/solve/two-sum-index-lookup"
                className="inline-flex items-center gap-2 rounded-md bg-[var(--accent-brand)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
              >
                <Code2 className="size-4" />
                <span>Solve Target Pair Live</span>
                <ArrowRight className="size-4" />
              </Link>
              <Link
                href="/problems"
                className="inline-flex items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
              >
                <BookOpen className="size-4" />
                <span>Explore 14 FAANG Patterns</span>
              </Link>
              <Link
                href="/solve/byop"
                className="inline-flex items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
              >
                <ShieldAlert className="size-4 text-[var(--accent-brand)]" />
                <span>Debug Your Own Code (BYOP)</span>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-3 border-t border-[var(--border-hairline)] pt-5 text-xs">
              <div>
                <div className="font-mono text-lg font-semibold tabular-nums">6</div>
                <div className="text-[var(--ink-muted)]">Languages Supported</div>
              </div>
              <div>
                <div className="font-mono text-lg font-semibold tabular-nums">10</div>
                <div className="text-[var(--ink-muted)]">Visual Engines</div>
              </div>
              <div>
                <div className="font-mono text-lg font-semibold tabular-nums">0 eval</div>
                <div className="text-[var(--ink-muted)]">Zero-Trust Sandboxes</div>
              </div>
            </div>
          </div>

          {/* Right: Pre-baked Interactive Isometric Scrubber (0 KB Pyodide, 0 KB Three.js on initial landing load!) */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 shadow-sm lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
              <div className="font-mono text-xs font-semibold">
                LIVE TRACE PREVIEW &bull; two_sum([2, 7, 11], 9)
              </div>
              <div className="flex items-center gap-1" role="group" aria-label="Interactive hero trace steps">
                {HERO_BEATS.map((b, idx) => (
                  <button
                    key={b.step}
                    type="button"
                    onClick={() => setBeatIdx(idx)}
                    className={`rounded px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                      beatIdx === idx
                        ? "bg-[var(--accent-brand)] text-white"
                        : "border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    Step {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[#0d1017] p-3 font-mono text-[11px] text-slate-300 md:col-span-2">
                {HERO_CODE_LINES.map((src, idx) => {
                  const lineNo = idx + 1;
                  const active = lineNo === beat.line;
                  return (
                    <div
                      key={lineNo}
                      className={`flex gap-2 rounded px-1.5 py-0.5 ${
                        active ? "bg-amber-500/20 text-amber-200" : "opacity-75"
                      }`}
                    >
                      <span className="w-4 select-none text-right text-slate-500">{lineNo}</span>
                      <span className="whitespace-pre">{src}</span>
                    </div>
                  );
                })}
                <div className="mt-3 space-y-1 border-t border-slate-800 pt-2 text-[10px] text-sky-300">
                  <div>STACK: {beat.locals}</div>
                  <div className="text-emerald-300">HEAP: {beat.heap}</div>
                </div>
              </div>

              <div className="md:col-span-3">
                <IsometricPipelineNetwork pipeline={heroPipeline} compact theme="light" />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-xs">
              <span>
                <strong>{beat.title}:</strong> {beat.caption}
              </span>
              <Link
                href="/solve/two-sum-index-lookup"
                className="font-mono text-[11px] font-semibold text-[var(--accent-brand)] hover:underline"
              >
                Edit & Trace Live &rarr;
              </Link>
            </div>
          </div>
        </section>

        {/* Three Structural Pedagogy Moats */}
        <section className="mt-20 space-y-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight">
              Built to diagnose misconceptions, not hand out copy-paste answers.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-5 space-y-2.5">
              <ShieldAlert className="size-5 text-[var(--accent-brand)]" />
              <h3 className="text-base font-semibold">Error-Lock Wrong vs Right Autopsy</h3>
              <p className="text-sm text-[var(--ink-secondary)]">
                Writing JavaScript (`let c = a + 100`) or missing `:` in Python? Stage automatically locks onto an explicit Why-It&apos;s-Wrong comparison and shows working Python equivalents rather than cryptic parser tracebacks.
              </p>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-5 space-y-2.5">
              <Terminal className="size-5 text-[var(--accent-brand)]" />
              <h3 className="text-base font-semibold">Probe-and-Catch Buggy Mutants</h3>
              <p className="text-sm text-[var(--ink-secondary)]">
                Before coding, submit test inputs designed to expose real edge-case bugs (self-pairing, shrinking intervals, shallow list multiplication) in adversarial chaff implementations.
              </p>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-5 space-y-2.5">
              <TrendingUp className="size-5 text-[var(--accent-brand)]" />
              <h3 className="text-base font-semibold">True Proportional O(N) vs O(N&sup2;) Matrix</h3>
              <p className="text-sm text-[var(--ink-secondary)]">
                Watch exact nested loop work explode quadratically (`N x N` grid vs 1-row `N` strip) alongside live Pyodide operation curves measured directly on your own solution.
              </p>
            </div>
          </div>
        </section>

        {/* All 10 Visual Engines Showcase */}
        <section className="mt-20 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-1">
              <h2 className="text-2xl font-semibold tracking-tight">
                Ten completely different programmatic animation engines.
              </h2>
              <p className="text-sm text-[var(--ink-secondary)]">
                Inspect every execution trace across calibrated Three.js PBR conductors, 30&deg; Ink CAD schematics, Verlet pointer springs, GPU instanced meshes, and virtualized timelines.
              </p>
            </div>
            <Link
              href="/studio"
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2 text-xs font-semibold hover:border-[var(--border-strong)]"
            >
              <Sparkles className="size-3.5 text-[var(--accent-brand)]" />
              <span>Open Standalone Graphics Lab</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {VISUAL_ENGINES.map((eng) => (
              <Link
                key={eng.id}
                href={`/solve/two-sum-index-lookup?engine=${eng.id}`}
                className="group rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3.5 transition-colors hover:border-[var(--border-strong)]"
              >
                <div className="flex items-center justify-between font-mono text-[11px] text-[var(--ink-muted)]">
                  <span>ENGINE {eng.code}</span>
                  <span>
                    {eng.group === "3d_spatial" ? (
                      <Boxes className="size-3.5" />
                    ) : eng.group === "gpu_physics" ? (
                      <Cpu className="size-3.5" />
                    ) : (
                      <Layers className="size-3.5" />
                    )}
                  </span>
                </div>
                <div className="mt-1.5 text-sm font-semibold group-hover:text-[var(--accent-brand)]">
                  {eng.title}
                </div>
                <div className="mt-1 text-xs text-[var(--ink-secondary)]">{eng.technique}</div>
              </Link>
            ))}
          </div>
        </section>

        {/* 14-Pattern Discovery Preview */}
        <section className="mt-20 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-semibold tracking-tight">
              All 14 Canonical Interview Tracks Ready to Trace
            </h2>
            <Link
              href="/problems"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent-brand)] hover:underline"
            >
              <span>Filter all {CURATED_CATALOG_META.length} problems</span>
              <ArrowRight className="size-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {CANONICAL_PATTERN_TRACKS.map((track) => (
              <Link
                key={track.id}
                href={`/problems?pattern=${track.id}`}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3.5 hover:border-[var(--border-strong)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{track.label}</span>
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                    {track.targetComplexity}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--ink-secondary)]">
                  {track.coreMechanism}
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* Transparent Positioning */}
        <section className="mt-20 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-brand)]">
                Personal Mastery (Free Forever &amp; Offline)
              </div>
              <h3 className="text-lg font-semibold">Zero telemetry lock-in inside your browser.</h3>
              <p className="text-sm text-[var(--ink-secondary)]">
                All Python execution via Pyodide WebAssembly, IndexedDB persistence, 10 deterministic animation engines, Probe-and-Catch mutants, and Day-3 unseen review suites run cleanly inside your own browser without required sign-up or external tracking.
              </p>
            </div>
            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Optional Local AI Coaching
              </div>
              <h3 className="text-lg font-semibold">Bring your own Anthropic API key cleanly.</h3>
              <p className="text-sm text-[var(--ink-secondary)]">
                Paste custom problems on <code>/solve/byop</code> to auto-decode Story vs Plain analogies and explain-back checks via hardened XML-delimited Claude Haiku 4.5 / Sonnet 5 calls under per-day token caps.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
