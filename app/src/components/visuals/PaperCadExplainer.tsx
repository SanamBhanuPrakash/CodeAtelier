"use client";

import React, { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Maximize2, X, ZoomIn } from "lucide-react";
import type { ExplanationDepth } from "@/lib/explanation-engine";
import { castShadowPath, fitProjection, iso, pathOf, slabOf, type IsoProjection } from "@/lib/iso-cad";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { CompiledEventsArtifact, WorkbenchProblem } from "@/lib/schemas";
import type {
  BackgroundPipelineModel,
  MemoryFlowModel,
  StepVisualSceneModel,
} from "@/lib/trace-narration";
import { getVizThemePalette, type ThemeColorTokens } from "@/lib/viz-tokens";
import { VisualExplanationFooter } from "./VisualExplanationFooter";

export interface PaperCadExplainerProps {
  problem: WorkbenchProblem;
  pipeline?: BackgroundPipelineModel | null | undefined;
  memFlow?: MemoryFlowModel | null | undefined;
  sceneModel?: StepVisualSceneModel | null | undefined;
  artifact?: CompiledEventsArtifact | null | undefined;
  currentStepIndex?: number | undefined;
  totalSteps?: number | undefined;
  voice?: "story" | "plain" | undefined;
  depth?: ExplanationDepth | undefined;
  theme?: "light" | "dark" | undefined;
  compact?: boolean | undefined;
}

type ZoomLevel = "fit" | "125" | "150";

