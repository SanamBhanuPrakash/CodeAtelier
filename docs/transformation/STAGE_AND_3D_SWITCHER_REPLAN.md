# Re-Plan: Stage Orchestrator, Engine Switchers, Paper CAD, Force Graph & All 3D Views

**Triggered By:** Direct visual critique of live v0.6 screens ([media_1797398945093_0ad9fd46.png](file:///C:/Users/Sanam/.gemini/antigravity/brain/5515a137-35f0-4bd4-9345-96ca5afc47e5/.user_uploaded/media_1797398945093_0ad9fd46.png) `03 Paper CAD`, [media_1797399008292_f28bc1f9.png](file:///C:/Users/Sanam/.gemini/antigravity/brain/5515a137-35f0-4bd4-9345-96ca5afc47e5/.user_uploaded/media_1797399008292_f28bc1f9.png) `06 Verlet Force`) and open workspace file [AnimationLab.tsx](file:///D:/Projects/learn%20Coding/app/src/components/AnimationLab.tsx).
**Status:** Re-Planned Architecture Spec — **Must guide all Stage/3D/Dropdown work before writing Wave 3 & Wave 5 code.**

---

## 1. Exact Diagnosis of Why the Current Switchers & 3D Views Fail

### A. Switcher & Dropdown Breakdown (`StageOrchestrator.tsx` + `ProblemExplainerStage.tsx` + `EngineRegistry.ts`)
1. **Duplicate Split-Brain Menus:** The workbench puts **two separate multi-mode switchers** on the same screen:
   - Left pane (`ProblemExplainerStage.tsx:621-650`): `[2D Visual | Particle | Paper-CAD | Packet Net | 3D Scene | Video]` crammed inside `~255px` width.
   - Right pane (`StageOrchestrator.tsx:307-436`): `[2D Flow] [3D Spatial] [03 Paper CAD v] [Expand]`.
   Users see overlapping names (`Paper-CAD`, `Packet Net`, `Particle`, `3D`) in both columns, risk firing two simultaneous WebGL canvases, and cannot tell which switcher controls *problem explanation* vs *code execution tracing*.
2. **Broken Group Mapping on `[2D Flow | 3D Spatial | <Engine> v]` (`EngineRegistry.ts:16-117`, `StageOrchestrator.tsx:218`):**
   - `03 Paper CAD` is a 2D SVG component (`PaperCadExplainer.tsx`), yet `EngineRegistry.ts:59` sets `group: "3d_spatial"`, causing **`3D Spatial`** to highlight orange when viewing a 2D diagram!
   - When the user picks `06 Verlet Force`, `07 O(N) Growth`, `08 Particle Flow`, `09 Memory Flow`, or `10 Packet Net`, **neither `2D Flow` nor `3D Spatial` matches**, making the third control act like a mystery bucket.
   - Clicking `Engine ▾` (`StageOrchestrator.tsx:371-435`) drops an ungrouped scrolling list of `"01..10"` internal codenames (`3D Conductive Memory Vaults`, `3D Pointer Calipers & Hash Vault Drum`), includes an extraneous `"Pause Motion"` toggle conflicting with the stepper Play button above, and hard-anchors `w-80 right-0` inside an `overflow-hidden` container (`StageOrchestrator.tsx:221`), clipping off narrow viewports.
3. **Per-Level Tabs on `/studio` (`AnimationLab.tsx:926-957`):** Renders 8 wide `rounded-full` tabs + `Master Taxonomy` pill wrapping awkwardly on smaller windows, while maintaining a third completely separate Three.js pipeline (`threeHostRef`).

### B. Visual Failures in `03 Paper CAD` (`PaperCadExplainer.tsx` — Uploaded Image 1)
- **Chrome Congestion (`5` stacked horizontal controls):** Stage Stepper row + `[2D Flow | 3D Spatial | 03 Paper CAD]` row + `PaperCadExplainer` duplicate Telemetry row (`COMPLEXITY`, `MEMORY`, `TRAP GUARD`) + duplicate `[Replay] [Pause]` buttons + inner scrollable `1..4` pill rail + right-hand `< Back / Next >` buttons = **three independent navigation steppers** fighting inside `~550px`!
- **Clipped Isometric Solids (`:212-216, 311`):** `PAPER_STATIONS` extends to `x = 5.5, y = 2.7` (`1.4` cube depth on `y = 1.3`), exceeding `fitProjection` bounds (`[-4.8..-1.8]` to `[5.4..2.5]`). As seen clearly in the uploaded screenshot, `Trap Guard` and `Verified Out` slice right through the bottom frame edge.
- **Clipped Inner Step Strip (`:398-430`):** Inside the suffocated `~320px` left sub-pane (`xl:col-span-8`), `4 Emit Result` truncates mid-word inside a horizontal scrollbar.
- **5× Redundant Copy & Raw Markdown Literals (`:116-159, 443-513`):** `"return indices, not values"` prints **5 times simultaneously** (top chip, heading, purple `KEY IDEA`, crimson alert banner, `YOU'LL LEARN` bullet 1) alongside literal backticks `` `[0, 1]` ``.
- **Static Non-Data Geometry (`:41-97`):** `Input Stream -> Step Engine -> State Vault -> Trap Guard -> Verified Out` never changes shape or values across problems or steps.

### C. Visual Failures in `06 Verlet Force` (`VerletPointerGraph.tsx` — Uploaded Image 2)
- **Step-1 Empty Desert (`:72-127`):** At Step 1 (before entering function scope), `memFlow` has `1` module frame (`0 locals • L0`) and `0` heap objects. Since `nodes.length === 1` (`> 0`), the fallback `demo-heap` never spawns — leaving **one tiny orange circle (`radius: 30px`) with truncated `module (glob` overflowing its border** floating alone on a huge blank sheet!
- **Tiny Text Circles (`:99, 124, 341`):** `30px` circles cannot hold structured stack bindings (`nums=[2,7,11,15]`) or dict keys (`{2: 0}`); heap-to-heap wires (`ListNode.next`, `TreeNode.left/right`) are missing (`:162-174` attaches every spring exclusively to the top frame).

### D. Architectural Failures Across ALL 4 Existing 3D Views
1. **`SpatialMemoryDiorama` (`01`), `SpatialStructureSculptor` (`02`), `RecursionExtrusionTower` (`04`), `ProblemExplainer 3D`:**
   - **Indiscriminate Metallic PBR Trophy Slabs (`studio-pmrem.ts`):** Uses dark shiny brass/copper/steel blocks for arrays, recursion frames, and memory vaults without crisp geometric outlines, clear matte architectural contrast, or legible painted values directly on meshes (`RecursionExtrusionTower` has **zero text labels** anywhere!).
   - **Auto-Motion Always ON + Zero Camera UI:** All 4 components spin/sway continuously via `Math.sin(elapsed...)` (`SpatialMemoryDiorama:282`, `SpatialStructureSculptor:185`, `RecursionExtrusionTower:153`, `ProblemExplainerStage:364`) with **zero** `Front | Top | Iso | Reset Camera` controls and broken touch input (`SpatialMemoryDiorama:241` blocks touchscreens).
   - **Fake Domain Abstractions:**
     - `RecursionExtrusionTower` (`:203`): Fakes tower slab height via `Math.min(6, currentStepIndex + 1)` on iterative problems instead of showing a **real branching recursion/tree DAG**!
     - `InstancedSwarmStage` (`08`): Spawns **640 decorative hash-orbited octahedrons** disconnected from graph vertices, edges, BFS queues, or hash wells.
     - `SpatialStructureSculptor` (`02`): Draws floating bobbing cones and an unreadable spinning horizontal `hashDrum` cylinder without bucket keys or caliper rails.
     - `ProblemExplainerStage 3D`: Draws tiny `210px` duplicated array bars on the left pane, leaking `three` synchronously into `/solve/*` (`:4`) and colliding with right-pane WebGL contexts.

---

## 2. Re-Planned Switcher & Stage UX (Decluttered Unified Control Plane)

### Rule 1: One Authoritative Visual Studio (Eliminate Split-Pane Duplication)
- **Left Pane (`Problem & Probe`):** Strictly focused on **Problem Understanding**: Clean formatted Statement (`Story | Plain | Original`), Constraint X-Ray + Worked Examples (`RichCodeProse`, zero raw backticks), and **Probe-and-Catch** interactive challenges. Remove `ProblemExplainerStage`'s duplicate 6-tab mini WebGL/CAD/Network box from the tiny `23%` left sidebar cleanly (keep at most a collapsible 1-click **"Visual Intuition Preview"** button that focuses the main Stage cleanly!).
- **Right Pane (`Visual Studio Stage`):** Sole host of trace playback, visual problem walkthroughs, interactive Do drills, stdout, and Error-Lock AST Autopsy. Note: on `Step 1` or before clicking Run, **Visual Studio auto-hydrates seamlessly from `Example 1` starter trace** so no lens ever drops into an empty canvas!

### Rule 2: 2-Strip Slim Stage Header (`<= 76px` Total Chrome Height)
Never stack 3+ control rows or duplicate `[Replay]` buttons inside sub-views:
1. **Strip A — Unified Execution Transport (`36px`):**
   `[|<] [<] [▶ Play / Pause] [>] [>|]  [1x ▾]  Step 7 / 14  [====●-----]  L8: seen[2] = 0   |  [Pause Idle] [⛶ Fullscreen]`
   - Single source of play/pause truth! Inside child engines (`CAD`, `3D`, `Particles`, `Memory`), **never render a second Play/Replay/Step strip**.
2. **Strip B — Domain-Aware Lens Bar + Organized Popover Explorer (`36px`):**
   Replace `[2D Flow] [3D Spatial] [03 Paper CAD v]` with **4 direct high-frequency tabs + 1 crisp categorized `[All 12 Lenses ▾]` Popover**:
   `[Visual 2D]  [3D Space]  [Memory]  [Particles]   |   [All 12 Lenses ▾]`

#### Clean 3-Category Grouped Lens Popover (Zero Cryptic `01..10` Codes!)
When clicking `All 12 Lenses ▾` (clamped cleanly inside viewport via `popover-position.ts`, `Esc`/click-away close, arrow-key accessible, min width `340px` 2-column grid on desktop):

| Category | Lens Name | Underlying Engine Role | Best Used When... |
|---|---|---|---|
| **Trace & Code Visuals (4)** | **1. Domain 2D Diagram** *(Default)* | Problem-aware 2D SVG/Canvas (`Water Bars`, `Tree DAG`, `Graph Edges`, `2D DP Grid`, `Hash Buckets`, `Timeline`) | Seeing exact array/tree/graph indices & comparisons cleanly. |
| | **2. Stack & Heap Memory** | Upgraded `MemoryFlowStage` w/ structural heap inspection (`__slots__`, `ListNode` chains) | Understanding references, mutation, aliasing & GC drops. |
| | **3. Isometric Flow CAD** *(Fixed `03 Paper CAD`, 2:1 SVG)* | **Streamlined Single-Canvas Iso Diagram** (see Section 3 — classified cleanly with 2D Blueprints, never as 3D) | Tracing architectural data flow & key invariants visually without clutter. |
| | **4. Trace & Expression Matrix** | `ProtocolNetworkStage` + `SequenceDiagramView` + live Expression Zoom substitution | Stepping long loops line-by-line & watching exact intermediate math. |
| **Precision 3D Spatial (3)** | **5. 3D Problem Space** *(Adaptive 3D Engine)* | Elevation/Water Columns, 2D DP Terraces, Caliper Window Prism + Bucket Rack | When height, 2D matrices, windows, or buckets need spatial depth. |
| | **6. 3D Branching Call Tree** *(Replaces `RecursionTower`)* | True `(x, y, depth)` 3D Call Graph + Memo Cache Wall + Active Return Arcs | Recursive DFS, Backtracking pruning, Tree traversal, Top-Down DP. |
| | **7. 3D Memory Diorama** *(Upgraded `SpatialMemoryDiorama`)* | Matte CAD chamfered stack/heap + internal slot cutaways + pointer cables | Inspecting frame unwinding & heap indirection in 3D space. |
| **Physics, Video, Big-O & Drills (5)** | **8. Semantic Particle Field** | Data-bound 2D Physics & 3D GPU field (no unlabelled octahedrons!) | Intuition on Hash collisions, Sliding Window density & BFS ripples. |
| | **9. Interactive Memory Physics Graph** *(Fixed `06 Verlet`)* | Adaptive-width Node Cards + Heap-to-Heap Springs + Example 1 pre-hydration | Dragging pointers & visualizing cyclic Linked Lists / Tries interactively. |
| | **10. Big-O Scaling Race** | Side-by-side Brute vs Optimal + Live `N=4..64` benchmark curve (`ComplexityLattice`) | Proving *why* `O(N)` beats `O(N^2)` empirically. |
| | **11. Narrated Video & Transcript** | `PlaybackClock` step video + synced clickable transcript + `.mp4/.webm` export | Passive overview walkthrough before coding. |
| | **12. Interactive "Do" Practice** | `Predict Next Step`, `Adaptive Parsons`, `Be the Computer`, `Bug Hunt` | Active comprehension testing instead of passive watching. |

*(Context-Automatic Mode — Error Takeover: **`Error AST Autopsy`** auto-opens smoothly inside the Stage on syntax/runtime error with `"Common Traps"` quick switch, leaving Monaco focused cleanly on the failing line! And **Voice / Depth (`Story | Plain | Deep`)** sits cleanly in the Left Problem Header — never inside the visual lens menu.)*

*(Same clean grouped selector merges into `/studio` `AnimationLab`: compact domain pills `[Particles | 3D Geometry | Shaders | Physics | Procedural]` + preset selector + collapsible Lab Theory drawer instead of floating pills).*

---

## 3. Targeted Component Redesign Specs

### A. Redesigning `03 Paper CAD` -> Clean `IsometricBlueprintStage`
- **Remove completely:** Embedded telemetry pills bar (`COMPLEXITY`, `MEMORY`, `TRAP GUARD`), embedded `[Replay]`/`[Pause]` buttons, scrolling `1..4` step pill strip inside the canvas footer, `< Back / Next >` right column, `KEY IDEA` duplicate purple box, duplicate crimson alert pill, and `YOU'LL LEARN` checklist (`Problem` checklist belongs once cleanly in the Statement/Debrief flow!).
- **New Focused Single-Canvas Architecture (`width: 100%, aspect ~16:10`):**
  1. Top corner subtle floating pill (`<= 1` line): `Step 4/14 · Hash Ledger Lookup` (zero duplicate numbers).
  2. Crisp centered `fitProjection` isometric workspace with **generous `40px` margin** (`[-5.6, -2.6, 0]` to `[6.0, 3.2, 2.2]`) so **zero block edges or labels ever clip**.
  3. **Live Domain-Bound Isometric Stations (No Dead Cubes):** Stations dynamically reflect actual variables & steps:
     - *Station 1 (Input Rail):* Displays `nums = [2, 7, 11, 15]` tokens sliding onto pedestal.
     - *Station 2 (Predicate / Guard):* Shows `target - num = 9 - 7 = 2` (or active `trap` check highlighted ONLY on trap/guard steps).
     - *Station 3 (State Vault):* Cutaway open tray showing `{2: 0}` live entries!
     - *Station 4 (Output Lock):* Lights emerald with `[0, 1]` when return triggers!
  4. **One Clean Uncluttered Caption Strip Below Canvas:** 1 concise formatted sentence (`<RichCodeProse />`, rendering `[0, 1]` as real monospace code badges, **never raw backticks**). Users scrub freely via the single Stage Transport bar above!

### B. Redesigning `06 Verlet Force` -> `ForcePointerGraph`
- **Solved Empty-State Problem:** When active step has `<= 1` frame and `0` heap objects (`Step 1` `<module>`), display **`Example 1` Initial State Preview (`nums=[2,7,11,15], target=9`)** with a crisp non-intrusive badge `"Previewing Example 1 (Step into function to trace live allocations)"` — NEVER a single truncated circle in empty space!
- **Readable Pill-Free Card Nodes:** Draw rounded `128×46px` (or auto-measured width) CAD frame cards (`two_sum() · L4`) and multi-row Heap container rectangles (`[2, 7, 11, 15]`, `{2: 0}`) sized cleanly around formatted monospace text (eliminating `module (glob` border collisions permanently!).
- **Domain Graph Edges & Mobile Hardening:** Render heap-to-heap `next` / `left` / `right` / adjacency springs with curved Bezier directional arrowheads, `touch-action: none`, `pointercancel` cleanup, and responsive `ResizeObserver` coordinate scaling.

### C. Redesigning ALL 3D Views -> Crisp Architectural Spatial Precision
Across `Domain3DStage`, `TreeAndCallSpace3D`, `MemoryDiorama3D`, and `ParticleField3D`:
1. **Material & Lighting Pivot:** Replace noisy shiny gold/copper metallic shaders on dark slabs with **Clean Architectural Two-Tone Matte + Crisp Edge Outlines (`THREE.EdgesGeometry` + `LineSegments`)**, high-contrast cool porcelain (`#F8FAFC` / `#E2E8F0`) in Light mode and deep instrument slate (`#0F1623` / `#1E293B`) in Dark mode, accented strictly by semantic telemetry colors (`#2563EB` Pointer A / Water, `#D97706` Pointer B / Swap, `#059669` Match, `#DC2626` Error).
2. **Etched CanvasTexture Values Directly on 3D Surfaces:** Paint `[idx]`, `value`, `key -> val`, `fn(n)`, and `dp[r][c]` onto sharp `2x` HiDPI `CanvasTexture` decals on top/front faces — eliminating jittery HTML DOM pin drift!
3. **Standard Camera & Accessibility Bar on Every 3D View:**
   - Top-left micro camera toolbar (min `28px` buttons): **`Iso`** | **`Front`** | **`Top`** | **`Reset`**.
   - **Auto-Orbit & Idle Bobbing STRICTLY OFF BY DEFAULT** (zero nauseating sinusoidal sway on `Math.sin(elapsed...)`; camera only moves smoothly on user pointer drag/wheel or explicit `Iso/Front/Top` snap, with **touch drag supported everywhere**!).
   - **`IntersectionObserver` + Demand Rendering:** When paused (`paused === true`), off-screen, or `prefers-reduced-motion: reduce`, render loop halts at **0% GPU/CPU usage** (re-rendering 1 clean frame only on trace step, theme switch, camera click, or drag).
   - **True Single Active WebGL Context:** Enforced strictly by `WebGLContextPool` (`dispose()` + `WEBGL_lose_context` on lease handoff) with automatic seamless Canvas2D architectural fallback if GPU context limit is reached.

---

## 4. Implementation Alignment

All specifications above integrate directly into:
- [DESIGN_SYSTEM.md](file:///D:/Projects/learn%20Coding/docs/transformation/DESIGN_SYSTEM.md)
- [VISUALIZATION_ENGINE_SPEC.md](file:///D:/Projects/learn%20Coding/docs/transformation/VISUALIZATION_ENGINE_SPEC.md)
- [EXPLANATION_ENGINE_SPEC.md](file:///D:/Projects/learn%20Coding/docs/transformation/EXPLANATION_ENGINE_SPEC.md)
- [UI_UX_AUDIT.md](file:///D:/Projects/learn%20Coding/docs/transformation/UI_UX_AUDIT.md)
- Generated Visual Concept 05 (`concept_05_stage_3d_replan`) verifying the uncluttered 2-strip stage bar, open 3-category Lens Popover, and crisp two-tone architectural 3D scene cleanly before implementation.
