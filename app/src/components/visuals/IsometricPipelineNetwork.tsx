"use client";

import React, { useMemo, useState } from "react";
import { fitProjection, iso, pathOf, slabOf, castShadowPath } from "@/lib/iso-cad";
import type { BackgroundPipelineModel } from "@/lib/trace-narration";

export interface IsometricPipelineNetworkProps {
  pipeline?: BackgroundPipelineModel | null;
  voice?: "story" | "plain";
  theme?: "light" | "dark";
  compact?: boolean;
  onSelectStageId?: (stageId: string) => void;
}

interface StationSpec {
  id: string;
  code: string;
  label: string;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  metric: string;
  status: "idle" | "active" | "hot" | "done";
}

const DEFAULT_STATIONS: StationSpec[] = [
  { id: "lex_ast", code: "PARSE", label: "LEX / AST", x: -4.2, y: -1.4, w: 1.5, d: 1.5, h: 0.9, metric: "bytecode ready", status: "done" },
  { id: "frame_stack", code: "STACK", label: "FRAME STACK", x: -1.6, y: -1.4, w: 1.6, d: 1.6, h: 1.15, metric: "scope locals", status: "active" },
  { id: "alu_eval", code: "EVAL", label: "EXPR / ALU", x: 1.0, y: -1.4, w: 1.55, d: 1.55, h: 0.95, metric: "register op", status: "idle" },
  { id: "heap_alloc", code: "HEAP", label: "HEAP STORE", x: 1.0, y: 1.3, w: 1.7, d: 1.5, h: 1.2, metric: "O(N) refs", status: "idle" },
  { id: "stdout_io", code: "OUT", label: "STDOUT PIPE", x: 3.6, y: 0.0, w: 1.45, d: 1.45, h: 0.85, metric: "stream", status: "idle" },
];

/**
 * Engine 03: 30deg Isometric Architectural CAD Pipeline (`isometric-explainer` kit)
 * Vector-sharp 3-tone solid extrusion, live step hot-state highlighting, cast ground shadows,
 * leader pills, and animated weighted packet flow — zero WebGL context required!
 */
