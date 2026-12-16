# Independent Meta-Evaluator & Red-Team Adjudication Report

**Adjudicator:** Independent Meta-Evaluator (`a7bba688-8149-4715-945a-280f6f8c7358`)
**Verification Standard:** Direct disk AST checks, luminance/contrast math verification, static bundle measurements, primary `gh api` source verification, and live `npm test` / `tsc` / `eslint` verification (`0` unverified assumptions).

---

## 1. Specialist Audit Cross-Verification Verdicts

| Specialist Claim Under Scrutiny | Meta-Evaluator Verdict | Verified Evidence & Critical Nuances | Mandatory Architectural Ruling |
|---|---|---|---|
| **BYOK Quota Bypass (`route.ts:65-66,92,129,162,193`)** | **VERIFIED & UPGRADED (P0)** | `effectiveApiKey` tests `startsWith("sk-ant-")` and falls back to `ANTHROPIC_API_KEY`; quota checks use bare truthiness (`byokKey ? ...`). Passing `x-byok-anthropic-key: free` grants unlimited free calls against server billing. Also exposed process-local `__stage1AiDailyCount` resets & `force-dynamic` SSR `localToken` leakage. | Gate strictly on `validByok`, return `400` on invalid BYOK headers with ZERO server fallback, migrate quotas to Redis + auth (`Gate 1`). |
| **Sandbox & Main CSP (`build-sandbox.mjs`, `next.config.ts`)** | **VERIFIED WITH NUANCE (P0/P1)** | `runner.html` / `js-runner.html` lack `<meta>` CSP tags; `MAIN_CSP` ships `script-src 'unsafe-inline'`; `next.config.ts:4` reads `sandbox-manifest.json` only at boot; `proxy.ts` blocks non-localhost prod domains with `403`. *(Note: current `runner.bundle.js` SRI hashes on disk DO match `sandbox-manifest.json`.)* | Embed non-`frame-ancestors` sandbox `<meta>` CSP + request nonces in `proxy.ts` + prod `APP_HOSTNAMES` allowlist (`Gate 1`). |
| **`[a, b] = [b, a]` No-Op & Polyglot Silent Bugs (`polyglot-stepper.ts`)** | **VERIFIED + 6 NEW BUGS EXPOSED (P0)** | Verified `assignTarget()` (`:1656-1682`) skips `ArrayPattern` -> `median-two-sorted-hard` (`polyglot-adapters-extended.ts:740,760`) drops `[a, b] = [b, a]` silently (`vitest` missed because 5/6 seeds satisfy `a.length <= b.length` and `md-1` collides accidentally on midpoint 1; `[1,2,3,4,5,6], [7]` returns `0`!). C++ `.pop()` (`:601`) breaks `stack<T>`. Meta-Evaluator exposed 6 more silent bugs (`/` float division, Java `Queue.poll/offer/peek` tail mismatch, silent `Switch`/`DoWhile`/`Try` `default: return;` drops, `??=`/`||=` no-ops, `Array.from({ length: 1e7 })` OOM, Go tuple/C++ structured binding failures). | Fix AST `assignTarget`, replace silent `default: return;` with explicit `UnsupportedSyntaxError`, split Tier-2 general polyglot execution to remote isolated microVM (`Gate 4`). |
| **Mobile `390×844` Blank Monaco (`WorkbenchClient`)** | **VERIFIED (Exact CSS Proof, P0)** | `< lg` root (`:1560`), `renderCodePane` (`:1133`), and flex chain `:1137 -> :1138 -> :1153` supply only `min-height`, never definite `height`. `height="100%"` inside flex item `:1153` resolves to `0px` once loading fallback unmounts (`tests/e2e/workbench.spec.ts:326` missed by resizing desktop instead of cold mobile load). | Set definite mobile height (`h-[55dvh] min-h-[340px]`) + `flex flex-col` on `:1153` + add Playwright `390×844` cold-load height check (`Gate 3`). |
| **Dark-OS WCAG Contrast (`globals.css:315-340`)** | **VERIFIED (Contrast Math, P0)** | Dark background rules (`:42-77`) trigger via `@media (prefers-color-scheme: dark)` cleanly on `/`, `/problems`, `/studio`, **but** `:330-340` overrides `--ink-muted`/`--ink-secondary` and `.iso-ink` ONLY under `[data-theme="dark"]` (never set outside `/solve/*`). Dark-OS `#6e695f` fails at **`3.61:1` (`--bg`), `3.30:1` (`--surface`), `3.06:1` (`--surface-2`)**. | Unify all semantic tokens under both `[data-theme="dark"]` AND `@media (prefers-color-scheme: dark)` (`Gate 3`). |
| **`43/43` Pre-Solved Starters & Catalog Drift (`curr_e3fd411e`)** | **VERIFIED & EXPANDED (P0)** | Direct AST execution confirms **`43/43` function problems** carry passing `starterCode` (`22/43` byte-identical to `best`); all 44 polyglot starters are pre-solved; LeetCode `#1/#242/#3` verbatim risk; `43/44` catalog drift (`hiddenTestCount`/`chaffCount`/complexity). | Strict `starterStub` vs `wheatSolution` split, rewrite `#1/#242/#3`, compile `catalog.json` automatically at build (`Gate 2`). |
| **Three.js Leak, `PlaybackClock` 4×, `InstancedSwarmStage` (`8b791a76`)** | **VERIFIED (P0)** | `ProblemExplainerStage.tsx:4` statically bundles `three` on every `/solve/*` visit; `PlaybackClock:73` runs `speed * 4` continuously under `prefers-reduced-motion`; `InstancedSwarmStage` renders 640 unlabelled hash octahedrons (`hasMutation` + `step * 0.22` only). | Dynamic split `3D` explainer tab, fix `PlaybackClock`, replace decorative swarm with semantic particle fields (`Gate 3`, `Wave 5`). |
| **GitHub Repo Verdicts & `style-src` Nuance (`31de79d1`, `15609d8e`)** | **VERIFIED WITH NUANCE** | Confirmed `DavidHDev/react-bits` (`Commons Clause v1.0`), `Motionsites-AI` (proprietary `media` + UTM injection), `nexu-io/open-design` (React `18.3.1` + PostHog/Langfuse telemetry). Noted `starc007`/`kokonutui` use `motion` inline `style` attrs -> **impossible** to pair with strict `style-src 'nonce-...'` (`docs/plan/07:19`). | Reject incompatible/proprietary kits; cherry-pick clean MIT React 19 primitives cleanly without `dangerouslySetInnerHTML`; retain `style-src 'self' 'unsafe-inline'`. |

