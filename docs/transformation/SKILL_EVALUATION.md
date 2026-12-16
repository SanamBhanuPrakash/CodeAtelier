# GitHub Resource & Skill Evaluation Report (All 16 Screenshot Targets)

**Input Scope:** All 16 repositories / ecosystem topics enumerated from user screenshots (`media_1797395659204_e3106c7c.png` / `media_1797328278845_a450e9e7.png`).
**Target Stack Constraint:** Next.js `^16.5.1`, React `^19.3.1`, Tailwind CSS `^4.3.5`, Monaco `^0.58.0`, Pyodide `^314.0.8`, Three.js `^0.187.0`, self-hosted `@fontsource*`, MIT license (`app/LICENSE`), strict zero-`eval` / zero-CDN CSP (`connect-src 'self'`, `font-src 'self' data:`).
**Local Baseline Checked:** `75` existing skill directories under `C:\Users\Sanam\.agents\skills\` (checked for byte overlap & name collisions before any installation).

---

## 1. Executive Classification Matrix

| # | Screenshot Reference | GitHub Metrics & Push (UTC) | License Verified | Verdict | Action Taken / Adoption Plan |
|---:|---|---:|---|---|---|
| 1 | `neubrutalism` (GitHub Topic) | `ekmas`: 5,701★; `ComradeAERGO`: 265★; `boldkit`: 139★ | MIT / CC0 | **REJECTED** | Clashes with precision workbench & hairlines; zero canonical `SKILL.md`; `boldkit` spawns `npx` shell installs. |
| 2 | `kaankiziltug/logo-design-skill` | **9,403★** (`2026-12-07`) | **MIT** + `TRADEMARKS.md` (1,432 SVGs) | **CONDITIONALLY APPROVED** | **INSTALLED (`logo-design-lite`)** cleanly at `C:\Users\Sanam\.agents\skills\logo-design\` **WITHOUT** trademarked `assets/library/` SVGs, `search_library.py`, or `build_catalog.py`; Windows `python` command notes adapted. |
| 3 | `rohitg00/ai-engineering-from-scratch` | **83,335★** (`2026-12-14`) | **MIT** | **APPROVED (Selective)** | Kept identical local `blueprint-figure`, `isometric-explainer`, `motion-figure`; **INSTALLED `course-style` & `write-manual`** in `C:\Users\Sanam\.agents\skills\` (adapted for local `@fontsource` CSP); harvest `interview-prep` & `check-understanding` patterns. Skip course-repo-coupled skills. |
| 4 | `elayadesign/ai-design-skills` | **17,682★** (`2026-11-01`) | MIT | **REJECTED** | Prescribes marketing gradient headings, `#000000` cards, and `>=200ms` reveals conflicting with our workbench tokens; already superseded by `redesign-existing-projects` & `design-taste-frontend`. |
| 5 | `Leonxlnx/taste-skill` (v2.5.1) | **129,734★** (`2026-12-16`) | MIT | **CONDITIONALLY APPROVED (QA Scripts Only)** | Reject `hooks: Stop` POSIX bash gate & `starter.html` / Wikimedia / jsdelivr external fetches; extract headless-Chrome audit logic (`consistency.mjs`, `copy-lint.mjs`, `perf.mjs`, `assets/layout/check.mjs`) only. |
| 6 | `VoltAgent/awesome-design-md` | **141,081★** (`2026-12-11`) | MIT | **APPROVED (Reference Library)** | Pure Markdown token library (`linear.app`, `vercel`, `stripe`, `cursor`, `raycast`, `mintlify`). Keep as zero-install on-demand design reference; swap any proprietary fonts for self-hosted `@fontsource`. |
| 7 | `Leonxlnx/imagegen-skills` | **162★** (`2026-10-19`) | MIT | **DEFERRED** | **3 of 4** skills (`image-to-code`, `imagegen-frontend-mobile`, `imagegen-frontend-web`) are already byte-identical locally; only `brandkit` has minor upstream updates. |
| 8 | `Motionsites-AI/claude-skill` | **3,257★** (`2026-11-23`) | **`NOASSERTION`** (MIT code / **Proprietary `examples/` & `media/`**) | **REJECTED** | Dual proprietary `media/`, forced promotional UTM attribution links in chat, external CDN dependencies (`cloudfront`, `r2.dev`, `jsdelivr`), and video-hero aesthetic incompatible with code workbench. |
| 9 | `benjitaylor/skills` (`stageshow`) | **4,725★** (`2026-11-05`) | MIT (`stageshow/LICENSE`, excludes `kit/brands`) | **CONDITIONALLY APPROVED** | Source-adapt deterministic virtual `clock.ts`, Playwright frame-jump checkers (`jumps-core.mjs`, `motion-watch.mjs`), and zero-reflow `code.tsx` line streaming; exclude React 18 Vite showcase wrappers & trademark `kit/brands`. |
| 10 | `Atharvsinh-codez/skills` | **165★** (`2026-11-03`) | MIT | **DEFERRED** | High overlap with installed `image-to-code` / `design-taste-frontend`; retain only `references/verification.md` visual diff triage rubric as process note. |
| 11 | `nexu-io/open-design` | **112,373★** (`2026-12-16`) | Apache-2.0 (mixed) | **REJECTED** | Pins **React `18.3.1`**, no CSP, `dangerouslySetInnerHTML`, **opt-out default-ON PostHog/Langfuse telemetry & non-disableable safety telemetry**, `node-pty` daemon, and **16** skill-name collisions. Read `lint-artifact.ts` anti-slop heuristic concept only. |
| 12 | `DavidHDev/react-bits` | **54,330★** (`2026-12-15`) | **`NOASSERTION` (`MIT + Commons Clause v1.0`)** | **REJECTED** | **Commons Clause v1.0** prohibits redistributing/re-bundling UI kit components inside CodeAtelier's MIT repo; `ModelViewer` calls external HDRIs (`connect-src 'self'` breach); ~80% marketing VFX. |
| 13 | `magicuidesign/magicui` | **24,236★** (`2026-12-15`) | MIT | **DEFERRED** | Primarily landing-page marketing effects (`confetti`, `meteors`); `code-comparison.tsx` uses raw `dangerouslySetInnerHTML`. Optionally reuse clean-room `animated-beam.tsx` ResizeObserver curve geometry. |
| 14 | `oso95/scroll-world` | **11,874★** (`2026-07-29`) | MIT | **REJECTED** | Drives paid external video CLIs (`monid`/`higgsfield`) + full-screen marketing scroll hijacking. Note only `!video.seeking` decode guard from `scrub-engine.js` for mobile video refinement. |
| 15 | `kokonut-labs/kokonutui` | **2,491★** (`2026-12-15`) | **MIT** | **CONDITIONALLY APPROVED** | Next `^16.5.0` / React `^19.3.1` / Tailwind `^4.3.5` match; `0` `eval`/`dangerouslySetInnerHTML` in `components/kokonutui/`. **Source-adapt** `ai-stack-trace`, `ai-diff-review`, `ai-code-run`, `synced-transcript` directly; skip remote `kokonutui.com/mcp`. |
| 16 | `starc007/ui-components` (`beUI`) | **2,171★** (`2026-12-15`) | **MIT** | **CONDITIONALLY APPROVED (Top Candidate)** | Strongest alignment: React 19, Tailwind v4, self-hosted `@fontsource`, `jest-axe` tests, strict `lib/ease.ts`. **Source-adapt** `agent-code` (pure-React Shiki token tree w/ LRU, zero `dangerouslySetInnerHTML`), `file-diff`, `charts/*` w/ `XYDataTable` fallback, `popover-position.ts`. Retain `style-src 'self' 'unsafe-inline'` when using `motion`. |

