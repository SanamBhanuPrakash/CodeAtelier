import { formatTaggedPyValue } from "./py-format";
import type { ReferenceSolutionSchema, TaggedPyValue, WorkbenchProblem } from "./schemas";
import type { StepVisualSceneModel } from "./trace-narration";
import type { z } from "zod";

export type ExplanationDepth = "beginner" | "standard" | "deep";
export type ExplanationVoice = "story" | "plain";

export type ExplanationPracticeMode =
  | "predict"
  | "parsons"
  | "be_the_computer"
  | "bug_hunt"
  | "probe_chaff"
  | "explain_back";

export type LensContrastGroup =
  | "domain_2d"
  | "memory"
  | "blueprint"
  | "physics"
  | "spatial_3d"
  | "narrative"
  | "quantitative"
  | "diagnostic"
  | "active";

export interface ExplanationLayer {
  depth: ExplanationDepth;
  label: string;
  headline: string;
  summary: string;
  keyInvariant: string;
  focusPoints: string[];
  complexityNote: string;
  steppingTip: string;
}

export interface ExplanationLensSpec {
  id: string;
  label: string;
  shortLabel: string;
  badge: "2D" | "3D" | "GPU" | "LAB" | "DO" | "FIX";
  contrastGroup: LensContrastGroup;
  engineId: string;
  headline: string;
  description: string;
  whyTryThis: string;
  bestFor: string;
}

export interface ExplanationSpec {
  conceptId: string;
  title: string;
  patternTag: string;
  voice: ExplanationVoice;
  depths: Record<ExplanationDepth, ExplanationLayer>;
  lenses: ExplanationLensSpec[];
  practiceModes: ExplanationPracticeMode[];
  stillDontGetItLadder: string[];
}

export interface EscalationRecommendation {
  nextLens: string;
  reason: string;
  cycleComplete: boolean;
  visitedCount: number;
  totalCount: number;
}

export interface ActiveDoPredictPrompt {
  id: string;
  prompt: string;
  contextSnippet: string;
  options: [string, string, string];
  correctIndex: 0 | 1 | 2;
  explanation: string;
  ruleAnchor: string;
}

export interface BeTheComputerPrompt {
  id: string;
  prompt: string;
  inputDisplay: string;
  codeContext: string;
  expectedAnswer: string;
  acceptedAliases: string[];
  hint: string;
  explanation: string;
  placeholder: string;
  inputKind: "value" | "index" | "text";
}

export interface ParsonsBlock {
  id: string;
  code: string;
  indent: number;
  subgoalLabel?: string | undefined;
  correctPosition: number;
}

export interface ParsonsLineFeedback {
  id: string;
  position: number;
  expectedPosition: number;
  ok: boolean;
}

export interface ParsonsVerificationResult {
  passed: boolean;
  correctCount: number;
  totalCount: number;
  lineFeedback: ParsonsLineFeedback[];
  message: string;
}

export interface ParsonsPrompt {
  id: string;
  prompt: string;
  language: "python";
  blocks: ParsonsBlock[];
  correctOrder: string[];
  verifyParsonsOrder: (orderedIds: ReadonlyArray<string>) => ParsonsVerificationResult;
}

export interface ActiveDoPrompts {
  predict: ActiveDoPredictPrompt;
  beTheComputer: BeTheComputerPrompt;
  parsons: ParsonsPrompt;
}

export interface CommonTrapDiff {
  id: string;
  title: string;
  ruleClause: string;
  buggySummary: string;
  buggyCode: string;
  whyWrong: string;
  fixSummary: string;
  fixCode: string;
  violatedRuleId?: string | undefined;
  source: "chaff" | "hidden_rule" | "pattern_guard";
}

type ReferenceSolution = z.infer<typeof ReferenceSolutionSchema>;

