# CodeAtelier

Browser-native algorithm execution workbench pairing deterministic line-by-line state traces across 44 curated problems (14 canonical pattern tracks from Foundations & I/O through 2D DP & Intervals) and 6 languages with 2D memory graphs, Three.js WebGL scenes, Paper-CAD isometric diagrams, packet-flow sequence inspectors, particle fields, and interactive video walkthroughs.

All code execution runs client-side inside locked-down browser sandboxes under strict Content Security Policy (zero `eval()` in production, zero outbound network access from sandboxes).

## Architecture Overview

```text
app/
  src/
    app/
      page.tsx                  # Static interactive overview & hero CAD scrubber
      problems/page.tsx         # 14-pattern directory (44 Easy/Medium/Hard problems)
      solve/[slug]/page.tsx     # Multi-pane workbench with ?engine= deep-linking
      solve/byop/page.tsx       # Bring Your Own Problem workflow
      studio/page.tsx           # Standalone WebGL/GLSL/Verlet graphics lab
      robots.ts                 # Crawler policy
      sitemap.ts                # Canonical & problem route sitemap
      api/ai/route.ts           # Optional Anthropic BYOP/clarification endpoint
    components/
      WorkbenchClient.tsx       # Multi-language routing, split/max panes, Cmd+K switcher
      CodeEditor.tsx            # Self-hosted VS Code Monaco editor (/public/vs)
      StatementAndProbePane.tsx # Constraints, examples, chaff probes, hints
      ProblemExplainerStage.tsx # 2D Visual, Particle, Paper-CAD, Packet Net, 3D & Video
      visuals/                  # 10 execution visualizers (WebGL, CAD, Particle, Physics, 2D)
    lib/
      curated-catalog.ts        # 14 canonical pattern tracks & lightweight route metadata
      curated-seed.ts           # Core + extended 44-problem catalog & hidden/Day-3 suites
      advanced-patterns-seed.ts # 27 additional Medium/Hard problems across 14 tracks
      polyglot-adapters.ts      # Complete non-Python starters (core + extended modules)
      polyglot-stepper.ts       # Zero-eval Acorn AST interpreter + TS/C++/Java/Go preprocessors
      sandbox-client.ts         # Pyodide WASM iframe client
      js-sandbox-client.ts      # Polyglot AST iframe client
      stepper-store.ts          # Immutable keyframe/delta trace state store (COW locals)
      studio-pmrem.ts           # Prefiltered studio reflections & chamfered geometry
    sandbox/
      runner.ts                 # Pyodide 314.0.8 sandbox entrypoint
      js-runner.ts              # Zero-eval AST polyglot sandbox entrypoint
    python/
      tracer.py                 # Deterministic CPython step & heap delta collector
      error_rules.py            # Plain/story syntax and runtime error explanations
  scripts/
    build-sandbox.mjs           # Bundles runners, computes SHA-384 SRI, copies Monaco
docs/                           # Architecture notes and verification design specs
```

## Language Runtimes & Execution Scope

| Language | Editor Engine | Execution Sandbox | Notes |
| :--- | :--- | :--- | :--- |
| **Python 3.14** | Monaco (`/vs`) | Pyodide WASM (`runner.html`) | Full CPython stdlib, `asttokens` + `pyflakes` diagnostics, deterministic `input()` replay |
| **JavaScript** | Monaco (`/vs`) | Acorn AST Interpreter (`js-runner.html`) | Zero `eval()` / `new Function()`, prototype-pollution checks, 5,000-step budget |
| **TypeScript** | Monaco (`/vs`) | Line-preserving TS strip + Acorn AST | Type annotations & generics stripped prior to AST execution |
| **C++20** | Monaco (`/vs`) | DSA Dialect Preprocessor + AST | Supports `vector`, `unordered_map`, `unordered_set`, `string`, range-for, `cout`, `sort` |
| **Java 21** | Monaco (`/vs`) | DSA Dialect Preprocessor + AST | Supports `class Solution`, `Map`/`HashMap`, `Set`/`HashSet`, `List`, arrays, `System.out` |
| **Go 1.23** | Monaco (`/vs`) | DSA Dialect Preprocessor + AST | Supports slices, `make(map[...])`, `range`, slices `s[a:b]`, tuple map lookups, `fmt.Println` |

> **Honest Scope Note:** JavaScript, TypeScript, C++, Java, and Go execute locally inside a browser-side deterministic AST interpreter rather than native `g++`, `javac`, or `go` toolchains. Algorithmically focused DSA code (`Map`, `Set`, arrays/vectors, strings, loops, recursion, arithmetic, printing) runs and grades identically offline, while system headers, pointer arithmetic, templates beyond STL containers, and multi-file OS libraries are out of scope for the in-browser dialect.

