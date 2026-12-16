# System & Application Architecture Review

**Scope:** Re-architecting CodeAtelier from a 44-problem monolithic client bundle into a modular, scalable 2027 SaaS platform capable of `250+` CS/DSA/System Design units across 6 languages.

---

## 1. Critical Structural Weaknesses Identified

### A. Static TypeScript Content Monolith (`8,474` LOC / `~306 KB`)
- Today's `WorkbenchClient.tsx:22,25` imports `CURATED_SEED_PROBLEMS` and `polyglot-adapters*` synchronously:
  - `advanced-patterns-seed.ts` (`2,841` lines, `119.5 KB`), `polyglot-adapters-extended.ts` (`2,364` lines, `71.6 KB`), `extended-patterns-seed.ts` (`1,467` lines, `54.6 KB`), `polyglot-adapters-core.ts` (`1,212` lines, `35.1 KB`), `curated-seed.ts` (`590` lines, `24.9 KB`).
- **Scaling Breakdown:** Multiplying by `5x` to cover CS Foundations, 20 DS, 21 Algos, 150+ Interview problems, and 28 System Design + 10 Case Studies projects to **`~1.5–3.5 MB` (`30k–50k+ LOC`)** of client-bundled TS, slowing TypeScript checks, breaking incremental delivery, and driving the **`43/44` catalog drift** observed between seeds and `curated-catalog.ts`.

### B. Client Bundle Leak (`ProblemExplainerStage` vs `StageOrchestrator`)
- `StageOrchestrator.tsx:50-96` isolates heavy Three.js modules (`SpatialMemoryDiorama`, `SpatialStructureSculptor`, `RecursionExtrusionTower`, `InstancedSwarmStage`) behind `next/dynamic({ ssr: false })`.
- However, `ProblemExplainerStage.tsx:4` writes a static `import * as THREE from "three"` at top level, imported synchronously by `StatementAndProbePane.tsx:11` -> `WorkbenchClient.tsx:52`, pulling Three.js + `studio-pmrem` into every `/solve/*` route on initial paint.

### C. WebGL Context Lifecycle & Single-Pool Eviction Failure
- `WebGLContextPool.acquire()` (`src/lib/webgl-context-pool.ts:41-48,82-88`) detaches listeners on eviction without disposing the outgoing `WebGLRenderer` or invoking `WEBGL_lose_context`. Meanwhile, `/solve/*` permits two concurrent Three.js contexts (`explainer_3d` in left pane + Stage 3D in right pane) alongside `AnimationLab`'s unpooled GLSL validator (`AnimationLab.tsx:872-919`), risking GPU context exhaustion on iOS/mobile and low-VRAM machines.

### D. Fragile Multi-Language Execution Contract (`polyglot-stepper.ts`)
- `polyglot-stepper.ts` (`2,681` LOC) uses regex rewriting (`preprocessCpp`, `preprocessJava`, `preprocessGo`, `preprocessTypeScript`) parsed into an Acorn ES subset (`AstInterpreter`).
- While fast offline for simple loops/arrays, regex rewriting causes silent semantic corruption (C++ `.pop()` global overwrite `:601`, `[a, b] = [b, a]` destructuring no-op `:1656`, float division `7/2`, silent `Switch`/`DoWhile`/`Try` statement drops `:2220`, missing `collections.deque` / `PriorityQueue` / pointers / classes).

### E. State Management & Persistence Flaws
- `WorkbenchClient.tsx` (`2,046` LOC, `86` hooks) subscribes directly to `StepperStore` (`:169`), causing full workbench tree re-renders on every step, while `StepperStore.materialize()` allocates full `new Map(heap)` copies (`stepper-store.ts:113-263`).
- `local-db.ts:70-88` inserts missing problem IDs once and **never updates existing IDs**, locking returning learners onto buggy stale `starterCode`/tests/statements even after repo updates. Meanwhile `saveProblemTimerRef` (`WorkbenchClient.tsx:346`) shares a single debounced timer across all problems (losing edits on quick problem switching).
- Dynamic SSR forcing (`solve/[slug]/page.tsx:7`, `byop/page.tsx:5`) prevents CDN static/PPR caching merely to emit an unauthenticated process-global `localToken` (`local-auth-token.ts:7-12`).

---

## 2. Target 2027 Architecture

