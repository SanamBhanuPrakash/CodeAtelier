# Master Implementation Roadmap (Waves 1–10 with Mandatory Gates)

**Current State:** Wave 0 (**AUDIT, RESEARCH, CONCEPT DESIGN & SPECIFICATION COMPLETE**). Zero `app/src/` source edits have begun per `PART 14` directive.
**Execution Rule:** No wave unlocks its downstream content/UI surface until its explicit **Verification Gate** prints PASS with zero skipped or relaxed assertions.

---

## Wave 1 — Security, Sandbox & Runtime Hygiene (**GATE 1**)
**Priority:** Immediate P0 stabilization before any cloud features or UI expansion.
1. Fix BYOK quota bypass (`src/app/api/ai/route.ts:65-66,92,129,162,193`): reject invalid headers with `400`, isolate quotas cleanly, enforce server Zod validation on AI output, forward `voice` parameter, migrate `localToken` + in-memory counter architecture cleanly (`Redis` / session auth hooks ready).
2. Fix CSP & Proxy (`scripts/build-sandbox.mjs`, `next.config.ts`, `src/proxy.ts`): embed `<meta http-equiv="Content-Security-Policy">` inside `runner.html` & `js-runner.html`, configure `APP_HOSTNAMES` allowlist in `proxy.ts`, move `MAIN_CSP` toward nonced `script-src` while keeping `style-src 'self' 'unsafe-inline'` for `motion`.
3. Fix Python Tracer & AST Security (`src/python/tracer.py`, `src/python/error_rules.py`, `src/sandbox/runner.ts`):
   - Unblock `import heapq` / stdlib whitelists so `kth-largest-heap` passes **Probe-and-Catch**.
   - Lock `eval`/`Function`/`MessagePort` inside `runner.ts`; sanitize `**=`/`<<=` pow bombs, `import *`, shared stdlib isolation, nested float comparison, `__slots__` introspection (`TreeNode`/`ListNode`), keyframe `.slice(0, 500)`, and `bool-or-value-precedence` false positive (`error_rules.py:1059`).
4. Fix `PlaybackClock` `4×` reduced-motion bug (`src/lib/playback-clock.ts:73`) & dynamic `matchMedia("change")` subscriptions.
1. **Gate 1 Exit Check:** Fix `vitest.config.ts -> vitest.config.mjs` cleanly; `pytest` security + `kth-largest-heap` probe tests PASS; `/api/ai` (`PII` redaction, invalid BYOK `400`, zero server fallback) & CSP `<meta>`/HTTP header checks PASS.

---

## Wave 2 — Content Compiler, Legal Clean-Room & IndexedDB Migration (**GATE 2**)
**Priority:** Must lock before authoring any expanded curriculum so we never write `30k+ LOC` monolithic `.ts` files or lock returning users onto stale seeds.
1. Refactor monolithic TS seeds (`8,474` LOC across 5 `.ts` files) into structured `/content/` source packs + `scripts/build-content.ts` compiler emitting `public/content/catalog.json` + **Practice JSON** (`public/content/practice/<hash>.json`) while isolating **Assessment hidden tests** strictly inside server-side `curriculum_items.assessment_tests` (`BACKEND_AND_INFRASTRUCTURE_SPEC.md`).
2. Replace **43/43 pre-solved `starterCode`** with true `starterStub` signatures/docstrings (Python + polyglot) + enforce **stub-fails / wheat-passes / chaff-fails** in build CI.
3. Add `brute` -> `better` -> `best` multi-tier solutions + real line-range subgoals + `followUps` + `relatedProblemIds` across all 44 baseline problems.
4. Rewrite LeetCode `#1/#242/#3` verbatim statements completely & enable CI 5-gram originality + MDX XSS AST checks; publish live `/notices` route fixing `@anthropic-ai/sdk` (`Apache-2.0`), adding `esbuild`, and cleaning `THIRD_PARTY_NOTICES.md` mojibake.
5. Upgrade `local-db.ts` (`v2`: separate `catalog_cache` vs `user_drafts` via `contentHash` + `navigator.locks` multi-tab coordination + per-`(slug, lang)` debounced save queue).
- **Gate 2 Exit Check:** Build compiler produces `0` catalog drift (`44/44`), `43/43` stubs fail tests, `43/43` wheats pass, and returning-user IDB migration test PASSES.

