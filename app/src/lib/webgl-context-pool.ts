// Singleton WebGL context lease manager enforcing activeWebGLContexts <= 1
// across all stages and routes, plus shared architectural camera presets,
// IntersectionObserver + reduced-motion visibility hooks, and 2x HiDPI label plates.

import { getVizThemePalette, type ThemeMode } from "./viz-tokens";

export type WebGLContextHealth = "ready" | "lost" | "unavailable";

export interface WebGLLeaseOptions {
  canvas: HTMLCanvasElement;
  ownerId: string;
  alpha?: boolean;
  antialias?: boolean;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onResize?: (width: number, height: number, dpr: number) => void;
  /** Optional deterministic GPU teardown hook invoked if another scene evicts this lease. */
  onDispose?: () => void;
}

interface ActiveLease {
  ownerId: string;
  canvas: HTMLCanvasElement;
  cleanup: () => void;
  onDispose?: (() => void) | undefined;
}

class WebGLContextPoolManager {
  private activeLease: ActiveLease | null = null;
  private totalAcquiredCount = 0;

  getActiveOwner(): string | null {
    return this.activeLease?.ownerId ?? null;
  }

  getActiveCount(): number {
    return this.activeLease ? 1 : 0;
  }

  getTotalAcquiredCount(): number {
    return this.totalAcquiredCount;
  }

  acquire(opts: WebGLLeaseOptions): { release: () => void; getDpr: () => number } {
    // Evict any prior WebGL scene cleanly so Chromium never overflows context limit
    if (this.activeLease) {
      const outgoing = this.activeLease;
      this.activeLease = null;
      try {
        outgoing.cleanup();
        outgoing.onDispose?.();
      } catch {
        // ignore cleanup failure on outgoing scene
      }
    }

    const { canvas, ownerId, onContextLost, onContextRestored, onResize, onDispose } = opts;

    const getDpr = () => {
      if (typeof window === "undefined") return 1;
      return Math.min(window.devicePixelRatio || 1, 2);
    };

    const handleLost = (ev: Event) => {
      ev.preventDefault();
      onContextLost?.();
    };

    const handleRestored = () => {
      onContextRestored?.();
    };

    canvas.addEventListener("webglcontextlost", handleLost, false);
    canvas.addEventListener("webglcontextrestored", handleRestored, false);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const width = Math.max(1, Math.floor(entry.contentRect.width));
        const height = Math.max(1, Math.floor(entry.contentRect.height));
        onResize?.(width, height, getDpr());
      });
      ro.observe(canvas.parentElement ?? canvas);
    }

    let released = false;
    const cleanup = () => {
      if (released) return;
      released = true;
      canvas.removeEventListener("webglcontextlost", handleLost, false);
      canvas.removeEventListener("webglcontextrestored", handleRestored, false);
      ro?.disconnect();
    };

    this.activeLease = { ownerId, canvas, cleanup, onDispose };
    this.totalAcquiredCount += 1;

    return {
      release: () => {
        cleanup();
        if (this.activeLease?.ownerId === ownerId) {
          this.activeLease = null;
        }
      },
      getDpr,
    };
  }
}

export const webglContextPool = new WebGLContextPoolManager();

export type CameraPresetId = "iso" | "front" | "top" | "reset";

export interface CameraPresetSpec {
  id: CameraPresetId;
  label: string;
  yaw: number;
  pitch: number;
  distanceScale: number;
}

export const CAMERA_PRESET_SPECS: readonly CameraPresetSpec[] = [
  { id: "iso", label: "Iso", yaw: 0.56, pitch: 0.46, distanceScale: 1.0 },
  { id: "front", label: "Front", yaw: 0.0, pitch: 0.16, distanceScale: 0.96 },
  { id: "top", label: "Top", yaw: 0.0, pitch: 1.34, distanceScale: 1.08 },
  { id: "reset", label: "Reset", yaw: 0.56, pitch: 0.46, distanceScale: 1.0 },
];

export interface OrbitalCameraControllerOptions {
  initialPreset?: CameraPresetId | undefined;
  defaultYaw?: number | undefined;
  defaultPitch?: number | undefined;
  defaultScale?: number | undefined;
  onDemandRender: () => void;
  onPresetActive?: ((preset: CameraPresetId | null) => void) | undefined;
}