---

## 2. Security, CSP & Runtime Compatibility Notes

1. **CSP Reality (`style-src 'self' 'unsafe-inline'`):** `starc007/ui-components` and `kokonutui` rely on `motion` (`motion/react`), which mutates element `style` attributes. As verified by `meta_a7bba688`, strict style nonces (`docs/plan/07:19`) would break CSS animations and inline style updates; CodeAtelier must keep `style-src 'self' 'unsafe-inline'` while hardening `script-src` via nonces/hashes and keeping **zero** `dangerouslySetInnerHTML` in components.
2. **Untrusted Installer & Hook Protection:** None of `curl | bash`, `npx shadcn add` blind installs, or `hooks: Stop` bash execution were run. Every approved skill was fetched to `scratch/skill_inspect/`, inspected line-by-line across `SKILL.md` + scripts, stripped of third-party trademarks, and adapted for Windows + Gemini/Antigravity.
3. **Direct Skill Installations Verified (`C:\Users\Sanam\.agents\skills\`):**
   - `course-style/` (`SKILL.md` adapted for local `@fontsource` CSP + `references/{accessibility,labels-and-layout,plain-english,tokens,typography}.md`).
   - `write-manual/` (`SKILL.md` + `references/{audit,capture-kit,manual-json,prose-rules,research-and-sources,section-template}.md`).
   - `logo-design/` (`SKILL.md` rewritten to omit removed trademark scripts & point cleanly to Windows `python` + `references/*` + pure stdlib scripts `concept_sheet.py`, `export_variants.py`, `presentation_board.py`, `preview_sheet.py`, `render_png.py`, `svglib.py`, `svg_audit.py`, `templates/*`). **`assets/library/` (`1,432` trademarks) = `0` files installed.**
