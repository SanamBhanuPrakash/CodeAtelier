"use client";

import React from "react";
import { Info } from "lucide-react";
import type { ExplanationDepth } from "@/lib/explanation-engine";
import { RichCodeProse } from "@/components/ui/RichCodeProse";

export interface VisualExplanationFooterProps {
  title: string;
  depth?: ExplanationDepth | undefined;
  voice?: "story" | "plain" | undefined;
  whatPlain: string;
  whatStory?: string | undefined;
  liveMetricLabel?: string | undefined;
  liveMetricValue?: string | undefined;
  whyThisViewHelps?: string | undefined;
  deepNote?: string | undefined;
  beginnerTip?: string | undefined;
  testId?: string | undefined;
}

/**
 * Shared synchronized explanation strip rendered below 3D, CAD, Physics, and Bus stages.
 * Guarantees crisp WCAG 2.2 AA contrast in both Blueprint Porcelain (light) and Nocturnal Obsidian (dark)
 * while adapting phrasing to the learner's active Voice (`Story` / `Plain`) and Depth (`Beginner` / `Standard` / `Deep`).
 */
export function VisualExplanationFooter({
  title,
  depth = "standard",
  voice = "plain",
  whatPlain,
  whatStory,
  liveMetricLabel,
  liveMetricValue,
  whyThisViewHelps,
  deepNote,
  beginnerTip,
  testId,
}: VisualExplanationFooterProps) {
  const mainText = voice === "story" && whatStory ? whatStory : whatPlain;
  const secondaryText =
    depth === "beginner"
      ? beginnerTip ?? whyThisViewHelps
      : depth === "deep"
        ? deepNote ?? whyThisViewHelps
        : whyThisViewHelps;

  return (
    <div
      data-testid={testId ?? "visual-explanation-footer"}
      className="border-t border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs leading-relaxed text-[var(--ink-primary)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
          <Info className="size-3 shrink-0" aria-hidden="true" />
          <span>{title}</span>
          <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 text-[9px] text-[var(--ink-muted)]">
            {depth}
          </span>
        </div>
        {liveMetricLabel && liveMetricValue ? (
          <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-primary)] tabular-nums">
            <span className="text-[var(--ink-muted)]">{liveMetricLabel}: </span>
            {liveMetricValue}
          </span>
        ) : null}
      </div>

      <p className="text-[12px] leading-snug text-[var(--ink-primary)]">
        <RichCodeProse text={mainText} />
      </p>

      {secondaryText ? (
        <p className="mt-1 text-[11px] leading-snug text-[var(--ink-secondary)]">
          <strong className="font-semibold text-[var(--ink-primary)]">
            {depth === "beginner"
              ? "Beginner tip: "
              : depth === "deep"
                ? "Under the hood: "
                : "Why this view helps: "}
          </strong>
          <RichCodeProse text={secondaryText} />
        </p>
      ) : null}
    </div>
  );
}
