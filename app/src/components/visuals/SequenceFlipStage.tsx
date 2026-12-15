"use client";

import React from "react";
import { ArrowRight, Layers, Play } from "lucide-react";
import type { StepVisualSceneModel } from "@/lib/trace-narration";

export interface SequenceFlipStageProps {
  sceneModel: StepVisualSceneModel | null;
  problemTitle: string;
  onRunTrace: () => void;
  onHoverEntity?: ((entityId: string | null) => void) | undefined;
}

/**
 * Engine 05: 2D Sequence, Pointer Calipers & Hash Bucket FLIP Stage.
 * Dedicated structural sequence + pointer inspector, cleanly separated from Engine 09 Reference Wires.
 */
export function SequenceFlipStage({
  sceneModel,
  problemTitle,
  onRunTrace,
  onHoverEntity,
}: SequenceFlipStageProps) {
  if (!sceneModel) {
    return (
      <div
        data-testid="sequence-flip-stage"
        className="rounded-xl border border-dashed border-[var(--line-control)] bg-[var(--surface)] p-6 text-center space-y-2.5"
      >
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--ember)]">
          <Layers className="h-4 w-4" />
          <span>2D Pointer Calipers &amp; Bucket Stage</span>
        </div>
        <p className="text-xs text-[var(--ink-2)] max-w-md mx-auto">
          Trace <strong>{problemTitle}</strong> to watch indexed sequences, gliding pointer calipers (<code>i</code>, <code>j</code>, <code>l</code>, <code>r</code>), and O(1) hash map buckets synchronize step by step.
        </p>
        <button
          type="button"
          onClick={onRunTrace}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-[var(--ember-btn)] px-3.5 py-1.5 text-xs font-semibold text-white"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Run &amp; Animate</span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="sequence-flip-stage"
      data-engine="flow_2d_exact"
      className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 space-y-3"
    >
      {/* Active Caption + Line Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="rounded bg-[#1D4ED8] px-2 py-0.5 font-mono-code text-[11px] font-bold text-white">
            L{sceneModel.cleanLine}
          </span>
          <span className="font-medium text-[var(--ink)]">{sceneModel.caption}</span>
        </div>
        <code className="rounded bg-[var(--surface-2)] px-2 py-0.5 font-mono-code text-[11px] text-[var(--ink-2)]">
          {sceneModel.codeLineText.trim() || sceneModel.event}
        </code>
      </div>

      {/* Sequences with Gliding Pointer Caliper Tracks */}
      {sceneModel.sequences.length > 0 ? (
        <div className="space-y-2.5">
          {sceneModel.sequences.slice(0, 3).map((seq) => {
            const ptrByIndex = new Map<number, typeof seq.pointers>();
            seq.pointers.forEach((p) => {
              const list = ptrByIndex.get(p.index) ?? [];
              list.push(p);
              ptrByIndex.set(p.index, list);
            });

            return (
              <div
                key={seq.key}
                onMouseEnter={() => onHoverEntity?.(seq.entityId)}
                onMouseLeave={() => onHoverEntity?.(null)}
                className="rounded-lg border border-[var(--line-control)] bg-[var(--bg)] p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between font-mono-code text-[11px]">
                  <span className="font-bold text-[var(--viz-ptr-a)]">
                    {seq.name} <span className="text-[var(--ink-2)] font-normal">({seq.kind}[{seq.cells.length}])</span>
                  </span>
                  {seq.pointers.length > 0 ? (
                    <span className="text-[10px] text-[var(--ink-2)]">
                      Active Pointers:{" "}
                      {seq.pointers.map((p) => `${p.varName}=${p.index}`).join(", ")}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {seq.cells.slice(0, 20).map((cell) => {
                    const ptrs = ptrByIndex.get(cell.index) ?? [];
                    const hasPtrA = ptrs.some((p) => p.slot === "A");
                    const hasPtrB = ptrs.some((p) => p.slot === "B");
                    return (
                      <div key={cell.index} className="flex flex-col items-center min-w-[44px] transition-transform duration-150">
                        <div className="h-4 flex items-center gap-0.5 text-[9px] font-mono-code font-bold">
                          {ptrs.map((p) => (
                            <span
                              key={p.varName}
                              className={`rounded px-1 text-white ${
                                p.slot === "A" ? "bg-[var(--viz-ptr-a)]" : "bg-[#B83D00]"
                              }`}
                            >
                              {p.varName}
                            </span>
                          ))}
                        </div>
                        <div
                          className={`mt-0.5 flex h-9 min-w-[44px] items-center justify-center rounded-lg border px-2 font-mono-code text-xs font-bold tabular-nums transition-colors ${
                            hasPtrA
                              ? "border-[var(--viz-ptr-a)] bg-[var(--surface)] shadow-xs text-[var(--viz-ptr-a)]"
                              : hasPtrB
                                ? "border-[var(--ember)] bg-[var(--ember-soft)] text-[var(--ember)]"
                                : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink)]"
                          }`}
                        >
                          {cell.label}
                        </div>
                        <span className="mt-0.5 font-mono-code text-[9px] text-[var(--ink-2)]">
                          [{cell.index}]
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Dictionaries / Hash Vault Buckets + Active Scalars Side-by-Side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5 space-y-1.5">
          <div className="font-mono-code text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
            Hash Maps &amp; Lookup Buckets
          </div>
          {sceneModel.dicts.length === 0 ? (
            <p className="text-xs text-[var(--ink-2)]">No dictionary state populated on this frame.</p>
          ) : (
            sceneModel.dicts.slice(0, 2).map((d) => (
              <div key={d.key} className="space-y-1">
                <div className="font-mono-code text-[11px] font-bold text-[#7E22CE] dark:text-[#C084FC]">
                  {d.name} ({d.entries.length} entries)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {d.entries.length === 0 ? (
                    <span className="font-mono-code text-[11px] text-[var(--ink-2)]">{"{}"} empty</span>
                  ) : (
                    d.entries.slice(0, 12).map((ent) => (
                      <span
                        key={ent.key}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--line-control)] bg-[var(--surface)] px-2 py-0.5 font-mono-code text-[11px]"
                      >
                        <strong className="text-[var(--ink)]">{ent.key}</strong>
                        <ArrowRight className="h-2.5 w-2.5 text-[var(--ink-2)]" />
                        <span className="text-[var(--viz-done)] font-semibold">{ent.value}</span>
                      </span>
                    ))
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5 space-y-1.5">
          <div className="font-mono-code text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
            Scalar Registers ({sceneModel.scalars.length})
          </div>
          {sceneModel.scalars.length === 0 ? (
            <p className="text-xs text-[var(--ink-2)]">No active scalar registers yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {sceneModel.scalars.slice(0, 10).map((sc) => (
                <div
                  key={sc.name}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 font-mono-code text-[11px]"
                >
                  <span className="text-[var(--ink-2)]">{sc.name}</span>
                  <span className="font-bold text-[var(--ink)]">= {sc.display}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
