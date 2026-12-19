"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, Filter, GitCommitHorizontal } from "lucide-react";
import type { ExplanationDepth } from "@/lib/explanation-engine";
import type { CompiledEventsArtifact } from "@/lib/schemas";
import { deriveSequenceTimeline, type SequenceEventRow } from "@/lib/trace-narration";
import { RichCodeProse } from "@/components/ui/RichCodeProse";
import { VisualExplanationFooter } from "./VisualExplanationFooter";

export interface SequenceDiagramViewProps {
  artifact: CompiledEventsArtifact | null;
  currentStepIndex: number;
  onSeekStep: (stepIndex: number) => void;
  onHoverStepLine?: ((line: number | undefined) => void) | undefined;
  voice?: "story" | "plain" | undefined;
  depth?: ExplanationDepth | undefined;
  theme?: "light" | "dark" | undefined;
}

type LaneId = "code" | "alu" | "memory" | "output";
type SequenceFilter = "all" | "mutations" | "returns" | "io_fault";
type ActionKind = "read" | "write" | "check" | "call" | "return" | "print" | "fault";

interface LaneMeta {
  id: LaneId;
  number: string;
  label: string;
  shortLabel: string;
  sub: string;
  textClass: string;
  borderClass: string;
  dotColor: string;
}

const LANES: LaneMeta[] = [
  {
    id: "code",
    number: "1",
    label: "1. Your Code",
    shortLabel: "Your Code",
    sub: "Runs lines & calls",
    textClass: "text-[var(--accent-primary)]",
    borderClass: "border-t-[var(--accent-primary)]",
    dotColor: "var(--accent-primary)",
  },
  {
    id: "alu",
    number: "2",
    label: "2. Calculator",
    shortLabel: "Calculator",
    sub: "Math & checks",
    textClass: "text-[var(--accent-compare-ink)]",
    borderClass: "border-t-[var(--accent-compare)]",
    dotColor: "var(--accent-compare)",
  },
  {
    id: "memory",
    number: "3",
    label: "3. Memory",
    shortLabel: "Memory",
    sub: "Lists, maps & vars",
    textClass: "text-[var(--accent-memory)]",
    borderClass: "border-t-[var(--accent-memory)]",
    dotColor: "var(--accent-memory)",
  },
  {
    id: "output",
    number: "4",
    label: "4. Output",
    shortLabel: "Output",
    sub: "Prints & returns",
    textClass: "text-[var(--accent-latency)]",
    borderClass: "border-t-[var(--accent-latency)]",
    dotColor: "var(--accent-latency)",
  },
];

const LANE_INDEX: Record<LaneId, number> = { code: 0, alu: 1, memory: 2, output: 3 };
const LANE_BY_ID: Record<LaneId, LaneMeta> = {
  code: LANES[0]!,
  alu: LANES[1]!,
  memory: LANES[2]!,
  output: LANES[3]!,
};

interface ActionStyle {
  kind: ActionKind;
  legendLabel: string;
  pillVerb: string;
  glyph: string;
  stroke: string;
  dash: string | undefined;
  pillClass: string;
  captionClass: string;
}

