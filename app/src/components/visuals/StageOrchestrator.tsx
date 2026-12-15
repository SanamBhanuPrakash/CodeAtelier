"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { z } from "zod";
import {
  AlertTriangle,
  Box,
  ChevronDown,
  Cpu,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
  Terminal,
  Unlock,
} from "lucide-react";
import type {
  ComplexityProbeResultSchema,
  CompiledEventsArtifact,
  WorkbenchProblem,
} from "@/lib/schemas";
import { useStepperSelector, type MaterializedStep, type StepperStore } from "@/lib/stepper-store";
import {
  deriveBackgroundPipelineModel,
  deriveMemoryFlowModel,
  extractStepSceneModel,
} from "@/lib/trace-narration";
import {
  VISUAL_ENGINES,
  recommendEngineForPattern,
  type VisualEngineId,
} from "./EngineRegistry";
import { MemoryFlowStage } from "./MemoryFlowStage";
import { ComplexityLatticeStage } from "./ComplexityLatticeStage";
import { VerletPointerGraph } from "./VerletPointerGraph";
import { PaperCadExplainer } from "./PaperCadExplainer";
import { ParticleAlgoStage } from "./ParticleAlgoStage";
import { ProtocolNetworkStage } from "./ProtocolNetworkStage";

type ComplexityProbeResult = z.infer<typeof ComplexityProbeResultSchema>;

// Strictly lazy-load WebGL Three.js engines (`bundle-dynamic-imports` rule: 0 KB on SSR / before user opens 3D)
const SpatialMemoryDiorama = dynamic(
  () => import("./SpatialMemoryDiorama").then((m) => m.SpatialMemoryDiorama),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--ink-secondary)]">
        Booting 3D Conductive Studio (Three.js + PMREM)...
      </div>
    ),
  }
);

const SpatialStructureSculptor = dynamic(
  () => import("./SpatialStructureSculptor").then((m) => m.SpatialStructureSculptor),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--ink-secondary)]">
        Booting 3D Pointer Calipers...
      </div>
    ),
  }
);

const RecursionExtrusionTower = dynamic(
  () => import("./RecursionExtrusionTower").then((m) => m.RecursionExtrusionTower),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--ink-secondary)]">
        Extruding 3D Stack Tower...
      </div>
    ),
  }
);

const InstancedSwarmStage = dynamic(
  () => import("./InstancedSwarmStage").then((m) => m.InstancedSwarmStage),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] font-mono text-xs text-[var(--ink-secondary)]">
        Initializing Single-Draw GPU Swarm...
      </div>
    ),
  }
);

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
}

