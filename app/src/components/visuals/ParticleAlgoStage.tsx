"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import {
  computeParticleTargets,
  PARTICLE_MODE_LABELS,
  resolveSemanticParticleMode,
  type ParticleBond,
  type ParticleOverlayRegion,
  type ParticleRole,
  type ParticleState,
  type SemanticParticleMode,
} from "@/lib/particle-physics";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { WorkbenchProblem } from "@/lib/schemas";
import type { MemoryFlowModel, StepVisualSceneModel } from "@/lib/trace-narration";
import { getVizThemePalette, type ThemeColorTokens } from "@/lib/viz-tokens";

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
  depth?: "beginner" | "standard" | "deep" | undefined;
}

interface PersistentOrb {
  id: string;
  idx: number;
  label: string;
  val: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  radius: number;
  targetRadius: number;
  role: ParticleRole;
  state: ParticleState;
  bucket?: number | undefined;
  hashHex?: string | undefined;
  complement?: string | undefined;
  heightNorm?: number | undefined;
  waterFill?: number | undefined;
  depth?: number | undefined;
  duplicate?: boolean | undefined;
}

interface HoveredTooltipState {
  id: string;
  summary: string;
  detail: string;
  x: number;
  y: number;
}

const MONO_FONT = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim().replace("#", "");
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return hex;
}

function pickReadableInk(hex: string, fallback: string): string {
  const clean = hex.trim().replace("#", "");
  if (clean.length !== 6) return fallback;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return fallback;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.56 ? "#0F172A" : "#FFFFFF";
}

function evalQuadBezier(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  u: number
): { x: number; y: number } {
  const inv = 1 - u;
  return {
    x: inv * inv * x0 + 2 * inv * u * cx + u * u * x1,
    y: inv * inv * y0 + 2 * inv * u * cy + u * u * y1,
  };
}

