"use client";

import React, { useMemo, useState } from "react";
import type { z } from "zod";
import type { ComplexityProbeResultSchema, WorkbenchProblem } from "@/lib/schemas";
import { deriveComplexityScalingRows } from "@/lib/trace-narration";

type ComplexityProbeResult = z.infer<typeof ComplexityProbeResultSchema>;

export interface ComplexityLatticeStageProps {
  problem: WorkbenchProblem;
  voice: "story" | "plain";
  measuredProbe: ComplexityProbeResult | null;
  probeBusy: boolean;
  onRunComplexityProbe: () => void;
}

/**
 * Engine 07: True Proportional O(N) vs O(N^2) Scaling & Growth Matrix
 * Fixes visual scaling math directly: compares a 1-row N-unit linear strip
 * against an authentic N x N quadratic work grid (never clamped flat!).
 */
export function ComplexityLatticeStage({
  problem,
  voice,
  measuredProbe,
  probeBusy,
  onRunComplexityProbe,
}: ComplexityLatticeStageProps) {
  const [nSize, setNSize] = useState<number>(16);

  const { rows } = useMemo(
    () => deriveComplexityScalingRows(nSize, measuredProbe),
    [nSize, measuredProbe]
  );

  const curRow = rows[rows.length - 1] ?? {
    n: nSize,
    o1: 1,
    oLogN: Math.max(1, Math.round(Math.log2(nSize))),
    oN: nSize,
    oNLogN: nSize * Math.max(1, Math.round(Math.log2(nSize))),
    oN2: nSize * nSize,
  };

  // Visual matrix dimension capped cleanly at 24x24 (576 GPU/SVG rects) while showing exact arithmetic labels
  const visDim = Math.min(24, Math.max(2, nSize));
  const totalLinearCells = visDim;
  const totalQuadCells = visDim * visDim;

  const normalizedCurves = [
    {
      id: "o1",
      label: "O(1) Constant",
      ops: curRow.o1,
      pct: Math.max(2, (curRow.o1 / Math.max(1, curRow.oN2)) * 100),
      color: "bg-emerald-600",
    },
    {
      id: "ologn",
      label: "O(log N) Bisection",
      ops: curRow.oLogN,
      pct: Math.max(3, (curRow.oLogN / Math.max(1, curRow.oN2)) * 100),
      color: "bg-sky-600",
    },
    {
      id: "on",
      label: "O(N) Linear Pass",
      ops: curRow.oN,
      pct: Math.max(5, (curRow.oN / Math.max(1, curRow.oN2)) * 100),
      color: "bg-amber-600",
    },
    {
      id: "on2",
      label: "O(N^2) Nested Pairs",
      ops: curRow.oN2,
      pct: 100,
      color: "bg-rose-600",
    },
  ];

  return (
    <div
      className="flex h-full flex-col gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3"
      data-engine="complexity_landscape"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
        <div>
          <h3 className="text-xs font-semibold text-[var(--ink-primary)]">
            Work Scaling: Why Data Structure Choice Matters as Input N Grows
          </h3>
          <p className="text-[11px] text-[var(--ink-secondary)]">
            {voice === "story"
              ? `With N=${nSize} items, one linear scan checks ${curRow.oN} boxes, whereas naive nested comparisons explode to ${curRow.oN2.toLocaleString()} pairs.`
              : `Exact operation count at N=${nSize}: O(N)=${curRow.oN} vs O(N^2)=${curRow.oN2.toLocaleString()} (${curRow.n}x divergence).`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs font-mono text-[var(--ink-primary)]">
            <span>N = {nSize}</span>
            <input
              type="range"
              min={4}
              max={64}
              step={4}
              value={nSize}
              onChange={(e) => setNSize(Number(e.target.value))}
              className="accent-[var(--accent-brand)]"
              aria-label="Input size N"
            />
          </label>
          {problem.mode === "function" ? (
            <button
              type="button"
              disabled={probeBusy}
              onClick={onRunComplexityProbe}
              className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] disabled:opacity-50"
            >
              {probeBusy ? "Measuring Pyodide..." : "Measure My Code"}
            </button>
          ) : null}
        </div>
      </div>

      {/* True N vs N^2 proportional cell matrices */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-2.5">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
            <span className="font-semibold text-amber-700 dark:text-amber-400">
              O(N) Linear Vector ({curRow.oN} ops)
            </span>
            <span className="text-[var(--ink-muted)]">1 pass</span>
          </div>
          <div
            className="grid gap-[2px]"
            style={{ gridTemplateColumns: `repeat(${totalLinearCells}, minmax(0, 1fr))` }}
            aria-label={`O(N) proportional cells (${curRow.oN})`}
          >
            {Array.from({ length: totalLinearCells }).map((_, idx) => (
              <div key={idx} className="h-3 rounded-[2px] bg-amber-500/85" />
            ))}
          </div>
          <p className="mt-2 text-[11px] text-[var(--ink-secondary)]">
            Doubling N doubles the width once cleanly in memory/time.
          </p>
        </div>

        <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-2.5">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
            <span className="font-semibold text-rose-700 dark:text-rose-400">
              O(N²) Nested Grid ({curRow.oN2.toLocaleString()} ops)
            </span>
            <span className="text-[var(--ink-muted)]">{curRow.n}x slower</span>
          </div>
          <div
            className="grid gap-[1px]"
            style={{ gridTemplateColumns: `repeat(${visDim}, minmax(0, 1fr))` }}
            aria-label={`O(N^2) proportional matrix (${curRow.oN2})`}
          >
            {Array.from({ length: totalQuadCells }).map((_, idx) => (
              <div key={idx} className="aspect-square rounded-[1px] bg-rose-500/85" />
            ))}
          </div>
        </div>
      </div>

      {/* Exact Normalized Comparison Bars */}
      <div className="space-y-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-2.5">
        {normalizedCurves.map((c) => (
          <div key={c.id} className="flex items-center gap-2 text-[11px]">
            <span className="w-36 shrink-0 font-mono text-[var(--ink-secondary)]">{c.label}</span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--border-hairline)]">
              <div
                className={`h-full transition-transform duration-150 ${c.color}`}
                style={{ width: `${c.pct}%` }}
              />
            </div>
            <span className="w-20 shrink-0 text-right font-mono tabular-nums text-[var(--ink-primary)]">
              {c.ops.toLocaleString()}
            </span>
          </div>
        ))}
      </div>

      {measuredProbe ? (
        <div className="rounded border border-sky-500/30 bg-sky-500/10 px-3 py-2 font-mono text-[11px] text-[var(--ink-primary)]">
          Measured Empirical Curve: {measuredProbe.detectedTimeClass} time / {measuredProbe.detectedSpaceClass} space &bull;{" "}
          {measuredProbe.points.map((pt) => `n=${pt.n}: ${pt.ops} ops`).join(" | ")}
        </div>
      ) : null}
    </div>
  );
}
