# 09 — Roadmap

Phases are ordered so that you can *use* the app to learn from week 2, and every phase ships to Vercel. Estimates assume you build with Claude Code a few hours a day.

## Phase 0 — Foundation (week 1)
- Repo, Next.js + TypeScript strict, Tailwind v4, tokens from `05`, fonts, dark/light.
- Auth.js with passkey + allowlist; Neon + Drizzle schema from `04`; Upstash.
- CI (typecheck, lint, test, build, audit); Vercel project with preview deploys; security headers + CSP from `07`.
- Design system primitives: Button, Tabs, Segmented (Voice switch), Card, Story card, Symbol card, Code block with hoverable tokens, Command palette.
- **Done when:** you can log in with a passkey on the Vercel URL, flip the voice switch, and hover a `->` in a code block to see its card.

## Phase 1 — Runtime + Editor + Companion (weeks 2–3)
- Pyodide worker (Comlink), run/stop/timeout, stdout streaming, `input()` via shared buffer with Safari fallback; `tracer.py` (line level) producing the trace; error pipeline with `friendly-traceback`/`executing`/`stack_data`/`pure_eval` + first 25 rules; Error autopsy (type 20).
- CodeMirror 6 editor with inline error cards; projection boxes (type 2) from the last run; step model (verbatim / exercise / message) with AST checks and transcript tests.
- Companion dock: Right now (token resolver), Templates (first 8), Standard things (first 15), pop-out mode.
- Memory diagram (type 1) and control-flow map (type 3) renderers on the trace; `useStepper`.
- First 6 concept pages (0–5) in PRIMM shape, both voices, predict/explain-back (grader stubbed as rules).
- UX foundation from `16`: fixed action bar, persistent pane sizes, URL state, keyboard map + palette, Pyodide warm-up state, beginner lint (pyflakes), zen mode; first-run flow with the onboarding diagnostic.
- **Done when:** you learn variables and `if` on the live site, run code, see the memory diagram step, the Companion explains every token under your cursor, and nothing on screen moves or resets between problems.

## Phase 2 — Problem Studio + first problems (weeks 4–5)
- Three-pane Studio; problem tabs (original/plain/kid/asked/examples/hints/solution); tests tray.
- Semantic `viz` API + build script generating `events.json`; expression-level tracer; types 4 (2D DS), 16 (shape map), 14 (subgoal walkthrough), 11 (predict-then-reveal), 13 (what-if), 17 (expression zoom).
- Hints with the self-explanation box; Socratic explain-back with the 7-point rubric grader; hearts + response filter on the tutor.
- Post-solve Debrief (diff vs brute/better/best, idiomatic review, re-solve date); run history with diff.
- The switching ladder v1 (default orders + never repeat + alternate watch/do) and the Type picker UI.
- Author mode v1. First 9 problems (Arrays & Hashing).
- AI: two-voice generator (author mode), "why this line", error fallback, budget cap.
- **Done when:** Two Sum has 10 visualization types, "Still don't get it" switches between them, and you solve it on the site.

## Phase 3 — The rest of the catalog (weeks 6–8)
- Types 5 (storyboard + SVG kit), 9 (call tree), 10 (be the computer), 12 (hand-trace sheet), 15 (value charts), 8 (race), 18 (multi-level view), 19 (adaptive Parsons), 6 (3D scenes: stack tower, grid, tree, graph, Big-O), 7 (film via Remotion Player).
- Misconception diagnostics for the first 15 concepts; refuting-type map wired into the ladder.
- Reduced-motion and screen-reader narration across all types; visual snapshot tests with the deterministic overlap/clipping check; build-time narration audio (Kokoro) for the first 9 problems.
- Concept pages 6–20.
- **Done when:** all 20 types render for the 9 Arrays & Hashing problems; `audit-content` passes; 3D runs at 60 fps on your laptop.

## Phase 4 — Progress + learner intelligence v1 (weeks 9–10)
- ProgSnap2-compatible events capture (keystroke batches, runs, views, ladder outcomes, code states); copy detector, gaming/help-abuse detector, hint dependency, struggle trigger, modality preference, missing-prerequisite detector (rules).
- Mastery states, skill map, review queue (FSRS), explain-back grading via AI, understanding ledger, honest stats.
- Socratic tutor in the Companion. "Bring your own problem" flow. Planner (hours/week → weekly plan). Metrics admin tab from `18`.
- Concept pages 21–30; problems: Two Pointers, Sliding Window, Stack (≈ 25 more).
- **Done when:** the stats page tells you which visualization types work for you, and the ladder uses it.

## Phase 5 — DSA track + content push (weeks 11–18)
- DSA pages (arrays → DP) with full visualization sets and "build it yourself" exercises.
- Problems: Binary Search → Trees → Tries → Heap → Backtracking (≈ 50 more).
- Parsons / faded Parsons, bug hunt, reverse mode, interview mode, glossary of statement words.
- **Done when:** NeetCode 150 is ≥ 60% complete and every DSA page has all 20 types.

## Phase 6 — Intelligence v2 + polish (weeks 19–22)
- BKT per concept, adaptive fading of scaffolds, Thompson-sampling ladder, struggle predictor, interleaved FSRS queue; calibration dashboard and grader-agreement check; ProgSnap2 export.
- PWA/offline; performance budgets met; accessibility audit; security re-audit; restore drill.
- Remaining problems (Graphs → Bit Manipulation) and Top 100 Liked gaps.
- **Done when:** NeetCode 150 + Top 100 Liked complete; AI last rung (instrumentation writer) live; all checklists in `07` green.

## Always
- Every PR: tests + preview deploy + content audit.
- Weekly: `npm audit`, dependency updates, backup check.
- You use the app daily; what blocks *you* becomes the next ticket.

## First three tickets (literally what to start with)
1. `init`: Next.js app with tokens, fonts, dark/light, Voice switch, one page.
2. `runtime`: Pyodide worker with run + timeout + stdout; a textarea; "Run" button.
3. `tracer`: `tracer.py` + memory diagram renderer stepping through a 5-line program.
