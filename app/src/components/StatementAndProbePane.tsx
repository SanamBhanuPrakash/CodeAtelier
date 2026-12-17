"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, Eye, FlaskConical, Lock, Maximize2, Minimize2, PlusCircle, ShieldAlert, Sparkles } from "lucide-react";
import { GLOSSARY_ENTRIES } from "@/lib/dictionary";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { ProbeRunResultSchema, WorkbenchProblem } from "@/lib/schemas";
import type { z } from "zod";
import type { SubgoalRange } from "./CodeEditor";
import type { VoiceMode } from "./VisualInspector";
import { ProblemExplainerStage } from "./ProblemExplainerStage";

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
}

function renderHighlightedText(text: string, tokens: string[]): React.ReactNode {
  const cleanTokens = tokens.map((t) => t.trim()).filter((t) => t.length > 0);
  if (cleanTokens.length === 0) return text;
  const escaped = cleanTokens
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "g");
  const parts = text.split(re);
  return parts.map((part, idx) =>
    cleanTokens.includes(part) ? (
      <mark key={idx} className="constraint-token-highlight">
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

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
  theme = "light",
  isMaximized = false,
  onToggleMaximize,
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

  return (
    <section
      aria-label="Statement Decoder and Comprehension Validation"
      className="bezel-outer h-full flex flex-col"
    >
      <div className="bezel-inner flex-1 flex flex-col overflow-hidden">
      {/* Navigation tabs inside Left Pane */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--surface-2)] px-2 pt-1.5" role="tablist">
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "decode"}
            onClick={() => setSubTab("decode")}
            className={`rounded-t-md border border-b-0 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
              subTab === "decode"
                ? "border-[var(--line)] bg-[var(--surface)] text-[var(--ember)]"
                : "border-transparent text-[var(--ink-2)] hover:text-[var(--ink)]"
            }`}
          >
            Decode
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "probe"}
            onClick={() => setSubTab("probe")}
            className={`inline-flex items-center gap-1 rounded-t-md border border-b-0 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
              subTab === "probe"
                ? "border-[var(--line)] bg-[var(--surface)] text-[var(--ember)]"
                : "border-transparent text-[var(--ink-2)] hover:text-[var(--ink)]"
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span>Probe</span>
            {problem.chaffs.length > 0 ? (
              <span className="rounded-full bg-[var(--bg)] border border-[var(--line)] px-1.5 text-[10px]">
                {problem.chaffs.length}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "solution"}
            onClick={() => setSubTab("solution")}
            className={`inline-flex items-center gap-1 rounded-t-md border border-b-0 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
              subTab === "solution"
                ? "border-[var(--line)] bg-[var(--surface)] text-[var(--ember)]"
                : "border-transparent text-[var(--ink-2)] hover:text-[var(--ink)]"
            }`}
          >
            {!problem.solutionRevealed ? <Lock className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            <span>Solution</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "byop"}
            onClick={() => setSubTab("byop")}
            className={`inline-flex items-center gap-1 rounded-t-md border border-b-0 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
              subTab === "byop"
                ? "border-[var(--line)] bg-[var(--surface)] text-[var(--ember)]"
                : "border-transparent text-[var(--ink-2)] hover:text-[var(--ink)]"
            }`}
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>BYOP</span>
          </button>
        </div>
        {onToggleMaximize ? (
          <button
            type="button"
            onClick={onToggleMaximize}
            aria-label={isMaximized ? "Restore Problem Brief" : "Maximize Problem Brief"}
            title={isMaximized ? "Restore windows (Esc)" : "Full screen Problem Brief"}
            className="btn-tactile mb-1 rounded-lg border border-[var(--line-control)] bg-[var(--surface)] p-1 text-[var(--ink)] hover:border-[var(--ember)]"
          >
            {isMaximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {subTab === "decode" ? (
          <>
            {/* Problem Header + Story/Plain/Original Register */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-[var(--ink-2)]">
                  <span className="rounded bg-[var(--surface-2)] border border-[var(--line)] px-2 py-0.5 font-semibold text-[var(--ink)]">
                    {problem.patternTag}
                  </span>
                  <span className="uppercase font-semibold">{problem.difficulty}</span>
                  <span>· {problem.sourceRef}</span>
                </div>

                <div
                  className="inline-flex rounded-md border border-[var(--line-control)] bg-[var(--surface-2)] p-0.5 text-xs"
                  role="group"
                  aria-label="Statement voice register"
                >
                  {(["story", "plain", "original"] as const).map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => onChangeRegister(reg)}
                      className={`rounded px-2 py-1 font-semibold capitalize transition-colors ${
                        register === reg
                          ? "bg-[var(--ember-btn)] text-white"
                          : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {reg}
                    </button>
                  ))}
                </div>
              </div>

              <h2 className="font-display text-[22px] leading-snug font-semibold text-[var(--ink)]">
                {problem.title}
              </h2>

              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3 text-[15px] text-[var(--ink)] prose-comfort">
                {register === "story" && problem.statement ? (
                  <div className="space-y-2.5">
                    <p>{problem.statement.story}</p>
                    <div className="rounded border border-[var(--viz-compare)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--ink)]">
                      <strong className="text-[var(--viz-compare)]">Where this analogy breaks: </strong>
                      {problem.statement.breaks}
                    </div>
                  </div>
                ) : register === "plain" && problem.statement ? (
                  <p>{problem.statement.plain}</p>
                ) : (
                  <p className="whitespace-pre-wrap">{problem.rawStatement}</p>
                )}
              </div>
            </div>

            {/* Embedded 6-Mode Visual Guide (2D / Particle / Paper-CAD / Packet Net / 3D / Video) */}
            <ProblemExplainerStage key={problem.id} problem={problem} voice={voice} theme={theme} />

            {/* Constraint X-Ray */}
            {problem.asked ? (
              <div className="space-y-2.5" data-testid="constraint-xray">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
                  Constraint X-Ray (Hover a rule to highlight worked examples)
                </h3>
                <div className="grid grid-cols-1 gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface-2)] p-2.5 text-xs">
                  <div>
                    <strong className="text-[var(--ink)]">In: </strong>
                    <span className="font-mono-code text-[var(--ink-2)]">{problem.asked.inputShape}</span>
                  </div>
                  <div>
                    <strong className="text-[var(--ink)]">Out: </strong>
                    <span className="font-mono-code text-[var(--ink-2)]">{problem.asked.outputShape}</span>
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
                          className={`w-full text-left rounded-md border p-2.5 text-xs transition-colors ${
                            active
                              ? "border-[var(--viz-compare)] bg-[var(--surface-2)]"
                              : "border-[var(--line)] bg-[var(--bg)] hover:border-[var(--line-control)]"
                          }`}
                        >
                          <div className="font-semibold text-[var(--ink)]">“{rule.clause}”</div>
                          <div className="mt-1 text-[var(--ink-2)]">
                            {voice === "story" ? rule.storyExplain : rule.plainExplain}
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
              <div className="space-y-2" data-testid="worked-examples">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">Worked Examples</h3>
                <div className="space-y-2">
                  {problem.examples.map((ex, i) => {
                    const inputLine = ex.input.map((v) => formatTaggedPyValue(v)).join(", ");
                    const expectedLine = formatTaggedPyValue(ex.expected);
                    return (
                      <div key={ex.id} className="rounded-md border border-[var(--line)] bg-[var(--bg)] p-2.5 text-xs space-y-1">
                        <div className="font-semibold text-[var(--ink)]">
                          Example {i + 1} {ex.label ? `· ${ex.label}` : ""}
                        </div>
                        <div className="font-mono-code text-[var(--ink)]">
                          Input: {renderHighlightedText(inputLine, activeTokens)}
                        </div>
                        <div className="font-mono-code text-[var(--viz-done)] font-semibold">
                          Output: {renderHighlightedText(expectedLine, activeTokens)}
                        </div>
                        {ex.explanationPlain ? (
                          <div className="text-[var(--ink-2)] pt-0.5">
                            {renderHighlightedText(ex.explanationPlain, activeTokens)}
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
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Plain-English Glossary</span>
                </div>
                <div className="space-y-1.5">
                  {matchedGlossary.map((g) => (
                    <details key={g.term} className="rounded-md border border-[var(--line)] bg-[var(--bg)] p-2 text-xs">
                      <summary className="cursor-pointer font-semibold text-[var(--ink)] capitalize">
                        {g.term}
                      </summary>
                      <p className="mt-1.5 text-[var(--ink)]">
                        {voice === "story" ? g.story : g.plain}
                      </p>
                      <p className="mt-1 font-mono-code text-[11px] text-[var(--ink-2)]">{g.example}</p>
                    </details>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : null}

        {subTab === "probe" ? (
          <div className="space-y-3" data-testid="probe-panel">
            <div>
              <h3 className="text-sm font-bold text-[var(--ink)]">Probe-and-Catch Prompt Comprehension</h3>
              <p className="mt-1 text-xs text-[var(--ink-2)]">
                Send a custom input tuple (JSON array of arguments) to the true reference function and buggy Chaff
                mutants inside Pyodide. Expose hidden prompt misreadings before you write a single line of code.
              </p>
            </div>

            {problem.chaffs.length === 0 ? (
              <div className="rounded-md border border-dashed border-[var(--line-control)] p-4 text-xs text-[var(--ink-2)]">
                This problem has no Chaff mutant robots attached yet (or runs as an interactive script). You can test your
                understanding by tracing sample runs or adding hidden test assertions.
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="probe-args-input" className="block text-xs font-semibold text-[var(--ink)]">
                    Probe arguments (JSON array matching function parameters)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {problem.examples.slice(0, 3).map((ex, i) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => setProbeArgsInput(JSON.stringify(ex.input))}
                        className="rounded border border-[var(--line-control)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--ember)]"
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
                    className="w-full rounded-md border border-[var(--line-control)] bg-[var(--bg)] p-2 font-mono-code text-xs text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    disabled={probeLoading}
                    onClick={() => void onRunProbe(probeArgsInput)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ember-btn)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    <span>{probeLoading ? "Probing mutants..." : "Run Probe on Mutant Robots"}</span>
                  </button>
                </div>

                {probeResult ? (
                  <div className="space-y-2" data-testid="probe-outcomes">
                    <div className="rounded-md border border-[var(--line)] bg-[var(--surface-2)] p-2.5 text-xs">
                      <strong>Reference (&ldquo;Wheat&rdquo;) Output: </strong>
                      {probeResult.wheatError ? (
                        <span className="text-[var(--viz-error)] font-mono-code">{probeResult.wheatError}</span>
                      ) : (
                        <span className="font-mono-code font-bold text-[var(--viz-done)]">
                          {formatTaggedPyValue(probeResult.wheatOutput)}
                        </span>
                      )}
                    </div>

                    {probeResult.chaffOutcomes.map((chaff) => (
                      <div
                        key={chaff.chaffId}
                        className={`rounded-md border p-2.5 text-xs space-y-1 ${
                          chaff.caught ? "border-[var(--viz-done)] bg-[var(--bg)]" : "border-[var(--line)] bg-[var(--bg)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--ink)]">{chaff.name}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              chaff.caught
                                ? "bg-[var(--viz-done-btn)] text-white"
                                : "bg-[var(--surface-2)] border border-[var(--line-control)] text-[var(--ink-2)]"
                            }`}
                          >
                            {chaff.caught ? "✓ CAUGHT" : "Agreed with Wheat"}
                          </span>
                        </div>
                        <div className="font-mono-code text-[11px] text-[var(--ink-2)]">
                          {chaff.exceptionType
                            ? `Raised ${chaff.exceptionType}`
                            : `Returned ${formatTaggedPyValue(chaff.output)}`}
                        </div>
                        {chaff.caught ? (
                          <p className="text-[var(--ink)]">
                            {voice === "story" ? chaff.whyCaughtStory : chaff.whyCaughtPlain}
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
          <div className="space-y-3" data-testid="solution-panel">
            {!problem.solutionRevealed ? (
              <div className="rounded-lg border border-[var(--line-control)] bg-[var(--surface-2)] p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="h-5 w-5 shrink-0 text-[var(--viz-compare)] mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-[var(--ink)]">Deliberate Solution Gate</h3>
                    <p className="mt-1 text-xs text-[var(--ink-2)]">
                      Inspecting the reference solution before attempting your own weakens recall on Day-3 unseen inputs.
                      Confirm explicitly if you want to reveal reference approaches now.
                    </p>
                  </div>
                </div>

                {!confirmUnlockModal ? (
                  <button
                    type="button"
                    onClick={() => setConfirmUnlockModal(true)}
                    className="rounded-md border border-[var(--line-control)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--ember)]"
                  >
                    Reveal Reference Solution...
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmUnlockModal(false);
                        onConfirmRevealSolution();
                      }}
                      className="rounded-md bg-[var(--ember-btn)] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Yes, unlock Reference Solution
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmUnlockModal(false)}
                      className="rounded-md border border-[var(--line-control)] px-3 py-1.5 text-xs text-[var(--ink)]"
                    >
                      Keep trying first
                    </button>
                  </div>
                )}
              </div>
            ) : problem.solutions.length === 0 ? (
              <p className="text-xs text-[var(--ink-2)]">No curated reference solution attached to this custom BYOP problem.</p>
            ) : (
              <div className="space-y-4">
                {problem.solutions.map((sol, idx) => (
                  <div key={`${sol.level}-${idx}`} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-[var(--surface-2)] border border-[var(--line)] px-2 py-0.5 text-xs font-bold uppercase text-[var(--ember)]">
                        {sol.level} Approach · {sol.complexity.time} time · {sol.complexity.space} space
                      </span>
                      <button
                        type="button"
                        onClick={() => onLoadSolutionCode(sol.cleanCode)}
                        className="rounded border border-[var(--line-control)] px-2 py-1 text-xs font-semibold text-[var(--ink)] hover:border-[var(--ember)]"
                      >
                        Load into Editor
                      </button>
                    </div>

                    <p className="text-xs text-[var(--ink)]">
                      {voice === "story" ? sol.complexity.story : sol.complexity.plain}
                    </p>

                    {sol.subgoals.length > 0 ? (
                      <div className="space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                          Subgoal Milestones (hover to highlight lines)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sol.subgoals.map((sg) => (
                            <span
                              key={sg.label}
                              onMouseEnter={() => onHoverSubgoalRange({ startLine: sg.startLine, endLine: sg.endLine })}
                              onMouseLeave={() => onHoverSubgoalRange(undefined)}
                              title={voice === "story" ? sg.storyWhy : sg.plainWhy}
                              className="cursor-default rounded border border-[var(--viz-ptr-a)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink)]"
                            >
                              L{sg.startLine}–L{sg.endLine}: {sg.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    <pre className="overflow-x-auto rounded border border-[var(--line)] bg-[var(--surface-2)] p-2.5 font-mono-code text-xs text-[var(--ink)]">
                      {sol.cleanCode}
                    </pre>
                  </div>
                ))}

                {(problem.followUps && problem.followUps.length > 0) ||
                (problem.relatedProblemIds && problem.relatedProblemIds.length > 0) ? (
                  <div
                    data-testid="followups-panel"
                    className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-2"
                  >
                    {problem.followUps && problem.followUps.length > 0 ? (
                      <div className="space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                          Interview Follow-Ups
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--ink)]">
                          {problem.followUps.map((fq) => (
                            <li key={fq}>{fq}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {problem.relatedProblemIds && problem.relatedProblemIds.length > 0 ? (
                      <div className="space-y-1 pt-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                          Next Connected Problems
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {problem.relatedProblemIds.map((relId) => (
                            <Link
                              key={relId}
                              href={`/solve/${relId}`}
                              className="rounded border border-[var(--line-control)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--viz-ptr-a)] hover:border-[var(--ember)]"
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
          <div className="space-y-3" data-testid="byop-panel">
            <div>
              <h3 className="text-sm font-bold text-[var(--ink)]">Bring Your Own Problem (BYOP)</h3>
              <p className="mt-1 text-xs text-[var(--ink-2)]">
                Paste any LeetCode, textbook, or interview problem statement plus optional Python starter signature.
                Uses local Claude decoding when configured or deterministic offline parsing otherwise.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label htmlFor="byop-title" className="block font-semibold text-[var(--ink)] mb-1">
                  Title
                </label>
                <input
                  id="byop-title"
                  ref={byopTitleRef}
                  type="text"
                  defaultValue={byopTitle}
                  onChange={(e) => setByopTitle(e.target.value)}
                  placeholder="e.g., Contains Duplicate"
                  className="w-full rounded-md border border-[var(--line-control)] bg-[var(--bg)] px-2.5 py-1.5 text-[var(--ink)]"
                />
              </div>

              <div>
                <label htmlFor="byop-statement" className="block font-semibold text-[var(--ink)] mb-1">
                  Raw Problem Statement
                </label>
                <textarea
                  id="byop-statement"
                  ref={byopStatementRef}
                  rows={5}
                  defaultValue={byopStatement}
                  onChange={(e) => setByopStatement(e.target.value)}
                  placeholder="Paste the full problem statement here..."
                  className="w-full rounded-md border border-[var(--line-control)] bg-[var(--bg)] p-2.5 text-[var(--ink)]"
                />
              </div>

              <div>
                <label htmlFor="byop-starter" className="block font-semibold text-[var(--ink)] mb-1">
                  Starter Code / `class Solution:` (optional)
                </label>
                <textarea
                  id="byop-starter"
                  ref={byopStarterRef}
                  rows={4}
                  defaultValue={byopStarter}
                  onChange={(e) => setByopStarter(e.target.value)}
                  placeholder={"def solve(nums: list[int]) -> bool:\n    pass"}
                  className="w-full rounded-md border border-[var(--line-control)] bg-[var(--bg)] p-2.5 font-mono-code text-[var(--ink)]"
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
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ember-btn)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{byopBusy ? "Decoding & creating..." : "Decode & Load Problem"}</span>
              </button>

              {byopStatusMsg ? (
                <p className="rounded border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--ink-2)]">
                  {byopStatusMsg}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
      </div>
    </section>
  );
}
