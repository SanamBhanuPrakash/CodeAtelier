# Backend, Database, Execution & Cloud SRE Architecture Specification

**Status:** Authoritative Backend & Infrastructure Blueprint (Closes the Wave 0 Backend/Database/Remote-Sandbox Gap)
**Upgrade Target:** Transitions CodeAtelier from v0.6 stateless local-only Next.js (`local-auth-token.ts` + RAM quotas + `force-dynamic` SSR + client-only IndexedDB) to a fault-tolerant, low-COGS, horizontally scalable 2027 SaaS platform.

---

## 1. Current Backend Defect Baseline (`app/` Verified Coordinates)

| Current File & Line | Existing Behavior | Production Failure Mode |
|---|---|---|
| `src/app/api/ai/route.ts:65-66,92,129,162,193` | `effectiveApiKey` tests `startsWith("sk-ant-")` falling back to `ANTHROPIC_API_KEY`; quota checks use bare `byokKey ? ...` truthiness. | **P0 Billing Exploit:** Any spoofed non-`sk-ant-` `x-byok-anthropic-key` header bypasses quota checks while consuming server Anthropic credits. |
| `src/app/api/ai/route.ts:16-30, 130-195` | `globalThis.__stage1AiDailyCount` resets per cold start; `rawText` returned without Zod validation; `data.voice` dropped cleanly; zero PII scrubbing. | Multi-worker serverless/cluster instances cannot enforce tenant limits; malformed LLM output breaks client parsing; user code PII leaks into shared telemetry if cached unsafely. |
| `src/lib/local-auth-token.ts:3-12` + `solve/[slug]/page.tsx:7,34` | Process-wide static `globalThis.__stage1LocalToken` embedded directly into `force-dynamic` SSR HTML props. | Breaks CDN edge caching/ISR on every problem route; mismatched Node workers reject legitimate requests (`401`); zero real tenant identity. |
| `src/proxy.ts:3-51` | Rejects HTTP requests unless `Host` matches localhost or CSV `ALLOWED_HOSTS`. | Blocks SaaS wildcard preview/prod hostnames with HTTP `403` if misconfigured. |
| `src/app/api/*` (Missing Routes) | Zero auth, zero offline->cloud sync, zero Tier-2 remote compiler (`C++20`/`Java 21`/`Go 1.23`), zero server-verified interview assessment endpoint, zero telemetry/webhooks. | Cross-device FSRS & code drafts lost on browser clear; Paywall Assessments trivial to cheat via DevTools JSON inspection; C++/Java/Go stuck on fragile regex AST. |
| `src/lib/local-db.ts:70-88` | Stores bloated full `WorkbenchProblem` copies in IndexedDB; only inserts missing IDs (`!existingIds.has(id)`), locking returning learners out of problem updates; no `navigator.locks` tab guard. | Seed fixes (`starterStub`, tests, rewritten statements) never propagate to existing users; multi-tab writes overwrite silently. |
| `next.config.ts:4-88` & `build-sandbox.mjs` | `readFreshRunnerCsp()` fixes stale startup read cleanly, **but** `runner.html` & `js-runner.html` lack `<meta>` CSP, `MAIN_CSP` ships `script-src 'unsafe-inline'`, `/pyodide` & `17.03 MB` `/vs` lack `Cache-Control: immutable`, and `js-sandbox-client.ts:92` busts via `?v=${Date.now()}`. | Zero browser asset cache reuse for JS/TS runner; `~31.31 MB` unoptimized cold payload drives high cloud egress (`PERFORMANCE_REPORT.md`). |

---

## 2. Canonical Domain Architecture & Tier Isolation

```
[ Browser Client (Next.js Static/ISR + IndexedDB + OPFS) ]
   ├── Tier 1 Sandbox (Null-Origin Iframe + Dedicated Web Worker)
   │     ├── Pyodide WASM 314.0.8 (Python trace, Practice tests, Probe)
   │     └── ES AST + ts.transpileModule (JS/TS trace & normalized adapters)
   │
   ├── Static Zero-Egress Asset Edge (Cloudflare R2 + CDN, immutable)
   │     ├── /assets/pyodide/<sha256>/*   (WASM + stdlib + verified wheels)
   │     ├── /assets/monaco/<sha256>/*    (Trimmed Python/JS/TS/CPP/Java/Go + en-US only)
   │     └── /content/practice/<hash>/*   (Public practice metadata + stubs + visuals; NO Assessment keys)
   │
   └── Stateful Cloud API Plane (Edge + Node Workers + Redis + Postgres)
         ├── /api/v1/auth/*               (Supabase / OIDC, HttpOnly SameSite cookies, CSRF)
         ├── /api/v1/sync                 (Idempotent Delta Sync: IDB <-> Postgres w/ content_hash)
         ├── /api/v1/ai/tutor             (Zod output, prompt cache 1h, Redis Lua USD quota, BYOK non-stored)
         ├── /api/v1/execute/remote       (Queue -> Firecracker/gVisor C++20 / Java 21 / Go 1.23 workers)
         └── /api/v1/assess/submit        (Pro Server-Only Judging: keeps Assessment wheat & hidden tests off client)
```

