# Wave 4 Specification — Beyond-FAANG Polyglot Engine & Zero-Trust Tier-2 Remote Compiler

**Branch:** `feat/codeatelier-2027`  
**Baseline:** `54f7877` (Wave 3 `Gate 3 PASS` — `tsc 0`, `eslint 0`, `vitest 51/51`, `verify:content 100%`, `next build 9/9`, `playwright 7/7`, `@axe-core/playwright 0` severe WCAG 2.2 AA violations)  
**Standard:** Staff/Principal Compiler, Security, & Distributed Systems rigor — **zero silent execution bugs, zero fake mocks, zero unvalidated RPC boundaries, zero hidden approximations**.

---

## 1. Strategic & Architectural Differentiation (Why This Beats LeetCode / AlgoExpert / Python Tutor)

1. **Honest Execution Transparency:**
   - Every language explicitly exposes its active execution tier (`wasm_native` = Pyodide 3.14 real CPython bytecode in browser WASM; `browser_ast_dialect` = zero-eval client AST interpreter for instant `0 ms` cold-start stepping; `remote_microvm` = optional Linux `gVisor runsc` + `nsjail` native GCC 14 / OpenJDK 21 / Go 1.23 worker).
   - Never pretend regex-translated C++/Java/Go is full GCC/HotSpot/gc.
2. **Zero Silent Miscompilation (`Fail-Loud` Compiler Contract):**
   - Competitors silently swallow unhandled AST syntax or mis-execute `int / int` as float, `stack.pop()` as queue shift, or `[a, b] = [b, a]` as a no-op.
   - CodeAtelier enforces **recursive destructuring**, **container-typed C++/Java rewrites**, **integer-division fidelity**, **short-circuit logical assignments**, **explicit `UnsupportedSyntaxError` with line/col diagnostics**, and **uncatchable sandbox budget exceptions** even inside user `try/catch`.
3. **Zero-Trust Sandbox Defense-in-Depth:**
   - **Tier 1 (Browser):** Null-origin `<iframe sandbox="allow-scripts">` + SHA-384 SRI + embedded `<meta>` CSP + HTTP CSP + locked `globalThis` + strict **Zod RPC validation** inside `js-runner.ts` + deterministic content-hashed URL (`?h=<hash>`, removing `?v=Date.now()`) + `Object.create(null)` VM objects + ReDoS nested-quantifier defense + uniform `MAX_ARRAY_LEN` cap across `Array()`, `new Array()`, `Array.from()`, and `String.repeat()`.
   - **Tier 2 (Remote Native Compiler API & Worker Blueprint):** Complete static pre-flight source security validator blocking `/dev/`, `/proc/`, `/etc/`, `#embed`, inline `asm`, `Runtime`, `ProcessBuilder`, `java.net`, `os/exec`, `syscall`, `unsafe`, `//go:embed`, `//go:linkname`, and `import "C"`; HMAC-SHA256 worker signing; SHA-256 compile cache key derivation; Redis sliding-window + concurrency cap Lua script (`max 2 active/user`, `max 50 queued -> HTTP 503 Retry-After: 5`); honest **`503 REMOTE_COMPILER_UNCONFIGURED`** when no worker URL is configured; production `Dockerfile` + `nsjail.cfg` deployment template under `infra/remote-runner/`.
4. **Honest Empirical Complexity Probing:**
   - `runPolyglotComplexityProbe` never reports `O(1)` when `MAX_STEPS` truncates an `O(N^2)` workload: it sets `truncated: true`, flags saturation explicitly, and scales multi-array workloads (e.g. `median-two-sorted-hard`) cleanly.

---

## 2. Exact File Ownership & Track Decomposition