const ACTION_STYLES: Record<ActionKind, ActionStyle> = {
  read: {
    kind: "read",
    legendLabel: "READ",
    pillVerb: "READ",
    glyph: "○",
    stroke: "var(--accent-memory)",
    dash: "3 3",
    pillClass: "border border-[var(--accent-memory)] bg-[var(--bg-surface)] text-[var(--accent-memory)]",
    captionClass: "text-[var(--accent-memory)]",
  },
  write: {
    kind: "write",
    legendLabel: "WRITE",
    pillVerb: "SAVE",
    glyph: "■",
    stroke: "var(--accent-primary)",
    dash: undefined,
    pillClass: "border border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]",
    captionClass: "text-[var(--accent-primary)]",
  },
  check: {
    kind: "check",
    legendLabel: "CHECK",
    pillVerb: "CHECK",
    glyph: "◆",
    stroke: "var(--accent-compare)",
    dash: undefined,
    pillClass: "border border-[var(--accent-compare)] bg-[#B45309] text-white dark:bg-[#FBBF24] dark:text-[#090D16]",
    captionClass: "text-[var(--accent-compare-ink)]",
  },
  call: {
    kind: "call",
    legendLabel: "CALL",
    pillVerb: "CALL",
    glyph: "▶",
    stroke: "var(--accent-primary)",
    dash: undefined,
    pillClass: "border border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)]",
    captionClass: "text-[var(--accent-primary)]",
  },
  return: {
    kind: "return",
    legendLabel: "RETURN",
    pillVerb: "RETURN",
    glyph: "↩",
    stroke: "var(--accent-success-cta)",
    dash: "6 3",
    pillClass: "border border-[var(--accent-success-cta)] bg-[var(--accent-success-cta)] text-white",
    captionClass: "text-[var(--accent-success-ink)] dark:text-[#34D399]",
  },
  print: {
    kind: "print",
    legendLabel: "PRINT",
    pillVerb: "PRINT",
    glyph: "»",
    stroke: "var(--accent-latency)",
    dash: undefined,
    pillClass: "border border-[var(--accent-latency)] bg-[#6D28D9] text-white dark:bg-[#A78BFA] dark:text-[#090D16]",
    captionClass: "text-[var(--accent-latency)]",
  },
  fault: {
    kind: "fault",
    legendLabel: "FAULT",
    pillVerb: "FAULT",
    glyph: "✕",
    stroke: "var(--accent-danger)",
    dash: "4 2",
    pillClass: "border border-[#B91C1C] bg-[#B91C1C] text-white",
    captionClass: "text-[var(--accent-danger-ink)]",
  },
};

const LEGEND_ORDER: ActionKind[] = ["read", "write", "check", "call", "return", "fault"];

interface EnrichedSequenceRow extends SequenceEventRow {
  kind: ActionKind;
  pillVerb: string;
  dataCarried: string;
  headline: string;
  sentencePlain: string;
  sentenceStory: string;
  isSelfLoop: boolean;
}