### A. Compile-Time `content/` Pipeline (`Wave 2 / Gate 2`)
Replace handwritten `.ts` seed arrays with structured authoring modules under `/content/`:
```
content/
  foundations/<slug>/{meta.yaml, lesson.mdx, starter.py, wheat.py, checks.json, explainer.json}
  dsa/<slug>/{meta.yaml, statement.mdx, stubs/{py,js,ts,cpp,java,go}, solutions/{brute,better,best}.{py,...}, chaffs/*.py, tests.json, explanation-spec.json}
  system-design/<slug>/{meta.yaml, steps.mdx, topology.json, simulator-model.ts, bridge-challenge.md}
scripts/build-content.ts   --> validates Zod + Stub-Fails / Wheat-Passes + LeetCode n-gram overlap + MDX XSS AST check
                           --> emits public/content/practice/<hash>.json (learning mode) + server-only Postgres `curriculum_items.assessment_tests` (Assessment/Pro isolation!)
```
- **See Full Production Blueprint:** Postgres DDL + RLS, offline IDB v2 delta sync protocol (`navigator.locks`), Redis Lua micro-cent quotas, `gVisor`/Firecracker compile-bomb defenses, and Cloudflare R2 + OPFS asset caching are detailed end-to-end in [BACKEND_AND_INFRASTRUCTURE_SPEC.md](file:///D:/Projects/learn%20Coding/docs/transformation/BACKEND_AND_INFRASTRUCTURE_SPEC.md), and exact pixel-budgeted workspace layouts in [SPATIAL_IA_AND_PLACEMENT_SPEC.md](file:///D:/Projects/learn%20Coding/docs/transformation/SPATIAL_IA_AND_PLACEMENT_SPEC.md).
- **Zero manual catalog maintenance:** `catalog.json` (difficulties, hidden/chaff counts, complexities, prerequisites, related links) is derived strictly at build time (`0%` drift).
- **Schema-versioned IndexedDB & User Overlay:** `local-db.ts` stores `problemContentVersion` per item + clean `userDrafts` separate from immutable problem definitions, updating read-only specs seamlessly on publish while preserving user code & notes.

### B. Unified Two-Tier Polyglot & System Simulation Runtime
1. **Tier 1 (Zero-COGS Client Browser Sandbox — Free & Instant Trace):**
   - **Python 3.14:** Hardened opaque-iframe Pyodide WASM + `tracer.py` emitting structured domain descriptors (`TreeNode`, `ListNode`, `GraphAdj`, `Matrix2D`, `Heap`, `Trie`, `IntervalSet`, `Bitmask`) and normalized semantic trace events (`viz.*`).
   - **JavaScript / TypeScript:** Hardened `js-runner.ts` (`typescript.transpileModule` for full TS generics/interfaces/enums instead of fragile regex stripping) + fixed Acorn `AstInterpreter` supporting recursive destructuring (`[a, b] = [b, a]`), explicit `UnsupportedSyntaxError` (never silent no-op drops), cycle-safe formatting, and Zod schema validation on host RPC (`js-sandbox-client.ts`).
   - **Normalized Adapter Trace Engine:** Curated polyglot reference visualizers for instant offline playback in C++/Java/Go.
2. **Tier 2 (Authenticated Remote MicroVM Sandbox — Pro/Team Full Language Fidelity):**
   - Route arbitrary user-written C++20 (`g++ -std=c++20`), Java 21 (`javac`/`java`), Go 1.23 (`go run`), and large stress inputs to an isolated container pool (**Judge0 / Piston / `gVisor` / Firecracker**, strict memory/CPU/PID cgroups, zero network egress), streaming test verdicts and optional trace telemetry safely back to the client.

### C. Visualization & UI Component Decoupling
- Extract `WorkbenchClient.tsx` (`2,046` LOC) into clean focused hooks/stores (`useWorkbenchLayout`, `useProblemDrafts` per-ID storage, `useTraceRunner`, `useStepperSlice` granular Zustand/external-store selector for active step only) + composable panes (`ProblemPane`, `CodePane`, `VisualizationStagePane`, `ExecutionDrawer`).
- Enforce **single-owner `WebGLContextPool`** (`maxConcurrentContexts = 1`) with explicit renderer disposal + `loseContext()` on owner transfer, auto-fallback Canvas2D renderers (`[3D | 2D Exact | ... ]`), and dynamic lazy loading of `three` only when `3D` lens is selected.

### D. Zero-Egress Asset & Cloud Infrastructure
- Remove unused `@codemirror/*` (`6`), `@lezer/highlight`, `@fontsource-variable/fraunces`, `zustand` (or pick ONE unified store).
- Serve immutable version-hashed `/pyodide/<hash>/*` & trimmed `/vs/<hash>/*` (dropping unused CSS/HTML/JSON/non-EN NLS assets or lazy-loading TS worker) from Cloudflare R2 / CDN with `Cache-Control: public, max-age=31536000, immutable` (`95%+` egress savings).
- Replace in-memory `localToken` + `globalThis.__stage1AiDailyCount` with Edge/Postgres/Supabase Auth (`user_id`), Upstash/Redis sliding-window quotas + BYOK header bypass fix, and SHA-256 cached common AI explanations.
