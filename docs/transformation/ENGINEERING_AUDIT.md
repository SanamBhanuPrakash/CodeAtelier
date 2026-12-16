# Detailed Engineering Audit & Bug Ledger (`eba17e2`)

All findings below are verified against exact `file:line` coordinates in `D:\Projects\learn Coding\app\` and confirmed via Playwright captures, Vitest runs, and Meta-Evaluator static scripts.

---

## 1. P0 Critical Engineering Defects

| ID | File : Line | Verified Defect | Impact & Fix |
|---|---|---|---|
| **ENG-01** | `src/app/api/ai/route.ts:65-66,92,129,162,193` | `effectiveApiKey` checks `byokKey.startsWith("sk-ant-")`, falling back to server `ANTHROPIC_API_KEY`, while quota checks use `Boolean(byokKey)` truthiness. | Any bogus non-empty `x-byok-anthropic-key` spends unlimited server API credits. Fix: compute strict `isValidByok`, reject malformed headers with `400`, never fall back to server key when header is present. |
| **ENG-02** | `src/python/tracer.py:974` vs `extended-patterns-seed.ts:756` | `validate_safe_byop_ast` allows `ast.ImportFrom` only (blocks `ast.Import`). **`kth-largest-heap` starts with `import heapq`.** | Clicking **Probe-and-Catch** on curated `kth-largest-heap` rejects CodeAtelier's own wheat solution (`Disallowed AST node: Import`). Allow explicit whitelisted `ast.Import` names (`heapq`, `collections`, `math`, `bisect`, `itertools`, `functools`, `random`). |
| **ENG-03** | `src/lib/polyglot-stepper.ts:1656-1682` | `assignTarget()` skips `ArrayPattern`/`ObjectPattern`, returning `val` unchanged (`:1681`). `polyglot-adapters-extended.ts:740,760` (`median-two-sorted-hard`) executes `[a, b] = [b, a]` as a silent **no-op**. | Fails silently on any asymmetric inputs like `[1,2,3,4,5], []` (masked today because seeded tests mostly pass `a.length <= b.length`). Implement recursive pattern assignment evaluating RHS first. |
| **ENG-04** | `src/lib/polyglot-stepper.ts:601` | `preprocessCpp` globally rewrites `.pop()` -> `.shift()`. | Breaks `std::stack` LIFO semantics (only untested today because seeds use `vector::pop_back`). Track variable container type (`stack` vs `queue`). |
| **ENG-05** | `src/lib/playback-clock.ts:73` | `const effSpeed = this.reducedMotion ? this.speed * 4 : this.speed;` drives looping 2D video (`ProblemExplainerStage.tsx:395`). | Accelerates animations **4× faster** under `prefers-reduced-motion: reduce` (dangerous vestibular trigger). Fix: stop auto-loop / step deterministically cleanly under reduced motion. |
| **ENG-06** | `src/components/WorkbenchClient.tsx:1133,1153,1560` + `CodeEditor.tsx:520` | Mobile `< lg` sets `min-height` only (`height: auto`) down the entire flex tree to `<Editor height="100%" />`. | **Monaco renders `0px` tall blank viewport on `390×844` mobile.** Give mobile code pane an explicit viewport `height` + `flex flex-col` wrapper. |
| **ENG-07** | `src/app/globals.css:5-18, 315-340` | `--bg` (`#f4efe6`) overrides `#faf9f5`; `--ink-secondary` resolves to `#6e695f`; `[data-theme="dark"]` lacks `@media (prefers-color-scheme: dark)` parity (`3.06–3.61:1` fail). | Locks entire UI in off-spec beige and fails WCAG 2.2 AA contrast in dark OS. |
| **ENG-08** | Seed files (`43/43` function problems) + `curated-catalog.ts` | `43/43` `starterCode` ship complete working answers (`22/43` byte-identical to `best`); `curated-catalog.ts` drifts on `43/44` counts/complexities; `#1/#242/#3` copy LeetCode wording. | Eliminates coding practice completely + misleads users + creates DMCA liability. Replace with stubs & compiled content pipeline. |
| **ENG-09** | `src/lib/local-db.ts:70-88` | `loadAllProblems()` inserts missing IDs only; existing IDs never refresh. | Fixes to starter stubs, tests, or statements will **never appear** for returning learners without seed version migration. |
| **ENG-10** | `src/components/ProblemExplainerStage.tsx:4` + `webgl-context-pool.ts:41-88` | Static `import * as THREE` bundles Three.js synchronously on `/solve/*`; pool eviction never disposes renderer or loses context. | Bloats initial workbench bundle and leaks concurrent WebGL contexts (`left + right + studio`). |

---

## 2. P1 Silent Polyglot, Serialization & Orchestration Defects

