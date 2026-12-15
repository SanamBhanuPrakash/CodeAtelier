# 02 — Features (every screen, in detail)

## Global

- **Voice switch** (top bar, key `V`): Kid / Plain. Flips every explanation on the page. Original/formal text one click away.
- **Command palette** (`Ctrl K`): jump to any problem, concept, symbol, or action ("explain this line", "show 3D", "run tests", "switch visualization").
- **"Still don't get it"** on every explanation block. Never repeats a visualization type (see `03`).
- **Symbol hover**: anywhere code appears, hovering a token shows its dictionary card. Click to pin.
- **Connections drawer**: every concept has a mini-graph (prerequisites ← this → enables).
- **Accessibility toggles**: reduced motion, high contrast, dyslexia-friendly font, larger type, captions always on.

## A. Learn Python track

~45 concept pages for v1. Every page has the same shape, in **PRIMM order** so you read and predict before you write.

**Page anatomy (one concept, e.g. "for loops"):**

1. **Hook** — a 10-second story in the current voice ("You have 5 cups to wash…").
2. **The idea** — kid + plain text side by side (toggled on mobile). Kid story carries its "where this breaks" note.
3. **Predict** — a 3-line snippet; you type what it prints *before* running. (PRIMM: Predict)
4. **See it run** — the default visualization type for this concept, synced to the code. "Still don't get it" cycles. (PRIMM: Run)
5. **The code, labelled** — minimal example chunked under subgoal labels; every token hoverable; "why is each piece here?" in both voices. (PRIMM: Investigate)
6. **Without it** — the painful version written without the concept.
7. **Modify** — change one thing in the example and predict, then run. (PRIMM: Modify)
8. **Make** — a 1–3 line exercise from scratch, Companion active, instant checks. (PRIMM: Make)
9. **Mistakes** — the 3 common mistakes, each runnable so you *see* the error and its translation.
10. **Explain it back** — "Explain for loops to a friend in 2 sentences." Graded (correct / partly / missing X), model answer in both voices.
11. **Check** — 2–3 questions (predict output, spot the bug, fill the blank, Parsons ordering).
12. **Connects to** — the graph of prerequisites and next concepts.

**Curriculum (v1 order):**

```
0  What a program is / what the computer actually does (3D: a worker following index cards)
1  Printing & strings                     2  Variables (name tags, not boxes — see 11)
3  Numbers & arithmetic (+ - * / // % **)   4  Input / output
5  Booleans & comparisons (== != < >)      6  if / elif / else
7  Lists (a shelf with numbered slots)     8  Indexing & slicing ([i], [a:b], negative)
9  for loops                               10 while loops
11 range()                                 12 Functions: def, call, parameters vs arguments
13 return (vs print)                       14 Scope (inside/outside)
15 Strings deep-dive & methods             16 The dot: what obj.thing means
17 Dictionaries (labelled drawers)         18 Sets
19 Tuples                                  20 Nested data (list of dicts)
21 Errors & reading a traceback            22 try / except
23 Comprehensions                          24 Type hints & the arrow (-> int)
25 Classes & self (blueprint vs the built thing)   26 Modules & import
27 Recursion (the plate stack)             28 Big-O (how slow does it get?)
29 Reading a problem statement (decoding LeetCode-ese)   30 Patterns index → DSA track
```

**Step authoring model (borrowed from Futurecoder, MIT):** every lesson step is one of three kinds, so checking is automatic and strict without being fussy:
- *Verbatim step* — "type this": checked by AST match (whitespace, comments, quote style may differ; a case-only mismatch gets its own message).
- *Exercise step* — "write a function that…": checked against a solution with **randomly generated inputs** so answers can't be hard-coded; signature enforced.
- *Message step* — fires on a specific common mistake (detected on the AST or output) and shows the targeted explanation in both voices.
Each step can carry `predicted_output_choices` (with "Error" added automatically), a `parsons_solution`, a hint list, and a `misconception` tag (see `13`). Steps are tested by replaying a transcript in CI.

**Symbol dictionary** — a searchable page and the hover source. One card per symbol/word. Minimum set: `= == != -> . : , ; ( ) [ ] { } + - * / // % ** += < > <= >= and or not in is None True False def return if elif else for while break continue pass lambda self __init__ import from as class try except raise with f"" # _ *args **kwargs`. Each card: both voices, 1-line example, "what breaks if used wrong", connects-to.