interface CadStation {
  id: string;
  stepNum: string;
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

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => undefined;
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function truncateBadge(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function summarizeExampleInput(problem: WorkbenchProblem): { inputChip: string; expectedChip: string } {
  const ex = problem.examples[0];
  if (!ex) {
    return {
      inputChip: "args ready",
      expectedChip: truncateBadge(problem.asked?.outputShape ?? "verified out", 22),
    };
  }
  const first = ex.input[0];
  const inputStr = first !== undefined ? formatTaggedPyValue(first) : "input";
  const expectedStr = formatTaggedPyValue(ex.expected);
  return {
    inputChip: truncateBadge(inputStr, 22),
    expectedChip: truncateBadge(expectedStr, 20),
  };
}

function corridorPoint(uRaw: number, sRaw: number, z: number): [number, number, number] {
  return [(sRaw + uRaw) / 2, (sRaw - uRaw) / 2, z];
}

interface CadBlueprintSvgProps {
  instanceId: string;
  width: number;
  height: number;
  proj: IsoProjection;
  gridPath: string;
  platePath: string;
  stations: CadStation[];
  activeIndex: 0 | 1 | 2 | 3;
  isFault: boolean;
  isDark: boolean;
  pal: ThemeColorTokens;
  problemTitle: string;
  reducedMotion: boolean;
  zoom: ZoomLevel;
  inModal?: boolean | undefined;
}

function CadBlueprintSvg({
  instanceId,
  width,
  height,
  proj,
  gridPath,
  platePath,
  stations,
  activeIndex,
  isFault,
  isDark,
  pal,
  problemTitle,
  reducedMotion,
  zoom,
  inModal = false,
}: CadBlueprintSvgProps) {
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

  // Determine which single conduit carries the live animated packet
  const activeConduitIdx = activeIndex === 0 ? 0 : activeIndex - 1;

  const zoomStyle: React.CSSProperties | undefined =
    zoom === "125"
      ? { width: "125%", maxWidth: "none" }
      : zoom === "150"
        ? { width: "150%", maxWidth: "none" }
        : inModal
          ? { width: "100%", maxWidth: "1280px", maxHeight: "100%" }
          : undefined;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={zoomStyle}
      className={zoom === "fit" ? (inModal ? "mx-auto block h-auto w-full select-none" : "block h-auto w-full select-none") : "block h-auto select-none"}
      role="img"
      aria-label={`Isometric Flow CAD diagram for ${problemTitle}`}
    >
      {/* Blueprint drafting mat silhouette */}
      <path
        d={platePath}
        fill={isDark ? "rgba(15, 22, 35, 0.85)" : "rgba(255, 255, 255, 0.72)"}
        stroke={pal.borderSubtle}
        strokeWidth={1.2}
      />
      <path d={gridPath} stroke={pal.stageGridStroke} strokeWidth={1} fill="none" />

      {/* Directional Flow Conduits */}
      {([
        [0, 1],
        [1, 2],
        [2, 3],
      ] as const).map(([aIdx, bIdx], cIdx) => {
        const stA = stations[aIdx]!;
        const stB = stations[bIdx]!;
        const [x1, y1] = iso([stA.x + stA.w / 2, stA.y + stA.d / 2, 0.3], proj);
        const [x2, y2] = iso([stB.x + stB.w / 2, stB.y + stB.d / 2, 0.3], proj);
        const isPassed = activeIndex >= bIdx;
        const isLiveEdge = cIdx === activeConduitIdx;
        const strokeColor =
          isFault && bIdx === 1
            ? pal.accentDanger
            : isPassed || isLiveEdge
              ? pal.accentPrimary
              : pal.borderControl;
        const pathId = `${instanceId}-conduit-${cIdx}`;
        const dPath = `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;

        return (
          <g key={`${stA.id}-${stB.id}`}>
            <path
              id={pathId}
              d={dPath}
              stroke={strokeColor}
              strokeWidth={isLiveEdge ? 2.6 : isPassed ? 2 : 1.3}
              strokeDasharray={isLiveEdge || isPassed ? "6 4" : undefined}
              className={isLiveEdge && !reducedMotion ? "viz-arc-animated" : undefined}
              fill="none"
              strokeLinecap="round"
            />
            {/* Directional midpoint chevron */}
            <g transform={`translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${angle.toFixed(1)})`}>
              <polygon
                points="5,0 -3.5,-4 -3.5,4"
                fill={strokeColor}
                stroke={pal.bgSurface}
                strokeWidth={0.8}
              />
            </g>
            {/* Subtle animated packet dot traveling along active conduit */}
            {isLiveEdge ? (
              reducedMotion ? (
                <circle
                  cx={mx}
                  cy={my}
                  r={4.8}
                  fill={strokeColor}
                  stroke={pal.bgSurface}
                  strokeWidth={1.8}
                />
              ) : (
                <g>
                  <circle r={7} fill={strokeColor} opacity={0.25}>
                    <animateMotion dur="1.9s" repeatCount="indefinite" rotate="auto">
                      <mpath href={`#${pathId}`} />
                    </animateMotion>
                  </circle>
                  <circle
                    r={4.2}
                    fill={strokeColor}
                    stroke={pal.bgSurface}
                    strokeWidth={1.6}
                  >
                    <animateMotion dur="1.9s" repeatCount="indefinite" rotate="auto">
                      <mpath href={`#${pathId}`} />
                    </animateMotion>
                  </circle>
                </g>
              )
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
        const headerText = `${st.stepNum} · ${st.label}`;
        const pillW = Math.max(
          122,
          Math.min(182, Math.ceil(Math.max(headerText.length, st.valueBadge.length) * 6.5 + 26))
        );
        const pillH = 38;
        const clampedX = Math.max(pillW / 2 + 12, Math.min(width - pillW / 2 - 12, topX));
        const pillBottomY = Math.max(pillH + 10, topY - 18);

        return (
          <g key={st.id}>
            <path d={shadow} fill={pal.shadowTinted} />
            <path
              d={solid.fill}
              fill={colors.side}
              stroke={colors.stroke}
              strokeWidth={st.lit ? 2.1 : 1.25}
              strokeLinejoin="round"
            />
            {solid.shades.map((d, k) =>
              d ? <path key={k} d={d} fill={k === 0 ? colors.shade : colors.top} /> : null
            )}
            <path
              d={solid.top}
              fill={colors.top}
              stroke={colors.stroke}
              strokeWidth={st.lit ? 2.1 : 1.25}
              strokeLinejoin="round"
            />
            <path d={solid.outline} fill="none" stroke={colors.stroke} strokeWidth={st.lit ? 2.1 : 1.3} />

            {/* Crisp vertical anchor stem linking floating pill to solid top face */}
            <line
              x1={topX}
              y1={topY}
              x2={clampedX}
              y2={pillBottomY}
              stroke={colors.stroke}
              strokeWidth={1.15}
              strokeDasharray="2.5 2.5"
            />
            <circle cx={topX} cy={topY} r={2.8} fill={colors.stroke} />

            {/* Non-clipping auto-fitted station label pill */}
            <g transform={`translate(${clampedX.toFixed(1)}, ${pillBottomY.toFixed(1)})`}>
              <rect
                x={-pillW / 2}
                y={-pillH}
                width={pillW}
                height={pillH}
                rx={7}
                fill={st.lit ? pal.inkPrimary : pal.bgSurface}
                stroke={colors.stroke}
                strokeWidth={st.lit ? 1.8 : 1.3}
              />
              <text
                x={0}
                y={-22}
                textAnchor="middle"
                fontSize={10}
                fontWeight={700}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={st.lit ? pal.bgSurface : pal.inkPrimary}
              >
                {headerText}
              </text>
              <text
                x={0}
                y={-8}
                textAnchor="middle"
                fontSize={9}
                fontWeight={600}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={st.lit ? (isDark ? "#0F172A" : "#CBD5E1") : pal.inkSecondary}
              >
                {st.valueBadge}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Isometric Flow CAD (`2:1` SVG architectural blueprint).
 * Full-frame diagonal corridor layout with zoom controls, animated packet dot, Expand Full CAD modal,
 * and synchronized `<VisualExplanationFooter />`.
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
  depth = "standard",
  theme = "light",
  compact = false,
}: PaperCadExplainerProps) {
  const instanceUid = useId();
  const modalTitleId = `${instanceUid}-modal-title`;
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);

  const [zoom, setZoom] = useState<ZoomLevel>("fit");
  const [expanded, setExpanded] = useState(false);
  const expandBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const prevOverflow = document.body.style.overflow;
    const triggerEl = expandBtnRef.current;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      triggerEl?.focus();
    };
  }, [expanded]);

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

  const primarySeq = sceneModel?.sequences[0];
  const primaryDict = sceneModel?.dicts[0];
  const primaryExpr = sceneModel?.exprSummary[sceneModel.exprSummary.length - 1];
  const topFrame = memFlow?.stackFrames[memFlow.stackFrames.length - 1];

  const inputValueBadge = primarySeq
    ? `${primarySeq.name}=[${primarySeq.cells.slice(0, 4).map((c) => c.label).join(",")}${primarySeq.cells.length > 4 ? ",…" : ""}]`
    : inputChip;

  const evalValueBadge = isFault
    ? `${artifact?.autopsy?.exceptionType ?? "Fault"} @ L${artifact?.autopsy?.line ?? sceneModel?.cleanLine ?? 1}`
    : primaryExpr
      ? `${primaryExpr.source} → ${primaryExpr.value}`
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

  // Balanced diagonal corridor layout: equidistant horizontal spacing & distinct heights for zero pill overlap
  const stations = useMemo<CadStation[]>(
    () => [
      {
        id: "in",
        stepNum: "01",
        label: "Input Stream",
        valueBadge: truncateBadge(inputValueBadge, 24),
        x: -3.625,
        y: 1.5,
        w: 1.55,
        d: 1.5,
        h: 0.82,
        tone: "input",
        lit: activeIndex === 0,
      },
      {
        id: "eval",
        stepNum: "02",
        label: isFault ? "Fault Guard" : "Eval & Step",
        valueBadge: truncateBadge(evalValueBadge, 24),
        x: -1.875,
        y: -0.1,
        w: 1.65,
        d: 1.5,
        h: 1.15,
        tone: isFault ? "error" : "eval",
        lit: activeIndex === 1,
      },
      {
        id: "vault",
        stepNum: "03",
        label: "State Vault",
        valueBadge: truncateBadge(vaultValueBadge, 24),
        x: 0.225,
        y: -1.4,
        w: 1.65,
        d: 1.5,
        h: 1.32,
        tone: "vault",
        lit: activeIndex === 2,
      },
      {
        id: "out",
        stepNum: "04",
        label: isFault ? "Blocked Out" : "Verified Out",
        valueBadge: truncateBadge(outValueBadge, 24),
        x: 2.075,
        y: -3.0,
        w: 1.55,
        d: 1.5,
        h: 0.96,
        tone: isFault ? "error" : "output",
        lit: activeIndex === 3,
      },
    ],
    [activeIndex, evalValueBadge, inputValueBadge, isFault, outValueBadge, vaultValueBadge]
  );

  const width = compact ? 580 : 780;
  const height = compact ? 300 : 410;

  // Hug the angled station corridor tightly with generous padding & pill headroom
  const proj = useMemo(
    () =>
      fitProjection(
        [
          corridorPoint(-7.4, -2.5, 0),
          corridorPoint(7.4, -2.5, 0),
          corridorPoint(-7.4, 2.7, 0),
          corridorPoint(7.4, 2.7, 0),
          corridorPoint(-7.4, -2.5, 1.95),
          corridorPoint(7.4, -2.5, 1.95),
          corridorPoint(0, -1.0, 2.3),
        ],
        width,
        height,
        { pad: compact ? 28 : 34, headroom: compact ? 28 : 34, azimuth: 45, elevation: 26 }
      ),
    [width, height, compact]
  );

  const { gridPath, platePath } = useMemo(() => {
    const lines: string[] = [];
    for (let u = -7; u <= 7; u += 1.4) {
      lines.push(pathOf([iso(corridorPoint(u, -2.4, 0), proj), iso(corridorPoint(u, 2.4, 0), proj)]));
    }
    for (let s = -2.4; s <= 2.41; s += 1.2) {
      lines.push(pathOf([iso(corridorPoint(-7, s, 0), proj), iso(corridorPoint(7, s, 0), proj)]));
    }
    const corners = [
      iso(corridorPoint(-7, -2.4, 0), proj),
      iso(corridorPoint(7, -2.4, 0), proj),
      iso(corridorPoint(7, 2.4, 0), proj),
      iso(corridorPoint(-7, 2.4, 0), proj),
    ];
    return {
      gridPath: lines.join(""),
      platePath: pathOf(corners, true),
    };
  }, [proj]);

  const activeCaptionPlain = useMemo(() => {
    if (artifact?.autopsy) return artifact.autopsy.whatPlain;
    if (sceneModel?.caption) return sceneModel.caption;
    if (pipeline?.summaryText) return pipeline.summaryText;
    const subgoal = bestSol?.subgoals[0];
    if (subgoal) return subgoal.plainWhy;
    return `Traces \`${problem.entryFunction ?? "solution"}()\` from input \`${inputChip}\` toward \`${expectedChip}\`.`;
  }, [artifact, bestSol, expectedChip, inputChip, pipeline, problem.entryFunction, sceneModel]);

  const activeCaptionStory = useMemo(() => {
    if (artifact?.autopsy) return artifact.autopsy.whatStory;
    if (sceneModel?.caption) return sceneModel.caption;
    if (pipeline?.summaryText) return pipeline.summaryText;
    const subgoal = bestSol?.subgoals[0];
    if (subgoal) return subgoal.storyWhy;
    return `Follows \`${problem.entryFunction ?? "solution"}()\` across all four drafting stations from \`${inputChip}\` to \`${expectedChip}\`.`;
  }, [artifact, bestSol, expectedChip, inputChip, pipeline, problem.entryFunction, sceneModel]);

  const activeStageLabel =
    pipeline?.stages.find((s) => s.status === "failed" || s.status === "active")?.title ??
    (isReturn ? "RETURN" : "CAD FLOW");

  const statusTag = isFault
    ? `Fault · L${artifact?.autopsy?.line ?? sceneModel?.cleanLine ?? 1}`
    : effectiveTotal > 0
      ? `Step ${effectiveStep + 1} / ${effectiveTotal} · ${activeStageLabel}`
      : `Example 1 Flow · ${bestSol?.complexity.time ?? "O(N)"}`;

  const renderToolbar = (inModal: boolean) => (
    <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2">
      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
        <span
          className="inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-semibold tabular-nums"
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

      <div className="flex flex-wrap items-center gap-1.5">
        <div
          role="group"
          aria-label="CAD zoom level"
          className="inline-flex items-center rounded-md border p-0.5"
          style={{
            backgroundColor: pal.bgSurface,
            borderColor: pal.borderSubtle,
          }}
        >
          <ZoomIn className="mx-1 h-3 w-3 shrink-0" style={{ color: pal.inkMuted }} aria-hidden="true" />
          {(
            [
              { id: "fit", label: "Fit" },
              { id: "125", label: "125%" },
              { id: "150", label: "150%" },
            ] as const
          ).map((z) => {
            const active = zoom === z.id;
            return (
              <button
                key={z.id}
                type="button"
                aria-pressed={active}
                onClick={() => setZoom(z.id)}
                className="btn-tactile rounded px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors"
                style={{
                  backgroundColor: active ? pal.accentPrimary : "transparent",
                  color: active ? pal.accentPrimaryInk : pal.inkSecondary,
                }}
              >
                {z.label}
              </button>
            );
          })}
        </div>

        {inModal ? (
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => setExpanded(false)}
            aria-label="Close expanded CAD view"
            className="btn-tactile inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold"
            style={{
              backgroundColor: pal.bgSurface,
              borderColor: pal.borderControl,
              color: pal.inkPrimary,
            }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Close</span>
          </button>
        ) : (
          <button
            ref={expandBtnRef}
            type="button"
            onClick={() => setExpanded(true)}
            className="btn-tactile inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold"
            style={{
              backgroundColor: pal.bgSurface,
              borderColor: pal.borderControl,
              color: pal.inkPrimary,
            }}
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Expand Full CAD</span>
          </button>
        )}
      </div>
    </div>
  );

  const footerNode = (
    <VisualExplanationFooter
      title="Isometric Flow CAD"
      depth={depth}
      voice={voice}
      whatPlain={activeCaptionPlain}
      whatStory={activeCaptionStory}
      liveMetricLabel="Active station"
      liveMetricValue={`${stations[activeIndex]?.stepNum} · ${stations[activeIndex]?.label}`}
      beginnerTip="Read from left to right: 01 receives the input, 02 calculates each line, 03 holds stored data, and 04 sends back the answer."
      whyThisViewHelps="Separating work into four architectural stations shows immediately whether the current line is computing, storing state, or returning."
      deepNote={`Pattern \`${problem.patternTag}\` runs in \`${bestSol?.complexity.time ?? "O(N)"}\` time / \`${bestSol?.complexity.space ?? "O(N)"}\` space with \`${memFlow?.heapObjects.length ?? 0}\` active heap object(s).`}
    />
  );

  return (
    <div
      data-testid="paper-cad-explainer"
      data-engine="paper_cad"
      data-theme={theme}
      style={{
        backgroundColor: pal.bgSurface,
        borderColor: pal.borderSubtle,
        color: pal.inkPrimary,
      }}
      className="flex flex-col overflow-hidden rounded-xl border"
    >
      {/* Crisp Full-Frame Isometric Blueprint Canvas */}
      <div className="p-2.5 sm:p-3.5" style={{ backgroundColor: pal.stageBg }}>
        {renderToolbar(false)}
        <div
          className={
            zoom === "fit"
              ? "overflow-hidden rounded-lg border"
              : "overflow-auto rounded-lg border"
          }
          style={{
            borderColor: pal.borderSubtle,
            backgroundColor: pal.stageBg,
          }}
        >
          <CadBlueprintSvg
            instanceId={`${instanceUid}-inline`}
            width={width}
            height={height}
            proj={proj}
            gridPath={gridPath}
            platePath={platePath}
            stations={stations}
            activeIndex={activeIndex}
            isFault={isFault}
            isDark={isDark}
            pal={pal}
            problemTitle={problem.title}
            reducedMotion={reducedMotion}
            zoom={zoom}
          />
        </div>
      </div>

      {footerNode}

      {/* Full-Viewport Expanded CAD Blueprint Modal */}
      {expanded ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={modalTitleId}
          data-testid="paper-cad-fullscreen-modal"
          data-theme={theme}
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpanded(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-6"
        >
          <div
            className="flex max-h-[94vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-2xl border shadow-2xl"
            style={{
              backgroundColor: pal.bgSurface,
              borderColor: pal.borderControl,
              color: pal.inkPrimary,
            }}
          >
            <div
              className="border-b px-4 py-3"
              style={{
                backgroundColor: pal.bgInset,
                borderColor: pal.borderSubtle,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                <h2 id={modalTitleId} className="text-sm font-bold sm:text-base" style={{ color: pal.inkPrimary }}>
                  {problem.title} — Expanded Isometric Flow CAD
                </h2>
                <span className="font-mono text-[11px]" style={{ color: pal.inkMuted }}>
                  Press Esc to close
                </span>
              </div>
              {renderToolbar(true)}
            </div>

            <div
              className="flex-1 overflow-auto p-3 sm:p-6"
              style={{ backgroundColor: pal.stageBg }}
            >
              <CadBlueprintSvg
                instanceId={`${instanceUid}-modal`}
                width={width}
                height={height}
                proj={proj}
                gridPath={gridPath}
                platePath={platePath}
                stations={stations}
                activeIndex={activeIndex}
                isFault={isFault}
                isDark={isDark}
                pal={pal}
                problemTitle={problem.title}
                reducedMotion={reducedMotion}
                zoom={zoom}
                inModal
              />
            </div>

            {footerNode}
          </div>
        </div>
      ) : null}
    </div>
  );
}
