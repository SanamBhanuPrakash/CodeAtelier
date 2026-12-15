"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Filter, GitCommitHorizontal } from "lucide-react";
import type { CompiledEventsArtifact } from "@/lib/schemas";
import { deriveSequenceTimeline } from "@/lib/trace-narration";

export interface SequenceDiagramViewProps {
  artifact: CompiledEventsArtifact | null;
  currentStepIndex: number;
  onSeekStep: (stepIndex: number) => void;
  onHoverStepLine?: ((line: number | undefined) => void) | undefined;
}

type LaneId = "code" | "alu" | "memory" | "output";
type SequenceFilter = "all" | "mutations" | "returns" | "io_fault";

const LANES: Array<{ id: LaneId; label: string; colorHex: string; sub: string }> = [
  { id: "code", label: "Script / Code", colorHex: "#6B93F5", sub: "Lines & Calls" },
  { id: "alu", label: "ALU / Branch", colorHex: "#F59E0B", sub: "Eval & Conditions" },
  { id: "memory", label: "Memory / Heap", colorHex: "#34D399", sub: "Lists & Dicts" },
  { id: "output", label: "Output / Guard", colorHex: "#F472B6", sub: "Stdout & Faults" },
];

const LANE_INDEX: Record<LaneId, number> = { code: 0, alu: 1, memory: 2, output: 3 };

