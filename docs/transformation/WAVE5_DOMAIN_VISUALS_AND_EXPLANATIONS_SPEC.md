# Wave 5 Specification — Domain Visualizers, Semantic Particles & 10+ Explanations Architecture (`Gate 5`)

**Status:** Executing on `feat/codeatelier-2027` (base commit `196367e`, pushed to `origin/feat/codeatelier-2027`).
**Source Mandates:** [EXPLANATION_ENGINE_SPEC.md](./EXPLANATION_ENGINE_SPEC.md), [VISUALIZATION_ENGINE_SPEC.md](./VISUALIZATION_ENGINE_SPEC.md), [PARTICLE_SYSTEM_SPEC.md](./PARTICLE_SYSTEM_SPEC.md), [IMPLEMENTATION_ROADMAP.md](./IMPLEMENTATION_ROADMAP.md), [TEST_STRATEGY.md](./TEST_STRATEGY.md).

---

## 1. Architecture & Non-Regression Principles

1. **Zero Heavy External Bundles:** All new tree layouts (Reingold-Tilford tidy binary tree), trie DAGs, graphs, DP recurrence grids, elevation water bars, linked-list pointer re-wiring, heap pyramids, interval timelines, bitwise LED registers, and semantic particle physics are implemented in **pure, zero-dependency TypeScript + SVG / Canvas2D**. Zero npm supply-chain risk and `0 KB` eager Three.js on `/solve/*`.
2. **Preserve Wave 3 Header & Popover Ergonomics:** Keep `StageOrchestrator`'s dual-strip header (`<= 76px`) and viewport-clamped `All 12 Visual Lenses` popover 100% intact. Surface **Depth (`Beginner | Standard | Deep`)**, **`Still stuck? Try another angle`** non-repeating escalation, **`Active Do` (`Predict | Be the Computer | Parsons`)**, and **`Common Traps Diff`** cleanly via a slim single-row pedagogical bar inside the stage body so every route remains uncluttered at `1280×720` and `390×844` (`0px` horizontal overflow).
3. **100% Honest State & Theme Parity:** Every visualizer consumes CSS design tokens / `getVizThemePalette(theme)` (Blueprint Porcelain light & Nocturnal Obsidian dark), honors `prefers-reduced-motion: reduce`, stops `requestAnimationFrame` when paused or offscreen (`IntersectionObserver`), and never shows fake empty states (hydrates cleanly from Example 1 prior to trace execution).

---

## 2. Parallel Track Ownership (Strictly Disjoint Files)

| Track | Subagent | Exclusive Files Owned |
|---|---|---|
| **Track 1** | `domain-viz-engineer` | `app/src/lib/py-format.ts`, `app/src/lib/domain-topology.ts`, `app/src/components/visuals/DomainDiagramStage.tsx` |
| **Track 2** | `semantic-particle-engineer` | `app/src/lib/particle-physics.ts`, `app/src/components/visuals/ParticleAlgoStage.tsx` |
| **Track 3** | `explanation-do-engineer` | `app/src/lib/explanation-engine.ts`, `app/src/components/visuals/ActiveDoStage.tsx`, `app/src/components/visuals/ComplexityLatticeStage.tsx`, `app/src/components/visuals/ConceptVideoReel.tsx` |
| **Lead** | Coordinator | `app/src/components/visuals/StageOrchestrator.tsx`, `app/src/components/visuals/EngineRegistry.ts` (descriptions only if needed), `app/tests/unit/wave5-visual-explanations.test.ts`, `app/tests/e2e/workbench.spec.ts`, `docs/transformation/PROJECT_LOG.md` |

---

## 3. Exact Module Contracts