---

## Wave 3 — Design System Overhaul, Layout Engine & Mobile/Bundle Fixes (**GATE 3**)
1. Replace conflicting `globals.css:5-18` `#f4efe6` + broken `--ink-secondary` + missing dark-OS overrides with exact **Blueprint Porcelain** & **Nocturnal Obsidian** tokens (`DESIGN_SYSTEM.md`), `@fontsource-variable/plus-jakarta-sans`, and remove unused `@codemirror/*` + `@fontsource-variable/fraunces` deps.
2. Delete `.bezel-outer > .bezel-inner` DOM bloat and nested boxes; eliminate raw Markdown backticks & raw `$O(...)` strings via `<RichCodeProse />`.
3. Rebuild Landing Page (`/` — **Concept 01** live interactive Two-Pointers/Rain-Water trace hero), Curriculum Hub (`/problems` — **Concept 03** unified 5-pillar sidebar + domain glyph table, zero pill stack), and Workbench Header (`<= 48px` `#FFFFFF` strip + **All / Selected Window Manager + Resizable Splitters (`Problem >= 320px`, collapsed tight-laptop drawer, `1024px` 2-pane smart default) + Single-Pane Fullscreen** — `SPATIAL_IA_AND_PLACEMENT_SPEC.md`, `Concept 05`).
4. **Fix Mobile `390×844` Blank Monaco** (`height: calc(100dvh - 100px)`, min `320px`) + horizontal overflows (`problems`, `studio`, `solve`, `SequenceDiagramView`) + left-clipping popovers + touch targets (`>= 24×24px` / `44×44px`).
5. **Unbundle synchronous Three.js** (`ProblemExplainerStage.tsx:4`), unify dead `VisualInspector` telemetry (`staticWarnings`, `TRUNCATION_LABELS`, `aria-live`) into active stage, break up `WorkbenchClient` (`2,046` LOC) with granular `StepperStore` subscriptions, and harden `WebGLContextPool` (`<= 1` active context + `dispose()` + Canvas2D fallback + demand-only rAF).
- **Gate 3 Exit Check:** Mobile `390×844` cold-load Monaco height `>= 240px`, `0` horizontal overflow on all routes, `0` Playwright axe WCAG 2.2 AA violations (Light & Dark OS), `0 KB` initial Three.js on `/solve/*`, and Playwright E2E running cleanly inside `.github/workflows/ci.yml`.

---

## Wave 4 — Multi-Language Hardening & Remote Compiler Tier (**GATE 4**)
1. Fix `polyglot-stepper.ts` critical defects: recursive `ArrayPattern`/`ObjectPattern` destructuring (`[a, b] = [b, a]`), container-aware C++ `.pop()`, integer `/` truncation, explicit `UnsupportedSyntaxError` (zero silent drops), `Array.from`/ReDoS/prototype hardening, Zod RPC verification (`js-sandbox-client.ts`), and `typescript.transpileModule` for TypeScript.
2. Integrate Tier-2 isolated remote execution worker (**Firecracker / `gVisor` `runsc` + `nsjail`**, `-ftemplate-depth=64`, blocked `/dev/urandom`/`proc` includes, `64 KB` stdout cap, SHA-256 compile cache, `BACKEND_AND_INFRASTRUCTURE_SPEC.md`) behind Redis concurrency caps for native C++20, Java 21, and Go 1.23 grading on Pro/Assessment tracks.
- **Gate 4 Exit Check:** Adversarial `[1..6],[7]` `median-two-sorted-hard`, C++ stack/queue parity, and Zod RPC/timeout tests ALL PASS.

---

