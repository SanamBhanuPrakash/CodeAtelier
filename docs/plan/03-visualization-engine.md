# 03 — Visualization engine: 20 non-AI types from one spec

## Why this is the heart of the app

You think in one way; an explanation made for a different way of thinking does not land. So one problem needs *many* visual forms, and switching between them must be instant, deterministic and free (no AI call). Research adds three constraints: forms must be **anchored to the code line** (learners look at code 47% / memory 34% / detached metaphor 9%); at least half must make you **do** something (2002 meta-study: engagement, not graphics, predicts learning); and the pipeline must be **trace-first** (ALGOGEN, May 2026: traces + deterministic renderer succeed 99.8% vs 82.5% for end-to-end generated animations).

## The two data sources every type is built from (both non-AI)

**1. Execution trace** — produced automatically for *any* code (yours or the reference solution) by the runtime tracer inside Pyodide. Two granularities:

- *Line level* (`sys.settrace`): per step → line, event, frames with locals, bounded heap, stdout. Same shape as Python Tutor's trace.
- *Expression level* (AST rewrite, the birdseye technique): every sub-expression's value in evaluation order, so `nums[i] + nums[j] == target` can be unfolded as `nums[2] → 7`, `nums[3] → 2`, `7 + 2 → 9`, `9 == 9 → True`.

```json
{ "step": 42, "line": 7, "event": "step_line",
  "frames": [{ "name": "two_sum", "locals": { "i": 2, "seen": "@h1" } }],
  "heap":   { "h1": { "type": "dict", "items": [[2, 0], [7, 1]] } },
  "exprs":  [{ "span": [7, 11, 7, 18], "value": 7 }, ...],
  "stdout": "" }
```

**2. Semantic event stream** — produced once per curated problem by instrumenting the reference solution with a tiny tracer API (same idea as algorithm-visualizer.org's tracers and ALGOGEN's tracker). Deterministic; authored by a human in Author mode:

```python
viz.array("nums", nums)                 # declare a structure
viz.pointer("i", on="nums", at=i)       # name a pointer
viz.compare("nums", i, j)               # semantic event, line-linked automatically
viz.swap("nums", i, j)
viz.map_put("seen", key, value)
viz.call("dfs", args) / viz.ret(value)
viz.cell("dp", r, c, value)
viz.say(kid="...", plain="...")         # narration for this step
```

Each event records the current line, so every renderer can highlight the code. Narration templates per event type ("compare the card at {i} with the card at {j}") give captions, screen-reader text and the film's voice in both voices. Narration **audio** is pre-rendered at build time with Kokoro-82M (open weights, Apache 2.0) into one small audio file per narration line, so Film and "read it to me" cost nothing at runtime and work offline (see `17`).

**Renderer technology by size** (deterministic routing): SVG + Motion up to 1,000 elements; Canvas 1,000–10,000; WebGL/instanced R3F above 10,000. Layout: `d3-force` for networks, `elkjs` for DAGs and flow maps, `d3-hierarchy` for trees.

**Rule:** any user code automatically gets the trace-driven types. Curated problems and all DSA pages get all 20.

## The catalog (20 types)

Engagement level (Naps taxonomy): **View** (watch), **Respond** (answer/predict), **Change** (alter input/code), **Construct** (build the algorithm/visualization). Source = `11-research-and-sources.md`.

