# 14 — Competitive landscape (what exists, what we take, what the gap is)

| Product / project | What it does well | What we take | What it lacks (our gap) |
|---|---|---|---|
| **Python Tutor** (pythontutor.com; SIGCSE 2013, Test-of-Time 2026) | Step through frames + heap; embeddable; 14 years of use | Memory diagram conventions; trace format | One view only; no voices; no "doing" modes; imperative-only |
| **Futurecoder** (MIT; Pyodide in a worker) | Zero-setup, no account; 3 debuggers (Python Tutor, snoop, birdseye); AST-matched steps; predict-the-output choices; Parsons solutions; friendly tracebacks; random test inputs | Step authoring model (Verbatim/Exercise/Message steps), predict choices, the error stack, worker+service-worker design | No visual catalog or switching; no kid voice; no DSA/interview problems; Safari/mobile weak |
| **Runestone Academy** (research platform, 8,000+ users studied) | CodeLens, **adaptive** Parsons (≈ 2× solve rate), active code, data for research | Adaptive Parsons rules; ProgSnap2-style logging | Textbook-shaped; dated UI; no multi-form switching |
| **OpenDSA / JSAV** (MIT) | Proficiency exercises (student performs the algorithm), slideshows | Be-the-computer design; TRAKLA2 lineage | Visual style; no beginner track; no voices |
| **VisuAlgo** | Academically precise 2D animations, own inputs | 2D DS animation conventions | No code anchoring to *your* code; no interview-pattern coaching |
| **hello-algo** (≈128k★, CC BY-NC-SA text) | Animated illustrations per structure, runnable code in 12 languages | Illustration pacing ideas (not assets) | Static; one explanation each |
| **algorithm-visualizer.org** | Instrument-the-code → commands → renderers | Tracer-API architecture | Few renderers; no pedagogy |
| **NeetCode** | 150-problem roadmap; videos; pattern order | The list order as a DAG | Video-only; no voices; no visual switching |
| **AlgoMonster** | Pattern-first text + templates | Template cards idea | Illustrations only; no runtime visuals |
| **Thonny / Jeliot / UUhistle** | Expression stepping; heap mode; visual program simulation | Expression zoom; Be the computer | Desktop; not a course |
| **CrossCode** (CHI 2023) | Multi-level abstraction view with a sense of place | Type 18 | Research prototype, JavaScript only |
| **Projection Boxes / Omnicode** | Live per-line value tables; value history plots | Types 2 and 15 | Research prototypes |
| **CS50 duck** | Guardrailed AI tutor at scale; response filter; hearts | AI tutor policy | Course-specific |
| **Brilliant / Mathigon** | Interactive-first lessons; knowledge graph spots missing prerequisites | Missing-prerequisite detector; one idea per screen | Not code-anchored; no runtime |
| **Hedy** | Gradual syntax levels for children | Idea: Companion "detail level" that hides advanced syntax cards early | Not Python proper |
| **Pandas Tutor** (SIGCSE 2025) | Transformation diagrams raised novice confidence | Type 16 shape map | Data frames only |
| **Exercism** | Concept exercises (tightly focused, auto-analyzed) vs practice exercises (open, mentored); learning mode unlocks by concept; representers normalize solutions | Concept-vs-practice split; unlock by prerequisite; analyzer feedback on idioms | No visualization; no runtime trace; mentoring needs humans |
| **Codewars** | Solutions page right after you solve ("aha" moment); giving up to see solutions forfeits progress | The post-solve Debrief with diff; solution views logged, not blocked | Terse community solutions can demoralize beginners; no explanations |
| **Boot.dev** | Hands-on, opinionated path; gamified levels that users say still teach deeply | Levels/mastery, not badges | Backend-only; subscription; little visualization |
| **LeetCode** (incl. its 2024–2026 UI complaints) | The problem bank everyone benchmarks against | The list orderings as references only | Buttons move between breakpoints, filters/sort reset on navigation, solutions tab hard to explore, slow sorting, no explanations for beginners; statements copyrighted |

## The gap, in one paragraph

Nobody combines (a) a beginner course and an interview problem bank in one code-anchored workspace, (b) two voices on every explanation, (c) twenty switchable, mostly interactive visualization forms generated from one trace, (d) misconception-driven diagnostics, (e) a learner model that is honest about copying and hint dependence, (f) an AI tutor that is policy-enforced rather than prompt-only, and (g) a coder-grade UI that never moves, never interrupts an edit, and answers in under 100 ms. Each piece exists somewhere; the combination does not.

## Community signals (Hacker News threads on Futurecoder, Python Tutor, beginner platforms)

- Zero setup and no account before you can run code are the most-praised traits. The app keeps the landing page's "try it" editor public (no login) and requires login only for progress.
- "Visualizing flow is hard to teach with words" is the recurring reason people recommend Python Tutor.
- Complaints: Safari (no SharedArrayBuffer for `input()`), mobile unusable, solutions too easy to reveal. We ship a Safari fallback (worker restart instead of interrupts; `input()` pre-supplied via a prompt box), CodeMirror 6 for touch, and solution views that are logged rather than blocked.
