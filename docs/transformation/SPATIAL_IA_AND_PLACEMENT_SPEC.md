# Spatial Information Architecture & UI Placement Specification

**Purpose:** Define exact placement, sizing constraints, viewport breakpoints, pane resize bounds, window selectors, popover geometry, and docked micro-features ("how and where to place every element") across every route — eliminating chrome congestion, clipped tabs, and `0px` mobile editors permanently.

---

## 1. Unified Canonical Sitemap & Navigation Hierarchy

Consolidate earlier duplicate route drafts (`/pillars/*`, `/curriculum`, `[DSA Studio | Animation & 3D Lab]` inline switcher) into **one unambiguous product tree**:

| Route | Role & Polarity Default | Top Header Navigation Role |
|---|---|---|
| `/` | Marketing Hero + Interactive `trap_rain_water` Trace Proof (`Daylight Porcelain`) | Global Header (`48px`): `[Mark CodeAtelier]  [Curriculum] [Practice] [System Design] [Graphics Lab]  [⌘K Search]  [Sign In / Theme]` |
| `/problems` | **Unified 5-Pillar Curriculum Hub** (`Foundations`, `Structures`, `Algorithms`, `Interview Prep`, `System Design`) + URL-synced filters (`?pillar=...&topic=...&difficulty=...&q=...`) (`Concept 03`) | Same Global Header; left sticky Pillar Navigation (`240px`), right crisp tabular problem index (ZERO stacked 19-pill filters!) |
| `/learn/[slug]` | Interactive PRIMM Foundations Lesson Viewer (Reading + Predict + Live Minimal Playground) (`Daylight Porcelain`) | Slim Workspace Header (`48px`): `[<- Curriculum]  [Concept Title + H1]  [Progress 3/20]  [Ask AI / Notes]` |
| `/solve/[slug]` & `/solve/byop` | Multi-Pane Coding, Visualization & Debugging Workbench (`Concept 02` + `Concept 05` reconciled cleanly in Light Chrome; Obsidian in Dark) | Slim Workspace Header (`48px`, strict `<= 7` control groups — see §2) |
| `/system-design/[slug]` | Parameterized Distributed Architecture & Protocol Simulator (`Concept 04`, `Nocturnal Obsidian #090D16` instrument surface) | Slim Workspace Header (`48px`): `[<- System Design]  [Concept/Case Title + H1]  [Iso 3D \| 2D Topo \| Sequence]  [Implement in Python ->]` |
| `/studio` | Standalone Creative Coding, Procedural Math, Physics & GLSL Shader Sandbox (`AnimationLab`, `Nocturnal Obsidian`) | **Accessed solely via top nav (`Graphics Lab`) — removed from `/solve/*`'s inline switcher!** |
| `/review` & `/progress` | Daily FSRS Review Queue (`/review`) + Mastery DAG & Weak-Spot Radar (`/progress`) | Secondary links cleanly inside Curriculum Sidebar & User Menu |
| `/notices` | Open-Source Licenses & Attribution (`Pyodide MPL-2.0`, `CPython PSF-2.0`, `@anthropic-ai/sdk Apache-2.0`, MIT notices) | Linked cleanly in site footer & Tools/About drawer |

---

## 2. Coding Workbench (`/solve/[slug]`) — Exact Header & Pane Placement Blueprint

