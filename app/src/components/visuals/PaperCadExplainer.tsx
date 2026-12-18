"use client";

import React, { useMemo } from "react";
import { fitProjection, iso, pathOf, slabOf, castShadowPath } from "@/lib/iso-cad";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { CompiledEventsArtifact, WorkbenchProblem } from "@/lib/schemas";
import type {
  BackgroundPipelineModel,
  MemoryFlowModel,
  StepVisualSceneModel,
} from "@/lib/trace-narration";
import { getVizThemePalette } from "@/lib/viz-tokens";
import { RichCodeProse } from "@/components/ui/RichCodeProse";

export interface PaperCadExplainerProps {
  problem: WorkbenchProblem;
  pipeline?: BackgroundPipelineModel | null | undefined;
  memFlow?: MemoryFlowModel | null | undefined;
  sceneModel?: StepVisualSceneModel | null | undefined;
  artifact?: CompiledEventsArtifact | null | undefined;
  currentStepIndex?: number | undefined;
  totalSteps?: number | undefined;
  voice?: "story" | "plain" | undefined;
  theme?: "light" | "dark" | undefined;
  compact?: boolean | undefined;
}

interface CadStation {
  id: string;
  label: string;
  valueBadge: string;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  tone: "input" | "eval" | "vault" | "output" | "error";
  lit: boolean;
}

function summarizeExampleInput(problem: WorkbenchProblem): { inputChip: string; expectedChip: string } {
  const ex = problem.examples[0];
  if (!ex) {
    return { inputChip: "args ready", expectedChip: problem.asked?.outputShape.slice(0, 22) ?? "verified out" };
  }
  const first = ex.input[0];
  const inputStr = first !== undefined ? formatTaggedPyValue(first) : "input";
  const expectedStr = formatTaggedPyValue(ex.expected);
  return {
    inputChip: inputStr.length > 20 ? `${inputStr.slice(0, 18)}..` : inputStr,
    expectedChip: expectedStr.length > 18 ? `${expectedStr.slice(0, 16)}..` : expectedStr,
  };
}

/**
 * Isometric Flow CAD (`2:1` SVG architectural blueprint).
 * Single clean canvas bound directly to live problem/trace state + 1 formatted RichCodeProse caption strip.
 * Zero duplicate headers, zero duplicate step bars, zero redundant callout cards.
 */