function sanitizeCodeToken(raw: string): string {
  return raw.replace(/`/g, "'").trim();
}

function stripHeapPrefix(detail: string): string {
  return detail.replace(/^(?:obj|h|heap)_?\d+\s*:\s*/i, "").trim();
}

function enrichSequenceRow(row: SequenceEventRow): EnrichedSequenceRow {
  const snippet = sanitizeCodeToken(row.codeSnippet);
  const rawDetail = sanitizeCodeToken(stripHeapPrefix(row.detail));
  const isAssign =
    /(?:\+=|-=|\*=|(?<![=!<>])=(?!=))/.test(snippet) &&
    !snippet.startsWith("if ") &&
    !snippet.startsWith("elif ") &&
    !snippet.startsWith("while ") &&
    !snippet.startsWith("def ") &&
    !snippet.startsWith("class ");
  const assignTarget = isAssign ? (snippet.split(/(?:\+=|-=|\*=|(?<![=!<>])=(?!=))/)[0]?.trim() ?? "") : "";

  let fromLane: LaneId = row.fromLane;
  let toLane: LaneId = row.toLane;
  let kind: ActionKind = "check";
  let dataCarried = rawDetail || snippet || row.event;
  let headline = `Step through line ${row.cleanLine}`;
  let sentencePlain = `Line ${row.cleanLine} runs the next instruction so the program moves forward.`;
  let sentenceStory = `Your code moves to line ${row.cleanLine} and hands off the next task.`;

  if (row.isError) {
    kind = "fault";
    fromLane = row.fromLane;
    toLane = "output";
    const faultType = sanitizeCodeToken(row.badge || "Error");
    dataCarried = faultType;
    headline = `Stopped on ${faultType}`;
    const cleanReason = rawDetail || `line ${row.cleanLine} failed`;
    sentencePlain = `Execution stopped at line ${row.cleanLine} because ${cleanReason}.`;
    sentenceStory = `The guard caught ${faultType} at line ${row.cleanLine}: ${cleanReason}.`;
  } else if (row.badge === "STDOUT") {
    kind = "print";
    fromLane = "alu";
    toLane = "output";
    dataCarried = rawDetail || "(new line)";
    headline = "Print output to screen";
    sentencePlain = `Sends \`${dataCarried}\` to Output so you can see it in the console.`;
    sentenceStory = `The Calculator finishes the value and delivers \`${dataCarried}\` straight to Output.`;
  } else if (row.isReturn) {
    kind = "return";
    fromLane = "alu";
    toLane = "code";
    const exprRight = rawDetail.includes("=") ? rawDetail.split("=").slice(1).join("=").trim() : rawDetail;
    dataCarried = exprRight || snippet.replace(/^return\s+/, "") || "None";
    headline = "Send back the answer";
    sentencePlain = `Hands \`${dataCarried}\` back to Your Code and finishes this function call.`;
    sentenceStory = `Work is done! The Calculator hands the answer \`${dataCarried}\` back to Your Code.`;
  } else if (row.badge === "HEAP WRITE") {
    kind = "write";
    fromLane = "alu";
    toLane = "memory";
    const isReleased = rawDetail.toLowerCase().includes("released");
    if (isReleased) {
      dataCarried = "freed slot";
      headline = "Clean up unused Memory";
      sentencePlain = "Removes data that is no longer referenced so Memory stays tidy.";
      sentenceStory = "Sweeps away an unused box in Memory to make room for new values.";
    } else if (assignTarget) {
      dataCarried = `${assignTarget} = ${rawDetail}`;
      headline = `Save new value in \`${assignTarget}\``;
      sentencePlain = `Stores \`${rawDetail}\` inside \`${assignTarget}\` in Memory so later steps can reuse it.`;
      sentenceStory = `Writes \`${rawDetail}\` onto the shelf labeled \`${assignTarget}\` in Memory.`;
    } else {
      dataCarried = rawDetail || snippet || "updated item";
      headline = "Save updated data in Memory";
      sentencePlain = `Updates a list or map in Memory with \`${dataCarried}\` so later steps see the change.`;
      sentenceStory = `Tucks \`${dataCarried}\` into Memory where future steps can look it up.`;
    }
  } else if (row.badge === "MEM READ") {
    kind = "read";
    fromLane = "code";
    toLane = "memory";
    const arrowParts = rawDetail.split(/\s*(?:→|->)\s*/);
    dataCarried = arrowParts.length >= 2 ? arrowParts[1]!.trim() : rawDetail || snippet;
    const lookupExpr = arrowParts[0]?.trim() || snippet;
    headline = "Look up value in Memory";
    sentencePlain = arrowParts.length >= 2
      ? `Checks \`${lookupExpr}\` in Memory and reads back \`${dataCarried}\`.`
      : `Asks Memory for the value needed by \`${lookupExpr}\`.`;
    sentenceStory = arrowParts.length >= 2
      ? `Reaches into Memory for \`${lookupExpr}\` and pulls out \`${dataCarried}\`.`
      : `Checks the shelves in Memory to fetch \`${lookupExpr}\`.`;
  } else if (row.event === "call" || snippet.startsWith("def ")) {
    kind = "call";
    fromLane = "code";
    toLane = "code";
    const fnMatch = snippet.match(/^def\s+([A-Za-z_]\w*)/);
    const fnName = fnMatch?.[1];
    dataCarried = fnName ? `${fnName}()` : snippet || "function call";
    headline = fnName ? `Start function ${fnName}()` : "Enter function call";
    sentencePlain = fnName
      ? `Prepares a fresh workspace for \`${fnName}()\` so its local variables stay isolated.`
      : `Jumps into the function at line ${row.cleanLine} with its input values ready.`;
    sentenceStory = fnName
      ? `Opens a clean desk for \`${fnName}()\` and lays out its starting arguments.`
      : `Steps into the function at line ${row.cleanLine} to begin its work.`;
  } else if (row.badge === "EVAL") {
    kind = "check";
    fromLane = "code";
    toLane = "alu";
    const isCond = snippet.startsWith("if ") || snippet.startsWith("elif ") || snippet.startsWith("while ");
    const eqIdx = rawDetail.lastIndexOf("=");
    const exprSource = eqIdx > 0 ? rawDetail.slice(0, eqIdx).trim() : rawDetail;
    const exprResult = eqIdx > 0 ? rawDetail.slice(eqIdx + 1).trim() : "";
    dataCarried = exprResult || rawDetail;
    if (isCond) {
      headline = exprResult ? `Check rule: result is ${exprResult}` : "Check branch rule";
      sentencePlain = exprResult
        ? `Tests \`${exprSource}\` in the Calculator and gets \`${exprResult}\` to pick the next path.`
        : `Asks the Calculator to test \`${exprSource}\` before choosing the next line.`;
      sentenceStory = exprResult
        ? `Holds \`${exprSource}\` up to the light; the Calculator answers \`${exprResult}\`.`
        : `Asks the Calculator whether \`${exprSource}\` passes or not.`;
    } else if (assignTarget) {
      headline = `Calculate ${assignTarget}`;
      sentencePlain = exprResult
        ? `Evaluates \`${exprSource}\` to get \`${exprResult}\` so \`${assignTarget}\` gets the new value.`
        : `Works out \`${exprSource}\` inside the Calculator for \`${assignTarget}\`.`;
      sentenceStory = exprResult
        ? `Runs \`${exprSource}\` through the Calculator, producing \`${exprResult}\` for \`${assignTarget}\`.`
        : `Hands \`${exprSource}\` to the Calculator to compute \`${assignTarget}\`.`;
    } else {
      headline = "Evaluate expression";
      sentencePlain = exprResult
        ? `Asks the Calculator to solve \`${exprSource}\`, giving \`${exprResult}\`.`
        : `Asks the Calculator to evaluate \`${rawDetail}\`.`;
      sentenceStory = exprResult
        ? `The Calculator crunches \`${exprSource}\` and hands back \`${exprResult}\`.`
        : `The Calculator works through \`${rawDetail}\` step by step.`;
    }
  } else if (snippet.startsWith("for ")) {
    kind = "check";
    fromLane = "code";
    toLane = "alu";
    dataCarried = snippet.replace(/:$/, "");
    headline = "Advance loop step";
    sentencePlain = `Moves the loop forward on line ${row.cleanLine} so the next item gets checked.`;
    sentenceStory = `Steps along the loop track at line ${row.cleanLine} to pick up the next item.`;
  } else if (assignTarget) {
    kind = "write";
    fromLane = "code";
    toLane = "memory";
    const rhs = snippet.split(/(?<![=!<>])=(?!=)/).slice(1).join("=").trim() || "value";
    dataCarried = `${assignTarget} = ${rhs}`;
    headline = `Save ${assignTarget} in Memory`;
    sentencePlain = `Stores \`${rhs}\` under the name \`${assignTarget}\` so later lines can read it.`;
    sentenceStory = `Places a label named \`${assignTarget}\` on \`${rhs}\` inside Memory.`;
  } else if (snippet.startsWith("else:")) {
    kind = "call";
    fromLane = "code";
    toLane = "code";
    dataCarried = "fallback branch";
    headline = "Follow fallback path";
    sentencePlain = "The earlier check was false, so your code continues down the else branch.";
    sentenceStory = "Since the first gate stayed closed, your code takes the alternate path.";
  } else {
    kind = "call";
    fromLane = "code";
    toLane = "code";
    dataCarried = snippet || row.event;
    headline = `Run line ${row.cleanLine}`;
    sentencePlain = snippet
      ? `Runs \`${snippet}\` directly inside Your Code before moving on.`
      : `Advances to the next instruction on line ${row.cleanLine}.`;
    sentenceStory = snippet
      ? `Your Code handles \`${snippet}\` right here and gets ready for the next line.`
      : `Your Code moves quietly to the next beat on line ${row.cleanLine}.`;
  }

  return {
    ...row,
    fromLane,
    toLane,
    kind,
    pillVerb: ACTION_STYLES[kind].pillVerb,
    dataCarried,
    headline,
    sentencePlain,
    sentenceStory,
    isSelfLoop: fromLane === toLane,
  };
}

