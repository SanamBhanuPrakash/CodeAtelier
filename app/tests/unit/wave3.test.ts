import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import tokensJson from "../../src/lib/tokens.json";
import { THEME_TOKENS, buildCssVarBlock } from "../../src/lib/viz-tokens";
import { computeAnchoredPopoverPosition } from "../../src/lib/popover-position";
import { stripProseMarkers } from "../../src/components/ui/RichCodeProse";
import {
  VISUAL_ENGINES,
  VISUAL_ENGINE_CATEGORIES,
  findVisualEngine,
  normalizeVisualEngineId,
  recommendEngineForPattern,
} from "../../src/components/visuals/EngineRegistry";
import { ANIMATION_LAB_MODULES } from "../../src/lib/animation-curriculum";
import { CURATED_CATALOG_META } from "../../src/lib/curated-catalog";

function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = [r, g, b].map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

describe("Wave 3 Architectural Design System, 12-Lens Taxonomy & IA Contracts", () => {
  it("verifies tokens.json & viz-tokens meet WCAG 2.2 AA contrast in Light & Dark modes", () => {
    for (const mode of ["light", "dark"] as const) {
      const t = THEME_TOKENS[mode];
      expect(t).toBe(tokensJson[mode]);
      expect(contrastRatio(t.inkPrimary, t.bgCanvas)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(t.inkSecondary, t.bgSurface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.inkMuted, t.bgSurface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.accentPrimary, t.accentPrimaryInk)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.accentCompareInk, t.bgSurface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.accentDangerInk, t.bgSurface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.borderControl, t.bgSurface)).toBeGreaterThanOrEqual(3);

      const vars = buildCssVarBlock(mode);
      expect(vars["--bg-canvas"]).toBe(t.bgCanvas);
      expect(vars["--accent-primary"]).toBe(t.accentPrimary);
    }
  });

  it("enforces All 12 Lenses (4+3+5) with Isometric Flow CAD outside 3D Spatial", () => {
    expect(VISUAL_ENGINES).toHaveLength(12);
    expect(VISUAL_ENGINE_CATEGORIES.map((c) => c.count)).toEqual([4, 3, 5]);

    const paperCad = findVisualEngine("paper_cad");
    expect(paperCad.category).toBe("trace_visuals");
    expect(paperCad.group).toBe("2d_exact");
    expect(paperCad.shortLabel).toBe("Isometric Flow CAD");

    expect(normalizeVisualEngineId("diorama_3d_metal")).toBe("spatial_3d_memory");
    expect(normalizeVisualEngineId("isometric_cad")).toBe("paper_cad");
    expect(normalizeVisualEngineId("verlet_physics")).toBe("verlet_spring_graph");

    for (const tag of ["Two Pointers", "Trees", "Graphs", "Dynamic Programming", "Hash Map"]) {
      const rec = findVisualEngine(recommendEngineForPattern(tag));
      expect(rec.category).toBe("spatial_3d");
    }
  });

  it("clamps anchored popovers inside narrow 390px viewports with >= 12px margin", () => {
    const origWindow = globalThis.window;
    Object.defineProperty(globalThis, "window", {
      value: { innerWidth: 390, innerHeight: 844 },
      configurable: true,
    });
    try {
      const coords = computeAnchoredPopoverPosition(
        { top: 760, bottom: 796, left: 260, right: 382, width: 122, height: 36 } as DOMRect,
        356,
        440,
        12
      );
      expect(coords.left).toBeGreaterThanOrEqual(12);
      expect(coords.left + 356).toBeLessThanOrEqual(390 - 12);
      expect(coords.placement.startsWith("top")).toBe(true);
    } finally {
      Object.defineProperty(globalThis, "window", { value: origWindow, configurable: true });
    }
  });

  it("validates Studio Lab context-aware parameters and verified DSA problem links", () => {
    const slugSet = new Set(CURATED_CATALOG_META.map((m) => m.id));
    for (const mod of ANIMATION_LAB_MODULES) {
      expect(mod.supportedParams.length).toBeGreaterThan(0);
      expect(mod.relatedProblemIds.length).toBeGreaterThan(0);
      for (const rel of mod.relatedProblemIds) {
        expect(slugSet.has(rel.slug)).toBe(true);
      }
      if (mod.id === "glsl_shader") {
        expect(mod.supportedParams).not.toContain("gravity");
        expect(mod.supportedParams).not.toContain("stiffness");
      }
    }
  });

  it("strips raw markdown backticks and math delimiters cleanly via stripProseMarkers & ensures dead files are removed", () => {
    expect(stripProseMarkers("Store `nums[i]` in $O(N)$ time")).toBe("Store nums[i] in O(N) time");
    expect(fs.existsSync(path.join(process.cwd(), "src", "components", "ProblemExplainerStage.tsx"))).toBe(false);
    expect(fs.existsSync(path.join(process.cwd(), "src", "lib", "studio-pmrem.ts"))).toBe(false);
  });
});
