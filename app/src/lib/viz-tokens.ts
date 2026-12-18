import tokensJson from "./tokens.json";

export type ThemeMode = "light" | "dark";
export type ThemeColorTokens = typeof tokensJson.light;

export const THEME_TOKENS: Record<ThemeMode, ThemeColorTokens> = {
  light: tokensJson.light,
  dark: tokensJson.dark,
};

export const SEMANTIC_MARKERS = tokensJson.semantics;

export function getVizThemePalette(theme: ThemeMode): ThemeColorTokens {
  return theme === "dark" ? THEME_TOKENS.dark : THEME_TOKENS.light;
}

export const STUDIO_SWATCH_PRESETS = [
  { id: "cobalt", label: "Precision Cobalt", hex: tokensJson.light.accentPrimary, darkHex: tokensJson.dark.accentPrimary },
  { id: "emerald", label: "Verified Emerald", hex: tokensJson.light.accentSuccess, darkHex: tokensJson.dark.accentSuccess },
  { id: "amber", label: "Kinetic Amber", hex: tokensJson.light.accentCompare, darkHex: tokensJson.dark.accentCompare },
  { id: "teal", label: "Heap Teal", hex: tokensJson.light.accentMemory, darkHex: tokensJson.dark.accentMemory },
  { id: "violet", label: "Latency Violet", hex: tokensJson.light.accentLatency, darkHex: tokensJson.dark.accentLatency },
] as const;

/**
 * Generates CSS custom property declarations for Blueprint Porcelain (light) & Nocturnal Obsidian (dark)
 * directly from `tokens.json` so Canvas, SVG, Three.js, and CSS share one verified palette.
 */
export function buildCssVarBlock(mode: ThemeMode): Record<string, string> {
  const t = THEME_TOKENS[mode];
  return {
    "--bg-canvas": t.bgCanvas,
    "--bg-surface": t.bgSurface,
    "--bg-panel": t.bgSurface,
    "--bg-inset": t.bgInset,
    "--bg-elevated": t.bgElevated,
    "--ink-primary": t.inkPrimary,
    "--ink-secondary": t.inkSecondary,
    "--ink-muted": t.inkMuted,
    "--border-subtle": t.borderSubtle,
    "--border-hairline": t.borderSubtle,
    "--border-control": t.borderControl,
    "--border-strong": t.borderControl,
    "--accent-primary": t.accentPrimary,
    "--accent-primary-hover": t.accentPrimaryHover,
    "--accent-primary-ink": t.accentPrimaryInk,
    "--accent-brand": t.accentPrimary,
    "--accent-compare": t.accentCompare,
    "--accent-compare-ink": t.accentCompareInk,
    "--accent-success": t.accentSuccess,
    "--accent-success-cta": t.accentSuccessCta,
    "--accent-danger": t.accentDanger,
    "--accent-danger-ink": t.accentDangerInk,
    "--accent-memory": t.accentMemory,
    "--accent-latency": t.accentLatency,
    "--accent-water": t.accentWater,
    "--stage-bg": t.stageBg,
    "--stage-grid": t.stageGridStroke,
    "--shadow-tinted": t.shadowTinted,
    // Legacy compatibility aliases bound strictly to canonical tokens
    "--bg": t.bgCanvas,
    "--surface": t.bgSurface,
    "--surface-2": t.bgInset,
    "--ink": t.inkPrimary,
    "--ink-2": t.inkSecondary,
    "--line": t.borderSubtle,
    "--line-control": t.borderControl,
    "--ember": t.accentPrimary,
    "--ember-btn": t.accentPrimary,
    "--viz-ptr-a": t.accentPrimary,
    "--viz-compare": t.accentCompare,
    "--viz-done": t.accentSuccess,
    "--viz-done-btn": t.accentSuccessCta,
    "--viz-error": t.accentDanger,
    "--viz-muted": t.inkMuted,
  };
}
