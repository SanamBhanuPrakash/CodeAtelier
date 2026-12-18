"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { z } from "zod";
import {
  Activity,
  AlertTriangle,
  Box,
  Boxes,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Download,
  Film,
  GitCommitHorizontal,
  History,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Network,
  Pause,
  Play,
  Share2,
  SkipBack,
  SkipForward,
  Sparkles,
  StepBack,
  StepForward,
  Terminal,
  TrendingUp,
  Unlock,
} from "lucide-react";
import {
  CompiledEventsArtifactSchema,
  type ComplexityProbeResultSchema,
  type CompiledEventsArtifact,
  type TaggedPyValue,
  type WorkbenchProblem,
} from "@/lib/schemas";
import { PlaybackClock } from "@/lib/playback-clock";
import { computeAnchoredPopoverPosition, type AnchoredPopoverCoords } from "@/lib/popover-position";
import { formatTaggedPyValue } from "@/lib/py-format";
import { StepperStore, useStepperSelector, type MaterializedStep } from "@/lib/stepper-store";
import {
  deriveBackgroundPipelineModel,
  deriveMemoryFlowModel,
  extractStepSceneModel,
} from "@/lib/trace-narration";
import { getVizThemePalette } from "@/lib/viz-tokens";
import { RichCodeProse, stripProseMarkers } from "@/components/ui/RichCodeProse";
import {
  VISUAL_ENGINES,
  VISUAL_ENGINE_CATEGORIES,
  findVisualEngine,
  normalizeVisualEngineId,
  recommendEngineForPattern,
  type CanonicalVisualEngineId,
  type VisualEngineId,
} from "./EngineRegistry";
import { MemoryFlowStage } from "./MemoryFlowStage";
import { ComplexityLatticeStage } from "./ComplexityLatticeStage";
import { VerletPointerGraph } from "./VerletPointerGraph";
import { PaperCadExplainer } from "./PaperCadExplainer";
import { ParticleAlgoStage } from "./ParticleAlgoStage";
import { ProtocolNetworkStage } from "./ProtocolNetworkStage";
import { SequenceDiagramView } from "./SequenceDiagramView";
import { SequenceFlipStage } from "./SequenceFlipStage";

type ComplexityProbeResult = z.infer<typeof ComplexityProbeResultSchema>;

// Strictly lazy-load WebGL Three.js engines (`0 KB` Three.js before user opens a 3D view)
const SpatialMemoryDiorama = dynamic(
  () => import("./SpatialMemoryDiorama").then((m) => m.SpatialMemoryDiorama),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--ink-secondary)]">
        Booting 3D Stack &amp; Heap Studio...
      </div>
    ),
  }
);

const SpatialStructureSculptor = dynamic(
  () => import("./SpatialStructureSculptor").then((m) => m.SpatialStructureSculptor),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--ink-secondary)]">
        Booting 3D Structure Rig...
      </div>
    ),
  }
);

const RecursionExtrusionTower = dynamic(
  () => import("./RecursionExtrusionTower").then((m) => m.RecursionExtrusionTower),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--ink-secondary)]">
        Building 3D Call Hierarchy...
      </div>
    ),
  }
);

const InstancedSwarmStage = dynamic(
  () => import("./InstancedSwarmStage").then((m) => m.InstancedSwarmStage),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--ink-secondary)]">
        Initializing 3D Big-O Swarm...
      </div>
    ),
  }
);

export interface StageStaticWarning {
  id: string;
  line: number;
  plain: string;
  story: string;
}

export interface StageOrchestratorProps {
  store: StepperStore;
  artifact: CompiledEventsArtifact | null;
  problem: WorkbenchProblem;
  voice: "story" | "plain";
  theme: "light" | "dark";
  hoveredEntityId: string | null;
  onHoverEntity: (entityId: string | null) => void;
  onRunTrace: () => void;
  onLoadCode?: (code: string) => void;
  complexityProbe: ComplexityProbeResult | null;
  complexityBusy: boolean;
  onRunComplexityProbe: () => void;
  onShowOutputConsole?: () => void;
  theaterExpanded?: boolean;
  onToggleTheater?: () => void;
  requestedEngine?: VisualEngineId | undefined;
  onEngineChange?: ((id: VisualEngineId) => void) | undefined;
  languageHintAction?: { label: string; onSwitch: () => void } | undefined;
  children2DFlow?: React.ReactNode;
  staticWarnings?: StageStaticWarning[] | undefined;
}

const TRUNCATION_LABELS: Record<Exclude<CompiledEventsArtifact["truncatedReason"], "none">, string> = {
  step_cap: "Trace stopped cleanly at 5,000 steps (infinite-loop protection). You can still inspect every recorded step.",
  time_cap: "Execution reached the 5.0-second wall limit inside the isolated sandbox.",
  memory_cap: "Python heap allocation exceeded the 128 MB sandbox guardrail.",
  byte_cap: "Serialized trace size reached the payload guardrail.",
  stdout_cap: "Program output reached the 64 KB stdout guardrail.",
};

function renderLensIcon(id: CanonicalVisualEngineId, className = "size-3.5 shrink-0") {
  switch (id) {
    case "flow_2d_exact":
      return <Layers className={className} aria-hidden="true" />;
    case "sequence_flow":
      return <GitCommitHorizontal className={className} aria-hidden="true" />;
    case "paper_cad":
      return <Boxes className={className} aria-hidden="true" />;
    case "particle_field":
      return <Sparkles className={className} aria-hidden="true" />;
    case "spatial_3d_memory":
      return <Box className={className} aria-hidden="true" />;
    case "caliper_3d_sculptor":
      return <Activity className={className} aria-hidden="true" />;
    case "recursion_3d_tower":
      return <Share2 className={className} aria-hidden="true" />;
    case "verlet_spring_graph":
      return <Share2 className={className} aria-hidden="true" />;
    case "protocol_network":
      return <Network className={className} aria-hidden="true" />;
    case "instanced_swarm":
      return <Cpu className={className} aria-hidden="true" />;
    case "video_reel":
      return <Film className={className} aria-hidden="true" />;
    case "complexity_probe":
      return <TrendingUp className={className} aria-hidden="true" />;
  }
}

/**
 * Synthesizes a realistic 4-frame Example-1 preview trace whenever the user hasn't run code yet,
 * so Paper CAD, Force Graph, Particle Field, Call Sequence, and all 3D lenses never start empty.
 */