export interface OrbitalCameraController {
  applyPreset: (preset: CameraPresetId) => void;
  stepDamp: (dtSec: number) => boolean;
  getPose: () => { yaw: number; pitch: number; distanceScale: number };
  dispose: () => void;
}

/**
 * Unified pointer/touch/wheel camera orbit controller with strict zero auto-orbit,
 * `touch-action: none`, `pointercancel` cleanup, and demand-render settlement.
 */
export function bindOrbitalCameraController(
  element: HTMLElement,
  opts: OrbitalCameraControllerOptions
): OrbitalCameraController {
  const isoSpec = CAMERA_PRESET_SPECS[0]!;
  const initYaw = opts.defaultYaw ?? isoSpec.yaw;
  const initPitch = opts.defaultPitch ?? isoSpec.pitch;
  const initScale = opts.defaultScale ?? isoSpec.distanceScale;

  let curYaw = initYaw;
  let curPitch = initPitch;
  let curScale = initScale;
  let targetYaw = initYaw;
  let targetPitch = initPitch;
  let targetScale = initScale;

  let dragging = false;
  let activePointerId: number | null = null;
  let lastX = 0;
  let lastY = 0;

  element.style.touchAction = "none";

  const clampPitch = (p: number) => Math.max(0.06, Math.min(1.44, p));
  const clampScale = (s: number) => Math.max(0.58, Math.min(1.85, s));

  const onPointerDown = (ev: PointerEvent) => {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    dragging = true;
    activePointerId = ev.pointerId;
    lastX = ev.clientX;
    lastY = ev.clientY;
    opts.onPresetActive?.(null);
    try {
      element.setPointerCapture(ev.pointerId);
    } catch {
      // ignore synthetic events without active pointer
    }
    opts.onDemandRender();
  };

  const onPointerMove = (ev: PointerEvent) => {
    if (!dragging || (activePointerId !== null && ev.pointerId !== activePointerId)) return;
    const dx = ev.clientX - lastX;
    const dy = ev.clientY - lastY;
    lastX = ev.clientX;
    lastY = ev.clientY;
    targetYaw -= dx * 0.0085;
    targetPitch = clampPitch(targetPitch + dy * 0.0072);
    opts.onDemandRender();
  };

  const releasePointer = (ev: PointerEvent) => {
    if (activePointerId !== null && ev.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;
    try {
      if (element.hasPointerCapture(ev.pointerId)) {
        element.releasePointerCapture(ev.pointerId);
      }
    } catch {
      // ignore release errors
    }
    opts.onDemandRender();
  };

  const onWheel = (ev: WheelEvent) => {
    ev.preventDefault();
    targetScale = clampScale(targetScale + ev.deltaY * 0.0011);
    opts.onPresetActive?.(null);
    opts.onDemandRender();
  };

  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("pointermove", onPointerMove);
  element.addEventListener("pointerup", releasePointer);
  element.addEventListener("pointercancel", releasePointer);
  element.addEventListener("lostpointercapture", releasePointer);
  element.addEventListener("wheel", onWheel, { passive: false });

  return {
    applyPreset(presetId) {
      if (presetId === "reset") {
        targetYaw = initYaw;
        targetPitch = initPitch;
        targetScale = initScale;
      } else {
        const spec = CAMERA_PRESET_SPECS.find((p) => p.id === presetId) ?? isoSpec;
        targetYaw = spec.yaw;
        targetPitch = spec.pitch;
        targetScale = spec.distanceScale;
      }
      opts.onPresetActive?.(presetId);
      opts.onDemandRender();
    },
    stepDamp(dtSec) {
      const damp = 1 - Math.exp(-10 * Math.min(0.05, Math.max(0.001, dtSec)));
      curYaw += (targetYaw - curYaw) * damp;
      curPitch += (targetPitch - curPitch) * damp;
      curScale += (targetScale - curScale) * damp;

      const remaining =
        Math.abs(targetYaw - curYaw) +
        Math.abs(targetPitch - curPitch) +
        Math.abs(targetScale - curScale);

      if (!dragging && remaining < 0.0005) {
        curYaw = targetYaw;
        curPitch = targetPitch;
        curScale = targetScale;
        return false;
      }
      return true;
    },
    getPose() {
      return { yaw: curYaw, pitch: curPitch, distanceScale: curScale };
    },
    dispose() {
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("pointermove", onPointerMove);
      element.removeEventListener("pointerup", releasePointer);
      element.removeEventListener("pointercancel", releasePointer);
      element.removeEventListener("lostpointercapture", releasePointer);
      element.removeEventListener("wheel", onWheel);
    },
  };
}

export interface SceneVisibilityState {
  visible: boolean;
  reducedMotion: boolean;
}

/**
 * Combines IntersectionObserver, document visibility, and dynamic `prefers-reduced-motion`
 * media query subscriptions so offscreen/hidden WebGL stages drop strictly to 0% CPU.
 */
export function observeSceneVisibility(
  element: HTMLElement,
  onChange: (state: SceneVisibilityState) => void
): { getState: () => SceneVisibilityState; dispose: () => void } {
  let intersecting = true;
  let docVisible = typeof document === "undefined" ? true : !document.hidden;
  const mql =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  let reducedMotion = Boolean(mql?.matches);

  const emit = () => {
    onChange({
      visible: intersecting && docVisible,
      reducedMotion,
    });
  };

  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== "undefined") {
    io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        intersecting = entry.isIntersecting;
        emit();
      },
      { threshold: 0.02 }
    );
    io.observe(element);
  }

  const onVis = () => {
    docVisible = !document.hidden;
    emit();
  };
  document.addEventListener("visibilitychange", onVis);

  const onMotion = (ev: MediaQueryListEvent) => {
    reducedMotion = ev.matches;
    emit();
  };
  mql?.addEventListener?.("change", onMotion);

  return {
    getState: () => ({ visible: intersecting && docVisible, reducedMotion }),
    dispose: () => {
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      mql?.removeEventListener?.("change", onMotion);
    },
  };
}

