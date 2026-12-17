import type { WorkbenchProblem } from "./schemas";
import { GENERATED_SEED_PROBLEMS } from "./generated/seed-problems.generated";

export const CURATED_SEED_PROBLEMS: WorkbenchProblem[] = GENERATED_SEED_PROBLEMS;

export function getCuratedProblemById(id: string): WorkbenchProblem | undefined {
  return CURATED_SEED_PROBLEMS.find((p) => p.id === id);
}

export function getDefaultCuratedProblem(): WorkbenchProblem {
  return CURATED_SEED_PROBLEMS[0]!;
}