/**
 * Unified Stage Orchestra with Hard 3-Control Header (`[ 2D Flow | 3D Spatial | Engine ▾ ]`)
 * + Error-Lock gate + access to ALL 10 distinct programmatic animation engines cleanly.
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
}: StageOrchestratorProps) {
  const default3d = useMemo(
    () => recommendEngineForPattern(problem.patternTag),
    [problem.patternTag]
  );

  const [activeEngineState, setActiveEngineState] = useState<VisualEngineId>("flow_2d_exact");
  const activeEngine = requestedEngine ?? activeEngineState;
  const setActiveEngine = (next: VisualEngineId) => {
    setActiveEngineState(next);
    onEngineChange?.(next);
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const [showConsole, setShowConsole] = useState(false);
  const [autopsyUnlocked, setAutopsyUnlocked] = useState(false);
  const [paused, setPaused] = useState(false);
  const [swarmMode, setSwarmMode] = useState<"semantic" | "gpu3d">("semantic");
  const [isStepping, setIsStepping] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [showRawTrace, setShowRawTrace] = useState(false);

  const snapshot = useStepperSelector<MaterializedStep | null>(
    store,
    (s) => s,
    (a, b) => a?.step === b?.step && a?.cleanLine === b?.cleanLine
  );

  // Re-engage Error-Lock automatically whenever a new syntax/runtime error artifact lands
  useEffect(() => {
    if (artifact?.autopsy) {
      const id = window.setTimeout(() => setAutopsyUnlocked(false), 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [artifact]);

  const totalSteps = artifact?.steps.length ?? 0;
  const curStepIndex = snapshot?.step ?? 0;

  // Deterministic step-by-step auto-advance clock when user presses Play
  useEffect(() => {
    if (!isStepping || totalSteps === 0) return;
    if (curStepIndex >= totalSteps - 1) {
      const id = window.setTimeout(() => setIsStepping(false), 0);
      return () => window.clearTimeout(id);
    }
    const timer = window.setTimeout(() => {
      store.seek(curStepIndex + 1);
    }, Math.round(480 / speed));
    return () => window.clearTimeout(timer);
  }, [isStepping, curStepIndex, totalSteps, speed, store]);

  const prevSnapshot = useMemo(() => {
    if (!artifact || curStepIndex <= 0) return null;
    return store.getStepSnapshot(curStepIndex - 1);
  }, [artifact, curStepIndex, store]);

  const memFlow = useMemo(
    () => (artifact && snapshot ? deriveMemoryFlowModel(prevSnapshot, snapshot, artifact, voice) : null),
    [artifact, prevSnapshot, snapshot, voice]
  );

  const sceneModel = useMemo(
    () => (artifact && snapshot ? extractStepSceneModel(artifact, snapshot, voice) : null),
    [artifact, snapshot, voice]
  );

  const pipelineModel = useMemo(
    () => (artifact && snapshot ? deriveBackgroundPipelineModel(snapshot, artifact, voice) : null),
    [artifact, snapshot, voice]
  );

  const autopsy = artifact?.autopsy ?? null;
  const errorLocked = Boolean(autopsy && !autopsyUnlocked);
  const activeSpec = VISUAL_ENGINES.find((e) => e.id === activeEngine) ?? VISUAL_ENGINES[0]!;
  const is3dGroup = activeSpec.group === "3d_spatial";

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-hidden">
      {/* Compact Stepper Bar + Hard 3-Control Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-2">
        {/* Stepper Scrub Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={curStepIndex <= 0 || totalSteps === 0}
            onClick={() => store.seek(0)}
            title="First Step"
            aria-label="First Step"
            className="rounded p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] disabled:opacity-35"
          >
            <SkipBack className="size-3.5" />
          </button>
          <button
            type="button"
            disabled={curStepIndex <= 0 || totalSteps === 0}
            onClick={() => store.seek(curStepIndex - 1)}
            title="Step Back"
            aria-label="Step Back"
            className="rounded p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] disabled:opacity-35"
          >
            <StepBack className="size-3.5" />
          </button>
          <button
            type="button"
            disabled={totalSteps <= 1}
            onClick={() => setIsStepping((p) => !p)}
            title={isStepping ? "Pause Trace Playback" : "Auto-Play Trace Steps"}
            aria-label={isStepping ? "Pause Trace Playback" : "Auto-Play Trace Steps"}
            className="rounded p-1.5 text-[var(--accent-brand)] hover:bg-[var(--bg-inset)] disabled:opacity-35"
          >
            {isStepping ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          </button>
          <button
            type="button"
            disabled={totalSteps === 0 || curStepIndex >= totalSteps - 1}
            onClick={() => {
              setIsStepping(false);
              store.seek(curStepIndex + 1);
            }}
            title="Step Forward"
            aria-label="Step Forward"
            className="rounded p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] disabled:opacity-35"
          >
            <StepForward className="size-3.5" />
          </button>
          <button
            type="button"
            disabled={totalSteps === 0 || curStepIndex >= totalSteps - 1}
            onClick={() => {
              setIsStepping(false);
              store.seek(totalSteps - 1);
            }}
            title="Last Step"
            aria-label="Last Step"
            className="rounded p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] disabled:opacity-35"
          >
            <SkipForward className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1))}
            title="Playback Speed"
            className="rounded border border-[var(--border-hairline)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            {speed}x
          </button>
          <span className="ml-1.5 font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
            {totalSteps > 0 ? `Step ${curStepIndex + 1}/${totalSteps}` : "Ready"}
          </span>
          {totalSteps > 1 ? (
            <input
              type="range"
              aria-label="Trace step scrubber"
              min={0}
              max={totalSteps - 1}
              value={curStepIndex}
              onChange={(e) => store.seek(Number(e.target.value))}
              className="ml-1 hidden w-24 accent-[var(--accent-brand)] sm:block"
            />
          ) : null}
        </div>

        {/* Hard 3-Control Stage Bar: [ 2D Flow | 3D Spatial | Engine v ] */}
        <div className="relative flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setAutopsyUnlocked(true);
              setShowConsole(false);
              setActiveEngine("flow_2d_exact");
            }}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              !errorLocked && !showConsole && activeEngine === "flow_2d_exact"
                ? "bg-[var(--accent-brand)] text-white"
                : "border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-primary)]"
            }`}
          >
            <Layers className="size-3.5" />
            <span>2D Flow</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAutopsyUnlocked(true);
              setShowConsole(false);
              setActiveEngine(is3dGroup ? activeEngine : default3d);
            }}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              !errorLocked && !showConsole && is3dGroup
                ? "bg-[var(--accent-brand)] text-white"
                : "border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-primary)]"
            }`}
          >
            <Box className="size-3.5" />
            <span>3D Spatial</span>
          </button>

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-label="Choose from 10 animation engines"
            onClick={() => setMenuOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
          >
            <Cpu className="size-3.5" />
            <span>
              {showConsole
                ? "Console"
                : `${activeSpec.code} ${activeSpec.shortLabel}`}
            </span>
            <ChevronDown className="size-3" />
          </button>

          {onToggleTheater ? (
            <button
              type="button"
              onClick={onToggleTheater}
              aria-label={theaterExpanded ? "Restore Visual Stage" : "Maximize Visual Stage"}
              title={theaterExpanded ? "Restore windows (Esc)" : "Full screen Visual Stage"}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              {theaterExpanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            </button>
          ) : null}

          {/* Engine Picker Popover Listing ALL 10 Completely Different Engines */}
          {menuOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-10 z-30 w-80 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2 shadow-xl"
            >
              <div className="mb-1.5 flex items-center justify-between border-b border-[var(--border-hairline)] pb-1.5 px-1">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  10 Programmatic Visual Engines
                </span>
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--ink-secondary)]"
                >
                  {paused ? "Resume Motion" : "Pause Motion"}
                </button>
              </div>
              <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
                {VISUAL_ENGINES.map((eng) => {
                  const selected = !showConsole && activeEngine === eng.id;
                  return (
                    <button
                      key={eng.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAutopsyUnlocked(true);
                        setShowConsole(false);
                        setActiveEngine(eng.id);
                        setMenuOpen(false);
                      }}
                      className={`flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${
                        selected
                          ? "bg-[var(--accent-brand)]/10 text-[var(--accent-brand)]"
                          : "hover:bg-[var(--bg-inset)] text-[var(--ink-primary)]"
                      }`}
                    >
                      <span className="mt-0.5 rounded border border-current/25 px-1 font-mono text-[10px] font-semibold">
                        {eng.code}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium">{eng.title}</div>
                        <div className="truncate text-[10px] text-[var(--ink-muted)]">
                          {eng.technique}
                        </div>
                      </div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAutopsyUnlocked(true);
                    setShowConsole(true);
                    setMenuOpen(false);
                  }}
                  className="mt-1 flex w-full items-center gap-2 border-t border-[var(--border-hairline)] px-2 pt-2 pb-1 text-left text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  <Terminal className="size-3.5" />
                  <span>Stdout & Execution Stream Console</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Main Stage Body */}
      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {errorLocked && autopsy ? (
          <div
            className="space-y-3 rounded-lg border border-rose-500/40 bg-rose-500/[0.06] p-4"
            data-testid="error-lock-autopsy"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div>
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase text-rose-700 dark:text-rose-300">
                    <span>
                      {autopsy.exceptionType} &bull; Line {autopsy.line} &bull; {autopsy.ruleId}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-rose-600/15 px-1.5 py-0.5 text-[10px]">
                      <Lock className="size-2.5" /> Stage Error-Locked
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-[var(--ink-primary)]">
                    {voice === "story" ? autopsy.titleStory : autopsy.titlePlain}
                  </h3>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {languageHintAction ? (
                  <button
                    type="button"
                    data-testid="switch-detected-lang-btn"
                    onClick={languageHintAction.onSwitch}
                    className="inline-flex items-center gap-1 rounded bg-[var(--ember-btn)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-95"
                  >
                    <Play className="size-3" /> {languageHintAction.label}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setAutopsyUnlocked(true)}
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  <Unlock className="size-3" /> Unlock 10 Engines
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 text-xs md:grid-cols-2">
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                  What Happened
                </div>
                <p className="mt-1 text-[var(--ink-primary)]">
                  {voice === "story" ? autopsy.whatStory : autopsy.whatPlain}
                </p>
                {autopsy.whyWrongPlain || autopsy.whyWrongStory ? (
                  <>
                    <div className="mt-2.5 font-mono text-[10px] font-semibold uppercase text-rose-700 dark:text-rose-400">
                      Why This Is Wrong
                    </div>
                    <p className="mt-1 text-[var(--ink-secondary)]">
                      {voice === "story"
                        ? autopsy.whyWrongStory ?? autopsy.whyWrongPlain
                        : autopsy.whyWrongPlain}
                    </p>
                  </>
                ) : null}
              </div>

              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                  How to Fix (Correct Pattern)
                </div>
                <p className="mt-1 text-[var(--ink-primary)]">
                  {voice === "story" ? autopsy.fixStory : autopsy.fixPlain}
                </p>
                {autopsy.badExample || autopsy.goodExample ? (
                  <div className="mt-2 grid grid-cols-1 gap-1.5 font-mono text-[11px] sm:grid-cols-2">
                    {autopsy.badExample ? (
                      <pre className="overflow-x-auto rounded border border-rose-500/30 bg-rose-500/5 p-2 text-rose-700 dark:text-rose-300">
                        {autopsy.badExample}
                      </pre>
                    ) : null}
                    {autopsy.goodExample ? (
                      <pre className="overflow-x-auto rounded border border-emerald-500/30 bg-emerald-500/5 p-2 text-emerald-700 dark:text-emerald-300">
                        {autopsy.goodExample}
                      </pre>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>

            {autopsy.alternatives && autopsy.alternatives.length > 0 ? (
              <div className="space-y-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                  Other Valid Ways to Write This in Python
                </div>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {autopsy.alternatives.map((alt) => (
                    <div
                      key={alt.label}
                      className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--ink-primary)]">{alt.label}</span>
                        {onLoadCode ? (
                          <button
                            type="button"
                            onClick={() => onLoadCode(alt.code)}
                            className="inline-flex items-center gap-1 rounded bg-[var(--accent-brand)] px-2 py-0.5 text-[10px] font-medium text-white"
                          >
                            <Play className="size-2.5" /> Apply Fix
                          </button>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                        {alt.explanation}
                      </p>
                      <pre className="mt-1.5 overflow-x-auto rounded bg-[var(--bg-panel)] p-2 font-mono text-[11px] text-[var(--ink-primary)]">
                        {alt.code}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="text-[11px]">
              <button
                type="button"
                onClick={() => setShowRawTrace((v) => !v)}
                className="font-mono text-[var(--ink-muted)] underline hover:text-[var(--ink-primary)]"
              >
                {showRawTrace ? "Hide raw Python traceback" : "Show raw Python traceback & message"}
              </button>
              {showRawTrace ? (
                <pre className="mt-1.5 overflow-x-auto rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2 font-mono text-[11px] text-[var(--ink-secondary)]">
                  {autopsy.rawMessage}
                </pre>
              ) : null}
            </div>
          </div>
        ) : showConsole ? (
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3 font-mono text-xs">
            <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
              <span>STDOUT STREAM ({artifact?.steps.length ?? 0} total steps traced)</span>
              <button
                type="button"
                onClick={() => setShowConsole(false)}
                className="underline hover:text-[var(--ink-primary)]"
              >
                Back to Engine
              </button>
            </div>
            <pre className="min-h-[180px] whitespace-pre-wrap rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-[var(--ink-primary)]">
              {snapshot?.stdoutSoFar || artifact?.stdout || "(No print output produced yet at current step.)"}
            </pre>
          </div>
        ) : activeEngine === "diorama_3d_metal" ? (
          <SpatialMemoryDiorama
            memFlow={memFlow}
            theme={theme}
            paused={paused}
            onFallbackTo2D={() => setActiveEngine("isometric_cad")}
          />
        ) : activeEngine === "caliper_3d_sculptor" ? (
          <SpatialStructureSculptor sceneModel={sceneModel} theme={theme} paused={paused} />
        ) : activeEngine === "isometric_cad" ? (
          <PaperCadExplainer
            problem={problem}
            pipeline={pipelineModel}
            memFlow={memFlow}
            artifact={artifact}
            voice={voice}
            theme={theme}
          />
        ) : activeEngine === "recursion_3d_tower" ? (
          <RecursionExtrusionTower
            memFlow={memFlow}
            currentStepIndex={curStepIndex}
            theme={theme}
            paused={paused}
          />
        ) : activeEngine === "verlet_physics" ? (
          <VerletPointerGraph memFlow={memFlow} theme={theme} paused={paused} />
        ) : activeEngine === "complexity_landscape" ? (
          <ComplexityLatticeStage
            problem={problem}
            voice={voice}
            measuredProbe={complexityProbe}
            probeBusy={complexityBusy}
            onRunComplexityProbe={onRunComplexityProbe}
          />
        ) : activeEngine === "instanced_swarm" ? (
          <div className="space-y-2 h-full flex flex-col">
            <div className="flex items-center justify-between text-xs px-1">
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                Mode: {swarmMode === "semantic" ? "Semantic DSA Force Field" : "WebGL2 640-Instance Swarm"}
              </span>
              <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSwarmMode("semantic")}
                  className={`rounded px-2 py-0.5 font-semibold ${
                    swarmMode === "semantic" ? "bg-[var(--accent-brand)] text-white" : "text-[var(--ink-secondary)]"
                  }`}
                >
                  Particle Field
                </button>
                <button
                  type="button"
                  onClick={() => setSwarmMode("gpu3d")}
                  className={`rounded px-2 py-0.5 font-semibold ${
                    swarmMode === "gpu3d" ? "bg-[var(--accent-brand)] text-white" : "text-[var(--ink-secondary)]"
                  }`}
                >
                  GPU 3D Swarm
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-[290px]">
              {swarmMode === "semantic" ? (
                <ParticleAlgoStage
                  problem={problem}
                  sceneModel={sceneModel}
                  memFlow={memFlow}
                  theme={theme}
                  paused={paused}
                  voice={voice}
                />
              ) : (
                <InstancedSwarmStage
                  memFlow={memFlow}
                  currentStepIndex={curStepIndex}
                  theme={theme}
                  paused={paused}
                />
              )}
            </div>
          </div>
        ) : activeEngine === "memory_wires" ? (
          <MemoryFlowStage
            artifact={artifact}
            snapshot={snapshot}
            prevSnapshot={prevSnapshot}
            problem={problem}
            voice={voice}
            theme={theme}
            hoveredEntityId={hoveredEntityId}
            onHoverEntity={onHoverEntity}
            onRunTrace={onRunTrace}
          />
        ) : activeEngine === "sequence_filmstrip" ? (
          <ProtocolNetworkStage
            artifact={artifact}
            snapshot={snapshot}
            prevSnapshot={prevSnapshot}
            problem={problem}
            currentStepIndex={curStepIndex}
            onSeekStep={(stepIdx) => store.seek(stepIdx)}
            voice={voice}
          />
        ) : (
          children2DFlow
        )}
      </div>
    </div>
  );
}