### Critical Practice vs Assessment Paywall Split (Red-Team Security Requirement)
- **Practice Mode (`public/content/practice/<slug>.json`):** Ships `statement`, `starterStub`, `asked`, `examples`, `chaffs`, and `solutions` cleanly for local zero-COGS execution (where `solutions` stay hidden behind client UI Reveal Gate for learning; viewing client JSON in DevTools during free self-study does not harm system integrity).
- **Verified Interview / Assessment / Cohort Exam Mode (`/api/v1/assess/submit`):** Hidden evaluation test suites and reference validators **NEVER leave the server**. Submission executes exclusively on backend workers (Pyodide/CPython sandbox or Firecracker Tier-2 container) writing cryptographically signed `verdict`, `runtime_ms`, and `passed_fraction` to Postgres (`submission_runs`).

---

## 3. Canonical PostgreSQL Schema (DDL Contract + RLS)

Every user-owned table enables **Row-Level Security (`auth.uid() = user_id`)** and composite indexes for low-latency reads:

```sql
-- 1. Core Identity & Tier Entitlements
CREATE TABLE users (
  id                UUID PRIMARY KEY,
  email             CITEXT UNIQUE NOT NULL,
  display_name      TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 80),
  role              TEXT NOT NULL DEFAULT 'learner' CHECK (role IN ('learner', 'instructor', 'admin')),
  comfort_prefs     JSONB NOT NULL DEFAULT '{"theme":"system","voice":"plain","depth":"standard","dyslexiaFont":false}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ -- Soft-delete marker driving GDPR purge pipeline
);

CREATE TABLE entitlements (
  user_id           UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tier              TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'pro', 'team')),
  stripe_cust_id    TEXT UNIQUE,
  status            TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'canceled', 'expired')),
  period_end        TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Immutable Published Content Registry (Auto-populated by scripts/build-content.ts)
CREATE TABLE curriculum_items (
  slug              TEXT PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]{2,64}$'),
  pillar            TEXT NOT NULL CHECK (pillar IN ('foundations','structures','algorithms','interview','system_design')),
  content_hash      CHAR(64) NOT NULL, -- SHA-256 of canonical spec JSON
  tier_required     TEXT NOT NULL DEFAULT 'free' CHECK (tier_required IN ('free','pro','team')),
  assessment_tests  JSONB, -- Null unless Assessment mode; NEVER exposed in GET public API
  published_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Decoupled Mutable Learner State (Never embeds static problem descriptions!)
CREATE TABLE user_problem_states (
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  problem_slug      TEXT NOT NULL REFERENCES curriculum_items(slug) ON DELETE CASCADE,
  lang              TEXT NOT NULL CHECK (lang IN ('python','javascript','typescript','cpp','java','go')),
  user_code         TEXT NOT NULL,
  note_markdown     TEXT NOT NULL DEFAULT '',
  solved_unaided    BOOLEAN NOT NULL DEFAULT false,
  explain_back_tier TEXT NOT NULL DEFAULT 'none' CHECK (explain_back_tier IN ('none','missing','partial','clear')),
  client_seq_id     BIGINT NOT NULL DEFAULT 0,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, problem_slug, lang)
);
CREATE INDEX idx_ups_user_updated ON user_problem_states (user_id, updated_at DESC);

-- 4. FSRS v5 Spaced Repetition Scheduling
CREATE TABLE fsrs_cards (
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concept_slug      TEXT NOT NULL REFERENCES curriculum_items(slug) ON DELETE CASCADE,
  stability         DOUBLE PRECISION NOT NULL DEFAULT 0,
  difficulty        DOUBLE PRECISION NOT NULL DEFAULT 0,
  elapsed_days      INTEGER NOT NULL DEFAULT 0,
  scheduled_days    INTEGER NOT NULL DEFAULT 1,
  reps              INTEGER NOT NULL DEFAULT 0,
  lapses            INTEGER NOT NULL DEFAULT 0,
  state             SMALLINT NOT NULL DEFAULT 0 CHECK (state BETWEEN 0 AND 3),
  due_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_review_at    TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, concept_slug)
);
CREATE INDEX idx_fsrs_due ON fsrs_cards (user_id, due_at) WHERE due_at IS NOT NULL;

-- 5. Submission Runs & Remote Execution Telemetry (Monthly partitioned by created_at)
CREATE TABLE submission_runs (
  id                UUID NOT NULL DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  problem_slug      TEXT NOT NULL,
  lang              TEXT NOT NULL,
  mode              TEXT NOT NULL CHECK (mode IN ('practice_local','probe_chaff','remote_exec','assessment')),
  passed            BOOLEAN NOT NULL,
  passed_count      SMALLINT NOT NULL,
  total_count       SMALLINT NOT NULL,
  runtime_ms        INTEGER,
  peak_bytes        BIGINT,
  code_sha256       CHAR(64) NOT NULL,
  idempotency_key   TEXT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (id, created_at),
  UNIQUE (user_id, idempotency_key, created_at)
) PARTITION BY RANGE (created_at);

-- 6. AI Spend & Rate Ledger
CREATE TABLE ai_usage_ledger (
  id                BIGSERIAL PRIMARY KEY,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action            TEXT NOT NULL CHECK (action IN ('clarify_chunk','explain_back_check','decode_byop','sysdesign_review')),
  model_id          TEXT NOT NULL,
  input_tokens      INTEGER NOT NULL,
  cached_tokens     INTEGER NOT NULL DEFAULT 0,
  output_tokens     INTEGER NOT NULL,
  cost_microcents   INTEGER NOT NULL, -- Exact integer microcents ($1 = 100,000,000 microcents)
  used_byok         BOOLEAN NOT NULL DEFAULT false,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ai_user_day ON ai_usage_ledger (user_id, created_at DESC);
```