export interface ArchitecturalPlateOptions {
  width?: number | undefined;
  height?: number | undefined;
  theme: ThemeMode;
  title: string;
  subtitle?: string | undefined;
  badge?: string | undefined;
  accentHex?: string | undefined;
  lines?: string[] | undefined;
  align?: "left" | "center" | undefined;
}

/**
 * Draws a crisp 2x HiDPI architectural plate onto an offscreen canvas ready for `THREE.CanvasTexture`.
 */
export function paintArchitecturalPlateCanvas(opts: ArchitecturalPlateOptions): HTMLCanvasElement {
  const w = opts.width ?? 256;
  const h = opts.height ?? 128;
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const pal = getVizThemePalette(opts.theme);
  const accent = opts.accentHex ?? pal.accentPrimary;

  ctx.save();
  ctx.scale(scale, scale);

  // Matte architectural plate background
  ctx.fillStyle = pal.bgSurface;
  ctx.fillRect(0, 0, w, h);

  // Structural hairline inner frame
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  // Top semantic status bar
  ctx.fillStyle = accent;
  ctx.fillRect(2, 2, w - 4, 8);

  const padX = 14;
  let curY = 30;

  if (opts.badge) {
    ctx.font = "700 13px 'JetBrains Mono', ui-monospace, monospace";
    const badgeW = Math.min(w - padX * 2, ctx.measureText(opts.badge).width + 14);
    ctx.fillStyle = pal.bgInset;
    ctx.fillRect(padX, 16, badgeW, 20);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.25;
    ctx.strokeRect(padX, 16, badgeW, 20);
    ctx.fillStyle = accent;
    ctx.textAlign = "left";
    ctx.fillText(opts.badge.slice(0, 22), padX + 7, 30);
    curY = 56;
  }

  ctx.fillStyle = pal.inkPrimary;
  ctx.font = "700 18px 'JetBrains Mono', ui-monospace, monospace";
  ctx.textAlign = opts.align === "center" ? "center" : "left";
  const tx = opts.align === "center" ? w / 2 : padX;
  ctx.fillText(opts.title.slice(0, 22), tx, curY);
  curY += 20;

  if (opts.subtitle) {
    ctx.fillStyle = pal.inkSecondary;
    ctx.font = "600 13px 'JetBrains Mono', ui-monospace, monospace";
    ctx.fillText(opts.subtitle.slice(0, 28), tx, curY);
    curY += 18;
  }

  if (opts.lines && opts.lines.length > 0) {
    ctx.fillStyle = pal.inkMuted;
    ctx.font = "500 12px 'JetBrains Mono', ui-monospace, monospace";
    for (const line of opts.lines.slice(0, 3)) {
      if (curY > h - 10) break;
      ctx.fillText(line.slice(0, 30), tx, curY);
      curY += 16;
    }
  }

  ctx.restore();
  return canvas;
}
