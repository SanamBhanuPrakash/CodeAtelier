# 10 — Open decisions (only you can make these)

| # | Decision | Options | My recommendation |
|---|---|---|---|
| 1 | **Name & domain** | anything | Pick a short, calm, non-techy word; buy the domain on Vercel. Not blocking. |
| 2 | **Kid voice character** | a mascot narrator vs plain "imagine…" voice | Plain "imagine…" voice; a mascot risks feeling childish over 150 problems. Can add later. |
| 3 | **AI monthly budget** | e.g. $10 / $30 / $60 | Start at $30/month hard cap; most content generation is one-time and cached. |
| 4 | **Default theme** | light paper vs dark slate | Light paper for reading lessons; Studio remembers your choice. |
| 5 | **Second language later** | JavaScript / none | Plan for JS in the engine (trace format is language-agnostic) but don't build it in v1. |
| 6 | **Voice narration** | browser TTS (free, robotic) / none / recorded later | Browser TTS as an optional toggle in Film type; captions always. |
| 7 | **Other users ever?** | only you / invite a few friends | Build single-tenant; the data model already has `user_id` so inviting later is cheap. |
| 8 | **Authoring time** | 1 vs 2 problems/day | 1/day while learning; the authoring *is* the learning. |
| 9 | **Repo hosting** | GitHub private | GitHub private, connected to Vercel, Dependabot on. |
| 10 | **Explain-back language** | English only / also your first language | If you think faster in another language, allow explain-backs in it; the grader handles it. |
| 11 | **Tutor rationing** | hearts (5 per attempt) / unlimited / off by default | Hearts. Evidence says heavy tutor use correlates with worse debugging; the visualization ladder is the better fallback. |
| 12 | **Trust the AI grader?** | grade only / grade + monthly self-check | Grade + monthly self-check of 10 answers; the app shows agreement. |
| 13 | **Keyboard profile** | Mac-style `⌘` / Windows `Ctrl` / Vim | Auto-detect OS; Vim opt-in. You are on Windows, so `Ctrl` by default. |
| 14 | **Narration voice** | one voice for both modes / distinct kid-voice narrator | One calm voice; kid voice differs in words, not in a cartoon tone. |
| 15 | **Two outside testers per phase** | yes / no | Yes; two friends, same three tasks, 20 minutes each. Cheapest FAANG practice there is. |

Answer these in this file (edit the table) and the build starts from Phase 0.
