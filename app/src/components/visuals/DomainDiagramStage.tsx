"use client";

import React, { useId, useMemo } from "react";
import { ArrowRight, Play, Sparkles } from "lucide-react";
import {
  DOMAIN_TOPOLOGY_LABELS,
  classifyDomainTopology,
  extract1DDpLattice,
  extractBacktrackingBranches,
  extractBracketPipe,
  extractDpGrid,
  extractElevationData,
  extractGraphTopology,
  extractHeapLevels,
  extractIntervalTracks,
  extractLinkedListNodes,
  extractProblemBitNums,
  extractProblemHeapValues,
  extractProblemIntervals,
  extractSequenceOverlay,
  extractTreeValues,
  extractTrieEdges,
  extractBitRegisters,
  layoutTidyTree,
  type DomainTopologyKind,
} from "@/lib/domain-topology";
import type { CompiledEventsArtifact, WorkbenchProblem } from "@/lib/schemas";
import type { MemoryFlowModel, StepVisualSceneModel } from "@/lib/trace-narration";
import { getVizThemePalette, type ThemeColorTokens } from "@/lib/viz-tokens";
import { RichCodeProse, stripProseMarkers } from "@/components/ui/RichCodeProse";

export type ExplanationDepthMode = "beginner" | "standard" | "deep";

export interface DomainDiagramStageProps {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  memFlow?: MemoryFlowModel | null | undefined;
  artifact?: CompiledEventsArtifact | null | undefined;
  depth?: ExplanationDepthMode | undefined;
  voice: "story" | "plain";
  theme: "light" | "dark";
  onHoverEntity?: ((entityId: string | null) => void) | undefined;
  onRunTrace: () => void;
}

const SVG_W = 640;

function getDepthCaption(
  topology: DomainTopologyKind,
  problem: WorkbenchProblem,
  depth: ExplanationDepthMode,
  voice: "story" | "plain"
): string {
  const timeT = problem.timeTarget ?? "O(N)";
  const spaceT = problem.spaceTarget ?? "O(1)";
  const isStory = voice === "story";

  if (depth === "beginner") {
    switch (topology) {
      case "elevation_bars":
        return problem.id === "trapping-rain-water-hard"
          ? "Imagine pouring rain over stone walls. Water collects above each shorter wall up to the lower of the tallest walls seen on its left and right."
          : problem.id === "container-most-water"
            ? "Pick two vertical posts to hold water. Moving the taller post inward can only shrink width without raising the water line, so move the shorter post."
            : problem.id === "largest-histogram-rect-hard"
              ? "Each bar tries to stretch left and right until it hits a shorter bar. The widest rectangle formed by that height is a candidate answer."
              : "Watch each temperature look forward along the ridge until a warmer spike arrives to pop it from the waiting stack.";
      case "binary_tree":
        return "Each node owns a left and right branch below it. Recursive calls visit children first, then combine their results on the way back up.";
      case "trie_dag":
        return "Words that share opening letters reuse the same path from the root instead of duplicating whole strings.";
      case "linked_list":
        return "Think of linked train cars connected only by a forward hook. Save the next car before reversing a hook or the tail floats away.";
      case "matrix_2d_dp":
        return problem.id === "island-cluster-count"
          ? "Connected land tiles belong to one numbered island. Flood-filling from each unvisited land cell claims its whole neighbor cluster once."
          : "Each grid cell is computed directly from already-solved neighbor cells above, to the left, or diagonally up-left.";
      case "graph_topology":
        return problem.id === "course-schedule-cycle"
          ? "Courses with zero remaining prerequisites sit ready in the queue. Removing them unlocks downstream courses unless a cycle traps nodes."
          : "Breadth-first waves expand one letter change at a time so the first wave touching the target word is guaranteed shortest.";
      case "heap_pyramid":
        return "A binary min-heap keeps the smallest value pinned at the top while living compactly inside a plain flat array below.";
      case "intervals_timeline":
        return "Sort ranges by start time first. When the next bar starts before the active hull ends, stretch the hull right instead of adding a new one.";
      case "bitwise_register":
        return "XOR cancels identical bits column by column (`a ^ a = 0`), leaving only the unpaired value glowing in the bottom register.";
      case "stack_queue_pipe":
        return "Opening brackets push onto the vertical tube; each closing bracket must match the newest unclosed bracket waiting on top.";
      case "backtracking_tree":
        return problem.id === "n-queens-count-hard"
          ? "Try placing one queen per row while crossing out blocked columns and diagonals. Undo on dead ends to explore remaining boards."
          : "Every fork records one small choice (`pick` vs `skip` or add a candidate). Dashed branches stop early when the constraint breaks.";
      case "dp_1d_lattice":
        return "Every slot remembers the best answer up to that index so later slots look back via short arcs instead of recomputing paths.";
      case "sequence_pointers":
        return isStory
          ? "Calipers glide across indexed slots so each comparison rules out work instead of restarting nested loops."
          : "Track boundary pointers (`left`, `right`, `mid`) directly on the indexed sequence to inspect the active range.";
    }
  }

  if (depth === "deep") {
    const recNotes: Record<DomainTopologyKind, string> = {
      elevation_bars:
        "Invariant: `water[i] = max(0, min(leftMax[i], rightMax[i]) - h[i])`. Two-pointer variant runs in $O(N)$ time, $O(1)$ aux space.",
      binary_tree:
        "Post-order recurrence combines left/right subtree metrics bottom-up. Contour layout guarantees non-overlapping sibling subtrees at depth `d`.",
      trie_dag:
        "Shared-prefix automaton reduces lookup from $O(N · L)$ scan to $O(|P|)$ walk where `|P|` is query prefix length.",
      linked_list:
        "In-place pointer inversion preserves reachability via `(prev, cur, nxt)` triple-cursor swap in $O(1)$ auxiliary heap space.",
      matrix_2d_dp:
        problem.id === "island-cluster-count"
          ? "4-directional flood fill marks each vertex visited once: `V = R · C`, edges `≤ 4V`, total time $O(R · C)$."
          : "State transition depends strictly on topological predecessors (`(r-1, c)`, `(r, c-1)`, `(r-1, c-1)`), enabling row-rolling space compression.",
      graph_topology:
        problem.id === "course-schedule-cycle"
          ? "Kahn topological peel emits `V` nodes iff graph is acyclic. Residual `indegree > 0` proves a directed cycle exists."
          : "Unweighted BFS explores edges in non-decreasing distance layers, guaranteeing globally minimal transformation depth.",
      heap_pyramid:
        "Array index bijection: `parent = floor((i-1)/2)`, `left = 2i+1`, `right = 2i+2`. Heapify sift takes $O(log K)$ per update.",
      intervals_timeline:
        "Sweep-line sort orders starts ascending; greedy coalesce merges `[s, e]` when `s <= last.end`, yielding disjoint union in $O(N log N)$.",
      bitwise_register:
        "Abelian group property over `Z₂ʷ`: XOR is commutative, associative, and self-inverse (`x ^ x = 0`, `x ^ 0 = x`).",
      stack_queue_pipe:
        "Context-free nesting recognizer pushes open delimiters and verifies exact LIFO closing match in amortized $O(1)$ per token.",
      backtracking_tree:
        "DFS state-space exploration with constraint pruning (`cols`, `r-c`, `r+c` sets or `sum > target`) restores mutated state on unwind.",
      dp_1d_lattice:
        "Optimal substructure compresses branching recursion into linear topological evaluation over `dp[0..N]`.",
      sequence_pointers:
        "Monotonic pointer/window/bisect invariant shrinks unexplored domain monotonically without redundant re-traversal.",
    };
    return `${recNotes[topology]} Target: $${timeT}$ time, $${spaceT}$ space.`;
  }

  // standard (default)
  switch (topology) {
    case "elevation_bars":
      return problem.id === "trapping-rain-water-hard"
        ? "Each column traps water bounded by `min(leftMax, rightMax) - height[i]`. Advancing the shorter rim preserves correctness."
        : problem.id === "container-most-water"
          ? "Area equals `min(h[left], h[right]) * (right - left)`. Move the shorter barrier inward to seek a taller bottleneck."
          : problem.id === "largest-histogram-rect-hard"
            ? "A monotonic increasing stack settles popped taller bars whenever a shorter dip closes their right boundary."
            : "A monotonic decreasing stack resolves cooler waiting days as soon as a warmer index arrives.";
    case "binary_tree":
      return "Level-order array indices map `left = 2i + 1`, `right = 2i + 2`. Null entries prune absent child branches cleanly.";
    case "trie_dag":
      return "Each edge consumes one character along a shared prefix path; double-ring nodes mark complete stored dictionary words.";
    case "linked_list":
      return "Maintain `prev`, `cur`, and `nxt` so rewiring `cur.next = prev` never severs access to the unvisited tail.";
    case "matrix_2d_dp":
      return problem.id === "island-cluster-count"
        ? "Adjacent land cells (`'1'`) merge into numbered components; water (`'0'`) stops orthogonal expansion."
        : "Dashed arrows trace predecessor cells contributing to the highlighted target state `dp[r][c]`.";
    case "graph_topology":
      return problem.id === "course-schedule-cycle"
        ? "Directed edges flow `prereq -> course`. Kahn queue pops nodes whose `indegree == 0` until empty or cycle-blocked."
        : "Layered BFS groups words by Hamming-1 edit steps from start to target so first discovery is shortest.";
    case "heap_pyramid":
      return "Every parent index holds a value `<=` its children in a min-heap, mirrored directly by the contiguous backing array.";
    case "intervals_timeline":
      return "Dashed amber bars flag overlapping ranges; the bottom emerald track shows the coalesced non-overlapping hull output.";
    case "bitwise_register":
      return "Every bit column computes parity across inputs (`1` = odd count, `0` = cancelled pairs) producing the bottom XOR answer.";
    case "stack_queue_pipe":
      return "Matching arcs link settled pairs while open unclosed symbols wait vertically in LIFO order inside the stack tube.";
    case "backtracking_tree":
      return "Solid double-ring nodes mark valid solutions; dashed nodes show pruned branches rejected early by problem rules.";
    case "dp_1d_lattice":
      return "Arcs above the lattice illustrate which earlier states (`skip`, `take`, `+coin`, or word span) transition into the active cell.";
    case "sequence_pointers":
      return "Calipers mark active indices (`lo`/`hi`/`mid` or `left`/`right`) directly over the sequence alongside lookup buckets and scalars.";
  }
}

