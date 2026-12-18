"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Columns3,
  Download,
  FileText,
  HelpCircle,
  Keyboard,
  LayoutGrid,
  Moon,
  PanelLeftOpen,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Type,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import type { z } from "zod";
import { CodeAtelierLogo } from "@/components/ui/CodeAtelierLogo";
import { RichCodeProse } from "@/components/ui/RichCodeProse";
import { CURATED_SEED_PROBLEMS } from "@/lib/curated-seed";
import { matchSymbolOrIdiom } from "@/lib/dictionary";
import { sharedJsSandboxClient } from "@/lib/js-sandbox-client";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "@/lib/language-config";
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
import { getSolutionCodeForLanguage, getStarterCodeForLanguage } from "@/lib/polyglot-adapters";
import { computeAnchoredPopoverPosition, type AnchoredPopoverCoords } from "@/lib/popover-position";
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
import { SEMANTIC_MARKERS } from "@/lib/viz-tokens";
import { CodeEditor, type InlineValueBadge, type SubgoalRange } from "./CodeEditor";
import { CommandPaletteModal, type PaletteWindowLayout } from "./CommandPaletteModal";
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
import type { VisualEngineId } from "./visuals/EngineRegistry";
import { StageOrchestrator } from "./visuals/StageOrchestrator";

type TestRunResult = z.infer<typeof TestRunResultSchema>;
type PaneKey = "problem" | "code" | "theater";
type BottomDrawerTab = "tests" | "debrief" | "notes" | "companion";
type FontMode = "sans" | "dyslexic";

const PANE_WEIGHTS_STORAGE_KEY = "codeatelier.workbench.paneWeights.v1";
const PREFS_STORAGE_KEY = "codeatelier.workbench.prefs.v1";
const DEFAULT_PANE_WEIGHTS: Record<PaneKey, number> = { problem: 26, code: 34, theater: 40 };
const PANE_MIN_PX: Record<PaneKey, number> = { problem: 280, code: 340, theater: 340 };

const DIFFICULTY_PILL_CLASSES: Record<WorkbenchProblem["difficulty"], string> = {
  easy: "border-[var(--accent-success)]/45 bg-[var(--accent-success)]/10 text-[var(--accent-success-cta)] dark:text-[var(--accent-success)]",
  medium: "border-[var(--accent-compare)]/45 bg-[var(--accent-compare)]/10 text-[var(--accent-compare-ink)]",
  hard: "border-[var(--accent-danger)]/45 bg-[var(--accent-danger)]/10 text-[var(--accent-danger-ink)]",
};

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

function getEffectiveMinWeight(
  key: PaneKey,
  totalPx: number,
  combinedVisibleWeight: number,
  activeOrder: PaneKey[]
): number {
  const totalMinPx = activeOrder.reduce((acc, k) => acc + PANE_MIN_PX[k], 0);
  const scale = totalPx > 0 && totalMinPx > totalPx ? totalPx / totalMinPx : 1;
  const targetMinPx = PANE_MIN_PX[key] * scale;
  if (totalPx <= 0) return combinedVisibleWeight * 0.2;
  return Math.max(combinedVisibleWeight * 0.16, (targetMinPx / totalPx) * combinedVisibleWeight);
}

