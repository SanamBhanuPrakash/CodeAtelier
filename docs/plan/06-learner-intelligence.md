# 06 — Learner intelligence (the ML that watches *how* you learn)

## Goal

Answer honestly and transparently: *Is this person understanding, or just getting past the problem?* Then adapt: which visualization type next, how much scaffolding, what to review when, when to intervene, and when to step back.

## Honesty up front

- One user produces small data. Deep models (DKT, code-aware transformers trained on millions of traces) need far more; interpretable models (BKT, FSRS, bandits, logistic detectors) work with little data and can explain themselves. Rules first, interpretable models second, deep models only if there are ever many users.
- Every recommendation shows its "why". Transparency is a feature for a learner who needs to understand things.
- All data stays yours; exportable in the ProgSnap2 format so standard CS-education analysis tools can read it.

## Event capture (ProgSnap2-compatible)

Append-only `events` table. Required columns follow ProgSnap2: `EventID, EventType, SubjectID, ToolInstances, CodeStateID, ServerTimestamp`, plus `ProblemID`, `ConceptID`, and a `payload` JSON. Standard event types (`File.Edit`, `Run.Program`, `Compile.Error`, `Submit`, `X-HintRequest`…) and our own `X-` types:

| Signal | EventType | What it tells |
|---|---|---|
| Keystroke batches (500 ms diffs, sizes, pauses) | `File.Edit` | typing vs pasting; rhythm; long pauses |
| Single insert > 80 chars | `X-LargeInsert` | likely paste (Leinonen 2019) |
| Time to first keystroke | derived | reading/thinking time |
| Run → error class sequence | `Run.Program`, `X-RuntimeError` | trial-and-error loops vs reasoning |
| Hint reveals, solution views, AI tutor turns | `X-HintRequest`, `X-SolutionView`, `X-TutorTurn` | hint dependency; help abuse |
| Predict-before-run answers | `X-Predict` | tracing skill independent of writing |
| Visualization type shown → outcome, seconds | `X-VizShown`, `X-GotIt`, `X-NotGotIt` | which forms work for you (the key signal) |
| Be-the-computer moves, Parsons moves, trace-sheet rows | `X-SimMove`, `X-ParsonsMove`, `X-TraceRow` | mechanics understanding; struggle |
| Explain-back text + grade | `X-ExplainBack` | understanding in own words |
| Re-solve later (hints, solution views, pass) | `Submit` + context | retention |
| Edit distance submitted vs reference | derived | copy likelihood |
| Stuck duration since last successful run | derived | intervention timing |

## Models, in order of introduction

### v1 — Rules (ship first)

- **Copy detector**: `X-SolutionView` AND (`X-LargeInsert` OR edit distance to reference < 15% within 3 min) → attempt marked `copied`. Not shamed: shown as "Done once (with solution)", scheduled for a hint-free re-solve soon.
- **Gaming / help-abuse detector** (Baker 2008 features adapted to code): sequences like hint → immediate wrong submit → hint; ≥ 3 runs within 20 s with no edits between; blank or unchanged submissions. Gaming frequency is negatively correlated with learning, so the app responds by switching to a Respond-level type (Be the computer) instead of giving another hint.
- **Hint dependency**: rolling hint-free solve rate per pattern; < 40% → Parsons / Be-the-computer before new problems in that pattern.
- **Self-explanation gate**: every hint reveal is followed by a one-line prompt ("In your words, what does this hint tell you to do?"). Hints without this prompt did not improve learning in Marwan/Williams/Price 2019; with it, they did.
- **Struggle trigger**: no successful run for 8 min AND ≥ 3 errors of the same class → one soft nudge to the next ladder rung.
- **Modality preference**: counts of `X-GotIt` per type per concept family reorder the ladder.
- **Missing-prerequisite detector** (Mathigon-style): a wrong predict/sim move tagged with a prerequisite concept whose mastery is low → suggests that concept page first.

### v2 — Interpretable models

- **BKT** per concept (`p_init, p_learn, p_guess, p_slip`, priors per concept family). Updated by predict answers, sim moves, test passes, explain-back grades. Output `p_known` drives the mastery badge, review priority and scaffold fading. Chosen over DKT: interpretable, robust on small data (Khajah 2016; Scruggs/Baker/McLaren 2020).
- **Adaptive fading of scaffolds** (Salden/Aleven/Schwonke/Renkl 2010: adaptive fading beat fixed fading): as `p_known` rises, worked examples → completion problems → faded Parsons → write from scratch; hints ladder starts deeper. Expertise reversal: once mastered, worked examples are hidden by default.
- **FSRS** (`ts-fsrs`, FSRS-7) for review scheduling of concepts and problems. Grades: hint-free pass = Good/Easy, pass with hints = Hard, fail/copied = Again. The queue **interleaves** patterns (retention beats blocked practice; learners prefer blocking, so the UI shows a one-line reason why today's mix is mixed).
- **Contextual bandit (Thompson sampling)** for ladder ordering: arms = 20 types; context = concept family + mastery state; reward = got-it within 3 min. Still respects "never repeat" and "alternate watch/do".
- **Struggle predictor**: logistic regression on keystroke-level features (pause count, deletion ratio, run/error rate, time since progress). Keystroke features add signal beyond execution logs (Kofune et al. 2026). Used only to time the nudge.
- **Explain-back grader calibration**: the AI grader outputs the 7-point EiPE score (Chen et al. 2020; see `13`); periodically you re-grade a sample yourself and the app reports agreement (Cohen's kappa) so you can trust or distrust it.

### v3 — Only if there are many users

- Code-aware knowledge tracing (Code-DKT / srcML-DKT), KC discovery from submissions (KC-Finder style), clustering of error trajectories, models trained on trace corpora (Ross et al. 2025).

## Gamification policy (evidence-based)

- Levels and mastery states: yes (meta-analyses: levels help).
- Badges: no (no learning effect; mixed motivation).
- Streaks: gentle only; a missed day pauses, never resets. Long-term gamification can turn *negative* for less-experienced learners, so nothing in the UI punishes.
- Honest stats replace points.

## What the learner sees ("Honest stats")

- Which of the 20 types produce "got it" fastest, and the ladder derived from it.
- Hint-free solve rate by pattern; retention rate on re-solves; copy-vs-write ratio with the attempts listed.
- Sentences, not just charts: "You usually understand recursion from the call tree, not from stories."
- Per-attempt keystroke replay you can watch yourself.
- "Why am I seeing this?" on every recommendation.

## Evaluation

- Offline: BKT/FSRS calibration (Brier score on predicted vs actual re-solve success); grader agreement (kappa) vs your spot checks.
- Online: does the bandit reduce median time-to-got-it versus the fixed ladder (within-person, by concept, over weeks)?
- Guard metric: retention on re-solves must not drop when scaffolds fade or the ladder changes.
