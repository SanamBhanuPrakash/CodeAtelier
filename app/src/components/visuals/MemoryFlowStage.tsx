"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  HardDrive,
  Link2,
  Play,
  Recycle,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import type { CompiledEventsArtifact, WorkbenchProblem } from "@/lib/schemas";
import type { MaterializedStep } from "@/lib/stepper-store";
import { deriveMemoryFlowModel } from "@/lib/trace-narration";

export interface MemoryFlowStageProps {
  artifact: CompiledEventsArtifact | null;
  snapshot: MaterializedStep | null;
  prevSnapshot: MaterializedStep | null;
  problem: WorkbenchProblem;
  voice: "story" | "plain";
  theme?: "light" | "dark" | undefined;
  hoveredEntityId: string | null;
  onHoverEntity: (entityId: string | null) => void;
  onRunTrace: () => void;
  onInspectAutopsy?: (() => void) | undefined;
  onLoadFix?: (() => void) | undefined;
}

interface WireCoord {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: "active_write" | "active_read" | "alias" | "normal";
  label: string;
  lit: boolean;
}

export function MemoryFlowStage({
  artifact,
  snapshot,
  prevSnapshot,
  problem,
  voice,
  theme = "light",
  hoveredEntityId,
  onHoverEntity,
  onRunTrace,
  onInspectAutopsy,
  onLoadFix,
}: MemoryFlowStageProps) {
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const sourceRefs = useRef<Map<string, HTMLElement>>(new Map());
  const targetRefs = useRef<Map<string, HTMLElement>>(new Map());
  const [wireCoords, setWireCoords] = useState<WireCoord[]>([]);
  const [svgSize, setSvgSize] = useState<{ w: number; h: number }>({ w: 600, h: 320 });

  const flow = useMemo(
    () => deriveMemoryFlowModel(prevSnapshot, snapshot, artifact, voice),
    [prevSnapshot, snapshot, artifact, voice]
  );

  // Measure Stack binding -> Heap card endpoints smoothly on frame/resize changes
  useLayoutEffect(() => {
    const measure = () => {
      const arena = arenaRef.current;
      if (!arena) return;
      const arenaRect = arena.getBoundingClientRect();
      if (arenaRect.width < 40 || arenaRect.height < 40) return;

      const next: WireCoord[] = [];
      for (const w of flow.wires) {
        const srcEl = sourceRefs.current.get(`${w.fromFrameId}:${w.fromVar}`);
        const dstEl = targetRefs.current.get(w.toObjId);
        if (!srcEl || !dstEl) continue;
        const sr = srcEl.getBoundingClientRect();
        const dr = dstEl.getBoundingClientRect();
        const exactVarKey = `var:${w.fromFrameId}:${w.fromVar}`;
        const exactRawKey = `${w.fromFrameId}:${w.fromVar}`;
        const isEntityLit =
          hoveredEntityId !== null &&
          (hoveredEntityId === w.toObjId ||
            hoveredEntityId === exactVarKey ||
            hoveredEntityId === exactRawKey);
        const sideBySide = dr.left > sr.right - 8;
        const x1 = sideBySide ? sr.right - arenaRect.left : sr.left + sr.width * 0.5 - arenaRect.left;
        const y1 = sideBySide ? sr.top + sr.height / 2 - arenaRect.top : sr.bottom - arenaRect.top;
        const x2 = sideBySide ? dr.left - arenaRect.left : dr.left + dr.width * 0.5 - arenaRect.left;
        const y2 = sideBySide ? dr.top + Math.min(28, dr.height / 2) - arenaRect.top : dr.top - arenaRect.top;
        next.push({
          id: w.id,
          x1,
          y1,
          x2,
          y2,
          kind: w.kind,
          label: w.label,
          lit: isEntityLit || w.kind === "active_write" || w.kind === "alias",
        });
      }
      setSvgSize({ w: Math.round(arenaRect.width), h: Math.round(arenaRect.height) });
      setWireCoords(next);
    };

    const raf = window.requestAnimationFrame(measure);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro && arenaRef.current) ro.observe(arenaRef.current);
    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [flow, hoveredEntityId]);

  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const isDark = theme === "dark";
  const stageBgClass = isDark ? "blueprint-stage border-[#1E2A45]" : "blueprint-stage-paper border-[var(--line)]";
  const isFault = Boolean(artifact?.autopsy) || snapshot?.event === "exception";

  return (
    <div
      data-testid="ds2d-view"
      className={`rounded-xl border overflow-hidden ${stageBgClass}`}
    >
      {/* Top Architecture Telemetry Ribbon */}
      <div
        data-testid="memory-flow-view"
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b text-xs ${
          isDark ? "border-[#1E2A45] bg-[#0F1629]/95 text-[#F1F5F9]" : "border-[var(--line)] bg-[var(--surface)]/95 text-[var(--ink)]"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono-code text-[11px] font-bold ${
              isFault
                ? "bg-[var(--viz-error-btn)] text-white"
                : snapshot
                  ? "bg-[#1D4ED8] text-white"
                  : "bg-[var(--surface-2)] text-[var(--ink-2)] border border-[var(--line-control)]"
            }`}
          >
            <Link2 className="h-3 w-3" />
            <span>{isFault ? "FAULT" : snapshot ? `L${snapshot.cleanLine} STACK ↔ HEAP` : "MEMORY FLOW"}</span>
          </span>
          <h2 className="font-semibold truncate text-xs sm:text-sm" title={problem.title}>
            {problem.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {snapshot ? (
            <div className="flex items-center gap-1.5 font-mono-code text-[11px]">
              <span className="rounded border border-[var(--line-control)] bg-[var(--surface-2)] px-2 py-0.5 tabular-nums text-[var(--ink)]">
                Heap: {(flow.tracedBytes / 1024).toFixed(1)} KB ({flow.heapObjects.length} obj)
              </span>
              <span className="hidden sm:inline rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 tabular-nums text-[var(--ink-2)]">
                Peak: {(flow.peakBytes / 1024).toFixed(1)} KB
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={onRunTrace}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-[var(--ember-btn)] px-3 py-1 text-xs font-semibold text-white"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Run &amp; Animate</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Stack -> Reference Wires -> Heap Canvas */}
      <div ref={arenaRef} className="relative p-3 sm:p-4 min-h-[300px]">
        {!snapshot ? (
          <div className="rounded-xl border border-dashed border-[var(--line-control)] bg-[var(--surface)]/80 p-6 text-center space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--viz-ptr-a)]">
              <Cpu className="h-4 w-4" />
              <span>How Python Memory Flow Works</span>
              <ArrowRight className="h-3.5 w-3.5" />
              <HardDrive className="h-4 w-4" />
            </div>
            <p className="text-xs text-[var(--ink-2)] max-w-lg mx-auto">
              {flow.caption}
            </p>
            {isFault && onInspectAutopsy ? (
              <div className="flex justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onInspectAutopsy}
                  className="btn-tactile rounded-full bg-[var(--viz-error-btn)] px-3 py-1 text-xs font-semibold text-white"
                >
                  Open Error Autopsy
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <>
            {/* Live Reference Pointer Overlay SVG */}
            <svg
              aria-hidden="true"
              width={svgSize.w}
              height={svgSize.h}
              className="pointer-events-none block absolute inset-0 z-10 overflow-visible"
            >
              {wireCoords.map((w) => {
                const horizontal = Math.abs(w.x2 - w.x1) >= 24;
                const span = Math.max(36, Math.abs(w.x2 - w.x1) * 0.5);
                const vspan = Math.max(24, Math.abs(w.y2 - w.y1) * 0.45);
                const d = horizontal
                  ? `M ${w.x1} ${w.y1} C ${w.x1 + span} ${w.y1}, ${w.x2 - span} ${w.y2}, ${w.x2} ${w.y2}`
                  : `M ${w.x1} ${w.y1} C ${w.x1} ${w.y1 + vspan}, ${w.x2} ${w.y2 - vspan}, ${w.x2} ${w.y2}`;
                const stroke =
                  w.kind === "active_write"
                    ? "#F59E0B"
                    : w.kind === "alias"
                      ? "#A855F7"
                      : w.kind === "active_read"
                        ? "#3B82F6"
                        : isDark
                          ? "#6B93F5"
                          : "#1D4ED8";
                return (
                  <g key={w.id} opacity={hoveredEntityId && !w.lit ? 0.25 : 0.92}>
                    <path
                      d={d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={w.lit ? 2.4 : 1.6}
                      strokeDasharray={w.kind === "alias" || w.kind === "active_write" ? "6 4" : undefined}
                      className={w.lit && !reducedMotion ? "viz-arc-animated" : ""}
                    />
                    <circle cx={w.x1} cy={w.y1} r={3.5} fill={stroke} />
                    <polygon
                      points={`${w.x2},${w.y2} ${w.x2 - 8},${w.y2 - 4} ${w.x2 - 8},${w.y2 + 4}`}
                      fill={stroke}
                    />
                    {w.lit ? (
                      <g transform={`translate(${(w.x1 + w.x2) / 2}, ${(w.y1 + w.y2) / 2 - 10})`}>
                        <rect x="-26" y="-8" width="52" height="14" rx="4" fill={stroke} />
                        <text x="0" y="2" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="700" fontFamily="monospace">
                          {w.label.slice(0, 10)}
                        </text>
                      </g>
                    ) : null}
                  </g>
                );
              })}
            </svg>

            {/* Two-Column Spatial Grid (Stack Frames Left | Heap Containers Right) */}
            <div className="relative z-20 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              {/* LEFT: CALL STACK FRAMES (5 cols) */}
              <div className="md:col-span-5 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                  <span className="inline-flex items-center gap-1">
                    <Cpu className="h-3.5 w-3.5 text-[var(--viz-ptr-a)]" />
                    Call Stack ({flow.stackFrames.length})
                  </span>
                  <span>Names &amp; id() Tags</span>
                </div>

                {[...flow.stackFrames].reverse().map((frame) => (
                  <div
                    key={frame.frameId}
                    className={`rounded-xl border p-2.5 transition-colors ${
                      frame.isActiveTop
                        ? "border-[var(--ember)] bg-[var(--surface)] shadow-sm"
                        : "border-[var(--line)] bg-[var(--surface-2)] opacity-90"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs pb-1.5 mb-2 border-b border-[var(--line)]">
                      <span className="font-mono-code font-bold text-[var(--ink)]">{frame.name}</span>
                      <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-2)]">L{frame.line}</span>
                    </div>

                    {frame.bindings.length === 0 ? (
                      <p className="text-[11px] italic text-[var(--ink-2)]">Empty local frame</p>
                    ) : (
                      <div className="space-y-1.5">
                        {frame.bindings.map((b) => {
                          const entityKey = b.targetHeapId ?? `var:${frame.frameId}:${b.varName}`;
                          const isLit = hoveredEntityId === entityKey || hoveredEntityId === b.targetHeapId;
                          return (
                            <div
                              key={`${frame.frameId}:${b.varName}`}
                              ref={(el) => {
                                const k = `${frame.frameId}:${b.varName}`;
                                if (el) sourceRefs.current.set(k, el);
                                else sourceRefs.current.delete(k);
                              }}
                              onMouseEnter={() => onHoverEntity(b.targetHeapId ?? entityKey)}
                              onMouseLeave={() => onHoverEntity(null)}
                              className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-xs transition-all ${
                                b.isRetVal
                                  ? "border-[var(--viz-done)] bg-[var(--surface-2)]"
                                  : isLit || b.changed
                                    ? "border-[var(--ember)] bg-[var(--ember-soft)]"
                                    : "border-[var(--line)] bg-[var(--bg)]"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`font-mono-code font-bold truncate ${
                                    b.isRetVal ? "text-[var(--viz-done)]" : "text-[var(--ink)]"
                                  }`}
                                >
                                  {b.varName}
                                </span>
                                {b.isAlias ? (
                                  <span className="rounded bg-[#7E22CE] px-1 py-0.2 text-[9px] font-bold text-white">
                                    ALIAS
                                  </span>
                                ) : null}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0 font-mono-code text-[11px]">
                                {b.targetHeapId ? (
                                  <span className="rounded border border-[var(--line-control)] bg-[var(--surface-2)] px-1.5 py-0.2 text-[10px] font-semibold text-[var(--viz-ptr-a)]">
                                    → {b.targetHeapId.replace(/^str:f_\d+_[^_]+_\d+:/, "str:")}
                                  </span>
                                ) : (
                                  <>
                                    <span className="font-semibold text-[var(--ink)] truncate max-w-[14ch]">
                                      {b.displayVal}
                                    </span>
                                    {b.scalarId ? (
                                      <span className="text-[9px] text-[var(--ink-2)]" title="CPython object id() address">
                                        {b.scalarId.slice(-5)}
                                      </span>
                                    ) : null}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}

                {/* GC Released Notification Chips */}
                {flow.releasedObjects.length > 0 ? (
                  <div className="rounded-lg border border-[var(--viz-done)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] flex items-center gap-1.5 text-[var(--viz-done)] font-mono-code">
                    <Recycle className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      GC Reclaimed {flow.releasedObjects.map((r) => `${r.objId} (${r.reason})`).join(", ")}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* CENTER GAP ON DESKTOP FOR REFERENCE WIRES (1 col) */}
              <div className="hidden md:block md:col-span-1" />

              {/* RIGHT: LIVE HEAP OBJECTS, SLOTS & HASH VAULTS (6 cols) */}
              <div className="md:col-span-6 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                  <span className="inline-flex items-center gap-1">
                    <HardDrive className="h-3.5 w-3.5 text-[var(--ember)]" />
                    Heap Objects ({flow.heapObjects.length})
                  </span>
                  <span>Values, Pointers &amp; Refcounts</span>
                </div>

                {flow.heapObjects.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--line-control)] bg-[var(--surface)]/80 p-4 text-xs text-[var(--ink-2)]">
                    Scalar numbers and booleans live cleanly on the Stack. Mutable `list`, `dict`, `set`, and indexed `str` objects appear here with live reference arrows.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {flow.heapObjects.map((obj) => {
                      const isLit = hoveredEntityId === obj.objId || hoveredEntityId === obj.entityId;
                      return (
                        <div
                          key={obj.objId}
                          ref={(el) => {
                            if (el) targetRefs.current.set(obj.objId, el);
                            else targetRefs.current.delete(obj.objId);
                          }}
                          onMouseEnter={() => onHoverEntity(obj.objId)}
                          onMouseLeave={() => onHoverEntity(null)}
                          className={`rounded-xl border p-2.5 transition-all ${
                            obj.isMutated
                              ? "border-[var(--viz-compare)] bg-[var(--surface)] shadow-sm"
                              : obj.isAliased
                                ? "border-[#9333EA] bg-[var(--surface)] shadow-sm"
                                : isLit
                                  ? "living-ink-active border-[var(--ember)] bg-[var(--surface)]"
                                  : "border-[var(--line)] bg-[var(--surface)]"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-mono-code mb-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-bold text-[var(--viz-ptr-a)]">{obj.objId.replace(/^str:f_\d+_[^_]+_\d+:/, "str:")}</span>
                              <span className="rounded bg-[var(--surface-2)] border border-[var(--line)] px-1.5 py-0.2 text-[10px] text-[var(--ink-2)]">
                                {obj.pyType}
                              </span>
                              {obj.isMutated ? (
                                <span className="rounded bg-[#D97706] px-1.5 py-0.2 text-[9px] font-bold text-white">
                                  MUTATED
                                </span>
                              ) : null}
                            </div>

                            <span
                              className={`rounded-full px-2 py-0.2 text-[10px] font-bold ${
                                obj.isAliased
                                  ? "bg-[#7E22CE] text-white"
                                  : "bg-[var(--surface-2)] border border-[var(--line-control)] text-[var(--ink-2)]"
                              }`}
                              title="Active Stack reference count pointing to this Heap object"
                            >
                              refs: ×{obj.refCount} ({obj.ownerNames.join(", ")})
                            </span>
                          </div>

                          {/* Sequence Cell Strip with Live Gliding Pointers */}
                          {obj.cells ? (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {obj.cells.map((cell) => {
                                const ptrA = obj.pointers?.find((p) => p.slot === "A" && p.index === cell.index);
                                const ptrB = obj.pointers?.find((p) => p.slot === "B" && p.index === cell.index);
                                return (
                                  <div key={cell.index} className="flex flex-col items-center">
                                    {ptrA ? (
                                      <span className="mb-0.5 rounded bg-[#1D4ED8] px-1 py-0.2 font-mono-code text-[9px] font-bold text-white">
                                        {ptrA.varName}▼
                                      </span>
                                    ) : null}
                                    {ptrB ? (
                                      <span className="mb-0.5 rounded bg-[#BE185D] px-1 py-0.2 font-mono-code text-[9px] font-bold text-white">
                                        {ptrB.varName}▼
                                      </span>
                                    ) : null}
                                    <div
                                      className={`min-w-[34px] rounded-md border px-2 py-1 text-center font-mono-code text-xs font-bold ${
                                        ptrA
                                          ? "border-[#2563EB] bg-[var(--ember-soft)] text-[var(--ink)]"
                                          : ptrB
                                            ? "border-[#DB2777] bg-[var(--surface-2)] text-[var(--ink)]"
                                            : "border-[var(--line-control)] bg-[var(--bg)] text-[var(--ink)]"
                                      }`}
                                    >
                                      {cell.label}
                                    </div>
                                    <span className="mt-0.5 font-mono-code text-[9px] text-[var(--ink-2)]">[{cell.index}]</span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : obj.entries ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                              {obj.entries.length === 0 ? (
                                <span className="text-[11px] italic text-[var(--ink-2)] font-mono-code">{"{} empty hash table"}</span>
                              ) : (
                                obj.entries.map((ent, idx) => (
                                  <div
                                    key={`${ent.key}-${idx}`}
                                    className="flex items-center justify-between gap-1 rounded-md border border-[var(--line-control)] bg-[var(--bg)] px-2 py-1 font-mono-code text-[11px]"
                                  >
                                    <span className="font-bold text-[var(--viz-ptr-a)] truncate">{ent.key}</span>
                                    <span className="text-[var(--ink-2)]">→</span>
                                    <span className="font-bold text-[var(--viz-done)] truncate">{ent.value}</span>
                                  </div>
                                ))
                              )}
                            </div>
                          ) : (
                            <div className="font-mono-code text-xs text-[var(--ink)] break-all">{obj.preview}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bottom Live Narration / Fault Repair / Stdout Strip */}
      {isFault && artifact?.autopsy ? (
        <div className="border-t border-[#991B1B] bg-[#450A0A]/90 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#FEE2E2]">
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 text-[#FCA5A5] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <strong className="font-mono-code text-[#FCA5A5]">
                Line {artifact.autopsy.line} ({artifact.autopsy.exceptionType}):
              </strong>{" "}
              <span>{voice === "story" ? artifact.autopsy.titleStory : artifact.autopsy.titlePlain}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onInspectAutopsy ? (
              <button
                type="button"
                onClick={onInspectAutopsy}
                className="btn-tactile rounded-full border border-[#FCA5A5] px-2.5 py-1 font-semibold text-[#FEE2E2]"
              >
                Why It Failed
              </button>
            ) : null}
            {onLoadFix ? (
              <button
                type="button"
                onClick={onLoadFix}
                className="btn-tactile inline-flex items-center gap-1 rounded-full bg-[var(--viz-done-btn)] px-3 py-1 font-semibold text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Animate Clean Python Fix</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="border-t border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs space-y-1">
          <div className="flex items-center gap-1.5 text-[var(--ink)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--ember)] shrink-0" />
            <span className="truncate font-medium">{flow.caption}</span>
          </div>
          {snapshot && snapshot.stdoutSoFar ? (
            <div className="flex items-center gap-2 rounded border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 font-mono-code text-[11px] text-[var(--viz-done)]">
              <Terminal className="h-3 w-3 shrink-0" />
              <span className="truncate">stdout: {snapshot.stdoutSoFar.trim().replace(/\r?\n/g, " | ")}</span>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
