# 08 — Content pipeline (150+ problems × 20 types × 2 voices)

## Licensing, stated plainly

- LeetCode's Terms of Service say all questions and solutions are their property and copyrighted; scraping is forbidden. So **we do not copy LeetCode statements, examples, or wording.**
- Algorithms, problem *ideas*, and problem *names/numbers as references* are not copyrightable. Every problem in the app gets an **in-house statement** (original/plain/kid), **in-house examples** and **in-house tests**, with a reference line "based on the classic problem known as LeetCode #1 Two Sum". No scraping, ever.
- NeetCode 150 / Top 100 Liked / Blind 75 are used as *orderings* (lists of which classic problems to include), not as content.
- Hello Algo (krahets/hello-algo, 128k★) is a reference for how to illustrate structures; its text/illustrations are CC BY-NC-SA, code MIT — do not copy illustrations; design our own.
- Python Tutor's visual conventions (frames left, heap right, arrows) are an idea, not copied assets.
- progmiscon.org states no reuse licence: we link and attribute each misconception by name and write our own text, diagnostics and visuals.
- Futurecoder (MIT), friendly-traceback, executing, stack_data, pure_eval: MIT-style; usable with attribution.
- The EiPE rubric (Chen et al. 2020) is cited; our grader prompt paraphrases it and uses the paper's published examples only as examples.

## Content schema (Zod-validated at build)

```
Problem {
  id, slug, title, source_ref, sets: ["neetcode150","top100"], pattern_tags, concept_ids, difficulty
  statement: { original, plain, kid, breaks }           // breaks = where the kid story stops being true
  asked: { input_shape, output_shape, hidden_rules[], glossary_words[] }   // feeds type 16
  examples: [{ input, output, walkthrough_steps[] }]
  constraints[]
  hints: [restate, notice, pattern, structure, pseudocode(subgoal-labelled), first_lines]
  solutions: [{ level: brute|better|best, code(instrumented), labels[], complexity: {time, space, plain, kid}, why_lines[] }]
  tests: { visible[], hidden[], unordered: bool }
  storyboard: { panels[] }           // type 5
  parsons: { blocks[], distractors[], merge_groups[] }   // type 19
  scene3d?: { metaphor, presets }     // type 6
  mistakes: [{ title, code, error_translation, misconception_id? }]
  diagnostics: [{ misconception_id, item (predict | sim-step), wrong_answer_means }]
}
Concept { id, slug, title, prerequisites, enables, ladder_default[20], misconceptions[], steps: Step[] (verbatim | exercise | message), page sections (MDX) }
SymbolCard { token, plain, kid, breaks, example, misuse, connects }
```

## The pipeline (per problem, ~60–90 min of your time once the tooling exists)

1. **Pick** the next problem from the set order.
2. **Draft** — Author mode asks Claude for the full schema draft (statement in 3 voices, shapes, hints, instrumented solutions with subgoal labels, storyboard text, mistakes). Validated by Zod.
3. **Review (you)** — read every voice as the learner you are. Edit in place. You are the quality bar: if *you* don't understand the kid version, it fails.
4. **Instrument** — run the solution under both tracers; the build generates `events.json`; the 20 renderers preview automatically; fix `viz.*` calls until every type reads well. Author the Parsons blocks and distractors (each distractor tagged with the misconception it embodies).
5. **Tests** — add edge cases; hidden tests must fail the brute force only on time where that's the lesson; exercise steps get random input generators so answers can't be hard-coded.
6. **Audit** — `scripts/audit-content.ts`: every problem has all 20 types, both voices, breaks note, glossary words covered, at least one diagnostic per tagged misconception, tests pass, no forbidden phrases copied from external sources (n-gram check against a blocklist of known statements you must never paste).
6b. **Visual QA** — Playwright screenshots every type at steps 0 / mid / end in both themes; a deterministic check flags overlapping labels, clipped text and off-canvas geometry from DOM/SVG bounding boxes (and the R3F camera frustum); changed screenshots get a vision-model review during authoring (never at runtime).
6c. **Narration audio** — the build renders every narration line (both voices) to audio with Kokoro-82M in Node and stores it in Blob; the audit checks each line has audio.
7. **Publish** — PR → CI → preview deploy → merge.

Batch order: NeetCode 150 by category (Arrays & Hashing first, 9 problems; this also exercises types 1, 2, 4, 10, 13, 16 heavily and shakes out the engine early).

## Concept pages pipeline

Same loop with MDX plus the step model from `02` (verbatim / exercise / message steps, AST-checked, transcript-tested in CI like Futurecoder): draft → your review → each code example instrumented → diagnostics for the concept's misconceptions → quiz items → audit (every concept has: hook, kid+plain, breaks, predict, see-it, labelled code, without-it, modify, make, mistakes with diagnostics, Socratic explain-back, check, connects).

## Storyboards (type 5) without a design team

- Panel illustrations are composed from a small **in-house SVG kit**: kids with cards, lockers, plates, train cars, a rail, arrows, speech bubbles. ~40 parts, consistent style, both themes. Panels are JSON (which parts, where, text), so they animate and localize for free and never look like stock art.
- Hand-drawn hero illustrations only for the ~20 DSA topic pages.

## Film (type 7) without rendering servers

- Remotion compositions are generic: given `events.json` + narration + voice, they produce the film in the browser via `<Player>`. No per-problem video work.
- Optional later: export MP4 in the browser (`@remotion/web-renderer`, WebCodecs) for sharing/offline.

## Throughput estimate

With tooling done: ~2 problems/day of focused work → NeetCode 150 in ~12–15 weeks alongside learning (and you learn each problem by authoring it, which is itself the best study method).
