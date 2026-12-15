"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  Check,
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
import {
  ANIMATION_LAB_MODULES,
  MASTER_TAXONOMY_GROUPS,
  type LabEngineId,
} from "@/lib/animation-curriculum";
import { validateGlslFragmentSafety } from "@/lib/glsl-safety";
import { webglContextPool } from "@/lib/webgl-context-pool";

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

export function AnimationLab() {
  const [selectedId, setSelectedId] = useState<LabEngineId>("particles_2d");
  const activeSpec = useMemo(
    () => ANIMATION_LAB_MODULES.find((m) => m.id === selectedId) ?? ANIMATION_LAB_MODULES[0]!,
    [selectedId]
  );

  // Shared adjustable playground controls
  const [paused, setPaused] = useState(false);
  const [count, setCount] = useState(320);
  const [speed, setSpeed] = useState(1.0);
  const [gravity, setGravity] = useState(140);
  const [scaleParam, setScaleParam] = useState(4.0);
  const [colorHex, setColorHex] = useState("#ff7d3b");
  const [mouseEnabled, setMouseEnabled] = useState(true);
  const [repelMode, setRepelMode] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [boidsOrCloth, setBoidsOrCloth] = useState<"boids" | "cloth">("boids");
  const [genOrTree, setGenOrTree] = useState<"flow" | "tree">("flow");
  const [shaderCode, setShaderCode] = useState(DEFAULT_FRAGMENT_SHADER);
  const [appliedShader, setAppliedShader] = useState(DEFAULT_FRAGMENT_SHADER);
  const [shaderError, setShaderError] = useState<string | null>(null);
  const [resetNonce, setResetNonce] = useState(0);
  const [showTaxonomy, setShowTaxonomy] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [gpuInfo, setGpuInfo] = useState<string>("Checking browser WebGPU support...");

  const viewportWrapRef = useRef<HTMLDivElement | null>(null);
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
  const threeHostRef = useRef<HTMLDivElement | null>(null);
  const viewportSizeRef = useRef<{ w: number; h: number }>({ w: 780, h: 420 });
  const pointerRef = useRef<{ x: number; y: number; normX: number; normY: number; down: boolean }>({
    x: 340,
    y: 200,
    normX: 0.5,
    normY: 0.5,
    down: false,
  });
  const orbitRef = useRef<{ theta: number; phi: number; drag: boolean; lx: number; ly: number }>({
    theta: 0.5,
    phi: 0.45,
    drag: false,
    lx: 0,
    ly: 0,
  });

  // Live config ref read smoothly by rAF loops without restarting animations on slider drags
  const paramsRef = useRef({
    paused,
    count,
    speed,
    gravity,
    scaleParam,
    colorHex,
    mouseEnabled,
    repelMode,
    wireframe,
    boidsOrCloth,
    genOrTree,
  });
  useEffect(() => {
    paramsRef.current = {
      paused,
      count,
      speed,
      gravity,
      scaleParam,
      colorHex,
      mouseEnabled,
      repelMode,
      wireframe,
      boidsOrCloth,
      genOrTree,
    };
  }, [paused, count, speed, gravity, scaleParam, colorHex, mouseEnabled, repelMode, wireframe, boidsOrCloth, genOrTree]);

  const isThreeEngine = selectedId === "galaxy_gpu" || selectedId === "mesh_3d" || selectedId === "glsl_shader";
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);

  // Live WebGPU capability probe when inspecting WebGPU Telemetry Lab
  useEffect(() => {
    if (selectedId !== "webgpu_perf") return;
    let cancelled = false;
    const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<{ name?: string; limits?: Record<string, number> } | null> } };
    if (!nav.gpu) {
      const id = window.setTimeout(() => {
        if (!cancelled) setGpuInfo("navigator.gpu unavailable in this browser/driver; using WebGL2 / Canvas2D cleanly.");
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

  // 2D Canvas Engine (Spring/SVG Morph, Force Particles, O(N) Spatial-Hash Boids / Verlet Cloth, Generative Flow/Tree, Frame Perf Scope)
  useEffect(() => {
    if (isThreeEngine && !webglUnavailable) return;
    const cvs = canvas2dRef.current;
    const wrap = viewportWrapRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;

    let w = Math.max(320, wrap?.clientWidth || 780);
    let h = 420;
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const applySize = () => {
      w = Math.max(320, wrap?.clientWidth || 780);
      h = 420;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      viewportSizeRef.current = { w, h };
      cvs.width = Math.round(w * dpr);
      cvs.height = Math.round(h * dpr);
      cvs.style.width = `${w}px`;
      cvs.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    applySize();

    const ro =
      typeof ResizeObserver !== "undefined" && wrap
        ? new ResizeObserver(() => applySize())
        : null;
    if (wrap) ro?.observe(wrap);

    // 1. State pools initialized cleanly per lab selection / reset
    const springState = { x: w * 0.28, y: h * 0.5, vx: 0, vy: 0, tx: w * 0.72, ty: h * 0.5 };

    const particles = Array.from({ length: 1500 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 140,
      vy: (Math.random() - 0.5) * 140,
      size: 1.8 + Math.random() * 2.8,
    }));

    const boids = Array.from({ length: 180 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 120,
      vy: (Math.random() - 0.5) * 120,
    }));

    // Verlet cloth lattice (16 x 10 grid)
    const cols = 16;
    const rows = 10;
    const spacing = 26;
    const clothNodes: Array<{ x: number; y: number; ox: number; oy: number; pinned: boolean }> = [];
    const clothLinks: Array<{ a: number; b: number }> = [];
    const startClothX = w / 2 - ((cols - 1) * spacing) / 2;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const px = startClothX + c * spacing;
        const py = 54 + r * spacing;
        clothNodes.push({ x: px, y: py, ox: px, oy: py, pinned: r === 0 && c % 3 === 0 });
        const idx = r * cols + c;
        if (c > 0) clothLinks.push({ a: idx - 1, b: idx });
        if (r > 0) clothLinks.push({ a: idx - cols, b: idx });
      }
    }

    const flowWalkers = Array.from({ length: 700 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      age: Math.random() * 100,
    }));

    const frameHistory: number[] = Array(120).fill(16.6);
    let simTime = 0;
    let lastTs = performance.now();
    let rafId = 0;

    // Clear initial background cleanly
    ctx.fillStyle = "#0e1117";
    ctx.fillRect(0, 0, w, h);

    const drawRecursiveBranch = (
      x: number,
      y: number,
      len: number,
      angle: number,
      depth: number,
      wind: number,
      spread: number,
      hueColor: string
    ) => {
      if (depth <= 0 || len < 3) return;
      const nx = x + Math.cos(angle) * len;
      const ny = y + Math.sin(angle) * len;
      ctx.strokeStyle = depth <= 2 ? hueColor : "#d8d1c5";
      ctx.lineWidth = Math.max(1, depth * 0.95);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();

      drawRecursiveBranch(nx, ny, len * 0.72, angle - spread + wind, depth - 1, wind, spread, hueColor);
      drawRecursiveBranch(nx, ny, len * 0.72, angle + spread + wind * 0.8, depth - 1, wind, spread, hueColor);
    };

    const tick = (now: number) => {
      const rawDt = Math.max(0.001, Math.min(0.035, (now - lastTs) / 1000));
      const frameMs = Math.max(1, Math.min(50, now - lastTs));
      lastTs = now;
      if (document.hidden) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const p = paramsRef.current;
      const dt = p.paused ? 0 : rawDt * p.speed;
      simTime += dt;

      if (selectedId === "spring_svg") {
        ctx.fillStyle = "#0e1117";
        ctx.fillRect(0, 0, w, h);

        if (p.mouseEnabled && pointerRef.current.down) {
          springState.tx = pointerRef.current.x;
          springState.ty = pointerRef.current.y;
        } else if (!p.paused) {
          springState.tx = w * 0.5 + Math.cos(simTime * 1.1) * 190;
          springState.ty = h * 0.5 + Math.sin(simTime * 0.75) * 95;
        }

        const k = Math.max(20, p.gravity);
        const damp = Math.max(2, p.scaleParam * 2.2);
        const fx = -k * (springState.x - springState.tx) - damp * springState.vx;
        const fy = -k * (springState.y - springState.ty) - damp * springState.vy;
        springState.vx += fx * dt;
        springState.vy += fy * dt;
        springState.x += springState.vx * dt;
        springState.y += springState.vy * dt;

        // Draw target anchor + curved quadratic SVG-style ribbon + puck
        ctx.strokeStyle = "rgba(92, 164, 255, 0.35)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w * 0.15, h * 0.5);
        ctx.quadraticCurveTo(springState.x, springState.y, w * 0.85, h * 0.5);
        ctx.stroke();

        ctx.strokeStyle = "#3b4459";
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(springState.x, springState.y);
        ctx.lineTo(springState.tx, springState.ty);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = "#5ca4ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(springState.tx, springState.ty, 10, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = p.colorHex;
        ctx.beginPath();
        ctx.arc(springState.x, springState.y, 24, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#f3f0ea";
        ctx.font = "12px monospace";
        ctx.fillText(`stiffness k=${k.toFixed(0)}  damping c=${damp.toFixed(1)}  v=(${springState.vx.toFixed(0)}, ${springState.vy.toFixed(0)})`, 20, 28);
      } else if (selectedId === "particles_2d" || isThreeEngine) {
        ctx.fillStyle = "rgba(14, 17, 23, 0.18)";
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
          ctx.fillStyle = i % 3 === 0 ? "#5ca4ff" : p.colorHex;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        if (p.mouseEnabled) {
          ctx.strokeStyle = p.repelMode ? "#f06292" : "#5ca4ff";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(mx, my, 18, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (selectedId === "boids_verlet") {
        ctx.fillStyle = "#0e1117";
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
          for (let i = 0; i < n; i += 1) {
            const b = boids[i]!;
            if (dt > 0) {
              let avgX = 0, avgY = 0, avgVx = 0, avgVy = 0, sepX = 0, sepY = 0, neigh = 0;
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
                b.vx += ((avgX / neigh - b.x) * 0.4 + (avgVx / neigh - b.vx) * 0.5 + sepX * p.scaleParam) * dt;
                b.vy += ((avgY / neigh - b.y) * 0.4 + (avgVy / neigh - b.vy) * 0.5 + sepY * p.scaleParam) * dt;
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
          // Verlet Cloth lattice
          if (dt > 0) {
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
            for (let iter = 0; iter < 4; iter += 1) {
              for (const lk of clothLinks) {
                const a = clothNodes[lk.a]!;
                const b = clothNodes[lk.b]!;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const d = Math.hypot(dx, dy) || 1;
                const corr = (d - spacing) / d * 0.5;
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
          ctx.fillStyle = "rgba(14, 17, 23, 0.05)";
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
            ctx.strokeStyle = i % 2 === 0 ? p.colorHex : "#5ca4ff";
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(fl.x, fl.y);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = "#0e1117";
          ctx.fillRect(0, 0, w, h);
          const wind = Math.sin(simTime * 1.4) * (p.gravity / 1500);
          const depth = Math.max(4, Math.min(10, Math.round(p.scaleParam + 4)));
          drawRecursiveBranch(w / 2, h - 24, 92, -Math.PI / 2, depth, wind, 0.38, p.colorHex);
        }
      } else if (selectedId === "webgpu_perf") {
        frameHistory.push(frameMs);
        if (frameHistory.length > 120) frameHistory.shift();
        ctx.fillStyle = "#0e1117";
        ctx.fillRect(0, 0, w, h);

        // 16.6ms (60fps) and 8.3ms (120fps) threshold lines
        const y60 = h - (16.67 / 40) * (h - 60) - 24;
        const y120 = h - (8.33 / 40) * (h - 60) - 24;
        ctx.strokeStyle = "#34d399";
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(20, y60);
        ctx.lineTo(w - 20, y60);
        ctx.stroke();
        ctx.strokeStyle = "#5ca4ff";
        ctx.beginPath();
        ctx.moveTo(20, y120);
        ctx.lineTo(w - 20, y120);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = "#34d399";
        ctx.font = "11px monospace";
        ctx.fillText("16.67 ms budget (60 FPS)", 26, y60 - 6);
        ctx.fillStyle = "#5ca4ff";
        ctx.fillText("8.33 ms budget (120 FPS)", 26, y120 - 6);

        ctx.strokeStyle = p.colorHex;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        frameHistory.forEach((msVal, idx) => {
          const x = 20 + (idx / 119) * (w - 40);
          const y = h - 24 - (Math.min(40, msVal) / 40) * (h - 60);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.fillStyle = "#f3f0ea";
        ctx.font = "bold 13px monospace";
        ctx.fillText(`Live Frame Delta: ${frameMs.toFixed(1)} ms (${Math.round(1000 / frameMs)} FPS)`, 24, 30);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [selectedId, isThreeEngine, webglUnavailable, resetNonce]);

  // 3D Three.js Engine (GPU Starfield Galaxy, Procedural Displaced 3D Mesh, Editable GLSL Shaders)
  useEffect(() => {
    if (!isThreeEngine || !threeHostRef.current) return;
    const host = threeHostRef.current;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      const id = window.setTimeout(() => setWebglUnavailable(true), 0);
      return () => window.clearTimeout(id);
    }

    const w = Math.max(320, host.clientWidth);
    const h = 420;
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
      },
    });

    renderer.setPixelRatio(lease.getDpr());
    renderer.setSize(w, h, false);
    host.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0c0f16");

    const lightA = new THREE.DirectionalLight(0xfff4e6, 1.4);
    lightA.position.set(5, 8, 6);
    scene.add(new THREE.AmbientLight(0xffffff, 0.7), lightA);

    let disposableGeo: THREE.BufferGeometry | null = null;
    let disposableMat: THREE.Material | null = null;
    let basePosCopy: Float32Array | null = null;
    let knotMesh: THREE.Mesh | null = null;

    const shaderUniforms = {
      uTime: { value: 0 },
      uSpeed: { value: paramsRef.current.speed },
      uScale: { value: paramsRef.current.scaleParam },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      uColor: { value: new THREE.Color(paramsRef.current.colorHex) },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };

    if (selectedId === "galaxy_gpu") {
      const nStars = Math.min(25000, Math.max(500, paramsRef.current.count * 25));
      const positions = new Float32Array(nStars * 3);
      const colors = new Float32Array(nStars * 3);
      const randAttr = new Float32Array(nStars * 3);
      const colInside = new THREE.Color(paramsRef.current.colorHex);
      const colOutside = new THREE.Color("#5ca4ff");

      for (let i = 0; i < nStars; i += 1) {
        const radius = Math.random() * 6.5;
        const armAngle = ((i % 4) / 4) * Math.PI * 2;
        const spin = radius * 1.15;
        positions[i * 3] = Math.cos(armAngle + spin) * radius;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 0.4;
        positions[i * 3 + 2] = Math.sin(armAngle + spin) * radius;
        randAttr[i * 3] = (Math.random() - 0.5) * 1.4;
        randAttr[i * 3 + 1] = (Math.random() - 0.5) * 0.7;
        randAttr[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
        const mixed = colInside.clone().lerp(colOutside, radius / 6.5);
        colors[i * 3] = mixed.r;
        colors[i * 3 + 1] = mixed.g;
        colors[i * 3 + 2] = mixed.b;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geo.setAttribute("aRandomness", new THREE.BufferAttribute(randAttr, 3));
      const mat = new THREE.ShaderMaterial({
        uniforms: shaderUniforms,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
        vertexShader: `
          attribute vec3 aRandomness;
          uniform float uTime;
          uniform float uPixelRatio;
          varying vec3 vColor;
          void main() {
            vColor = color;
            vec4 mp = modelMatrix * vec4(position, 1.0);
            float d = length(mp.xz);
            float ang = (1.0 / (d + 0.35)) * uTime;
            float c = cos(ang), s = sin(ang);
            mp.xz = mat2(c, -s, s, c) * mp.xz + aRandomness.xz * 0.28;
            mp.y += aRandomness.y * 0.3;
            vec4 mv = viewMatrix * mp;
            gl_PointSize = (24.0 / max(0.5, -mv.z)) * uPixelRatio;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            float alpha = smoothstep(0.5, 0.05, d);
            gl_FragColor = vec4(vColor, alpha);
          }
        `,
      });
      scene.add(new THREE.Points(geo, mat));
      disposableGeo = geo;
      disposableMat = mat;
    } else if (selectedId === "mesh_3d") {
      const geo = new THREE.TorusKnotGeometry(1.75, 0.52, 110, 22);
      basePosCopy = new Float32Array((geo.getAttribute("position") as THREE.BufferAttribute).array);
      const mat = new THREE.MeshStandardMaterial({
        color: paramsRef.current.colorHex,
        roughness: 0.28,
        metalness: 0.25,
        wireframe: paramsRef.current.wireframe,
      });
      knotMesh = new THREE.Mesh(geo, mat);
      scene.add(knotMesh);
      disposableGeo = geo;
      disposableMat = mat;
    } else if (selectedId === "glsl_shader") {
      const geo = new THREE.PlaneGeometry(14, 7.6);
      const mat = new THREE.ShaderMaterial({
        uniforms: shaderUniforms,
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: appliedShader,
      });
      scene.add(new THREE.Mesh(geo, mat));
      disposableGeo = geo;
      disposableMat = mat;
    }

    let simT = 0;
    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.035, (now - lastTs) / 1000);
      lastTs = now;
      const p = paramsRef.current;
      if (!p.paused) simT += dt * p.speed;

      shaderUniforms.uTime.value = simT;
      shaderUniforms.uScale.value = p.scaleParam;
      shaderUniforms.uColor.value.set(p.colorHex);
      if (p.mouseEnabled) {
        shaderUniforms.uMouse.value.set(pointerRef.current.normX, 1 - pointerRef.current.normY);
      }

      if (selectedId === "glsl_shader") {
        camera.position.set(0, 0, 7);
        camera.lookAt(0, 0, 0);
      } else {
        const orb = orbitRef.current;
        camera.position.set(
          9.5 * Math.cos(orb.phi) * Math.sin(orb.theta),
          9.5 * Math.sin(orb.phi),
          9.5 * Math.cos(orb.phi) * Math.cos(orb.theta)
        );
        camera.lookAt(0, 0, 0);
      }

      if (knotMesh && basePosCopy) {
        const pos = knotMesh.geometry.getAttribute("position") as THREE.BufferAttribute;
        const norm = knotMesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
        const amp = (p.gravity / 400) * 0.24;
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
        (knotMesh.material as THREE.MeshStandardMaterial).wireframe = p.wireframe;
        (knotMesh.material as THREE.MeshStandardMaterial).color.set(p.colorHex);
      }

      if (!document.hidden) {
        renderer?.render(scene, camera);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      disposableGeo?.dispose();
      disposableMat?.dispose();
      lease.release();
      try {
        renderer?.dispose();
      } catch {
        // ignore dispose error
      }
    };
  }, [selectedId, isThreeEngine, appliedShader, resetNonce, restoreEpoch]);

  const handleCompileGlsl = () => {
    const safety = validateGlslFragmentSafety(shaderCode);
    if (!safety.safe) {
      setShaderError(safety.reason ?? "Blocked unsafe GLSL loop or construct.");
      return;
    }
    // Validate GLSL cleanly in a bounded scratch context, link against a stub vertex shader, and immediately release WebGL context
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
    } catch (err) {
      setShaderError(err instanceof Error ? err.message : "GLSL validation error");
    } finally {
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    }
  };

  return (
    <div className="p-3 space-y-3" data-testid="animation-lab-view">
      {/* Level Selector + Taxonomy Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Animation curriculum levels">
          {ANIMATION_LAB_MODULES.map((mod) => {
            const active = mod.id === selectedId;
            return (
              <button
                key={mod.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedId(mod.id)}
                className={`btn-tactile rounded-full px-3 py-1 text-xs font-semibold ${
                  active
                    ? "bg-[var(--ember-btn)] text-white"
                    : "border border-[var(--line-control)] bg-[var(--surface-2)] text-[var(--ink)] hover:border-[var(--ember)]"
                }`}
              >
                <span className="opacity-75 mr-1">{mod.level}:</span>
                {mod.title.split("+")[0]}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowTaxonomy((t) => !t)}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-full border border-[var(--viz-ptr-a)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--viz-ptr-a)]"
        >
          <Layers className="h-3.5 w-3.5" />
          <span>{showTaxonomy ? "Hide Master Taxonomy" : "Master Taxonomy (A–G)"}</span>
        </button>
      </div>

      {/* Collapsible Master Taxonomy Reference */}
      {showTaxonomy ? (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 space-y-3">
          <h3 className="font-display text-[22px] font-semibold text-[var(--ink)]">
            Programmatic Animation &amp; Graphics Universe (Categories A–G)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {MASTER_TAXONOMY_GROUPS.map((grp) => (
              <div key={grp.code} className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-1">
                <div className="font-bold text-[var(--ember)]">
                  Category {grp.code} — {grp.name}
                </div>
                <p className="text-[var(--ink)]">{grp.items}</p>
                <p className="font-mono-code text-[11px] text-[var(--ink-2)]">Stack: {grp.tech}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Main Split: Live Interactive Canvas + Real-Time Parameters vs 10-Point Education & Code */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left Interactive Viewport & Sliders (7 cols) */}
        <div className="lg:col-span-7 bezel-outer">
          <div className="bezel-inner p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ember)]">
                  {activeSpec.level} · {activeSpec.category}
                </div>
                <h2 className="font-display text-[22px] font-semibold text-[var(--ink)]">{activeSpec.title}</h2>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="btn-tactile inline-flex items-center gap-1 rounded-full bg-[var(--ember-btn)] px-3 py-1 text-xs font-semibold text-white"
                >
                  {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  <span>{paused ? "Resume" : "Pause"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    orbitRef.current.theta = 0.5;
                    orbitRef.current.phi = 0.45;
                    setResetNonce((n) => n + 1);
                  }}
                  className="btn-tactile inline-flex items-center gap-1 rounded-full border border-[var(--line-control)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--ink)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Live Viewport Container */}
            <div
              ref={viewportWrapRef}
              className="relative h-[420px] w-full rounded-xl border border-[var(--line)] bg-[#0c0f16] overflow-hidden select-none"
              onPointerDown={(e) => {
                pointerRef.current.down = true;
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
                if (orbitRef.current.drag) {
                  orbitRef.current.theta -= (e.clientX - orbitRef.current.lx) * 0.008;
                  orbitRef.current.phi = Math.max(0.1, Math.min(1.4, orbitRef.current.phi + (e.clientY - orbitRef.current.ly) * 0.008));
                  orbitRef.current.lx = e.clientX;
                  orbitRef.current.ly = e.clientY;
                }
              }}
              onPointerUp={() => {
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
                <canvas ref={canvas2dRef} className="h-full w-full block" />
              ) : null}

              {selectedId === "webgpu_perf" ? (
                <div className="pointer-events-none absolute bottom-3 left-3 right-3 rounded-lg bg-black/75 px-3 py-1.5 font-mono-code text-xs text-[#34d399]">
                  {gpuInfo}
                </div>
              ) : null}
            </div>

            {/* Live Sliders & Interactive Parameters */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-xs">
              <label className="space-y-1">
                <div className="flex justify-between font-semibold text-[var(--ink)]">
                  <span>Elements / Count</span>
                  <span className="font-mono-code">{count}</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={1000}
                  step={10}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full accent-[var(--ember)]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between font-semibold text-[var(--ink)]">
                  <span>Speed</span>
                  <span className="font-mono-code">{speed.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={3.0}
                  step={0.1}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="w-full accent-[var(--ember)]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between font-semibold text-[var(--ink)]">
                  <span>Gravity / Stiffness</span>
                  <span className="font-mono-code">{gravity}</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={320}
                  step={10}
                  value={gravity}
                  onChange={(e) => setGravity(Number(e.target.value))}
                  className="w-full accent-[var(--ember)]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between font-semibold text-[var(--ink)]">
                  <span>Force / Scale</span>
                  <span className="font-mono-code">{scaleParam.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={0.5}
                  value={scaleParam}
                  onChange={(e) => setScaleParam(Number(e.target.value))}
                  className="w-full accent-[var(--ember)]"
                />
              </label>

              <div className="space-y-1">
                <div className="font-semibold text-[var(--ink)]">Color Accent</div>
                <div className="flex gap-1.5 pt-1">
                  {["#ff7d3b", "#5ca4ff", "#34d399", "#f06292", "#f5be4f"].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Color ${hex}`}
                      onClick={() => setColorHex(hex)}
                      style={{ backgroundColor: hex }}
                      className={`h-5 w-5 rounded-full border-2 ${colorHex === hex ? "border-white scale-110" : "border-transparent"}`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2">
                <button
                  type="button"
                  onClick={() => setMouseEnabled((m) => !m)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    mouseEnabled ? "border-[var(--viz-ptr-a)] bg-[var(--surface)] text-[var(--viz-ptr-a)]" : "border-[var(--line-control)] text-[var(--ink-2)]"
                  }`}
                >
                  <MousePointerClick className="h-3 w-3" />
                  <span>Mouse {mouseEnabled ? "ON" : "OFF"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRepelMode((r) => !r)}
                  className="rounded-full border border-[var(--line-control)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink)]"
                >
                  {repelMode ? "Repel" : "Attract"}
                </button>
                {selectedId === "mesh_3d" ? (
                  <button
                    type="button"
                    onClick={() => setWireframe((wf) => !wf)}
                    className="rounded-full border border-[var(--line-control)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink)]"
                  >
                    {wireframe ? "Solid" : "Wireframe"}
                  </button>
                ) : null}
                {selectedId === "boids_verlet" ? (
                  <button
                    type="button"
                    onClick={() => setBoidsOrCloth((v) => (v === "boids" ? "cloth" : "boids"))}
                    className="rounded-full border border-[var(--ember)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ember)]"
                  >
                    Mode: {boidsOrCloth === "boids" ? "Boids Swarm" : "Verlet Cloth"}
                  </button>
                ) : null}
                {selectedId === "generative_art" ? (
                  <button
                    type="button"
                    onClick={() => setGenOrTree((v) => (v === "flow" ? "tree" : "flow"))}
                    className="rounded-full border border-[var(--ember)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ember)]"
                  >
                    Mode: {genOrTree === "flow" ? "Flow Field" : "Fractal Tree"}
                  </button>
                ) : null}
              </div>
            </div>

            {/* Live GLSL Code Editor when in Shader Sandbox */}
            {selectedId === "glsl_shader" ? (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-[var(--ink)] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--ember)]" />
                    <span>Live Fragment Shader (GLSL)</span>
                  </div>
                  <div className="flex gap-1.5">
                    {(["plasma", "hologram", "dissolve"] as const).map((pre) => (
                      <button
                        key={pre}
                        type="button"
                        onClick={() => {
                          setShaderCode(SHADER_PRESETS[pre]);
                          setAppliedShader(SHADER_PRESETS[pre]);
                          setShaderError(null);
                        }}
                        className="rounded border border-[var(--line-control)] bg-[var(--surface)] px-2 py-0.5 capitalize font-semibold"
                      >
                        {pre}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleCompileGlsl}
                      className="rounded-full bg-[var(--ember-btn)] px-3 py-0.5 font-semibold text-white"
                    >
                      Compile GLSL
                    </button>
                  </div>
                </div>
                <textarea
                  aria-label="Editable GLSL fragment shader"
                  rows={8}
                  value={shaderCode}
                  onChange={(e) => setShaderCode(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line-control)] bg-[var(--surface)] p-2 font-mono-code text-xs text-[var(--ink)]"
                />
                {shaderError ? (
                  <p className="rounded border border-[var(--viz-error)] bg-[var(--surface)] p-2 font-mono-code text-[var(--viz-error)]">
                    {shaderError}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {/* Right 10-Point Engineering Breakdown & Source Code (5 cols) */}
        <div className="lg:col-span-5 bezel-outer">
          <div className="bezel-inner p-4 space-y-3 h-full overflow-y-auto max-h-[720px] text-xs">
            <div className="flex items-center gap-2 font-mono-code rounded-lg border border-[var(--viz-compare)] bg-[var(--surface-2)] px-3 py-2 text-[var(--ink)]">
              <Sliders className="h-3.5 w-3.5 text-[var(--viz-compare)] shrink-0" />
              <span>{activeSpec.formulaLatexText}</span>
            </div>

            <div className="space-y-2 text-[13px] leading-relaxed">
              <p><strong>1. What it is:</strong> {activeSpec.teachPoints.whatItIs}</p>
              <p><strong>2. How it looks:</strong> {activeSpec.teachPoints.howItLooks}</p>
              <p><strong>3. Visually on run:</strong> {activeSpec.teachPoints.whatHappensVisually}</p>
              <p><strong>4. Math / graphical principle:</strong> {activeSpec.teachPoints.mathPrinciple}</p>
              <p><strong>5. How it works internally:</strong> {activeSpec.teachPoints.internalMechanism}</p>
              <p><strong>6. Technologies:</strong> {activeSpec.teachPoints.technologies}</p>
              <p><strong>7. Real-world use cases:</strong> {activeSpec.teachPoints.realWorldApps}</p>
              <p><strong>8. Performance limits:</strong> {activeSpec.teachPoints.perfLimitations}</p>
              <p><strong>9. Basic vs Professional:</strong> {activeSpec.teachPoints.basicVsPro}</p>
              <p><strong>10. Advanced variations:</strong> {activeSpec.teachPoints.advancedVariations}</p>
            </div>

            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 font-bold text-[var(--ink)]">
                  <Code2 className="h-3.5 w-3.5 text-[var(--ember)]" />
                  <span>Executable Core Loop</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(activeSpec.sourceCodeSnippet);
                    setCopiedSnippet(true);
                    window.setTimeout(() => setCopiedSnippet(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-[var(--line-control)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold"
                >
                  {copiedSnippet ? <Check className="h-3 w-3 text-[var(--viz-done)]" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedSnippet ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <pre className="overflow-x-auto font-mono-code text-[11px] text-[var(--ink)] whitespace-pre-wrap">
                {activeSpec.sourceCodeSnippet}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
