# Performance, Asset Budget & Memory Audit Report

**Verified Metrics Baseline (`app/` @ `eba17e2`):**
Measured via filesystem breakdown (`sec_edb964eb` / `meta_a7bba688`), DOM telemetry (`dom-metrics.json`), and line-level code inspection (`viz_8b791a76`).

---

## 1. Static Asset Footprint Breakdown (`31.31 MB` / `156` Files)

| Asset Directory | Measured Size | File Count | Primary Contents | Current Caching & Delivery Defects |
|---|---:|---:|---|---|
| `app/public/vs/` | **17.03 MB** | 141 | Monaco Editor v0.58 (`ts.worker` `7.08 MB`, `css.worker` `1.09 MB`, `html.worker` `755 KB`, `json.worker` `445 KB`, 14 non-English NLS locales, core workers) | **Zero `Cache-Control: immutable` headers** in `next.config.ts`; `~2.29 MB` of CSS/HTML/JSON workers + i18n NLS packs untouched anywhere (strip completely), while **`ts.worker` (`7.08 MB`) must be lazy-loaded on JS/TS language select** rather than loaded upfront on Python visits! |
| `app/public/pyodide/` | **12.65 MB** | 11 | `pyodide.asm.wasm` (`9.60 MB`), `python_stdlib.zip` (`2.55 MB`), 6 pure-Python wheels (`893 KB`, `friendly_traceback` `733 KB`) | `sandbox-client.ts:44-45` appends `?v=${manifest.generatedAt.slice(0, 19)}` -> **busts browser HTTP cache on every rebuild**; `getAssetsCopy()` (`:93-106`) calls `.slice(0)` on all `12.5 MB` buffers every boot (`~25 MB` RAM peak before transfer). |
| `app/public/sandbox/` | **1.63 MB** | 4 | `runner.html`, `runner.bundle.js`, `js-runner.html`, `js-runner.bundle.js` | **`js-sandbox-client.ts:92` appends `?v=${Date.now()}`**, guaranteeing `0%` browser cache hit rate on every cold sandbox launch! |
| **Total `app/public/`** | **31.31 MB** | **156** | Combined static client runtime | Re-downloaded excessively without CDN hash-immutable caching, Brotli edge compression, or OPFS caching. |

---

## 2. JavaScript Bundle, React Re-Render & Memory Bottlenecks

### A. Broken `next/dynamic` Code-Splitting (`ProblemExplainerStage.tsx:4`)
- `StageOrchestrator.tsx:50-96` wraps `SpatialMemoryDiorama`, `SpatialStructureSculptor`, `RecursionExtrusionTower`, and `InstancedSwarmStage` in `next/dynamic({ ssr: false })` specifically to keep `/solve/*` initial JS fast.
- **Root Leak:** `ProblemExplainerStage.tsx:4` executes synchronous top-level `import * as THREE from "three"` and `StatementAndProbePane.tsx:11` -> `WorkbenchClient.tsx:52` import it eagerly. **Result:** Every `/solve/*` load downloads, parses, and compiles Three.js even on text/2D visits!

### B. Monolithic Client Seed Payload (`8,474` LOC / `~306 KB` TS)
- `WorkbenchClient.tsx:22,25` bundles all 44 problems and 6-language adapters (`advanced-patterns-seed.ts` `119.5 KB`, `polyglot-adapters-extended.ts` `71.6 KB`, `extended-patterns-seed.ts` `54.6 KB`, `polyglot-adapters-core.ts` `35.1 KB`, `curated-seed.ts` `24.9 KB`) straight into the initial client chunk.
- **Growth Trap:** Scaling cleanly to `250+` DSA/CS/System Design problems in static `.ts` would bloat initial route JS to `1.5–3.5 MB`. **Fix (`Gate 2`):** Lazy-fetch per-slug JSON (`public/content/items/<slug>.json`) on demand!

