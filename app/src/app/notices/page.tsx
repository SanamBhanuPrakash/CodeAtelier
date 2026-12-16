import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Third-Party Open-Source Notices",
  description:
    "Open-source licenses, copyright attributions, and corresponding source disclosures for CodeAtelier dependencies, Python wheels, and self-hosted fonts.",
};

interface NoticeItem {
  name: string;
  version?: string;
  license: string;
  attribution: string;
  href?: string;
  linkLabel?: string;
}

const CORE_RUNTIME_NOTICES: NoticeItem[] = [
  {
    name: "Pyodide",
    version: "314.0.8",
    license: "MPL-2.0",
    attribution:
      "Mozilla Public License Version 2.0. Corresponding source code for MPL-covered files is available at the pinned upstream Pyodide 314.0.8 release.",
    href: "https://github.com/pyodide/pyodide/releases",
    linkLabel: "github.com/pyodide/pyodide/releases",
  },
  {
    name: "CPython (python_stdlib.zip)",
    license: "PSF-2.0",
    attribution: "Python Software Foundation License Version 2.",
    href: "https://github.com/python/cpython",
    linkLabel: "github.com/python/cpython",
  },
  {
    name: "Emscripten",
    license: "MIT / NCSA",
    attribution: "Dual MIT / University of Illinois NCSA Open Source License.",
    href: "https://github.com/emscripten-core/emscripten",
    linkLabel: "github.com/emscripten-core/emscripten",
  },
];

const PYTHON_WHEEL_NOTICES: NoticeItem[] = [
  {
    name: "asttokens",
    version: "3.0.2",
    license: "Apache-2.0",
    attribution:
      "Copyright Grist Labs (author Dmitry Sagalovskiy, Grist Labs). Required NOTICE and Apache-2.0 attribution retained inside the wheel distribution (asttokens-3.0.2.dist-info/licenses/LICENSE).",
  },
  {
    name: "executing",
    version: "2.3.0",
    license: "MIT",
    attribution: "Copyright Alex Hall.",
  },
  {
    name: "stack_data",
    version: "0.6.3",
    license: "MIT",
    attribution: "Copyright (c) 2019 Alex Hall.",
  },
  {
    name: "pure_eval",
    version: "0.2.4",
    license: "MIT",
    attribution: "Copyright (c) 2019 Alex Hall.",
  },
  {
    name: "pyflakes",
    version: "4.1.0",
    license: "MIT",
    attribution: "Copyright 2005-2011 Divmod, Inc.; Copyright 2013-2014 Florent Xicluna / PyCQA.",
  },
  {
    name: "friendly_traceback",
    version: "0.7.61",
    license: "MIT",
    attribution: "Copyright (c) 2019 André Roberge.",
  },
];

const PACKAGE_NOTICES: NoticeItem[] = [
  {
    name: "Anthropic TypeScript SDK (@anthropic-ai/sdk)",
    version: "1.20.0",
    license: "Apache-2.0",
    attribution: "Anthropic, PBC.",
    href: "https://github.com/anthropics/anthropic-sdk-typescript",
    linkLabel: "github.com/anthropics/anthropic-sdk-typescript",
  },
  {
    name: "Playwright (@playwright/test)",
    version: "1.66.0",
    license: "Apache-2.0",
    attribution: "Microsoft Corporation.",
  },
  {
    name: "TypeScript",
    version: "5.9.3",
    license: "Apache-2.0",
    attribution: "Microsoft Corporation.",
  },
  {
    name: "Lucide React (lucide-react)",
    version: "1.91.0",
    license: "ISC (Feather icons: MIT)",
    attribution:
      "Copyright (c) 2026 Lucide Icons and Contributors (ISC); Feather-derived icons Copyright (c) 2013-present Cole Bemis (MIT).",
  },
  {
    name: "esbuild",
    version: "0.28.2",
    license: "MIT",
    attribution: "Evan Wallace. Bundles isolated sandbox runner artifacts.",
    href: "https://github.com/evanw/esbuild",
    linkLabel: "github.com/evanw/esbuild",
  },
  {
    name: "Next.js, React, React DOM, Zod, Zustand, Tailwind CSS, @tailwindcss/postcss, Three.js, Vitest, ESLint",
    version: "Next.js 16.5.1 · React 19.3.1 · Three.js 0.187.0 · Zod 4.6.7 · Vitest 4.1.12",
    license: "MIT",
    attribution: "Upstream maintainers and contributors.",
  },
  {
    name: "Monaco Editor (monaco-editor, @monaco-editor/react)",
    version: "0.58.0 / 4.7.0",
    license: "MIT",
    attribution: "Microsoft Corporation.",
  },
  {
    name: "Acorn JavaScript Parser (acorn)",
    version: "8.19.2",
    license: "MIT",
    attribution: "Marijn Haverbeke.",
  },
  {
    name: "CodeMirror 6 & Lezer (@codemirror/*, @lezer/highlight)",
    version: "6.x / 1.2.5",
    license: "MIT",
    attribution: "Marijn Haverbeke and contributors.",
  },
  {
    name: "Isometric Projection & Playback Utilities (iso-cad.ts, playback-clock.ts)",
    license: "MIT",
    attribution: "Adapted from rohitg00/ai-engineering-from-scratch.",
  },
  {
    name: "PMREM Metallic Studio Environment (studio-pmrem.ts)",
    license: "MIT",
    attribution: "Adapted from MengTo/Skills.",
  },
];