function getSvgAriaLabel(topology: DomainTopologyKind, problem: WorkbenchProblem): string {
  return stripProseMarkers(
    `${DOMAIN_TOPOLOGY_LABELS[topology]} diagram for ${problem.title}. ${getDepthCaption(
      topology,
      problem,
      "standard",
      "plain"
    )}`
  );
}

function truncateLabel(text: string, maxLen = 9): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function getSuccessFillAndInk(palette: ThemeColorTokens, theme: "light" | "dark"): { fill: string; ink: string; stroke: string } {
  return theme === "dark"
    ? { fill: palette.accentSuccess, ink: palette.bgCanvas, stroke: palette.accentSuccess }
    : { fill: palette.accentSuccessCta, ink: "#FFFFFF", stroke: palette.accentSuccessCta };
}

function getCompareInk(palette: ThemeColorTokens, theme: "light" | "dark"): string {
  return theme === "dark" ? palette.bgCanvas : "#FFFFFF";
}

// ---------------------------------------------------------------------------
// Sub-renderers per topology (all crisp pure SVG using theme tokens)
// ---------------------------------------------------------------------------

function ElevationBarsSvg({
  problem,
  sceneModel,
  palette,
  theme,
  uid,
  onHoverEntity,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  theme: "light" | "dark";
  uid: string;
  onHoverEntity?: ((id: string | null) => void) | undefined;
}) {
  const data = useMemo(() => extractElevationData(problem, sceneModel), [problem, sceneModel]);
  const h = 236;
  const padL = 42;
  const padR = 24;
  const padTop = 34;
  const padBottom = 46;
  const plotW = SVG_W - padL - padR;
  const plotH = h - padTop - padBottom;
  const n = Math.max(1, data.values.length);
  const maxVal = Math.max(1, ...data.values);
  const slotW = plotW / n;
  const barW = Math.max(10, Math.min(34, slotW * 0.72));
  const yOf = (v: number) => padTop + plotH - (v / maxVal) * plotH;
  const baseLineY = padTop + plotH;

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.elevation_bars}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("elevation_bars", problem)}</desc>
      <defs>
        <pattern id={`${uid}-water-hatch`} width="8" height="8" patternUnits="userSpaceOnUse">
          <rect width="8" height="8" fill={palette.accentWater} fillOpacity="0.24" />
          <path d="M0 4 Q2 2 4 4 T8 4" stroke={palette.accentWater} strokeWidth="1" fill="none" strokeOpacity="0.6" />
        </pattern>
        <marker id={`${uid}-arc-arrow`} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" fill={palette.accentCompareInk} />
        </marker>
      </defs>

      {/* Subtle blueprint horizontal guides */}
      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
        const y = padTop + plotH * (1 - frac);
        const tickVal = Math.round(maxVal * frac);
        return (
          <g key={frac}>
            <line x1={padL} y1={y} x2={SVG_W - padR} y2={y} stroke={palette.stageGridStroke} strokeDasharray="3 4" />
            <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill={palette.inkMuted} className="font-mono-code">
              {tickVal}
            </text>
          </g>
        );
      })}

      {/* Mode Badge in header */}
      <g transform={`translate(${padL}, 8)`}>
        <rect
          width="178"
          height="20"
          rx="4"
          fill={palette.bgInset}
          stroke={palette.borderSubtle}
        />
        <text x="8" y="14" fontSize="10" fontWeight="700" fill={palette.inkPrimary} className="font-mono-code">
          {data.mode === "water" && data.waterOverlay
            ? `≈ TRAPPED WATER: ${data.waterOverlay.totalWater} units`
            : data.mode === "container" && data.containerArea !== null
              ? `≈ ACTIVE AREA: ${data.containerArea}`
              : data.mode === "histogram" && data.histogramSpan
                ? `▪ MAX RECT: ${data.histogramSpan.area} (${data.histogramSpan.height}×${data.histogramSpan.right - data.histogramSpan.left + 1})`
                : "↗ NEXT WARMER JUMP ARCS"}
        </text>
      </g>

      {/* Container reservoir shaded region */}
      {data.mode === "container" && data.highlightLeft !== null && data.highlightRight !== null ? (() => {
        const l = Math.min(data.highlightLeft, data.highlightRight);
        const r = Math.max(data.highlightLeft, data.highlightRight);
        const waterH = Math.min(data.values[l] ?? 0, data.values[r] ?? 0);
        const x1 = padL + l * slotW + slotW / 2;
        const x2 = padL + r * slotW + slotW / 2;
        const topY = yOf(waterH);
        return (
          <g>
            <rect
              x={x1}
              y={topY}
              width={Math.max(0, x2 - x1)}
              height={Math.max(0, baseLineY - topY)}
              fill={`url(#${uid}-water-hatch)`}
              stroke={palette.accentWater}
              strokeWidth="1.4"
              strokeDasharray="5 3"
            />
            <text
              x={(x1 + x2) / 2}
              y={Math.max(padTop + 12, topY - 5)}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill={palette.accentWater}
              className="font-mono-code"
            >
              h={waterH} × w={r - l}
            </text>
          </g>
        );
      })() : null}

      {/* Histogram best rectangle overlay */}
      {data.mode === "histogram" && data.histogramSpan ? (() => {
        const sp = data.histogramSpan;
        const x1 = padL + sp.left * slotW + (slotW - barW) / 2;
        const x2 = padL + sp.right * slotW + (slotW + barW) / 2;
        const topY = yOf(sp.height);
        return (
          <rect
            x={x1 - 2}
            y={topY - 1}
            width={Math.max(barW, x2 - x1 + 4)}
            height={Math.max(0, baseLineY - topY + 1)}
            rx="3"
            fill={palette.accentPrimary}
            fillOpacity="0.16"
            stroke={palette.accentPrimary}
            strokeWidth="2"
            strokeDasharray="5 3"
          />
        );
      })() : null}

      {/* Individual columns + trapped water */}
      {data.values.map((val, i) => {
        const cx = padL + i * slotW + slotW / 2;
        const x = cx - barW / 2;
        const barTop = yOf(val);
        const barHeight = Math.max(2, baseLineY - barTop);
        const waterVol = data.waterOverlay?.water[i] ?? 0;
        const waterTop = yOf(val + waterVol);
        const waterH = Math.max(0, barTop - waterTop);
        const isL = data.highlightLeft === i;
        const isR = data.highlightRight === i;

        return (
          <g
            key={i}
            onMouseEnter={() => onHoverEntity?.(`bar-${i}`)}
            onMouseLeave={() => onHoverEntity?.(null)}
          >
            <title>
              {`idx=${i}, value=${val}${waterVol > 0 ? `, trapped=${waterVol}` : ""}${
                data.mode === "temperatures" && data.nextWarmer[i] !== null
                  ? `, wait=${data.nextWarmer[i]! - i}d`
                  : ""
              }`}
            </title>

            {/* Water column above bar */}
            {waterVol > 0 ? (
              <g>
                <rect
                  x={x}
                  y={waterTop}
                  width={barW}
                  height={waterH}
                  rx="2"
                  fill={`url(#${uid}-water-hatch)`}
                  stroke={palette.accentWater}
                  strokeWidth="1.2"
                />
                {waterH >= 14 ? (
                  <text
                    x={cx}
                    y={waterTop + waterH / 2 + 3.5}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill={palette.inkPrimary}
                    className="font-mono-code"
                  >
                    +{waterVol}
                  </text>
                ) : null}
              </g>
            ) : null}

            {/* Solid ceramic elevation bar */}
            <rect
              x={x}
              y={barTop}
              width={barW}
              height={barHeight}
              rx="2"
              fill={
                isL
                  ? palette.accentPrimary
                  : isR
                    ? palette.accentCompare
                    : palette.isoCeramicDark
              }
              stroke={
                isL
                  ? palette.accentPrimaryHover
                  : isR
                    ? palette.accentCompareInk
                    : palette.borderControl
              }
              strokeWidth={isL || isR ? 1.8 : 1}
            />

            {/* Value label */}
            <text
              x={cx}
              y={barTop > padTop + 14 ? (waterVol > 0 ? waterTop - 4 : barTop - 4) : barTop + 13}
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill={
                barTop > padTop + 14
                  ? palette.inkPrimary
                  : isL
                    ? palette.accentPrimaryInk
                    : isR
                      ? getCompareInk(palette, theme)
                      : palette.inkPrimary
              }
              className="font-mono-code"
            >
              {val}
            </text>

            {/* Index label */}
            <text
              x={cx}
              y={baseLineY + 14}
              textAnchor="middle"
              fontSize="10"
              fill={palette.inkSecondary}
              className="font-mono-code"
            >
              {i}
            </text>

            {/* Caliper non-color pointer markers */}
            {isL ? (
              <text x={cx} y={baseLineY + 29} textAnchor="middle" fontSize="10" fontWeight="700" fill={palette.accentPrimary} className="font-mono-code">
                ◆L
              </text>
            ) : isR ? (
              <text x={cx} y={baseLineY + 29} textAnchor="middle" fontSize="10" fontWeight="700" fill={palette.accentCompareInk} className="font-mono-code">
                ▲R
              </text>
            ) : null}
          </g>
        );
      })}

      {/* Next-warmer jump arcs for daily-temperatures-stack */}
      {data.mode === "temperatures"
        ? data.nextWarmer.map((targetIdx, i) => {
            if (targetIdx === null || targetIdx <= i) return null;
            const x1 = padL + i * slotW + slotW / 2;
            const x2 = padL + targetIdx * slotW + slotW / 2;
            const topY = Math.min(yOf(data.values[i] ?? 0), yOf(data.values[targetIdx] ?? 0)) - 10;
            const arcLift = Math.max(14, topY - 12 - (targetIdx - i) * 3);
            const midX = (x1 + x2) / 2;
            return (
              <g key={`arc-${i}`}>
                <path
                  d={`M ${x1} ${topY} Q ${midX} ${Math.max(24, arcLift)} ${x2} ${topY}`}
                  fill="none"
                  stroke={palette.accentCompareInk}
                  strokeWidth="1.25"
                  strokeDasharray="4 3"
                  markerEnd={`url(#${uid}-arc-arrow)`}
                />
                <rect x={midX - 11} y={Math.max(18, (topY + Math.max(24, arcLift)) / 2 - 7)} width="22" height="12" rx="3" fill={palette.bgSurface} />
                <text
                  x={midX}
                  y={Math.max(27, (topY + Math.max(24, arcLift)) / 2 + 2)}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill={palette.accentCompareInk}
                  className="font-mono-code"
                >
                  +{targetIdx - i}d
                </text>
              </g>
            );
          })
        : null}

      {/* Baseline */}
      <line x1={padL} y1={baseLineY} x2={SVG_W - padR} y2={baseLineY} stroke={palette.borderControl} strokeWidth="1.5" />
    </svg>
  );
}