function StartMarkerIcon({ kind, color }: { kind: ActionKind; color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="block overflow-visible">
      {kind === "read" ? (
        <circle cx={7} cy={7} r={4.8} fill="var(--bg-surface)" stroke={color} strokeWidth={2.2} />
      ) : kind === "write" ? (
        <rect x={2.2} y={2.2} width={9.6} height={9.6} rx={2} fill={color} stroke="var(--bg-surface)" strokeWidth={1.4} />
      ) : kind === "check" ? (
        <polygon
          points="7,1 13,7 7,13 1,7"
          fill={color}
          stroke="var(--bg-surface)"
          strokeWidth={1.3}
        />
      ) : kind === "fault" ? (
        <g stroke={color} strokeWidth={2.4} strokeLinecap="round">
          <line x1={3} y1={3} x2={11} y2={11} />
          <line x1={11} y1={3} x2={3} y2={11} />
        </g>
      ) : (
        <circle cx={7} cy={7} r={4.5} fill={color} stroke="var(--bg-surface)" strokeWidth={1.4} />
      )}
    </svg>
  );
}

function ArrowHeadIcon({ direction, color }: { direction: "left" | "right"; color: string }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" className="block overflow-visible">
      {direction === "left" ? (
        <polygon points="1,6 10,1.2 10,10.8" fill={color} />
      ) : (
        <polygon points="11,6 2,1.2 2,10.8" fill={color} />
      )}
    </svg>
  );
}

