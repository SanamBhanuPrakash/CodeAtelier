# 04 — Architecture and stack

## Guiding constraints

- One developer (you + Claude Code). Prefer boring, well-documented pieces. One Next.js app, no microservices.
- Runs with `npm run dev` locally and deploys to Vercel with zero config.
- User code never runs on the server.
- Content lives in the repo (versioned, reviewable); only *your* progress lives in the database.

## Stack (pinned choices, with reasons)

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js (latest stable, App Router), React 19, TypeScript strict** | Vercel-native, server components for content pages, route handlers for AI |
| Styling | **Tailwind v4 + CSS variables tokens**, Radix primitives, own component set | Fast, themeable; Radix for accessible primitives; we style everything ourselves (no stock look) |
| Motion | **Motion** (framer-motion v12) for UI and 2D steps | Layout animations, reduced-motion support |
| Editor | **CodeMirror 6** + `@codemirror/lang-python` | Lighter than Monaco, works on touch (Monaco's README says mobile unsupported), Lezer syntax tree powers the Companion |
| Python runtime | **Pyodide** in a **Web Worker** (Comlink RPC); SharedArrayBuffer + Atomics for interrupts and `input()`; Safari fallback | CPython in the browser; no server execution; same design as Futurecoder |
| In-worker Python libs | `friendly-traceback`, `executing`, `stack_data`, `pure_eval`, our `tracer.py` and `viz.py` | Beginner error explanations, failing-expression highlight, locals at error, line + expression tracing |
| 2D viz | SVG + Motion; `d3-hierarchy`, `d3-force`, `elkjs` for layouts | Crisp, accessible, animatable |
| Flow / multi-level views | **`@xyflow/react` 12** (MIT) + `elkjs` auto-layout | Node-based diagrams with pan/zoom for types 3 and 18 |
| 3D viz | **React Three Fiber v9** (React 19 pairing) + `@react-three/drei` | Declarative three.js; v10 is alpha, stay on v9 |
| Film | **Remotion `<Player>`** (client-only; free for individuals, licence needed only for companies > 3 people) | Timeline + captions from the same events; export via `@remotion/web-renderer`; **Motion Canvas** (MIT) is the fallback |
| Spaced repetition | **`ts-fsrs`** (open-spaced-repetition, FSRS-7) | Maintained TypeScript FSRS; parameter fitting via `@open-spaced-repetition/binding` later |
| State | Zustand (studio state), TanStack Query (server data), URL state for problem/tab/step | Simple, debuggable |
| Validation | **Zod** everywhere (content, API, AI output) | One schema → types + runtime checks |
| Database | **Neon Postgres** (serverless) + **Drizzle ORM** | Vercel-friendly, branches for previews, point-in-time restore |
| Cache / limits | **Upstash Redis** | Rate limiting, AI daily budget, session hot data |
| Assets | Vercel Blob | Storyboard illustrations, exported films |
| Auth | **Auth.js v5** with **Passkeys (WebAuthn)** + magic-link email as recovery; email allowlist in env | Phishing-resistant, no passwords to leak |
| AI | **Vercel AI SDK** + Anthropic provider; `claude-sonnet-5-5` for routine, `claude-opus-5-5` for grading/generation; prompt caching on problem context | Streaming, structured outputs |
| Content | MDX (lessons) + JSON (problems, specs, cards), validated at build | Git-reviewed; typed |
| Tests | **Vitest** (unit, schemas, tracer, ladder), **Playwright** (studio flows, visual snapshots) | |
| CI | GitHub Actions: typecheck, lint, test, build, `npm audit`, Playwright; Vercel preview per PR | |
| Observability | Sentry (errors), Vercel Analytics, own `events` table (learning analytics) | |
| PWA | Service worker caches Pyodide + content + built-in visualizations | Offline except AI |

## Folder layout

```
app/                      Next.js routes
  (marketing)/            landing (public)
  (app)/                  authenticated shell
    learn/[concept]/      Learn Python pages
    problems/[slug]/      Problem Studio
    dsa/[topic]/          DSA pages
    progress/             skill map, review queue, ledger, stats
    author/               Author mode (you only)
  api/                    route handlers (ai/*, progress/*, events)
content/
  concepts/*.mdx          lessons (frontmatter: id, prerequisites, enables, default-ladder)
  symbols/*.json          symbol cards
  glossary/*.json         problem-statement words
  problems/<slug>/        problem.json, solution.py, solution.labels.json, storyboard.json, scene3d.json, events.json (generated)
  dsa/<topic>/            same shape as problems
src/
  runtime/                pyodide worker, tracer.py, error-rules.ts, test-runner.ts
  viz/
    spec/                 Zod schemas for trace + semantic events
    stepper/              useStepper, ladder.ts (switching logic)
    renderers/            memory/, projection/, flow/, ds2d/, storyboard/, scene3d/, film/, race/, calltree/, simulate/, predict/, tracesheet/, whatif/, subgoal/, charts/, shapemap/, exprzoom/, multilevel/, parsons/, autopsy/
  companion/              token resolver (Lezer), templates, standard things, stuck meter
  learner/                signals, bkt.ts, fsrs.ts (ts-fsrs), bandit.ts, copy-detect.ts, gaming-detect.ts, fading.ts, progsnap-export.ts
  ai/                     prompts, schemas, budget, tutor, response-filter.ts, hearts.ts, grader.ts (EiPE rubric), instrumentation-writer.ts
  misconceptions/         progmiscon mapping, diagnostics, refuting-type map
  db/                     drizzle schema, migrations, queries
  ui/                     design system components, tokens.css
scripts/
  build-content.ts        validate content, run instrumented solutions → events.json
  audit-content.ts        every problem has all 20 types + both voices + diagnostics
tests/                    vitest + playwright
docs/plan/                this plan
```

## Data model (Postgres, Drizzle)

```
users            id, email, created_at                     (one row in v1)
authenticators   passkey credentials (Auth.js)
concepts         id, slug, title, prerequisites[], enables[], ladder_default[]   (synced from content)
problems         id, slug, title, source_ref ("based on LeetCode 1"), sets[], pattern_tags[], concept_ids[]
attempts         id, user_id, problem_id, started_at, ended_at, status, hints_used, solution_viewed_at, interview_mode
submissions      id, attempt_id, code, passed, test_results jsonb, runtime_ms, created_at
events           EventID, EventType, SubjectID, ToolInstances, CodeStateID, ServerTimestamp, ProblemID, ConceptID, payload jsonb   (append-only; ProgSnap2-compatible; see 06)
code_states      id, code text, created_at                 (deduplicated snapshots referenced by events)
modality_outcomes user_id, concept_id, type(1..20), outcome(got_it|not), seconds, ts
misconceptions   user_id, misconception_id, status(suspected|cleared), evidence_event_id, updated_at
mastery          user_id, concept_id, state(seen..transferred), p_known (BKT), updated_at
review_cards     user_id, item_id (concept|problem), fsrs_state jsonb, due_at
explain_backs    id, user_id, item_id, text, grade, feedback jsonb, created_at
notes            user_id, item_id, text, updated_at
ai_cache         key (hash of prompt+voice), response jsonb, created_at
ai_usage         user_id, day, input_tokens, output_tokens, cost_cents
```

Content IDs are stable slugs; the DB references content by ID so content can be edited in git without migrations.

## Python-in-browser details

- Pyodide loaded from `/public/pyodide/` (self-hosted, immutable cache headers) or jsDelivr; version pinned.
- Worker protocol: `{type:"run"|"trace"|"test", code, input, options}` → streamed `{type:"stdout"|"event"|"result"|"error"}`.
- `tracer.py` installs `sys.settrace`, serializes frames and a bounded heap (depth 3, 200 items per container), stops at 5,000 steps with a friendly message. An optional expression-level mode rewrites the AST (every expression wrapped in a recording call, the birdseye technique) and is used for curated examples and on demand for user code (it is slower).
- Error pipeline in the worker: catch → `executing` locates the failing node → `stack_data` gathers the statement → `pure_eval` evaluates safe sub-expressions and locals → `friendly-traceback` text → our rule table → JSON to the UI.
- `viz` API for instrumented solutions is a Python module shipped with the worker; events are line-stamped automatically via `inspect.currentframe().f_back.f_lineno`.
- Interrupts: `SharedArrayBuffer` + `pyodide.setInterruptBuffer`. `input()` and `time.sleep` block the worker with `Atomics.wait` on a shared buffer the main thread fills (Futurecoder's sync-message approach). Requires headers `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` (set in `next.config` headers). Note: COEP blocks third-party iframes/scripts without CORP; we embed none. Safari / no-SAB fallback: `worker.terminate()` + re-init (≈1–2 s with cache) for stops; `input()` values collected before the run.
- Build-time: the same tracer runs under Node (Pyodide npm package) in `scripts/build-content.ts` to generate `events.json`.

## Vercel specifics (verified Nov 2026)

- Fluid compute: function default/max duration 300 s on Hobby; Pro up to 800 s. AI responses stream, so nothing waits that long.
- Route handlers for AI use streaming (`toDataStreamResponse`), prompt caching for the problem context.
- Preview deployments per PR with a Neon branch database.
- Edge runtime not used (Pyodide and Drizzle need Node).

## Performance budgets

- First content page: LCP < 1.5 s, JS < 180 kB gzipped (visualizers and 3D are lazy-loaded routes).
- Studio: editor interactive < 1 s; Pyodide ready < 3 s cold, < 300 ms warm.
- Any visualization type switch: < 100 ms (events already in memory).
- 3D: 60 fps on an integrated-GPU laptop at 1080p with 1,000 instanced elements.
