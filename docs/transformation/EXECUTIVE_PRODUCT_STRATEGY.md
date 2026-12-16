# Executive Product Strategy — CodeAtelier 2027

**Status:** Wave 0 Baseline Locked (Pre-Implementation)
**Baseline Commit:** `eba17e2`
**Product Thesis:** Category-defining, trace-first Computer Science, Algorithm Mastery, and Interactive Systems Simulation Platform

---

## 1. The Category Problem & Market Vacuum

Modern software engineers, students, and self-taught builders are forced across four disconnected product silos to achieve competency:

1. **Trace Debuggers (`Python Tutor`, `Futurecoder`):** Show stack frames and variables for beginner scripts, then hit a hard ceiling (Python Tutor caps traces at 1,000 steps; Futurecoder stops before OOP, data structures, and interview prep).
2. **Algorithm Visualizations (`VisuAlgo`, `OpenDSA`, `Runestone`):** Render textbook animations detached from the learner's live code editor or rely on dated academic interfaces.
3. **Coding Interview Judges (`LeetCode`, `NeetCode`, `AlgoMonster`, `AlgoCademy`):** Grade black-box `Accepted` / `Wrong Answer` pass/fail results. When code fails or passes by brute force, learners receive zero spatial proof of pointers, memory mutation, stack/heap aliasing, or empirical Big-O scaling inside their own code.
4. **System Design Platforms (`ByteByteGo`, `Educative`, `Hello Interview`, `Designed-to-Scale`, `Protocol Explorer`):** Deliver static diagrams, reading-heavy prose, or deterministic slide shows decoupled from real code execution, parameterized load injection, or code-level data structure primitives (`Token Bucket`, `LRU Cache`, `Consistent Hash Ring`, `Bloom Filter`).

**CodeAtelier's Wedge:** Combine a zero-eval in-browser comprehension workbench (live stack/heap telemetry, Constraint X-Ray, Probe-and-Catch mutant testing, multi-language Syntax-Error Autopsy, empirical Big-O timing probes, and **12 normalized explanation lenses**) with a full multi-tier CS curriculum (Foundations -> 20 Data Structures -> 21 Algorithms -> Coding Interview Patterns -> 28 Core System Design Concepts & 10 Parameterized Case Studies).

---

## 2. Strategic Positioning & Ideal Customer Profiles (ICPs)

