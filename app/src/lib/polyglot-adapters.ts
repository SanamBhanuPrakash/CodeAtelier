import type { SupportedLanguage } from "./language-config";
import type { WorkbenchProblem } from "./schemas";
import {
  GENERATED_POLYGLOT_SOLUTIONS,
  GENERATED_POLYGLOT_STARTERS,
  type GeneratedPolyglotBundle,
} from "./generated/polyglot-generated";

export type PolyglotBundle = Record<Exclude<SupportedLanguage, "python">, string>;
export type FullPolyglotBundle = GeneratedPolyglotBundle;

/** Un-solved starter stubs keyed by problem ID across all 6 languages (script demo keeps runnable script). */
export const CURATED_POLYGLOT_STARTERS: Record<string, FullPolyglotBundle> =
  GENERATED_POLYGLOT_STARTERS;

/** Verified working reference solutions keyed by problem ID across all 6 languages. */
export const CURATED_POLYGLOT_SOLUTIONS: Record<string, FullPolyglotBundle> =
  GENERATED_POLYGLOT_SOLUTIONS;

export function getStarterCodeForLanguage(
  problem: WorkbenchProblem,
  lang: SupportedLanguage
): string {
  if (lang === "python") return problem.starterStub ?? problem.starterCode;

  const fromProblem = problem.starterStubs?.[lang];
  if (fromProblem) return fromProblem;

  const curated = CURATED_POLYGLOT_STARTERS[problem.id]?.[lang];
  if (curated) return curated;

  // Fallback for user-authored BYOP custom problems cleanly inferred from entryFunction
  const fn = problem.entryFunction || "solve";
  switch (lang) {
    case "javascript":
      return `function ${fn}(...args) {\n  // TODO: Implement custom BYOP solution\n  return null;\n}`;
    case "typescript":
      return `function ${fn}(...args: unknown[]): unknown {\n  // TODO: Implement custom BYOP solution\n  return null;\n}`;
    case "cpp":
      return `class Solution {\npublic:\n    int ${fn}(vector<int>& nums) {\n        // TODO\n        return 0;\n    }\n};`;
    case "java":
      return `class Solution {\n    public int ${fn}(int[] nums) {\n        // TODO\n        return 0;\n    }\n}`;
    case "go":
      return `func ${fn}(nums []int) int {\n    // TODO\n    return 0\n}`;
  }
}

export function getSolutionCodeForLanguage(
  problem: WorkbenchProblem,
  lang: SupportedLanguage,
  tier: "brute" | "better" | "best" = "best"
): string {
  if (lang === "python") {
    const matchedTier = problem.solutions.find((s) => s.level === tier)?.cleanCode;
    if (matchedTier) return matchedTier;
    const fallbackBest = problem.solutions[problem.solutions.length - 1]?.cleanCode;
    return fallbackBest ?? problem.languageSolutions?.python ?? problem.starterCode;
  }

  const fromProblem = problem.languageSolutions?.[lang];
  if (fromProblem) return fromProblem;

  const curated = CURATED_POLYGLOT_SOLUTIONS[problem.id]?.[lang];
  if (curated) return curated;

  return getStarterCodeForLanguage(problem, lang);
}
