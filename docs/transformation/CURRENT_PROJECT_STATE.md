# Current Project State — CodeAtelier Baseline

**Snapshot Commit:** `eba17e2` (`feat: CodeAtelier v0.6 44-problem catalog, 6-language AST engine & 10-engine visualizers`)
**Prior Commits:** `dfc263a` (eslint ignore `public/vs`), `9d6b71b` (`CodeAtelier v0.5`)
**Working Tree Status:** Clean baseline prior to transformation waves (`untracked files inside app/: 0` with root `.gitignore` active)

---

## 1. Tracked Repository Inventory (`git ls-files`)

Total tracked files across `app/` and `docs/plan/`: **`109` files** (`89` in `app/`, `20` in `docs/plan/`).

| Directory | Tracked Count | Inventory (`app/` + `docs/plan/`) |
|---|---:|---|
| `app/src/app/` | 10 | `api/ai/route.ts`, `globals.css`, `layout.tsx`, `page.tsx`, `problems/page.tsx`, `robots.ts`, `sitemap.ts`, `solve/[slug]/page.tsx`, `solve/byop/page.tsx`, `studio/page.tsx` |
| `app/src/components/` | 10 | `AnimationLab.tsx`, `CodeEditor.tsx`, `CommandPaletteModal.tsx`, `LandingPage.tsx`, `ProblemExplainerStage.tsx`, `ProblemsHubClient.tsx`, `StatementAndProbePane.tsx`, `StudioRouteClient.tsx`, `VisualInspector.tsx`, `WorkbenchClient.tsx` |
| `app/src/components/visuals/` | 15 | `ComplexityLatticeStage.tsx`, `EngineRegistry.ts`, `InstancedSwarmStage.tsx`, `IsometricPipelineNetwork.tsx`, `MemoryFlowStage.tsx`, `PaperCadExplainer.tsx`, `ParticleAlgoStage.tsx`, `ProtocolNetworkStage.tsx`, `RecursionExtrusionTower.tsx`, `SequenceDiagramView.tsx`, `SequenceFlipStage.tsx`, `SpatialMemoryDiorama.tsx`, `SpatialStructureSculptor.tsx`, `StageOrchestrator.tsx`, `VerletPointerGraph.tsx` |
| `app/src/lib/` | 25 | `advanced-patterns-seed.ts`, `animation-curriculum.ts`, `curated-catalog.ts`, `curated-seed.ts`, `dictionary.ts`, `extended-patterns-seed.ts`, `glsl-safety.ts`, `iso-cad.ts`, `js-sandbox-client.ts`, `language-config.ts`, `local-auth-token.ts`, `local-db.ts`, `playback-clock.ts`, `polyglot-adapters-core.ts`, `polyglot-adapters-extended.ts`, `polyglot-adapters.ts`, `polyglot-stepper.ts`, `py-format.ts`, `sandbox-client.ts`, `sandbox-manifest.json`, `schemas.ts`, `stepper-store.ts`, `studio-pmrem.ts`, `trace-narration.ts`, `webgl-context-pool.ts` |
| `app/src/python/` | 2 | `error_rules.py`, `tracer.py` |
| `app/src/sandbox/` | 2 | `js-runner.ts`, `runner.ts` |
| `app/src/proxy.ts` | 1 | Loopback Host validation middleware |
| `app/tests/` | 3 | `e2e/workbench.spec.ts`, `unit/core.test.ts`, `unit/polyglot.test.ts` |
| `app/scripts/` & `app/vendor/wheels/` | 8 | `build-sandbox.mjs`, `manifest.json`, `asttokens-3.0.2`, `executing-2.3.0`, `friendly_traceback-0.7.61`, `pure_eval-0.2.4`, `pyflakes-4.1.0`, `stack_data-0.6.3` |
| `app/*` (configs, notices, lock) | 13 | `.env.example`, `.gitignore`, `DESIGN.md`, `eslint.config.mjs`, `next-env.d.ts`, `next.config.ts`, `package.json`, `package-lock.json`, `playwright.config.ts`, `postcss.config.mjs`, `THIRD_PARTY_NOTICES.md`, `tsconfig.json`, `vitest.config.ts` |
| `docs/plan/` | 20 | `00-INDEX.md` through `19-plan-self-review.md` |

*Subtotal in `app/src/`: `65` tracked source files (`10 + 10 + 15 + 25 + 2 + 2 + 1`).*
*Generated un-tracked runtime assets in `app/public/` (`156` files, **`31.31 MB`** = `32,827,004` bytes): `public/vs` (`17.03 MB`, `141` files), `public/pyodide` (`12.65 MB`, `11` files), `public/sandbox` (`1.63 MB`, `4` files).*

