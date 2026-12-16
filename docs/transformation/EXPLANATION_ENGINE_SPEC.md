# Multi-Modal Explanation Engine Specification (Part 4)

**Mandate:** *"Every subject must offer at least ten genuinely different explanation approaches"* and move beyond passive reading into interactive **Watch + Do** mastery.
**Companion Switcher & 3D Re-Plan:** See [STAGE_AND_3D_SWITCHER_REPLAN.md](file:///D:/Projects/learn%20Coding/docs/transformation/STAGE_AND_3D_SWITCHER_REPLAN.md) for the single unified Stage control plane (eliminating duplicate left/right mode tabs and cryptic `01..10` dropdown codes).

---

## 1. Unified Pedagogical Pipeline Contract

Every topic, DSA problem, and CS concept compiles to a validated `ExplanationSpec` tying **seven synchronized layers** together step-for-step:

```ts
export interface ExplanationSpec {
  conceptId: string;
  depths: {
    beginner: ExplanationLayer; // Plain physical intuition, zero jargon assumptions, step-by-step invariants
    standard: ExplanationLayer; // Interview/engineer clarity, Big-O invariants, edge boundaries
    deep:     ExplanationLayer; // Formal proof, memory layout / refcounts / bytecode / amortized math
  };
  lenses: ExplanationLensSpec[]; // Minimum 10 distinct non-trivial modes per subject (filtered by domain relevance)
  practiceModes: ("predict" | "parsons" | "be_the_computer" | "bug_hunt" | "probe_chaff" | "explain_back")[];
  stillDontGetItLadder: string[]; // Ordered escalation sequence (never loops the same metaphor twice)
}
```

Every trace step inside the UI links seamlessly across five coordinated anchors:
**`Concept Claim` <-> `Highlighted AST Token / Source Line` <-> `Stack & Heap Frame` <-> `Domain Topology (Visual Geometry)` <-> `Math / Complexity Invariant`**.

---

## 2. The 10+ Mandatory Explanation Approaches (Per Subject)

Unlike v0.6 where `2d`, `cad`, `network`, `3d`, `video`, and `particle` all drew flat boxes/arrays, each approach must present a genuinely distinct mental lens on that specific problem:

| # | Explanation Approach | Engine / Mode | Core Pedagogical Role & Distinct Visual Mechanics |
|---:|---|---|---|
| **1** | **Interactive 2D Domain Diagram** | `domain_2d` (Upgrades `2d` & `flow_2d_exact`) | Domain-faithful geometry: Binary Trees via `d3-hierarchy`, Graphs via edge/frontier topology, 2D DP matrices w/ recurrence arrows, Elevation/Water bars for Rain Water, Timelines for Intervals, Hash Buckets for Maps. |
| **2** | **Live Memory Flow & Aliasing** | `memory_flow` | Stack frames + named variable chips + cubic Bezier reference wires -> Heap objects (`0x...`), `refs: ×N`, shallow-copy vs alias warnings, GC sweep animations when frames pop or rebind. |
| **3** | **3D Spatial / Isometric Architecture** | `spatial_3d` (Modular 3D Adapters) | True 3D spatial understanding ONLY where z-depth teaches something flat 2D hides: 3D Recursion Call Tree pillars w/ memoization cache slabs, 3D Matrix heightmaps, 3D Isometric System Nodes. Includes `Front \| Top \| Iso` camera buttons + auto-orbit **OFF** by default! |
| **4** | **Semantic Force & Swarm Particle Flow** | `particle_flow` | Data-bound particles where particle density/motion encodes real state: hash bucket collisions pulling complements, sliding-window density pressure, BFS wavefront ripples, quicksort pivot partitions (see [PARTICLE_SYSTEM_SPEC.md](PARTICLE_SYSTEM_SPEC.md)). |
| **5** | **Voice-Synced Narrated Explainer Video + Transcript** | `video_story` (WebM + Caption Track) | Step-locked keyframe animation (`PlaybackClock`) with synchronized clickable `Transcript` lines (`synced-transcript` adapted from KokonutUI), auto-pause captions (untruncated!), and Safari-safe `.mp4`/`.webm` export. |
| **6** | **Paper-CAD Blueprint & Control-Flow AST Map** | `paper_cad` | Technical drafting blueprint showing real **code statement flow / branch gates (`if -> True/False`)** extracted from actual problem logic + Constraint X-Ray rules pinned to exact input constraints. |
| **7** | **Step-by-Step Packet / State Sequence Matrix** | `packet_sequence` | Protocol/execution timeline table (`NO. / STEP / LINE / EVENT / MEMORY DELTA`) paired with directional transfer bubbles + scrubbed `Expression Zoom` showing variable substitution (`target - nums[i]` -> `9 - 2` -> `7`). |
| **8** | **Brute vs Better vs Optimal Head-to-Head Race** | `complexity_race` (Combines `O(N) Growth` + Dual Trace) | Runs `Brute O(N^2)`, `Better`, and `Optimal O(N)` side-by-side at live step speed + empirical scaling curve (`N = 4, 8, 16, 32, 64` op counts & peak bytes from `ComplexityLattice`), proving *why* the optimal pattern wins. |
| **9** | **Syntax / Error Autopsy ("Why Wrong vs What Works")** | `error_autopsy` (Upgraded from `StageOrchestrator:441` + `ai-stack-trace`/`ai-diff-review`) | Triggered explicitly on error OR browsable as **"Common Traps & Misconceptions"** lesson mode: splits screen cleanly into **Left (`Broken AST / Buggy Trace` — red highlight showing the exact invalid token or corrupted state step)** vs **Right (`Valid Mental Model & Fix` — emerald step)**, eliminating the user's "i still don't understand why it is wrong" complaint completely. |
| **10** | **Recursion / State-Space Projection Tree** | `projection_tree` (Combines Projection Table + Call Tree) | Iteration projection spreadsheet (`Step | i | left | right | water | maxL | maxR`) for loops **or** dynamic branching Call Tree with pruning & memo-hit badges for DFS/DP/Backtracking. |
| **11** | **Active "Be-the-Computer" & Predict-Next-Step Mode** | `active_do_mode` (`Do` Interactive Gate) | Pauses execution right before a key branch/mutation: asks 3-choice **"What happens on the next line?"** (`Predict`), lets the learner step into **"Be the Computer"** (click next active cell / update variable slot manually), or reorder scaffolded **"Adaptive Parsons"** code blocks. |

*(Orthogonal Cognitive Tone — **Not a Visual Lens**: **Story / Plain / Deep Formal Register** toggles narrative explanation depth seamlessly inside the Problem Pane & step captions across ALL 11+ visual lenses.)*

---

## 3. Adaptive Depth & "Still Don't Get It" Non-Repeating Ladder

1. **Top-Level Depth Switcher (`Beginner | Standard | Deep`):**
   - `Beginner`: Expands hidden implied steps (unpacking list comprehensions conceptually, showing intermediate expression evaluations, slowing step focus onto loop indices and variable bindings).
   - `Standard`: Default interview pacing highlighting algorithm invariants and data structure transitions.
   - `Deep`: Exposes stack frame pointers, `tracemalloc` deltas, CPython bytecode counters, and formal correctness proofs.
2. **"Still Don't Get It" Escalation Button:**
   -Tracks which lens the learner has viewed on the current concept (`seenLenses`). Clicking **`Still don't get it? Try another angle`** automatically transitions to the **highest-contrast unvisited modality** along a domain-tuned pedagogical escalation path (e.g., `Domain 2D Diagram` -> `Error Autopsy Common Pitfall` -> `Predict Next Step Interactive` -> `Memory Flow Reference Wires` -> `Brute vs Optimal Race` -> `Narrated Video Breakdown` -> `Socratic AI Tutor`) — **never repeating the same metaphor with reworded text**.
