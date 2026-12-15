# CodeAtelier — Architectural Design & Motion System (`DESIGN.md`)

> Synthesized from `VoltAgent/awesome-design-md` (`linear.app`, `vercel`, `stripe`), `impeccable` (`craft-floor`, `mode-persuade`, `mode-operate`), `emilkowalski/skills`, `ibelick/skills`, `design-taste-frontend`, `MengTo/Skills` (`3d-*`), and our primary visual benchmarks (`designed-to-scale` daylight paper-CAD + `protocol-explorer-alpha` nocturnal trace HUD).

---

## 1. Visual Polarity & Route-Scoped Modes

| Surface | Route | Governance Mode | Ground Polarity (User-Toggleable) |
| :--- | :--- | :--- | :--- |
| **Architectural Landing** | `/` | `Persuade + Experience` | Daylight Editorial CAD (`#faf9f5` canvas, `#151411` crisp charcoal ink) with optional Nocturnal Slate (`#0f1218`) toggle matching top-bar theme switch |
| **14-Pattern Problem Hub** | `/problems` | `Operate` | Crisp surface hierarchy (`#faf9f5` canvas, `#ffffff` crisp 1px hairline cards `#ddd8ce`, zero nested cards, fast keyboard filterable list/table + pattern grouping) |
| **Algorithm Workbench** | `/solve/[slug]`, `/solve/byop` | `Operate` | Distraction-free split-pane studio with toggleable **Workspace Windows** (`Problem`, `Code`, `Stage`), draggable splitters, single-click **Maximize**, **Error-Lock** during syntax triage, and hard 3-control Stage Bar `[ 2D Flow \| 3D Spatial \| Lens ▾ ]` |
| **Visual Graphics Studio** | `/studio` | `Experience` | Deep Instrument Dark (`#0f1218` canvas, `#161a24` panel, `#262c3b` hairline, high-contrast cyan `#06b6d4` / amber `#f59e0b` readouts) for opt-in standalone 2D/GLSL/3D/WebGPU physics labs |

---

## 2. Typography (Self-Hosted — Zero Fallback)

From `craft-floor.md` + `design-taste-frontend`: ban generic decorative/serif templates on technical UI; keep measure between `60ch–72ch` and numeric readouts `tabular-nums`.

- **Display / UI Sans:** `'Plus Jakarta Sans'`, `'Atkinson Hyperlegible Next'`, `system-ui`, `sans-serif` (clean geometric legibility, loaded via `next/font` / `@fontsource`, `-0.03em` tracking on `>= 32px` display titles, `600` weight max on display).
- **Editorial Accent (Story Mode Only):** `'Newsreader'` or clean `'Atkinson Hyperlegible'` body serif only inside Story problem narration when needed (avoiding over-stylized serif UI chrome).
- **Code & Algorithmic Telemetry:** `'JetBrains Mono'`, `ui-monospace`, `monospace` with `font-variant-numeric: tabular-nums` exclusively for Python code, memory addresses (`0x...`), time-complexity step counts (`N`, `ops`), and stack frames.

---

## 3. Semantic Color & CVD-Safe State System

All foreground/background pairs MUST satisfy **WCAG AA** (`>= 4.5:1` body text, `>= 3:1` UI/graphics) and remain distinguishable under deuteranopia/protanopia via dual shape + hue coding:

- **Daylight Surface Tokens:**
  - `--bg-canvas`: `#faf9f5` (warm drafting stone — zero harsh pure white glare)
  - `--bg-panel`: `#ffffff`
  - `--bg-inset`: `#f3f1ea`
  - `--border-hairline`: `#dedad0`
  - `--border-strong`: `#bab4a6`
  - `--ink-primary`: `#151411`
  - `--ink-secondary`: `#47443c`
  - `--ink-muted`: `#6e695f`
- **Nocturnal CAD / Shader Tokens:**
  - `--dark-canvas`: `#0d1017`
  - `--dark-panel`: `#151923`
  - `--dark-inset`: `#1b2130`
  - `--dark-hairline`: `#283044`
  - `--dark-ink`: `#f1f5f9`
  - `--dark-muted`: `#94a3b8`
- **Semantic Role Colors (Shared 2D + 3D + Autopsy Palette):**
  - `--accent-brand`: `#c2410c` (Burnt Terracotta / Primary CTA on Daylight) / `#ea580c`
  - `--role-read` / Key Match: `#0369a1` / `#0ea5e9` (Blueprint Cobalt)
  - `--role-write` / Mutation: `#d97706` / `#f59e0b` (Amber Gold)
  - `--role-match` / Return / Pass: `#15803d` / `#22c55e` (Emerald Signal)
  - `--role-fault` / Collision / Error: `#b91c1c` / `#ef4444` (Signal Crimson)
  - `--role-alloc` / Heap Object: `#0f766e` / `#14b8a6` (Teal Reference)

---

## 4. Non-Negotiable Visual Restraint ("No-Slop" Floor)

From `craft-floor.md`, `mode-operate.md`, and `emilkowalski/skills`:

1. **Banned Patterns:** No left accent vertical stripe inside rounded cards (`border-l-4 rounded-xl`), no zero-offset neon glow halos, no nested cards-inside-cards inside the workbench, no emoji icons (`🔥`, `🎯`) where `lucide-react` strokes belong, no `text-gradient` headings, no `backdrop-blur` glassmorphism stacked inside code/trace panels, and no uppercase kickers (`THE WORKBENCH`) above every section title.
2. **Real Product Proof Above the Fold:** `/` Hero immediately renders a live, zero-pyodide interactive `Two-Sum Hash Lookup` scrubber (synced code highlight + isometric 3D spatial memory diorama at `<100ms` TTI) plus two sharp actions (`Solve Target Pair ->`, `Explore 14 Patterns`).
3. **3D & Lighting Discipline (`MengTo/3d-*` + `isometric-explainer`):**
   - Zero bare neon `MeshBasicMaterial` boxes or flat black voids.
   - Use dark/daylight architectural PMREM studio environments (`RoomEnvironment` or procedural softbox cards), chamfered `RoundedBoxGeometry` / extruded CAD plates, instanced particle/cell pools (`InstancedMesh`), crisp orthographic/perspective framing, `Math.min(window.devicePixelRatio, 2)` HiDPI backing, and **zero** per-frame `React.useState` (all HUD pin tags project through direct DOM refs).
   - Never hold >1 live `WebGLRenderingContext` (`WebGLContextPool` singleton + `webglcontextlost`/`webglcontextrestored` banner + seamless Canvas2D/SVG fallback).
4. **Motion Timing (`emilkowalski` + `ibelick`):**
   - Keyboard actions, code edits, step `<` / `>`, and tab switches: `0ms` to `120ms` crisp ease-out (`cubic-bezier(0.22, 1, 0.36, 1)`) — NEVER sluggish `300ms+` springs blocking rapid debugging.
   - Structural FLIP/ViewTransitions (`list -> grid`, route push `/` <-> `/problems` <-> `/solve/[slug]`): `220ms–260ms`, GPU compositor properties only (`transform`, `opacity`, `clip-path`).
   - `prefers-reduced-motion`: preserve subtle opacity cues (`120ms`), halt continuous ambient orbits, keep manual step scrubbing instantaneous.
