"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  CheckCircle2,
  Columns3,
  Download,
  HelpCircle,
  Keyboard,
  Maximize2,
  Minimize2,
  Moon,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Upload,
  XCircle,
} from "lucide-react";
import { CURATED_SEED_PROBLEMS } from "@/lib/curated-seed";
import { matchSymbolOrIdiom } from "@/lib/dictionary";
import { SUPPORTED_LANGUAGES, getLanguageMeta, type SupportedLanguage } from "@/lib/language-config";
import { getSolutionCodeForLanguage, getStarterCodeForLanguage } from "@/lib/polyglot-adapters";
import { sharedJsSandboxClient } from "@/lib/js-sandbox-client";
import { CommandPaletteModal } from "./CommandPaletteModal";
import type { VisualEngineId } from "./visuals/EngineRegistry";
import {
  enqueueDraftSave,
  exportFullBackupJson,
  flushPendingDraftSaves,
  importFullBackupJson,
  loadAllLanguageDrafts,
  loadAllProblems,
  loadNote,
  makeDraftKey,
  saveLanguageDraft,
  saveNote,
  saveProblem,
} from "@/lib/local-db";
import { formatTaggedPyValue } from "@/lib/py-format";
import { sharedSandboxClient, type LintItem } from "@/lib/sandbox-client";
import {
  TestRunResultSchema,
  WorkbenchProblemSchema,
  type CompiledEventsArtifact,
  type ComplexityProbeResult,
  type WorkbenchProblem,
} from "@/lib/schemas";
import { StepperStore } from "@/lib/stepper-store";
import type { z } from "zod";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { InlineValueBadge, SubgoalRange } from "./CodeEditor";
import {
  StatementAndProbePane,
  type ProbeRunResult,
  type StatementRegister,
} from "./StatementAndProbePane";
import {
  VisualInspector,
  type InspectorPerspective,
  type StaticWarningItem,
  type VoiceMode,
} from "./VisualInspector";
import { StageOrchestrator } from "./visuals/StageOrchestrator";

const AnimationLab = dynamic(() => import("./AnimationLab").then((m) => m.AnimationLab), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[420px] items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] font-mono text-xs text-[var(--ink-secondary)]">
      Booting Graphics Lab...
    </div>
  ),
});

const CodeEditor = dynamic(() => import("./CodeEditor").then((m) => m.CodeEditor), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[260px] items-center justify-center bg-[var(--bg-panel)] p-4 font-mono text-xs text-[var(--ink-muted)]">
      Loading Python Editor...
    </div>
  ),
});

type TestRunResult = z.infer<typeof TestRunResultSchema>;
type PaneKey = "problem" | "code" | "theater";

export interface WorkbenchClientProps {
  localToken: string;
  initialProblemId?: string | undefined;
  initialOpenByop?: boolean | undefined;
  initialEngine?: VisualEngineId | undefined;
}

function stripJsonFence(raw: string): string {
  return raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

function inferEntryFunction(code: string): string | undefined {
  const m = code.match(/^\s*def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/m);
  if (!m?.[1]) return undefined;
  if (m[1] === "__init__") {
    const all = Array.from(code.matchAll(/^\s*def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/gm));
    return all.find((x) => x[1] && x[1] !== "__init__")?.[1];
  }
  return m[1];
}

function detectForeignSyntax(
  code: string,
  activeLang: SupportedLanguage
): { targetLang: SupportedLanguage; label: string } | null {
  if (activeLang !== "python") return null;
  if (/#include|vector<|unordered_map<|cout\s*<</.test(code)) {
    return { targetLang: "cpp", label: "Detected C++ syntax — Switch to C++20" };
  }
  if (/public\s+class\s+|System\.out\.println/.test(code)) {
    return { targetLang: "java", label: "Detected Java syntax — Switch to Java 21" };
  }
  if (/\bfunc\s+\w+\(|fmt\.Println/.test(code)) {
    return { targetLang: "go", label: "Detected Go syntax — Switch to Go 1.23" };
  }
  if (/\b(?:let|const|var|function)\s+[a-zA-Z_]/.test(code) || /console\.log|;\s*$/m.test(code)) {
    return { targetLang: "javascript", label: "Detected JS syntax — Switch to JavaScript" };
  }
  return null;
}

function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const clean = base.length >= 2 ? base : "custom-problem";
  return `${clean}-${Math.random().toString(36).slice(2, 6)}`;
}

function computeAutoCallArgs(problem: WorkbenchProblem): {
  entryFunction?: string;
  callArgsJson?: string;
} {
  const firstEx = problem.examples[0];
  const entryFn = problem.entryFunction;
  if (problem.mode !== "function" || !entryFn || !firstEx) return {};
  const hasTopLevelCall = problem.userCode.split(/\r?\n/).some((ln) => {
    const trimmed = ln.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("def ") || trimmed.startsWith("class ")) {
      return false;
    }
    return new RegExp(`\\b${entryFn}\\s*\\(`).test(ln) && ln === ln.trimStart();
  });
  if (hasTopLevelCall) return {};
  return {
    entryFunction: entryFn,
    callArgsJson: JSON.stringify(firstEx.input),
  };
}

