"use client";

import { useEffect, useRef, useState } from "react";
import Editor, { loader, type OnMount } from "@monaco-editor/react";
import type * as Monaco from "monaco-editor";
import { Code2, Command, IndentIncrease, Map as MapIcon, Search } from "lucide-react";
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
}

let monacoConfigured = false;

function ensureMonacoAtelierSetup(monaco: typeof Monaco): void {
  if (monacoConfigured) return;
  monacoConfigured = true;

  monaco.editor.defineTheme("atelier-light", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "B83D00", fontStyle: "bold" },
      { token: "string", foreground: "126E58" },
      { token: "number", foreground: "825100" },
      { token: "comment", foreground: "6E695F", fontStyle: "italic" },
      { token: "type", foreground: "1463C9" },
      { token: "identifier", foreground: "1A1814" },
    ],
    colors: {
      "editor.background": "#FFFDF8",
      "editor.foreground": "#1A1814",
      "editor.lineHighlightBackground": "#FAF3E6",
      "editorLineNumber.foreground": "#7C7468",
      "editorLineNumber.activeForeground": "#B83D00",
      "editor.selectionBackground": "#B83D0024",
      "editorCursor.foreground": "#B83D00",
      "editorGutter.background": "#F6F0E4",
      "editorIndentGuide.background1": "#E6DDD0",
      "editorIndentGuide.activeBackground1": "#B83D0066",
    },
  });

  monaco.editor.defineTheme("atelier-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "F59E0B", fontStyle: "bold" },
      { token: "string", foreground: "34D399" },
      { token: "number", foreground: "FBBF24" },
      { token: "comment", foreground: "94A3B8", fontStyle: "italic" },
      { token: "type", foreground: "60A5FA" },
      { token: "identifier", foreground: "F1F5F9" },
    ],
    colors: {
      "editor.background": "#0B1120",
      "editor.foreground": "#F1F5F9",
      "editor.lineHighlightBackground": "#141D35",
      "editorLineNumber.foreground": "#64748B",
      "editorLineNumber.activeForeground": "#F59E0B",
      "editor.selectionBackground": "#F59E0B30",
      "editorCursor.foreground": "#F59E0B",
      "editorGutter.background": "#0F1629",
      "editorIndentGuide.background1": "#1E2A45",
      "editorIndentGuide.activeBackground1": "#F59E0B66",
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
}: CodeEditorProps) {
  const langMeta = getLanguageMeta(language);
  const [isDark, setIsDark] = useState<boolean>(() => detectDomDarkTheme());
  const [isNarrowViewport, setIsNarrowViewport] = useState(false);
  const [showMinimap, setShowMinimap] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });

  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const decorationsRef = useRef<Monaco.editor.IEditorDecorationsCollection | null>(null);
  const lastDocKeyRef = useRef<string | undefined>(docKey);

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
    };
  }, [editorFocusRef]);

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
      className="flex h-full w-full flex-col overflow-hidden bg-[var(--surface)]"
    >
      {/* Slim VS Code IDE Action & Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] text-[var(--ink-2)]">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded bg-[var(--surface)] px-1.5 py-0.5 font-mono font-semibold text-[var(--ink)] border border-[var(--line)]">
            <Code2 className="h-3 w-3 text-[var(--ember)]" aria-hidden="true" />
            {langMeta.shortLabel}
          </span>
          <span className="hidden sm:inline text-[var(--ink-2)]">{langMeta.engineBadge}</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleFormatDocument}
            title="Auto-format & normalize indentation (Shift+Alt+F)"
            className="btn-tactile inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium hover:bg-[var(--surface)] hover:text-[var(--ink)]"
          >
            <IndentIncrease className="h-3 w-3" aria-hidden="true" />
            <span className="hidden md:inline">Format</span>
          </button>
          <button
            type="button"
            onClick={() => editorRef.current?.getAction("actions.find")?.run()}
            title="Find & Replace (Ctrl+F)"
            className="btn-tactile inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium hover:bg-[var(--surface)] hover:text-[var(--ink)]"
          >
            <Search className="h-3 w-3" aria-hidden="true" />
            <span className="hidden md:inline">Find</span>
          </button>
          <button
            type="button"
            onClick={() => {
              editorRef.current?.focus();
              editorRef.current?.trigger("", "editor.action.quickCommand", null);
            }}
            title="VS Code Command Palette (F1)"
            className="btn-tactile inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium hover:bg-[var(--surface)] hover:text-[var(--ink)]"
          >
            <Command className="h-3 w-3" aria-hidden="true" />
            <span className="hidden md:inline">F1</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMinimap((m) => !m)}
            aria-pressed={showMinimap}
            title="Toggle VS Code Minimap"
            className={`btn-tactile inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
              showMinimap
                ? "bg-[var(--ember-soft)] text-[var(--ember)]"
                : "hover:bg-[var(--surface)] hover:text-[var(--ink)]"
            }`}
          >
            <MapIcon className="h-3 w-3" aria-hidden="true" />
            <span className="hidden lg:inline">Map</span>
          </button>
          <span className="ml-1.5 border-l border-[var(--line)] pl-2 font-mono tabular-nums text-[10px]">
            Ln {cursorPos.line}, Col {cursorPos.col} · Spc {langMeta.tabSize}
          </span>
        </div>
      </div>

      {/* Compact Mobile Touch Symbol Bar (< 768px) */}
      <div
        data-testid="mobile-symbol-bar"
        className="flex md:hidden items-center gap-1 overflow-x-auto border-b border-[var(--line)] bg-[var(--bg-inset)] px-2 py-1 font-mono text-xs"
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
            className="shrink-0 rounded border border-[var(--line-control)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink)] active:bg-[var(--ember-soft)]"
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
            <div className="h-full w-full p-4 font-mono text-xs text-[var(--ink-2)]">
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