### Track 1: `app/src/lib/py-format.ts`, `app/src/lib/domain-topology.ts`, `app/src/components/visuals/DomainDiagramStage.tsx`
- **`py-format.ts`:** Keep `DetectedPointerBadge` compatible (`varName`, `index`, `slot: "A" | "B"`, plus optional `role?: "primary" | "secondary" | "mid" | "row" | "col" | "pivot" | "slow" | "fast"`). Expand pointer recognition to `i`, `left`, `l`, `low`, `lo`, `slow`, `start`, `head`, `idx`, `j`, `right`, `r`, `high`, `hi`, `fast`, `end`, `k`, `cur`, `curr`, `mid`, `prev`, `nxt`, `top`, `row`, `col`, `c`, `mask`, `pivot`.
- **`domain-topology.ts`:**
  - `DomainTopologyKind = "elevation_bars" | "binary_tree" | "trie_dag" | "linked_list" | "matrix_2d_dp" | "graph_topology" | "heap_pyramid" | "intervals_timeline" | "bitwise_register" | "stack_queue_pipe" | "backtracking_tree" | "dp_1d_lattice" | "sequence_pointers"`.
  - `classifyDomainTopology(problem)` deterministically maps all **44/44** catalog problems accurately (zero misclassified fallbacks).
  - Pure geometry builders: `layoutTidyTree(values)`, `computeWaterOverlay(heights)`, `extractLinkedListNodes(input, sceneModel)`, `extractDpGrid(problem, sceneModel)`, `extractTrieEdges(problem, sceneModel)`, `extractHeapLevels(values)`, `extractIntervalTracks(intervals)`, `extractBitRegisters(nums)`, `extractGraphTopology(problem, sceneModel)`, `extractBacktrackingBranches(problem, sceneModel)`, `extract1DDpLattice(problem, sceneModel)`.
- **`DomainDiagramStage.tsx`:** Props `{ problem, sceneModel, memFlow, artifact, depth?: "beginner" | "standard" | "deep", voice: "story" | "plain", theme: "light" | "dark", onHoverEntity?: (id: string | null) => void, onRunTrace: () => void }`. Renders authentic SVG geometry per topology with accessible `role="img"` + `aria-label`, clean `<title>` tooltips, non-color indicators (shapes/labels/badges per WCAG 1.4.1), and wraps generic array/hash fallback with binary-search range brackets, sliding-window `[L..R]` spans, and median partition dividers.

### Track 2: `app/src/lib/particle-physics.ts`, `app/src/components/visuals/ParticleAlgoStage.tsx`
- **`particle-physics.ts`:**
  - `SemanticParticleMode = "hash" | "pointers" | "window" | "sorting" | "graph_bfs" | "dp_lattice" | "backtracking"`.
  - `fnv1aHash32(input: string): number` (real key-value hashing into physical buckets; never `idx % buckets.length`!).
  - `resolveSemanticParticleMode(patternTag: string, problemId?: string): SemanticParticleMode`.
  - `computeParticleTargets(mode, data, width, height, stepIndex)` returning deterministic target coords, edges/bonds, labels, and state metadata (`idx`, `val`, `bucket`, `complement`, `role`, `state`).
- **`ParticleAlgoStage.tsx`:**
  - Keeps existing `ParticleAlgoStageProps` backwards-compatible + optional `depth?: "beginner" | "standard" | "deep"`.
  - Persistent `Map<string, PersistentOrb>` across trace steps — **never clears/respawns orbs on step change**.
  - Deterministic snap-or-spring interpolation so backward scrub / random jump to step `k` settles cleanly to exact target layout.
  - `IntersectionObserver` + `pausedRef` + `prefers-reduced-motion: reduce` demand-driven `rAF` (`0` loops when paused/hidden/reduced). Zero decorative filler sparks under reduced motion.
  - All 7 visual physics simulators: `hash` (FNV-1a wells + emerald complement bond), `pointers` (caliper magnets + cobalt water mist), `window` (elastic `[L..R]` membrane + amber duplicate warning), `sorting` (height-weighted orbs + comparator gate + swap arcs), `graph_bfs` (edge pulse wavefronts + DFS rewind sparks), `dp_lattice` (topological ancestor dependency filaments), `backtracking` (pick/skip branching tendrils + pruning shockwave).
  - Hover tooltip reports exact bound values (`idx`, `val`, `bucket`, `complement`/`role`).

