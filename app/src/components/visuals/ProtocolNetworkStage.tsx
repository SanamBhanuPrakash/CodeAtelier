"use client";

import React, { useMemo, useState } from "react";
import { GitCommitHorizontal, Network } from "lucide-react";
import type { ExplanationDepth } from "@/lib/explanation-engine";
import type { CompiledEventsArtifact, WorkbenchProblem } from "@/lib/schemas";
import type { MaterializedStep } from "@/lib/stepper-store";
import {
  deriveBlueprintFlow,
  deriveSequenceTimeline,
  extractStepSceneModel,
  type BlueprintStationId,
} from "@/lib/trace-narration";
import { SequenceDiagramView } from "./SequenceDiagramView";
import { VisualExplanationFooter } from "./VisualExplanationFooter";

export interface ProtocolNetworkStageProps {
  artifact?: CompiledEventsArtifact | null | undefined;
  snapshot?: MaterializedStep | null | undefined;
  prevSnapshot?: MaterializedStep | null | undefined;
  problem?: WorkbenchProblem | undefined;
  activeBeatIdx?: number | undefined;
  currentStepIndex?: number | undefined;
  onSeekStep?: ((stepIndex: number) => void) | undefined;
  compact?: boolean | undefined;
  voice?: "story" | "plain" | undefined;
  depth?: ExplanationDepth | undefined;
  theme?: "light" | "dark" | undefined;
}

const FRIENDLY_STATION_NAMES: Record<BlueprintStationId, string> = {
  code_laptop: "Your Code",
  alu_router: "Calculator",
  array_conveyor: "List / Array",
  dict_tower: "Hash Map",
  error_gate: "Error Guard",
};

const STATION_COORDS: Record<BlueprintStationId, { x: number; y: number }> = {
  code_laptop: { x: 105, y: 195 },
  alu_router: { x: 280, y: 125 },
  array_conveyor: { x: 470, y: 80 },
  dict_tower: { x: 470, y: 195 },
  error_gate: { x: 280, y: 225 },
};

/**
 * Protocol-Explorer Nocturnal Blueprint Network (`protocol-explorer-alpha` aesthetic).
 * Combines `[ NETWORK | SEQUENCE ]` toggle, glowing wireframe VM topology with animated travelling
 * packets (`deriveBlueprintFlow`), Right `STEP DETAILS` Payload Inspector, and docked Bottom `OPERATION FLOW` table.
 */
