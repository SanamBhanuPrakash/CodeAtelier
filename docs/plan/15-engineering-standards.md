# 15 — Engineering standards (how a one-person project stays at FAANG quality)

These are the rules the codebase follows from the first commit. They are enforced by tooling wherever possible, because a solo builder with AI help will not remember them under pressure.

## 1. Definition of done (every ticket)

A change is done only when all of these are true:
- Typecheck, lint, unit tests, e2e smoke, build and `npm audit --audit-level=high` pass in CI.
- New behavior has a test at the right level (see pyramid below). Bug fixes add a regression test first.
- Content changes pass `audit-content` (all 20 types, both voices, breaks note, diagnostics, tests).
- Accessibility: keyboard path works; new visualization steps emit narration; contrast checked.
- Performance budgets (see `04`) unchanged or improved; bundle-size check in CI fails on +10 kB without a note.
- Security: no new secret, no new `dangerouslySetInnerHTML`, no new network destination without a CSP update.
- Documented: an ADR if a decision was made; a line in `CHANGELOG.md`.
- Preview deploy clicked through by you, in both voices, on desktop and phone width.

## 2. Testing pyramid

| Level | Tool | What it covers | Target |
|---|---|---|---|
| Unit | Vitest | Zod schemas, tracer serialization, event parsing, ladder logic, BKT/FSRS/bandit math, copy/gaming detectors, error rules | 90% of `src/viz/spec`, `src/learner`, `src/runtime` logic |
| Component | Vitest + Testing Library | Each renderer given a fixed `events.json` renders the expected elements at steps 0, N/2, N; voice switch; reduced-motion | every renderer |
| Visual | Playwright screenshots | Each of the 20 types for 3 reference problems, light + dark | diffs block merge |
| Content | `audit-content.ts` + transcript replay | Every concept step's check passes with its own `program` and fails with a known-wrong program | 100% of content |
| E2E | Playwright | Login with passkey (virtual authenticator); run code; error card; switch types ×3; solve Two Sum; review queue | the 8 golden flows |
| Runtime | Pyodide in Node | Tracer on 30 reference programs; timeout; interrupt; memory cap | every PR |
| Security smoke | Playwright + curl | Unauthenticated access redirects; headers present; rate limit trips; CSP has no `unsafe-inline` | every deploy |
| Load | k6 (monthly) | AI route under 20 req/s with budget cap engaged | manual |

Flaky tests are quarantined within a day and fixed within a week; the quarantine list is visible in CI output.

## 3. Branching, reviews, releases

- Trunk-based: short-lived branches, squash-merge to `main`, `main` always deployable.
- Every PR gets a review. Since there is one human, the review is: (a) an automated review pass (lint, tests, size, a11y, security) and (b) a self-review checklist in the PR template that must be ticked, and (c) for anything touching auth, runtime sandboxing, or AI policy, a second AI review session with a fresh context reading only the diff.
- Conventional commits; `CHANGELOG.md` generated from them.
- Releases: Vercel preview per PR → production on merge. Rollback = Vercel "promote previous deployment" (one click, documented in the runbook). Database migrations are forward-only and backward-compatible for one release (expand → migrate → contract).
- Feature flags (simple env/Edge Config booleans) for anything risky: new visualization types, model changes (bandit on/off), tutor policy changes. Flags are removed within two releases.

## 4. Architecture decision records

`docs/adr/NNNN-title.md`, one page each: context, options, decision, consequences, status. The first ten are already decided in this plan and will be written at Phase 0:

1. Trace-first visualization engine (vs. hand-animated per problem)
2. Pyodide in a Web Worker, no server execution
3. CodeMirror 6 over Monaco
4. Two Voices as a content schema requirement, not a UI nicety
5. BKT + FSRS + bandit before any deep model
6. In-house problem statements (LeetCode ToS)
7. Passkeys + allowlist, single tenant
8. Enforced AI tutor policy (filter + hearts)
9. Content in git, progress in Postgres
10. Semantic color tokens shared by all renderers

## 5. Observability and SLOs

- **SLOs** (for one user, still measured): Studio interactive < 1 s p95; Pyodide warm ready < 300 ms p95; visualization switch < 100 ms p95; AI first token < 2 s p95; error rate < 0.5% of runs are *our* errors (not the learner's).
- Sentry for exceptions with source maps and PII scrubbing; a "learner error" (their Python exception) is never reported as an app error.
- Vercel Analytics + Speed Insights for Web Vitals; a weekly automated report in the stats page's admin tab.
- Structured logs (JSON) for AI calls: model, tokens, cost, filter outcome, latency. Budget alerts at 80% and 100%.
- A `/health` route that checks DB, Redis, and that the Pyodide bundle hash matches.

## 6. Dependency and supply-chain policy

- Lockfile committed; `npm ci` only; Dependabot weekly with auto-merge for patch updates that pass CI.
- Every new dependency needs a one-line justification in the PR and a licence check (MIT/Apache/BSD/ISC fine; GPL and "source-available" need an ADR note; Remotion already has one).
- Pyodide and Python wheels self-hosted with recorded SHA-256; CI verifies.
- No post-install scripts from untrusted packages (`ignore-scripts=true` by default, allowlist the few that need them).

## 7. Code standards

- TypeScript `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. No `any` outside `*.d.ts`.
- ESLint with `@typescript-eslint` recommended-type-checked, `jsx-a11y`, `security`, `import/order`; Prettier.
- Python in the worker: `ruff` + `mypy --strict` on `tracer.py`, `viz.py`, `error_rules.py`; pure functions; no I/O.
- Boundaries: `src/viz/renderers/*` may import only from `src/viz/spec` and `src/ui`; `src/learner` has no React imports; `src/ai` is the only module that touches the Anthropic SDK. Enforced with `eslint-plugin-boundaries`.
- Every public function in `src/learner` and `src/viz/spec` has a docstring with the paper it implements where relevant.
- Errors: typed result objects for expected failures; exceptions only for bugs.

## 8. Content standards

- Reading level: plain voice ≤ grade 7, kid voice ≤ grade 4 (checked by a readability script in `audit-content`; warnings, not failures, so you keep the final say).
- Every kid analogy ends with its "breaks" note.
- No sentence in the UI chrome over 20 words.
- Problem statements: in-house wording, `source_ref` present, n-gram blocklist check against known external phrasings.

## 9. Runbooks (in `docs/runbooks/`)

- Deploy and rollback; rotate secrets; restore the database from a point in time; Pyodide version bump; AI budget exhausted; passkey lost (recovery via magic link); "the site is slow" triage order.

## 10. Weekly hygiene (15 minutes, scheduled)

- Review Dependabot PRs; check Sentry; check AI spend; run the restore drill monthly; re-grade 10 explain-backs for grader calibration monthly.
