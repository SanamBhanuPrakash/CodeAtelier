# Design System — CodeAtelier 2027 Specification

**Authoritative Target Spec:** Supersedes the contradictory defaults between legacy `app/DESIGN.md` (`#faf9f5`), `docs/plan/05-design-system.md` (`#F4EFE6`), and `app/src/app/globals.css` (`#f4efe6` + missing dark-OS secondary overrides) once Wave 2/3 begins.
**Standards Alignment:** WCAG 2.2 AA contrast (`>= 4.5:1` text, `>= 3.0:1` UI borders/graphics) & target size (`>= 24×24px` everywhere, `>= 44×44px` primary/touch targets), self-hosted fonts only (`@fontsource*`), crisp `0–120ms` workbench tactile motion (`emil-design-eng` & `starc007/lib/ease.ts`), and strict CSS-variable light/dark token parity (`course-style` standard).

---

## 1. Dual Polarity Architecture (No Color Drift)

CodeAtelier uses two calibrated visual surfaces with **exact token parity** across both `[data-theme="..."]` attributes AND `@media (prefers-color-scheme: dark)` (`:root:not([data-theme="light"])`):

1. **Daylight Blueprint Porcelain (Default Light Mode — Reading, Problem Solving, Python/DSA Tracing)**
2. **Nocturnal Obsidian (Dark Mode Default, Dark-OS Auto, System Design Simulator, Protocol Labs, `/studio` Shaders)**

*(Critical Fix: Unlike v0.6 `globals.css:5-18,316-324`, canonical `--bg-canvas` / `--bg-panel` / `--ink-secondary` tokens MUST be declared directly without falling back to incompatible legacy `--bg` `#f4efe6` variables.)*

---

## 2. Color Tokens & Verified WCAG 2.2 AA Contrast Table

### A. Surface, Text & Structural Hairline Tokens

| Semantic Token | Light (Blueprint Porcelain) | Dark (Nocturnal Obsidian) | Role & Verified WCAG 2.2 Contrast |
|---|---|---|---|
| `--bg-canvas` | `#F8FAFC` | `#090D16` | Page background & hairline drafting dot-grid (`rgba(15,23,42,0.05)` / `rgba(148,163,184,0.07)`) |
| `--bg-surface` | `#FFFFFF` | `#0F1623` | Editor, problem pane, stage panels (`1px solid var(--border-subtle)`) |
| `--bg-inset` | `#F1F5F9` | `#151E2E` | Subtle table stripes, code blocks, passive headers |
| `--bg-elevated` | `#FFFFFF` | `#1A2538` | Popovers, Command Palette (`⌘K`), Engine Switcher (shadow allowed ONLY here) |
| `--ink-primary` | `#0F172A` | `#F8FAFC` | Headings, code body, problem statements (**`17.4:1`** light on `#FFFFFF`; **`18.1:1`** dark on `#0F1623`) |
| `--ink-secondary` | `#475569` | `#CBD5E1` | Metadata, helper descriptions, axis labels (**`7.5:1`** on `#FFFFFF`, **`6.9:1`** on `#F1F5F9`; **`12.1:1`** dark on `#0F1623`) |
| `--ink-muted` | `#526071` | `#94A3B8` | Line numbers, non-critical timestamps (**`5.86:1`** on inset `#F1F5F9`, **`6.42:1`** on `#FFFFFF` — passes AA everywhere; **`7.06:1`** dark on `#0F1623`) |
| `--border-subtle` | `#E2E8F0` | `#1E293B` | Structural section dividers (`1px`, decorative separation inside panels) |
| `--border-control` | `#64748B` | `#64748B` | Interactive button/input borders (**`4.55:1`** light on `#F8FAFC`, **`3.81:1`** dark on `#0F1623`, **`3.51:1`** on `#151E2E` — verified WCAG 1.4.11 >= `3:1`) |

### B. Accents & Domain Telemetry Semantics

Every accent has a single unambiguous pedagogical meaning (never decorative gradients or glowing neons):

