# Third-Party Open-Source Notices

This application bundles and depends on open-source software, pure-Python diagnostic wheels, and self-hosted fonts.

## Core Runtime & Python Environment
- **Pyodide (`314.0.8`)**: Licensed under the **Mozilla Public License Version 2.0 (MPL-2.0)** (`https://github.com/pyodide/pyodide`). Corresponding source code for MPL-covered files is available at the pinned upstream Pyodide `314.0.8` release (`https://github.com/pyodide/pyodide/releases`).
- **CPython (`python_stdlib.zip`)**: Licensed under the **Python Software Foundation License Version 2 (PSF-2.0)** (`https://github.com/python/cpython`).
- **Emscripten**: Licensed under **MIT / University of Illinois NCSA Open Source License** (`https://github.com/emscripten-core/emscripten`).

## Bundled Pure-Python Wheels (`vendor/wheels/` -> `public/pyodide/wheels/`)
- **`asttokens` (`3.0.2`)**: Licensed under **Apache License 2.0 (`Apache-2.0`)** (`Copyright Grist Labs`, author `Dmitry Sagalovskiy, Grist Labs`). Required `NOTICE` & Apache-2.0 attribution retained inside `asttokens-3.0.2.dist-info/licenses/LICENSE` and the wheel distribution.
- **`executing` (`2.3.0`)**: Licensed under **MIT** (`Copyright Alex Hall`).
- **`stack_data` (`0.6.3`)**: Licensed under **MIT** (`Copyright (c) 2019 Alex Hall`).
- **`pure_eval` (`0.2.4`)**: Licensed under **MIT** (`Copyright (c) 2019 Alex Hall`).
- **`pyflakes` (`4.1.0`)**: Licensed under **MIT** (`Copyright 2005-2011 Divmod, Inc.; Copyright 2013-2014 Florent Xicluna / PyCQA`).
- **`friendly_traceback` (`0.7.61`)**: Licensed under **MIT** (`Copyright (c) 2019 André Roberge`).

## AI SDK, Editor, Graphics & Tooling
- **Anthropic TypeScript SDK (`@anthropic-ai/sdk` `1.20.0`)**: Licensed under **Apache License 2.0 (`Apache-2.0`)** (`https://github.com/anthropics/anthropic-sdk-typescript`).
- **Playwright (`@playwright/test` `1.66.0`)**: Licensed under **Apache License 2.0 (`Apache-2.0`)**.
- **TypeScript (`5.9.3`)**: Licensed under **Apache License 2.0 (`Apache-2.0`)**.
- **Lucide React (`lucide-react` `1.91.0`)**: Licensed under **ISC** (`Copyright (c) 2026 Lucide Icons and Contributors`), with Feather-derived icons under **MIT** (`Copyright (c) 2013-present Cole Bemis`).
- **esbuild (`0.28.2`)**: Licensed under **MIT** (`https://github.com/evanw/esbuild`; bundles sandbox runner artifacts).
- **Next.js (`16.5.1`), React (`19.3.1`), React DOM (`19.3.1`), Zod (`4.6.7`), Zustand (`5.1.0`), Tailwind CSS (`4.3.5`), `@tailwindcss/postcss` (`4.3.5`), Three.js (`0.187.0`), Vitest (`4.1.12`), ESLint (`9.39.5`), `eslint-config-next` (`16.5.1`)**: Licensed under **MIT**.
- **Monaco Editor (`monaco-editor` `0.58.0`, `@monaco-editor/react` `4.7.0`)**: Licensed under **MIT** (`Microsoft Corporation`).
- **Acorn JavaScript Parser (`acorn` `8.19.2`)**: Licensed under **MIT** (`Marijn Haverbeke`).
- **CodeMirror 6 & Lezer (`@codemirror/*`, `@lezer/highlight` `1.2.5`)**: Licensed under **MIT**.
- **Isometric Projection & Playback Utilities (`src/lib/iso-cad.ts`, `src/lib/playback-clock.ts`)**: Adapted from `rohitg00/ai-engineering-from-scratch` (**MIT**).
- **PMREM Metallic Studio Environment (`src/lib/studio-pmrem.ts`)**: Adapted from `MengTo/Skills` (**MIT**).

## Self-Hosted Fonts
- **`@fontsource/atkinson-hyperlegible-next` (`5.3.1`), `@fontsource-variable/jetbrains-mono` (`5.3.1`), `@fontsource-variable/fraunces` (`5.3.2`)**: Licensed under the **SIL Open Font License 1.1 (OFL-1.1)**.