function buildExamplePreviewArtifact(problem: WorkbenchProblem): CompiledEventsArtifact {
  const ex = problem.examples[0];
  const fnName = problem.entryFunction ?? "solve";
  const bestSol = problem.solutions.find((s) => s.level === "best") ?? problem.solutions[0];
  const codeText = bestSol?.cleanCode ?? problem.starterCode ?? `def ${fnName}(nums):\n    return nums`;
  const arg0: TaggedPyValue =
    ex?.input[0] !== undefined
      ? ex.input[0]
      : { __pyType: "list", items: [2, 7, 11, 15] };
  const arg1: TaggedPyValue = ex && ex.input.length > 1 ? ex.input[1]! : 9;
  const expectedVal: TaggedPyValue =
    ex?.expected !== undefined ? ex.expected : { __pyType: "list", items: [0, 1] };

  const seqLen =
    typeof arg0 === "object" && arg0 !== null && "__pyType" in arg0 && "items" in arg0
      ? Math.max(1, arg0.items.length)
      : typeof arg0 === "string"
        ? Math.max(1, arg0.length)
        : 4;
  const ptrBInit = Math.max(0, seqLen - 1);
  const rawFirstKey =
    typeof arg0 === "object" && arg0 !== null && "__pyType" in arg0 && "items" in arg0 && arg0.items[0] !== undefined
      ? arg0.items[0]
      : 2;
  const firstKey: TaggedPyValue =
    typeof rawFirstKey === "object" && rawFirstKey !== null ? formatTaggedPyValue(rawFirstKey) : rawFirstKey;

  const isStringArg = typeof arg0 === "string";
  const heap0: TaggedPyValue = isStringArg ? { __pyType: "list", items: Array.from(arg0) } : arg0;
  const maxCodeLine = Math.max(1, codeText.split(/\r?\n/).length);
  const line2 = Math.min(2, maxCodeLine);
  const line3 = Math.min(3, maxCodeLine);
  const lineLast = Math.min(8, maxCodeLine);

  return CompiledEventsArtifactSchema.parse({
    schemaVersion: 4,
    cleanCode: codeText,
    heapInit: [
      ["obj#0", heap0],
      ["obj#1", { __pyType: "dict", entries: [] }],
    ],
    keyframes: [
      {
        step: 0,
        stdoutSoFar: "",
        frames: [
          {
            frameId: "preview-f0",
            name: fnName,
            line: 1,
            locals: [
              ["nums", isStringArg ? arg0 : { __pyType: "ref", id: "obj#0" }],
              ["target", arg1],
              ["seen", { __pyType: "ref", id: "obj#1" }],
              ["left", 0],
            ],
          },
        ],
        heap: [
          ["obj#0", heap0],
          ["obj#1", { __pyType: "dict", entries: [] }],
        ],
      },
    ],
    steps: [
      {
        step: 0,
        cleanLine: 1,
        event: "call",
        frameDelta: [
          {
            op: "push",
            frameId: "preview-f0",
            name: fnName,
            line: 1,
            localsSet: [
              ["nums", isStringArg ? arg0 : { __pyType: "ref", id: "obj#0" }],
              ["target", arg1],
              ["seen", { __pyType: "ref", id: "obj#1" }],
              ["left", 0],
            ],
          },
        ],
        heapDelta: [],
        exprs: [{ span: [1, 0, 1, 10], source: "input", value: arg0 }],
        stdoutDelta: "",
      },
      {
        step: 1,
        cleanLine: line2,
        event: "step_line",
        frameDelta: [
          {
            op: "update",
            frameId: "preview-f0",
            name: fnName,
            line: line2,
            localsSet: [
              ["left", 0],
              ["right", ptrBInit],
            ],
          },
        ],
        heapDelta: [],
        exprs: [{ span: [line2, 0, line2, 12], source: "target", value: arg1 }],
        stdoutDelta: "",
      },
      {
        step: 2,
        cleanLine: line3,
        event: "step_line",
        frameDelta: [
          {
            op: "update",
            frameId: "preview-f0",
            name: fnName,
            line: line3,
            localsSet: [["left", Math.min(1, ptrBInit)]],
          },
        ],
        heapDelta: [
          {
            op: "set",
            objId: "obj#1",
            value: { __pyType: "dict", entries: [[firstKey, 0]] },
          },
        ],
        exprs: [
          {
            span: [line3, 0, line3, 14],
            source: `seen[${formatTaggedPyValue(firstKey)}]`,
            value: 0,
          },
        ],
        stdoutDelta: "",
      },
      {
        step: 3,
        cleanLine: lineLast,
        event: "return",
        frameDelta: [
          {
            op: "update",
            frameId: "preview-f0",
            name: fnName,
            line: lineLast,
            localsSet: [["result", expectedVal]],
          },
        ],
        heapDelta: [],
        exprs: [{ span: [lineLast, 0, lineLast, 14], source: "return", value: expectedVal }],
        stdoutDelta: "",
      },
    ],
    stdout: "",
    truncatedReason: "none",
    autopsy: null,
    needInput: null,
  });
}

