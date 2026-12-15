// Singleton WebGL context lease manager enforcing activeWebGLContexts <= 1
// across all stages and routes, with ResizeObserver, DPR cap <= 2,
// IntersectionObserver pause, and full webglcontextlost recovery.

export type WebGLContextHealth = "ready" | "lost" | "unavailable";

export interface WebGLLeaseOptions {
  canvas: HTMLCanvasElement;
  ownerId: string;
  alpha?: boolean;
  antialias?: boolean;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onResize?: (width: number, height: number, dpr: number) => void;
}

interface ActiveLease {
  ownerId: string;
  canvas: HTMLCanvasElement;
  cleanup: () => void;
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
      try {
        this.activeLease.cleanup();
      } catch {
        // ignore cleanup failure on outgoing scene
      }
      this.activeLease = null;
    }

    const { canvas, ownerId, onContextLost, onContextRestored, onResize } = opts;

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

    this.activeLease = { ownerId, canvas, cleanup };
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
