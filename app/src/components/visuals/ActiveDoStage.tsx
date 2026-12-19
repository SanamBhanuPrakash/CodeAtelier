"use client";

import React, { useId, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Code2,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Terminal,
  XCircle,
} from "lucide-react";
import type { WorkbenchProblem } from "@/lib/schemas";
import type { StepVisualSceneModel } from "@/lib/trace-narration";
import {
  buildActiveDoPrompts,
  buildCommonTrapsDiffs,
  type ExplanationDepth,
  type ParsonsVerificationResult,
} from "@/lib/explanation-engine";
import { RichCodeProse } from "@/components/ui/RichCodeProse";

export type ActiveDoMode = "predict" | "be_the_computer" | "parsons" | "traps";

export interface ActiveDoStageProps {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  voice: "story" | "plain";
  depth: ExplanationDepth;
  initialMode?: ActiveDoMode | undefined;
  onLoadFixCode?: ((code: string) => void) | undefined;
}

const MODE_TABS: ReadonlyArray<{
  id: ActiveDoMode;
  label: string;
  shortLabel: string;
  icon: "predict" | "computer" | "parsons" | "traps";
}> = [
  { id: "predict", label: "Predict", shortLabel: "Predict", icon: "predict" },
  { id: "be_the_computer", label: "Be the Computer", shortLabel: "Compute", icon: "computer" },
  { id: "parsons", label: "Parsons", shortLabel: "Parsons", icon: "parsons" },
  { id: "traps", label: "Common Traps", shortLabel: "Traps", icon: "traps" },
];

function TabIcon({ kind }: { kind: "predict" | "computer" | "parsons" | "traps" }) {
  switch (kind) {
    case "predict":
      return <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />;
    case "computer":
      return <Terminal className="size-3.5 shrink-0" aria-hidden="true" />;
    case "parsons":
      return <Code2 className="size-3.5 shrink-0" aria-hidden="true" />;
    case "traps":
      return <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />;
  }
}

function normalizeAnswerToken(raw: string): string {
  return raw.trim().replace(/\s+/g, "").toLowerCase();
}