---

## 4. API Gateway, Offline-First IDB Sync & AI Tutor Security Contracts

### A. Offline-First IndexedDB (`v2`) <-> Postgres Sync (`/api/v1/sync`)
1. **Clean Separation on Client (`local-db.ts` v2 Upgrade):**
   - Store static problem JSON cached by `(slug, contentHash)` in store `catalog_cache` separately from `user_drafts` `(slug, lang)` -> `{ userCode, baseContentHash, dirty, clientSeqId, updatedAtIso }`.
   - When new app releases bump `contentHash` (`starterStub` fixed, `#1` rewritten), `catalog_cache` refreshes seamlessly for ALL returning learners **without touching existing `user_drafts`**! Only unedited starter drafts auto-update cleanly.
   - Multi-tab concurrency guarded via `navigator.locks.request('codeatelier-idb-sync', ...)` + per-`(slug, lang)` debounced flush map (fixes cross-problem write loss in `WorkbenchClient.tsx:346`).
2. **Idempotent Delta Sync Protocol (`POST /api/v1/sync`):**
   - Client sends `cursorUpdatedAt`, `clientMutations[]` (`{ clientSeqId, slug, lang, userCode, note, fsrsDelta }`, max `50` items/batch, `<= 256 KB` compressed body).
   - Server resolves per-primary-key conflicts deterministically using Last-Write-Wins strictly tied to trusted server receive order / monotonic `client_seq_id` + guards: **`fsrs_cards` intervals accept server-validated deltas or cryptographically linked local verification runs (`submission_runs` proofs) so client cannot forge 100% streak telemetry silently.**

### B. Hardened `/api/v1/ai/tutor` Gateway & FinOps Protection
1. **Strict Auth & BYOK Isolation:**
   - Validate authenticated session cookie (`HttpOnly`, `Secure`, `SameSite=Lax`) OR valid localhost loopback mode only when `NODE_ENV=development` (no production global `localToken` leakage).
   - Inspect `x-byok-anthropic-key`:
     - Empty/absent -> managed server tier (`Free` daily capped at `5` clarifying hints/day; `Pro` sliding cap / USD budget in Redis Lua).
     - Non-empty AND `!key.startsWith("sk-ant-")` OR length `< 40` -> **immediately return `HTTP 400 Invalid BYOK Key Format` with ZERO fallback to `process.env.ANTHROPIC_API_KEY`!**
     - Valid BYOK -> pass straight to Anthropic SDK in ephemeral request memory only; **never log, cache in Redis headers, or persist user API keys**.
2. **Redis Lua Quota & Micro-Cent Cost Circuit Breaker:**
   - Single atomic Redis Lua script checks sliding per-minute rate (`<= 12 req/min`) AND monthly user USD micro-cent ceiling (`Free: $0.05/mo`, `Pro: $3.50/mo` soft warn -> auto-downgrade `claude-sonnet-5` to `claude-haiku-4-5` -> hard stop at `$5.00/mo` preventing margin inversion!).
   - Global system kill switch key `ai:circuit_breaker` triggers automatic degradation to offline template hints (`error_rules.py`) if hourly global spend spikes past threshold.