const FONT_NOTICES: NoticeItem[] = [
  {
    name: "Atkinson Hyperlegible Next (@fontsource/atkinson-hyperlegible-next)",
    version: "5.3.1",
    license: "OFL-1.1",
    attribution: "SIL Open Font License 1.1. Self-hosted UI & reading typography.",
  },
  {
    name: "JetBrains Mono Variable (@fontsource-variable/jetbrains-mono)",
    version: "5.3.1",
    license: "OFL-1.1",
    attribution: "SIL Open Font License 1.1. Self-hosted monospace code & telemetry font.",
  },
  {
    name: "Fraunces Variable (@fontsource-variable/fraunces)",
    version: "5.3.2",
    license: "OFL-1.1",
    attribution: "SIL Open Font License 1.1.",
  },
];

function NoticeSection({
  id,
  title,
  items,
}: {
  id: string;
  title: string;
  items: NoticeItem[];
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2
        id={id}
        className="border-b border-[var(--border-hairline)] pb-2 text-lg font-semibold tracking-tight text-[var(--ink-primary)]"
      >
        {title}
      </h2>
      <ul className="space-y-2.5">
        {items.map((item) => (
          <li
            key={item.name}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-sm font-semibold text-[var(--ink-primary)]">
                <span>{item.name}</span>
                {item.version ? (
                  <span className="font-mono-code ml-2 text-xs font-normal text-[var(--ink-muted)]">
                    ({item.version})
                  </span>
                ) : null}
              </div>
              <span className="font-mono-code rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-0.5 text-xs font-medium text-[var(--ink-primary)]">
                {item.license}
              </span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
              {item.attribution}
            </p>
            {item.href ? (
              <p className="mt-1.5 text-xs">
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono-code text-[var(--accent-brand)] underline underline-offset-2 hover:opacity-85"
                >
                  {item.linkLabel ?? item.href}
                </a>
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function NoticesPage() {
  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[var(--accent-brand)] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-brand)]"
          >
            <span aria-hidden="true">&larr;</span>
            <span>Back to CodeAtelier</span>
          </Link>
          <nav aria-label="Secondary navigation" className="flex items-center gap-4 text-xs text-[var(--ink-secondary)]">
            <Link href="/problems" className="hover:text-[var(--ink-primary)]">
              14 Patterns
            </Link>
            <Link href="/solve/two-sum-index-lookup" className="hover:text-[var(--ink-primary)]">
              Workbench
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-3xl space-y-10 px-4 py-10 sm:px-6">
        <div className="space-y-3">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--ink-primary)]">
            Third-Party Open-Source Notices
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            CodeAtelier bundles and depends on open-source runtimes, pure-Python diagnostic wheels,
            editor and graphics libraries, and self-hosted fonts. All license disclosures below are
            verified against <code className="font-mono-code">package-lock.json</code> and{" "}
            <code className="font-mono-code">vendor/wheels/</code>.
          </p>
        </div>

        <NoticeSection
          id="core-runtime"
          title="Core Runtime & Python Environment"
          items={CORE_RUNTIME_NOTICES}
        />

        <NoticeSection
          id="python-wheels"
          title="Bundled Pure-Python Wheels (vendor/wheels/)"
          items={PYTHON_WHEEL_NOTICES}
        />

        <NoticeSection
          id="packages-tooling"
          title="AI SDK, Editor, Graphics & Build Tooling"
          items={PACKAGE_NOTICES}
        />

        <NoticeSection
          id="self-hosted-fonts"
          title="Self-Hosted Fonts"
          items={FONT_NOTICES}
        />
      </main>
    </div>
  );
}