export function WorkbenchClient({
  localToken,
  initialProblemId,
  initialOpenByop = false,
  initialEngine,
}: WorkbenchClientProps) {
  const [store] = useState<StepperStore>(() => new StepperStore());
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, () => null);

  // Persistent workbench problems & selection
  const [problems, setProblems] = useState<WorkbenchProblem[]>(CURATED_SEED_PROBLEMS);
  const [activeId, setActiveId] = useState<string>(() => {
    if (initialProblemId) return initialProblemId;
    return CURATED_SEED_PROBLEMS[0]!.id;
  });
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const activeProblem = useMemo(
    () => problems.find((p) => p.id === activeId) ?? problems[0] ?? CURATED_SEED_PROBLEMS[0]!,
    [problems, activeId]
  );

  // Workspace Mode: DSA Studio vs Code Animation & 3D Universe Lab
  const [workspaceMode, setWorkspaceMode] = useState<"studio" | "lab">("studio");
  const [mobilePane, setMobilePane] = useState<PaneKey>("code");

  // Flexible Multi-Window Visibility, Fullscreen & Drag Resize Weights
  const [visibleWindows, setVisibleWindows] = useState<Record<PaneKey, boolean>>({
    problem: true,
    code: true,
    theater: true,
  });
  const [maximizedPane, setMaximizedPane] = useState<PaneKey | null>(null);
  const [paneWeights, setPaneWeights] = useState<Record<PaneKey, number>>({
    problem: 23,
    code: 33,
    theater: 44,
  });

  // Multi-language & Command Palette state
  const [activeLang, setActiveLang] = useState<SupportedLanguage>("python");
  const [langCodeDrafts, setLangCodeDrafts] = useState<Record<string, string>>({});
  const [cmdOpen, setCmdOpen] = useState(false);
  const [requestedEngine, setRequestedEngine] = useState<VisualEngineId>(
    () => initialEngine ?? "flow_2d_exact"
  );

  const activeCode = useMemo(() => {
    if (activeLang === "python") return activeProblem.userCode;
    return langCodeDrafts[`${activeProblem.id}:${activeLang}`] ?? getStarterCodeForLanguage(activeProblem, activeLang);
  }, [activeLang, activeProblem, langCodeDrafts]);

  const foreignLangHint = useMemo(
    () => detectForeignSyntax(activeCode, activeLang),
    [activeCode, activeLang]
  );

  // Preferences
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [comfort, setComfort] = useState<"standard" | "relaxed">("standard");
  const [voice, setVoice] = useState<VoiceMode>("story");
  const [register, setRegister] = useState<StatementRegister>("story");
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [companionExpanded, setCompanionExpanded] = useState(false);

  // Execution & Inspector state
  const [sandboxStatus, setSandboxStatus] = useState<"idle" | "booting" | "ready" | "error">("idle");
  const [runtimeNotice, setRuntimeNotice] = useState<string | null>(null);
  const [artifact, setArtifact] = useState<CompiledEventsArtifact | null>(null);
  const [complexityProbe, setComplexityProbe] = useState<ComplexityProbeResult | null>(null);
  const [complexityBusy, setComplexityBusy] = useState(false);
  const [staticWarnings, setStaticWarnings] = useState<StaticWarningItem[]>([]);
  const [lintItems, setLintItems] = useState<LintItem[]>([]);
  const [inspectorView, setInspectorView] = useState<InspectorPerspective>("memory_flow");
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [hoveredExprSpan, setHoveredExprSpan] = useState<[number, number, number, number] | undefined>(undefined);
  const [hoveredSubgoalRange, setHoveredSubgoalRange] = useState<SubgoalRange | undefined>(undefined);

  // Companion hover card state
  const [cursorInfo, setCursorInfo] = useState<{ lineNumber: number; lineText: string; tokenText: string }>({
    lineNumber: 1,
    lineText: "",
    tokenText: "",
  });
  const [aiClarifyText, setAiClarifyText] = useState<string | null>(null);
  const [aiClarifyBusy, setAiClarifyBusy] = useState(false);

  // Interactive Stdin Replay & Predict
  const [stdinLines, setStdinLines] = useState<string[]>([]);
  const [eofClosed, setEofClosed] = useState(false);
  const [needInputDraft, setNeedInputDraft] = useState("");
  const [predictOpen, setPredictOpen] = useState(false);
  const [predictionDraft, setPredictionDraft] = useState("");

  // Probe, Tests, Debrief, Notes
  const [bottomTab, setBottomTab] = useState<"tests" | "debrief" | "notes">("tests");
  const [probeLoading, setProbeLoading] = useState(false);
  const [probeResult, setProbeResult] = useState<ProbeRunResult | null>(null);
  const [testsRunning, setTestsRunning] = useState(false);
  const [testResults, setTestResults] = useState<TestRunResult[]>([]);
  const [testSuiteMode, setTestSuiteMode] = useState<"standard" | "day3">("standard");
  const [noteText, setNoteText] = useState("");
  const [explainFeedback, setExplainFeedback] = useState<string | null>(null);
  const [explainBusy, setExplainBusy] = useState(false);
  const [byopBusy, setByopBusy] = useState(false);
  const [byopStatusMsg, setByopStatusMsg] = useState<string | null>(null);
  const [reviewQueueOnly, setReviewQueueOnly] = useState(false);

  const runSeqRef = useRef(0);
  const autoWarmedRef = useRef(false);
  const workspaceRowRef = useRef<HTMLDivElement | null>(null);
  const pane1Ref = useRef<HTMLDivElement | null>(null);
  const editorFocusRef = useRef<(() => void) | null>(null);
  const pane3Ref = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-comfort", comfort);
  }, [comfort]);

  useEffect(() => {
    let cancelled = false;
    void loadAllProblems()
      .then((loaded) => {
        if (!cancelled && loaded.length > 0) {
          setProblems(loaded);
          setActiveId((prev) => (loaded.some((p) => p.id === prev) ? prev : loaded[0]!.id));
        }
      })
      .catch(() => {});

    void loadAllLanguageDrafts()
      .then((drafts) => {
        if (!cancelled && Object.keys(drafts).length > 0) {
          setLangCodeDrafts((prev) => ({ ...drafts, ...prev }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadNote(activeProblem.id)
      .then((n) => {
        if (!cancelled) setNoteText(n);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeProblem.id]);

  useEffect(() => {
    if (activeLang !== "python") {
      const timer = window.setTimeout(() => {
        void sharedJsSandboxClient
          .lint(activeCode, activeLang)
          .then((items) => setLintItems(items))
          .catch(() => {});
      }, 450);
      return () => window.clearTimeout(timer);
    }
    if (sandboxStatus !== "ready" || !sharedSandboxClient) return;
    const timer = window.setTimeout(() => {
      void sharedSandboxClient
        ?.lint(activeCode)
        .then((items) => setLintItems(items))
        .catch(() => {});
    }, 650);
    return () => window.clearTimeout(timer);
  }, [activeCode, activeLang, sandboxStatus]);

  const updateProblem = useCallback(
    (updater: (prev: WorkbenchProblem) => WorkbenchProblem) => {
      setProblems((prevList) =>
        prevList.map((p) => {
          if (p.id !== activeProblem.id) return p;
          const updated = updater(p);
          enqueueDraftSave(
            makeDraftKey(updated.id, "python"),
            () => saveProblem(updated),
            400
          );
          return updated;
        })
      );
    },
    [activeProblem.id]
  );

  const handleCodeChange = useCallback(
    (nextCode: string) => {
      if (activeLang === "python") {
        updateProblem((p) => ({ ...p, userCode: nextCode }));
      } else {
        const draftKey = makeDraftKey(activeProblem.id, activeLang);
        setLangCodeDrafts((prev) => ({
          ...prev,
          [draftKey]: nextCode,
        }));
        enqueueDraftSave(
          draftKey,
          () => saveLanguageDraft(activeProblem.id, activeLang, nextCode),
          400
        );
      }
    },
    [activeLang, activeProblem.id, updateProblem]
  );

  const selectProblem = (id: string) => {
    void flushPendingDraftSaves().catch(() => {});
    runSeqRef.current += 1;
    setActiveId(id);
    store.loadArtifact(null);
    setArtifact(null);
    setStaticWarnings([]);
    setTestResults([]);
    setProbeResult(null);
    setStdinLines([]);
    setEofClosed(false);
    setRuntimeNotice(null);
    setExplainFeedback(null);
    setAiClarifyText(null);
    setComplexityProbe(null);
    setInspectorView("memory_flow");
  };

  const ensureSandbox = useCallback(async () => {
    if (!sharedSandboxClient) throw new Error("Browser sandbox unavailable");
    if (sandboxStatus !== "ready") {
      setSandboxStatus("booting");
    }
    try {
      await sharedSandboxClient.ensureReady();
      setSandboxStatus("ready");
      return sharedSandboxClient;
    } catch (err) {
      setSandboxStatus("error");
      throw err;
    }
  }, [sandboxStatus]);

  const handleRunTrace = useCallback(
    async (
      overrideInputs?: string[],
      overrideEof?: boolean,
      overrideCode?: string,
      overrideLang?: SupportedLanguage
    ) => {
      const seq = ++runSeqRef.current;
      setRuntimeNotice(null);
      const targetLang = overrideLang ?? activeLang;
      const codeToRun = overrideCode ?? (overrideLang && overrideLang !== activeLang
        ? (langCodeDrafts[`${activeProblem.id}:${targetLang}`] ?? getStarterCodeForLanguage(activeProblem, targetLang))
        : activeCode);

      try {
        if (targetLang !== "python") {
          const firstEx = activeProblem.examples[0];
          const traceRes = await sharedJsSandboxClient.trace({
            code: codeToRun,
            language: targetLang,
            entryFunction: activeProblem.mode === "function" ? activeProblem.entryFunction ?? null : null,
            args: firstEx ? firstEx.input : [],
          });
          if (seq !== runSeqRef.current) return;
          setArtifact(traceRes);
          setStaticWarnings([]);
          store.loadArtifact(traceRes);
          if (traceRes.autopsy) {
            setInspectorView("autopsy");
            setVisibleWindows((vw) => ({ ...vw, theater: true }));
          } else if (traceRes.steps.length > 0 && inspectorView === "autopsy") {
            setInspectorView("memory_flow");
          }
          setComplexityProbe(null);
          return;
        }

        const client = await ensureSandbox();
        if (seq !== runSeqRef.current) return;

        const usedInputs = overrideInputs ?? stdinLines;
        const usedEof = overrideEof ?? eofClosed;
        const targetProblem = { ...activeProblem, userCode: codeToRun };
        const autoCall = computeAutoCallArgs(targetProblem);

        const traceRes = await client.trace({
          code: targetProblem.userCode,
          inputs: usedInputs,
          eofClosed: usedEof,
          runSeed: 424242,
          runBaseNs: 1_700_000_000_000_000_000,
          ...(autoCall.entryFunction && autoCall.callArgsJson
            ? {
                entryFunction: autoCall.entryFunction,
                callArgsJson: autoCall.callArgsJson,
              }
            : {}),
        });

        if (seq !== runSeqRef.current) return;

        setArtifact(traceRes);
        setStaticWarnings(traceRes.staticWarnings ?? []);
        store.loadArtifact(traceRes);

        if (traceRes.autopsy) {
          setInspectorView("autopsy");
          setVisibleWindows((vw) => ({ ...vw, theater: true }));
        } else if (traceRes.needInput) {
          setRuntimeNotice(
            `Program paused waiting for stdin (${traceRes.needInput.prompt}). Add an input line below to replay deterministically.`
          );
        } else if (traceRes.steps.length > 0 && inspectorView === "autopsy") {
          setInspectorView("memory_flow");
        }
        setComplexityProbe(null);
      } catch (err) {
        if (seq !== runSeqRef.current) return;
        setRuntimeNotice(err instanceof Error ? err.message : "Trace execution failed");
      }
    },
    [ensureSandbox, stdinLines, eofClosed, activeProblem, activeLang, activeCode, langCodeDrafts, store, inspectorView]
  );

  const handleLanguageChange = useCallback(
    (nextLang: SupportedLanguage, preserveCurrentCode = false) => {
      if (preserveCurrentCode && nextLang !== "python") {
        setLangCodeDrafts((prev) => ({
          ...prev,
          [`${activeProblem.id}:${nextLang}`]: activeCode,
        }));
      }
      setActiveLang(nextLang);
      setLintItems([]);
      setTestResults([]);
      setComplexityProbe(null);
      const nextCode =
        preserveCurrentCode
          ? activeCode
          : nextLang === "python"
            ? activeProblem.userCode
            : (langCodeDrafts[`${activeProblem.id}:${nextLang}`] ?? getStarterCodeForLanguage(activeProblem, nextLang));
      void handleRunTrace(undefined, undefined, nextCode, nextLang);
    },
    [activeCode, activeProblem, handleRunTrace, langCodeDrafts]
  );

  // Auto-warm and trace starter example cleanly on load (Strict Mode-safe!)
  useEffect(() => {
    if (autoWarmedRef.current) return;
    let cancelled = false;
    const targetId = initialProblemId || CURATED_SEED_PROBLEMS[0]!.id;
    const starter =
      CURATED_SEED_PROBLEMS.find((p) => p.id === targetId) ?? CURATED_SEED_PROBLEMS[0]!;

    const timer = window.setTimeout(() => {
      if (cancelled || runSeqRef.current !== 0) return;
      autoWarmedRef.current = true;
      setSandboxStatus("booting");
      const mySeq = ++runSeqRef.current;
      void sharedSandboxClient
        ?.ensureReady()
        .then(async () => {
          if (cancelled) return;
          setSandboxStatus("ready");
          if (mySeq !== runSeqRef.current) return;
          const autoCall = computeAutoCallArgs(starter);
          const traceRes = await sharedSandboxClient!.trace({
            code: starter.userCode,
            inputs: [],
            eofClosed: false,
            runSeed: 424242,
            runBaseNs: 1_700_000_000_000_000_000,
            ...(autoCall.entryFunction && autoCall.callArgsJson
              ? {
                  entryFunction: autoCall.entryFunction,
                  callArgsJson: autoCall.callArgsJson,
                }
              : {}),
          });
          if (cancelled || mySeq !== runSeqRef.current) return;
          setArtifact(traceRes);
          setStaticWarnings(traceRes.staticWarnings ?? []);
          store.loadArtifact(traceRes);
          if (traceRes.steps.length > 5) {
            store.seek(Math.min(5, traceRes.steps.length - 1));
          }
        })
        .catch((err) => {
          if (cancelled) return;
          autoWarmedRef.current = false;
          setSandboxStatus("error");
          setRuntimeNotice(
            `Python sandbox boot failed cleanly: ${
              err instanceof Error ? err.message : "unknown error"
            }. Click Run & Trace to retry or switch to JavaScript/TS.`
          );
        });
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [store, initialProblemId]);

  const handleRunTests = useCallback(
    async (suite: "standard" | "day3") => {
      setTestsRunning(true);
      setRuntimeNotice(null);
      setTestSuiteMode(suite);
      setBottomTab("tests");
      try {
        if (activeProblem.mode === "script" || !activeProblem.entryFunction) {
          await handleRunTrace();
          setTestsRunning(false);
          return;
        }
        const cases =
          suite === "day3"
            ? activeProblem.unseenDay3Tests
            : [...activeProblem.examples, ...activeProblem.hiddenTests];
        if (cases.length === 0) {
          setTestResults([]);
          setRuntimeNotice(
            suite === "day3"
              ? "No unseen Day-3 review cases on this problem yet."
              : "No function test cases defined on this problem."
          );
          setTestsRunning(false);
          return;
        }

        const results =
          activeLang !== "python"
            ? await sharedJsSandboxClient.runTests({
                code: activeCode,
                language: activeLang,
                entryFunction: activeProblem.entryFunction,
                tests: cases,
                oracleMode: activeProblem.oracleMode,
              })
            : await (await ensureSandbox()).runTests({
                code: activeCode,
                entryFunction: activeProblem.entryFunction,
                testsJson: JSON.stringify(cases),
                oracleMode: activeProblem.oracleMode,
              });
        setTestResults(results);

        const allPassed = results.length > 0 && results.every((r) => r.passed);
        if (allPassed) {
          const now = new Date();
          setNowMs(now.getTime());
          const nextDays = suite === "day3" || activeProblem.reviewStepDays >= 3 ? 7 : 3;
          const nextDate = new Date(now.getTime() + nextDays * 86_400_000).toISOString();
          updateProblem((prev) => ({
            ...prev,
            lastSolvedAtIso: now.toISOString(),
            nextReviewAtIso: nextDate,
            reviewStepDays: nextDays,
            solutionRevealed: true,
          }));
          setBottomTab("debrief");
        }
      } catch (err) {
        setRuntimeNotice(err instanceof Error ? err.message : "Test execution failed");
      } finally {
        setTestsRunning(false);
      }
    },
    [ensureSandbox, activeProblem, activeLang, activeCode, handleRunTrace, updateProblem]
  );

  const handleRunProbe = useCallback(
    async (probeArgsJson: string) => {
      if (!activeProblem.entryFunction) return;
      setProbeLoading(true);
      setRuntimeNotice(null);
      try {
        const client = await ensureSandbox();
        const wheatCode = activeProblem.solutions[activeProblem.solutions.length - 1]?.cleanCode ?? null;
        const result = await client.runChaffProbe({
          entryFunction: activeProblem.entryFunction,
          probeArgsJson,
          oracleMode: activeProblem.oracleMode,
          wheatCode,
          chaffsJson: JSON.stringify(activeProblem.chaffs),
        });
        setProbeResult(result);
      } catch (err) {
        setRuntimeNotice(err instanceof Error ? err.message : "Probe execution failed");
      } finally {
        setProbeLoading(false);
      }
    },
    [ensureSandbox, activeProblem]
  );

  const handleRunComplexityProbe = useCallback(async () => {
    setComplexityBusy(true);
    try {
      const firstEx = activeProblem.examples[0];
      const probe =
        activeLang !== "python"
          ? await sharedJsSandboxClient.runComplexityProbe({
              code: activeCode,
              language: activeLang,
              entryFunction: activeProblem.entryFunction ?? null,
              baseArgs: firstEx ? firstEx.input : [],
            })
          : await (await ensureSandbox()).runComplexityProbe({
              code: activeCode,
              ...(activeProblem.entryFunction ? { entryFunction: activeProblem.entryFunction } : {}),
              ...(firstEx ? { baseArgsJson: JSON.stringify(firstEx.input) } : {}),
            });
      setComplexityProbe(probe);
    } catch (err) {
      setRuntimeNotice(err instanceof Error ? err.message : "Scaling probe failed");
    } finally {
      setComplexityBusy(false);
    }
  }, [ensureSandbox, activeProblem, activeLang, activeCode]);

  // Safe shortcuts (`Cmd/Ctrl+K`, `Alt+1/2/3`, `?`, `Escape` exits window fullscreen)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
        return;
      }
      if (e.key === "Escape") {
        setMaximizedPane(null);
        setShowMoreMenu(false);
        setShowShortcutsModal(false);
        setCmdOpen(false);
      } else if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === "1") {
          e.preventDefault();
          setWorkspaceMode("studio");
          setVisibleWindows((vw) => ({ ...vw, problem: true }));
          setMaximizedPane(null);
          pane1Ref.current?.focus();
        } else if (e.key === "2") {
          e.preventDefault();
          setWorkspaceMode("studio");
          setVisibleWindows((vw) => ({ ...vw, code: true }));
          setMaximizedPane(null);
          editorFocusRef.current?.();
        } else if (e.key === "3") {
          e.preventDefault();
          setWorkspaceMode("studio");
          setVisibleWindows((vw) => ({ ...vw, theater: true }));
          setMaximizedPane(null);
          pane3Ref.current?.focus();
        }
      } else if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const inInput =
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable ||
            target.closest(".monaco-editor") !== null ||
            target.closest(".cm-editor") !== null);
        if (!inInput) {
          e.preventDefault();
          setShowShortcutsModal((s) => !s);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Multi-window visibility & percentage computation
  const toggleWindow = (key: PaneKey) => {
    if (maximizedPane) {
      if (maximizedPane === key) {
        setMaximizedPane(null);
      } else {
        setMaximizedPane(null);
        setVisibleWindows((prev) => ({ ...prev, [key]: true }));
      }
      return;
    }
    setVisibleWindows((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.problem && !next.code && !next.theater) {
        return prev; // Keep at least 1 window open
      }
      return next;
    });
  };

  const activeOrder = useMemo<PaneKey[]>(() => {
    if (maximizedPane) return [maximizedPane];
    return (["problem", "code", "theater"] as const).filter((k) => visibleWindows[k]);
  }, [maximizedPane, visibleWindows]);

  const normalizedPercents = useMemo<Record<PaneKey, number>>(() => {
    const sum = activeOrder.reduce((acc, k) => acc + paneWeights[k], 0) || 100;
    return {
      problem: (paneWeights.problem / sum) * 100,
      code: (paneWeights.code / sum) * 100,
      theater: (paneWeights.theater / sum) * 100,
    };
  }, [activeOrder, paneWeights]);

  // Interactive Pointer Drag Splitter Handler (with pointer capture & cancel cleanup)
  const startResizeDrag = (leftKey: PaneKey, rightKey: PaneKey, e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rowEl = workspaceRowRef.current;
    if (!rowEl) return;
    const totalPx = rowEl.getBoundingClientRect().width;
    if (totalPx <= 0) return;

    const handleEl = e.currentTarget;
    try {
      handleEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic PointerEvent without active capture target in tests
    }

    const startX = e.clientX;
    const startLeftW = paneWeights[leftKey];
    const startRightW = paneWeights[rightKey];
    const combinedVisibleWeight = activeOrder.reduce((acc, k) => acc + paneWeights[k], 0) || 100;

    const onMove = (ev: PointerEvent) => {
      const deltaPx = ev.clientX - startX;
      const deltaWeight = (deltaPx / totalPx) * combinedVisibleWeight;
      const minW = combinedVisibleWeight * 0.18;
      const maxLeft = startLeftW + startRightW - minW;
      const clampedLeft = Math.max(minW, Math.min(maxLeft, startLeftW + deltaWeight));
      const clampedRight = startLeftW + startRightW - clampedLeft;
      setPaneWeights((prev) => ({
        ...prev,
        [leftKey]: clampedLeft,
        [rightKey]: clampedRight,
      }));
    };

    const onEnd = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  };

  const nudgeSplit = (leftKey: PaneKey, rightKey: PaneKey, deltaPct: number) => {
    const startLeftW = paneWeights[leftKey];
    const startRightW = paneWeights[rightKey];
    const combinedVisibleWeight = activeOrder.reduce((acc, k) => acc + paneWeights[k], 0) || 100;
    const minW = combinedVisibleWeight * 0.18;
    const maxLeft = startLeftW + startRightW - minW;
    const clampedLeft = Math.max(minW, Math.min(maxLeft, startLeftW + deltaPct));
    const clampedRight = startLeftW + startRightW - clampedLeft;
    setPaneWeights((prev) => ({
      ...prev,
      [leftKey]: clampedLeft,
      [rightKey]: clampedRight,
    }));
  };

  const inlineValues = useMemo<InlineValueBadge[]>(() => {
    if (!snapshot) return [];
    const top = snapshot.frames[snapshot.frames.length - 1];
    if (!top || top.locals.size === 0) return [];
    const pairs = Array.from(top.locals.entries())
      .slice(0, 3)
      .map(([k, v]) => `${k}=${formatTaggedPyValue(v, snapshot.heap)}`);
    return [{ line: snapshot.cleanLine, text: pairs.join("  ") }];
  }, [snapshot]);

  const companionMatch = useMemo(
    () => matchSymbolOrIdiom(cursorInfo.lineText, cursorInfo.tokenText),
    [cursorInfo]
  );

  const dueReviewIds = useMemo(() => {
    return new Set(
      problems
        .filter((p) => p.nextReviewAtIso && Date.parse(p.nextReviewAtIso) <= nowMs)
        .map((p) => p.id)
    );
  }, [problems, nowMs]);

  const visibleProblems = useMemo(() => {
    if (!reviewQueueOnly) return problems;
    return problems.filter((p) => dueReviewIds.has(p.id));
  }, [problems, reviewQueueOnly, dueReviewIds]);

  const handleAskClaudeChunk = async () => {
    const chunk = cursorInfo.tokenText || cursorInfo.lineText.trim();
    if (!chunk) return;
    setAiClarifyBusy(true);
    setAiClarifyText(null);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-local-app-token": localToken,
        },
        body: JSON.stringify({
          action: "clarify_chunk",
          chunk,
          codeContext: cursorInfo.lineText.slice(0, 400),
          voice,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; rawText?: string; message?: string };
      if (!res.ok || !json.ok || !json.rawText) {
        setAiClarifyText(json.message ?? "Offline mode active: inspect the built-in Symbol & Composite Idiom card above.");
      } else {
        try {
          const parsed = JSON.parse(stripJsonFence(json.rawText)) as { plain?: string; story?: string; breaks?: string };
          setAiClarifyText(
            `${voice === "story" ? parsed.story ?? parsed.plain ?? json.rawText : parsed.plain ?? json.rawText}${
              parsed.breaks ? ` (Boundary: ${parsed.breaks})` : ""
            }`
          );
        } catch {
          setAiClarifyText(json.rawText);
        }
      }
    } catch {
      setAiClarifyText("Network unavailable locally; built-in dictionary card works offline.");
    } finally {
      setAiClarifyBusy(false);
    }
  };

  const handleEvaluateExplainBack = async () => {
    const text = activeProblem.explainBackText.trim();
    if (text.length < 3) return;
    setExplainBusy(true);
    setExplainFeedback(null);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-local-app-token": localToken,
        },
        body: JSON.stringify({
          action: "explain_back_check",
          problemTitle: activeProblem.title,
          rawStatement: activeProblem.rawStatement,
          userCode: activeProblem.userCode,
          explainText: text,
          voice,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; rawText?: string; message?: string };
      if (res.ok && json.ok && json.rawText) {
        try {
          const parsed = JSON.parse(stripJsonFence(json.rawText)) as {
            tier?: "missing" | "partial" | "clear";
            feedbackPlain?: string;
            feedbackStory?: string;
            missingIdea?: string;
          };
          const tier = parsed.tier ?? "partial";
          updateProblem((p) => ({ ...p, explainBackTier: tier }));
          setExplainFeedback(
            `Tier: ${tier.toUpperCase()} — ${voice === "story" ? parsed.feedbackStory ?? parsed.feedbackPlain : parsed.feedbackPlain}${
              parsed.missingIdea ? ` Tip: ${parsed.missingIdea}` : ""
            }`
          );
          return;
        } catch {}
      }
      const words = text.split(/\s+/).filter(Boolean).length;
      const mentionsPurpose = /(because|so that|to find|lookup|avoid|check|count|window|store|track|compare|return)/i.test(text);
      const tier: WorkbenchProblem["explainBackTier"] =
        words < 6 ? "missing" : mentionsPurpose && words >= 12 ? "clear" : "partial";
      updateProblem((p) => ({ ...p, explainBackTier: tier }));
      setExplainFeedback(
        tier === "clear"
          ? "Offline check — CLEAR PURPOSE: Explains both what state you track and why it avoids redundant work."
          : tier === "partial"
            ? "Offline check — PARTIAL: Add one phrase explaining WHY this invariant solves the rule."
            : "Offline check — MISSING: Write 1–2 plain sentences describing the overall goal before re-checking."
      );
    } catch {
      setExplainFeedback("Could not reach local AI route; saved your explanation draft locally.");
    } finally {
      setExplainBusy(false);
    }
  };

  const handleCreateByop = async (input: { title: string; rawStatement: string; sampleCode: string }) => {
    setByopBusy(true);
    setByopStatusMsg(null);
    const starterCode =
      input.sampleCode.trim().length > 0
        ? input.sampleCode
        : "from typing import List, Dict, Optional\n\ndef solve(nums: List[int]):\n    # Write your solution here\n    return None\n";
    const entryFn = inferEntryFunction(starterCode);

    let decodedStatement: WorkbenchProblem["statement"] = {
      original: input.rawStatement,
      plain: input.rawStatement,
      story: `Think of this problem as organizing items along labeled slots so every rule in "${input.title}" is satisfied cleanly step by step.`,
      breaks: "Physical slots describe the target rule roughly; your Python function still needs exact edge-case checks and return types.",
    };
    let decodedAsked: WorkbenchProblem["asked"] = {
      inputShape: "See starter signature parameters",
      outputShape: "Matches exact problem return specification",
      hiddenRules: [],
      glossaryWords: [],
    };
    let statusNote = "Created locally (offline deterministic fallback — set ANTHROPIC_API_KEY in .env.local for Claude decoding).";

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-local-app-token": localToken,
        },
        body: JSON.stringify({
          action: "decode_byop",
          rawStatement: input.rawStatement,
          sampleCode: starterCode,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; rawText?: string };
      if (res.ok && json.ok && json.rawText) {
        const parsed = JSON.parse(stripJsonFence(json.rawText)) as {
          plain?: string;
          story?: string;
          breaks?: string;
          inputShape?: string;
          outputShape?: string;
          hiddenRules?: Array<{
            id: string;
            clause: string;
            highlightExampleTokens: string[];
            plainExplain: string;
            storyExplain: string;
          }>;
        };
        if (parsed.plain && parsed.story && parsed.breaks && parsed.breaks.length >= 25) {
          decodedStatement = {
            original: input.rawStatement,
            plain: parsed.plain,
            story: parsed.story,
            breaks: parsed.breaks,
          };
          decodedAsked = {
            inputShape: parsed.inputShape ?? "See problem parameters",
            outputShape: parsed.outputShape ?? "See return specification",
            hiddenRules: Array.isArray(parsed.hiddenRules) ? parsed.hiddenRules.slice(0, 6) : [],
            glossaryWords: [],
          };
          statusNote = "Decoded cleanly with Claude Sonnet and saved to IndexedDB.";
        }
      }
    } catch {
      // Preserve offline fallback
    } finally {
      const candidate = WorkbenchProblemSchema.parse({
        id: makeSlug(input.title),
        title: input.title,
        sourceRef: "Custom BYOP",
        patternTag: "BYOP Practice",
        difficulty: "medium",
        mode: entryFn ? "function" : "script",
        ...(entryFn ? { entryFunction: entryFn } : {}),
        oracleMode: "exact",
        rawStatement: input.rawStatement,
        statement: decodedStatement,
        asked: decodedAsked,
        starterCode,
        userCode: starterCode,
        examples: [],
        hiddenTests: [],
        unseenDay3Tests: [],
        chaffs: [],
        solutions: [],
      });
      await saveProblem(candidate).catch(() => {});
      setProblems((prev) => [candidate, ...prev]);
      selectProblem(candidate.id);
      setByopStatusMsg(statusNote);
      setByopBusy(false);
    }
  };

  const handleExportJson = async () => {
    try {
      const json = await exportFullBackupJson();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `learn-coding-stage1-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setRuntimeNotice("Exported local IndexedDB progress and notes to JSON.");
    } catch (err) {
      setRuntimeNotice(err instanceof Error ? err.message : "Export failed");
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const count = await importFullBackupJson(raw);
      const reloaded = await loadAllProblems();
      setProblems(reloaded);
      if (reloaded[0]) selectProblem(reloaded[0].id);
      setRuntimeNotice(`Imported ${count} validated problem records into IndexedDB.`);
    } catch (err) {
      setRuntimeNotice(err instanceof Error ? err.message : "Invalid backup JSON file");
    } finally {
      e.target.value = "";
    }
  };

  const renderProblemPane = (fullWidth: boolean, mobileVisible: boolean) => (
    <div
      ref={pane1Ref}
      tabIndex={-1}
      style={{ "--pane-grow": normalizedPercents.problem } as React.CSSProperties}
      className={`${mobileVisible ? "block" : "hidden lg:block"} min-w-0 min-h-[380px] lg:h-[calc(100dvh-5.5rem)] outline-none w-full ${
        fullWidth ? "lg:flex-1" : "lg:w-0 lg:[flex:var(--pane-grow)_1_0%]"
      }`}
    >
      <StatementAndProbePane
        problem={activeProblem}
        voice={voice}
        register={register}
        onChangeRegister={(reg) => {
          setRegister(reg);
          setVoice(reg === "story" ? "story" : "plain");
        }}
        onRunProbe={handleRunProbe}
        probeLoading={probeLoading}
        probeResult={probeResult}
        onConfirmRevealSolution={() => updateProblem((p) => ({ ...p, solutionRevealed: true }))}
        onLoadSolutionCode={(cleanCode) => {
          if (activeLang === "python") {
            updateProblem((p) => ({ ...p, userCode: cleanCode }));
          } else {
            const langSolution = getSolutionCodeForLanguage(activeProblem, activeLang);
            const draftKey = makeDraftKey(activeProblem.id, activeLang);
            setLangCodeDrafts((prev) => ({
              ...prev,
              [draftKey]: langSolution,
            }));
            enqueueDraftSave(
              draftKey,
              () => saveLanguageDraft(activeProblem.id, activeLang, langSolution, true),
              150
            );
          }
        }}
        onHoverSubgoalRange={setHoveredSubgoalRange}
        onCreateByopProblem={handleCreateByop}
        byopBusy={byopBusy}
        byopStatusMsg={byopStatusMsg}
        initialSubTab={initialOpenByop ? "byop" : "decode"}
        theme={theme}
        isMaximized={maximizedPane === "problem"}
        onToggleMaximize={() => setMaximizedPane((m) => (m === "problem" ? null : "problem"))}
      />
    </div>
  );

  const renderCodePane = (fullWidth: boolean, mobileVisible: boolean) => (
    <div
      style={{ "--pane-grow": normalizedPercents.code } as React.CSSProperties}
      className={`${mobileVisible ? "flex" : "hidden lg:flex"} min-w-0 flex-col gap-2.5 min-h-[420px] lg:h-[calc(100dvh-5.5rem)] w-full ${
        fullWidth ? "lg:flex-1" : "lg:w-0 lg:[flex:var(--pane-grow)_1_0%]"
      }`}
    >
      <div className="bezel-outer flex-1 min-h-[220px] flex flex-col">
        <div className="bezel-inner flex-1 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--surface-2)] px-3 py-1.5 text-xs">
            <span className="font-semibold text-[var(--ink)]">
              {getLanguageMeta(activeLang).label} Editor {activeProblem.entryFunction ? `· ${activeProblem.entryFunction}(...)` : ""}
            </span>
            <button
              type="button"
              onClick={() => setMaximizedPane((m) => (m === "code" ? null : "code"))}
              aria-label={maximizedPane === "code" ? "Restore Code Editor" : "Maximize Code Editor"}
              title={maximizedPane === "code" ? "Restore windows (Esc)" : "Full screen Code Editor"}
              className="btn-tactile rounded-lg border border-[var(--line-control)] bg-[var(--surface)] p-1 text-[var(--ink)] hover:border-[var(--ember)]"
            >
              {maximizedPane === "code" ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <CodeEditor
              docKey={`${activeProblem.id}:${activeLang}`}
              language={activeLang}
              value={activeCode}
              onChange={handleCodeChange}
              activeLine={snapshot?.cleanLine}
              activeExprSpan={hoveredExprSpan ?? snapshot?.exprs[0]?.span}
              inlineValues={inlineValues}
              subgoalRange={hoveredSubgoalRange}
              lintItems={lintItems}
              errorLine={artifact?.autopsy?.line}
              onCursorToken={setCursorInfo}
              onRunShortcut={() => void handleRunTrace()}
              onRunTestsShortcut={() => void handleRunTests("standard")}
              editorFocusRef={editorFocusRef}
            />
          </div>
        </div>
      </div>

      {artifact?.needInput ? (
        <div
          data-testid="need-input-tray"
          className="rounded-2xl border-2 border-[var(--viz-compare)] bg-[var(--surface)] p-3 space-y-2 text-xs shadow-sm"
        >
          <div className="font-bold text-[var(--ink)]">
            Program paused at `input()` — Prompt:{" "}
            <span className="font-mono-code text-[var(--ember)]">{artifact.needInput.prompt || "(no prompt)"}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 items-center">
            <input
              type="text"
              aria-label="Standard input line"
              value={needInputDraft}
              onChange={(e) => setNeedInputDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const next = [...stdinLines, needInputDraft];
                  setStdinLines(next);
                  setNeedInputDraft("");
                  void handleRunTrace(next, false);
                }
              }}
              placeholder="Type a line for input()..."
              className="flex-1 min-w-[150px] rounded-lg border border-[var(--line-control)] bg-[var(--surface-2)] px-2.5 py-1 font-mono-code text-xs"
            />
            <button
              type="button"
              onClick={() => {
                const next = [...stdinLines, needInputDraft];
                setStdinLines(next);
                setNeedInputDraft("");
                void handleRunTrace(next, false);
              }}
              className="btn-tactile rounded-full bg-[var(--ember-btn)] px-3 py-1 font-semibold text-white"
            >
              Supply Line &amp; Replay
            </button>
            <button
              type="button"
              onClick={() => {
                setEofClosed(true);
                void handleRunTrace(stdinLines, true);
              }}
              className="btn-tactile rounded-full border border-[var(--line-control)] bg-[var(--surface)] px-2.5 py-1 font-semibold text-[var(--ink)]"
            >
              Send EOF (Ctrl+D)
            </button>
          </div>
          {stdinLines.length > 0 ? (
            <div className="text-[11px] text-[var(--ink-2)] font-mono-code">
              Recorded stdin lines: {JSON.stringify(stdinLines)}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Compact 1-Line Expandable Symbol Companion */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs space-y-1.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCompanionExpanded((x) => !x)}
            className="font-semibold text-[var(--ink)] flex items-center gap-1.5 min-w-0 truncate hover:text-[var(--ember)]"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[var(--viz-ptr-a)] shrink-0" />
            <span className="truncate">
              {companionMatch.idioms[0]
                ? `Idiom: ${companionMatch.idioms[0].title}`
                : companionMatch.symbol
                  ? `${companionMatch.symbol.name} — ${voice === "story" ? companionMatch.symbol.story : companionMatch.symbol.plain}`
                  : `Line ${cursorInfo.lineNumber} Companion — click token in editor`}
            </span>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCompanionExpanded(true);
                setPredictOpen((o) => !o);
              }}
              className="btn-tactile rounded-full border border-[var(--line-control)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink)]"
            >
              {predictOpen ? "Hide Predict" : "Predict"}
            </button>
            <button
              type="button"
              disabled={aiClarifyBusy}
              onClick={() => {
                setCompanionExpanded(true);
                void handleAskClaudeChunk();
              }}
              className="btn-tactile inline-flex items-center gap-1 rounded-full border border-[var(--line-control)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--ember)]"
            >
              <Sparkles className="h-3 w-3" />
              <span>{aiClarifyBusy ? "..." : "Ask Claude"}</span>
            </button>
          </div>
        </div>

        {companionExpanded ? (
          <div className="pt-1 border-t border-[var(--line)] space-y-1.5">
            {companionMatch.idioms[0] ? (
              <p className="text-[var(--ink-2)]">
                {voice === "story" ? companionMatch.idioms[0].story : companionMatch.idioms[0].plain}
                <span className="block mt-1 font-mono-code text-[11px] text-[var(--viz-muted)]">
                  Avoid: {companionMatch.idioms[0].commonMistake}
                </span>
              </p>
            ) : companionMatch.symbol ? (
              <p className="text-[var(--ink-2)]">
                {voice === "story" ? companionMatch.symbol.story : companionMatch.symbol.plain}
                {voice === "story" ? (
                  <span className="block mt-0.5 text-[11px] text-[var(--viz-compare)]">
                    Boundary: {companionMatch.symbol.breaks}
                  </span>
                ) : null}
              </p>
            ) : (
              <p className="text-[var(--ink-2)]">
                Place cursor over any Python syntax (`=`, `==`, `[]`, `enumerate`, `.get(..., 0) + 1`) to inspect its role.
              </p>
            )}

            {aiClarifyText ? (
              <div className="rounded-lg border border-[var(--viz-ptr-a)] bg-[var(--surface-2)] p-2 text-[var(--ink)]">
                {aiClarifyText}
              </div>
            ) : null}

            {predictOpen ? (
              <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-2 space-y-1.5">
                <label htmlFor="predict-draft" className="block font-semibold text-[var(--ink)]">
                  Predict outcome before stepping:
                </label>
                <input
                  id="predict-draft"
                  type="text"
                  value={predictionDraft}
                  onChange={(e) => setPredictionDraft(e.target.value)}
                  placeholder="e.g., returns [0, 1] after storing index 0..."
                  className="w-full rounded border border-[var(--line-control)] bg-[var(--surface)] px-2 py-1 font-mono-code text-xs"
                />
                {artifact ? (
                  <div className="text-[11px] text-[var(--ink-2)]">
                    <strong>Actual:</strong> {artifact.stdout || `${artifact.steps.length} trace steps recorded`}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Compact Tests / Debrief / Notes Tray */}
      <div className="h-[152px] flex flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden shadow-xs">
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--surface-2)] px-2.5 pt-1">
          <div className="flex gap-1" role="tablist">
            {(["tests", "debrief", "notes"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={bottomTab === t}
                onClick={() => setBottomTab(t)}
                className={`rounded-t-lg border border-b-0 px-3 py-1 text-xs font-semibold capitalize ${
                  bottomTab === t
                    ? "border-[var(--line)] bg-[var(--surface)] text-[var(--ember)]"
                    : "border-transparent text-[var(--ink-2)]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          {activeProblem.unseenDay3Tests.length > 0 ? (
            <button
              type="button"
              onClick={() => void handleRunTests("day3")}
              className="btn-tactile rounded-full border border-[var(--viz-memo)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--viz-memo)] hover:bg-[var(--bg)]"
            >
              Run Day-3 Unseen ({activeProblem.unseenDay3Tests.length})
            </button>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 text-xs">
          {bottomTab === "tests" ? (
            testResults.length === 0 ? (
              <p className="text-[var(--ink-2)]">
                Click <strong>Run Tests</strong> to verify all examples and hidden edge cases inside Pyodide.
              </p>
            ) : (
              <div className="space-y-1.5" data-testid="test-results">
                <div className="font-semibold text-[var(--ink)]">
                  {testSuiteMode === "day3" ? "Day-3 Unseen Check: " : "Test Suite: "}
                  {testResults.filter((r) => r.passed).length} / {testResults.length} passed
                </div>
                {testResults.map((r) => (
                  <div
                    key={r.id}
                    className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                      r.passed ? "border-[var(--viz-done)] bg-[var(--bg)]" : "border-[var(--viz-error)] bg-[var(--bg)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-semibold">
                        {r.passed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--viz-done)] shrink-0" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-[var(--viz-error)] shrink-0" />
                        )}
                        <span>{r.id}</span>
                      </div>
                      <div className="font-mono-code text-[11px] text-[var(--ink-2)] truncate">
                        Expected {formatTaggedPyValue(r.expected)} · Got {r.error ? r.error : formatTaggedPyValue(r.actual)}
                      </div>
                    </div>
                    <span className="font-mono-code tabular-nums text-[10px] text-[var(--ink-2)] shrink-0">
                      {r.durationMs.toFixed(1)}ms
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : null}

          {bottomTab === "debrief" ? (
            <div className="space-y-2" data-testid="debrief-panel">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeProblem.solvedUnaided}
                    onChange={(e) => updateProblem((p) => ({ ...p, solvedUnaided: e.target.checked }))}
                    className="accent-[var(--viz-done)]"
                  />
                  <span>Solved unaided</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeProblem.gotItConfirmed}
                    onChange={(e) => updateProblem((p) => ({ ...p, gotItConfirmed: e.target.checked }))}
                    className="accent-[var(--ember)]"
                  />
                  <span>I follow this approach</span>
                </label>
              </div>

              <div className="space-y-1">
                <label htmlFor="explain-back-input" className="block font-semibold text-[var(--ink)]">
                  Explain Back (Missing / Partial / Clear Purpose):
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="explain-back-input"
                    type="text"
                    value={activeProblem.explainBackText}
                    onChange={(e) => updateProblem((p) => ({ ...p, explainBackText: e.target.value }))}
                    placeholder="I stored seen numbers in a dict so finding target - num takes O(1)..."
                    className="flex-1 rounded-lg border border-[var(--line-control)] bg-[var(--bg)] px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    disabled={explainBusy}
                    onClick={() => void handleEvaluateExplainBack()}
                    className="btn-tactile rounded-full bg-[var(--ember-btn)] px-3 py-1 font-semibold text-white disabled:opacity-50"
                  >
                    {explainBusy ? "Checking..." : "Evaluate"}
                  </button>
                </div>
              </div>
              {explainFeedback ? (
                <p className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2 py-1 text-[11px] text-[var(--ink)]">
                  {explainFeedback}
                </p>
              ) : null}
              {activeProblem.nextReviewAtIso ? (
                <p className="text-[11px] text-[var(--viz-done)]">
                  Next unseen review: {activeProblem.nextReviewAtIso.slice(0, 10)} (interval {activeProblem.reviewStepDays}d)
                </p>
              ) : null}
            </div>
          ) : null}

          {bottomTab === "notes" ? (
            <div className="h-full flex flex-col gap-1.5">
              <textarea
                aria-label="Personal notes for active problem"
                value={noteText}
                onChange={(e) => {
                  const v = e.target.value;
                  const targetProblemId = activeProblem.id;
                  setNoteText(v);
                  enqueueDraftSave(
                    `note:${targetProblemId}`,
                    () => saveNote(targetProblemId, v),
                    300
                  );
                }}
                placeholder="Capture invariants or edge cases (auto-saved in IndexedDB)..."
                className="flex-1 w-full resize-none rounded-lg border border-[var(--line-control)] bg-[var(--bg)] p-2 text-xs text-[var(--ink)]"
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

  const renderTheaterPane = (fullWidth: boolean, mobileVisible: boolean) => (
    <div
      ref={pane3Ref}
      tabIndex={-1}
      style={{ "--pane-grow": normalizedPercents.theater } as React.CSSProperties}
      className={`${mobileVisible ? "block" : "hidden lg:block"} min-w-0 min-h-[420px] lg:h-[calc(100dvh-5.5rem)] outline-none w-full ${
        fullWidth ? "lg:flex-1" : "lg:w-0 lg:[flex:var(--pane-grow)_1_0%]"
      }`}
    >
      <StageOrchestrator
        store={store}
        artifact={artifact}
        problem={activeProblem}
        voice={voice}
        theme={theme}
        hoveredEntityId={hoveredEntityId}
        onHoverEntity={setHoveredEntityId}
        onRunTrace={() => void handleRunTrace()}
        onLoadCode={(altCode) => {
          handleCodeChange(altCode);
          void handleRunTrace(undefined, undefined, altCode);
        }}
        requestedEngine={requestedEngine}
        onEngineChange={setRequestedEngine}
        languageHintAction={
          foreignLangHint
            ? {
                label: foreignLangHint.label,
                onSwitch: () => handleLanguageChange(foreignLangHint.targetLang, true),
              }
            : undefined
        }
        complexityProbe={complexityProbe}
        complexityBusy={complexityBusy}
        onRunComplexityProbe={() => void handleRunComplexityProbe()}
        theaterExpanded={maximizedPane === "theater"}
        onToggleTheater={() => setMaximizedPane((m) => (m === "theater" ? null : "theater"))}
        children2DFlow={
          <VisualInspector
            embeddedStage
            store={store}
            artifact={artifact}
            problem={activeProblem}
            staticWarnings={staticWarnings}
            voice={voice}
            theme={theme}
            hoveredEntityId={hoveredEntityId}
            onHoverEntity={setHoveredEntityId}
            onHoverExprSpan={setHoveredExprSpan}
            pinnedView="memory_flow"
            onChangeView={(nextView) => {
              setInspectorView(nextView);
              if (nextView === "scaling" && !complexityProbe && !complexityBusy && activeProblem.entryFunction) {
                void handleRunComplexityProbe();
              }
            }}
            complexityProbe={complexityProbe}
            complexityBusy={complexityBusy}
            onRunComplexityProbe={() => void handleRunComplexityProbe()}
            onRunTrace={() => void handleRunTrace()}
            onLoadAlternativeCode={(altCode) => {
              handleCodeChange(altCode);
              void handleRunTrace(undefined, undefined, altCode);
            }}
            theaterExpanded={maximizedPane === "theater"}
            onToggleTheater={() => setMaximizedPane((m) => (m === "theater" ? null : "theater"))}
          />
        }
      />
    </div>
  );

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden flex flex-col bg-[var(--bg)] text-[var(--ink)]">
      {/* Uncluttered Single-Row Atelier Studio Instrument Header */}
      <header className="px-3 pt-2.5 pb-1 shrink-0 relative z-30">
        <div className="min-h-[52px] rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 shadow-sm flex flex-wrap xl:flex-nowrap items-center justify-between gap-2">
          {/* Left: Brand + Mode Switcher + Problem Selector */}
          <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              <Link href="/" className="flex items-center gap-2 hover:opacity-90" title="Back to Landing Overview">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="2" y="2" width="20" height="20" rx="6" fill="var(--ember-btn)" />
                  <path d="M8 9L11.5 12L8 15M13 15H16.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="font-bold text-sm tracking-tight text-[var(--ink)] whitespace-nowrap">
                  CodeAtelier
                </span>
              </Link>
              <Link
                href="/problems"
                className="hidden sm:inline-flex items-center rounded-md border border-[var(--line-control)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-2)] hover:text-[var(--ink)]"
              >
                14 Patterns
              </Link>
              <Link
                href="/studio"
                className="hidden md:inline-flex items-center rounded-md border border-[var(--line-control)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-2)] hover:text-[var(--ink)]"
              >
                Graphics Lab
              </Link>
            </div>

            <div className="inline-flex rounded-full border border-[var(--line-control)] bg-[var(--surface-2)] p-0.5 text-[11px] shrink-0">
              <button
                type="button"
                onClick={() => setWorkspaceMode("studio")}
                className={`rounded-full px-2.5 py-0.5 font-semibold whitespace-nowrap ${
                  workspaceMode === "studio" ? "bg-[var(--ember-btn)] text-white" : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                DSA Studio
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode("lab")}
                className={`rounded-full px-2.5 py-0.5 font-semibold whitespace-nowrap ${
                  workspaceMode === "lab" ? "bg-[var(--ember-btn)] text-white" : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                Animation &amp; 3D Lab
              </button>
            </div>

            {workspaceMode === "studio" ? (
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Select active problem"
                  value={activeProblem.id}
                  onChange={(e) => selectProblem(e.target.value)}
                  className="max-w-[175px] rounded-full border border-[var(--line-control)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-semibold text-[var(--ink)] truncate"
                >
                  {visibleProblems.map((p) => (
                    <option key={p.id} value={p.id}>
                      {dueReviewIds.has(p.id) ? "[Due] " : ""}
                      {p.title}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Select programming language"
                  data-testid="language-selector"
                  value={activeLang}
                  onChange={(e) => handleLanguageChange(e.target.value as SupportedLanguage)}
                  className="rounded-full border border-[var(--line-control)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-semibold text-[var(--ink)]"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.shortLabel}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setCmdOpen(true)}
                  aria-label="Open Command Switcher"
                  title="Quick Switcher (Ctrl/Cmd + K)"
                  className="btn-tactile hidden xl:inline-flex items-center gap-1 rounded-full border border-[var(--line-control)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-2)] hover:text-[var(--ink)]"
                >
                  <Search className="h-3 w-3" aria-hidden="true" />
                  <span className="font-mono text-[10px]">⌘K</span>
                </button>
              </div>
            ) : null}
          </div>

          {/* Center: Window Visibility Toggles (Select 1, 2, or All 3 windows cleanly) */}
          {workspaceMode === "studio" ? (
            <div className="hidden md:flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] shrink-0" role="group" aria-label="Select visible workspace windows">
              <Columns3 className="h-3 w-3 text-[var(--ink-2)] mr-0.5" />
              {([
                { key: "problem", label: "Problem" },
                { key: "code", label: "Code" },
                { key: "theater", label: "Stage" },
              ] as const).map((item) => {
                const on = visibleWindows[item.key] && (!maximizedPane || maximizedPane === item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleWindow(item.key)}
                    className={`rounded-full px-2 py-0.5 font-semibold transition-colors ${
                      on ? "bg-[var(--surface)] text-[var(--ember)] border border-[var(--line)] shadow-xs" : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMaximizedPane(null);
                  setVisibleWindows({ problem: true, code: true, theater: true });
                  setPaneWeights({ problem: 23, code: 33, theater: 44 });
                }}
                title="Show all 3 windows and reset widths"
                className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-2)] hover:text-[var(--ember)]"
              >
                All
              </button>
            </div>
          ) : null}

          {/* Right: Core Execution, Cinema, Backup, Theme & Tools */}
          <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 shrink-0">
            {workspaceMode === "studio" ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleRunTrace()}
                  disabled={sandboxStatus === "booting"}
                  data-testid="run-trace-btn"
                  className="btn-tactile group inline-flex items-center gap-2 rounded-full bg-[var(--ember-btn)] pl-3.5 pr-1.5 py-1 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
                >
                  <span>{sandboxStatus === "booting" ? "Booting..." : "Run & Animate"}</span>
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/20 transition-transform group-hover:scale-105">
                    <Play className="h-3 w-3 fill-current" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleRunTests("standard")}
                  disabled={testsRunning || sandboxStatus === "booting"}
                  data-testid="run-tests-btn"
                  className="btn-tactile inline-flex items-center gap-1 rounded-full border border-[var(--viz-done)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--viz-done)] hover:bg-[var(--surface-2)] whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{testsRunning ? "Testing..." : "Run Tests"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMaximizedPane((m) => (m === "theater" ? null : "theater"))}
                  className="btn-tactile hidden lg:inline-flex items-center gap-1 rounded-full border border-[var(--line-control)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--ember)]"
                >
                  {maximizedPane === "theater" ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  <span>{maximizedPane === "theater" ? "Studio" : "Cinema"}</span>
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={() => void handleExportJson()}
              title="Export JSON backup"
              aria-label="Export JSON backup"
              className="btn-tactile rounded-full border border-[var(--line-control)] p-1.5 text-[var(--ink)] hover:border-[var(--ember)]"
            >
              <Download className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              title="Import JSON backup"
              aria-label="Import JSON backup"
              className="btn-tactile rounded-full border border-[var(--line-control)] p-1.5 text-[var(--ink)] hover:border-[var(--ember)]"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>
            <input ref={importInputRef} type="file" accept="application/json" onChange={handleImportFile} className="hidden" />

            <button
              type="button"
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
              className="btn-tactile rounded-full border border-[var(--line-control)] p-1.5 text-[var(--ink)] hover:border-[var(--ember)]"
            >
              {theme === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            </button>

            {/* Tidy Options Popover */}
            <div className="relative">
              <button
                type="button"
                aria-label="Workspace options"
                onClick={() => setShowMoreMenu((s) => !s)}
                className="btn-tactile inline-flex items-center gap-1 rounded-full border border-[var(--line-control)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--ember)]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Tools</span>
              </button>

              {showMoreMenu ? (
                <div className="absolute right-0 mt-1.5 w-56 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-2 shadow-xl space-y-1 text-xs z-50">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeLang === "python") {
                        const freshStub = getStarterCodeForLanguage(activeProblem, "python");
                        updateProblem((p) => ({ ...p, userCode: freshStub }));
                      } else {
                        const draftKey = makeDraftKey(activeProblem.id, activeLang);
                        const freshStub = getStarterCodeForLanguage(activeProblem, activeLang);
                        setLangCodeDrafts((prev) => {
                          const next = { ...prev };
                          delete next[draftKey];
                          return next;
                        });
                        enqueueDraftSave(
                          draftKey,
                          () => saveLanguageDraft(activeProblem.id, activeLang, freshStub, false),
                          0
                        );
                      }
                      store.loadArtifact(null);
                      setArtifact(null);
                      setShowMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset starter code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = voice === "story" ? "plain" : "story";
                      setVoice(next);
                      setRegister(next);
                      setShowMoreMenu(false);
                    }}
                    className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
                  >
                    <span>Voice Register</span>
                    <strong className="capitalize">{voice}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewQueueOnly((r) => !r);
                      setShowMoreMenu(false);
                    }}
                    className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
                  >
                    <span>Day-3 Review Due filter</span>
                    <strong>{reviewQueueOnly ? "ON" : `(${dueReviewIds.size})`}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setComfort((c) => (c === "standard" ? "relaxed" : "standard"));
                      setShowMoreMenu(false);
                    }}
                    className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
                  >
                    <span>Reading Comfort (Aa+)</span>
                    <strong>{comfort === "relaxed" ? "ON" : "OFF"}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMaximizedPane(null);
                      setVisibleWindows({ problem: true, code: true, theater: true });
                      setPaneWeights({ problem: 23, code: 33, theater: 44 });
                      setShowMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
                  >
                    <Columns3 className="h-3.5 w-3.5" />
                    <span>Reset all window widths</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowShortcutsModal(true);
                      setShowMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
                  >
                    <Keyboard className="h-3.5 w-3.5" />
                    <span>Keyboard shortcuts (?)</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      {/* Runtime / Sandbox Banner */}
      {runtimeNotice ? (
        <div
          role="status"
          className="mx-3 mt-1 rounded-xl border border-[var(--viz-compare)] bg-[var(--surface)] px-4 py-1.5 text-xs text-[var(--ink)] flex items-center justify-between gap-2"
        >
          <span>{runtimeNotice}</span>
          <button type="button" onClick={() => setRuntimeNotice(null)} className="underline text-[var(--ink-2)]">
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Main Workspace Area: Either Multi-Window Resizable DSA Studio OR 9-Level Animation & 3D Universe Lab */}
      {workspaceMode === "lab" ? (
        <main className="flex-1 overflow-y-auto">
          <AnimationLab />
        </main>
      ) : (
        <>
          {/* Compact Mobile Studio Switcher (< 1024px) */}
          <div
            role="tablist"
            aria-label="Mobile Studio Panels"
            data-testid="mobile-pane-tabs"
            className="flex lg:hidden items-center gap-1 px-3 pt-1 shrink-0"
          >
            {(
              [
                { key: "problem", label: "Problem" },
                { key: "code", label: "Code" },
                { key: "theater", label: "Stage" },
              ] as const
            ).map((tab) => {
              const selected = mobilePane === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setMobilePane(tab.key)}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                    selected
                      ? "border-[var(--ember)] bg-[var(--ember-btn)] text-white shadow-sm"
                      : "border-[var(--line-control)] bg-[var(--surface)] text-[var(--ink-2)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <main
            ref={workspaceRowRef}
            className="flex-1 flex flex-col lg:flex-row gap-2.5 lg:gap-0 p-3 min-h-0 overflow-y-auto lg:overflow-hidden"
          >
            {activeOrder.map((paneKey, idx) => {
              const fullWidth = activeOrder.length === 1;
              const prevKey = idx > 0 ? activeOrder[idx - 1] : null;
              const mobileVisible = paneKey === mobilePane || maximizedPane !== null;
              return (
                <div key={paneKey} className="contents">
                  {prevKey ? (
                    <div
                      role="separator"
                      tabIndex={0}
                      aria-orientation="vertical"
                      aria-label={`Resize ${prevKey} and ${paneKey} panels`}
                      onPointerDown={(e) => startResizeDrag(prevKey, paneKey, e)}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowLeft") {
                          e.preventDefault();
                          nudgeSplit(prevKey, paneKey, -3);
                        } else if (e.key === "ArrowRight") {
                          e.preventDefault();
                          nudgeSplit(prevKey, paneKey, 3);
                        }
                      }}
                      className="hidden lg:flex w-2.5 shrink-0 items-center justify-center cursor-col-resize group select-none focus-visible:outline-none"
                    >
                      <div className="h-12 w-1 rounded-full bg-[var(--line-control)] opacity-50 group-hover:opacity-100 group-focus-visible:opacity-100 group-hover:bg-[var(--ember)] group-focus-visible:bg-[var(--ember)] transition-opacity" />
                    </div>
                  ) : null}
                  {paneKey === "problem"
                    ? renderProblemPane(fullWidth, mobileVisible)
                    : paneKey === "code"
                      ? renderCodePane(fullWidth, mobileVisible)
                      : renderTheaterPane(fullWidth, mobileVisible)}
                </div>
              );
            })}
          </main>
        </>
      )}

      {/* Safe Shortcuts Dialog */}
      {showShortcutsModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard Shortcuts"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowShortcutsModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[var(--ink)]">Browser-Safe Shortcuts</h2>
              <button type="button" onClick={() => setShowShortcutsModal(false)} className="text-xs underline text-[var(--ink-2)]">
                Close
              </button>
            </div>
            <ul className="space-y-2 text-xs">
              <li className="flex justify-between">
                <span>Focus Problem Decoder</span>
                <kbd className="font-mono-code rounded border border-[var(--line-control)] px-1.5 py-0.5">Alt + 1</kbd>
              </li>
              <li className="flex justify-between">
                <span>Focus Python Editor</span>
                <kbd className="font-mono-code rounded border border-[var(--line-control)] px-1.5 py-0.5">Alt + 2</kbd>
              </li>
              <li className="flex justify-between">
                <span>Focus Visual Theater</span>
                <kbd className="font-mono-code rounded border border-[var(--line-control)] px-1.5 py-0.5">Alt + 3</kbd>
              </li>
              <li className="flex justify-between">
                <span>Exit Full-Screen Pane</span>
                <kbd className="font-mono-code rounded border border-[var(--line-control)] px-1.5 py-0.5">Esc</kbd>
              </li>
              <li className="flex justify-between">
                <span>Run &amp; Animate Code</span>
                <kbd className="font-mono-code rounded border border-[var(--line-control)] px-1.5 py-0.5">Ctrl/Cmd + Enter</kbd>
              </li>
              <li className="flex justify-between">
                <span>Run Function Tests</span>
                <kbd className="font-mono-code rounded border border-[var(--line-control)] px-1.5 py-0.5">Ctrl/Cmd + Shift + Enter</kbd>
              </li>
              <li className="flex justify-between">
                <span>Toggle this Help Sheet</span>
                <kbd className="font-mono-code rounded border border-[var(--line-control)] px-1.5 py-0.5">?</kbd>
              </li>
              <li className="flex justify-between">
                <span>Command Switcher</span>
                <kbd className="font-mono-code rounded border border-[var(--line-control)] px-1.5 py-0.5">Ctrl/Cmd + K</kbd>
              </li>
            </ul>
          </div>
        </div>
      ) : null}

      <CommandPaletteModal
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        problems={problems}
        activeProblemId={activeProblem.id}
        onSelectProblem={selectProblem}
        activeLanguage={activeLang}
        onSelectLanguage={(lang) => handleLanguageChange(lang)}
        activeEngine={requestedEngine}
        onSelectEngine={(eng) => {
          setRequestedEngine(eng);
          setVisibleWindows((vw) => ({ ...vw, theater: true }));
        }}
        onSelectWindowLayout={(layout) => {
          if (layout === "all") {
            setMaximizedPane(null);
            setVisibleWindows({ problem: true, code: true, theater: true });
          } else if (layout === "code") {
            setMaximizedPane("code");
          } else if (layout === "statement") {
            setMaximizedPane("problem");
          } else {
            setMaximizedPane("theater");
          }
        }}
      />
    </div>
  );
}
