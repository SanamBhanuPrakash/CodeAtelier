"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Cpu,
  GitCommitHorizontal,
  Layers,
  Link2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Terminal,
  TrendingUp,
  Zap,
} from "lucide-react";
import { RichCodeProse } from "@/components/ui/RichCodeProse";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { CompiledEventsArtifact, ComplexityProbeResult, WorkbenchProblem } from "@/lib/schemas";
import type { StepperStore } from "@/lib/stepper-store";
import { deriveBackgroundPipelineModel, extractStepSceneModel } from "@/lib/trace-narration";
import { SEMANTIC_MARKERS } from "@/lib/viz-tokens";
import { ComplexityLatticeStage } from "./visuals/ComplexityLatticeStage";
import { IsometricPipelineNetwork } from "./visuals/IsometricPipelineNetwork";
import { MemoryFlowStage } from "./visuals/MemoryFlowStage";
import { SequenceDiagramView } from "./visuals/SequenceDiagramView";
import { SequenceFlipStage } from "./visuals/SequenceFlipStage";

export type VoiceMode = "story" | "plain";

export interface StaticWarningItem {
  id: string;
  line: number;
  plain: string;
  story: string;
}

export type InspectorPerspective = "memory_flow" | "background" | "scaling" | "sequence" | "autopsy";

export interface VisualInspectorProps {
  store: StepperStore;
  artifact: CompiledEventsArtifact | null;
  problem: WorkbenchProblem;
  staticWarnings: StaticWarningItem[];
  voice: VoiceMode;
  theme?: "light" | "dark" | undefined;
  hoveredEntityId: string | null;
  onHoverEntity: (entityId: string | null) => void;
  onHoverExprSpan: (span: [number, number, number, number] | undefined) => void;
  pinnedView: InspectorPerspective;
  onChangeView: (view: InspectorPerspective) => void;
  complexityProbe: ComplexityProbeResult | null;
  complexityBusy: boolean;
  onRunComplexityProbe: () => void;
  onRunTrace: () => void;
  onLoadAlternativeCode?: ((code: string) => void) | undefined;
  theaterExpanded?: boolean | undefined;
  onToggleTheater?: (() => void) | undefined;
  embeddedStage?: boolean | undefined;
}

const TRUNCATION_LABELS: Record<Exclude<CompiledEventsArtifact["truncatedReason"], "none">, string> = {
  step_cap:
    "Trace stopped cleanly at 5,000 steps (infinite-loop protection). You can still inspect every step recorded up to the limit.",
  time_cap: "Execution hit the 5.0-second wall limit inside the isolated sandbox.",
  memory_cap: "Python heap allocation exceeded the 128 MB sandbox guardrail.",
  byte_cap: "Serialized trace size reached the payload limit.",
  stdout_cap: "Program output reached the 64 KB stdout guardrail.",
};