## Key Capabilities

- **Self-Hosted VS Code Monaco Editor:** Bundled locally in `public/vs/` at build time (`scripts/build-sandbox.mjs`) so zero third-party CDNs run. Configured with Python indent/outdent `onEnterRules`, bracket pair colorization, multi-cursor editing, find/replace (`Ctrl+F`), `F1` Command Palette, inline variable badges, hover diagnostics, and a responsive mobile symbol bar.
- **6-Mode Problem Explainers:** Every problem brief provides synchronized `2D Visual`, `Particle`, `Paper-CAD` (with Step Rail and Key Idea cards), `Packet Net` (`NETWORK`/`SEQUENCE` protocol view), `3D Scene` (pooled WebGL context with recovery overlay), and a `PlaybackClock`-driven `.webm` lesson video player with Web Speech narration and speed control.
- **10 Execution Visual Engines:** Switch seamlessly (or deep-link via `?engine=`) between `3D Conductor` (`01`), `3D Calipers` (`02`), `Paper CAD` (`03`), `3D Extrusion` (`04`), `2D Flow` (`05`), `Verlet Force` (`06`), `O(N) Growth` (`07`), `Particle Flow` (`08`), `Memory Flow` (`09`), and `Packet Net` (`10`). WebGL stages preserve canvas contexts across trace steps and surface a non-destructive recovery overlay on context loss.
- **44 Problems Across 14 Pattern Tracks:** Spans 16 Easy, 20 Medium, and 8 Hard classics (such as Trapping Rain Water, Minimum Window Substring, Median of Two Sorted Arrays, Merge K Sorted Lists, Word Ladder, N-Queens, Edit Distance, and Largest Rectangle in Histogram) with Constraint X-Ray highlights, Probe-and-Catch chaff robots, hidden + Day-3 spaced-repetition suites (including `unordered_nested` comparison), and indexed IndexedDB JSON backup/restore.
- **Error-Lock Autopsy & Resizable Panes:** Syntax and runtime mistakes highlight the failing line, compare wrong vs. valid patterns, detect pasted JS/C++/Java/Go syntax inside Python mode (offering a one-click language switch), hold 3D visuals locked until resolved or manually unlocked, and allow per-pane resizing or full-screen focus (`Problem`, `Code`, `Stage`).

## Security & Sandbox Controls

- Both worker sandboxes (`/sandbox/runner.html` and `/sandbox/js-runner.html`) load inside `sandbox="allow-scripts"` iframes without `allow-same-origin` and under dynamically read SHA-384 Subresource Integrity hashes in `next.config.ts`.
- `js-runner.html` runs with `default-src 'none'; script-src 'sha384-...'; connect-src 'none';` — zero `'unsafe-inline'`, zero `'unsafe-eval'`, and zero `eval()` or `new Function()`.
- `MAIN_CSP` excludes `'unsafe-eval'` outside `NODE_ENV === "development"` (where Next.js Turbopack React callstack hydration requires it).
- `src/lib/polyglot-stepper.ts` rejects `__proto__`, `constructor`, and `prototype` lookups, enforces a 5,000-step cap and 128-frame recursion cap, and aborts infinite loops cleanly.
- `src/proxy.ts` and `/api/ai` restrict requests to localhost/127.0.0.1 hosts and require same-origin headers plus a per-process local CSRF token.

## Local Development & Verification

**Requirements:** Node.js `>= 22`, npm `>= 10`. Local code execution works offline without any API key; configure `ANTHROPIC_API_KEY` in `app/.env.local` only if you want live Claude Sonnet hints and BYOP statement extraction.

```bash
cd app
npm install
npm run build:sandbox
npm run dev
```

Open `http://127.0.0.1:3000`.

### Test & Build Commands

```bash
cd app
npm run build:sandbox
npx next typegen
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint across src and tests
npm test             # Vitest unit suites (core catalog + 43x5 polyglot AST matrix + CSP checks)
npm run build        # Rebuilds sandboxes + Next.js production bundle
npx playwright test  # Chromium end-to-end verification against next start
```

## License & Notices

Licensed under the [MIT License](LICENSE). Third-party runtime and component attributions (Pyodide MPL-2.0, pure-Python AST wheels, Monaco Editor, Acorn, Three.js, OFL fonts, `iso-cad` and `studio-pmrem` utilities) are documented in [app/THIRD_PARTY_NOTICES.md](app/THIRD_PARTY_NOTICES.md).
