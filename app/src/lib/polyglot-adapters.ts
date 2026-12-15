import type { SupportedLanguage } from "./language-config";
import type { WorkbenchProblem } from "./schemas";
import { CORE_AND_EXTENDED_ADAPTERS, type PolyglotBundle } from "./polyglot-adapters-core";
import { ADVANCED_ADAPTERS } from "./polyglot-adapters-extended";

export const CURATED_POLYGLOT_STARTERS: Record<string, PolyglotBundle> = {
  ...CORE_AND_EXTENDED_ADAPTERS,
  ...ADVANCED_ADAPTERS,
};

export function getStarterCodeForLanguage(
  problem: WorkbenchProblem,
  lang: SupportedLanguage
): string {
  if (lang === "python") return problem.starterCode;

  const curated = CURATED_POLYGLOT_STARTERS[problem.id]?.[lang];
  if (curated) return curated;

  // Fallback for user-authored BYOP custom problems cleanly inferred from entryFunction
  const fn = problem.entryFunction || "solve";
  switch (lang) {
    case "javascript":
      return `function ${fn}(...args) {\n  // Implement custom BYOP solution\n  return null;\n}`;
    case "typescript":
      return `function ${fn}(...args: unknown[]): unknown {\n  // Implement custom BYOP solution\n  return null;\n}`;
    case "cpp":
      return `class Solution {\npublic:\n    int ${fn}(vector<int>& nums) {\n        return 0;\n    }\n};`;
    case "java":
      return `class Solution {\n    public int ${fn}(int[] nums) {\n        return 0;\n    }\n}`;
    case "go":
      return `func ${fn}(nums []int) int {\n    return 0\n}`;
  }
}
