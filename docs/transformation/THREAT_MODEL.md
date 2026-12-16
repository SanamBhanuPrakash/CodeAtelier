# Threat Model — CodeAtelier Platform (STRIDE)

**Scope:** Browser Main Origin, Opaque Pyodide WASM Sandbox, Opaque ES/AST Polyglot Sandbox, `/api/ai` + Future Remote MicroVM Tier, Local IndexedDB Persistence, and Content Compiler Supply Chain.

---

## 1. Trust Boundaries & Adversaries

| Boundary ID | Crossing Edge | Trusted vs Untrusted Data |
|---|---|---|
| **TB-1** | Untrusted User Code -> Pyodide Sandbox (`iframe sandbox="allow-scripts"`) | Untrusted Python code + test inputs cross `MessageChannel` into isolated null-origin iframe; serialized JSON telemetry returns to Host. |
| **TB-2** | Untrusted User Code (JS/TS/C++/Java/Go) -> AST Runner (`js-runner.html`) | Untrusted source text parsed by Acorn / preprocessed; serialized JSON telemetry returns to Host (currently unvalidated by Zod on client!). |
| **TB-3** | Browser -> Next.js `/api/ai` & Remote MicroVM Sandbox (Future Tier 2) | Untrusted user code, trace diffs, statements, `x-byok-anthropic-key`, and auth tokens cross HTTP boundary to backend servers & Anthropic SDK. |
| **TB-4** | Imported JSON Backups / Local IndexedDB (`learn_coding_stage1_v1`) -> UI Renderers | Exported JSON files re-imported by users render into problem cards, notes, and editor state. |
| **TB-5** | Third-Party Build Assets / External Skills / GitHub Content -> Repo & Client `/public/` | Wheel files (`app/vendor/wheels`), npm packages (`pyodide`, `monaco-editor`, `lucide-react`), and upstream skill code pulled by maintainers. |

**Adversary Profiles:** (A1) Malicious user submitting infinite loops/memory bombs/reflection escapes/prompt injections; (A2) Cost-abuse attacker scripting server AI/compute APIs without paying; (A3) Cross-user attacker tampering shareable backup/problem links for stored XSS; (A4) Automated scraper / IP copier probing problem statements or hidden test answers.

---

## 2. STRIDE Matrix Across System Surfaces

| Category | Concrete Threat in CodeAtelier Today | Current Severity | Required Mitigation & Verification |
|---|---|---|---|
| **Spoofing** | Process-global `localToken` embedded in SSR HTML fails across horizontally scaled/serverless workers and provides zero identity verification on `/api/ai`. Malformed `Sec-Fetch-Site`-absent clients rely solely on `Origin` header matching. | **High** | Enforce per-session signed cookies / JWT (`Supabase Auth` / HMAC) on cloud APIs; treat `localToken` strictly as localhost single-node mode; verify exact Host/Origin allowlist via `env`. |
| **Tampering** | 1) Pre-solved `starterCode` + exported backup JSON + additive `local-db.ts` imports could overwrite problem state/oracles locally. 2) `kth-largest-heap` AST gate false-rejects `import heapq`. 3) `js-sandbox-client` trusts unparsed JSON RPC objects from sandbox via TS `as`. | **High** | Separate immutable server/compiled problem truth (wheat/tests) from mutable user drafts cleanly in IndexedDB; parse **all** `MessageChannel` outputs via Zod schemas in `js-sandbox-client.ts` identical to `sandbox-client.ts`. |
| **Repudiation / Telemetry Poisoning** | Shared mutable Python modules (`collections`, `math`, `heapq`) persist user monkey-patches across subsequent runs/chaff probes inside a single Pyodide instance; `tracer.py` `global` trace tampering is reachable via Python `__subclasses__()` introspection. | **Medium–High** | Run untrusted user execution & chaff probes inside disposable/reset Worker sub-contexts (or snapshot/reset globals + builtins + `sys.setrecursionlimit` cleanly in `finally`), isolate `tracer` inside closure/C-protected namespace. |
| **Information Disclosure** | 1) Future problem bundles carrying `wheat` reference solutions/hidden test expectations in client JSON allow trivial DevTools/View-Source cheating in Interview Mode if grading stays client-only. 2) Server upstream error leak (`safe` today via HTTP status only). | **Medium** | Keep Practice Mode local-first (client trace + instant feedback); in verified Interview/Assessment Mode (Pro), withhold hidden edge tests & `best` solution server-side behind grading API. Never echo raw BYOK keys or server tracebacks in HTTP responses. |
| **Denial of Service (DoS)** | 1) **AI Quota Drain (`P0`):** `x-byok-anthropic-key: x` drains server `ANTHROPIC_API_KEY` unlimitedly. 2) **Sandbox Hang/OOM (`P1`):** Python `"a" * 10**9`, `pow(pow(...), 256)`, `**=`; JS ReDoS `/(a+)+$/`, `Array.from({ length: 1e8 })`; Pyodide probe loop > `8,000ms` timeout. 3) **Backup Upload OOM:** Multi-hundred MB JSON import freeze. 4) **Main Thread Freeze:** Idle `InstancedSwarmStage` & `AnimationLab` 60fps CPU loops + `AnimationLab` multi-context GLSL teardown. | **Critical (`P0`)** | Fix BYOK key gate (`validByok` only, zero server fallback when header supplied); enforce Redis token/cost budgets; shift Pyodide/AST runners into **Dedicated Web Workers inside sandbox** (`Worker.terminate()` hard interrupt on `> 2,500ms` stall — freeing frozen UI); enforce `<= 5 MB` upload limit & `.max(...)` bounds; disable idle 60fps loops & WebGL duplicate contexts. |
| **Elevation of Privilege / XSS** | 1) `MAIN_CSP` allows `script-src 'self' 'unsafe-inline'` in production; zero `<meta>` CSP in `runner.html` / `js-runner.html`. 2) Markdown/LaTeX upgrade (`RichCodeProse` / MDX lessons) without strict sanitizer + CSP nonces creates Stored XSS via shared backups or custom problems. 3) Remote MicroVM execution (Tier 2 C++/Java/Go) risks container escape / SSRF / fork bombs if misconfigured. | **Critical** | Migrate `MAIN_CSP` to per-request cryptographic nonces (keep `style-src 'self' 'unsafe-inline'` for React 19 `motion`), embed `<meta>` CSP in sandbox HTMLs, **ban `dangerouslySetInnerHTML`** across all React UI components (use pure-React JSX/Shiki token rendering cleanly), and deploy Tier 2 C++/Java/Go compilers strictly inside ephemeral rootless `gVisor` / Firecracker microVMs (`--network=none`, `--pids-limit=32`, `--memory=256m`, `read-only` rootfs). |

---

## 3. Supply Chain & Copyright Threat Mitigation

- **Skill & Component Vetting Gate:** Every third-party repository (`starc007/ui-components`, `kokonutui`, `logo-design`, `rohitg00`) undergoes explicit license + trademark + CSP check (`SKILL_EVALUATION.md`). Rejected `DavidHDev/react-bits` (`Commons Clause v1.0`) and `Motionsites-AI` (proprietary media/UTM injection).
- **Anti-Verbatim LeetCode Gate:** Automated CI cosine / 5-gram check blocks importing or authoring statements with `>= 40%` n-gram similarity to public competitive-programming statements; immediately rewrites `curated-seed.ts` `#1`, `#242`, `#3` (`DSA_CONTENT_STRATEGY.md`).