| # | Type | What you see | Level | Best for | Driven by | Source |
|---|---|---|---|---|---|---|
| 1 | **Memory diagram** | Frames (variables with arrows) + heap objects (lists, dicts, nodes) drawn as boxes; arrows move as code runs | View | variables, references, lists, dicts, linked lists, scope, mutation | trace | Python Tutor (Guo 2013, SIGCSE Test-of-Time 2026); 2026 gaze study |
| 2 | **Projection boxes** | Inside the editor, next to each loop line: a small table, one column per variable, one row per iteration | View | loops, accumulators, off-by-one, "what is `i` right now?" | trace | Lerner, CHI 2020; Omnicode |
| 3 | **Control-flow map** | Flowchart generated from the code's structure; current node lights up; loops drawn as cycles | View | if/else, loops, early return, break/continue | trace + AST | Jeliot/UUhistle lineage; Mayer signaling |
| 4 | **Data-structure animation (2D)** | Arrays as cells, pointers as labelled arrows, trees/graphs laid out; highlight/compare/swap/visit animated | View | two pointers, sliding window, sorting, BFS/DFS, heaps, tries | semantic | VisuAlgo; hello-algo; algorithm-visualizer |
| 5 | **Storyboard (comic strip)** | 4–8 drawn panels (kids holding cards, lockers, plates) with the kid-voice line *and the code line it maps to*; last panel = "where this story breaks" | View | first contact with any concept | semantic + hand-authored | Mayer dual coding; Hermans 2018 |
| 6 | **3D spatial scene** | Orbitable scene, only for spatial things: recursion as a tower of plates, DP as a grid filling, trees as a mobile, graphs as cities, nested loops as a floor, Big-O as a growing tower | View | recursion, call stack, DP, trees, graphs, nested loops, Big-O | semantic | 3D evidence: lower load for spatial content, no gain otherwise |
| 7 | **Film (motion graphic)** | Auto-playing, scrubbable, captioned sequence with timed narration, pause point after every idea | View (narrated) | when tired; recap; examples-walked | semantic | Mayer modality + segmenting; GATs 2026 (short-term, attention scaffold) |
| 8 | **Side-by-side race** | Brute force vs optimal on the same input, synced step counters | View / Change | Big-O, "why is the hash map faster" | semantic ×2 | Hundhausen (comparison as active viewing) |
| 9 | **Call tree / recursion tree** | Each call a node with its arguments; return values flow up; memo hits glow | View | recursion, backtracking, memoization, divide & conquer | trace | classic recursion-tree teaching |
| 10 | **Be the computer** | The visualization stops and asks *you* to do the next step: drag the pointer, pick the cell, type the next value. Wrong moves are explained, not punished | Respond / Change | every concept; strongest single technique | semantic (expected next event) | UUhistle; JSAV/OpenDSA proficiency exercises; PLTutor |
| 11 | **Predict-then-reveal** | Before a step or iteration choose what happens from 3 options (one is "Error"); then it reveals | Respond | tracing, conditionals, loops | trace | PRIMM; futurecoder `predicted_output_choices`; Leeds hierarchy |
| 12 | **Hand-trace sheet** | A paper-style trace table you fill in (line, variables); each row checked against the real trace | Respond | the tracing habit; exam-style thinking | trace | Lister/Leeds working group |
| 13 | **What-if sandbox** | Edit the input (or a highlighted constant) and every open visualization re-runs live | Change | edge cases, "what if the list is empty" | trace + semantic | Bret Victor; explorable explanations |
| 14 | **Subgoal-labelled walkthrough** | Code chunked under short labels; click a label → only that chunk's steps play | View | solutions as *plans*; transfer | semantic + labels | Margulieux/Catrambone/Guzdial |
| 15 | **Value-over-time charts** | Every numeric variable plotted against step; brush a range → code steps highlight | View / Change | counters, sums, windows, binary-search bounds | trace | Omnicode (UIST 2017) |
| 16 | **Input→output shape map** | Diagram of the input's shape, the output's shape, the hidden rules; glossary words highlighted | View | "I can't understand the problem statement" | hand-authored | Pandas Tutor 2025 (transformation diagrams raise confidence); EiPE research |
| 17 | **Expression zoom** | Click any line: it unfolds sub-expression by sub-expression in Python's real evaluation order, each piece replaced by its value (`nums[i]` → `7`); hover any expression in the editor to see its value at the current step | View | operator precedence, nested calls, `a.b.c()`, conditions, "what does this line actually do" | expression trace | Thonny expression stepping; birdseye; progmiscon `OutsideInFunctionNesting`, `RightToLeftChaining` |
| 18 | **Multi-level view** | Zoom between levels: statement → block (loop body as one unit with its net effect) → function (call as one unit with inputs/outputs) → program. Keeps a "sense of place" | View | long solutions, nested loops, helper functions, recursion | trace + AST | CrossCode (CHI 2023): better orientation than Python Tutor |
| 19 | **Adaptive Parsons** | Shuffled solution lines (with distractors) to drag into order; on struggle the problem adapts itself: a distractor disappears or two blocks merge; next problem gets easier/harder based on this one | Construct | hard days; the bridge from reading to writing; **faded Parsons** (some lines blank) as the next step | hand-authored + semantic | Ericson 2018/2022; Runestone (adaptive ≈ 2× solve rate, same learning as writing) |
| 20 | **Error autopsy** | When a run fails: the exact failing sub-expression highlighted (not just the line), a table of local variables at that moment, "did you mean…", the rule-based plain/kid explanation, and a replay of the last 5 steps before the error | View / Respond | every error; turns errors into lessons | trace + error rules | futurecoder stack (executing, stack_data, pure_eval), friendly-traceback; Becker 2016 |

