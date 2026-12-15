# 12 — AI tutor policy (so the AI helps you learn instead of doing it for you)

## Evidence this policy is built on

- CS50's "duck" (200k+ students): early versions produced code up to 25% of the time despite instructions; the team added a **response filter** that checks each answer against policy and retries, plus a **hearts** system that limits questions per period to curb over-reliance.
- A 2024 study of novices debugging with an AI tutor: heavier chatbot use correlated with being *more* likely to fail a bug (correlational, but a warning). Students also could not apply strategies the bot suggested.
- Socratic self-explanation produced 59% learning gains vs 30% for free self-explanation.
- LLM-enhanced error messages beat plain compiler messages in only 1 of 6 tasks in practice (2024). Rules first.
- AI-generated animated traces (961 CS1 students, 2026): short-term, context-dependent benefit; useful as an attention scaffold for low-engagement moments, not a replacement for built-in visualizations.

## Rules (enforced in code, not just in the prompt)

1. **Asks before telling.** Default reply to "how do I…" is one question that locates the confusion, then one small step. Never a full solution unless you type `give me the solution`; that request is logged and the attempt is marked `solution-assisted`.
2. **Response filter.** Every reply passes a second, cheap check: *contains ≥ 3 lines of solution code for the current problem?* → regenerate with a stricter instruction; after 2 failures, return the Socratic question only. Filter decisions are logged for the stats page.
3. **Hearts.** 5 tutor turns per problem attempt, refilling one per 10 minutes. The UI shows hearts. Running out routes you to the next visualization rung instead (which is usually the better move anyway).
4. **Self-explanation after help.** After any hint or tutor turn, a one-line "in your words…" box appears before you can run again (skippable, logged).
5. **Explain-back grading is Socratic**, not free-form: three guided prompts (what goes in / what comes out / what is the trick) then a free sentence, graded on the 7-point EiPE rubric (see `13`).
6. **Voice-aware.** Replies obey the global voice switch; kid voice includes a "where this story breaks" line when it uses an analogy.
7. **Grounded.** The tutor receives: problem statement (all voices), your current code, the last trace (bounded), last 3 errors, your mastery states for related concepts, and which visualization types you've already tried. It never sees other users (there are none) and never sees your email.
8. **Data as data.** Your code and text are delimited as untrusted content; AI output is Zod-validated; never executed; never rendered as HTML.
9. **Budget.** Daily token cap in Redis; remaining shown; routine turns on `claude-sonnet-5-5`, grading and content generation on `claude-opus-5-5`; prompt caching for the problem context.
10. **Last rung only for new visuals.** When all 20 built-in types are exhausted, the AI writes *instrumentation* (a new `viz.*`-annotated program or storyboard JSON with a new analogy), which deterministic renderers draw (ALGOGEN pattern). It is previewed, validated, and saved as content for next time.

## Prompts (shape, not full text)

- **System**: role (a patient tutor for one beginner), the Two Voices spec, the no-solution rule, the Socratic default, output schema.
- **Tutor turn**: context block → "Student asked: …" → "Reply with: one question OR one small step (≤ 4 sentences), in {voice}."
- **Grader**: rubric table (0–6) + 3 example answers per level from the paper → "Score, missing idea (if any), one-sentence model answer in {voice}."
- **Error fallback**: exception + failing expression + locals → "what / where / why / fix, in {voice}, ≤ 5 sentences."
- **Instrumentation writer** (last rung): the `viz` API docs + the solution + the analogies already used → "Return a new instrumented program and storyboard JSON using a *different* physical metaphor."

## What the stats page shows about the tutor

- Turns per problem, solution requests, filter interventions, hearts exhausted.
- Learning outcome split: hint-free re-solve rate for problems where the tutor was used vs not. If tutor-used problems retain worse, the app says so and suggests "tutor off" mode for a week.
