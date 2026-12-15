"use client";

import { useRef, useSyncExternalStore } from "react";
import type { CompiledEventsArtifact, MemStats, TaggedPyValue, TraceStep } from "./schemas";

export interface MaterializedFrame {
  frameId: string;
  name: string;
  line: number;
  locals: Map<string, TaggedPyValue>;
}

export interface MaterializedStep {
  step: number;
  cleanLine: number;
  event: TraceStep["event"];
  frames: MaterializedFrame[];
  heap: Map<string, TaggedPyValue>;
  stdoutSoFar: string;
  exprs: NonNullable<TraceStep["exprs"]>;
  memStats?: MemStats | undefined;
  frameVersion: number;
  stdoutVersion: number;
}

const MAX_LRU_CAPACITY = 128;

export class StepperStore {
  private artifact: CompiledEventsArtifact | null = null;
  private cache = new Map<number, MaterializedStep>();
  private keyframeSteps = new Map<number, (typeof this.artifact extends null ? never : CompiledEventsArtifact["keyframes"][number])>();
  private currentStepIndex = 0;
  private currentMaterialized: MaterializedStep | null = null;
  private listeners = new Set<() => void>();

  loadArtifact(artifact: CompiledEventsArtifact | null): void {
    this.artifact = artifact;
    this.cache.clear();
    this.keyframeSteps.clear();
    this.currentStepIndex = 0;

    if (artifact) {
      for (const kf of artifact.keyframes) {
        this.keyframeSteps.set(kf.step, kf);
      }
      this.currentMaterialized = artifact.steps.length > 0 ? this.materialize(0) : null;
    } else {
      this.currentMaterialized = null;
    }
    this.emit();
  }

  getSnapshot = (): MaterializedStep | null => {
    return this.currentMaterialized;
  };

  getStepSnapshot(targetIndex: number): MaterializedStep | null {
    if (!this.artifact || targetIndex < 0 || targetIndex >= this.artifact.steps.length) {
      return null;
    }
    return this.materialize(targetIndex);
  }

  getTotalSteps(): number {
    return this.artifact?.steps.length ?? 0;
  }

  getCurrentIndex(): number {
    return this.currentStepIndex;
  }