3. **PII Redaction, Prompt Caching & Strict Zod Response Gate:**
   - Scrub API keys (`sk-ant-...`, `AKIA...`, JWT tokens, emails) via deterministic regex BEFORE hashing `sha256(action + redactedPrompt)` cleanly or sending to logs.
   - Use Anthropic `cache_control: { type: "ephemeral", ttl: "1h" }` on shared system rubrics + curated problem contexts (never cache across different users' unredacted `BYOP` text).
   - Forward `data.voice` (`plain | story | deep`) explicitly into every prompt builder.
   - Parse every LLM JSON response through strict server Zod schemas **and run a Socratic solution-leak check** (rejecting `clarify_chunk` responses containing multi-line function solutions!) before responding cleanly to the client.

---

## 5. Tier-2 Remote Polyglot Sandbox (`C++20 / Java 21 / Go 1.23`) Architecture

Never expose host kernel or allow regex-JS approximations to pass off as real C++/Java/Go compilers for interview evaluation:

1. **Execution Topology (`/api/v1/execute/remote`):**
   - API enqueues job `(idempotency_key, user_id, lang, code_sha256, test_bundle_id)` into **Redis Streams / BullMQ** with strict user concurrency limit (`max 2 active jobs / user`, `max 50 queued global backpressure -> HTTP 503 Retry-After: 5`).
   - Check **Compile Cache (`sha256(lang + compiler_version + code)`):** repeated test runs skip compilation cleanly if identical AST/binary already exists in short-TTL object cache.
2. **Ephemeral MicroVM / Sandbox Worker (`Firecracker` or `gVisor` `runsc` + `nsjail`):**
   - **Network:** `--network=none` (zero outbound/metadata IP `169.254.169.254` routes).
   - **Compute & Compile Bomb Defenses:**
     - `C++20 (g++ -std=c++20)`: Compile inside timeout `<= 4s`, `-ftemplate-depth=64`, `-fmax-errors=5`, `-fno-diagnostics-color`, strict AST pre-scan rejecting `#include </dev/...>`, `#include </proc/...>`, `#embed`, inline `asm`.
     - `Java 21`: Fixed `-Xmx128m -Xms32m -XX:+ExitOnOutOfMemoryError`, custom restrictive `SecurityManager` / zero reflection module exports, single-file `Main.java` isolation.
     - `Go 1.23`: `CGO_ENABLED=0`, offline vendored stdlib only (`-mod=readonly`), `GOMAXPROCS=1`.
     - **Runtime Limits:** `--pids-limit=24`, `--memory=256m`, `RLIMIT_CPU=2s` per test case, `--read-only` rootfs with `<= 16 MB` `noexec` tmpfs scratch, **stdout/stderr hard-truncated at `64 KB`** (preventing log-flood DoS).
   - **Streaming Results:** Worker streams structured test verdicts (plus optional normalized trace JSON when problem supports trace bridge hooks) via Redis Pub/Sub -> Next.js SSE stream to client.

---

## 6. CDN Zero-Egress Assets, Observability (OpenTelemetry) & DR

1. **Asset Delivery & OPFS Client Caching:**
   - Ship trimmed static bundles to **Cloudflare R2** behind CDN (`0` origin egress fees): strip unused Monaco language workers (`css`, `html`, `json` workers + 14 NLS locales) cutting `/vs` from `17.03 MB` down cleanly toward `~6–7 MB`, keep `/pyodide/<version-hash>/` compressed with Brotli (`Cache-Control: public, max-age=31536000, immutable`).
   - Strip `?v=${Date.now()}` cache-busting from `js-sandbox-client.ts:92`; cache decoded WASM buffers cleanly inside browser **Origin Private File System (OPFS)** (eliminating both `12.5 MB` duplicate `.slice(0)` RAM copies and repeat cold network pulls).
2. **Observability & SRE Service Level Objectives (SLOs):**
   - Instrument OpenTelemetry spans (`traceparent`) across `/api/v1/*` and worker runners -> export structured JSON logs (no source-code/PII raw dumps) + Prometheus RED metrics:
     - **API Tutor Latency:** `P95 < 1.8s` (first token SSE `< 450ms`).
     - **Tier-2 Compile+Exec Latency (uncached):** `P95 < 2.2s`; Cache hit rate `>= 40%`.
     - **Client Tier-1 Pyodide Cold Boot:** `P95 < 3.5s` on CDN cache hit; Warm execution `< 80ms`.
     - **API Availability:** `99.95%` monthly uptime; Automated PagerDuty/Slack alerts on `5xx > 0.5%`, `queue_depth > 200`, or daily AI burn > `80%` forecast.
3. **Backup, Retention & Disaster Recovery:**
   - Managed Postgres WAL point-in-time recovery (**PITR: `RPO <= 5 min`, `RTO <= 30 min`**) with automated encrypted nightly snapshots across secondary region + `DELETE /api/v1/account` permanent cascade purge within 72 hours for GDPR/CCPA compliance.
