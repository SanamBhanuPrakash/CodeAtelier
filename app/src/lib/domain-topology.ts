import type { TaggedPyValue, WorkbenchProblem } from "./schemas";
import type { StepVisualSceneModel } from "./trace-narration";

export type DomainTopologyKind =
  | "elevation_bars"
  | "binary_tree"
  | "trie_dag"
  | "linked_list"
  | "matrix_2d_dp"
  | "graph_topology"
  | "heap_pyramid"
  | "intervals_timeline"
  | "bitwise_register"
  | "stack_queue_pipe"
  | "backtracking_tree"
  | "dp_1d_lattice"
  | "sequence_pointers";

export const DOMAIN_TOPOLOGY_LABELS: Record<DomainTopologyKind, string> = {
  elevation_bars: "Elevation & Barrier Profile",
  binary_tree: "Tidy Binary Tree Hierarchy",
  trie_dag: "Shared Prefix Trie DAG",
  linked_list: "Pointer-Rewired Linked Chain",
  matrix_2d_dp: "2D Recurrence & Grid Matrix",
  graph_topology: "Graph & BFS/Kahn Wavefront",
  heap_pyramid: "Binary Heap Priority Pyramid",
  intervals_timeline: "Overlapping Interval Tracks",
  bitwise_register: "Bitwise Parity Register",
  stack_queue_pipe: "LIFO Delimiter Stack Pipe",
  backtracking_tree: "Decision Tree & Pruning Board",
  dp_1d_lattice: "1D DP Transition Lattice",
  sequence_pointers: "Indexed Sequence & Calipers",
};

const CATALOG_TOPOLOGY_MAP: Readonly<Record<string, DomainTopologyKind>> = {
  // elevation_bars (4)
  "trapping-rain-water-hard": "elevation_bars",
  "container-most-water": "elevation_bars",
  "largest-histogram-rect-hard": "elevation_bars",
  "daily-temperatures-stack": "elevation_bars",
  // binary_tree (3)
  "tree-max-depth-dfs": "binary_tree",
  "invert-binary-tree": "binary_tree",
  "binary-tree-level-order": "binary_tree",
  // trie_dag (2)
  "trie-prefix-match": "trie_dag",
  "trie-autocomplete-prefix": "trie_dag",
  // linked_list (2)
  "reverse-linked-chain": "linked_list",
  "merge-sorted-chains": "linked_list",
  // matrix_2d_dp (3)
  "unique-grid-paths-dp": "matrix_2d_dp",
  "edit-distance-dp-hard": "matrix_2d_dp",
  "island-cluster-count": "matrix_2d_dp",
  // graph_topology (2)
  "word-ladder-bfs-hard": "graph_topology",
  "course-schedule-cycle": "graph_topology",
  // heap_pyramid (3)
  "kth-largest-heap": "heap_pyramid",
  "merge-k-sorted-streams-hard": "heap_pyramid",
  "top-k-frequent-elements": "heap_pyramid",
  // intervals_timeline (2)
  "merge-overlapping-intervals": "intervals_timeline",
  "insert-merge-interval": "intervals_timeline",
  // bitwise_register (2)
  "single-unique-xor": "bitwise_register",
  "missing-number-xor": "bitwise_register",
  // stack_queue_pipe (1)
  "valid-brackets-stack": "stack_queue_pipe",
  // backtracking_tree (3)
  "subset-combinations-dfs": "backtracking_tree",
  "n-queens-count-hard": "backtracking_tree",
  "combination-sum-backtrack": "backtracking_tree",
  // dp_1d_lattice (3)
  "house-robber-dp": "dp_1d_lattice",
  "coin-change-min-dp": "dp_1d_lattice",
  "word-break-prefixes": "dp_1d_lattice",
  // sequence_pointers (14)
  "two-sum-index-lookup": "sequence_pointers",
  "valid-anagram-counts": "sequence_pointers",
  "longest-unique-window": "sequence_pointers",
  "input-replay-concept-demo": "sequence_pointers",
  "two-sum-sorted-pointers": "sequence_pointers",
  "binary-search-boundary": "sequence_pointers",
  "contains-duplicate-check": "sequence_pointers",
  "group-anagrams-buckets": "sequence_pointers",
  "best-time-stock-window": "sequence_pointers",
  "min-window-substring-hard": "sequence_pointers",
  "koko-eating-bananas": "sequence_pointers",
  "median-two-sorted-hard": "sequence_pointers",
  "valid-palindrome-clean": "sequence_pointers",
  "sum-range-loop-basics": "sequence_pointers",
  // Wave 6 Pillar II/III expansion (45..52)
  "subarray-sum-equals-k": "sequence_pointers",
  "sliding-window-maximum": "stack_queue_pipe",
  "find-duplicate-floyd": "linked_list",
  "counting-bits-dp": "bitwise_register",
  "longest-common-subsequence": "matrix_2d_dp",
  "longest-increasing-subseq": "dp_1d_lattice",
  "knapsack-zero-one": "matrix_2d_dp",
  "union-find-components": "graph_topology",
};

export function classifyDomainTopology(
  problem: Pick<WorkbenchProblem, "id" | "patternId" | "patternTag">
): DomainTopologyKind {
  const exact = CATALOG_TOPOLOGY_MAP[problem.id];
  if (exact) return exact;

  const tag = (problem.patternTag ?? "").toLowerCase();
  const idLower = (problem.id ?? "").toLowerCase();
  const combined = `${tag} ${idLower}`;

  if (/\b(xor|bit|parity|bitmask)\b/.test(combined)) return "bitwise_register";
  if (/\b(interval|calendar|merge-window|timeline)\b/.test(combined)) return "intervals_timeline";
  if (/\b(rain|water|histogram|elevation|temperature)\b/.test(combined)) return "elevation_bars";
  if (/\b(trie|prefix\s+dag|autocomplete)\b/.test(combined)) return "trie_dag";
  if (/\b(tree|bst|binary-tree)\b/.test(combined)) return "binary_tree";
  if (/\b(linked|chain|list-node)\b/.test(combined)) return "linked_list";
  if (/\b(heap|priority|top-k|kth-largest)\b/.test(combined)) return "heap_pyramid";
  if (/\b(2d\s*dp|2-d|edit-distance|island|grid\s+dp|matrix)\b/.test(combined)) return "matrix_2d_dp";
  if (/\b(graph|ladder|course|kahn|topolog|shortest-path)\b/.test(combined)) return "graph_topology";
  if (/\b(backtrack|n-queens|subset|combination-sum|permut)\b/.test(combined)) return "backtracking_tree";
  if (/\b(1d\s*dp|1-d|robber|coin-change|word-break|dynamic)\b/.test(combined)) return "dp_1d_lattice";
  if (/\b(stack|bracket|lifo|paren|queue)\b/.test(combined)) return "stack_queue_pipe";

  switch (problem.patternId) {
    case "trees":
      return "binary_tree";
    case "tries":
      return "trie_dag";
    case "linked-list":
      return "linked_list";
    case "heap":
      return "heap_pyramid";
    case "graphs":
      return "graph_topology";
    case "backtracking":
      return "backtracking_tree";
    case "1d-dp":
      return "dp_1d_lattice";
    case "2d-dp-intervals":
      return "matrix_2d_dp";
    case "stack":
      return "stack_queue_pipe";
    default:
      return "sequence_pointers";
  }
}

// ---------------------------------------------------------------------------
// TaggedPyValue helpers
// ---------------------------------------------------------------------------

export function unwrapTaggedPlain(val: TaggedPyValue | undefined): unknown {
  if (val === undefined || val === null) return val;
  if (typeof val === "number" || typeof val === "string" || typeof val === "boolean") {
    return val;
  }
  if (typeof val === "object" && "__pyType" in val) {
    switch (val.__pyType) {
      case "list":
      case "tuple":
      case "set":
        return val.items.map((item) => unwrapTaggedPlain(item));
      case "dict":
        return Object.fromEntries(
          val.entries.map(([k, v]) => [String(unwrapTaggedPlain(k) ?? ""), unwrapTaggedPlain(v)])
        );
      case "bigint":
        return Number(val.value);
      case "neg_zero":
        return 0;
      case "nan":
      case "inf":
      case "neg_inf":
        return null;
      case "bytes":
        return val.preview;
      case "ref":
        return null;
    }
  }
  return null;
}

function getExampleInputs(problem: Pick<WorkbenchProblem, "examples">): unknown[] {
  const first = problem.examples?.[0];
  if (!first || !Array.isArray(first.input)) return [];
  return first.input.map((x) => unwrapTaggedPlain(x));
}

function toFiniteNumbers(raw: unknown, fallback: number[] = [], limit = 64): number[] {
  if (!Array.isArray(raw)) return fallback;
  const out: number[] = [];
  for (const item of raw) {
    if (out.length >= limit) break;
    const n = typeof item === "number" ? item : Number(item);
    if (Number.isFinite(n)) out.push(n);
  }
  return out.length > 0 ? out : fallback;
}

