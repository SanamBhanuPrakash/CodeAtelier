"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { WorkbenchProblem } from "@/lib/schemas";
import type { MemoryFlowModel, StepVisualSceneModel } from "@/lib/trace-narration";

export interface ParticleAlgoStageProps {
  problem?: WorkbenchProblem | undefined;
  sceneModel?: StepVisualSceneModel | null | undefined;
  memFlow?: MemoryFlowModel | null | undefined;
  items?: string[] | undefined;
  activeIndices?: number[] | undefined;
  targetLabel?: string | undefined;
  activeBeatIdx?: number | undefined;
  theme?: "light" | "dark" | undefined;
  paused?: boolean | undefined;
  compact?: boolean | undefined;
  voice?: "story" | "plain" | undefined;
}

type FieldMode = "hash" | "pointers" | "window" | "stack" | "bsearch" | "tree_bfs" | "dp_intervals";

interface DataOrb {
  id: string;
  label: string;
  idx: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  radius: number;
  lit: boolean;
  tone: "primary" | "partner" | "dim" | "bucket";
}

interface FluxSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hue: string;
}

function resolveFieldMode(patternTag: string): FieldMode {
  const lower = patternTag.toLowerCase();
  if (lower.includes("window")) return "window";
  if (lower.includes("pointer")) return "pointers";
  if (lower.includes("stack") || lower.includes("heap")) return "stack";
  if (lower.includes("binary")) return "bsearch";
  if (lower.includes("tree") || lower.includes("graph") || lower.includes("trie") || lower.includes("backtrack")) {
    return "tree_bfs";
  }
  if (lower.includes("dp") || lower.includes("interval") || lower.includes("bit") || lower.includes("xor")) {
    return "dp_intervals";
  }
  return "hash";
}

const MODE_LABELS: Record<FieldMode, string> = {
  hash: "HASH BUCKET ATTRACTOR",
  pointers: "TWO-POINTER CALIPER MAGNETS",
  window: "ELASTIC SLIDING WINDOW FIELD",
  stack: "STACK COLUMN GRAVITY WELL",
  bsearch: "BINARY HALVING BARRIER",
  tree_bfs: "BFS LEVEL WAVEFRONT ORBITS",
  dp_intervals: "STATE TRANSITION TRELLIS FLUX",
};

/**
 * Semantic DSA Particle Physics Engine.
 * Renders real problem tokens & trace state inside pattern-specific force fields (Hash Wells,
 * Caliper Magnets, Elastic Window Envelopes, Binary Barriers, Stack Columns, Wavefront Rings).
 */