/** Deterministic 32-bit FNV-1a hash used for stable prompt ordering and Parsons shuffles. */
function hashSeed(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Ensures inline prose passed to `<RichCodeProse />` never contains unbalanced backticks
 * or stray `$` math markers that would render awkwardly as raw markup.
 */
function sanitizeProse(raw: string): string {
  if (!raw) return "";
  let out = raw.replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim();
  const backticks = (out.match(/`/g) ?? []).length;
  if (backticks % 2 !== 0) {
    out = out.replace(/`/g, "");
  }
  // Remove empty backtick pairs
  out = out.replace(/``/g, "");
  const dollars = (out.match(/\$/g) ?? []).length;
  if (dollars % 2 !== 0) {
    out = out.replace(/\$/g, "");
  }
  return out;
}

function getBestSolution(problem: WorkbenchProblem): ReferenceSolution | undefined {
  return (
    problem.solutions.find((s) => s.level === "best") ??
    problem.solutions.find((s) => s.level === "better") ??
    problem.solutions[0]
  );
}

function getBruteSolution(problem: WorkbenchProblem): ReferenceSolution | undefined {
  return problem.solutions.find((s) => s.level === "brute");
}

function getDomainDescriptor(patternTag: string): {
  key:
    | "tree"
    | "trie"
    | "graph"
    | "linked"
    | "dp2d"
    | "dp1d"
    | "backtrack"
    | "heap"
    | "interval"
    | "bit"
    | "stack"
    | "binary"
    | "window"
    | "pointers"
    | "hash"
    | "foundations";
  domain2dLabel: string;
  particleMetaphor: string;
  spatial3dPrimary: "recursion_3d_tower" | "caliper_3d_sculptor" | "spatial_3d_memory";
} {
  const lower = (patternTag || "").toLowerCase();
  if (lower.includes("trie")) {
    return {
      key: "trie",
      domain2dLabel: "Shared character-prefix DAG branches",
      particleMetaphor: "prefix routing streams converging on shared nodes",
      spatial3dPrimary: "recursion_3d_tower",
    };
  }
  if (lower.includes("tree")) {
    return {
      key: "tree",
      domain2dLabel: "Tidy binary tree hierarchy & subtree depths",
      particleMetaphor: "DFS traversal wavefront echoing back from leaf depths",
      spatial3dPrimary: "recursion_3d_tower",
    };
  }
  if (lower.includes("backtrack")) {
    return {
      key: "backtrack",
      domain2dLabel: "Pick/skip decision tree with undo edges",
      particleMetaphor: "branching state tendrils with pruning shockwaves",
      spatial3dPrimary: "recursion_3d_tower",
    };
  }
  if (lower.includes("graph") || lower.includes("bfs") || lower.includes("dfs")) {
    return {
      key: "graph",
      domain2dLabel: "Graph frontier, adjacency edges & visited marks",
      particleMetaphor: "BFS edge pulse wavefronts expanding tier-by-tier",
      spatial3dPrimary: "recursion_3d_tower",
    };
  }
  if (lower.includes("2-d") || lower.includes("2d") || lower.includes("grid dp")) {
    return {
      key: "dp2d",
      domain2dLabel: "2D recurrence matrix with ancestor arrows",
      particleMetaphor: "topological DP dependency filaments feeding each cell",
      spatial3dPrimary: "recursion_3d_tower",
    };
  }
  if (lower.includes("1-d") || lower.includes("1d")) {
    return {
      key: "dp1d",
      domain2dLabel: "1D recurrence lattice showing prev-step transitions",
      particleMetaphor: "accumulating subproblem energy flowing left-to-right",
      spatial3dPrimary: "recursion_3d_tower",
    };
  }
  if (lower.includes("linked")) {
    return {
      key: "linked",
      domain2dLabel: "Heap node chain with rewired next-pointer arrows",
      particleMetaphor: "reference packets rerouting across detached nodes",
      spatial3dPrimary: "spatial_3d_memory",
    };
  }
  if (lower.includes("heap") || lower.includes("priority")) {
    return {
      key: "heap",
      domain2dLabel: "Binary min/max heap pyramid & sift paths",
      particleMetaphor: "priority orbs bubbling up to the bounded root gate",
      spatial3dPrimary: "caliper_3d_sculptor",
    };
  }
  if (lower.includes("interval") || lower.includes("greedy")) {
    return {
      key: "interval",
      domain2dLabel: "Sorted timeline spans highlighting overlaps & merges",
      particleMetaphor: "sweeping timeline caliper coalescing intersecting spans",
      spatial3dPrimary: "caliper_3d_sculptor",
    };
  }
  if (lower.includes("bit") || lower.includes("xor")) {
    return {
      key: "bit",
      domain2dLabel: "Bitwise LED registers showing parity cancellation",
      particleMetaphor: "paired bit-pulses cancelling identically via XOR",
      spatial3dPrimary: "spatial_3d_memory",
    };
  }
  if (lower.includes("stack") || lower.includes("lifo")) {
    return {
      key: "stack",
      domain2dLabel: "Vertical LIFO stack pipe with push/pop gates",
      particleMetaphor: "nested tokens stacking tightly until resolved on pop",
      spatial3dPrimary: "caliper_3d_sculptor",
    };
  }
  if (lower.includes("binary")) {
    return {
      key: "binary",
      domain2dLabel: "Monotonic range brackets [lo..mid..hi] halving each step",
      particleMetaphor: "midpoint laser bisecting eliminated half-planes",
      spatial3dPrimary: "caliper_3d_sculptor",
    };
  }
  if (lower.includes("window")) {
    return {
      key: "window",
      domain2dLabel: "Elastic [L..R] sliding window span & constraint tally",
      particleMetaphor: "elastic window membrane tightening on constraint violations",
      spatial3dPrimary: "caliper_3d_sculptor",
    };
  }
  if (lower.includes("pointer")) {
    return {
      key: "pointers",
      domain2dLabel: "Opposing [L]/[R] calipers & elevation/value bars",
      particleMetaphor: "caliper magnets converging inward toward the bottleneck",
      spatial3dPrimary: "caliper_3d_sculptor",
    };
  }
  if (lower.includes("hash") || lower.includes("array")) {
    return {
      key: "hash",
      domain2dLabel: "Indexed array cells linked to FNV-1a hash buckets",
      particleMetaphor: "value orbs snapping into hash wells & bonding complements",
      spatial3dPrimary: "spatial_3d_memory",
    };
  }
  return {
    key: "foundations",
    domain2dLabel: "Execution state strip with live variable bindings",
    particleMetaphor: "data values streaming from input through branch gates",
    spatial3dPrimary: "spatial_3d_memory",
  };
}

const LENS_ALIAS_MAP: Record<string, string> = {
  domain_2d: "flow_2d_exact",
  memory_flow: "sequence_flow",
  memory_wires: "sequence_flow",
  isometric_cad: "paper_cad",
  particle_flow: "particle_field",
  diorama_3d_metal: "spatial_3d_memory",
  spatial_3d: "spatial_3d_memory",
  verlet_physics: "verlet_spring_graph",
  sequence_filmstrip: "protocol_network",
  packet_sequence: "protocol_network",
  video_story: "video_reel",
  complexity_landscape: "complexity_probe",
  complexity_race: "complexity_probe",
  active_do_mode: "active_do",
  error_autopsy: "traps_autopsy",
};

function normalizeLensId(id: string): string {
  const key = id.trim();
  return LENS_ALIAS_MAP[key] ?? key;
}

const LENS_CONTRAST_GROUPS: Record<string, LensContrastGroup> = {
  flow_2d_exact: "domain_2d",
  sequence_flow: "memory",
  paper_cad: "blueprint",
  particle_field: "physics",
  spatial_3d_memory: "spatial_3d",
  caliper_3d_sculptor: "spatial_3d",
  recursion_3d_tower: "spatial_3d",
  verlet_spring_graph: "physics",
  protocol_network: "blueprint",
  instanced_swarm: "quantitative",
  video_reel: "narrative",
  complexity_probe: "quantitative",
  active_do: "active",
  traps_autopsy: "diagnostic",
};

const LENS_ESCALATION_REASONS: Record<string, string> = {
  flow_2d_exact: "See the exact domain geometry directly instead of abstract code lines.",
  traps_autopsy: "Compare a broken trap side-by-side with the working invariant to spot why bugs fail.",
  active_do: "Switch from watching to doing: predict the next step or reorder the logic yourself.",
  sequence_flow: "Follow Stack frames and Heap reference wires to catch hidden aliasing or mutation.",
  complexity_probe: "Race brute force against the optimal pattern as N grows to see why it wins.",
  video_reel: "Watch a paced, chaptered walkthrough with synced clickable captions.",
  particle_field: "Feel how data moves using physics attractors instead of static boxes.",
  recursion_3d_tower: "Lift nested calls into Z-depth so parent and child lifetimes never flatten together.",
  caliper_3d_sculptor: "Inspect array magnitudes and opposing [L]/[R] calipers in 3D space.",
  spatial_3d_memory: "Separate Stack slabs from Heap storage vaults in 3D depth.",
  paper_cad: "Read the algorithm as a clean 2:1 drafting blueprint with branch conduits.",
  protocol_network: "Inspect each operation like routed packets across Code, ALU, Array, and Dict.",
  verlet_spring_graph: "Drag reference cards manually to feel how pointers tether objects together.",
  instanced_swarm: "Compare linear vs quadratic density visually in a 3D instanced swarm.",
};

function buildEscalationLadderForPattern(patternTag: string): string[] {
  const dom = getDomainDescriptor(patternTag);
  const secondary3d =
    dom.spatial3dPrimary === "recursion_3d_tower"
      ? ["caliper_3d_sculptor", "spatial_3d_memory"]
      : dom.spatial3dPrimary === "caliper_3d_sculptor"
        ? ["spatial_3d_memory", "recursion_3d_tower"]
        : ["caliper_3d_sculptor", "recursion_3d_tower"];

  // Strictly non-repeating, alternating contrast modalities
  const ordered = [
    "flow_2d_exact",
    "traps_autopsy",
    "active_do",
    "sequence_flow",
    "complexity_probe",
    "video_reel",
    "particle_field",
    dom.spatial3dPrimary,
    "paper_cad",
    "protocol_network",
    secondary3d[0]!,
    "verlet_spring_graph",
    secondary3d[1]!,
    "instanced_swarm",
  ];

  // Guarantee uniqueness defensively
  return Array.from(new Set(ordered));
}

function buildLensesForProblem(problem: WorkbenchProblem, voice: ExplanationVoice): ExplanationLensSpec[] {
  const dom = getDomainDescriptor(problem.patternTag);
  const best = getBestSolution(problem);
  const timeTarget = problem.timeTarget ?? best?.complexity.time ?? "O(N)";
  const spaceTarget = problem.spaceTarget ?? best?.complexity.space ?? "O(N)";
  const ruleCount = problem.asked?.hiddenRules.length ?? 0;
  const chaffCount = problem.chaffs.length;

  return [
    {
      id: "flow_2d_exact",
      label: "2D Domain Diagram",
      shortLabel: "2D Trace",
      badge: "2D",
      contrastGroup: "domain_2d",
      engineId: "flow_2d_exact",
      headline: dom.domain2dLabel,
      description: sanitizeProse(
        voice === "story"
          ? `Draws ${problem.title} using its true physical shape (${dom.domain2dLabel.toLowerCase()}) synced step-by-step.`
          : `Domain-faithful 2D SVG/trace geometry for ${problem.patternTag}: ${dom.domain2dLabel.toLowerCase()}.`
      ),
      whyTryThis: "Fastest zero-distraction view of exact state values and active pointers.",
      bestFor: "Core mental model alignment",
    },
    {
      id: "traps_autopsy",
      label: "Common Traps Diff",
      shortLabel: "Traps",
      badge: "FIX",
      contrastGroup: "diagnostic",
      engineId: "active_do",
      headline: `${Math.max(1, chaffCount + ruleCount)} Red vs Emerald Trap Comparisons`,
      description: sanitizeProse(
        voice === "story"
          ? `Places tempting wrong turns right beside the working ${timeTarget} fix so mistakes click immediately.`
          : `Side-by-side misconception diffs contrasting broken code paths against valid ${timeTarget} invariants.`
      ),
      whyTryThis: "Understanding why a near-miss fails locks in the real boundary rule.",
      bestFor: "Debugging off-by-one & hidden rules",
    },
    {
      id: "active_do",
      label: "Active Do Lab",
      shortLabel: "Active Do",
      badge: "DO",
      contrastGroup: "active",
      engineId: "active_do",
      headline: "Predict · Be the Computer · Parsons",
      description: sanitizeProse(
        "Hands-on retrieval checks: predict the next branch, mentally compute an output, and reorder shuffled code blocks."
      ),
      whyTryThis: "Testing recall for 30 seconds cements retention far better than passive re-reading.",
      bestFor: "Proving you can trace unaided",
    },
    {
      id: "sequence_flow",
      label: "Call & Memory Flow",
      shortLabel: "Memory Flow",
      badge: "2D",
      contrastGroup: "memory",
      engineId: "sequence_flow",
      headline: "Stack Frames, Heap Objects & Alias Wires",
      description: sanitizeProse(
        `Traces variable bindings and cubic reference wires across frames (${spaceTarget} auxiliary memory).`
      ),
      whyTryThis: "Exposes shared references, mutability surprises, and frame push/pop order.",
      bestFor: "Tracing aliasing & recursion scope",
    },
    {
      id: "complexity_probe",
      label: "Complexity Race & Lab",
      shortLabel: "Big-O Race",
      badge: "LAB",
      contrastGroup: "quantitative",
      engineId: "complexity_probe",
      headline: `Brute vs Better vs Optimal (${timeTarget})`,
      description: sanitizeProse(
        `Head-to-head tier race and proportional N vs N^2 lattice showing why ${timeTarget} beats naive scans.`
      ),
      whyTryThis: "Connects abstract Big-O notation to concrete simulated step counts.",
      bestFor: "Interview optimization justification",
    },
    {
      id: "video_reel",
      label: "2D Concept Reel",
      shortLabel: "Video Reel",
      badge: "2D",
      contrastGroup: "narrative",
      engineId: "video_reel",
      headline: "Chaptered Animation + Synced Transcript",
      description: sanitizeProse(
        `Four guided chapters covering contract, trap guards, ${timeTarget} strategy, and verified output with exportable video.`
      ),
      whyTryThis: "Lets you sit back, scrub chapters, and hear the whole narrative cleanly.",
      bestFor: "Big-picture walkthroughs",
    },
    {
      id: "particle_field",
      label: "Semantic Particle Field",
      shortLabel: "Particles",
      badge: "2D",
      contrastGroup: "physics",
      engineId: "particle_field",
      headline: dom.particleMetaphor,
      description: sanitizeProse(
        `Data-bound physics simulation depicting ${dom.particleMetaphor} using real trace coordinates.`
      ),
      whyTryThis: "Turns dry index math into memorable spatial force and density intuition.",
      bestFor: "Visual intuition & pattern recall",
    },
    {
      id: "paper_cad",
      label: "Isometric Flow CAD",
      shortLabel: "Flow CAD",
      badge: "2D",
      contrastGroup: "blueprint",
      engineId: "paper_cad",
      headline: "2:1 Blueprint Drafting Conduits",
      description: sanitizeProse(
        "Architectural 2:1 vector schematic mapping code dispatch, branch gates, and data conduits."
      ),
      whyTryThis: "Clarifies control flow without 3D camera complexity.",
      bestFor: "System-style blueprint thinkers",
    },
    {
      id: "protocol_network",
      label: "Execution Bus Matrix",
      shortLabel: "Exec Bus",
      badge: "2D",
      contrastGroup: "blueprint",
      engineId: "protocol_network",
      headline: "Packet-Routed ALU & Memory Operations",
      description: sanitizeProse(
        "Logs reads, writes, compares, and returns as discrete packets traversing Code, ALU, Sequence, and Dict units."
      ),
      whyTryThis: "Ideal when you want a step-by-step audit log of exact memory traffic.",
      bestFor: "Expression-level debugging",
    },
    {
      id: "verlet_spring_graph",
      label: "Force Pointer Graph",
      shortLabel: "Spring Graph",
      badge: "2D",
      contrastGroup: "physics",
      engineId: "verlet_spring_graph",
      headline: "Draggable Stack-to-Heap Physics Links",
      description: sanitizeProse(
        "Interactive Verlet graph where frame cards and heap containers settle via spring tension."
      ),
      whyTryThis: "Pulling cards apart physically reveals which variables share one object.",
      bestFor: "Kinesthetic memory inspection",
    },
    {
      id: "spatial_3d_memory",
      label: "3D Stack & Heap",
      shortLabel: "3D Memory",
      badge: "3D",
      contrastGroup: "spatial_3d",
      engineId: "spatial_3d_memory",
      headline: "Matte 3D Stack Slabs & Heap Vaults",
      description: sanitizeProse(
        "Separates active call frames from heap containers in true Z-depth with Front, Top, and Iso cameras."
      ),
      whyTryThis: "Makes stack depth and heap indirection unmistakably distinct.",
      bestFor: "Spatial memory comprehension",
    },
    {
      id: "caliper_3d_sculptor",
      label: "3D Structure Rig",
      shortLabel: "3D Rig",
      badge: "3D",
      contrastGroup: "spatial_3d",
      engineId: "caliper_3d_sculptor",
      headline: "3D Value Columns & [L]/[R] Calipers",
      description: sanitizeProse(
        "Extrudes array magnitudes and opposing caliper gates so bottlenecks stand out visually."
      ),
      whyTryThis: "Helpful when flat text hides relative heights or partition boundaries.",
      bestFor: "Two pointers, heaps & elevation math",
    },
    {
      id: "recursion_3d_tower",
      label: "3D Call Tower",
      shortLabel: "3D Calls",
      badge: "3D",
      contrastGroup: "spatial_3d",
      engineId: "recursion_3d_tower",
      headline: "Branching (x, y, depth) Call DAG",
      description: sanitizeProse(
        "Lifts nested recursive calls upward along depth tiers showing live active branches and returns."
      ),
      whyTryThis: "Flattens confusion when multiple recursive calls coexist on the stack.",
      bestFor: "DFS, trees, DP & backtracking",
    },
    {
      id: "instanced_swarm",
      label: "3D Big-O Swarm",
      shortLabel: "3D Swarm",
      badge: "GPU",
      contrastGroup: "quantitative",
      engineId: "instanced_swarm",
      headline: "WebGL2 Instanced O(N) vs O(N^2) Density",
      description: sanitizeProse(
        "Renders linear and quadratic cluster grids side by side in a single GPU draw call."
      ),
      whyTryThis: "Makes quadratic growth viscerally obvious at a glance.",
      bestFor: "Scale intuition",
    },
  ];
}

function buildDepthLayers(problem: WorkbenchProblem, voice: ExplanationVoice): Record<ExplanationDepth, ExplanationLayer> {
  const best = getBestSolution(problem);
  const brute = getBruteSolution(problem);
  const timeTarget = problem.timeTarget ?? best?.complexity.time ?? "O(N)";
  const spaceTarget = problem.spaceTarget ?? best?.complexity.space ?? "O(1)";
  const firstRule = problem.asked?.hiddenRules[0];
  const ex0 = problem.examples[0];
  const inputSample =
    ex0 && ex0.input.length > 0 ? ex0.input.map((v) => formatTaggedPyValue(v)).join(", ") : "your input";
  const outputSample = ex0 ? formatTaggedPyValue(ex0.expected) : "expected output";

  const baseStory = problem.statement?.story ?? problem.rawStatement;
  const basePlain = problem.statement?.plain ?? problem.rawStatement;
  const baseBreaks = problem.statement?.breaks ?? "";
  const primaryText = sanitizeProse(voice === "story" ? baseStory : basePlain);

  const ruleText = firstRule
    ? sanitizeProse(voice === "story" ? firstRule.storyExplain : firstRule.plainExplain)
    : "Watch boundary indices, empty inputs, and off-by-one loop limits carefully.";

  const bestExplain = best
    ? sanitizeProse(voice === "story" ? best.complexity.story : best.complexity.plain)
    : sanitizeProse(problem.oneLiner ?? `Solve cleanly in ${timeTarget} time and ${spaceTarget} space.`);

  const bruteContrast = brute
    ? `Brute force runs in ${brute.complexity.time}, while the optimal tier cuts work to ${best?.complexity.time ?? timeTarget}.`
    : `Target efficiency is ${timeTarget} time with ${spaceTarget} auxiliary space.`;

  const beginnerFocus = [
    `Start with a tiny concrete case: ${inputSample} produces ${outputSample}.`,
    ruleText,
    `Keep track of one variable change per line while stepping slowly.`,
  ];
  if (best?.subgoals[0]) {
    beginnerFocus.push(
      sanitizeProse(
        `First milestone: ${best.subgoals[0].label} — ${voice === "story" ? best.subgoals[0].storyWhy : best.subgoals[0].plainWhy}`
      )
    );
  }

  const standardFocus = [
    sanitizeProse(problem.oneLiner ?? `Core pattern: ${problem.patternTag}.`),
    firstRule
      ? sanitizeProse(`Critical rule: ${firstRule.clause} — ${ruleText}`)
      : ruleText,
    sanitizeProse(bruteContrast),
  ];
  if (problem.followUps?.[0]) {
    standardFocus.push(sanitizeProse(`Interview follow-up: ${problem.followUps[0]}`));
  }

  const deepFocus = [
    sanitizeProse(
      best
        ? `Optimal bounds: ${best.complexity.time} time / ${best.complexity.space} space — ${bestExplain}`
        : `Complexity budget: ${timeTarget} time / ${spaceTarget} space.`
    ),
    baseBreaks
      ? sanitizeProse(`Where naive analogies break: ${baseBreaks}`)
      : sanitizeProse(`Trace exact object lifetimes, refcounts, and heap allocations via Memory Flow.`),
    sanitizeProse(
      `Correctness check: verify termination, loop invariant preservation on empty/duplicate edge cases, and output shape (${problem.asked?.outputShape ?? "contract return"}).`
    ),
  ];
  if (problem.chaffs.length > 0) {
    deepFocus.push(
      sanitizeProse(
        `Known failure modes guarded by ${problem.chaffs.length} adversarial chaff tests (${problem.chaffs.map((c) => c.name).slice(0, 2).join(", ")}).`
      )
    );
  }

  return {
    beginner: {
      depth: "beginner",
      label: "Beginner",
      headline: sanitizeProse(`Plain intuition for ${problem.title}`),
      summary: primaryText,
      keyInvariant: sanitizeProse(firstRule ? firstRule.clause : `Check every step on ${inputSample} first.`),
      focusPoints: beginnerFocus,
      complexityNote: sanitizeProse(`Goal: finish cleanly in ${timeTarget} time using ${spaceTarget} extra space.`),
      steppingTip: "Pause after each line and ask: which single number or container just changed?",
    },
    standard: {
      depth: "standard",
      label: "Standard",
      headline: sanitizeProse(`${problem.patternTag} · ${timeTarget} Interview Strategy`),
      summary: sanitizeProse(
        `${problem.oneLiner ? problem.oneLiner + " " : ""}${bestExplain}`
      ),
      keyInvariant: sanitizeProse(firstRule ? firstRule.clause : `Preserve the ${problem.patternTag} invariant at every iteration.`),
      focusPoints: standardFocus,
      complexityNote: sanitizeProse(bruteContrast),
      steppingTip: "Jump to branch checks and mutations to verify the loop invariant holds before and after.",
    },
    deep: {
      depth: "deep",
      label: "Deep",
      headline: sanitizeProse(`Formal Proof, Memory & Asymptotics · ${timeTarget} / ${spaceTarget}`),
      summary: sanitizeProse(
        baseBreaks
          ? `${bestExplain} Limitation to watch: ${baseBreaks}`
          : `${bestExplain} Inspect exact frame bindings, heap allocations, and adversarial boundary proofs.`
      ),
      keyInvariant: sanitizeProse(
        `Contract: ${problem.asked?.inputShape ?? "input"} -> ${problem.asked?.outputShape ?? "output"} (${problem.oracleMode} oracle).`
      ),
      focusPoints: deepFocus,
      complexityNote: sanitizeProse(
        `${bruteContrast} Measure empirical scaling inside Complexity Race & Lab to verify asymptotic slope.`
      ),
      steppingTip: "Cross-check Memory Flow refcounts and Execution Bus deltas alongside the formal loop invariant.",
    },
  };
}

/**
 * Compiles a complete, validated ExplanationSpec covering every catalog, script,
 * and custom BYOP problem with >= 11 distinct lenses and zero unclosed markdown tokens.
 */
export function compileExplanationSpec(
  problem: WorkbenchProblem,
  voice: ExplanationVoice
): ExplanationSpec {
  const lenses = buildLensesForProblem(problem, voice);
  const ladder = buildEscalationLadderForPattern(problem.patternTag);

  const practiceModes: ExplanationPracticeMode[] = ["predict", "be_the_computer"];
  if (getBestSolution(problem)?.cleanCode || problem.starterCode.trim().length > 0) {
    practiceModes.push("parsons");
  }
  if (problem.chaffs.length > 0) {
    practiceModes.push("bug_hunt", "probe_chaff");
  }
  practiceModes.push("explain_back");

  return {
    conceptId: problem.id,
    title: sanitizeProse(problem.title),
    patternTag: sanitizeProse(problem.patternTag || "General"),
    voice,
    depths: buildDepthLayers(problem, voice),
    lenses,
    practiceModes,
    stillDontGetItLadder: ladder,
  };
}

/**
 * Selects the highest-contrast unvisited explanation lens along the domain-tuned
 * ladder without repeating any metaphor. Wraps cleanly with `cycleComplete: true`
 * once every lens has been viewed.
 */
export function computeNextEscalationLens(
  patternTag: string,
  seenLenses: ReadonlyArray<string>
): EscalationRecommendation {
  const ladder = buildEscalationLadderForPattern(patternTag);
  const totalCount = ladder.length;
  const ladderSet = new Set(ladder);
  const normalizedSeen = seenLenses
    .map(normalizeLensId)
    .filter((id) => ladderSet.has(id));
  const seenSet = new Set(normalizedSeen);

  if (seenSet.size >= totalCount) {
    const restartLens = ladder[0] ?? "flow_2d_exact";
    return {
      nextLens: restartLens,
      reason: "You explored every explanation angle! Restarting from the 2D Domain Diagram for a fresh review pass.",
      cycleComplete: true,
      visitedCount: totalCount,
      totalCount,
    };
  }

  const lastSeenId = normalizedSeen.length > 0 ? normalizedSeen[normalizedSeen.length - 1] : undefined;
  const lastGroup = lastSeenId ? LENS_CONTRAST_GROUPS[lastSeenId] : undefined;

  const unvisited = ladder.filter((id) => !seenSet.has(id));
  // Prefer an unvisited lens from a different contrast group than the immediately previous lens
  const highestContrast =
    (lastGroup ? unvisited.find((id) => LENS_CONTRAST_GROUPS[id] !== lastGroup) : undefined) ??
    unvisited[0] ??
    ladder[0]!;

  return {
    nextLens: highestContrast,
    reason:
      LENS_ESCALATION_REASONS[highestContrast] ??
      "Trying a completely different visual modality to unlock fresh intuition.",
    cycleComplete: false,
    visitedCount: seenSet.size,
    totalCount,
  };
}

function rotateOptions(
  correct: string,
  distractorA: string,
  distractorB: string,
  seedKey: string
): { options: [string, string, string]; correctIndex: 0 | 1 | 2 } {
  const slot = (hashSeed(seedKey) % 3) as 0 | 1 | 2;
  if (slot === 0) return { options: [correct, distractorA, distractorB], correctIndex: 0 };
  if (slot === 1) return { options: [distractorA, correct, distractorB], correctIndex: 1 };
  return { options: [distractorA, distractorB, correct], correctIndex: 2 };
}

function formatExampleInput(problem: WorkbenchProblem): string {
  const ex = problem.examples[0];
  if (!ex || ex.input.length === 0) return "interactive stdin / starter sample";
  return ex.input.map((v) => formatTaggedPyValue(v)).join(", ");
}

function collectAcceptedAliases(
  expected: TaggedPyValue,
  formatted: string,
  oracleMode: WorkbenchProblem["oracleMode"]
): string[] {
  const aliases = new Set<string>();
  const add = (s: string) => {
    const clean = s.trim();
    if (clean.length > 0 && clean !== formatted) aliases.add(clean);
  };

  add(formatted.replace(/\s+/g, ""));
  if (typeof expected === "boolean") {
    add(expected ? "true" : "false");
    add(expected ? "1" : "0");
    add(expected ? "yes" : "no");
  } else if (typeof expected === "string") {
    add(expected);
    add(`'${expected}'`);
    add(`"${expected}"`);
  } else if (expected === null) {
    add("null");
    add("none");
  } else if (typeof expected === "object" && "__pyType" in expected && (expected.__pyType === "list" || expected.__pyType === "tuple")) {
    const items = expected.items.map((x) => formatTaggedPyValue(x));
    add(items.join(", "));
    add(items.join(","));
    if (expected.__pyType === "list") {
      add(`(${items.join(", ")})`);
      add(`(${items.join(",")})`);
    } else {
      add(`[${items.join(", ")}]`);
      add(`[${items.join(",")}]`);
    }
    if (oracleMode === "unordered_multiset" && items.length === 2) {
      add(`[${items[1]}, ${items[0]}]`);
      add(`[${items[1]},${items[0]}]`);
      add(`${items[1]}, ${items[0]}`);
      add(`${items[1]},${items[0]}`);
    }
  }

  return Array.from(aliases);
}

/** Pure deterministic line-order verifier for Parsons blocks. */
export function verifyParsonsOrder(
  correctOrder: ReadonlyArray<string>,
  orderedIds: ReadonlyArray<string>
): ParsonsVerificationResult {
  const totalCount = correctOrder.length;
  let correctCount = 0;
  const lineFeedback: ParsonsLineFeedback[] = orderedIds.map((id, idx) => {
    const expectedPosition = correctOrder.indexOf(id);
    const ok = expectedPosition === idx;
    if (ok) correctCount += 1;
    return { id, position: idx, expectedPosition, ok };
  });

  const passed = totalCount > 0 && orderedIds.length === totalCount && correctCount === totalCount;
  const message = passed
    ? `Exact match! All ${totalCount} logical blocks are in execution order.`
    : `${correctCount} / ${totalCount} blocks are in the right slot. Check the marked positions and retry.`;

  return { passed, correctCount, totalCount, lineFeedback, message };
}

function countLeadingIndentLevel(line: string): number {
  let spaces = 0;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === " ") spaces += 1;
    else if (ch === "\t") spaces += 4;
    else break;
  }
  return Math.max(0, Math.floor(spaces / 4));
}

