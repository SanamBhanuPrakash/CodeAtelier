"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Compass,
  Eye,
  FlaskConical,
  Lock,
  Maximize2,
  Minimize2,
  PlusCircle,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { RichCodeProse, stripProseMarkers } from "@/components/ui/RichCodeProse";
import { GLOSSARY_ENTRIES } from "@/lib/dictionary";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { ProbeRunResultSchema, WorkbenchProblem } from "@/lib/schemas";
import { SEMANTIC_MARKERS } from "@/lib/viz-tokens";
import type { z } from "zod";
import type { SubgoalRange } from "./CodeEditor";
import type { VoiceMode } from "./VisualInspector";

export type ProbeRunResult = z.infer<typeof ProbeRunResultSchema>;
export type StatementRegister = "story" | "plain" | "original";

export interface StatementAndProbePaneProps {
  problem: WorkbenchProblem;
  voice: VoiceMode;
  register: StatementRegister;
  onChangeRegister: (reg: StatementRegister) => void;
  onRunProbe: (probeArgsJson: string) => Promise<void>;
  probeLoading: boolean;
  probeResult: ProbeRunResult | null;
  onConfirmRevealSolution: () => void;
  onLoadSolutionCode: (code: string) => void;
  onHoverSubgoalRange: (range: SubgoalRange | undefined) => void;
  onCreateByopProblem: (input: { rawStatement: string; sampleCode: string; title: string }) => Promise<void>;
  byopBusy: boolean;
  byopStatusMsg: string | null;
  initialSubTab?: "decode" | "probe" | "solution" | "byop" | undefined;
  theme?: "light" | "dark" | undefined;
  isMaximized?: boolean | undefined;
  onToggleMaximize?: (() => void) | undefined;
  onCloseSheet?: (() => void) | undefined;
}

const DIFFICULTY_PILLS: Record<WorkbenchProblem["difficulty"], string> = {
  easy: "border-[var(--accent-success)]/45 bg-[var(--accent-success)]/10 text-[var(--accent-success-cta)] dark:text-[var(--accent-success)]",
  medium: "border-[var(--accent-compare)]/45 bg-[var(--accent-compare)]/10 text-[var(--accent-compare-ink)]",
  hard: "border-[var(--accent-danger)]/45 bg-[var(--accent-danger)]/10 text-[var(--accent-danger-ink)]",
};

const SOLUTION_TIER_META: Record<
  "brute" | "better" | "best",
  { label: string; badgeClass: string }
> = {
  brute: {
    label: "Brute Force",
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--ink-secondary)]",
  },
  better: {
    label: "Better",
    badgeClass: "border-[var(--accent-compare)]/45 bg-[var(--accent-compare)]/12 text-[var(--accent-compare-ink)]",
  },
  best: {
    label: "Optimal",
    badgeClass: "border-[var(--accent-success)]/45 bg-[var(--accent-success)]/12 text-[var(--accent-success)]",
  },
};