function toStringList(raw: unknown, fallback: string[] = [], limit = 16): string[] {
  if (!Array.isArray(raw)) return fallback;
  const out: string[] = [];
  for (const item of raw) {
    if (out.length >= limit) break;
    if (typeof item === "string" && item.length > 0) out.push(item.slice(0, 24));
  }
  return out.length > 0 ? out : fallback;
}

function parseCellLabelNumber(label: string): number | null {
  const cleaned = label.replace(/^["']|["']$/g, "").trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function findScalarInt(sceneModel: StepVisualSceneModel | null, names: string[]): number | null {
  if (!sceneModel) return null;
  for (const name of names) {
    const sc = sceneModel.scalars.find((s) => s.name === name);
    if (sc && sc.numericVal !== null && Number.isInteger(sc.numericVal)) {
      return sc.numericVal;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// 1. Tidy Binary Tree Layout (Reingold-Tilford contour separation)
// ---------------------------------------------------------------------------

export interface TidyTreeNode {
  id: string;
  index: number;
  label: string;
  x: number;
  y: number;
  depth: number;
  parentIndex: number | null;
}

export interface TidyTreeEdge {
  from: number;
  to: number;
}

export interface TidyTreeLayout {
  nodes: TidyTreeNode[];
  edges: TidyTreeEdge[];
  width: number;
  height: number;
}

interface InternalTreeNode {
  index: number;
  label: string;
  depth: number;
  parentIndex: number | null;
  left: InternalTreeNode | null;
  right: InternalTreeNode | null;
  relX: number;
  finalX: number;
}

function computeSubtreeContour(
  node: InternalTreeNode,
  depth: number,
  offset: number,
  minMap: Map<number, number>,
  maxMap: Map<number, number>
): void {
  const x = node.relX + offset;
  const prevMin = minMap.get(depth);
  const prevMax = maxMap.get(depth);
  if (prevMin === undefined || x < prevMin) minMap.set(depth, x);
  if (prevMax === undefined || x > prevMax) maxMap.set(depth, x);
  if (node.left) computeSubtreeContour(node.left, depth + 1, offset + node.left.relX, minMap, maxMap);
  if (node.right) computeSubtreeContour(node.right, depth + 1, offset + node.right.relX, minMap, maxMap);
}

function assignTidyPositions(node: InternalTreeNode): void {
  if (node.left) assignTidyPositions(node.left);
  if (node.right) assignTidyPositions(node.right);

  if (!node.left && !node.right) {
    node.relX = 0;
    return;
  }
  if (node.left && !node.right) {
    node.left.relX = -0.6;
    node.relX = 0;
    return;
  }
  if (!node.left && node.right) {
    node.right.relX = 0.6;
    node.relX = 0;
    return;
  }

  const left = node.left!;
  const right = node.right!;
  left.relX = -0.6;
  right.relX = 0.6;

  const leftMax = new Map<number, number>();
  const leftMin = new Map<number, number>();
  const rightMin = new Map<number, number>();
  const rightMax = new Map<number, number>();

  computeSubtreeContour(left, node.depth + 1, left.relX, leftMin, leftMax);
  computeSubtreeContour(right, node.depth + 1, right.relX, rightMin, rightMax);

  const minGap = 1.15;
  let shift = 0;
  for (const [d, lRight] of leftMax.entries()) {
    const rLeft = rightMin.get(d);
    if (rLeft !== undefined) {
      const needed = lRight + minGap - rLeft;
      if (needed > shift) shift = needed;
    }
  }
  if (shift > 0) {
    left.relX -= shift / 2;
    right.relX += shift / 2;
  }
  node.relX = 0;
}

function flattenTidyTree(
  node: InternalTreeNode,
  parentFinalX: number,
  outNodes: InternalTreeNode[],
  outEdges: TidyTreeEdge[]
): void {
  node.finalX = parentFinalX + node.relX;
  outNodes.push(node);
  if (node.left) {
    outEdges.push({ from: node.index, to: node.left.index });
    flattenTidyTree(node.left, node.finalX, outNodes, outEdges);
  }
  if (node.right) {
    outEdges.push({ from: node.index, to: node.right.index });
    flattenTidyTree(node.right, node.finalX, outNodes, outEdges);
  }
}

export function layoutTidyTree(values: Array<number | string | null>): TidyTreeLayout {
  const width = 640;
  if (!Array.isArray(values) || values.length === 0) {
    return { nodes: [], edges: [], width, height: 180 };
  }

  const capped = values.slice(0, 63);
  const created = new Map<number, InternalTreeNode>();

  for (let i = 0; i < capped.length; i += 1) {
    const v = capped[i];
    if (v === null || v === undefined) continue;
    const parentIndex = i === 0 ? null : Math.floor((i - 1) / 2);
    if (parentIndex !== null && !created.has(parentIndex)) continue;
    const parent = parentIndex === null ? null : created.get(parentIndex) ?? null;
    const depth = parent ? parent.depth + 1 : 0;
    const internal: InternalTreeNode = {
      index: i,
      label: String(v).slice(0, 8),
      depth,
      parentIndex,
      left: null,
      right: null,
      relX: 0,
      finalX: 0,
    };
    created.set(i, internal);
    if (parent) {
      if (i === parent.index * 2 + 1) parent.left = internal;
      else parent.right = internal;
    }
  }

  const root = created.get(0);
  if (!root) {
    return { nodes: [], edges: [], width, height: 180 };
  }

  assignTidyPositions(root);
  const flat: InternalTreeNode[] = [];
  const edges: TidyTreeEdge[] = [];
  flattenTidyTree(root, 0, flat, edges);

  let minX = Infinity;
  let maxX = -Infinity;
  let maxDepth = 0;
  for (const n of flat) {
    if (n.finalX < minX) minX = n.finalX;
    if (n.finalX > maxX) maxX = n.finalX;
    if (n.depth > maxDepth) maxDepth = n.depth;
  }

  const spanX = Math.max(maxX - minX, 0.001);
  const padX = 56;
  const usableW = width - padX * 2;
  const tierGap = 62;
  const padTop = 44;
  const height = Math.max(210, padTop + maxDepth * tierGap + 48);

  const nodes: TidyTreeNode[] = flat.map((n) => ({
    id: `tree-node-${n.index}`,
    index: n.index,
    label: n.label,
    x:
      flat.length === 1 || maxX === minX
        ? width / 2
        : Math.round((padX + ((n.finalX - minX) / spanX) * usableW) * 10) / 10,
    y: padTop + n.depth * tierGap,
    depth: n.depth,
    parentIndex: n.parentIndex,
  }));

  return { nodes, edges, width, height };
}

export function extractTreeValues(
  problem: Pick<WorkbenchProblem, "examples">,
  sceneModel: StepVisualSceneModel | null
): Array<number | string | null> {
  if (sceneModel) {
    const seq = sceneModel.sequences.find((s) => s.kind === "list" && s.cells.length > 0);
    if (seq) {
      return seq.cells.slice(0, 31).map((c) => {
        if (c.label === "None" || c.label === "null") return null;
        return c.label;
      });
    }
  }
  const args = getExampleInputs(problem);
  if (Array.isArray(args[0])) {
    return (args[0] as unknown[]).slice(0, 31).map((x) => {
      if (x === null || x === undefined) return null;
      return typeof x === "number" || typeof x === "string" ? x : String(x);
    });
  }
  return [3, 9, 20, null, null, 15, 7];
}

// ---------------------------------------------------------------------------
// 2. Elevation Bars & Trapped Rain Water Overlay
// ---------------------------------------------------------------------------

export interface WaterOverlay {
  leftMax: number[];
  rightMax: number[];
  water: number[];
  totalWater: number;
}

export function computeWaterOverlay(heights: number[]): WaterOverlay {
  if (!Array.isArray(heights) || heights.length === 0) {
    return { leftMax: [], rightMax: [], water: [], totalWater: 0 };
  }
  const safe = heights.slice(0, 512).map((h) => (Number.isFinite(h) && h > 0 ? h : 0));
  const n = safe.length;
  const leftMax = new Array<number>(n).fill(0);
  const rightMax = new Array<number>(n).fill(0);
  const water = new Array<number>(n).fill(0);

  let runLeft = 0;
  for (let i = 0; i < n; i += 1) {
    const h = safe[i] ?? 0;
    if (h > runLeft) runLeft = h;
    leftMax[i] = runLeft;
  }

  let runRight = 0;
  for (let i = n - 1; i >= 0; i -= 1) {
    const h = safe[i] ?? 0;
    if (h > runRight) runRight = h;
    rightMax[i] = runRight;
  }

  let totalWater = 0;
  for (let i = 0; i < n; i += 1) {
    const bound = Math.min(leftMax[i] ?? 0, rightMax[i] ?? 0);
    const vol = Math.max(0, bound - (safe[i] ?? 0));
    water[i] = vol;
    totalWater += vol;
  }

  return { leftMax, rightMax, water, totalWater };
}

export interface ElevationDataModel {
  values: number[];
  mode: "water" | "container" | "histogram" | "temperatures";
  waterOverlay: WaterOverlay | null;
  highlightLeft: number | null;
  highlightRight: number | null;
  containerArea: number | null;
  histogramSpan: { left: number; right: number; height: number; area: number } | null;
  nextWarmer: Array<number | null>;
}

export function extractElevationData(
  problem: Pick<WorkbenchProblem, "id" | "examples">,
  sceneModel: StepVisualSceneModel | null
): ElevationDataModel {
  let values: number[] = [];
  if (sceneModel) {
    const seq = sceneModel.sequences.find((s) => s.kind === "list" && s.cells.length > 0);
    if (seq) {
      const parsed = seq.cells.map((c) => parseCellLabelNumber(c.label));
      if (parsed.every((p) => p !== null)) {
        values = (parsed as number[]).slice(0, 32);
      }
    }
  }
  if (values.length === 0) {
    const args = getExampleInputs(problem);
    values = toFiniteNumbers(args[0], [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1], 32);
  }

  const leftPtr = findScalarInt(sceneModel, ["left", "l", "lo", "start"]);
  const rightPtr = findScalarInt(sceneModel, ["right", "r", "hi", "end"]);

  if (problem.id === "trapping-rain-water-hard") {
    return {
      values,
      mode: "water",
      waterOverlay: computeWaterOverlay(values),
      highlightLeft: leftPtr,
      highlightRight: rightPtr,
      containerArea: null,
      histogramSpan: null,
      nextWarmer: [],
    };
  }

  if (problem.id === "container-most-water") {
    let bestL = 0;
    let bestR = Math.max(0, values.length - 1);
    let bestArea = 0;
    let l = 0;
    let r = values.length - 1;
    while (l < r) {
      const area = Math.min(values[l] ?? 0, values[r] ?? 0) * (r - l);
      if (area > bestArea) {
        bestArea = area;
        bestL = l;
        bestR = r;
      }
      if ((values[l] ?? 0) < (values[r] ?? 0)) l += 1;
      else r -= 1;
    }
    const useL = leftPtr !== null && leftPtr >= 0 && leftPtr < values.length ? leftPtr : bestL;
    const useR = rightPtr !== null && rightPtr >= 0 && rightPtr < values.length ? rightPtr : bestR;
    const liveArea = Math.min(values[useL] ?? 0, values[useR] ?? 0) * Math.abs(useR - useL);
    return {
      values,
      mode: "container",
      waterOverlay: null,
      highlightLeft: useL,
      highlightRight: useR,
      containerArea: liveArea,
      histogramSpan: null,
      nextWarmer: [],
    };
  }

  if (problem.id === "largest-histogram-rect-hard") {
    let best = { left: 0, right: 0, height: values[0] ?? 0, area: values[0] ?? 0 };
    const stack: number[] = [];
    for (let i = 0; i <= values.length; i += 1) {
      const h = i === values.length ? 0 : (values[i] ?? 0);
      while (stack.length > 0 && (values[stack[stack.length - 1]!] ?? 0) > h) {
        const topIdx = stack.pop()!;
        const barH = values[topIdx] ?? 0;
        const leftBound = stack.length === 0 ? 0 : stack[stack.length - 1]! + 1;
        const rightBound = i - 1;
        const area = barH * (rightBound - leftBound + 1);
        if (area > best.area) {
          best = { left: leftBound, right: rightBound, height: barH, area };
        }
      }
      stack.push(i);
    }
    return {
      values,
      mode: "histogram",
      waterOverlay: null,
      highlightLeft: leftPtr,
      highlightRight: rightPtr,
      containerArea: null,
      histogramSpan: best,
      nextWarmer: [],
    };
  }

  // daily-temperatures-stack
  const nextWarmer = new Array<number | null>(values.length).fill(null);
  const stack: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    while (stack.length > 0 && (values[stack[stack.length - 1]!] ?? 0) < (values[i] ?? 0)) {
      const prev = stack.pop()!;
      nextWarmer[prev] = i;
    }
    stack.push(i);
  }
  return {
    values,
    mode: "temperatures",
    waterOverlay: null,
    highlightLeft: findScalarInt(sceneModel, ["i", "cur", "curr"]),
    highlightRight: null,
    containerArea: null,
    histogramSpan: null,
    nextWarmer,
  };
}

// ---------------------------------------------------------------------------
// 3. Linked List Nodes & Pointer Rewiring
// ---------------------------------------------------------------------------

export interface LinkedListNodeItem {
  id: string;
  index: number;
  label: string;
  nextIndex: number | null;
}

export interface LinkedListPointerTag {
  varName: string;
  index: number;
  role: "prev" | "cur" | "nxt" | "head" | "slow" | "fast" | "other";
}

export interface LinkedListExtraction {
  nodes: LinkedListNodeItem[];
  secondaryNodes: LinkedListNodeItem[];
  hasCycle: boolean;
  pointerTags: LinkedListPointerTag[];
}

export function extractLinkedListNodes(
  input: unknown,
  sceneModel: StepVisualSceneModel | null
): LinkedListExtraction {
  let primaryLabels: string[] = [];
  let secondaryLabels: string[] = [];

  if (sceneModel && sceneModel.sequences.length > 0) {
    const seqs = sceneModel.sequences.filter((s) => s.kind === "list");
    if (seqs[0]) {
      primaryLabels = seqs[0].cells.slice(0, 14).map((c) => c.label);
    }
    if (seqs[1]) {
      secondaryLabels = seqs[1].cells.slice(0, 14).map((c) => c.label);
    }
  }

  if (primaryLabels.length === 0) {
    const plainArgs = Array.isArray(input)
      ? input.map((x) =>
          typeof x === "object" && x !== null && "__pyType" in x
            ? unwrapTaggedPlain(x as TaggedPyValue)
            : x
        )
      : [];
    if (Array.isArray(plainArgs[0])) {
      primaryLabels = (plainArgs[0] as unknown[]).slice(0, 14).map((x) => String(x));
    }
    if (Array.isArray(plainArgs[1])) {
      secondaryLabels = (plainArgs[1] as unknown[]).slice(0, 14).map((x) => String(x));
    }
  }

  if (primaryLabels.length === 0) {
    primaryLabels = ["10", "20", "30", "40"];
  }

  const nodes: LinkedListNodeItem[] = primaryLabels.map((label, i) => ({
    id: `ll-a-${i}`,
    index: i,
    label: label.slice(0, 8),
    nextIndex: i < primaryLabels.length - 1 ? i + 1 : null,
  }));

  const secondaryNodes: LinkedListNodeItem[] = secondaryLabels.map((label, i) => ({
    id: `ll-b-${i}`,
    index: i,
    label: label.slice(0, 8),
    nextIndex: i < secondaryLabels.length - 1 ? i + 1 : null,
  }));

  const pointerTags: LinkedListPointerTag[] = [];
  if (sceneModel) {
    const roleNames: Array<{ name: string; role: LinkedListPointerTag["role"] }> = [
      { name: "prev", role: "prev" },
      { name: "cur", role: "cur" },
      { name: "curr", role: "cur" },
      { name: "nxt", role: "nxt" },
      { name: "head", role: "head" },
      { name: "slow", role: "slow" },
      { name: "fast", role: "fast" },
      { name: "i", role: "cur" },
      { name: "j", role: "nxt" },
    ];
    for (const spec of roleNames) {
      const idx = findScalarInt(sceneModel, [spec.name]);
      if (idx !== null && idx >= 0 && idx < nodes.length) {
        pointerTags.push({ varName: spec.name, index: idx, role: spec.role });
      }
    }
  } else if (nodes.length > 0) {
    pointerTags.push({ varName: "head", index: 0, role: "head" });
    if (nodes.length > 1) {
      pointerTags.push({ varName: "cur", index: 0, role: "cur" });
      pointerTags.push({ varName: "nxt", index: 1, role: "nxt" });
    }
  }

  const visited = new Set<number>();
  let hasCycle = false;
  let cursor: number | null = nodes.length > 0 ? 0 : null;
  while (cursor !== null) {
    if (visited.has(cursor)) {
      hasCycle = true;
      break;
    }
    visited.add(cursor);
    cursor = nodes[cursor]?.nextIndex ?? null;
  }

  return { nodes, secondaryNodes, hasCycle, pointerTags };
}

// ---------------------------------------------------------------------------
// 4. 2D DP Matrix & Island Flood-Fill Grid
// ---------------------------------------------------------------------------

export interface DpGridDep {
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  label: string;
}

export interface DpGridCell {
  row: number;
  col: number;
  value: string;
  clusterId: number;
  isActive: boolean;
  isLand: boolean;
}

export interface DpGridExtraction {
  rows: number;
  cols: number;
  cells: DpGridCell[][];
  mode: "dp" | "islands";
  deps: DpGridDep[];
  rowHeaders: string[];
  colHeaders: string[];
  clusterCount: number;
}

export function extractDpGrid(
  problem: Pick<WorkbenchProblem, "id" | "examples">,
  sceneModel: StepVisualSceneModel | null
): DpGridExtraction {
  const args = getExampleInputs(problem);
  const activeRow = findScalarInt(sceneModel, ["r", "row", "i"]);
  const activeCol = findScalarInt(sceneModel, ["c", "col", "j"]);

  if (problem.id === "island-cluster-count") {
    const rawGrid = Array.isArray(args[0]) ? args[0] : [];
    const parsedRows: string[][] = [];
    for (const r of rawGrid.slice(0, 8)) {
      if (Array.isArray(r)) {
        parsedRows.push(r.slice(0, 8).map((v) => String(v)));
      }
    }
    const grid =
      parsedRows.length > 0
        ? parsedRows
        : [
            ["1", "1", "0"],
            ["1", "0", "0"],
            ["0", "0", "1"],
          ];
    const rows = grid.length;
    const cols = Math.max(...grid.map((r) => r.length), 1);

    const clusterIds: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    let clusterCount = 0;

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if ((grid[r]?.[c] ?? "0") === "1" && (clusterIds[r]?.[c] ?? 0) === 0) {
          clusterCount += 1;
          const queue: Array<[number, number]> = [[r, c]];
          clusterIds[r]![c] = clusterCount;
          while (queue.length > 0) {
            const [cr, cc] = queue.shift()!;
            const dirs: Array<[number, number]> = [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ];
            for (const [dr, dc] of dirs) {
              const nr = cr + dr;
              const nc = cc + dc;
              if (
                nr >= 0 &&
                nr < rows &&
                nc >= 0 &&
                nc < cols &&
                (grid[nr]?.[nc] ?? "0") === "1" &&
                (clusterIds[nr]?.[nc] ?? 0) === 0
              ) {
                clusterIds[nr]![nc] = clusterCount;
                queue.push([nr, nc]);
              }
            }
          }
        }
      }
    }

    const cells: DpGridCell[][] = grid.map((rowArr, r) =>
      Array.from({ length: cols }, (_, c) => {
        const val = rowArr[c] ?? "0";
        const isLand = val === "1";
        return {
          row: r,
          col: c,
          value: isLand ? `1·#${clusterIds[r]?.[c] ?? 0}` : "0",
          clusterId: clusterIds[r]?.[c] ?? 0,
          isActive: activeRow === r && activeCol === c,
          isLand,
        };
      })
    );

    return {
      rows,
      cols,
      cells,
      mode: "islands",
      deps: [],
      rowHeaders: Array.from({ length: rows }, (_, r) => `r${r}`),
      colHeaders: Array.from({ length: cols }, (_, c) => `c${c}`),
      clusterCount,
    };
  }

  if (problem.id === "edit-distance-dp-hard") {
    const w1 = typeof args[0] === "string" ? args[0].slice(0, 7) : "horse";
    const w2 = typeof args[1] === "string" ? args[1].slice(0, 7) : "ros";
    const rows = w1.length + 1;
    const cols = w2.length + 1;
    const dp: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (let r = 0; r < rows; r += 1) dp[r]![0] = r;
    for (let c = 0; c < cols; c += 1) dp[0]![c] = c;
    for (let r = 1; r < rows; r += 1) {
      for (let c = 1; c < cols; c += 1) {
        const match = w1[r - 1] === w2[c - 1];
        dp[r]![c] = match
          ? dp[r - 1]![c - 1]!
          : 1 + Math.min(dp[r - 1]![c]!, dp[r]![c - 1]!, dp[r - 1]![c - 1]!);
      }
    }

    const focusR = activeRow !== null && activeRow > 0 && activeRow < rows ? activeRow : rows - 1;
    const focusC = activeCol !== null && activeCol > 0 && activeCol < cols ? activeCol : cols - 1;
    const deps: DpGridDep[] = [];
    if (focusR > 0) deps.push({ fromRow: focusR - 1, fromCol: focusC, toRow: focusR, toCol: focusC, label: "del" });
    if (focusC > 0) deps.push({ fromRow: focusR, fromCol: focusC - 1, toRow: focusR, toCol: focusC, label: "ins" });
    if (focusR > 0 && focusC > 0) {
      deps.push({
        fromRow: focusR - 1,
        fromCol: focusC - 1,
        toRow: focusR,
        toCol: focusC,
        label: w1[focusR - 1] === w2[focusC - 1] ? "eq" : "sub",
      });
    }

    const cells: DpGridCell[][] = dp.map((rowArr, r) =>
      rowArr.map((val, c) => ({
        row: r,
        col: c,
        value: String(val),
        clusterId: 0,
        isActive: r === focusR && c === focusC,
        isLand: false,
      }))
    );

    return {
      rows,
      cols,
      cells,
      mode: "dp",
      deps,
      rowHeaders: ["ε", ...w1.split("")],
      colHeaders: ["ε", ...w2.split("")],
      clusterCount: 0,
    };
  }

  // unique-grid-paths-dp (or fallback)
  const rawR = typeof args[0] === "number" && Number.isFinite(args[0]) ? Math.round(args[0]) : 3;
  const rawC = typeof args[1] === "number" && Number.isFinite(args[1]) ? Math.round(args[1]) : 4;
  const rows = Math.max(1, Math.min(8, rawR));
  const cols = Math.max(1, Math.min(8, rawC));
  const dp: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(1));
  for (let r = 1; r < rows; r += 1) {
    for (let c = 1; c < cols; c += 1) {
      dp[r]![c] = dp[r - 1]![c]! + dp[r]![c - 1]!;
    }
  }

  const focusR = activeRow !== null && activeRow >= 0 && activeRow < rows ? activeRow : rows - 1;
  const focusC = activeCol !== null && activeCol >= 0 && activeCol < cols ? activeCol : cols - 1;
  const deps: DpGridDep[] = [];
  if (focusR > 0) deps.push({ fromRow: focusR - 1, fromCol: focusC, toRow: focusR, toCol: focusC, label: "top" });
  if (focusC > 0) deps.push({ fromRow: focusR, fromCol: focusC - 1, toRow: focusR, toCol: focusC, label: "left" });

  const cells: DpGridCell[][] = dp.map((rowArr, r) =>
    rowArr.map((val, c) => ({
      row: r,
      col: c,
      value: String(val),
      clusterId: 0,
      isActive: r === focusR && c === focusC,
      isLand: false,
    }))
  );

  return {
    rows,
    cols,
    cells,
    mode: "dp",
    deps,
    rowHeaders: Array.from({ length: rows }, (_, r) => `r${r}`),
    colHeaders: Array.from({ length: cols }, (_, c) => `c${c}`),
    clusterCount: 0,
  };
}

// ---------------------------------------------------------------------------
// 5. Shared Prefix Trie DAG
// ---------------------------------------------------------------------------

export interface TrieNodeItem {
  id: string;
  char: string;
  prefix: string;
  depth: number;
  x: number;
  y: number;
  isWord: boolean;
  isMatched: boolean;
}

export interface TrieEdgeItem {
  from: string;
  to: string;
  label: string;
  isMatched: boolean;
}

export interface TrieExtraction {
  nodes: TrieNodeItem[];
  edges: TrieEdgeItem[];
  words: string[];
  queries: string[];
}

export function extractTrieEdges(
  problem: Pick<WorkbenchProblem, "id" | "examples">,
  sceneModel: StepVisualSceneModel | null
): TrieExtraction {
  const args = getExampleInputs(problem);
  const words = toStringList(args[0], ["apple", "app", "apt", "bat"], 8).map((w) => w.slice(0, 8));
  const queries = Array.isArray(args[1])
    ? toStringList(args[1], ["ap"], 6)
    : typeof args[1] === "string" && args[1].length > 0
      ? [args[1].slice(0, 8)]
      : ["ap"];

  const activeWord = sceneModel?.scalars.find((s) => s.name === "prefix" || s.name === "word");
  const queryHighlight = activeWord
    ? activeWord.display.replace(/^["']|["']$/g, "")
    : (queries[0] ?? "");

  interface RawTrieNode {
    id: string;
    char: string;
    prefix: string;
    depth: number;
    isWord: boolean;
    children: Map<string, RawTrieNode>;
  }

  const root: RawTrieNode = {
    id: "trie-root",
    char: "∅",
    prefix: "",
    depth: 0,
    isWord: false,
    children: new Map(),
  };

  for (const w of words) {
    let cur = root;
    for (let i = 0; i < w.length; i += 1) {
      const ch = w[i]!;
      let next = cur.children.get(ch);
      if (!next) {
        const prefix = cur.prefix + ch;
        next = {
          id: `trie-${prefix}`,
          char: ch,
          prefix,
          depth: cur.depth + 1,
          isWord: false,
          children: new Map(),
        };
        cur.children.set(ch, next);
      }
      cur = next;
    }
    cur.isWord = true;
  }

  // BFS by depth tier for even horizontal layout
  const tiers: RawTrieNode[][] = [];
  const queue: RawTrieNode[] = [root];
  while (queue.length > 0) {
    const n = queue.shift()!;
    if (!tiers[n.depth]) tiers[n.depth] = [];
    tiers[n.depth]!.push(n);
    const sortedChildren = [...n.children.values()].sort((a, b) => a.char.localeCompare(b.char));
    for (const child of sortedChildren) queue.push(child);
  }

  const width = 640;
  const nodes: TrieNodeItem[] = [];
  const edges: TrieEdgeItem[] = [];
  const tierGap = 48;

  for (let d = 0; d < tiers.length; d += 1) {
    const tier = tiers[d]!;
    const count = tier.length;
    for (let i = 0; i < count; i += 1) {
      const n = tier[i]!;
      const x = count === 1 ? width / 2 : 52 + ((width - 104) * i) / (count - 1);
      const y = 32 + d * tierGap;
      const isMatched =
        queryHighlight.length > 0 &&
        (n.prefix === "" ||
          queryHighlight.startsWith(n.prefix) ||
          n.prefix.startsWith(queryHighlight));
      nodes.push({
        id: n.id,
        char: n.char,
        prefix: n.prefix,
        depth: d,
        x: Math.round(x * 10) / 10,
        y,
        isWord: n.isWord,
        isMatched,
      });
      for (const child of n.children.values()) {
        const edgeMatched =
          queryHighlight.length > 0 &&
          (queryHighlight.startsWith(child.prefix) || child.prefix.startsWith(queryHighlight));
        edges.push({
          from: n.id,
          to: child.id,
          label: child.char,
          isMatched: edgeMatched,
        });
      }
    }
  }

  return { nodes, edges, words, queries };
}

// ---------------------------------------------------------------------------
// 6. Binary Heap Priority Pyramid
// ---------------------------------------------------------------------------

export interface HeapNodeItem {
  id: string;
  index: number;
  value: number;
  label: string;
  x: number;
  y: number;
  depth: number;
}

export interface HeapEdgeItem {
  from: number;
  to: number;
}

export interface HeapExtraction {
  nodes: HeapNodeItem[];
  edges: HeapEdgeItem[];
  array: number[];
  isMinHeap: boolean;
}

export function extractHeapLevels(values: number[]): HeapExtraction {
  const safe = Array.isArray(values)
    ? values.slice(0, 31).filter((v) => Number.isFinite(v))
    : [];
  if (safe.length === 0) {
    return { nodes: [], edges: [], array: [], isMinHeap: true };
  }

  const width = 640;
  const maxDepth = Math.floor(Math.log2(safe.length));
  const tierGap = Math.max(46, Math.min(62, Math.floor(220 / Math.max(1, maxDepth + 1))));

  const nodes: HeapNodeItem[] = [];
  const edges: HeapEdgeItem[] = [];
  let isMinHeap = true;

  for (let i = 0; i < safe.length; i += 1) {
    const depth = Math.floor(Math.log2(i + 1));
    const levelStart = Math.pow(2, depth) - 1;
    const posInLevel = i - levelStart;
    const levelSlots = Math.pow(2, depth);
    const x = 44 + ((width - 88) * (posInLevel + 0.5)) / levelSlots;
    const y = 38 + depth * tierGap;
    nodes.push({
      id: `heap-${i}`,
      index: i,
      value: safe[i]!,
      label: String(safe[i]!),
      x: Math.round(x * 10) / 10,
      y,
      depth,
    });
    if (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      edges.push({ from: parent, to: i });
      if ((safe[parent] ?? 0) > (safe[i] ?? 0)) {
        isMinHeap = false;
      }
    }
  }

  return { nodes, edges, array: safe, isMinHeap };
}

export function extractProblemHeapValues(
  problem: Pick<WorkbenchProblem, "id" | "examples">,
  sceneModel: StepVisualSceneModel | null
): number[] {
  if (sceneModel) {
    const seq = sceneModel.sequences.find((s) => s.name === "heap" || s.name === "min_heap");
    if (seq && seq.cells.length > 0) {
      const nums = seq.cells.map((c) => parseCellLabelNumber(c.label)).filter((n): n is number => n !== null);
      if (nums.length > 0) return nums;
    }
  }
  const args = getExampleInputs(problem);
  if (problem.id === "merge-k-sorted-streams-hard" && Array.isArray(args[0])) {
    const heads: number[] = [];
    for (const stream of args[0] as unknown[]) {
      if (Array.isArray(stream) && stream.length > 0) {
        const n = Number(stream[0]);
        if (Number.isFinite(n)) heads.push(n);
      }
    }
    if (heads.length > 0) return heads.sort((a, b) => a - b);
  }
  if (problem.id === "top-k-frequent-elements" && Array.isArray(args[0])) {
    const nums = toFiniteNumbers(args[0], [1, 1, 1, 2, 2, 3], 30);
    const freq = new Map<number, number>();
    for (const n of nums) freq.set(n, (freq.get(n) ?? 0) + 1);
    return [...freq.values()].sort((a, b) => a - b);
  }
  const raw = toFiniteNumbers(args[0], [1, 3, 2, 5, 6, 4], 15);
  // Show a valid min-heap ordering for visual clarity when hydrating statically
  const k = typeof args[1] === "number" && args[1] > 0 ? Math.min(raw.length, Math.round(args[1])) : raw.length;
  if (problem.id === "kth-largest-heap" && k < raw.length) {
    return [...raw].sort((a, b) => b - a).slice(0, k).sort((a, b) => a - b);
  }
  return [...raw].sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// 7. Overlapping Intervals Timeline & Merged Hulls
// ---------------------------------------------------------------------------

export interface IntervalTrackItem {
  id: string;
  start: number;
  end: number;
  trackIndex: number;
  overlaps: boolean;
  isNew: boolean;
}

export interface MergedIntervalItem {
  start: number;
  end: number;
  sourceCount: number;
}

export interface IntervalTracksExtraction {
  tracks: IntervalTrackItem[];
  merged: MergedIntervalItem[];
  minX: number;
  maxX: number;
}

export function extractIntervalTracks(
  intervals: Array<[number, number] | number[]>
): IntervalTracksExtraction {
  const clean: Array<{ start: number; end: number; idx: number }> = [];
  if (Array.isArray(intervals)) {
    for (let i = 0; i < intervals.length && clean.length < 32; i += 1) {
      const pair = intervals[i];
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const a = Number(pair[0]);
      const b = Number(pair[1]);
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      clean.push({ start: Math.min(a, b), end: Math.max(a, b), idx: i });
    }
  }

  if (clean.length === 0) {
    return { tracks: [], merged: [], minX: 0, maxX: 10 };
  }

  const sorted = [...clean].sort((a, b) => a.start - b.start || a.end - b.end);

  let minX = sorted[0]!.start;
  let maxX = sorted[0]!.end;
  for (const iv of sorted) {
    if (iv.start < minX) minX = iv.start;
    if (iv.end > maxX) maxX = iv.end;
  }

  // Detect pairwise overlap flags
  const overlapsFlags = sorted.map((cur, idx) =>
    sorted.some((other, oIdx) => oIdx !== idx && cur.start <= other.end && other.start <= cur.end)
  );

  // Greedy track lane packing so intervals never visually overlap vertically
  const laneEnds: number[] = [];
  const tracks: IntervalTrackItem[] = sorted.map((iv, i) => {
    let lane = laneEnds.findIndex((endX) => endX < iv.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(iv.end);
    } else {
      laneEnds[lane] = iv.end;
    }
    return {
      id: `iv-${i}-${iv.start}-${iv.end}`,
      start: iv.start,
      end: iv.end,
      trackIndex: lane,
      overlaps: overlapsFlags[i] ?? false,
      isNew: false,
    };
  });

  // Coalesce merged spans
  const merged: MergedIntervalItem[] = [];
  for (const iv of sorted) {
    const last = merged[merged.length - 1];
    if (!last || iv.start > last.end) {
      merged.push({ start: iv.start, end: iv.end, sourceCount: 1 });
    } else {
      if (iv.end > last.end) last.end = iv.end;
      last.sourceCount += 1;
    }
  }

  return { tracks, merged, minX, maxX };
}

export function extractProblemIntervals(
  problem: Pick<WorkbenchProblem, "id" | "examples">
): Array<[number, number]> {
  const args = getExampleInputs(problem);
  const out: Array<[number, number]> = [];
  if (Array.isArray(args[0])) {
    for (const pair of args[0] as unknown[]) {
      if (Array.isArray(pair) && pair.length >= 2) {
        const a = Number(pair[0]);
        const b = Number(pair[1]);
        if (Number.isFinite(a) && Number.isFinite(b)) out.push([a, b]);
      }
    }
  }
  if (problem.id === "insert-merge-interval" && Array.isArray(args[1]) && args[1].length >= 2) {
    const a = Number(args[1][0]);
    const b = Number(args[1][1]);
    if (Number.isFinite(a) && Number.isFinite(b)) out.push([a, b]);
  }
  return out.length > 0
    ? out
    : [
        [1, 3],
        [2, 6],
        [8, 10],
        [15, 18],
      ];
}

// ---------------------------------------------------------------------------
// 8. Bitwise XOR Parity Register
// ---------------------------------------------------------------------------

export interface BitRegisterRow {
  label: string;
  value: number;
  bits: number[];
}

export interface BitRegistersExtraction {
  rows: BitRegisterRow[];
  xorResult: { value: number; bits: number[] };
}

function intToBits(val: number, width: number): number[] {
  const bits: number[] = [];
  for (let b = width - 1; b >= 0; b -= 1) {
    bits.push((val >>> b) & 1);
  }
  return bits;
}

export function extractBitRegisters(nums: number[], bits?: number): BitRegistersExtraction {
  const safe = Array.isArray(nums)
    ? nums.filter((n) => Number.isFinite(n)).map((n) => Math.trunc(n))
    : [];

  let width = 8;
  if (bits !== undefined && Number.isFinite(bits)) {
    width = Math.max(4, Math.min(32, Math.trunc(bits)));
  } else {
    const maxAbs = safe.reduce((m, n) => Math.max(m, Math.abs(n)), 0);
    if (maxAbs > 255) width = 16;
    else if (maxAbs > 15) width = 8;
    else width = 4;
  }

  let xorAcc = 0;
  for (const n of safe) {
    xorAcc ^= n;
  }

  const rows: BitRegisterRow[] = safe.slice(0, 12).map((n, idx) => ({
    label: `nums[${idx}]`,
    value: n,
    bits: intToBits(n, width),
  }));

  return {
    rows,
    xorResult: {
      value: xorAcc,
      bits: intToBits(xorAcc, width),
    },
  };
}

export function extractProblemBitNums(
  problem: Pick<WorkbenchProblem, "id" | "examples">,
  sceneModel: StepVisualSceneModel | null
): number[] {
  if (sceneModel) {
    const seq = sceneModel.sequences.find((s) => s.kind === "list" && s.cells.length > 0);
    if (seq) {
      const parsed = seq.cells.map((c) => parseCellLabelNumber(c.label));
      if (parsed.every((n) => n !== null)) {
        const vals = parsed as number[];
        if (problem.id === "missing-number-xor") {
          return [...vals, ...Array.from({ length: vals.length + 1 }, (_, i) => i)];
        }
        return vals;
      }
    }
  }
  const args = getExampleInputs(problem);
  const raw = toFiniteNumbers(args[0], [4, 1, 2, 1, 2], 12);
  if (problem.id === "missing-number-xor") {
    return [...raw, ...Array.from({ length: raw.length + 1 }, (_, i) => i)];
  }
  return raw;
}

// ---------------------------------------------------------------------------
// 9. Graph Topology (Course Schedule DAG / Word Ladder BFS)
// ---------------------------------------------------------------------------

export interface GraphNodeItem {
  id: string;
  label: string;
  x: number;
  y: number;
  indegree: number;
  layer: number;
}

export interface GraphEdgeItem {
  from: string;
  to: string;
  isCycle?: boolean | undefined;
}

export interface GraphTopologyExtraction {
  nodes: GraphNodeItem[];
  edges: GraphEdgeItem[];
  queue: string[];
  visited: string[];
  hasCycle: boolean;
}

export function extractGraphTopology(
  problem: Pick<WorkbenchProblem, "id" | "examples">,
  sceneModel: StepVisualSceneModel | null
): GraphTopologyExtraction {
  const args = getExampleInputs(problem);
  const width = 640;
  const height = 240;

  if (problem.id === "word-ladder-bfs-hard") {
    const begin = typeof args[0] === "string" ? args[0] : "hit";
    const end = typeof args[1] === "string" ? args[1] : "cog";
    const dict = toStringList(args[2], ["hot", "dot", "dog", "lot", "log", "cog"], 12);
    const words = [begin, ...dict.filter((w) => w !== begin)];
    if (!words.includes(end)) words.push(end);

    const isOneEdit = (a: string, b: string): boolean => {
      if (a.length !== b.length) return false;
      let diff = 0;
      for (let i = 0; i < a.length; i += 1) {
        if (a[i] !== b[i]) diff += 1;
        if (diff > 1) return false;
      }
      return diff === 1;
    };

    const adj = new Map<string, string[]>();
    const edges: GraphEdgeItem[] = [];
    for (const w of words) adj.set(w, []);
    for (let i = 0; i < words.length; i += 1) {
      for (let j = i + 1; j < words.length; j += 1) {
        if (isOneEdit(words[i]!, words[j]!)) {
          adj.get(words[i]!)!.push(words[j]!);
          adj.get(words[j]!)!.push(words[i]!);
          edges.push({ from: words[i]!, to: words[j]! });
        }
      }
    }

    const layerMap = new Map<string, number>([[begin, 0]]);
    const bfsQ: string[] = [begin];
    const visitedOrder: string[] = [];
    while (bfsQ.length > 0) {
      const cur = bfsQ.shift()!;
      visitedOrder.push(cur);
      const curLayer = layerMap.get(cur) ?? 0;
      for (const nxt of adj.get(cur) ?? []) {
        if (!layerMap.has(nxt)) {
          layerMap.set(nxt, curLayer + 1);
          bfsQ.push(nxt);
        }
      }
    }

    const layers = new Map<number, string[]>();
    for (const w of words) {
      const l = layerMap.get(w) ?? 0;
      if (!layers.has(l)) layers.set(l, []);
      layers.get(l)!.push(w);
    }
    const maxLayer = Math.max(...layers.keys(), 1);
    const nodes: GraphNodeItem[] = [];
    for (const [l, group] of layers.entries()) {
      const x = 68 + ((width - 136) * l) / Math.max(1, maxLayer);
      for (let i = 0; i < group.length; i += 1) {
        const y =
          group.length === 1
            ? height / 2
            : 54 + ((height - 108) * i) / (group.length - 1);
        const w = group[i]!;
        nodes.push({
          id: w,
          label: w,
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
          indegree: l,
          layer: l,
        });
      }
    }

    return {
      nodes,
      edges,
      queue: [begin],
      visited: visitedOrder.slice(0, Math.max(2, (sceneModel?.stepIndex ?? 1) % (visitedOrder.length + 1))),
      hasCycle: false,
    };
  }

  // course-schedule-cycle (or generic DAG)
  const numCourses = typeof args[0] === "number" && args[0] > 0 ? Math.min(10, Math.round(args[0])) : 2;
  const rawEdges = Array.isArray(args[1]) ? args[1] : [[1, 0]];
  const nodeIds = Array.from({ length: numCourses }, (_, i) => String(i));
  const indegree = new Array<number>(numCourses).fill(0);
  const adj: number[][] = Array.from({ length: numCourses }, () => []);
  const edges: GraphEdgeItem[] = [];

  for (const pair of rawEdges) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const course = Number(pair[0]);
    const prereq = Number(pair[1]);
    if (
      Number.isInteger(course) &&
      Number.isInteger(prereq) &&
      course >= 0 &&
      course < numCourses &&
      prereq >= 0 &&
      prereq < numCourses
    ) {
      adj[prereq]!.push(course);
      indegree[course] = (indegree[course] ?? 0) + 1;
      edges.push({ from: String(prereq), to: String(course) });
    }
  }

  // Kahn topological sort
  const queueIdx = indegree.map((d, i) => (d === 0 ? i : -1)).filter((i) => i >= 0);
  const workIndeg = [...indegree];
  const visitedIdx: number[] = [];
  const qCopy = [...queueIdx];
  while (qCopy.length > 0) {
    const u = qCopy.shift()!;
    visitedIdx.push(u);
    for (const v of adj[u] ?? []) {
      workIndeg[v] = (workIndeg[v] ?? 0) - 1;
      if (workIndeg[v] === 0) qCopy.push(v);
    }
  }
  const hasCycle = visitedIdx.length < numCourses;

  const nodes: GraphNodeItem[] = nodeIds.map((id, i) => {
    const angle = (Math.PI * 2 * i) / Math.max(1, numCourses) - Math.PI;
    const x =
      numCourses <= 4
        ? 110 + ((width - 220) * i) / Math.max(1, numCourses - 1)
        : width / 2 + Math.cos(angle) * 190;
    const y = numCourses <= 4 ? height / 2 + (i % 2 === 0 ? -10 : 10) : height / 2 + Math.sin(angle) * 76;
    return {
      id,
      label: `C${id}`,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      indegree: indegree[i] ?? 0,
      layer: 0,
    };
  });

  if (hasCycle) {
    const stuckSet = new Set(nodeIds.filter((_, i) => (workIndeg[i] ?? 0) > 0));
    for (const e of edges) {
      if (stuckSet.has(e.from) && stuckSet.has(e.to)) {
        e.isCycle = true;
      }
    }
  }

  return {
    nodes,
    edges,
    queue: queueIdx.map((i) => `C${i}`),
    visited: visitedIdx.map((i) => `C${i}`),
    hasCycle,
  };
}

// ---------------------------------------------------------------------------
// 10. Backtracking Decision Tree & N-Queens Board
// ---------------------------------------------------------------------------

export interface BacktrackNodeItem {
  id: string;
  label: string;
  x: number;
  y: number;
  depth: number;
  status: "active" | "valid" | "pruned" | "branch";
}

export interface BacktrackEdgeItem {
  from: string;
  to: string;
  choice: string;
}

export interface BacktrackingExtraction {
  nodes: BacktrackNodeItem[];
  edges: BacktrackEdgeItem[];
  queensBoard?: number[][] | undefined;
}

function solveOneNQueens(n: number): number[][] {
  const board: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const cols = new Set<number>();
  const diag1 = new Set<number>();
  const diag2 = new Set<number>();

  const dfs = (row: number): boolean => {
    if (row === n) return true;
    for (let col = 0; col < n; col += 1) {
      if (cols.has(col) || diag1.has(row - col) || diag2.has(row + col)) continue;
      board[row]![col] = 1;
      cols.add(col);
      diag1.add(row - col);
      diag2.add(row + col);
      if (dfs(row + 1)) return true;
      board[row]![col] = 0;
      cols.delete(col);
      diag1.delete(row - col);
      diag2.delete(row + col);
    }
    return false;
  };
  dfs(0);
  return board;
}

export function extractBacktrackingBranches(
  problem: Pick<WorkbenchProblem, "id" | "examples">,
  _sceneModel: StepVisualSceneModel | null
): BacktrackingExtraction {
  void _sceneModel;
  const args = getExampleInputs(problem);
  const width = 640;

  if (problem.id === "n-queens-count-hard") {
    const rawN = typeof args[0] === "number" && Number.isFinite(args[0]) ? Math.round(args[0]) : 4;
    const n = Math.max(1, Math.min(6, rawN));
    const board = solveOneNQueens(n);
    const nodes: BacktrackNodeItem[] = [
      { id: "q-root", label: "r=0", x: 140, y: 40, depth: 0, status: "active" },
    ];
    const edges: BacktrackEdgeItem[] = [];
    for (let col = 0; col < n; col += 1) {
      const placed = board[0]?.[col] === 1;
      const nid = `q-r0-c${col}`;
      nodes.push({
        id: nid,
        label: `c=${col}`,
        x: n === 1 ? 140 : 48 + (184 * col) / (n - 1),
        y: 120,
        depth: 1,
        status: placed ? "valid" : "pruned",
      });
      edges.push({ from: "q-root", to: nid, choice: placed ? "Q" : "×" });
    }
    return { nodes, edges, queensBoard: board };
  }

  if (problem.id === "combination-sum-backtrack") {
    const candidates = toFiniteNumbers(args[0], [2, 3, 6, 7], 4).filter((v) => v > 0);
    const target = typeof args[1] === "number" && args[1] > 0 ? Math.round(args[1]) : 7;
    const nodes: BacktrackNodeItem[] = [];
    const edges: BacktrackEdgeItem[] = [];
    let idCounter = 0;
    const tiers: BacktrackNodeItem[][] = [];

    const expand = (parentId: string | null, choice: string, sum: number, startIdx: number, depth: number): void => {
      if (idCounter >= 19 || depth > 3) return;
      const id = `cb-${idCounter++}`;
      const status: BacktrackNodeItem["status"] =
        sum === target ? "valid" : sum > target ? "pruned" : depth === 0 ? "active" : "branch";
      const node: BacktrackNodeItem = {
        id,
        label: depth === 0 ? `0/${target}` : `${sum}`,
        x: 0,
        y: 36 + depth * 58,
        depth,
        status,
      };
      nodes.push(node);
      if (!tiers[depth]) tiers[depth] = [];
      tiers[depth]!.push(node);
      if (parentId) edges.push({ from: parentId, to: id, choice });

      if (sum >= target) return;
      for (let i = startIdx; i < candidates.length && i < startIdx + 3; i += 1) {
        const c = candidates[i]!;
        expand(id, `+${c}`, sum + c, i, depth + 1);
      }
    };

    expand(null, "", 0, 0, 0);
    for (const tier of tiers) {
      const count = tier.length;
      for (let i = 0; i < count; i += 1) {
        tier[i]!.x =
          count === 1
            ? width / 2
            : Math.round((44 + ((width - 88) * i) / (count - 1)) * 10) / 10;
      }
    }
    return { nodes, edges };
  }

  // subset-combinations-dfs
  const nums = toFiniteNumbers(args[0], [1, 2], 3).slice(0, 3);
  const nodes: BacktrackNodeItem[] = [];
  const edges: BacktrackEdgeItem[] = [];
  const tiers: BacktrackNodeItem[][] = [];
  let seq = 0;

  const build = (parentId: string | null, choice: string, path: number[], idx: number): void => {
    const id = `sub-${seq++}`;
    const isLeaf = idx === nums.length;
    const node: BacktrackNodeItem = {
      id,
      label: `[${path.join(",")}]`,
      x: 0,
      y: 34 + idx * 62,
      depth: idx,
      status: isLeaf ? "valid" : idx === 0 ? "active" : "branch",
    };
    nodes.push(node);
    if (!tiers[idx]) tiers[idx] = [];
    tiers[idx]!.push(node);
    if (parentId) edges.push({ from: parentId, to: id, choice });
    if (isLeaf) return;

    const val = nums[idx]!;
    build(id, `skip ${val}`, path, idx + 1);
    build(id, `pick ${val}`, [...path, val], idx + 1);
  };

  build(null, "", [], 0);
  for (const tier of tiers) {
    const count = tier.length;
    for (let i = 0; i < count; i += 1) {
      tier[i]!.x =
        count === 1
          ? width / 2
          : Math.round((56 + ((width - 112) * i) / (count - 1)) * 10) / 10;
    }
  }
  return { nodes, edges };
}

// ---------------------------------------------------------------------------
// 11. 1D DP Transition Lattice
// ---------------------------------------------------------------------------

export interface Dp1DCell {
  index: number;
  label: string;
  inputLabel: string;
  active: boolean;
  isGoal: boolean;
}

export interface Dp1DArc {
  from: number;
  to: number;
  label: string;
  kind: "take" | "skip" | "match";
}

export interface Dp1DLatticeExtraction {
  cells: Dp1DCell[];
  arcs: Dp1DArc[];
}

export function extract1DDpLattice(
  problem: Pick<WorkbenchProblem, "id" | "examples">,
  sceneModel: StepVisualSceneModel | null
): Dp1DLatticeExtraction {
  const args = getExampleInputs(problem);
  const activeIdx = findScalarInt(sceneModel, ["i", "amt", "cur"]);

  if (problem.id === "coin-change-min-dp") {
    const coins = toFiniteNumbers(args[0], [1, 2, 5], 6).filter((c) => c > 0);
    const rawAmount = typeof args[1] === "number" && Number.isFinite(args[1]) ? Math.round(args[1]) : 11;
    const amount = Math.max(0, Math.min(13, rawAmount));
    const dp = new Array<number>(amount + 1).fill(Infinity);
    const prevCoin = new Array<number | null>(amount + 1).fill(null);
    dp[0] = 0;
    for (let a = 1; a <= amount; a += 1) {
      for (const c of coins) {
        if (a - c >= 0 && dp[a - c]! + 1 < dp[a]!) {
          dp[a] = dp[a - c]! + 1;
          prevCoin[a] = c;
        }
      }
    }
    const cells: Dp1DCell[] = dp.map((v, i) => ({
      index: i,
      label: Number.isFinite(v) ? String(v) : "∞",
      inputLabel: `amt ${i}`,
      active: activeIdx === i || (activeIdx === null && i === amount),
      isGoal: i === amount,
    }));
    const arcs: Dp1DArc[] = [];
    const target = activeIdx !== null && activeIdx > 0 && activeIdx <= amount ? activeIdx : amount;
    for (const c of coins.slice(0, 3)) {
      if (target - c >= 0) {
        arcs.push({
          from: target - c,
          to: target,
          label: `+${c}`,
          kind: prevCoin[target] === c ? "take" : "skip",
        });
      }
    }
    return { cells, arcs };
  }

  if (problem.id === "word-break-prefixes") {
    const s = typeof args[0] === "string" ? args[0].slice(0, 12) : "ateliercode";
    const dict = new Set(toStringList(args[1], ["atelier", "code"], 12));
    const n = s.length;
    const dp = new Array<boolean>(n + 1).fill(false);
    dp[0] = true;
    const arcs: Dp1DArc[] = [];
    for (let i = 1; i <= n; i += 1) {
      for (let j = 0; j < i; j += 1) {
        const sub = s.slice(j, i);
        if (dp[j] && dict.has(sub)) {
          dp[i] = true;
          arcs.push({ from: j, to: i, label: sub, kind: "match" });
          break;
        }
      }
    }
    const cells: Dp1DCell[] = dp.map((ok, i) => ({
      index: i,
      label: ok ? "T" : "F",
      inputLabel: i === 0 ? "ε" : (s[i - 1] ?? ""),
      active: activeIdx === i || (activeIdx === null && i === n),
      isGoal: i === n,
    }));
    return { cells, arcs };
  }

  // house-robber-dp
  const nums = toFiniteNumbers(args[0], [2, 7, 9, 3, 1], 12);
  const dp: number[] = [];
  for (let i = 0; i < nums.length; i += 1) {
    const prev1 = i >= 1 ? dp[i - 1]! : 0;
    const prev2 = i >= 2 ? dp[i - 2]! : 0;
    dp.push(Math.max(prev1, prev2 + (nums[i] ?? 0)));
  }
  const focus = activeIdx !== null && activeIdx >= 0 && activeIdx < nums.length ? activeIdx : Math.max(0, nums.length - 1);
  const arcs: Dp1DArc[] = [];
  if (focus >= 1) arcs.push({ from: focus - 1, to: focus, label: "skip", kind: "skip" });
  if (focus >= 2) arcs.push({ from: focus - 2, to: focus, label: `+${nums[focus]}`, kind: "take" });

  const cells: Dp1DCell[] = nums.map((val, i) => ({
    index: i,
    label: String(dp[i] ?? 0),
    inputLabel: String(val),
    active: i === focus,
    isGoal: i === nums.length - 1,
  }));

  return { cells, arcs };
}

// ---------------------------------------------------------------------------
// 12. LIFO Bracket Stack Pipe helper
// ---------------------------------------------------------------------------

export interface BracketStackState {
  chars: string[];
  activeIdx: number;
  stack: string[];
  matchedPairs: Array<[number, number]>;
  isValid: boolean;
}

export function extractBracketPipe(
  problem: Pick<WorkbenchProblem, "examples">,
  sceneModel: StepVisualSceneModel | null
): BracketStackState {
  const args = getExampleInputs(problem);
  const raw = typeof args[0] === "string" && args[0].length > 0 ? args[0].slice(0, 16) : "({[]})";
  const chars = raw.split("");
  const activeIdx = findScalarInt(sceneModel, ["i", "idx"]) ?? chars.length - 1;
  const clampedIdx = Math.max(0, Math.min(chars.length - 1, activeIdx));
  const pairs: Readonly<Record<string, string>> = { ")": "(", "]": "[", "}": "{" };
  const idxStack: number[] = [];
  const charStack: string[] = [];
  const matchedPairs: Array<[number, number]> = [];
  let isValid = true;

  for (let i = 0; i <= clampedIdx; i += 1) {
    const ch = chars[i]!;
    if (ch === "(" || ch === "[" || ch === "{") {
      idxStack.push(i);
      charStack.push(ch);
    } else if (ch in pairs) {
      if (charStack.length > 0 && charStack[charStack.length - 1] === pairs[ch]) {
        const openIdx = idxStack.pop()!;
        charStack.pop();
        matchedPairs.push([openIdx, i]);
      } else {
        isValid = false;
      }
    }
  }

  return { chars, activeIdx: clampedIdx, stack: charStack, matchedPairs, isValid };
}

// ---------------------------------------------------------------------------
// 13. Static Example Sequence Hydrator (never empty before tracing)
// ---------------------------------------------------------------------------

export interface HydratedSequenceOverlay {
  seqName: string;
  cells: Array<{ index: number; label: string }>;
  secondaryCells: Array<{ index: number; label: string }>;
  secondaryName: string | null;
  targetBadge: string | null;
  pointerA: { name: string; index: number } | null;
  pointerB: { name: string; index: number } | null;
  pointerMid: { name: string; index: number } | null;
  windowRange: { left: number; right: number } | null;
  isBinarySearch: boolean;
  isSlidingWindow: boolean;
  isMedianPartition: boolean;
}

export function extractSequenceOverlay(
  problem: Pick<WorkbenchProblem, "id" | "patternId" | "examples">,
  sceneModel: StepVisualSceneModel | null
): HydratedSequenceOverlay {
  const args = getExampleInputs(problem);
  const isBinarySearch =
    problem.id === "binary-search-boundary" ||
    problem.id === "koko-eating-bananas" ||
    problem.id === "median-two-sorted-hard" ||
    problem.patternId === "binary-search";
  const isSlidingWindow =
    problem.id === "longest-unique-window" ||
    problem.id === "min-window-substring-hard" ||
    problem.id === "best-time-stock-window" ||
    problem.patternId === "sliding-window";
  const isMedianPartition = problem.id === "median-two-sorted-hard";

  let seqName = "nums";
  let cells: Array<{ index: number; label: string }> = [];
  let secondaryCells: Array<{ index: number; label: string }> = [];
  let secondaryName: string | null = null;
  let targetBadge: string | null = null;

  if (sceneModel && sceneModel.sequences.length > 0) {
    const primary = sceneModel.sequences[0]!;
    seqName = primary.name;
    cells = primary.cells.slice(0, 18);
    if (sceneModel.sequences[1]) {
      secondaryName = sceneModel.sequences[1].name;
      secondaryCells = sceneModel.sequences[1].cells.slice(0, 14);
    }
  } else if (Array.isArray(args[0])) {
    seqName = isMedianPartition ? "A" : "nums";
    cells = (args[0] as unknown[]).slice(0, 18).map((v, i) => ({
      index: i,
      label: String(v).slice(0, 8),
    }));
    if (Array.isArray(args[1])) {
      secondaryName = isMedianPartition ? "B" : "queries";
      secondaryCells = (args[1] as unknown[]).slice(0, 14).map((v, i) => ({
        index: i,
        label: Array.isArray(v) ? `[${v.join(",")}]` : String(v).slice(0, 8),
      }));
    } else if (args[1] !== undefined) {
      targetBadge = `target = ${String(args[1])}`;
    }
  } else if (typeof args[0] === "string") {
    seqName = "s";
    cells = args[0]
      .slice(0, 18)
      .split("")
      .map((ch, i) => ({ index: i, label: ch }));
    if (typeof args[1] === "string") {
      targetBadge = `t = "${args[1]}"`;
    }
  } else {
    seqName = "stdin";
    cells = ["42", "run", "ok"].map((lbl, i) => ({ index: i, label: lbl }));
  }

  let pointerA: { name: string; index: number } | null = null;
  let pointerB: { name: string; index: number } | null = null;
  let pointerMid: { name: string; index: number } | null = null;

  if (sceneModel && sceneModel.sequences[0]) {
    for (const p of sceneModel.sequences[0].pointers) {
      if (p.varName === "mid" || p.role === "mid") {
        pointerMid = { name: p.varName, index: p.index };
      } else if (p.slot === "A" && !pointerA) {
        pointerA = { name: p.varName, index: p.index };
      } else if (p.slot === "B" && !pointerB) {
        pointerB = { name: p.varName, index: p.index };
      }
    }
  }

  if (!pointerA && cells.length > 0) {
    pointerA = { name: isBinarySearch ? "lo" : "left", index: 0 };
  }
  if (!pointerB && cells.length > 1) {
    pointerB = {
      name: isBinarySearch ? "hi" : isSlidingWindow ? "right" : "right",
      index: Math.min(cells.length - 1, isSlidingWindow ? Math.min(2, cells.length - 1) : cells.length - 1),
    };
  }
  if (isBinarySearch && !pointerMid && pointerA && pointerB) {
    pointerMid = {
      name: isMedianPartition ? "cutA" : "mid",
      index: Math.floor((pointerA.index + pointerB.index) / 2),
    };
  }

  const windowRange =
    (isSlidingWindow || isBinarySearch) && pointerA && pointerB
      ? {
          left: Math.min(pointerA.index, pointerB.index),
          right: Math.max(pointerA.index, pointerB.index),
        }
      : null;

  return {
    seqName,
    cells,
    secondaryCells,
    secondaryName,
    targetBadge,
    pointerA,
    pointerB,
    pointerMid,
    windowRange,
    isBinarySearch,
    isSlidingWindow,
    isMedianPartition,
  };
}