function BinaryTreeSvg({
  problem,
  sceneModel,
  palette,
  uid,
  onHoverEntity,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  uid: string;
  onHoverEntity?: ((id: string | null) => void) | undefined;
}) {
  const layout = useMemo(() => {
    const vals = extractTreeValues(problem, sceneModel);
    return layoutTidyTree(vals);
  }, [problem, sceneModel]);

  const nodeMap = useMemo(() => new Map(layout.nodes.map((n) => [n.index, n])), [layout.nodes]);
  const activeVals = useMemo(() => {
    const s = new Set<string>();
    sceneModel?.scalars.forEach((sc) => {
      if (sc.numericVal !== null) s.add(String(sc.numericVal));
    });
    return s;
  }, [sceneModel]);

  const depths = useMemo(() => {
    const uniq = new Set<number>();
    layout.nodes.forEach((n) => uniq.add(n.depth));
    return [...uniq].sort((a, b) => a - b);
  }, [layout.nodes]);

  const hasChild = useMemo(() => new Set(layout.edges.map((e) => e.from)), [layout.edges]);

  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.binary_tree}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("binary_tree", problem)}</desc>

      {/* Depth tier guides */}
      {depths.map((d) => {
        const y = 44 + d * 62;
        return (
          <g key={d}>
            <line x1={38} y1={y} x2={layout.width - 20} y2={y} stroke={palette.stageGridStroke} strokeDasharray="4 4" />
            <text x={14} y={y + 4} fontSize="10" fill={palette.inkMuted} className="font-mono-code">
              d{d}
            </text>
          </g>
        );
      })}

      {/* Smooth parent -> child edges */}
      {layout.edges.map((e) => {
        const from = nodeMap.get(e.from);
        const to = nodeMap.get(e.to);
        if (!from || !to) return null;
        const isLeft = to.index === from.index * 2 + 1;
        const midY = (from.y + to.y) / 2;
        return (
          <g key={`${e.from}-${e.to}`}>
            <path
              d={`M ${from.x} ${from.y + 18} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${to.y - 18}`}
              fill="none"
              stroke={palette.borderControl}
              strokeWidth="1.6"
            />
            <rect x={(from.x + to.x) / 2 - 7} y={midY - 7} width="14" height="12" rx="3" fill={palette.bgSurface} />
            <text
              x={(from.x + to.x) / 2}
              y={midY + 2}
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill={palette.inkMuted}
              className="font-mono-code"
            >
              {isLeft ? "L" : "R"}
            </text>
          </g>
        );
      })}

      {/* Tree nodes */}
      {layout.nodes.map((node) => {
        const isRoot = node.index === 0;
        const isLeaf = !hasChild.has(node.index);
        const isLit = activeVals.has(node.label);
        return (
          <g
            key={node.id}
            transform={`translate(${node.x}, ${node.y})`}
            onMouseEnter={() => onHoverEntity?.(node.id)}
            onMouseLeave={() => onHoverEntity?.(null)}
          >
            <title>{`node[${node.index}] = ${node.label} (depth=${node.depth}${isRoot ? ", root" : isLeaf ? ", leaf" : ""})`}</title>
            {isRoot || isLeaf ? (
              <circle
                r="22"
                fill="none"
                stroke={isRoot ? palette.accentPrimary : palette.accentSuccess}
                strokeWidth="1.2"
                strokeDasharray={isRoot ? undefined : "3 3"}
              />
            ) : null}
            <circle
              r="18"
              fill={isLit ? palette.accentPrimary : palette.bgSurface}
              stroke={isRoot ? palette.accentPrimary : isLeaf ? palette.accentSuccess : palette.borderControl}
              strokeWidth="2"
            />
            <text
              y="4"
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill={isLit ? palette.accentPrimaryInk : palette.inkPrimary}
              className="font-mono-code"
            >
              {truncateLabel(node.label, 5)}
            </text>
            <text y="32" textAnchor="middle" fontSize="9" fill={palette.inkMuted} className="font-mono-code">
              {isRoot ? "ROOT" : isLeaf ? "LEAF ✓" : `[${node.index}]`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function TrieDagSvg({
  problem,
  sceneModel,
  palette,
  theme,
  uid,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  theme: "light" | "dark";
  uid: string;
}) {
  const trie = useMemo(() => extractTrieEdges(problem, sceneModel), [problem, sceneModel]);
  const nodeMap = useMemo(() => new Map(trie.nodes.map((n) => [n.id, n])), [trie.nodes]);
  const maxDepth = Math.max(1, ...trie.nodes.map((n) => n.depth));
  const h = Math.max(210, 68 + maxDepth * 48);
  const ok = getSuccessFillAndInk(palette, theme);

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.trie_dag}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("trie_dag", problem)}</desc>

      <text x="16" y="18" fontSize="10" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
        {`QUERY: "${trie.queries[0] ?? ""}" · SHARED WORDS: ${trie.words.slice(0, 4).join(", ")}`}
      </text>

      {trie.edges.map((e) => {
        const from = nodeMap.get(e.from);
        const to = nodeMap.get(e.to);
        if (!from || !to) return null;
        return (
          <line
            key={`${e.from}->${e.to}`}
            x1={from.x}
            y1={from.y + 13}
            x2={to.x}
            y2={to.y - 13}
            stroke={e.isMatched ? palette.accentPrimary : palette.borderControl}
            strokeWidth={e.isMatched ? 2.2 : 1.2}
            strokeDasharray={e.isMatched ? undefined : "4 3"}
          />
        );
      })}

      {trie.nodes.map((n) => (
        <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
          <title>{`prefix="${n.prefix || "∅"}"${n.isWord ? " (terminal word ✓)" : ""}`}</title>
          {n.isWord ? (
            <circle r="17" fill="none" stroke={ok.stroke} strokeWidth="1.4" />
          ) : null}
          <circle
            r="13"
            fill={n.isWord ? ok.fill : n.isMatched ? palette.accentPrimary : palette.bgSurface}
            stroke={n.isWord ? ok.stroke : n.isMatched ? palette.accentPrimaryHover : palette.borderControl}
            strokeWidth="1.6"
          />
          <text
            y="4"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill={n.isWord ? ok.ink : n.isMatched ? palette.accentPrimaryInk : palette.inkPrimary}
            className="font-mono-code"
          >
            {n.char}
          </text>
        </g>
      ))}
    </svg>
  );
}

function LinkedListSvg({
  problem,
  sceneModel,
  palette,
  uid,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  uid: string;
}) {
  const ll = useMemo(
    () => extractLinkedListNodes(problem.examples?.[0]?.input, sceneModel),
    [problem.examples, sceneModel]
  );
  const hasSecondary = ll.secondaryNodes.length > 0;
  const h = hasSecondary ? 230 : 170;

  const renderChain = (
    items: typeof ll.nodes,
    rowY: number,
    chainLabel: string,
    showTags: boolean
  ) => {
    const count = Math.min(items.length, 7);
    const boxW = 66;
    const gap = 22;
    const startX = Math.max(24, (SVG_W - (count * (boxW + gap) + 46)) / 2);

    return (
      <g key={chainLabel}>
        <text x={startX} y={rowY - 26} fontSize="10" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
          {chainLabel}
        </text>
        {items.slice(0, count).map((node, i) => {
          const x = startX + i * (boxW + gap);
          const tags = showTags ? ll.pointerTags.filter((p) => p.index === i) : [];
          return (
            <g key={node.id}>
              <title>{`${chainLabel} node[${i}] = ${node.label}`}</title>
              {tags.length > 0 ? (
                <text
                  x={x + boxW / 2}
                  y={rowY - 8}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill={tags[0]!.role === "prev" ? palette.accentCompareInk : palette.accentPrimary}
                  className="font-mono-code"
                >
                  {tags.map((t) => `${t.varName}↓`).join(" ")}
                </text>
              ) : null}

              {/* Split [ data | next ] node chamber */}
              <rect
                x={x}
                y={rowY}
                width={boxW}
                height="38"
                rx="6"
                fill={palette.bgSurface}
                stroke={tags.length > 0 ? palette.accentPrimary : palette.borderControl}
                strokeWidth={tags.length > 0 ? 2 : 1.4}
              />
              <line x1={x + boxW - 18} y1={rowY} x2={x + boxW - 18} y2={rowY + 38} stroke={palette.borderSubtle} />
              <text x={x + (boxW - 18) / 2} y={rowY + 23} textAnchor="middle" fontSize="12" fontWeight="700" fill={palette.inkPrimary} className="font-mono-code">
                {truncateLabel(node.label, 5)}
              </text>
              <circle cx={x + boxW - 9} cy={rowY + 19} r="3.2" fill={palette.accentPrimary} />

              {/* Forward arrow */}
              {i < count - 1 ? (
                <line
                  x1={x + boxW - 5}
                  y1={rowY + 19}
                  x2={x + boxW + gap - 2}
                  y2={rowY + 19}
                  stroke={palette.accentPrimary}
                  strokeWidth="1.8"
                  markerEnd={`url(#${uid}-ll-arrow)`}
                />
              ) : (
                <g>
                  <line
                    x1={x + boxW - 5}
                    y1={rowY + 19}
                    x2={x + boxW + 12}
                    y2={rowY + 19}
                    stroke={palette.borderControl}
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                  <rect
                    x={x + boxW + 14}
                    y={rowY + 8}
                    width="36"
                    height="22"
                    rx="4"
                    fill={palette.bgInset}
                    stroke={palette.borderControl}
                    strokeDasharray="3 2"
                  />
                  <text x={x + boxW + 32} y={rowY + 23} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
                    None
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>
    );
  };

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.linked_list}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("linked_list", problem)}</desc>
      <defs>
        <marker id={`${uid}-ll-arrow`} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" fill={palette.accentPrimary} />
        </marker>
      </defs>

      {renderChain(ll.nodes, hasSecondary ? 56 : 70, hasSecondary ? "LIST A (sorted)" : "LINKED NODE CHAIN", true)}
      {hasSecondary ? renderChain(ll.secondaryNodes, 148, "LIST B (sorted)", false) : null}

      {ll.hasCycle ? (
        <text x={SVG_W / 2} y={h - 14} textAnchor="middle" fontSize="11" fontWeight="700" fill={palette.accentDangerInk} className="font-mono-code">
          × CYCLE DETECTED IN POINTER CHAIN
        </text>
      ) : null}
    </svg>
  );
}

function Matrix2dDpSvg({
  problem,
  sceneModel,
  palette,
  theme,
  uid,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  theme: "light" | "dark";
  uid: string;
}) {
  const grid = useMemo(() => extractDpGrid(problem, sceneModel), [problem, sceneModel]);
  const cellW = Math.min(58, Math.max(38, Math.floor((SVG_W - 140) / Math.max(1, grid.cols))));
  const cellH = 34;
  const startX = Math.max(58, Math.floor((SVG_W - grid.cols * cellW) / 2));
  const startY = 44;
  const h = Math.max(180, startY + grid.rows * cellH + 34);
  const ok = getSuccessFillAndInk(palette, theme);

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.matrix_2d_dp}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("matrix_2d_dp", problem)}</desc>
      <defs>
        <marker id={`${uid}-dep-arrow`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 z" fill={palette.accentCompareInk} />
        </marker>
      </defs>

      <text x={startX} y="16" fontSize="10" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
        {grid.mode === "islands"
          ? `CONNECTED LAND CLUSTERS: ${grid.clusterCount} · WATER = 0`
          : `2D DP MATRIX (${grid.rows}×${grid.cols}) · ARROWS SHOW ANCESTOR DEPENDENCIES`}
      </text>

      {/* Column headers */}
      {grid.colHeaders.map((hdr, c) => (
        <text
          key={`ch-${c}`}
          x={startX + c * cellW + cellW / 2}
          y={startY - 8}
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill={palette.inkSecondary}
          className="font-mono-code"
        >
          {hdr}
        </text>
      ))}

      {/* Rows & cells */}
      {grid.cells.map((rowArr, r) => (
        <g key={`row-${r}`}>
          <text
            x={startX - 10}
            y={startY + r * cellH + cellH / 2 + 4}
            textAnchor="end"
            fontSize="11"
            fontWeight="700"
            fill={palette.inkSecondary}
            className="font-mono-code"
          >
            {grid.rowHeaders[r] ?? `r${r}`}
          </text>
          {rowArr.map((cell) => {
            const x = startX + cell.col * cellW;
            const y = startY + cell.row * cellH;
            const fill =
              grid.mode === "islands"
                ? cell.isLand
                  ? cell.clusterId % 2 === 1
                    ? ok.fill
                    : palette.accentPrimary
                  : palette.bgInset
                : cell.isActive
                  ? palette.accentPrimary
                  : palette.bgSurface;
            const textFill =
              grid.mode === "islands" && cell.isLand
                ? cell.clusterId % 2 === 1
                  ? ok.ink
                  : palette.accentPrimaryInk
                : cell.isActive
                  ? palette.accentPrimaryInk
                  : palette.inkPrimary;
            return (
              <g key={`${cell.row}-${cell.col}`}>
                <title>{`(${cell.row}, ${cell.col}) = ${cell.value}`}</title>
                <rect
                  x={x + 1}
                  y={y + 1}
                  width={cellW - 2}
                  height={cellH - 2}
                  rx="4"
                  fill={fill}
                  stroke={cell.isActive ? palette.accentPrimaryHover : palette.borderControl}
                  strokeWidth={cell.isActive ? 2.2 : 1}
                  strokeDasharray={grid.mode === "islands" && !cell.isLand ? "3 3" : undefined}
                />
                <text
                  x={x + cellW / 2}
                  y={y + cellH / 2 + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={textFill}
                  className="font-mono-code"
                >
                  {grid.mode === "islands" && !cell.isLand ? "·" : cell.value}
                </text>
              </g>
            );
          })}
        </g>
      ))}

      {/* Dependency arrows */}
      {grid.deps.map((d, idx) => {
        const x1 = startX + d.fromCol * cellW + cellW / 2;
        const y1 = startY + d.fromRow * cellH + cellH / 2;
        const x2 = startX + d.toCol * cellW + cellW / 2;
        const y2 = startY + d.toRow * cellH + cellH / 2;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const sx = x1 + (dx / len) * 14;
        const sy = y1 + (dy / len) * 14;
        const ex = x2 - (dx / len) * 15;
        const ey = y2 - (dy / len) * 15;
        return (
          <line
            key={`dep-${idx}`}
            x1={sx}
            y1={sy}
            x2={ex}
            y2={ey}
            stroke={palette.accentCompareInk}
            strokeWidth="2"
            strokeDasharray="4 2"
            markerEnd={`url(#${uid}-dep-arrow)`}
          />
        );
      })}
    </svg>
  );
}

function GraphTopologySvg({
  problem,
  sceneModel,
  palette,
  uid,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  uid: string;
}) {
  const graph = useMemo(() => extractGraphTopology(problem, sceneModel), [problem, sceneModel]);
  const nodeMap = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);
  const visitedSet = useMemo(() => new Set(graph.visited), [graph.visited]);
  const isDirected = problem.id === "course-schedule-cycle";

  return (
    <svg
      viewBox={`0 0 ${SVG_W} 256`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.graph_topology}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("graph_topology", problem)}</desc>
      <defs>
        <marker id={`${uid}-g-arrow`} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" fill={palette.borderControl} />
        </marker>
        <marker id={`${uid}-g-cycle`} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" fill={palette.accentDangerInk} />
        </marker>
      </defs>

      {graph.edges.map((e, i) => {
        const from = nodeMap.get(e.from);
        const to = nodeMap.get(e.to);
        if (!from || !to) return null;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const r = 21;
        return (
          <line
            key={`${e.from}-${e.to}-${i}`}
            x1={from.x + (dx / dist) * r}
            y1={from.y + (dy / dist) * r}
            x2={to.x - (dx / dist) * (isDirected ? r + 3 : r)}
            y2={to.y - (dy / dist) * (isDirected ? r + 3 : r)}
            stroke={e.isCycle ? palette.accentDangerInk : palette.borderControl}
            strokeWidth={e.isCycle ? 2.2 : 1.5}
            strokeDasharray={e.isCycle ? "5 3" : undefined}
            markerEnd={isDirected ? `url(#${uid}-${e.isCycle ? "g-cycle" : "g-arrow"})` : undefined}
          />
        );
      })}

      {graph.nodes.map((node) => {
        const isVisited = visitedSet.has(node.label) || visitedSet.has(node.id);
        return (
          <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
            <title>{`${node.label} (${isDirected ? `indegree=${node.indegree}` : `BFS layer=${node.layer}`})`}</title>
            <circle
              r="20"
              fill={isVisited ? palette.accentPrimary : palette.bgSurface}
              stroke={isVisited ? palette.accentPrimaryHover : palette.borderControl}
              strokeWidth="2"
            />
            <text
              y="4"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill={isVisited ? palette.accentPrimaryInk : palette.inkPrimary}
              className="font-mono-code"
            >
              {truncateLabel(node.label, 5)}
            </text>
            <text y="32" textAnchor="middle" fontSize="9.5" fill={palette.inkMuted} className="font-mono-code">
              {isDirected ? `in:${node.indegree}` : `d:${node.layer}`}
            </text>
          </g>
        );
      })}

      {/* Queue / Visited status ribbon */}
      <g transform="translate(16, 224)">
        <rect width={SVG_W - 32} height="24" rx="5" fill={palette.bgInset} stroke={palette.borderSubtle} />
        <text x="10" y="16" fontSize="10" fontWeight="700" fill={palette.inkPrimary} className="font-mono-code">
          {`QUEUE: [${graph.queue.join(", ")}]   ·   VISITED: [${graph.visited.join(" → ")}]${graph.hasCycle ? "   ·   × CYCLE" : "   ·   ✓ ACYCLIC"}`}
        </text>
      </g>
    </svg>
  );
}

function HeapPyramidSvg({
  problem,
  sceneModel,
  palette,
  uid,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  uid: string;
}) {
  const heap = useMemo(
    () => extractHeapLevels(extractProblemHeapValues(problem, sceneModel)),
    [problem, sceneModel]
  );
  const nodeMap = useMemo(() => new Map(heap.nodes.map((n) => [n.index, n])), [heap.nodes]);
  const maxY = Math.max(120, ...heap.nodes.map((n) => n.y));
  const arrayY = maxY + 46;
  const h = arrayY + 48;

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.heap_pyramid}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("heap_pyramid", problem)}</desc>

      <text x="16" y="18" fontSize="10" fontWeight="700" fill={heap.isMinHeap ? palette.accentSuccess : palette.accentCompareInk} className="font-mono-code">
        {heap.isMinHeap ? "✓ VALID MIN-HEAP ORDER (parent ≤ children)" : "↻ SIFT REQUIRED (heap order pending)"}
      </text>

      {heap.edges.map((e) => {
        const from = nodeMap.get(e.from);
        const to = nodeMap.get(e.to);
        if (!from || !to) return null;
        return (
          <line
            key={`${e.from}-${e.to}`}
            x1={from.x}
            y1={from.y + 16}
            x2={to.x}
            y2={to.y - 16}
            stroke={palette.borderControl}
            strokeWidth="1.5"
          />
        );
      })}

      {heap.nodes.map((node) => (
        <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
          <title>{`heap[${node.index}] = ${node.value}${node.index === 0 ? " (min root)" : ""}`}</title>
          <circle
            r="17"
            fill={node.index === 0 ? palette.accentPrimary : palette.bgSurface}
            stroke={node.index === 0 ? palette.accentPrimaryHover : palette.borderControl}
            strokeWidth="1.8"
          />
          <text
            y="4"
            textAnchor="middle"
            fontSize="11.5"
            fontWeight="700"
            fill={node.index === 0 ? palette.accentPrimaryInk : palette.inkPrimary}
            className="font-mono-code"
          >
            {node.label}
          </text>
          <text y="29" textAnchor="middle" fontSize="9" fill={palette.inkMuted} className="font-mono-code">
            {node.index === 0 ? "MIN [0]" : `[${node.index}]`}
          </text>
        </g>
      ))}

      {/* Backing array strip */}
      <g transform={`translate(24, ${arrayY - 12})`}>
        <text x="0" y="0" fontSize="9.5" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
          BACKING ARRAY
        </text>
        {heap.array.slice(0, 12).map((val, i) => {
          const x = i * 44;
          return (
            <g key={`arr-${i}`} transform={`translate(${x}, 6)`}>
              <rect
                width="38"
                height="26"
                rx="4"
                fill={i === 0 ? palette.accentPrimary : palette.bgInset}
                stroke={i === 0 ? palette.accentPrimaryHover : palette.borderControl}
              />
              <text
                x="19"
                y="17"
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill={i === 0 ? palette.accentPrimaryInk : palette.inkPrimary}
                className="font-mono-code"
              >
                {val}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

function IntervalsTimelineSvg({
  problem,
  palette,
  theme,
  uid,
}: {
  problem: WorkbenchProblem;
  palette: ThemeColorTokens;
  theme: "light" | "dark";
  uid: string;
}) {
  const data = useMemo(() => extractIntervalTracks(extractProblemIntervals(problem)), [problem]);
  const laneCount = Math.max(1, ...data.tracks.map((t) => t.trackIndex + 1));
  const laneH = 26;
  const startY = 36;
  const mergedY = startY + laneCount * laneH + 28;
  const h = mergedY + 46;
  const padL = 32;
  const padR = 32;
  const span = Math.max(1, data.maxX - data.minX);
  const xOf = (v: number) => padL + ((v - data.minX) / span) * (SVG_W - padL - padR);
  const ok = getSuccessFillAndInk(palette, theme);

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.intervals_timeline}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("intervals_timeline", problem)}</desc>

      <text x={padL} y="16" fontSize="10" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
        INPUT INTERVALS (◆ = overlapping, solid = disjoint)
      </text>

      {/* Axis ticks */}
      {[0, 0.25, 0.5, 0.75, 1].map((f) => {
        const val = Math.round(data.minX + span * f);
        const x = padL + f * (SVG_W - padL - padR);
        return (
          <g key={f}>
            <line x1={x} y1={startY - 6} x2={x} y2={mergedY + 26} stroke={palette.stageGridStroke} strokeDasharray="3 4" />
            <text x={x} y={mergedY + 38} textAnchor="middle" fontSize="10" fill={palette.inkMuted} className="font-mono-code">
              {val}
            </text>
          </g>
        );
      })}

      {/* Original tracks */}
      {data.tracks.map((iv) => {
        const x1 = xOf(iv.start);
        const x2 = Math.max(x1 + 26, xOf(iv.end));
        const y = startY + iv.trackIndex * laneH;
        return (
          <g key={iv.id}>
            <title>{`[${iv.start}, ${iv.end}]${iv.overlaps ? " (overlaps neighbor)" : " (disjoint)"}`}</title>
            <rect
              x={x1}
              y={y}
              width={Math.min(SVG_W - padR - x1, x2 - x1)}
              height="20"
              rx="4"
              fill={iv.overlaps ? palette.accentCompare : palette.accentPrimary}
              fillOpacity="0.22"
              stroke={iv.overlaps ? palette.accentCompareInk : palette.accentPrimary}
              strokeWidth="1.6"
              strokeDasharray={iv.overlaps ? "5 3" : undefined}
            />
            <text
              x={(x1 + Math.min(SVG_W - padR, x2)) / 2}
              y={y + 14}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill={palette.inkPrimary}
              className="font-mono-code"
            >
              {`${iv.overlaps ? "◆" : ""}[${iv.start},${iv.end}]`}
            </text>
          </g>
        );
      })}

      {/* Merged hulls */}
      <text x={padL} y={mergedY - 8} fontSize="10" fontWeight="700" fill={ok.stroke} className="font-mono-code">
        ✓ COALESCED MERGED HULLS ({data.merged.length})
      </text>
      {data.merged.map((m, idx) => {
        const x1 = xOf(m.start);
        const x2 = Math.max(x1 + 32, xOf(m.end));
        return (
          <g key={`m-${idx}`}>
            <title>{`merged [${m.start}, ${m.end}] from ${m.sourceCount} span(s)`}</title>
            <rect
              x={x1}
              y={mergedY}
              width={Math.min(SVG_W - padR - x1, x2 - x1)}
              height="22"
              rx="5"
              fill={ok.fill}
              stroke={ok.stroke}
              strokeWidth="1.4"
            />
            <text
              x={(x1 + Math.min(SVG_W - padR, x2)) / 2}
              y={mergedY + 15}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill={ok.ink}
              className="font-mono-code"
            >
              {`[${m.start},${m.end}]${m.sourceCount > 1 ? ` ×${m.sourceCount}` : ""}`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function BitwiseRegisterSvg({
  problem,
  sceneModel,
  palette,
  theme,
  uid,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  theme: "light" | "dark";
  uid: string;
}) {
  const reg = useMemo(
    () => extractBitRegisters(extractProblemBitNums(problem, sceneModel)),
    [problem, sceneModel]
  );
  const bitCount = reg.xorResult.bits.length;
  const cellW = Math.min(44, Math.max(24, Math.floor((SVG_W - 180) / Math.max(1, bitCount))));
  const gridX = 140;
  const rowH = 28;
  const startY = 34;
  const resultY = startY + reg.rows.length * rowH + 14;
  const h = resultY + 42;
  const ok = getSuccessFillAndInk(palette, theme);

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.bitwise_register}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("bitwise_register", problem)}</desc>

      {/* Bit power headers */}
      {reg.xorResult.bits.map((_, bIdx) => {
        const pow = bitCount - 1 - bIdx;
        return (
          <text
            key={`pow-${bIdx}`}
            x={gridX + bIdx * cellW + cellW / 2 - 2}
            y="22"
            textAnchor="middle"
            fontSize="9.5"
            fill={palette.inkMuted}
            className="font-mono-code"
          >
            {`2^${pow}`}
          </text>
        );
      })}

      {/* Input rows */}
      {reg.rows.map((row, rIdx) => {
        const y = startY + rIdx * rowH;
        return (
          <g key={row.label}>
            <text x="16" y={y + 17} fontSize="11" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
              {`${row.label} = ${row.value}`}
            </text>
            {row.bits.map((bit, bIdx) => (
              <g key={`${rIdx}-${bIdx}`} transform={`translate(${gridX + bIdx * cellW}, ${y})`}>
                <rect
                  width={cellW - 4}
                  height="22"
                  rx="4"
                  fill={bit === 1 ? palette.accentPrimary : palette.bgInset}
                  stroke={bit === 1 ? palette.accentPrimaryHover : palette.borderControl}
                  strokeDasharray={bit === 0 ? "2 2" : undefined}
                />
                <text
                  x={(cellW - 4) / 2}
                  y="15"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={bit === 1 ? palette.accentPrimaryInk : palette.inkMuted}
                  className="font-mono-code"
                >
                  {bit}
                </text>
              </g>
            ))}
          </g>
        );
      })}

      {/* XOR Divider */}
      <line x1="16" y1={resultY - 8} x2={gridX + bitCount * cellW} y2={resultY - 8} stroke={palette.accentSuccess} strokeWidth="2" />

      {/* Result row */}
      <g transform={`translate(0, ${resultY})`}>
        <text x="16" y="18" fontSize="11.5" fontWeight="700" fill={ok.stroke} className="font-mono-code">
          {`⊕ XOR = ${reg.xorResult.value} ✓`}
        </text>
        {reg.xorResult.bits.map((bit, bIdx) => (
          <g key={`res-${bIdx}`} transform={`translate(${gridX + bIdx * cellW}, 0)`}>
            <rect
              width={cellW - 4}
              height="24"
              rx="4"
              fill={bit === 1 ? ok.fill : palette.bgInset}
              stroke={bit === 1 ? ok.stroke : palette.borderControl}
              strokeWidth="1.6"
            />
            <text
              x={(cellW - 4) / 2}
              y="16"
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill={bit === 1 ? ok.ink : palette.inkMuted}
              className="font-mono-code"
            >
              {bit}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}

function StackQueuePipeSvg({
  problem,
  sceneModel,
  palette,
  uid,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  uid: string;
}) {
  const state = useMemo(() => extractBracketPipe(problem, sceneModel), [problem, sceneModel]);
  const cellW = Math.min(44, Math.max(28, Math.floor(390 / Math.max(1, state.chars.length))));
  const startX = 24;
  const rowY = 66;
  const tubeX = 486;
  const h = 216;

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.stack_queue_pipe}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("stack_queue_pipe", problem)}</desc>

      <text x={startX} y="24" fontSize="10" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
        {`TOKEN SCAN (cursor i=${state.activeIdx}) · ${state.isValid ? "✓ VALID SO FAR" : "× MISMATCH"}`}
      </text>

      {/* Matched pair arcs below */}
      {state.matchedPairs.map(([openI, closeI], idx) => {
        const x1 = startX + openI * cellW + cellW / 2 - 2;
        const x2 = startX + closeI * cellW + cellW / 2 - 2;
        const depth = Math.max(18, (closeI - openI) * 14);
        return (
          <path
            key={`mp-${idx}`}
            d={`M ${x1} ${rowY + 34} Q ${(x1 + x2) / 2} ${Math.min(h - 14, rowY + 34 + depth)} ${x2} ${rowY + 34}`}
            fill="none"
            stroke={palette.accentSuccess}
            strokeWidth="1.8"
          />
        );
      })}

      {/* Token slots */}
      {state.chars.map((ch, i) => {
        const x = startX + i * cellW;
        const isActive = i === state.activeIdx;
        const isDone = i < state.activeIdx;
        return (
          <g key={`ch-${i}`} transform={`translate(${x}, ${rowY})`}>
            <rect
              width={cellW - 4}
              height="34"
              rx="6"
              fill={isActive ? palette.accentPrimary : isDone ? palette.bgInset : palette.bgSurface}
              stroke={isActive ? palette.accentPrimaryHover : palette.borderControl}
              strokeWidth={isActive ? 2 : 1.2}
            />
            <text
              x={(cellW - 4) / 2}
              y="22"
              textAnchor="middle"
              fontSize="14"
              fontWeight="700"
              fill={isActive ? palette.accentPrimaryInk : palette.inkPrimary}
              className="font-mono-code"
            >
              {ch}
            </text>
            <text x={(cellW - 4) / 2} y="-7" textAnchor="middle" fontSize="9" fill={palette.inkMuted} className="font-mono-code">
              {isActive ? "▼" : i}
            </text>
          </g>
        );
      })}

      {/* Vertical open-top LIFO Stack Tube */}
      <g transform={`translate(${tubeX}, 26)`}>
        <text x="58" y="-4" textAnchor="middle" fontSize="10" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
          LIFO STACK
        </text>
        <path d="M 10 8 L 10 156 L 106 156 L 106 8" fill={palette.bgInset} stroke={palette.borderControl} strokeWidth="2.2" />
        {state.stack.length === 0 ? (
          <text x="58" y="88" textAnchor="middle" fontSize="10" fontWeight="700" fill={palette.accentSuccess} className="font-mono-code">
            EMPTY ✓
          </text>
        ) : (
          state.stack.slice(0, 5).map((sym, sIdx) => {
            const boxY = 124 - sIdx * 28;
            const isTop = sIdx === state.stack.length - 1;
            return (
              <g key={`stk-${sIdx}`} transform={`translate(18, ${boxY})`}>
                <rect
                  width="80"
                  height="24"
                  rx="4"
                  fill={isTop ? palette.accentPrimary : palette.bgSurface}
                  stroke={isTop ? palette.accentPrimaryHover : palette.borderControl}
                />
                <text
                  x="40"
                  y="16"
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill={isTop ? palette.accentPrimaryInk : palette.inkPrimary}
                  className="font-mono-code"
                >
                  {isTop ? `${sym} (top)` : sym}
                </text>
              </g>
            );
          })
        )}
      </g>
    </svg>
  );
}

function BacktrackingTreeSvg({
  problem,
  sceneModel,
  palette,
  theme,
  uid,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  theme: "light" | "dark";
  uid: string;
}) {
  const data = useMemo(() => extractBacktrackingBranches(problem, sceneModel), [problem, sceneModel]);
  const nodeMap = useMemo(() => new Map(data.nodes.map((n) => [n.id, n])), [data.nodes]);
  const maxY = Math.max(150, ...data.nodes.map((n) => n.y));
  const h = data.queensBoard ? 228 : maxY + 46;
  const ok = getSuccessFillAndInk(palette, theme);

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.backtracking_tree}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("backtracking_tree", problem)}</desc>

      {data.edges.map((e, i) => {
        const from = nodeMap.get(e.from);
        const to = nodeMap.get(e.to);
        if (!from || !to) return null;
        const mx = (from.x + to.x) / 2;
        const my = (from.y + to.y) / 2;
        const isPruned = to.status === "pruned";
        return (
          <g key={`be-${i}`}>
            <line
              x1={from.x}
              y1={from.y + 14}
              x2={to.x}
              y2={to.y - 14}
              stroke={isPruned ? palette.accentDangerInk : palette.borderControl}
              strokeWidth="1.4"
              strokeDasharray={isPruned ? "4 3" : undefined}
            />
            <rect x={mx - 17} y={my - 7} width="34" height="12" rx="3" fill={palette.bgSurface} />
            <text x={mx} y={my + 2} textAnchor="middle" fontSize="9" fontWeight="700" fill={isPruned ? palette.accentDangerInk : palette.inkSecondary} className="font-mono-code">
              {e.choice}
            </text>
          </g>
        );
      })}

      {data.nodes.map((n) => {
        const isValid = n.status === "valid";
        const isPruned = n.status === "pruned";
        const isActive = n.status === "active";
        return (
          <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
            <title>{`${n.label} (${n.status})`}</title>
            <rect
              x="-24"
              y="-13"
              width="48"
              height="26"
              rx="13"
              fill={
                isValid
                  ? ok.fill
                  : isActive
                    ? palette.accentPrimary
                    : palette.bgSurface
              }
              stroke={
                isValid
                  ? ok.stroke
                  : isPruned
                    ? palette.accentDangerInk
                    : isActive
                      ? palette.accentPrimaryHover
                      : palette.borderControl
              }
              strokeWidth="1.6"
              strokeDasharray={isPruned ? "4 2" : undefined}
            />
            <text
              y="4"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill={isValid ? ok.ink : isActive ? palette.accentPrimaryInk : isPruned ? palette.accentDangerInk : palette.inkPrimary}
              className="font-mono-code"
            >
              {truncateLabel(isValid ? `${n.label}✓` : isPruned ? `${n.label}×` : n.label, 8)}
            </text>
          </g>
        );
      })}

      {/* N-Queens solved chessboard on right */}
      {data.queensBoard ? (() => {
        const n = data.queensBoard.length;
        const size = Math.min(34, Math.floor(156 / Math.max(1, n)));
        const bx = 372;
        const by = 36;
        return (
          <g transform={`translate(${bx}, ${by})`}>
            <text x={(n * size) / 2} y="-12" textAnchor="middle" fontSize="10" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
              {`SAMPLE ${n}×${n} VALID BOARD ✓`}
            </text>
            {data.queensBoard.map((row, r) =>
              row.map((val, c) => (
                <g key={`qb-${r}-${c}`} transform={`translate(${c * size}, ${r * size})`}>
                  <rect
                    width={size}
                    height={size}
                    fill={(r + c) % 2 === 0 ? palette.bgSurface : palette.bgInset}
                    stroke={palette.borderControl}
                    strokeWidth="0.9"
                  />
                  {val === 1 ? (
                    <g>
                      <circle cx={size / 2} cy={size / 2} r={size * 0.36} fill={ok.fill} />
                      <text x={size / 2} y={size / 2 + 5} textAnchor="middle" fontSize={Math.max(12, size * 0.48)} fill={ok.ink}>
                        ♛
                      </text>
                    </g>
                  ) : null}
                </g>
              ))
            )}
          </g>
        );
      })() : null}
    </svg>
  );
}

function Dp1DLatticeSvg({
  problem,
  sceneModel,
  palette,
  theme,
  uid,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  theme: "light" | "dark";
  uid: string;
}) {
  const data = useMemo(() => extract1DDpLattice(problem, sceneModel), [problem, sceneModel]);
  const n = Math.max(1, data.cells.length);
  const cellW = Math.min(48, Math.max(30, Math.floor((SVG_W - 64) / n)));
  const startX = Math.floor((SVG_W - n * cellW) / 2);
  const boxY = 92;
  const h = 172;
  const ok = getSuccessFillAndInk(palette, theme);

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.dp_1d_lattice}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("dp_1d_lattice", problem)}</desc>
      <defs>
        <marker id={`${uid}-dp1-arrow`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 z" fill={palette.accentPrimary} />
        </marker>
      </defs>

      {/* Transition arcs */}
      {data.arcs.map((arc, idx) => {
        const x1 = startX + arc.from * cellW + cellW / 2 - 2;
        const x2 = startX + arc.to * cellW + cellW / 2 - 2;
        const midX = (x1 + x2) / 2;
        const peakY = Math.max(18, boxY - 26 - (idx % 2) * 20 - Math.min(24, (arc.to - arc.from) * 4));
        const strokeCol =
          arc.kind === "take" || arc.kind === "match" ? palette.accentSuccess : palette.accentPrimary;
        return (
          <g key={`arc1-${idx}`}>
            <path
              d={`M ${x1} ${boxY - 2} Q ${midX} ${peakY} ${x2} ${boxY - 2}`}
              fill="none"
              stroke={strokeCol}
              strokeWidth="1.7"
              strokeDasharray={arc.kind === "skip" ? "4 3" : undefined}
              markerEnd={`url(#${uid}-dp1-arrow)`}
            />
            <rect x={midX - 20} y={(peakY + boxY) / 2 - 14} width="40" height="13" rx="3" fill={palette.bgSurface} />
            <text x={midX} y={(peakY + boxY) / 2 - 4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={strokeCol} className="font-mono-code">
              {truncateLabel(arc.label, 7)}
            </text>
          </g>
        );
      })}

      {/* Lattice cells */}
      {data.cells.map((cell) => {
        const x = startX + cell.index * cellW;
        return (
          <g key={`dp1-${cell.index}`} transform={`translate(${x}, ${boxY})`}>
            <title>{`dp[${cell.index}] = ${cell.label} (${cell.inputLabel})`}</title>
            <rect
              width={cellW - 4}
              height="36"
              rx="6"
              fill={cell.active ? palette.accentPrimary : cell.isGoal ? ok.fill : palette.bgSurface}
              stroke={cell.active ? palette.accentPrimaryHover : cell.isGoal ? ok.stroke : palette.borderControl}
              strokeWidth={cell.active || cell.isGoal ? 2 : 1.3}
            />
            <text
              x={(cellW - 4) / 2}
              y="22"
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill={cell.active ? palette.accentPrimaryInk : cell.isGoal ? ok.ink : palette.inkPrimary}
              className="font-mono-code"
            >
              {cell.label}
            </text>
            <text x={(cellW - 4) / 2} y="52" textAnchor="middle" fontSize="9.5" fill={palette.inkSecondary} className="font-mono-code">
              {cell.inputLabel}
            </text>
            <text x={(cellW - 4) / 2} y="65" textAnchor="middle" fontSize="9" fill={palette.inkMuted} className="font-mono-code">
              {`[${cell.index}]`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function SequencePointersSvg({
  problem,
  sceneModel,
  palette,
  theme,
  uid,
  onHoverEntity,
}: {
  problem: WorkbenchProblem;
  sceneModel: StepVisualSceneModel | null;
  palette: ThemeColorTokens;
  theme: "light" | "dark";
  uid: string;
  onHoverEntity?: ((id: string | null) => void) | undefined;
}) {
  const ov = useMemo(() => extractSequenceOverlay(problem, sceneModel), [problem, sceneModel]);
  const n = Math.max(1, ov.cells.length);
  const cellW = Math.min(54, Math.max(30, Math.floor((SVG_W - 64) / n)));
  const startX = Math.floor((SVG_W - n * cellW) / 2);
  const rowY = ov.windowRange ? 68 : 56;
  const h = ov.secondaryCells.length > 0 ? 196 : 138;
  const ok = getSuccessFillAndInk(palette, theme);

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${h}`}
      className="w-full h-auto block"
      role="img"
      aria-labelledby={`${uid}-title ${uid}-desc`}
    >
      <title id={`${uid}-title`}>{stripProseMarkers(`${problem.title} — ${DOMAIN_TOPOLOGY_LABELS.sequence_pointers}`)}</title>
      <desc id={`${uid}-desc`}>{getSvgAriaLabel("sequence_pointers", problem)}</desc>

      <text x="20" y="20" fontSize="10" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
        {`${ov.seqName} [${ov.cells.length}]${ov.targetBadge ? ` · ${ov.targetBadge}` : ""}${
          ov.isBinarySearch ? " · BINARY HALVING RANGE" : ov.isSlidingWindow ? " · ELASTIC WINDOW [L..R]" : ""
        }`}
      </text>

      {/* Binary search / sliding window span bracket */}
      {ov.windowRange ? (() => {
        const lx = startX + ov.windowRange.left * cellW;
        const rx = startX + (ov.windowRange.right + 1) * cellW - 4;
        const spanW = Math.max(cellW - 4, rx - lx);
        return (
          <g>
            <rect
              x={lx - 3}
              y={rowY - 6}
              width={spanW + 6}
              height="48"
              rx="8"
              fill={ov.isBinarySearch ? palette.accentPrimary : palette.accentCompare}
              fillOpacity="0.12"
              stroke={ov.isBinarySearch ? palette.accentPrimary : palette.accentCompareInk}
              strokeWidth="1.6"
              strokeDasharray={ov.isBinarySearch ? "5 3" : undefined}
            />
            <path d={`M ${lx} ${rowY - 12} L ${lx} ${rowY - 18} L ${rx} ${rowY - 18} L ${rx} ${rowY - 12}`} fill="none" stroke={ov.isBinarySearch ? palette.accentPrimary : palette.accentCompareInk} strokeWidth="1.5" />
            <text x={(lx + rx) / 2} y={rowY - 22} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={ov.isBinarySearch ? palette.accentPrimary : palette.accentCompareInk} className="font-mono-code">
              {ov.isBinarySearch ? `search [${ov.windowRange.left}..${ov.windowRange.right}]` : `window [${ov.windowRange.left}..${ov.windowRange.right}]`}
            </text>
          </g>
        );
      })() : null}

      {/* Primary sequence cells */}
      {ov.cells.map((cell) => {
        const x = startX + cell.index * cellW;
        const isA = ov.pointerA?.index === cell.index;
        const isB = ov.pointerB?.index === cell.index;
        const isMid = ov.pointerMid?.index === cell.index;
        return (
          <g
            key={`sc-${cell.index}`}
            transform={`translate(${x}, ${rowY})`}
            onMouseEnter={() => onHoverEntity?.(`cell-${cell.index}`)}
            onMouseLeave={() => onHoverEntity?.(null)}
          >
            <title>{`${ov.seqName}[${cell.index}] = ${cell.label}`}</title>
            <rect
              width={cellW - 4}
              height="36"
              rx="6"
              fill={isMid ? ok.fill : isA ? palette.accentPrimary : isB ? palette.accentCompare : palette.bgSurface}
              stroke={isMid ? ok.stroke : isA ? palette.accentPrimaryHover : isB ? palette.accentCompareInk : palette.borderControl}
              strokeWidth={isA || isB || isMid ? 2 : 1.2}
            />
            <text
              x={(cellW - 4) / 2}
              y="22"
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill={isMid ? ok.ink : isA ? palette.accentPrimaryInk : isB ? getCompareInk(palette, theme) : palette.inkPrimary}
              className="font-mono-code"
            >
              {truncateLabel(cell.label, 5)}
            </text>
            <text x={(cellW - 4) / 2} y="51" textAnchor="middle" fontSize="9.5" fill={palette.inkMuted} className="font-mono-code">
              {`[${cell.index}]`}
            </text>
            {isA ? (
              <text x={(cellW - 4) / 2} y="64" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={palette.accentPrimary} className="font-mono-code">
                {`◆${ov.pointerA!.name}`}
              </text>
            ) : isMid ? (
              <text x={(cellW - 4) / 2} y="64" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={palette.accentSuccess} className="font-mono-code">
                {`◈${ov.pointerMid!.name}`}
              </text>
            ) : isB ? (
              <text x={(cellW - 4) / 2} y="64" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={palette.accentCompareInk} className="font-mono-code">
                {`▲${ov.pointerB!.name}`}
              </text>
            ) : null}

            {/* Median partition cut line */}
            {ov.isMedianPartition && isMid ? (
              <line
                x1={cellW - 2}
                y1="-14"
                x2={cellW - 2}
                y2="48"
                stroke={palette.accentDangerInk}
                strokeWidth="2.2"
                strokeDasharray="4 2"
              />
            ) : null}
          </g>
        );
      })}

      {/* Secondary array (e.g., B in median-two-sorted-hard, queries in prefix sum) */}
      {ov.secondaryCells.length > 0 ? (() => {
        const sCount = ov.secondaryCells.length;
        const sW = Math.min(54, Math.max(38, Math.floor((SVG_W - 100) / Math.max(1, sCount))));
        const sStartX = Math.floor((SVG_W - sCount * sW) / 2);
        return (
          <g transform="translate(0, 146)">
            <text x="20" y="22" fontSize="10" fontWeight="700" fill={palette.inkSecondary} className="font-mono-code">
              {ov.secondaryName ?? "B"}
            </text>
            {ov.secondaryCells.map((sc) => (
              <g key={`sec-${sc.index}`} transform={`translate(${sStartX + sc.index * sW}, 0)`}>
                <rect width={sW - 4} height="30" rx="5" fill={palette.bgInset} stroke={palette.borderControl} />
                <text x={(sW - 4) / 2} y="19" textAnchor="middle" fontSize="11" fontWeight="700" fill={palette.inkPrimary} className="font-mono-code">
                  {truncateLabel(sc.label, 6)}
                </text>
              </g>
            ))}
          </g>
        );
      })() : null}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Main Stage Component
// ---------------------------------------------------------------------------

export function DomainDiagramStage({
  problem,
  sceneModel,
  depth = "standard",
  voice,
  theme,
  onHoverEntity,
  onRunTrace,
}: DomainDiagramStageProps) {
  const rawUid = useId();
  const uid = `dd-${rawUid.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const palette = getVizThemePalette(theme);
  const topology = useMemo(() => classifyDomainTopology(problem), [problem]);
  const captionText = useMemo(
    () => getDepthCaption(topology, problem, depth, voice),
    [topology, problem, depth, voice]
  );

  const renderDiagram = () => {
    switch (topology) {
      case "elevation_bars":
        return <ElevationBarsSvg problem={problem} sceneModel={sceneModel} palette={palette} theme={theme} uid={uid} onHoverEntity={onHoverEntity} />;
      case "binary_tree":
        return <BinaryTreeSvg problem={problem} sceneModel={sceneModel} palette={palette} uid={uid} onHoverEntity={onHoverEntity} />;
      case "trie_dag":
        return <TrieDagSvg problem={problem} sceneModel={sceneModel} palette={palette} theme={theme} uid={uid} />;
      case "linked_list":
        return <LinkedListSvg problem={problem} sceneModel={sceneModel} palette={palette} uid={uid} />;
      case "matrix_2d_dp":
        return <Matrix2dDpSvg problem={problem} sceneModel={sceneModel} palette={palette} theme={theme} uid={uid} />;
      case "graph_topology":
        return <GraphTopologySvg problem={problem} sceneModel={sceneModel} palette={palette} uid={uid} />;
      case "heap_pyramid":
        return <HeapPyramidSvg problem={problem} sceneModel={sceneModel} palette={palette} uid={uid} />;
      case "intervals_timeline":
        return <IntervalsTimelineSvg problem={problem} palette={palette} theme={theme} uid={uid} />;
      case "bitwise_register":
        return <BitwiseRegisterSvg problem={problem} sceneModel={sceneModel} palette={palette} theme={theme} uid={uid} />;
      case "stack_queue_pipe":
        return <StackQueuePipeSvg problem={problem} sceneModel={sceneModel} palette={palette} uid={uid} />;
      case "backtracking_tree":
        return <BacktrackingTreeSvg problem={problem} sceneModel={sceneModel} palette={palette} theme={theme} uid={uid} />;
      case "dp_1d_lattice":
        return <Dp1DLatticeSvg problem={problem} sceneModel={sceneModel} palette={palette} theme={theme} uid={uid} />;
      case "sequence_pointers":
        return <SequencePointersSvg problem={problem} sceneModel={sceneModel} palette={palette} theme={theme} uid={uid} onHoverEntity={onHoverEntity} />;
    }
  };

  return (
    <div
      data-testid="domain-diagram-stage"
      data-topology={topology}
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2.5 overflow-x-hidden"
    >
      {/* Top topology header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 rounded bg-[var(--accent-primary)] px-2 py-0.5 font-mono-code text-[11px] font-bold text-[var(--accent-primary-ink)]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>{DOMAIN_TOPOLOGY_LABELS[topology]}</span>
          </span>
          {sceneModel ? (
            <span className="font-medium text-[var(--ink-primary)] truncate">
              <RichCodeProse text={`L${sceneModel.cleanLine}: ${sceneModel.caption}`} />
            </span>
          ) : (
            <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 font-mono-code text-[10px] font-semibold text-[var(--ink-secondary)]">
              Preview · Example 1
            </span>
          )}
        </div>

        {!sceneModel ? (
          <button
            type="button"
            onClick={onRunTrace}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            <span>Run &amp; Animate</span>
          </button>
        ) : (
          <code className="rounded bg-[var(--bg-inset)] px-2 py-0.5 font-mono-code text-[11px] text-[var(--ink-secondary)] max-w-full truncate">
            {sceneModel.codeLineText.trim() || sceneModel.event}
          </code>
        )}
      </div>

      {/* Main SVG viewport */}
      <div
        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2 overflow-hidden"
        style={{
          backgroundImage: `radial-gradient(${palette.stageGridStroke} 1px, transparent 1px)`,
          backgroundSize: "14px 14px",
        }}
      >
        {renderDiagram()}
      </div>

      {/* Live Hash Map Buckets + Scalar Registers for sequence_pointers when stepping */}
      {topology === "sequence_pointers" && sceneModel ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 space-y-1.5">
            <div className="font-mono-code text-[10px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
              Hash Maps &amp; Lookup Buckets
            </div>
            {sceneModel.dicts.length === 0 ? (
              <p className="text-xs text-[var(--ink-secondary)]">No dictionary state populated on this frame.</p>
            ) : (
              sceneModel.dicts.slice(0, 2).map((d) => (
                <div key={d.key} className="space-y-1">
                  <div className="font-mono-code text-[11px] font-bold text-[var(--accent-latency)]">
                    {d.name} ({d.entries.length} entries)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {d.entries.length === 0 ? (
                      <span className="font-mono-code text-[11px] text-[var(--ink-secondary)]">{"{}"} empty</span>
                    ) : (
                      d.entries.slice(0, 12).map((ent) => (
                        <span
                          key={ent.key}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono-code text-[11px]"
                        >
                          <strong className="text-[var(--ink-primary)]">{ent.key}</strong>
                          <ArrowRight className="h-2.5 w-2.5 text-[var(--ink-secondary)]" aria-hidden="true" />
                          <span className="font-semibold text-[var(--accent-success-ink,var(--accent-success))]">
                            {ent.value}
                          </span>
                        </span>
                      ))
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 space-y-1.5">
            <div className="font-mono-code text-[10px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
              Scalar Registers ({sceneModel.scalars.length})
            </div>
            {sceneModel.scalars.length === 0 ? (
              <p className="text-xs text-[var(--ink-secondary)]">No active scalar registers yet.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {sceneModel.scalars.slice(0, 10).map((sc) => (
                  <div
                    key={sc.name}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono-code text-[11px]"
                  >
                    <span className="text-[var(--ink-secondary)]">{sc.name}</span>
                    <span className="font-bold text-[var(--ink-primary)]">= {sc.display}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Depth-aware RichCodeProse caption strip */}
      <div className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
        <span className="mt-0.5 shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-code text-[10px] font-bold uppercase text-[var(--ink-primary)]">
          {depth}
        </span>
        <RichCodeProse text={captionText} className="text-[var(--ink-primary)]" />
      </div>
    </div>
  );
}
