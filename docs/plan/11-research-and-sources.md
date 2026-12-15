# 11 — Research and sources (what was studied, and the rule each one produced)

Searched 2026-11-15 (two passes). Where the full text was not read, the note says so. Reddit blocks automated access, so community signals come from Hacker News threads and developer blogs.

## Program & algorithm visualization research

| Source | Finding | Design rule in this plan |
|---|---|---|
| Hundhausen, Douglas, Stasko (2002), *A Meta-Study of Algorithm Visualization Effectiveness*, JVLC 13(3). [PDF](https://faculty.cc.gatech.edu/~stasko/papers/jvlc02.pdf) | 24 experiments; AV helps only when learners actively engage. | ≥ half of the 20 types are Respond/Change/Construct; ladder alternates watch/do. |
| Naps et al. (2002), engagement taxonomy. [ACM](https://dl.acm.org/doi/pdf/10.1145/774833.774846) | Viewing → Responding → Changing → Constructing → Presenting. | Every type tagged with its level. |
| Hundhausen & Douglas (2004), *Effective features of AVs*. [ACM](https://dl.acm.org/doi/10.1145/971300.971432) | Pseudocode, guiding questions, stepping back alone: no significant effect. | Rely on doing, not features. |
| Sorva, Karavirta, Malmi (2013), TOCE review of program visualization systems. [Aalto](https://research.aalto.fi/en/publications/a-review-of-generic-program-visualization-systems-for-introductor/) | Most tools short-lived prototypes; open questions: engagement, authenticity, load. | Visualizations live inside the real workspace. |
| Sorva (2013), *Notional machines*. [ACM](https://dl.acm.org/doi/10.1145/2483710.2483713) | Learners need an explicit model of the machine. | Concept 0; memory diagram default for variables/scope. |
| Guo (2013), *Online Python Tutor*, SIGCSE; Test-of-Time 2026. [UCSD](https://pg.ucsd.edu/publications/Online-Python-Tutor-web-based-program-visualization_SIGCSE-2013.pdf) | Step through frames + heap. | Type 1; trace format. |
| Sibia et al. (2026), *Code as Anchor, Memory and Metaphor as Support*, arXiv:2606.19570. [arXiv](https://arxiv.org/abs/2606.19570) | Gaze: code 47%, memory 34%, metaphor 9%. | Rule 3: every type synced to the code line. |
| Lerner (2020), *Projection Boxes*, CHI. [PDF](https://cseweb.ucsd.edu/~lerner/papers/projection-boxes-chi2020.pdf) | Per-line value tables. | Type 2. |
| Kang & Guo (2017), *Omnicode*, UIST. [PDF](https://pg.ucsd.edu/publications/Omnicode-always-on-runtime-value-visualizations_UIST-2017.pdf) | Always-on value history plots help mental models. | Type 15. |
| Hayatpur, Xia, Wigdor (2023), *CrossCode*, CHI. [arXiv](https://arxiv.org/abs/2304.03445) | Multi-level views gave better orientation than Python Tutor. | Type 18. |
| Nelson, Xie, Ko (2017), *Comprehension First (PLTutor)*, ICER. [PDF](https://faculty.washington.edu/ajko/papers/Nelson2017PLTutor.pdf) | Tracing before writing: ~60% higher gains (small study). | Trace/predict/simulate before Make; state *Traced*. |
| Leeds working group / Lister et al. (2004). [PDF](https://www.cs.auckland.ac.nz/~j-hamer/ITiCSE04-wg.pdf) | Most novices can't trace; trace → explain → write (correlational). | Type 12; explain-back everywhere. |
| UUhistle / Jeliot (visual program simulation). [PDF](https://www.dcs.warwick.ac.uk/~msj/publications/fulltext/moreno_joy_entcs_2007.pdf) | Student acts as the computer. | Type 10. |
| Karavirta & Shaffer, *JSAV* / OpenDSA proficiency exercises (MIT). [PDF](https://people.cs.vt.edu/~shaffer/Papers/p159-karavirta.pdf) | TRAKLA2-style "perform the algorithm" exercises. | Type 10 design. |
| Thonny (Annamaa). [PDF](https://core.ac.uk/download/237084592.pdf) | Sub-expression stepping; heap mode. | Type 17. |
| birdseye (Hall). [GitHub](https://github.com/alexmojaki/birdseye) | AST rewrite records every expression value. | Expression-level tracer. |
| ALGOGEN (2026), arXiv:2605.12159. [arXiv](https://arxiv.org/abs/2605.12159) | LLM writes a tracker → deterministic renderer: 99.8% vs 82.5% for end-to-end generated AVs (200 LeetCode tasks). | Trace-first engine; AI last rung writes instrumentation, not pictures. |
| *See Before You Code* (2026), arXiv:2605.15585; ManiBench (2026). [arXiv](https://arxiv.org/html/2605.15585v1) | LLM-generated animations routinely overlap/overflow; low pedagogical richness. | Same. |
| Noviello et al. (2026), *AI-Generated Traces for Novice Programmers*, ITiCSE (961 + 151 students). [arXiv](https://arxiv.org/abs/2606.03288) | Short-term, context-dependent benefit; attention scaffold for low-engagement learners. | Film type is supplemental; measured. |
| Wu, Zheng, Lau (2025), *Pandas Tutor* study, SIGCSE. [PDF](https://lau.ucsd.edu/pubs/2025_sigcse_pandas_tutor_SIGCSE.pdf) | Transformation diagrams raised novice confidence. | Type 16. |
| Bret Victor (2012), *Learnable Programming*. [worrydream](https://worrydream.com/LearnableProgramming) | Make state visible; change inputs and see. | Type 13. |
| Nicky Case, explorable explanations patterns. [blog](https://blog.ncase.me/explorable-explanations) | End with a sandbox; fail then step back. | Modify step; sandboxes. |

## Learning science

| Source | Finding | Rule |
|---|---|---|
| Mayer, *Multimedia Learning* (2020) principles. [summary](https://aace.org/review/designing-online-learning-spaces-3-a-picture-is-worth-a-thousand-words-a-summary-of-mayers-12-principles-of-multimedia-learning/) | Coherence, signaling, segmenting, modality, contiguity. | Shared palette; one idea per step; captions; no decoration. |
| Hermans et al. (2018), *Thinking out of the box* (496 novices). [PDF](https://www.felienne.com/wp-content/uploads/2018/08/box-label-vars.pdf) | Box metaphor helps simple cases, hurts reassignment. | Variables as name tags; every kid story has a "breaks" note. |
| Margulieux, Catrambone, Guzdial, subgoal labels. [PDF](https://www.raspberrypi.org/app/uploads/2020/07/Using-subgoal-labels-to-reduce-cognitive-load-in-introductory-programming.pdf) | Labeled worked examples improve transfer. | Type 14; labelled solutions and hints. |
| Sentance, Waite, Kallia (2019), PRIMM (493 students). [Glasgow](https://eprints.gla.ac.uk/229013) | PRIMM group outperformed control. | Page order Predict → Run → Investigate → Modify → Make. |
| Ericson et al. (2022), Parsons systematic review; Ericson, Foley, Rick (2018) adaptive Parsons; Runestone data. [PDF](https://acris.aalto.fi/ws/portalfiles/portal/131069230/Parsons_Problems_and_Beyond_-_Systematic_Literature_Review_and_Empirical_Study_Designs_.pdf) | Easier/faster, same gains; adaptive ≈ 2× solve rate; intra (remove distractor / merge) and inter adaptation. | Type 19. |
| Salden, Aleven, Schwonke, Renkl (2010), adaptive fading; expertise reversal (Kalyuga). [HW](https://researchportal.hw.ac.uk/en/publications/the-expertise-reversal-effect-and-worked-examples-in-tutored-prob/) | Adaptive fading beat fixed fading; worked examples hurt experts. | Scaffolds fade with BKT mastery. |
| Chen, Azad, Haldar, West, Zilles (2020), *A Validated Scoring Rubric for EiPE*, SIGCSE (10,024 responses); Fowler et al. (2021) *How should we EiPE?*. [PDF](https://zilles.web.engr.illinois.edu/papers/EiPE_rubric_sigcse_2020.pdf) | 7-point abstraction×correctness×ambiguity scale, α = 0.775. | Grader rubric in `13`. |
| Free vs Socratic self-explanation study. [NSF](https://par.nsf.gov/servlets/purl/10290868) | Socratic 59% vs free 30% gains. | Guided explain-back prompts. |
| Marwan, Williams, Price (2019), hints + self-explanation. [ResearchGate](https://www.researchgate.net/publication/334780669_An_Evaluation_of_the_Impact_of_Automated_Programming_Hints_on_Performance_and_Learning) | Hints helped only with self-explanation prompts. | Self-explanation box after every hint. |
| *The instructor reads what you write* (Pitt). [PDF](https://sites.pitt.edu/~yua17/publications/pdf/the-instructor-reads-what-you-write-encouraging-introductory-programming-students-to-engage-in-self-explanation-online.pdf) | Believing someone reads it raised gains. | Ledger framing: "you'll re-read this in 3 days". |
| Interleaved vs blocked practice (multiple domains). [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8476370/) | Interleaving: better retention; learners prefer blocking; refutation + prompts fix that. | Interleaved review queue with a stated reason. |
| Gamification meta-analyses in programming education. [Springer](https://link.springer.com/article/10.1186/s41239-021-00314-6) | Levels help; badges no effect; long-term intrinsic motivation can turn negative for novices. | Levels/mastery yes, badges no, gentle streaks. |
| Becker (2016) enhanced error messages; Denny et al. (inconclusive); *Not the Silver Bullet* (2024). [arXiv](https://arxiv.org/pdf/2409.18661) | Mixed; LLM messages beat compiler messages in 1 of 6 tasks. | Rule-first translator; AI fallback measured. |
| Busjahn et al., reading order eye-tracking; ICPC 2020 replication. [PDF](https://www.se.cs.uni-saarland.de/publications/docs/PSA20.pdf) | Novices read more identifiers/keywords; linearity matters more than expertise. | Expression zoom shows real evaluation order. |
| 3D learning evidence (anatomy/VR, 2021–2026). [Springer 2026](https://link.springer.com/article/10.1007/s40670-026-02655-1) | Lower load for spatial content, no score gain by itself. | 3D only for spatial things. |
| W3C COGA; WCAG 2.2 (3.3.8 Accessible Authentication). [gov.uk guide](https://deliver-good-services.education.gov.uk/guides/cognitive-accessibility-guidelines) | Predictable structure, memory support, error recovery, plain language. | Cognitive accessibility section in `05`. |

## UX for coders

| Source | Finding | Rule |
|---|---|---|
| Parnin & Rugaber, *Programmer, Interrupted* (ICPC 2012; ~10,000 sessions, 86 programmers). [PDF](https://plg.uwaterloo.ca/~migod/846/current/papers/parnin-icpc12.pdf) | 10–15 min to resume editing after an interruption; worst moment is mid-edit. | Never interrupt an edit; nudges only at natural pauses. |
| LeetCode UI feedback threads 2024–2026. [example](https://leetcode.com/discuss/post/5249050/Am-I-the-only-one-who-doesn't-like-new-UI/) | Buttons moving between breakpoints, filters/sort resetting, slow sorting, solutions hard to explore. | Fixed action bar; persistent layout/filters; state in URL. |
| Developer-tool UX guidance (Evil Martians 2026; command-palette pattern guides). [article](https://evilmartians.com/chronicles/six-things-developer-tools-must-have-to-earn-trust-and-adoption) | Sustained latency matters more than first load; ~100 ms keystroke-to-result; palettes must include actions and focus the input. | Latency budgets; palette spec. |
| Hannebauer et al. (2018) vs Sarkar (2015) on syntax highlighting for novices. [ACM](https://dl.acm.org/doi/10.1007/s10664-017-9579-0) | Mixed: no effect vs faster for novices; "meaningful highlighting" proposed. | Restrained default scheme + role-based highlighting from the Companion. |
| Codewars docs on viewing solutions after solving. [docs](https://docs.codewars.com/concepts/kata/solutions/) | The post-solve solutions page is "one of the best ways to learn"; giving up forfeits progress. | Debrief after passing; solution views logged. |
| Exercism syllabus docs (concept vs practice exercises; learning mode). [docs](https://exercism.org/docs/building/tracks/syllabus) | Focused concept exercises unlock practice; analyzers give idiom feedback. | Concept/practice split; unlock by prerequisite. |
| SCS1 (Parker, Guzdial & Engleman 2016) and BDSI (Porter et al. 2019) validated instruments. [BDSI PDF](https://www.cs.oberlin.edu/~ctaylor/A_Validated_Concept_Inventory_for_Basic_Data_Structures.pdf) | Language-independent CS1 items in three types; validated CS2 inventory. | In-house diagnostic in those question types (instruments themselves not reproduced). |
| Kokoro-82M / kokoro-js (Apache 2.0). [npm](https://www.npmjs.com/package/kokoro-js) | Open-weights TTS runs in Node or browser (WASM/WebGPU); ~300 MB model. | Build-time narration audio; no runtime cost. |
| ScreenVLM / UI parsing work (2026). [arXiv](https://arxiv.org/pdf/2602.14276) | No study shows a VLM judge beats geometry checks for overlap/clipping. | Deterministic bounding-box check first; vision review second, authoring only. |

## Learner modelling and AI tutoring

| Source | Finding | Rule |
|---|---|---|
| Khajah, Lindsey, Mozer (2016); Scruggs, Baker, McLaren (2020). [PDF](https://home.cs.colorado.edu/~mozer/Research/Selected%20Publications/reprints/KhajahLindseyMozer2016.pdf) | BKT ≈ DKT; BKT interpretable. | BKT first. |
| Code-DKT; srcML-DKT (EDM 2025); KC-Finder; Rivers et al. AST-as-KC. [EDM](https://educationaldatamining.org/EDM2025/proceedings/2025.EDM.short-papers.83/index.html) | Code-aware deep models need lots of data. | Deep models only at v3. |
| Ross, Srivastava, Blanchard, Andreas (2025), *3.8 Million Program Traces*, ICLR 2026. [arXiv](https://arxiv.org/abs/2510.05056) | Real traces model student behavior better than final programs. | Keep every trace; v3 candidate. |
| Price et al. (2020), *ProgSnap2*, ITiCSE; spec v8. [PDF](https://cssplice.org/progsnap2/ProgSnap2-v8-18Dec2020.pdf) | Standard event/code-state format; `X-` custom types. | Events table is ProgSnap2-compatible; export. |
| Baker et al. (2008), gaming-the-system detector. [PDF](https://learninganalytics.upenn.edu/ryanbaker/BCKR2005Final.pdf) | Help abuse and rapid guessing correlate with less learning. | Gaming detector → switch to Respond-level type. |
| Leinonen (2019), keystroke data. [PDF](https://juholeinonen.com/assets/pdf/leinonen2019keystroke.pdf) | Pasted blocks obvious in replay. | Copy detector; keystroke replay. |
| Kofune et al. (2026), struggle prediction. [arXiv](https://arxiv.org/pdf/2608.25769) | Keystroke features add signal beyond logs. | Struggle predictor v2. |
| FSRS (ts-fsrs, FSRS-7); Duolingo HLR. [npm](https://www.npmjs.com/package/ts-fsrs) | Per-user fitted stability/difficulty model. | ts-fsrs for reviews. |
| CS50 duck papers (Liu et al., SIGCSE 2025; *Teaching CS50 with AI*). [PDF](https://cs.harvard.edu/malan/publications/fp0627-liu.pdf) | Code leaked up to 25% despite prompts; added response filter + hearts. | Enforced policy in `12`. |
| *Debugging with an AI Tutor* (ACM 2024). [ACM](https://dl.acm.org/doi/fullHtml/10.1145/3632620.3671092) | Heavier chatbot use ↔ more likely to fail a bug (correlational). | Hearts; "tutor off" suggestion when retention drops. |
| Chiodini et al. (2021), progmiscon.org. [site](https://progmiscon.org/misconceptions/Python/) | 30 Python misconceptions; JSON API; no licence stated. | Diagnostics + refuting types in `13`; attribute, don't copy. |

## Tools and repos studied

| Tool | Took from it |
|---|---|
| Python Tutor | trace format; frames/heap layout |
| Futurecoder (alexmojaki, MIT) [repo](https://github.com/alexmojaki/futurecoder) | Pyodide-in-worker + Comlink + shared-buffer `input()`; step model (Verbatim/Exercise/Message); predict choices; Parsons solutions; error stack (`executing`, `stack_data`, `pure_eval`, `friendly-traceback`, DidYouMean); transcript tests |
| friendly-traceback (Roberge) [repo](https://github.com/friendly-traceback/friendly-traceback) | Beginner error explanations; used by Thonny |
| Runestone Academy | adaptive Parsons; CodeLens usage data |
| OpenDSA / JSAV (MIT) | proficiency exercises |
| algorithm-visualizer.org [repo](https://github.com/algorithm-visualizer/algorithm-visualizer) | tracer-API → commands → renderers |
| VisuAlgo; hello-algo (~128k★, CC BY-NC-SA) | 2D animation conventions; illustration pacing (no copying) |
| NeetCode / AlgoMonster / Hello Interview | list order; template cards; nobody does multi-form switching or two voices |
| Thonny, Jeliot, UUhistle, CrossCode, Projection Boxes, Omnicode | expression stepping; simulation; multi-level; value tables/plots |
| Brilliant, Mathigon | one idea per screen; knowledge graph spots missing prerequisites |
| Hedy (Hermans) | gradual detail levels → Companion "detail level" |
| @xyflow/react 12 (MIT), elkjs, d3 | flow and multi-level diagrams |
| Remotion (source-available, free for individuals) / Motion Canvas (MIT) / Revideo | film type; fallback |
| ts-fsrs (open-spaced-repetition) | scheduling |

## Engineering facts verified

| Fact | Source |
|---|---|
| Pyodide interrupts need a Web Worker + SharedArrayBuffer (COOP/COEP); Safari lacks SAB in this setup | [Pyodide docs](https://pyodide.org/en/stable/usage/keyboard-interrupts.html); Futurecoder docs |
| CodeMirror 6 supports touch; Monaco's README says mobile unsupported | [comparison](https://www.pkgpulse.com/guides/monaco-editor-vs-codemirror-6-vs-sandpack-in-browser-2026) |
| React Three Fiber v9 pairs with React 19; v10 is alpha | [R3F docs](https://r3f.docs.pmnd.rs/getting-started/installation) |
| Remotion `<Player>` in-browser; `@remotion/web-renderer` via WebCodecs (stable from 4.0.491); licence needed only for companies > 3 | [Remotion](https://www.remotion.dev/docs/web-renderer/) |
| Vercel fluid compute: 300 s on Hobby, 800 s on Pro | [Vercel](https://vercel.com/docs/functions/limitations) |
| LeetCode ToS: content is theirs; scraping forbidden | [LeetCode terms](https://leetcode.com/terms) |
| `@xyflow/react` 12.x stable, MIT | [reactflow.dev](https://reactflow.dev/) |
| `ts-fsrs` current major supports FSRS-7 | [docs](https://open-spaced-repetition.github.io/ts-fsrs/) |
