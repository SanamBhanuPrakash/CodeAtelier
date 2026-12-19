"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type * as THREE from "three";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Layers,
  MousePointerClick,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
} from "lucide-react";
import { RichCodeProse } from "@/components/ui/RichCodeProse";
import {
  ANIMATION_LAB_MODULES,
  MASTER_TAXONOMY_GROUPS,
  type LabEngineId,
  type LabParamKey,
} from "@/lib/animation-curriculum";
import { validateGlslFragmentSafety } from "@/lib/glsl-safety";
import {
  getVizThemePalette,
  STUDIO_SWATCH_PRESETS,
  type ThemeMode,
} from "@/lib/viz-tokens";
import { webglContextPool } from "@/lib/webgl-context-pool";

type CameraPreset = "iso" | "front" | "top" | "custom";
type InspectorTabId = "code" | "how" | "dsa";
type SwatchId = (typeof STUDIO_SWATCH_PRESETS)[number]["id"];

const CAMERA_PRESETS: Record<Exclude<CameraPreset, "custom">, { theta: number; phi: number; radius: number }> = {
  iso: { theta: 0.65, phi: 0.48, radius: 9.2 },
  front: { theta: 0, phi: 0.05, radius: 9.0 },
  top: { theta: 0, phi: 1.44, radius: 9.5 },
};

const DEFAULT_FRAGMENT_SHADER = `precision mediump float;
uniform float uTime;
uniform float uScale;
uniform vec2 uMouse;
uniform vec3 uColor;
varying vec2 vUv;

void main() {
  vec2 p = (vUv - 0.5) * uScale;
  float d = length(p - (uMouse - 0.5) * uScale);
  float wave = sin(p.x * 3.0 + uTime + sin(p.y * 2.4 - uTime * 0.7));
  float ripple = cos(d * 10.0 - uTime * 3.0) * exp(-d * 1.4);
  float val = 0.5 + 0.35 * wave + 0.45 * ripple;
  vec3 col = mix(vec3(0.05, 0.08, 0.14), uColor, smoothstep(0.15, 0.95, val));
  gl_FragColor = vec4(col, 1.0);
}`;

const SHADER_PRESETS: Record<"plasma" | "hologram" | "dissolve", string> = {
  plasma: DEFAULT_FRAGMENT_SHADER,
  hologram: `precision mediump float;
uniform float uTime;
uniform float uScale;
uniform vec2 uMouse;
uniform vec3 uColor;
varying vec2 vUv;

void main() {
  float scan = 0.55 + 0.45 * sin(vUv.y * 120.0 * (uScale * 0.25) - uTime * 6.0);
  float ring = abs(sin(length(vUv - uMouse) * 14.0 - uTime * 3.5));
  float edge = pow(1.0 - min(vUv.x, min(vUv.y, min(1.0 - vUv.x, 1.0 - vUv.y))) * 2.0, 1.6);
  vec3 col = uColor * (scan * 0.5 + 0.35) + vec3(0.25, 0.75, 1.0) * ring * 0.35 + edge * uColor;
  gl_FragColor = vec4(col * 0.85, 1.0);
}`,
  dissolve: `precision mediump float;
uniform float uTime;
uniform float uScale;
uniform vec2 uMouse;
uniform vec3 uColor;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
void main() {
  float n = noise(vUv * (uScale * 2.5)) * 0.65 + noise(vUv * (uScale * 5.0)) * 0.35;
  float thresh = 0.5 + 0.38 * sin(uTime * 1.4);
  if (n < thresh) {
    gl_FragColor = vec4(0.05, 0.06, 0.09, 1.0);
    return;
  }
  float edgeGlow = 1.0 - smoothstep(thresh, thresh + 0.08, n);
  vec3 col = mix(vec3(0.14, 0.42, 0.78), uColor * 1.4, edgeGlow);
  gl_FragColor = vec4(col, 1.0);
}`,
};

function readActiveDomTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  const attr = document.documentElement.dataset.theme;
  if (attr === "light" || attr === "dark") return attr;
  return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
}

function subscribeActiveDomTheme(onStoreChange: () => void): () => void {
  const mo = new MutationObserver(() => onStoreChange());
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  mq?.addEventListener?.("change", onStoreChange);
  return () => {
    mo.disconnect();
    mq?.removeEventListener?.("change", onStoreChange);
  };
}

interface ParsedSnippetResult {
  ok: boolean;
  error?: string;
  updates: Partial<Record<"count" | "speed" | "gravity" | "stiffness" | "scale", number>>;
}

const PARAM_BOUNDS: Record<"count" | "speed" | "gravity" | "stiffness" | "scale", { min: number; max: number }> = {
  count: { min: 50, max: 1000 },
  speed: { min: 0.1, max: 3.0 },
  gravity: { min: 0, max: 320 },
  stiffness: { min: 20, max: 320 },
  scale: { min: 1.0, max: 8.0 },
};

/**
 * Pure static numeric assignment parser for interactive simulation snippets (zero eval / Function).
 */
function parseSafeSnippetParameters(
  source: string,
  supportedParams: LabParamKey[]
): ParsedSnippetResult {
  if (source.length > 16_000) {
    return { ok: false, error: "Snippet exceeds 16 KB safety limit.", updates: {} };
  }
  if (/\b(eval|Function)\s*\(|while\s*\(\s*true\s*\)/i.test(source)) {
    return {
      ok: false,
      error: "Blocked dynamic execution or unbounded loop inside snippet.",
      updates: {},
    };
  }
  let braceDepth = 0;
  for (let i = 0; i < source.length; i += 1) {
    if (source[i] === "{") braceDepth += 1;
    else if (source[i] === "}") braceDepth -= 1;
    if (braceDepth < 0) {
      return { ok: false, error: "Unmatched closing brace `}` detected in snippet.", updates: {} };
    }
  }
  if (braceDepth !== 0) {
    return { ok: false, error: "Unclosed brace `{` detected in snippet.", updates: {} };
  }

  const updates: ParsedSnippetResult["updates"] = {};
  const numericKeys = ["count", "speed", "gravity", "stiffness", "scale"] as const;

  for (const key of numericKeys) {
    if (!supportedParams.includes(key)) continue;
    const re = new RegExp(`(?:^|[\\n;])\\s*(?:\\/\\/\\s*)?(?:const|let|var)?\\s*${key}\\s*=\\s*([^;\\n/]+)`, "m");
    const match = re.exec(source);
    if (!match) continue;
    const rawVal = (match[1] ?? "").trim();
    const num = Number(rawVal);
    if (!Number.isFinite(num)) {
      return {
        ok: false,
        error: `Parameter '${key}' must be a finite numeric literal (found "${rawVal}").`,
        updates: {},
      };
    }
    const { min, max } = PARAM_BOUNDS[key];
    updates[key] = Math.max(min, Math.min(max, num));
  }

  return { ok: true, updates };
}

function getContrastCheckClass(hex: string): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "text-[#090D16]" : "text-white";
}

