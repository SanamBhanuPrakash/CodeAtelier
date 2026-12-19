"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { ExplanationDepth } from "@/lib/explanation-engine";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { WorkbenchProblem } from "@/lib/schemas";
import type { MemoryFlowModel } from "@/lib/trace-narration";
import { getVizThemePalette } from "@/lib/viz-tokens";
import { VisualExplanationFooter } from "./VisualExplanationFooter";

export interface VerletPointerGraphProps {
  memFlow: MemoryFlowModel | null;
  problem?: WorkbenchProblem | undefined;
  theme?: "light" | "dark";
  paused?: boolean;
  voice?: "story" | "plain" | undefined;
  depth?: ExplanationDepth | undefined;
}

interface VerletCardNode {
  id: string;
  badge: string;
  label: string;
  sub: string;
  kind: "frame" | "heap";
  active: boolean;
  mutated: boolean;
  x: number;
  y: number;
  ox: number;
  oy: number;
  tx: number;
  ty: number;
  w: number;
  h: number;
}

interface VerletSpringLink {
  a: number;
  b: number;
  rest: number;
  mutated: boolean;
  heapToHeap: boolean;
  varName: string;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function buildFallbackPreviewNodes(problem: WorkbenchProblem | undefined): {
  frames: Array<{ id: string; badge: string; label: string; sub: string; active: boolean }>;
  heaps: Array<{ id: string; badge: string; label: string; sub: string; active: boolean; mutated: boolean; wireVar: string }>;
} {
  const fnName = problem?.entryFunction ? `${problem.entryFunction}()` : "solve()";
  const ex = problem?.examples[0];
  const arg0 = ex?.input[0] !== undefined ? formatTaggedPyValue(ex.input[0]) : "[2, 7, 11, 15]";
  const arg1 =
    ex && ex.input.length > 1
      ? formatTaggedPyValue(ex.input[1])
      : ex
        ? formatTaggedPyValue(ex.expected)
        : "9";
  const isDictPattern = (problem?.patternTag ?? "").toLowerCase().includes("hash");

  return {
    frames: [
      {
        id: "preview:frame",
        badge: "STACK",
        label: fnName,
        sub: `ex1 args • L1`,
        active: true,
      },
    ],
    heaps: [
      {
        id: "preview:input",
        badge: typeof ex?.input[0] === "string" ? "STR" : "LIST",
        label: "input#0",
        sub: arg0.slice(0, 22),
        active: true,
        mutated: false,
        wireVar: "nums",
      },
      {
        id: "preview:state",
        badge: isDictPattern ? "DICT" : "OUT",
        label: isDictPattern ? "seen#1" : "target#1",
        sub: isDictPattern ? `{}` : `goal: ${arg1.slice(0, 16)}`,
        active: false,
        mutated: isDictPattern,
        wireVar: isDictPattern ? "seen" : "target",
      },
    ],
  };
}

/**
 * Force Pointer Graph: Interactive Verlet Physics & Directional Stack/Heap Cards.
 * - Pre-hydrates Example 1 state on Step 1 `<module>` or idle state (never an empty tiny circle)
 * - Auto-measures monospace label width into crisp rounded cards (zero text overflow)
 * - Renders curved directional `stack -> heap` and `heap -> heap` springs with pointer drag & `pointercancel`
 * - Automatically suspends `rAF` once damped equilibrium is reached (0% idle CPU)
 */
export function VerletPointerGraph({
  memFlow,
  problem,
  theme = "light",
  paused = false,
  voice = "plain",
  depth = "standard",
}: VerletPointerGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nodePosCacheRef = useRef<Map<string, { x: number; y: number; ox: number; oy: number }>>(new Map());
  const [nodeCount, setNodeCount] = useState(0);
  const [isPreviewFallback, setIsPreviewFallback] = useState(false);
  const [layoutEpoch, setLayoutEpoch] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pal = getVizThemePalette(theme);
    const isDark = theme === "dark";

    let w = Math.max(320, container.clientWidth);
    let h = Math.max(300, container.clientHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resizeCanvas = () => {
      if (container.clientWidth <= 0 || container.clientHeight <= 0) return;
      w = Math.max(320, container.clientWidth);
      h = Math.max(300, container.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.round(w * dpr);
      const nextH = Math.round(h * dpr);
      if (canvas.width !== nextW) canvas.width = nextW;
      if (canvas.height !== nextH) canvas.height = nextH;
      canvas.style.touchAction = "none";
    };
    resizeCanvas();

    const rawFrames = (memFlow?.stackFrames ?? []).slice(0, 5);
    const rawHeaps = (memFlow?.heapObjects ?? []).slice(0, 8);
    const rawWires = memFlow?.wires ?? [];

    // Pre-hydrate realistic Example-1 stack & heap cards if trace hasn't allocated yet
    const sparseModuleOnly =
      rawHeaps.length === 0 &&
      (rawFrames.length === 0 || (rawFrames.length === 1 && rawFrames[0]!.bindings.length === 0));

    const nodes: VerletCardNode[] = [];
    const nodeIdx = new Map<string, number>();
    const cache = nodePosCacheRef.current;

    const measureCardSize = (badge: string, label: string, sub: string): { w: number; h: number } => {
      ctx.font = "700 11px 'JetBrains Mono', ui-monospace, monospace";
      const labelW = ctx.measureText(label).width + ctx.measureText(badge).width + 24;
      ctx.font = "500 10.5px 'JetBrains Mono', ui-monospace, monospace";
      const subW = ctx.measureText(sub).width + 28;
      return {
        w: Math.max(142, Math.min(248, Math.ceil(Math.max(labelW, subW)))),
        h: 56,
      };
    };

    const springs: VerletSpringLink[] = [];

    if (sparseModuleOnly) {
      const fallback = buildFallbackPreviewNodes(problem);
      fallback.frames.forEach((f, idx) => {
        const size = measureCardSize(f.badge, f.label, f.sub);
        const tx = Math.max(size.w / 2 + 20, w * 0.25);
        const ty = (h / (fallback.frames.length + 1)) * (idx + 1);
        const saved = cache.get(f.id);
        nodeIdx.set(f.id, nodes.length);
        nodes.push({
          id: f.id,
          badge: f.badge,
          label: f.label,
          sub: f.sub,
          kind: "frame",
          active: f.active,
          mutated: false,
          x: saved ? saved.x : tx,
          y: saved ? saved.y : ty,
          ox: saved ? saved.ox : tx,
          oy: saved ? saved.oy : ty,
          tx,
          ty,
          w: size.w,
          h: size.h,
        });
      });

      fallback.heaps.forEach((hp, idx) => {
        const size = measureCardSize(hp.badge, hp.label, hp.sub);
        const tx = Math.min(w - size.w / 2 - 20, w * 0.72);
        const ty = (h / (fallback.heaps.length + 1)) * (idx + 1);
        const saved = cache.get(hp.id);
        const idxNode = nodes.length;
        nodeIdx.set(hp.id, idxNode);
        nodes.push({
          id: hp.id,
          badge: hp.badge,
          label: hp.label,
          sub: hp.sub,
          kind: "heap",
          active: hp.active,
          mutated: hp.mutated,
          x: saved ? saved.x : tx,
          y: saved ? saved.y : ty,
          ox: saved ? saved.ox : tx,
          oy: saved ? saved.oy : ty,
          tx,
          ty,
          w: size.w,
          h: size.h,
        });
        springs.push({
          a: 0,
          b: idxNode,
          rest: Math.max(180, w * 0.42),
          mutated: hp.mutated,
          heapToHeap: false,
          varName: hp.wireVar,
        });
      });
    } else {
      rawFrames.forEach((f, idx) => {
        const label = f.name;
        const sub = `${f.bindings.length} locals · L${f.line}`;
        const badge = f.isActiveTop ? "ACTIVE" : "STACK";
        const size = measureCardSize(badge, label, sub);
        const tx = Math.max(size.w / 2 + 18, w * 0.23);
        const ty = (h / (rawFrames.length + 1)) * (idx + 1);
        const id = `frame:${f.frameId}`;
        const saved = cache.get(id);
        nodeIdx.set(f.frameId, nodes.length);
        nodes.push({
          id,
          badge,
          label,
          sub,
          kind: "frame",
          active: f.isActiveTop,
          mutated: false,
          x: saved ? saved.x : tx + (idx % 2 === 0 ? -6 : 6),
          y: saved ? saved.y : ty,
          ox: saved ? saved.ox : tx,
          oy: saved ? saved.oy : ty,
          tx,
          ty,
          w: size.w,
          h: size.h,
        });
      });

      rawHeaps.forEach((hp, idx) => {
        const col = rawHeaps.length > 3 ? idx % 2 : 0;
        const row = rawHeaps.length > 3 ? Math.floor(idx / 2) : idx;
        const totalRows = Math.max(1, rawHeaps.length > 3 ? Math.ceil(rawHeaps.length / 2) : rawHeaps.length);
        const badge = hp.pyType.toUpperCase();
        const ownerTag = hp.ownerNames[0] ? `${hp.ownerNames[0]} (${hp.objId})` : hp.objId;
        const sub = hp.preview.slice(0, 24);
        const size = measureCardSize(badge, ownerTag, sub);
        const tx = Math.min(w - size.w / 2 - 18, w * (rawHeaps.length > 3 ? 0.56 + col * 0.25 : 0.7));
        const ty = (h / (totalRows + 1)) * (row + 1);
        const id = `heap:${hp.objId}`;
        const saved = cache.get(id);
        nodeIdx.set(hp.objId, nodes.length);
        nodes.push({
          id,
          badge,
          label: ownerTag,
          sub,
          kind: "heap",
          active: Boolean(hp.isMutated || hp.isRead),
          mutated: hp.isMutated,
          x: saved ? saved.x : tx,
          y: saved ? saved.y : ty + 4,
          ox: saved ? saved.ox : tx,
          oy: saved ? saved.oy : ty,
          tx,
          ty,
          w: size.w,
          h: size.h,
        });
      });

      rawWires.forEach((wire) => {
        const a = nodeIdx.get(wire.fromFrameId);
        const b = nodeIdx.get(wire.toObjId);
        if (a !== undefined && b !== undefined) {
          springs.push({
            a,
            b,
            rest: Math.max(160, w * 0.36),
            mutated: wire.kind === "active_write" || wire.kind === "alias",
            heapToHeap: false,
            varName: wire.fromVar,
          });
        }
      });

      // Detect heap -> heap object references (e.g. nested refs in preview or ListNode/TreeNode obj graphs)
      rawHeaps.forEach((hp) => {
        const fromIdx = nodeIdx.get(hp.objId);
        if (fromIdx === undefined) return;
        const refMatches = hp.preview.match(/<ref ([^>]+)>/g) ?? [];
        for (const token of refMatches) {
          const targetId = token.slice(5, -1);
          const toIdx = nodeIdx.get(targetId);
          if (toIdx !== undefined && toIdx !== fromIdx) {
            springs.push({
              a: fromIdx,
              b: toIdx,
              rest: 155,
              mutated: hp.isMutated,
              heapToHeap: true,
              varName: "ref",
            });
          }
        }
      });

      // Connect consecutive custom `obj` heap nodes (e.g. linked list / tree chain fallback) if no explicit heap->heap edges exist
      const customObjs = rawHeaps.filter((hp) => hp.pyType === "obj");
      if (
        customObjs.length >= 2 &&
        !springs.some((s) => s.heapToHeap)
      ) {
        for (let i = 0; i < customObjs.length - 1; i += 1) {
          const a = nodeIdx.get(customObjs[i]!.objId);
          const b = nodeIdx.get(customObjs[i + 1]!.objId);
          if (a !== undefined && b !== undefined) {
            springs.push({
              a,
              b,
              rest: 150,
              mutated: Boolean(customObjs[i]!.isMutated),
              heapToHeap: true,
              varName: "next",
            });
          }
        }
      }
    }

    queueMicrotask(() => {
      setNodeCount(nodes.length);
      setIsPreviewFallback(sparseModuleOnly);
    });

    let draggedIdx: number | null = null;
    let activePointerId: number | null = null;
    let rafId: number | null = null;
    let settleFrames = 0;
    let totalFrames = 0;
    let isIntersecting = true;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    const wakeLoop = () => {
      settleFrames = 0;
      totalFrames = 0;
      if (
        rafId === null &&
        !document.hidden &&
        isIntersecting &&
        container.clientWidth > 0 &&
        container.clientHeight > 0
      ) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      for (let i = nodes.length - 1; i >= 0; i -= 1) {
        const n = nodes[i]!;
        if (Math.abs(px - n.x) <= n.w / 2 + 8 && Math.abs(py - n.y) <= n.h / 2 + 8) {
          draggedIdx = i;
          activePointerId = e.pointerId;
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic pointer capture
          }
          wakeLoop();
          break;
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (draggedIdx === null || (activePointerId !== null && e.pointerId !== activePointerId)) return;
      const rect = canvas.getBoundingClientRect();
      const n = nodes[draggedIdx]!;
      n.x = Math.max(n.w / 2 + 12, Math.min(w - n.w / 2 - 12, e.clientX - rect.left));
      n.y = Math.max(n.h / 2 + 34, Math.min(h - n.h / 2 - 34, e.clientY - rect.top));
      n.ox = n.x;
      n.oy = n.y;
      cache.set(n.id, { x: n.x, y: n.y, ox: n.ox, oy: n.oy });
      wakeLoop();
    };

    const releasePointer = (e: PointerEvent) => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      draggedIdx = null;
      activePointerId = null;
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      wakeLoop();
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", releasePointer);
    canvas.addEventListener("pointercancel", releasePointer);
    canvas.addEventListener("lostpointercapture", releasePointer);

    const drawFrame = (): boolean => {
      let maxMotion = 0;

      if (!paused && !reduced) {
        for (let i = 0; i < nodes.length; i += 1) {
          if (i === draggedIdx) continue;
          const n = nodes[i]!;
          const vx = (n.x - n.ox) * 0.84;
          const vy = (n.y - n.oy) * 0.84;
          const prevX = n.x;
          const prevY = n.y;
          n.ox = n.x;
          n.oy = n.y;
          n.x += vx + (n.tx - n.x) * 0.045;
          n.y += vy + (n.ty - n.y) * 0.045;
          maxMotion = Math.max(maxMotion, Math.hypot(n.x - prevX, n.y - prevY));
        }

        for (const s of springs) {
          const a = nodes[s.a];
          const b = nodes[s.b];
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          const stiffness = s.mutated ? 0.11 : 0.07;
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

        // Card-box pairwise separation so cards never overlap
        for (let i = 0; i < nodes.length; i += 1) {
          for (let j = i + 1; j < nodes.length; j += 1) {
            const a = nodes[i]!;
            const b = nodes[j]!;
            const minX = (a.w + b.w) / 2 + 18;
            const minY = (a.h + b.h) / 2 + 18;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            if (Math.abs(dx) < minX && Math.abs(dy) < minY) {
              const pushY = (minY - Math.abs(dy)) * 0.25 * (dy >= 0 ? 1 : -1);
              if (i !== draggedIdx) a.y -= pushY;
              if (j !== draggedIdx) b.y += pushY;
            }
          }
        }

        for (const n of nodes) {
          n.x = Math.max(n.w / 2 + 12, Math.min(w - n.w / 2 - 12, n.x));
          n.y = Math.max(n.h / 2 + 34, Math.min(h - n.h / 2 - 34, n.y));
          cache.set(n.id, { x: n.x, y: n.y, ox: n.ox, oy: n.oy });
        }
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Architectural background & dot grid
      ctx.fillStyle = pal.stageBg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = isDark ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.08)";
      for (let gx = 20; gx < w; gx += 26) {
        for (let gy = 20; gy < h; gy += 26) {
          ctx.fillRect(gx, gy, 1.3, 1.3);
        }
      }

      // Draw directional curved spring links
      for (const s of springs) {
        const a = nodes[s.a];
        const b = nodes[s.b];
        if (!a || !b) continue;
        const fromX = b.x >= a.x ? a.x + a.w / 2 : a.x - a.w / 2;
        const fromY = a.y;
        const toX = b.x >= a.x ? b.x - b.w / 2 : b.x + b.w / 2;
        const toY = b.y;
        const ctrlX = (fromX + toX) / 2;
        const ctrlY = (fromY + toY) / 2 - (s.heapToHeap ? 28 : 16);

        const linkColor = s.mutated
          ? pal.accentCompare
          : s.heapToHeap
            ? pal.accentMemory
            : pal.accentPrimary;

        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, toX, toY);
        ctx.strokeStyle = linkColor;
        ctx.lineWidth = s.mutated ? 2.2 : 1.7;
        ctx.stroke();

        // Directional arrowhead aligned with quadratic end tangent (ctrl -> to)
        const angle = Math.atan2(toY - ctrlY, toX - ctrlX);
        const headLen = 8;
        ctx.beginPath();
        ctx.moveTo(toX, toY);
        ctx.lineTo(toX - headLen * Math.cos(angle - 0.42), toY - headLen * Math.sin(angle - 0.42));
        ctx.lineTo(toX - headLen * Math.cos(angle + 0.42), toY - headLen * Math.sin(angle + 0.42));
        ctx.closePath();
        ctx.fillStyle = linkColor;
        ctx.fill();

        // Variable label badge at curve midpoint
        const midX = 0.25 * fromX + 0.5 * ctrlX + 0.25 * toX;
        const midY = 0.25 * fromY + 0.5 * ctrlY + 0.25 * toY;
        ctx.font = "600 10px 'JetBrains Mono', ui-monospace, monospace";
        const tagW = ctx.measureText(s.varName).width + 12;
        drawRoundedRectPath(ctx, midX - tagW / 2, midY - 9, tagW, 17, 4);
        ctx.fillStyle = pal.bgSurface;
        ctx.fill();
        ctx.strokeStyle = linkColor;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = pal.inkPrimary;
        ctx.textAlign = "center";
        ctx.fillText(s.varName, midX, midY + 3);
      }

      // Draw adaptive rounded-rect stack & heap cards
      for (const n of nodes) {
        const left = n.x - n.w / 2;
        const top = n.y - n.h / 2;
        const accent = n.mutated
          ? pal.accentCompare
          : n.kind === "frame"
            ? pal.accentPrimary
            : pal.accentMemory;

        drawRoundedRectPath(ctx, left, top, n.w, n.h, 8);
        ctx.fillStyle = n.kind === "frame" ? pal.bgSurface : pal.bgInset;
        ctx.fill();
        ctx.lineWidth = n.active ? 2 : 1.25;
        ctx.strokeStyle = n.active ? accent : pal.borderControl;
        ctx.stroke();

        // Crisp top accent bar
        ctx.fillStyle = accent;
        ctx.fillRect(left + 10, top + 2, n.w - 20, 2.5);

        // Role badge pill
        ctx.font = "700 9.5px 'JetBrains Mono', ui-monospace, monospace";
        const badgeW = ctx.measureText(n.badge).width + 10;
        drawRoundedRectPath(ctx, left + 10, top + 10, badgeW, 16, 4);
        ctx.fillStyle = pal.bgInset;
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.textAlign = "left";
        ctx.fillText(n.badge, left + 15, top + 21);

        // Card primary label (strictly shrinking length every iteration, bounded)
        ctx.fillStyle = pal.inkPrimary;
        ctx.font = "700 11px 'JetBrains Mono', ui-monospace, monospace";
        const availW = Math.max(24, n.w - badgeW - 26);
        let lbl = n.label;
        let lblGuard = 0;
        while (lbl.length > 2 && lblGuard < 80 && ctx.measureText(lbl).width > availW) {
          lbl = `${lbl.slice(0, -2)}…`;
          lblGuard += 1;
        }
        ctx.fillText(lbl, left + 16 + badgeW, top + 22);

        // Card secondary value row
        ctx.fillStyle = pal.inkSecondary;
        ctx.font = "500 10.5px 'JetBrains Mono', ui-monospace, monospace";
        const availSubW = Math.max(24, n.w - 20);
        let sub = n.sub;
        let subGuard = 0;
        while (sub.length > 2 && subGuard < 80 && ctx.measureText(sub).width > availSubW) {
          sub = `${sub.slice(0, -2)}…`;
          subGuard += 1;
        }
        ctx.fillText(sub, left + 10, top + 43);
      }

      ctx.restore();
      return maxMotion > 0.08 || draggedIdx !== null;
    };

    const tick = () => {
      rafId = null;
      if (
        document.hidden ||
        !isIntersecting ||
        container.clientWidth <= 0 ||
        container.clientHeight <= 0
      ) {
        return;
      }
      totalFrames += 1;
      const moving = drawFrame();
      if (paused || reduced) return;
      if (moving && (draggedIdx !== null || totalFrames < 140)) {
        settleFrames = 0;
        rafId = requestAnimationFrame(tick);
      } else if (settleFrames < 4) {
        settleFrames += 1;
        rafId = requestAnimationFrame(tick);
      }
    };

    const startLoopIfActive = () => {
      if (container.clientWidth <= 0 || container.clientHeight <= 0) return;
      drawFrame();
      if (!paused && !reduced && !document.hidden && isIntersecting && rafId === null) {
        settleFrames = 0;
        totalFrames = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              isIntersecting = entries[0]?.isIntersecting ?? true;
              if (isIntersecting) startLoopIfActive();
              else if (rafId !== null) {
                cancelAnimationFrame(rafId);
                rafId = null;
              }
            },
            { threshold: 0.05 }
          )
        : null;
    io?.observe(container);

    let resizeRaf: number | null = null;
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
            resizeRaf = requestAnimationFrame(() => {
              resizeRaf = null;
              if (container.clientWidth <= 0 || container.clientHeight <= 0) {
                if (rafId !== null) {
                  cancelAnimationFrame(rafId);
                  rafId = null;
                }
                return;
              }
              resizeCanvas();
              startLoopIfActive();
            });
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
      if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
      if (rafId !== null) cancelAnimationFrame(rafId);
      io?.disconnect();
      ro?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", releasePointer);
      canvas.removeEventListener("pointercancel", releasePointer);
      canvas.removeEventListener("lostpointercapture", releasePointer);
    };
  }, [memFlow, problem, theme, paused, layoutEpoch]);

  const handleResetLayout = () => {
    nodePosCacheRef.current.clear();
    setLayoutEpoch((n) => n + 1);
  };

  return (
    <div
      className="flex flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      data-engine="verlet_spring_graph"
    >
      <div
        ref={containerRef}
        className="relative h-[320px] w-full overflow-hidden bg-[var(--stage-bg)]"
      >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full touch-none cursor-grab active:cursor-grabbing"
        aria-label="Interactive Verlet Force Pointer Graph"
      />
      <div className="pointer-events-none absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2">
        {isPreviewFallback ? (
          <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
            Previewing Example 1 (step into function to trace live allocations)
          </div>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={handleResetLayout}
          className="pointer-events-auto inline-flex min-h-[26px] items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-surface)]/95 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
        >
          <RotateCcw className="size-3" aria-hidden="true" />
          <span>Reset Layout</span>
        </button>
      </div>
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between font-mono text-[11px]">
        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-secondary)]">
          FORCE POINTER GRAPH &bull; {nodeCount} CARDS
        </span>
        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-muted)]">
          DRAG ANY STACK OR HEAP CARD
        </span>
      </div>
      </div>

      <VisualExplanationFooter
        title="Force Pointer Graph"
        depth={depth}
        voice={voice}
        liveMetricLabel="Active cards"
        liveMetricValue={`${nodeCount} stack & heap nodes`}
        whatPlain="Each spring line connects a variable name inside a stack frame to the object it actually points to in heap memory. Drag any card to untangle shared references (aliases)."
        whatStory="Think of variables as name tags tied with rubber strings to storage boxes: if two tags pull on the same box, changing that box updates what both tags see!"
        beginnerTip="Drag two cards apart to see which string stretches with them — shared boxes are connected by multiple strings."
        whyThisViewHelps="Interactive physics makes aliasing and nested references effortless to test by hand instead of guessing."
        deepNote="Integrated with damped Verlet position updates; stops its `requestAnimationFrame` loop once equilibrium motion falls below 0.08px per frame."
      />
    </div>
  );
}
