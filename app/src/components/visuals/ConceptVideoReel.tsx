"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, Pause, Play } from "lucide-react";
import type { WorkbenchProblem } from "@/lib/schemas";
import type { ExplanationDepth } from "@/lib/explanation-engine";
import { PlaybackClock } from "@/lib/playback-clock";
import { formatTaggedPyValue } from "@/lib/py-format";
import { getVizThemePalette } from "@/lib/viz-tokens";
import { RichCodeProse, stripProseMarkers } from "@/components/ui/RichCodeProse";

export interface ConceptVideoReelProps {
  problem: WorkbenchProblem;
  voice: "story" | "plain";
  theme: "light" | "dark";
  depth?: ExplanationDepth | undefined;
}

interface ReelChapter {
  title: string;
  caption: string;
  shortLabel: string;
}

/**
 * Pure Canvas2D multi-line word wrapper so captions never truncate abruptly at a fixed char index.
 * Splits oversized single tokens cleanly by character when they exceed `maxWidth`.
 */
export function wrapCanvasLines(
  ctx: Pick<CanvasRenderingContext2D, "measureText">,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean || maxLines <= 0 || maxWidth <= 0) return [];

  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  const pushWrappedLongWord = (word: string) => {
    let chunk = "";
    for (let i = 0; i < word.length; i += 1) {
      const next = chunk + word[i]!;
      if (chunk && ctx.measureText(next).width > maxWidth) {
        lines.push(chunk);
        if (lines.length >= maxLines) return false;
        chunk = word[i]!;
      } else {
        chunk = next;
      }
    }
    current = chunk;
    return true;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      current = "";
      if (lines.length >= maxLines) break;
    }

    if (ctx.measureText(word).width <= maxWidth) {
      current = word;
    } else {
      const ok = pushWrappedLongWord(word);
      if (!ok) {
        current = "";
        break;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  return lines.slice(0, maxLines);
}

/**
 * Engine 11: Chaptered HiDPI Canvas2D Concept Reel with multi-line wrapped captions,
 * synced clickable chapter transcript (`aria-current="step"`), and hardened MP4/WebM export.
 */
export function ConceptVideoReel({
  problem,
  voice,
  theme,
  depth = "standard",
}: ConceptVideoReelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const clockRef = useRef<PlaybackClock | null>(null);
  const scrubberRef = useRef<HTMLInputElement | null>(null);
  const progressLabelRef = useRef<HTMLSpanElement | null>(null);
  const recFinishCbRef = useRef<(() => void) | null>(null);
  const recordingRef = useRef(false);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const timeoutIdsRef = useRef<Set<number>>(new Set());
  const unmountedRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [activeChapter, setActiveChapter] = useState(0);
  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const chapters = useMemo<ReelChapter[]>(() => {
    const ex = problem.examples[0];
    const items = ex?.input[0] !== undefined ? formatTaggedPyValue(ex.input[0]) : "[2, 7, 11, 15]";
    const expected = ex ? formatTaggedPyValue(ex.expected) : "expected output";
    const trap = problem.asked?.hiddenRules[0];
    const best = problem.solutions.find((s) => s.level === "best") ?? problem.solutions[0];
    const brute = problem.solutions.find((s) => s.level === "brute");
    const timeLabel = best?.complexity.time ?? problem.timeTarget ?? "O(N)";
    const spaceLabel = best?.complexity.space ?? problem.spaceTarget ?? "O(N)";

    const depthTail =
      depth === "deep"
        ? ` Contract: ${problem.asked?.inputShape ?? "input"} -> ${problem.asked?.outputShape ?? "output"} (${problem.oracleMode} oracle).`
        : depth === "beginner"
          ? " Watch one slot change at a time."
          : "";

    return [
      {
        title: "1. Input Contract",
        shortLabel: "Input Contract",
        caption: `Inspect ${items} against goal ${expected} for ${problem.patternTag}.${depthTail}`,
      },
      {
        title: "2. Edge & Trap Guard",
        shortLabel: "Edge & Trap Guard",
        caption: trap
          ? voice === "story"
            ? trap.storyExplain
            : trap.plainExplain
          : "Avoid quadratic rescans, empty-container indexing, and off-by-one boundary reads.",
      },
      {
        title: `3. Optimal ${timeLabel} Pass`,
        shortLabel: `Optimal ${timeLabel}`,
        caption:
          depth === "deep" && brute
            ? `Cuts brute ${brute.complexity.time} down to ${timeLabel} time / ${spaceLabel} space. ${best?.complexity[voice] ?? ""}`.trim()
            : best?.complexity[voice] ??
              problem.oneLiner ??
              "Trade minimal auxiliary lookup state for linear execution time.",
      },
      {
        title: "4. Return Verified Answer",
        shortLabel: "Verified Answer",
        caption: `Emit ${expected} preserving every hidden invariant within ${spaceLabel} auxiliary space.`,
      },
    ];
  }, [depth, problem, voice]);

  // Hardened unmount teardown for any active MediaRecorder, MediaStream tracks, and revoke timeouts
  useEffect(() => {
    unmountedRef.current = false;
    const timeouts = timeoutIdsRef.current;
    return () => {
      unmountedRef.current = true;
      recFinishCbRef.current = null;
      recordingRef.current = false;

      const rec = activeRecorderRef.current;
      activeRecorderRef.current = null;
      if (rec && rec.state !== "inactive") {
        try {
          rec.stop();
        } catch {
          // Ignore recorder already inactive
        }
      }
      if (activeStreamRef.current) {
        activeStreamRef.current.getTracks().forEach((tr) => {
          try {
            tr.stop();
          } catch {
            // Ignore already-ended tracks
          }
        });
        activeStreamRef.current = null;
      }
      timeouts.forEach((id) => window.clearTimeout(id));
      timeouts.clear();
    };
  }, []);

  // Update playback speed without resetting/recreating the clock or interrupting active recording
  useEffect(() => {
    if (recordingRef.current) return;
    clockRef.current?.setSpeed(speed);
  }, [speed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pal = getVizThemePalette(theme);
    const clock = new PlaybackClock({ durationSec: 10, loop: true });
    clockRef.current = clock;

    const ex = problem.examples[0];
    let items: string[] = ["2", "7", "11", "15"];
    if (ex?.input[0] !== undefined) {
      const f = ex.input[0];
      if (typeof f === "string") items = Array.from(f.slice(0, 8));
      else if (typeof f === "object" && f !== null && "__pyType" in f && "items" in f) {
        items = f.items.slice(0, 8).map((v) => formatTaggedPyValue(v));
      }
    }

    const totalChaps = Math.max(1, chapters.length);

    const drawFrame = (progress: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = Math.max(280, canvas.clientWidth || 540);
      const cssH = 264;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const chap = Math.min(totalChaps - 1, Math.floor(progress * totalChaps));
      const localT = (progress * totalChaps) % 1;
      const c = chapters[chap] ?? chapters[0]!;
      const reduced = clock.isReducedMotion();

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = pal.stageBg;
      ctx.fillRect(0, 0, cssW, cssH);

      // Subtle architectural grid rule line
      ctx.strokeStyle = pal.borderSubtle;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(14, 146);
      ctx.lineTo(cssW - 14, 146);
      ctx.stroke();

      // Dynamically sized Chapter chip
      ctx.font = "700 11px 'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace";
      const chipText = `CH ${chap + 1}/${totalChaps} · ${c.shortLabel}`;
      const chipW = Math.min(cssW - 28, Math.max(140, ctx.measureText(chipText).width + 20));
      ctx.fillStyle = pal.bgSurface;
      ctx.fillRect(14, 12, chipW, 24);
      ctx.strokeStyle = pal.accentPrimary;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(14, 12, chipW, 24);
      ctx.fillStyle = pal.accentPrimary;
      ctx.textAlign = "left";
      ctx.fillText(chipText, 24, 28);

      // Sequence tiles
      const gap = items.length > 6 ? 6 : 8;
      const bw = Math.min(52, Math.max(26, (cssW - 44 - (items.length - 1) * gap) / Math.max(1, items.length)));
      const totalW = items.length * bw + (items.length - 1) * gap;
      const sx = (cssW - totalW) / 2;
      const by = 64;
      const hitIdx = chap % Math.max(1, items.length);

      items.forEach((lbl, idx) => {
        const x = sx + idx * (bw + gap);
        const lit = idx === hitIdx || (chap === totalChaps - 1 && idx === Math.min(items.length - 1, 1));
        const lift = lit && !reduced ? -Math.sin(localT * Math.PI) * 7 : 0;

        ctx.fillStyle = lit ? pal.bgSurface : pal.bgInset;
        ctx.fillRect(x, by + lift, bw, 42);
        ctx.strokeStyle = lit ? pal.accentPrimary : pal.borderControl;
        ctx.lineWidth = lit ? 2 : 1.2;
        ctx.strokeRect(x, by + lift, bw, 42);

        ctx.fillStyle = pal.inkPrimary;
        ctx.font = "700 12px 'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace";
        ctx.textAlign = "center";
        const tileText = lbl.length > 5 ? `${lbl.slice(0, 4)}…` : lbl;
        ctx.fillText(tileText, x + bw / 2, by + 26 + lift);

        ctx.fillStyle = pal.inkMuted;
        ctx.font = "10px 'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace";
        ctx.fillText(`[${idx}]`, x + bw / 2, by + 58);
      });

      // Multi-line wrapped caption plaque (zero 88-char '...' truncation!)
      const plaqueX = 14;
      const plaqueW = cssW - 28;
      const plaqueH = 98;
      const plaqueY = cssH - plaqueH - 12;

      ctx.fillStyle = pal.bgSurface;
      ctx.fillRect(plaqueX, plaqueY, plaqueW, plaqueH);
      ctx.strokeStyle = pal.borderSubtle;
      ctx.lineWidth = 1;
      ctx.strokeRect(plaqueX, plaqueY, plaqueW, plaqueH);

      // Left accent rule bar inside plaque
      ctx.fillStyle = pal.accentPrimary;
      ctx.fillRect(plaqueX, plaqueY, 3, plaqueH);

      ctx.textAlign = "left";
      ctx.fillStyle = pal.inkPrimary;
      ctx.font = "700 12px 'Plus Jakarta Sans Variable', system-ui, sans-serif";
      ctx.fillText(c.title, plaqueX + 12, plaqueY + 20);

      ctx.fillStyle = pal.inkSecondary;
      ctx.font = "11px 'Plus Jakarta Sans Variable', system-ui, sans-serif";
      const cleanCaption = stripProseMarkers(c.caption);
      const wrapped = wrapCanvasLines(ctx, cleanCaption, plaqueW - 24, 4);
      wrapped.forEach((line, i) => {
        ctx.fillText(line, plaqueX + 12, plaqueY + 39 + i * 16);
      });

      // Progress hairline inside plaque bottom
      ctx.fillStyle = pal.bgInset;
      ctx.fillRect(plaqueX + 12, plaqueY + plaqueH - 8, plaqueW - 24, 3);
      ctx.fillStyle = pal.accentPrimary;
      ctx.fillRect(plaqueX + 12, plaqueY + plaqueH - 8, (plaqueW - 24) * progress, 3);

      ctx.restore();
    };

    drawFrame(0);
    let lastChap = -1;
    let firstEmit = true;
    const unsub = clock.subscribe((st) => {
      if (scrubberRef.current) scrubberRef.current.value = String(Math.round(st.progress * 100));
      if (progressLabelRef.current) progressLabelRef.current.textContent = `${Math.round(st.progress * 100)}%`;
      drawFrame(st.progress);
      if (firstEmit) {
        firstEmit = false;
        lastChap = Math.min(totalChaps - 1, Math.floor(st.progress * totalChaps));
        return;
      }
      const chap = Math.min(totalChaps - 1, Math.floor(st.progress * totalChaps));
      if (chap !== lastChap) {
        lastChap = chap;
        if (!unmountedRef.current) setActiveChapter(chap);
      }
      if (recFinishCbRef.current && st.progress >= 0.97) {
        const done = recFinishCbRef.current;
        recFinishCbRef.current = null;
        done();
      }
    });

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            drawFrame(clock.getState().progress);
          })
        : null;
    ro?.observe(canvas);

    return () => {
      ro?.disconnect();
      unsub();
      clock.dispose();
      clockRef.current = null;
      recFinishCbRef.current = null;
    };
  }, [chapters, problem, theme]);

  const handleExportVideo = () => {
    const canvas = canvasRef.current;
    const clock = clockRef.current;
    if (
      !canvas ||
      !clock ||
      typeof MediaRecorder === "undefined" ||
      typeof MediaRecorder.isTypeSupported !== "function" ||
      typeof canvas.captureStream !== "function"
    ) {
      setNotice("Canvas video capture is unavailable in this browser. Use the clickable chapter transcript below.");
      return;
    }

    const candidates = ["video/mp4", "video/webm;codecs=vp9", "video/webm"];
    const mimeType = candidates.find((m) => {
      try {
        return MediaRecorder.isTypeSupported(m);
      } catch {
        return false;
      }
    });
    if (!mimeType) {
      setNotice("No supported MediaRecorder codec (MP4/WebM) was found in this browser.");
      return;
    }

    setNotice(null);
    let stream: MediaStream | null = null;
    let handedToRecorder = false;

    const stopTracks = (target: MediaStream | null) => {
      if (!target) return;
      target.getTracks().forEach((tr) => {
        try {
          tr.stop();
        } catch {
          // Track may already be ended
        }
      });
    };

    try {
      stream = canvas.captureStream(30);
      activeStreamRef.current = stream;
      const rec = new MediaRecorder(stream, { mimeType });
      activeRecorderRef.current = rec;
      const chunks: BlobPart[] = [];

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      rec.onerror = () => {
        stopTracks(stream);
        if (activeStreamRef.current === stream) activeStreamRef.current = null;
        if (activeRecorderRef.current === rec) activeRecorderRef.current = null;
        recFinishCbRef.current = null;
        recordingRef.current = false;
        clock.pause();
        if (!unmountedRef.current) {
          setRecording(false);
          setPlaying(false);
          setNotice("Video recording hit an unexpected encoder error. Please retry.");
        }
      };

      rec.onstop = () => {
        stopTracks(stream);
        if (activeStreamRef.current === stream) activeStreamRef.current = null;
        if (activeRecorderRef.current === rec) activeRecorderRef.current = null;
        recordingRef.current = false;

        if (!unmountedRef.current && chunks.length > 0) {
          const ext = mimeType.includes("mp4") ? "mp4" : "webm";
          const blob = new Blob(chunks, { type: mimeType });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `${problem.id}-reel.${ext}`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          const timerId = window.setTimeout(() => {
            timeoutIdsRef.current.delete(timerId);
            URL.revokeObjectURL(url);
          }, 1500);
          timeoutIdsRef.current.add(timerId);
        }

        if (!unmountedRef.current) {
          setRecording(false);
        }
      };

      recordingRef.current = true;
      setRecording(true);
      setPlaying(true);
      clock.setProgress(0);
      clock.setSpeed(1);
      clock.setDuration(8);
      clock.play();
      rec.start();
      handedToRecorder = true;

      recFinishCbRef.current = () => {
        clock.pause();
        if (!unmountedRef.current) setPlaying(false);
        if (rec.state !== "inactive") {
          try {
            rec.stop();
          } catch {
            stopTracks(stream);
          }
        }
      };
    } catch {
      recFinishCbRef.current = null;
      recordingRef.current = false;
      activeRecorderRef.current = null;
      clock.pause();
      if (!unmountedRef.current) {
        setRecording(false);
        setPlaying(false);
        setNotice("Could not start video capture in this browser environment.");
      }
    } finally {
      if (!handedToRecorder) {
        stopTracks(stream);
        if (activeStreamRef.current === stream) activeStreamRef.current = null;
      }
    }
  };

  const handleTogglePlay = () => {
    const clk = clockRef.current;
    if (!clk) return;
    if (playing) {
      clk.pause();
      setPlaying(false);
    } else {
      clk.play();
      setPlaying(true);
    }
  };

  const handleCycleSpeed = () => {
    // Ignore speed changes cleanly while actively recording video
    if (recording || recordingRef.current) return;
    setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1));
  };

  return (
    <div
      data-engine="video_reel"
      className="space-y-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
    >
      <canvas
        ref={canvasRef}
        className="block h-[264px] w-full rounded-md border border-[var(--border-subtle)]"
        aria-label={`2D Concept Reel for ${problem.title}`}
      />

      {notice ? (
        <p role="status" aria-live="polite" className="text-xs font-medium text-[var(--accent-danger-ink)]">
          {notice}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="video-play-btn"
            aria-pressed={playing}
            disabled={recording}
            onClick={handleTogglePlay}
            className="inline-flex min-h-[28px] items-center gap-1 rounded bg-[var(--accent-primary)] px-2.5 py-1 font-semibold text-[var(--accent-primary-ink)] disabled:opacity-60"
          >
            {playing ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}
            <span>{playing ? "Pause Reel" : "Play Reel"}</span>
          </button>
          <button
            type="button"
            disabled={recording}
            onClick={handleCycleSpeed}
            aria-label={`Playback speed ${speed}x`}
            className="min-h-[28px] rounded border border-[var(--border-control)] bg-[var(--bg-inset)] px-2 py-1 font-mono-code font-semibold text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {speed}x
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={scrubberRef}
            type="range"
            min={0}
            max={100}
            defaultValue={0}
            disabled={recording}
            aria-label="Concept reel timeline scrub"
            onChange={(e) => {
              if (recordingRef.current) return;
              const p = Number(e.target.value) / 100;
              clockRef.current?.setProgress(p);
              if (progressLabelRef.current) progressLabelRef.current.textContent = `${e.target.value}%`;
            }}
            className="w-24 accent-[var(--accent-primary)] disabled:opacity-50"
          />
          <span ref={progressLabelRef} className="w-8 font-mono-code text-[10px] tabular-nums text-[var(--ink-muted)]">
            0%
          </span>
          <button
            type="button"
            disabled={recording}
            onClick={handleExportVideo}
            className="inline-flex min-h-[28px] items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-inset)] px-2 py-1 font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)] disabled:opacity-50"
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span>{recording ? "Recording..." : "Save Video"}</span>
          </button>
        </div>
      </div>

      {/* Synced clickable chapter transcript */}
      <nav aria-label="Concept reel chapter transcript" className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {chapters.map((ch, idx) => {
          const isCurrent = activeChapter === idx;
          return (
            <button
              key={ch.title}
              type="button"
              aria-current={isCurrent ? "step" : undefined}
              onClick={() => {
                if (recordingRef.current) return;
                clockRef.current?.setProgress(idx / chapters.length + 0.02);
                setActiveChapter(idx);
              }}
              className={`rounded border p-2 text-left transition-colors ${
                isCurrent
                  ? "border-[var(--accent-primary)] bg-[var(--bg-inset)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-control)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono-code text-[11px] font-semibold text-[var(--ink-primary)]">
                <span>{ch.title}</span>
                {isCurrent ? (
                  <span className="text-[10px] font-bold uppercase text-[var(--accent-primary)]">
                    Active
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                <RichCodeProse text={ch.caption} />
              </div>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
