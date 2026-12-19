"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Pause, Play, RotateCcw } from "lucide-react";
import type { z } from "zod";
import type { ComplexityProbeResultSchema, WorkbenchProblem } from "@/lib/schemas";
import type { ExplanationDepth } from "@/lib/explanation-engine";
import { PlaybackClock } from "@/lib/playback-clock";
import { deriveComplexityScalingRows } from "@/lib/trace-narration";
import { RichCodeProse } from "@/components/ui/RichCodeProse";

type ComplexityProbeResult = z.infer<typeof ComplexityProbeResultSchema>;

export interface ComplexityLatticeStageProps {
  problem: WorkbenchProblem;
  voice: "story" | "plain";
  measuredProbe: ComplexityProbeResult | null;
  probeBusy: boolean;
  onRunComplexityProbe: () => void;
  depth?: ExplanationDepth | undefined;
}

interface RaceTier {
  id: string;
  level: "brute" | "better" | "best";
  badge: string;
  timeClass: string;
  spaceClass: string;
  ops: number;
  cappedExponential: boolean;
  description: string;
  barColorVar: string;
  inkColorVar: string;
}

function estimateOpsForTimeClass(timeClass: string, n: number): { ops: number; cappedExponential: boolean } {
  const safeN = Math.max(1, n);
  const low = timeClass.toLowerCase().replace(/\s+/g, "");

  if (low.includes("n!") || low.includes("factorial")) {
    let prod = 1;
    for (let i = 2; i <= Math.min(9, safeN); i += 1) prod *= i;
    return { ops: prod, cappedExponential: safeN > 9 };
  }
  if (low.includes("2^n") || low.includes("^(t/m)")) {
    const exp = Math.min(12, safeN);
    return { ops: Math.min(1_000_000, safeN * Math.pow(2, exp)), cappedExponential: safeN > 12 };
  }
  if (low.includes("n^3")) {
    return { ops: safeN * safeN * safeN, cappedExponential: false };
  }
  if (
    low.includes("n^2") ||
    low.includes("r*c") ||
    low.includes("m*n") ||
    low.includes("amount*|coins|") ||
    low.includes("w*n*l") ||
    low.includes("n*l") ||
    low.includes("n*k") ||
    low.includes("n*|dict|")
  ) {
    return { ops: safeN * safeN, cappedExponential: false };
  }
  if (low.includes("nlogn") || low.includes("nlogk") || low.includes("nlogm")) {
    return { ops: Math.max(1, Math.round(safeN * Math.max(1, Math.log2(Math.max(2, safeN))))), cappedExponential: false };
  }
  if (low.includes("logn") || low.includes("logmin") || low.includes("log(")) {
    return { ops: Math.max(1, Math.round(Math.log2(Math.max(2, safeN)))), cappedExponential: false };
  }
  if (low.includes("o(1)")) {
    return { ops: 1, cappedExponential: false };
  }
  return { ops: safeN, cappedExponential: false };
}