export function ParticleAlgoStage({
  problem,
  sceneModel,
  memFlow,
  items: itemsProp,
  activeIndices: activeIndicesProp,
  targetLabel,
  activeBeatIdx = 0,
  theme = "dark",
  paused = false,
  compact = false,
  voice = "plain",
}: ParticleAlgoStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  const [hoveredDesc, setHoveredDesc] = useState<string | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const fieldMode = useMemo(
    () => resolveFieldMode(problem?.patternTag ?? memFlow?.heapObjects[0]?.pyType ?? "hash"),
    [problem?.patternTag, memFlow?.heapObjects]
  );

  const semanticData = useMemo(() => {
    const seq = sceneModel?.sequences[0];
    const dict = sceneModel?.dicts[0];

    let tokens: string[] = [];
    if (seq && seq.cells.length > 0) {
      tokens = seq.cells.slice(0, 10).map((c) => c.label);
    } else if (itemsProp && itemsProp.length > 0) {
      tokens = itemsProp.slice(0, 10);
    } else if (problem?.examples[0]?.input[0]) {
      const first = problem.examples[0].input[0];
      if (typeof first === "string") tokens = Array.from(first.slice(0, 10));
      else tokens = formatTaggedPyValue(first).replace(/^\[|\]$/g, "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 10);
    }
    if (tokens.length === 0) tokens = ["2", "7", "11", "15"];

    const ptrIndices = new Set<number>(activeIndicesProp ?? []);
    seq?.pointers.forEach((p) => ptrIndices.add(p.index));
    if (ptrIndices.size === 0 && tokens.length > 0) {
      ptrIndices.add(activeBeatIdx % tokens.length);
    }

    const bucketEntries: Array<[string, string]> = dict
      ? dict.entries.slice(0, 6).map((e) => [e.key, e.value])
      : memFlow?.heapObjects.filter((h) => h.entries?.length).flatMap((h) => h.entries!.map((e) => [e.key, e.value] as [string, string])).slice(0, 6) ?? [];

    return { tokens, ptrIndices, bucketEntries };
  }, [sceneModel, memFlow, itemsProp, activeIndicesProp, problem, activeBeatIdx]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = Math.max(300, container.clientWidth);
    let h = compact ? 210 : Math.max(290, container.clientHeight);
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const applySize = () => {
      w = Math.max(300, container.clientWidth);
      h = compact ? 210 : Math.max(290, container.clientHeight);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    applySize();

    const orbs: DataOrb[] = [];
    const buildOrbs = () => {
      orbs.length = 0;
      const count = semanticData.tokens.length;
      const midIdx = Math.floor(count / 2);

      semanticData.tokens.forEach((lbl, idx) => {
        const lit = semanticData.ptrIndices.has(idx);
        let tx = ((idx + 1) / (count + 1)) * (w * 0.72) + w * 0.06;
        let ty = h * 0.44 + (idx % 2 === 0 ? -16 : 16);
        let tone: DataOrb["tone"] = lit ? "primary" : "dim";

        if (fieldMode === "hash" && semanticData.bucketEntries.length > 0) {
          tx = ((idx + 0.8) / (count + 0.6)) * (w * 0.56);
          ty = h * (0.28 + ((idx * 3) % 5) * 0.11);
        } else if (fieldMode === "stack") {
          tx = w * 0.42;
          ty = h * 0.76 - idx * ((h * 0.56) / Math.max(4, count));
        } else if (fieldMode === "tree_bfs") {
          const ring = idx === 0 ? 0 : idx <= 2 ? 1 : 2;
          const ang = (idx * 2.1) + 0.4;
          const rad = ring * Math.min(w, h) * 0.17;
          tx = w * 0.48 + Math.cos(ang) * rad;
          ty = h * 0.48 + Math.sin(ang) * rad * 0.85;
        } else if (fieldMode === "bsearch") {
          const discarded = idx < midIdx && !lit;
          tone = lit ? "primary" : discarded ? "dim" : "partner";
          tx = w * 0.14 + (idx / Math.max(1, count - 1)) * w * 0.72;
          ty = discarded ? h * 0.74 : h * 0.42;
        } else if (fieldMode === "pointers" || fieldMode === "window") {
          tx = w * 0.12 + (idx / Math.max(1, count - 1)) * w * 0.76;
          ty = h * (lit ? 0.42 : 0.56);
          tone = lit ? (idx === 0 ? "primary" : "partner") : "dim";
        }

        orbs.push({
          id: `tok-${idx}`,
          label: lbl,
          idx,
          x: tx + (idx % 2 === 0 ? -20 : 20),
          y: ty - 14,
          vx: 0,
          vy: 0,
          tx,
          ty,
          radius: compact ? 16 : 21,
          lit,
          tone,
        });
      });

      if (fieldMode === "hash") {
        const entries = semanticData.bucketEntries.length > 0
          ? semanticData.bucketEntries
          : [[targetLabel ?? "map{}", "ready"]];
        entries.slice(0, 5).forEach(([k, v], bi) => {
          const bx = w * 0.79;
          const by = h * (0.22 + (bi / Math.max(1, Math.min(5, entries.length))) * 0.56);
          orbs.push({
            id: `bucket-${bi}`,
            label: `${k}:${v}`,
            idx: bi,
            x: bx,
            y: by,
            vx: 0,
            vy: 0,
            tx: bx,
            ty: by,
            radius: compact ? 18 : 22,
            lit: true,
            tone: "bucket",
          });
        });
      }
    };
    buildOrbs();

    const sparks: FluxSpark[] = Array.from({ length: compact ? 52 : 95 }, (_, i) => ({
      x: (((i * 2654435761) >>> 0) % 1000) / 1000 * w,
      y: (((i * 1597334677) >>> 0) % 1000) / 1000 * h,
      vx: ((i % 7) - 3) * 18,
      vy: (((i * 3) % 7) - 3) * 18,
      life: (i % 100) / 100,
      hue: i % 3 === 0 ? "#f59e0b" : i % 2 === 0 ? "#38bdf8" : "#34d399",
    }));

    const pointer = { x: -999, y: -999, inside: false };
    let hoveredId: string | null = null;

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
      pointer.inside = true;
      let hit: DataOrb | null = null;
      for (const o of orbs) {
        if (Math.hypot(o.x - pointer.x, o.y - pointer.y) <= o.radius + 8) {
          hit = o;
          break;
        }
      }
      const nextId = hit ? (hit.tone === "bucket" ? `Hash Bucket ${hit.label}` : `Index [${hit.idx}] = ${hit.label}`) : null;
      if (nextId !== hoveredId) {
        hoveredId = nextId;
        setHoveredDesc(nextId);
      }
    };

    const onLeave = () => {
      pointer.inside = false;
      hoveredId = null;
      setHoveredDesc(null);
    };

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);

    let rafId: number | null = null;
    let lastTs = performance.now();
    let t = 0;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    const isDark = theme === "dark";

    const draw = (dt: number) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = isDark ? "#0a101f" : "#faf9f5";
      ctx.fillRect(0, 0, w, h);

      // Faint isometric blueprint matrix dots
      ctx.fillStyle = isDark ? "rgba(148,163,184,0.14)" : "rgba(31,41,55,0.08)";
      for (let gx = 20; gx < w; gx += 26) {
        for (let gy = 20; gy < h; gy += 26) {
          ctx.fillRect(gx, gy, 1.3, 1.3);
        }
      }

      // Draw pattern force geometry cues
      if (fieldMode === "window") {
        const litOrbs = orbs.filter((o) => o.lit && o.tone !== "bucket");
        if (litOrbs.length >= 1) {
          const minX = Math.min(...litOrbs.map((o) => o.x)) - 26;
          const maxX = Math.max(...litOrbs.map((o) => o.x)) + 26;
          ctx.fillStyle = isDark ? "rgba(245, 158, 11, 0.12)" : "rgba(217, 119, 6, 0.10)";
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 1.6;
          ctx.fillRect(minX, h * 0.25, Math.max(52, maxX - minX), h * 0.42);
          ctx.strokeRect(minX, h * 0.25, Math.max(52, maxX - minX), h * 0.42);
        }
      } else if (fieldMode === "stack") {
        ctx.strokeStyle = isDark ? "#334155" : "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.strokeRect(w * 0.30, h * 0.14, w * 0.24, h * 0.72);
      } else if (fieldMode === "tree_bfs") {
        for (let r = 1; r <= 3; r += 1) {
          ctx.beginPath();
          ctx.arc(w * 0.48, h * 0.48, r * Math.min(w, h) * 0.15 + Math.sin(t * 2 + r) * 3, 0, Math.PI * 2);
          ctx.strokeStyle = isDark ? "rgba(56, 189, 248, 0.18)" : "rgba(37, 99, 235, 0.14)";
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }

      // Update & draw ambient force-field sparks streaming toward active orbs
      const attractor = orbs.find((o) => o.lit) ?? orbs[0];
      for (let i = 0; i < sparks.length; i += 1) {
        const s = sparks[i]!;
        if (dt > 0) {
          if (attractor) {
            const dx = attractor.x - s.x;
            const dy = attractor.y - s.y;
            const dist = Math.hypot(dx, dy) || 1;
            const swirlX = -dy / dist;
            const swirlY = dx / dist;
            s.vx += ((dx / dist) * 26 + swirlX * 32) * dt;
            s.vy += ((dy / dist) * 26 + swirlY * 32) * dt;
          }
          if (pointer.inside) {
            const pdx = s.x - pointer.x;
            const pdy = s.y - pointer.y;
            const pd = Math.hypot(pdx, pdy) || 1;
            if (pd < 80) {
              s.vx += (pdx / pd) * 220 * dt;
              s.vy += (pdy / pd) * 220 * dt;
            }
          }
          s.vx *= 0.96;
          s.vy *= 0.96;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.x < 4 || s.x > w - 4) { s.vx *= -0.8; s.x = Math.max(4, Math.min(w - 4, s.x)); }
          if (s.y < 4 || s.y > h - 4) { s.vy *= -0.8; s.y = Math.max(4, Math.min(h - 4, s.y)); }
        }
        ctx.fillStyle = s.hue;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Update & draw connecting arcs between lit tokens and buckets
      const buckets = orbs.filter((o) => o.tone === "bucket");
      const litTokens = orbs.filter((o) => o.tone !== "bucket" && o.lit);
      if (buckets.length > 0 && litTokens.length > 0) {
        litTokens.forEach((lt, idx) => {
          const bk = buckets[idx % buckets.length]!;
          ctx.beginPath();
          ctx.moveTo(lt.x, lt.y);
          ctx.quadraticCurveTo((lt.x + bk.x) / 2, Math.min(lt.y, bk.y) - 24, bk.x, bk.y);
          ctx.strokeStyle = "#f59e0b";
          ctx.setLineDash([5, 4]);
          ctx.lineDashOffset = -t * 28;
          ctx.lineWidth = 1.7;
          ctx.stroke();
          ctx.setLineDash([]);
        });
      }

      // Spring-integrate semantic token orbs & draw crisp typography inside
      for (const o of orbs) {
        if (dt > 0) {
          const wobble = o.lit ? Math.sin(t * 3 + o.idx) * 2.5 : Math.cos(t * 1.4 + o.idx) * 1.5;
          o.vx = (o.vx + (o.tx - o.x) * 8 * dt) * 0.85;
          o.vy = (o.vy + (o.ty + wobble - o.y) * 8 * dt) * 0.85;
          o.x += o.vx;
          o.y += o.vy;
        }

        const fillCol =
          o.tone === "bucket"
            ? isDark ? "#312e81" : "#e4d7f5"
            : o.tone === "primary"
              ? isDark ? "#b45309" : "#f5d0a9"
              : o.tone === "partner"
                ? isDark ? "#1d4ed8" : "#c7ddf9"
                : isDark ? "#1e293b" : "#ffffff";

        const strokeCol =
          o.tone === "bucket"
            ? "#818cf8"
            : o.lit
              ? "#f59e0b"
              : isDark ? "#475569" : "#94a3b8";

        ctx.beginPath();
        ctx.arc(o.x, o.y, o.radius, 0, Math.PI * 2);
        ctx.fillStyle = fillCol;
        ctx.fill();
        ctx.lineWidth = o.lit ? 2.4 : 1.3;
        ctx.strokeStyle = strokeCol;
        ctx.stroke();

        ctx.fillStyle = isDark ? "#f8fafc" : "#111827";
        ctx.font = `700 ${compact ? 10 : 11}px monospace`;
        ctx.textAlign = "center";
        ctx.fillText(o.label.slice(0, 7), o.x, o.y + 3);

        if (o.tone !== "bucket") {
          ctx.fillStyle = isDark ? "#94a3b8" : "#475569";
          ctx.font = "9px monospace";
          ctx.fillText(`[${o.idx}]`, o.x, o.y + o.radius + 11);
        }
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const rawDt = Math.min(1 / 30, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      if (!document.hidden) {
        const activeDt = pausedRef.current || reduced ? 0 : rawDt;
        t += activeDt;
        draw(activeDt);
      }
      rafId = requestAnimationFrame(tick);
    };

    draw(0);
    rafId = requestAnimationFrame(tick);

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            applySize();
            buildOrbs();
            draw(0);
          })
        : null;
    ro?.observe(container);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro?.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
    };
  }, [semanticData, fieldMode, theme, compact, targetLabel]);

  return (
    <div
      ref={containerRef}
      data-testid="particle-algo-stage"
      data-engine="particle_algo"
      className={`relative w-full overflow-hidden rounded-xl border border-[var(--line-control)] ${
        compact ? "h-[210px]" : "min-h-[320px] h-full"
      }`}
    >
      <canvas ref={canvasRef} className="block h-full w-full cursor-crosshair" aria-label="Semantic DSA Particle Field" />

      <div className="pointer-events-none absolute top-2 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
        <span className="inline-flex items-center gap-1 rounded bg-slate-950/80 px-2 py-0.5 text-amber-300 border border-slate-700">
          <Sparkles className="h-3 w-3" />
          <span>{MODE_LABELS[fieldMode]}</span>
        </span>
        {targetLabel ? (
          <span className="rounded bg-slate-950/80 px-2 py-0.5 text-sky-300 border border-slate-700">
            {targetLabel.slice(0, 24)}
          </span>
        ) : null}
      </div>

      <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2 font-mono text-[10px]">
        <span className="rounded bg-slate-950/80 px-2 py-0.5 text-slate-200 truncate">
          {hoveredDesc ??
            (voice === "story"
              ? "Hover particles to inspect array lockers & bucket magnets"
              : "Move cursor across nodes to deflect force sparks & inspect index")}
        </span>
      </div>
    </div>
  );
}
