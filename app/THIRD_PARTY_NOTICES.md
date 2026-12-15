# Third-Party Open-Source Notices

This application bundles and depends on open-source software, pure-Python diagnostic wheels, and self-hosted fonts.

## Core Runtime & Python Environment
- **Pyodide (`314.0.8`)**: Licensed under the **Mozilla Public License Version 2.0 (MPL-2.0)** (`https://github.com/pyodide/pyodide`). Corresponding source code for MPL-covered files is available at the pinned upstream Pyodide `314.0.8` release tag.
- **CPython**: Licensed under the **Python Software Foundation License Version 2 (PSF-2.0)**.
- **Emscripten**: Licensed under **MIT / University of Illinois NCSA Open Source License**.

## Bundled Pure-Python Wheels (`vendor/wheels/` -> `public/pyodide/wheels/`)
- **`asttokens` (`3.0.2`)**: Licensed under **Apache License 2.0** (`Copyright Grist Labs`). Required `NOTICE` & Apache-2.0 attribution retained inside the wheel distribution.
- **`executing` (`2.3.0`)**: Licensed under **MIT** (`Copyright Alex Hall`).
- **`stack_data` (`0.6.3`)**: Licensed under **MIT** (`Copyright Alex Hall`).
- **`pure_eval` (`0.2.4`)**: Licensed under **MIT** (`Copyright Alex Hall`).
- **`pyflakes` (`4.1.0`)**: Licensed under **MIT** (`Copyright Divmod / PyCQA`).
- **`friendly_traceback` (`0.7.61`)**: Licensed under **MIT** (`Copyright André Roberge`).

## Editor, UI & Tooling
- **Next.js, React, React DOM, Zod, Zustand, Lucide React, Tailwind CSS, Three.js (`0.187.0`), Vitest, Playwright, Anthropic TypeScript SDK**: Licensed under **MIT**.
- **Monaco Editor (`monaco-editor`, `@monaco-editor/react`)**: Licensed under **MIT** (`Microsoft Corporation`).
- **Acorn JavaScript Parser (`acorn`)**: Licensed under **MIT** (`Marijn Haverbeke`).
- **CodeMirror 6 & Lezer (`@codemirror/*`, `@lezer/*`)**: Licensed under **MIT**.
- **Isometric Projection & Playback Utilities (`src/lib/iso-cad.ts`, `src/lib/playback-clock.ts`)**: Adapted from `rohitg00/ai-engineering-from-scratch` (**MIT**).
- **PMREM Metallic Studio Environment (`src/lib/studio-pmrem.ts`)**: Adapted from `MengTo/Skills` (**MIT**).
- **Fonts (`@fontsource-variable/fraunces`, `@fontsource-variable/jetbrains-mono`, `@fontsource/atkinson-hyperlegible-next`)**: Licensed under the **SIL Open Font License 1.1 (OFL-1.1)**.