function buildRaceTiers(problem: WorkbenchProblem, voice: "story" | "plain", n: number): RaceTier[] {
  const rank = { brute: 0, better: 1, best: 2 } as const;
  const sorted = [...problem.solutions].sort((a, b) => rank[a.level] - rank[b.level]);

  if (sorted.length >= 2) {
    return sorted.map((sol) => {
      const est = estimateOpsForTimeClass(sol.complexity.time, n);
      return {
        id: `tier-${sol.level}`,
        level: sol.level,
        badge: sol.level === "best" ? "OPTIMAL" : sol.level === "better" ? "BETTER" : "BRUTE",
        timeClass: sol.complexity.time,
        spaceClass: sol.complexity.space,
        ops: est.ops,
        cappedExponential: est.cappedExponential,
        description: voice === "story" ? sol.complexity.story : sol.complexity.plain,
        barColorVar:
          sol.level === "best"
            ? "var(--accent-success-ink)"
            : sol.level === "better"
              ? "var(--accent-compare-ink)"
              : "var(--accent-danger-ink)",
        inkColorVar:
          sol.level === "best"
            ? "var(--accent-success-ink)"
            : sol.level === "better"
              ? "var(--accent-compare-ink)"
              : "var(--accent-danger-ink)",
      };
    });
  }

  const targetTime = sorted[0]?.complexity.time ?? problem.timeTarget ?? "O(N)";
  const targetSpace = sorted[0]?.complexity.space ?? problem.spaceTarget ?? "O(1)";
  const targetEst = estimateOpsForTimeClass(targetTime, n);
  const bruteEst = estimateOpsForTimeClass("O(N^2)", n);
  const betterEst = estimateOpsForTimeClass("O(N log N)", n);

  const fallback: RaceTier[] = [
    {
      id: "tier-brute-synth",
      level: "brute",
      badge: "BRUTE",
      timeClass: "O(N^2)",
      spaceClass: "O(1)",
      ops: bruteEst.ops,
      cappedExponential: bruteEst.cappedExponential,
      description: "Nested pair scan checking every combination repeatedly.",
      barColorVar: "var(--accent-danger-ink)",
      inkColorVar: "var(--accent-danger-ink)",
    },
  ];
  if (betterEst.ops > targetEst.ops && betterEst.ops < bruteEst.ops) {
    fallback.push({
      id: "tier-better-synth",
      level: "better",
      badge: "BETTER",
      timeClass: "O(N log N)",
      spaceClass: "O(N)",
      ops: betterEst.ops,
      cappedExponential: betterEst.cappedExponential,
      description: "Sorting-assisted pass before a linear sweep.",
      barColorVar: "var(--accent-compare-ink)",
      inkColorVar: "var(--accent-compare-ink)",
    });
  }
  fallback.push({
    id: "tier-best-synth",
    level: "best",
    badge: "OPTIMAL",
    timeClass: targetTime,
    spaceClass: targetSpace,
    ops: targetEst.ops,
    cappedExponential: targetEst.cappedExponential,
    description: sorted[0]
      ? voice === "story"
        ? sorted[0].complexity.story
        : sorted[0].complexity.plain
      : problem.oneLiner ?? "Target asymptotic complexity class.",
    barColorVar: "var(--accent-success-ink)",
    inkColorVar: "var(--accent-success-ink)",
  });
  return fallback;
}

/**
 * Engine 12: Brute vs Better vs Optimal Head-to-Head Tier Race + Proportional O(N) vs O(N^2) Scaling Matrix.
 */