### A. Single `48px` Workspace Top Header (`max 7` items — down from `18`!)
Every control sits strictly inside ONE non-wrapping `48px` row (`bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]`):
1. **Back / Brand Link:** `[<- Problems]` (`lucide` ChevronLeft + crisp Brand mark linking `/` via menu or click)
2. **Problem Title `<h1>` + Quick Switcher (`⌘K`):** Full untruncated `<h1>` title (`1.0625rem` / `17px` bold — larger than all panel headings!) paired with compact `⌘K` button (deletes overflowing `<select max-w-[175px]>`)
3. **Language Selector:** Compact dropdown `[Python 3.14 ▾]` (`JS`, `TS`, `C++20`, `Java 21`, `Go 1.23` — badges Tier-1 Local vs Tier-2 Remote cleanly!)
4. **Execution Cluster (Center-Right):** `[▶ Run & Step]` (`Cobalt #2563EB`) + `[✓ Run Tests]` (`Emerald #059669`) + inline **`[Stop]`** button when active (replaces forever-disabled `Booting...`)
5. **Window Layout Menu (`All Windows | Subset | Focus ▾` — fulfills `PART 14`):** Clean single popover button replacing 4 separate header pills (`[Problem] [Code] [Stage] [All]` + `Cinema`!)
6. **Overflow `Tools ▾` Menu:** Houses secondary infrequent utilities (`Export Backup`, `Import Backup`, `Theme Light/Dark`, `Font / Reading Comfort`, `Dyslexia Font`, `Reset Stub`, `Keyboard Shortcuts ?`, `Legal / Notices`). *Never renders Export/Import/Theme as 4 loose header icons!*

---

## 3. Five-Breakpoint Layout & Window Resize Math (`PART 14`)

### Breakpoint Matrix
| Viewport | Default Visible Panes | Computed Pixel Widths & Height Guarantees | Chrome Ceiling |
|---|---|---|---|
| **Desktop Wide (`1440×900`)** | **3-Column Split (`All Windows`)**: `[Problem \| Code \| Visual]` | `Header = 48px`; `Workspace Height = 852px`. Default weights `26% / 34% / 40%`: `Problem = 374px` (`min 320px`), `Code = 490px` (`min 360px`), `Stage = 576px` (`min 400px`). Splitters `8px` draggable hit target (`1px` visual rule). | Zero stacked top chrome; **`550px+`** Monaco code height! |
| **Tight Laptop (`1280×720`)** | **3-Column Split** w/ **Bottom Drawer Collapsed by Default** | `Workspace Height = 672px`. `Problem = 332px`, `Code = 435px`, `Stage = 513px`. Bottom Drawer (`Tests / Debrief / Input`) collapses cleanly to a `36px` status strip (`All Tests Passed 5/5 · Expand ^`), leaving **`564px` (`>= 320px` min even when drawer expands to `210px`!)** for Monaco! | Zero editor starvation! |
| **Compact Desktop (`1024×768`)** | **2-Pane Smart Default (`Code + Visual`)** + **Problem Slide-Over (`⌘1`)** | `1024px` divided by 3 leaves `< 340px` per column, which suffocates code. Opening on `Code (48% = 491px) + Visual (52% = 533px)` with a `36px` left collapsed Problem rail (`Hover/Click to slide out Problem Drawer`, or opt into forced 3-column inside `Layout Menu`) prevents ALL tab wrapping! | Zero wrapped tabs! |
| **Tablet Portrait (`768×1024`)** | **Top/Bottom OR Switchable 2-Pane** | `Problem | Code | Visual | Tests` segmented bar at bottom; 2-pane option stacks `Code` top (`50dvh`) + `Visual` bottom (`40dvh`). | Zero `scrollW > 768`! |
| **Mobile (`390×844`)** | **Single Focused Viewport + Sticky Bottom Tab Dock** | Top Header `44px` (`<-` Title + `Lang` + `▶ Run`). Active Viewport **`height: calc(100dvh - 100px)` (`744px` definite height!)**. Bottom sticky `56px` dock (`44px+` touch targets): `[Problem] [Code] [Visual] [Tests]`. In `Code`, Monaco fills **`calc(100dvh - 180px)` = `>= 600px`** (`0px` collapse bug permanently impossible!). | Strictly `0px` horizontal overflow (`scrollW <= 390`). |

