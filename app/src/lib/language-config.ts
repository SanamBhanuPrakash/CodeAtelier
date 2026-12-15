export type SupportedLanguage =
  | "python"
  | "javascript"
  | "typescript"
  | "cpp"
  | "java"
  | "go";

export interface LanguageMetadata {
  id: SupportedLanguage;
  label: string;
  shortLabel: string;
  monacoId: string;
  engineBadge: string;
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
    tabSize: 4,
    commentPrefix: "#",
    supportsFullTests: true,
  },
  {
    id: "javascript",
    label: "JavaScript",
    shortLabel: "JS",
    monacoId: "javascript",
    engineBadge: "V8 AST Stepper",
    tabSize: 2,
    commentPrefix: "//",
    supportsFullTests: true,
  },
  {
    id: "typescript",
    label: "TypeScript",
    shortLabel: "TS",
    monacoId: "typescript",
    engineBadge: "TS + AST Stepper",
    tabSize: 2,
    commentPrefix: "//",
    supportsFullTests: true,
  },
  {
    id: "cpp",
    label: "C++20",
    shortLabel: "C++",
    monacoId: "cpp",
    engineBadge: "DSA AST Dialect",
    tabSize: 2,
    commentPrefix: "//",
    supportsFullTests: true,
  },
  {
    id: "java",
    label: "Java 21",
    shortLabel: "Java",
    monacoId: "java",
    engineBadge: "JVM DSA Dialect",
    tabSize: 4,
    commentPrefix: "//",
    supportsFullTests: true,
  },
  {
    id: "go",
    label: "Go 1.23",
    shortLabel: "Go",
    monacoId: "go",
    engineBadge: "Go DSA Dialect",
    tabSize: 4,
    commentPrefix: "//",
    supportsFullTests: true,
  },
];

export function getLanguageMeta(id: SupportedLanguage): LanguageMetadata {
  return SUPPORTED_LANGUAGES.find((l) => l.id === id) ?? SUPPORTED_LANGUAGES[0]!;
}