export function ComplexityLatticeStage({
  problem,
  voice,
  measuredProbe,
  probeBusy,
  onRunComplexityProbe,
  depth = "standard",
}: ComplexityLatticeStageProps) {
  const [nSize, setNSize] = useState<number>(16);
  const [racePlaying, setRacePlaying] = useState(false);
  const [raceProgress, setRaceProgress] = useState(0);
  const [reducedInstant, setReducedInstant] = useState(false);
  const clockRef = useRef<PlaybackClock | null>(null);

  useEffect(() => {
    const clock = new PlaybackClock({ durationSec: 3.6, loop: false });
    clockRef.current = clock;
    let firstEmit = true;
    const unsub = clock.subscribe((st) => {
      if (firstEmit) {
        firstEmit = false;
        return;
      }
      setRaceProgress(st.progress);
      if (!st.playing && st.progress >= 1) {
        setRacePlaying(false);
      }
    });
    return () => {
      unsub();
      clock.dispose();
      clockRef.current = null;
    };
  }, []);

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

  const raceTiers = useMemo(() => buildRaceTiers(problem, voice, nSize), [problem, voice, nSize]);
  const maxRaceOps = Math.max(1, ...raceTiers.map((t) => t.ops));
  const executedBudget = raceProgress * maxRaceOps;

  const visDim = Math.min(24, Math.max(2, nSize));
  const totalLinearCells = visDim;
  const totalQuadCells = visDim * visDim;

  const normalizedCurves = [
    {
      id: "o1",
      label: "O(1) Constant",
      ops: curRow.o1,
      pct: Math.max(2, (curRow.o1 / Math.max(1, curRow.oN2)) * 100),
      colorVar: "var(--accent-success-ink)",
    },
    {
      id: "ologn",
      label: "O(log N) Bisection",
      ops: curRow.oLogN,
      pct: Math.max(3, (curRow.oLogN / Math.max(1, curRow.oN2)) * 100),
      colorVar: "var(--accent-primary)",
    },
    {
      id: "on",
      label: "O(N) Linear Pass",
      ops: curRow.oN,
      pct: Math.max(5, (curRow.oN / Math.max(1, curRow.oN2)) * 100),
      colorVar: "var(--accent-compare-ink)",
    },
    {
      id: "on2",
      label: "O(N^2) Nested Pairs",
      ops: curRow.oN2,
      pct: 100,
      colorVar: "var(--accent-danger-ink)",
    },
  ];

  const handleToggleRace = () => {
    const clock = clockRef.current;
    if (!clock) return;
    if (clock.isReducedMotion()) {
      clock.pause();
      clock.setProgress(1);
      setRacePlaying(false);
      setRaceProgress(1);
      setReducedInstant(true);
      return;
    }
    setReducedInstant(false);
    if (racePlaying) {
      clock.pause();
      setRacePlaying(false);
    } else {
      if (raceProgress >= 1) {
        clock.setProgress(0);
      }
      clock.play();
      setRacePlaying(true);
    }
  };

  const handleResetRace = () => {
    clockRef.current?.pause();
    clockRef.current?.setProgress(0);
    setRacePlaying(false);
    setRaceProgress(0);
    setReducedInstant(false);
  };

  return (
    <div
      className="flex h-full min-w-0 flex-col gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
      data-engine="complexity_probe"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-semibold text-[var(--ink-primary)]">
            Work Scaling: Why Data Structure Choice Matters as Input N Grows
          </h3>
          <p className="text-[11px] text-[var(--ink-secondary)]">
            {depth === "beginner"
              ? `With N=${nSize} items, one pass checks ${curRow.oN} slots while nested pairs check ${curRow.oN2.toLocaleString()}.`
              : depth === "deep"
                ? `Asymptotic ratio at N=${nSize}: O(N^2) / O(N) = ${curRow.n}x operations; quadratic growth dominates constant factors rapidly.`
                : voice === "story"
                  ? `With N=${nSize} items, one linear scan checks ${curRow.oN} boxes, whereas naive nested comparisons explode to ${curRow.oN2.toLocaleString()} pairs.`
                  : `Exact operation count at N=${nSize}: O(N)=${curRow.oN} vs O(N^2)=${curRow.oN2.toLocaleString()} (${curRow.n}x divergence).`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 font-mono-code text-xs text-[var(--ink-primary)]">
            <span className="tabular-nums">N = {nSize}</span>
            <input
              type="range"
              min={4}
              max={64}
              step={4}
              value={nSize}
              onChange={(e) => {
                setNSize(Number(e.target.value));
                handleResetRace();
              }}
              className="accent-[var(--accent-primary)]"
              aria-label="Input size N"
            />
          </label>
          {problem.mode === "function" ? (
            <button
              type="button"
              disabled={probeBusy}
              onClick={onRunComplexityProbe}
              className="min-h-[28px] rounded border border-[var(--border-control)] bg-[var(--bg-inset)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)] disabled:opacity-50"
            >
              {probeBusy ? "Measuring Pyodide..." : "Measure My Code"}
            </button>
          ) : null}
        </div>
      </div>

      {/* Brute vs Better vs Optimal Head-to-Head Tier Race */}
      <section
        aria-label="Brute vs Better vs Optimal Tier Race"
        className="space-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono-code text-[11px] font-bold text-[var(--ink-primary)]">
              Head-to-Head Tier Race (Simulated at N = {nSize})
            </div>
            <p className="text-[11px] text-[var(--ink-secondary)]">
              All tiers advance at equal step rate; watch the optimal tier finish orders of magnitude ahead.
              {reducedInstant ? " (Reduced motion: instant finish.)" : ""}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleRace}
              aria-pressed={racePlaying}
              className="inline-flex min-h-[28px] items-center gap-1 rounded bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary-ink)] hover:opacity-95"
            >
              {racePlaying ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}
              <span>{racePlaying ? "Pause Race" : raceProgress >= 1 ? "Replay Race" : "Play Race"}</span>
            </button>
            <button
              type="button"
              onClick={handleResetRace}
              className="inline-flex min-h-[28px] items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {raceTiers.map((tier) => {
            const completedOps = Math.min(tier.ops, Math.round(executedBudget));
            const pct = tier.ops > 0 ? Math.min(100, (executedBudget / tier.ops) * 100) : 100;
            const finished = executedBudget >= tier.ops && raceProgress > 0;
            return (
              <div
                key={tier.id}
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded border px-1.5 py-0 font-mono-code text-[10px] font-bold"
                      style={{ color: tier.inkColorVar, borderColor: tier.inkColorVar }}
                    >
                      {tier.badge}
                    </span>
                    <span className="font-mono-code font-semibold text-[var(--ink-primary)]">
                      {tier.timeClass}
                    </span>
                    <span className="font-mono-code text-[var(--ink-muted)]">
                      space {tier.spaceClass}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 font-mono-code tabular-nums text-[var(--ink-primary)]">
                    {finished ? (
                      <span
                        className="inline-flex items-center gap-1 text-[10px] font-bold"
                        style={{ color: "var(--accent-success-ink)" }}
                      >
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        <span>DONE</span>
                      </span>
                    ) : null}
                    <span>
                      {completedOps.toLocaleString()} / {tier.ops.toLocaleString()} ops
                      {tier.cappedExponential ? " (capped preview)" : ""}
                    </span>
                  </div>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(raceProgress > 0 ? 3 : 0, pct)}%`,
                      backgroundColor: tier.barColorVar,
                    }}
                  />
                </div>
                {depth !== "beginner" ? (
                  <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                    <RichCodeProse text={tier.description} />
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* True N vs N^2 proportional cell matrices */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
          <div className="mb-1.5 flex items-center justify-between font-mono-code text-[11px]">
            <span className="font-semibold text-[var(--accent-compare-ink)]">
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
              <div
                key={idx}
                className="h-3 rounded-[2px]"
                style={{ backgroundColor: "var(--accent-compare-ink)" }}
              />
            ))}
          </div>
          <p className="mt-2 text-[11px] text-[var(--ink-secondary)]">
            Doubling N doubles the width once cleanly in memory/time.
          </p>
        </div>

        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
          <div className="mb-1.5 flex items-center justify-between font-mono-code text-[11px]">
            <span className="font-semibold text-[var(--accent-danger-ink)]">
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
              <div
                key={idx}
                className="aspect-square rounded-[1px]"
                style={{ backgroundColor: "var(--accent-danger-ink)" }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Exact Normalized Comparison Bars */}
      <div className="space-y-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
        {normalizedCurves.map((c) => (
          <div key={c.id} className="flex items-center gap-2 text-[11px]">
            <span className="w-36 shrink-0 font-mono-code text-[var(--ink-secondary)]">{c.label}</span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--border-subtle)]">
              <div
                className="h-full transition-all duration-150"
                style={{ width: `${c.pct}%`, backgroundColor: c.colorVar }}
              />
            </div>
            <span className="w-20 shrink-0 text-right font-mono-code tabular-nums text-[var(--ink-primary)]">
              {c.ops.toLocaleString()}
            </span>
          </div>
        ))}
      </div>

      {measuredProbe ? (
        <div className="space-y-2">
          <div className="rounded border border-[var(--accent-primary)] bg-[var(--bg-inset)] px-3 py-2 font-mono-code text-[11px] text-[var(--ink-primary)]">
            Measured Empirical Curve: {measuredProbe.detectedTimeClass} time / {measuredProbe.detectedSpaceClass} space &bull;{" "}
            {measuredProbe.points.map((pt) => `n=${pt.n}: ${pt.ops} ops`).join(" | ")}
            {measuredProbe.note ? (
              <div className="mt-1 font-sans text-[11px] text-[var(--ink-secondary)]">
                <RichCodeProse text={measuredProbe.note} />
              </div>
            ) : null}
          </div>

          {measuredProbe.truncated ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-[var(--accent-compare-ink)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--accent-compare-ink)]"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1 text-[var(--ink-primary)]">
                <span className="font-mono-code font-bold text-[var(--accent-compare-ink)]">
                  Probe Truncated (Honest Estimate):
                </span>{" "}
                Your code hit the sandbox step or time cap during measurement, so actual asymptotic complexity may exceed{" "}
                <span className="font-mono-code font-semibold">{measuredProbe.detectedTimeClass}</span>.
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
