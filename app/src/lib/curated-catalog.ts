// Lightweight problem catalog metadata auto-compiled by scripts/build-content.mjs
// cleanly eliminating manual catalog drift while avoiding heavy test/seed bundles on `/` and `/problems`.

import {
  GENERATED_CATALOG_META,
  type CatalogProblemMeta,
} from "./generated/catalog-meta.generated";

export type CanonicalPatternId =
  | "foundations"
  | "arrays-hashing"
  | "two-pointers"
  | "sliding-window"
  | "stack"
  | "binary-search"
  | "linked-list"
  | "trees"
  | "tries"
  | "heap"
  | "backtracking"
  | "graphs"
  | "1d-dp"
  | "2d-dp-intervals";

export interface CanonicalPatternTrack {
  id: CanonicalPatternId;
  label: string;
  coreMechanism: string;
  visualSignature: string;
  targetComplexity: string;
}

export const CANONICAL_PATTERN_TRACKS: CanonicalPatternTrack[] = [
  {
    id: "foundations",
    label: "Foundations & I/O",
    coreMechanism: "Interactive stdin queues, script variable scoping, and control flow traces",
    visualSignature: "FIFO Stdin Pipe + Line-by-Line Memory Flow",
    targetComplexity: "O(1) per op",
  },
  {
    id: "arrays-hashing",
    label: "Arrays & Hashing",
    coreMechanism: "Trade O(N) hash-table space for O(1) complement lookup",
    visualSignature: "Lockers + Complement Hash Drum (3D & Isometric)",
    targetComplexity: "O(N) time / O(N) space",
  },
  {
    id: "two-pointers",
    label: "Two Pointers",
    coreMechanism: "Monotonic inward converging left/right bounds without nested loops",
    visualSignature: "Conductor Caliper Brackets Closing Monotonically",
    targetComplexity: "O(N) time / O(1) space",
  },
  {
    id: "sliding-window",
    label: "Sliding Window",
    coreMechanism: "Expand right boundary, contract left boundary whenever invariant breaks",
    visualSignature: "Elastic Span Bracket + Character Vault",
    targetComplexity: "O(N) time / O(K) space",
  },
  {
    id: "stack",
    label: "Stack & LIFO",
    coreMechanism: "Defer unmatched states on a LIFO stack until closing token arrives",
    visualSignature: "Extruded Frame Stack + Bracket Matcher",
    targetComplexity: "O(N) time / O(N) space",
  },
  {
    id: "binary-search",
    label: "Binary Search",
    coreMechanism: "Halve sorted search space every pivot step using lo <= hi invariants",
    visualSignature: "Logarithmic Pivot Bisector + Shrinking Bounds",
    targetComplexity: "O(log N) time / O(1) space",
  },
  {
    id: "linked-list",
    label: "Linked List",
    coreMechanism: "In-place pointer rewiring (prev -> cur -> nxt) using saved lookahead ref",
    visualSignature: "Heap Object Pointer Wire Re-routing",
    targetComplexity: "O(N) time / O(1) space",
  },
  {
    id: "trees",
    label: "Trees (DFS / BFS)",
    coreMechanism: "Recursive depth-first traversal returning aggregated subtree heights",
    visualSignature: "3D Recursion Extrusion Tower + Stack Snapshots",
    targetComplexity: "O(N) time / O(H) stack",
  },
  {
    id: "tries",
    label: "Tries (Prefix Tree)",
    coreMechanism: "Character-by-character prefix DAG sharing common word stems",
    visualSignature: "Branching Isometric Character Trie",
    targetComplexity: "O(L) lookup / O(total chars)",
  },
  {
    id: "heap",
    label: "Heap / Priority Queue",
    coreMechanism: "Maintain size-k extremum invariant in O(log k) per insert",
    visualSignature: "Partial-Order Priority Filter Gate",
    targetComplexity: "O(N log k) time / O(k) space",
  },
  {
    id: "backtracking",
    label: "Backtracking",
    coreMechanism: "Choose-Explore-Undo state path exploration with explicit pop cleanup",
    visualSignature: "Branch-and-Pop Stack Path Extrusion",
    targetComplexity: "O(2^N) search space",
  },
  {
    id: "graphs",
    label: "Graphs (BFS / DFS)",
    coreMechanism: "Explore connected components while marking visited cells to prevent loops",
    visualSignature: "Grid Ripple Wavefront + Queue Frontier",
    targetComplexity: "O(R*C) time / O(R*C) visited",
  },
  {
    id: "1d-dp",
    label: "1-D Dynamic Programming",
    coreMechanism: "Optimal substructure recurrence collapsing overlapping subproblems",
    visualSignature: "Rolling Window Cache & Transition Dag",
    targetComplexity: "O(N) time / O(1) rolling",
  },
  {
    id: "2d-dp-intervals",
    label: "2-D DP, Intervals & Bitwise",
    coreMechanism: "Matrix path recurrences, sorted interval coalesce, and O(1) XOR registers",
    visualSignature: "2D Lattice Accumulation / Sorted Interval Merge",
    targetComplexity: "O(R*C) / O(N log N) / O(N)",
  },
];

export type CuratedCatalogSummary = CatalogProblemMeta;
export type { CatalogProblemMeta };

export const CURATED_CATALOG_META: CuratedCatalogSummary[] = GENERATED_CATALOG_META;