export function ProtocolNetworkStage({
  artifact = null,
  snapshot = null,
  prevSnapshot = null,
  problem,
  activeBeatIdx = 0,
  currentStepIndex = 0,
  onSeekStep,
  compact = false,
  voice = "plain",
  depth = "standard",
  theme = "dark",
}: ProtocolNetworkStageProps) {
  const [subMode, setSubMode] = useState<"network" | "sequence">("network");

  const prevScene = useMemo(
    () => (artifact && prevSnapshot ? extractStepSceneModel(artifact, prevSnapshot, voice) : null),
    [artifact, prevSnapshot, voice]
  );
  const curScene = useMemo(
    () => (artifact && snapshot ? extractStepSceneModel(artifact, snapshot, voice) : null),
    [artifact, snapshot, voice]
  );

  const flowModel = useMemo(
    () => deriveBlueprintFlow(prevScene, curScene, artifact),
    [prevScene, curScene, artifact]
  );

  const timelineRows = useMemo(
    () => deriveSequenceTimeline(artifact).slice(0, 60),
    [artifact]
  );

  // When rendering compact preview without trace artifact (Problem Explainer tab), synthesize clean beat edge
  const effectiveEdge = useMemo(() => {
    if (artifact) return flowModel.activeEdge;
    const sampleBeat = activeBeatIdx % 4;
    if (sampleBeat === 0) {
      return {
        id: "preview-0",
        from: "code_laptop" as const,
        to: "alu_router" as const,
        opTag: "PARSE INPUT",
        packetTitle: problem?.entryFunction ?? "solution()",
        packetDetail: problem?.asked?.inputShape.slice(0, 42) ?? "Load input args",
        kind: "compare" as const,
        active: true,
      };
    }
    if (sampleBeat === 1) {
      return {
        id: "preview-1",
        from: "alu_router" as const,
        to: "array_conveyor" as const,
        opTag: "INDEX SCAN",
        packetTitle: "Check Trap Rule",
        packetDetail: problem?.asked?.hiddenRules[0]?.clause.slice(0, 42) ?? "Validate bounds",
        kind: "read" as const,
        active: true,
      };
    }
    if (sampleBeat === 2) {
      return {
        id: "preview-2",
        from: "alu_router" as const,
        to: "dict_tower" as const,
        opTag: "STATE HASH",
        packetTitle: problem?.patternTag ?? "O(1) Lookup",
        packetDetail: "Store key -> index in constant time",
        kind: "write" as const,
        active: true,
      };
    }
    return {
      id: "preview-3",
      from: "alu_router" as const,
      to: "code_laptop" as const,
      opTag: "RETURN",
      packetTitle: "Emit Verified Match",
      packetDetail: problem?.asked?.outputShape.slice(0, 42) ?? "Return matched pair",
      kind: "return" as const,
      active: true,
    };
  }, [artifact, flowModel.activeEdge, activeBeatIdx, problem]);

  const edgeStrokeColor =
    effectiveEdge.kind === "error"
      ? "#F87171"
      : effectiveEdge.kind === "return"
        ? "#34D399"
        : effectiveEdge.kind === "write"
          ? "#F59E0B"
          : "#38BDF8";

  const fromPt = STATION_COORDS[effectiveEdge.from];
  const toPt = STATION_COORDS[effectiveEdge.to];
  const packetMidX = (fromPt.x + toPt.x) / 2;
  const packetMidY = (fromPt.y + toPt.y) / 2;

  return (
    <div
      data-testid="protocol-network-stage"
      data-engine="sequence_filmstrip"
      className="rounded-xl border border-[#1E2A45] bg-[#0A101F] text-[#F1F5F9] overflow-hidden"
    >
      {/* Top Bar with Protocol-Explorer [ NETWORK | SEQUENCE ] Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2A45] bg-[#0F1629] px-3 py-2">
        <div className="inline-flex rounded-md border border-[#23304C] bg-[#0A101F] p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setSubMode("network")}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 transition-colors ${
              subMode === "network" ? "bg-[#1D4ED8] text-white" : "text-[#94A3B8] hover:text-white"
            }`}
          >
            <Network className="h-3 w-3" />
            <span>NETWORK</span>
          </button>
          {!compact ? (
            <button
              type="button"
              onClick={() => setSubMode("sequence")}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 transition-colors ${
                subMode === "sequence" ? "bg-[#1D4ED8] text-white" : "text-[#94A3B8] hover:text-white"
              }`}
            >
              <GitCommitHorizontal className="h-3 w-3" />
              <span>SEQUENCE</span>
            </button>
          ) : null}
        </div>

        <span className="font-mono text-[10px] text-[#94A3B8]">
          {artifact ? `LINE ${flowModel.packetLine} • ${effectiveEdge.opTag}` : "DATA PACKET TOPOLOGY"}
        </span>
      </div>

      {subMode === "sequence" && !compact ? (
        <SequenceDiagramView
          artifact={artifact}
          currentStepIndex={currentStepIndex}
          onSeekStep={onSeekStep ?? (() => {})}
          voice={voice}
          depth={depth}
          theme={theme}
        />
      ) : (
        <div className="space-y-0">
          {/* Topology Grid + Right Step Details Sidebar */}
          <div className={`grid grid-cols-1 ${compact ? "" : "xl:grid-cols-12"}`}>
            {/* Nocturnal Blueprint Canvas */}
            <div className={compact ? "p-2" : "xl:col-span-8 p-2 border-b xl:border-b-0 xl:border-r border-[#1E2A45]"}>
              <svg
                viewBox="0 0 580 265"
                className="w-full h-auto"
                role="img"
                aria-label="Nocturnal Protocol Data Flow Network"
              >
                <defs>
                  <pattern id="proto-iso-grid" width="28" height="16" patternUnits="userSpaceOnUse">
                    <path d="M 14 0 L 28 8 L 14 16 L 0 8 Z" fill="none" stroke="#16213A" strokeWidth="0.8" />
                  </pattern>
                </defs>
                <rect width="580" height="265" fill="url(#proto-iso-grid)" />

                {/* Inactive Conduit Lattice */}
                {flowModel.allConduits.map((c) => {
                  const p1 = STATION_COORDS[c.from];
                  const p2 = STATION_COORDS[c.to];
                  const isActive =
                    (c.from === effectiveEdge.from && c.to === effectiveEdge.to) ||
                    (c.to === effectiveEdge.from && c.from === effectiveEdge.to);
                  return (
                    <line
                      key={c.id}
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={isActive ? edgeStrokeColor : "#233252"}
                      strokeWidth={isActive ? 2.4 : 1.25}
                      strokeDasharray="6 4"
                      className={isActive ? "viz-arc-animated" : undefined}
                    />
                  );
                })}

                {/* Active Station Wireframe Nodes */}
                {flowModel.stations.map((st) => {
                  const pt = STATION_COORDS[st.id];
                  const isEndpoint = st.id === effectiveEdge.from || st.id === effectiveEdge.to;
                  const stroke = st.errored
                    ? "#F87171"
                    : isEndpoint
                      ? edgeStrokeColor
                      : "#4F6DA8";
                  return (
                    <g key={st.id} transform={`translate(${pt.x}, ${pt.y})`}>
                      <polygon
                        points="-42,0 0,-22 42,0 0,22"
                        fill="#0F172A"
                        stroke={stroke}
                        strokeWidth={isEndpoint ? 2 : 1.2}
                      />
                      <rect
                        x={-48}
                        y={-15}
                        width={96}
                        height={28}
                        rx={5}
                        fill="#0B1222"
                        stroke={stroke}
                        strokeWidth={1.2}
                      />
                      <text
                        x={0}
                        y={-2}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight={700}
                        fontFamily="ui-sans-serif, system-ui, sans-serif"
                        fill="#F1F5F9"
                      >
                        {FRIENDLY_STATION_NAMES[st.id] ?? st.label}
                      </text>
                      <text
                        x={0}
                        y={9}
                        textAnchor="middle"
                        fontSize={7.5}
                        fontFamily="monospace"
                        fill={st.errored ? "#FCA5A5" : "#93C5FD"}
                      >
                        {st.metricBadge.slice(0, 16)}
                      </text>
                    </g>
                  );
                })}

                {/* Travelling Tagged Packet Envelope */}
                <g transform={`translate(${packetMidX}, ${packetMidY - 12})`}>
                  <rect
                    x={-58}
                    y={-21}
                    width={116}
                    height={38}
                    rx={4}
                    fill="#0F172A"
                    stroke={edgeStrokeColor}
                    strokeWidth={1.6}
                  />
                  <rect x={-58} y={-21} width={116} height={14} rx={3} fill={edgeStrokeColor} />
                  <text
                    x={0}
                    y={-11}
                    textAnchor="middle"
                    fontSize={8.5}
                    fontWeight={800}
                    fontFamily="monospace"
                    fill="#0A101F"
                  >
                    {effectiveEdge.opTag.slice(0, 18)}
                  </text>
                  <text
                    x={0}
                    y={8}
                    textAnchor="middle"
                    fontSize={8.5}
                    fontFamily="monospace"
                    fill="#F8FAFC"
                  >
                    {effectiveEdge.packetDetail.slice(0, 20)}
                  </text>
                  <circle cx={0} cy={24} r={4} fill={edgeStrokeColor} />
                </g>
              </svg>
            </div>

            {/* Right Docked `STEP DETAILS` Payload Inspector */}
            {!compact ? (
              <div className="xl:col-span-4 bg-[#0B1222] p-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between border-b border-[#1E2A45] pb-1.5">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                    STEP DETAILS
                  </span>
                  <span className="font-mono text-[10px] text-[#60A5FA]">
                    STEP {currentStepIndex + 1}/{Math.max(1, artifact?.steps.length ?? 1)}
                  </span>
                </div>

                <div className="rounded-lg border border-[#23304C] bg-[#0F172A] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span
                      className="rounded px-1.5 py-0.5 font-bold text-[#0A101F]"
                      style={{ backgroundColor: edgeStrokeColor }}
                    >
                      {effectiveEdge.opTag}
                    </span>
                    <span className="text-[#94A3B8]">
                      {FRIENDLY_STATION_NAMES[effectiveEdge.from]} &rarr; {FRIENDLY_STATION_NAMES[effectiveEdge.to]}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#E2E8F0] break-words">
                    {effectiveEdge.packetDetail}
                  </div>
                </div>

                <div className="space-y-1 font-mono text-[11px]">
                  <div className="text-[10px] uppercase tracking-wider text-[#64748B]">Active Scalars &amp; Registers</div>
                  {(curScene?.scalars ?? []).slice(0, 4).map((sc) => (
                    <div key={sc.name} className="flex justify-between border-b border-[#1E2A45]/70 py-0.5">
                      <span className="text-[#94A3B8]">{sc.name}</span>
                      <span className="text-[#34D399] font-semibold">{sc.display}</span>
                    </div>
                  ))}
                  {(!curScene || curScene.scalars.length === 0) && (
                    <div className="text-[#64748B]">Press Run &amp; Animate to inspect registers.</div>
                  )}
                </div>
              </div>
            ) : null}
          </div>

          {/* Bottom Docked `OPERATION FLOW` Telemetry Table */}
          {!compact && timelineRows.length > 0 ? (
            <div className="border-t border-[#1E2A45] bg-[#0B1222]">
              <div className="flex items-center justify-between border-b border-[#1E2A45] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                <span>OPERATION FLOW ({timelineRows.length} events shown)</span>
                <span>Click any packet row to seek</span>
              </div>
              <div className="max-h-36 overflow-y-auto font-mono text-[11px]">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#0F1629] text-[10px] text-[#64748B]">
                    <tr>
                      <th className="px-2.5 py-1">NO.</th>
                      <th className="px-2 py-1">LINE</th>
                      <th className="px-2 py-1">ROUTE</th>
                      <th className="px-2 py-1">OP</th>
                      <th className="px-2 py-1">PAYLOAD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E2A45]/60">
                    {timelineRows.map((row) => {
                      const active = row.stepIndex === currentStepIndex;
                      return (
                        <tr
                          key={row.stepIndex}
                          onClick={() => onSeekStep?.(row.stepIndex)}
                          className={`cursor-pointer transition-colors ${
                            active ? "bg-[#172554] text-white" : "hover:bg-[#0F172A] text-[#CBD5E1]"
                          }`}
                        >
                          <td className="px-2.5 py-1 tabular-nums text-[#94A3B8]">{row.stepIndex + 1}</td>
                          <td className="px-2 py-1 tabular-nums">L{row.cleanLine}</td>
                          <td className="px-2 py-1">{row.fromLane} &rarr; {row.toLane}</td>
                          <td className="px-2 py-1 font-bold text-[#F59E0B]">{row.badge}</td>
                          <td className="px-2 py-1 truncate max-w-[240px]">{row.detail}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
          {!compact ? (
            <VisualExplanationFooter
              title="Execution Bus Topology"
              depth={depth}
              voice={voice}
              liveMetricLabel="Active hop"
              liveMetricValue={`${FRIENDLY_STATION_NAMES[effectiveEdge.from]} → ${FRIENDLY_STATION_NAMES[effectiveEdge.to]}`}
              whatPlain={`At line ${flowModel.packetLine}, operation \`${effectiveEdge.opTag}\` travels from ${FRIENDLY_STATION_NAMES[effectiveEdge.from]} to ${FRIENDLY_STATION_NAMES[effectiveEdge.to]} carrying \`${effectiveEdge.packetDetail}\`.`}
              whatStory={`Think of your program like a message bus: right now a ${effectiveEdge.opTag} packet just left ${FRIENDLY_STATION_NAMES[effectiveEdge.from]} headed for ${FRIENDLY_STATION_NAMES[effectiveEdge.to]}!`}
              beginnerTip="Switch to the SEQUENCE tab above to read every message hop top-to-bottom like a chat transcript."
              whyThisViewHelps="Groups raw Python statements into hardware-like stations (Code, Calculator, List, Hash Map, Error Guard) so data movement stands out."
              deepNote={`Derived from \`deriveBlueprintFlow\` inspecting AST/line diffs and \`heapDelta\` events per frame (${timelineRows.length} rows indexed).`}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