export function VisualInspector({
  store,
  artifact,
  problem,
  staticWarnings,
  voice,
  theme = "light",
  hoveredEntityId,
  onHoverEntity,
  onHoverExprSpan,
  pinnedView,
  onChangeView,
  complexityProbe,
  complexityBusy,
  onRunComplexityProbe,
  onRunTrace,
  onLoadAlternativeCode,
  theaterExpanded = false,
  onToggleTheater,
  embeddedStage = false,
}: VisualInspectorProps) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, () => null);
  const totalSteps = store.getTotalSteps();
  const currentIndex = snapshot?.step ?? 0;
  const prevSnapshot = useMemo(() => {
    if (!snapshot || currentIndex <= 0) return null;
    return store.getStepSnapshot(currentIndex - 1);
  }, [store, snapshot, currentIndex]);
  const sceneModel = useMemo(
    () => (artifact && snapshot ? extractStepSceneModel(artifact, snapshot, voice) : null),
    [artifact, snapshot, voice]
  );

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5 | 2>(1);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  useEffect(() => {
    if (!isPlaying || totalSteps === 0) return;
    if (currentIndex >= totalSteps - 1) {
      const id = window.setTimeout(() => setIsPlaying(false), 0);
      return () => window.clearTimeout(id);
    }
    const ms = Math.round(520 / speed);
    const timer = window.setTimeout(() => {
      store.seek(currentIndex + 1);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [isPlaying, currentIndex, totalSteps, speed, store]);

  useEffect(() => {
    if (!snapshot) return;
    const timer = window.setTimeout(() => {
      const topFrame = snapshot.frames[snapshot.frames.length - 1];
      const frameLabel = topFrame ? ` inside ${topFrame.name}` : "";
      setLiveAnnouncement(
        `Step ${snapshot.step + 1} of ${totalSteps}, line ${snapshot.cleanLine}${frameLabel}, ${snapshot.event}.`
      );
    }, 350);
    return () => window.clearTimeout(timer);
  }, [snapshot, totalSteps]);

  const tabs: Array<{
    id: InspectorPerspective;
    label: string;
    icon?: React.ReactNode | undefined;
    count?: string | undefined;
  }> = [
    { id: "memory_flow", label: "Memory Flow", icon: <Link2 className="h-3.5 w-3.5" /> },
    { id: "background", label: "How It Works", icon: <Layers className="h-3.5 w-3.5" /> },
    { id: "scaling", label: "O(N) Scaling", icon: <TrendingUp className="h-3.5 w-3.5" /> },
    {
      id: "sequence",
      label: "Sequence",
      icon: <GitCommitHorizontal className="h-3.5 w-3.5" />,
      count: totalSteps > 0 ? String(totalSteps) : undefined,
    },
    {
      id: "autopsy",
      label: "Autopsy",
      icon: <AlertTriangle className="h-3.5 w-3.5" />,
      count: artifact?.autopsy || staticWarnings.length ? "!" : undefined,
    },
  ];

  return (
    <section
      aria-label="Visual Execution Theater"
      className={
        embeddedStage
          ? "flex h-full flex-col overflow-hidden"
          : "flex h-full flex-col overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      }
    >
      <div className="flex flex-1 flex-col overflow-hidden">
        {!embeddedStage ? (
          <>
            {/* Compact Unified Playback Strip */}
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Trace playback controls">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      store.seek(0);
                    }}
                    disabled={totalSteps === 0 || currentIndex === 0}
                    aria-label="First step"
                    className="btn-tactile rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--ink-primary)] hover:border-[var(--accent-primary)] disabled:opacity-40"
                  >
                    <ChevronFirst className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      store.seek(currentIndex - 1);
                    }}
                    disabled={totalSteps === 0 || currentIndex === 0}
                    aria-label="Previous step"
                    className="btn-tactile rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--ink-primary)] hover:border-[var(--accent-primary)] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (totalSteps === 0) return;
                      if (currentIndex >= totalSteps - 1) store.seek(0);
                      setIsPlaying((p) => !p);
                    }}
                    disabled={totalSteps === 0}
                    aria-label={isPlaying ? "Pause trace" : "Play trace"}
                    className="btn-tactile inline-flex items-center gap-1 rounded-full bg-[var(--accent-primary)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-primary-ink)] disabled:opacity-40"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{isPlaying ? "Pause" : "Step Play"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (totalSteps === 0) return;
                      store.seek(0);
                      setIsPlaying(true);
                    }}
                    disabled={totalSteps === 0}
                    aria-label="Replay from step 1"
                    title={`${SEMANTIC_MARKERS.retry.glyph} Replay animation from step 1`}
                    className="btn-tactile rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--ink-primary)] hover:border-[var(--accent-primary)] disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      store.seek(currentIndex + 1);
                    }}
                    disabled={totalSteps === 0 || currentIndex >= totalSteps - 1}
                    aria-label="Next step"
                    className="btn-tactile rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--ink-primary)] hover:border-[var(--accent-primary)] disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      store.seek(totalSteps - 1);
                    }}
                    disabled={totalSteps === 0 || currentIndex >= totalSteps - 1}
                    aria-label="Last step"
                    className="btn-tactile rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--ink-primary)] hover:border-[var(--accent-primary)] disabled:opacity-40"
                  >
                    <ChevronLast className="h-4 w-4" />
                  </button>

                  <div className="ml-1 hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 sm:inline-flex">
                    {([0.5, 1, 1.5, 2] as const).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setSpeed(sp)}
                        className={`rounded px-1.5 py-0.5 font-mono-code text-[10px] font-semibold ${
                          speed === sp
                            ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                            : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="font-mono-code tabular-nums text-xs text-[var(--ink-secondary)]" data-testid="step-counter">
                    {totalSteps > 0 ? (
                      <span>
                        Step <strong className="text-[var(--ink-primary)]">{currentIndex + 1}</strong> / {totalSteps}
                        {snapshot ? ` · L${snapshot.cleanLine}` : ""}
                      </span>
                    ) : (
                      <span>Ready to trace</span>
                    )}
                  </div>
                  {onToggleTheater ? (
                    <button
                      type="button"
                      onClick={onToggleTheater}
                      aria-label={theaterExpanded ? "Restore Visual Theater" : "Maximize Visual Theater"}
                      title={theaterExpanded ? "Restore windows (Esc)" : "Full screen Visual Theater"}
                      className="btn-tactile rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                    >
                      {theaterExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="mt-1">
                <input
                  type="range"
                  aria-label="Step scrubber"
                  min={0}
                  max={Math.max(0, totalSteps - 1)}
                  value={totalSteps > 0 ? currentIndex : 0}
                  disabled={totalSteps <= 1}
                  onChange={(e) => {
                    setIsPlaying(false);
                    store.seek(Number(e.target.value));
                  }}
                  className="h-1.5 w-full cursor-pointer accent-[var(--accent-primary)] disabled:opacity-40"
                />
              </div>
              <div className="sr-only" aria-live="polite" aria-atomic="true">
                {liveAnnouncement}
              </div>
            </div>

            {/* Clean 5-Perspective Strip */}
            <div
              className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5"
              role="tablist"
              aria-label="Inspector perspectives"
            >
              {tabs.map((tab) => {
                const active = pinnedView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeView(tab.id)}
                    className={`btn-tactile inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      active
                        ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] shadow-xs"
                        : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-control)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {tab.count ? (
                      <span
                        className={`inline-flex items-center rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                          tab.count === "!"
                            ? "bg-[var(--accent-danger)] text-white"
                            : active
                              ? "bg-white/20 text-white"
                              : "bg-[var(--bg-inset)] text-[var(--ink-primary)]"
                        }`}
                      >
                        {tab.count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Guardrail Banners */}
            {artifact && artifact.truncatedReason !== "none" ? (
              <div className="mx-3 mt-2 rounded-lg border border-[var(--accent-compare)]/50 bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink-primary)]">
                <strong className="text-[var(--accent-compare-ink)]">Safety Cap Reached:</strong>{" "}
                <RichCodeProse text={TRUNCATION_LABELS[artifact.truncatedReason]} />
              </div>
            ) : null}

            {staticWarnings.length > 0 && pinnedView !== "autopsy" ? (
              <div className="mx-3 mt-2 flex items-start justify-between gap-2 rounded-lg border border-[var(--accent-compare)]/50 bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink-primary)]">
                <div>
                  <strong className="text-[var(--accent-compare-ink)]">
                    Line {staticWarnings[0]?.line} static warning:
                  </strong>{" "}
                  <RichCodeProse
                    text={(voice === "story" ? staticWarnings[0]?.story : staticWarnings[0]?.plain) ?? ""}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onChangeView("autopsy")}
                  className="shrink-0 font-semibold text-[var(--accent-primary)] underline"
                >
                  Details
                </button>
              </div>
            ) : null}
          </>
        ) : null}

        {/* Active Stage Viewport */}
        <div className="flex-1 space-y-3 overflow-y-auto p-3">
          {pinnedView === "memory_flow" ? (
            <>
              {embeddedStage ? (
                <SequenceFlipStage
                  sceneModel={sceneModel}
                  problemTitle={problem.title}
                  onRunTrace={onRunTrace}
                  onHoverEntity={onHoverEntity}
                />
              ) : (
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
                  onInspectAutopsy={() => onChangeView("autopsy")}
                  onLoadFix={
                    artifact?.autopsy?.alternatives?.[0] && onLoadAlternativeCode
                      ? () => onLoadAlternativeCode(artifact.autopsy!.alternatives![0]!.code)
                      : undefined
                  }
                />
              )}

              {/* Inline Sub-Expressions + Stdout Deck */}
              {snapshot ? (
                <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                  <div
                    data-testid="expr-zoom-view"
                    className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <Zap className="h-3.5 w-3.5 text-[var(--accent-compare)]" aria-hidden="true" />
                        <span>Line {snapshot.cleanLine} Sub-Expressions</span>
                      </span>
                      <span className="font-normal normal-case">Hover to underline</span>
                    </div>
                    {snapshot.exprs.length === 0 ? (
                      <p className="text-xs text-[var(--ink-secondary)]">No compound sub-expressions on this line.</p>
                    ) : (
                      <div className="max-h-[120px] space-y-1 overflow-y-auto">
                        {snapshot.exprs.map((ex, i) => (
                          <div
                            key={`${ex.span.join("-")}-${i}`}
                            onMouseEnter={() => onHoverExprSpan(ex.span)}
                            onMouseLeave={() => onHoverExprSpan(undefined)}
                            className="flex items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs hover:border-[var(--accent-compare)]"
                          >
                            <code className="truncate font-mono-code text-[var(--ink-primary)]">{ex.source}</code>
                            <span className="shrink-0 font-mono-code font-bold text-[var(--accent-success)]">
                              = {formatTaggedPyValue(ex.value, snapshot.heap)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div
                    data-testid="stdout-view"
                    className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <Terminal className="h-3.5 w-3.5 text-[var(--accent-success)]" aria-hidden="true" />
                        <span>Console Output (Step {snapshot.step + 1})</span>
                      </span>
                      {artifact && snapshot.stdoutSoFar !== artifact.stdout && currentIndex < totalSteps - 1 ? (
                        <button
                          type="button"
                          onClick={() => store.seek(totalSteps - 1)}
                          className="text-[11px] font-semibold normal-case text-[var(--accent-primary)] hover:underline"
                        >
                          Jump to final
                        </button>
                      ) : null}
                    </div>
                    <pre className="min-h-[60px] max-h-[120px] overflow-y-auto whitespace-pre-wrap rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2 font-mono-code text-xs text-[var(--ink-primary)]">
                      {snapshot.stdoutSoFar || "(no printed output up to this step)"}
                    </pre>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          {pinnedView === "background" ? (
            <IsometricPipelineNetwork
              pipeline={deriveBackgroundPipelineModel(snapshot, artifact, voice)}
              voice={voice}
              theme={theme}
              onSelectStageId={() => undefined}
            />
          ) : null}

          {pinnedView === "scaling" ? (
            <ComplexityLatticeStage
              problem={problem}
              voice={voice}
              measuredProbe={complexityProbe}
              probeBusy={complexityBusy}
              onRunComplexityProbe={onRunComplexityProbe}
            />
          ) : null}

          {pinnedView === "sequence" ? (
            <SequenceDiagramView
              artifact={artifact}
              currentStepIndex={currentIndex}
              onSeekStep={(s) => {
                setIsPlaying(false);
                store.seek(s);
              }}
            />
          ) : null}

          {pinnedView === "autopsy" ? (
            <div className="space-y-3" data-testid="autopsy-view">
              {artifact?.autopsy ? (
                <div className="space-y-3.5 rounded-lg border border-[var(--accent-danger)]/60 bg-[var(--bg-surface)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-danger)]" aria-hidden="true" />
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono-code text-xs font-bold text-[var(--accent-danger-ink)]">
                          <span className="rounded border border-[var(--accent-danger)]/40 bg-[var(--accent-danger)]/10 px-1.5 py-0.5 text-[10px]">
                            {SEMANTIC_MARKERS.error.glyph} {SEMANTIC_MARKERS.error.badge}
                          </span>
                          <span>
                            {artifact.autopsy.exceptionType} · Line {artifact.autopsy.line} · {artifact.autopsy.ruleId}
                          </span>
                        </div>
                        <h3 className="mt-1 text-base font-bold text-[var(--ink-primary)]">
                          <RichCodeProse
                            text={voice === "story" ? artifact.autopsy.titleStory : artifact.autopsy.titlePlain}
                          />
                        </h3>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onChangeView("background")}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3 py-1 text-xs font-semibold text-[var(--accent-primary-ink)]"
                    >
                      <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Inspect Blocking VM Stage</span>
                    </button>
                  </div>

                  {artifact.autopsy.failingExpr ? (
                    <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono-code text-xs text-[var(--ink-primary)]">
                      Failing expression: <strong>{artifact.autopsy.failingExpr}</strong>
                    </div>
                  ) : null}

                  <div className="prose-comfort font-reading space-y-2 text-sm text-[var(--ink-primary)]">
                    <p>
                      <strong>What happened: </strong>
                      <RichCodeProse
                        text={voice === "story" ? artifact.autopsy.whatStory : artifact.autopsy.whatPlain}
                      />
                    </p>
                    {artifact.autopsy.whyWrongPlain || artifact.autopsy.whyWrongStory ? (
                      <div className="space-y-1 rounded-lg border border-[var(--accent-compare)]/45 bg-[var(--bg-inset)] p-3 text-xs">
                        <strong className="text-[11px] uppercase tracking-wider text-[var(--accent-compare-ink)]">
                          Why Python rejects this:
                        </strong>
                        <p className="text-sm text-[var(--ink-primary)]">
                          <RichCodeProse
                            text={
                              voice === "story"
                                ? artifact.autopsy.whyWrongStory ?? artifact.autopsy.whyWrongPlain ?? ""
                                : artifact.autopsy.whyWrongPlain ?? artifact.autopsy.whyWrongStory ?? ""
                            }
                          />
                        </p>
                      </div>
                    ) : null}
                    <p>
                      <strong>How to fix: </strong>
                      <RichCodeProse
                        text={voice === "story" ? artifact.autopsy.fixStory : artifact.autopsy.fixPlain}
                      />
                    </p>
                  </div>

                  {artifact.autopsy.allIssues && artifact.autopsy.allIssues.length > 0 ? (
                    <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-xs">
                      <div className="font-bold uppercase tracking-wider text-[var(--accent-danger-ink)]">
                        {SEMANTIC_MARKERS.error.glyph} All Issues Found Across Your Snippet (
                        {artifact.autopsy.allIssues.length})
                      </div>
                      <ul className="space-y-1.5">
                        {artifact.autopsy.allIssues.map((iss, idx) => (
                          <li
                            key={idx}
                            className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2"
                          >
                            <div className="font-semibold text-[var(--ink-primary)]">
                              Line {iss.line}: <RichCodeProse text={iss.issue} />
                            </div>
                            <div className="mt-0.5 font-medium text-[var(--accent-success)]">
                              {SEMANTIC_MARKERS.success.glyph} Fix: <RichCodeProse text={iss.fix} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {artifact.autopsy.alternatives && artifact.autopsy.alternatives.length > 0 ? (
                    <div className="space-y-2.5" data-testid="autopsy-alternatives">
                      <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent-success)]">
                        {SEMANTIC_MARKERS.success.glyph} {SEMANTIC_MARKERS.success.badge} Valid Working Python Versions
                      </div>
                      {artifact.autopsy.alternatives.map((alt, idx) => (
                        <div
                          key={idx}
                          className="space-y-2 rounded-lg border border-[var(--accent-success)]/45 bg-[var(--bg-surface)] p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 font-bold text-[var(--accent-success)]">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{alt.label}</span>
                            </span>
                            {onLoadAlternativeCode ? (
                              <button
                                type="button"
                                onClick={() => onLoadAlternativeCode(alt.code)}
                                className="btn-tactile rounded-full bg-[var(--accent-success-cta)] px-3 py-1 text-[11px] font-semibold text-white"
                              >
                                {SEMANTIC_MARKERS.retry.glyph} Load &amp; Animate Right Way
                              </button>
                            ) : null}
                          </div>
                          <p className="text-[var(--ink-secondary)]">
                            <RichCodeProse text={alt.explanation} />
                          </p>
                          <pre className="overflow-x-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 font-mono-code text-[11px] text-[var(--ink-primary)]">
                            {alt.code}
                          </pre>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {artifact.autopsy.badExample && artifact.autopsy.goodExample ? (
                    <div className="grid grid-cols-1 gap-2 font-mono-code text-xs sm:grid-cols-2">
                      <div className="rounded-lg border border-[var(--accent-danger)]/50 bg-[var(--bg-inset)] p-2.5">
                        <div className="mb-1 font-sans font-bold text-[var(--accent-danger-ink)]">
                          {SEMANTIC_MARKERS.error.glyph} {SEMANTIC_MARKERS.error.badge} Pitfall
                        </div>
                        <pre className="whitespace-pre-wrap text-[var(--ink-primary)]">{artifact.autopsy.badExample}</pre>
                      </div>
                      <div className="rounded-lg border border-[var(--accent-success)]/50 bg-[var(--bg-inset)] p-2.5">
                        <div className="mb-1 font-sans font-bold text-[var(--accent-success)]">
                          {SEMANTIC_MARKERS.success.glyph} {SEMANTIC_MARKERS.success.badge} Fix pattern
                        </div>
                        <pre className="whitespace-pre-wrap text-[var(--ink-primary)]">{artifact.autopsy.goodExample}</pre>
                      </div>
                    </div>
                  ) : null}

                  <details className="text-xs text-[var(--ink-secondary)]">
                    <summary className="cursor-pointer font-semibold">Raw Python traceback &amp; locals</summary>
                    <pre className="mt-1.5 whitespace-pre-wrap rounded bg-[var(--bg-inset)] p-2.5 font-mono-code text-[var(--ink-primary)]">
                      {artifact.autopsy.rawMessage}
                    </pre>
                    {artifact.autopsy.localsAtError.length > 0 ? (
                      <ul className="mt-1.5 space-y-0.5 font-mono-code">
                        {artifact.autopsy.localsAtError.map(([k, v]) => (
                          <li key={k}>
                            {k} = {formatTaggedPyValue(v)}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </details>
                </div>
              ) : (
                <div className="space-y-1 rounded-lg border border-dashed border-[var(--border-control)] p-5 text-center text-xs text-[var(--ink-secondary)]">
                  <Sparkles className="mx-auto h-5 w-5 text-[var(--accent-success)]" aria-hidden="true" />
                  <p className="font-semibold text-[var(--ink-primary)]">
                    {SEMANTIC_MARKERS.success.glyph} {SEMANTIC_MARKERS.success.badge} No runtime fault on the active trace
                  </p>
                  <p>
                    When execution hits an error, root cause, blocking VM pipeline stage, multi-line fixes, and
                    runnable alternatives appear here automatically.
                  </p>
                </div>
              )}

              {staticWarnings.length > 0 ? (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Static DSA Pitfall Checks
                  </h4>
                  {staticWarnings.map((w) => (
                    <div
                      key={`${w.id}-${w.line}`}
                      className="rounded-lg border border-[var(--accent-compare)]/50 bg-[var(--bg-inset)] p-3 text-xs"
                    >
                      <div className="mb-1 font-mono-code font-bold text-[var(--accent-compare-ink)]">
                        Line {w.line} · {w.id}
                      </div>
                      <p className="text-[var(--ink-primary)]">
                        <RichCodeProse text={voice === "story" ? w.story : w.plain} />
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