### C. `StepperStore` Heap Copying & Full-Workbench Re-Renders
- `StepperStore.materialize()` (`src/lib/stepper-store.ts:113-263`) replays up to `49` trace steps from the nearest keyframe, calling `new Map(heap)` (`~500` objects max) on each intermediate `heapDelta` step into its `128`-slot LRU cache.
- Paired with `WorkbenchClient.tsx:169` consuming `useSyncExternalStore(store.subscribe, store.getSnapshot)` directly in the `2,046`-line parent component, **every single playback frame clones heap structures AND re-renders the entire Workbench tree** (`StatementAndProbePane`, Monaco prop diffing, header, drawer, SVG stages).

### D. 60 Hz Idle GPU/CPU Loops & WebGL Context Leaks
- **Continuous 60fps Burn While Paused:** `SpatialStructureSculptor` (`:172-212`), `RecursionExtrusionTower` (`:148-166`), `InstancedSwarmStage` (`:152-178` — re-uploading `640` matrix updates every frame!), `ProblemExplainerStage` (`:346-372`), `ParticleAlgoStage` (`:425-437`), and `AnimationLab` (`:309-850` — CPU-recomputing `TorusKnotGeometry` normals while paused and even when `webglUnavailable === true`!) never pause their `requestAnimationFrame` loops when paused or off-screen (only `SpatialMemoryDiorama:262` checks `IntersectionObserver`).
- **GPU Context Contention & Leaks:** `WebGLContextPool.acquire()` (`src/lib/webgl-context-pool.ts:41-88`) omits calling `renderer.dispose()` / `WEBGL_lose_context`; simultaneously active scenes (`explainer_3d` + right stage + `AnimationLab` GLSL compile check) risk context eviction on mobile GPUs; 4 components create shadow-casting `DirectionalLight`s without calling `.dispose()`.

---

## 3. Target Performance Budgets & Optimization Plan

| Metric | Current Baseline (`eba17e2`) | Wave 1–4 Target SLA | Key Engineering Actions |
|---|---|---|---|
| **Initial `/solve/[slug]` JS Payload** | Eager Three.js + `8,474` LOC seeds + `WorkbenchClient` monolith | **`<= 180 KB` gzipped** app shell JS (`0 KB` Three.js until `"3D"` tab activated) | Split `ProblemExplainerStage` 3D scene behind `next/dynamic`; move content seeds to runtime per-slug JSON fetch; uninstall unused `@codemirror/*` & `@fontsource-variable/fraunces`. |
| **Step Scrub Latency (`5,000` trace steps)** | Full workbench re-render + `new Map(heap)` per step | **`< 4 ms` frame time (`<= 60fps`)**; `< 20%` components re-rendered | Subscribe granularly (`useStepIndex`, `useActiveFrame`) inside isolated child panes; structural sharing / copy-on-write deltas in `StepperStore`. |
| **Static Asset Repeat Transfer (`public/`)** | **`31.31 MB` uncached** (`?v=Date.now()` busting in `js-sandbox-client`) | **`0 KB` repeat transfer** (cached) + **`~14–16 MB` cold trimmed** (stripped unused Monaco locales/workers) | Remove `?v=${Date.now()}`, add immutable content-hash URLs + `Cache-Control: immutable`, trim unused Monaco workers/NLS languages, serve via R2/CDN w/ Brotli + optional OPFS WASM cache. |
| **Idle CPU / GPU Utilization (Paused Visuals)** | 60Hz `rAF` + 640-instance buffer uploads + `TorusKnot` normals | **`0%` idle CPU/GPU when paused or offscreen** | Demand-driven render (`renderOnDemand()`) triggered only on pointer camera drag, resize, or `PlaybackClock` step advance + `IntersectionObserver`. |
| **Active WebGL Contexts Per Tab** | Up to `2–3` uncoordinated contexts | **`<= 1` active pooled WebGL context** (`Canvas2D` fallback always ready) | Enforce strict ownership disposal in `WebGLContextPool`; promote 2D interactive renderers cleanly when offscreen/evicted. |
