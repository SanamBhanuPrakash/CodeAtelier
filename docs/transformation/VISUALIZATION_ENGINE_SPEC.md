# Visualization & Multi-Engine Architecture Specification

**Objective:** Eliminate generic 1D array boxes, synchronous Three.js bundle leaks, silent WebGL context loss, broken reduced-motion multipliers, and domain blindness across all 20 Data Structures & 21 Algorithms.
**Companion Detailed Re-Plan:** See [STAGE_AND_3D_SWITCHER_REPLAN.md](file:///D:/Projects/learn%20Coding/docs/transformation/STAGE_AND_3D_SWITCHER_REPLAN.md) for the decluttered 2-strip Stage controls, 3-category Lens Popover, Paper CAD overhaul, Force Graph empty-state fix, and architectural 3D material/camera overhaul.

---

## 1. Domain-First Trace Normalization Pipeline (`tracer.py` & `trace-narration.ts`)

Every downstream 2D, 3D, and particle engine fails today (`viz_8b791a76` Audit §1A) because `tracer.py` and `py-format.ts` flatten 2D matrices, custom classes, linked lists, trees, and tries at `depth >= 2` into capped 1D string cells (`"[1, 3]"` or `"{... (2)}"`).

### Required Pipeline Upgrades (Wave 3)
1. **Structural Introspection in `tracer.py` (Python) & `polyglot-stepper.ts` (AST):**
   - Increase serializer reference depth cleanly (via cycle-safe `id_map`, removing dangling refs at `depth >= 3`) and serialize `__slots__` attributes (`TreeNode`, `ListNode`, `TrieNode`, custom OOP classes) explicitly via `getattr` fallback when `__dict__` is absent.
   - Emit semantic structure descriptors (`StructureSnapshot`) alongside raw locals + keyframes:
     - `binary_tree` (from `TreeNode` pointer graph *or* explicit `level_order` problem hint metadata)
     - `linked_list` (from `ListNode.next` pointer graph including cycle edge detection!)
     - `matrix_2d` (`list[list[scalar]]` rows × cols with `activeRow`/`activeCol` pointer detection — **never map `r` row cursor to Slot B on a 1D strip!**)
     - `graph_adj` (nodes, directed/undirected edge list, weights, `visited` set, `queue`/`stack` frontier)
     - `trie` (nested char dicts or `TrieNode` children -> real prefix DAG edge list)
     - `heap` (array index `(i - 1) // 2` rendered cleanly both as a binary pyramid tree AND synchronized flat buffer!)
     - `intervals` (`[[start, end], ...]` plotted along aligned numeric number-line tracks)
     - `bitset` (binary 32/8-bit register cells showing `AND`/`OR`/`XOR`/`<<` bit transitions)
2. **Semantic Event Stream (`viz.*` Optional Opt-In Hook & Auto-Inference):**
   - Support structured `viz` annotations inside reference solutions & trace instrumentation (`compare(i, j)`, `swap(i, j)`, `pivot(idx)`, `window(l, r)`, `push_frame(...)`, `memo_hit(key)`) plus clean pattern heuristics in `extractStepSceneModel`.
   - Extend pointer auto-detection (`py-format.ts:96-114`) beyond `{i,left}/{j,right}` to recognize **`mid`, `prev`, `nxt`, `top`, `row`/`r`, `col`/`c`, `mask`, `pivot`, `curr`, `slow`, `fast`**.
3. **Wire Orphaned Telemetry (`VisualInspector` Cleanup):**
   - Bring `extractNumericTimeline` (`trace-narration.ts:562`), `staticWarnings`, `TRUNCATION_LABELS`, `autopsy.allIssues`, and the single global **`aria-live="polite"`** step announcer out of the dead `VisualInspector` branch directly into the unified stage header/footer.

---

## 2. Domain-Specific Visual Adapter Matrix

| Domain Topology | `2D Domain Canvas` Renderer (`Svg` / `Canvas2D`) | `3D Spatial` Renderer (`Three.js` Lazy Module) | Required Problem-Specific Proof |
|---|---|---|---|
| **Two Pointers / Elevation / Bars** (`two-sum-sorted`, `container-most-water`, `trapping-rain-water-hard`, `largest-histogram-rect-hard`) | Vertical scaled bar chart w/ `[L]` & `[R]` calipers, filled cobalt water/area overlay (`min(Lmax,Rmax) - h[i]`), swept delta callouts | 3D extruded variable-height glass water columns & sliding brass/cobalt caliper gates | Matches **Concept 01 & 02** exact height/water math per step (`water += ...`). |
| **Trees & Tries** (`tree-max-depth-dfs`, `invert-binary-tree`, `binary-tree-level-order`, `trie-prefix-match`, BSTs) | Hierarchical Reingold-Tilford (`d3-hierarchy`) SVG node-edge tree + recursive depth badges / return values floating up edges | 3D layered depth tiers with illuminated active DFS path & return-value elevator pills | Shows parent->child topology, active call path, null children, and swap animation for `Invert Tree`. |
| **Linked Lists** (`reverse-linked-chain`, Floyd cycle, `LRU Cache`, merge lists) | Horizontal pointer node boxes (`[val | next ->]`) with real curved SVG pointer re-wiring (`prev`, `curr`, `nxt` tags + dashed loop edge on cycles) | 3D chain blocks connected by glowing Bezier conduits that detach & re-latch cleanly on `curr.next = prev` | Zero `{... (2)}` truncation; heap-to-heap pointers trace every pointer reassignment step! |
| **Graphs & Grids** (`island-cluster-count`, `word-ladder-bfs-hard`, `course-schedule-cycle`, Dijkstra, Union-Find) | Adjacency graph (`elkjs`/`d3-force`) OR 2D island cell matrix with synchronized `Queue` / `Visited` / `In-Degree` side rails & shortest-path edge relaxation highlight | 3D elevated island terrain / multi-layer BFS wavefronts radiating along active graph edges | Differentiates BFS queue waves vs DFS deep backtracking & Dijkstra min-heap pops cleanly. |
| **2D DP & Matrices** (`unique-grid-paths-dp`, `edit-distance-dp-hard`, Knapsack, LCS) | Full 2D indexed cell table (`dp[r][c]`) with diagonal/top/left recurrence dependency arrows highlighting the exact formula terms | 3D stepped cost terrain where `dp[r][c]` height shows accumulated optimum (`Front \| Top \| Iso` presets!) | Learner sees exactly *which* 3 neighbor cells contribute to `dp[i][j]`. |
| **Stacks, Queues, Heaps** (`valid-brackets`, `daily-temperatures`, `kth-largest-heap`) | Vertical LIFO stack cylinder / FIFO queue pipe / synced Heap Binary Tree + Flat Array view with sift-up/sift-down swap arcs | 3D vertical push/pop tower & heap pyramid with magnetic swap arcs | Fixes vertical vs horizontal alignment and makes heap indexing `2*i+1` intuitive. |
| **Intervals & Bit Manipulation** (`merge-intervals`, `insert-interval`, `single-unique-xor`, bitmasks) | Stacked horizontal numeric timeline tracks showing overlap merge zones; Bitwise 8/32-bit binary register showing bit-by-bit `XOR`/`AND` truth lights | 3D layered timeline lanes / glowing binary bit-gate registers | Eliminates flattened `"[1, 3]"` strings and decimal-only bitblind numbers. |

---

## 3. Core Graphics Reliability, `PlaybackClock` & `WebGLContextPool` Fixes

1. **`ProblemExplainerStage.tsx:4` Bundle Quarantine:** Replace top-level `import * as THREE from "three"` with dynamic `next/dynamic(..., { ssr: false })` inside the `"3d"` mode switch. Guaranteed **`0 KB` Three.js** parsed on `/solve/*` initial paint!
2. **Enforced Single Active WebGL Context (`webgl-context-pool.ts`):**
   - Maintain `maxActiveContexts = 1`. When a new owner acquires the lease, explicitly invoke the previous owner's cleanup (`renderer.dispose()`, geometry/material/light `.dispose()`, AND `gl.getExtension('WEBGL_lose_context')?.loseContext()`), falling back orphaned views automatically to crisp **Canvas2D Isometric / 2D Diagram rendering** (never blank black canvases!).
   - Move `AnimationLab`'s GLSL validation (`AnimationLab.tsx:872-919`) onto the active pooled renderer or a temporary single offscreen validator cleanly without holding duplicate contexts.
   - Re-enable touch drag controls inside `SpatialMemoryDiorama.tsx:240` (removing `pointerType !== "mouse"` block), add `touch-action: none` + `pointercancel` handlers everywhere, and mount **`Front | Top | Iso | Reset Camera`** presets with auto-orbit **OFF by default**.
3. **Fix `PlaybackClock` (`playback-clock.ts:73`) & Zero Idle GPU Drain:**
   - Delete the `this.reducedMotion ? this.speed * 4 : this.speed` hazard. Under `prefers-reduced-motion: reduce`, `PlaybackClock` pauses continuous loops cleanly and advances strictly step-by-step on user click/key (`duration` instant snap).
   - Subscribe dynamically to `window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", ...)` across all stages.
   - Enforce demand-driven rendering (`renderOnDemand()` + `IntersectionObserver`): when `paused === true` or off-screen, **zero `requestAnimationFrame` loops execute** (`0%` idle GPU/CPU drain).
4. **Hardened Video Export (`ProblemExplainerStage.tsx:560-609`):**
   - Feature-detect `MediaRecorder.isTypeSupported` cleanly across `video/mp4` (Safari/WebKit), `video/webm;codecs=vp9`, and `video/webm`, falling back gracefully with an explicit user toast if unsupported instead of throwing `NotSupportedError`.
   - Track & cancel timers cleanly on unmount, stop all `stream.getTracks()` in `finally`, ignore mid-recording speed/theme thrashing cleanly, and append download `<a>` to `document.body` before delayed `URL.revokeObjectURL`.
