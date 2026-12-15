import type { Metadata } from "next";
import { WorkbenchClient } from "@/components/WorkbenchClient";
import { getStage1LocalToken } from "@/lib/local-auth-token";
import { getCuratedProblemById } from "@/lib/curated-seed";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const prob = getCuratedProblemById(slug);
  return {
    title: prob ? `${prob.title} — ${prob.patternTag}` : "Problem Workbench",
  };
}

export default async function SolveProblemPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const localToken = getStage1LocalToken();
  return <WorkbenchClient localToken={localToken} initialProblemId={slug} />;
}