export function WorkbenchClient({
  localToken,
  initialProblemId,
  initialOpenByop = false,
  initialEngine,
}: WorkbenchClientProps) {
  const [store] = useState<StepperStore>(() => new StepperStore());
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, () => null);

  // Viewport geometry (SSR-safe defaults, synchronized on client resize)
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 800,
  });
  const isMobile = viewport.width < 768;
  const isTablet = viewport.width >= 768 && viewport.width < 1280;
  const isCompactHeight = viewport.height <= 780;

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

  const [mobilePane, setMobilePane] = useState<PaneKey>(() => (initialOpenByop ? "problem" : "code"));
  const [problemSheetOpen, setProblemSheetOpen] = useState(false);

  // Multi-Window Visibility, Fullscreen & Drag Resize Weights
  const [visibleWindows, setVisibleWindows] = useState<Record<PaneKey, boolean>>({
    problem: true,
    code: true,
    theater: true,
  });
  const [layoutOverride, setLayoutOverride] = useState(false);
  const [maximizedPane, setMaximizedPane] = useState<PaneKey | null>(null);
  const [paneWeights, setPaneWeights] = useState<Record<PaneKey, number>>(DEFAULT_PANE_WEIGHTS);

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
  const [fontMode, setFontMode] = useState<FontMode>("sans");
  const [voice, setVoice] = useState<VoiceMode>("story");
  const [register, setRegister] = useState<StatementRegister>("story");
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showNoticesModal, setShowNoticesModal] = useState(false);

  // Anchored header popovers (`Layout ▾` & `Tools ▾`)
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [layoutPopoverPos, setLayoutPopoverPos] = useState<AnchoredPopoverCoords | null>(null);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [toolsPopoverPos, setToolsPopoverPos] = useState<AnchoredPopoverCoords | null>(null);

  // Execution & Inspector state
  const [sandboxStatus, setSandboxStatus] = useState<"idle" | "booting" | "ready" | "error">("idle");
  const [tracingBusy, setTracingBusy] = useState(false);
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
  const [predictionDraft, setPredictionDraft] = useState("");

  // Bottom Center Drawer (`Tests | Debrief | Notes | Line Companion`)
  const [bottomTab, setBottomTab] = useState<BottomDrawerTab>("tests");
  const [bottomDrawerOverride, setBottomDrawerOverride] = useState<boolean | null>(null);
  const bottomDrawerExpanded = bottomDrawerOverride ?? !isCompactHeight;
  const [prefsHydrated, setPrefsHydrated] = useState(false);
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
  const layoutBtnRef = useRef<HTMLButtonElement | null>(null);
  const layoutPopoverRef = useRef<HTMLDivElement | null>(null);
  const toolsBtnRef = useRef<HTMLButtonElement | null>(null);
  const toolsPopoverRef = useRef<HTMLDivElement | null>(null);

  // Sync viewport dimensions & hydrate client preferences / pane weights safely after mount
  useEffect(() => {
    const syncViewport = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };

    const hydrateTimer = window.setTimeout(() => {
      syncViewport();
      if (window.innerWidth >= 768 && window.innerWidth < 1280 && initialOpenByop) {
        setProblemSheetOpen(true);
      }

      try {
        const rawWeights = window.localStorage.getItem(PANE_WEIGHTS_STORAGE_KEY);
        if (rawWeights) {
          const parsed = JSON.parse(rawWeights) as Partial<Record<PaneKey, unknown>>;
          if (
            typeof parsed.problem === "number" &&
            typeof parsed.code === "number" &&
            typeof parsed.theater === "number" &&
            parsed.problem >= 10 &&
            parsed.code >= 15 &&
            parsed.theater >= 15
          ) {
            setPaneWeights({
              problem: parsed.problem,
              code: parsed.code,
              theater: parsed.theater,
            });
          }
        }
      } catch (err) {
        console.warn("Unable to read saved pane weights:", err);
      }

      try {
        const rawPrefs = window.localStorage.getItem(PREFS_STORAGE_KEY);
        if (rawPrefs) {
          const parsed = JSON.parse(rawPrefs) as {
            theme?: "light" | "dark";
            comfort?: "standard" | "relaxed";
            fontMode?: FontMode;
            voice?: VoiceMode;
          };
          if (parsed.theme === "light" || parsed.theme === "dark") setTheme(parsed.theme);
          if (parsed.comfort === "standard" || parsed.comfort === "relaxed") setComfort(parsed.comfort);
          if (parsed.fontMode === "sans" || parsed.fontMode === "dyslexic") setFontMode(parsed.fontMode);
          if (parsed.voice === "story" || parsed.voice === "plain") {
            setVoice(parsed.voice);
            setRegister(parsed.voice);
          }
        }
      } catch (err) {
        console.warn("Unable to read saved workspace prefs:", err);
      }

      setPrefsHydrated(true);
    }, 0);

    window.addEventListener("resize", syncViewport);
    return () => {
      window.clearTimeout(hydrateTimer);
      window.removeEventListener("resize", syncViewport);
    };
  }, [initialOpenByop]);

  // Persist pane weights cleanly after hydration
  useEffect(() => {
    if (!prefsHydrated) return;
    try {
      window.localStorage.setItem(PANE_WEIGHTS_STORAGE_KEY, JSON.stringify(paneWeights));
    } catch (err) {
      console.warn("Failed to persist pane weights:", err);
    }
  }, [paneWeights, prefsHydrated]);

  // Persist preferences & reflect DOM attributes
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-comfort", comfort);
    document.documentElement.setAttribute("data-font", fontMode);
    if (!prefsHydrated) return;
    try {
      window.localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ theme, comfort, fontMode, voice })
      );
    } catch (err) {
      console.warn("Failed to persist workspace prefs:", err);
    }
  }, [theme, comfort, fontMode, voice, prefsHydrated]);

  // Reposition or close anchored popovers on outside click / resize
  useEffect(() => {
    if (!layoutMenuOpen && !toolsMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        layoutMenuOpen &&
        layoutPopoverRef.current &&
        !layoutPopoverRef.current.contains(target) &&
        !layoutBtnRef.current?.contains(target)
      ) {
        setLayoutMenuOpen(false);
      }
      if (
        toolsMenuOpen &&
        toolsPopoverRef.current &&
        !toolsPopoverRef.current.contains(target) &&
        !toolsBtnRef.current?.contains(target)
      ) {
        setToolsMenuOpen(false);
      }
    };
    const onResize = () => {
      if (layoutMenuOpen && layoutBtnRef.current) {
        setLayoutPopoverPos(
          computeAnchoredPopoverPosition(layoutBtnRef.current.getBoundingClientRect(), 268, 360, 12)
        );
      }
      if (toolsMenuOpen && toolsBtnRef.current) {
        setToolsPopoverPos(
          computeAnchoredPopoverPosition(toolsBtnRef.current.getBoundingClientRect(), 268, 430, 12)
        );
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", onResize);
    };
  }, [layoutMenuOpen, toolsMenuOpen]);

  useEffect(() => {
    let cancelled = false;
    void loadAllProblems()
      .then((loaded) => {
        if (!cancelled && loaded.length > 0) {
          setProblems(loaded);
          setActiveId((prev) => (loaded.some((p) => p.id === prev) ? prev : loaded[0]!.id));
        }
      })
      .catch((err) => {
        console.warn("IndexedDB loadAllProblems fallback to curated seed:", err);
      });

    void loadAllLanguageDrafts()
      .then((drafts) => {
        if (!cancelled && Object.keys(drafts).length > 0) {
          setLangCodeDrafts((prev) => ({ ...drafts, ...prev }));
        }
      })
      .catch((err) => {
        console.warn("IndexedDB loadAllLanguageDrafts warning:", err);
      });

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
      .catch((err) => {
        console.warn("IndexedDB loadNote warning:", err);
      });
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
          .catch((err) => {
            console.warn("Polyglot lint warning:", err);
          });
      }, 450);
      return () => window.clearTimeout(timer);
    }
    if (sandboxStatus !== "ready" || !sharedSandboxClient) return;
    const timer = window.setTimeout(() => {
      void sharedSandboxClient
        ?.lint(activeCode)
        .then((items) => setLintItems(items))
        .catch((err) => {
          console.warn("Python lint warning:", err);
        });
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
    void flushPendingDraftSaves().catch((err) => {
      console.warn("Draft flush before switching problem:", err);
    });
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
      setTracingBusy(true);
      setRuntimeNotice(null);
      const targetLang = overrideLang ?? activeLang;
      const codeToRun =
        overrideCode ??
        (overrideLang && overrideLang !== activeLang
          ? langCodeDrafts[`${activeProblem.id}:${targetLang}`] ?? getStarterCodeForLanguage(activeProblem, targetLang)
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
      } finally {
        if (seq === runSeqRef.current) {
          setTracingBusy(false);
        }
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
      const nextCode = preserveCurrentCode
        ? activeCode
        : nextLang === "python"
          ? activeProblem.userCode
          : langCodeDrafts[`${activeProblem.id}:${nextLang}`] ?? getStarterCodeForLanguage(activeProblem, nextLang);
      void handleRunTrace(undefined, undefined, nextCode, nextLang);
    },
    [activeCode, activeProblem, handleRunTrace, langCodeDrafts]
  );

  // Auto-warm and trace starter example cleanly on load (non-blocking UI)
  useEffect(() => {
    if (autoWarmedRef.current) return;
    let cancelled = false;
    const targetId = initialProblemId || CURATED_SEED_PROBLEMS[0]!.id;
    const starter = CURATED_SEED_PROBLEMS.find((p) => p.id === targetId) ?? CURATED_SEED_PROBLEMS[0]!;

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
            }. Click Run & Step to retry or switch to JavaScript/TS.`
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
      setBottomDrawerOverride(true);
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

  // Global keyboard shortcuts (`Cmd/Ctrl+K`, `F11`, `Alt+1/2/3`, `?`, `Escape`)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
        return;
      }
      if (e.key === "F11") {
        e.preventDefault();
        setMaximizedPane((m) => (m === "code" ? null : "code"));
        return;
      }
      if (e.key === "Escape") {
        setMaximizedPane(null);
        setLayoutMenuOpen(false);
        setToolsMenuOpen(false);
        setShowShortcutsModal(false);
        setShowNoticesModal(false);
        setProblemSheetOpen(false);
        setCmdOpen(false);
      } else if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === "1") {
          e.preventDefault();
          if (isTablet) {
            setProblemSheetOpen(true);
          } else if (isMobile) {
            setMobilePane("problem");
          } else {
            setVisibleWindows((vw) => ({ ...vw, problem: true }));
            setLayoutOverride(true);
            setMaximizedPane(null);
            pane1Ref.current?.focus();
          }
        } else if (e.key === "2") {
          e.preventDefault();
          if (isMobile) {
            setMobilePane("code");
          } else {
            setVisibleWindows((vw) => ({ ...vw, code: true }));
            setMaximizedPane(null);
            editorFocusRef.current?.();
          }
        } else if (e.key === "3") {
          e.preventDefault();
          if (isMobile) {
            setMobilePane("theater");
          } else {
            setVisibleWindows((vw) => ({ ...vw, theater: true }));
            setMaximizedPane(null);
            pane3Ref.current?.focus();
          }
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
  }, [isMobile, isTablet]);

  const applyWindowLayout = useCallback((layout: PaletteWindowLayout) => {
    setLayoutOverride(true);
    if (layout === "all") {
      setMaximizedPane(null);
      setVisibleWindows({ problem: true, code: true, theater: true });
      setProblemSheetOpen(false);
    } else if (layout === "code-visual") {
      setMaximizedPane(null);
      setVisibleWindows({ problem: false, code: true, theater: true });
    } else if (layout === "problem-code") {
      setMaximizedPane(null);
      setVisibleWindows({ problem: true, code: true, theater: false });
      setProblemSheetOpen(false);
    } else if (layout === "code") {
      setMaximizedPane("code");
    } else if (layout === "statement") {
      setMaximizedPane("problem");
      setProblemSheetOpen(false);
    } else {
      setMaximizedPane("theater");
    }
  }, []);

  // Effective visible panes per responsive breakpoint
  const effectiveVisible = useMemo<Record<PaneKey, boolean>>(() => {
    if (isTablet && !layoutOverride) {
      return { problem: false, code: true, theater: true };
    }
    return visibleWindows;
  }, [isTablet, layoutOverride, visibleWindows]);

  const activeOrder = useMemo<PaneKey[]>(() => {
    if (isMobile) return ["problem", "code", "theater"];
    if (maximizedPane) return [maximizedPane];
    const order = (["problem", "code", "theater"] as const).filter((k) => effectiveVisible[k]);
    return order.length > 0 ? [...order] : ["code"];
  }, [isMobile, maximizedPane, effectiveVisible]);

  const normalizedPercents = useMemo<Record<PaneKey, number>>(() => {
    const sum = activeOrder.reduce((acc, k) => acc + paneWeights[k], 0) || 100;
    return {
      problem: (paneWeights.problem / sum) * 100,
      code: (paneWeights.code / sum) * 100,
      theater: (paneWeights.theater / sum) * 100,
    };
  }, [activeOrder, paneWeights]);

  // Interactive Pointer Drag Splitter Handler (with pixel minimum clamping)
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
      // Synthetic pointer events in unit/e2e tests may not register pointer capture
    }

    const startX = e.clientX;
    const startLeftW = paneWeights[leftKey];
    const startRightW = paneWeights[rightKey];
    const combinedVisibleWeight = activeOrder.reduce((acc, k) => acc + paneWeights[k], 0) || 100;
    const minLeftW = getEffectiveMinWeight(leftKey, totalPx, combinedVisibleWeight, activeOrder);
    const minRightW = getEffectiveMinWeight(rightKey, totalPx, combinedVisibleWeight, activeOrder);

    const onMove = (ev: PointerEvent) => {
      const deltaPx = ev.clientX - startX;
      const deltaWeight = (deltaPx / totalPx) * combinedVisibleWeight;
      const maxLeft = Math.max(minLeftW, startLeftW + startRightW - minRightW);
      const clampedLeft = Math.max(minLeftW, Math.min(maxLeft, startLeftW + deltaWeight));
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
    const totalPx = workspaceRowRef.current?.getBoundingClientRect().width ?? 1280;
    const startLeftW = paneWeights[leftKey];
    const startRightW = paneWeights[rightKey];
    const combinedVisibleWeight = activeOrder.reduce((acc, k) => acc + paneWeights[k], 0) || 100;
    const minLeftW = getEffectiveMinWeight(leftKey, totalPx, combinedVisibleWeight, activeOrder);
    const minRightW = getEffectiveMinWeight(rightKey, totalPx, combinedVisibleWeight, activeOrder);
    const maxLeft = Math.max(minLeftW, startLeftW + startRightW - minRightW);
    const clampedLeft = Math.max(minLeftW, Math.min(maxLeft, startLeftW + deltaPct));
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

  const paletteProblems = useMemo(() => {
    if (!reviewQueueOnly) return problems;
    const filtered = problems.filter((p) => dueReviewIds.has(p.id));
    return filtered.length > 0 ? filtered : problems;
  }, [problems, reviewQueueOnly, dueReviewIds]);

  const passedTestsCount = useMemo(() => testResults.filter((r) => r.passed).length, [testResults]);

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
          const parsed = JSON.parse(stripJsonFence(json.rawText)) as {
            plain?: string;
            story?: string;
            breaks?: string;
          };
          setAiClarifyText(
            `${voice === "story" ? parsed.story ?? parsed.plain ?? json.rawText : parsed.plain ?? json.rawText}${
              parsed.breaks ? ` (Boundary: ${parsed.breaks})` : ""
            }`
          );
        } catch (parseErr) {
          console.warn("AI clarify JSON parse fallback to raw text:", parseErr);
          setAiClarifyText(json.rawText);
        }
      }
    } catch (err) {
      console.warn("AI clarify request failed locally:", err);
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
        } catch (parseErr) {
          console.warn("Explain-back AI JSON parse fallback:", parseErr);
        }
      }
      const words = text.split(/\s+/).filter(Boolean).length;
      const mentionsPurpose = /(because|so that|to find|lookup|avoid|check|count|window|store|track|compare|return)/i.test(
        text
      );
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
    } catch (err) {
      console.warn("Explain-back local evaluation fallback:", err);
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
      breaks:
        "Physical slots describe the target rule roughly; your Python function still needs exact edge-case checks and return types.",
    };
    let decodedAsked: WorkbenchProblem["asked"] = {
      inputShape: "See starter signature parameters",
      outputShape: "Matches exact problem return specification",
      hiddenRules: [],
      glossaryWords: [],
    };
    let statusNote =
      "Created locally (offline deterministic fallback — set ANTHROPIC_API_KEY in .env.local for Claude decoding).";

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
    } catch (err) {
      console.warn("BYOP AI decode fell back to offline parser:", err);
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
      await saveProblem(candidate).catch((err) => {
        console.warn("Failed to persist BYOP problem:", err);
      });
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
      a.download = `codeatelier-backup-${new Date().toISOString().slice(0, 10)}.json`;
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

  const handleResetStarterCode = () => {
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
  };

  const renderStatementPane = (onCloseSheet?: () => void) => (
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
      onToggleMaximize={
        onCloseSheet ? undefined : () => setMaximizedPane((m) => (m === "problem" ? null : "problem"))
      }
      onCloseSheet={onCloseSheet}
    />
  );

  const renderProblemPane = (fullWidth: boolean, mobileVisible: boolean) => (
    <div
      ref={pane1Ref}
      tabIndex={-1}
      style={{ "--pane-grow": normalizedPercents.problem } as React.CSSProperties}
      className={`${
        mobileVisible ? "block" : "hidden md:block"
      } h-[calc(100dvh-104px)] min-h-[360px] w-full min-w-0 outline-none md:h-full md:min-h-0 ${
        fullWidth ? "md:flex-1" : "md:w-0 md:[flex:var(--pane-grow)_1_0%]"
      }`}
    >
      {renderStatementPane()}
    </div>
  );

  const renderCodePane = (fullWidth: boolean, mobileVisible: boolean) => (
    <div
      style={{ "--pane-grow": normalizedPercents.code } as React.CSSProperties}
      className={`${
        mobileVisible ? "flex" : "hidden md:flex"
      } h-[calc(100dvh-104px)] min-h-[360px] w-full min-w-0 flex-col gap-2 md:h-full md:min-h-0 ${
        fullWidth ? "md:flex-1" : "md:w-0 md:[flex:var(--pane-grow)_1_0%]"
      }`}
    >
      {/* Single-surface Editor Host */}
      <div className="flex min-h-[320px] flex-1 flex-col overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <CodeEditor
          docKey={`${activeProblem.id}:${activeLang}`}
          language={activeLang}
          entryFunction={activeProblem.entryFunction}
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
          isMaximized={maximizedPane === "code"}
          onToggleMaximize={() => setMaximizedPane((m) => (m === "code" ? null : "code"))}
        />
      </div>

      {/* Deterministic Interactive stdin() Tray */}
      {artifact?.needInput ? (
        <div
          data-testid="need-input-tray"
          className="space-y-2 rounded-[10px] border border-[var(--accent-compare)] bg-[var(--bg-surface)] p-3 text-xs shadow-sm"
        >
          <div className="font-bold text-[var(--ink-primary)]">
            Program paused at{" "}
            <code className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1 font-mono-code">
              input()
            </code>{" "}
            — Prompt:{" "}
            <span className="font-mono-code text-[var(--accent-primary)]">
              {artifact.needInput.prompt || "(no prompt)"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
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
              className="min-w-[150px] flex-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] px-2.5 py-1 font-mono-code text-xs text-[var(--ink-primary)]"
            />
            <button
              type="button"
              onClick={() => {
                const next = [...stdinLines, needInputDraft];
                setStdinLines(next);
                setNeedInputDraft("");
                void handleRunTrace(next, false);
              }}
              className="btn-tactile rounded-full bg-[var(--accent-primary)] px-3 py-1 font-semibold text-[var(--accent-primary-ink)]"
            >
              Supply Line &amp; Replay
            </button>
            <button
              type="button"
              onClick={() => {
                setEofClosed(true);
                void handleRunTrace(stdinLines, true);
              }}
              className="btn-tactile rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 font-semibold text-[var(--ink-primary)]"
            >
              Send EOF (Ctrl+D)
            </button>
          </div>
          {stdinLines.length > 0 ? (
            <div className="font-mono-code text-[11px] text-[var(--ink-secondary)]">
              Recorded stdin lines: {JSON.stringify(stdinLines)}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Compact Collapsible Bottom Drawer: Tests | Debrief | Notes | Line Companion */}
      <div
        className={`flex shrink-0 flex-col overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[height] duration-150 ${
          bottomDrawerExpanded ? "h-[205px]" : "h-9"
        }`}
      >
        <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2">
          <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto" role="tablist" aria-label="Editor console panels">
            {(
              [
                { id: "tests", label: "Tests" },
                { id: "debrief", label: "Debrief" },
                { id: "notes", label: "Notes" },
                { id: "companion", label: "Line Companion" },
              ] as const
            ).map((t) => {
              const active = bottomDrawerExpanded && bottomTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setBottomTab(t.id);
                    setBottomDrawerOverride(true);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-2xs"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <span>{t.label}</span>
                  {t.id === "tests" && testResults.length > 0 ? (
                    <span
                      className={`rounded-full px-1.5 font-mono-code text-[10px] ${
                        passedTestsCount === testResults.length
                          ? "bg-[var(--accent-success)]/15 text-[var(--accent-success-cta)] dark:text-[var(--accent-success)]"
                          : "bg-[var(--accent-danger)]/15 text-[var(--accent-danger-ink)]"
                      }`}
                    >
                      {passedTestsCount}/{testResults.length}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {activeProblem.unseenDay3Tests.length > 0 ? (
              <button
                type="button"
                onClick={() => void handleRunTests("day3")}
                className="btn-tactile hidden rounded-full border border-[var(--accent-memory)]/60 bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-memory)] hover:border-[var(--accent-memory)] sm:inline-flex"
              >
                Day-3 ({activeProblem.unseenDay3Tests.length})
              </button>
            ) : null}
            <button
              type="button"
              aria-expanded={bottomDrawerExpanded}
              aria-label={bottomDrawerExpanded ? "Collapse console drawer" : "Expand console drawer"}
              onClick={() => {
                setBottomDrawerOverride(!bottomDrawerExpanded);
              }}
              className="btn-tactile inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
            >
              {!bottomDrawerExpanded && testResults.length === 0 ? (
                <span className="hidden text-[10px] text-[var(--ink-muted)] xl:inline">
                  {companionMatch.symbol?.name ?? `L${cursorInfo.lineNumber}`}
                </span>
              ) : null}
              {bottomDrawerExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {bottomDrawerExpanded ? (
          <div className="flex-1 overflow-y-auto p-2.5 text-xs">
            {bottomTab === "tests" ? (
              testResults.length === 0 ? (
                <div className="flex h-full flex-col justify-center gap-2 text-[var(--ink-secondary)]">
                  <p>
                    Click <strong>Run Tests</strong> to verify all examples and hidden edge cases inside the isolated
                    sandbox.
                  </p>
                  {activeProblem.unseenDay3Tests.length > 0 ? (
                    <div>
                      <button
                        type="button"
                        onClick={() => void handleRunTests("day3")}
                        className="btn-tactile rounded-full border border-[var(--accent-memory)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-memory)]"
                      >
                        Run Day-3 Unseen ({activeProblem.unseenDay3Tests.length})
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-1.5" data-testid="test-results">
                  <div className="flex items-center justify-between font-semibold text-[var(--ink-primary)]">
                    <span>
                      {testSuiteMode === "day3" ? "Day-3 Unseen Check: " : "Test Suite: "}
                      {passedTestsCount} / {testResults.length} passed
                    </span>
                    <span className="font-mono-code text-[10px] text-[var(--ink-muted)]">
                      {passedTestsCount === testResults.length
                        ? `${SEMANTIC_MARKERS.success.glyph} ${SEMANTIC_MARKERS.success.badge}`
                        : `${SEMANTIC_MARKERS.error.glyph} ${SEMANTIC_MARKERS.error.badge}`}
                    </span>
                  </div>
                  {testResults.map((r) => (
                    <div
                      key={r.id}
                      className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                        r.passed
                          ? "border-[var(--accent-success)]/50 bg-[var(--bg-canvas)]"
                          : "border-[var(--accent-danger)]/50 bg-[var(--bg-canvas)]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                          {r.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-success)]" aria-hidden="true" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 shrink-0 text-[var(--accent-danger)]" aria-hidden="true" />
                          )}
                          <span>{r.id}</span>
                        </div>
                        <div className="truncate font-mono-code text-[11px] text-[var(--ink-secondary)]">
                          Expected {formatTaggedPyValue(r.expected)} · Got{" "}
                          {r.error ? r.error : formatTaggedPyValue(r.actual)}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono-code tabular-nums text-[10px] text-[var(--ink-muted)]">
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
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                    <input
                      type="checkbox"
                      checked={activeProblem.solvedUnaided}
                      onChange={(e) => updateProblem((p) => ({ ...p, solvedUnaided: e.target.checked }))}
                      className="accent-[var(--accent-success)]"
                    />
                    <span>Solved unaided</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                    <input
                      type="checkbox"
                      checked={activeProblem.gotItConfirmed}
                      onChange={(e) => updateProblem((p) => ({ ...p, gotItConfirmed: e.target.checked }))}
                      className="accent-[var(--accent-primary)]"
                    />
                    <span>I follow this approach</span>
                  </label>
                </div>

                <div className="space-y-1">
                  <label htmlFor="explain-back-input" className="block font-semibold text-[var(--ink-primary)]">
                    Explain Back (Missing / Partial / Clear Purpose):
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="explain-back-input"
                      type="text"
                      value={activeProblem.explainBackText}
                      onChange={(e) => updateProblem((p) => ({ ...p, explainBackText: e.target.value }))}
                      placeholder="I stored seen numbers in a dict so finding target - num takes O(1)..."
                      className="flex-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2 py-1 text-xs text-[var(--ink-primary)]"
                    />
                    <button
                      type="button"
                      disabled={explainBusy}
                      onClick={() => void handleEvaluateExplainBack()}
                      className="btn-tactile rounded-full bg-[var(--accent-primary)] px-3 py-1 font-semibold text-[var(--accent-primary-ink)] disabled:opacity-50"
                    >
                      {explainBusy ? "Checking..." : "Evaluate"}
                    </button>
                  </div>
                </div>
                {explainFeedback ? (
                  <p className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-1 text-[11px] text-[var(--ink-primary)]">
                    <RichCodeProse text={explainFeedback} />
                  </p>
                ) : null}
                {activeProblem.nextReviewAtIso ? (
                  <p className="text-[11px] text-[var(--accent-success)]">
                    Next unseen review: {activeProblem.nextReviewAtIso.slice(0, 10)} (interval{" "}
                    {activeProblem.reviewStepDays}d)
                  </p>
                ) : null}
              </div>
            ) : null}

            {bottomTab === "notes" ? (
              <div className="flex h-full flex-col gap-1.5">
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
                  className="w-full flex-1 resize-none rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2 text-xs text-[var(--ink-primary)]"
                />
              </div>
            ) : null}

            {bottomTab === "companion" ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                    <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                    <span className="truncate">
                      {companionMatch.idioms[0]
                        ? `Idiom: ${companionMatch.idioms[0].title}`
                        : companionMatch.symbol
                          ? companionMatch.symbol.name
                          : `Line ${cursorInfo.lineNumber} Token Inspector`}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={aiClarifyBusy}
                    onClick={() => void handleAskClaudeChunk()}
                    className="btn-tactile inline-flex items-center gap-1 rounded-full border border-[var(--border-control)] bg-[var(--bg-inset)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
                  >
                    <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                    <span>{aiClarifyBusy ? "Thinking..." : "Ask Claude"}</span>
                  </button>
                </div>

                {companionMatch.idioms[0] ? (
                  <div className="space-y-1 text-[var(--ink-secondary)]">
                    <p>
                      <RichCodeProse
                        text={voice === "story" ? companionMatch.idioms[0].story : companionMatch.idioms[0].plain}
                      />
                    </p>
                    <p className="font-mono-code text-[11px] text-[var(--ink-muted)]">
                      Avoid: <RichCodeProse text={companionMatch.idioms[0].commonMistake} />
                    </p>
                  </div>
                ) : companionMatch.symbol ? (
                  <div className="space-y-1 text-[var(--ink-secondary)]">
                    <p>
                      <RichCodeProse
                        text={voice === "story" ? companionMatch.symbol.story : companionMatch.symbol.plain}
                      />
                    </p>
                    {voice === "story" ? (
                      <p className="text-[11px] text-[var(--accent-compare-ink)]">
                        Boundary: <RichCodeProse text={companionMatch.symbol.breaks} />
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-[var(--ink-secondary)]">
                    Place cursor over any syntax token (
                    <code className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1 font-mono-code">
                      =
                    </code>
                    ,{" "}
                    <code className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1 font-mono-code">
                      ==
                    </code>
                    ,{" "}
                    <code className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1 font-mono-code">
                      []
                    </code>
                    ,{" "}
                    <code className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1 font-mono-code">
                      enumerate
                    </code>
                    ) to inspect its runtime role.
                  </p>
                )}

                {aiClarifyText ? (
                  <div className="rounded-md border border-[var(--accent-primary)]/45 bg-[var(--bg-inset)] p-2 text-[var(--ink-primary)]">
                    <RichCodeProse text={aiClarifyText} />
                  </div>
                ) : null}

                <div className="space-y-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2">
                  <label htmlFor="predict-draft" className="block font-semibold text-[var(--ink-primary)]">
                    Predict outcome before stepping:
                  </label>
                  <input
                    id="predict-draft"
                    type="text"
                    value={predictionDraft}
                    onChange={(e) => setPredictionDraft(e.target.value)}
                    placeholder="e.g., returns [0, 1] after storing index 0..."
                    className="w-full rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 font-mono-code text-xs text-[var(--ink-primary)]"
                  />
                  {artifact ? (
                    <div className="text-[11px] text-[var(--ink-secondary)]">
                      <strong>Actual:</strong> {artifact.stdout || `${artifact.steps.length} trace steps recorded`}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );

  const renderTheaterPane = (fullWidth: boolean, mobileVisible: boolean) => (
    <div
      ref={pane3Ref}
      tabIndex={-1}
      style={{ "--pane-grow": normalizedPercents.theater } as React.CSSProperties}
      className={`${
        mobileVisible ? "block" : "hidden md:block"
      } h-[calc(100dvh-104px)] min-h-[360px] w-full min-w-0 outline-none md:h-full md:min-h-0 ${
        fullWidth ? "md:flex-1" : "md:w-0 md:[flex:var(--pane-grow)_1_0%]"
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

  const openLayoutMenu = () => {
    if (layoutMenuOpen) {
      setLayoutMenuOpen(false);
      return;
    }
    setToolsMenuOpen(false);
    if (layoutBtnRef.current) {
      setLayoutPopoverPos(
        computeAnchoredPopoverPosition(layoutBtnRef.current.getBoundingClientRect(), 268, 360, 12)
      );
    }
    setLayoutMenuOpen(true);
  };

  const openToolsMenu = () => {
    if (toolsMenuOpen) {
      setToolsMenuOpen(false);
      return;
    }
    setLayoutMenuOpen(false);
    if (toolsBtnRef.current) {
      setToolsPopoverPos(
        computeAnchoredPopoverPosition(toolsBtnRef.current.getBoundingClientRect(), 268, 430, 12)
      );
    }
    setToolsMenuOpen(true);
  };

  return (
    <div className="flex min-h-[100dvh] w-full max-w-full flex-col overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--ink-primary)] md:h-[100dvh] md:overflow-hidden">
      {/* Crisp <= 48px Global Top Bar (7 Top-Level Controls) */}
      <header className="relative z-30 shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 md:h-12 md:px-3 md:py-0">
        <div className="flex h-full w-full flex-wrap items-center justify-between gap-2 md:flex-nowrap">
          {/* Left: [1] Problems Back Link + [2] Problem Command Trigger (h1 + difficulty + ⌘K) */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Link
              href="/problems"
              title="Back to 14-Pattern Problem Hub"
              className="btn-tactile inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
            >
              <CodeAtelierLogo showWordmark={false} size={20} />
              <ArrowLeft className="h-3 w-3 text-[var(--ink-muted)]" aria-hidden="true" />
              <span className="hidden sm:inline">Problems</span>
            </Link>

            {isTablet && !effectiveVisible.problem && !maximizedPane ? (
              <button
                type="button"
                onClick={() => setProblemSheetOpen((v) => !v)}
                aria-expanded={problemSheetOpen}
                className="btn-tactile inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
              >
                <PanelLeftOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>Problem Sheet</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              title="Switch Problem or Command Palette (Ctrl/Cmd + K)"
              className="btn-tactile flex min-w-0 max-w-full items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-left hover:border-[var(--accent-primary)]"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
              <span className="sr-only">Switch problem </span>
              <h1 className="truncate text-xs font-semibold text-[var(--ink-primary)] sm:text-sm">
                {activeProblem.title}
              </h1>
              <span
                className={`hidden shrink-0 rounded border px-1.5 py-0.2 text-[10px] font-semibold capitalize sm:inline-block ${
                  DIFFICULTY_PILL_CLASSES[activeProblem.difficulty]
                }`}
              >
                {activeProblem.difficulty}
              </span>
              <kbd className="hidden shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.2 font-mono-code text-[10px] text-[var(--ink-muted)] lg:inline-block">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Center-Right: [3] Language Selector + [4] Split Action Cluster (Run & Step + Run Tests) */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 md:flex-nowrap">
            {activeLang === "python" && sandboxStatus === "booting" ? (
              <span
                role="status"
                aria-live="polite"
                className="hidden items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)] xl:inline-flex"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--accent-compare)]" />
                <span>WASM warming...</span>
              </span>
            ) : null}

            <select
              aria-label="Select programming language"
              data-testid="language-selector"
              value={activeLang}
              onChange={(e) => handleLanguageChange(e.target.value as SupportedLanguage)}
              className="rounded-md border border-[var(--border-control)] bg-[var(--bg-inset)] px-2 py-1 text-xs font-semibold text-[var(--ink-primary)]"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.shortLabel}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5">
              <button
                type="button"
                onClick={() => void handleRunTrace()}
                data-testid="run-trace-btn"
                className="btn-tactile inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent-primary)] px-3 py-1 text-xs font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)]"
              >
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>{tracingBusy ? "Tracing..." : "Run & Step"}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleRunTests("standard")}
                disabled={testsRunning}
                data-testid="run-tests-btn"
                className="btn-tactile ml-0.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent-success-cta)] px-3 py-1 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{testsRunning ? "Testing..." : "Run Tests"}</span>
              </button>
            </div>

            {/* Far-Right: [5] Studio + [6] Layout ▾ + [7] Tools ▾ */}
            <Link
              href="/studio"
              className="btn-tactile hidden items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-1 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)] sm:inline-flex"
            >
              Studio
            </Link>

            <button
              ref={layoutBtnRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={layoutMenuOpen}
              onClick={openLayoutMenu}
              className="btn-tactile inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
            >
              <LayoutGrid className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span className="hidden sm:inline">Layout</span>
              <ChevronDown className="h-3 w-3 text-[var(--ink-muted)]" aria-hidden="true" />
            </button>

            <button
              ref={toolsBtnRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={toolsMenuOpen}
              onClick={openToolsMenu}
              className="btn-tactile inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
              <span className="hidden sm:inline">Tools</span>
              <span className="sr-only"> Workspace options</span>
              <ChevronDown className="h-3 w-3 text-[var(--ink-muted)]" aria-hidden="true" />
            </button>

            <input
              ref={importInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>
      </header>

      {/* Anchored Layout ▾ Popover */}
      {layoutMenuOpen && layoutPopoverPos ? (
        <div
          ref={layoutPopoverRef}
          role="menu"
          aria-label="Workspace Layout Options"
          style={{
            top: `${layoutPopoverPos.top}px`,
            left: `${layoutPopoverPos.left}px`,
            maxHeight: `${layoutPopoverPos.maxHeight}px`,
          }}
          className="fixed z-50 w-[268px] space-y-2 overflow-y-auto rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] p-2.5 text-xs shadow-2xl"
        >
          <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            Workspace Presets
          </div>
          <div className="space-y-1">
            {(
              [
                { id: "all", label: "All 3 Panes" },
                { id: "code-visual", label: "Code + Visual" },
                { id: "problem-code", label: "Problem + Code" },
                { id: "code", label: "Focus Code (F11)" },
                { id: "stage", label: "Focus Visual" },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  applyWindowLayout(preset.id);
                  setLayoutMenuOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
              >
                <span>{preset.label}</span>
              </button>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
            <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Pane Width Balance
            </div>
            {(
              [
                { key: "problem", label: "Problem" },
                { key: "code", label: "Code" },
                { key: "theater", label: "Stage" },
              ] as const
            ).map((item) => (
              <label key={item.key} className="flex items-center justify-between gap-2 px-1 text-[11px]">
                <span className="w-14 text-[var(--ink-secondary)]">{item.label}</span>
                <input
                  type="range"
                  min={18}
                  max={65}
                  value={Math.round(paneWeights[item.key])}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    setPaneWeights((prev) => ({ ...prev, [item.key]: nextVal }));
                  }}
                  className="h-1.5 flex-1 accent-[var(--accent-primary)]"
                />
                <span className="w-8 text-right font-mono-code tabular-nums text-[10px] text-[var(--ink-muted)]">
                  {Math.round(normalizedPercents[item.key])}%
                </span>
              </label>
            ))}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMaximizedPane(null);
                setLayoutOverride(false);
                setVisibleWindows({ problem: true, code: true, theater: true });
                setPaneWeights(DEFAULT_PANE_WEIGHTS);
                setLayoutMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-semibold text-[var(--accent-primary)] hover:bg-[var(--bg-inset)]"
            >
              <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Pane Widths</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Anchored Tools ▾ Popover */}
      {toolsMenuOpen && toolsPopoverPos ? (
        <div
          ref={toolsPopoverRef}
          role="menu"
          aria-label="Tools and Accessibility Options"
          style={{
            top: `${toolsPopoverPos.top}px`,
            left: `${toolsPopoverPos.left}px`,
            maxHeight: `${toolsPopoverPos.maxHeight}px`,
          }}
          className="fixed z-50 w-[268px] space-y-1 overflow-y-auto rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] p-2 text-xs shadow-2xl"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const next = voice === "story" ? "plain" : "story";
              setVoice(next);
              setRegister(next);
              setToolsMenuOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--bg-inset)]"
          >
            <span>Voice Register</span>
            <strong className="capitalize text-[var(--accent-primary)]">{voice}</strong>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setTheme((t) => (t === "light" ? "dark" : "light"));
              setToolsMenuOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--bg-inset)]"
          >
            <span className="inline-flex items-center gap-2">
              {theme === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              <span>Theme</span>
            </span>
            <strong className="capitalize text-[var(--accent-primary)]">{theme}</strong>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setFontMode((f) => (f === "sans" ? "dyslexic" : "sans"));
              setToolsMenuOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--bg-inset)]"
          >
            <span className="inline-flex items-center gap-2">
              <Type className="h-3.5 w-3.5" />
              <span>Font</span>
            </span>
            <strong>{fontMode === "dyslexic" ? "Atkinson" : "Sans"}</strong>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setComfort((c) => (c === "standard" ? "relaxed" : "standard"));
              setToolsMenuOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--bg-inset)]"
          >
            <span>Relaxed Reading</span>
            <strong>{comfort === "relaxed" ? "ON" : "OFF"}</strong>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setReviewQueueOnly((r) => !r);
              setToolsMenuOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--bg-inset)]"
          >
            <span>Day-3 Review Due filter</span>
            <strong>{reviewQueueOnly ? "ON" : `(${dueReviewIds.size})`}</strong>
          </button>

          <div className="my-1 border-t border-[var(--border-subtle)]" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setToolsMenuOpen(false);
              void handleExportJson();
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--bg-inset)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Progress</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setToolsMenuOpen(false);
              importInputRef.current?.click();
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--bg-inset)]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import Progress</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              handleResetStarterCode();
              setToolsMenuOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--bg-inset)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset starter code</span>
          </button>

          <div className="my-1 border-t border-[var(--border-subtle)]" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setShowShortcutsModal(true);
              setToolsMenuOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--bg-inset)]"
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>Keyboard shortcuts (?)</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setShowNoticesModal(true);
              setToolsMenuOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--bg-inset)]"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Notices</span>
          </button>
        </div>
      ) : null}

      {/* Runtime / Sandbox Status Banner */}
      {runtimeNotice ? (
        <div
          role="status"
          className="mx-3 mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-[var(--accent-compare)]/60 bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--ink-primary)]"
        >
          <span>{runtimeNotice}</span>
          <button
            type="button"
            onClick={() => setRuntimeNotice(null)}
            className="shrink-0 font-semibold text-[var(--accent-primary)] underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Main Resizable Studio Workspace */}
      <main
        id="main-content"
        ref={workspaceRowRef}
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden p-2 pb-16 md:flex-row md:gap-0 md:overflow-hidden md:p-2.5 md:pb-2.5"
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
                  aria-valuenow={Math.round(normalizedPercents[prevKey])}
                  aria-valuemin={18}
                  aria-valuemax={78}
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
                  className="group hidden w-2.5 shrink-0 cursor-col-resize select-none items-center justify-center focus-visible:outline-none md:flex"
                >
                  <div className="h-12 w-1 rounded-full bg-[var(--border-control)] opacity-45 transition-opacity group-hover:bg-[var(--accent-primary)] group-hover:opacity-100 group-focus-visible:bg-[var(--accent-primary)] group-focus-visible:opacity-100" />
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

      {/* Tablet Slide-Over Problem Sheet (1024px–1279px) */}
      {isTablet && problemSheetOpen ? (
        <div
          className="fixed inset-0 z-40 flex bg-slate-950/40 backdrop-blur-[1px]"
          onClick={() => setProblemSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Problem Sheet"
            className="mt-12 h-[calc(100dvh-48px)] w-[min(430px,92vw)] border-r border-[var(--border-control)] bg-[var(--bg-canvas)] p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderStatementPane(() => setProblemSheetOpen(false))}
          </div>
        </div>
      ) : null}

      {/* Mobile Sticky Bottom Segmented Dock (< 768px) */}
      <nav
        role="tablist"
        aria-label="Mobile Studio Panels"
        data-testid="mobile-pane-tabs"
        className="fixed inset-x-0 bottom-0 z-30 flex h-[52px] items-center gap-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 md:hidden"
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
              onClick={() => {
                setMaximizedPane(null);
                setMobilePane(tab.key);
              }}
              className={`btn-tactile flex-1 rounded-lg border py-2 text-xs font-semibold transition-colors ${
                selected
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] shadow-xs"
                  : "border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--ink-secondary)]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Safe Shortcuts Dialog */}
      {showShortcutsModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard Shortcuts"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          onClick={() => setShowShortcutsModal(false)}
        >
          <div
            className="w-full max-w-md space-y-3 rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--ink-primary)]">Keyboard Shortcuts</h2>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                aria-label="Close shortcuts"
                className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="space-y-2 text-xs text-[var(--ink-primary)]">
              <li className="flex justify-between">
                <span>Focus Problem Decoder</span>
                <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-code">
                  Alt + 1
                </kbd>
              </li>
              <li className="flex justify-between">
                <span>Focus Code Editor</span>
                <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-code">
                  Alt + 2
                </kbd>
              </li>
              <li className="flex justify-between">
                <span>Focus Visual Stage</span>
                <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-code">
                  Alt + 3
                </kbd>
              </li>
              <li className="flex justify-between">
                <span>Focus Code Fullscreen</span>
                <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-code">
                  F11
                </kbd>
              </li>
              <li className="flex justify-between">
                <span>Exit Fullscreen / Close Dialog</span>
                <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-code">
                  Esc
                </kbd>
              </li>
              <li className="flex justify-between">
                <span>Run &amp; Step Trace</span>
                <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-code">
                  Ctrl/Cmd + Enter
                </kbd>
              </li>
              <li className="flex justify-between">
                <span>Run Function Tests</span>
                <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-code">
                  Ctrl/Cmd + Shift + Enter
                </kbd>
              </li>
              <li className="flex justify-between">
                <span>Global Command Switcher</span>
                <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono-code">
                  Ctrl/Cmd + K
                </kbd>
              </li>
            </ul>
          </div>
        </div>
      ) : null}

      {/* Third-Party & Sandbox Notices Modal */}
      {showNoticesModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Third-Party and Sandbox Notices"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          onClick={() => setShowNoticesModal(false)}
        >
          <div
            className="w-full max-w-lg space-y-3 rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] p-5 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--ink-primary)]">Runtime &amp; Open-Source Notices</h2>
              <button
                type="button"
                onClick={() => setShowNoticesModal(false)}
                aria-label="Close notices"
                className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="leading-relaxed text-[var(--ink-secondary)]">
              CodeAtelier executes Python inside a zero-eval sandboxed WebAssembly iframe (Pyodide MPL-2.0 &amp; CPython
              PSF-2.0) verified by SHA-256 asset digests. JS/TS/C++/Java/Go trace via an isolated AST stepper.
            </p>
            <ul className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-[var(--ink-primary)]">
              <li>• Self-hosted Monaco Editor (MIT)</li>
              <li>• Three.js WebGL2 Studio (MIT) &amp; PMREM lighting</li>
              <li>• Pyodide + asttokens / pyflakes / friendly_traceback wheels</li>
              <li>• Plus Jakarta Sans, Atkinson Hyperlegible Next &amp; JetBrains Mono (SIL OFL 1.1)</li>
            </ul>
          </div>
        </div>
      ) : null}

      <CommandPaletteModal
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        problems={paletteProblems}
        activeProblemId={activeProblem.id}
        onSelectProblem={selectProblem}
        activeLanguage={activeLang}
        onSelectLanguage={(lang) => handleLanguageChange(lang)}
        activeEngine={requestedEngine}
        onSelectEngine={(eng) => {
          setRequestedEngine(eng);
          setVisibleWindows((vw) => ({ ...vw, theater: true }));
        }}
        onSelectWindowLayout={applyWindowLayout}
        dueProblemIds={dueReviewIds}
      />
    </div>
  );
}
