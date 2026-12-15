// Deterministic rAF playback timeline decoupled from React re-renders.
// Clamps dt <= 1/30s (MengTo / isometric-explainer rule) and pauses on hidden tab.

export interface PlaybackState {
  progress: number; // 0..1 within current beat or timeline
  playing: boolean;
  speed: number;
  elapsedSec: number;
}

export type PlaybackListener = (state: PlaybackState, dt: number) => void;

export class PlaybackClock {
  private progress = 0;
  private playing = false;
  private speed = 1;
  private durationSec: number;
  private elapsedSec = 0;
  private rafId: number | null = null;
  private lastTs = 0;
  private loop: boolean;
  private listeners = new Set<PlaybackListener>();
  private visibilityBound = false;
  private reducedMotion = false;

  constructor({ durationSec = 2.4, loop = true }: { durationSec?: number; loop?: boolean } = {}) {
    this.durationSec = Math.max(0.2, durationSec);
    this.loop = loop;
    if (typeof window !== "undefined") {
      this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    }
  }

  private onVisibilityChange = () => {
    if (typeof document === "undefined") return;
    if (document.hidden) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.lastTs = 0;
    } else if (this.playing && this.rafId === null) {
      this.lastTs = performance.now();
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
    const effSpeed = this.reducedMotion ? this.speed * 4 : this.speed;
    const stepDelta = (dt * effSpeed) / this.durationSec;

    this.elapsedSec += dt * effSpeed;
    this.progress += stepDelta;

    if (this.progress >= 1) {
      if (this.loop) {
        this.progress = this.progress % 1;
      } else {
        this.progress = 1;
        this.playing = false;
      }
    }

    this.emit(dt);

    if (this.playing) {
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

  getState(): PlaybackState {
    return {
      progress: this.progress,
      playing: this.playing,
      speed: this.speed,
      elapsedSec: this.elapsedSec,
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
    }
    this.playing = true;
    this.bindVisibility();
    if (typeof window !== "undefined") {
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    }
    this.emit(0);
  }

  pause() {
    this.playing = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTs = 0;
    this.emit(0);
  }

  setProgress(next: number) {
    this.progress = Math.min(1, Math.max(0, next));
    this.emit(0);
  }

  setSpeed(nextSpeed: number) {
    this.speed = Math.min(4, Math.max(0.25, nextSpeed));
    this.emit(0);
  }

  setDuration(seconds: number) {
    this.durationSec = Math.max(0.2, seconds);
  }

  dispose() {
    this.pause();
    this.unbindVisibility();
    this.listeners.clear();
  }
}