| Token | Light | Dark | Pedagogical & Telemetry Meaning |
|---|---|---|---|
| `--accent-primary` | `#2563EB` | `#38BDF8` | Active pointer Slot A (`L`, `left`, `i`), active focus rings (`2px solid`), blueprint callouts (`#2563EB` w/ white text = `5.17:1`; `#38BDF8` dark label text = `9.6:1`) |
| `--accent-primary-ink` | `#FFFFFF` | `#090D16` | Foreground on solid primary buttons (`Run`, active mode tabs) — guarantees `>= 5.1:1` contrast |
| `--accent-compare` | `#D97706` (UI) / `#B45309` (Light text) | `#FBBF24` | Active comparison, swaps, pointer Slot B (`R` ▲): stroke/icon `#D97706` (`3.19:1 >= 3:1`), light text ink **`#B45309`** (`5.02:1` on `#FFFFFF`, `4.58:1` on `#F1F5F9`), dark **`#FBBF24`** (`10.01:1`) |
| `--accent-success` | `#059669` (UI) / `#047857` (Solid CTA / Light text) | `#34D399` | Passing tests, verified invariants, `200 OK` ✓: solid CTA fill & light text MUST use **`#047857`** (**`5.48:1`** w/ `#FFFFFF`); `#059669` for icons/dark strokes (`#059669` w/ white fails at `3.77:1`) |
| `--accent-danger` | `#DC2626` (UI) / `#B91C1C` (Light text) | `#F87171` | Failing assertions, `429` throttled ✕, Syntax/Runtime Error-Lock autopsy (`#B91C1C` light CTA/text = `6.47:1`, `#DC2626` UI stroke = `4.83:1`) |
| `--accent-memory` | `#0D9488` (UI) / `#0F766E` (Light text) | `#2DD4BF` | Durable heap writes, stack->heap reference wires, persistent storage nodes (`#0F766E` light text = `5.47:1`; `#2DD4BF` dark = `9.73:1`) |
| `--accent-latency` | `#7C3AED` | `#A78BFA` | *Strictly reserved* for recursive frame extrusion & Big-O growth curves (`#7C3AED` light text = `5.70:1`; banned from generic backgrounds/gradients) |

---

## 3. Typography System (Self-Hosted CSP-Safe Only)

Zero external Google Fonts requests (`font-src 'self'`). All fonts load locally via Next.js/CSS `@fontsource-variable/*`:

| Role | Family Stack | Weight & Metrics | Where Used |
|---|---|---|---|
| **UI & Headings** | `'Plus Jakarta Sans Variable', 'Atkinson Hyperlegible Next', system-ui, sans-serif` | `h1` landing `clamp(2.25rem, 4.2vw, 3.5rem)` (`600`), page/hub `h1` `1.75rem–2rem` (`600`), workbench `h1` problem title `1.125rem–1.25rem` (`600`, strictly `>` every inner `h2`/`h3`!), body `0.9375rem–1rem` (`15–16px`, `line-height: 1.6`). | All UI chrome, curriculum hub, problem framing, explanation steps. *(Install `@fontsource-variable/plus-jakarta-sans` & wire `font-display: swap`; remove unused `@fontsource-variable/fraunces` & `@codemirror/*` bloat).* |
| **Optional Dyslexia / Reading Mode** | `'Atkinson Hyperlegible Next', system-ui, sans-serif` | User-selectable toggle (`Tools -> Dyslexia-Friendly UI`) preserving crisp letter disambiguation (`0`/`O`, `1`/`l`/`I`). | Accessible typography preference stored cleanly. |
| **Code & Telemetry Numbers** | `'JetBrains Mono Variable', ui-monospace, SFMono-Regular, monospace` | Monaco `13.5–14px` (`lineHeight: 22`), UI code spans `0.8125rem` (`13px`), step metrics & latency numbers strictly `font-variant-numeric: tabular-nums`. | Monaco IDE, Error Autopsy AST diffs, telemetry ribbons, packet logs, memory addresses. |

**Strict Type, Measure & Non-Color Cue Rules (`PRINCIPAL_DESIGN_EVALUATION.md`):**
- Every route renders **exactly one `<h1>`** visually and hierarchically larger than all `<h2>`/`<h3>` elements (fixes `/solve/*` missing `<h1>` and `/studio` `16px <h1> < 22px <h2>` inversion).
- **Max Line Length (`65ch`):** All reading prose (`Decode`, `/learn/[slug]`, `/notices`, Error Explanations) enforces `max-w-[65ch]` so maximizing `Problem` to `1440px` never creates unreadable wide text walls.
- **Zero raw Markdown backticks or `$O(...)$` LaTeX strings** rendered as literal text: inline `<RichCodeProse />` renders `` `token` `` as crisp `<code>` chips and `$O(N \log N)$` as formatted math notation.
- **WCAG 1.4.1 Color-Blind Redundancy:** Never distinguish states by hue alone. Pair Pointer A (`◆ [L]`), Pointer B (`▲ [R]`), Pass (`✓ [200]`), Fail (`✕ [429]`), and Retry (`↻`) across every 2D SVG, Canvas2D, Particle, System Design, and 3D scene using shared single-source tokens (`tokens.json` -> CSS + `src/lib/viz-tokens.ts`).
- **7 Component States Required:** All interactive controls (`Button`, `Input`, `Slider`, `Switch`, `Tab`, `Select`, `Popover`) implement explicit `Default`, `Hover`, `Active (scale 0.97 / 90ms)`, `Focus-Visible (2px offset ring)`, `Selected`, `Disabled (0.45 opacity)`, and `Loading (inline spinner without width jump)` tokens.

---

## 4. Layout Grid, Chrome Budget & Window Resizing

