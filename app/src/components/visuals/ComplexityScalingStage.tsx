"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, Cpu, Gauge, Pause, Play, TrendingUp } from "lucide-react";
import type { ComplexityProbeResult, WorkbenchProblem } from "@/lib/schemas";
import { deriveComplexityScalingRows } from "@/lib/trace-narration";

export interface ComplexityScalingStageProps {
  problem: WorkbenchProblem;
  voice: "story" | "plain";
  measuredProbe: ComplexityProbeResult | null;
  probeBusy: boolean;
  onRunComplexityProbe: () => void;
}

export function ComplexityScalingStage({
  problem,
  voice,
  measuredProbe,
  probeBusy,
  onRunComplexityProbe,
}: ComplexityScalingStageProps) {
  const [nSize, setNSize] = useState<number>(16);
  const [playingGrowth, setPlayingGrowth] = useState(false);

  // Auto-animate N doubling (4 -> 8 -> 16 -> 32 -> 64) when user presses Play Growth
  useEffect(() => {
    if (!playingGrowth) return;
    const sequence = [4, 8, 16, 32, 64, 96];
    const timer = window.setTimeout(() => {
      const idx = sequence.findIndex((v) => v > nSize);
      if (idx === -1) {
        setPlayingGrowth(false);
        setNSize(4);
      } else {
        setNSize(sequence[idx]!);
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [playingGrowth, nSize]);

  const { rows, proportionalNote } = useMemo(
    () => deriveComplexityScalingRows(nSize, measuredProbe),
    [nSize, measuredProbe]
  );

  const curRow = rows[rows.length - 1] ?? { n: nSize, o1: 1, oLogN: 4, oN: nSize, oNLogN: nSize * 4, oN2: nSize * nSize };
  const maxBarRef = Math.max(1, curRow.oN2);

  // True monotonic proportional counts so O(N^2) visually dominates O(N) at every N
  const linearVisualCount = Math.max(2, Math.min(24, Math.round((curRow.oN / 64) * 24)));
  const quadVisualCount = Math.max(linearVisualCount * 2, Math.min(64, curRow.oN2));

  return (
    <div data-testid="scaling-view" className="space-y-3">
      {/* Interactive Input-Size N Scrubber & Real Pyodide Growth Probe */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[var(--ember)]" />
            <span className="font-bold text-[var(--ink)]">
              Work &amp; Memory Growth vs Input Size <code className="font-mono-code">N = {nSize}</code>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!playingGrowth && nSize >= 96) setNSize(4);
                setPlayingGrowth((p) => !p);
              }}
              className="btn-tactile inline-flex items-center gap-1 rounded-full border border-[var(--line-control)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)]"
            >
              {playingGrowth ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              <span>{playingGrowth ? "Pause Growth" : "Animate N Doubling"}</span>
            </button>

            <button
              type="button"
              disabled={probeBusy || !problem.entryFunction}
              onClick={onRunComplexityProbe}
              data-testid="run-scaling-probe-btn"
              className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-[var(--ember-btn)] px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
            >
              <Gauge className="h-3.5 w-3.5" />
              <span>{probeBusy ? "Measuring N..." : "Benchmark Real Code (N=4..32)"}</span>
            </button>
          </div>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between font-mono-code text-[11px] text-[var(--ink-2)]">
            <span>Input items (N = 4)</span>
            <span className="font-bold text-[var(--ink)]">Current N = {nSize} items</span>
            <span>N = 128 items</span>
          </div>
          <input
            type="range"
            aria-label="Simulate input size N"
            min={4}
            max={128}
            step={4}
            value={nSize}
            onChange={(e) => {
              setPlayingGrowth(false);
              setNSize(Number(e.target.value));
            }}
            className="w-full accent-[var(--ember)] cursor-pointer"
          />
        </label>
      </div>

      {/* Measured Live Pyodide Result Banner */}
      {measuredProbe && measuredProbe.points.length > 0 ? (
        <div className="rounded-xl border border-[var(--viz-done)] bg-[var(--surface)] p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[var(--viz-done)] inline-flex items-center gap-1.5">
              <Activity className="h-4 w-4" />
              Live Measured Python Scaling: Time {measuredProbe.detectedTimeClass} · Space {measuredProbe.detectedSpaceClass}
            </span>
            <span className="font-mono-code text-[11px] text-[var(--ink-2)]">{measuredProbe.note}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-code">
            {measuredProbe.points.map((pt, idx) => {
              const first = measuredProbe.points[0]!;
              const opMult = (pt.ops / Math.max(1, first.ops)).toFixed(1);
              return (
                <div key={pt.n} className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-2">
                  <div className="font-bold text-[var(--viz-ptr-a)]">N = {pt.n}</div>
                  <div className="text-[11px] text-[var(--ink)]">{pt.ops.toLocaleString()} ops ({idx === 0 ? "1.0×" : `${opMult}×`})</div>
                  <div className="text-[10px] text-[var(--ink-2)]">{(pt.peakBytes / 1024).toFixed(1)} KB heap</div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Direct Proportional vs Quadratic Visual Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[var(--ink)] inline-flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-[var(--viz-ptr-a)]" />
              <span>Work Scaling Curves at N = {nSize}</span>
            </h3>
            <span className="font-mono-code text-[11px] text-[var(--ink-2)]">Steps Executed</span>
          </div>

          {(
            [
              { label: "O(1) Constant", val: curRow.o1, color: "bg-[#10B981]", desc: "Fixed work regardless of N" },
              { label: "O(log N) Binary", val: curRow.oLogN, color: "bg-[#3B82F6]", desc: "Halves remaining work each step" },
              { label: "O(N) Linear (Proportional)", val: curRow.oN, color: "bg-[#F59E0B]", desc: "Doubling N doubles work (2×)" },
              { label: "O(N²) Quadratic", val: curRow.oN2, color: "bg-[#EF4444]", desc: "Doubling N quadruples work (4×)" },
            ] as const
          ).map((bar) => {
            const pct = Math.max(2, Math.round((bar.val / maxBarRef) * 100));
            return (
              <div key={bar.label} className="space-y-1">
                <div className="flex justify-between font-mono-code text-[11px]">
                  <span className="font-semibold text-[var(--ink)]">{bar.label}</span>
                  <span className="font-bold text-[var(--ink)]">{bar.val.toLocaleString()} ops</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-300 ${bar.color}`} style={{ width: `${pct}%` }} />
                </div>
                <div className="text-[10px] text-[var(--ink-2)]">{bar.desc}</div>
              </div>
            );
          })}
        </div>

        {/* Memory & Op Allocation Proportional Grid */}
        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[var(--ink)]">Proportional Growth Intuition</h3>
            <span className="font-mono-code text-[11px] text-[var(--viz-done)]">1 slot = proportional unit</span>
          </div>

          <div className="space-y-2">
            <div>
              <div className="flex justify-between text-[11px] font-mono-code mb-1">
                <span className="text-[#D97706] font-bold">Linear O(N) Work / Memory ({nSize} units)</span>
                <span>2× N ⇒ 2× blocks</span>
              </div>
              <div className="flex flex-wrap gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-2 min-h-[42px]">
                {Array.from({ length: linearVisualCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className="h-2.5 w-2.5 rounded-xs bg-[#F59E0B] inline-block transition-transform"
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-mono-code mb-1">
                <span className="text-[#EF4444] font-bold">Quadratic O(N²) Pairs ({(nSize * nSize).toLocaleString()} units)</span>
                <span>2× N ⇒ 4× blocks</span>
              </div>
              <div className="flex flex-wrap gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-2 min-h-[42px]">
                {Array.from({ length: quadVisualCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className="h-2.5 w-2.5 rounded-xs bg-[#EF4444] inline-block"
                  />
                ))}
              </div>
            </div>

            {problem.solutions.length > 0 ? (
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5 space-y-1 text-[11px]">
                <div className="font-bold uppercase tracking-wider text-[var(--viz-ptr-a)]">
                  This Problem’s Tradeoff
                </div>
                {problem.solutions.map((sol) => (
                  <div key={sol.level} className="text-[var(--ink)]">
                    <strong className="uppercase font-mono-code">{sol.level}:</strong>{" "}
                    <span className="font-mono-code text-[var(--ember)]">{sol.complexity.time}</span> time ·{" "}
                    <span className="font-mono-code text-[var(--viz-done)]">{sol.complexity.space}</span> space —{" "}
                    <span className="text-[var(--ink-2)]">
                      {voice === "story" ? sol.complexity.story : sol.complexity.plain}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--ink-2)]">{proportionalNote}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
