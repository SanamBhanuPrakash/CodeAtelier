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
import { formatTaggedPyValue } from "@/lib/py-format";
import type { CompiledEventsArtifact, ComplexityProbeResult, WorkbenchProblem } from "@/lib/schemas";
import type { StepperStore } from "@/lib/stepper-store";
import { deriveBackgroundPipelineModel, extractStepSceneModel } from "@/lib/trace-narration";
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
  step_cap: "Trace stopped cleanly at 5,000 steps (infinite-loop protection). You can still inspect every step recorded up to the limit.",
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
    <section aria-label="Visual Execution Theater" className={embeddedStage ? "h-full flex flex-col" : "bezel-outer h-full flex flex-col"}>
      <div className={embeddedStage ? "flex-1 flex flex-col overflow-hidden" : "bezel-inner flex-1 flex flex-col overflow-hidden"}>
        {!embeddedStage ? (
          <>
        {/* Compact Unified Playback Strip */}
        <div className="border-b border-[var(--line)] bg-[var(--surface-2)] px-3 py-1.5">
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
                className="btn-tactile rounded-md border border-[var(--line-control)] bg-[var(--surface)] p-1 text-[var(--ink)] disabled:opacity-40 hover:border-[var(--ember)]"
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
                className="btn-tactile rounded-md border border-[var(--line-control)] bg-[var(--surface)] p-1 text-[var(--ink)] disabled:opacity-40 hover:border-[var(--ember)]"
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
                className="btn-tactile inline-flex items-center gap-1 rounded-full bg-[var(--ember-btn)] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40"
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
                title="Replay animation from step 1"
                className="btn-tactile rounded-md border border-[var(--line-control)] bg-[var(--surface)] p-1 text-[var(--ink)] disabled:opacity-40 hover:border-[var(--ember)]"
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
                className="btn-tactile rounded-md border border-[var(--line-control)] bg-[var(--surface)] p-1 text-[var(--ink)] disabled:opacity-40 hover:border-[var(--ember)]"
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
                className="btn-tactile rounded-md border border-[var(--line-control)] bg-[var(--surface)] p-1 text-[var(--ink)] disabled:opacity-40 hover:border-[var(--ember)]"
              >
                <ChevronLast className="h-4 w-4" />
              </button>

              <div className="hidden sm:inline-flex rounded-md border border-[var(--line-control)] bg-[var(--surface)] p-0.5 ml-1">
                {([0.5, 1, 1.5, 2] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSpeed(sp)}
                    className={`rounded px-1.5 py-0.2 font-mono-code text-[10px] font-semibold ${
                      speed === sp ? "bg-[#1D4ED8] text-white" : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="font-mono-code tabular-nums text-xs text-[var(--ink-2)]" data-testid="step-counter">
                {totalSteps > 0 ? (
                  <span>
                    Step <strong className="text-[var(--ink)]">{currentIndex + 1}</strong> / {totalSteps}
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
                  className="btn-tactile rounded-md border border-[var(--line-control)] bg-[var(--surface)] p-1 text-[var(--ink)] hover:border-[var(--ember)]"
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
              className="w-full h-1.5 accent-[var(--ember)] disabled:opacity-40 cursor-pointer"
            />
          </div>
          <div className="sr-only" aria-live="polite" aria-atomic="true">
            {liveAnnouncement}
          </div>
        </div>

        {/* Clean 5-Perspective Strip */}
        <div
          className="flex flex-wrap items-center gap-1.5 border-b border-[var(--line)] bg-[var(--bg)] px-3 py-1.5"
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
                className={`btn-tactile inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                  active
                    ? "bg-[#1D4ED8] text-white shadow-xs"
                    : "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)] hover:border-[var(--line-control)]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.count ? (
                  <span
                    className={`inline-flex items-center rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      tab.count === "!"
                        ? "bg-[var(--viz-error-btn)] text-white"
                        : active
                          ? "bg-white/20 text-white"
                          : "bg-[var(--surface-2)] text-[var(--ink)]"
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
          <div className="mx-3 mt-2 rounded-lg border border-[var(--viz-compare)] bg-[var(--surface-2)] px-3 py-1.5 text-xs text-[var(--ink)]">
            <strong className="text-[var(--viz-compare)]">Safety Cap Reached:</strong>{" "}
            {TRUNCATION_LABELS[artifact.truncatedReason]}
          </div>
        ) : null}

        {staticWarnings.length > 0 && pinnedView !== "autopsy" ? (
          <div className="mx-3 mt-2 rounded-lg border border-[var(--viz-compare)] bg-[var(--surface-2)] px-3 py-1.5 text-xs text-[var(--ink)] flex items-start justify-between gap-2">
            <div>
              <strong className="text-[var(--viz-compare)]">Line {staticWarnings[0]?.line} static warning:</strong>{" "}
              {voice === "story" ? staticWarnings[0]?.story : staticWarnings[0]?.plain}
            </div>
            <button
              type="button"
              onClick={() => onChangeView("autopsy")}
              className="shrink-0 underline font-semibold text-[var(--ember)]"
            >
              Details
            </button>
          </div>
        ) : null}
          </>
        ) : null}

        {/* Active Stage Viewport */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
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

              {/* Inline Sub-Expressions + Stdout Deck (no hunting across separate tabs!) */}
              {snapshot ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  <div
                    data-testid="expr-zoom-view"
                    className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                      <span className="inline-flex items-center gap-1">
                        <Zap className="h-3.5 w-3.5 text-[var(--viz-compare)]" />
                        Line {snapshot.cleanLine} Sub-Expressions
                      </span>
                      <span className="font-normal">Hover to underline</span>
                    </div>
                    {snapshot.exprs.length === 0 ? (
                      <p className="text-xs text-[var(--ink-2)]">No compound sub-expressions on this line.</p>
                    ) : (
                      <div className="space-y-1 max-h-[120px] overflow-y-auto">
                        {snapshot.exprs.map((ex, i) => (
                          <div
                            key={`${ex.span.join("-")}-${i}`}
                            onMouseEnter={() => onHoverExprSpan(ex.span)}
                            onMouseLeave={() => onHoverExprSpan(undefined)}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs hover:border-[var(--viz-compare)]"
                          >
                            <code className="font-mono-code text-[var(--ink)] truncate">{ex.source}</code>
                            <span className="font-mono-code font-bold text-[var(--viz-done)] shrink-0">
                              = {formatTaggedPyValue(ex.value, snapshot.heap)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div
                    data-testid="stdout-view"
                    className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                      <span className="inline-flex items-center gap-1">
                        <Terminal className="h-3.5 w-3.5 text-[var(--viz-done)]" />
                        Console Output (Step {snapshot.step + 1})
                      </span>
                      {artifact && snapshot.stdoutSoFar !== artifact.stdout && currentIndex < totalSteps - 1 ? (
                        <button
                          type="button"
                          onClick={() => store.seek(totalSteps - 1)}
                          className="normal-case text-[11px] font-semibold text-[var(--ember)] hover:underline"
                        >
                          Jump to final
                        </button>
                      ) : null}
                    </div>
                    <pre className="min-h-[60px] max-h-[120px] overflow-y-auto rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-2 font-mono-code text-xs text-[var(--ink)] whitespace-pre-wrap">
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
                <div className="rounded-xl border-2 border-[var(--viz-error)] bg-[var(--bg)] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--viz-error)] mt-0.5" />
                      <div>
                        <div className="text-xs font-mono-code font-bold text-[var(--viz-error)]">
                          {artifact.autopsy.exceptionType} · Line {artifact.autopsy.line} · {artifact.autopsy.ruleId}
                        </div>
                        <h3 className="text-base font-bold text-[var(--ink)]">
                          {voice === "story" ? artifact.autopsy.titleStory : artifact.autopsy.titlePlain}
                        </h3>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onChangeView("background")}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-[var(--ember-btn)] px-3 py-1 text-xs font-semibold text-white"
                    >
                      <Cpu className="h-3.5 w-3.5" />
                      <span>Inspect Blocking VM Stage</span>
                    </button>
                  </div>

                  {artifact.autopsy.failingExpr ? (
                    <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-3 py-1.5 font-mono-code text-xs text-[var(--ink)]">
                      Failing expression: <strong>{artifact.autopsy.failingExpr}</strong>
                    </div>
                  ) : null}

                  <div className="space-y-2 text-sm text-[var(--ink)] prose-comfort">
                    <p>
                      <strong>What happened: </strong>
                      {voice === "story" ? artifact.autopsy.whatStory : artifact.autopsy.whatPlain}
                    </p>
                    {artifact.autopsy.whyWrongPlain || artifact.autopsy.whyWrongStory ? (
                      <div className="rounded-lg border border-[var(--viz-compare)] bg-[var(--surface-2)] p-3 text-xs space-y-1">
                        <strong className="text-[var(--viz-compare)] uppercase tracking-wider text-[11px]">
                          Why Python rejects this:
                        </strong>
                        <p className="text-[var(--ink)] text-sm">
                          {voice === "story"
                            ? artifact.autopsy.whyWrongStory ?? artifact.autopsy.whyWrongPlain
                            : artifact.autopsy.whyWrongPlain ?? artifact.autopsy.whyWrongStory}
                        </p>
                      </div>
                    ) : null}
                    <p>
                      <strong>How to fix: </strong>
                      {voice === "story" ? artifact.autopsy.fixStory : artifact.autopsy.fixPlain}
                    </p>
                  </div>

                  {artifact.autopsy.allIssues && artifact.autopsy.allIssues.length > 0 ? (
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 space-y-2 text-xs">
                      <div className="font-bold uppercase tracking-wider text-[var(--viz-error)]">
                        All Issues Found Across Your Snippet ({artifact.autopsy.allIssues.length})
                      </div>
                      <ul className="space-y-1.5">
                        {artifact.autopsy.allIssues.map((iss, idx) => (
                          <li key={idx} className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-2">
                            <div className="font-semibold text-[var(--ink)]">
                              Line {iss.line}: {iss.issue}
                            </div>
                            <div className="text-[var(--viz-done)] font-medium mt-0.5">Fix: {iss.fix}</div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {artifact.autopsy.alternatives && artifact.autopsy.alternatives.length > 0 ? (
                    <div className="space-y-2.5" data-testid="autopsy-alternatives">
                      <div className="text-xs font-bold uppercase tracking-wider text-[var(--viz-done)]">
                        What Else Is Right (Valid Working Python Versions)
                      </div>
                      {artifact.autopsy.alternatives.map((alt, idx) => (
                        <div key={idx} className="rounded-xl border border-[var(--viz-done)] bg-[var(--surface)] p-3 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[var(--viz-done)] inline-flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {alt.label}
                            </span>
                            {onLoadAlternativeCode ? (
                              <button
                                type="button"
                                onClick={() => onLoadAlternativeCode(alt.code)}
                                className="btn-tactile rounded-full bg-[var(--viz-done-btn)] px-3 py-1 text-[11px] font-semibold text-white"
                              >
                                Load &amp; Animate Right Way
                              </button>
                            ) : null}
                          </div>
                          <p className="text-[var(--ink-2)]">{alt.explanation}</p>
                          <pre className="rounded-lg bg-[var(--surface-2)] border border-[var(--line)] p-2.5 font-mono-code text-[11px] text-[var(--ink)] overflow-x-auto">
                            {alt.code}
                          </pre>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {artifact.autopsy.badExample && artifact.autopsy.goodExample ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono-code">
                      <div className="rounded-lg border border-[var(--viz-error)] bg-[var(--surface)] p-2.5">
                        <div className="font-sans font-bold text-[var(--viz-error)] mb-1">✕ Pitfall</div>
                        <pre className="whitespace-pre-wrap">{artifact.autopsy.badExample}</pre>
                      </div>
                      <div className="rounded-lg border border-[var(--viz-done)] bg-[var(--surface)] p-2.5">
                        <div className="font-sans font-bold text-[var(--viz-done)] mb-1">✓ Fix pattern</div>
                        <pre className="whitespace-pre-wrap">{artifact.autopsy.goodExample}</pre>
                      </div>
                    </div>
                  ) : null}

                  <details className="text-xs text-[var(--ink-2)]">
                    <summary className="cursor-pointer font-semibold">Raw Python traceback &amp; locals</summary>
                    <pre className="mt-1.5 rounded-lg bg-[var(--surface-2)] p-2.5 font-mono-code whitespace-pre-wrap">
                      {artifact.autopsy.rawMessage}
                    </pre>
                    {artifact.autopsy.localsAtError.length > 0 ? (
                      <ul className="mt-1.5 font-mono-code space-y-0.5">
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
                <div className="rounded-xl border border-dashed border-[var(--line-control)] p-5 text-center text-xs text-[var(--ink-2)] space-y-1">
                  <Sparkles className="h-5 w-5 mx-auto text-[var(--viz-done)]" />
                  <p className="font-semibold text-[var(--ink)]">No runtime fault on the active trace</p>
                  <p>
                    When Python hits an error, root cause, blocking VM pipeline stage, multi-line fixes, and runnable working alternatives appear here automatically.
                  </p>
                </div>
              )}

              {staticWarnings.length > 0 ? (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
                    Static DSA Pitfall Checks
                  </h4>
                  {staticWarnings.map((w) => (
                    <div key={`${w.id}-${w.line}`} className="rounded-xl border border-[var(--viz-compare)] bg-[var(--surface-2)] p-3 text-xs">
                      <div className="font-mono-code font-bold text-[var(--viz-compare)] mb-1">
                        Line {w.line} · {w.id}
                      </div>
                      <p className="text-[var(--ink)]">{voice === "story" ? w.story : w.plain}</p>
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