**Problem-statement glossary** — the words that make statements unreadable, each with a picture: subarray vs subsequence vs substring, contiguous, in-place, distinct, at most / at least, non-decreasing, k-th, palindrome, anagram, prefix/suffix, interval, node/edge, "return the indices", "it is guaranteed that".

## B. Problem Studio (the main workspace)

Three panes. Resizable. Each collapsible. On mobile: tabs.

```
┌───────────────────┬───────────────────────┬───────────────────┐
│ PROBLEM           │ EDITOR                │ COMPANION (dock)  │
│  Original         │ CodeMirror 6, Python  │ right now (token) │
│  Plain            │ run / test / trace    │ templates         │
│  Kid              │ inline error cards    │ standard things   │
│  What is asked ◆  │ "why this line?"      │ pattern card      │
│  Examples, walked │ projection boxes      │ hints ladder      │
│  Visualize ▶      │                       │ AI tutor          │
│  Hints            ├───────────────────────┤ stuck meter       │
│  Solution         │ OUTPUT / TESTS / TRACE│                   │
└───────────────────┴───────────────────────┴───────────────────┘
```

**Problem pane tabs**

- **Original** — formal statement (interview wording), constraints, examples. Written in-house (see `08`).
- **Plain** — "You get a list of numbers and a target. Find two of them that add up to the target. Tell me their positions."
- **Kid** — "A row of kids each holds a number card. Find the two kids whose cards add to 9. Say where they stand."
- **What is really being asked ◆** — the *input→output shape map* (visualization type 16): input drawn, output drawn, hidden rules listed ("exactly one answer exists", "can't use the same kid twice"), the words from the glossary highlighted. This tab exists because "I can't understand the statement" is the #1 blocker.
- **Examples, walked** — each sample input animated into the sample output, narrated, synced to the reference solution's lines.
- **Visualize ▶** — opens the Visualization Gallery for this problem: all 20 types, grouped by "watch / do / build", with the one recommended for you first (see `03`).
- **Hints** — ladder: 1) restate, 2) what to notice, 3) pattern name, 4) key data structure, 5) pseudocode with subgoal labels, 6) first 3 lines. Each reveal is logged and is followed by a one-line "in your words, what does this tell you to do?" box (hints without self-explanation did not improve learning; with it they did). The ladder's starting depth fades with mastery (see `06`).
- **Solution** — brute force → better → best. Each: code chunked under subgoal labels (hoverable), line-by-line why in both voices, complexity in plain words, and the side-by-side race visualization.

**Editor**

- CodeMirror 6, Python mode, autocomplete, bracket matching, auto-indent, multiple cursors. Ligatures **off** by default so `->` is visibly two characters.
- **Inline error cards**: squiggle + plain-language gutter card as you pause typing (syntax) and after run (runtime). The exact failing *sub-expression* is highlighted (not just the line), with a table of local values at that moment and "did you mean…" suggestions; one click opens the full Error autopsy (type 20). Original Python error text one click away. See `13` for the rule-first translator.
- **Hover any expression** during or after a run to see its value at the current step (expression-level trace; type 17).
- **Projection boxes** (visualization type 2) can be toggled on inside the editor: each loop line gets a small table of its variables per iteration, from the last run.
- **Run** (`Ctrl Enter`), **Run tests**, **Trace** (step through; opens the trace in any visualization type).
- **"Why is this line here?"** margin button → explanation in current voice using the problem context.
- **Explain selection** — select anything → explains exactly that.
- Starter code with signature, plus a card explaining the signature ("why `nums: list[int]`? why `-> list[int]`?").
- Templates insert from the Companion with `«placeholders»` and a card per placeholder.
- **Predict-before-run** prompt on first run of each problem: "What do you think the sample will print?" (one line; skip allowed; logged).

**Output / Tests / Trace tray**

- Output with each line linked to the `print` that produced it.
- Tests: sample + hidden; each failure shows expected vs got and a plain-voice reason ("you returned the values; the problem wants the positions").
- Trace: timeline scrubber with current line highlighted; "open in: memory diagram / projection boxes / flow map / data-structure view / 3D".

## C. The Companion (floating helper)

Dock on the right; pop out to a floating palette that follows the cursor line; or minimize to a pill. Shortcut `Ctrl .`.

