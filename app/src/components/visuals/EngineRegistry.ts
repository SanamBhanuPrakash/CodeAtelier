// Canonical registry of all 12 programmatic visual lenses (4 Trace & Code + 3 Precision 3D + 5 Physics/Video/Drills).
// Preserves legacy VisualEngineId string literals in the type union and normalizes them at runtime
// so deep links, CommandPaletteModal, LandingPage, and Studio remain 100% compatible.

export type CanonicalVisualEngineId =
  | "flow_2d_exact"
  | "sequence_flow"
  | "paper_cad"
  | "particle_field"
  | "spatial_3d_memory"
  | "caliper_3d_sculptor"
  | "recursion_3d_tower"
  | "verlet_spring_graph"
  | "protocol_network"
  | "instanced_swarm"
  | "video_reel"
  | "complexity_probe";

export type LegacyVisualEngineId =
  | "diorama_3d_metal"
  | "isometric_cad"
  | "verlet_physics"
  | "complexity_landscape"
  | "memory_wires"
  | "sequence_filmstrip";

export type VisualEngineId = CanonicalVisualEngineId | LegacyVisualEngineId;

export type VisualEngineCategory = "trace_visuals" | "spatial_3d" | "physics_drills";
export type VisualEngineGroup = "2d_exact" | "3d_spatial" | "gpu_physics";

export interface VisualEngineCategoryMeta {
  id: VisualEngineCategory;
  label: string;
  count: number;
  description: string;
}

export interface VisualEngineDescriptor {
  id: CanonicalVisualEngineId;
  code: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  badge: "2D" | "3D" | "GPU" | "LAB";
  group: VisualEngineGroup;
  category: VisualEngineCategory;
  categoryLabel: string;
  technique: string;
  bestFor: string;
}

export const VISUAL_ENGINE_CATEGORIES: VisualEngineCategoryMeta[] = [
  {
    id: "trace_visuals",
    label: "Trace & Code Visuals",
    count: 4,
    description: "2D sequence traces, call wires, isometric CAD & pattern particles",
  },
  {
    id: "spatial_3d",
    label: "Precision 3D Spatial",
    count: 3,
    description: "Architectural matte 3D memory vaults, array calipers & call trees",
  },
  {
    id: "physics_drills",
    label: "Physics, Video & Drills",
    count: 5,
    description: "Draggable pointer springs, execution bus, GPU swarm, reel & Big-O",
  },
];

