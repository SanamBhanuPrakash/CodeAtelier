import { describe, expect, it } from "vitest";
import { CURATED_SEED_PROBLEMS } from "@/lib/curated-seed";
import {
  classifyDomainTopology,
  computeWaterOverlay,
  extract1DDpLattice,
  extractBacktrackingBranches,
  extractBitRegisters,
  extractDpGrid,
  extractGraphTopology,
  extractHeapLevels,
  extractIntervalTracks,
  extractLinkedListNodes,
  extractTrieEdges,
  layoutTidyTree,
  type DomainTopologyKind,
} from "@/lib/domain-topology";
import {
  buildActiveDoPrompts,
  buildCommonTrapsDiffs,
  compileExplanationSpec,
  computeNextEscalationLens,
  verifyParsonsOrder,
} from "@/lib/explanation-engine";
import {
  computeParticleTargets,
  fnv1aHash32,
  resolveSemanticParticleMode,
  type SemanticParticleMode,
} from "@/lib/particle-physics";
import {
  FOUNDATION_MODULES,
  MISCONCEPTION_DIAGNOSTIC_ITEMS,
} from "@/lib/foundations-curriculum";
import { detectIndexPointers } from "@/lib/py-format";
import type { TaggedPyValue } from "@/lib/schemas";

describe("Wave 5 — Domain Topology Classifier & Pure Geometry Builders (44/44)", () => {
  it("classifies all 52 catalog problems across all 13 domain topologies accurately", () => {
    expect(CURATED_SEED_PROBLEMS.length).toBe(52);

    const counts = new Map<DomainTopologyKind, number>();
    for (const prob of CURATED_SEED_PROBLEMS) {
      const kind = classifyDomainTopology(prob);
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }

    // Verify all 13 domain topologies are genuinely populated
    expect(counts.size).toBe(13);

    const byId = new Map(CURATED_SEED_PROBLEMS.map((p) => [p.id, p]));
    expect(classifyDomainTopology(byId.get("trapping-rain-water-hard")!)).toBe("elevation_bars");
    expect(classifyDomainTopology(byId.get("container-most-water")!)).toBe("elevation_bars");
    expect(classifyDomainTopology(byId.get("largest-histogram-rect-hard")!)).toBe("elevation_bars");
    expect(classifyDomainTopology(byId.get("tree-max-depth-dfs")!)).toBe("binary_tree");
    expect(classifyDomainTopology(byId.get("invert-binary-tree")!)).toBe("binary_tree");
    expect(classifyDomainTopology(byId.get("trie-prefix-match")!)).toBe("trie_dag");
    expect(classifyDomainTopology(byId.get("reverse-linked-chain")!)).toBe("linked_list");
    expect(classifyDomainTopology(byId.get("unique-grid-paths-dp")!)).toBe("matrix_2d_dp");
    expect(classifyDomainTopology(byId.get("edit-distance-dp-hard")!)).toBe("matrix_2d_dp");
    expect(classifyDomainTopology(byId.get("island-cluster-count")!)).toBe("matrix_2d_dp");
    expect(classifyDomainTopology(byId.get("word-ladder-bfs-hard")!)).toBe("graph_topology");
    expect(classifyDomainTopology(byId.get("course-schedule-cycle")!)).toBe("graph_topology");
    expect(classifyDomainTopology(byId.get("kth-largest-heap")!)).toBe("heap_pyramid");
    expect(classifyDomainTopology(byId.get("merge-overlapping-intervals")!)).toBe("intervals_timeline");
    expect(classifyDomainTopology(byId.get("single-unique-xor")!)).toBe("bitwise_register");
    expect(classifyDomainTopology(byId.get("valid-brackets-stack")!)).toBe("stack_queue_pipe");
    expect(classifyDomainTopology(byId.get("n-queens-count-hard")!)).toBe("backtracking_tree");
    expect(classifyDomainTopology(byId.get("house-robber-dp")!)).toBe("dp_1d_lattice");
    expect(classifyDomainTopology(byId.get("two-sum-index-lookup")!)).toBe("sequence_pointers");
  });

  it("computes exact water overlay, tidy tree layout, interval merges, and XOR bit registers", () => {
    const water = computeWaterOverlay([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]);
    expect(water.totalWater).toBe(6);
    expect(water.water.length).toBe(12);

    expect(computeWaterOverlay([]).totalWater).toBe(0);

    const tree = layoutTidyTree([3, 9, 20, null, null, 15, 7]);
    expect(tree.nodes.length).toBe(5);
    expect(tree.edges.length).toBe(4);
    expect(layoutTidyTree([]).nodes.length).toBe(0);

    const iv = extractIntervalTracks([
      [1, 3],
      [2, 6],
      [8, 10],
      [15, 18],
    ]);
    expect(iv.merged.length).toBe(3);
    expect(iv.merged[0]?.start).toBe(1);
    expect(iv.merged[0]?.end).toBe(6);

    const bits = extractBitRegisters([4, 1, 2, 1, 2]);
    expect(bits.xorResult.value).toBe(4);
    expect(bits.rows.length).toBe(5);

    const heap = extractHeapLevels([1, 3, 5, 7, 9]);
    expect(heap.nodes.length).toBe(5);
    expect(heap.edges.length).toBe(4);

    // Run domain builders safely across representative curated problems
    const byId = new Map(CURATED_SEED_PROBLEMS.map((p) => [p.id, p]));
    expect(extractLinkedListNodes(byId.get("reverse-linked-chain")!.examples[0]!.input, null).nodes.length).toBeGreaterThan(0);
    expect(extractDpGrid(byId.get("unique-grid-paths-dp")!, null).cells.length).toBeGreaterThan(0);
    expect(extractTrieEdges(byId.get("trie-prefix-match")!, null).nodes.length).toBeGreaterThan(0);
    expect(extractGraphTopology(byId.get("word-ladder-bfs-hard")!, null).nodes.length).toBeGreaterThan(0);
    expect(extractBacktrackingBranches(byId.get("n-queens-count-hard")!, null).queensBoard?.length).toBeGreaterThan(0);
    expect(extract1DDpLattice(byId.get("house-robber-dp")!, null).cells.length).toBeGreaterThan(0);
  });

  it("recognizes extended pointer variable names in detectIndexPointers", () => {
    const locals = new Map<string, TaggedPyValue>([
      ["i", 0],
      ["mid", 2],
      ["prev", 1],
      ["nxt", 3],
      ["curr", 2],
      ["top", 4],
      ["row", 1],
      ["col", 2],
      ["c", 3],
      ["mask", 0],
      ["pivot", 4],
      ["slow", 1],
      ["fast", 3],
    ]);
    const badges = detectIndexPointers(locals, 6);
    const names = new Set(badges.map((b) => b.varName));
    for (const expected of ["i", "mid", "prev", "nxt", "curr", "top", "row", "col", "c", "mask", "pivot", "slow", "fast"]) {
      expect(names.has(expected), `missing pointer ${expected}`).toBe(true);
    }
    expect(badges.find((b) => b.varName === "mid")?.role).toBe("mid");
    expect(badges.find((b) => b.varName === "slow")?.role).toBe("slow");
    expect(badges.find((b) => b.varName === "fast")?.role).toBe("fast");
    expect(badges.find((b) => b.varName === "pivot")?.role).toBe("pivot");
  });
});