### Window Selector & Drag-Resize Contract (`Layout ▾` + Keyboard Splitters)
Users can select:
1. **`All Panes`** (`Problem + Code + Visual`) — persists last dragged ratios (`paneWeights`) to `localStorage` + URL query cleanly.
2. **Any 2-Pane Combination** (`Problem + Code`, `Code + Visual`, `Problem + Visual`) — hides deselected pane cleanly (`display: none` or conditional render without losing Monaco undo stack via lightweight keep-alive state!), splits remaining width smoothly (`min 340px` per visible column).
3. **Single-Pane Fullscreen (`F11` or per-pane `Maximize ⛶` icon):** Maximizes **`Problem`**, **`Code`**, **`Visual Studio`**, or **`Bottom Tests/Drawer`** to `100%` of the workspace canvas (`Esc` restores cleanly).
4. **Accessible Splitters:** Dragging smoothly clamps widths (`Problem >= 320px`, `Code >= 360px`, `Visual >= 400px` in split mode); `Tab`-focusable handles support `ArrowLeft` / `ArrowRight` (`4%` steps) with visible `2px solid var(--accent-primary)` ring and `aria-valuenow` / `aria-valuemin` / `aria-valuemax`.

---

## 4. Exact Feature Placement Rules (Zero Overlap, Zero Nesting)

Where every single learning & debugging control lives cleanly:

