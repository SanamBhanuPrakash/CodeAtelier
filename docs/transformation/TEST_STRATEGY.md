# Comprehensive Verification & Automated Test Strategy

**Live Baseline (`eba17e2`, re-run today):** `npm test` (`vitest run`: `24/24` PASS), `npm run typecheck` (PASS), `npm run lint` (PASS).
**Critical Blind Spots Found (`sec_edb964eb` & `meta_a7bba688`):** Today's green Vitest suite executes pre-solved `starterCode` adapters on clean fixtures, skipping E2E in CI (`.github/workflows/ci.yml`), skipping `/api/ai`, skipping `tracer.py`, skipping `390×844` mobile cold-load Monaco geometry, and skipping dark-OS WCAG contrast verification.

---

## 1. Automated Test Pyramid & Mandatory Gates (`FAIL / PASS / BLOCKED / NOT VERIFIED`)

Never declare a gate or feature complete on mocked passes or filtered test runs. Every build merges through four enforced layers:

### Layer 1 — Static & Security Invariant Tests (`Vitest` / Node Scripts)
- **Content Compiler Verification (`Gate 2`):** On **100% of problems**:
  1. `starterStub` **FAILS** example & hidden tests (zero pre-solved starters!).
  2. `wheatSolution` (`brute`, `better`, `best`) **PASSES 100%** of examples + hidden + Day-3 transfer tests across Python & enabled polyglot targets.
  3. Every `chaffRobot` **FAILS** at least one test and maps cleanly to `violatedRuleId`.
  4. Generated `catalog.json` matches problem array counts verbatim (`0%` drift).
  5. **Anti-Verbatim Gate:** 5-gram / cosine check fails build if problem prose matches external competitive-programming text too closely.
  6. **Design & Prose Lint (`course-style` + `open-design` / `taste-skill` heuristics):** Rejects unparsed markdown backticks/raw `$O(...)` strings in UI prose and bans non-token inline hexes violating `DESIGN_SYSTEM.md`.
- **Polyglot AST & Sandbox Contract (`Gate 4`):**
  - Positive + **adversarial asymmetric** inputs (`[1,2,3,4,5,6], [7]` on `median-two-sorted-hard`), `std::stack` LIFO pop ordering (`C++`), `Queue.poll/offer` + `Collections.sort(strings)` (`Java`), multi-return unpacking (`Go`), integer floor division (`/`), and **explicit `UnsupportedSyntaxError` assertion** (no silent statement drops!).
  - Security payloads (`__proto__` string destructuring, `Array.from({ length: 1e8 })`, cyclic references, Zod RPC rejection on invalid payloads).
- **API Security Contract (`/api/ai/route.ts`):**
  - Tests missing auth, invalid `x-byok-anthropic-key: free` (must reject with `400` and **0** calls to `process.env.ANTHROPIC_API_KEY`), Redis rate exhaustion, valid BYOK isolation, Zod server output parsing, and prompt `voice` forwarding.

### Layer 2 — Python Sandbox Execution & Pytest Oracle Suite (`Gate 1 & Gate 3`)
- Run automated `pytest` directly against `src/python/tracer.py` & `src/python/error_rules.py`:
  - `run_chaff_probe` verified passing wheat across all curated problems **specifically including `kth-largest-heap` (`import heapq`)**.
  - OOP `__slots__` (`TreeNode`/`ListNode`/`TrieNode`), cycle-safe serialization, keyframe `.slice(0, 500)` compliance, float nested tolerance, mixed dict key ordering (`{1: "a", "2": "b"}`).
  - Security checks: block `**=`/`<<=` pow bombs, `import *`, `.__subclasses__()` module traversal, shared stdlib mutation persistence between runs.
  - Rule false-positive guard: ensure `if x == 1 or flag:` does NOT trigger `bool-or-value-precedence`.

### Layer 3 — Playwright Multi-Viewport E2E, Contrast & Visual Integrity (`CI Enforced!`)
Enable `npm run test:e2e` inside `.github/workflows/ci.yml` covering Chromium + WebKit matrix checks:
- **Mobile Cold-Load Monaco Assertion (`390×844`):** Cold-open `/solve/[slug]`, switch to `Code`, assert `.view-lines` boundingBox `height >= 300px`, assert `scrollWidth <= clientWidth` across `/`, `/problems`, `/learn`, `/solve/*`, `/system-design/*`, `/studio`.
- **Laptop `1280×720` & `1024×768` Layout Geometry Checks:** Assert zero wrapped toolbar rows inside Problem tabs (`Decode | Probe | Solutions | Follow-Ups`), Monaco height `>= 500px` with collapsed bottom drawer at `1280×720`, and `<= 2` active panes + slide drawer default at `1024×768` (`SPATIAL_IA_AND_PLACEMENT_SPEC.md`).
- **Dark-OS + Light Mode Automated Axe Contrast (`@axe-core/playwright`):** Assert `0` critical/serious WCAG 2.2 AA violations in both `colorScheme: 'light'` and `colorScheme: 'dark'` on every route (verifying >= `4.5:1` text and >= `3.0:1` UI borders!).
- **CSP & Sandbox Header Verification:** Assert HTTP responses & HTML `<meta>` tags on `/sandbox/runner.html` & `/sandbox/js-runner.html` enforce strict SRI/script CSP and nonced/locked `MAIN_CSP`.
- **Domain Visual & Video Smoke:** Assert `tree-max-depth-dfs` renders SVG hierarchy edges, `trapping-rain-water-hard` renders elevation bars, Error-Lock displays visual AST diff cards, and `PlaybackClock` stays idle under `prefers-reduced-motion: reduce`.
- **Persistence, Assessment & Tier-2 Sandbox Security:** Assert IDB v2 schema upgrade refreshes problem definitions cleanly while keeping `user_drafts` intact via `navigator.locks`, rejects `> 5 MB` corrupt backups, blocks client Assessment test tampering (`/api/v1/assess/submit`), blocks C++ compiler-bomb includes (`#include </dev/urandom>`, template recursion bombs), and eliminates `vitest.config.ts:1` CommonJS/ESM warning by migrating to `vitest.config.mjs`. Enable WebKit `.mp4` fallback tests in Linux Playwright container CI (`mcr.microsoft.com/playwright`).

### Layer 4 — Motion & Layout Frame Diff QA (`stageshow` / `taste-skill` Patterns)
- Periodically verify zero horizontal header shift (`layout-core.mjs` / `jumps-core.mjs` invariants), clean keyboard focus traversal (`Tab` trap in `⌘K` & Shortcuts modal), and `0` console/page errors.
