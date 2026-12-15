# 17 — Build tooling, Claude Code skills, and the evaluated tool list

This evaluates the tools and repos you pasted (and a few more) against *this* architecture: a deterministic, trace-first visualization engine with no AI-generated pixels at runtime and no server-side code execution.

## Adopt

| Item | Role | Why it fits |
|---|---|---|
| **CloudAI-X/threejs-skills** (Claude Code skill pack) | Build-time only: guides Claude Code when writing the R3F renderers | Prevents version drift (old `THREE.Clock`/`RGBELoader` patterns); matches R3F 9 / drei 10; has "common mistakes" checklists. Does not ship to users. |
| **anthropics/skills → frontend-design** | Build-time: forces an aesthetic direction before CSS | Aligns with `05`; reduces generic output. |
| **remotion-dev/skills** | Build-time: Remotion `<Player>` compositions for Film type | Correct current APIs. |
| **NTCoding/claude-skillz data-visualization routing table** | Design rule, copied into `03`: d3-force for networks, ELK/dagre for DAGs, SVG < 1,000 elements, Canvas 1,000–10,000, WebGL > 10,000 | Decides renderer tech per visualization size deterministically. |
| **3dviz-pro-max's capture loop idea** (Playwright screenshot → inspect) | Our content QA: every type for every problem is screenshotted; a **deterministic overlap check** (DOM/SVG bounding boxes, text clipping) runs first; a vision-model review runs second only on changed assets | Catches overlapping labels and off-screen geometry before you see them. |
| **Kokoro-82M via kokoro-js** (Apache 2.0, in-browser or Node) | Narration audio for Film type and optional voice on any step, **pre-rendered at build time** in Node into small audio files per narration line | Zero runtime cost, no API, works offline; the ~300 MB model never ships to the browser. Browser-side synthesis stays optional for "bring your own problem" drafts. |
| **xyflow/xyflow** | Runtime: types 3 (flow map) and 18 (multi-level) | MIT; accurate JSON-driven node/edge rendering. |
| **Python Tutor trace schema**, **algorithm-visualizer tracer idea** | Already core | See `03`. |
| **Futurecoder stack** (`executing`, `stack_data`, `pure_eval`, `friendly-traceback`, DidYouMean) | Runtime, in the Pyodide worker | See `13`. |
| **pyflakes** in Pyodide | Runtime beginner lint | Pure Python; ruff is Rust and not usable in-browser. |
| **webapp-testing (Playwright) skill**, **security-audit skill** | Build-time | E2E flows, visual snapshots, security checklist runs. |

## Skip (and why)

| Item | Why not |
|---|---|
| Blender MCP, blender-skills, CAD skills | Offline rendering and mesh pipelines; nothing here needs pre-rendered 3D. Our 3D is live, instanced, data-driven. |
| Manim skills, AniMath, Manim + TTS pipelines | Needs a Python render server (minutes per video, Vercel limits, cost) and produces one-off videos. The Film type renders in-browser from the same events in milliseconds and stays in sync with the step you are on. |
| Sandpack / generative-UI frameworks / streamed React components | They exist to run AI-generated UI code safely. We don't generate UI code at runtime; renderers are ours and deterministic. Revisit only for a future JavaScript track's runtime. |
| E2B / microVM sandboxes | Server-side execution; forbidden by `07`. Pyodide in a worker gives real traces with no server. |
| Qwen2.5-VL / VLM self-critique at runtime | Only needed if AI drew the visuals. We use a deterministic geometry check in CI and a vision review during authoring, not at runtime. |
| "Visual explainer" HTML-page skills | Produce standalone pages; useful for *your* planning docs, not for the product. |
| CopilotKit-style generative UI | Same as Sandpack. |

## The one thing from the paste we add to the product

**"Bring your own problem"**: the paste's core idea is "user asks a problem to visualize". Our bank is curated, but a learner must also be able to paste *any* problem or code. Trace-driven types (1, 2, 3, 9, 11, 12, 13, 15, 17, 18, 20) work instantly on any code; the AI drafts plain/kid statements and a shape map, marked as draft; you can promote it to curated content in Author mode. Spec in `16` §8.

## Claude Code setup for building this repo

- Install skills: `frontend-design`, `threejs-skills`, `remotion` skills, `webapp-testing`, `security-audit`, `dataviz` (already available in this environment), plus our own repo skill `.claude/skills/learn-coding-conventions/SKILL.md` that states: the two-voice schema, the semantic color tokens, the renderer contract `(events, stepIndex, voice)`, the "no AI-generated pixels" rule, and `15-engineering-standards.md` as definition of done.
- Pin versions in `package.json` and record them in the repo skill so generated code never targets an older API.
- Every renderer PR includes a Playwright screenshot of the 3 reference problems at steps 0 / mid / end in both themes.

## Model routing (for the AI features we do have)

| Task | Model | Effort |
|---|---|---|
| Tutor turns, error fallback, "why this line" | `claude-sonnet-5-5` | low |
| Explain-back grading (EiPE rubric) | `claude-opus-5-5` | medium |
| Content drafting in Author mode, last-rung instrumentation writer | `claude-opus-5-5` | high |
| Visual QA review of changed screenshots (authoring only) | `claude-sonnet-5-5` (vision) | low |