export function SequenceDiagramView({
  artifact,
  currentStepIndex,
  onSeekStep,
  onHoverStepLine,
  voice = "plain",
  depth = "standard",
  theme,
}: SequenceDiagramViewProps) {
  const [filter, setFilter] = useState<SequenceFilter>("all");
  const [chunkLimit, setChunkLimit] = useState(120);

  const enrichedRows = useMemo(
    () => deriveSequenceTimeline(artifact).map(enrichSequenceRow),
    [artifact]
  );

  const filteredRows = useMemo(() => {
    if (filter === "all") return enrichedRows;
    if (filter === "mutations") {
      return enrichedRows.filter(
        (r) => r.kind === "write" || r.kind === "read" || r.fromLane === "memory" || r.toLane === "memory"
      );
    }
    if (filter === "returns") {
      return enrichedRows.filter((r) => r.kind === "call" || r.kind === "return" || r.isReturn || r.event === "call");
    }
    return enrichedRows.filter((r) => r.kind === "fault" || r.kind === "print" || r.isError || r.toLane === "output");
  }, [enrichedRows, filter]);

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

  const activeRow = useMemo(() => {
    if (enrichedRows.length === 0) return null;
    return enrichedRows.find((r) => r.stepIndex === currentStepIndex) ?? enrichedRows[0] ?? null;
  }, [enrichedRows, currentStepIndex]);

  const activeInFilter = activeRow ? filteredRows.some((r) => r.stepIndex === activeRow.stepIndex) : true;

  const rootStyle: React.CSSProperties | undefined =
    theme === "dark"
      ? ({ "--accent-success-ink": "#34D399" } as React.CSSProperties)
      : theme === "light"
        ? ({ "--accent-success-ink": "#047857" } as React.CSSProperties)
        : undefined;

  if (!artifact) {
    return (
      <div
        data-testid="sequence-view"
        data-theme={theme}
        style={rootStyle}
        className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
      >
        <div className="px-6 py-8 text-center text-xs text-[var(--ink-secondary)]">
          <GitCommitHorizontal className="mx-auto mb-2 h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
          <p className="text-sm font-bold text-[var(--ink-primary)]">Call Sequence Diagram Ready</p>
          <p className="mx-auto mt-1 max-w-md leading-relaxed">
            Click <strong className="font-semibold text-[var(--accent-compare-ink)]">Run &amp; Animate</strong> to watch
            every step pass clearly between <strong className="text-[var(--ink-primary)]">1. Your Code</strong>,{" "}
            <strong className="text-[var(--ink-primary)]">2. Calculator</strong>,{" "}
            <strong className="text-[var(--ink-primary)]">3. Memory</strong>, and{" "}
            <strong className="text-[var(--ink-primary)]">4. Output</strong>.
          </p>
        </div>
        <VisualExplanationFooter
          title="Call Sequence Guide"
          depth={depth}
          voice={voice}
          whatPlain="Each numbered row is one step in time, read from top to bottom. Arrows show which actor sends data to which actor."
          whatStory="Read this view like a relay race log: each numbered row shows who handed off the baton, what it carried, and who caught it."
          beginnerTip="Follow the arrow from the starting shape to the arrowhead, then read the plain-English sentence underneath."
          whyThisViewHelps="Separating Your Code, Calculator, Memory, and Output makes hidden reads, writes, and returns visible in order."
          deepNote="Supports windowing over 5,000-step traces while mapping every `heapDelta`, `stdoutDelta`, and frame return to a directional lane transfer."
        />
      </div>
    );
  }

  const activeStyle = activeRow ? ACTION_STYLES[activeRow.kind] : null;
  const activeFromMeta = activeRow ? LANE_BY_ID[activeRow.fromLane] : null;
  const activeToMeta = activeRow ? LANE_BY_ID[activeRow.toLane] : null;
  const counts = {
    all: enrichedRows.length,
    mutations: enrichedRows.filter(
      (r) => r.kind === "write" || r.kind === "read" || r.fromLane === "memory" || r.toLane === "memory"
    ).length,
    returns: enrichedRows.filter((r) => r.kind === "call" || r.kind === "return" || r.isReturn || r.event === "call").length,
    io_fault: enrichedRows.filter((r) => r.kind === "fault" || r.kind === "print" || r.isError || r.toLane === "output").length,
  };

  return (
    <div
      data-testid="sequence-view"
      data-theme={theme}
      style={rootStyle}
      className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
    >
      {/* Top Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter sequence steps">
          <Filter className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
          {(
            [
              { id: "all", label: `All (${counts.all})` },
              { id: "mutations", label: `Memory (${counts.mutations})` },
              { id: "returns", label: `Calls & Returns (${counts.returns})` },
              { id: "io_fault", label: `Output & Faults (${counts.io_fault})` },
            ] as const
          ).map((f) => {
            const isSelected = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setFilter(f.id)}
                className={`btn-tactile rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                  isSelected
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                    : "border border-[var(--border-control)]/45 bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {filteredRows.length > 120 ? (
          <div className="flex items-center gap-2 text-[11px]">
            <span className="font-mono-code tabular-nums text-[var(--ink-muted)]">
              {visibleRows.length}/{filteredRows.length} rows
            </span>
            {chunkLimit < filteredRows.length ? (
              <button
                type="button"
                onClick={() => setChunkLimit((c) => Math.min(filteredRows.length, c + 120))}
                className="font-semibold text-[var(--accent-primary)] hover:underline"
              >
                Load +120
              </button>
            ) : null}
            {chunkLimit > 120 ? (
              <button
                type="button"
                onClick={() => setChunkLimit(120)}
                className="text-[var(--ink-secondary)] underline hover:text-[var(--ink-primary)]"
              >
                Window
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Prominent Beginner Hero Card: "What happens at Step N?" */}
      {activeRow && activeStyle && activeFromMeta && activeToMeta ? (
        <div
          data-testid="sequence-step-hero"
          className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                <span className="rounded bg-[var(--accent-primary)] px-1.5 py-0.5 font-mono-code tabular-nums text-[var(--accent-primary-ink)]">
                  Step {activeRow.stepIndex + 1} / {enrichedRows.length}
                </span>
                <span className="font-mono-code text-[var(--ink-secondary)]">Line {activeRow.cleanLine}</span>
                <span>&middot;</span>
                <span>What happens at Step {activeRow.stepIndex + 1}?</span>
              </div>
              <h3 className="mt-1 text-sm font-bold leading-snug text-[var(--ink-primary)] sm:text-[15px]">
                <RichCodeProse text={activeRow.headline} />
              </h3>
            </div>

            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 font-mono-code text-[10px] font-bold ${activeStyle.pillClass}`}
            >
              <span aria-hidden="true">{activeStyle.glyph}</span>
              <span>{activeStyle.pillVerb}</span>
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
            <div className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-medium text-[var(--ink-primary)]">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: activeFromMeta.dotColor }}
                aria-hidden="true"
              />
              <span className="font-semibold">{activeFromMeta.label}</span>
              <ArrowRight className="h-3 w-3 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: activeToMeta.dotColor }}
                aria-hidden="true"
              />
              <span className="font-semibold">
                {activeRow.isSelfLoop ? `${activeToMeta.label} (local)` : activeToMeta.label}
              </span>
            </div>

            <div className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px]">
              <span className="shrink-0 font-semibold text-[var(--ink-muted)]">Data carried:</span>
              <code className="break-all font-mono-code font-semibold text-[var(--ink-primary)]">
                {activeRow.dataCarried}
              </code>
            </div>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
            <RichCodeProse text={voice === "story" ? activeRow.sentenceStory : activeRow.sentencePlain} />
          </p>

          {!activeInFilter ? (
            <p className="mt-1.5 text-[11px] font-medium text-[var(--accent-compare-ink)]">
              This step is hidden by the active filter. Choose{" "}
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="underline hover:opacity-80"
              >
                All ({counts.all})
              </button>{" "}
              to highlight it in the timeline.
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Shape + Color Legend Strip (WCAG 1.4.1 non-color redundancy) */}
      <div
        aria-label="Action legend"
        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-[10px]"
      >
        <span className="font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Key:</span>
        {LEGEND_ORDER.map((kind) => {
          const st = ACTION_STYLES[kind];
          return (
            <span key={kind} className="inline-flex items-center gap-1 font-mono-code font-semibold text-[var(--ink-secondary)]">
              <span className={`inline-flex h-4 w-4 items-center justify-center rounded text-[10px] ${st.pillClass}`} aria-hidden="true">
                {st.glyph}
              </span>
              <span>{kind === "write" ? "WRITE (SAVE)" : st.legendLabel}</span>
            </span>
          );
        })}
        <span className="inline-flex items-center gap-1 font-mono-code font-semibold text-[var(--ink-secondary)]">
          <span
            className={`inline-flex h-4 w-4 items-center justify-center rounded text-[10px] ${ACTION_STYLES.print.pillClass}`}
            aria-hidden="true"
          >
            {ACTION_STYLES.print.glyph}
          </span>
          <span>PRINT</span>
        </span>
      </div>

      {/* 4 Friendly Numbered Actor Columns */}
      <div className="grid grid-cols-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center">
        {LANES.map((lane) => (
          <div
            key={lane.id}
            className={`border-r border-t-[3px] px-1.5 py-2 last:border-r-0 border-r-[var(--border-subtle)] ${lane.borderClass}`}
          >
            <div className={`text-[11px] font-bold leading-tight ${lane.textClass}`}>
              {lane.label}
            </div>
            <div className="mt-0.5 text-[10px] leading-tight text-[var(--ink-muted)]">
              {lane.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Interactive Swimlane Rows */}
      <div className="relative max-h-[420px] divide-y divide-[var(--border-subtle)] overflow-y-auto bg-[var(--stage-bg)]">
        {/* Continuous Vertical Lifelines behind rows */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-4">
          {LANES.map((lane) => (
            <div key={lane.id} className="flex justify-center">
              <div className="h-full w-px border-l border-dashed border-[var(--border-control)]/45" />
            </div>
          ))}
        </div>

        {visibleRows.length === 0 ? (
          <div className="relative z-10 px-4 py-8 text-center text-xs text-[var(--ink-secondary)]">
            No steps match this filter on the current run.{" "}
            <button
              type="button"
              onClick={() => setFilter("all")}
              className="font-semibold text-[var(--accent-primary)] underline"
            >
              Show all steps
            </button>
          </div>
        ) : (
          visibleRows.map((row) => {
            const isActive = row.stepIndex === currentStepIndex;
            const style = ACTION_STYLES[row.kind];
            const fromCol = LANE_INDEX[row.fromLane];
            const toCol = LANE_INDEX[row.toLane];
            const x1 = fromCol * 250 + 125;
            const x2 = toCol * 250 + 125;
            const fromPct = x1 / 10;
            const toPct = x2 / 10;
            const goingLeft = toCol < fromCol;
            const loopDir = fromCol === 3 ? -1 : 1;
            const midPct = row.isSelfLoop
              ? (x1 + loopDir * 64) / 10
              : ((x1 + x2) / 2) / 10;

            const loopPath = `M ${x1} 10 C ${x1 + loopDir * 90} 10, ${x1 + loopDir * 90} 34, ${x1 + loopDir * 10} 34`;

            return (
              <button
                key={row.stepIndex}
                type="button"
                onClick={() => onSeekStep(row.stepIndex)}
                onMouseEnter={() => onHoverStepLine?.(row.cleanLine)}
                onMouseLeave={() => onHoverStepLine?.(undefined)}
                aria-current={isActive ? "step" : undefined}
                className={`relative z-10 flex w-full flex-col gap-1 px-2 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-primary)] ${
                  isActive
                    ? "bg-[var(--bg-surface)] ring-2 ring-inset ring-[var(--accent-primary)]"
                    : "bg-[var(--bg-surface)]/80 hover:bg-[var(--bg-inset)]"
                }`}
              >
                {/* Top row meta: numbered left badge + line tag + code snippet */}
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 font-mono-code text-[10px] font-bold tabular-nums ${
                        isActive
                          ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                          : "border border-[var(--border-control)]/50 bg-[var(--bg-inset)] text-[var(--ink-primary)]"
                      }`}
                    >
                      {row.stepIndex + 1}
                    </span>
                    <span className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-[1px] font-mono-code text-[10px] font-semibold text-[var(--ink-secondary)]">
                      L{row.cleanLine}
                    </span>
                    <span className="truncate font-mono-code text-[10px] text-[var(--ink-muted)]">
                      {row.codeSnippet || row.event}
                    </span>
                  </div>

                  <span className={`hidden shrink-0 font-mono-code text-[10px] font-semibold sm:inline ${style.captionClass}`}>
                    {LANE_BY_ID[row.fromLane].number} → {LANE_BY_ID[row.toLane].number}
                  </span>
                </div>

                {/* Crisp SVG Horizontal Arrow (or Self-Loop Arc) with distortion-free endpoints */}
                <div className="relative h-11 w-full">
                  <svg
                    viewBox="0 0 1000 44"
                    preserveAspectRatio="none"
                    className="h-full w-full overflow-visible"
                    aria-hidden="true"
                  >
                    {row.isSelfLoop ? (
                      <path
                        d={loopPath}
                        fill="none"
                        stroke={style.stroke}
                        strokeWidth={isActive ? 2.8 : 2.1}
                        strokeDasharray={style.dash}
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    ) : (
                      <line
                        x1={x1}
                        y1={22}
                        x2={x2}
                        y2={22}
                        stroke={style.stroke}
                        strokeWidth={isActive ? 2.8 : 2.1}
                        strokeDasharray={style.dash}
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </svg>

                  {/* Distortion-free start shape marker */}
                  <span
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${fromPct}%`,
                      top: row.isSelfLoop ? "22.7%" : "50%",
                    }}
                  >
                    <StartMarkerIcon kind={row.kind} color={style.stroke} />
                  </span>

                  {/* Distortion-free directional arrowhead */}
                  <span
                    className="pointer-events-none absolute"
                    style={{
                      left: `${toPct}%`,
                      top: row.isSelfLoop ? "77.3%" : "50%",
                      transform: row.isSelfLoop
                        ? loopDir === -1
                          ? "translate(-100%, -50%)"
                          : "translate(0%, -50%)"
                        : goingLeft
                          ? "translate(-10%, -50%)"
                          : "translate(-90%, -50%)",
                    }}
                  >
                    <ArrowHeadIcon
                      direction={row.isSelfLoop ? (loopDir === -1 ? "right" : "left") : goingLeft ? "left" : "right"}
                      color={style.stroke}
                    />
                  </span>

                  {/* Crisp non-scaled HTML verb pill centered cleanly on the arrow */}
                  <div
                    className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md bg-[var(--bg-surface)] px-0.5 py-0.5 shadow-xs"
                    style={{ left: `${Math.max(11, Math.min(89, midPct))}%` }}
                  >
                    <span
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-[1px] font-mono-code text-[10px] font-bold leading-tight ${style.pillClass}`}
                    >
                      <span aria-hidden="true">{style.glyph}</span>
                      <span>{style.pillVerb}</span>
                    </span>
                  </div>
                </div>

                {/* Untruncated plain-English caption line explaining what moved where and why */}
                <div className="px-1 text-[11px] leading-snug text-[var(--ink-secondary)]">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    {LANE_BY_ID[row.fromLane].shortLabel} → {LANE_BY_ID[row.toLane].shortLabel}:{" "}
                  </span>
                  <RichCodeProse text={voice === "story" ? row.sentenceStory : row.sentencePlain} />
                </div>
              </button>
            );
          })
        )}
      </div>

      <VisualExplanationFooter
        title="How to Read Call Sequence"
        depth={depth}
        voice={voice}
        liveMetricLabel="Active step"
        liveMetricValue={
          activeRow ? `Step ${activeRow.stepIndex + 1} · L${activeRow.cleanLine}` : "Ready"
        }
        whatPlain="Read rows top to bottom. Each arrow connects the actor sending information (shape) to the actor receiving it (arrowhead), with a plain-English summary underneath."
        whatStory="Think of the four columns as four desks in a workshop. Read down row by row to watch every note, calculation, saved box, and printed answer pass from desk to desk."
        beginnerTip="Click any row to jump directly to that moment, and look at the 'What happens at Step N?' card above whenever you want the full sentence."
        whyThisViewHelps="Seeing reads, saves, checks, returns, and faults in separate columns reveals the exact order Python touches memory and produces output."
        deepNote="Large traces automatically window around the active step (`chunkLimit = 120`), mapping `heapDelta`, `stdoutDelta`, and call/return transitions without dropping interactivity."
      />
    </div>
  );
}