**Context-aware**: it reads the syntax tree under your cursor (CodeMirror's Lezer tree) and the problem you are on.

1. **Right now** — the token under the cursor, both voices, 1 example. On a `def` line → parameters card. On `->` → return type card. On `.` → "the dot means: ask this thing for something it owns".
2. **Templates** — for, while, if/else, function, two-pointer, sliding window, BFS, DFS, binary search, hash-map counting, stack, heap, backtracking, DP table. Each with a card: *why each part exists* and *what to change*.
3. **Standard things** — the 30 most used built-ins/methods (`len`, `range`, `enumerate`, `sorted`, `.append`, `.get`, `min/max`, `abs`, `zip`, `set()`…), both voices.
4. **Pattern card** — for tagged problems, the pattern in both voices with a 10-second animation.
5. **Hints ladder** — mirrored from the problem pane.
6. **AI tutor** — asks before telling. Knows the problem, your code, your trace, your last 3 errors. Never pastes a full solution unless you type "give me the solution" (logged). Rationed with hearts and filtered for solution code; full policy in `12`.
8. **Detail level** (Hedy-inspired) — Beginner / Normal / Full. At Beginner the Companion hides advanced cards (comprehensions, lambdas, type hints) until the concept is unlocked, so the helper never overwhelms.
7. **Stuck meter** — quiet; one soft suggestion when time since last successful run crosses a threshold.

## D. Runtime (Python in the browser)

- **Pyodide** (CPython → WebAssembly) in a **Web Worker**. No server runs user code (security, cost, Vercel limits).
- Boots once per session (~10 MB, cached by a service worker). Tasteful first-load state; instant afterwards.
- **Interrupts and `input()`**: SharedArrayBuffer + Atomics (needs COOP/COEP headers; documented in `04`), the same approach Futurecoder uses. **Safari fallback** (no SharedArrayBuffer): terminate the worker and reboot for stops; `input()` values are collected up front in a prompt box before the run.
- **Timeout**: 5 s per run; infinite loops killed and explained ("your `while` never became false because…").
- **Tracer**: two granularities. Line level via `sys.settrace` (line, event, frames, bounded heap, stdout; Python Tutor shape). Expression level via AST rewriting (the birdseye technique): every sub-expression's value in evaluation order. Step cap 5,000; object size cap. Feeds the trace-driven visualization types.
- **Error translator**: rule-first. `executing` + `stack_data` + `pure_eval` + `friendly-traceback` run inside the worker; our rule table covers the ~40 most common beginner errors in both voices with the exact failing expression and likely fix. AI fallback only when no rule matches (see `13`).
- **Test runner** in the worker; deep equality; unordered-answer handling where the problem allows.

## E. Problem sets

- **NeetCode 150** in category order: Arrays & Hashing → Two Pointers → Sliding Window → Stack → Binary Search → Linked List → Trees → Tries → Heap → Backtracking → Graphs → Advanced Graphs → 1-D DP → 2-D DP → Greedy → Intervals → Math & Geometry → Bit Manipulation.
- **LeetCode Top 100 Liked** as a second lens on the same bank (heavy overlap). **Blind 75** as a filter.
- Filters: by pattern, by mastery state, by "due for review", by "visualization types I haven't tried".
- The pattern map is a **DAG with prerequisites** (Arrays & Hashing → Two Pointers → Sliding Window; Trees → Tries/Heap; Graphs → Advanced Graphs; 1-D DP → 2-D DP), so the skill map can explain why a problem is "not yet".

## F. DSA track

Each structure/algorithm page: story (both voices) → the visualization set (3D where spatial) → code chunked with subgoal labels → "be the computer" exercise → "build it yourself" exercise → problems that use it.

```
Arrays (blocks on a rail)              Strings (beads on a string)
Hash maps (labelled lockers)           Sets
Stacks (plates)                        Queues (a line at a counter)
Linked lists (train cars with hooks)   Two pointers / sliding window (two people on the rail)
Binary search (cutting a phonebook in half)
Recursion (3D: plate-stack tower that grows upward)
Trees / BST / traversals (3D: hanging mobile; a bug walking it)
Heaps (a pyramid that fixes itself)    Tries (a word tree)
Graphs (3D: cities & roads; BFS = ripple, DFS = maze walker)
Dijkstra, topological sort, union-find
Dynamic programming (3D: a grid of answers filling up; a staircase of sub-answers)
Greedy, intervals, bit manipulation (light switches)
Big-O (3D: how tall the time-tower gets as n grows)
```

## G. Progress

- **Skill map** — a graph, not a list. Node fill = mastery state; edges = prerequisites; you can see *why* something is still grey.
- **Review queue** — "due today": explain-backs, re-solves, trace exercises, scheduled by FSRS and **interleaved** across patterns (better retention than blocked practice), with a one-line reason shown because learners otherwise prefer blocking.
- **Suspected misconceptions** — small marks on skill-map nodes set by diagnostic items, cleared by later correct answers (see `13`).
- **Understanding ledger** — your explain-back texts over time; watch your own understanding improve.
- **Honest stats** — hint-free solve rate, retention rate on re-solves, time-to-"got it" per visualization type, *which types work for you* (this is the fun one), copy-vs-write ratio (see `06`).
- **Streak** — gentle; a missed day pauses, doesn't reset.

## H. AI elements (Claude via the Vercel AI SDK)

| Feature | What it does | Guardrail |
|---|---|---|
| Two-voice generator | Drafts `kid/plain/breaks/why/without/mistakes` for any concept/line/symbol | Zod-validated; cached per (thing, voice); you approve before it's saved as content |
| Error translator fallback | Explains errors not in the rule table | Must cite line + fix |
| "Why this line?" | One line, in context | Never rewrites the whole solution |
| Socratic tutor | Asks before telling | No full solution unless explicitly asked; logged |
| Explain-back grader | 7-point EiPE rubric (see `13`) after Socratic prompts | Returns score 0–6, the missing idea, one model sentence |
| New instrumentation + analogy (last rung) | Only after all 20 built-in types are exhausted for this concept | AI writes a `viz.*`-instrumented program / storyboard JSON; renderers draw it; validated, previewed, saved |
| Hearts + response filter | 5 tutor turns per attempt; every reply checked for solution code | See `12` |
| Connect-the-dots | "How does this relate to what I did yesterday?" | Uses your real history |
| Post-solve review | Readability, idioms, missed edge cases | Suggestions, not rewrites |
| Daily budget | Hard token cap/day; remaining shown | No surprise bills |

## I. Things you missed that are now in scope

- **Predict-the-output** before every run (strongest cheap learning signal).
- **Adaptive Parsons problems** (type 19): shuffled lines with distractors; on struggle a distractor disappears or blocks merge; the next one gets easier or harder. **Faded Parsons** (some lines blank) as the bridge to writing.
- **Bring your own problem**: paste any statement and/or code; all trace-driven types work immediately; the AI drafts plain/kid statements and a shape map marked "draft"; promotable to the bank in Author mode. (`16` §8)
- **Debrief after solving** (Codewars-style, only after a pass): your solution vs brute / better / best with a diff view, complexity in plain words, a 3-line idiomatic review, Socratic explain-back, and the scheduled re-solve date. (`16` §8)
- **Planner**: hours per week (+ optional target date) → a prerequisite-ordered weekly plan with spaced reviews that adapts to your pace. (`16` §8)
- **Onboarding diagnostic**: 8–12 pseudo-code items (definitional, tracing, completion) that seed the skill map; re-taken every 8 weeks. (`16` §8, `18`)
- **Beginner lint** (pyflakes in the worker): undefined names, unused variables, shadowed built-ins, in both voices, never while typing a line. (`16` §4)
- **Zen mode** and persistent layouts; fixed action-bar positions; state in the URL. (`16`)
- **Narration audio** on every step and in Film type, pre-rendered at build time with an open-weights voice; captions always. (`17`)
- **Public "try it" editor** on the landing page with no account (the most-praised trait of Futurecoder and Python Tutor); login only for progress.
- **Reverse mode**: given a visualization, write the code.
- **"What if I change this?"** sandbox: edit the sample input and watch any visualization re-run live.
- **Bug hunt**: a nearly-correct solution with one planted bug; find it with the tracer.
- **Interview mode**: timer, no Companion, then full debrief with everything back on.
- **Notes & "my own words"** on every page, searchable.
- **Keyboard-first** everything; narration text makes every visualization screen-reader readable.
- **Offline-tolerant** (PWA): lessons, runtime and built-in visualizations work offline; only AI needs network.
- **Author mode** (you only): edit any explanation in place, in both voices; instrument a solution; preview all 20 types; publish.