function buildParsonsBlocksFromProblem(problem: WorkbenchProblem): {
  blocks: ParsonsBlock[];
  correctOrder: string[];
} {
  const best = getBestSolution(problem);
  const rawSource =
    best?.cleanCode ??
    problem.languageSolutions?.python ??
    (problem.starterCode.trim().length > 0 ? problem.starterCode : "pass");

  const lines = rawSource.split(/\r?\n/);
  interface NumberedLine {
    lineNo: number;
    text: string;
    indent: number;
  }

  const kept: NumberedLine[] = [];
  let inDocstring = false;
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i] ?? "";
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    // Skip triple-quoted docstring blocks inside starters cleanly
    const tripleDouble = (trimmed.match(/"""/g) ?? []).length;
    const tripleSingle = (trimmed.match(/'''/g) ?? []).length;
    if (inDocstring) {
      if (tripleDouble > 0 || tripleSingle > 0) inDocstring = false;
      continue;
    }
    if (trimmed.startsWith('"""') || trimmed.startsWith("'''")) {
      if (tripleDouble === 1 || tripleSingle === 1) inDocstring = true;
      continue;
    }
    kept.push({ lineNo: i + 1, text: raw, indent: countLeadingIndentLevel(raw) });
  }

  if (kept.length === 0) {
    kept.push({ lineNo: 1, text: rawSource.trim() || "pass", indent: 0 });
  }

  // Group into 3..7 logical blocks
  const grouped: Array<{ lines: NumberedLine[]; subgoalLabel?: string | undefined }> = [];
  const subgoals = best?.subgoals ?? [];

  if (kept.length <= 7) {
    for (const ln of kept) {
      const sg = subgoals.find((s) => ln.lineNo >= s.startLine && ln.lineNo <= s.endLine);
      grouped.push({ lines: [ln], subgoalLabel: sg?.label });
    }
  } else {
    const targetGroups = Math.min(7, Math.max(4, Math.ceil(kept.length / 2)));
    const chunkSize = Math.ceil(kept.length / targetGroups);
    for (let i = 0; i < kept.length; i += chunkSize) {
      const slice = kept.slice(i, i + chunkSize);
      const firstLineNo = slice[0]!.lineNo;
      const lastLineNo = slice[slice.length - 1]!.lineNo;
      const sg = subgoals.find((s) => firstLineNo <= s.endLine && lastLineNo >= s.startLine);
      grouped.push({ lines: slice, subgoalLabel: sg?.label });
    }
  }

  const orderedBlocks: ParsonsBlock[] = grouped.map((grp, idx) => {
    const minIndent = grp.lines.reduce((acc, l) => Math.min(acc, l.indent), Infinity);
    const baseSpaces = Number.isFinite(minIndent) ? minIndent * 4 : 0;
    const normalizedLines = grp.lines.map((l) => {
      const expanded = l.text.replace(/\t/g, "    ");
      return expanded.slice(Math.min(baseSpaces, expanded.search(/\S|$/)));
    });
    return {
      id: `pblock-${idx}`,
      code: normalizedLines.join("\n"),
      indent: Number.isFinite(minIndent) ? minIndent : 0,
      subgoalLabel: grp.subgoalLabel ? sanitizeProse(grp.subgoalLabel) : undefined,
      correctPosition: idx,
    };
  });

  const correctOrder = orderedBlocks.map((b) => b.id);

  // Deterministic Fisher-Yates shuffle that never leaves >= 2 blocks in exact sorted order
  const shuffled = [...orderedBlocks];
  let seed = hashSeed(`${problem.id}:parsons`);
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  if (shuffled.length >= 2) {
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(nextRand() * (i + 1));
      const tmp = shuffled[i]!;
      shuffled[i] = shuffled[j]!;
      shuffled[j] = tmp;
    }
    const unchanged = shuffled.every((b, idx) => b.id === correctOrder[idx]);
    if (unchanged) {
      const first = shuffled[0]!;
      shuffled[0] = shuffled[1]!;
      shuffled[1] = first;
    }
  }

  return { blocks: shuffled, correctOrder };
}