1. **Left Pane (`Problem & Understanding`, `min 320px`):**
   - **Tab Bar (`36px`, 4 crisp 1-word tabs):** `[Decode]  [Probe]  [Solutions]  [Follow-Ups]` (4 tabs require only `~250px` total -> fit `320px` with **zero clipping** and **zero horizontal scrollbars**! *`Notes` moves into the Bottom Drawer `[Tests | Stdin | Console | Notes | Complexity]` OR Problem tab footer cleanly.*).
   - **Under `Decode`:**
     - Top inline bar (`32px`): Register & Depth switcher **`[Story | Plain | Deep]`** (replaces redundant Tools Voice menu!) + `"Still don't get it? Switch Visual ->"` quick link.
     - Crisp formatted prose (`<RichCodeProse />`, **0 raw backticks**, subtle left border callout for `"Where the analogy breaks"` — flat surface contrast, NO card-inside-card shadows!).
     - **`Constraint X-Ray`:** Interactive rule pills; hovering a rule highlights matching tokens in Worked Examples AND jumps Right Visual Stage preview gently.
     - **`Worked Examples`:** Clean rows with `[Load into Stage]` micro-action button directly triggering the **main Right Stage** (eliminating `ProblemExplainerStage`'s squished 6-tab mini widget completely!).
   - **Under `Probe`:** Clean Invariant & Chaff Robot gate (`Probe-and-Catch`) with clickable edge-case counterexamples + per-chaff `"Trace Buggy Robot on Stage"` button!
   - **Under `Solutions`:** Deliberate unlock gate -> crisp `[Brute | Better | Best]` comparison tabs using `starc007/file-diff` + clickable `Subgoal` chips (clicking highlights lines in Monaco AND filters Visual Stage step markers cleanly!).
   - **Under `Follow-Ups`:** Extension interview questions + prerequisites/next problem cards linking straight to related DSA or System Design labs.

2. **Center Pane (`Code IDE` + `Drawer`, `min 360px`):**
   - **Single Consolidated Top Toolbar (`36px` — merges `WorkbenchClient` bar & `CodeEditor` duplicate bar!):**
     `[Py 3.14 · Local WASM]   [Auto-Indent ✓] [Format] [Find] [Minimap]   [Fullscreen ⛶]`
   - **Monaco Editor Canvas (`flex-1 min-h-[280px]` desktop / explicit height mobile):** Shows inline value badges (`x = 7`), cursor-token underline, subgoal line highlight bands, and wavy red diagnostic markers (`>= 4.7:1` line numbers contrast!).
   - **Slim `32px` Inline Footer Strip (`Cursor Companion`):**
     Single line at rest (`cursor token hint + [Explain Chunk ✨] + [Predict Gate]`), expanding cleanly as an anchored **upward drawer** only when clicked — **never shifting Monaco layout vertically unexpectedly!**
   - **Collapsible Bottom Execution Drawer (`36px` bar -> `180px–260px` open, OR Fullscreen):**
     Tabs: **`[Tests (3/3)]  [Input / Stdin]  [Stdout]  [Notes]  [Probe O(N)]`**.
     - Auto-opens `Input / Stdin` when script execution hits `input()` (`need-input-tray`).
     - Test failures wrap clearly onto clean 2-line expandable diffs (`Expected: [0, 1]` vs `Got: [2, 7]`) — **never truncated on 1 line with `truncate`**!

3. **Right Pane (`Visual Studio Stage`, `min 400px`):**
   - **Strict `<= 72px` Two-Strip Header** ([STAGE_AND_3D_SWITCHER_REPLAN.md](STAGE_AND_3D_SWITCHER_REPLAN.md)):
     - **Strip 1 (`36px` Transport):** `[|<] [<] [▶/⏸] [>] [>|]  [1x ▾]  Step N/M  [slider]  line K  [Fullscreen ⛶]`
     - **Strip 2 (`36px` Selector):** `[Visual 2D]  [3D Space]  [Particles]  [Memory]  |  [All 12 Lenses ▾]`
     - **Single-Choice Grouped Popover (`All 12 Lenses ▾`, Viewport Clamped):**
       - *Trace & Code Visuals (4):* `Domain 2D Diagram` · `Stack & Heap Memory` · `Trace & Expression Matrix` · `Isometric Flow CAD`
       - *Precision 3D Spatial (3):* `3D Problem Space` · `3D Branching Call Tree` · `3D Memory Diorama`
       - *Physics, Video, Big-O & Drills (5):* `Semantic Particles` · `Force Pointer Graph` · `Big-O Scaling Race` · `Narrated Video + Transcript` · `Interactive Practice (Predict / Parsons / Be-the-Computer)`
   - **Error AST Autopsy Takeover Placement:**
     When execution throws syntax/runtime error:
     1. Right Stage transitions cleanly into **`Error AST Autopsy` (`Why Broken [Red AST Highlight]` vs `Valid Pattern [Emerald]`)** using single flat side-by-side split + `"Show Alternatives"` accordion + `"Step Last Good Frame"` button.
     2. Simultaneously, Center Monaco stays completely visible on the user's failing line with inline red marker so learners look left-to-right (`Broken Line` <-> `Why Wrong & Fix`), solving the complaint *"I see error, read how to solve, still don't understand why it is wrong"*.

4. **Floating Overlays & Z-Index Stack (`Zero Clipping Contract`):**
   - `z-10`: Drag splitters (`8px` hit zone)
   - `z-20`: Canvas camera HUD (`Front | Top | Iso | Reset`) & step badge
   - `z-40`: Anchored popovers (`All 12 Lenses ▾`, `Layout ▾`, `Tools ▾`, `Companion Popover`) computed with viewport collision flip + edge margin `>= 12px` (`popover-position.ts`)
   - `z-50`: Modal dialogs (`⌘K Command Palette`, `Shortcuts Help`, `Backup Restore Confirm`) with focus trap + Esc return

---

## 5. Landing (`/`) & FTUE Onboarding Router Architecture

To eliminate hero drift (`two_sum` vs `Concept 01` Trapping Rain Water) and the legacy marketing bloat (`3` banned feature cards + `10 ENGINE` footer tiles in `LandingPage.tsx`):

1. **Above-the-Fold Hero (`Concept 01` Locked):**
   - Left column (`55%`): Headline, single primary CTA (`Open Live Workbench ->`), secondary anchor (`Explore Curriculum ->`), and a **3-Goal FTUE Onboarding Router** (`[FAANG Coding Interview]` · `[System Design & Distributed]` · `[CS & Graphics Foundations]`) that routes directly to `/problems?pillar=...` or preloads a curated starter trace without blocking anonymous exploration.
   - Right column (`45%`): Live, zero-auth interactive **Trapping Rain Water (`trap_rain_water`)** dual-view micro-demo (`2D Exact` | `3D Spatial` + `Step 1..5` scrubber) sharing the exact `<StageOrchestrator />` engine contract used inside `/solve/[id]`.
2. **Removed Marketing Noise:** Delete the 3 generic feature cards and the 10-tile engine footer grid so scrolling flows cleanly from live proof -> curriculum pillar preview -> single transparent pricing/BYOK comparison -> footer.

---

## 6. Creative Studio (`/studio`, `AnimationLab.tsx`) & Responsive Reading Budgets

1. **Quarantined `/studio` (`AnimationLab.tsx`) Cleanup:**
   - **Context-Aware Parameter Sliders:** Bind controls strictly to `activeModule.supportedParams` — never render `Gravity` or particle counts when inspecting a GLSL fragment shader (`1/8` modules without particle physics).
   - **Accessible Swatch Targets:** Enforce minimum `28×28px` hit areas (`min-h-[28px] min-w-[28px]`, `gap-2`) with keyboard `Arrow` navigation + `aria-pressed` (replacing `20×20px` targets).
   - **Prose & Bezel Discipline:** Cap prose inside `.bezel-outer` and fullscreen/Focused Statement mode at `max-width: 65ch` (`line-height: 1.65`) and replace the `1..10` prose wall with structured collapsible accordion sections (`Principle` / `Math Model` / `GPU Bottleneck`).
   - **Live Code & Curriculum Back-Links:** Upgrade `AnimationLab` code tabs to editable live scratchpads (`Reset Snippet`) and attach direct `"Used in DSA Problem ->"` links (e.g., linking Verlet spring physics -> Graph Layout, GPU Particle Swarm -> BFS/A* Wavefront).
2. **System Design (`Concept 04`, `/system-design/[id]`) Responsive Matrix:**
   - `>= 1440px`: 3-pane workspace (`240px` Curriculum Rail + interactive Simulation Canvas + `320px` Narrative/Quiz Rail) plus collapsible `140px` live Packet/Incident Trace strip at bottom.
   - `1280×720` (Laptop): Left Curriculum Rail collapses to icon+tooltip rail (`52px`) by default (`[` shortcut to expand); bottom telemetry collapses to a crisp `36px` summary bar (expandable on click) preserving `>= 560px` canvas height.
   - `390×844` (Mobile): Single active Simulation Canvas with bottom segmented sheet switcher (`[Canvas]` · `[Guide/Quiz]` · `[Failures 36px]`) and zero horizontal scroll.

---

## 7. Application States & Edge-State UX Contracts

Every interactive surface must render deterministic, accessible recovery UI for these 6 lifecycle states:

| State | Trigger | UI Placement & Contract |
|---|---|---|
| **1. Non-Blocking Runtime Boot** | Pyodide WASM / JS/C++/Java/Go runner download | Workbench chrome & problem statement remain immediately interactive; compact inline progress bar (`Downloading Python Runtime 42%...`) occupies only the Run button slot + bottom console header (replacing blocking `"Booting..."` lock). |
| **2. Execution Timeout / OOM** | Infinite loop or memory ceiling exceeded | Auto-switches Right Stage to `Error AST Autopsy` + `"Jump to Last Good Step"` (pre-timeout trace snapshot) + editable `TimeoutGuard` diagnostic card; no frozen main thread. |
| **3. Offline / Network Loss** | Navigator offline or CDN failure | Persistent top-of-workbench subtle amber status strip (`Offline mode — Local Python/JS trace active · Cloud C++/Java/Go & AI Tutor paused`); drafts autosave to `IndexedDB`. |
| **4. Multi-Tab / Cloud Sync Conflict** | Concurrent session edits on same `problemId` | Non-destructive diff modal (`Local Draft` vs `Cloud Revision` timestamps + code diff) with explicit `[Keep Local]` / `[Load Cloud]` actions. |
| **5. Component 7-State & WCAG 1.4.1** | Keyboard focus, hover, active, loading, disabled, color-blindness | Every button/tab/control implements `Default / Hover / Pressed / Focus (2px ring-offset) / Selected / Disabled / Loading`; pointers & status badges pair color with non-color shape/glyph markers (`◆ [L]`, `▲ [R]`, `✓ [200]`, `✕ [429]`, `↻`). |
| **6. Monaco Worker Bundle Strategy** | Language switch in `/solve/[id]` | Strip unused `css`/`html`/`json` workers + 14 non-EN NLS locales from `public/vs`; **retain & lazy-load `ts.worker` (`7.08 MB`)** strictly on JS/TS selection so Python learners pay `0 KB` TS worker cost. |