## Wave 5 — Domain Visualizers, Semantic Particles & 10+ Explanations Architecture
1. Ship domain-faithful 2D/3D visual adapters (`VISUALIZATION_ENGINE_SPEC.md`): `d3-hierarchy` balanced Binary Trees & Tries, Linked List pointer diagrams (`ListNode` w/ cycle edges), `d3-force`/`elkjs` Adjacency Graphs, 2D DP recurrence tables, Elevation/Rain Water bars, Interval timelines, Binary Heap array+tree views, Bitmask LEDs.
2. Upgrade **Error-Lock Visual AST Autopsy** (`KokounutUI ai-stack-trace` + `ai-diff-review` adapted): crisp two-column **"Why Wrong (Red AST Fault)" vs "Valid Form (Emerald Fix)"** directly addressing user confusion on errors.
3. Build **7 Semantic Particle Field Modes** (`PARTICLE_SYSTEM_SPEC.md`), remove decorative `InstancedSwarmStage` filler, upgrade Video export (`mp4`/`webm` + synced clickable transcript + captions), and ship **Active "Do" Modes** (`Adaptive Parsons`, `Be-the-Computer`, `3-Option Predict`, `Bug Hunt`, `Beginner | Standard | Deep` Depth Switcher, `"Still don't get it"` progression).

---

## Wave 6 — Pillar I–IV Curriculum Expansion (`44` -> `165+` Problems & `/learn`)
1. Ship `/learn` **20 Programming Foundations** PRIMM modules (`Pointers`, `OOP classes`, `Functional closures/generators`, `CPython internals`, `progmiscon.org` 30-item diagnostic) + full `dictionary.ts` & glossary coverage.
2. Fill missing **20 Data Structures & 21 Algorithms** gaps cleanly (`BST`, `Union-Find`, `Dijkstra`/`Bellman-Ford`, `MST`, `KMP`, `Sorting algos`, `Deques`/`Monotonic Queue`, `Segment/Fenwick Trees`, `0/1 Knapsack`, `Bitmask DP`), raising catalog to **`165+`** compiled units with full `brute`/`better`/`best` diffs.

---

## Wave 7 — System Design & Protocol Interactive Simulator (**Concept 04**)
1. Implement discrete-event **`SysSimEngine`** + **Nocturnal Obsidian** UI (`/system-design`): tunable sliders (`QPS`, `Burst`, `Bucket`, `TTL`, `Replication Lag`, `Retry Jitter`, `Chaos Fault`), live telemetry HUD (`Allowed`, `429`, `P99`), `[Iso 3D | 2D Topo | Sequence]` views, exact mathematical equations, and live Failure & Latency log.
2. Author all **28 Core System Design Concepts** + **10 Interactive Case Studies** (`URL Shortener` through `Distributed Task Queue`), each linked to a Python implementation problem (`Implement TokenBucket`, `ConsistentHashRing`, `LRUCache`, `BloomFilter`, `CircuitBreaker`).

---

## Wave 8 — Cloud SaaS Infrastructure, Edge Caching & Monetization Launch
1. Move trimmed `/pyodide` & stripped `/vs` to immutable content-hashed Cloudflare R2 / CDN assets (`Cache-Control: immutable`, OPFS client WASM buffer persistence, `-50%+` trimmed size, zero `?v=Date.now()` cache busting).
2. Enable Postgres (`RLS` + PITR) + Supabase Auth + Redis sliding-window + micro-cent USD Lua quotas (`BACKEND_AND_INFRASTRUCTURE_SPEC.md`) + Stripe checkout & non-auto-renewing Annual Pro / Team subscriptions + verified IDB<->Cloud delta FSRS sync.
3. Implement Pro **Socratic AI Tutor** (`claude-haiku-4-5` + `claude-sonnet-5` w/ 1h prompt caching, SHA-256 decode response cache, and answer-leak guardrails) + AI System Design whiteboard reviewer.

---

## Wave 9 — Comprehensive Accessibility, Multi-Browser E2E & Load Benchmarking
1. Verify WebKit/Safari (`mp4` video fallback), Firefox, Chromium Desktop + Mobile across slow-3G CPU throttling & WebGL context-loss stress simulations.
2. Validate `< 4ms` step-scrub performance across 5,000-step executions, microVM sandbox concurrency limits, and full WCAG 2.2 AA certification.

---

## Wave 10 — Public Launch, Telemetry Feedback Loop & Continuous Improvement
1. Open public beta -> monitor activation (`Time to First Solved Trace`), Probe pass lift, Error-Autopsy self-fix rate, and funnel conversion.
2. Publish clean technical `write-manual` engineering docs for public learners (`CPython Trace Model`, `System Design Internals`) and run continuous red-team audits every release cycle.
