// Lightweight problem catalog metadata loaded cleanly on `/` and `/problems`
// without pulling starter code, oracle wheat solutions, or heavy test payloads into client bundles.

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

export interface CuratedCatalogSummary {
  id: string;
  title: string;
  patternId: CanonicalPatternId;
  patternTag: string;
  difficulty: "easy" | "medium" | "hard";
  mode: "function" | "script";
  entryFunction: string;
  oneLiner: string;
  timeTarget: string;
  spaceTarget: string;
  chaffCount: number;
  hiddenTestCount: number;
  featuredOnLanding?: boolean;
}

export const CURATED_CATALOG_META: CuratedCatalogSummary[] = [
  {
    id: "two-sum-index-lookup",
    title: "Target Pair Index Lookup",
    patternId: "arrays-hashing",
    patternTag: "Arrays & Hashing I",
    difficulty: "easy",
    mode: "function",
    entryFunction: "two_sum",
    oneLiner: "Find two distinct indices summing to target in one complement-map pass.",
    timeTarget: "O(N)",
    spaceTarget: "O(N)",
    chaffCount: 3,
    hiddenTestCount: 2,
    featuredOnLanding: true,
  },
  {
    id: "valid-anagram-counts",
    title: "Exact Letter Inventory Match",
    patternId: "arrays-hashing",
    patternTag: "Arrays & Hashing II",
    difficulty: "easy",
    mode: "function",
    entryFunction: "is_anagram",
    oneLiner: "Compare character frequency dictionaries strictly with early length & zero-guard.",
    timeTarget: "O(N)",
    spaceTarget: "O(K)",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "two-sum-sorted-pointers",
    title: "Sorted Locker Converging Pair",
    patternId: "two-pointers",
    patternTag: "Two Pointers",
    difficulty: "easy",
    mode: "function",
    entryFunction: "two_sum_sorted",
    oneLiner: "Converge left and right calipers inward on sorted ascending values.",
    timeTarget: "O(N)",
    spaceTarget: "O(1)",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "longest-unique-window",
    title: "Longest Unique Run Window",
    patternId: "sliding-window",
    patternTag: "Sliding Window",
    difficulty: "medium",
    mode: "function",
    entryFunction: "longest_unique",
    oneLiner: "Slide an elastic window without ever counting characters before left.",
    timeTarget: "O(N)",
    spaceTarget: "O(K)",
    chaffCount: 2,
    hiddenTestCount: 2,
    featuredOnLanding: true,
  },
  {
    id: "valid-brackets-stack",
    title: "Balanced Brackets Inspector",
    patternId: "stack",
    patternTag: "Stack & LIFO",
    difficulty: "easy",
    mode: "function",
    entryFunction: "is_valid_brackets",
    oneLiner: "Match nested delimiter lifetimes using an explicit LIFO stack.",
    timeTarget: "O(N)",
    spaceTarget: "O(N)",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "binary-search-boundary",
    title: "Exact Target Bisector",
    patternId: "binary-search",
    patternTag: "Binary Search",
    difficulty: "easy",
    mode: "function",
    entryFunction: "search_target",
    oneLiner: "Halve sorted candidates with an airtight lo <= hi termination guard.",
    timeTarget: "O(log N)",
    spaceTarget: "O(1)",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "reverse-linked-chain",
    title: "Rewire Linked Node Chain",
    patternId: "linked-list",
    patternTag: "Linked List Pointers",
    difficulty: "easy",
    mode: "function",
    entryFunction: "reverse_list",
    oneLiner: "Save the lookahead ref before reversing each heap node's next link.",
    timeTarget: "O(N)",
    spaceTarget: "O(1) aux",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "tree-max-depth-dfs",
    title: "Binary Tree Max Depth",
    patternId: "trees",
    patternTag: "Trees DFS",
    difficulty: "easy",
    mode: "function",
    entryFunction: "max_tree_depth",
    oneLiner: "Aggregate left and right subtree depths across recursive stack frames.",
    timeTarget: "O(N)",
    spaceTarget: "O(H)",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "trie-prefix-match",
    title: "Prefix Directory Router",
    patternId: "tries",
    patternTag: "Tries / Prefix DAG",
    difficulty: "medium",
    mode: "function",
    entryFunction: "count_prefix_matches",
    oneLiner: "Share character prefixes inside nested dict chains without rescanning words.",
    timeTarget: "O(sum len)",
    spaceTarget: "O(sum len)",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "kth-largest-heap",
    title: "Top-K Telemetry Gauge",
    patternId: "heap",
    patternTag: "Heap / Priority Queue",
    difficulty: "medium",
    mode: "function",
    entryFunction: "kth_largest",
    oneLiner: "Maintain a bounded size-k min-heap floor rather than full O(N log N) sort.",
    timeTarget: "O(N log K)",
    spaceTarget: "O(K)",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "subset-combinations-dfs",
    title: "Power-Set State Explorer",
    patternId: "backtracking",
    patternTag: "Backtracking",
    difficulty: "medium",
    mode: "function",
    entryFunction: "all_subsets",
    oneLiner: "Snapshot active paths after include/skip branches and pop cleanly.",
    timeTarget: "O(N * 2^N)",
    spaceTarget: "O(N) stack",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "island-cluster-count",
    title: "Connected Land Clusters",
    patternId: "graphs",
    patternTag: "Grid BFS / DFS",
    difficulty: "medium",
    mode: "function",
    entryFunction: "count_islands",
    oneLiner: "Flood-fill adjacent land cells orthogonally with out-of-bounds guards.",
    timeTarget: "O(R*C)",
    spaceTarget: "O(R*C)",
    chaffCount: 2,
    hiddenTestCount: 2,
    featuredOnLanding: true,
  },
  {
    id: "house-robber-dp",
    title: "Non-Adjacent Ledger Sum",
    patternId: "1d-dp",
    patternTag: "1-D Dynamic Programming",
    difficulty: "medium",
    mode: "function",
    entryFunction: "max_non_adjacent",
    oneLiner: "Choose skip vs take-plus-prev2 recurrence instead of greedy alternation.",
    timeTarget: "O(N)",
    spaceTarget: "O(1)",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "unique-grid-paths-dp",
    title: "Lattice Route Counter",
    patternId: "2d-dp-intervals",
    patternTag: "2-D Grid DP",
    difficulty: "medium",
    mode: "function",
    entryFunction: "count_grid_paths",
    oneLiner: "Accumulate top + left transitions across an R x C table.",
    timeTarget: "O(R*C)",
    spaceTarget: "O(C)",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "merge-overlapping-intervals",
    title: "Coalesce Time Windows",
    patternId: "2d-dp-intervals",
    patternTag: "Intervals & Greedy",
    difficulty: "medium",
    mode: "function",
    entryFunction: "merge_intervals",
    oneLiner: "Sort by start timestamp and preserve max end across enclosed spans.",
    timeTarget: "O(N log N)",
    spaceTarget: "O(N)",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "single-unique-xor",
    title: "Odd Parity Beacon (XOR)",
    patternId: "2d-dp-intervals",
    patternTag: "Bit Manipulation",
    difficulty: "easy",
    mode: "function",
    entryFunction: "single_number",
    oneLiner: "Cancel duplicate integers cleanly with O(1) bitwise XOR parity.",
    timeTarget: "O(N)",
    spaceTarget: "O(1)",
    chaffCount: 2,
    hiddenTestCount: 2,
  },
  {
    id: "input-replay-concept-demo",
    title: "Interactive Input & Replay Lab",
    patternId: "foundations",
    patternTag: "Foundations (Input / Loop)",
    difficulty: "easy",
    mode: "script",
    entryFunction: "",
    oneLiner: "Trace live stdin consumption, integer coercion, and branched conditionals.",
    timeTarget: "O(1)",
    spaceTarget: "O(1)",
    chaffCount: 0,
    hiddenTestCount: 0,
  },
];
