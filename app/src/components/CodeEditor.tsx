"use client";

import { useEffect, useId, useRef, useState } from "react";
import Editor, { loader, type OnMount } from "@monaco-editor/react";
import type * as Monaco from "monaco-editor";
import {
  Code2,
  Command,
  IndentIncrease,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Search,
} from "lucide-react";
import type { LintItem } from "@/lib/sandbox-client";
import { getLanguageMeta, type SupportedLanguage } from "@/lib/language-config";

// Configure self-hosted Monaco assets (`public/vs`) so strict CSP script-src 'self' succeeds offline
if (typeof window !== "undefined") {
  loader.config({ paths: { vs: "/vs" } });
}

export interface InlineValueBadge {
  line: number;
  text: string;
}

export interface SubgoalRange {
  startLine: number;
  endLine: number;
}

export interface CodeEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  language?: SupportedLanguage | undefined;
  entryFunction?: string | undefined;
  activeLine?: number | undefined;
  activeExprSpan?: [number, number, number, number] | undefined;
  inlineValues?: InlineValueBadge[] | undefined;
  subgoalRange?: SubgoalRange | undefined;
  lintItems?: LintItem[] | undefined;
  errorLine?: number | undefined;
  onCursorToken?: ((info: { lineNumber: number; lineText: string; tokenText: string }) => void) | undefined;
  onRunShortcut?: (() => void) | undefined;
  onRunTestsShortcut?: (() => void) | undefined;
  editorFocusRef?: React.MutableRefObject<(() => void) | null> | undefined;
  docKey?: string | undefined;
  ariaLabel?: string | undefined;
  isMaximized?: boolean | undefined;
  onToggleMaximize?: (() => void) | undefined;
}

const LANGUAGE_FILE_NAMES: Record<SupportedLanguage, string> = {
  python: "solution.py",
  javascript: "solution.js",
  typescript: "solution.ts",
  cpp: "solution.cpp",
  java: "Solution.java",
  go: "solution.go",
};

let monacoConfigured = false;