describe("Wave 6 — Foundations Academy (/learn) & Expanded Catalog Integrity", () => {
  it("contains 20 ordered PRIMM modules, 10 misconception diagnostics, and valid bridge slugs", () => {
    const validSlugs = new Set(CURATED_SEED_PROBLEMS.map((p) => p.id));
    expect(FOUNDATION_MODULES.length).toBe(20);
    expect(MISCONCEPTION_DIAGNOSTIC_ITEMS.length).toBe(10);

    const modIds = new Set(FOUNDATION_MODULES.map((m) => m.id));
    expect(modIds.size).toBe(20);

    for (const mod of FOUNDATION_MODULES) {
      expect(validSlugs.has(mod.bridgeProblemId), `${mod.id} invalid bridge ${mod.bridgeProblemId}`).toBe(true);
      expect(mod.predict.options.length).toBe(3);
      expect([0, 1, 2]).toContain(mod.predict.correctIndex);
      expect(mod.trap.buggyCode.length).toBeGreaterThan(0);
      expect(mod.trap.fixCode.length).toBeGreaterThan(0);
      for (const pre of mod.prerequisites) {
        expect(modIds.has(pre), `${mod.id} invalid prerequisite ${pre}`).toBe(true);
      }
    }

    for (const diag of MISCONCEPTION_DIAGNOSTIC_ITEMS) {
      expect(modIds.has(diag.remediationModuleId), `${diag.id} invalid remediation`).toBe(true);
      expect(diag.options.length).toBe(3);
      expect([0, 1, 2]).toContain(diag.correctIndex);
    }

    // Verify all 8 Wave 6 DSA expansion packs exist and compile cleanly
    for (const slug of [
      "subarray-sum-equals-k",
      "sliding-window-maximum",
      "find-duplicate-floyd",
      "counting-bits-dp",
      "longest-common-subsequence",
      "longest-increasing-subseq",
      "knapsack-zero-one",
      "union-find-components",
    ]) {
      expect(validSlugs.has(slug), `missing Wave 6 pack ${slug}`).toBe(true);
    }
  });
});

