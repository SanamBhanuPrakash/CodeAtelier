# 16 — UX specification for coders (top priority)

Coders have specific needs that general "learning app" UX ignores: long sessions, keyboard flow, hatred of latency, hatred of layout surprises, and a fragile working memory while editing. This document specifies the experience at the level a FAANG design review would expect.

## 1. Principles (each with its evidence)

| Principle | Rule | Evidence |
|---|---|---|
| **Latency is the UX** | Keystroke-to-visible-result ≤ 100 ms for editor, palette, type switch; anything slower gets an explicit progress state. Sessions are long, so *sustained* responsiveness beats first-load speed. | Developer-tool UX guidance (Evil Martians 2026; command palette guides); our own budgets in `04` |
| **Never interrupt an edit** | No popups, nudges, toasts or layout shifts while the caret is in the editor and keys were pressed in the last 30 s. Nudges wait for a natural pause: after a run, after 30 s idle, or on tab switch. | Parnin: 10–15 min to resume after an interruption; worst moment is during an edit |
| **Nothing moves** | Run / Test / Trace buttons have one fixed position on every breakpoint. Panels never resize themselves. Sort, filters and layout persist per device and survive navigation. | LeetCode's most-upvoted UI complaints: buttons moving, filters resetting, panels resizing |
| **Keyboard first, mouse complete** | Every action has a shortcut and is in the palette; everything is also reachable by mouse. | Linear / Raycast conventions |
| **Predictable structure** | Same section order on every concept page and every problem page; the Companion never reorders its sections. | COGA cognitive accessibility; this learner's needs |
| **State in the URL** | Problem, tab, visualization type and step are in the URL; back/forward and sharing work; refresh restores. | LeetCode complaint about solution links changing URL without content |
| **Quiet by default** | One accent color for "now"; no badges; no celebration animations; a single calm toast position. | Gamification evidence in `06`; design system in `05` |

## 2. Information architecture

```
/                 landing: public "try it" editor (no login) + sign in
/learn            Python track (list with mastery) → /learn/[concept]
/problems         bank with filters (set, pattern, state, due, types-untried) → /problems/[slug]
/dsa              topics → /dsa/[topic]
/review           today's interleaved queue (15-minute box)
/progress         skill map, ledger, honest stats, keystroke replays
/author           (you only) content editor, preview of all 20 types, audits
/settings         voice, theme, fonts, keyboard profile, detail level, AI budget, data export
```

Top bar (always): logo, global search/palette trigger, Voice switch, Detail level, review-due count, settings. Nothing else.

## 3. The Studio (problem workspace) in detail

```
┌ top bar (48px) ───────────────────────────────────────────────────────────────┐
│ ◀ Problem title · pattern chip · mastery badge        [Run ⌃↵] [Tests ⌃⇧↵] [Trace ⌃T] [Submit ⌃⏎⏎] │
├─ PROBLEM (min 320) ─┬─ EDITOR (min 480) ────────────────┬─ COMPANION (min 300) ┤
│ tabs: Original ·    │ CodeMirror 6                       │ Right now            │
│ Plain · Kid ·       │ gutter: line no · error marks ·    │ Templates            │
│ Asked ◆ · Examples ·│ "why this line?" · projection box  │ Standard things      │
│ Visualize ▶ ·       │ toggles                            │ Pattern              │
│ Hints · Solution    ├─ TRAY (collapsible, 160–50%) ──────┤ Hints                │
│                     │ Output · Tests · Trace · Autopsy   │ Tutor (hearts ♥♥♥♥♥) │
└─────────────────────┴────────────────────────────────────┴──────────────────────┘
```

- **Panes**: resizable with 8-px handles; double-click a handle to reset; sizes remembered per device. Collapse buttons on each pane; `⌘1/2/3` toggle them. **Zen mode** (`⌘⇧Z`) collapses problem + companion, keeps the Companion as a pill that follows the cursor line.
- **Action buttons** live in the top bar only. Never in the tray, never in tabs that don't run code.
- **Tray** opens automatically on run (to Output) or on failure (to Tests or Autopsy), never otherwise. Last tab remembered. Keyboard: `⌘J` toggle.
- **Visualization** opens as an overlay panel over the problem pane (not a modal), with the Type picker on top: 20 types grouped *watch / do / build*, tried ones ticked, recommended one first, ladder indicator "3 of 20". `⌘⇧V` opens; `]`/`[` next/previous type; `←/→` step; `space` play/pause; `0` reset; `+/-` speed.
- **Breakpoints**: ≥ 1280 three panes; 900–1279 two panes (problem/companion share a tab strip on the left); < 900 single pane with a bottom tab bar Problem · Code · Help, and the visualization full-screen with a bottom step bar.

## 4. Editor ergonomics

- **Type**: JetBrains Mono 15 px / line-height 1.6 default (adjustable 13–20); ligatures **off**; tabular numbers in the gutter.
- **Highlighting**: evidence on syntax colors for novices is mixed (Hannebauer 2018: no effect; Sarkar 2015: faster for novices). Default on, with a restrained 6-color scheme. Plus a **Meaningful highlighting** mode driven by the Companion: parameters, loop variables, accumulators and return values get role-based underlines, which is the channel novices actually need.
- **Python-specific**: indentation guides always on (indentation *is* structure), optional whitespace dots, auto-indent after `:`, bracket matching and auto-close, rainbow brackets off by default (noise), trailing-whitespace cleanup on run.
- **Beginner lint** (pyflakes inside Pyodide, after a 600 ms pause): undefined name, unused variable, redefined function, `==` on literal, shadowed built-in. Messages rewritten in both voices; never more than 3 visible at once; never while typing a line.
- **Inline errors**: squiggle on the exact failing span; gutter dot; the card appears below the line only after the caret leaves it or on hover, so it never pushes code around.
- **Vim/Emacs** keymaps optional; `Tab` inserts 4 spaces; `⇧Tab` dedents selection.
- **History**: every run is a snapshot ("Runs" list in the tray); click to diff against current; restore.
- **Predict-before-run**: a one-line input above the tray on the first run per attempt; `Esc` skips.

