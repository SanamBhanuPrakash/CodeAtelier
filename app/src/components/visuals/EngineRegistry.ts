// Canonical registry of all 10 completely distinct programmatic animation engines.
// Enforces clean separation: 2D Precision, 3D Spatial (MengTo PBR / Iso CAD), Physics & GPU.

export type VisualEngineId =
  | "diorama_3d_metal"      // 01. 3D Conductive Memory Diorama (MengTo PMREM + Chamfer Slabs)
  | "caliper_3d_sculptor"   // 02. 3D Pointer Calipers & Hash Vault Drum (Orbit + Click Inspect)
  | "isometric_cad"         // 03. 30deg Isometric Architectural CAD Pipeline (Ink + 3-Tone + Flow)
  | "recursion_3d_tower"    // 04. 3D Recursion & Loop Epoch Extrusion Tower
  | "flow_2d_exact"         // 05. 2D Exact Sequence Arrays + FLIP Morph Expressions
  | "verlet_physics"        // 06. Verlet Spring-Damper Pointer & Heap Graph Canvas
  | "complexity_landscape"  // 07. True O(N) vs O(N^2) Lattice + GPU Field Curves
  | "instanced_swarm"       // 08. WebGL2 InstancedMesh Particle Flux (1,200 Tokens / 1 Draw)
  | "memory_wires"          // 09. Stack Frame + Heap Reference Wire Stage
  | "sequence_filmstrip";   // 10. Virtualized Sequence Blueprint & Stepper Minimap

export interface VisualEngineDescriptor {
  id: VisualEngineId;
  code: string;
  shortLabel: string;
  title: string;
  group: "2d_exact" | "3d_spatial" | "gpu_physics";
  technique: string;
  bestFor: string;
}

export const VISUAL_ENGINES: VisualEngineDescriptor[] = [
  {
    id: "flow_2d_exact",
    code: "05",
    shortLabel: "2D Flow",
    title: "2D Sequence, Buckets & FLIP Expressions",
    group: "2d_exact",
    technique: "DOM FLIP + Tabular Cells + Morph Pills",
    bestFor: "Zero-distraction pointer & hash inspection",
  },
  {
    id: "diorama_3d_metal",
    code: "01",
    shortLabel: "3D Conductor",
    title: "3D Conductive Memory Vaults & Call Stack",
    group: "3d_spatial",
    technique: "Three.js PMREM Window Cards + F0 Chamfer Metal",
    bestFor: "Viewing Stack-to-Heap references in real depth",
  },
  {
    id: "caliper_3d_sculptor",
    code: "02",
    shortLabel: "3D Calipers",
    title: "3D Pointer Calipers & Complement Hash Drum",
    group: "3d_spatial",
    technique: "Three.js Bounded Hover-Lean + Machined Slabs",
    bestFor: "Two Pointers, Sliding Window & Array scans",
  },
  {
    id: "isometric_cad",
    code: "03",
    shortLabel: "Iso CAD",
    title: "Isometric 30deg Blueprint CAD Pipeline",
    group: "3d_spatial",
    technique: "30deg Vector Projection + 3-Tone Ink Shading",
    bestFor: "Readable how-Python-executes machine diagram",
  },
  {
    id: "recursion_3d_tower",
    code: "04",
    shortLabel: "3D Extrusion",
    title: "3D Recursion & Epoch Extrusion Tower",
    group: "3d_spatial",
    technique: "Layered ExtrudeGeometry Stack & Return Beams",
    bestFor: "Trees DFS, Backtracking & nested frame lifetimes",
  },
  {
    id: "verlet_physics",
    code: "06",
    shortLabel: "Verlet Force",
    title: "Interactive Verlet Pointer & Heap Graph",
    group: "gpu_physics",
    technique: "HiDPI Canvas2D Verlet Integrator + Springs",
    bestFor: "Linked Lists, Tries & interactive pointer graphs",
  },
  {
    id: "complexity_landscape",
    code: "07",
    shortLabel: "O(N) Growth",
    title: "True O(N) vs O(N^2) Scaling & Growth Matrix",
    group: "gpu_physics",
    technique: "True N vs N^2 Lattice Heatmap + Live Probe",
    bestFor: "Seeing quadratic vs linear cost explode with N",
  },
  {
    id: "instanced_swarm",
    code: "08",
    shortLabel: "GPU Swarm",
    title: "Instanced Mesh Data-Flux Swarm",
    group: "gpu_physics",
    technique: "Three.js Single-Draw InstancedMesh + Compute Force",
    bestFor: "High-throughput operations, hashes & BFS ripples",
  },
  {
    id: "memory_wires",
    code: "09",
    shortLabel: "Memory Flow",
    title: "Stack Frames & Heap Reference Wires",
    group: "2d_exact",
    technique: "SVG Cubic Wires + Delta Allocation Telemetry",
    bestFor: "Detecting list aliasing & exact heap allocations",
  },
  {
    id: "sequence_filmstrip",
    code: "10",
    shortLabel: "Sequence",
    title: "Virtualized Execution Sequence & Minimap",
    group: "2d_exact",
    technique: "Multi-Lane Time Filmstrip (Code / ALU / Mem / Out)",
    bestFor: "Backtracking over hundreds of executed lines",
  },
];

export function recommendEngineForPattern(patternTag: string): VisualEngineId {
  const lower = patternTag.toLowerCase();
  if (lower.includes("tree") || lower.includes("backtrack") || lower.includes("recursion")) {
    return "recursion_3d_tower";
  }
  if (lower.includes("linked") || lower.includes("trie")) {
    return "verlet_physics";
  }
  if (lower.includes("pointer") || lower.includes("window") || lower.includes("binary")) {
    return "caliper_3d_sculptor";
  }
  if (lower.includes("graph") || lower.includes("bfs") || lower.includes("dfs")) {
    return "instanced_swarm";
  }
  if (lower.includes("interactive")) {
    return "isometric_cad";
  }
  return "diorama_3d_metal";
}