export const VISUAL_ENGINES: VisualEngineDescriptor[] = [
  // Trace & Code Visuals (4)
  {
    id: "flow_2d_exact",
    code: "01",
    shortLabel: "2D Domain Diagram",
    title: "2D Domain Diagram",
    subtitle: "Trees, lists, DP grids, rain water, heaps & live trace",
    badge: "2D",
    group: "2d_exact",
    category: "trace_visuals",
    categoryLabel: "Trace & Code Visuals",
    technique: "13 Domain SVG Topologies + Pointer Calipers + Stack/Heap Trace",
    bestFor: "Seeing problem-specific geometry alongside exact execution state",
  },
  {
    id: "sequence_flow",
    code: "02",
    shortLabel: "Call Sequence",
    title: "Call Sequence",
    subtitle: "Swimlane call timeline & Stack-to-Heap reference wires",
    badge: "2D",
    group: "2d_exact",
    category: "trace_visuals",
    categoryLabel: "Trace & Code Visuals",
    technique: "4-Lane Execution Swimlanes + SVG Cubic Memory Wires",
    bestFor: "Stepping function calls, returns, aliasing & heap writes",
  },
  {
    id: "paper_cad",
    code: "03",
    shortLabel: "Isometric Flow CAD",
    title: "Isometric Flow CAD",
    subtitle: "Clean 2:1 vector CAD pipeline bound to live trace values",
    badge: "2D",
    group: "2d_exact",
    category: "trace_visuals",
    categoryLabel: "Trace & Code Visuals",
    technique: "2:1 Three-Tone Vector CAD Solids + Live State Conduits",
    bestFor: "Architectural data-flow clarity without 3D overhead",
  },
  {
    id: "particle_field",
    code: "04",
    shortLabel: "Particle Field",
    title: "Particle Field",
    subtitle: "7 FNV-1a semantic physics fields with persistent orbs",
    badge: "2D",
    group: "2d_exact",
    category: "trace_visuals",
    categoryLabel: "Trace & Code Visuals",
    technique: "FNV-1a Hash Wells + 7 Deterministic Force/Wavefront Simulators",
    bestFor: "Intuition on hashes, windows, sorting, BFS waves, DP & pruning",
  },

  // Precision 3D Spatial (3)
  {
    id: "spatial_3d_memory",
    code: "05",
    shortLabel: "3D Stack & Heap",
    title: "3D Stack & Heap",
    subtitle: "Matte CAD stack slabs, etched heap vaults & ref conduits",
    badge: "3D",
    group: "3d_spatial",
    category: "spatial_3d",
    categoryLabel: "Precision 3D Spatial",
    technique: "Architectural Matte Three.js + EdgesGeometry + CanvasTexture",
    bestFor: "Inspecting stack frames and heap indirection in depth",
  },
  {
    id: "caliper_3d_sculptor",
    code: "06",
    shortLabel: "3D Structure Rig",
    title: "3D Structure Rig",
    subtitle: "3D array pedestals, [L]/[R] calipers & etched hash rack",
    badge: "3D",
    group: "3d_spatial",
    category: "spatial_3d",
    categoryLabel: "Precision 3D Spatial",
    technique: "3D Indexed Columns + Dual Non-Color Caliper Markers",
    bestFor: "Two Pointers, Sliding Window & array elevation intuition",
  },
  {
    id: "recursion_3d_tower",
    code: "07",
    shortLabel: "3D Call Tower",
    title: "3D Call Tower",
    subtitle: "Branching (x, y, depth) 3D call tree & active return paths",
    badge: "3D",
    group: "3d_spatial",
    category: "spatial_3d",
    categoryLabel: "Precision 3D Spatial",
    technique: "3D Branching Call DAG + Depth Tiers + Etched Return Tags",
    bestFor: "Recursive DFS, backtracking, trees & nested frame lifetimes",
  },

  // Physics, Video & Drills (5)
  {
    id: "verlet_spring_graph",
    code: "08",
    shortLabel: "Force Pointer Graph",
    title: "Force Pointer Graph",
    subtitle: "Draggable stack & heap cards with curved spring links",
    badge: "2D",
    group: "gpu_physics",
    category: "physics_drills",
    categoryLabel: "Physics, Video & Drills",
    technique: "HiDPI Verlet Physics + Adaptive Frame Cards + Directional Links",
    bestFor: "Dragging references & inspecting heap-to-heap links",
  },
  {
    id: "protocol_network",
    code: "09",
    shortLabel: "Execution Bus",
    title: "Execution Bus",
    subtitle: "Packet routing topology across Code, ALU, Array & Dict",
    badge: "2D",
    group: "gpu_physics",
    category: "physics_drills",
    categoryLabel: "Physics, Video & Drills",
    technique: "Nocturnal Wireframe Bus + Payload Inspector + Op Log",
    bestFor: "Tracing ALU hops, register state & memory bus operations",
  },
  {
    id: "instanced_swarm",
    code: "10",
    shortLabel: "3D Big-O Swarm",
    title: "3D Big-O Swarm",
    subtitle: "Single-draw instanced 3D O(N) vs O(N^2) cluster grid",
    badge: "GPU",
    group: "gpu_physics",
    category: "physics_drills",
    categoryLabel: "Physics, Video & Drills",
    technique: "WebGL2 InstancedMesh Matrix Comparison + Matte Shading",
    bestFor: "Seeing linear vs quadratic scaling density in 3D space",
  },
  {
    id: "video_reel",
    code: "11",
    shortLabel: "2D Concept Reel",
    title: "2D Concept Reel",
    subtitle: "Chaptered animation reel with transcript & WebM export",
    badge: "2D",
    group: "gpu_physics",
    category: "physics_drills",
    categoryLabel: "Physics, Video & Drills",
    technique: "PlaybackClock HiDPI Canvas2D + Synced Chapter Transcript",
    bestFor: "Guided walkthrough of problem constraints & invariants",
  },
  {
    id: "complexity_probe",
    code: "12",
    shortLabel: "Empirical Big-O",
    title: "Empirical Big-O",
    subtitle: "Proportional O(N) vs O(N^2) matrix & live runtime probe",
    badge: "LAB",
    group: "gpu_physics",
    category: "physics_drills",
    categoryLabel: "Physics, Video & Drills",
    technique: "Proportional N vs N^2 Lattice + Live Sandbox Curve",
    bestFor: "Proving why optimal time complexity beats brute force",
  },
];

const LEGACY_ENGINE_ALIASES: Record<LegacyVisualEngineId, CanonicalVisualEngineId> = {
  diorama_3d_metal: "spatial_3d_memory",
  isometric_cad: "paper_cad",
  verlet_physics: "verlet_spring_graph",
  complexity_landscape: "complexity_probe",
  memory_wires: "sequence_flow",
  sequence_filmstrip: "protocol_network",
};

/**
 * Resolves any canonical or legacy VisualEngineId string into its canonical 12-lens ID.
 */
export function normalizeVisualEngineId(id: string | null | undefined): CanonicalVisualEngineId {
  if (!id) return "flow_2d_exact";
  if (id in LEGACY_ENGINE_ALIASES) {
    return LEGACY_ENGINE_ALIASES[id as LegacyVisualEngineId];
  }
  const match = VISUAL_ENGINES.find((e) => e.id === id);
  return match ? match.id : "flow_2d_exact";
}

export function findVisualEngine(id: string | null | undefined): VisualEngineDescriptor {
  const canonical = normalizeVisualEngineId(id);
  return VISUAL_ENGINES.find((e) => e.id === canonical) ?? VISUAL_ENGINES[0]!;
}

/**
 * Recommends the most pedagogically aligned Precision 3D Spatial lens for a problem pattern.
 * Always returns a member of the `spatial_3d` category so the [3D Space] button lands in 3D.
 */
export function recommendEngineForPattern(patternTag: string): CanonicalVisualEngineId {
  const lower = patternTag.toLowerCase();
  if (
    lower.includes("tree") ||
    lower.includes("backtrack") ||
    lower.includes("recursion") ||
    lower.includes("dfs") ||
    lower.includes("bfs") ||
    lower.includes("graph") ||
    lower.includes("trie") ||
    lower.includes("dp")
  ) {
    return "recursion_3d_tower";
  }
  if (
    lower.includes("pointer") ||
    lower.includes("window") ||
    lower.includes("binary") ||
    lower.includes("array") ||
    lower.includes("stack") ||
    lower.includes("heap") ||
    lower.includes("sort") ||
    lower.includes("interval")
  ) {
    return "caliper_3d_sculptor";
  }
  return "spatial_3d_memory";
}