---

## 2. Live Verification Health at Baseline

- **Unit Tests (`npm test` -> Vitest v4.1.12):** **24/24 PASS** (`core.test.ts`: 13 tests, `polyglot.test.ts`: 11 tests). *Important nuance:* `polyglot.test.ts` runs against pre-solved adapters and curated inputs, masking `[a, b] = [b, a]` no-ops (`median-two-sorted-hard`) and C++ `.pop()` corruption.
- **Typecheck (`npm run typecheck`):** **PASS** (`tsc --noEmit`).
- **Lint (`npm run lint`):** **PASS** (`eslint .`).
- **CI Workflow (`.github/workflows/ci.yml`):** Runs `build:sandbox`, `next typegen`, `typecheck`, `lint`, `npm test`, and `npm run build` — **does NOT execute `npm run test:e2e`** (`playwright test`) and has no dependency/secret scanning.
- **Browser Audit Check:** `chrome_devtools` MCP subagent halted (`DevToolsActivePort` missing); Playwright Chromium (`1440×900` + `390×844` across all routes) passed load with `0` console/page errors while uncovering **7 structural UI/UX, contrast, and mobile layout failures** ([UI_UX_AUDIT.md](UI_UX_AUDIT.md)).

---

## 3. Baseline Gap Summary (Plan & Spec vs Actual Code)

1. **Product Identity & Design Conflict:** `app/package.json` still bears `version: "0.5.0"` and `name: "learn-coding-workbench"`; `/problems` metadata (`problems/page.tsx:7`) still prints `"16 curated Python problems"` despite **44 problems**; `globals.css:5-18` locks warm beige `#f4efe6` over `DESIGN.md`'s `#faf9f5`; dark-OS mode renders at `3.06–3.61:1` contrast failure; `@codemirror/*` (`6` packages), `@lezer/highlight`, `@fontsource-variable/fraunces`, and `zustand` sit unused in `package.json`.
2. **Pedagogical Defect (Critical):** **43/43 function problems ship pre-solved `starterCode` (`0` stubs!)**; `0/44` have `"better"` intermediate solutions; `40/44` degrade `subgoals` into single whole-file spans; `43/44` entries in `curated-catalog.ts` drift on hidden test / chaff / complexity counts; LeetCode `#1/#242/#3` wording is near-verbatim in `curated-seed.ts`; **System Design is 0/28 concepts & 0/10 case studies**; OOP, Functional, Pointers, BSTs, Union-Find, Sorting, Dijkstra, MST, and KMP are absent.
3. **Explanation & Visual Reality:** `trace-narration.ts` and `py-format.ts` flatten 2D matrices/trees/tries/linked lists at `depth >= 2` into 1D cells; all `ProblemExplainerStage` modes (`2d`, `cad`, `network`, `3d`, `video`) and `StageOrchestrator` engines render generic boxes or spinning octahedrons (`InstancedSwarmStage`) regardless of problem domain; `ProblemExplainerStage.tsx:4` leaks `three` synchronously into `/solve/*`; `PlaybackClock` speeds animations up **`4×`** on `prefers-reduced-motion`; `VisualInspector` dead-code hides `staticWarnings` and `aria-live`.
4. **Security & Correctness:** `api/ai/route.ts` allows bypassing daily API caps via invalid `x-byok-anthropic-key` headers; `runner.html` & `js-runner.html` lack `<meta>` CSP; `MAIN_CSP` ships `'unsafe-inline'`; `kth-largest-heap` self-fails Probe-and-Catch due to `import heapq` (`tracer.py:974`); `polyglot-stepper.ts` silently drops `[a, b] = [b, a]` destructuring, corrupts `stack.pop()`, and drops `Switch`/`Try`/`DoWhile`.

---

## 4. Planned `docs/plan/*` vs Current Baseline Reconciliation

All 20 prior planning files (`docs/plan/00–19`) were inspected. The current v0.6 baseline diverged cleanly on Monaco vs CodeMirror 6 (justified desktop IDE ergonomics, requiring mobile height fixes) and kept zero-eval sandbox isolation, but **abandoned or degraded** `docs/plan/02` (FSRS `/review`, `/learn` PRIMM track, Adaptive Parsons, Be-the-Computer, Hints Ladder), `03` (`viz.*` semantics, domain-specific trees/graphs/2D DP, switching ladder, flat 3D rules), `07` (strict nonced CSP, though React 19 + `motion` requires preserving `style-src 'self' 'unsafe-inline'`), and `08` (decoupled `content/` compiler + stub-vs-wheat checks + LeetCode anti-copying gate).
