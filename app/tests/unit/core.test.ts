import { describe, expect, it } from "vitest";
import { CURATED_CATALOG_META, CANONICAL_PATTERN_TRACKS } from "@/lib/curated-catalog";
import { CURATED_SEED_PROBLEMS } from "@/lib/curated-seed";
import { matchSymbolOrIdiom } from "@/lib/dictionary";
import { getStage1LocalToken, verifyStage1LocalToken } from "@/lib/local-auth-token";
import { detectIndexPointers, formatTaggedPyValue } from "@/lib/py-format";
import { ANIMATION_LAB_MODULES, MASTER_TAXONOMY_GROUPS } from "@/lib/animation-curriculum";
import {
  deriveBackgroundPipelineModel,
  deriveComplexityScalingRows,
  deriveMemoryFlowModel,
  deriveSequenceTimeline,
  extractNumericTimeline,
  extractStepSceneModel,
} from "@/lib/trace-narration";
import {
  CompiledEventsArtifactSchema,
  ExportBackupSchema,
  SafeKeySchema,
  TaggedPyValueSchema,
  WorkbenchProblemSchema,
  type CompiledEventsArtifact,
} from "@/lib/schemas";
import { StepperStore } from "@/lib/stepper-store";
import { validateGlslFragmentSafety } from "@/lib/glsl-safety";
import { isAllowedLocalHostHeader } from "@/proxy";

describe("Schema & Prototype Pollution Safety", () => {
  it("blocks dangerous prototype property keys in SafeKeySchema", () => {
    expect(SafeKeySchema.safeParse("__proto__").success).toBe(false);
    expect(SafeKeySchema.safeParse("constructor").success).toBe(false);
    expect(SafeKeySchema.safeParse("prototype").success).toBe(false);
    expect(SafeKeySchema.safeParse("").success).toBe(false);
    expect(SafeKeySchema.safeParse("obj#42").success).toBe(true);
    expect(SafeKeySchema.safeParse("nums").success).toBe(true);
  });

  it("allows Python dicts containing key named 'constructor' via entries tuples safely", () => {
    const pyDict = {
      __pyType: "dict" as const,
      entries: [["constructor", 99]] as [string, number][],
    };
    const parsed = TaggedPyValueSchema.safeParse(pyDict);
    expect(parsed.success).toBe(true);
    expect(({} as Record<string, unknown>).constructor).toBe(Object);
  });

  it("validates ExportBackupSchema and blocks __proto__ problem notes keys", () => {
    const valid = ExportBackupSchema.safeParse({
      version: 1,
      exportedAtIso: new Date().toISOString(),
      problems: CURATED_SEED_PROBLEMS,
      notesByProblemId: { "two-sum-index-lookup": "hash lookup notes" },
    });
    expect(valid.success).toBe(true);

    const poisoned = JSON.parse('{"version":1,"exportedAtIso":"2026-12-01","problems":[],"notesByProblemId":{"__proto__":"bad"}}');
    expect(ExportBackupSchema.safeParse(poisoned).success).toBe(false);
  });
});

