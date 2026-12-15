# 01 — Vision and learning model

## Who this is for (you, honestly described)

- Very beginner at coding. Decent at problem solving once the problem is actually understood.
- Cannot move on until something is understood. Gets blocked by *one* unexplained symbol or word.
- Does not understand things from one explanation. Thinks in one way; needs the same idea shown in different forms until one lands.
- Reads a LeetCode statement and cannot tell what is being asked.
- Will build this app with AI help (Claude Code), so the plan must be buildable step by step by a beginner-with-AI, not by a 10-person team.

This is not a weakness to design around; it is the design. Most learning sites assume one explanation is enough. This app assumes it never is.

## Learning science the app is built on (plain language, with the source in `11`)

| Principle | What it means here | Evidence |
|---|---|---|
| **Tracing before writing** | You learn to *read and trace* code (predict what each line does) before you write it. | Leeds working group 2004 (600+ students, 12 institutions): most novices can't trace; those who can't trace can't explain or write. PLTutor 2017: comprehension-first learners gained ~60% more. |
| **Engagement over eye candy** | Visualizations only work when you *do* something with them: predict, respond, change, construct. | Hundhausen/Douglas/Stasko 2002 meta-study of 24 experiments; Naps engagement taxonomy. |
| **Code is the anchor** | Every visual is pinned to the current line of code; a memory view sits next to it; metaphor rides alongside, never alone. | Sibia et al. 2026 gaze study: code 47%, memory 34%, metaphor 9% of attention. |
| **Dual coding, with care** | Words + pictures together, no decoration, one idea per segment, narration where possible, consistent signals (same color always means the same thing). | Mayer's multimedia principles: coherence, signaling, segmenting, modality. |
| **Concrete → abstract, and say where the story breaks** | Kid story first, then plain, then code. Every metaphor carries a "where this story stops being true" note. | Hermans 2018 (496 novices): the "box" metaphor helps simple cases and *causes* a misconception on reassignment. |
| **Worked examples with subgoal labels** | Solutions are shown chunked under short labels ("1. count what we have", "2. walk from both ends"). | Margulieux, Catrambone, Guzdial: labeled worked examples consistently improve transfer. |
| **PRIMM** | Lesson order: Predict → Run → Investigate → Modify → Make. | Sentance, Waite, Kallia 2019 (493 students): PRIMM group outperformed control. |
| **Parsons problems** | Ordering shuffled lines is an easier, faster path with equal learning gains for hard days. | Ericson et al. 2022 systematic review. |
| **Retrieval + spacing** | Explain-back and re-solve come back on a schedule fitted to you. | FSRS (open-source, ships in Anki), Duolingo half-life regression. |
| **Honest learner model** | Mastery estimates use a simple, interpretable model (BKT) first; deep models need more data than one person produces. | Khajah et al. 2016; Code-DKT; srcML-DKT 2025. |
| **Guided self-explanation** | After every hint and every solved problem you explain in your own words, with Socratic prompts (what goes in / what comes out / what's the trick), graded on a validated rubric. | Socratic 59% vs free 30% gains; hints only helped when paired with self-explanation (Marwan et al. 2019); EiPE rubric (Chen et al. 2020). |
| **Misconception-driven diagnostics** | The 30 documented Python misconceptions each get a diagnostic item and a refuting visualization. | progmiscon.org (Chiodini et al. 2021). |
| **Adaptive scaffolding** | Worked examples, Parsons problems and hints fade as mastery rises, and get easier when you struggle. | Adaptive fading beat fixed fading (Salden et al. 2010); adaptive Parsons ≈ 2× solve rate (Ericson 2018). |
| **AI with enforced limits** | The tutor asks before telling, is filtered for solution code, and is rationed. | CS50 duck (response filter, hearts); 2024 debugging study (heavier chatbot use ↔ worse outcomes). |

## The Two Voices (exact definition)

Every explainable thing has these layers:

```
original   — formal text (the real problem wording / official Python meaning)
plain      — normal adult language, zero jargon, short sentences
kid        — a 5–10 year old can follow it; a physical story; one idea at a time
breaks     — where the kid story stops being true (required for every kid story)
why        — why does this thing exist at all? what problem does it solve?
without    — what breaks / what you'd have to do if it didn't exist
connects   — what it builds on (prerequisites), what it enables (next)
mistakes   — the 3 most common ways beginners get it wrong, and how it looks when it happens
```

Example — **function parameters** (`def fun(a, b):`):

- **plain:** "A function is a reusable block of code. `a` and `b` are the names the function will use for whatever values you hand it when you call it. You pass values so the same function can work on different inputs without rewriting it."
- **kid:** "Imagine a juice machine with two slots: one for fruit, one for sugar. `a` and `b` are the slot labels. When you call `fun(apple, 2)`, you drop an apple in slot `a` and 2 spoons in slot `b`. The machine doesn't care which fruit; it just needs something in each slot."
- **breaks:** "A real machine keeps the apple. Python only gives the function a *name tag* pointing at the apple. If the function changes the apple's stickers (a list), the outside apple changes too."
- **why:** "Without slots, you'd need a separate machine for apple juice, orange juice, mango juice…"
- **without:** the same code written three times with hard-coded values; feel the pain.
- **connects:** builds on *variables*; enables *return values*, *recursion*, *passing lists*.
- **mistakes:** wrong number of arguments; confusing parameter (`a` in the def) with argument (`apple` at the call); expecting `a` to change an outside number.

## The Never-Stuck loop

```
show explanation (current visualization type)
   │
   ├─ "Got it" ──────────────► record which type worked → quick 1-question check → next
   │
   └─ "Still don't get it" ──► pick a DIFFERENT type from the ladder (see 03)
                               never the same one twice for this concept
                               ladder order is personalized by what worked for YOU before
                               after all 20 built-in types → AI writes new *instrumentation* + analogy (renderers draw it)
                               after that → Socratic chat asks what exactly is confusing
```

The app records, per concept, *which* visualization type produced the "got it". That is the most valuable data in the product (see `06`).

## What "understood" means (the mastery ladder)

| State | How you get there |
|---|---|
| **Seen** | you viewed an explanation |
| **Traced** | you predicted the next step correctly in a trace/"be the computer" exercise |
| **Followed** | you clicked "got it" and passed the 1-question check |
| **Done once** | you solved the problem / exercise (hints allowed) |
| **Explained** | you explained it back in your own words and the grader agreed |
| **Retained** | you re-solved it ≥3 days later with no hints and no solution peeking |
| **Transferred** | you used the pattern on a different problem without being told which pattern |

Progress bars show *these* states, not problem counts.

## Scope of v1

1. **Learn Python track** — from zero; symbol dictionary; Companion.
2. **Problem Studio** — three-pane workspace, in-browser Python runtime, step tracer.
3. **Visualization engine** — 20 non-AI types from one spec; the switching ladder.
4. **Problem sets** — NeetCode 150 and LeetCode Top 100 Liked (statements rewritten in-house, see `08`).
5. **DSA track** — arrays → graphs → DP, each with the full visualization set.
6. **Progress + spaced review.**
7. **Learner intelligence v1** — rules and interpretable models.
8. **AI tutor** — Claude: two-voice generation, error translation, Socratic help, explain-back grading, *last-rung* new analogies.

Out of scope for v1: multi-user social features, native mobile app, languages other than Python (JavaScript later, same engine).