function ensureMonacoAtelierSetup(monaco: typeof Monaco): void {
  if (monacoConfigured) return;
  monacoConfigured = true;

  // Blueprint Porcelain (light)
  monaco.editor.defineTheme("atelier-light", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "2563EB", fontStyle: "bold" },
      { token: "string", foreground: "047857" },
      { token: "number", foreground: "B45309" },
      { token: "comment", foreground: "526071", fontStyle: "italic" },
      { token: "type", foreground: "0F766E" },
      { token: "identifier", foreground: "0F172A" },
    ],
    colors: {
      "editor.background": "#FFFFFF",
      "editor.foreground": "#0F172A",
      "editor.lineHighlightBackground": "#F1F5F9",
      "editorLineNumber.foreground": "#64748B",
      "editorLineNumber.activeForeground": "#2563EB",
      "editor.selectionBackground": "#2563EB24",
      "editorCursor.foreground": "#2563EB",
      "editorGutter.background": "#F8FAFC",
      "editorIndentGuide.background1": "#E2E8F0",
      "editorIndentGuide.activeBackground1": "#2563EB66",
    },
  });

  // Nocturnal Obsidian (dark)
  monaco.editor.defineTheme("atelier-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "38BDF8", fontStyle: "bold" },
      { token: "string", foreground: "34D399" },
      { token: "number", foreground: "FBBF24" },
      { token: "comment", foreground: "94A3B8", fontStyle: "italic" },
      { token: "type", foreground: "2DD4BF" },
      { token: "identifier", foreground: "F8FAFC" },
    ],
    colors: {
      "editor.background": "#0F1623",
      "editor.foreground": "#F8FAFC",
      "editor.lineHighlightBackground": "#151E2E",
      "editorLineNumber.foreground": "#64748B",
      "editorLineNumber.activeForeground": "#38BDF8",
      "editor.selectionBackground": "#38BDF830",
      "editorCursor.foreground": "#38BDF8",
      "editorGutter.background": "#090D16",
      "editorIndentGuide.background1": "#1E293B",
      "editorIndentGuide.activeBackground1": "#38BDF866",
    },
  });

  // Enhanced Python auto-indentation (indent after `:`, dedent after return/pass/break/continue/raise)
  monaco.languages.setLanguageConfiguration("python", {
    comments: { lineComment: "#" },
    brackets: [
      ["(", ")"],
      ["[", "]"],
      ["{", "}"],
    ],
    autoClosingPairs: [
      { open: "(", close: ")" },
      { open: "[", close: "]" },
      { open: "{", close: "}" },
      { open: '"', close: '"', notIn: ["string"] },
      { open: "'", close: "'", notIn: ["string", "comment"] },
    ],
    surroundingPairs: [
      { open: "(", close: ")" },
      { open: "[", close: "]" },
      { open: "{", close: "}" },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
    onEnterRules: [
      {
        beforeText: /^\s*(?:def|class|for|if|elif|else|while|try|except|finally|with|match|case)\b.*:\s*(?:#.*)?$/,
        action: { indentAction: monaco.languages.IndentAction.Indent },
      },
      {
        beforeText: /^\s*(?:return|pass|break|continue|raise)\b.*$/,
        action: { indentAction: monaco.languages.IndentAction.Outdent },
      },
    ],
  });
}

function extractTokenAround(lineText: string, offsetInLine: number): string {
  const safeOffset = Math.max(0, Math.min(lineText.length, offsetInLine));
  const twoChar = lineText.slice(Math.max(0, safeOffset - 1), safeOffset + 2);
  for (const op of ["==", "!=", "<=", ">=", "->", ":="]) {
    if (twoChar.includes(op)) return op;
  }
  const single = lineText[safeOffset] ?? lineText[Math.max(0, safeOffset - 1)] ?? "";
  if ("[]{}".includes(single)) {
    return single === "[" || single === "]" ? "[]" : "{}";
  }
  if ("=.:+-*%<>/".includes(single)) {
    return single;
  }
  const left = lineText.slice(0, safeOffset).match(/[a-zA-Z_0-9.]+$/)?.[0] ?? "";
  const right = lineText.slice(safeOffset).match(/^[a-zA-Z_0-9.]+/)?.[0] ?? "";
  return (left + right).trim();
}

function detectDomDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "dark") return true;
  if (attr === "light") return false;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