function ActiveDoStageInner({
  problem,
  sceneModel,
  voice,
  depth,
  initialMode = "predict",
  onLoadFixCode,
}: ActiveDoStageProps) {
  const uid = useId();
  const [mode, setMode] = useState<ActiveDoMode>(initialMode);
  const [lastPropMode, setLastPropMode] = useState<ActiveDoMode>(initialMode);
  if (initialMode !== lastPropMode) {
    setLastPropMode(initialMode);
    setMode(initialMode);
  }

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const prompts = useMemo(
    () => buildActiveDoPrompts(problem, sceneModel, voice),
    [problem, sceneModel, voice]
  );
  const trapDiffs = useMemo(
    () => buildCommonTrapsDiffs(problem, voice),
    [problem, voice]
  );

  // Predict state
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);

  // Be the Computer state
  const [btcInput, setBtcInput] = useState("");
  const [btcSubmitted, setBtcSubmitted] = useState<boolean | null>(null);
  const [showHint, setShowHint] = useState(false);

  // Parsons state
  const [parsonsOrder, setParsonsOrder] = useState<string[]>(() =>
    prompts.parsons.blocks.map((b) => b.id)
  );
  const [parsonsResult, setParsonsResult] = useState<ParsonsVerificationResult | null>(null);

  // Traps state
  const [activeTrapIdx, setActiveTrapIdx] = useState(0);

  const blockById = useMemo(
    () => new Map(prompts.parsons.blocks.map((b) => [b.id, b])),
    [prompts.parsons.blocks]
  );

  const validTrapIdx = Math.min(activeTrapIdx, Math.max(0, trapDiffs.length - 1));
  const currentTrap = trapDiffs[validTrapIdx] ?? trapDiffs[0];

  const handleTabKeyDown = (ev: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const count = MODE_TABS.length;
    let nextIdx: number | null = null;
    if (ev.key === "ArrowRight") nextIdx = (idx + 1) % count;
    else if (ev.key === "ArrowLeft") nextIdx = (idx - 1 + count) % count;
    else if (ev.key === "Home") nextIdx = 0;
    else if (ev.key === "End") nextIdx = count - 1;
    if (nextIdx !== null) {
      ev.preventDefault();
      const target = MODE_TABS[nextIdx]!;
      setMode(target.id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const handleCheckBtc = (ev: React.FormEvent) => {
    ev.preventDefault();
    const cleaned = normalizeAnswerToken(btcInput);
    if (!cleaned) {
      setBtcSubmitted(false);
      return;
    }
    const accepted = [
      prompts.beTheComputer.expectedAnswer,
      ...prompts.beTheComputer.acceptedAliases,
    ].map(normalizeAnswerToken);
    setBtcSubmitted(accepted.includes(cleaned));
  };

  const moveParsonsBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= parsonsOrder.length) return;
    setParsonsOrder((prev) => {
      const next = [...prev];
      const moved = next[index]!;
      next[index] = next[target]!;
      next[target] = moved;
      return next;
    });
    setParsonsResult(null);
  };

  const resetParsons = () => {
    setParsonsOrder(prompts.parsons.blocks.map((b) => b.id));
    setParsonsResult(null);
  };

  const checkParsons = () => {
    setParsonsResult(prompts.parsons.verifyParsonsOrder(parsonsOrder));
  };

  const predictCorrect =
    selectedChoice !== null && selectedChoice === prompts.predict.correctIndex;

  const activeTabId = `${uid}-tab-${mode}`;
  const panelId = `${uid}-panel-${mode}`;

  return (
    <section
      data-testid="active-do-stage"
      data-do-mode={mode}
      aria-label="Interactive Active Practice & Common Traps"
      className="flex h-full min-w-0 flex-col gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
    >
      {/* Tab Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div
          role="tablist"
          aria-label="Active practice modes"
          className="flex flex-wrap items-center gap-1"
        >
          {MODE_TABS.map((tab, idx) => {
            const selected = mode === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`${uid}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${uid}-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setMode(tab.id)}
                onKeyDown={(ev) => handleTabKeyDown(ev, idx)}
                className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  selected
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                    : "border-[var(--border-control)] bg-[var(--bg-inset)] text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                }`}
              >
                <TabIcon kind={tab.icon} />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 font-mono-code text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
          Depth: {depth}
        </span>
      </div>

      {/* Tab Panel Body */}
      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={activeTabId}
        className="min-w-0 flex-1 space-y-3"
      >
        {/* MODE 1: PREDICT */}
        {mode === "predict" ? (
          <div className="space-y-3">
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[var(--ink-secondary)]">
                <span>Predict Next Step · 1-Click Retrieval Check</span>
                <span className="font-mono-code text-[var(--ink-muted)]">
                  Rule: <RichCodeProse text={prompts.predict.ruleAnchor} />
                </span>
              </div>
              <p className="mt-1.5 text-sm font-semibold leading-snug text-[var(--ink-primary)]">
                <RichCodeProse text={prompts.predict.prompt} />
              </p>
              <pre className="mt-2 overflow-x-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 font-mono-code text-xs text-[var(--ink-primary)]">
                {prompts.predict.contextSnippet}
              </pre>
              {depth === "beginner" ? (
                <p className="mt-2 text-xs text-[var(--ink-secondary)]">
                  <Lightbulb className="mr-1 inline size-3.5 text-[var(--accent-compare-ink)]" aria-hidden="true" />
                  Beginner tip: rule out options that skip a boundary check or repeat work across every pair.
                </p>
              ) : depth === "deep" ? (
                <p className="mt-2 text-xs text-[var(--ink-secondary)]">
                  Deep focus: verify which option preserves the loop invariant and target asymptotic bound.
                </p>
              ) : null}
            </div>

            <div
              role="radiogroup"
              aria-label="Choose what happens next"
              className="space-y-2"
            >
              {prompts.predict.options.map((opt, idx) => {
                const isSelected = selectedChoice === idx;
                const isRight = idx === prompts.predict.correctIndex;
                const showPass = isSelected && isRight;
                const showFail = isSelected && !isRight;
                const revealCorrect = selectedChoice !== null && !predictCorrect && isRight;

                let cardStyle =
                  "border-[var(--border-control)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)]";
                if (showPass || revealCorrect) {
                  cardStyle = "border-[var(--accent-success-ink)] bg-[var(--bg-inset)]";
                } else if (showFail) {
                  cardStyle = "border-[var(--accent-danger-ink)] bg-[var(--bg-inset)]";
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSelectedChoice(idx)}
                    onKeyDown={(ev) => {
                      if (ev.key === "ArrowDown" || ev.key === "ArrowRight") {
                        ev.preventDefault();
                        setSelectedChoice((idx + 1) % 3);
                      } else if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") {
                        ev.preventDefault();
                        setSelectedChoice((idx + 2) % 3);
                      }
                    }}
                    className={`flex w-full min-w-0 items-start gap-2.5 rounded-md border p-3 text-left text-xs leading-relaxed text-[var(--ink-primary)] transition-colors ${cardStyle}`}
                  >
                    <span className="mt-0.5 inline-flex shrink-0 items-center font-mono-code text-[11px] font-bold">
                      {showPass || revealCorrect ? (
                        <CheckCircle2
                          className="size-4 text-[var(--accent-success-ink)]"
                          aria-label="Correct option"
                        />
                      ) : showFail ? (
                        <XCircle
                          className="size-4 text-[var(--accent-danger-ink)]"
                          aria-label="Incorrect option"
                        />
                      ) : (
                        <span className="inline-flex size-4 items-center justify-center rounded-full border border-[var(--border-control)] text-[10px] text-[var(--ink-secondary)]">
                          {String.fromCharCode(65 + idx)}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <RichCodeProse text={opt} />
                    </span>
                  </button>
                );
              })}
            </div>

            <div aria-live="polite" className="min-h-[44px]">
              {selectedChoice !== null ? (
                <div
                  className={`flex flex-wrap items-start justify-between gap-2 rounded-md border p-3 text-xs ${
                    predictCorrect
                      ? "border-[var(--accent-success-ink)] bg-[var(--bg-inset)]"
                      : "border-[var(--accent-danger-ink)] bg-[var(--bg-inset)]"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div
                      className={`inline-flex items-center gap-1.5 font-mono-code text-xs font-bold ${
                        predictCorrect
                          ? "text-[var(--accent-success-ink)]"
                          : "text-[var(--accent-danger-ink)]"
                      }`}
                    >
                      {predictCorrect ? (
                        <>
                          <CheckCircle2 className="size-4" aria-hidden="true" />
                          <span>[OK] Spot-on prediction</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="size-4" aria-hidden="true" />
                          <span>[TRY AGAIN] Option {String.fromCharCode(65 + prompts.predict.correctIndex)} is optimal</span>
                        </>
                      )}
                    </div>
                    <p className="text-[var(--ink-primary)]">
                      <RichCodeProse text={prompts.predict.explanation} />
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedChoice(null)}
                    className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                  >
                    <RotateCcw className="size-3" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* MODE 2: BE THE COMPUTER */}
        {mode === "be_the_computer" ? (
          <div className="space-y-3">
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
              <div className="font-mono-code text-[11px] font-semibold text-[var(--ink-secondary)]">
                Be the Computer · Manual Execution Check
              </div>
              <p className="mt-1.5 text-sm font-semibold leading-snug text-[var(--ink-primary)]">
                <RichCodeProse text={prompts.beTheComputer.prompt} />
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    Input Sample
                  </div>
                  <div className="mt-0.5 break-words font-mono-code text-xs text-[var(--ink-primary)]">
                    {prompts.beTheComputer.inputDisplay}
                  </div>
                </div>
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    Trace Context
                  </div>
                  <div className="mt-0.5 break-words font-mono-code text-xs text-[var(--ink-primary)]">
                    {prompts.beTheComputer.codeContext}
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={handleCheckBtc} className="space-y-2.5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor={`${uid}-btc-input`}
                    className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    Your mental output ({prompts.beTheComputer.inputKind})
                  </label>
                  <input
                    id={`${uid}-btc-input`}
                    type="text"
                    value={btcInput}
                    onChange={(ev) => {
                      setBtcInput(ev.target.value);
                      if (btcSubmitted !== null) setBtcSubmitted(null);
                    }}
                    placeholder={prompts.beTheComputer.placeholder}
                    className="w-full min-h-[36px] rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono-code text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="min-h-[36px] rounded-md bg-[var(--accent-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-primary-ink)] hover:opacity-95"
                  >
                    Check Answer
                  </button>
                  <button
                    type="button"
                    aria-expanded={showHint}
                    onClick={() => setShowHint((h) => !h)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                  >
                    <HelpCircle className="size-3.5" aria-hidden="true" />
                    <span>{showHint ? "Hide Hint" : "Show Hint"}</span>
                  </button>
                </div>
              </div>
            </form>

            {showHint ? (
              <div className="rounded-md border border-[var(--accent-compare-ink)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--ink-primary)]">
                <span className="mr-1.5 font-mono-code font-bold text-[var(--accent-compare-ink)]">[HINT]</span>
                <RichCodeProse text={prompts.beTheComputer.hint} />
              </div>
            ) : null}

            <div aria-live="polite" className="min-h-[44px]">
              {btcSubmitted !== null ? (
                <div
                  className={`rounded-md border p-3 text-xs ${
                    btcSubmitted
                      ? "border-[var(--accent-success-ink)] bg-[var(--bg-inset)]"
                      : "border-[var(--accent-danger-ink)] bg-[var(--bg-inset)]"
                  }`}
                >
                  <div
                    className={`inline-flex items-center gap-1.5 font-mono-code text-xs font-bold ${
                      btcSubmitted
                        ? "text-[var(--accent-success-ink)]"
                        : "text-[var(--accent-danger-ink)]"
                    }`}
                  >
                    {btcSubmitted ? (
                      <>
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        <span>[OK] Exact match: {prompts.beTheComputer.expectedAnswer}</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="size-4" aria-hidden="true" />
                        <span>[NOT YET] Expected {prompts.beTheComputer.expectedAnswer}</span>
                      </>
                    )}
                  </div>
                  <p className="mt-1 text-[var(--ink-primary)]">
                    <RichCodeProse text={prompts.beTheComputer.explanation} />
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* MODE 3: PARSONS */}
        {mode === "parsons" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[var(--ink-primary)]">
                  <RichCodeProse text={prompts.parsons.prompt} />
                </div>
                <p className="text-[11px] text-[var(--ink-secondary)]">
                  Use Move Up / Move Down buttons (keyboard & mobile friendly). Indent guides preserve Python scope depth.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={resetParsons}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  <span>Reset Shuffle</span>
                </button>
                <button
                  type="button"
                  onClick={checkParsons}
                  className="min-h-[30px] rounded bg-[var(--accent-primary)] px-3 py-1 text-xs font-semibold text-[var(--accent-primary-ink)] hover:opacity-95"
                >
                  Check Order
                </button>
              </div>
            </div>

            <ol className="space-y-2" aria-label="Reorderable Python code blocks">
              {parsonsOrder.map((blockId, idx) => {
                const block = blockById.get(blockId);
                if (!block) return null;
                const feedback = parsonsResult?.lineFeedback[idx];
                const borderClass = feedback
                  ? feedback.ok
                    ? "border-[var(--accent-success-ink)]"
                    : "border-[var(--accent-danger-ink)]"
                  : "border-[var(--border-subtle)]";

                return (
                  <li
                    key={block.id}
                    className={`flex flex-col gap-2 rounded-md border bg-[var(--bg-inset)] p-2.5 sm:flex-row sm:items-center ${borderClass}`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <span className="mt-0.5 inline-flex shrink-0 flex-col items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-code text-[10px] font-bold tabular-nums text-[var(--ink-secondary)]">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 pb-1">
                          <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0 font-mono-code text-[10px] text-[var(--ink-muted)]">
                            indent {block.indent}
                          </span>
                          {block.subgoalLabel && depth !== "deep" ? (
                            <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                              <RichCodeProse text={block.subgoalLabel} />
                            </span>
                          ) : null}
                          {feedback ? (
                            <span
                              className={`inline-flex items-center gap-1 font-mono-code text-[10px] font-bold ${
                                feedback.ok
                                  ? "text-[var(--accent-success-ink)]"
                                  : "text-[var(--accent-danger-ink)]"
                              }`}
                            >
                              {feedback.ok ? (
                                <>
                                  <CheckCircle2 className="size-3" aria-hidden="true" />
                                  <span>OK · Slot #{idx + 1}</span>
                                </>
                              ) : (
                                <>
                                  <XCircle className="size-3" aria-hidden="true" />
                                  <span>Slot #{idx + 1} (expects #{feedback.expectedPosition + 1})</span>
                                </>
                              )}
                            </span>
                          ) : null}
                        </div>
                        <pre
                          className="overflow-x-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pr-2 font-mono-code text-xs leading-snug text-[var(--ink-primary)]"
                          style={{ paddingLeft: `${10 + block.indent * 18}px` }}
                        >
                          {block.code}
                        </pre>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 self-end sm:self-center">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveParsonsBlock(idx, -1)}
                        aria-label={`Move block ${idx + 1} up`}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ArrowUp className="size-3.5" aria-hidden="true" />
                        <span className="hidden md:inline">Move Up</span>
                      </button>
                      <button
                        type="button"
                        disabled={idx === parsonsOrder.length - 1}
                        onClick={() => moveParsonsBlock(idx, 1)}
                        aria-label={`Move block ${idx + 1} down`}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ArrowDown className="size-3.5" aria-hidden="true" />
                        <span className="hidden md:inline">Move Down</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>

            <div aria-live="polite" className="min-h-[36px]">
              {parsonsResult ? (
                <div
                  className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold ${
                    parsonsResult.passed
                      ? "border-[var(--accent-success-ink)] bg-[var(--bg-inset)] text-[var(--accent-success-ink)]"
                      : "border-[var(--accent-danger-ink)] bg-[var(--bg-inset)] text-[var(--accent-danger-ink)]"
                  }`}
                >
                  {parsonsResult.passed ? (
                    <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="size-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{parsonsResult.message}</span>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* MODE 4: COMMON TRAPS DIFF */}
        {mode === "traps" && currentTrap ? (
          <div className="space-y-3">
            {trapDiffs.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Select common trap">
                {trapDiffs.map((trap, idx) => (
                  <button
                    key={trap.id}
                    type="button"
                    aria-pressed={idx === validTrapIdx}
                    onClick={() => setActiveTrapIdx(idx)}
                    className={`min-h-[28px] rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      idx === validTrapIdx
                        ? "border-[var(--accent-primary)] bg-[var(--bg-inset)] text-[var(--ink-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-control)]"
                    }`}
                  >
                    Trap {idx + 1}: <RichCodeProse text={trap.title.replace(/^Robot [A-Z]\s*\((.+)\)$/, "$1")} />
                  </button>
                ))}
              </div>
            ) : null}

            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs">
              <span className="font-mono-code font-bold text-[var(--accent-compare-ink)]">[RULE]</span>{" "}
              <span className="font-semibold text-[var(--ink-primary)]">
                <RichCodeProse text={currentTrap.ruleClause} />
              </span>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2">
              {/* Red Buggy Trap Card */}
              <article className="flex min-w-0 flex-col rounded-md border border-[var(--accent-danger-ink)] bg-[var(--bg-inset)] p-3">
                <div className="flex items-center gap-1.5 font-mono-code text-xs font-bold text-[var(--accent-danger-ink)]">
                  <XCircle className="size-4 shrink-0" aria-hidden="true" />
                  <span>Buggy Trap · <RichCodeProse text={currentTrap.title} /></span>
                </div>
                <p className="mt-1.5 text-xs text-[var(--ink-primary)]">
                  <RichCodeProse text={currentTrap.buggySummary} />
                </p>
                <pre className="mt-2 flex-1 overflow-x-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 font-mono-code text-[11px] leading-relaxed text-[var(--ink-primary)]">
                  {currentTrap.buggyCode}
                </pre>
                <p className="mt-2 text-xs text-[var(--ink-secondary)]">
                  <span className="font-semibold text-[var(--accent-danger-ink)]">Why it breaks: </span>
                  <RichCodeProse text={currentTrap.whyWrong} />
                </p>
              </article>

              {/* Emerald Valid Fix Card */}
              <article className="flex min-w-0 flex-col rounded-md border border-[var(--accent-success-ink)] bg-[var(--bg-inset)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-mono-code text-xs font-bold text-[var(--accent-success-ink)]">
                    <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                    <span>Valid Fix · Optimal Invariant</span>
                  </div>
                  {onLoadFixCode ? (
                    <button
                      type="button"
                      onClick={() => onLoadFixCode(currentTrap.fixCode)}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary-ink)] hover:opacity-95"
                    >
                      <Code2 className="size-3.5" aria-hidden="true" />
                      <span>Load Fix in Editor</span>
                    </button>
                  ) : null}
                </div>
                <p className="mt-1.5 text-xs text-[var(--ink-primary)]">
                  <RichCodeProse text={currentTrap.fixSummary} />
                </p>
                <pre className="mt-2 flex-1 overflow-x-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 font-mono-code text-[11px] leading-relaxed text-[var(--ink-primary)]">
                  {currentTrap.fixCode}
                </pre>
              </article>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/**
 * Interactive Active-Do & Common Traps Diff stage supporting Predict, Be the Computer,
 * keyboard-accessible Parsons ordering, and side-by-side Red-vs-Emerald misconception diffs.
 */
export function ActiveDoStage(props: ActiveDoStageProps) {
  return <ActiveDoStageInner key={props.problem.id} {...props} />;
}
