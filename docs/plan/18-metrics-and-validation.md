# 18 — Metrics and validation

## North star

**Concepts and problems reaching the *Retained* state per week** (re-solved or re-explained ≥ 3 days later with no hints and no solution view). Everything else is a driver of this.

## Driver metrics (all computed from the ProgSnap2 events table)

| Metric | Definition | Target by Phase 4 |
|---|---|---|
| Time-to-got-it (median) | seconds from first explanation shown to `X-GotIt`, per concept | falling month over month |
| Ladder depth (median) | types tried before got-it | ≤ 3 |
| Hint-free solve rate | first-attempt passes with zero hints / all first attempts | ≥ 50% on patterns with mastery ≥ 0.7 |
| Retention rate | re-solves passed without hints / re-solves scheduled | ≥ 70% |
| Copy ratio | attempts flagged `copied` / attempts | < 10% and falling |
| Tutor dependency | problems with ≥ 3 tutor turns / problems attempted | < 25% |
| Explain-back score (mean, 0–6) | EiPE grader | ≥ 4.5 and rising |
| Time-to-first-run on a new problem | | < 4 min (statement understood faster) |
| Review adherence | review sessions started / days with due items | ≥ 5 of 7 |

## Experience metrics

| Metric | Target |
|---|---|
| Editor keystroke latency p95 | < 16 ms |
| Visualization type switch p95 | < 100 ms |
| Pyodide warm start p95 | < 300 ms |
| Palette result latency p95 | < 100 ms |
| Nudge dismissal rate | < 50% (if higher, nudges are mistimed) |
| Layout resets per session (user re-resizing panes) | ≈ 0 |

## Learning validation instruments

- **Diagnostic at onboarding**: 8–12 items in the three SCS1 question types (definitional, tracing, completion), language-independent pseudo-code, written in-house (the SCS1 itself is a secured research instrument and is not reproduced). Re-taken every 8 weeks; the delta is the honest progress number.
- **DSA checkpoint**: items modeled on the BDSI's validated concept areas (lists, stacks, queues, trees, hashing) written in-house; taken after the DSA track.
- **Calibration of the AI grader**: monthly blind re-grade of 10 explain-backs; report Cohen's kappa; if < 0.6, the grader prompt is revised before its scores affect mastery.

## Phase gates (what must be true to move on)

| Phase | Gate |
|---|---|
| 1 | You learn concepts 0–5 on the live site; time-to-first-run < 2 min; no layout resets; cold boot < 8 s |
| 2 | Two Sum: 10 types; got-it reached within 3 switches on your own; tests + autopsy work for your wrong code |
| 3 | All 20 types for 9 problems; CI visual snapshots; 60 fps 3D; overlap check passes |
| 4 | Honest stats show a modality preference with ≥ 20 observations; copy detector precision checked by hand on 20 attempts |
| 5 | ≥ 90 problems; retention ≥ 60% |
| 6 | NeetCode 150 + Top 100 done; grader kappa ≥ 0.6; all `07` checklist items green |

## How metrics are reviewed

Weekly 15-minute review on the `/progress` admin tab: the north star, the drivers, the experience metrics, and the three biggest "stuck" concepts of the week, which become next week's content fixes.