export function CodeEditor({
  value,
  onChange,
  language = "python",
  entryFunction,
  activeLine,
  activeExprSpan,
  inlineValues,
  subgoalRange,
  lintItems,
  errorLine,
  onCursorToken,
  onRunShortcut,
  onRunTestsShortcut,
  editorFocusRef,
  docKey,
  ariaLabel,
  isMaximized = false,
  onToggleMaximize,
}: CodeEditorProps) {
  const langMeta = getLanguageMeta(language);
  const fileName = LANGUAGE_FILE_NAMES[language];
  const isWasmNative = langMeta.executionTier === "wasm_native";
  const isCompiledDialect = language === "cpp" || language === "java" || language === "go";
  const [isDark, setIsDark] = useState<boolean>(false);
  const [isNarrowViewport, setIsNarrowViewport] = useState(false);
  const [showMinimap, setShowMinimap] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });
  const [tierPopoverOpen, setTierPopoverOpen] = useState(false);
  const [remoteProbe, setRemoteProbe] = useState<"idle" | "loading" | "online" | "local_only">("idle");
  const tierPopoverId = useId();

  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const decorationsRef = useRef<Monaco.editor.IEditorDecorationsCollection | null>(null);
  const lastDocKeyRef = useRef<string | undefined>(docKey);
  const tierContainerRef = useRef<HTMLDivElement | null>(null);
  const tierTriggerRef = useRef<HTMLButtonElement | null>(null);
  const probeAbortRef = useRef<AbortController | null>(null);

  const onChangeRef = useRef(onChange);
  const onCursorTokenRef = useRef(onCursorToken);
  const onRunRef = useRef(onRunShortcut);
  const onRunTestsRef = useRef(onRunTestsShortcut);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  useEffect(() => {
    onCursorTokenRef.current = onCursorToken;
  }, [onCursorToken]);
  useEffect(() => {
    onRunRef.current = onRunShortcut;
  }, [onRunShortcut]);
  useEffect(() => {
    onRunTestsRef.current = onRunTestsShortcut;
  }, [onRunTestsShortcut]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setIsDark(detectDomDarkTheme());
    }, 0);
    const obs = new MutationObserver(() => {
      setIsDark(detectDomDarkTheme());
    });
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    const mq = window.matchMedia?.("(max-width: 639px)");
    const syncViewport = () => {
      if (mq) setIsNarrowViewport(mq.matches);
    };
    const mqTimer = window.setTimeout(syncViewport, 0);
    mq?.addEventListener("change", syncViewport);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(mqTimer);
      obs.disconnect();
      mq?.removeEventListener("change", syncViewport);
    };
  }, []);

  useEffect(() => {
    const monaco = monacoRef.current;
    if (!monaco) return;
    monaco.editor.setTheme(isDark ? "atelier-dark" : "atelier-light");
  }, [isDark]);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    ensureMonacoAtelierSetup(monaco);
    monaco.editor.setTheme(isDark ? "atelier-dark" : "atelier-light");

    decorationsRef.current = editor.createDecorationsCollection([]);

    if (editorFocusRef) {
      editorFocusRef.current = () => editor.focus();
    }

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRunRef.current?.();
    });
    editor.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
      () => {
        onRunTestsRef.current?.();
      }
    );

    editor.onDidChangeCursorPosition((ev) => {
      setCursorPos({ line: ev.position.lineNumber, col: ev.position.column });
      const model = editor.getModel();
      if (!model) return;
      const lineText = model.getLineContent(ev.position.lineNumber);
      const tokenText = extractTokenAround(lineText, ev.position.column - 1);
      onCursorTokenRef.current?.({
        lineNumber: ev.position.lineNumber,
        lineText,
        tokenText,
      });
    });
  };

  useEffect(() => {
    return () => {
      if (editorFocusRef) editorFocusRef.current = null;
      probeAbortRef.current?.abort();
      probeAbortRef.current = null;
    };
  }, [editorFocusRef]);

  useEffect(() => {
    if (!tierPopoverOpen || !isCompiledDialect) return;
    const handlePointerDown = (ev: PointerEvent) => {
      if (
        tierContainerRef.current &&
        ev.target instanceof Node &&
        !tierContainerRef.current.contains(ev.target)
      ) {
        setTierPopoverOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setTierPopoverOpen(false);
        tierTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [tierPopoverOpen, isCompiledDialect]);

  const handleToggleTierPopover = () => {
    const nextOpen = !tierPopoverOpen;
    setTierPopoverOpen(nextOpen);
    if (nextOpen && remoteProbe === "idle" && !probeAbortRef.current) {
      const controller = new AbortController();
      probeAbortRef.current = controller;
      setRemoteProbe("loading");
      void (async () => {
        try {
          const res = await fetch("/api/v1/execute/remote", {
            method: "GET",
            headers: { Accept: "application/json" },
            signal: controller.signal,
          });
          if (!res.ok) {
            setRemoteProbe("local_only");
            return;
          }
          const data: unknown = await res.json();
          const isOnline =
            typeof data === "object" &&
            data !== null &&
            "configured" in data &&
            (data as { configured?: unknown }).configured === true;
          setRemoteProbe(isOnline ? "online" : "local_only");
        } catch {
          if (!controller.signal.aborted) {
            setRemoteProbe("local_only");
          }
        } finally {
          if (probeAbortRef.current === controller) {
            probeAbortRef.current = null;
          }
        }
      })();
    }
  };

  const tierStatusMessage =
    remoteProbe === "online"
      ? "Tier-2 native compiler online"
      : remoteProbe === "loading"
        ? "Checking optional Tier-2 native compiler..."
        : "Tier-1 browser AST dialect (instant stepping). Native Tier-2 Linux compiler not attached in local mode.";

  // Reset undo history when switching problems or languages cleanly
  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    if (lastDocKeyRef.current !== `${docKey ?? ""}:${language}`) {
      lastDocKeyRef.current = `${docKey ?? ""}:${language}`;
      if (model.getValue() !== value) {
        model.setValue(value);
      }
    }
  }, [docKey, language, value]);

  // Update model indentation dynamically when switching language
  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    model.updateOptions({ tabSize: langMeta.tabSize, insertSpaces: true });
  }, [langMeta.tabSize]);

  // Apply trace highlights, inline ghost values, error highlight, and subgoal bands cleanly
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const col = decorationsRef.current;
    const model = editor?.getModel();
    if (!editor || !monaco || !col || !model) return;

    const lineCount = model.getLineCount();
    const decos: Monaco.editor.IModelDeltaDecoration[] = [];

    if (subgoalRange) {
      const start = Math.max(1, subgoalRange.startLine);
      const end = Math.min(lineCount, subgoalRange.endLine);
      if (end >= start) {
        decos.push({
          range: new monaco.Range(start, 1, end, 1),
          options: { isWholeLine: true, className: "monaco-subgoal-line" },
        });
      }
    }

    if (activeLine && activeLine >= 1 && activeLine <= lineCount) {
      decos.push({
        range: new monaco.Range(activeLine, 1, activeLine, 1),
        options: { isWholeLine: true, className: "monaco-trace-line" },
      });
      editor.revealLineInCenterIfOutsideViewport(activeLine);
    }

    if (errorLine && errorLine >= 1 && errorLine <= lineCount) {
      decos.push({
        range: new monaco.Range(errorLine, 1, errorLine, 1),
        options: { isWholeLine: true, className: "monaco-error-line" },
      });
    }

    if (activeExprSpan) {
      const [sL, cStart, eL, cEnd] = activeExprSpan;
      if (sL >= 1 && sL <= lineCount && eL >= sL && eL <= lineCount) {
        decos.push({
          range: new monaco.Range(sL, cStart + 1, eL, Math.max(cStart + 2, cEnd + 1)),
          options: { inlineClassName: "monaco-expr-span" },
        });
      }
    }

    const seenInlineLines = new Set<number>();
    for (const item of inlineValues ?? []) {
      if (item.line >= 1 && item.line <= lineCount && !seenInlineLines.has(item.line) && item.text.trim()) {
        seenInlineLines.add(item.line);
        const maxCol = model.getLineMaxColumn(item.line);
        decos.push({
          range: new monaco.Range(item.line, maxCol, item.line, maxCol),
          options: {
            after: {
              content: `   // ${item.text}`,
              inlineClassName: "monaco-inline-val",
            },
          },
        });
      }
    }

    col.set(decos);
  }, [activeLine, activeExprSpan, inlineValues, subgoalRange, errorLine]);

  // Apply real VS Code problem squiggles & hover markers
  useEffect(() => {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return;
    const markers: Monaco.editor.IMarkerData[] = (lintItems ?? [])
      .filter((it) => it.line >= 1 && it.line <= model.getLineCount())
      .map((it) => ({
        startLineNumber: it.line,
        startColumn: Math.max(1, it.col + 1),
        endLineNumber: it.line,
        endColumn: Math.max(2, model.getLineMaxColumn(it.line)),
        message: it.message,
        severity:
          it.severity === "error"
            ? monaco.MarkerSeverity.Error
            : monaco.MarkerSeverity.Warning,
      }));
    monaco.editor.setModelMarkers(model, "atelier-lint", markers);
  }, [lintItems]);

  const handleFormatDocument = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const action = editor.getAction("editor.action.formatDocument");
    if (action && action.isSupported()) {
      void action.run();
      return;
    }
    // Fallback smart line-trim + trailing whitespace strip for languages without worker formatter (e.g. Python)
    const model = editor.getModel();
    if (!model) return;
    const formatted = model
      .getValue()
      .split("\n")
      .map((l) => l.replace(/\s+$/g, "").replace(/\t/g, " ".repeat(langMeta.tabSize)))
      .join("\n");
    if (formatted !== model.getValue()) {
      model.pushEditOperations(
        [],
        [{ range: model.getFullModelRange(), text: formatted }],
        () => null
      );
    }
    editor.focus();
  };

  const insertMobileSymbol = (snippet: string, cursorBack = 0) => {
    const editor = editorRef.current;
    if (!editor) return;
    const sel = editor.getSelection();
    if (!sel) return;
    editor.executeEdits("mobile-symbol-bar", [
      { range: sel, text: snippet, forceMoveMarkers: true },
    ]);
    if (cursorBack > 0) {
      const nextPos = editor.getPosition();
      if (nextPos) {
        editor.setPosition({
          lineNumber: nextPos.lineNumber,
          column: Math.max(1, nextPos.column - cursorBack),
        });
      }
    }
    editor.focus();
  };

  return (
    <div
      data-testid="monaco-editor-host"
      className="flex h-full w-full flex-col overflow-hidden bg-[var(--bg-surface)]"
    >
      {/* Single Crisp <= 32px File Subbar */}
      <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-[11px] text-[var(--ink-secondary)]">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-code text-[11px] font-semibold text-[var(--ink-primary)]">
            <Code2 className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>{fileName}</span>
          </span>
          {entryFunction ? (
            <span className="hidden truncate font-mono-code text-[10px] text-[var(--ink-muted)] xl:inline">
              {entryFunction}(...)
            </span>
          ) : null}
          {isWasmNative ? (
            <span
              data-testid="execution-tier-badge"
              title={`${langMeta.engineBadge} ${langMeta.toolchainVersion} — ${langMeta.dialectNotes}`}
              className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-success-ink)] sm:inline-flex"
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-success)]"
                aria-hidden="true"
              />
              <span>Pyodide WASM</span>
            </span>
          ) : isCompiledDialect ? (
            <div ref={tierContainerRef} className="relative hidden shrink-0 sm:inline-flex">
              <button
                ref={tierTriggerRef}
                type="button"
                data-testid="execution-tier-badge"
                aria-expanded={tierPopoverOpen}
                aria-controls={tierPopoverId}
                title={tierStatusMessage}
                onClick={handleToggleTierPopover}
                className={`btn-tactile inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium hover:border-[var(--accent-primary)] ${
                  remoteProbe === "online"
                    ? "text-[var(--accent-success-ink)]"
                    : "text-[var(--accent-compare-ink)]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    remoteProbe === "online"
                      ? "bg-[var(--accent-success)]"
                      : "bg-[var(--accent-compare)]"
                  }`}
                  aria-hidden="true"
                />
                <span>AST Dialect</span>
              </button>
              {tierPopoverOpen ? (
                <div
                  id={tierPopoverId}
                  role="status"
                  aria-live="polite"
                  aria-label={`${langMeta.label} execution tier status`}
                  className="absolute top-full left-0 z-40 mt-1.5 w-72 max-w-[calc(100vw-2rem)] rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] p-2.5 text-[11px] leading-relaxed text-[var(--ink-primary)] shadow-md"
                >
                  <div className="mb-1 flex items-center justify-between gap-2 font-mono-code text-[10px] font-semibold">
                    <span
                      className={
                        remoteProbe === "online"
                          ? "text-[var(--accent-success-ink)]"
                          : "text-[var(--accent-compare-ink)]"
                      }
                    >
                      {langMeta.engineBadge}
                    </span>
                    <span className="text-[var(--ink-muted)]">{langMeta.toolchainVersion}</span>
                  </div>
                  <p className="text-[var(--ink-secondary)]">{tierStatusMessage}</p>
                </div>
              ) : null}
            </div>
          ) : (
            <span
              data-testid="execution-tier-badge"
              title={`${langMeta.engineBadge} (${langMeta.toolchainVersion}) — ${langMeta.dialectNotes}`}
              className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)] sm:inline-flex"
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>Zero-Eval AST</span>
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={handleFormatDocument}
            title="Auto-format & normalize indentation (Shift+Alt+F)"
            aria-label="Format code"
            className="btn-tactile inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <IndentIncrease className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Format</span>
          </button>
          <button
            type="button"
            onClick={() => editorRef.current?.getAction("actions.find")?.run()}
            title="Find & Replace (Ctrl+F)"
            aria-label="Find in code"
            className="btn-tactile inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <Search className="h-3 w-3" aria-hidden="true" />
            <span className="hidden lg:inline">Find</span>
          </button>
          <button
            type="button"
            onClick={() => {
              editorRef.current?.focus();
              editorRef.current?.trigger("", "editor.action.quickCommand", null);
            }}
            title="VS Code Command Palette (F1)"
            aria-label="Editor F1 Commands"
            className="btn-tactile inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <Command className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">F1</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMinimap((m) => !m)}
            aria-pressed={showMinimap}
            title="Toggle VS Code Minimap"
            className={`btn-tactile inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
              showMinimap
                ? "bg-[var(--ember-soft)] text-[var(--accent-primary-hover)] dark:text-[var(--accent-primary)]"
                : "hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <MapIcon className="h-3 w-3" aria-hidden="true" />
            <span className="hidden lg:inline">Map</span>
            <span className="sr-only"> (Toggle Minimap)</span>
          </button>
          <span className="ml-1 border-l border-[var(--border-subtle)] pl-1.5 font-mono-code tabular-nums text-[10px] text-[var(--ink-muted)]">
            <span className="sm:hidden">
              {cursorPos.line}:{cursorPos.col}
            </span>
            <span className="hidden sm:inline">
              Ln {cursorPos.line}, Col {cursorPos.col} · Spc {langMeta.tabSize}
            </span>
          </span>
          {onToggleMaximize ? (
            <button
              type="button"
              onClick={onToggleMaximize}
              aria-label={isMaximized ? "Restore Code Editor" : "Maximize Code Editor"}
              title={isMaximized ? "Restore panes (Esc / F11)" : "Focus Code Editor (F11)"}
              className="btn-tactile ml-1 inline-flex items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)]"
            >
              {isMaximized ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </button>
          ) : null}
        </div>
      </div>

      {/* Compact Mobile Touch Symbol Bar (< 768px) */}
      <div
        data-testid="mobile-symbol-bar"
        className="flex md:hidden items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-1 font-mono-code text-xs"
      >
        {(
          [
            { label: "Tab", insert: " ".repeat(langMeta.tabSize), back: 0 },
            { label: ":", insert: ":", back: 0 },
            { label: "()", insert: "()", back: 1 },
            { label: "[]", insert: "[]", back: 1 },
            { label: "{}", insert: "{}", back: 1 },
            { label: "=", insert: " = ", back: 0 },
          ] as const
        ).map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => insertMobileSymbol(item.insert, item.back)}
            className="shrink-0 rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] active:bg-[var(--ember-soft)]"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* VS Code Monaco Canvas */}
      <div className="min-h-0 flex-1">
        <Editor
          height="100%"
          language={langMeta.monacoId}
          theme={isDark ? "atelier-dark" : "atelier-light"}
          value={value}
          onChange={(val) => onChangeRef.current(val ?? "")}
          onMount={handleMount}
          loading={
            <div className="h-full w-full bg-[var(--bg-surface)] p-4 font-mono-code text-xs text-[var(--ink-muted)]">
              Loading VS Code Monaco ({langMeta.label})...
            </div>
          }
          options={{
            ariaLabel: ariaLabel ?? `${langMeta.label} code editor`,
            automaticLayout: true,
            autoIndent: "full",
            formatOnType: true,
            formatOnPaste: true,
            bracketPairColorization: { enabled: true },
            guides: { bracketPairs: true, indentation: true },
            tabSize: langMeta.tabSize,
            insertSpaces: true,
            detectIndentation: false,
            fontSize: 14,
            lineHeight: 22,
            fontFamily: '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
            fontLigatures: false,
            minimap: { enabled: showMinimap },
            scrollBeyondLastLine: false,
            smoothScrolling: true,
            cursorBlinking: "smooth",
            cursorSmoothCaretAnimation: "on",
            multiCursorModifier: "alt",
            wordWrap: isNarrowViewport ? "on" : "off",
            renderLineHighlight: "all",
            quickSuggestions: true,
            suggestOnTriggerCharacters: true,
            parameterHints: { enabled: true },
            folding: true,
            glyphMargin: false,
            padding: { top: 10, bottom: 10 },
          }}
        />
      </div>
    </div>
  );
}