## 5. Keyboard map (default profile)

| Action | Shortcut |
|---|---|
| Command palette | `⌘K` |
| Run / Run tests / Trace / Submit | `⌃↵` / `⌃⇧↵` / `⌃T` / `⌘⏎` (confirm) |
| Toggle problem / editor focus / companion | `⌘1` / `⌘2` / `⌘3` |
| Toggle tray · Zen mode | `⌘J` · `⌘⇧Z` |
| Voice switch · Detail level | `V` (outside editor) · `D` |
| Open visualization · next/prev type · step | `⌘⇧V` · `]` `[` · `←` `→` |
| "Still don't get it" | `⌘⇧N` |
| Explain selection / why this line | `⌘E` / `⌘⇧E` |
| Next hint (with self-explanation box) | `⌘H` |
| Companion pop-out / pill | `⌃.` / `⌃⇧.` |
| Go to problems / learn / review | `G P` / `G L` / `G R` |
| Shortcut sheet | `?` |

All shortcuts remappable in settings; conflicts with browser shortcuts avoided; a Windows profile maps `⌘` → `Ctrl`.

## 6. Command palette

Focused input on open, fuzzy matching, recents first, **actions as well as navigation** (run tests, switch to type 10, show kid voice, open autopsy, insert template "sliding window", jump to concept "recursion", export data). Scoped sections: *This problem · Visualize · Navigate · Settings*. Result latency ≤ 100 ms (index in memory).

## 7. States

| State | Behavior |
|---|---|
| Pyodide cold boot | Editor is usable immediately; Run button shows a thin progress bar with "warming up Python (one time) · 6 s"; never a spinner overlay |
| Running | Run button becomes Stop; tray streams output; after 5 s a "still running… stop?" hint |
| Infinite loop | Killed at 5 s; Autopsy explains why the condition never became false (last 5 steps) |
| Tests failing | Tray opens on Tests; first failing case expanded; plain-voice reason |
| Offline | Everything works except Tutor and new content; a small dot in the top bar, no banner |
| Empty problem list (filters) | One sentence, one action ("Clear filters") |
| AI budget exhausted | Tutor section shows remaining 0 and the next ladder rung instead; no modal |

## 8. Key flows

**First run (≤ 3 minutes).** Landing "try it" editor with a 3-line program → run → see memory diagram step → "Sign in to keep progress" (passkey) → Voice choice (kid/plain, can change anytime) → 8-item **diagnostic** (definitional, tracing, completion; pseudo-code so no syntax knowledge is needed; our own items in the SCS1 style, not the secured instrument) → the skill map opens with the first grey nodes explained → first concept page.

**The Stuck loop.** Explanation → "Got it" or "Still don't get it" (`⌘⇧N`) → next type (never repeated, watch/do alternated) → after a "do" type, a 1-question check → mastery state updates visibly on the badge.

**Solve → debrief (Codewars-style).** On a passing submit: no fireworks; the tray shows "Passed · 3/3 hidden" and a **Debrief** panel slides in: your solution vs brute / better / best side by side with a diff view, complexity in plain words, a 3-line idiomatic review, "explain it back" (Socratic prompts), and a scheduled re-solve date. Seeing other approaches *after* solving is where the "aha" happens; it never shows before.

**Review session.** `/review` is a 15-minute box: interleaved items (explain-back, re-solve, trace sheet, be-the-computer) with a visible count and a one-line reason for the mix; ends on time even mid-item (progress saved).

**Bring your own problem.** Paste any statement and/or code → trace-driven types work immediately on your code → the AI drafts plain/kid statements and a shape map (marked "draft, not reviewed") → you can promote it to the bank in Author mode after editing.

**Planner.** Settings asks "hours per week" and "target date (optional)" → the problems list shows a weekly plan (Grind-75 style ordering by prerequisite DAG and spaced reviews) → the plan adapts to actual pace, never guilt-trips.

## 9. Notification and nudge policy

- Zero push notifications in v1. In-app only.
- One nudge type: the Stuck meter's soft suggestion, shown only at a natural pause (see principles), dismissible, max once per 10 minutes.
- Review-due count in the top bar is the only persistent signal.

## 10. Mobile

Read, trace, predict, be-the-computer, Parsons and review all work on a phone (CodeMirror 6 handles touch). Writing long solutions is possible but not the target. Visualizations get a bottom step bar and pinch-zoom; 3D gets a two-finger orbit and the 2D twin one tap away.

## 11. Usability validation (even with one user)

- **Think-aloud self-test** after each phase: record a 20-minute session on 3 tasks (find a problem, get unstuck, review); note every hesitation ≥ 2 s.
- **Two outside testers** (friends) per phase with the same tasks; measure time-to-first-run, time-to-got-it, errors of navigation. Fix anything that two of three people stumble on before moving on.
- **Instrumented metrics** (see `18`): time-to-first-keystroke, palette use rate, type-switch latency p95, nudge dismissal rate.
