"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckSquare, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Square } from "lucide-react";
import { fitProjection, iso, pathOf, slabOf, castShadowPath } from "@/lib/iso-cad";
import type { CompiledEventsArtifact, WorkbenchProblem } from "@/lib/schemas";
import type { BackgroundPipelineModel, MemoryFlowModel } from "@/lib/trace-narration";

export interface PaperCadExplainerProps {
  problem: WorkbenchProblem;
  pipeline?: BackgroundPipelineModel | null | undefined;
  memFlow?: MemoryFlowModel | null | undefined;
  artifact?: CompiledEventsArtifact | null | undefined;
  voice?: "story" | "plain" | undefined;
  theme?: "light" | "dark" | undefined;
  compact?: boolean | undefined;
}

interface CadBeat {
  id: string;
  shortTitle: string;
  heading: string;
  body: string;
  keyIdea: string;
  activeStationIdx: number;
  trapLabel?: string | undefined;
}

interface IsoNodeSpec {
  id: string;
  label: string;
  sub: string;
  x: number;
  y: number;
  h: number;
  fillHex: string;
  shadeHex: string;
  sideHex: string;
}

const PAPER_STATIONS: IsoNodeSpec[] = [
  {
    id: "in",
    label: "Input Stream",
    sub: "args / items",
    x: -4.2,
    y: 0.4,
    h: 0.72,
    fillHex: "#F5D0A9",
    shadeHex: "#E8BC8E",
    sideHex: "#DFA873",
  },
  {
    id: "proc",
    label: "Step Engine",
    sub: "loop & ptrs",
    x: -1.4,
    y: -0.9,
    h: 0.95,
    fillHex: "#C7DDF9",
    shadeHex: "#ADC9EF",
    sideHex: "#92B4E4",
  },
  {
    id: "vault",
    label: "State Vault",
    sub: "map / stack",
    x: 1.4,
    y: -0.9,
    h: 1.05,
    fillHex: "#E4D7F5",
    shadeHex: "#D1BCEF",
    sideHex: "#BD9FE8",
  },
  {
    id: "trap",
    label: "Trap Guard",
    sub: "edge check",
    x: 1.4,
    y: 1.3,
    h: 0.85,
    fillHex: "#F8C9D4",
    shadeHex: "#EDAEC0",
    sideHex: "#E090A7",
  },
  {
    id: "out",
    label: "Verified Out",
    sub: "return O(N)",
    x: 4.1,
    y: 0.1,
    h: 0.88,
    fillHex: "#C5EAD8",
    shadeHex: "#AADBC3",
    sideHex: "#8DCBAE",
  },
];

/**
 * Paper-CAD Isometric Architectural Explainer (`designed-to-scale` aesthetic).
 * Warm stone-paper isometric diagram with Telemetry Ribbon, 3-tone pastel solid CAD blocks,
 * bottom Step Rail, "Key Idea" card, hotkey navigation, and "You'll Learn" mastery checklist.
 */