1. **Additional Silent Polyglot AST Bugs (`src/lib/polyglot-stepper.ts`):**
   - `BinaryExpression` `/` (`:1825`) produces floating-point results for C++/Java/Go integer division (`(lo + hi) / 2 -> 1.5`).
   - `evalStatement` `default: return;` (`:2220`) silently ignores `SwitchStatement`, `DoWhileStatement`, `TryStatement`/`ThrowStatement`, while `AssignmentExpression` silently ignores `??=`, `&&=`, `||=`, and object spread `{ ...a }` (`:1792`) and rest params `...args` (`:2239`) vanish.
   - Java `Queue` methods (`offer`/`poll` missing on Array `readMember` `:1720-1732`; `.peek()` mapped to `.back()` at `:800`; `Collections.sort` uses numeric diff `:1332`, failing `List<String>`; `new boolean[n]` fills `0`).
   - Go multi-value assignments (`a, b := fn()` `:1124`), single-var `range`, char math `'c' - 'a'` (`NaN`), and 3-arg `make` break.
   - `js-sandbox-client.ts:195-251` trusts iframe RPC JSON via TypeScript `as` with zero Zod runtime validation; `polyglot-stepper.ts:1581,2345` never clamps keyframe heaps to `.max(500)` prior to `CompiledEventsArtifactSchema.parse` (`:2342`).
   - `runPolyglotComplexityProbe` (`:2626-2681`) scales only index-0 arrays/strings and misclassifies `MAX_STEPS`-saturated `O(N^2)` algorithms as `O(1)` (`truncated: false` hardcoded).
2. **Python Tracer & Rule Engine (`src/python/tracer.py` & `error_rules.py`):**
   - `tracer.py:69,105-112,596` collapses `__slots__` objects (`TreeNode`/`ListNode`), omits `_private` attrs, truncates bigints at 512 chars (`ValueError` past 4,300 digits), omits heap bounds check (`.slice(0, 500)` missing at `:686`), leaves dangling refs at `depth >= 3` (`:70`), parses JSON before `try` (`:434`), and mishandles nested floats / mixed dict key types / `{True} == {1}` (`:799-835`).
   - `error_rules.py:1059-1068` produces false-positive `bool-or-value-precedence` on `if x == 1 or flag:`, unconditional `.append()`/`.clear()` return warnings (`:1048`), multi-line `def` regex breaks (`:230`), and corrupt `for (...; i++)` JS->Py translation hints (`:328-350`).
3. **Orphaned & Duplicated Orchestration (`VisualInspector`, `StageOrchestrator`, `WorkbenchClient`):**
   - `VisualInspector.tsx:164-373, 469-659` (toolbar, tabs, `staticWarnings`, `TRUNCATION_LABELS`, `autopsy.allIssues`, `aria-live="polite"` at `:303`) is dead runtime code whenever `WorkbenchClient:1526` passes `embeddedStage` + `pinnedView="memory_flow"`. `inspectorView` state (`WorkbenchClient:235,433,471`) does nothing.
   - `WorkbenchClient.tsx` (`2,046` LOC, `86` hooks) merges half-synced `voice` & `register` states (`:221-222`), overwrites `saveProblemTimerRef` across quick problem switches (`:346`), and warms Pyodide with static seed starter code instead of IndexedDB drafts (`:516`).
   - `StatementAndProbePane.tsx:81-89` mutates React state (`setState`) synchronously inside render when switching problems.
   - `ProblemsHubClient.tsx:38` bypasses `local-db`'s `loadAllProblems()` merge logic and ignores dynamic URL pattern params.
4. **3D/Canvas Reliability & MediaRecorder Bugs (`ProblemExplainerStage`, `AnimationLab`, `VerletPointerGraph`):**
   - 5 renderers (`SpatialStructureSculptor`, `RecursionExtrusionTower`, `InstancedSwarmStage`, `ProblemExplainerStage`, `AnimationLab`) burn 60Hz CPU/GPU while `paused === true` or off-screen.
   - `MediaRecorder` (`ProblemExplainerStage.tsx:560-609`) crashes Safari (`video/webm` unsupported), leaks `MediaStream` tracks & `setTimeout`, aborts mid-recording on speed/theme toggle, and revokes blob URLs immediately on anchor click without attaching to DOM.
   - Touchscreens blocked completely in `SpatialMemoryDiorama:240-241` (`e.pointerType !== "mouse"`), missing `touch-action: none` + `pointercancel` in `VerletPointerGraph` & `AnimationLab`, and horizontal arrowhead/overflow bugs in `MemoryFlowStage:249` & `SequenceDiagramView:230`.

---

## 3. Clean-Up Actionable Backlog Summary
- Remove dead `@codemirror/*` (`6`), `@lezer/highlight`, `@fontsource-variable/fraunces`, `zustand`, unused `.cm-*` CSS (`globals.css:204-240`), and dead `VisualInspector` wrappers (migrating active warnings, `TRUNCATION_LABELS`, and `aria-live` announcer directly into the active stage controller).
- Split `WorkbenchClient.tsx` into isolated domain modules before adding System Design / CS Foundations workflows.
