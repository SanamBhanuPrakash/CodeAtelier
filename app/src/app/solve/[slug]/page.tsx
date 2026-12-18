import type { Metadata } from "next";
import { WorkbenchClient } from "@/components/WorkbenchClient";
import {
  VISUAL_ENGINES,
  normalizeVisualEngineId,
  type VisualEngineId,
} from "@/components/visuals/EngineRegistry";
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
    description: prob?.statement?.plain ?? prob?.rawStatement.slice(0, 155),
  };
}

export default async function SolveProblemPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ engine?: string }>;
}) {
  const { slug } = await params;
  const { engine } = await searchParams;
  const LEGACY_KEYS = new Set([
    "diorama_3d_metal",
    "isometric_cad",
    "verlet_physics",
    "complexity_landscape",
    "memory_wires",
    "sequence_filmstrip",
  ]);
  const validEngine: VisualEngineId | undefined =
    engine && (VISUAL_ENGINES.some((e) => e.id === engine) || LEGACY_KEYS.has(engine))
      ? normalizeVisualEngineId(engine)
      : undefined;
  const localToken = getStage1LocalToken();
  return <WorkbenchClient localToken={localToken} initialProblemId={slug} initialEngine={validEngine} />;
}
