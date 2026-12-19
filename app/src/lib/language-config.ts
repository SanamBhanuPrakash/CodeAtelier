export type SupportedLanguage =
  | "python"
  | "javascript"
  | "typescript"
  | "cpp"
  | "java"
  | "go";

export type ExecutionTier = "wasm_native" | "browser_ast_dialect";

export interface LanguageMetadata {
  id: SupportedLanguage;
  label: string;
  shortLabel: string;
  monacoId: string;
  engineBadge: string;
  executionTier: ExecutionTier;
  toolchainVersion: string;
  dialectNotes: string;
  tabSize: number;
  commentPrefix: string;
  supportsFullTests: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageMetadata[] = [
  {
    id: "python",
    label: "Python 3.14",
    shortLabel: "Py 3.14",
    monacoId: "python",
    engineBadge: "Pyodide WASM",
    executionTier: "wasm_native",
    toolchainVersion: "3.14",
    dialectNotes:
      "Real CPython 3.14 bytecode running offline inside Pyodide WebAssembly.",
    tabSize: 4,
    commentPrefix: "#",
    supportsFullTests: true,
  },
  {
    id: "javascript",
    label: "JavaScript",
    shortLabel: "JS",
    monacoId: "javascript",
    engineBadge: "Zero-Eval AST",
    executionTier: "browser_ast_dialect",
    toolchainVersion: "ES2022",
    dialectNotes:
      "Zero-eval browser AST interpreter for instant stepping; unsupported syntax fails loudly.",
    tabSize: 2,
    commentPrefix: "//",
    supportsFullTests: true,
  },
  {
    id: "typescript",
    label: "TypeScript",
    shortLabel: "TS",
    monacoId: "typescript",
    engineBadge: "TS AST Dialect",
    executionTier: "browser_ast_dialect",
    toolchainVersion: "5.8 (Client Strip)",
    dialectNotes:
      "Client type-stripped TypeScript executing in the zero-eval browser AST interpreter.",
    tabSize: 2,
    commentPrefix: "//",
    supportsFullTests: true,
  },
  {
    id: "cpp",
    label: "C++20",
    shortLabel: "C++",
    monacoId: "cpp",
    engineBadge: "C++20 AST Dialect",
    executionTier: "browser_ast_dialect",
    toolchainVersion: "C++20 Subset",
    dialectNotes:
      "Tier-1 browser AST dialect (instant stepping). Native Tier-2 Linux GCC compiler not attached in local mode.",
    tabSize: 2,
    commentPrefix: "//",
    supportsFullTests: true,
  },
  {
    id: "java",
    label: "Java 21",
    shortLabel: "Java",
    monacoId: "java",
    engineBadge: "Java 21 AST Dialect",
    executionTier: "browser_ast_dialect",
    toolchainVersion: "Java 21 Subset",
    dialectNotes:
      "Tier-1 browser AST dialect (instant stepping). Native Tier-2 Linux OpenJDK compiler not attached in local mode.",
    tabSize: 4,
    commentPrefix: "//",
    supportsFullTests: true,
  },
  {
    id: "go",
    label: "Go 1.23",
    shortLabel: "Go",
    monacoId: "go",
    engineBadge: "Go 1.23 AST Dialect",
    executionTier: "browser_ast_dialect",
    toolchainVersion: "Go 1.23 Subset",
    dialectNotes:
      "Tier-1 browser AST dialect (instant stepping). Native Tier-2 Linux Go compiler not attached in local mode.",
    tabSize: 4,
    commentPrefix: "//",
    supportsFullTests: true,
  },
];

export function getLanguageMeta(id: SupportedLanguage): LanguageMetadata {
  return SUPPORTED_LANGUAGES.find((l) => l.id === id) ?? SUPPORTED_LANGUAGES[0]!;
}