/**
 * Generates deterministic Active-Do prompts (`predict`, `beTheComputer`, `parsons`)
 * derived strictly from real problem data and optional live trace `sceneModel`.
 */
export function buildActiveDoPrompts(
  problem: WorkbenchProblem,
  sceneModel: StepVisualSceneModel | null,
  voice: ExplanationVoice
): ActiveDoPrompts {
  const best = getBestSolution(problem);
  const firstRule = problem.asked?.hiddenRules[0];
  const firstChaff = problem.chaffs[0];
  const ex0 = problem.examples[0];
  const inputDisplay = formatExampleInput(problem);

  // 1. Predict MCQ
  const liveLine = sceneModel?.codeLineText.trim();
  const optimalGoal = best?.subgoals[1] ?? best?.subgoals[0];
  const timeClass = best?.complexity.time ?? problem.timeTarget ?? "O(N)";

  let correctPredict: string;
  let distractor1: string;
  let distractor2: string;
  let predictExplanation: string;

  if (optimalGoal) {
    correctPredict = sanitizeProse(
      `${optimalGoal.label.replace(/^\d+\.\s*/, "")}: ${voice === "story" ? optimalGoal.storyWhy : optimalGoal.plainWhy}`
    );
    distractor1 = firstChaff
      ? sanitizeProse(firstChaff.misconceptionSummary)
      : sanitizeProse("Skip boundary checks and return the first matching raw input element directly.");
    distractor2 = sanitizeProse(
      `Sort or exhaustively scan every pair from scratch on every loop tick, inflating work beyond ${timeClass}.`
    );
    predictExplanation = sanitizeProse(
      firstRule
        ? `${voice === "story" ? optimalGoal.storyWhy : optimalGoal.plainWhy} Remember: ${firstRule.clause}.`
        : voice === "story"
          ? optimalGoal.storyWhy
          : optimalGoal.plainWhy
    );
  } else if (problem.mode === "script") {
    correctPredict = sanitizeProse(
      "Pause cleanly for stdin, replay inputs deterministically from seed, and branch on coerced integer values."
    );
    distractor1 = sanitizeProse("Generate brand-new random numbers on every replay step, breaking step debugging.");
    distractor2 = sanitizeProse("Keep raw string input without converting types before comparing against integers.");
    predictExplanation = sanitizeProse(
      voice === "story"
        ? "Replaying the same seeded ticket keeps randomness deterministic while `int(input(...))` ensures numeric comparisons work."
        : "Deterministic seeding preserves identical replay traces; integer coercion avoids string-vs-int comparison mismatches."
    );
  } else {
    correctPredict = sanitizeProse(
      `Update state incrementally while enforcing the ${problem.patternTag} invariant in ${timeClass}.`
    );
    distractor1 = sanitizeProse("Mutate or discard unvisited elements before checking the target constraint.");
    distractor2 = sanitizeProse("Hardcode the answer for Example 1 without scanning the remaining elements.");
    predictExplanation = sanitizeProse(
      firstRule
        ? `${voice === "story" ? firstRule.storyExplain : firstRule.plainExplain}`
        : `Maintaining the ${problem.patternTag} invariant guarantees general correctness across hidden tests.`
    );
  }

  const rotated = rotateOptions(correctPredict, distractor1, distractor2, `${problem.id}:predict`);
  const contextLines: string[] = [];
  if (liveLine) {
    contextLines.push(`Active step L${sceneModel?.cleanLine ?? 1}: ${liveLine}`);
  } else if (problem.entryFunction) {
    contextLines.push(`Call: ${problem.entryFunction}(${inputDisplay})`);
  } else {
    contextLines.push(`Pattern: ${problem.patternTag}`);
  }
  if (sceneModel?.exprSummary.length) {
    const topExpr = sceneModel.exprSummary[sceneModel.exprSummary.length - 1]!;
    contextLines.push(`Last eval: ${topExpr.source} -> ${topExpr.value}`);
  }

  const predict: ActiveDoPredictPrompt = {
    id: `${problem.id}-predict`,
    prompt: liveLine
      ? "What should the optimal algorithm inspect or update next at this point?"
      : `For ${problem.title} on (${inputDisplay}), what does the optimal ${timeClass} step do next?`,
    contextSnippet: contextLines.join("\n"),
    options: rotated.options,
    correctIndex: rotated.correctIndex,
    explanation: predictExplanation,
    ruleAnchor: sanitizeProse(firstRule?.clause ?? problem.patternTag),
  };

  // 2. Be the Computer
  let beTheComputer: BeTheComputerPrompt;
  if (ex0) {
    const formattedExpected = formatTaggedPyValue(ex0.expected);
    const aliases = collectAcceptedAliases(ex0.expected, formattedExpected, problem.oracleMode);
    const fnCall = problem.entryFunction ? `${problem.entryFunction}(${inputDisplay})` : inputDisplay;
    const isListOfInts =
      typeof ex0.expected === "object" &&
      ex0.expected !== null &&
      "__pyType" in ex0.expected &&
      ex0.expected.__pyType === "list";
    const inputKind: BeTheComputerPrompt["inputKind"] =
      typeof ex0.expected === "number"
        ? "value"
        : isListOfInts && (problem.asked?.outputShape.toLowerCase().includes("index") || problem.asked?.outputShape.toLowerCase().includes("indices"))
          ? "index"
          : isListOfInts
            ? "value"
            : "text";

    const liveNote =
      sceneModel && sceneModel.exprSummary.length > 0
        ? `Current trace eval: ${sceneModel.exprSummary[sceneModel.exprSummary.length - 1]!.source} -> ${sceneModel.exprSummary[sceneModel.exprSummary.length - 1]!.value}`
        : `Output shape: ${problem.asked?.outputShape ?? "Python return value"}`;

    beTheComputer = {
      id: `${problem.id}-btc`,
      prompt: `Act as the Python interpreter: what exact value does ${fnCall} return?`,
      inputDisplay,
      codeContext: liveNote,
      expectedAnswer: formattedExpected,
      acceptedAliases: aliases,
      hint: sanitizeProse(
        ex0.explanationPlain
          ? `Trace hint: ${ex0.explanationPlain}`
          : firstRule
            ? `Guard rule: ${firstRule.clause} — ${voice === "story" ? firstRule.storyExplain : firstRule.plainExplain}`
            : `Expected format matches ${problem.asked?.outputShape ?? "standard Python literal"}.`
      ),
      explanation: sanitizeProse(
        ex0.explanationPlain ??
          `Tracing ${fnCall} yields ${formattedExpected} under ${problem.oracleMode} comparison.`
      ),
      placeholder: formattedExpected.startsWith("[")
        ? "e.g. [0, 1]"
        : typeof ex0.expected === "boolean"
          ? "True or False"
          : "Enter exact value",
      inputKind,
    };
  } else if (sceneModel && sceneModel.exprSummary.length > 0) {
    const targetExpr = sceneModel.exprSummary[sceneModel.exprSummary.length - 1]!;
    const expected = targetExpr.value;
    beTheComputer = {
      id: `${problem.id}-btc`,
      prompt: `Evaluate this live expression at line ${sceneModel.cleanLine}: ${targetExpr.source}`,
      inputDisplay: `Step ${sceneModel.stepIndex + 1} (${sceneModel.codeLineText.trim()})`,
      codeContext: sceneModel.scalars
        .slice(0, 4)
        .map((s) => `${s.name} = ${s.display}`)
        .join(", ") || "Top stack frame locals active",
      expectedAnswer: expected,
      acceptedAliases: [expected.replace(/\s+/g, ""), expected.replace(/^["']|["']$/g, "")],
      hint: "Substitute the current scalar values directly into the expression.",
      explanation: sanitizeProse(`At line ${sceneModel.cleanLine}, \`${targetExpr.source}\` evaluates to \`${expected}\`.`),
      placeholder: "Enter evaluated result",
      inputKind: "value",
    };
  } else {
    const hasIntCast = problem.starterCode.includes("int(input");
    beTheComputer = {
      id: `${problem.id}-btc`,
      prompt: hasIntCast
        ? "In Python, what built-in expression converts text `\"3\"` returned by `input()` into the integer `3`?"
        : `What is the target time complexity class for ${problem.title}?`,
      inputDisplay: hasIntCast ? "stdin line: \"3\"" : problem.patternTag,
      codeContext: hasIntCast ? "guess = __(\"3\")" : `Goal: ${problem.timeTarget ?? "O(N)"}`,
      expectedAnswer: hasIntCast ? "int(\"3\")" : problem.timeTarget ?? "O(N)",
      acceptedAliases: hasIntCast
        ? ["int('3')", "int(3)", "int(x)", "int"]
        : [(problem.timeTarget ?? "O(N)").toLowerCase(), (problem.timeTarget ?? "O(N)").replace(/\s+/g, "")],
      hint: hasIntCast
        ? "Python's `input()` always yields a string (`str`), so wrap it in an integer constructor."
        : "Check the problem header's optimal time badge.",
      explanation: hasIntCast
        ? "Wrapping `input()` with `int(...)` prevents string-vs-int comparison mismatches (`\"3\" == 3` is `False`)."
        : sanitizeProse(`The optimal target bound for ${problem.title} is ${problem.timeTarget ?? "O(N)"}.`),
      placeholder: hasIntCast ? "e.g. int(\"3\")" : "e.g. O(N)",
      inputKind: "text",
    };
  }

  // 3. Parsons blocks
  const { blocks, correctOrder } = buildParsonsBlocksFromProblem(problem);
  const parsons: ParsonsPrompt = {
    id: `${problem.id}-parsons`,
    prompt: "Reorder the shuffled logical blocks into the exact execution order of the optimal solution.",
    language: "python",
    blocks,
    correctOrder,
    verifyParsonsOrder: (orderedIds: ReadonlyArray<string>) =>
      verifyParsonsOrder(correctOrder, orderedIds),
  };

  return { predict, beTheComputer, parsons };
}

function buildSynthesizedTrapSnippet(problem: WorkbenchProblem, ruleClause: string): string {
  const fn = problem.entryFunction ?? "solve";
  const lower = ruleClause.toLowerCase();
  if (lower.includes("empty") || lower.includes("length 0") || lower.includes("none")) {
    return `def ${fn}(data):\n    # TRAP: assumes data[0] always exists\n    first = data[0]\n    return first`;
  }
  if (lower.includes("index") || lower.includes("indices") || lower.includes("position")) {
    return `def ${fn}(nums, target):\n    # TRAP: returns values instead of 0-based indices\n    for val in nums:\n        if val == target:\n            return [val]`;
  }
  if (lower.includes("duplicate") || lower.includes("reuse") || lower.includes("same element")) {
    return `def ${fn}(nums, target):\n    # TRAP: checks after recording current slot\n    seen = {}\n    for i, x in enumerate(nums):\n        seen[x] = i\n        if target - x in seen:\n            return [seen[target - x], i]`;
  }
  return `def ${fn}(*args):\n    # TRAP: ignores rule — ${ruleClause.slice(0, 48)}\n    return None  # premature or unchecked return`;
}

/**
 * Transforms `problem.chaffs` + `problem.asked.hiddenRules` into browsable
 * Red (Buggy Trap) vs Emerald (Valid Fix) diff cards with runnable optimal fix code.
 */
export function buildCommonTrapsDiffs(
  problem: WorkbenchProblem,
  voice: ExplanationVoice
): CommonTrapDiff[] {
  const best = getBestSolution(problem);
  const fixCode =
    best?.cleanCode ??
    problem.languageSolutions?.python ??
    (problem.starterCode.trim().length > 0 ? problem.starterCode : "pass");
  const fixSummary = sanitizeProse(
    best
      ? `${best.complexity.time} / ${best.complexity.space}: ${voice === "story" ? best.complexity.story : best.complexity.plain}`
      : problem.oneLiner ?? "Validate input constraints and handle boundary cases before returning."
  );

  const diffs: CommonTrapDiff[] = [];
  const rulesById = new Map((problem.asked?.hiddenRules ?? []).map((r) => [r.id, r]));
  const coveredRuleIds = new Set<string>();

  for (const chaff of problem.chaffs) {
    const matchedRule = chaff.violatedRuleId ? rulesById.get(chaff.violatedRuleId) : undefined;
    if (matchedRule) coveredRuleIds.add(matchedRule.id);
    diffs.push({
      id: `trap-${chaff.id}`,
      title: sanitizeProse(chaff.name),
      ruleClause: sanitizeProse(matchedRule?.clause ?? chaff.misconceptionSummary),
      buggySummary: sanitizeProse(chaff.misconceptionSummary),
      buggyCode: chaff.buggyPython,
      whyWrong: sanitizeProse(voice === "story" ? chaff.whyCaughtStory : chaff.whyCaughtPlain),
      fixSummary: matchedRule
        ? sanitizeProse(
            `Respect "${matchedRule.clause}" — ${voice === "story" ? matchedRule.storyExplain : matchedRule.plainExplain}`
          )
        : fixSummary,
      fixCode,
      violatedRuleId: chaff.violatedRuleId,
      source: "chaff",
    });
  }

  for (const rule of problem.asked?.hiddenRules ?? []) {
    if (coveredRuleIds.has(rule.id)) continue;
    diffs.push({
      id: `trap-rule-${rule.id}`,
      title: sanitizeProse(`Hidden Rule: ${rule.clause}`),
      ruleClause: sanitizeProse(rule.clause),
      buggySummary: sanitizeProse(`Failing to enforce: ${rule.clause}.`),
      buggyCode: buildSynthesizedTrapSnippet(problem, rule.clause),
      whyWrong: sanitizeProse(voice === "story" ? rule.storyExplain : rule.plainExplain),
      fixSummary,
      fixCode,
      violatedRuleId: rule.id,
      source: "hidden_rule",
    });
  }

  if (diffs.length === 0) {
    const isScript = problem.mode === "script";
    diffs.push({
      id: `trap-guard-${problem.id}`,
      title: isScript ? "String vs Integer Input Trap" : "Boundary & Empty Input Guard",
      ruleClause: isScript
        ? "input() always returns a string (str)"
        : "Guard empty inputs, off-by-one bounds, and missing cases",
      buggySummary: isScript
        ? "Comparing `input()` text directly with an integer (`\"3\" == 3`) silently evaluates to `False`."
        : "Accessing index `0` or looping to `len(nums)` inclusive raises `IndexError` on edge inputs.",
      buggyCode: isScript
        ? "guess = input(\"Pick 1-5: \")\nif guess == 3:  # \"3\" == 3 is ALWAYS False\n    print(\"Matched!\")"
        : `def ${problem.entryFunction ?? "solve"}(items):\n    # TRAP: unguarded boundary index access\n    return items[len(items)]`,
      whyWrong: isScript
        ? "In Python, strings and integers never compare equal with `==`. Wrap stdin text with `int(...)` before numeric checks."
        : "Valid 0-based indices stop at `len(items) - 1`. Always guard empty containers before indexing.",
      fixSummary,
      fixCode,
      source: "pattern_guard",
    });
  }

  return diffs;
}