export function SequenceDiagramView({
  artifact,
  currentStepIndex,
  onSeekStep,
}: SequenceDiagramViewProps) {
  const [filter, setFilter] = useState<SequenceFilter>("all");
  const [chunkLimit, setChunkLimit] = useState(120);

  const allRows = useMemo(() => deriveSequenceTimeline(artifact), [artifact]);

  const filteredRows = useMemo(() => {
    if (filter === "all") return allRows;
    if (filter === "mutations") {
      return allRows.filter((r) => r.badge.includes("WRITE") || r.fromLane === "memory" || r.toLane === "memory");
    }
    if (filter === "returns") {
      return allRows.filter((r) => r.isReturn || r.event === "call");
    }
    return allRows.filter((r) => r.isError || r.toLane === "output");
  }, [allRows, filter]);

  // Keep DOM crisp even on 5,000-step loops by windowing/chunking around current step
  const visibleRows = useMemo(() => {
    if (filteredRows.length <= chunkLimit) return filteredRows;
    const activePos = filteredRows.findIndex((r) => r.stepIndex >= currentStepIndex);
    const center = activePos >= 0 ? activePos : 0;
    const half = Math.floor(chunkLimit / 2);
    const start = Math.max(0, center - half);
    const end = Math.min(filteredRows.length, start + chunkLimit);
    return filteredRows.slice(start, end);
  }, [filteredRows, chunkLimit, currentStepIndex]);

  if (!artifact) {
    return (
      <div
        data-testid="sequence-view"
        className="blueprint-stage rounded-2xl border border-[#1E2A45] p-6 text-center text-xs text-[#94A3B8]"
      >
        <GitCommitHorizontal className="h-6 w-6 mx-auto mb-2 text-[#6B93F5]" />
        <p className="font-semibold text-[#F1F5F9]">Execution Sequence Diagram Ready</p>
        <p className="mt-1">
          Click <strong className="text-[#F59E0B]">Run &amp; Animate</strong> to watch step-by-step packets travel horizontally across Script, ALU, Memory, and Output lanes.
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="sequence-view"
      className="rounded-2xl border border-[var(--stage-border)] bg-[var(--stage-bg)] text-[#F1F5F9] overflow-hidden"
    >
      {/* Top Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2A45] bg-[#0F1629] px-3 py-2 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Filter className="h-3.5 w-3.5 text-[#6B93F5]" />
          {(
            [
              { id: "all", label: `All (${allRows.length})` },
              { id: "mutations", label: "Memory Ops" },
              { id: "returns", label: "Calls & Returns" },
              { id: "io_fault", label: "Output & Faults" },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`btn-tactile rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  active
                    ? "bg-[#1D4ED8] text-white"
                    : "border border-[#23304C] bg-[#141D35] text-[#94A3B8] hover:text-[#F1F5F9]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {filteredRows.length > 120 ? (
          <div className="flex items-center gap-2 text-[11px]">
            <span className="font-mono-code text-[#94A3B8]">
              {visibleRows.length}/{filteredRows.length} rows
            </span>
            {chunkLimit < filteredRows.length ? (
              <button
                type="button"
                onClick={() => setChunkLimit((c) => Math.min(filteredRows.length, c + 120))}
                className="font-semibold text-[#60A5FA] hover:underline"
              >
                Load +120
              </button>
            ) : null}
            {chunkLimit > 120 ? (
              <button
                type="button"
                onClick={() => setChunkLimit(120)}
                className="text-[#94A3B8] hover:text-[#F1F5F9] underline"
              >
                Window
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* 4 Swimlane Headers */}
      <div className="grid grid-cols-4 border-b border-[#1E2A45] bg-[#0B1222] text-center">
        {LANES.map((lane) => (
          <div key={lane.id} className="px-2 py-2 border-r last:border-r-0 border-[#1E2A45]">
            <div className="text-[11px] font-bold font-mono-code" style={{ color: lane.colorHex }}>
              {lane.label}
            </div>
            <div className="text-[10px] text-[#94A3B8]">{lane.sub}</div>
          </div>
        ))}
      </div>

      {/* Interactive Swimlane Rows (click any row to seek StepperStore!) */}
      <div className="relative max-h-[380px] overflow-y-auto divide-y divide-[#1E2A45]/60">
        {/* Continuous Vertical Lifelines behind rows */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-4">
          {LANES.map((lane) => (
            <div key={lane.id} className="flex justify-center">
              <div className="h-full w-px border-l border-dashed border-[#23304C]" />
            </div>
          ))}
        </div>

        {visibleRows.length === 0 ? (
          <div className="relative z-10 p-6 text-center text-xs text-[#94A3B8]">
            No events match this filter on the current run.
          </div>
        ) : (
          visibleRows.map((row) => {
            const isActive = row.stepIndex === currentStepIndex;
            const fromCol = LANE_INDEX[row.fromLane];
            const toCol = LANE_INDEX[row.toLane];
            const leftCol = Math.min(fromCol, toCol);
            const rightCol = Math.max(fromCol, toCol);
            const spanPct = Math.max(25, ((rightCol - leftCol) / 4) * 100);
            const leftOffsetPct = (leftCol / 4) * 100 + 12.5;
            const goingLeft = toCol < fromCol;

            const badgeColor = row.isError
              ? "bg-[#B91C1C] text-white"
              : row.isReturn
                ? "bg-[#047857] text-white"
                : row.toLane === "memory"
                  ? "bg-[#1D4ED8] text-white"
                  : "bg-[#F59E0B] text-[#0A101F]";

            const arrowLineColor = row.isError
              ? "#F87171"
              : row.isReturn
                ? "#34D399"
                : row.toLane === "memory"
                  ? "#60A5FA"
                  : "#F59E0B";

            return (
              <button
                key={row.stepIndex}
                type="button"
                onClick={() => onSeekStep(row.stepIndex)}
                aria-current={isActive ? "step" : undefined}
                className={`relative z-10 w-full text-left px-2 py-2.5 transition-colors flex flex-col gap-1 ${
                  isActive
                    ? "bg-[#172554]/80 ring-1 ring-inset ring-[#F59E0B]"
                    : "hover:bg-[#0F172A]/90"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono-code px-1">
                  <span className="text-[#94A3B8]">
                    Step #{row.stepIndex + 1} · L{row.cleanLine}
                  </span>
                  <span className="text-[#94A3B8] truncate max-w-[38ch]">{row.codeSnippet || row.event}</span>
                </div>

                {/* Causal Horizontal Transfer Arrow Spanning Source->Target Lifelines */}
                <div className="relative h-7 w-full">
                  <div
                    className="absolute top-1/2 -translate-y-1/2 flex items-center"
                    style={{
                      left: `${leftOffsetPct}%`,
                      width: `${Math.max(22, spanPct - 1)}%`,
                    }}
                  >
                    {goingLeft ? (
                      <ArrowLeft className="h-3.5 w-3.5 shrink-0" style={{ color: arrowLineColor }} />
                    ) : (
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0 border border-[#0A101F]"
                        style={{ backgroundColor: arrowLineColor }}
                      />
                    )}
                    <div
                      className="h-0.5 flex-1 border-t-2 border-dashed mx-1"
                      style={{ borderColor: arrowLineColor }}
                    />
                    <div className="inline-flex items-center gap-1 rounded-md border border-[#1E2A45] bg-[#0F172A] px-1.5 py-0.5 shadow-sm max-w-[260px]">
                      <span className={`rounded px-1 py-0.2 font-mono-code text-[9px] font-extrabold shrink-0 ${badgeColor}`}>
                        {row.badge}
                      </span>
                      <span className="font-mono-code text-[10px] text-[#F1F5F9] truncate">{row.detail}</span>
                    </div>
                    <div
                      className="h-0.5 flex-1 border-t-2 border-dashed mx-1"
                      style={{ borderColor: arrowLineColor }}
                    />
                    {!goingLeft ? (
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" style={{ color: arrowLineColor }} />
                    ) : (
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0 border border-[#0A101F]"
                        style={{ backgroundColor: arrowLineColor }}
                      />
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