export function AnimationLab() {
  const themeMode = useSyncExternalStore<ThemeMode>(
    subscribeActiveDomTheme,
    readActiveDomTheme,
    () => "dark"
  );
  const palette = useMemo(() => getVizThemePalette(themeMode), [themeMode]);

  const [selectedId, setSelectedId] = useState<LabEngineId>("particles_2d");
  const activeSpec = useMemo(
    () => ANIMATION_LAB_MODULES.find((m) => m.id === selectedId) ?? ANIMATION_LAB_MODULES[0]!,
    [selectedId]
  );

  // Respect prefers-reduced-motion on initial mount cleanly
  const [paused, setPaused] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  });

  // Simulation parameters
  const [count, setCount] = useState(320);
  const [speed, setSpeed] = useState(1.0);
  const [gravity, setGravity] = useState(140);
  const [stiffness, setStiffness] = useState(140);
  const [scaleParam, setScaleParam] = useState(4.0);
  const [swatchId, setSwatchId] = useState<SwatchId>("cobalt");

  const activeSwatch = useMemo(
    () => STUDIO_SWATCH_PRESETS.find((s) => s.id === swatchId) ?? STUDIO_SWATCH_PRESETS[0]!,
    [swatchId]
  );
  const colorHex = themeMode === "dark" ? activeSwatch.darkHex : activeSwatch.hex;

  const [mouseEnabled, setMouseEnabled] = useState(true);
  const [repelMode, setRepelMode] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [boidsOrCloth, setBoidsOrCloth] = useState<"boids" | "cloth">("boids");
  const [genOrTree, setGenOrTree] = useState<"flow" | "tree">("flow");
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("iso");

  // Inspector tabs & accordion
  const [inspectorTab, setInspectorTab] = useState<InspectorTabId>("code");
  const [openAccordion, setOpenAccordion] = useState<"principle" | "math" | "perf" | null>("principle");
  const [showTaxonomy, setShowTaxonomy] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Live Editable Shader / Simulation Snippet buffers
  const [shaderCode, setShaderCode] = useState(DEFAULT_FRAGMENT_SHADER);
  const [appliedShader, setAppliedShader] = useState(DEFAULT_FRAGMENT_SHADER);
  const [shaderError, setShaderError] = useState<string | null>(null);
  const [snippetDrafts, setSnippetDrafts] = useState<Partial<Record<LabEngineId, string>>>({});
  const [snippetStatus, setSnippetStatus] = useState<{ kind: "ok" | "error"; msg: string } | null>(null);

  const [resetNonce, setResetNonce] = useState(0);
  const [gpuInfo, setGpuInfo] = useState<string>("Checking browser WebGPU support...");
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);

  const viewportWrapRef = useRef<HTMLDivElement | null>(null);
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
  const threeHostRef = useRef<HTMLDivElement | null>(null);
  const viewportSizeRef = useRef<{ w: number; h: number }>({ w: 720, h: 420 });
  const isVisibleRef = useRef<boolean>(true);
  const pausedRef = useRef<boolean>(paused);

  const demandRender2dRef = useRef<(() => void) | null>(null);
  const ensureRunning2dRef = useRef<(() => void) | null>(null);
  const demandRender3dRef = useRef<(() => void) | null>(null);
  const ensureRunning3dRef = useRef<(() => void) | null>(null);

  const pointerRef = useRef<{ x: number; y: number; normX: number; normY: number; down: boolean }>({
    x: 340,
    y: 200,
    normX: 0.5,
    normY: 0.5,
    down: false,
  });

  // Auto-orbit strictly OFF by default; manual drag & wheel zoom only
  const orbitRef = useRef<{
    theta: number;
    phi: number;
    radius: number;
    drag: boolean;
    lx: number;
    ly: number;
  }>({
    ...CAMERA_PRESETS.iso,
    drag: false,
    lx: 0,
    ly: 0,
  });

  const paramsRef = useRef({
    paused,
    count,
    speed,
    gravity,
    stiffness,
    scaleParam,
    colorHex,
    themeMode,
    palette,
    mouseEnabled,
    repelMode,
    wireframe,
    boidsOrCloth,
    genOrTree,
  });

  useEffect(() => {
    pausedRef.current = paused;
    paramsRef.current = {
      paused,
      count,
      speed,
      gravity,
      stiffness,
      scaleParam,
      colorHex,
      themeMode,
      palette,
      mouseEnabled,
      repelMode,
      wireframe,
      boidsOrCloth,
      genOrTree,
    };
    if (!paused) {
      ensureRunning2dRef.current?.();
      ensureRunning3dRef.current?.();
    } else {
      demandRender2dRef.current?.();
      demandRender3dRef.current?.();
    }
  }, [
    paused,
    count,
    speed,
    gravity,
    stiffness,
    scaleParam,
    colorHex,
    themeMode,
    palette,
    mouseEnabled,
    repelMode,
    wireframe,
    boidsOrCloth,
    genOrTree,
  ]);

  const isThreeEngine =
    selectedId === "galaxy_gpu" || selectedId === "mesh_3d" || selectedId === "glsl_shader";
  const isOrbit3dEngine = selectedId === "galaxy_gpu" || selectedId === "mesh_3d";

  // Wheel zoom listener on 3D stages (non-passive so scrolling canvas zooms cleanly without scrolling page)
  useEffect(() => {
    const wrap = viewportWrapRef.current;
    if (!wrap || !isOrbit3dEngine || webglUnavailable) return;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const nextRadius = orbitRef.current.radius + ev.deltaY * 0.008;
      orbitRef.current.radius = Math.max(4.2, Math.min(16.0, nextRadius));
      setCameraPreset("custom");
      demandRender3dRef.current?.();
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => wrap.removeEventListener("wheel", onWheel);
  }, [isOrbit3dEngine, webglUnavailable]);

  // Live WebGPU capability probe when inspecting WebGPU Telemetry Lab
  useEffect(() => {
    if (selectedId !== "webgpu_perf") return;
    let cancelled = false;
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<{ name?: string; limits?: Record<string, number> } | null> };
    };
    if (!nav.gpu) {
      const id = window.setTimeout(() => {
        if (!cancelled) {
          setGpuInfo("navigator.gpu unavailable in this browser/driver; using WebGL2 / Canvas2D cleanly.");
        }
      }, 0);
      return () => {
        cancelled = true;
        window.clearTimeout(id);
      };
    }
    void nav.gpu
      .requestAdapter()
      .then((adapter) => {
        if (cancelled) return;
        if (!adapter) {
          setGpuInfo("WebGPU API present, but no physical GPU adapter returned (VM/headless fallback).");
        } else {
          setGpuInfo("WebGPU Adapter active & Compute Shaders ready (WGSL supported).");
        }
      })
      .catch(() => {
        if (!cancelled) setGpuInfo("WebGPU adapter request rejected or restricted cleanly.");
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  // 2D Canvas Engine with strict IntersectionObserver + pausedRef 0%-CPU loop discipline
  useEffect(() => {
    if (isThreeEngine && !webglUnavailable) return;
    const cvs = canvas2dRef.current;
    const wrap = viewportWrapRef.current;
    if (!cvs || !wrap) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;

    let w = Math.max(240, wrap.clientWidth || 680);
    let h = Math.max(240, wrap.clientHeight || 420);
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const applySize = () => {
      w = Math.max(240, wrap.clientWidth || 680);
      h = Math.max(240, wrap.clientHeight || 420);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      viewportSizeRef.current = { w, h };
      cvs.width = Math.round(w * dpr);
      cvs.height = Math.round(h * dpr);
      cvs.style.width = `${w}px`;
      cvs.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    applySize();

    const springState = { x: w * 0.28, y: h * 0.5, vx: 0, vy: 0, tx: w * 0.72, ty: h * 0.5 };
    const particles = Array.from({ length: 1000 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 140,
      vy: (Math.random() - 0.5) * 140,
      size: 1.8 + Math.random() * 2.6,
    }));
    const boids = Array.from({ length: 250 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 120,
      vy: (Math.random() - 0.5) * 120,
    }));

    const cols = 16;
    const rows = 10;
    const spacing = Math.min(26, Math.max(16, Math.floor((w - 60) / cols)));
    const clothNodes: Array<{ x: number; y: number; ox: number; oy: number; pinned: boolean }> = [];
    const clothLinks: Array<{ a: number; b: number }> = [];
    const startClothX = w / 2 - ((cols - 1) * spacing) / 2;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const px = startClothX + c * spacing;
        const py = 46 + r * spacing;
        clothNodes.push({ x: px, y: py, ox: px, oy: py, pinned: r === 0 && c % 3 === 0 });
        const idx = r * cols + c;
        if (c > 0) clothLinks.push({ a: idx - 1, b: idx });
        if (r > 0) clothLinks.push({ a: idx - cols, b: idx });
      }
    }

    const flowWalkers = Array.from({ length: 1000 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
    }));

    const frameHistory: number[] = Array(120).fill(16.6);
    let simTime = 0;
    let lastTs = performance.now();
    let rafId = 0;
    let demandRafId = 0;
    let unmounted = false;

    const drawRecursiveBranch = (
      x: number,
      y: number,
      len: number,
      angle: number,
      depth: number,
      wind: number,
      spread: number,
      tipColor: string,
      trunkColor: string
    ) => {
      if (depth <= 0 || len < 3) return;
      const nx = x + Math.cos(angle) * len;
      const ny = y + Math.sin(angle) * len;
      ctx.strokeStyle = depth <= 2 ? tipColor : trunkColor;
      ctx.lineWidth = Math.max(1, depth * 0.9);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();

      drawRecursiveBranch(nx, ny, len * 0.72, angle - spread + wind, depth - 1, wind, spread, tipColor, trunkColor);
      drawRecursiveBranch(nx, ny, len * 0.72, angle + spread + wind * 0.8, depth - 1, wind, spread, tipColor, trunkColor);
    };

    const renderFrame = (now: number, forceFadeReset = false) => {
      const rawDt = Math.max(0.001, Math.min(0.035, (now - lastTs) / 1000));
      const frameMs = Math.max(1, Math.min(50, now - lastTs));
      lastTs = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const p = paramsRef.current;
      const pal = p.palette;
      const isDark = p.themeMode === "dark";
      const dt = p.paused ? 0 : rawDt * p.speed;
      simTime += dt;

      if (forceFadeReset) {
        ctx.fillStyle = pal.stageBg;
        ctx.fillRect(0, 0, w, h);
      }

      if (selectedId === "spring_svg") {
        ctx.fillStyle = pal.stageBg;
        ctx.fillRect(0, 0, w, h);

        if (p.mouseEnabled && pointerRef.current.down) {
          springState.tx = pointerRef.current.x;
          springState.ty = pointerRef.current.y;
        } else if (!p.paused) {
          const rx = Math.min(180, w * 0.28);
          const ry = Math.min(95, h * 0.25);
          springState.tx = w * 0.5 + Math.cos(simTime * 1.1) * rx;
          springState.ty = h * 0.5 + Math.sin(simTime * 0.75) * ry;
        }

        const k = Math.max(20, p.stiffness);
        const damp = Math.max(2, p.scaleParam * 2.2);
        const fx = -k * (springState.x - springState.tx) - damp * springState.vx;
        const fy = -k * (springState.y - springState.ty) - damp * springState.vy;
        springState.vx += fx * dt;
        springState.vy += fy * dt;
        springState.x += springState.vx * dt;
        springState.y += springState.vy * dt;

        ctx.strokeStyle = isDark ? "rgba(56, 189, 248, 0.35)" : "rgba(37, 99, 235, 0.32)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(w * 0.14, h * 0.5);
        ctx.quadraticCurveTo(springState.x, springState.y, w * 0.86, h * 0.5);
        ctx.stroke();

        ctx.strokeStyle = pal.borderControl;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(springState.x, springState.y);
        ctx.lineTo(springState.tx, springState.ty);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = pal.accentPrimary;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(springState.tx, springState.ty, 10, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = p.colorHex;
        ctx.beginPath();
        ctx.arc(springState.x, springState.y, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pal.inkPrimary;
        ctx.font = "12px monospace";
        ctx.fillText(
          `k=${k.toFixed(0)}  c=${damp.toFixed(1)}  v=(${springState.vx.toFixed(0)}, ${springState.vy.toFixed(0)})`,
          16,
          26
        );
      } else if (selectedId === "particles_2d" || isThreeEngine) {
        ctx.fillStyle = isDark ? "rgba(9, 13, 22, 0.18)" : "rgba(248, 250, 252, 0.22)";
        ctx.fillRect(0, 0, w, h);

        const activeCount = Math.min(particles.length, p.count);
        const mx = pointerRef.current.x;
        const my = pointerRef.current.y;
        const mSign = p.repelMode ? -1 : 1;

        for (let i = 0; i < activeCount; i += 1) {
          const pt = particles[i]!;
          if (dt > 0) {
            pt.vy += (p.gravity - 100) * 1.4 * dt;
            if (p.mouseEnabled) {
              const dx = mx - pt.x;
              const dy = my - pt.y;
              const dSq = dx * dx + dy * dy + 650;
              const inv = 1 / Math.sqrt(dSq);
              const f = (mSign * 52000 * p.scaleParam) / dSq;
              pt.vx += dx * inv * f * dt;
              pt.vy += dy * inv * f * dt;
            }
            pt.vx *= 0.992;
            pt.vy *= 0.992;
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;

            if (pt.x < 4 || pt.x > w - 4) {
              pt.vx *= -0.82;
              pt.x = Math.max(4, Math.min(w - 4, pt.x));
            }
            if (pt.y < 4 || pt.y > h - 4) {
              pt.vy *= -0.82;
              pt.y = Math.max(4, Math.min(h - 4, pt.y));
            }
          }
          ctx.fillStyle = i % 3 === 0 ? pal.accentPrimary : p.colorHex;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        if (p.mouseEnabled) {
          ctx.strokeStyle = p.repelMode ? pal.accentDanger : pal.accentPrimary;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(mx, my, 18, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (selectedId === "boids_verlet") {
        ctx.fillStyle = pal.stageBg;
        ctx.fillRect(0, 0, w, h);

        if (p.boidsOrCloth === "boids") {
          const n = Math.min(boids.length, Math.max(25, Math.round(p.count / 4)));
          const cellSize = 56;
          const grid = new Map<number, number[]>();
          if (dt > 0) {
            for (let i = 0; i < n; i += 1) {
              const bx = Math.floor(boids[i]!.x / cellSize);
              const by = Math.floor(boids[i]!.y / cellSize);
              const key = (bx << 16) ^ (by & 0xffff);
              let bucket = grid.get(key);
              if (!bucket) {
                bucket = [];
                grid.set(key, bucket);
              }
              bucket.push(i);
            }
          }
          const sepWeight = p.scaleParam * (0.65 + p.stiffness / 320);
          for (let i = 0; i < n; i += 1) {
            const b = boids[i]!;
            if (dt > 0) {
              let avgX = 0,
                avgY = 0,
                avgVx = 0,
                avgVy = 0,
                sepX = 0,
                sepY = 0,
                neigh = 0;
              const cx = Math.floor(b.x / cellSize);
              const cy = Math.floor(b.y / cellSize);
              for (let ox = -1; ox <= 1; ox += 1) {
                for (let oy = -1; oy <= 1; oy += 1) {
                  const list = grid.get(((cx + ox) << 16) ^ ((cy + oy) & 0xffff));
                  if (!list) continue;
                  for (let k = 0; k < list.length; k += 1) {
                    const j = list[k]!;
                    if (i === j) continue;
                    const other = boids[j]!;
                    const dx = other.x - b.x;
                    const dy = other.y - b.y;
                    const d = Math.hypot(dx, dy);
                    if (d < 56) {
                      avgX += other.x;
                      avgY += other.y;
                      avgVx += other.vx;
                      avgVy += other.vy;
                      neigh += 1;
                      if (d < 22 && d > 0.1) {
                        sepX -= (dx / d) * (22 - d);
                        sepY -= (dy / d) * (22 - d);
                      }
                    }
                  }
                }
              }
              if (neigh > 0) {
                b.vx += ((avgX / neigh - b.x) * 0.4 + (avgVx / neigh - b.vx) * 0.5 + sepX * sepWeight) * dt;
                b.vy += ((avgY / neigh - b.y) * 0.4 + (avgVy / neigh - b.vy) * 0.5 + sepY * sepWeight) * dt;
              }
              if (p.mouseEnabled) {
                const mx = pointerRef.current.x - b.x;
                const my = pointerRef.current.y - b.y;
                if (Math.hypot(mx, my) < 120) {
                  b.vx -= mx * (p.repelMode ? 4 : -1.5) * dt;
                  b.vy -= my * (p.repelMode ? 4 : -1.5) * dt;
                }
              }
              const spd = Math.hypot(b.vx, b.vy) || 1;
              const clampSpd = Math.max(55, Math.min(185, spd));
              b.vx = (b.vx / spd) * clampSpd;
              b.vy = (b.vy / spd) * clampSpd;
              b.x = (b.x + b.vx * dt + w) % w;
              b.y = (b.y + b.vy * dt + h) % h;
            }
            const ang = Math.atan2(b.vy, b.vx);
            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.rotate(ang);
            ctx.fillStyle = p.colorHex;
            ctx.beginPath();
            ctx.moveTo(8, 0);
            ctx.lineTo(-5, 4);
            ctx.lineTo(-5, -4);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        } else {
          if (dt > 0) {
            const substeps = Math.max(1, Math.min(6, Math.round(p.stiffness / 55)));
            const relax = Math.min(0.85, 0.25 + (p.stiffness / 320) * 0.5);
            for (const node of clothNodes) {
              if (node.pinned) continue;
              const vx = (node.x - node.ox) * 0.985;
              const vy = (node.y - node.oy) * 0.985;
              node.ox = node.x;
              node.oy = node.y;
              node.x += vx + Math.sin(simTime * 2 + node.y * 0.02) * p.scaleParam * 0.18;
              node.y += vy + (p.gravity * 0.04) * dt * 60;
              if (p.mouseEnabled && pointerRef.current.down) {
                const dx = pointerRef.current.x - node.x;
                const dy = pointerRef.current.y - node.y;
                if (Math.hypot(dx, dy) < 55) {
                  node.x += dx * 0.3;
                  node.y += dy * 0.3;
                }
              }
            }
            for (let iter = 0; iter < substeps; iter += 1) {
              for (const lk of clothLinks) {
                const a = clothNodes[lk.a]!;
                const b = clothNodes[lk.b]!;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const d = Math.hypot(dx, dy) || 1;
                const corr = ((d - spacing) / d) * relax;
                if (!a.pinned) {
                  a.x += dx * corr;
                  a.y += dy * corr;
                }
                if (!b.pinned) {
                  b.x -= dx * corr;
                  b.y -= dy * corr;
                }
              }
            }
          }
          ctx.strokeStyle = p.colorHex;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (const lk of clothLinks) {
            const a = clothNodes[lk.a]!;
            const b = clothNodes[lk.b]!;
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
          ctx.stroke();
        }
      } else if (selectedId === "generative_art") {
        if (p.genOrTree === "flow") {
          ctx.fillStyle = isDark ? "rgba(9, 13, 22, 0.05)" : "rgba(248, 250, 252, 0.08)";
          ctx.fillRect(0, 0, w, h);
          const countActive = Math.min(flowWalkers.length, p.count);
          const freq = 0.004 * p.scaleParam;
          for (let i = 0; i < countActive; i += 1) {
            const fl = flowWalkers[i]!;
            const ox = fl.x;
            const oy = fl.y;
            if (dt > 0) {
              const theta =
                (Math.sin(fl.x * freq + simTime * 0.4) +
                  Math.cos(fl.y * freq - simTime * 0.3) +
                  0.5 * Math.sin((fl.x + fl.y) * freq * 1.6)) *
                Math.PI;
              fl.x += Math.cos(theta) * 95 * dt;
              fl.y += Math.sin(theta) * 95 * dt;
              if (fl.x < 0 || fl.x > w || fl.y < 0 || fl.y > h) {
                fl.x = Math.random() * w;
                fl.y = Math.random() * h;
                continue;
              }
            }
            ctx.strokeStyle = i % 2 === 0 ? p.colorHex : pal.accentPrimary;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(fl.x, fl.y);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = pal.stageBg;
          ctx.fillRect(0, 0, w, h);
          const wind = Math.sin(simTime * 1.4) * (0.04 + p.speed * 0.035);
          const depth = Math.max(4, Math.min(10, Math.round(p.scaleParam + 3)));
          const trunkLen = Math.min(92, h * 0.24);
          drawRecursiveBranch(
            w / 2,
            h - 20,
            trunkLen,
            -Math.PI / 2,
            depth,
            wind,
            0.38,
            p.colorHex,
            pal.inkSecondary
          );
        }
      } else if (selectedId === "webgpu_perf") {
        if (dt > 0) {
          frameHistory.push(frameMs);
          if (frameHistory.length > 120) frameHistory.shift();
        }
        ctx.fillStyle = pal.stageBg;
        ctx.fillRect(0, 0, w, h);

        // Subtle workgroup sweep grid modulated by sample cadence (`p.speed`)
        const sweepX = ((simTime * 90) % Math.max(1, w - 40)) + 20;
        ctx.strokeStyle = isDark ? "rgba(56, 189, 248, 0.14)" : "rgba(37, 99, 235, 0.12)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sweepX, 42);
        ctx.lineTo(sweepX, h - 24);
        ctx.stroke();

        const y60 = h - (16.67 / 40) * (h - 72) - 28;
        const y120 = h - (8.33 / 40) * (h - 72) - 28;
        ctx.strokeStyle = pal.accentSuccess;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(20, y60);
        ctx.lineTo(w - 20, y60);
        ctx.stroke();
        ctx.strokeStyle = pal.accentPrimary;
        ctx.beginPath();
        ctx.moveTo(20, y120);
        ctx.lineTo(w - 20, y120);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = isDark ? pal.accentSuccess : pal.accentSuccessCta;
        ctx.font = "11px monospace";
        ctx.fillText("16.67 ms budget (60 FPS)", 24, y60 - 6);
        ctx.fillStyle = pal.accentPrimary;
        ctx.fillText("8.33 ms budget (120 FPS)", 24, y120 - 6);

        ctx.strokeStyle = p.colorHex;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        frameHistory.forEach((msVal, idx) => {
          const x = 20 + (idx / 119) * (w - 40);
          const y = h - 28 - (Math.min(40, msVal) / 40) * (h - 72);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();

        ctx.fillStyle = pal.inkPrimary;
        ctx.font = "bold 12px monospace";
        ctx.fillText(
          `Frame Delta: ${frameMs.toFixed(1)} ms (${Math.round(1000 / frameMs)} FPS) · Cadence ${p.speed.toFixed(1)}×`,
          20,
          28
        );
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (unmounted) return;
      if (pausedRef.current || !isVisibleRef.current || document.hidden) {
        return;
      }
      renderFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const ensureRunning = () => {
      if (unmounted || rafId !== 0) return;
      if (pausedRef.current || !isVisibleRef.current || document.hidden) return;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const requestDemandRender = () => {
      if (unmounted || demandRafId !== 0) return;
      demandRafId = window.requestAnimationFrame((now) => {
        demandRafId = 0;
        if (!unmounted && isVisibleRef.current && !document.hidden) {
          lastTs = now;
          renderFrame(now);
        }
      });
    };

    ensureRunning2dRef.current = ensureRunning;
    demandRender2dRef.current = requestDemandRender;

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            applySize();
            requestDemandRender();
          })
        : null;
    ro?.observe(wrap);

    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(([entry]) => {
            isVisibleRef.current = Boolean(entry?.isIntersecting);
            if (isVisibleRef.current) {
              if (pausedRef.current) requestDemandRender();
              else ensureRunning();
            } else if (rafId !== 0) {
              window.cancelAnimationFrame(rafId);
              rafId = 0;
            }
          })
        : null;
    io?.observe(wrap);

    const onVisibilityChange = () => {
      if (!document.hidden && isVisibleRef.current) {
        if (pausedRef.current) requestDemandRender();
        else ensureRunning();
      } else if (document.hidden && rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Paint clean initial frame immediately, then run only if active & visible
    renderFrame(performance.now(), true);
    ensureRunning();

    return () => {
      unmounted = true;
      ensureRunning2dRef.current = null;
      demandRender2dRef.current = null;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (demandRafId !== 0) window.cancelAnimationFrame(demandRafId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      io?.disconnect();
      ro?.disconnect();
    };
  }, [selectedId, isThreeEngine, webglUnavailable, resetNonce, themeMode]);

  // Dynamic Three.js WebGL Engine (GPU Starfield Galaxy, Procedural Displaced 3D Mesh, Editable GLSL Shaders)
  useEffect(() => {
    if (!isThreeEngine || !threeHostRef.current || !viewportWrapRef.current) return;
    const host = threeHostRef.current;
    const wrap = viewportWrapRef.current;

    let cancelled = false;
    let cleanupThree: (() => void) | null = null;

    void import("three").then((THREE) => {
      if (cancelled || !threeHostRef.current) return;

      let renderer: THREE.WebGLRenderer | null = null;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      const w = Math.max(240, host.clientWidth || wrap.clientWidth || 680);
      const h = Math.max(240, host.clientHeight || wrap.clientHeight || 420);
      const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 120);

      const lease = webglContextPool.acquire({
        canvas: renderer.domElement,
        ownerId: `studio_${selectedId}`,
        onContextLost: () => setWebglUnavailable(true),
        onContextRestored: () => {
          setWebglUnavailable(false);
          setRestoreEpoch((n) => n + 1);
        },
        onResize: (rw, rh, dpr) => {
          if (!renderer) return;
          const safeW = Math.max(200, rw);
          const safeH = Math.max(200, rh);
          renderer.setPixelRatio(dpr);
          renderer.setSize(safeW, safeH, false);
          camera.aspect = safeW / safeH;
          camera.updateProjectionMatrix();
          demandRender3dRef.current?.();
        },
      });

      renderer.setPixelRatio(lease.getDpr());
      renderer.setSize(w, h, false);
      host.replaceChildren(renderer.domElement);

      const scene = new THREE.Scene();
      const bgHex =
        selectedId === "mesh_3d"
          ? paramsRef.current.themeMode === "dark"
            ? "#090D16"
            : "#EEF2F7"
          : "#090D16";
      scene.background = new THREE.Color(bgHex);

      const lightA = new THREE.DirectionalLight(0xfff4e6, 1.5);
      lightA.position.set(5, 8, 6);
      const lightB = new THREE.DirectionalLight(0x93c5fd, 0.65);
      lightB.position.set(-6, -3, -4);
      const ambLight = new THREE.AmbientLight(0xffffff, 0.7);
      scene.add(ambLight, lightA, lightB);

      const disposables: Array<{ dispose: () => void }> = [];
      let basePosCopy: Float32Array | null = null;
      let knotMesh: THREE.Mesh | null = null;
      let galaxyGeo: THREE.BufferGeometry | null = null;
      let gridHelper: THREE.GridHelper | null = null;

      const shaderUniforms = {
        uTime: { value: 0 },
        uSpeed: { value: paramsRef.current.speed },
        uScale: { value: paramsRef.current.scaleParam },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
        uColor: { value: new THREE.Color(paramsRef.current.colorHex) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      };

      if (selectedId === "galaxy_gpu") {
        const maxStars = 25000;
        const positions = new Float32Array(maxStars * 3);
        const colors = new Float32Array(maxStars * 3);
        const randAttr = new Float32Array(maxStars * 3);
        const colInside = new THREE.Color("#FFFFFF");
        const colOutside = new THREE.Color("#60A5FA");

        for (let i = 0; i < maxStars; i += 1) {
          const radius = Math.random() * 6.5;
          const armAngle = ((i % 4) / 4) * Math.PI * 2;
          const spin = radius * 1.15;
          positions[i * 3] = Math.cos(armAngle + spin) * radius;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 0.42;
          positions[i * 3 + 2] = Math.sin(armAngle + spin) * radius;
          randAttr[i * 3] = (Math.random() - 0.5) * 1.4;
          randAttr[i * 3 + 1] = (Math.random() - 0.5) * 0.7;
          randAttr[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
          const mixed = colInside.clone().lerp(colOutside, radius / 6.5);
          colors[i * 3] = mixed.r;
          colors[i * 3 + 1] = mixed.g;
          colors[i * 3 + 2] = mixed.b;
        }

        galaxyGeo = new THREE.BufferGeometry();
        galaxyGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        galaxyGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        galaxyGeo.setAttribute("aRandomness", new THREE.BufferAttribute(randAttr, 3));
        galaxyGeo.setDrawRange(0, Math.min(maxStars, Math.max(500, paramsRef.current.count * 25)));

        const mat = new THREE.ShaderMaterial({
          uniforms: shaderUniforms,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexColors: true,
          vertexShader: `
            attribute vec3 aRandomness;
            uniform float uTime;
            uniform float uScale;
            uniform float uPixelRatio;
            varying vec3 vColor;
            void main() {
              vColor = color;
              float scaleNorm = 0.65 + uScale * 0.12;
              vec4 mp = modelMatrix * vec4(position * scaleNorm, 1.0);
              float d = length(mp.xz);
              float ang = (1.0 / (d + 0.35)) * uTime;
              float c = cos(ang), s = sin(ang);
              mp.xz = mat2(c, -s, s, c) * mp.xz + aRandomness.xz * 0.28;
              mp.y += aRandomness.y * 0.3;
              vec4 mv = viewMatrix * mp;
              gl_PointSize = (22.0 / max(0.5, -mv.z)) * uPixelRatio;
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            uniform vec3 uColor;
            varying vec3 vColor;
            void main() {
              float d = length(gl_PointCoord - vec2(0.5));
              float alpha = smoothstep(0.5, 0.05, d);
              vec3 tinted = mix(uColor, vColor * uColor * 1.45, 0.55);
              gl_FragColor = vec4(tinted, alpha);
            }
          `,
        });
        scene.add(new THREE.Points(galaxyGeo, mat));
        disposables.push(galaxyGeo, mat);
      } else if (selectedId === "mesh_3d") {
        const isDark = paramsRef.current.themeMode === "dark";
        gridHelper = new THREE.GridHelper(
          14,
          14,
          isDark ? "#334155" : "#94A3B8",
          isDark ? "#1E293B" : "#CBD5E1"
        );
        gridHelper.position.y = -2.55;
        scene.add(gridHelper);
        disposables.push(gridHelper);

        const geo = new THREE.TorusKnotGeometry(1.65, 0.48, 120, 24);
        basePosCopy = new Float32Array((geo.getAttribute("position") as THREE.BufferAttribute).array);
        const mat = new THREE.MeshStandardMaterial({
          color: paramsRef.current.colorHex,
          roughness: 0.32,
          metalness: 0.22,
          wireframe: paramsRef.current.wireframe,
        });
        knotMesh = new THREE.Mesh(geo, mat);
        scene.add(knotMesh);
        disposables.push(geo, mat);
      } else if (selectedId === "glsl_shader") {
        const geo = new THREE.PlaneGeometry(14, 7.6);
        const mat = new THREE.ShaderMaterial({
          uniforms: shaderUniforms,
          vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: appliedShader,
        });
        scene.add(new THREE.Mesh(geo, mat));
        disposables.push(geo, mat);
      }

      let simT = 0;
      let lastTs = performance.now();
      let rafId = 0;
      let demandRafId = 0;
      let disposed = false;

      const renderScene = (now: number) => {
        const dt = Math.min(0.035, Math.max(0, (now - lastTs) / 1000));
        lastTs = now;
        const p = paramsRef.current;
        if (!p.paused) simT += dt * p.speed;

        shaderUniforms.uTime.value = simT;
        shaderUniforms.uSpeed.value = p.speed;
        shaderUniforms.uScale.value = p.scaleParam;
        shaderUniforms.uColor.value.set(p.colorHex);
        if (p.mouseEnabled) {
          shaderUniforms.uMouse.value.set(pointerRef.current.normX, 1 - pointerRef.current.normY);
        }

        if (selectedId === "mesh_3d") {
          scene.background = new THREE.Color(p.themeMode === "dark" ? "#090D16" : "#EEF2F7");
        }

        if (galaxyGeo) {
          const activeStars = Math.min(25000, Math.max(500, p.count * 25));
          galaxyGeo.setDrawRange(0, activeStars);
        }

        if (selectedId === "glsl_shader") {
          camera.position.set(0, 0, 7);
          camera.lookAt(0, 0, 0);
        } else {
          const orb = orbitRef.current;
          camera.position.set(
            orb.radius * Math.cos(orb.phi) * Math.sin(orb.theta),
            orb.radius * Math.sin(orb.phi),
            orb.radius * Math.cos(orb.phi) * Math.cos(orb.theta)
          );
          camera.lookAt(0, 0, 0);
        }

        if (knotMesh && basePosCopy) {
          const pos = knotMesh.geometry.getAttribute("position") as THREE.BufferAttribute;
          const norm = knotMesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
          const amp = 0.08 + p.scaleParam * 0.024;
          const freq = p.scaleParam * 0.65;
          for (let i = 0; i < pos.count; i += 1) {
            const bx = basePosCopy[i * 3]!;
            const by = basePosCopy[i * 3 + 1]!;
            const bz = basePosCopy[i * 3 + 2]!;
            const wave = Math.sin(bx * freq + simT * 2.1) * Math.cos(by * freq - simT * 1.4) * amp;
            pos.setXYZ(i, bx + norm.getX(i) * wave, by + norm.getY(i) * wave, bz + norm.getZ(i) * wave);
          }
          pos.needsUpdate = true;
          if (!p.wireframe) {
            knotMesh.geometry.computeVertexNormals();
          }
          const mat = knotMesh.material as THREE.MeshStandardMaterial;
          mat.wireframe = p.wireframe;
          mat.color.set(p.colorHex);
        }

        if (isVisibleRef.current && !document.hidden) {
          renderer?.render(scene, camera);
        }
      };

      const tick = (now: number) => {
        rafId = 0;
        if (disposed) return;
        if (pausedRef.current || !isVisibleRef.current || document.hidden) {
          return;
        }
        renderScene(now);
        rafId = window.requestAnimationFrame(tick);
      };

      const ensureRunning = () => {
        if (disposed || rafId !== 0) return;
        if (pausedRef.current || !isVisibleRef.current || document.hidden) return;
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      };

      const requestDemandRender = () => {
        if (disposed || demandRafId !== 0) return;
        demandRafId = window.requestAnimationFrame((now) => {
          demandRafId = 0;
          if (!disposed) {
            lastTs = now;
            renderScene(now);
          }
        });
      };

      ensureRunning3dRef.current = ensureRunning;
      demandRender3dRef.current = requestDemandRender;

      const io =
        typeof IntersectionObserver !== "undefined"
          ? new IntersectionObserver(([entry]) => {
              isVisibleRef.current = Boolean(entry?.isIntersecting);
              if (isVisibleRef.current) {
                if (pausedRef.current) requestDemandRender();
                else ensureRunning();
              } else if (rafId !== 0) {
                window.cancelAnimationFrame(rafId);
                rafId = 0;
              }
            })
          : null;
      io?.observe(wrap);

      const onVisibilityChange = () => {
        if (!document.hidden && isVisibleRef.current) {
          if (pausedRef.current) requestDemandRender();
          else ensureRunning();
        } else if (document.hidden && rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      };
      document.addEventListener("visibilitychange", onVisibilityChange);

      renderScene(performance.now());
      ensureRunning();

      cleanupThree = () => {
        disposed = true;
        ensureRunning3dRef.current = null;
        demandRender3dRef.current = null;
        if (rafId !== 0) window.cancelAnimationFrame(rafId);
        if (demandRafId !== 0) window.cancelAnimationFrame(demandRafId);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        io?.disconnect();
        disposables.forEach((d) => d.dispose());
        lease.release();
        try {
          renderer?.dispose();
        } catch {
          // ignore dispose errors
        }
      };
    });

    return () => {
      cancelled = true;
      cleanupThree?.();
    };
  }, [selectedId, isThreeEngine, webglUnavailable, appliedShader, resetNonce, restoreEpoch]);

  const handleCompileGlsl = () => {
    const safety = validateGlslFragmentSafety(shaderCode);
    if (!safety.safe) {
      setShaderError(safety.reason ?? "Blocked unsafe GLSL loop or construct.");
      return;
    }
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    try {
      const testCanvas = document.createElement("canvas");
      gl = testCanvas.getContext("webgl2") || testCanvas.getContext("webgl");
      if (gl) {
        const fragSrc = /\bprecision\s+(lowp|mediump|highp)\s+float\b/.test(shaderCode)
          ? shaderCode
          : `precision mediump float;\n${shaderCode}`;
        const vert = gl.createShader(gl.VERTEX_SHADER);
        const frag = gl.createShader(gl.FRAGMENT_SHADER);
        const prog = gl.createProgram();
        if (vert && frag && prog) {
          gl.shaderSource(
            vert,
            "precision mediump float; attribute vec3 position; attribute vec2 uv; varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position, 1.0); }"
          );
          gl.compileShader(vert);
          gl.shaderSource(frag, fragSrc);
          gl.compileShader(frag);
          if (!gl.getShaderParameter(frag, gl.COMPILE_STATUS)) {
            const log = gl.getShaderInfoLog(frag) || "GLSL fragment compile error";
            gl.deleteShader(vert);
            gl.deleteShader(frag);
            gl.deleteProgram(prog);
            setShaderError(log);
            return;
          }
          gl.attachShader(prog, vert);
          gl.attachShader(prog, frag);
          gl.linkProgram(prog);
          const linkOk = gl.getProgramParameter(prog, gl.LINK_STATUS);
          const linkLog = linkOk ? "" : gl.getProgramInfoLog(prog) || "GLSL program link error";
          gl.deleteShader(vert);
          gl.deleteShader(frag);
          gl.deleteProgram(prog);
          if (!linkOk) {
            setShaderError(linkLog);
            return;
          }
        }
      }
      setShaderError(null);
      setAppliedShader(shaderCode);
      demandRender3dRef.current?.();
    } catch (err) {
      setShaderError(err instanceof Error ? err.message : "GLSL validation error");
    } finally {
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    }
  };

  const activeSnippetDraft = snippetDrafts[selectedId] ?? activeSpec.sourceCodeSnippet;

  const handleApplySnippet = () => {
    const parsed = parseSafeSnippetParameters(activeSnippetDraft, activeSpec.supportedParams);
    if (!parsed.ok) {
      setSnippetStatus({ kind: "error", msg: parsed.error ?? "Invalid snippet syntax." });
      return;
    }
    const changed: string[] = [];
    if (parsed.updates.count !== undefined) {
      setCount(parsed.updates.count);
      changed.push(`count=${parsed.updates.count}`);
    }
    if (parsed.updates.speed !== undefined) {
      setSpeed(parsed.updates.speed);
      changed.push(`speed=${parsed.updates.speed}`);
    }
    if (parsed.updates.gravity !== undefined) {
      setGravity(parsed.updates.gravity);
      changed.push(`gravity=${parsed.updates.gravity}`);
    }
    if (parsed.updates.stiffness !== undefined) {
      setStiffness(parsed.updates.stiffness);
      changed.push(`stiffness=${parsed.updates.stiffness}`);
    }
    if (parsed.updates.scale !== undefined) {
      setScaleParam(parsed.updates.scale);
      changed.push(`scale=${parsed.updates.scale}`);
    }
    setSnippetStatus({
      kind: "ok",
      msg:
        changed.length > 0
          ? `Applied live parameters (${changed.join(", ")})`
          : "Syntax verified safely. Edit numeric constants like speed or scale to update live motion.",
    });
    demandRender2dRef.current?.();
    demandRender3dRef.current?.();
  };

  const handleResetSnippet = () => {
    if (selectedId === "glsl_shader") {
      setShaderCode(DEFAULT_FRAGMENT_SHADER);
      setAppliedShader(DEFAULT_FRAGMENT_SHADER);
      setShaderError(null);
      return;
    }
    setSnippetDrafts((prev) => {
      const next = { ...prev };
      delete next[selectedId];
      return next;
    });
    setSnippetStatus(null);
    setCount(320);
    setSpeed(1.0);
    setGravity(140);
    setStiffness(140);
    setScaleParam(4.0);
  };

  const applyCameraPreset = (preset: Exclude<CameraPreset, "custom">) => {
    const cam = CAMERA_PRESETS[preset];
    orbitRef.current.theta = cam.theta;
    orbitRef.current.phi = cam.phi;
    orbitRef.current.radius = cam.radius;
    setCameraPreset(preset);
    demandRender3dRef.current?.();
  };

  const handleSelectModule = (modId: LabEngineId) => {
    setSelectedId(modId);
    setSnippetStatus(null);
    if (modId === "glsl_shader") {
      setInspectorTab("code");
    }
  };

  const supports = (k: LabParamKey) => activeSpec.supportedParams.includes(k);
  const scaleLabel = activeSpec.paramLabels?.scale ?? "Force / Scale";
  const countLabel = activeSpec.paramLabels?.count ?? "Elements / Count";
  const speedLabel = activeSpec.paramLabels?.speed ?? "Speed";
  const gravityLabel = activeSpec.paramLabels?.gravity ?? "Gravity";
  const stiffnessLabel = activeSpec.paramLabels?.stiffness ?? "Spring Stiffness";

  const usesPointer =
    selectedId === "spring_svg" ||
    selectedId === "particles_2d" ||
    selectedId === "glsl_shader" ||
    selectedId === "boids_verlet";
  const usesRepel =
    selectedId === "particles_2d" || (selectedId === "boids_verlet" && boidsOrCloth === "boids");

  const inspectorTabs: Array<{ id: InspectorTabId; label: string }> = [
    { id: "code", label: "Live Edit Code" },
    { id: "how", label: "How It Works" },
    { id: "dsa", label: "Used In DSA →" },
  ];

  const handleInspectorTabKeyDown = (ev: React.KeyboardEvent, idx: number) => {
    if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
    ev.preventDefault();
    const nextIdx =
      ev.key === "ArrowRight"
        ? (idx + 1) % inspectorTabs.length
        : (idx - 1 + inspectorTabs.length) % inspectorTabs.length;
    setInspectorTab(inspectorTabs[nextIdx]!.id);
  };

  return (
    <div className="space-y-4" data-testid="animation-lab-view">
      {/* Module Selector + Master Taxonomy Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div
          className="flex min-w-0 flex-wrap gap-1.5"
          role="tablist"
          aria-label="Animation curriculum levels"
        >
          {ANIMATION_LAB_MODULES.map((mod) => {
            const active = mod.id === selectedId;
            return (
              <button
                key={mod.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectModule(mod.id)}
                className={`btn-tactile min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                    : "border border-[var(--border-control)] bg-[var(--bg-inset)] text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                }`}
              >
                <span className="mr-1 font-normal">{mod.level}:</span>
                {mod.title.split("+")[0]?.trim()}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-expanded={showTaxonomy}
          onClick={() => setShowTaxonomy((t) => !t)}
          className="btn-tactile inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-inset)] px-3 py-1 text-xs font-semibold text-[var(--accent-primary)] hover:border-[var(--accent-primary)]"
        >
          <Layers className="size-3.5" />
          <span>{showTaxonomy ? "Hide Master Taxonomy" : "Master Taxonomy (A–G)"}</span>
        </button>
      </div>

      {/* Collapsible Master Taxonomy Reference */}
      {showTaxonomy ? (
        <section
          aria-label="Programmatic Animation Taxonomy"
          className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <h3 className="font-display text-[15px] font-semibold text-[var(--ink-primary)]">
            Programmatic Animation &amp; Graphics Universe (Categories A&ndash;G)
          </h3>
          <div className="grid grid-cols-1 gap-2.5 text-xs md:grid-cols-2 lg:grid-cols-3">
            {MASTER_TAXONOMY_GROUPS.map((grp) => (
              <div
                key={grp.code}
                className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3"
              >
                <div className="font-semibold text-[var(--accent-primary)]">
                  Category {grp.code} &mdash; {grp.name}
                </div>
                <p className="leading-relaxed text-[var(--ink-primary)]">
                  <RichCodeProse text={grp.items} />
                </p>
                <p className="font-mono-code text-[11px] text-[var(--ink-secondary)]">
                  Stack: {grp.tech}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Main Split: Left Viewport + Context-Aware Sliders (7 cols) vs Right Tabbed Inspector (5 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Interactive Stage & Parameters */}
        <section
          aria-label="Interactive simulation stage"
          className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono-code text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                {activeSpec.level} &middot; {activeSpec.category}
              </div>
              <h2 className="font-display text-[18px] font-semibold text-[var(--ink-primary)] sm:text-[20px]">
                {activeSpec.title}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="btn-tactile inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1 text-xs font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)]"
              >
                {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
                <span>{paused ? "Resume" : "Pause"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  applyCameraPreset("iso");
                  setResetNonce((n) => n + 1);
                }}
                className="btn-tactile inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-inset)] px-3 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
              >
                <RotateCcw className="size-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Live Viewport Container */}
          <div
            ref={viewportWrapRef}
            className={`relative h-[300px] w-full select-none overflow-hidden rounded-lg border border-[var(--border-subtle)] sm:h-[420px] ${
              selectedId !== "generative_art" && selectedId !== "webgpu_perf" ? "touch-none" : "touch-pan-y"
            } ${
              (selectedId === "galaxy_gpu" || selectedId === "glsl_shader") && !webglUnavailable
                ? "bg-[#090D16]"
                : "bg-[var(--stage-bg)]"
            }`}
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              pointerRef.current.down = true;
              pointerRef.current.normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
              pointerRef.current.normY = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
              pointerRef.current.x = pointerRef.current.normX * viewportSizeRef.current.w;
              pointerRef.current.y = pointerRef.current.normY * viewportSizeRef.current.h;
              orbitRef.current.drag = true;
              orbitRef.current.lx = e.clientX;
              orbitRef.current.ly = e.clientY;
            }}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              pointerRef.current.normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
              pointerRef.current.normY = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
              pointerRef.current.x = pointerRef.current.normX * viewportSizeRef.current.w;
              pointerRef.current.y = pointerRef.current.normY * viewportSizeRef.current.h;
              if (orbitRef.current.drag && isOrbit3dEngine) {
                orbitRef.current.theta -= (e.clientX - orbitRef.current.lx) * 0.008;
                orbitRef.current.phi = Math.max(
                  -1.2,
                  Math.min(1.48, orbitRef.current.phi + (e.clientY - orbitRef.current.ly) * 0.008)
                );
                orbitRef.current.lx = e.clientX;
                orbitRef.current.ly = e.clientY;
                setCameraPreset("custom");
                demandRender3dRef.current?.();
              } else if (pausedRef.current) {
                demandRender2dRef.current?.();
                demandRender3dRef.current?.();
              }
            }}
            onPointerUp={() => {
              pointerRef.current.down = false;
              orbitRef.current.drag = false;
            }}
            onPointerCancel={() => {
              pointerRef.current.down = false;
              orbitRef.current.drag = false;
            }}
            onPointerLeave={() => {
              pointerRef.current.down = false;
              orbitRef.current.drag = false;
            }}
          >
            <div
              ref={threeHostRef}
              className={isThreeEngine && !webglUnavailable ? "h-full w-full" : "hidden"}
            />
            {!isThreeEngine || webglUnavailable ? (
              <canvas ref={canvas2dRef} className="block h-full w-full" />
            ) : null}

            {/* Standardized 3D Camera HUD: [Iso] [Front] [Top] [Reset] (Auto-orbit OFF by default) */}
            {isOrbit3dEngine && !webglUnavailable ? (
              <div
                role="group"
                aria-label="3D Camera Presets"
                className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-1 backdrop-blur-sm"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {(
                  [
                    { id: "iso", label: "Iso" },
                    { id: "front", label: "Front" },
                    { id: "top", label: "Top" },
                  ] as const
                ).map((preset) => {
                  const active = cameraPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyCameraPreset(preset.id)}
                      className={`btn-tactile min-h-[28px] rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${
                        active
                          ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                          : "text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => applyCameraPreset("iso")}
                  className="btn-tactile min-h-[28px] rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                >
                  Reset
                </button>
              </div>
            ) : null}

            {/* Paused badge indicator */}
            {paused ? (
              <div className="pointer-events-none absolute right-3 top-3 z-20 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2 py-0.5 font-mono-code text-[11px] font-semibold text-[var(--ink-secondary)]">
                Paused (0% idle CPU)
              </div>
            ) : null}

            {/* WebGL Unavailable Fallback Notice */}
            {isThreeEngine && webglUnavailable ? (
              <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--accent-compare)] bg-[var(--bg-surface)]/95 px-3 py-2 text-xs text-[var(--ink-primary)]">
                <span>WebGL context unavailable — showing Canvas 2D simulation fallback.</span>
                <button
                  type="button"
                  onClick={() => {
                    setWebglUnavailable(false);
                    setRestoreEpoch((n) => n + 1);
                  }}
                  className="rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary-ink)]"
                >
                  Retry WebGL
                </button>
              </div>
            ) : null}

            {selectedId === "webgpu_perf" ? (
              <div
                className={`pointer-events-none absolute bottom-3 left-3 right-3 z-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 py-1.5 font-mono-code text-xs font-medium backdrop-blur-sm ${
                  themeMode === "dark" ? "text-[var(--accent-success)]" : "text-[var(--accent-success-cta)]"
                }`}
              >
                {gpuInfo}
              </div>
            ) : null}
          </div>

          {/* Context-Aware Parameter Controls (rendered strictly from activeSpec.supportedParams) */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
            {supports("count") ? (
              <label className="space-y-1.5">
                <div className="flex justify-between font-semibold text-[var(--ink-primary)]">
                  <span>{countLabel}</span>
                  <span className="font-mono-code tabular-nums text-[var(--ink-secondary)]">
                    {selectedId === "galaxy_gpu" ? (count * 25).toLocaleString() : count}
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={1000}
                  step={10}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </label>
            ) : null}

            {supports("speed") ? (
              <label className="space-y-1.5">
                <div className="flex justify-between font-semibold text-[var(--ink-primary)]">
                  <span>{speedLabel}</span>
                  <span className="font-mono-code tabular-nums text-[var(--ink-secondary)]">
                    {speed.toFixed(1)}&times;
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={3.0}
                  step={0.1}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </label>
            ) : null}

            {supports("gravity") ? (
              <label className="space-y-1.5">
                <div className="flex justify-between font-semibold text-[var(--ink-primary)]">
                  <span>{gravityLabel}</span>
                  <span className="font-mono-code tabular-nums text-[var(--ink-secondary)]">
                    {gravity}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={320}
                  step={10}
                  value={gravity}
                  onChange={(e) => setGravity(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </label>
            ) : null}

            {supports("stiffness") ? (
              <label className="space-y-1.5">
                <div className="flex justify-between font-semibold text-[var(--ink-primary)]">
                  <span>{stiffnessLabel}</span>
                  <span className="font-mono-code tabular-nums text-[var(--ink-secondary)]">
                    {stiffness}
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={320}
                  step={10}
                  value={stiffness}
                  onChange={(e) => setStiffness(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </label>
            ) : null}

            {supports("scale") ? (
              <label className="space-y-1.5">
                <div className="flex justify-between font-semibold text-[var(--ink-primary)]">
                  <span>{scaleLabel}</span>
                  <span className="font-mono-code tabular-nums text-[var(--ink-secondary)]">
                    {scaleParam.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={0.5}
                  value={scaleParam}
                  onChange={(e) => setScaleParam(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </label>
            ) : null}

            {supports("color") ? (
              <div className="space-y-1.5">
                <div className="font-semibold text-[var(--ink-primary)]">
                  Accent Swatch <span className="font-normal text-[var(--ink-secondary)]">({activeSwatch.label})</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5" role="group" aria-label="Color swatch presets">
                  {STUDIO_SWATCH_PRESETS.map((preset) => {
                    const hex = themeMode === "dark" ? preset.darkHex : preset.hex;
                    const active = swatchId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-label={`${preset.label} (${hex})`}
                        aria-pressed={active}
                        title={preset.label}
                        onClick={() => setSwatchId(preset.id)}
                        style={{ backgroundColor: hex }}
                        className={`btn-tactile inline-flex h-7 w-7 min-h-[28px] min-w-[28px] items-center justify-center rounded-full border-2 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                          active
                            ? "scale-105 border-[var(--ink-primary)] ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--bg-inset)]"
                            : "border-transparent hover:scale-105"
                        }`}
                      >
                        {active ? (
                          <Check className={`size-3.5 stroke-[2.75] ${getContrastCheckClass(hex)}`} />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Context-relevant mode toggles */}
            {usesPointer || selectedId === "mesh_3d" || selectedId === "generative_art" ? (
              <div className="flex flex-wrap items-center gap-2 pt-1 sm:col-span-2 lg:col-span-3">
                {usesPointer ? (
                  <button
                    type="button"
                    aria-pressed={mouseEnabled}
                    onClick={() => setMouseEnabled((m) => !m)}
                    className={`btn-tactile inline-flex min-h-[28px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      mouseEnabled
                        ? "border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)]"
                        : "border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    <MousePointerClick className="size-3.5" />
                    <span>Pointer {mouseEnabled ? "ON" : "OFF"}</span>
                  </button>
                ) : null}

                {usesRepel ? (
                  <button
                    type="button"
                    aria-pressed={repelMode}
                    onClick={() => setRepelMode((r) => !r)}
                    className="btn-tactile min-h-[28px] rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                  >
                    Field: {repelMode ? "Repel" : "Attract"}
                  </button>
                ) : null}

                {selectedId === "mesh_3d" ? (
                  <button
                    type="button"
                    aria-pressed={wireframe}
                    onClick={() => setWireframe((wf) => !wf)}
                    className="btn-tactile min-h-[28px] rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                  >
                    {wireframe ? "Shading: Wireframe" : "Shading: Solid"}
                  </button>
                ) : null}

                {selectedId === "boids_verlet" ? (
                  <button
                    type="button"
                    onClick={() => setBoidsOrCloth((v) => (v === "boids" ? "cloth" : "boids"))}
                    className="btn-tactile min-h-[28px] rounded-lg border border-[var(--accent-primary)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-primary)]"
                  >
                    Mode: {boidsOrCloth === "boids" ? "Boids Swarm" : "Verlet Cloth"}
                  </button>
                ) : null}

                {selectedId === "generative_art" ? (
                  <button
                    type="button"
                    onClick={() => setGenOrTree((v) => (v === "flow" ? "tree" : "flow"))}
                    className="btn-tactile min-h-[28px] rounded-lg border border-[var(--accent-primary)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-primary)]"
                  >
                    Mode: {genOrTree === "flow" ? "Flow Field" : "Fractal Tree"}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        {/* Right Tabbed Inspector: [Live Edit Code] | [How It Works] | [Used In DSA ->] */}
        <aside
          aria-label="Lab Inspector"
          className="flex flex-col space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-5"
        >
          {/* Math Formula Strip */}
          <div className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 font-mono-code text-xs text-[var(--ink-primary)]">
            <Sliders className="mt-0.5 size-3.5 shrink-0 text-[var(--accent-compare)]" />
            <span className="break-words">{activeSpec.formulaLatexText}</span>
          </div>

          {/* 3-Tab Switcher */}
          <div
            role="tablist"
            aria-label="Inspector sections"
            className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
          >
            {inspectorTabs.map((tab, idx) => {
              const active = inspectorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`studio-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`studio-tabpanel-${tab.id}`}
                  tabIndex={active ? 0 : -1}
                  onKeyDown={(e) => handleInspectorTabKeyDown(e, idx)}
                  onClick={() => setInspectorTab(tab.id)}
                  className={`btn-tactile min-h-[32px] rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Tab Panel 1: Live Edit Code */}
          {inspectorTab === "code" ? (
            <div
              id="studio-tabpanel-code"
              role="tabpanel"
              aria-labelledby="studio-tab-code"
              className="flex flex-1 flex-col space-y-2.5 text-xs"
            >
              {selectedId === "glsl_shader" ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[var(--ink-primary)]">
                      <Sparkles className="size-4 text-[var(--accent-primary)]" />
                      <span>GLSL Fragment Shader</span>
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(["plasma", "hologram", "dissolve"] as const).map((pre) => (
                        <button
                          key={pre}
                          type="button"
                          onClick={() => {
                            setShaderCode(SHADER_PRESETS[pre]);
                            setAppliedShader(SHADER_PRESETS[pre]);
                            setShaderError(null);
                          }}
                          className="btn-tactile min-h-[28px] rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] px-2 py-0.5 font-semibold capitalize text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                        >
                          {pre}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    aria-label="Editable GLSL fragment shader"
                    rows={12}
                    spellCheck={false}
                    value={shaderCode}
                    onChange={(e) => setShaderCode(e.target.value)}
                    className="font-mono-code w-full flex-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-inset)] p-3 text-xs leading-relaxed text-[var(--ink-primary)]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCompileGlsl}
                        className="btn-tactile min-h-[32px] rounded-lg bg-[var(--accent-primary)] px-3 py-1 text-xs font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)]"
                      >
                        Compile GLSL
                      </button>
                      <button
                        type="button"
                        onClick={handleResetSnippet}
                        className="btn-tactile min-h-[32px] rounded-lg border border-[var(--border-control)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                      >
                        Reset Snippet
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(shaderCode);
                        setCopiedSnippet(true);
                        window.setTimeout(() => setCopiedSnippet(false), 1500);
                      }}
                      className="btn-tactile inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)]"
                    >
                      {copiedSnippet ? <Check className="size-3.5 text-[var(--accent-success)]" /> : <Copy className="size-3.5" />}
                      <span>{copiedSnippet ? "Copied" : "Copy"}</span>
                    </button>
                  </div>

                  {shaderError ? (
                    <p
                      role="alert"
                      className="font-mono-code flex items-start gap-2 rounded-lg border border-[var(--accent-danger)] bg-[var(--error-soft)] p-2.5 text-xs text-[var(--accent-danger-ink)]"
                    >
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      <span>{shaderError}</span>
                    </p>
                  ) : null}
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[var(--ink-primary)]">
                      <Code2 className="size-4 text-[var(--accent-primary)]" />
                      <span>Editable Kernel &amp; Parameter Buffer</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(activeSnippetDraft);
                        setCopiedSnippet(true);
                        window.setTimeout(() => setCopiedSnippet(false), 1500);
                      }}
                      className="btn-tactile inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)]"
                    >
                      {copiedSnippet ? <Check className="size-3.5 text-[var(--accent-success)]" /> : <Copy className="size-3.5" />}
                      <span>{copiedSnippet ? "Copied" : "Copy"}</span>
                    </button>
                  </div>

                  <p className="max-w-[65ch] text-xs leading-relaxed text-[var(--ink-secondary)]">
                    <RichCodeProse
                      text={`Edit numeric constants like ${activeSpec.supportedParams
                        .filter((p) => p !== "color")
                        .map((p) => `\`${p}\``)
                        .join(", ")} below and click Apply Snippet to update the live loop safely without \`eval()\`.`}
                    />
                  </p>

                  <textarea
                    aria-label={`${activeSpec.title} editable code snippet`}
                    rows={12}
                    spellCheck={false}
                    value={activeSnippetDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSnippetDrafts((prev) => ({ ...prev, [selectedId]: val }));
                    }}
                    className="font-mono-code w-full flex-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-inset)] p-3 text-xs leading-relaxed text-[var(--ink-primary)]"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleApplySnippet}
                      className="btn-tactile min-h-[32px] rounded-lg bg-[var(--accent-primary)] px-3 py-1 text-xs font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)]"
                    >
                      Apply Snippet
                    </button>
                    <button
                      type="button"
                      onClick={handleResetSnippet}
                      className="btn-tactile min-h-[32px] rounded-lg border border-[var(--border-control)] bg-[var(--bg-inset)] px-3 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                    >
                      Reset Snippet
                    </button>
                  </div>

                  {snippetStatus ? (
                    <p
                      role={snippetStatus.kind === "error" ? "alert" : "status"}
                      className={`rounded-lg border p-2.5 text-xs ${
                        snippetStatus.kind === "error"
                          ? "border-[var(--accent-danger)] bg-[var(--error-soft)] text-[var(--accent-danger-ink)]"
                          : `border-[var(--accent-success)] bg-[var(--bg-inset)] ${
                              themeMode === "dark" ? "text-[var(--accent-success)]" : "text-[var(--accent-success-cta)]"
                            }`
                      }`}
                    >
                      {snippetStatus.msg}
                    </p>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {/* Tab Panel 2: How It Works (Compact 3-Section Accordion with RichCodeProse & max-w-[65ch]) */}
          {inspectorTab === "how" ? (
            <div
              id="studio-tabpanel-how"
              role="tabpanel"
              aria-labelledby="studio-tab-how"
              className="space-y-3"
            >
              <p className="font-reading max-w-[65ch] text-sm leading-relaxed text-[var(--ink-primary)]">
                <RichCodeProse text={activeSpec.tagline} />
              </p>

              {(
                [
                  {
                    id: "principle",
                    title: "Principle & Visual Behavior",
                    items: [
                      { label: "What it is", text: activeSpec.teachPoints.whatItIs },
                      { label: "How it looks", text: activeSpec.teachPoints.howItLooks },
                      { label: "On run", text: activeSpec.teachPoints.whatHappensVisually },
                    ],
                  },
                  {
                    id: "math",
                    title: "Math Model & Internal Mechanism",
                    items: [
                      { label: "Math principle", text: activeSpec.teachPoints.mathPrinciple },
                      { label: "Internal mechanism", text: activeSpec.teachPoints.internalMechanism },
                      { label: "Technologies", text: activeSpec.teachPoints.technologies },
                    ],
                  },
                  {
                    id: "perf",
                    title: "GPU Bottlenecks & Pro Patterns",
                    items: [
                      { label: "Performance limits", text: activeSpec.teachPoints.perfLimitations },
                      { label: "Basic vs Pro", text: activeSpec.teachPoints.basicVsPro },
                      { label: "Advanced variations", text: activeSpec.teachPoints.advancedVariations },
                      { label: "Real-world apps", text: activeSpec.teachPoints.realWorldApps },
                    ],
                  },
                ] as const
              ).map((section) => {
                const isOpen = openAccordion === section.id;
                return (
                  <div
                    key={section.id}
                    className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                  >
                    <h3>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={`acc-body-${section.id}`}
                        onClick={() => setOpenAccordion(isOpen ? null : section.id)}
                        className="flex min-h-[40px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-[14px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]/50"
                      >
                        <span>{section.title}</span>
                        <ChevronDown
                          className={`size-4 shrink-0 text-[var(--ink-secondary)] transition-transform duration-150 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                    </h3>
                    {isOpen ? (
                      <div
                        id={`acc-body-${section.id}`}
                        className="font-reading max-w-[65ch] space-y-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-3 text-[13px] leading-relaxed text-[var(--ink-secondary)]"
                      >
                        {section.items.map((item) => (
                          <p key={item.label}>
                            <strong className="font-semibold text-[var(--ink-primary)]">
                              {item.label}:{" "}
                            </strong>
                            <RichCodeProse text={item.text} />
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* Tab Panel 3: Used In DSA -> Direct Links to /solve/<slug> */}
          {inspectorTab === "dsa" ? (
            <div
              id="studio-tabpanel-dsa"
              role="tabpanel"
              aria-labelledby="studio-tab-dsa"
              className="space-y-3"
            >
              <div className="flex items-center gap-1.5">
                <BookOpen className="size-4 text-[var(--accent-primary)]" />
                <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">
                  Applied in CodeAtelier DSA Problems
                </h3>
              </div>
              <p className="font-reading max-w-[65ch] text-xs leading-relaxed text-[var(--ink-secondary)]">
                Every rendering or physics pattern above shares an exact algorithmic invariant with interactive coding challenges. Open any problem below to trace its execution step-by-step:
              </p>

              <div className="space-y-2.5">
                {activeSpec.relatedProblemIds.map((problem) => (
                  <Link
                    key={problem.slug}
                    href={`/solve/${problem.slug}`}
                    className="btn-tactile group block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)]">
                          {problem.title}
                        </div>
                        <div className="font-mono-code mt-0.5 text-[11px] text-[var(--ink-muted)]">
                          /solve/{problem.slug}
                        </div>
                      </div>
                      <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-[var(--ink-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-primary)]" />
                    </div>
                    <p className="font-reading mt-2 max-w-[65ch] text-xs leading-relaxed text-[var(--ink-secondary)]">
                      <RichCodeProse text={problem.why} />
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