We explicitly reject competing on "problem volume alone" (LeetCode's 3,000+ unguided prompts) or generic AI chatbot wrappers. Our positioning rests on **Verifiable Mental Models**:

| Segment | Primary Persona | Core Pain Today | CodeAtelier Value Proposition | Conversion Trigger |
|---|---|---|---|---|
| **ICP-1: CS Beginners & Bootcamp Switchers** | Early Python/JS builders encountering runtime crashes & syntax walls | Raw tracebacks are intimidating; static textbooks fail to build a working notional machine (`=` aliasing, off-by-one, mutability bugs). | Zero-install local sandbox; multi-language Error-Lock Autopsy showing why wrong code breaks vs valid fix; PRIMM + Predict + Parsons interactive exercises. | Free Local Mode builds habit; upgrades for Socratic AI debugging & guided study roadmaps. |
| **ICP-2: FAANG / High-Bar Interview Candidates** | Mid-to-Senior SWEs preparing under time pressure | Rely on memorizing template code (`NeetCode`/`AlgoMonster`); freeze when interviewers ask variations, invariants, or complexity proofs. | Probe-and-Catch robot verification before coding; Brute -> Better -> Best progressive diffing; live Memory/Tree/Graph/DP + empirical `O(N)` vs `O(N^2)` proof; multi-language execution. | Upgrades to **Pro ($19/mo or $149/yr)** for full Interview + System Design Simulator + AI Interviewer. |
| **ICP-3: Senior Engineers & Architects** | Backend/Full-stack engineers preparing for Systems Design rounds | Static ByteByteGo diagrams fail to internalize tail latency, retry storms, thundering herds, or token-bucket backpressure mechanics. | Interactive discrete-event System Design Simulator (live QPS/Burst/Failure sliders + isometric flow + packet trace log) wired directly to Python implementation challenges. | Pro / **Team ($39/seat/mo)** for collaborative architecture labs & cohort analytics. |
| **ICP-4: CS Instructors & Technical Teams** | University instructors & engineering L&D leads | Grading handwritten traces / manually assembling interactive slide decks is slow; existing OSS tools lack modern UX. | Portable offline-capable lab sandboxes, deterministic replay URLs, FSRS review telemetry, and cohort progress analytics. | **Team / Campus Licensing** with SSO & cohort dashboards. |

---

## 3. Product Architecture Pillars (v0.6 -> 2027 SaaS)

### Pillar 1 — Uncluttered Precision UI (Blueprint Porcelain + Nocturnal Obsidian)
- **Single-purpose workbench:** Strip the current 18-control header and 10–12 stacked chrome bars down to a `48px` primary header (`[Overview] [Catalog] [Cmd+K] [Language] [Run] [Tests] [Layout]`), zero nested double-bezels, crisp `1px` structural hairlines, and `0–120ms` physical feedback (`DESIGN_SYSTEM.md`).
- **Two calibrated surface systems:** Warm editorial daylight canvas for reading, problem-solving, and Python/DSA trace comprehension (**Blueprint Porcelain**: `#F8FAFC` / `#FFFFFF` / `#2563EB`); precision dark instrument canvas for System Design Topology, Packet Simulators, Shaders, and Dark-OS mode (**Nocturnal Obsidian**: `#090D16` / `#0F1623` / `#38BDF8`).

### Pillar 2 — Multi-Modal Explanation Engine (12 Normalized Lenses + Interactive "Do" Modes)
- Replace generic 1D flat boxes with domain-accurate renderers (`TreeNode` balanced trees, adjacency graphs, 2D DP recurrence matrices, trie prefix DAGs, binary heap pyramids, heap-wired linked lists, timelines, bitwise registers).
- Pair passive **Watch** lenses (`Domain 2D`, `Stack & Heap Memory`, `Isometric Flow CAD`, `Trace & Expression Matrix`, `3D Problem Space`, `3D Branching Call Tree`, `3D Memory Diorama`, `Semantic Particles`, `Force Pointer Graph`, `Big-O Scaling Race`, `Narrated Video + Transcript`, plus auto **`Error AST Autopsy`**) with active **Do** drills (`Adaptive Parsons`, `Be-the-Computer`, `3-Option Predict`, `Bug Hunt`, `Subgoal Scaffolding`).

### Pillar 3 — Two-Tier Execution Engine (Client WASM/AST + Remote gVisor/Judge0 Sandbox)
- **Tier 1 (Zero-COGS Client Sandbox):** Hardened opaque-iframe Pyodide WASM (`Python 3.14`) and pure ES AST (`JavaScript`/`TypeScript`) with full debugger telemetry, `0` server CPU spend, offline capability, and immutable CDN caching.
- **Tier 2 (Authenticated Polyglot Sandbox — Pro/Team):** Replace the fragile regex-to-JS C++/Java/Go translator for general interview submissions with a real container/microVM compiler runner (Judge0 / Piston / `gVisor`), keeping client-side normalized trace adapters for deterministic instant visualizers.

### Pillar 4 — Unified Curriculum & System Design Simulator
- Expand from today's 44 partially drifting seeds (`43/43` pre-solved starters!) to a compile-time-verified `content/` repository (`MDX + structured JSON/YAML`) covering **Foundations -> 20 Data Structures -> 21 Algorithms -> Interview Prep -> 28 Core System Design Concepts + 10 Live Case Studies**.

---

## 4. Monetization, Pricing & Defensible Unit Economics

| Tier | Target Price | Included Capabilities | Margin / Cost Profile (Labeled Estimates) |
|---|---|---|---|
| **Free (Local-First Core)** | **$0** | CS Foundations preview, core 14-Pattern starter catalog, full client-side Pyodide & JS/TS AST visual debugger, Probe-and-Catch, Error-Lock Autopsy, Browser IndexedDB persistence, valid user-supplied **BYOK** Anthropic toggle. | **Near-$0 compute COGS:** Static R2/Cloudflare Pages assets (`Cache-Control: immutable`, **$0** egress on R2), client WASM execution, no unauthenticated server LLM billing. |
| **Pro (Individual Mastery)** | **$19 / mo** or **$149 / yr** (Student `.edu`: **$9 / mo**) | Full 150+ DSA bank (Brute / Better / Best diffs & Follow-ups), Complete 28-Concept + 10 Case Study Interactive System Design Simulator, Cloud FSRS sync across devices, Remote C++20/Java 21/Go 1.23 microVM grading, Managed Socratic AI Tutor (`claude-haiku-4-5` + `claude-sonnet-5` w/ 1h prompt caching & Redis quotas). | **Est. Gross Margin ~80–85%:** Estimated capped AI inference (`~$1.00–$2.50/active pro user/mo` via prompt caching + deterministic SHA-256 decode caching) + metered microVM compile containers (`~$0.20–$0.50/user/mo`). Non-auto-renewing annual option builds high customer trust vs LeetCode/AlgoMonster complaints. |
| **Team / Bootcamp / University** | **$39 / seat / mo** | Pro features + Cohort analytics, Instructor custom-problem compiler (`content/` packs), Deterministic shareable trace links, SAML/OIDC SSO, Progress CSV/ProgSnap2 exports. | **Est. Gross Margin ~85%+** with predictable seat commitments and institutional retention. |

**Asset Delivery Economics Proof (`v0.6` -> Target):**
- **Measured Baseline Today (`app/public/`):** `31.31 MB` (`32,827,004` bytes across `156` files: `17.03 MB` Monaco `/vs`, `12.65 MB` `/pyodide`, `1.63 MB` `/sandbox`), served **without** `Cache-Control: immutable` and actively cache-busted by `js-sandbox-client.ts:92` (`?v=${Date.now()}`).
- **Financial Risk at Scale:** Serving `~13–18 MB` per cold visit on `$0.15/GB` standard cloud egress at 100k cold sessions/mo costs **`~$195–$270/mo`** in raw bandwidth alone before compute or AI.
- **Target Remediation:** Strip strictly unused `css`/`html`/`json` workers (`~2.29 MB`) + non-EN NLS locales while **lazy-fetching `ts.worker` (`7.08 MB`) only when JavaScript/TypeScript is selected**, enable immutable content-hashed caching + Brotli + R2/Cloudflare Pages zero-egress edge storage + OPFS WASM cache -> reduces repeat transfer by >95%.

---

## 5. Risk Register & Non-Negotiable Go-Live Gates

Public commercialization is **explicitly blocked** until four sequential engineering gates pass (see [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md) and [META_REVIEW_REPORT.md](META_REVIEW_REPORT.md)):

1. **Gate 1 — Security & Runtime Hygiene:** Fix BYOK server-key quota bypass (`api/ai/route.ts:65-66,92,129,162,193`), move process-local quotas to Redis + real auth, add `<meta>` CSP to `runner.html`/`js-runner.html`, fix `proxy.ts` Host allowlist, unblock `import heapq` in `tracer.py` for `kth-largest-heap`, and eliminate `PlaybackClock` `4×` reduced-motion acceleration (`playback-clock.ts:73`).
2. **Gate 2 — Content Compiler & Legal Clean-Room:** Migrate monolithic `.ts` problem arrays (`8,474` LOC) to build-time compiled `content/`, replace all **43/43 pre-solved starters** with true stubs, fix **43/44 catalog drift**, add `local-db.ts` schema migration so returning users receive updated problems, rewrite near-verbatim LeetCode `#1/#242/#3` text with CI n-gram enforcement, and publish live `/notices` (`Apache-2.0` fix for `@anthropic-ai/sdk` + `MPL-2.0` / `PSF-2.0` compliance).
3. **Gate 3 — Core UI, Bundle & Visual Foundation:** Unbundle synchronous `three` from `ProblemExplainerStage.tsx:4`, fix mobile `390px` `0px`-height Monaco bug (`WorkbenchClient.tsx:1133,1560`), fix Dark-OS WCAG Contrast `3.06–3.61:1` failures (`globals.css:330`), and replace decorative `InstancedSwarmStage` with semantic data-bound rendering.
4. **Gate 4 — Polyglot Execution Contract & Automated CI E2E:** Fix `[a, b] = [b, a]` destructuring no-op and C++ `.pop()` FIFO corruption in `polyglot-stepper.ts`, add explicit `UnsupportedSyntaxError` failures, enable Playwright E2E + CSP header + dark-OS axe tests inside `.github/workflows/ci.yml`.