describe("Wave 5 — Semantic Particle Physics (FNV-1a & 7 Modes)", () => {
  it("computes canonical FNV-1a 32-bit digests and maps all 44 problems across all 7 particle modes", () => {
    expect(fnv1aHash32("")).toBe(0x811c9dc5);
    expect(fnv1aHash32("a")).toBe(0xe40c292c);
    expect(fnv1aHash32("foobar")).toBe(0xbf9cf968);

    const modes = new Set<SemanticParticleMode>();
    for (const prob of CURATED_SEED_PROBLEMS) {
      modes.add(resolveSemanticParticleMode(prob.patternTag, prob.id));
    }
    expect(modes.size).toBe(7);

    // Determinism across repeated & backward-scrubbed calls for all 7 modes
    const allModes: SemanticParticleMode[] = [
      "hash",
      "pointers",
      "window",
      "sorting",
      "graph_bfs",
      "dp_lattice",
      "backtracking",
    ];
    for (const mode of allModes) {
      const input = {
        tokens: ["2", "7", "11", "15", "3"],
        bucketEntries: [["2", "0"], ["7", "1"]] as Array<[string, string]>,
        pointers: [{ varName: "left", index: 0, slot: "A" as const }, { varName: "right", index: 3, slot: "B" as const }],
        targetLabel: "9",
      };
      const step3a = computeParticleTargets(mode, input, 640, 360, 3);
      const step1 = computeParticleTargets(mode, input, 640, 360, 1);
      const step3b = computeParticleTargets(mode, input, 640, 360, 3);
      expect(step3a.targets.length, `${mode} targets`).toBeGreaterThan(0);
      expect(step1.targets.length, `${mode} step1`).toBeGreaterThan(0);
      expect(step3b).toEqual(step3a);
      for (const t of step3a.targets) {
        expect(Number.isFinite(t.x) && Number.isFinite(t.y), `${mode} finite coords`).toBe(true);
      }
    }
  });
});

describe("Wave 5 — ExplanationSpec (14 Modes), Non-Repeating Ladder & Active Do", () => {
  it("compiles >= 11 distinct lenses, non-repeating escalation ladder, Active Do, and Common Traps for ALL 44 problems", () => {
    for (const prob of CURATED_SEED_PROBLEMS) {
      for (const voice of ["plain", "story"] as const) {
        const spec = compileExplanationSpec(prob, voice);
        expect(spec.lenses.length, `${prob.id} lens count`).toBeGreaterThanOrEqual(11);
        const uniqueIds = new Set(spec.lenses.map((l) => l.id));
        expect(uniqueIds.size, `${prob.id} unique lenses`).toBe(spec.lenses.length);
        expect(spec.depths.beginner.summary.length).toBeGreaterThan(10);
        expect(spec.depths.standard.summary.length).toBeGreaterThan(10);
        expect(spec.depths.deep.summary.length).toBeGreaterThan(10);

        // Non-repeating escalation ladder visits every lens exactly once before cycling
        const seen: string[] = [];
        for (let i = 0; i < spec.lenses.length; i += 1) {
          const rec = computeNextEscalationLens(prob.patternTag, seen);
          expect(rec.cycleComplete, `${prob.id} premature cycle at step ${i}`).toBe(false);
          expect(seen.includes(rec.nextLens), `${prob.id} repeated ${rec.nextLens}`).toBe(false);
          seen.push(rec.nextLens);
        }
        const wrapped = computeNextEscalationLens(prob.patternTag, seen);
        expect(wrapped.cycleComplete, `${prob.id} should cycle once all seen`).toBe(true);

        const activeDo = buildActiveDoPrompts(prob, null, voice);
        expect(activeDo.predict.options.length).toBe(3);
        expect([0, 1, 2]).toContain(activeDo.predict.correctIndex);
        expect(activeDo.beTheComputer.expectedAnswer.length).toBeGreaterThan(0);

        if (activeDo.parsons.blocks.length >= 2) {
          const passRes = activeDo.parsons.verifyParsonsOrder(activeDo.parsons.correctOrder);
          expect(passRes.passed, `${prob.id} parsons correctOrder`).toBe(true);
          const wrongRes = verifyParsonsOrder(
            activeDo.parsons.correctOrder,
            [...activeDo.parsons.correctOrder].reverse()
          );
          expect(wrongRes.passed, `${prob.id} reversed parsons should fail`).toBe(false);
        }

        const traps = buildCommonTrapsDiffs(prob, voice);
        expect(traps.length, `${prob.id} traps`).toBeGreaterThan(0);
        expect(traps[0]!.buggyCode.length).toBeGreaterThan(0);
        expect(traps[0]!.fixCode.length).toBeGreaterThan(0);
      }
    }
  });
});
