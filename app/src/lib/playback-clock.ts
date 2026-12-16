// Deterministic rAF playback timeline decoupled from React re-renders.
// Clamps dt <= 1/30s (MengTo / isometric-explainer rule) and pauses on hidden tab.

export interface PlaybackState {
  progress: number; // 0..1 within current beat or timeline
  playing: boolean;
  speed: number;
  elapsedSec: number;
  reducedMotion: boolean;
}

export interface PlaybackClockOptions {
  durationSec?: number | undefined;
  loop?: boolean | undefined;
  /** Optional discrete step count (>= 2) to quantize progress under `prefers-reduced-motion: reduce`. */
  stepSnap?: number | undefined;
  /** When true, always quantize progress onto `stepSnap` steps regardless of reduced-motion preference. */
  snapAlways?: boolean | undefined;
}

export type PlaybackListener = (state: PlaybackState, dt: number) => void;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export class PlaybackClock {
  private progress = 0;
  private rawProgress = 0;
  private playing = false;
  private speed = 1;
  private durationSec: number;
  private elapsedSec = 0;
  private rafId: number | null = null;
  private lastTs = 0;
  private loop: boolean;
  private stepSnap: number | null;
  private snapAlways: boolean;
  private listeners = new Set<PlaybackListener>();
  private visibilityBound = false;
  private reducedMotion = false;
  private reducedMotionQuery: MediaQueryList | null = null;
  private reducedMotionBound = false;

  constructor({
    durationSec = 2.4,
    loop = true,
    stepSnap,
    snapAlways = false,
  }: PlaybackClockOptions = {}) {
    this.durationSec = Math.max(0.2, durationSec);
    this.loop = loop;
    this.stepSnap =
      stepSnap !== undefined && Number.isFinite(stepSnap) && stepSnap >= 2
        ? Math.floor(stepSnap)
        : null;
    this.snapAlways = snapAlways;
    this.bindReducedMotion();
  }

  private onReducedMotionChange = (ev?: MediaQueryListEvent) => {
    const next = ev ? ev.matches : (this.reducedMotionQuery?.matches ?? false);
    if (next !== this.reducedMotion) {
      this.reducedMotion = next;
      this.emit(0);
    }
  };

  private bindReducedMotion() {
    if (
      this.reducedMotionBound ||
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mql = window.matchMedia(REDUCED_MOTION_QUERY);
    if (!mql) return;
    this.reducedMotionQuery = mql;
    this.reducedMotion = Boolean(mql.matches);
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", this.onReducedMotionChange);
    } else if (typeof mql.addListener === "function") {
      mql.addListener(this.onReducedMotionChange);
    }
    this.reducedMotionBound = true;
  }

  private unbindReducedMotion() {
    if (!this.reducedMotionBound || !this.reducedMotionQuery) return;
    const mql = this.reducedMotionQuery;
    if (typeof mql.removeEventListener === "function") {
      mql.removeEventListener("change", this.onReducedMotionChange);
    } else if (typeof mql.removeListener === "function") {
      mql.removeListener(this.onReducedMotionChange);
    }
    this.reducedMotionQuery = null;
    this.reducedMotionBound = false;
  }

  private onVisibilityChange = () => {
    if (typeof document === "undefined") return;
    if (document.hidden) {
      if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.lastTs = 0;
    } else if (
      this.playing &&
      this.rafId === null &&
      typeof requestAnimationFrame === "function"
    ) {
      this.lastTs = typeof performance !== "undefined" ? performance.now() : 0;
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private bindVisibility() {
    if (this.visibilityBound || typeof document === "undefined") return;
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    this.visibilityBound = true;
  }

  private unbindVisibility() {
    if (!this.visibilityBound || typeof document === "undefined") return;
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.visibilityBound = false;
  }

  private tick = (now: number) => {
    if (!this.playing) {
      this.rafId = null;
      return;
    }
    if (typeof document !== "undefined" && document.hidden) {
      this.rafId = null;
      return;
    }
    const rawDt = this.lastTs > 0 ? (now - this.lastTs) / 1000 : 1 / 60;
    this.lastTs = now;
    // Clamp dt <= 1/30s so background stall or GC pause never teleports motion
    const dt = Math.min(1 / 30, Math.max(0, rawDt));
    // Never accelerate under prefers-reduced-motion: reduce (clamp <= 1x)
    const effSpeed = this.reducedMotion ? Math.min(1, this.speed) : this.speed;
    const stepDelta = (dt * effSpeed) / this.durationSec;

    this.elapsedSec += dt * effSpeed;
    let nextRaw = this.rawProgress + stepDelta;
    let completed = false;

    if (nextRaw >= 1) {
      if (this.loop) {
        nextRaw = nextRaw % 1;
      } else {
        nextRaw = 1;
        this.playing = false;
        completed = true;
      }
    }

    this.rawProgress = nextRaw;

    const shouldSnap = this.stepSnap !== null && (this.snapAlways || this.reducedMotion);
    if (shouldSnap && this.stepSnap !== null) {
      const snapped = completed
        ? 1
        : Math.min(1, Math.floor(nextRaw * this.stepSnap) / this.stepSnap);
      if (snapped !== this.progress || completed) {
        this.progress = snapped;
        this.emit(dt);
      }
    } else {
      this.progress = nextRaw;
      this.emit(dt);
    }

    if (this.playing && typeof requestAnimationFrame === "function") {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.rafId = null;
    }
  };

  private emit(dt: number) {
    const snap = this.getState();
    for (const listener of this.listeners) {
      listener(snap, dt);
    }
  }

  isReducedMotion(): boolean {
    return this.reducedMotion;
  }

  getState(): PlaybackState {
    return {
      progress: this.progress,
      playing: this.playing,
      speed: this.speed,
      elapsedSec: this.elapsedSec,
      reducedMotion: this.reducedMotion,
    };
  }

  subscribe(listener: PlaybackListener): () => void {
    this.listeners.add(listener);
    listener(this.getState(), 0);
    return () => {
      this.listeners.delete(listener);
    };
  }

  play() {
    if (this.playing) return;
    if (this.progress >= 1 && !this.loop) {
      this.progress = 0;
      this.rawProgress = 0;
    }
    this.playing = true;
    this.bindVisibility();
    if (typeof window !== "undefined" && typeof requestAnimationFrame === "function") {
      this.lastTs = typeof performance !== "undefined" ? performance.now() : 0;
      this.rafId = requestAnimationFrame(this.tick);
    }
    this.emit(0);
  }

  pause() {
    this.playing = false;
    if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTs = 0;
    this.emit(0);
  }

  setProgress(next: number) {
    const clamped = Math.min(1, Math.max(0, next));
    this.rawProgress = clamped;
    this.progress = clamped;
    this.emit(0);
  }

  setSpeed(nextSpeed: number) {
    this.speed = Math.min(4, Math.max(0.25, nextSpeed));
    this.emit(0);
  }

  setDuration(seconds: number) {
    this.durationSec = Math.max(0.2, seconds);
  }

  setStepSnap(steps: number | undefined, snapAlways = this.snapAlways) {
    this.stepSnap =
      steps !== undefined && Number.isFinite(steps) && steps >= 2
        ? Math.floor(steps)
        : null;
    this.snapAlways = snapAlways;
  }

  dispose() {
    this.pause();
    this.unbindVisibility();
    this.unbindReducedMotion();
    this.listeners.clear();
  }
}
