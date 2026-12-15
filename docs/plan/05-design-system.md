# 05 — Design system (2026-grade, not generic)

## Direction

**A quiet workshop, not a dashboard.** Warm paper surfaces in light mode, deep slate in dark mode, one hot accent for "the thing happening right now", and a fixed semantic palette for visualizations. The interface recedes; the code and the visualization are the stars. No purple gradients, no glassmorphism everywhere, no confetti, no stock emoji icons, no hero section with three feature cards.

Feel: the calm of a good notebook + the precision of an instrument panel. Motion is physical (things slide, lift, settle) and always means something.

## Typography

| Role | Face | Why |
|---|---|---|
| Display / headings | **Fraunces** (variable, optical sizing) | Warm, characterful, serious. Reads as "made by people". |
| Body & UI | **Atkinson Hyperlegible Next** | Designed for readability; distinct letterforms (`I l 1`, `O 0`). Chosen because reading is hard for this learner. |
| Code | **JetBrains Mono**, **ligatures off** | A beginner must see `->` as two characters and `!=` as two characters. |
| Dyslexia toggle | **Lexend** replaces body | |

Scale (px): 13 / 14 / 16 (body) / 18 / 22 / 28 / 36 / 48. Line-height 1.55 for body, 1.3 for headings, 1.6 for kid-voice story cards. Max line length 68ch for explanations.

## Color tokens

```
/* light "paper" */                 /* dark "slate" */
--bg:        #F4EFE6                --bg:        #0F1115
--surface:   #FFFDF8                --surface:   #171A21
--surface-2: #EFE8DB                --surface-2: #1F232C
--ink:       #1A1814                --ink:       #ECE9E2
--ink-2:     #55504A                --ink-2:     #A9A49B
--line:      #E2D9C8                --line:      #2A2F3A
--ember:     #E8590C   (current step, primary action)      same in dark, +8% lightness
```

Semantic visualization palette (identical in every visualization type, light and dark variants checked for 3:1 contrast against surfaces):

```
--viz-compare: #F2B33D  amber      --viz-move:   #E8590C coral/ember
--viz-ptr-a:   #2F80ED  sky        --viz-ptr-b:  #8B5CF6 violet
--viz-done:    #3F9A5E  moss       --viz-error:  #D6453D red
--viz-memo:    #C9A227  gold       --viz-muted:  #9A948A
```

Voice colors: kid-voice cards use a soft `surface-2` card with a 3px `amber` edge; plain voice uses plain text. Original/formal text is in a monospace-labelled block.

## Layout

- 8 px grid; radii 10 (controls) / 14 (cards) / 20 (floating Companion).
- Hairline borders (`--line`), shadows only on floating things (Companion, palette, popovers): `0 8px 30px rgb(0 0 0 / 0.12)`.
- **Studio**: three resizable panes, min widths 320 / 480 / 300; collapse handles; remembered per device.
- **Companion**: docked by default; "pop out" turns it into a 340-px floating palette that follows the cursor's line vertically (clamped to viewport), draggable, remembers position; "pill" mode shows only the current token name.
- **Mobile** (< 900 px): tabs Problem / Code / Help; visualization opens full-screen with a bottom step bar; 16 px gutters; no horizontal scroll.

## Motion

| Thing | Duration | Easing |
|---|---|---|
| Hover/press | 120 ms | ease-out |
| Panel/popover | 200 ms | spring (stiffness 400, damping 32) |
| Visualization step | 320 ms, 80 ms stagger | ease-in-out |
| 3D camera preset change | 600 ms | spring |
| Current-line indicator | 160 ms slide | ease-out |

Rules: motion always encodes meaning (what moved, what compared). No decorative loops. `prefers-reduced-motion` → instant changes, narration still animates in with a 120 ms fade.

## Components (own set, Radix underneath)

Button (primary = ember, secondary = outline, ghost), Segmented control (Voice switch), Tabs, Resizable panes, Card, Story card (kid voice), Symbol card (hover + pinned), Code block (hoverable tokens), Editor frame, Error card, Step bar (play/pause/step/scrub/speed), Type picker (the 20 types, grouped watch/do/build, with "tried" marks), Ladder indicator ("3 of 20"), Mastery badge (7 states), Skill map node, Review card, Command palette, Toast (quiet, bottom-left), Empty states (one sentence, one action).

## Microcopy rules

- Plain voice by default in the chrome; never jargon in buttons ("Run", "Check my answer", "Show me another way").
- Error cards: *what* happened, *where* (line), *why*, *fix*. Original Python text behind "show the real error".
- "Still don't get it" is always phrased without blame. The next step is named ("Next: Be the computer").
- Celebrate quietly: a one-line "Retained ✓ — 4 days later, no hints." No fireworks.

## Cognitive accessibility (W3C COGA guidance, applied)

This learner's main barrier is cognitive load, not vision. So beyond WCAG:
- **Predictable structure**: every concept page and every problem page has the same section order; the Companion sections never reorder.
- **Memory support**: the current step, the current voice, and "where you are in the ladder" are always visible; nothing requires remembering a previous screen.
- **One idea per screen** and short sentences (reading-level target: plain, ~grade 6 in plain voice).
- **Error prevention and recovery**: destructive actions (reset code) ask once; everything else is undoable; errors state what/where/why/fix.
- **No time pressure** anywhere except opt-in interview mode.
- **Accessible authentication** (WCAG 2.2 3.3.8): passkeys, no CAPTCHAs, no memorised secrets.

## Accessibility (WCAG 2.2 AA minimum)

- Keyboard for everything including stepping (`←/→`, space) and the type picker.
- Every visualization step emits narration to an `aria-live` region.
- Focus rings 2px ember on surface; never removed.
- Contrast checked for both themes and for every semantic color on both surfaces.
- Captions on by default in Film type; transcript available.

## What we explicitly reject

Generic AI gradients, glass cards stacked three deep, emoji as icons, centered hero + 3 cards, skeleton shimmer on everything, modal-on-modal, infinite confetti, "🚀 Let's go!" copy.