describe("Curated Seed Quality Invariants", () => {
  it("covers all 14 canonical patterns (>=40 curated problems including Hard tier) passing Zod & integrity invariants", () => {
    expect(CURATED_SEED_PROBLEMS.length).toBeGreaterThanOrEqual(40);
    expect(CANONICAL_PATTERN_TRACKS.length).toBe(14);
    expect(CURATED_CATALOG_META.length).toBe(CURATED_SEED_PROBLEMS.length);
    const hardCount = CURATED_SEED_PROBLEMS.filter((p) => p.difficulty === "hard").length;
    expect(hardCount).toBeGreaterThanOrEqual(8);
    const metaIds = new Set(CURATED_CATALOG_META.map((m) => m.id));
    const seedIds = new Set(CURATED_SEED_PROBLEMS.map((p) => p.id));
    expect(metaIds).toEqual(seedIds);
    const coveredPatterns = new Set(CURATED_CATALOG_META.map((m) => m.patternId));
    expect(coveredPatterns.size).toBe(14);

    const metaById = new Map(CURATED_CATALOG_META.map((m) => [m.id, m]));
    for (const prob of CURATED_SEED_PROBLEMS) {
      const check = WorkbenchProblemSchema.safeParse(prob);
      expect(check.success, `Zod check failed for ${prob.id}`).toBe(true);
      const meta = metaById.get(prob.id)!;
      expect(meta.hiddenTestCount, `hiddenTestCount drift on ${prob.id}`).toBe(prob.hiddenTests.length);
      expect(meta.chaffCount, `chaffCount drift on ${prob.id}`).toBe(prob.chaffs.length);
      expect(prob.contentHash, `missing contentHash on ${prob.id}`).toBeTruthy();

      if (prob.statement) {
        expect(prob.statement.breaks.length).toBeGreaterThanOrEqual(25);
      }
      if (prob.mode === "function") {
        expect(prob.chaffs.length).toBeGreaterThanOrEqual(2);
        expect(prob.examples.length).toBeGreaterThanOrEqual(2);
        expect(prob.hiddenTests.length).toBeGreaterThanOrEqual(2);
        expect(prob.unseenDay3Tests.length).toBeGreaterThanOrEqual(2);
        expect(prob.followUps?.length ?? 0, `followUps missing on ${prob.id}`).toBeGreaterThanOrEqual(2);
        expect(prob.relatedProblemIds?.length ?? 0, `relatedProblemIds missing on ${prob.id}`).toBeGreaterThanOrEqual(2);
        expect(prob.solutions.some((s) => s.level === "brute"), `brute tier missing on ${prob.id}`).toBe(true);
        expect(prob.solutions.some((s) => s.level === "best"), `best tier missing on ${prob.id}`).toBe(true);
        const bestSol = prob.solutions.find((s) => s.level === "best")!;
        expect(prob.starterCode).not.toBe(bestSol.cleanCode);
        for (const sol of prob.solutions) {
          expect(sol.subgoals.length, `subgoals missing on ${prob.id}/${sol.level}`).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });
});

describe("Localhost DNS Rebinding & Capability Token Security", () => {
  it("allows only strict loopback Host headers", () => {
    expect(isAllowedLocalHostHeader("127.0.0.1:3000")).toBe(true);
    expect(isAllowedLocalHostHeader("localhost:3000")).toBe(true);
    expect(isAllowedLocalHostHeader("[::1]:3000")).toBe(true);
    expect(isAllowedLocalHostHeader("localhost")).toBe(true);

    expect(isAllowedLocalHostHeader("evil.com")).toBe(false);
    expect(isAllowedLocalHostHeader("localhost.evil.com:3000")).toBe(false);
    expect(isAllowedLocalHostHeader("127.0.0.1.nip.io:3000")).toBe(false);
    expect(isAllowedLocalHostHeader("192.168.1.42:3000")).toBe(false);
    expect(isAllowedLocalHostHeader("")).toBe(false);
    expect(isAllowedLocalHostHeader(null)).toBe(false);
  });

  it("verifies per-process capability token in constant time", () => {
    const token = getStage1LocalToken();
    expect(token.length).toBe(64);
    expect(verifyStage1LocalToken(token)).toBe(true);
    expect(verifyStage1LocalToken(null)).toBe(false);
    expect(verifyStage1LocalToken("")).toBe(false);
    const flipped = token.slice(0, -1) + (token.endsWith("a") ? "b" : "a");
    expect(verifyStage1LocalToken(flipped)).toBe(false);
  });
});

describe("StepperStore Keyframes, LRU Eviction & Bidirectional Seeking", () => {
  function buildSyntheticArtifact(totalSteps: number): CompiledEventsArtifact {
    const steps: CompiledEventsArtifact["steps"] = [];
    const keyframes: CompiledEventsArtifact["keyframes"] = [];
    let runningStdout = "";

    for (let s = 0; s < totalSteps; s += 1) {
      const stdoutDelta = s % 10 === 0 ? `step=${s}\n` : "";
      runningStdout += stdoutDelta;
      steps.push({
        step: s,
        cleanLine: (s % 8) + 1,
        event: s === 0 ? "call" : "step_line",
        frameDelta:
          s === 0
            ? [{ op: "push", frameId: "f1", name: "loop_fn", line: 1, localsSet: [["i", s]], localsDel: [] }]
            : [{ op: "update", frameId: "f1", name: "loop_fn", line: (s % 8) + 1, localsSet: [["i", s]], localsDel: [] }],
        heapDelta: [
          {
            op: "set",
            objId: "obj#1",
            value: { __pyType: "list", items: [s, s + 1] },
          },
        ],
        exprs: [],
        stdoutDelta,
      });

      if (s % 50 === 0) {
        keyframes.push({
          step: s,
          stdoutSoFar: runningStdout,
          frames: [{ frameId: "f1", name: "loop_fn", line: (s % 8) + 1, locals: [["i", s]] }],
          heap: [["obj#1", { __pyType: "list", items: [s, s + 1] }]],
        });
      }
    }

    return CompiledEventsArtifactSchema.parse({
      schemaVersion: 4,
      cleanCode: "def loop_fn():\n    pass",
      heapInit: [],
      keyframes,
      steps,
      stdout: runningStdout,
      truncatedReason: "none",
      autopsy: null,
      needInput: null,
    });
  }

  it("materializes exact locals, heap, and stdout across >128-LRU jumps", () => {
    const artifact = buildSyntheticArtifact(180);
    const store = new StepperStore();
    store.loadArtifact(artifact);

    expect(store.getTotalSteps()).toBe(180);
    store.seek(173);
    let snap = store.getSnapshot()!;
    expect(snap.step).toBe(173);
    expect(snap.frames[0]?.locals.get("i")).toBe(173);
    expect(snap.heap.get("obj#1")).toEqual({ __pyType: "list", items: [173, 174] });

    // Scrub through all steps sequentially to evict early steps from 128-slot LRU
    for (let s = 0; s < 180; s += 1) {
      store.seek(s);
    }
    // Now jump far back to step 7 — reconstructs cleanly from step-0 keyframe
    store.seek(7);
    snap = store.getSnapshot()!;
    expect(snap.step).toBe(7);
    expect(snap.frames[0]?.locals.get("i")).toBe(7);
    expect(snap.stdoutSoFar).toBe("step=0\n");

    // Jump to step 149 — reconstructs from keyframe 100
    store.seek(149);
    snap = store.getSnapshot()!;
    expect(snap.frames[0]?.locals.get("i")).toBe(149);
    expect(snap.stdoutSoFar.endsWith("step=140\n")).toBe(true);
  });
});

describe("Dictionary & PyValue Helpers", () => {
  it("matches single symbols and composite Python idioms", () => {
    const eq = matchSymbolOrIdiom("if a == b:", "==");
    expect(eq.symbol?.token).toBe("==");

    const idiom = matchSymbolOrIdiom("counts[ch] = counts.get(ch, 0) + 1", "counts.get");
    expect(idiom.idioms.some((c) => c.id === "dict-get-counter")).toBe(true);

    const enumIdiom = matchSymbolOrIdiom("for i, val in enumerate(nums):", "enumerate");
    expect(enumIdiom.idioms.some((c) => c.id === "for-enumerate")).toBe(true);
  });

  it("formats special IEEE-754 tagged floats & detects in-bounds A/B index pointers", () => {
    expect(formatTaggedPyValue({ __pyType: "neg_zero" })).toBe("-0.0");
    expect(formatTaggedPyValue({ __pyType: "nan" })).toBe("float('nan')");
    expect(formatTaggedPyValue({ __pyType: "inf" })).toBe("float('inf')");

    const locals = new Map<string, number>([
      ["left", 0],
      ["right", 3],
      ["i", 99], // out of bounds -> excluded
    ]);
    const badges = detectIndexPointers(locals, 5);
    expect(badges).toEqual([
      { varName: "left", index: 0, slot: "A" },
      { varName: "right", index: 3, slot: "B" },
    ]);
  });
});

describe("Code-Driven Visual Narration & Timeline Extraction", () => {
  it("extracts character cells for strings, A/B pointer tracks, dict vaults, captions, and sparkline series", () => {
    const artifact = CompiledEventsArtifactSchema.parse({
      schemaVersion: 4,
      cleanCode: "s = 'ab'\nseen = {'a': 0}\nleft = 0\nright = 1",
      heapInit: [],
      keyframes: [
        {
          step: 0,
          stdoutSoFar: "",
          frames: [
            {
              frameId: "f1",
              name: "longest_unique",
              line: 3,
              locals: [
                ["s", "ab"],
                ["seen", { __pyType: "ref", id: "h_1" }],
                ["left", 0],
                ["right", 1],
              ],
            },
          ],
          heap: [["h_1", { __pyType: "dict", entries: [["a", 0]] }]],
        },
      ],
      steps: [
        { step: 0, cleanLine: 3, event: "step_line", frameDelta: [{ op: "push", frameId: "f1", name: "longest_unique", line: 3, localsSet: [["left", 0]] }], heapDelta: [], exprs: [], stdoutDelta: "" },
        { step: 1, cleanLine: 4, event: "step_line", frameDelta: [{ op: "update", frameId: "f1", name: "longest_unique", line: 4, localsSet: [["left", 1], ["right", 1]] }], heapDelta: [], exprs: [], stdoutDelta: "" },
      ],
      stdout: "",
      truncatedReason: "none",
      autopsy: null,
      needInput: null,
    });

    const store = new StepperStore();
    store.loadArtifact(artifact);
    const snap = store.getSnapshot()!;
    const scene = extractStepSceneModel(artifact, snap, "story");

    expect(scene.sequences[0]?.name).toBe("s");
    expect(scene.sequences[0]?.kind).toBe("str");
    expect(scene.sequences[0]?.cells.map((c) => c.label)).toEqual(["'a'", "'b'"]);
    expect(scene.sequences[0]?.pointers).toEqual([
      { varName: "left", index: 0, slot: "A" },
      { varName: "right", index: 1, slot: "B" },
    ]);
    expect(scene.dicts[0]?.name).toBe("seen");
    expect(scene.dicts[0]?.entries).toEqual([{ key: '"a"', value: "0" }]);
    expect(scene.caption.length).toBeGreaterThan(10);

    const timeline = extractNumericTimeline(artifact);
    expect(timeline.some((s) => s.name === "left" && s.min === 0 && s.max === 1)).toBe(true);

    store.seek(1);
    const snap2 = store.getSnapshot()!;
    const memFlow = deriveMemoryFlowModel(snap, snap2, artifact, "plain");
    expect(memFlow.stackFrames.length).toBe(1);
    expect(memFlow.heapObjects.some((h) => h.objId === "h_1" && h.pyType === "dict")).toBe(true);
    expect(memFlow.wires.some((w) => w.fromVar === "seen" && w.toObjId === "h_1")).toBe(true);

    const bg = deriveBackgroundPipelineModel(snap2, artifact, "plain");
    expect(bg.stages.length).toBe(5);
    expect(bg.stages[0]?.id).toBe("lex_ast");

    const scaling = deriveComplexityScalingRows(64, null);
    const lastRow = scaling.rows[scaling.rows.length - 1]!;
    expect(lastRow.n).toBe(64);
    expect(lastRow.oN).toBe(64);
    expect(lastRow.oN2).toBe(4096);

    const seqRows = deriveSequenceTimeline(artifact);
    expect(seqRows.length).toBe(2);
    expect(seqRows[0]?.cleanLine).toBe(3);
  });
});

describe("Animation Lab Curriculum & Master Taxonomy", () => {
  it("covers all 7 taxonomy categories (A-G) and 8 executable lab modules with 10 teaching sections", () => {
    expect(MASTER_TAXONOMY_GROUPS.map((g) => g.code)).toEqual(["A", "B", "C", "D", "E", "F", "G"]);
    expect(ANIMATION_LAB_MODULES.length).toBe(8);
    for (const mod of ANIMATION_LAB_MODULES) {
      expect(mod.sourceCodeSnippet.length).toBeGreaterThan(40);
      expect(mod.teachPoints.mathPrinciple.length).toBeGreaterThan(20);
      expect(mod.teachPoints.basicVsPro.length).toBeGreaterThan(20);
    }
  });
});

describe("GLSL Safety & High-Scale StepperStore Performance", () => {
  it("blocks unbounded loops and excessive loop iterations in custom GLSL shaders", () => {
    expect(
      validateGlslFragmentSafety("precision mediump float; void main(){ for(int i=0; i<16; i++){} gl_FragColor=vec4(1.0); }").safe
    ).toBe(true);
    expect(
      validateGlslFragmentSafety("precision mediump float; void main(){ while(true){} }").safe
    ).toBe(false);
    expect(
      validateGlslFragmentSafety("precision mediump float; void main(){ for(int i=0; i<999; i++){} }").safe
    ).toBe(false);
    expect(
      validateGlslFragmentSafety("precision mediump float; void main(){ for(;true;){} }").safe
    ).toBe(false);
  });

  it("seeks across 2,500 trace steps quickly with copy-on-write untouched locals", () => {
    const steps: CompiledEventsArtifact["steps"] = [];
    for (let s = 0; s < 2500; s += 1) {
      steps.push({
        step: s,
        cleanLine: (s % 6) + 1,
        event: "step_line",
        frameDelta: [
          {
            op: s === 0 ? "push" : "update",
            frameId: "f1",
            name: "loop_fn",
            line: (s % 6) + 1,
            ...(s === 0 ? { localsSet: [["n", 2500], ["arr", { __pyType: "ref", id: "h_1" }]] } : {}),
          },
        ],
        heapDelta: [],
        exprs: [],
        stdoutDelta: "",
      });
    }
    const bigArtifact = CompiledEventsArtifactSchema.parse({
      schemaVersion: 4,
      cleanCode: "def loop_fn(n):\n pass",
      heapInit: [["h_1", { __pyType: "list", items: [1, 2, 3] }]],
      keyframes: [{ step: 0, frames: [], heap: [["h_1", { __pyType: "list", items: [1, 2, 3] }]], stdoutSoFar: "" }],
      steps,
      stdout: "",
      truncatedReason: "none",
      autopsy: null,
      needInput: null,
    });
    const store = new StepperStore();
    store.loadArtifact(bigArtifact);
    const t0 = performance.now();
    store.seek(2499);
    store.seek(1234);
    store.seek(12);
    const dt = performance.now() - t0;
    expect(dt).toBeLessThan(200);
    expect(store.getSnapshot()?.cleanLine).toBe((12 % 6) + 1);
  });
});
