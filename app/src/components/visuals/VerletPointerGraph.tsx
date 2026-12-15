"use client";

import React, { useEffect, useRef, useState } from "react";
import type { MemoryFlowModel } from "@/lib/trace-narration";

export interface VerletPointerGraphProps {
  memFlow: MemoryFlowModel | null;
  theme?: "light" | "dark";
  paused?: boolean;
}

interface VerletNode {
  id: string;
  label: string;
  sub: string;
  kind: "frame" | "heap";
  active: boolean;
  x: number;
  y: number;
  ox: number;
  oy: number;
  tx: number;
  ty: number;
  radius: number;
}

interface VerletSpring {
  a: number;
  b: number;
  rest: number;
  mutated: boolean;
  varName: string;
}

/**
 * Engine 06: Interactive Verlet Physics & Force-Directed Pointer Graph
 * Uses damped Verlet integration + Hooke spring constraints on HiDPI Canvas2D.
 * Drag any Stack Frame or Heap Object physically and watch reference wires stretch cleanly.
 */
export function VerletPointerGraph({
  memFlow,
  theme = "light",
  paused = false,
}: VerletPointerGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nodePosCacheRef = useRef<Map<string, { x: number; y: number; ox: number; oy: number }>>(new Map());
  const [nodeCount, setNodeCount] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = Math.max(320, container.clientWidth);
    let h = Math.max(280, container.clientHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resizeCanvas = () => {
      w = Math.max(320, container.clientWidth);
      h = Math.max(280, container.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    resizeCanvas();

    const frames = (memFlow?.stackFrames ?? []).slice(0, 6);
    const heaps = (memFlow?.heapObjects ?? []).slice(0, 10);
    const wires = memFlow?.wires ?? [];

    const nodes: VerletNode[] = [];
    const nodeIdx = new Map<string, number>();

    const cache = nodePosCacheRef.current;

    frames.forEach((f, idx) => {
      const tx = w * 0.24;
      const ty = (h / (frames.length + 1)) * (idx + 1);
      const id = `frame:${f.frameId}`;
      const saved = cache.get(id);
      nodeIdx.set(f.frameId, nodes.length);
      nodes.push({
        id,
        label: `${f.name}()`,
        sub: `${f.bindings.length} locals • L${f.line}`,
        kind: "frame",
        active: idx === frames.length - 1,
        x: saved ? saved.x : tx + (idx % 2 === 0 ? -12 : 12),
        y: saved ? saved.y : ty,
        ox: saved ? saved.ox : tx,
        oy: saved ? saved.oy : ty,
        tx,
        ty,
        radius: 30,
      });
    });

    heaps.forEach((hp, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const totalRows = Math.max(1, Math.ceil(heaps.length / 2));
      const tx = w * (0.62 + col * 0.22);
      const ty = (h / (totalRows + 1)) * (row + 1);
      const id = `heap:${hp.objId}`;
      const saved = cache.get(id);
      nodeIdx.set(hp.objId, nodes.length);
      nodes.push({
        id,
        label: hp.objId,
        sub: hp.pyType,
        kind: "heap",
        active: Boolean(hp.isMutated || hp.isRead),
        x: saved ? saved.x : tx,
        y: saved ? saved.y : ty + 8,
        ox: saved ? saved.ox : tx,
        oy: saved ? saved.oy : ty,
        tx,
        ty,
        radius: 28,
      });
    });

    if (nodes.length === 0) {
      nodes.push(
        {
          id: "demo-frame",
          label: "main()",
          sub: "Run Trace to populate",
          kind: "frame",
          active: true,
          x: w * 0.3,
          y: h * 0.5,
          ox: w * 0.3,
          oy: h * 0.5,
          tx: w * 0.3,
          ty: h * 0.5,
          radius: 30,
        },
        {
          id: "demo-heap",
          label: "heap#0",
          sub: "list / dict",
          kind: "heap",
          active: false,
          x: w * 0.68,
          y: h * 0.5,
          ox: w * 0.68,
          oy: h * 0.5,
          tx: w * 0.68,
          ty: h * 0.5,
          radius: 28,
        }
      );
    }

    const springs: VerletSpring[] = [];
    wires.forEach((wire) => {
      const a = frames.length ? nodeIdx.get(frames[frames.length - 1]!.frameId) ?? 0 : 0;
      const b = nodeIdx.get(wire.toObjId);
      if (b !== undefined) {
        springs.push({
          a,
          b,
          rest: w * 0.34,
          mutated: wire.kind === "active_write" || wire.kind === "alias",
          varName: wire.fromVar,
        });
      }
    });
    if (springs.length === 0 && nodes.length >= 2) {
      springs.push({ a: 0, b: 1, rest: w * 0.35, mutated: false, varName: "ref" });
    }

    queueMicrotask(() => setNodeCount(nodes.length));

    let draggedIdx: number | null = null;
    const onPointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i]!;
        if (Math.hypot(n.x - px, n.y - py) <= n.radius + 8) {
          draggedIdx = i;
          canvas.setPointerCapture(e.pointerId);
          break;
        }
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (draggedIdx === null) return;
      const rect = canvas.getBoundingClientRect();
      const n = nodes[draggedIdx]!;
      n.x = Math.max(36, Math.min(w - 36, e.clientX - rect.left));
      n.y = Math.max(36, Math.min(h - 36, e.clientY - rect.top));
      n.ox = n.x;
      n.oy = n.y;
    };
    const onPointerUp = () => {
      draggedIdx = null;
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);

    let rafId: number | null = null;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    const isDark = theme === "dark";

    const drawFrame = () => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Background subtle dot matrix
      ctx.fillStyle = isDark ? "#0d1017" : "#faf9f5";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = isDark ? "rgba(148,163,184,0.14)" : "rgba(21,20,17,0.08)";
      for (let gx = 24; gx < w; gx += 28) {
        for (let gy = 24; gy < h; gy += 28) {
          ctx.fillRect(gx, gy, 1.4, 1.4);
        }
      }

      if (!paused && !reduced) {
        // Verlet integration + soft home restore
        for (let i = 0; i < nodes.length; i += 1) {
          if (i === draggedIdx) continue;
          const n = nodes[i]!;
          const vx = (n.x - n.ox) * 0.88;
          const vy = (n.y - n.oy) * 0.88;
          n.ox = n.x;
          n.oy = n.y;
          n.x += vx + (n.tx - n.x) * 0.032;
          n.y += vy + (n.ty - n.y) * 0.032;
        }

        // Hooke spring relaxation along active stack -> heap wires
        for (const s of springs) {
          const a = nodes[s.a];
          const b = nodes[s.b];
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          const stiffness = s.mutated ? 0.14 : 0.08;
          const delta = ((dist - s.rest) / dist) * stiffness;
          if (s.a !== draggedIdx) {
            a.x += dx * delta;
            a.y += dy * delta;
          }
          if (s.b !== draggedIdx) {
            b.x -= dx * delta;
            b.y -= dy * delta;
          }
        }

        // Pairwise soft repulsion to prevent overlap
        for (let i = 0; i < nodes.length; i += 1) {
          for (let j = i + 1; j < nodes.length; j += 1) {
            const a = nodes[i]!;
            const b = nodes[j]!;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 1;
            const minSep = a.radius + b.radius + 22;
            if (dist < minSep) {
              const push = ((minSep - dist) / dist) * 0.32;
              if (i !== draggedIdx) {
                a.x -= dx * push;
                a.y -= dy * push;
              }
              if (j !== draggedIdx) {
                b.x += dx * push;
                b.y += dy * push;
              }
            }
          }
        }

        // Keep nodes clamped safely inside canvas bounds
        for (const n of nodes) {
          n.x = Math.max(n.radius + 8, Math.min(w - n.radius - 8, n.x));
          n.y = Math.max(n.radius + 8, Math.min(h - n.radius - 8, n.y));
          cache.set(n.id, { x: n.x, y: n.y, ox: n.ox, oy: n.oy });
        }
      }

      // Draw springs
      for (const s of springs) {
        const a = nodes[s.a];
        const b = nodes[s.b];
        if (!a || !b) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2 - 18;
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.strokeStyle = s.mutated ? "#d97706" : "#0ea5e9";
        ctx.lineWidth = s.mutated ? 2.4 : 1.75;
        ctx.stroke();

        ctx.fillStyle = isDark ? "#cbd5e1" : "#47443c";
        ctx.font = "600 10px monospace";
        ctx.textAlign = "center";
        ctx.fillText(s.varName, mx, my - 4);
      }

      // Draw Verlet nodes
      for (const n of nodes) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fillStyle =
          n.kind === "frame"
            ? isDark
              ? "#1e293b"
              : "#ffffff"
            : isDark
              ? "#13262f"
              : "#eff6ff";
        ctx.fill();
        ctx.lineWidth = n.active ? 2.4 : 1.3;
        ctx.strokeStyle = n.active
          ? n.kind === "frame"
            ? "#c2410c"
            : "#0284c7"
          : isDark
            ? "#475569"
            : "#bab4a6";
        ctx.stroke();

        ctx.fillStyle = isDark ? "#f1f5f9" : "#151411";
        ctx.font = "600 11px monospace";
        ctx.textAlign = "center";
        ctx.fillText(n.label.slice(0, 12), n.x, n.y - 2);
        ctx.fillStyle = isDark ? "#94a3b8" : "#6e695f";
        ctx.font = "10px monospace";
        ctx.fillText(n.sub.slice(0, 14), n.x, n.y + 12);
      }

      ctx.restore();
    };

    const tick = () => {
      rafId = null;
      if (document.hidden || (paused && draggedIdx === null)) return;
      drawFrame();
      rafId = requestAnimationFrame(tick);
    };

    const startLoopIfActive = () => {
      drawFrame();
      if (!paused && !reduced && !document.hidden && rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            resizeCanvas();
            drawFrame();
          })
        : null;
    ro?.observe(container);

    const onVis = () => {
      if (!document.hidden) startLoopIfActive();
      else if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
    document.addEventListener("visibilitychange", onVis);

    startLoopIfActive();

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
    };
  }, [memFlow, theme, paused]);

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[320px] w-full overflow-hidden rounded-lg border border-[var(--border-hairline)]"
      data-engine="verlet_physics"
    >
      <canvas ref={canvasRef} className="block h-full w-full cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between font-mono text-[11px]">
        <span className="rounded bg-[var(--bg-panel)]/90 px-2 py-0.5 text-[var(--ink-secondary)] shadow-sm">
          VERLET SPRING GRAPH • {nodeCount} NODES
        </span>
        <span className="rounded bg-[var(--bg-panel)]/90 px-2 py-0.5 text-[var(--ink-muted)] shadow-sm">
          DRAG ANY STACK OR HEAP NODE
        </span>
      </div>
    </div>
  );
}