1. **8px Spatial Rhythm:** Base padding/gaps strictly use `4px`, `8px`, `12px`, `16px`, `24px`, `32px` increments.
2. **Flat Structural Framing (`0` Nested Bezels):**
   - Delete `.bezel-outer > .bezel-inner` wrapper DOM pairs completely.
   - Panels are edge-joined panes divided by **`1px solid var(--border-subtle)`** and subtle luminance steps (`--bg-canvas` vs `--bg-surface` vs `--bg-inset`). Shadows (`0 12px 32px rgba(2,6,23,0.18)`) apply **exclusively** to floating popovers, dialogs, and the command palette.
3. **Hard Workbench Header Budget (`<= 48px` tall, `<= 7` Primary Clusters — See `SPATIAL_IA_AND_PLACEMENT_SPEC.md`):**
   - **Light Polarity Surface Rule:** Use crisp `#FFFFFF` top header + `#F8FAFC` daylight canvas in Light Porcelain mode (`Concept 01`, `03`, `05` reconciled; replaces `Concept 02`'s dark bar on light canvas). Dark `#090D16` / `#0F1623` chrome applies cleanly in Dark Mode, Dark-OS, System Design Simulator (`Concept 04`), and `/studio`; `3D` stage viewports cleanly use deep `#0F1623` instrument framing in both themes.
   - Header cluster budget: `[Back + Title <h1> + ⌘K]  [Language]  |  [▶ Run & Step] [✓ Run Tests]  |  [Layout Windows ▾] [Tools ▾]` (no duplicate `/studio` switch inside `/solve/*`).
   - **Layout Windows Picker (`PART 14` Mandate):** Users can toggle **All Windows (`Problem | Code | Visual`, clamped `min 320px / 360px / 400px`)**, pick **any custom 2-pane subset**, **drag every pane border seamlessly** (persisted in URL/`localStorage` with keyboard `Arrow` resize + `aria-valuenow` + visible `2px` focus outline!), or hit **Single-Pane Fullscreen (`F11` / Expand button)** on Problem, Code, Visual, or Bottom Drawer!
4. **Exact Breakpoint & Mobile (`390×844`) Contract (`SPATIAL_IA_AND_PLACEMENT_SPEC.md`):**
   - Tight laptop `1280×720`: Bottom Tests/Notes drawer defaults collapsed (`36px` status strip) leaving `>= 520px` for Monaco; `1024×768` opens smart 2-pane `Code + Visual` + slide-over Problem rail.
   - Mobile `390×844`: `44px` compact top bar + `56px` sticky bottom dock (`Problem | Code | Visual | Tests`) giving active viewport explicit `height: calc(100dvh - 100px)` (`744px`, min Monaco height `320px`) -> **Monaco never collapses to `0px`**, `scrollWidth <= clientWidth` across `/`, `/problems`, `/learn`, `/solve/*`, `/system-design/*`, `/studio`.
   - All popovers use collision-aware viewport clamping (`popover-position.ts` pattern from `starc007`, never overflowing left/right edges).

---

## 5. Tactile Motion, Elevation & Accessibility Contract

1. **Timing Curve Tokens (aligned with `emil-design-eng`, `course-style`, & `starc007/lib/ease.ts`):**
   - `--ease-crisp: cubic-bezier(0.23, 1, 0.32, 1)` (tabs, popovers, panels)
   - `--duration-press: 90ms` (button active `scale(0.97)` feedback)
   - `--duration-ui: 140ms` (tab indicator, drawer slide, hover color)
   - `--duration-viz: 260ms` (step transition, pointer slide, water bar level interpolation)
   - **Zero infinite ambient wobble/bounce loops** in CSS or 3D canvas while paused!
2. **Global Accessibility Baseline:**
   - First focusable element on every route: **`Skip to main content`** link (`sr-only focus:not-sr-only`).
   - All `tablist` widgets (`Problem/Probe/Solution`, `2D/3D/Particle/...`, `Tests/Debrief/Notes`) implement roving `tabIndex`, `ArrowLeft`/`ArrowRight`, `aria-controls`, and linked `role="tabpanel"`.
   - Active focus ring everywhere: `2px solid var(--accent-primary)` with `2px` offset (never `outline-none` without equal visible ring, fixing `WorkbenchClient.tsx:1944`).
   - Modals (`⌘K`, Shortcuts, Layouts) trap `Tab` focus and restore focus to trigger on `Escape`/close.
   - **`prefers-reduced-motion: reduce`:** Cancels CSS transitions (`1ms` final snap), pauses WebGL/Canvas idle `rAF` loops cleanly (re-rendering strictly on explicit step change), and shows crisp state steps instead of `4×` speed multipliers (`PlaybackClock` bug fixed).
3. **Brand Mark Hygiene:** Clean bespoke CodeAtelier geometric blueprint mark (`16×16` favicon through crisp vector wordmark lockup) built strictly via our `logo-design` skill pipeline (`svg_audit.py` + `export_variants.py`), zero external trademark contamination.