### Track 3: `app/src/lib/explanation-engine.ts`, `app/src/components/visuals/ActiveDoStage.tsx`, `app/src/components/visuals/ComplexityLatticeStage.tsx`, `app/src/components/visuals/ConceptVideoReel.tsx`
- **`explanation-engine.ts`:**
  - `ExplanationDepth = "beginner" | "standard" | "deep"`.
  - `ExplanationSpec` tying `conceptId`, `depths`, `lenses` (`>= 11` distinct non-trivial modes per subject), `practiceModes`, and `stillDontGetItLadder`.
  - `compileExplanationSpec(problem, voice)` covering 100% of catalog problems.
  - `computeNextEscalationLens(patternTag, seenLenses)` — returns the next unvisited highest-contrast modality without repeating any metaphor; wraps cleanly with `cycleComplete: true` once all modalities have been explored.
  - `buildActiveDoPrompts(problem, sceneModel, voice)` — deterministic `predict` (3-option MCQ derived from real step/solution), `beTheComputer` (interactive next-value / pointer slot check), and `parsons` (shuffled subgoal-annotated code lines with exact verification!).
  - `buildCommonTrapsDiffs(problem, voice)` — extracts browsable Red (`Buggy Trap`) vs Emerald (`Valid Fix`) diffs from `problem.chaffs`, `problem.asked.hiddenRules`, and optimal solution snippets.
- **`ActiveDoStage.tsx`:** Props `{ problem, sceneModel, voice, depth, initialMode?: "predict" | "be_the_computer" | "parsons" | "traps", onLoadFixCode?: (code: string) => void }`. Full keyboard-accessible controls (`Move Up` / `Move Down` on Parsons lines, `Check Answer` with instant explanation + WCAG `aria-live` feedback, **Common Traps** side-by-side Red-vs-Emerald diff cards with runnable fix button).
- **`ComplexityLatticeStage.tsx`:** Preserves `ComplexityLatticeStageProps` + optional `depth`. Adds **Brute vs Better vs Optimal Head-to-Head Tier Race** mapped to `problem.solutions`, play/pause step progress bars, and explicit honest `truncated` warning banner when `measuredProbe?.truncated` is `true`.
- **`ConceptVideoReel.tsx`:** Extracted cleanly from `StageOrchestrator.tsx`. Replaces 88-char `...` truncation with multi-line Canvas2D word wrapping (`wrapCanvasLines`), synced clickable transcript lines, `video/mp4` + `video/webm;codecs=vp9` + `video/webm` hardened `MediaRecorder` export (`stream.getTracks().forEach(stop)` in `finally`, unmount cancel safety, fallback notice).

---

## 4. Gate 5 Verification Requirements
1. `npm run typecheck` (`tsc --noEmit`): **0 errors**.
2. `npm run lint` (`eslint .`): **0 errors, 0 warnings**.
3. `npm run verify:content`: **100% PASS** (`43+1` × `6` languages).
4. `npm run test` (`vitest run`): all existing **73/73** tests + new `wave5-visual-explanations.test.ts` covering:
   - All **44/44** problems classified accurately by `classifyDomainTopology`
   - All **44/44** problems compile `ExplanationSpec` with `>= 11` lenses
   - Non-repeating escalation ladder covers every lens without looping
   - `fnv1aHash32` determinism & all **7** semantic particle modes
   - `detectIndexPointers` extended names (`mid`, `prev`, `nxt`, `top`, `row`, `col`, `pivot`, `curr`, `slow`, `fast`)
   - `buildActiveDoPrompts` (predict, be-the-computer, Parsons roundtrip) & `buildCommonTrapsDiffs` non-empty on curated problems
   - `layoutTidyTree`, `computeWaterOverlay` (`[0,1,0,2,1,0,1,3,2,1,2,1] -> 6`), `extractIntervalTracks` overlap detection, `extractBitRegisters` XOR check
5. `npm run build` (`next build`): **0 errors**.
6. `npm run test:e2e` (`playwright test`): all **7+** tests passing including new assertions for `tree-max-depth-dfs` SVG hierarchy, `trapping-rain-water-hard` water elevation bars, `Active Do` (`Predict`/`Parsons`), `Common Traps Diff`, `Still stuck? Try another angle` escalation, `0px` horizontal overflow at `390×844`, and Light & Dark `@axe-core/playwright` (`0` critical/serious WCAG 2.2 AA violations).