| Track | Owned Files | Key Deliverables |
|---|---|---|
| **Track 1 (`polyglot-engine-engineer`)** | `app/src/lib/polyglot-stepper.ts`, `app/src/sandbox/js-runner.ts`, `app/src/lib/js-sandbox-client.ts`, `app/next.config.ts` | Recursive `assignTarget`, container-aware C++/Java preprocessors, Go multi-var/single-range/rune math, TS `as`/`satisfies`/`readonly`, `int / int` vs `float`, `??=`/`||=`/`&&=`, `switch`/`do-while`/`try-catch-finally`, `Object.create(null)`, ReDoS & OOM guards, `DsaMap`/`DsaSet` isolation, `UnsupportedSyntaxError`, Zod `js-runner.ts` RPC gate, `?h=` immutable URL & `Cache-Control: immutable`, complexity truncation fix |
| **Track 2 (`remote-exec-architect`)** | `app/src/lib/remote-exec/{contracts,safety,driver-profiles,service}.ts`, `app/src/app/api/v1/execute/remote/route.ts`, `infra/remote-runner/{Dockerfile,nsjail.cfg,redis-quota.lua,README.md}` | Zero-trust pre-flight source security validator, Zod v4 API contracts, `gVisor`/`nsjail` toolchain profiles, honest `DisabledLocalAdapter` (`503`) + HMAC `RemoteHttpWorkerAdapter`, atomic concurrency & rate limiter, `/api/v1/execute/remote` `GET`/`POST`, production Linux deployment blueprint |
| **Track 3 (`client-parity-and-content-engineer`)** | `app/src/lib/language-config.ts`, `app/src/components/CodeEditor.tsx`, `app/content/dsa/27-median-two-sorted-hard.json` | Honest execution tier metadata (`wasm_native` vs `browser_ast_dialect` + `dialectNotes`), lazy Tier-2 capability probe in `CodeEditor` subbar, adversarial `[1..6],[7]`, `[7],[]`, `[2,3,4],[1]` tests in `27-median-two-sorted-hard.json` |
| **Gate 4 Verification** | `app/tests/unit/wave4-polyglot-adversarial.test.ts`, `app/tests/unit/wave4-remote-exec.test.ts`, full `typecheck`/`lint`/`vitest`/`verify:content`/`build`/`playwright` | Adversarial regression proving every P0/P1 bug fixed + `0` broken existing tests across all 44 problems × 6 languages |

---

## 3. Mandatory Gate 4 Exit Criteria

1. **`median-two-sorted-hard`** passes `[1,2,3,4,5,6], [7] -> 4.0`, `[7], [] -> 7.0`, and `[2,3,4], [1] -> 2.5` across **ALL 6 languages** (Python, JS, TS, C++, Java, Go).
2. **Container & Language Parity:** C++ `std::stack::pop()` is LIFO, `std::queue::pop()` is FIFO; Java `Queue.peek()` reads front, `new boolean[n]` initializes `false`, `Collections.sort` handles strings; C++/Java/Go integer division `(lo + hi) / 2` truncates toward zero while `/ 2.0` preserves float; Go `a, b := expr1, expr2` & single-var `range` & `'c' - 'a'` execute accurately.
3. **Zero Silent Drops & Uncatchable Sandbox Limits:** `UnsupportedSyntaxError` thrown loudly for unhandled AST nodes; user `try { ... } catch {}` cannot swallow `SecurityError`, `StepLimitExceeded`, `TimeoutError`, or `RecursionError`.
4. **Adversarial Security:** ReDoS nested quantifiers blocked, `Array(1e8)` / `Array.from({ length: 1e8 })` / `"a".repeat(1e8)` blocked, `"__proto__"` destructuring & `untagPolyglotValue` pollution blocked, `DsaMap` internals unexposed, `js-runner.ts` rejects oversized/invalid Zod RPC messages, `js-sandbox-client.ts` contains zero `?v=Date.now()`.
5. **Tier-2 Remote Exec Route:** `GET` returns honest `{ configured: false, mode: "local_disabled", ... }`; `POST` blocks malicious C++/Java/Go payloads with `400`, rejects bad Host/Origin with `403`, enforces concurrency/size limits, and returns honest `503 REMOTE_COMPILER_UNCONFIGURED` when no remote worker URL is configured.
6. **Zero Regressions:** `tsc --noEmit` exit `0`, `eslint .` exit `0`, `vitest run` 100% pass (including new Wave 4 suites), `verify:content` 100% pass, `next build` 100% pass, `playwright test` 7/7 pass.
