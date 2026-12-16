# Comprehensive UI/UX, Accessibility & Mobile Audit

**Baseline Audited:** `D:\Projects\learn Coding\app` @ commit `eba17e2`
**Evidence Sources:** Live Chromium Playwright captures (`ui_audit/01..10`, `03b..03e`, `04b..04d`), DOM measurement telemetry (`ui_audit/dom-metrics.json`), full-source JSX/CSS inspection (`ux_8544253d`), user-uploaded Stage captures (`media_1797398945093_0ad9fd46.png`, `media_1797399008292_f28bc1f9.png`), and independent contrast/CSS-box verification (`meta_a7bba688`).
**Companion Stage/Dropdown Re-Plan:** See [STAGE_AND_3D_SWITCHER_REPLAN.md](file:///D:/Projects/learn%20Coding/docs/transformation/STAGE_AND_3D_SWITCHER_REPLAN.md).
*(Disclosure: `chrome_devtools` browser subagent `b9e02d57` halted cleanly because `DevToolsActivePort` was unavailable; live verification was executed via headless Chromium Playwright instead.)*

---

## 1. Executive Summary of UI Failure Modes

The current interface feels cluttered, visually muddy, cramped on desktop, and broken on mobile for seven structural reasons measured directly in rendered DOM telemetry and source files:

| Route / Viewport | Measured Telemetry (`dom-metrics.json`) | Primary UI/UX Defect |
|---|---|---|
| `/` Desktop (`1440×900`) | `bodyBg: rgb(244, 239, 230)` (`#f4efe6`), `links: 37`, `buttons: 5` | Uniform `#f4efe6` warm beige contradicts `DESIGN.md`'s `#faf9f5`; nested hero card + 3 feature cards violate `05-design-system.md:5,95`; raw backticks render verbatim (`LandingPage.tsx:74,326,342`); `4.48:1` contrast fail on `--bg-inset`. |
| `/problems` Desktop (`1440×900`) | `h1Size: 18px`, `buttons: 19`, `links: 47` | **Heading inversion/flatness**: Header `<h1>` is `18px` desktop (`16px` mobile), matching card `<h2>` (`16px` mobile); **19 simultaneous filter pills** overwhelm the top; `curated-catalog.ts` shows stale `"1 Chaffs"` / wrong hidden counts on `43/44` items; `problems/page.tsx:7` metadata still says `"16 curated Python problems"`. |
| `/solve/two-sum-index-lookup` Desktop (`1440×900`) | `h1Text: null`, **`buttons: 65`**, **`roundedFullElements: 25`**, `roundedCardLikeDivs: 11`, `canvasCount: 3`, `svgCount: 45` | **Zero `<h1>` on page**; **18 controls in top bar** + **10–12 stacked chrome bars**; `65` buttons + `25` pills + `4`-layer nested boxes; `Decode \| Probe \| Solution \| BYOP` clips in `~285px` left pane; `<select>` clips via `max-w-[175px]`; `ProblemExplainerStage` squished into `~255px`-wide miniature strip. |
| `/studio` Desktop (`1440×900`) | `h1Size: 16px`, `buttons: 19`, `roundedFullElements: 18` | **Heading hierarchy inversion**: `<h1>` is `16px` desktop (`14px` mobile) inside `h-14`, while inner `AnimationLab` `<h2>`/`<h3>` are `22px` (`37.5–57%` larger than `<h1>`!); renders in light warm beige `#f4efe6` despite `DESIGN.md:14` mandating Deep Instrument Dark (`#0f1218`). |
| `/solve/*` Mobile (`390×844`) | **`scrollW: 434 > clientW: 390` (`overflowX: true`)**, `buttons: 65` | **Horizontal overflow** (`44px` wider than viewport); **`Tools` / `Engine ▾` popovers clip off left edge**; **Monaco renders a `0px`-tall blank box** under 2 toolbars when switching to `Code` tab; `SequenceDiagramView` bubbles overflow lanes. |

---

## 2. Detailed Visual & Structural Root Causes (Verified `file:line`)

### 2.1 Chrome, Toolbar & Pill Overload
1. **Overstuffed Workbench Header (`WorkbenchClient.tsx:1562-1862`):** Packs **18 simultaneous controls** in one `min-h-[52px]` strip (`CodeAtelier`, `14 Patterns`, `Graphics Lab`, `DSA Studio`, `Animation & 3D Lab`, Problem `<select>`, Language `<select>`, `⌘K`, 4 layout toggles `Problem/Code/Stage/All`, `Run & Animate`, `Run Tests`, `Cinema`, `Export`, `Import`, `Theme`, `Tools` + 6 hidden menu items). Notice also that users have 4 layout toggles *and* drag splitters, yet window management consumes high horizontal header real estate before any problem work begins.
2. **10–12 Competing Vertical Bars:** Counting `WorkbenchClient` top header, mobile pane tabs (`:1885`), `StatementAndProbePane` (`Decode|Probe|Solution|BYOP` `:117`), `Voice` switcher (`story|plain|original` `:207`), `Visual Problem Guide` 6-tab bar + 3 transport controls (`ProblemExplainerStage:617,740`), Editor pane bar (`:1139`), `CodeEditor` redundant status toolbar (`CodeEditor:433`), Mobile Symbol bar (`:494`), Symbol Companion (`:1233`), `Tests|Debrief|Notes` tray (`:1330`), `StageOrchestrator` 7-control bar (`:223`), and sub-stage switcher (`ProtocolNetworkStage:145` / `StageOrchestrator:638`) creates extreme visual density and pushes real learning content into cramped boxes.
3. **Pill Explosion (`rounded-full`):** `25` rounded pills appear simultaneously on `/solve/*` (`24` in `WorkbenchClient.tsx` alone) and `19` stacked difficulty/pattern pills crowd `/problems` (`ProblemsHubClient.tsx:175-228`).

### 2.2 Card-Inside-Card Nesting & Dead Bezel Wrappers
- `DESIGN.md:62` explicitly bans `"nested cards-inside-cards inside the workbench"`, yet the DOM still ships:
  - Vestigial `.bezel-outer > .bezel-inner` double wrappers across `WorkbenchClient.tsx:1137-1138`, `StatementAndProbePane.tsx:113-115`, `VisualInspector.tsx:162-163`, and `AnimationLab.tsx:982-983,1243-1244`.
  - **4 nested bordered boxes** in Error-Lock (`StageOrchestrator.tsx:443 -> 486 -> 517` and `:532 -> 540 -> 557`), `PaperCadExplainer.tsx` (`:265 -> 270 -> 447`), `StatementAndProbePane.tsx`, and `MemoryFlowStage.tsx` (`:136 -> 280 -> 308 -> 333`).
  - Inline shadows (`shadow-xs`/`shadow-sm`) on cards (`LandingPage.tsx:248`, `WorkbenchClient.tsx:1233,1330,1563,1908`) violating `05-design-system.md:47`.

### 2.3 Clipping, Truncation & Raw Markdown/LaTeX Strings
- **Pane & Control Clipping:**
  - `StatementAndProbePane.tsx:117-191`: 4 tabs + maximize button need `~358px`, clipping `Solution` and `BYOP` inside the default `23%` (`~285px` at `1280px`) left column.
  - `WorkbenchClient.tsx:1617`: `<select>` caps problem title at `max-w-[175px] truncate`.
  - `WorkbenchClient.tsx:1389`: `Expected ... · Got ...` test failure diffs are single-line `truncate` inside a fixed `h-[152px]` tray.
  - `ProblemExplainerStage.tsx:237,401,487`: Canvas hard-floors `280px` width inside `~255px` inner container, and video captions truncate at `.slice(0, 86)`.
- **Unparsed Markdown Backticks & `$O(...)` LaTeX Rendered Verbatim:** Raw backticks (`\`...\``) and `$O(1)$` / `$O(n^2)$` render as ugly literal characters in `LandingPage.tsx:74,326,342`, `ProblemsHubClient.tsx:283`, `StatementAndProbePane.tsx:236-346,599`, `WorkbenchClient.tsx:1180,1278-1295`, `MemoryFlowStage.tsx:383`, `AnimationLab.tsx:1251-1260`, `dictionary.ts`, and `227` occurrences across `python/error_rules.py` displayed in `StageOrchestrator.tsx:490-513`.

### 2.4 Why Monaco Renders `0px` Blank on Mobile (`390×844`) — Exact CSS Proof
On `< lg` (`< 1024px`):
1. `WorkbenchClient.tsx:1560` sets `min-h-[100dvh] lg:h-[100dvh]` — **no definite `height` (`height: auto`) below `1024px`**.
2. `renderCodePane` (`WorkbenchClient.tsx:1133`) sets `min-h-[420px] lg:h-[calc(100dvh-5.5rem)]` — again **only `min-height`, no `height`**.
3. Child hierarchy: `:1137` (`bezel-outer flex-1 min-h-[220px] flex flex-col`) -> `:1138` (`bezel-inner flex-1 flex flex-col overflow-hidden`) -> `:1153` (`<div className="flex-1 min-h-0">` — missing `flex`) -> `CodeEditor.tsx:430` (`h-full`) -> `CodeEditor.tsx:520` (`min-h-0 flex-1`) -> `<Editor height="100%" />` (`:522`, wraps `<section style="height: 100%">`).
4. **CSS Box Sizing Failure:** Under CSS Sizing Level 3 / Flexbox, percentage heights (`height: 100%`) against an ancestor that only specifies `min-height` (indefinite `height: auto`) resolve to `auto`, collapsing `min-h-0 flex-1` and Monaco's `100%` wrapper to **`0px`** once the temporary `min-h-[260px]` loading fallback unmounts.
5. `tests/e2e/workbench.spec.ts:326-335` never caught this because it resizes an already-mounted desktop page instead of cold-loading `390×844` and checking `.view-lines` height.

### 2.5 Why `#f4efe6` Locks Light Mode & Fails WCAG 2.2 AA Contrast in Dark OS
1. **CSS Cascade Trap (`globals.css:5-18, 315-340`):** `:root` defines `--bg: #f4efe6` (`rgb(244, 239, 230)`), `--surface: #fffdf8`, `--surface-2: #efe8db`, `--line: #dfd6c7`, `--ember-btn: #b83d00`. Lower down, lines `316-324` write `var(--bg, #faf9f5)` — because `--bg` already exists on `:root`, the `#faf9f5` / `#ffffff` / `#f3f1ea` / `#dedad0` / `#c2410c` tokens from `DESIGN.md` **never take effect**.
2. **Broken Secondary Text Token (`globals.css:322-323`):** `--ink-secondary: var(--ink-muted, #47443c)` resolves to `--ink-muted` (`#6e695f`) instead of `#47443c` (`4.48:1` on `#efe8db` inset — **FAILS** WCAG 2.2 AA `4.5:1` even in light mode).
3. **Dark-OS Unstyled Token Contrast Failures (`3.06:1 – 3.61:1`):** `globals.css:42-77` sets dark `--bg: #070b14`, `--surface: #0f1629`, `--surface-2: #141d35` via `@media (prefers-color-scheme: dark)`. However, `globals.css:330-340` ONLY overrides `--ink-muted` and `--ink-secondary` under `[data-theme="dark"]`, omitting `@media (prefers-color-scheme: dark)`. Since `layout.tsx`, `LandingPage.tsx`, and `ProblemsHubClient.tsx` never set `data-theme="dark"`, dark-OS visitors receive `#6e695f` text on dark backgrounds:
   - `#6e695f` on `#070b14` (`--bg`): **`3.61:1`** (FAIL)
   - `#6e695f` on `#0f1629` (`--surface`): **`3.30:1`** (FAIL)
   - `#6e695f` on `#141d35` (`--surface-2`): **`3.06:1`** (FAIL)
   - `.iso-ink` (`globals.css:343-365`) similarly ignores `@media (prefers-color-scheme: dark)`, leaving white `#faf9f5` CAD diagrams glowing inside dark-OS views.
4. **Additional Contrast, Target-Size & Focus Violations:**
   - `--line` border (`#dfd6c7` on `#fffdf8`) = **`1.42:1`** (< `3.0:1` WCAG 1.4.11 UI border minimum).
   - `CodeEditor.tsx:89` dark gutter `#64748B` on `#0B1120` = **`3.96:1`** (FAIL).
   - `ProtocolNetworkStage.tsx:344-368` `#64748B` on `#0B1222` = **`3.93:1`** (FAIL).
   - `PaperCadExplainer.tsx:271,508` `#6B7280` on `#F5F2E9` = **`4.32:1`** (FAIL); `#9CA3AF` on `#FFFFFF` = **`2.54:1`** (FAIL).
   - Touch targets `< 24×24px` WCAG 2.2 SC 2.5.8 (`AnimationLab.tsx:1139` `20×20px`; `ProblemExplainerStage.tsx:741` `22×22px`).
   - Modals/Menus: `CommandPaletteModal.tsx` & `showShortcutsModal` lack focus trap and focus return; `role="separator"` suppresses outline (`focus-visible:outline-none` at `WorkbenchClient.tsx:1944`); zero `aria-live` step announcements work because `VisualInspector`'s region (`:303`) is dead under `embeddedStage`; **no "Skip to main content"** link exists.

### 2.6 Plan (`docs/plan/02, 05, 16`) vs Shipped Scope Gaps
- Missing dedicated routes: `/learn` (PRIMM beginner modules), `/review` (15-min FSRS queue), `/progress` (DAG skill map), `/settings`, `/author`, and System Design routes.
- Cut interactive modes: Progressive Depth (`Beginner | Standard | Deep`), 6-rung Hints Ladder, non-repeating `"Still don't get it"` progression, Zen Mode (`⌘⇧Z`), Run Snapshot history diffing, Adaptive Parsons (`type 19`), Bug Hunt, and URL-persisted split layout state (`paneWeights`, active tab, engine, step).

---

## 3. Redesign Mandate Summary
Every flaw documented above directly drives [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), [VISUAL_REFERENCE_ANALYSIS.md](VISUAL_REFERENCE_ANALYSIS.md), and Wave 3 implementation: strip double-bezels and excessive header pills, elevate a crisp `48px` primary bar, ship real resizable split + all-window + single-window maximization with definite mobile heights, fix dark-OS token parity, replace raw markdown/LaTeX strings with formatted tokens/math renderers, and move interactive explanation stages to domain-accurate full-space workspaces.