  getArtifact(): CompiledEventsArtifact | null {
    return this.artifact;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  seek(targetIndex: number): void {
    if (!this.artifact || this.artifact.steps.length === 0) return;
    const clamped = Math.max(0, Math.min(targetIndex, this.artifact.steps.length - 1));
    if (clamped === this.currentStepIndex && this.currentMaterialized) return;
    this.currentStepIndex = clamped;
    this.currentMaterialized = this.materialize(clamped);
    this.emit();
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }

  private lruGet(step: number): MaterializedStep | undefined {
    const hit = this.cache.get(step);
    if (!hit) return undefined;
    this.cache.delete(step);
    this.cache.set(step, hit);
    return hit;
  }

  private lruSet(step: number, val: MaterializedStep): void {
    if (this.cache.has(step)) this.cache.delete(step);
    this.cache.set(step, val);
    if (this.cache.size > MAX_LRU_CAPACITY) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) this.cache.delete(oldestKey);
    }
  }

  private materialize(targetStep: number): MaterializedStep {
    const cached = this.lruGet(targetStep);
    if (cached) return cached;

    const art = this.artifact!;
    // Find nearest precursor <= targetStep: highest cached step or floor(S/50)*50 keyframe
    const kfBase = Math.floor(targetStep / 50) * 50;
    let startStep = kfBase;
    let state: MaterializedStep | null = null;

    // Prefer a closer cached precursor between kfBase and targetStep
    for (let s = targetStep - 1; s >= kfBase; s--) {
      const hit = this.lruGet(s);
      if (hit) {
        startStep = s;
        state = hit;
        break;
      }
    }

    if (!state) {
      const kf = this.keyframeSteps.get(kfBase);
      if (kf) {
        const kfFrames: MaterializedFrame[] = kf.frames.map((f) => ({
          frameId: f.frameId,
          name: f.name,
          line: f.line,
          locals: new Map(f.locals),
        }));
        const kfHeap = new Map(kf.heap);
        const stepDef = art.steps[kfBase]!;
        state = {
          step: kfBase,
          cleanLine: stepDef.cleanLine,
          event: stepDef.event,
          frames: kfFrames,
          heap: kfHeap,
          stdoutSoFar: kf.stdoutSoFar,
          exprs: stepDef.exprs ?? [],
          memStats: stepDef.memStats,
          frameVersion: kfBase,
          stdoutVersion: kfBase,
        };
        this.lruSet(kfBase, state);
      } else {
        // Fallback empty start at step 0
        startStep = -1;
        state = {
          step: -1,
          cleanLine: 1,
          event: "step_line",
          frames: [],
          heap: new Map(art.heapInit),
          stdoutSoFar: "",
          exprs: [],
          frameVersion: 0,
          stdoutVersion: 0,
        };
      }
    }

    // Apply deltas forward from startStep + 1 to targetStep, caching intermediates
    let current = state;
    for (let s = startStep + 1; s <= targetStep; s++) {
      const delta = art.steps[s]!;
      let framesChanged = false;
      let nextFrames = current.frames;

      if (delta.frameDelta.length > 0) {
        framesChanged = true;
        // Share unchanged frame local Maps via copy-on-write instead of cloning every frame per step
        const frameMap = new Map<string, MaterializedFrame>();
        const orderedIds: string[] = [];
        const clonedLocals = new Set<string>();
        for (const f of current.frames) {
          frameMap.set(f.frameId, {
            frameId: f.frameId,
            name: f.name,
            line: f.line,
            locals: f.locals,
          });
          orderedIds.push(f.frameId);
        }

        for (const fd of delta.frameDelta) {
          if (fd.op === "pop") {
            frameMap.delete(fd.frameId);
          } else if (fd.op === "push") {
            frameMap.set(fd.frameId, {
              frameId: fd.frameId,
              name: fd.name,
              line: fd.line,
              locals: new Map(fd.localsSet ?? []),
            });
            clonedLocals.add(fd.frameId);
            if (!orderedIds.includes(fd.frameId)) orderedIds.push(fd.frameId);
          } else if (fd.op === "update") {
            const existing = frameMap.get(fd.frameId);
            if (existing) {
              existing.line = fd.line;
              const mutatesLocals = Boolean(fd.localsSet?.length || fd.localsDel?.length);
              if (mutatesLocals) {
                if (!clonedLocals.has(fd.frameId)) {
                  existing.locals = new Map(existing.locals);
                  clonedLocals.add(fd.frameId);
                }
                if (fd.localsSet) {
                  for (const [k, v] of fd.localsSet) existing.locals.set(k, v);
                }
                if (fd.localsDel) {
                  for (const k of fd.localsDel) existing.locals.delete(k);
                }
              }
            }
          }
        }
        nextFrames = orderedIds
          .map((id) => frameMap.get(id))
          .filter((x): x is MaterializedFrame => x !== undefined);
      }

      let nextHeap = current.heap;
      if (delta.heapDelta.length > 0) {
        nextHeap = new Map(current.heap);
        for (const hd of delta.heapDelta) {
          if (hd.op === "set") nextHeap.set(hd.objId, hd.value);
          else nextHeap.delete(hd.objId);
        }
      }

      const stdoutChanged = delta.stdoutDelta.length > 0;
      const nextStdout = stdoutChanged ? current.stdoutSoFar + delta.stdoutDelta : current.stdoutSoFar;

      const mat: MaterializedStep = {
        step: s,
        cleanLine: delta.cleanLine,
        event: delta.event,
        frames: nextFrames,
        heap: nextHeap,
        stdoutSoFar: nextStdout,
        exprs: delta.exprs ?? [],
        memStats: delta.memStats,
        frameVersion: framesChanged ? current.frameVersion + 1 : current.frameVersion,
        stdoutVersion: stdoutChanged ? current.stdoutVersion + 1 : current.stdoutVersion,
      };
      this.lruSet(s, mat);
      current = mat;
    }

    return current;
  }
}

export function useStepperSelector<T>(
  store: StepperStore,
  selector: (snap: MaterializedStep | null) => T,
  isEqual: (a: T, b: T) => boolean = Object.is
): T {
  const prevRef = useRef<{ initialized: boolean; value: T }>({
    initialized: false,
    value: undefined as T,
  });

  const getSelected = () => {
    const next = selector(store.getSnapshot());
    if (prevRef.current.initialized && isEqual(prevRef.current.value, next)) {
      return prevRef.current.value;
    }
    prevRef.current = { initialized: true, value: next };
    return next;
  };

  return useSyncExternalStore(store.subscribe, getSelected, () => selector(null));
}