function parseNumericTargetFromProps(
  problem: WorkbenchProblem | undefined,
  sceneModel: StepVisualSceneModel | null | undefined,
  targetLabel: string | undefined
): number | null {
  if (targetLabel) {
    const m = targetLabel.match(/-?\d+(?:\.\d+)?/);
    if (m) {
      const num = Number(m[0]);
      if (Number.isFinite(num)) return num;
    }
  }
  const scalarHit = sceneModel?.scalars.find((s) =>
    /^(target|k|goal|amount|sum|capacity)$/i.test(s.name)
  );
  if (scalarHit && scalarHit.numericVal !== null && Number.isFinite(scalarHit.numericVal)) {
    return scalarHit.numericVal;
  }
  const secondArg = problem?.examples[0]?.input[1];
  if (typeof secondArg === "number" && Number.isFinite(secondArg)) {
    return secondArg;
  }
  return null;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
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

function toneToColor(tone: ParticleOverlayRegion["tone"], palette: ThemeColorTokens): string {
  switch (tone) {
    case "primary":
      return palette.accentPrimary;
    case "compare":
      return palette.accentCompare;
    case "success":
      return palette.accentSuccess;
    case "danger":
      return palette.accentDanger;
    case "water":
      return palette.accentWater;
    case "memory":
      return palette.accentMemory;
    default:
      return palette.inkMuted;
  }
}

function resolveOrbColors(
  orb: PersistentOrb,
  palette: ThemeColorTokens,
  isDark: boolean,
  isHovered: boolean
): { fill: string; stroke: string; ink: string; lineWidth: number } {
  let fill = palette.bgSurface;
  let stroke = palette.borderControl;
  let lineWidth = 1.4;

  if (orb.role === "bucket") {
    fill =
      orb.state === "visited"
        ? hexToRgba(palette.accentMemory, isDark ? 0.28 : 0.14)
        : palette.bgInset;
    stroke = orb.state === "visited" ? palette.accentMemory : palette.borderControl;
    lineWidth = 1.6;
  } else if (orb.state === "pruned" || orb.role === "pruned") {
    fill = hexToRgba(palette.accentDanger, isDark ? 0.34 : 0.16);
    stroke = palette.accentDanger;
    lineWidth = 2.2;
  } else if (orb.state === "matched" || orb.state === "sorted" || orb.state === "optimal") {
    fill = hexToRgba(palette.accentSuccess, isDark ? 0.85 : 0.88);
    stroke = isDark ? palette.accentSuccess : palette.accentSuccessCta;
    lineWidth = 2.2;
  } else if (orb.state === "duplicate") {
    fill = palette.accentCompare;
    stroke = isDark ? palette.accentCompare : palette.accentCompareInk;
    lineWidth = 2.4;
  } else if (orb.role === "left_caliper") {
    fill = palette.accentPrimary;
    stroke = palette.accentPrimaryHover;
    lineWidth = 2.5;
  } else if (orb.role === "right_caliper") {
    fill = palette.accentCompare;
    stroke = isDark ? palette.accentCompare : palette.accentCompareInk;
    lineWidth = 2.5;
  } else if (orb.role === "pivot") {
    fill = palette.accentLatency;
    stroke = palette.accentLatency;
    lineWidth = 2.3;
  } else if (orb.state === "active") {
    fill = palette.accentPrimary;
    stroke = palette.accentPrimaryHover;
    lineWidth = 2.5;
  } else if (orb.state === "visited") {
    fill = hexToRgba(palette.accentMemory, isDark ? 0.78 : 0.82);
    stroke = palette.accentMemory;
    lineWidth = 1.8;
  } else if (orb.state === "queued") {
    fill = hexToRgba(palette.accentLatency, isDark ? 0.28 : 0.16);
    stroke = palette.accentLatency;
    lineWidth = 1.7;
  } else if (orb.state === "discarded") {
    fill = palette.bgInset;
    stroke = hexToRgba(palette.inkMuted, 0.45);
    lineWidth = 1.1;
  }

  if (isHovered) {
    lineWidth += 1;
  }

  const ink =
    orb.role === "bucket" ||
    orb.state === "idle" ||
    orb.state === "discarded" ||
    orb.state === "queued" ||
    orb.state === "pruned"
      ? palette.inkPrimary
      : pickReadableInk(fill, palette.inkPrimary);

  return { fill, stroke, ink, lineWidth };
}

function buildOrbTooltip(orb: PersistentOrb, mode: SemanticParticleMode): { summary: string; detail: string } {
  const parts: string[] = [];
  if (orb.role === "bucket") {
    parts.push(`Bucket ${orb.label}`);
    parts.push(`keys=${orb.val}`);
    if (orb.hashHex) parts.push(orb.hashHex);
    return {
      summary: `${orb.label} · ${orb.val}`,
      detail: parts.join(" · "),
    };
  }

  parts.push(`idx=${orb.idx}`);
  parts.push(`val=${orb.val}`);
  if (orb.bucket !== undefined && mode === "hash") {
    parts.push(`bucket=B${orb.bucket}`);
    if (orb.hashHex) parts.push(`h=${orb.hashHex}`);
  }
  if (orb.complement !== undefined) {
    parts.push(`complement=${orb.complement}`);
  }
  if (orb.waterFill !== undefined && orb.waterFill > 0) {
    parts.push(`water=+${orb.waterFill}`);
  }
  if (orb.depth !== undefined && (mode === "graph_bfs" || mode === "backtracking")) {
    parts.push(`depth=${orb.depth}`);
  }
  parts.push(`state=${orb.state}`);

  return {
    summary: `[${orb.idx}] ${orb.label}${orb.complement !== undefined ? ` → need ${orb.complement}` : ""}`,
    detail: parts.join(" · "),
  };
}

/**
 * Semantic DSA Particle Physics Engine (Canvas2D).
 * Persistent entity-ID spring simulation covering all 7 domain physics modes with
 * deterministic scrubbing, true FNV-1a bucket hashing, demand-only rAF via
 * IntersectionObserver, dynamic prefers-reduced-motion support, and full theme parity.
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
  depth = "standard",
}: ParticleAlgoStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 480,
    height: compact ? 210 : 320,
  });
  const [hoveredTooltip, setHoveredTooltip] = useState<HoveredTooltipState | null>(null);
  const [reducedMotionActive, setReducedMotionActive] = useState(false);

  const palette = useMemo(() => getVizThemePalette(theme), [theme]);

  const fieldMode = useMemo<SemanticParticleMode>(
    () =>
      resolveSemanticParticleMode(
        problem?.patternTag ?? memFlow?.heapObjects[0]?.pyType ?? "hash",
        problem?.id
      ),
    [problem?.patternTag, problem?.id, memFlow?.heapObjects]
  );

  const semanticInput = useMemo(() => {
    const seq = sceneModel?.sequences[0];
    const dict = sceneModel?.dicts[0];

    let tokens: string[] = [];
    if (seq && seq.cells.length > 0) {
      tokens = seq.cells.slice(0, 12).map((c) => c.label);
    } else if (itemsProp && itemsProp.length > 0) {
      tokens = itemsProp.slice(0, 12);
    } else if (problem?.examples[0]?.input[0] !== undefined) {
      const first = problem.examples[0].input[0];
      if (typeof first === "string") {
        tokens = Array.from(first.slice(0, 12));
      } else {
        tokens = formatTaggedPyValue(first)
          .replace(/^\[|\]$/g, "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 12);
      }
    }
    if (tokens.length === 0) {
      tokens =
        fieldMode === "pointers"
          ? ["0", "1", "0", "2", "1", "0", "1", "3"]
          : fieldMode === "window"
            ? ["a", "b", "c", "a", "b", "c", "b"]
            : fieldMode === "sorting"
              ? ["9", "3", "7", "1", "5", "8", "2"]
              : fieldMode === "backtracking"
                ? ["1", "2", "3"]
                : ["2", "7", "11", "15"];
    }

    const activeSet = new Set<number>(activeIndicesProp ?? []);
    const pointerLabels = seq?.pointers.map((p) => {
      activeSet.add(p.index);
      return {
        index: p.index,
        varName: p.varName,
        slot: p.slot,
        role: p.role,
      };
    });

    const bucketEntries: Array<[string, string]> = dict
      ? dict.entries.slice(0, 8).map((e) => [e.key, e.value])
      : memFlow?.heapObjects
          .filter((h) => h.entries && h.entries.length > 0)
          .flatMap((h) => (h.entries ?? []).map((e) => [e.key, e.value] as [string, string]))
          .slice(0, 8) ?? [];

    const targetValue = parseNumericTargetFromProps(problem, sceneModel, targetLabel);

    return {
      tokens,
      activeIndices: activeSet.size > 0 ? Array.from(activeSet) : undefined,
      pointerLabels,
      bucketEntries,
      targetValue,
      targetLabel,
      compact,
      depth,
    };
  }, [sceneModel, memFlow, itemsProp, activeIndicesProp, problem, targetLabel, compact, depth, fieldMode]);

  const layout = useMemo(
    () => computeParticleTargets(fieldMode, semanticInput, stageSize.width, stageSize.height, activeBeatIdx),
    [fieldMode, semanticInput, stageSize.width, stageSize.height, activeBeatIdx]
  );

  // Persistent entity map & live refs (never cleared on step changes).
  const orbsRef = useRef<Map<string, PersistentOrb>>(new Map());
  const lastModeRef = useRef<SemanticParticleMode | null>(null);
  const bondsRef = useRef<ParticleBond[]>(layout.bonds);
  const overlaysRef = useRef<ParticleOverlayRegion[]>(layout.overlays);
  const modeRef = useRef<SemanticParticleMode>(fieldMode);
  const paletteRef = useRef<ThemeColorTokens>(palette);
  const isDarkRef = useRef<boolean>(theme === "dark");
  const compactRef = useRef<boolean>(compact);
  const depthRef = useRef<"beginner" | "standard" | "deep">(depth);
  const sizeRef = useRef<{ width: number; height: number }>(stageSize);
  const hoveredIdRef = useRef<string | null>(null);

  const pausedRef = useRef<boolean>(paused);
  const isInViewRef = useRef<boolean>(true);
  const isHiddenRef = useRef<boolean>(false);
  const isReducedMotionRef = useRef<boolean>(false);
  const simTimeRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);

  const drawFrame = useCallback((dt: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width: w, height: h } = sizeRef.current;
    const dpr = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
    const pal = paletteRef.current;
    const isDark = isDarkRef.current;
    const mode = modeRef.current;
    const isCompact = compactRef.current;
    const curDepth = depthRef.current;
    const reduced = isReducedMotionRef.current;
    const t = simTimeRef.current;
    const orbs = orbsRef.current;
    const bonds = bondsRef.current;
    const overlays = overlaysRef.current;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Canvas surface + faint blueprint matrix dots
    ctx.fillStyle = pal.stageBg;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = pal.stageGridStroke;
    const gridGap = isCompact ? 22 : 26;
    for (let gx = 16; gx < w; gx += gridGap) {
      for (let gy = 16; gy < h; gy += gridGap) {
        ctx.fillRect(gx, gy, 1.4, 1.4);
      }
    }

    // 2. Mode baseline guide lines (pointers / sorting)
    if (mode === "pointers" || mode === "sorting") {
      const baseY = h - (isCompact ? 44 : 54);
      ctx.strokeStyle = hexToRgba(pal.borderControl, 0.45);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(18, baseY);
      ctx.lineTo(w - 18, baseY);
      ctx.stroke();
    }

    // 3. Draw background overlays (bucket wells, water mist, window membrane, comparator gate, sorted rail)
    for (const ov of overlays) {
      const col = toneToColor(ov.tone, pal);
      if (ov.kind === "bucket_well") {
        roundRectPath(ctx, ov.x, ov.y, ov.w, ov.h, 8);
        ctx.fillStyle = hexToRgba(col, isDark ? 0.14 : 0.09);
        ctx.fill();
        ctx.lineWidth = ov.tone === "compare" ? 1.8 : 1.1;
        ctx.strokeStyle = hexToRgba(col, ov.tone === "muted" ? 0.35 : 0.72);
        ctx.stroke();

        ctx.fillStyle = pal.inkMuted;
        ctx.font = `700 9px ${MONO_FONT}`;
        ctx.textAlign = "left";
        ctx.fillText(ov.label ?? "", ov.x + 6, ov.y + ov.h / 2 + 3);

        ctx.textAlign = "right";
        ctx.fillStyle = (ov.value ?? 0) > 0 ? col : pal.inkMuted;
        ctx.fillText(
          curDepth === "deep" ? `n=${ov.value ?? 0}` : String(ov.value ?? 0),
          ov.x + ov.w - 6,
          ov.y + ov.h / 2 + 3
        );
      } else if (ov.kind === "water_column") {
        const grad = ctx.createLinearGradient(ov.x, ov.y, ov.x, ov.y + ov.h);
        grad.addColorStop(0, hexToRgba(pal.accentWater, isDark ? 0.38 : 0.28));
        grad.addColorStop(1, hexToRgba(pal.accentWater, isDark ? 0.14 : 0.10));
        ctx.fillStyle = grad;
        ctx.fillRect(ov.x, ov.y, ov.w, ov.h);
        // Meniscus line
        ctx.strokeStyle = hexToRgba(pal.accentWater, 0.85);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ov.x, ov.y);
        ctx.lineTo(ov.x + ov.w, ov.y);
        ctx.stroke();

        if (ov.h >= 16 && ov.label) {
          ctx.fillStyle = isDark ? pal.accentWater : pal.accentPrimaryHover;
          ctx.font = `700 9px ${MONO_FONT}`;
          ctx.textAlign = "center";
          ctx.fillText(ov.label, ov.x + ov.w / 2, ov.y + Math.min(12, ov.h - 2));
        }
      } else if (ov.kind === "window_membrane") {
        roundRectPath(ctx, ov.x, ov.y, ov.w, ov.h, 14);
        ctx.fillStyle = hexToRgba(col, isDark ? 0.14 : 0.10);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        if (!reduced) {
          ctx.setLineDash([7, 4]);
          ctx.lineDashOffset = -t * 16;
        }
        ctx.stroke();
        ctx.setLineDash([]);

        if (ov.label) {
          ctx.fillStyle = ov.tone === "compare" ? pal.accentCompareInk : pal.accentPrimary;
          ctx.font = `700 10px ${MONO_FONT}`;
          ctx.textAlign = "center";
          ctx.fillText(ov.label, ov.x + ov.w / 2, Math.max(36, ov.y - 6));
        }
      } else if (ov.kind === "comparator_gate") {
        roundRectPath(ctx, ov.x, ov.y, ov.w, ov.h, 10);
        ctx.fillStyle = hexToRgba(col, isDark ? 0.10 : 0.07);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(col, 0.55);
        ctx.lineWidth = 1.4;
        ctx.stroke();

        if (ov.label) {
          ctx.fillStyle = ov.tone === "compare" ? pal.accentCompareInk : pal.accentPrimary;
          ctx.font = `700 9.5px ${MONO_FONT}`;
          ctx.textAlign = "center";
          ctx.fillText(ov.label, ov.x + ov.w / 2, Math.max(36, ov.y + 12));
        }
      } else if (ov.kind === "sorted_rail") {
        roundRectPath(ctx, ov.x, ov.y, ov.w, ov.h, 4);
        ctx.fillStyle = hexToRgba(pal.accentSuccess, isDark ? 0.35 : 0.25);
        ctx.fill();
        ctx.strokeStyle = pal.accentSuccess;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        if (ov.label) {
          ctx.fillStyle = isDark ? pal.accentSuccess : pal.accentSuccessCta;
          ctx.font = `700 9px ${MONO_FONT}`;
          ctx.textAlign = "center";
          ctx.fillText(ov.label, ov.x + ov.w / 2, ov.y + ov.h + 11);
        }
      } else if (ov.kind === "caliper_marker") {
        ctx.save();
        ctx.strokeStyle = hexToRgba(col, 0.72);
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(ov.x, ov.y);
        ctx.lineTo(ov.x, ov.y + ov.h);
        ctx.stroke();
        ctx.setLineDash([]);
        if (ov.label) {
          ctx.fillStyle = col;
          ctx.font = `700 9.5px ${MONO_FONT}`;
          ctx.textAlign = "center";
          ctx.fillText(ov.label, ov.x, Math.max(36, ov.y - 3));
        }
        ctx.restore();
      } else if (ov.kind === "prune_ring") {
        const pulse = reduced ? 0 : (Math.sin(t * 4.5) * 0.5 + 0.5) * 14;
        const ringR = ov.w / 2 + pulse;
        ctx.beginPath();
        ctx.arc(ov.x, ov.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(pal.accentDanger, reduced ? 0.65 : 0.65 - (pulse / 14) * 0.42);
        ctx.lineWidth = 1.8;
        ctx.stroke();

        if (ov.label) {
          ctx.fillStyle = pal.accentDangerInk;
          ctx.font = `700 9px ${MONO_FONT}`;
          ctx.textAlign = "center";
          ctx.fillText(`✕ ${ov.label}`, ov.x, ov.y + ov.h / 2 + 12);
        }
      }
    }

    // 4. Spring-integrate persistent orbs (snap strictly when reduced-motion is enabled).
    for (const orb of orbs.values()) {
      if (reduced) {
        orb.x = orb.tx;
        orb.y = orb.ty;
        orb.vx = 0;
        orb.vy = 0;
        orb.radius = orb.targetRadius;
      } else if (dt > 0) {
        const stiffness = 140;
        const damping = 0.80;
        const fx = (orb.tx - orb.x) * stiffness;
        const fy = (orb.ty - orb.y) * stiffness;
        orb.vx = (orb.vx + fx * dt) * damping;
        orb.vy = (orb.vy + fy * dt) * damping;
        orb.x += orb.vx * dt;
        orb.y += orb.vy * dt;
        orb.radius += (orb.targetRadius - orb.radius) * Math.min(1, dt * 12);
      }
    }

    // 5. Draw height stems for pointers / sorting orbs
    if (mode === "pointers" || mode === "sorting") {
      const baseY = h - (isCompact ? 44 : 54);
      for (const orb of orbs.values()) {
        if (orb.role === "bucket") continue;
        const barW = isCompact ? 10 : 14;
        const top = orb.y;
        const barH = Math.max(4, baseY - top);
        const col =
          orb.state === "sorted"
            ? pal.accentSuccess
            : orb.role === "left_caliper" || orb.state === "active"
              ? pal.accentPrimary
              : orb.role === "right_caliper"
                ? pal.accentCompare
                : pal.borderControl;
        ctx.fillStyle = hexToRgba(col, orb.state === "discarded" ? 0.14 : isDark ? 0.25 : 0.18);
        ctx.fillRect(orb.x - barW / 2, top, barW, barH);
      }
    }

    // 6. Draw semantic bonds & strictly state-bound carrier particles (omitted under reduced motion!)
    for (let bi = 0; bi < bonds.length; bi += 1) {
      const bond = bonds[bi]!;
      const from = orbs.get(bond.fromId);
      const to = orbs.get(bond.toId);
      if (!from || !to) continue;

      let strokeColor = pal.borderControl;
      let lineW = 1.3;
      let dashed = false;
      let curveLift = 0;

      if (bond.kind === "complement_bond") {
        strokeColor = pal.accentSuccess;
        lineW = 2.6;
        curveLift = -32;
      } else if (bond.kind === "hash_probe") {
        strokeColor = bond.active ? pal.accentCompare : hexToRgba(pal.accentMemory, 0.42);
        lineW = bond.active ? 1.9 : 1.1;
        dashed = true;
        curveLift = -22;
      } else if (bond.kind === "swap_arc") {
        strokeColor = pal.accentCompare;
        lineW = 2.4;
        curveLift = -44;
      } else if (bond.kind === "edge_pulse") {
        strokeColor = bond.active ? pal.accentPrimary : hexToRgba(pal.inkMuted, 0.35);
        lineW = bond.active ? 2.1 : 1.2;
      } else if (bond.kind === "dfs_rewind") {
        strokeColor = pal.accentCompare;
        lineW = 2;
        dashed = true;
        curveLift = 22;
      } else if (bond.kind === "dp_optimal") {
        strokeColor = bond.active ? pal.accentSuccess : hexToRgba(pal.accentSuccess, 0.55);
        lineW = bond.active ? 2.8 : 1.8;
        curveLift = -26;
      } else if (bond.kind === "dp_ancestor") {
        strokeColor = bond.active ? pal.accentMemory : hexToRgba(pal.inkMuted, 0.32);
        lineW = bond.active ? 1.7 : 1;
        dashed = true;
        curveLift = -16;
      } else if (bond.kind === "branch_pick") {
        strokeColor = bond.active ? pal.accentPrimary : hexToRgba(pal.accentPrimary, 0.45);
        lineW = bond.active ? 2.1 : 1.3;
      } else if (bond.kind === "branch_skip") {
        strokeColor = bond.active ? pal.inkSecondary : hexToRgba(pal.inkMuted, 0.42);
        lineW = 1.2;
        dashed = true;
      } else if (bond.kind === "prune_wave") {
        strokeColor = pal.accentDanger;
        lineW = 2.2;
        dashed = true;
        curveLift = mode === "window" ? -24 : 0;
      } else if (bond.kind === "caliper_span") {
        strokeColor = pal.accentWater;
        lineW = 1.7;
        dashed = true;
        curveLift = -20;
      }

      const midX = (from.x + to.x) / 2;
      const midY = (from.y + to.y) / 2 + curveLift;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo(midX, midY, to.x, to.y);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineW;
      if (dashed) {
        ctx.setLineDash([5, 4]);
        if (!reduced && bond.active) {
          ctx.lineDashOffset = -t * 24;
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional arrowhead for active directed bonds (clarity in reduced motion too).
      if (bond.active && bond.kind !== "caliper_span" && bond.kind !== "complement_bond") {
        const prevPt = evalQuadBezier(from.x, from.y, midX, midY, to.x, to.y, 0.78);
        const endPt = evalQuadBezier(from.x, from.y, midX, midY, to.x, to.y, 0.86);
        const ang = Math.atan2(endPt.y - prevPt.y, endPt.x - prevPt.x);
        ctx.fillStyle = strokeColor;
        ctx.beginPath();
        ctx.moveTo(endPt.x, endPt.y);
        ctx.lineTo(endPt.x - Math.cos(ang - 0.5) * 6, endPt.y - Math.sin(ang - 0.5) * 6);
        ctx.lineTo(endPt.x - Math.cos(ang + 0.5) * 6, endPt.y - Math.sin(ang + 0.5) * 6);
        ctx.closePath();
        ctx.fill();
      }

      // Bond label pill on key active bonds (skip clutter in compact mode).
      if (bond.active && bond.label && (!isCompact || bond.kind === "complement_bond" || bond.kind === "swap_arc")) {
        const peak = evalQuadBezier(from.x, from.y, midX, midY, to.x, to.y, 0.5);
        ctx.font = `700 9px ${MONO_FONT}`;
        const tw = ctx.measureText(bond.label).width + 8;
        roundRectPath(ctx, peak.x - tw / 2, peak.y - 8, tw, 15, 4);
        ctx.fillStyle = hexToRgba(pal.bgSurface, 0.92);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(strokeColor, 0.75);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = strokeColor;
        ctx.textAlign = "center";
        ctx.fillText(bond.label, peak.x, peak.y + 3);
      }

      // Strictly state-bound carrier particles (ZERO filler sparks; ZERO under reduced motion!).
      if (!reduced && bond.active) {
        const packetCount =
          bond.kind === "complement_bond" || bond.kind === "swap_arc" ? 2 : 1;
        for (let p = 0; p < packetCount; p += 1) {
          const speed = bond.kind === "edge_pulse" ? 0.65 : bond.kind === "dfs_rewind" ? 0.8 : 0.55;
          const phase = (t * speed + bi * 0.17 + p * 0.5) % 1;
          const u = bond.kind === "swap_arc" && p === 1 ? 1 - phase : phase;
          const pt = evalQuadBezier(from.x, from.y, midX, midY, to.x, to.y, u);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, bond.kind === "complement_bond" ? 4.2 : 3.3, 0, Math.PI * 2);
          ctx.fillStyle = strokeColor;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, bond.kind === "complement_bond" ? 7.5 : 5.8, 0, Math.PI * 2);
          ctx.fillStyle = hexToRgba(strokeColor, 0.25);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 7. Draw persistent semantic orbs (skip rendering tiny duplicate circle behind bucket_well box)
    for (const orb of orbs.values()) {
      if (orb.role === "bucket") continue;

      const isHovered = hoveredIdRef.current === orb.id;
      const colors = resolveOrbColors(orb, pal, isDark, isHovered);

      // Subtle active focus halo
      if (orb.state === "active" || orb.state === "matched" || isHovered) {
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.radius + (isHovered ? 6 : 4), 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(colors.stroke, isDark ? 0.22 : 0.16);
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
      ctx.fillStyle = colors.fill;
      ctx.fill();
      ctx.lineWidth = colors.lineWidth;
      ctx.strokeStyle = colors.stroke;
      ctx.stroke();

      // Primary value/label inside orb
      ctx.fillStyle = colors.ink;
      ctx.font = `700 ${isCompact ? 9.5 : 11}px ${MONO_FONT}`;
      ctx.textAlign = "center";
      ctx.fillText(orb.label.slice(0, 6), orb.x, orb.y + 3.5);

      // Non-color semantic glyph & index footer beneath orb (WCAG 1.4.1)
      const subText =
        orb.state === "duplicate"
          ? `⚠[${orb.idx}]`
          : orb.state === "pruned"
            ? `✕`
            : orb.state === "sorted"
              ? `✓${orb.idx}`
              : mode === "backtracking"
                ? ""
                : `[${orb.idx}]`;

      if (subText) {
        ctx.fillStyle =
          orb.state === "duplicate"
            ? pal.accentCompareInk
            : orb.state === "pruned"
              ? pal.accentDangerInk
              : pal.inkMuted;
        ctx.font = `600 9px ${MONO_FONT}`;
        ctx.fillText(subText, orb.x, orb.y + orb.radius + 11);
      }

      // Deep depth badge: show compact FNV-1a digest chip above active hash token
      if (mode === "hash" && curDepth === "deep" && orb.hashHex && orb.state === "active") {
        ctx.fillStyle = pal.accentMemory;
        ctx.font = `700 8.5px ${MONO_FONT}`;
        ctx.fillText(`h=${orb.hashHex}`, orb.x, orb.y - orb.radius - 5);
      }
    }

    ctx.restore();
  }, []);

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const syncLoop = useCallback(() => {
    const canAnimate =
      !pausedRef.current &&
      isInViewRef.current &&
      !isHiddenRef.current &&
      !isReducedMotionRef.current;

    if (!canAnimate) {
      stopLoop();
      return;
    }

    if (rafIdRef.current !== null) return;
    lastTsRef.current = performance.now();

    const tick = (now: number) => {
      if (
        pausedRef.current ||
        !isInViewRef.current ||
        isHiddenRef.current ||
        isReducedMotionRef.current
      ) {
        rafIdRef.current = null;
        return;
      }
      const rawDt = Math.min(1 / 30, Math.max(0, (now - lastTsRef.current) / 1000));
      lastTsRef.current = now;
      simTimeRef.current += rawDt;
      drawFrame(rawDt);
      rafIdRef.current = requestAnimationFrame(tick);
    };
    rafIdRef.current = requestAnimationFrame(tick);
  }, [drawFrame, stopLoop]);

  // Effect 1: Sync latest layout/theme/depth into refs & update Persistent Identity Map (NEVER wipe on step change!).
  useEffect(() => {
    modeRef.current = fieldMode;
    bondsRef.current = layout.bonds;
    overlaysRef.current = layout.overlays;
    paletteRef.current = palette;
    isDarkRef.current = theme === "dark";
    compactRef.current = compact;
    depthRef.current = depth;
    sizeRef.current = stageSize;

    const map = orbsRef.current;
    if (lastModeRef.current !== fieldMode) {
      map.clear();
      lastModeRef.current = fieldMode;
    }

    const nextIds = new Set<string>();
    const snapNow = isReducedMotionRef.current;

    for (const target of layout.targets) {
      nextIds.add(target.id);
      const existing = map.get(target.id);
      if (existing) {
        // Preserve live (x, y, vx, vy, radius) for continuous spring motion across step advances & backward scrubs!
        existing.idx = target.idx;
        existing.label = target.label;
        existing.val = target.val;
        existing.tx = target.x;
        existing.ty = target.y;
        existing.targetRadius = target.radius;
        existing.role = target.role;
        existing.state = target.state;
        existing.bucket = target.bucket;
        existing.hashHex = target.hashHex;
        existing.complement = target.complement;
        existing.heightNorm = target.heightNorm;
        existing.waterFill = target.waterFill;
        existing.depth = target.depth;
        existing.duplicate = target.duplicate;
        if (snapNow) {
          existing.x = target.x;
          existing.y = target.y;
          existing.vx = 0;
          existing.vy = 0;
          existing.radius = target.radius;
        }
      } else {
        map.set(target.id, {
          id: target.id,
          idx: target.idx,
          label: target.label,
          val: target.val,
          x: target.x,
          y: target.y,
          vx: 0,
          vy: 0,
          tx: target.x,
          ty: target.y,
          radius: target.radius,
          targetRadius: target.radius,
          role: target.role,
          state: target.state,
          bucket: target.bucket,
          hashHex: target.hashHex,
          complement: target.complement,
          heightNorm: target.heightNorm,
          waterFill: target.waterFill,
          depth: target.depth,
          duplicate: target.duplicate,
        });
      }
    }

    for (const existingId of Array.from(map.keys())) {
      if (!nextIds.has(existingId)) {
        map.delete(existingId);
      }
    }

    drawFrame(0);
    syncLoop();
  }, [layout, fieldMode, palette, theme, compact, depth, stageSize, drawFrame, syncLoop]);

  // Effect 2: Sync `paused` prop cleanly without recreating canvas/orbs.
  useEffect(() => {
    pausedRef.current = paused;
    drawFrame(0);
    syncLoop();
  }, [paused, drawFrame, syncLoop]);

  // Effect 3: Manage canvas DPI sizing, ResizeObserver, IntersectionObserver, visibility, reduced-motion, and hover inspection.
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const applyCanvasSize = () => {
      const w = Math.max(260, Math.round(container.clientWidth || 480));
      const h = compact ? 210 : Math.max(290, Math.round(container.clientHeight || 320));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      sizeRef.current = { width: w, height: h };
      setStageSize((prev) =>
        Math.abs(prev.width - w) >= 1 || Math.abs(prev.height - h) >= 1 ? { width: w, height: h } : prev
      );
      drawFrame(0);
    };

    applyCanvasSize();

    // Dynamic prefers-reduced-motion listener
    const mql =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    const syncReduced = () => {
      const reduced = Boolean(mql?.matches);
      isReducedMotionRef.current = reduced;
      setReducedMotionActive(reduced);
      if (reduced) {
        for (const orb of orbsRef.current.values()) {
          orb.x = orb.tx;
          orb.y = orb.ty;
          orb.vx = 0;
          orb.vy = 0;
          orb.radius = orb.targetRadius;
        }
      }
      drawFrame(0);
      syncLoop();
    };
    syncReduced();
    mql?.addEventListener?.("change", syncReduced);

    // Visibilitychange guard
    const onVisibility = () => {
      isHiddenRef.current = Boolean(document.hidden);
      if (!document.hidden) {
        drawFrame(0);
      }
      syncLoop();
    };
    isHiddenRef.current = Boolean(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);

    // IntersectionObserver zero-GPU offscreen guard
    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              isInViewRef.current = entry.isIntersecting;
              if (entry.isIntersecting) {
                drawFrame(0);
              }
              syncLoop();
            },
            { threshold: 0.05 }
          )
        : null;
    io?.observe(container);

    // ResizeObserver
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(applyCanvasSize) : null;
    ro?.observe(container);

    // Rich hover hit-testing directly against persistent orb coordinates
    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      let hit: PersistentOrb | null = null;
      for (const orb of orbsRef.current.values()) {
        if (orb.role === "bucket") {
          const hw = compact ? 37 : 48;
          const hh = 18;
          if (Math.abs(px - orb.x) <= hw && Math.abs(py - orb.y) <= hh) {
            hit = orb;
            break;
          }
        } else if (Math.hypot(orb.x - px, orb.y - py) <= orb.radius + 9) {
          hit = orb;
          break;
        }
      }

      const nextId = hit?.id ?? null;
      if (nextId !== hoveredIdRef.current) {
        hoveredIdRef.current = nextId;
        drawFrame(0);
      }
      if (hit) {
        const info = buildOrbTooltip(hit, modeRef.current);
        setHoveredTooltip({
          id: hit.id,
          summary: info.summary,
          detail: info.detail,
          x: hit.x,
          y: hit.y,
        });
      } else {
        setHoveredTooltip((prev) => (prev ? null : prev));
      }
    };

    const onLeave = () => {
      hoveredIdRef.current = null;
      setHoveredTooltip(null);
      drawFrame(0);
    };

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);

    syncLoop();

    return () => {
      stopLoop();
      ro?.disconnect();
      io?.disconnect();
      mql?.removeEventListener?.("change", syncReduced);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
    };
  }, [compact, drawFrame, syncLoop, stopLoop]);

  const badgeStyle: React.CSSProperties = {
    backgroundColor: hexToRgba(palette.bgSurface, 0.92),
    borderColor: hexToRgba(palette.borderControl, 0.55),
    color: palette.inkPrimary,
  };

  const tooltipLeft = hoveredTooltip
    ? Math.max(12, Math.min(stageSize.width - 210, hoveredTooltip.x - 95))
    : 12;
  const tooltipTop = hoveredTooltip
    ? hoveredTooltip.y < 84
      ? hoveredTooltip.y + 26
      : hoveredTooltip.y - 46
    : 40;

  return (
    <div
      ref={containerRef}
      data-testid="particle-algo-stage"
      data-engine="particle_algo"
      data-particle-mode={fieldMode}
      data-reduced-motion={reducedMotionActive ? "true" : "false"}
      className={`relative w-full overflow-hidden rounded-xl border ${
        compact ? "h-[210px]" : "min-h-[320px] h-full"
      }`}
      style={{
        borderColor: hexToRgba(palette.borderControl, 0.55),
        backgroundColor: palette.stageBg,
      }}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-crosshair"
        aria-label={`${PARTICLE_MODE_LABELS[fieldMode]} — ${layout.summary}`}
      />

      <div className="pointer-events-none absolute top-2 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
        <span
          className="inline-flex items-center gap-1 rounded border px-2 py-0.5 font-semibold"
          style={{
            ...badgeStyle,
            color: theme === "dark" ? palette.accentPrimary : palette.accentPrimaryHover,
          }}
        >
          <Sparkles className="h-3 w-3 shrink-0" />
          <span>{PARTICLE_MODE_LABELS[fieldMode]}</span>
        </span>
        <div className="flex items-center gap-1.5">
          {depth === "deep" ? (
            <span
              className="rounded border px-1.5 py-0.5 text-[9.5px]"
              style={{
                ...badgeStyle,
                color: palette.inkSecondary,
              }}
            >
              bonds={layout.metrics.bondCount}
              {layout.metrics.waterTotal !== undefined ? ` · H2O=${layout.metrics.waterTotal}` : ""}
              {layout.metrics.duplicateCount ? ` · dup=${layout.metrics.duplicateCount}` : ""}
              {layout.metrics.prunedCount ? ` · pruned=${layout.metrics.prunedCount}` : ""}
            </span>
          ) : null}
          {targetLabel ? (
            <span
              className="rounded border px-2 py-0.5 font-semibold"
              style={{
                ...badgeStyle,
                color: theme === "dark" ? palette.accentCompare : palette.accentCompareInk,
              }}
            >
              {targetLabel.slice(0, 24)}
            </span>
          ) : null}
        </div>
      </div>

      {hoveredTooltip ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 max-w-[200px] rounded-md border px-2 py-1 font-mono text-[10px] shadow-sm"
          style={{
            left: tooltipLeft,
            top: tooltipTop,
            ...badgeStyle,
          }}
        >
          <div className="font-bold truncate">{hoveredTooltip.summary}</div>
          <div className="text-[9px] leading-tight" style={{ color: palette.inkSecondary }}>
            {hoveredTooltip.detail}
          </div>
        </div>
      ) : null}

      <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2 font-mono text-[10px]">
        <span
          className="rounded border px-2 py-0.5 truncate"
          style={{
            ...badgeStyle,
            color: palette.inkSecondary,
          }}
        >
          {hoveredTooltip
            ? hoveredTooltip.detail
            : voice === "story" && depth === "beginner"
              ? `${layout.summary} · hover any token orb`
              : layout.summary}
        </span>
      </div>
    </div>
  );
}
