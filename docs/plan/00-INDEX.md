# Learn Coding — Master Plan (index)

**Working name:** not chosen yet (see `10-open-decisions.md`). Called "the app" below.
**Owner / only user for v1:** you.
**Primary language taught:** Python. **Deploy:** Vercel (and `npm run dev` locally).
**Date of plan:** v3, 2026-11-16 (v1 2026-11-15). Research-backed: every major design rule cites a paper or a shipped tool in `11-research-and-sources.md`. What changed between versions is in `19-plan-self-review.md`.

## The one-sentence promise

> You are never allowed to be stuck. Every single thing on screen can be explained twice (kid voice + plain voice), shown in twenty different non-AI visual forms that are all tied to the exact line of code, and the app keeps switching forms until you say "got it".

## Read in this order

| # | File | What it answers |
|---|------|-----------------|
| 01 | `01-vision-and-learning-model.md` | Who it's for, the learning rules, "Two Voices", "Never Stuck", what "understood" means |
| 02 | `02-features.md` | Every screen and feature (Learn Python, Problem Studio, Companion, Runtime, DSA, Progress, AI) |
| 03 | `03-visualization-engine.md` | **The 20 non-AI visualization types**, the one spec that drives them all, and the switching ladder |
| 04 | `04-architecture-and-stack.md` | Tech stack, folder layout, data model, Python-in-browser, Vercel limits |
| 05 | `05-design-system.md` | Typography, color, layout, motion, the floating Companion. Not generic. |
| 06 | `06-learner-intelligence.md` | The ML that watches *how* you learn (copying? hint-dependent? which visual works?) and adapts |
| 07 | `07-security.md` | FAANG-grade security for a public URL with one real user |
| 08 | `08-content-pipeline.md` | Producing 150+ problems × 20 visual forms × 2 voices without burning out; licensing |
| 09 | `09-roadmap.md` | Phases, definition of done, what to build first |
| 10 | `10-open-decisions.md` | Things only you can decide |
| 11 | `11-research-and-sources.md` | Papers, tools and repos studied, and the design rule each one produced |
| 12 | `12-ai-tutor-policy.md` | The AI tutor's enforced rules (response filter, hearts, Socratic default), built on CS50's and 2024–2026 evidence |
| 13 | `13-misconceptions-errors-and-grading.md` | The 30 documented Python misconceptions, the rule-first error translator, the validated 7-point explain-back rubric |
| 14 | `14-competitive-landscape.md` | What Python Tutor, Futurecoder, Runestone, OpenDSA, NeetCode and others do, what we take, and the gap |
| 15 | `15-engineering-standards.md` | Definition of done, testing pyramid, ADRs, SLOs, dependency policy, runbooks: how one person keeps FAANG quality |
| 16 | `16-ux-spec.md` | **UX for coders**: latency, no interruptions, nothing moves, keyboard map, Studio layout per breakpoint, editor ergonomics, states, the 6 key flows, mobile |
| 17 | `17-build-tooling-and-skills.md` | Evaluated tool list (adopt / skip with reasons), Kokoro narration, visual QA, Claude Code skills to build with, model routing |
| 18 | `18-metrics-and-validation.md` | North star, driver and experience metrics, phase gates, diagnostic instruments, grader calibration |
| 19 | `19-plan-self-review.md` | What was weak in the previous version of this plan and what changed |

## The six rules the whole product obeys

1. **Two Voices everywhere.** Every explanation exists as `kid` (5–10 year old, concrete story) and `plain` (normal adult language, no jargon). A global switch flips the whole app. The formal/original text is always one click away.
2. **Never Stuck.** Every explanation has an "I still don't get it" button. It never repeats; it switches to a *different kind* of visualization or explanation. The switching ladder is deterministic and non-AI. AI is only the last rung, and even then it writes *instrumentation* for the deterministic renderers, never pictures (ALGOGEN 2026: 99.8% vs 82.5%).
3. **Code is the anchor.** Every visualization, story, 3D scene or film is synchronized to the current line of code. Nothing floats off on its own (research: learners look at code 47% of the time, metaphors alone 9%).
4. **Do, don't just watch.** At least half of the visualization types make you respond, change or construct something, because watching alone barely helps (research: 2002 meta-study of 24 experiments).
5. **Understanding, not completion.** Progress = can you trace it, explain it back, re-solve it days later without hints, and use it on a new problem. Not green checkmarks.
6. **Top-grade, not generic.** Custom design system, real motion design, 3D only where the thing is actually spatial, accessibility-first type, zero "AI purple gradient" defaults, FAANG-level security and engineering hygiene from day one.
