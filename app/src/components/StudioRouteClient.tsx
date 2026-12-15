"use client";

import React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, BookOpen, Code2 } from "lucide-react";

const LazyAnimationLab = dynamic(
  () => import("./AnimationLab").then((m) => m.AnimationLab),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[520px] items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] font-mono text-xs text-[var(--ink-secondary)]">
        Initializing GPU Shaders, Verlet Cloth &amp; 3D Studio...
      </div>
    ),
  }
);

export function StudioRouteClient() {
  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-panel)]">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <ArrowLeft className="size-3.5" />
              <span>Overview</span>
            </Link>
            <h1 className="text-sm font-semibold sm:text-base">
              Programmatic Graphics &amp; Shader Studio (Categories A&ndash;G)
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/problems"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <BookOpen className="size-3.5" />
              <span>14 Patterns</span>
            </Link>
            <Link
              href="/solve/two-sum-index-lookup"
              className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-brand)] px-3 py-1 text-xs font-semibold text-white"
            >
              <Code2 className="size-3.5" />
              <span>Open Workbench</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-4 sm:p-6">
        <LazyAnimationLab />
      </main>
    </div>
  );
}