export function StatementAndProbePane({
  problem,
  voice,
  register,
  onChangeRegister,
  onRunProbe,
  probeLoading,
  probeResult,
  onConfirmRevealSolution,
  onLoadSolutionCode,
  onHoverSubgoalRange,
  onCreateByopProblem,
  byopBusy,
  byopStatusMsg,
  initialSubTab = "decode",
  isMaximized = false,
  onToggleMaximize,
  onCloseSheet,
}: StatementAndProbePaneProps) {
  const [subTab, setSubTab] = useState<"decode" | "probe" | "solution" | "byop">(initialSubTab);
  const [hoveredRuleId, setHoveredRuleId] = useState<string | null>(null);
  const [pinnedRuleId, setPinnedRuleId] = useState<string | null>(null);
  const activeRuleId = hoveredRuleId ?? pinnedRuleId;
  const [probeArgsInput, setProbeArgsInput] = useState<string>(() =>
    JSON.stringify(problem.examples[0]?.input ?? [])
  );
  const [prevProblemId, setPrevProblemId] = useState<string>(problem.id);

  // Sync probe input default cleanly whenever switching active problem without extra effect loop
  if (problem.id !== prevProblemId) {
    setPrevProblemId(problem.id);
    setProbeArgsInput(JSON.stringify(problem.examples[0]?.input ?? []));
    setHoveredRuleId(null);
    setPinnedRuleId(null);
  }

  // BYOP form state (uncontrolled DOM defaults prevent SSR->hydration input loss)
  const [byopTitle, setByopTitle] = useState("");
  const [byopStatement, setByopStatement] = useState("");
  const [byopStarter, setByopStarter] = useState("");
  const byopTitleRef = useRef<HTMLInputElement | null>(null);
  const byopStatementRef = useRef<HTMLTextAreaElement | null>(null);
  const byopStarterRef = useRef<HTMLTextAreaElement | null>(null);
  const [confirmUnlockModal, setConfirmUnlockModal] = useState(false);

  useEffect(() => {
    if (subTab !== "byop") return;
    if (byopTitleRef.current?.value && byopTitleRef.current.value !== byopTitle) {
      setByopTitle(byopTitleRef.current.value);
    }
    if (byopStatementRef.current?.value && byopStatementRef.current.value !== byopStatement) {
      setByopStatement(byopStatementRef.current.value);
    }
    if (byopStarterRef.current?.value && byopStarterRef.current.value !== byopStarter) {
      setByopStarter(byopStarterRef.current.value);
    }
  }, [subTab, byopTitle, byopStatement, byopStarter]);

  const activeTokens = useMemo(() => {
    if (!activeRuleId || !problem.asked) return [];
    const found = problem.asked.hiddenRules.find((r) => r.id === activeRuleId);
    return found ? found.highlightExampleTokens : [];
  }, [activeRuleId, problem.asked]);

  const matchedGlossary = useMemo(() => {
    const terms = problem.asked?.glossaryWords ?? [];
    return GLOSSARY_ENTRIES.filter((entry) =>
      terms.some((w) => w.toLowerCase() === entry.term.toLowerCase())
    );
  }, [problem.asked]);

  const intuitionSummary = useMemo(() => {
    const bestSol = problem.solutions[problem.solutions.length - 1];
    if (problem.oneLiner) return problem.oneLiner;
    if (bestSol) {
      return voice === "story" ? bestSol.complexity.story : bestSol.complexity.plain;
    }
    return problem.statement
      ? voice === "story"
        ? problem.statement.story
        : problem.statement.plain
      : problem.rawStatement.slice(0, 220);
  }, [problem, voice]);

  return (
    <section
      aria-label="Statement Decoder and Comprehension Validation"
      className="flex h-full flex-col overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      {/* Crisp 4-Tab Navigation Strip */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 pt-1.5">
        <div
          className="flex items-center gap-1 overflow-x-auto"
          role="tablist"
          aria-label="Problem pane sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "decode"}
            onClick={() => setSubTab("decode")}
            className={`whitespace-nowrap rounded-t-md border border-b-0 px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === "decode"
                ? "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)]"
                : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            Decode
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "probe"}
            onClick={() => setSubTab("probe")}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-t-md border border-b-0 px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === "probe"
                ? "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)]"
                : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Probe</span>
            {problem.chaffs.length > 0 ? (
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 font-mono-code text-[10px] text-[var(--ink-secondary)]">
                {problem.chaffs.length}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "solution"}
            onClick={() => setSubTab("solution")}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-t-md border border-b-0 px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === "solution"
                ? "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)]"
                : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            {!problem.solutionRevealed ? (
              <Lock className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Eye className="h-3 w-3" aria-hidden="true" />
            )}
            <span>Solution</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "byop"}
            onClick={() => setSubTab("byop")}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-t-md border border-b-0 px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === "byop"
                ? "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)]"
                : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>BYOP</span>
          </button>
        </div>

        <div className="mb-1 flex items-center gap-1">
          {onToggleMaximize ? (
            <button
              type="button"
              onClick={onToggleMaximize}
              aria-label={isMaximized ? "Restore Problem Brief" : "Maximize Problem Brief"}
              title={isMaximized ? "Restore windows (Esc)" : "Full screen Problem Brief"}
              className="btn-tactile rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)]"
            >
              {isMaximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          ) : null}
          {onCloseSheet ? (
            <button
              type="button"
              onClick={onCloseSheet}
              aria-label="Close Problem Sheet"
              className="btn-tactile rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        {subTab === "decode" ? (
          <>
            {/* Problem Header + Story/Plain/Original Segmented Register */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
                  <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 font-semibold text-[var(--ink-primary)]">
                    {problem.patternTag}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                      DIFFICULTY_PILLS[problem.difficulty]
                    }`}
                  >
                    {problem.difficulty}
                  </span>
                  <span className="text-[var(--ink-muted)]">· {problem.sourceRef}</span>
                </div>

                <div
                  className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-xs"
                  role="group"
                  aria-label="Statement voice register"
                >
                  {(["story", "plain", "original"] as const).map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      aria-pressed={register === reg}
                      onClick={() => onChangeRegister(reg)}
                      className={`rounded px-2 py-1 text-[11px] font-semibold capitalize transition-colors ${
                        register === reg
                          ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                          : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      {reg}
                    </button>
                  ))}
                </div>
              </div>

              <h2 className="font-display text-[20px] leading-snug font-semibold text-[var(--ink-primary)]">
                {problem.title}
              </h2>

              <div className="prose-comfort font-reading max-w-[65ch] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-[14.5px] leading-relaxed text-[var(--ink-primary)]">
                {register === "story" && problem.statement ? (
                  <div className="space-y-2.5">
                    <p>
                      <RichCodeProse text={problem.statement.story} />
                    </p>
                    <div className="rounded-md border border-[var(--accent-compare)]/45 bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--ink-primary)]">
                      <strong className="text-[var(--accent-compare-ink)]">Where this analogy breaks: </strong>
                      <RichCodeProse text={problem.statement.breaks} />
                    </div>
                  </div>
                ) : register === "plain" && problem.statement ? (
                  <p>
                    <RichCodeProse text={problem.statement.plain} />
                  </p>
                ) : (
                  <div className="space-y-1.5 whitespace-pre-wrap">
                    <RichCodeProse text={problem.rawStatement} />
                  </div>
                )}
              </div>
            </div>

            {/* Pattern Intuition Card (Lightweight — Heavy Visuals Live in Stage Pane) */}
            <div
              data-testid="pattern-intuition-card"
              className="max-w-[65ch] space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  <Compass className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Pattern Intuition</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5 font-mono-code text-[11px]">
                  {problem.timeTarget ? (
                    <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--accent-primary)]">
                      Time: <RichCodeProse text={problem.timeTarget} />
                    </span>
                  ) : null}
                  {problem.spaceTarget ? (
                    <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--accent-memory)]">
                      Space: <RichCodeProse text={problem.spaceTarget} />
                    </span>
                  ) : null}
                </div>
              </div>
              <p className="prose-comfort font-reading text-xs leading-relaxed text-[var(--ink-primary)]">
                <RichCodeProse text={intuitionSummary} />
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Switch between 2D Flow, Particle Field, Paper-CAD, Packet Net &amp; 3D Rigs in the Stage pane on the right.
              </p>
            </div>

            {/* Constraint X-Ray */}
            {problem.asked ? (
              <div className="max-w-[65ch] space-y-2.5" data-testid="constraint-xray">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Constraint X-Ray (Hover or click a rule to highlight worked examples)
                </h3>
                <div className="grid grid-cols-1 gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 text-xs">
                  <div>
                    <strong className="text-[var(--ink-primary)]">In: </strong>
                    <span className="font-mono-code text-[var(--ink-secondary)]">
                      <RichCodeProse text={problem.asked.inputShape} />
                    </span>
                  </div>
                  <div>
                    <strong className="text-[var(--ink-primary)]">Out: </strong>
                    <span className="font-mono-code text-[var(--ink-secondary)]">
                      <RichCodeProse text={problem.asked.outputShape} />
                    </span>
                  </div>
                </div>

                {problem.asked.hiddenRules.length > 0 ? (
                  <div className="space-y-1.5">
                    {problem.asked.hiddenRules.map((rule) => {
                      const active = activeRuleId === rule.id;
                      return (
                        <button
                          key={rule.id}
                          type="button"
                          onMouseEnter={() => setHoveredRuleId(rule.id)}
                          onMouseLeave={() => setHoveredRuleId(null)}
                          onFocus={() => setHoveredRuleId(rule.id)}
                          onBlur={() => setHoveredRuleId(null)}
                          onClick={() => setPinnedRuleId((prev) => (prev === rule.id ? null : rule.id))}
                          className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors ${
                            active
                              ? "border-[var(--accent-compare)] bg-[var(--bg-inset)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-control)]"
                          }`}
                        >
                          <div className="font-semibold text-[var(--ink-primary)]">
                            &ldquo;<RichCodeProse text={rule.clause} highlightTokens={activeTokens} />&rdquo;
                          </div>
                          <div className="mt-1 text-[var(--ink-secondary)]">
                            <RichCodeProse
                              text={voice === "story" ? rule.storyExplain : rule.plainExplain}
                              highlightTokens={activeTokens}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Worked Examples */}
            {problem.examples.length > 0 ? (
              <div className="max-w-[65ch] space-y-2" data-testid="worked-examples">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Worked Examples
                </h3>
                <div className="space-y-2">
                  {problem.examples.map((ex, i) => {
                    const inputLine = ex.input.map((v) => formatTaggedPyValue(v)).join(", ");
                    const expectedLine = formatTaggedPyValue(ex.expected);
                    return (
                      <div
                        key={ex.id}
                        className="space-y-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-xs"
                      >
                        <div className="font-semibold text-[var(--ink-primary)]">
                          Example {i + 1} {ex.label ? `· ${ex.label}` : ""}
                        </div>
                        <div className="font-mono-code text-[var(--ink-primary)]">
                          Input: <RichCodeProse text={inputLine} highlightTokens={activeTokens} />
                        </div>
                        <div className="font-mono-code font-semibold text-[var(--accent-success)]">
                          Output: <RichCodeProse text={expectedLine} highlightTokens={activeTokens} />
                        </div>
                        {ex.explanationPlain ? (
                          <div className="pt-0.5 text-[var(--ink-secondary)]">
                            <RichCodeProse text={ex.explanationPlain} highlightTokens={activeTokens} />
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Contextual Glossary */}
            {matchedGlossary.length > 0 ? (
              <div className="max-w-[65ch] space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Plain-English Glossary</span>
                </div>
                <div className="space-y-1.5">
                  {matchedGlossary.map((g) => (
                    <details
                      key={g.term}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 text-xs"
                    >
                      <summary className="cursor-pointer font-semibold capitalize text-[var(--ink-primary)]">
                        {g.term}
                      </summary>
                      <p className="mt-1.5 text-[var(--ink-primary)]">
                        <RichCodeProse text={voice === "story" ? g.story : g.plain} />
                      </p>
                      <p className="mt-1 font-mono-code text-[11px] text-[var(--ink-secondary)]">
                        <RichCodeProse text={g.example} />
                      </p>
                    </details>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Concise Follow-Ups & Next Connected Problems */}
            {(problem.followUps && problem.followUps.length > 0) ||
            (problem.relatedProblemIds && problem.relatedProblemIds.length > 0) ? (
              <div
                data-testid="followups-panel"
                className="max-w-[65ch] space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3"
              >
                {problem.relatedProblemIds && problem.relatedProblemIds.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Next Connected Problems
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {problem.relatedProblemIds.map((relId) => (
                        <Link
                          key={relId}
                          href={`/solve/${relId}`}
                          className="rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)] hover:border-[var(--accent-primary)]"
                        >
                          {relId}
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}

                {problem.followUps && problem.followUps.length > 0 ? (
                  <div className="space-y-1 pt-0.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Interview Follow-Ups
                    </div>
                    <ul className="list-disc space-y-1 pl-4 text-xs text-[var(--ink-primary)]">
                      {problem.followUps.map((fq) => (
                        <li key={fq}>
                          <RichCodeProse text={fq} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}

        {subTab === "probe" ? (
          <div className="max-w-[65ch] space-y-3" data-testid="probe-panel">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                  Probe-and-Catch Prompt Comprehension
                </h3>
                <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 font-mono-code text-[10px] text-[var(--ink-secondary)]">
                  {problem.chaffs.length} mutants · {problem.hiddenTests.length} hidden cases
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                Send a custom input tuple (JSON array of arguments) to the true reference function and buggy Chaff
                mutants inside Pyodide. Expose hidden prompt misreadings before writing code.
              </p>
            </div>

            {problem.chaffs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-control)] p-4 text-xs text-[var(--ink-secondary)]">
                This problem has no Chaff mutant robots attached yet (or runs as an interactive script). You can test
                your understanding by tracing sample runs or running the full test suite.
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <label htmlFor="probe-args-input" className="block text-xs font-semibold text-[var(--ink-primary)]">
                    Probe arguments (JSON array matching function parameters)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {problem.examples.slice(0, 5).map((ex, i) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => setProbeArgsInput(JSON.stringify(ex.input))}
                        className="rounded border border-[var(--border-control)] bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                      >
                        Preset #{i + 1}: {ex.label ?? ex.id}
                      </button>
                    ))}
                  </div>
                  <textarea
                    id="probe-args-input"
                    rows={2}
                    value={probeArgsInput}
                    onChange={(e) => setProbeArgsInput(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2 font-mono-code text-xs text-[var(--ink-primary)]"
                  />
                  <button
                    type="button"
                    disabled={probeLoading}
                    onClick={() => void onRunProbe(probeArgsInput)}
                    className="btn-tactile inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-primary-ink)] disabled:opacity-50"
                  >
                    <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{probeLoading ? "Probing mutants..." : "Run Probe on Mutant Robots"}</span>
                  </button>
                </div>

                {probeResult ? (
                  <div className="space-y-2" data-testid="probe-outcomes">
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 text-xs">
                      <strong className="text-[var(--ink-primary)]">Reference (&ldquo;Wheat&rdquo;) Output: </strong>
                      {probeResult.wheatError ? (
                        <span className="font-mono-code text-[var(--accent-danger-ink)]">
                          {probeResult.wheatError}
                        </span>
                      ) : (
                        <span className="font-mono-code font-bold text-[var(--accent-success)]">
                          {formatTaggedPyValue(probeResult.wheatOutput)}
                        </span>
                      )}
                    </div>

                    {probeResult.chaffOutcomes.map((chaff) => (
                      <div
                        key={chaff.chaffId}
                        className={`space-y-1 rounded-lg border p-2.5 text-xs ${
                          chaff.caught
                            ? "border-[var(--accent-success)]/60 bg-[var(--bg-canvas)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--ink-primary)]">{chaff.name}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              chaff.caught
                                ? "bg-[var(--accent-success-cta)] text-white"
                                : "border border-[var(--border-control)] bg-[var(--bg-inset)] text-[var(--ink-secondary)]"
                            }`}
                          >
                            {chaff.caught
                              ? `${SEMANTIC_MARKERS.success.glyph} ${SEMANTIC_MARKERS.success.badge} CAUGHT`
                              : "Agreed with Wheat"}
                          </span>
                        </div>
                        <div className="font-mono-code text-[11px] text-[var(--ink-secondary)]">
                          {chaff.exceptionType
                            ? `Raised ${chaff.exceptionType}`
                            : `Returned ${formatTaggedPyValue(chaff.output)}`}
                        </div>
                        {chaff.caught ? (
                          <p className="text-[var(--ink-primary)]">
                            <RichCodeProse
                              text={voice === "story" ? chaff.whyCaughtStory : chaff.whyCaughtPlain}
                            />
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {subTab === "solution" ? (
          <div className="max-w-[65ch] space-y-3" data-testid="solution-panel">
            {!problem.solutionRevealed ? (
              <div className="space-y-3 rounded-lg border border-[var(--border-control)] bg-[var(--bg-inset)] p-4">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-compare)]" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-bold text-[var(--ink-primary)]">Deliberate Solution Gate</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      Inspecting the reference solution before attempting your own weakens recall on Day-3 unseen
                      inputs. Confirm explicitly if you want to reveal reference approaches now.
                    </p>
                  </div>
                </div>

                {!confirmUnlockModal ? (
                  <button
                    type="button"
                    onClick={() => setConfirmUnlockModal(true)}
                    className="btn-tactile rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                  >
                    Reveal Reference Solution...
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmUnlockModal(false);
                        onConfirmRevealSolution();
                      }}
                      className="btn-tactile rounded-md bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-primary-ink)]"
                    >
                      Yes, unlock Reference Solution
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmUnlockModal(false)}
                      className="btn-tactile rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--ink-primary)]"
                    >
                      Keep trying first
                    </button>
                  </div>
                )}
              </div>
            ) : problem.solutions.length === 0 ? (
              <p className="text-xs text-[var(--ink-secondary)]">
                No curated reference solution attached to this custom BYOP problem.
              </p>
            ) : (
              <div className="space-y-4">
                {problem.solutions.map((sol, idx) => {
                  const tierMeta = SOLUTION_TIER_META[sol.level];
                  return (
                    <div
                      key={`${sol.level}-${idx}`}
                      className="space-y-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded border px-2 py-0.5 text-[11px] font-bold uppercase ${tierMeta.badgeClass}`}
                          >
                            {tierMeta.label}
                          </span>
                          <span className="font-mono-code text-[11px] text-[var(--ink-secondary)]">
                            <RichCodeProse text={`${sol.complexity.time} time · ${sol.complexity.space} space`} />
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onLoadSolutionCode(sol.cleanCode)}
                          className="btn-tactile rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                        >
                          Load into Editor
                        </button>
                      </div>

                      <p className="prose-comfort font-reading text-xs leading-relaxed text-[var(--ink-primary)]">
                        <RichCodeProse
                          text={voice === "story" ? sol.complexity.story : sol.complexity.plain}
                        />
                      </p>

                      {sol.subgoals.length > 0 ? (
                        <div className="space-y-1">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                            Subgoal Milestones (hover to highlight lines)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {sol.subgoals.map((sg) => (
                              <span
                                key={sg.label}
                                onMouseEnter={() =>
                                  onHoverSubgoalRange({ startLine: sg.startLine, endLine: sg.endLine })
                                }
                                onMouseLeave={() => onHoverSubgoalRange(undefined)}
                                title={stripProseMarkers(voice === "story" ? sg.storyWhy : sg.plainWhy)}
                                className="cursor-default rounded border border-[var(--accent-primary)]/45 bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)]"
                              >
                                L{sg.startLine}–L{sg.endLine}: {sg.label}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      <pre className="overflow-x-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 font-mono-code text-xs text-[var(--ink-primary)]">
                        {sol.cleanCode}
                      </pre>
                    </div>
                  );
                })}

                {(problem.followUps && problem.followUps.length > 0) ||
                (problem.relatedProblemIds && problem.relatedProblemIds.length > 0) ? (
                  <div
                    data-testid="followups-panel"
                    className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3"
                  >
                    {problem.followUps && problem.followUps.length > 0 ? (
                      <div className="space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          Interview Follow-Ups
                        </div>
                        <ul className="list-disc space-y-1 pl-4 text-xs text-[var(--ink-primary)]">
                          {problem.followUps.map((fq) => (
                            <li key={fq}>
                              <RichCodeProse text={fq} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {problem.relatedProblemIds && problem.relatedProblemIds.length > 0 ? (
                      <div className="space-y-1 pt-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          Next Connected Problems
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {problem.relatedProblemIds.map((relId) => (
                            <Link
                              key={relId}
                              href={`/solve/${relId}`}
                              className="rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)] hover:border-[var(--accent-primary)]"
                            >
                              {relId}
                            </Link>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : null}

        {subTab === "byop" ? (
          <div className="max-w-[65ch] space-y-3" data-testid="byop-panel">
            <div>
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">Bring Your Own Problem (BYOP)</h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                Paste any LeetCode, textbook, or interview problem statement plus optional Python starter signature.
                Uses local Claude decoding when configured or deterministic offline parsing otherwise.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label htmlFor="byop-title" className="mb-1 block font-semibold text-[var(--ink-primary)]">
                  Title
                </label>
                <input
                  id="byop-title"
                  ref={byopTitleRef}
                  type="text"
                  defaultValue={byopTitle}
                  onChange={(e) => setByopTitle(e.target.value)}
                  placeholder="e.g., Contains Duplicate"
                  className="w-full rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[var(--ink-primary)]"
                />
              </div>

              <div>
                <label htmlFor="byop-statement" className="mb-1 block font-semibold text-[var(--ink-primary)]">
                  Raw Problem Statement
                </label>
                <textarea
                  id="byop-statement"
                  ref={byopStatementRef}
                  rows={5}
                  defaultValue={byopStatement}
                  onChange={(e) => setByopStatement(e.target.value)}
                  placeholder="Paste the full problem statement here..."
                  className="w-full rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2.5 text-[var(--ink-primary)]"
                />
              </div>

              <div>
                <label htmlFor="byop-starter" className="mb-1 block font-semibold text-[var(--ink-primary)]">
                  Starter Code /{" "}
                  <code className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1 py-0.5 font-mono-code text-[11px]">
                    class Solution:
                  </code>{" "}
                  (optional)
                </label>
                <textarea
                  id="byop-starter"
                  ref={byopStarterRef}
                  rows={4}
                  defaultValue={byopStarter}
                  onChange={(e) => setByopStarter(e.target.value)}
                  placeholder={"def solve(nums: list[int]) -> bool:\n    pass"}
                  className="w-full rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2.5 font-mono-code text-[var(--ink-primary)]"
                />
              </div>

              <button
                type="button"
                disabled={byopBusy || byopStatement.trim().length < 5}
                onClick={async () => {
                  const titleVal = (byopTitleRef.current?.value ?? byopTitle).trim() || "Custom Problem";
                  const stmtVal = (byopStatementRef.current?.value ?? byopStatement).trim();
                  const starterVal = byopStarterRef.current?.value ?? byopStarter;
                  await onCreateByopProblem({
                    title: titleVal,
                    rawStatement: stmtVal,
                    sampleCode: starterVal,
                  });
                  setSubTab("decode");
                }}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-primary-ink)] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{byopBusy ? "Decoding & creating..." : "Decode & Load Problem"}</span>
              </button>

              {byopStatusMsg ? (
                <p className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--ink-secondary)]">
                  <RichCodeProse text={byopStatusMsg} />
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
