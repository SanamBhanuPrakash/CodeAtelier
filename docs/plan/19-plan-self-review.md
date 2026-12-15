# 19 — Plan self-review (what was weak in v2 and what v3 changes)

A FAANG design review would have flagged these. Each is now fixed in the referenced file.

| # | Weakness in the previous plan | Fix in v3 | Where |
|---|---|---|---|
| 1 | UI/UX was a design system (colors, type) but not an *experience spec*: no layouts per breakpoint, no keyboard map, no states, no flows, no latency budgets per interaction, no interruption policy. | Full UX specification for coders: principles with evidence, IA, Studio layout, editor ergonomics, keyboard map, palette, states, 6 key flows, nudge policy, mobile, usability protocol. | `16` |
| 2 | Only curated problems; a learner could not paste *any* problem and get visuals. | "Bring your own problem": trace-driven types work on any code instantly; AI drafts the two-voice statement and shape map as a draft; promotable to curated. | `16` §8, `02`, `17` |
| 3 | No post-solve learning moment. | Codewars-style debrief: your solution vs brute/better/best with a diff, idiomatic review, Socratic explain-back, scheduled re-solve. Shown only after passing. | `16` §8, `02` |
| 4 | No onboarding or placement; the skill map started blind. | 3-minute first run + 8–12-item diagnostic in SCS1 question types, re-taken every 8 weeks as the honest progress number. | `16` §8, `18` |
| 5 | Narration was captions only; film type had no voice. | Kokoro-82M (Apache 2.0) pre-renders narration audio at build time; zero runtime cost; optional in-browser synthesis for drafts. | `17`, `03` |
| 6 | Visual quality of 20 types × 150 problems had no automated check. | Playwright screenshots + deterministic overlap/clipping check in CI; vision review of changed assets during authoring. | `17`, `08` |
| 7 | No product metrics, no phase gates, no validation instruments. | North star (Retained per week), driver and experience metrics, phase gates, diagnostic instruments, grader calibration. | `18` |
| 8 | Hint nudges could interrupt mid-edit. | Never-interrupt-an-edit rule; nudges only at natural pauses; one nudge type; zero push. | `16` §1, §9 |
| 9 | Layout persistence and button placement were unspecified (LeetCode's most-hated UI failures). | Fixed action-bar positions; panes, sort and filters persist per device; state in the URL. | `16` §1, §3 |
| 10 | No beginner lint; errors appeared only at run time. | pyflakes in Pyodide after a 600-ms pause, ≤ 3 messages, both voices, never while typing a line. | `16` §4, `17` |
| 11 | Editor choices (highlighting, fonts) were taste, not evidence. | Mixed evidence on syntax colors for novices acknowledged; restrained default scheme plus role-based "meaningful highlighting" from the Companion. | `16` §4 |
| 12 | Planning was per-problem; no weekly plan from available hours. | Planner: hours/week + optional target date → prerequisite-ordered weekly plan with spaced reviews; adapts to pace. | `16` §8 |
| 13 | The tool list from outside (3D/Blender/Manim/Sandpack/VLM) was unassessed. | Explicit adopt/skip table with reasons tied to the architecture; Claude Code skill setup for building. | `17` |
| 14 | Mobile was one line. | Read/trace/predict/simulate/Parsons/review on phone; bottom step bar; 2D twin for 3D. | `16` §10 |
| 15 | Competitive view skipped Exercism, Codewars, Boot.dev and LeetCode's own UI complaints. | Added, with what each teaches us. | `14` |

## What is still open (honest)

- The 3D scenes' learning value is unproven; they are gated behind "spatial only" and will be measured by got-it rates like every other type.
- The bandit and BKT need weeks of your data before they beat the fixed ladder; the fixed ladder is the fallback.
- Content throughput (≈ 1–2 problems/day) is the real schedule risk; the Author mode tooling in Phase 2 is what makes or breaks Phase 5.
- A single user's keystroke data cannot validate the copy and gaming detectors statistically; they are reviewed by hand on 20 attempts (gate in `18`).
