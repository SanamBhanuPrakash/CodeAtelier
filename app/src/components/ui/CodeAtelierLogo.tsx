import React from "react";

export interface CodeAtelierLogoProps {
  size?: number | undefined;
  showWordmark?: boolean | undefined;
  className?: string | undefined;
}

/**
 * Custom geometric isometric drafted prism + execution chevron monogram for CodeAtelier.
 * Renders cleanly at 16px favicon scale and 32px header scale with zero raster blur.
 */
export function CodeAtelierLogo({ size = 28, showWordmark = true, className = "" }: CodeAtelierLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="29"
          height="29"
          rx="7.5"
          fill="var(--bg-surface)"
          stroke="var(--border-control)"
          strokeWidth="1.5"
        />
        {/* Isometric stepped datum block */}
        <path
          d="M16 6.2L24.5 11V20.8L16 25.6L7.5 20.8V11L16 6.2Z"
          fill="var(--bg-inset)"
          stroke="var(--accent-primary)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Inner code trace chevron */}
        <path
          d="M13 13.5L10.3 16L13 18.5M19 13.5L21.7 16L19 18.5M17.1 12.2L14.9 19.8"
          stroke="var(--ink-primary)"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Amber compare kinetic node at apex */}
        <circle cx="16" cy="6.4" r="2.1" fill="var(--accent-compare)" />
      </svg>
      {showWordmark ? (
        <span className="font-display text-[15px] font-bold tracking-tight text-[var(--ink-primary)]">
          CodeAtelier
        </span>
      ) : null}
    </span>
  );
}