export function PaperCadExplainer({
  problem,
  pipeline,
  memFlow,
  artifact,
  voice = "plain",
  compact = false,
}: PaperCadExplainerProps) {
  const bestSol = problem.solutions.find((s) => s.level === "best") ?? problem.solutions[0];
  const bruteSol = problem.solutions.find((s) => s.level === "brute");

  const beats = useMemo<CadBeat[]>(() => {
    const trap = problem.asked?.hiddenRules[0];
    const inv = problem.asked?.hiddenRules[1]?.plainExplain ?? problem.asked?.hiddenRules[0]?.plainExplain;
    const memMetric = memFlow
      ? `${(memFlow.tracedBytes / 1024).toFixed(1)} KB · ${memFlow.heapObjects.length} heap objs`
      : bestSol?.complexity.space ?? "O(N)";

    return [
      {
        id: "read",
        shortTitle: "Read Input",
        heading: "Load inputs onto the stack belt",
        body:
          voice === "story" && problem.statement
            ? problem.statement.story.slice(0, 170)
            : problem.asked?.inputShape
              ? `Expects ${problem.asked.inputShape} and produces ${problem.asked.outputShape}.`
              : `Inspects ${problem.title} inputs before indexing or hashing.`,
        keyIdea: inv ?? `Understand exact return shape before coding (${problem.asked?.outputShape ?? "exact type"}).`,
        activeStationIdx: 0,
      },
      {
        id: "trap",
        shortTitle: "Trap Check",
        heading: trap ? trap.clause : "Beware quadratic bottlenecks",
        body: trap
          ? voice === "story"
            ? trap.storyExplain
            : trap.plainExplain
          : bruteSol
            ? `Naive brute force costs ${bruteSol.complexity.time}, choking on large constraints.`
            : "Always isolate off-by-one and aliasing traps on boundary elements.",
        keyIdea: trap
          ? `Edge Rule: ${trap.clause}`
          : "Never check the same pair twice when one pass suffices.",
        activeStationIdx: 3,
        trapLabel: trap ? trap.clause : "Watch edge bounds",
      },
      {
        id: "vault",
        shortTitle: "State Lookup",
        heading: `Apply ${problem.patternTag} in ${bestSol?.complexity.time ?? "O(N)"}`,
        body: `Instead of nested scans, commit seen items to the auxiliary ledger (${memMetric}) so each lookup resolves cleanly.`,
        keyIdea: inv ?? `${problem.patternTag} trades minimal indexed state for optimal time.`,
        activeStationIdx: 2,
      },
      {
        id: "emit",
        shortTitle: "Emit Result",
        heading: "Verify answer & unwind stack cleanly",
        body: pipeline?.summaryText
          ? pipeline.summaryText
          : `Returns verified output matching hidden tests with ${bestSol?.complexity.time ?? "O(N)"} time and ${bestSol?.complexity.space ?? "O(N)"} space.`,
        keyIdea: "Verify boundary cases: empty input, duplicates, negative values, and single items.",
        activeStationIdx: 4,
      },
    ];
  }, [problem, voice, memFlow, pipeline, bestSol, bruteSol]);

  const outcomes = useMemo(() => {
    const out: string[] = [];
    if (problem.asked?.hiddenRules) {
      out.push(...problem.asked.hiddenRules.map((r) => r.clause));
    }
    if (problem.asked?.glossaryWords?.length) {
      out.push(`Terms: ${problem.asked.glossaryWords.slice(0, 3).join(", ")}`);
    }
    if (out.length === 0) {
      out.push(
        `${problem.patternTag} invariant`,
        `Complexity (${bestSol?.complexity.time ?? "O(N)"})`,
        "Boundary & edge-case checks"
      );
    }
    return out.slice(0, 5);
  }, [problem, bestSol]);

  const [beatIdx, setBeatIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [checkedMap, setCheckedMap] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!autoPlay) return;
    const t = window.setInterval(() => {
      setBeatIdx((b) => (b + 1) % beats.length);
    }, 2200);
    return () => window.clearInterval(t);
  }, [autoPlay, beats.length]);

  const safeIdx = beatIdx % beats.length;
  const activeBeat = beats[safeIdx] ?? beats[0]!;

  const width = compact ? 520 : 620;
  const height = compact ? 205 : 270;

  const proj = useMemo(
    () =>
      fitProjection(
        [
          [-4.8, -1.8, 0],
          [5.4, 2.5, 1.8],
        ],
        width,
        height,
        { pad: compact ? 22 : 30, headroom: 18, azimuth: 46, elevation: 26 }
      ),
    [width, height, compact]
  );

  const paperGridPath = useMemo(() => {
    const lines: string[] = [];
    for (let x = -5; x <= 5; x += 1) {
      lines.push(pathOf([iso([x, -2.5, 0], proj), iso([x, 2.5, 0], proj)]));
    }
    for (let y = -2.5; y <= 2.5; y += 1) {
      lines.push(pathOf([iso([-5, y, 0], proj), iso([5, y, 0], proj)]));
    }
    return lines.join("");
  }, [proj]);

  const opsStat = artifact ? `${artifact.steps.length} steps` : bestSol?.complexity.time ?? "O(N)";
  const memStat = memFlow
    ? `${(memFlow.tracedBytes / 1024).toFixed(1)} KB`
    : bestSol?.complexity.space ?? "O(N)";
  const trapStat = artifact?.autopsy
    ? artifact.autopsy.exceptionType
    : problem.asked?.hiddenRules[0]?.clause.slice(0, 26) ?? "Invariant pass";

  return (
    <div
      data-testid="paper-cad-explainer"
      data-engine="isometric_cad"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          setAutoPlay(false);
          setBeatIdx((b) => (b - 1 + beats.length) % beats.length);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          setAutoPlay(false);
          setBeatIdx((b) => (b + 1) % beats.length);
        } else if (e.key.toLowerCase() === "r") {
          setBeatIdx(0);
          setAutoPlay(true);
        } else if (e.key === " ") {
          e.preventDefault();
          setAutoPlay((p) => !p);
        }
      }}
      className="rounded-xl border border-[#DED8C8] bg-[#FAF9F5] text-[#1F2937] overflow-hidden shadow-xs outline-none"
    >
      {/* Top Paper Telemetry Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D0] bg-[#F5F2E9] px-3 py-2">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <div className="rounded border border-[#DED8C8] bg-[#FAF9F5] px-2 py-0.5">
            <span className="block text-[9px] uppercase text-[#6B7280]">COMPLEXITY / WORK</span>
            <span className="font-bold text-[#111827]">{opsStat}</span>
          </div>
          <div className="rounded border border-[#DED8C8] bg-[#FAF9F5] px-2 py-0.5">
            <span className="block text-[9px] uppercase text-[#6B7280]">MEMORY</span>
            <span className="font-bold text-[#1D4ED8]">{memStat}</span>
          </div>
          <div className="hidden sm:block rounded border border-[#F3C6CF] bg-[#FFF1F4] px-2 py-0.5">
            <span className="block text-[9px] uppercase text-[#9D174D]">TRAP GUARD</span>
            <span className="font-bold text-[#9D174D]">{trapStat}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setBeatIdx(0);
              setAutoPlay(true);
            }}
            className="inline-flex items-center gap-1 rounded border border-[#D1CBB8] bg-white px-2 py-1 text-[11px] font-semibold text-[#1F2937] hover:bg-[#F3EFE2]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Replay</span>
          </button>
          <button
            type="button"
            onClick={() => setAutoPlay((p) => !p)}
            className="inline-flex items-center gap-1 rounded border border-[#D1CBB8] bg-white px-2 py-1 text-[11px] font-semibold text-[#1F2937] hover:bg-[#F3EFE2]"
          >
            {autoPlay ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{autoPlay ? "Pause" : "Play"}</span>
          </button>
        </div>
      </div>

      {/* Main Split: Isometric Paper Canvas + Right Key Idea & You'll Learn Panel */}
      <div className={`grid grid-cols-1 ${compact ? "" : "xl:grid-cols-12"} gap-0`}>
        <div className={compact ? "p-2" : "xl:col-span-8 p-3 border-b xl:border-b-0 xl:border-r border-[#E6E0D0]"}>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label={`Paper CAD isometric diagram for ${problem.title}`}
          >
            <path d={paperGridPath} stroke="#E8E3D5" strokeWidth={1} fill="none" />

            {/* Pipeline Wires & Animated Beads */}
            {([
              [0, 1],
              [1, 2],
              [2, 3],
              [3, 4],
            ] as const).map(([aIdx, bIdx], wi) => {
              const stA = PAPER_STATIONS[aIdx]!;
              const stB = PAPER_STATIONS[bIdx]!;
              const [x1, y1] = iso([stA.x + 0.7, stA.y + 0.7, 0.2], proj);
              const [x2, y2] = iso([stB.x + 0.7, stB.y + 0.7, 0.2], proj);
              const lit = activeBeat.activeStationIdx >= bIdx || activeBeat.activeStationIdx === aIdx;
              const edgeColor = aIdx === 2 && activeBeat.trapLabel ? "#DC2626" : lit ? "#D97706" : "#6B7280";
              return (
                <g key={wi}>
                  <path
                    d={`M ${x1} ${y1} L ${x2} ${y2}`}
                    stroke={edgeColor}
                    strokeWidth={lit ? 2.1 : 1.3}
                    strokeDasharray={lit ? "5 4" : undefined}
                  />
                  {lit ? (
                    <circle cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} r={4} fill={edgeColor} stroke="#FAF9F5" strokeWidth={1.2} />
                  ) : null}
                </g>
              );
            })}

            {/* Isometric Solid CAD Blocks */}
            {PAPER_STATIONS.map((st, idx) => {
              const plan = { x: st.x, y: st.y, w: 1.4, d: 1.4, r: 0.14 };
              const solid = slabOf(plan, 0, st.h, proj, 6, 0.04);
              const shadow = castShadowPath(plan, 0, st.h, proj);
              const isLit = idx === activeBeat.activeStationIdx;
              const [topX, topY] = iso([st.x + 0.7, st.y + 0.7, st.h], proj);

              return (
                <g
                  key={st.id}
                  onClick={() => {
                    setAutoPlay(false);
                    setBeatIdx(Math.min(beats.length - 1, idx));
                  }}
                  className="cursor-pointer"
                >
                  <path d={shadow} fill="rgba(31,41,55,0.10)" />
                  <path d={solid.fill} fill={st.sideHex} stroke="#1F2937" strokeWidth={isLit ? 2 : 1.35} strokeLinejoin="round" />
                  {solid.shades.map((d, k) => (d ? <path key={k} d={d} fill={k === 0 ? st.shadeHex : st.fillHex} /> : null))}
                  <path d={solid.top} fill={st.fillHex} stroke="#1F2937" strokeWidth={isLit ? 2 : 1.35} strokeLinejoin="round" />
                  <path d={solid.outline} fill="none" stroke="#1F2937" strokeWidth={isLit ? 2.1 : 1.4} />

                  <g transform={`translate(${topX}, ${topY - 12})`}>
                    <rect
                      x={-48}
                      y={-18}
                      width={96}
                      height={22}
                      rx={11}
                      fill={isLit ? "#111827" : "#FFFFFF"}
                      stroke="#1F2937"
                      strokeWidth={1.2}
                    />
                    <text
                      x={0}
                      y={-3}
                      textAnchor="middle"
                      fontSize={9}
                      fontWeight={700}
                      fontFamily="monospace"
                      fill={isLit ? "#FFFFFF" : "#111827"}
                    >
                      {st.label}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {/* Bottom Step Rail (`1 Read -> 2 Trap -> 3 Lookup -> 4 Result`) */}
          <div className="mt-2 rounded-lg border border-[#E6E0D0] bg-[#F5F2E9] px-2.5 py-2">
            <div className="flex items-center justify-between gap-1 overflow-x-auto">
              {beats.map((b, idx) => {
                const selected = idx === safeIdx;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      setBeatIdx(idx);
                    }}
                    className="flex items-center gap-1.5 shrink-0 text-left px-1.5 py-0.5 rounded hover:bg-white/70"
                  >
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-bold border ${
                        selected
                          ? "bg-[#15803D] border-[#14532D] text-white"
                          : idx < safeIdx
                            ? "bg-[#DCFCE7] border-[#86EFAC] text-[#166534]"
                            : "bg-white border-[#CBD5E1] text-[#4B5563]"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className={`text-[11px] font-medium ${selected ? "font-bold text-[#111827]" : "text-[#4B5563]"}`}>
                      {b.shortTitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Side Narrative + Key Idea + You'll Learn Checklist */}
        <div className={`${compact ? "p-2.5 border-t border-[#E6E0D0]" : "xl:col-span-4 p-3"} flex flex-col justify-between gap-3 bg-[#FFFFFF]`}>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#6B7280]">
              <span>STEP {safeIdx + 1} / {beats.length}</span>
              <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 font-semibold text-[#1F2937]">
                {activeBeat.shortTitle}
              </span>
            </div>

            <h3 className="text-sm font-bold text-[#111827] leading-snug">{activeBeat.heading}</h3>
            <p className="text-xs leading-relaxed text-[#374151]">{activeBeat.body}</p>

            {/* Key Idea Box */}
            <div className="rounded-lg border border-[#D8B4FE] bg-[#F5F3FF] p-2.5 text-xs">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#6D28D9]">
                KEY IDEA
              </div>
              <p className="mt-1 text-[#4C1D95] leading-relaxed">{activeBeat.keyIdea}</p>
            </div>

            {activeBeat.trapLabel ? (
              <div className="flex items-center gap-1.5 rounded border border-[#FECDD3] bg-[#FFF1F2] px-2.5 py-1.5 text-[11px] font-medium text-[#9F1239]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{activeBeat.trapLabel}</span>
              </div>
            ) : null}

            {/* Prev / Next Navigation Buttons */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setBeatIdx((b) => (b - 1 + beats.length) % beats.length);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#D1D5DB] bg-[#FAF9F5] px-2.5 py-1.5 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setBeatIdx((b) => (b + 1) % beats.length);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-[#86EFAC] bg-[#BBF7D0] px-3 py-1.5 text-xs font-bold text-[#14532D] hover:bg-[#86EFAC]"
              >
                <span>Next: {beats[(safeIdx + 1) % beats.length]?.shortTitle}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Interactive You'll Learn Checklist */}
          {!compact ? (
            <div className="border-t border-[#E5E7EB] pt-2.5 space-y-1.5" data-testid="paper-cad-outcomes">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
                YOU&apos;LL LEARN
              </div>
              <ul className="space-y-1">
                {outcomes.map((item, oi) => {
                  const checked = Boolean(checkedMap[oi]);
                  return (
                    <li key={oi}>
                      <button
                        type="button"
                        onClick={() => setCheckedMap((prev) => ({ ...prev, [oi]: !prev[oi] }))}
                        aria-pressed={checked}
                        className="flex w-full items-start gap-2 rounded px-1 py-0.5 text-left text-[11px] hover:bg-[#F9FAFB]"
                      >
                        {checked ? (
                          <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                        ) : (
                          <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
                        )}
                        <span className={checked ? "line-through text-[#6B7280]" : "text-[#374151]"}>
                          {item}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
