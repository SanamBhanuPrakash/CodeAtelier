// Canonical registry of all 10 completely distinct programmatic animation engines.
// Enforces clean separation: 2D Precision, 3D Spatial (MengTo PBR / Iso CAD), Physics & GPU.

export type VisualEngineId =
  | "diorama_3d_metal"      // 01. 3D Conductive Memory Diorama (MengTo PMREM + Chamfer Slabs)
  | "caliper_3d_sculptor"   // 02. 3D Pointer Calipers & Hash Vault Drum (Orbit + Click Inspect)
  | "isometric_cad"         // 03. Paper-CAD Isometric Architectural Explainer (designed-to-scale)
  | "recursion_3d_tower"    // 04. 3D Recursion & Loop Epoch Extrusion Tower
  | "flow_2d_exact"         // 05. 2D Exact Sequence Arrays + Pointer Calipers + Hash Buckets
  | "verlet_physics"        // 06. Verlet Spring-Damper Pointer & Heap Graph Canvas
  | "complexity_landscape"  // 07. True O(N) vs O(N^2) Lattice + GPU Field Curves
  | "instanced_swarm"       // 08. Semantic DSA Particle Force Field + GPU Swarm
  | "memory_wires"          // 09. Stack Frame + Heap Reference Wire Stage
  | "sequence_filmstrip";   // 10. Nocturnal Packet Network & Sequence Stage (protocol-explorer)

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
    title: "2D Sequence Calipers, Buckets & Expressions",
    group: "2d_exact",
    technique: "Sequence Index Track + Pointer Calipers + Buckets",
    bestFor: "Zero-distraction pointer & hash bucket inspection",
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
    shortLabel: "Paper CAD",
    title: "Paper-CAD Isometric Blueprint & Learning Rail",
    group: "3d_spatial",
    technique: "2:1 Pastel Vector Solids + Step Rail + Key Idea",
    bestFor: "Architectural intuition, traps & complexity intuition",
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
    shortLabel: "Particle Flow",
    title: "DSA Semantic Particle Field & GPU Swarm",
    group: "gpu_physics",
    technique: "Force-Field Token Attractor + Instanced 3D Toggle",
    bestFor: "Interactive hash buckets, windows, calipers & ripples",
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
    shortLabel: "Packet Net",
    title: "Nocturnal Packet Network & Execution Sequence",
    group: "2d_exact",
    technique: "Isometric Telemetry Topology + Op Flow Table",
    bestFor: "Tracing ALU/Heap data hops & stepping long loops",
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