---

## 2. Four New P0/P1 Blind Spots Exposed by Independent Meta-Review

1. **`kth-largest-heap` Self-Fails Probe-and-Catch (`tracer.py:974` vs `extended-patterns-seed.ts:756`):**
   `validate_safe_byop_ast` allows `ast.ImportFrom` only (forbidding `ast.Import`), so Probe-and-Catch rejects our own curated `kth-largest-heap` wheat solution (`import heapq` -> `"Disallowed AST node: Import"`).
2. **IndexedDB Seed Lock-In for Returning Users (`local-db.ts:70-88`):**
   `loadAllProblems()` skips existing IDs on subsequent boots. Without versioned schema migration (`contentHash`), returning users keep old pre-solved starters and buggy statements forever!
3. **`31.31 MB` Uncached `public/` Footprint + Cache Busting (`js-sandbox-client.ts:92`):**
   Zero `Cache-Control: immutable` headers + `Date.now()` cache busting + duplicate `12.5 MB` `.slice(0)` RAM copies create heavy cold-boot latency and avoidable egress overhead (`PERFORMANCE_REPORT.md`).
4. **Static `8,474`-LOC `.ts` Monolith Cannot Scale to 250+ Units:**
   Scaling current `.ts` files 5–6× bloats initial client chunks toward `1.5–3.5 MB`. Compile-time `content/` -> per-slug JSON (`Gate 2`) is mandatory **before** Wave 4–7 curriculum authoring.

---

## 3. Prerequisite Approval Order Summary
Execute strictly cleanly: **Gate 1 (Security & Tracer Hygiene)** -> **Gate 2 (Compiled Content Pipeline & Stub Fix)** -> **Gate 3 (Redesign UI, Mobile Monaco, Dark-OS Contrast & Bundle Split)** -> **Gate 4 (Polyglot AST & Remote Execution Contract + CI E2E)** -> **Waves 5–10 (Domain Visuals, Semantic Particles, 165+ DSA, System Design Simulator, Cloud SaaS)**.