export function PaperCadExplainer({
  problem,
  pipeline,
  memFlow,
  sceneModel,
  artifact,
  currentStepIndex = 0,
  totalSteps,
  voice = "plain",
  theme = "light",
  compact = false,
}: PaperCadExplainerProps) {
  const pal = getVizThemePalette(theme);
  const isDark = theme === "dark";
  const bestSol = problem.solutions.find((s) => s.level === "best") ?? problem.solutions[0];
  const { inputChip, expectedChip } = useMemo(() => summarizeExampleInput(problem), [problem]);

  const effectiveTotal = totalSteps ?? artifact?.steps.length ?? 0;
  const effectiveStep = sceneModel?.stepIndex ?? currentStepIndex;
  const isFault = Boolean(artifact?.autopsy) || sceneModel?.event === "exception";
  const isReturn =
    !isFault &&
    Boolean(
      sceneModel &&
        (sceneModel.event === "return" || sceneModel.codeLineText.trim().startsWith("return "))
    );

  // Derive live values for the 4 isometric stations directly from problem & trace step
  const primarySeq = sceneModel?.sequences[0];
  const primaryDict = sceneModel?.dicts[0];
  const primaryExpr = sceneModel?.exprSummary[sceneModel.exprSummary.length - 1];
  const topFrame = memFlow?.stackFrames[memFlow.stackFrames.length - 1];

  const inputValueBadge = primarySeq
    ? `${primarySeq.name}=[${primarySeq.cells.slice(0, 4).map((c) => c.label).join(",")}${primarySeq.cells.length > 4 ? ",.." : ""}]`
    : inputChip;

  const evalValueBadge = isFault
    ? `${artifact?.autopsy?.exceptionType ?? "Fault"} @ L${artifact?.autopsy?.line ?? sceneModel?.cleanLine ?? 1}`
    : primaryExpr
      ? `${primaryExpr.source} -> ${primaryExpr.value}`
      : sceneModel?.codeLineText.trim()
        ? `L${sceneModel.cleanLine}: ${sceneModel.codeLineText.trim()}`
        : `${problem.entryFunction ?? "fn"}()`;

  const vaultValueBadge = primaryDict
    ? `${primaryDict.name} {${primaryDict.entries.slice(0, 2).map((e) => `${e.key}:${e.value}`).join(", ")}}`
    : topFrame
      ? `${topFrame.name} (${topFrame.bindings.length} vars)`
      : `${memFlow?.heapObjects.length ?? 0} heap objs`;

  const outValueBadge = isFault
    ? "Halted"
    : isReturn
      ? `RET ${primaryExpr?.value ?? expectedChip}`
      : `goal: ${expectedChip}`;

  const activeIndex: 0 | 1 | 2 | 3 = isFault
    ? 1
    : isReturn
      ? 3
      : primaryDict || (memFlow?.heapObjects.length ?? 0) > 0
        ? 2
        : effectiveStep === 0
          ? 0
          : 1;

  const stations = useMemo<CadStation[]>(
    () => [
      {
        id: "in",
        label: "Input Stream",
        valueBadge: inputValueBadge.slice(0, 24),
        x: -4.2,
        y: 0.35,
        w: 1.5,
        d: 1.5,
        h: 0.72,
        tone: "input",
        lit: activeIndex === 0,
      },
      {
        id: "eval",
        label: isFault ? "Fault Guard" : "Eval & Step",
        valueBadge: evalValueBadge.slice(0, 24),
        x: -1.4,
        y: -0.9,
        w: 1.6,
        d: 1.5,
        h: 0.96,
        tone: isFault ? "error" : "eval",
        lit: activeIndex === 1,
      },
      {
        id: "vault",
        label: "State Vault",
        valueBadge: vaultValueBadge.slice(0, 24),
        x: 1.35,
        y: -0.7,
        w: 1.65,
        d: 1.5,
        h: 1.08,
        tone: "vault",
        lit: activeIndex === 2,
      },
      {
        id: "out",
        label: isFault ? "Blocked Out" : "Verified Out",
        valueBadge: outValueBadge.slice(0, 24),
        x: 4.0,
        y: 0.45,
        w: 1.5,
        d: 1.5,
        h: 0.88,
        tone: isFault ? "error" : "output",
        lit: activeIndex === 3,
      },
    ],
    [activeIndex, evalValueBadge, inputValueBadge, isFault, outValueBadge, vaultValueBadge]
  );

  const width = compact ? 540 : 680;
  const height = compact ? 225 : 295;

  // Generous bounds + >=42px margin guarantee zero clipped corners or label badges
  const proj = useMemo(
    () =>
      fitProjection(
        [
          [-5.6, -2.5, 0],
          [5.9, 2.8, 2.2],
        ],
        width,
        height,
        { pad: compact ? 42 : 48, headroom: 24, azimuth: 46, elevation: 27 }
      ),
    [width, height, compact]
  );

  const gridPath = useMemo(() => {
    const lines: string[] = [];
    for (let x = -5; x <= 5; x += 1) {
      lines.push(pathOf([iso([x, -2.2, 0], proj), iso([x, 2.2, 0], proj)]));
    }
    for (let y = -2; y <= 2; y += 1) {
      lines.push(pathOf([iso([-5, y, 0], proj), iso([5, y, 0], proj)]));
    }
    return lines.join("");
  }, [proj]);

  const toneColors = (tone: CadStation["tone"], lit: boolean) => {
    if (tone === "error") {
      return {
        top: isDark ? "#7F1D1D" : "#FEE2E2",
        shade: isDark ? "#991B1B" : "#FECACA",
        side: isDark ? "#450A0A" : "#FCA5A5",
        stroke: pal.accentDanger,
      };
    }
    if (tone === "output" && lit) {
      return {
        top: isDark ? "#065F46" : "#D1FAE5",
        shade: isDark ? "#047857" : "#A7F3D0",
        side: isDark ? "#064E3B" : "#6EE7B7",
        stroke: pal.accentSuccess,
      };
    }
    if (lit) {
      return {
        top: pal.isoRideLight,
        shade: pal.isoRideMid,
        side: pal.isoRideDark,
        stroke: pal.accentPrimary,
      };
    }
    if (tone === "vault") {
      return {
        top: isDark ? "#1E293B" : "#EEF2FF",
        shade: isDark ? "#172033" : "#E0E7FF",
        side: isDark ? "#0F172A" : "#C7D2FE",
        stroke: pal.borderControl,
      };
    }
    return {
      top: pal.isoCeramicLight,
      shade: pal.isoCeramicMid,
      side: pal.isoCeramicDark,
      stroke: pal.borderControl,
    };
  };

  // Single concise caption rendered via RichCodeProse
  const activeCaption = useMemo(() => {
    if (artifact?.autopsy) {
      return voice === "story" ? artifact.autopsy.whatStory : artifact.autopsy.whatPlain;
    }
    if (sceneModel?.caption) return sceneModel.caption;
    if (pipeline?.summaryText) return pipeline.summaryText;
    const subgoal = bestSol?.subgoals[0];
    if (subgoal) return voice === "story" ? subgoal.storyWhy : subgoal.plainWhy;
    return `Traces \`${problem.entryFunction ?? "solution"}()\` from input \`${inputChip}\` toward \`${expectedChip}\`.`;
  }, [artifact, bestSol, expectedChip, inputChip, pipeline, problem.entryFunction, sceneModel, voice]);

  const activeStageLabel =
    pipeline?.stages.find((s) => s.status === "failed" || s.status === "active")?.title ??
    (isReturn ? "RETURN" : "CAD FLOW");

  const statusTag = isFault
    ? `Fault · L${artifact?.autopsy?.line ?? sceneModel?.cleanLine ?? 1}`
    : effectiveTotal > 0
      ? `Step ${effectiveStep + 1} / ${effectiveTotal} · ${activeStageLabel}`
      : `Example 1 Flow · ${bestSol?.complexity.time ?? "O(N)"}`;

  return (
    <div
      data-testid="paper-cad-explainer"
      data-engine="paper_cad"
      style={{
        backgroundColor: pal.bgSurface,
        borderColor: pal.borderSubtle,
        color: pal.inkPrimary,
      }}
      className="flex flex-col overflow-hidden rounded-lg border"
    >
      {/* Crisp Isometric Blueprint Canvas */}
      <div className="relative p-2 sm:p-3" style={{ backgroundColor: pal.stageBg }}>
        {/* Single subtle corner status strip */}
        <div className="pointer-events-none flex items-center justify-between gap-2 px-1 pb-1 font-mono text-[11px]">
          <span
            className="inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-semibold"
            style={{
              backgroundColor: pal.bgSurface,
              borderColor: isFault ? pal.accentDanger : pal.borderSubtle,
              color: isFault ? pal.accentDangerInk : pal.accentPrimary,
            }}
          >
            {statusTag}
          </span>
          <span className="hidden truncate sm:inline" style={{ color: pal.inkMuted }}>
            {problem.patternTag} &middot; {bestSol?.complexity.space ?? "O(N)"}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={`Isometric Flow CAD diagram for ${problem.title}`}
        >
          <path d={gridPath} stroke={pal.stageGridStroke} strokeWidth={1} fill="none" />

          {/* Directional Flow Conduits */}
          {([
            [0, 1],
            [1, 2],
            [2, 3],
          ] as const).map(([aIdx, bIdx]) => {
            const stA = stations[aIdx]!;
            const stB = stations[bIdx]!;
            const [x1, y1] = iso([stA.x + stA.w / 2, stA.y + stA.d / 2, 0.25], proj);
            const [x2, y2] = iso([stB.x + stB.w / 2, stB.y + stB.d / 2, 0.25], proj);
            const lit = activeIndex >= bIdx || activeIndex === aIdx;
            const strokeColor = isFault && bIdx === 1 ? pal.accentDanger : lit ? pal.accentPrimary : pal.borderControl;
            return (
              <g key={`${stA.id}-${stB.id}`}>
                <path
                  d={`M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`}
                  stroke={strokeColor}
                  strokeWidth={lit ? 2.2 : 1.3}
                  strokeDasharray={lit ? "6 4" : undefined}
                />
                {lit ? (
                  <circle
                    cx={(x1 + x2) / 2}
                    cy={(y1 + y2) / 2}
                    r={4}
                    fill={strokeColor}
                    stroke={pal.bgSurface}
                    strokeWidth={1.5}
                  />
                ) : null}
              </g>
            );
          })}

          {/* Architectural Isometric Solid Stations */}
          {stations.map((st) => {
            const plan = { x: st.x, y: st.y, w: st.w, d: st.d, r: 0.14 };
            const solid = slabOf(plan, 0, st.h, proj, 6, 0.04);
            const shadow = castShadowPath(plan, 0, st.h, proj);
            const colors = toneColors(st.tone, st.lit);
            const [topX, topY] = iso([st.x + st.w / 2, st.y + st.d / 2, st.h], proj);
            const pillW = Math.max(114, Math.min(168, Math.max(st.label.length, st.valueBadge.length) * 6.4 + 22));

            return (
              <g key={st.id}>
                <path d={shadow} fill={pal.shadowTinted} />
                <path
                  d={solid.fill}
                  fill={colors.side}
                  stroke={colors.stroke}
                  strokeWidth={st.lit ? 2 : 1.25}
                  strokeLinejoin="round"
                />
                {solid.shades.map((d, k) =>
                  d ? <path key={k} d={d} fill={k === 0 ? colors.shade : colors.top} /> : null
                )}
                <path
                  d={solid.top}
                  fill={colors.top}
                  stroke={colors.stroke}
                  strokeWidth={st.lit ? 2 : 1.25}
                  strokeLinejoin="round"
                />
                <path d={solid.outline} fill="none" stroke={colors.stroke} strokeWidth={st.lit ? 2 : 1.3} />

                <g transform={`translate(${topX.toFixed(1)}, ${(topY - 14).toFixed(1)})`}>
                  <rect
                    x={-pillW / 2}
                    y={-28}
                    width={pillW}
                    height={32}
                    rx={6}
                    fill={st.lit ? pal.inkPrimary : pal.bgSurface}
                    stroke={colors.stroke}
                    strokeWidth={1.3}
                  />
                  <text
                    x={0}
                    y={-15}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight={700}
                    fontFamily="ui-monospace, monospace"
                    fill={st.lit ? pal.bgSurface : pal.inkPrimary}
                  >
                    {st.label}
                  </text>
                  <text
                    x={0}
                    y={-3}
                    textAnchor="middle"
                    fontSize={8.5}
                    fontWeight={600}
                    fontFamily="ui-monospace, monospace"
                    fill={st.lit ? (isDark ? "#0F172A" : "#CBD5E1") : pal.inkSecondary}
                  >
                    {st.valueBadge}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Single Clean Caption Strip (RichCodeProse — zero backticks) */}
      <div
        className="border-t px-3.5 py-2.5 text-xs leading-relaxed"
        style={{
          borderColor: pal.borderSubtle,
          backgroundColor: pal.bgInset,
          color: pal.inkPrimary,
        }}
      >
        <RichCodeProse text={activeCaption} />
      </div>
    </div>
  );
}
