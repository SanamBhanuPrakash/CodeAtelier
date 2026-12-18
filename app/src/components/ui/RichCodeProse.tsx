"use client";

import React from "react";

export interface RichCodeProseProps {
  text: string;
  className?: string | undefined;
  highlightTokens?: string[] | undefined;
}

type Segment =
  | { kind: "text"; value: string }
  | { kind: "code"; value: string }
  | { kind: "math"; value: string };

const TOKEN_SPLIT_RE = /(`[^`]+`|\$[^$\n]+\$)/g;

function parseProseSegments(raw: string): Segment[] {
  if (!raw) return [];
  const parts = raw.split(TOKEN_SPLIT_RE);
  const out: Segment[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      out.push({ kind: "code", value: part.slice(1, -1) });
    } else if (part.startsWith("$") && part.endsWith("$") && part.length >= 3) {
      out.push({ kind: "math", value: part.slice(1, -1) });
    } else {
      out.push({ kind: "text", value: part });
    }
  }
  return out;
}

function renderWithRuleHighlights(text: string, highlightTokens: string[] | undefined): React.ReactNode {
  const clean = (highlightTokens ?? []).map((t) => t.trim()).filter((t) => t.length > 0);
  if (clean.length === 0) return text;
  const escaped = [...clean]
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "g");
  const pieces = text.split(re);
  return pieces.map((piece, i) =>
    clean.includes(piece) ? (
      <mark key={i} className="constraint-token-highlight">
        {piece}
      </mark>
    ) : (
      <React.Fragment key={i}>{piece}</React.Fragment>
    )
  );
}

/**
 * Formats markdown inline code (`...`) and inline complexity notation ($O(...)$)
 * into semantic inline chips with zero raw backticks or dollar signs exposed in UI prose.
 */
export function RichCodeProse({ text, className = "", highlightTokens }: RichCodeProseProps) {
  const segments = parseProseSegments(text);

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.kind === "code") {
          return (
            <code
              key={idx}
              className="mx-0.5 inline-block rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-[1px] font-mono-code text-[0.875em] font-medium text-[var(--ink-primary)] align-baseline"
            >
              {renderWithRuleHighlights(seg.value, highlightTokens)}
            </code>
          );
        }
        if (seg.kind === "math") {
          return (
            <var
              key={idx}
              className="mx-0.5 inline-block rounded bg-[var(--bg-inset)] px-1.5 py-[1px] font-mono-code text-[0.875em] not-italic font-semibold text-[var(--accent-primary)]"
            >
              {seg.value}
            </var>
          );
        }
        return (
          <React.Fragment key={idx}>
            {renderWithRuleHighlights(seg.value, highlightTokens)}
          </React.Fragment>
        );
      })}
    </span>
  );
}

/**
 * Plain-text helper stripping backticks & `$...$` markers for native `<title>`, `aria-label`, or tooltips.
 */
export function stripProseMarkers(raw: string): string {
  return raw.replace(/`([^`]+)`/g, "$1").replace(/\$([^$\n]+)\$/g, "$1");
}