export function IsometricPipelineNetwork({
  pipeline,
  voice = "plain",
  theme = "light",
  compact = false,
  onSelectStageId,
}: IsometricPipelineNetworkProps) {
  const [selectedStation, setSelectedStation] = useState<string>("frame_stack");
  const [showLabels, setShowLabels] = useState(true);

  const width = compact ? 560 : 720;
  const height = compact ? 300 : 380;

  const stations = useMemo(() => {
    if (!pipeline?.stages?.length) return DEFAULT_STATIONS;
    return DEFAULT_STATIONS.map((base, idx) => {
      const live = pipeline.stages[idx];
      if (!live) return base;
      const stStatus: StationSpec["status"] =
        live.status === "failed" ? "hot" : live.status === "active" ? "active" : "done";
      return {
        ...base,
        label: live.title.toUpperCase(),
        metric: live.metric || (voice === "story" ? live.detailStory : live.detailPlain),
        status: stStatus,
      };
    });
  }, [pipeline, voice]);

  const projection = useMemo(
    () =>
      fitProjection(
        [
          [-4.8, -2.2, 0],
          [5.4, 2.8, 2.2],
        ],
        width,
        height,
        { pad: compact ? 22 : 34, headroom: 18, azimuth: 48, elevation: 30 }
      ),
    [width, height, compact]
  );

  // Subtle floor grid ticks along world bench
  const floorGridPath = useMemo(() => {
    const lines: string[] = [];
    for (let x = -5; x <= 5; x += 1) {
      lines.push(pathOf([iso([x, -3, 0], projection), iso([x, 3, 0], projection)]));
    }
    for (let y = -3; y <= 3; y += 1) {
      lines.push(pathOf([iso([-5, y, 0], projection), iso([5, y, 0], projection)]));
    }
    return lines.join("");
  }, [projection]);

  // Packet flow wires between stations
  const conduits = useMemo(() => {
    const links: Array<[StationSpec, StationSpec]> = [
      [stations[0]!, stations[1]!],
      [stations[1]!, stations[2]!],
      [stations[2]!, stations[3]!],
      [stations[2]!, stations[4]!],
      [stations[3]!, stations[4]!],
    ];
    return links.map(([a, b], idx) => {
      const p1 = iso([a.x + a.w / 2, a.y + a.d / 2, a.h * 0.55], projection);
      const p2 = iso([b.x + b.w / 2, b.y + b.d / 2, b.h * 0.55], projection);
      return { id: `wire-${idx}`, d: pathOf([p1, p2]) };
    });
  }, [stations, projection]);

  const activeObj = stations.find((s) => s.id === selectedStation) ?? stations[1]!;

  return (
    <div
      className={`iso iso-ink relative overflow-hidden rounded-lg border border-[var(--border-hairline)] p-3 ${
        theme === "dark" ? "bg-[#0d1017] text-slate-100" : "bg-[#faf9f5] text-[#151411]"
      }`}
      data-theme={theme}
      data-engine="isometric_cad"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wide">
            30° Axonometric Execution Bench
          </span>
          <span className="rounded border border-current/20 px-1.5 py-0.5 font-mono text-[10px] opacity-80">
            3-Tone Ink Vector CAD
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="rounded border border-current/20 px-2 py-0.5 text-[11px] font-medium hover:bg-current/5"
          >
            {showLabels ? "Hide Callouts" : "Show Callouts"}
          </button>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto block h-auto max-h-[360px] w-full"
        role="img"
        aria-label="Isometric Python execution architecture showing Parser, Frame Stack, Expression ALU, Heap Store, and Stdout"
      >
        {/* Subtle world bench lines */}
        <path
          d={floorGridPath}
          fill="none"
          stroke={theme === "dark" ? "rgba(148,163,184,0.12)" : "rgba(21,20,17,0.09)"}
          strokeWidth={0.75}
        />

        {/* Animated data packet flow wires */}
        {conduits.map((c) => (
          <g key={c.id}>
            <path
              d={c.d}
              fill="none"
              stroke={theme === "dark" ? "#334155" : "#cfc8b8"}
              strokeWidth={2}
            />
            <path
              d={c.d}
              className="iso-line"
              data-flow=""
              stroke={theme === "dark" ? "#38bdf8" : "#c2410c"}
              strokeWidth={2}
              strokeDasharray="4 7"
            />
          </g>
        ))}

        {/* Extruded 3-tone CAD solids */}
        {stations.map((st) => {
          const plan = { x: st.x, y: st.y, w: st.w, d: st.d, r: 0.14 };
          const solid = slabOf(plan, 0, st.h, projection, 6, 0.05);
          const shadow = castShadowPath(plan, 0, st.h, projection);
          const isLit = selectedStation === st.id || st.status === "active";
          const isHot = st.status === "hot";
          const [topCenterX, topCenterY] = iso([st.x + st.w / 2, st.y + st.d / 2, st.h], projection);
          const pillW = Math.max(66, st.code.length * 8 + 22);

          return (
            <g
              key={st.id}
              className={`iso-solid cursor-pointer ${isLit || isHot ? "m-ride" : "m-hi"}`}
              data-lit={isLit ? "1" : undefined}
              data-hot={isHot ? "1" : undefined}
              onClick={() => {
                setSelectedStation(st.id);
                onSelectStageId?.(st.id);
              }}
            >
              <path className="cast" d={shadow} />
              <path className="iso-fill" d={solid.fill} />
              {solid.shades.map((d, i) =>
                d ? <path key={i} className="iso-shade" data-shade={i} d={d} /> : null
              )}
              <path className="iso-top" d={solid.top} />
              {solid.bevel ? <path className="iso-line iso-bevel" d={solid.bevel} /> : null}
              <path
                className="iso-line iso-edge"
                data-tone={isLit ? "lit" : "hi"}
                d={solid.outline}
              />

              {showLabels ? (
                <g>
                  <line
                    x1={topCenterX}
                    y1={topCenterY}
                    x2={topCenterX}
                    y2={topCenterY - 22}
                    stroke={isLit ? "#c2410c" : theme === "dark" ? "#94a3b8" : "#47443c"}
                    strokeWidth={1.1}
                  />
                  <rect
                    x={topCenterX - pillW / 2}
                    y={topCenterY - 40}
                    width={pillW}
                    height={19}
                    rx={9.5}
                    fill={isLit ? "#c2410c" : theme === "dark" ? "#1e293b" : "#ffffff"}
                    stroke={isLit ? "#c2410c" : theme === "dark" ? "#475569" : "#bab4a6"}
                    strokeWidth={1}
                  />
                  <text
                    x={topCenterX}
                    y={topCenterY - 27.5}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={600}
                    fontFamily="var(--font-mono), monospace"
                    fill={isLit ? "#ffffff" : theme === "dark" ? "#f1f5f9" : "#151411"}
                  >
                    {st.code}
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}
      </svg>

      {!compact ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-current/10 bg-current/[0.03] px-3 py-2 text-xs">
          <div>
            <span className="font-mono font-semibold">{activeObj.label}: </span>
            <span className="opacity-85">
              {voice === "story"
                ? `${activeObj.metric} flows cleanly down weighted axonometric conduits to the next hardware stage.`
                : activeObj.metric}
            </span>
          </div>
          <span className="font-mono text-[10px] opacity-65">Click any station block to inspect</span>
        </div>
      ) : null}
    </div>
  );
}