Minimum per curated problem: all 20. Minimum per user-written code: 1, 2, 3, 9, 11, 12, 13, 15, 17, 18, 20 (all trace-driven, so they work on *your* code too).

## The switching ladder (non-AI, deterministic, personalized)

When you press "Still don't get it":

1. Candidate list = types available for this concept minus the ones already shown for this concept.
2. Order by:
   a. **Concept default order** (hand-set per concept family; e.g. *recursion*: 9 → 6 → 10 → 5 → 18 → 1 → 11 …; *two pointers*: 4 → 10 → 5 → 13 → 2 → 8 …; *expressions/precedence*: 17 → 11 → 2 …).
   b. **Your history**: types that produced "got it" on similar concepts move up (counts in v1; Thompson sampling in v2, see `06`).
   c. **Alternate watch/do**: never two View types in a row.
3. Show the top candidate. Log `(concept, type, outcome, seconds)`.
4. Empty list → **rung 21: AI writes instrumentation** — a new storyboard JSON and/or a newly instrumented `viz.*` program with a new analogy (ALGOGEN pattern: AI writes the tracker, deterministic renderers draw). Validated, previewed, saved so it becomes a built-in next time. → **rung 22: Socratic chat**.

The ladder is visible ("you've tried 3 of 20 ways; next: Be the computer").

## The visual language shared by all 20 (Mayer's signaling principle)

| Meaning | Color token | Shape/motion |
|---|---|---|
| current line / current step | `ember` | 2px left bar on the code line; pulse on the element |
| comparing | `amber` | both elements lift 4px |
| swapping / moving | `coral` | arc motion 320 ms |
| pointer A / pointer B | `sky` / `violet` | labelled arrow above the element |
| visited / done / sorted | `moss` | settles, slight desaturation |
| error / invalid | `red` | shake 2×, then explanation card |
| memo hit / cache | `gold outline` | glow 200 ms |
| evaluated sub-expression (type 17) | `ember` underline → value chip | 160 ms morph |
| narration | text under the scene, both voices, also `aria-live` |

Every step has: narration (kid + plain), the code line, a "why" link. Every type has play/pause/step/scrub/speed. Reduced-motion = instant state changes with the same narration.

## Spec and renderers

```
content/problems/two-sum/
  problem.json          # statements (original/plain/kid/breaks), shapes, glossary words, tests
  solution.py           # reference solution, instrumented with viz.* calls
  solution.labels.json  # subgoal labels → line ranges
  storyboard.json       # panels for type 5
  parsons.json          # blocks + distractors + merge groups for type 19
  scene3d.json          # optional overrides for type 6
```

Build step runs `solution.py` under both tracers in Node (Pyodide) → `events.json`, Zod-validated, committed. Every renderer is a React component taking `(events, stepIndex, voice)`:

- 2D (1, 4, 8, 9, 14, 16): SVG + Motion; layouts via `d3-hierarchy`, `d3-force`, `elkjs`.
- Flow map (3) and multi-level view (18): `@xyflow/react` (MIT) with `elkjs` auto-layout.
- Editor-embedded (2, 12, 17, 20): CodeMirror 6 decorations and widgets.
- 3D (6): React Three Fiber v9 + drei; camera presets; instanced meshes.
- Film (7): Remotion `<Player>` in the browser (free for individuals; Motion Canvas, MIT, is the fallback if licensing ever matters).
- Interactive (10, 11, 13, 19): same renderers plus an input layer; "expected next event" from the stream.
- Charts (15): SVG line charts with brushing.

One `useStepper(events)` hook drives all of them, so switching type keeps your current step.

## 3D rules

- Only for inherently spatial things: stacks/towers, grids, hierarchies, networks, growth.
- No photorealism; flat-shaded, two-tone materials; the same semantic colors.
- Three camera presets per scene (front / top / orbit) and a reset button; auto-orbit off by default.
- Each 3D scene has a 2D twin (type 4) one click away.
- 60 fps on an integrated GPU: instanced meshes, no post-processing except one subtle bloom on `ember`.