function ConceptVideoReel({
  problem,
  voice,
  theme,
}: {
  problem: WorkbenchProblem;
  voice: "story" | "plain";
  theme: "light" | "dark";
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const clockRef = useRef<PlaybackClock | null>(null);
  const scrubberRef = useRef<HTMLInputElement | null>(null);
  const progressLabelRef = useRef<HTMLSpanElement | null>(null);
  const recFinishCbRef = useRef<(() => void) | null>(null);

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [activeChapter, setActiveChapter] = useState(0);
  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const chapters = useMemo(() => {
    const ex = problem.examples[0];
    const items = ex?.input[0] !== undefined ? formatTaggedPyValue(ex.input[0]) : "[2, 7, 11, 15]";
    const expected = ex ? formatTaggedPyValue(ex.expected) : "[0, 1]";
    const trap = problem.asked?.hiddenRules[0];
    const best = problem.solutions.find((s) => s.level === "best") ?? problem.solutions[0];
    return [
      {
        title: "1. Input Contract",
        caption: `Inspect ${items} against goal ${expected} (${problem.patternTag}).`,
      },
      {
        title: "2. Edge & Trap Guard",
        caption: trap
          ? voice === "story"
            ? trap.storyExplain
            : trap.plainExplain
          : "Avoid quadratic rescans and off-by-one boundary reads.",
      },
      {
        title: `3. Optimal ${best?.complexity.time ?? "O(N)"} Pass`,
        caption: best?.complexity[voice] ?? "Trade constant auxiliary lookup state for linear time.",
      },
      {
        title: "4. Return Verified Answer",
        caption: `Emit ${expected} matching all hidden invariants in ${best?.complexity.space ?? "O(N)"} space.`,
      },
    ];
  }, [problem, voice]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pal = getVizThemePalette(theme);
    const clock = new PlaybackClock({ durationSec: 10, loop: true });
    clockRef.current = clock;
    clock.setSpeed(speed);

    const ex = problem.examples[0];
    let items: string[] = ["2", "7", "11", "15"];
    if (ex?.input[0] !== undefined) {
      const f = ex.input[0];
      if (typeof f === "string") items = Array.from(f.slice(0, 8));
      else if (typeof f === "object" && f !== null && "__pyType" in f && "items" in f) {
        items = f.items.slice(0, 8).map((v) => formatTaggedPyValue(v));
      }
    }

    const drawFrame = (progress: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = Math.max(300, canvas.clientWidth || 540);
      const cssH = 220;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const chap = Math.min(3, Math.floor(progress * 4));
      const localT = (progress * 4) % 1;
      const c = chapters[chap] ?? chapters[0]!;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = pal.stageBg;
      ctx.fillRect(0, 0, cssW, cssH);

      // Chapter chip
      ctx.fillStyle = pal.bgSurface;
      ctx.fillRect(14, 12, 210, 24);
      ctx.strokeStyle = pal.accentPrimary;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(14, 12, 210, 24);
      ctx.fillStyle = pal.accentPrimary;
      ctx.font = "700 11px 'JetBrains Mono', ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.fillText(`CH ${chap + 1}/4 · ${c.title.slice(3)}`, 22, 28);

      // Sequence tiles
      const bw = Math.min(50, (cssW - 64) / Math.max(1, items.length) - 8);
      const totalW = items.length * (bw + 8) - 8;
      const sx = (cssW - totalW) / 2;
      const by = 60;
      const hitIdx = chap % items.length;

      items.forEach((lbl, idx) => {
        const x = sx + idx * (bw + 8);
        const lit = idx === hitIdx || (chap === 3 && idx === Math.min(items.length - 1, 1));
        const lift = lit ? -Math.sin(localT * Math.PI) * 7 : 0;

        ctx.fillStyle = lit ? pal.bgSurface : pal.bgInset;
        ctx.fillRect(x, by + lift, bw, 42);
        ctx.strokeStyle = lit ? pal.accentPrimary : pal.borderControl;
        ctx.lineWidth = lit ? 2 : 1.2;
        ctx.strokeRect(x, by + lift, bw, 42);

        ctx.fillStyle = pal.inkPrimary;
        ctx.font = "700 12px 'JetBrains Mono', ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText(lbl.slice(0, 6), x + bw / 2, by + 26 + lift);

        ctx.fillStyle = pal.inkMuted;
        ctx.font = "10px 'JetBrains Mono', ui-monospace, monospace";
        ctx.fillText(`[${idx}]`, x + bw / 2, by + 56);
      });

      // Bottom caption plaque
      ctx.fillStyle = pal.bgSurface;
      ctx.fillRect(14, cssH - 64, cssW - 28, 50);
      ctx.strokeStyle = pal.borderSubtle;
      ctx.lineWidth = 1;
      ctx.strokeRect(14, cssH - 64, cssW - 28, 50);

      ctx.textAlign = "left";
      ctx.fillStyle = pal.inkPrimary;
      ctx.font = "700 12px sans-serif";
      ctx.fillText(c.title, 24, cssH - 44);
      ctx.fillStyle = pal.inkSecondary;
      ctx.font = "11px sans-serif";
      const snippet = stripProseMarkers(c.caption).slice(0, 88);
      ctx.fillText(snippet + (c.caption.length > 88 ? "..." : ""), 24, cssH - 25);

      ctx.restore();
    };

    drawFrame(0);
    let lastChap = -1;
    const unsub = clock.subscribe((st) => {
      if (scrubberRef.current) scrubberRef.current.value = String(Math.round(st.progress * 100));
      if (progressLabelRef.current) progressLabelRef.current.textContent = `${Math.round(st.progress * 100)}%`;
      const chap = Math.min(3, Math.floor(st.progress * 4));
      if (chap !== lastChap) {
        lastChap = chap;
        setActiveChapter(chap);
      }
      drawFrame(st.progress);
      if (recFinishCbRef.current && st.progress >= 0.97) {
        const done = recFinishCbRef.current;
        recFinishCbRef.current = null;
        done();
      }
    });

    return () => {
      unsub();
      clock.dispose();
      clockRef.current = null;
      recFinishCbRef.current = null;
    };
  }, [chapters, problem, speed, theme]);

  const handleExportVideo = () => {
    const canvas = canvasRef.current;
    const clock = clockRef.current;
    if (!canvas || !clock || typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
      setNotice("Canvas video capture is unavailable in this browser.");
      return;
    }
    const candidates = ["video/webm;codecs=vp9", "video/webm", "video/mp4"];
    const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m));
    if (!mimeType) {
      setNotice("No supported MediaRecorder video codec found.");
      return;
    }
    setNotice(null);
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType });
    const chunks: BlobPart[] = [];
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    rec.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      const ext = mimeType.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${problem.id}-reel.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setRecording(false);
    };
    setRecording(true);
    setPlaying(true);
    clock.setProgress(0);
    clock.setDuration(8);
    clock.play();
    rec.start();
    recFinishCbRef.current = () => {
      if (rec.state !== "inactive") rec.stop();
    };
  };

  return (
    <div
      data-engine="video_reel"
      className="space-y-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
    >
      <canvas
        ref={canvasRef}
        className="block h-[220px] w-full rounded-md border border-[var(--border-subtle)]"
        aria-label={`2D Concept Reel for ${problem.title}`}
      />
      {notice ? <p className="text-xs text-[var(--accent-danger-ink)]">{notice}</p> : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="video-play-btn"
            onClick={() => {
              const clk = clockRef.current;
              if (!clk) return;
              if (playing) {
                clk.pause();
                setPlaying(false);
              } else {
                clk.play();
                setPlaying(true);
              }
            }}
            className="inline-flex min-h-[28px] items-center gap-1 rounded bg-[var(--accent-primary)] px-2.5 py-1 font-semibold text-[var(--accent-primary-ink)]"
          >
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            <span>{playing ? "Pause Reel" : "Play Reel"}</span>
          </button>
          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
            className="min-h-[28px] rounded border border-[var(--border-control)] bg-[var(--bg-inset)] px-2 py-1 font-mono font-semibold text-[var(--ink-primary)]"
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
            aria-label="Concept reel timeline scrub"
            onChange={(e) => {
              const p = Number(e.target.value) / 100;
              clockRef.current?.setProgress(p);
              if (progressLabelRef.current) progressLabelRef.current.textContent = `${e.target.value}%`;
            }}
            className="w-24 accent-[var(--accent-primary)]"
          />
          <span ref={progressLabelRef} className="w-8 font-mono text-[10px] tabular-nums text-[var(--ink-muted)]">
            0%
          </span>
          <button
            type="button"
            disabled={recording}
            onClick={handleExportVideo}
            className="inline-flex min-h-[28px] items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-inset)] px-2 py-1 font-semibold text-[var(--ink-primary)] disabled:opacity-50"
          >
            <Download className="size-3.5" />
            <span>{recording ? "Recording..." : "Save Video"}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {chapters.map((ch, idx) => (
          <button
            key={ch.title}
            type="button"
            onClick={() => {
              clockRef.current?.setProgress(idx / 4 + 0.02);
              setActiveChapter(idx);
            }}
            className={`rounded border p-2 text-left transition-colors ${
              activeChapter === idx
                ? "border-[var(--accent-primary)] bg-[var(--bg-inset)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-control)]"
            }`}
          >
            <div className="font-mono text-[11px] font-semibold text-[var(--ink-primary)]">{ch.title}</div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
              <RichCodeProse text={ch.caption} />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Unified Stage Orchestrator (`<= 76px` Dual-Strip Header + Viewport-Clamped 12-Lens Popover + Error AST Autopsy).
 * Preserves full backwards compatibility with `StageOrchestratorProps` and lazy-loads Three.js strictly on demand.
 */
export function StageOrchestrator({
  store,
  artifact,
  problem,
  voice,
  theme,
  hoveredEntityId,
  onHoverEntity,
  onRunTrace,
  onLoadCode,
  complexityProbe,
  complexityBusy,
  onRunComplexityProbe,
  theaterExpanded = false,
  onToggleTheater,
  requestedEngine,
  onEngineChange,
  languageHintAction,
  children2DFlow,
  staticWarnings = [],
}: StageOrchestratorProps) {
  const default3d = useMemo(
    () => recommendEngineForPattern(problem.patternTag),
    [problem.patternTag]
  );

  const [activeEngineState, setActiveEngineState] = useState<CanonicalVisualEngineId>("flow_2d_exact");
  const activeEngine = normalizeVisualEngineId(requestedEngine ?? activeEngineState);
  const setActiveEngine = (next: VisualEngineId) => {
    const canonical = normalizeVisualEngineId(next);
    setActiveEngineState(canonical);
    onEngineChange?.(canonical);
  };

  const [menuOpen, setMenuOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<AnchoredPopoverCoords | null>(null);
  const [showConsole, setShowConsole] = useState(false);
  const [autopsyUnlocked, setAutopsyUnlocked] = useState(false);
  const [viewingLastGood, setViewingLastGood] = useState(false);
  const [sequenceSubTab, setSequenceSubTab] = useState<"swimlane" | "memory">(
    requestedEngine === "memory_wires" ? "memory" : "swimlane"
  );
  const [isStepping, setIsStepping] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [previewStepIdx, setPreviewStepIdx] = useState(0);

  const lensTriggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const menuItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [lastValidTrace, setLastValidTrace] = useState<{
    artifact: CompiledEventsArtifact;
    stepIndex: number;
  } | null>(null);
  const [lastGoodStepIdx, setLastGoodStepIdx] = useState(0);

  const snapshot = useStepperSelector<MaterializedStep | null>(
    store,
    (s) => s,
    (a, b) => a?.step === b?.step && a?.cleanLine === b?.cleanLine
  );

  // Cache last passing trace cleanly in state so Error AST Autopsy can offer "Step Last Good Frame"
  useEffect(() => {
    if (artifact && !artifact.autopsy && artifact.steps.length > 0) {
      const targetStep = Math.min(artifact.steps.length - 1, Math.max(0, snapshot?.step ?? 0));
      const id = window.setTimeout(() => {
        setLastValidTrace({ artifact, stepIndex: targetStep });
      }, 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [artifact, snapshot?.step]);

  // Re-engage Error-Lock automatically whenever a new syntax/runtime error artifact lands
  useEffect(() => {
    if (artifact?.autopsy) {
      const id = window.setTimeout(() => {
        setAutopsyUnlocked(false);
        setViewingLastGood(false);
      }, 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [artifact]);

  // Respect legacy `"memory_wires"` selection cleanly by opening Stack & Heap Wires tab inside `sequence_flow`
  useEffect(() => {
    if (requestedEngine === "memory_wires") {
      const id = window.setTimeout(() => setSequenceSubTab("memory"), 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [requestedEngine]);

  const hasRealTrace = Boolean(artifact && artifact.steps.length > 0 && !artifact.autopsy);

  // Build deterministic 4-frame Example-1 preview store before user runs code
  const previewModel = useMemo(() => {
    const previewArtifact = buildExamplePreviewArtifact(problem);
    const previewStore = new StepperStore();
    previewStore.loadArtifact(previewArtifact);
    return { previewArtifact, previewStore };
  }, [problem]);

  // Build optional cached last-good store when user clicks "Step Last Good Frame"
  const lastGoodModel = useMemo(() => {
    if (!viewingLastGood || !lastValidTrace) return null;
    const tmpStore = new StepperStore();
    tmpStore.loadArtifact(lastValidTrace.artifact);
    return { artifact: lastValidTrace.artifact, store: tmpStore };
  }, [lastValidTrace, viewingLastGood]);

  const effectiveArtifact = lastGoodModel?.artifact ?? (hasRealTrace ? artifact : previewModel.previewArtifact);
  const totalSteps = lastGoodModel
    ? lastGoodModel.artifact.steps.length
    : hasRealTrace
      ? (artifact?.steps.length ?? 0)
      : previewModel.previewArtifact.steps.length;
  const curStepIndex = lastGoodModel
    ? Math.min(lastGoodStepIdx, Math.max(0, totalSteps - 1))
    : hasRealTrace
      ? (snapshot?.step ?? 0)
      : Math.min(previewStepIdx, Math.max(0, totalSteps - 1));

  const effectiveSnapshot = useMemo(() => {
    if (lastGoodModel) return lastGoodModel.store.getStepSnapshot(curStepIndex);
    if (hasRealTrace && snapshot) return snapshot;
    return previewModel.previewStore.getStepSnapshot(curStepIndex);
  }, [curStepIndex, hasRealTrace, lastGoodModel, previewModel, snapshot]);

  const effectivePrevSnapshot = useMemo(() => {
    if (lastGoodModel) {
      return curStepIndex > 0 ? lastGoodModel.store.getStepSnapshot(curStepIndex - 1) : null;
    }
    if (hasRealTrace && artifact && curStepIndex > 0) return store.getStepSnapshot(curStepIndex - 1);
    if (!hasRealTrace && curStepIndex > 0) return previewModel.previewStore.getStepSnapshot(curStepIndex - 1);
    return null;
  }, [artifact, curStepIndex, hasRealTrace, lastGoodModel, previewModel, store]);

  const seekAnyStep = (idx: number) => {
    const clamped = Math.max(0, Math.min(totalSteps - 1, idx));
    if (lastGoodModel) {
      setLastGoodStepIdx(clamped);
    } else if (hasRealTrace) {
      store.seek(clamped);
    } else {
      setPreviewStepIdx(clamped);
    }
  };

  // Auto-advance clock when user presses Play in Transport strip
  useEffect(() => {
    if (!isStepping || totalSteps <= 1) return;
    if (curStepIndex >= totalSteps - 1) {
      const id = window.setTimeout(() => setIsStepping(false), 0);
      return () => window.clearTimeout(id);
    }
    const timer = window.setTimeout(() => {
      if (lastGoodModel) setLastGoodStepIdx((p) => Math.min(totalSteps - 1, p + 1));
      else if (hasRealTrace) store.seek(curStepIndex + 1);
      else setPreviewStepIdx((p) => Math.min(totalSteps - 1, p + 1));
    }, Math.round(520 / speed));
    return () => window.clearTimeout(timer);
  }, [isStepping, curStepIndex, totalSteps, speed, store, hasRealTrace, lastGoodModel]);

  // Viewport-clamped popover measurement + outside click + Escape focus restore
  useEffect(() => {
    if (!menuOpen) return;
    const reposition = () => {
      const btn = lensTriggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      setPopoverCoords(computeAnchoredPopoverPosition(rect, 356, 460, 12));
    };
    reposition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);

    const onOutsidePointer = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (
        popoverRef.current?.contains(target) ||
        lensTriggerRef.current?.contains(target)
      ) {
        return;
      }
      setMenuOpen(false);
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        setMenuOpen(false);
        lensTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onOutsidePointer);
    window.addEventListener("keydown", onKeyDown);

    const focusId = window.setTimeout(() => {
      menuItemRefs.current[0]?.focus();
    }, 10);

    return () => {
      window.clearTimeout(focusId);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      document.removeEventListener("pointerdown", onOutsidePointer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const memFlow = useMemo(
    () =>
      effectiveArtifact && effectiveSnapshot
        ? deriveMemoryFlowModel(effectivePrevSnapshot, effectiveSnapshot, effectiveArtifact, voice)
        : null,
    [effectiveArtifact, effectivePrevSnapshot, effectiveSnapshot, voice]
  );

  const sceneModel = useMemo(
    () =>
      effectiveArtifact && effectiveSnapshot
        ? extractStepSceneModel(effectiveArtifact, effectiveSnapshot, voice)
        : null,
    [effectiveArtifact, effectiveSnapshot, voice]
  );

  const pipelineModel = useMemo(
    () =>
      effectiveArtifact && effectiveSnapshot
        ? deriveBackgroundPipelineModel(effectiveSnapshot, effectiveArtifact, voice)
        : null,
    [effectiveArtifact, effectiveSnapshot, voice]
  );

  const autopsy = artifact?.autopsy ?? null;
  const errorLocked = Boolean(autopsy && !autopsyUnlocked && !viewingLastGood);
  const activeSpec = findVisualEngine(activeEngine);
  const is2DCategory = activeSpec.category === "trace_visuals";
  const is3DCategory = activeSpec.category === "spatial_3d";

  const hasPriorGoodTrace = Boolean(lastValidTrace);

  const handlePopoverKeyDown = (e: React.KeyboardEvent, idx: number, totalItems: number) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      menuItemRefs.current[(idx + 1) % totalItems]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      menuItemRefs.current[(idx - 1 + totalItems) % totalItems]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      menuItemRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      menuItemRefs.current[totalItems - 1]?.focus();
    }
  };

  return (
    <div className="flex h-full flex-col gap-2 overflow-hidden">
      {/* Compact <=76px Dual-Strip Stage Control Header */}
      <div className="shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {/* Strip 1 (36px): Unified Execution Transport */}
        <div className="flex h-9 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-2.5">
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              disabled={curStepIndex <= 0 || totalSteps === 0}
              onClick={() => {
                setIsStepping(false);
                seekAnyStep(0);
              }}
              title="First Step"
              aria-label="First Step"
              className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)] disabled:opacity-35"
            >
              <SkipBack className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={curStepIndex <= 0 || totalSteps === 0}
              onClick={() => {
                setIsStepping(false);
                seekAnyStep(curStepIndex - 1);
              }}
              title="Step Back"
              aria-label="Step Back"
              className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)] disabled:opacity-35"
            >
              <StepBack className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={totalSteps <= 1}
              onClick={() => setIsStepping((p) => !p)}
              title={isStepping ? "Pause Trace Playback" : "Auto-Play Trace Steps"}
              aria-label={isStepping ? "Pause Trace Playback" : "Auto-Play Trace Steps"}
              className="rounded p-1 text-[var(--accent-primary)] hover:bg-[var(--bg-inset)] disabled:opacity-35"
            >
              {isStepping ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            </button>
            <button
              type="button"
              disabled={totalSteps === 0 || curStepIndex >= totalSteps - 1}
              onClick={() => {
                setIsStepping(false);
                seekAnyStep(curStepIndex + 1);
              }}
              title="Step Forward"
              aria-label="Step Forward"
              className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)] disabled:opacity-35"
            >
              <StepForward className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={totalSteps === 0 || curStepIndex >= totalSteps - 1}
              onClick={() => {
                setIsStepping(false);
                seekAnyStep(totalSteps - 1);
              }}
              title="Last Step"
              aria-label="Last Step"
              className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)] disabled:opacity-35"
            >
              <SkipForward className="size-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1))}
              title="Playback Speed"
              aria-label={`Playback speed ${speed}x`}
              className="ml-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--border-control)] hover:text-[var(--ink-primary)]"
            >
              {speed}x
            </button>

            <input
              type="range"
              aria-label="Trace step scrubber"
              min={0}
              max={Math.max(0, totalSteps - 1)}
              value={curStepIndex}
              disabled={totalSteps <= 1}
              onChange={(e) => {
                setIsStepping(false);
                seekAnyStep(Number(e.target.value));
              }}
              className="ml-1 hidden w-24 accent-[var(--accent-primary)] sm:block"
            />
          </div>

          <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
            {effectiveSnapshot ? (
              <span className="hidden text-[var(--ink-muted)] md:inline">
                L{effectiveSnapshot.cleanLine}
              </span>
            ) : null}
            <span
              data-testid="step-counter"
              className="rounded bg-[var(--bg-inset)] px-2 py-0.5 font-semibold text-[var(--ink-primary)]"
            >
              {hasRealTrace
                ? `Step ${curStepIndex + 1}/${totalSteps}`
                : `Preview ${curStepIndex + 1}/${totalSteps}`}
            </span>
          </div>
        </div>

        {/* Strip 2 (40px): Segmented Lens Bar [Visual 2D] [3D Space] + [All 12 Lenses ▾] + [Cinema] */}
        <div className="flex h-10 items-center justify-between gap-2 bg-[var(--bg-inset)] px-2.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Stage view mode">
              <button
                type="button"
                role="tab"
                aria-selected={!errorLocked && !showConsole && is2DCategory}
                onClick={() => {
                  setAutopsyUnlocked(true);
                  setShowConsole(false);
                  setActiveEngine(is2DCategory ? activeEngine : "flow_2d_exact");
                }}
                className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  !errorLocked && !showConsole && is2DCategory
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                    : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--border-control)]"
                }`}
              >
                <Layers className="size-3.5" aria-hidden="true" />
                <span>Visual 2D</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={!errorLocked && !showConsole && is3DCategory}
                onClick={() => {
                  setAutopsyUnlocked(true);
                  setShowConsole(false);
                  setActiveEngine(is3DCategory ? activeEngine : default3d);
                }}
                className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  !errorLocked && !showConsole && is3DCategory
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                    : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--border-control)]"
                }`}
              >
                <Box className="size-3.5" aria-hidden="true" />
                <span>3D Space</span>
              </button>
            </div>

            <button
              ref={lensTriggerRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              title="All 12 Visual Lenses"
              onClick={() => setMenuOpen((o) => !o)}
              className="inline-flex min-h-[28px] max-w-[200px] items-center gap-1.5 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
            >
              <Cpu className="size-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
              <span className="truncate">
                {showConsole ? "Console" : activeSpec.shortLabel}
              </span>
              <span className="sr-only"> (All 12 Lenses)</span>
              <span className="hidden rounded bg-[var(--bg-inset)] px-1 font-mono text-[10px] text-[var(--ink-muted)] sm:inline" aria-hidden="true">
                12
              </span>
              <ChevronDown className="size-3 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onToggleTheater ? (
              <button
                type="button"
                onClick={onToggleTheater}
                title={theaterExpanded ? "Restore windows (Esc)" : "Cinema mode"}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-control)] hover:text-[var(--ink-primary)]"
              >
                {theaterExpanded ? <Minimize2 className="size-3.5" aria-hidden="true" /> : <Maximize2 className="size-3.5" aria-hidden="true" />}
                <span className="hidden md:inline">{theaterExpanded ? "Restore" : "Cinema"}</span>
                <span className="sr-only">
                  {" "}
                  {theaterExpanded ? "Restore Visual Stage" : "Maximize Visual Stage"}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Viewport-Clamped 3-Category "All 12 Lenses" Popover */}
      {menuOpen && popoverCoords ? (
        <div
          ref={popoverRef}
          role="menu"
          aria-label="All 12 Visual Lenses"
          style={{
            position: "fixed",
            top: popoverCoords.top,
            left: popoverCoords.left,
            maxHeight: popoverCoords.maxHeight,
            width: Math.min(356, typeof window !== "undefined" ? window.innerWidth - 24 : 356),
          }}
          className="z-50 flex flex-col overflow-hidden rounded-lg border border-[var(--border-control)] bg-[var(--bg-elevated)] shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2">
            <span className="text-xs font-semibold text-[var(--ink-primary)]">All 12 Visual Lenses</span>
            <span className="font-mono text-[10px] text-[var(--ink-muted)]">4 + 3 + 5</span>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-2">
            {VISUAL_ENGINE_CATEGORIES.map((cat) => {
              const items = VISUAL_ENGINES.filter((e) => e.category === cat.id);
              return (
                <div key={cat.id} className="space-y-1">
                  <div className="flex items-center justify-between px-2 pt-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    <span>{cat.label}</span>
                    <span>{cat.count}</span>
                  </div>
                  {items.map((eng) => {
                    const itemIdx = VISUAL_ENGINES.findIndex((e) => e.id === eng.id);
                    const selected = !showConsole && activeEngine === eng.id;
                    return (
                      <button
                        key={eng.id}
                        ref={(el) => {
                          menuItemRefs.current[itemIdx] = el;
                        }}
                        type="button"
                        role="menuitem"
                        onKeyDown={(e) => handlePopoverKeyDown(e, itemIdx, VISUAL_ENGINES.length + 1)}
                        onClick={() => {
                          setAutopsyUnlocked(true);
                          setViewingLastGood(false);
                          setShowConsole(false);
                          setActiveEngine(eng.id);
                          setMenuOpen(false);
                        }}
                        className={`flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] ${
                          selected
                            ? "bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]"
                            : "text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
                        }`}
                      >
                        <span className="mt-0.5 text-[var(--accent-primary)]">{renderLensIcon(eng.id)}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold">{eng.title}</span>
                            <span className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1 font-mono text-[9px] font-semibold text-[var(--ink-muted)]">
                              {eng.badge}
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-[var(--ink-secondary)]">
                            {eng.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })}

            <div className="border-t border-[var(--border-subtle)] pt-1.5">
              <button
                ref={(el) => {
                  menuItemRefs.current[VISUAL_ENGINES.length] = el;
                }}
                type="button"
                role="menuitem"
                onKeyDown={(e) => handlePopoverKeyDown(e, VISUAL_ENGINES.length, VISUAL_ENGINES.length + 1)}
                onClick={() => {
                  setAutopsyUnlocked(true);
                  setShowConsole(true);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]"
              >
                <Terminal className="size-3.5" aria-hidden="true" />
                <span>Stdout &amp; Execution Stream Console</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Polite screen-reader step & fault announcer */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {autopsy
          ? `${autopsy.exceptionType} on line ${autopsy.line}: ${stripProseMarkers(
              voice === "story" ? autopsy.titleStory : autopsy.titlePlain
            )}`
          : effectiveSnapshot
            ? `Step ${curStepIndex + 1} of ${totalSteps}, line ${effectiveSnapshot.cleanLine}, ${effectiveSnapshot.event}`
            : "Stage ready"}
      </div>

      {/* Main Stage Body */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
        {/* Global Truncation & Static Pitfall Banners */}
        {artifact && artifact.truncatedReason !== "none" ? (
          <div className="rounded-md border border-[var(--accent-compare)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink-primary)]">
            <strong className="text-[var(--accent-compare-ink)]">Safety Cap Reached:</strong>{" "}
            {TRUNCATION_LABELS[artifact.truncatedReason]}
          </div>
        ) : null}

        {staticWarnings.length > 0 && !errorLocked ? (
          <div className="rounded-md border border-[var(--accent-compare)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink-primary)]">
            <strong className="text-[var(--accent-compare-ink)]">
              Line {staticWarnings[0]!.line} static warning:
            </strong>{" "}
            <RichCodeProse
              text={voice === "story" ? staticWarnings[0]!.story : staticWarnings[0]!.plain}
            />
          </div>
        ) : null}

        {viewingLastGood && autopsy ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--accent-compare)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs">
            <span className="text-[var(--ink-primary)]">
              Inspecting last good frame before <strong className="text-[var(--accent-danger-ink)]">{autopsy.exceptionType}</strong> (Line {autopsy.line}).
            </span>
            <button
              type="button"
              onClick={() => {
                setViewingLastGood(false);
                setAutopsyUnlocked(false);
              }}
              className="rounded bg-[var(--accent-danger-ink)] px-2.5 py-0.5 text-[11px] font-semibold text-white"
            >
              Return to Autopsy
            </button>
          </div>
        ) : null}

        {errorLocked && autopsy ? (
          <div
            className="space-y-3 rounded-lg border border-[var(--accent-danger)] bg-[var(--bg-surface)] p-4"
            data-testid="error-lock-autopsy"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--accent-danger)]" aria-hidden="true" />
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold text-[var(--accent-danger-ink)]">
                    <span className="inline-flex items-center gap-1 rounded border border-[var(--accent-danger)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[10px]">
                      <Lock className="size-2.5" aria-hidden="true" /> Error AST Autopsy
                    </span>
                    <span>
                      {autopsy.exceptionType} &bull; Line {autopsy.line} &bull; {autopsy.ruleId}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-[var(--ink-primary)]">
                    <RichCodeProse text={voice === "story" ? autopsy.titleStory : autopsy.titlePlain} />
                  </h3>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasPriorGoodTrace ? (
                  <button
                    type="button"
                    data-testid="step-last-good-btn"
                    onClick={() => {
                      setLastGoodStepIdx(lastValidTrace?.stepIndex ?? 0);
                      setViewingLastGood(true);
                    }}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-inset)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                  >
                    <History className="size-3" aria-hidden="true" />
                    <span>Step Last Good Frame</span>
                  </button>
                ) : null}
                {languageHintAction ? (
                  <button
                    type="button"
                    data-testid="switch-detected-lang-btn"
                    onClick={languageHintAction.onSwitch}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary-ink)]"
                  >
                    <Play className="size-3" aria-hidden="true" />
                    <span>{languageHintAction.label}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setAutopsyUnlocked(true)}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  <Unlock className="size-3" aria-hidden="true" />
                  <span>Unlock 12 Lenses</span>
                </button>
              </div>
            </div>

            {/* Flat 2-Column Porcelain/Obsidian Diff Grid */}
            <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
              <div className="space-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Fault Diagnosis
                </div>
                <p className="leading-relaxed text-[var(--ink-primary)]">
                  <RichCodeProse text={voice === "story" ? autopsy.whatStory : autopsy.whatPlain} />
                </p>
                {autopsy.whyWrongPlain || autopsy.whyWrongStory ? (
                  <div className="border-t border-[var(--border-subtle)] pt-2">
                    <div className="font-mono text-[10px] font-semibold uppercase text-[var(--accent-danger-ink)]">
                      Why This Fails
                    </div>
                    <p className="mt-1 leading-relaxed text-[var(--ink-secondary)]">
                      <RichCodeProse
                        text={
                          voice === "story"
                            ? autopsy.whyWrongStory ?? autopsy.whyWrongPlain ?? ""
                            : autopsy.whyWrongPlain ?? autopsy.whyWrongStory ?? ""
                        }
                      />
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="space-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-success)]">
                  Correct Pattern
                </div>
                <p className="leading-relaxed text-[var(--ink-primary)]">
                  <RichCodeProse text={voice === "story" ? autopsy.fixStory : autopsy.fixPlain} />
                </p>
                {autopsy.badExample || autopsy.goodExample ? (
                  <div className="grid grid-cols-1 gap-2 pt-1 font-mono text-[11px] sm:grid-cols-2">
                    {autopsy.badExample ? (
                      <div className="rounded border border-[var(--accent-danger)] bg-[var(--bg-surface)] p-2">
                        <div className="mb-1 text-[10px] font-semibold text-[var(--accent-danger-ink)]">
                          ✕ Pitfall
                        </div>
                        <pre className="overflow-x-auto whitespace-pre-wrap text-[var(--ink-primary)]">
                          {autopsy.badExample}
                        </pre>
                      </div>
                    ) : null}
                    {autopsy.goodExample ? (
                      <div className="rounded border border-[var(--accent-success)] bg-[var(--bg-surface)] p-2">
                        <div className="mb-1 text-[10px] font-semibold text-[var(--accent-success)]">
                          ✓ Fix Pattern
                        </div>
                        <pre className="overflow-x-auto whitespace-pre-wrap text-[var(--ink-primary)]">
                          {autopsy.goodExample}
                        </pre>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>

            {autopsy.alternatives && autopsy.alternatives.length > 0 ? (
              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Runnable Fixes
                </div>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {autopsy.alternatives.map((alt) => (
                    <div
                      key={alt.label}
                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink-primary)]">
                          <CheckCircle2 className="size-3.5 text-[var(--accent-success)]" aria-hidden="true" />
                          <span>{alt.label}</span>
                        </span>
                        {onLoadCode ? (
                          <button
                            type="button"
                            onClick={() => onLoadCode(alt.code)}
                            className="inline-flex min-h-[26px] items-center gap-1 rounded bg-[var(--accent-success-cta)] px-2.5 py-0.5 text-[11px] font-semibold text-white"
                          >
                            <Play className="size-2.5" aria-hidden="true" />
                            <span>Load &amp; Animate Right Way</span>
                          </button>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                        <RichCodeProse text={alt.explanation} />
                      </p>
                      <pre className="mt-1.5 overflow-x-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 font-mono text-[11px] text-[var(--ink-primary)]">
                        {alt.code}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <details className="border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--ink-secondary)]">
              <summary className="cursor-pointer font-mono font-medium hover:text-[var(--ink-primary)]">
                Raw Python traceback &amp; locals
              </summary>
              <pre className="mt-1.5 overflow-x-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2 font-mono text-[11px] text-[var(--ink-primary)] whitespace-pre-wrap">
                {autopsy.rawMessage}
              </pre>
              {autopsy.localsAtError.length > 0 ? (
                <ul className="mt-1.5 space-y-0.5 font-mono text-[11px]">
                  {autopsy.localsAtError.map(([k, v]) => (
                    <li key={k}>
                      {k} = {formatTaggedPyValue(v)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </details>
          </div>
        ) : showConsole ? (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 font-mono text-xs">
            <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
              <span>STDOUT STREAM ({artifact?.steps.length ?? 0} total steps traced)</span>
              <button
                type="button"
                onClick={() => setShowConsole(false)}
                className="underline hover:text-[var(--ink-primary)]"
              >
                Back to Lens
              </button>
            </div>
            <pre className="min-h-[180px] whitespace-pre-wrap rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-[var(--ink-primary)]">
              {snapshot?.stdoutSoFar || artifact?.stdout || "(No print output produced yet at current step.)"}
            </pre>
          </div>
        ) : activeEngine === "spatial_3d_memory" ? (
          <SpatialMemoryDiorama
            memFlow={memFlow}
            problem={problem}
            theme={theme}
            onFallbackTo2D={() => setActiveEngine("paper_cad")}
          />
        ) : activeEngine === "caliper_3d_sculptor" ? (
          <SpatialStructureSculptor
            sceneModel={sceneModel}
            problem={problem}
            theme={theme}
          />
        ) : activeEngine === "recursion_3d_tower" ? (
          <RecursionExtrusionTower
            memFlow={memFlow}
            currentStepIndex={curStepIndex}
            artifact={effectiveArtifact}
            problem={problem}
            theme={theme}
          />
        ) : activeEngine === "paper_cad" ? (
          <PaperCadExplainer
            problem={problem}
            pipeline={pipelineModel}
            memFlow={memFlow}
            sceneModel={sceneModel}
            artifact={effectiveArtifact}
            currentStepIndex={curStepIndex}
            totalSteps={totalSteps}
            voice={voice}
            theme={theme}
          />
        ) : activeEngine === "particle_field" ? (
          <ParticleAlgoStage
            problem={problem}
            sceneModel={sceneModel}
            memFlow={memFlow}
            activeBeatIdx={curStepIndex}
            theme={theme}
            paused={false}
            voice={voice}
          />
        ) : activeEngine === "sequence_flow" ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs">
              <div className="inline-flex rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5">
                <button
                  type="button"
                  onClick={() => setSequenceSubTab("swimlane")}
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    sequenceSubTab === "swimlane"
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                      : "text-[var(--ink-secondary)]"
                  }`}
                >
                  Call Swimlanes
                </button>
                <button
                  type="button"
                  onClick={() => setSequenceSubTab("memory")}
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    sequenceSubTab === "memory"
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                      : "text-[var(--ink-secondary)]"
                  }`}
                >
                  Stack &amp; Heap Wires
                </button>
              </div>
              {!hasRealTrace ? (
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  Previewing Example 1
                </span>
              ) : null}
            </div>
            {sequenceSubTab === "swimlane" ? (
              <SequenceDiagramView
                artifact={effectiveArtifact}
                currentStepIndex={curStepIndex}
                onSeekStep={seekAnyStep}
              />
            ) : (
              <MemoryFlowStage
                artifact={effectiveArtifact}
                snapshot={effectiveSnapshot}
                prevSnapshot={effectivePrevSnapshot}
                problem={problem}
                voice={voice}
                theme={theme}
                hoveredEntityId={hoveredEntityId}
                onHoverEntity={onHoverEntity}
                onRunTrace={onRunTrace}
              />
            )}
          </div>
        ) : activeEngine === "verlet_spring_graph" ? (
          <VerletPointerGraph memFlow={memFlow} problem={problem} theme={theme} />
        ) : activeEngine === "protocol_network" ? (
          <ProtocolNetworkStage
            artifact={effectiveArtifact}
            snapshot={effectiveSnapshot}
            prevSnapshot={effectivePrevSnapshot}
            problem={problem}
            activeBeatIdx={curStepIndex}
            currentStepIndex={curStepIndex}
            onSeekStep={seekAnyStep}
            voice={voice}
          />
        ) : activeEngine === "instanced_swarm" ? (
          <InstancedSwarmStage
            memFlow={memFlow}
            currentStepIndex={curStepIndex}
            problem={problem}
            theme={theme}
          />
        ) : activeEngine === "video_reel" ? (
          <ConceptVideoReel problem={problem} voice={voice} theme={theme} />
        ) : activeEngine === "complexity_probe" ? (
          <ComplexityLatticeStage
            problem={problem}
            voice={voice}
            measuredProbe={complexityProbe}
            probeBusy={complexityBusy}
            onRunComplexityProbe={onRunComplexityProbe}
          />
        ) : (
          children2DFlow ?? (
            <SequenceFlipStage
              sceneModel={sceneModel}
              problemTitle={problem.title}
              onRunTrace={onRunTrace}
              onHoverEntity={onHoverEntity}
            />
          )
        )}
      </div>
    </div>
  );
}
