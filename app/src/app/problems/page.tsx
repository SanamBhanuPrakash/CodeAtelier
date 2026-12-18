import type { Metadata } from "next";
import { ProblemsHubClient } from "@/components/ProblemsHubClient";

export const metadata: Metadata = {
  title: "14-Pattern Training Hub",
  description:
    "Filter 44 curated polyglot coding problems spanning all 14 canonical FAANG interview patterns, Probe-and-Catch counterexamples, and BYOP debugging.",
};

export default async function ProblemsPage({
  searchParams,
}: {
  searchParams: Promise<{
    pattern?: string;
    goal?: string;
    difficulty?: string;
    q?: string;
  }>;
}) {
  const sp = await searchParams;
  return (
    <ProblemsHubClient
      initialPatternFilter={sp.pattern ?? "all"}
      initialGoalFilter={sp.goal ?? "all"}
      initialDifficultyFilter={sp.difficulty ?? "all"}
      initialQuery={sp.q ?? ""}
    />
  );
}
