"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  Compass,
  Cpu,
  Layers,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
} from "lucide-react";
import { CodeAtelierLogo } from "@/components/ui/CodeAtelierLogo";
import { RichCodeProse } from "@/components/ui/RichCodeProse";
import { CURATED_CATALOG_META } from "@/lib/curated-catalog";
import { SEMANTIC_MARKERS, type ThemeMode } from "@/lib/viz-tokens";

const HEIGHTS = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] as const;

const PYTHON_SOURCE_LINES = [
  "def trap_rain_water(height: list[int]) -> int:",
  "    l, r = 0, len(height) - 1",
  "    l_max, r_max = height[l], height[r]",
  "    water = 0",
  "    while l < r:",
  "        if l_max < r_max:",
  "            l += 1",
  "            l_max = max(l_max, height[l])",
  "            water += l_max - height[l]",
  "        else:",
  "            r -= 1",
  "            r_max = max(r_max, height[r])",
  "            water += r_max - height[r]",
  "    return water",
] as const;

interface HeroTraceStep {
  step: number;
  label: string;
  l: number;
  r: number;
  leftMax: number;
  rightMax: number;
  totalWater: number;
  activeLine: number;
  activeSide: "init" | "L" | "R" | "done";
  trapped: readonly number[];
  addedCol: number | null;
  addedAmt: number;
  storyCaption: string;
  plainCaption: string;
}

const HERO_TRACE_STEPS: readonly HeroTraceStep[] = [
  {
    step: 1,
    label: "Seed Outer Calipers",
    l: 0,
    r: 11,
    leftMax: 0,
    rightMax: 1,
    totalWater: 0,
    activeLine: 3,
    activeSide: "init",
    trapped: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    addedCol: null,
    addedAmt: 0,
    storyCaption:
      "Place gauge [L] at index 0 (height 0) and gauge [R] at index 11 (height 1) to anchor both outer walls.",
    plainCaption:
      "Initialize pointers `l = 0`, `r = 11` with running boundary maxima `l_max = 0`, `r_max = 1`, `water = 0`.",
  },
  {
    step: 2,
    label: "Climb First Outer Rims",
    l: 1,
    r: 10,
    leftMax: 1,
    rightMax: 2,
    totalWater: 0,
    activeLine: 12,
    activeSide: "R",
    trapped: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    addedCol: null,
    addedAmt: 0,
    storyCaption:
      "Left climbs onto wall 1 (`l_max = 1`), then right steps onto wall 2 (`r_max = 2`). Both columns sit at their rim ceiling.",
    plainCaption:
      "Advance `l` to 1 (`l_max = 1`), then decrement `r` to 10 (`r_max = 2`). Zero water traps above outer peaks.",
  },
  {
    step: 3,
    label: "Trap +1 at Index 2",
    l: 2,
    r: 10,
    leftMax: 1,
    rightMax: 2,
    totalWater: 1,
    activeLine: 9,
    activeSide: "L",
    trapped: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    addedCol: 2,
    addedAmt: 1,
    storyCaption:
      "Because `l_max` (1) is lower than `r_max` (2), [L] steps into trough 2 (`height = 0`) and traps +1 unit.",
    plainCaption:
      "Condition `l_max < r_max` holds (`1 < 2`): move `l = 2` and add `l_max - height[2] = 1`. Total water is 1.",
  },
  {
    step: 4,
    label: "Raise Left Dam to 2",
    l: 3,
    r: 10,
    leftMax: 2,
    rightMax: 2,
    totalWater: 1,
    activeLine: 8,
    activeSide: "L",
    trapped: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    addedCol: null,
    addedAmt: 0,
    storyCaption:
      "[L] climbs onto wall 3 (`height = 2`), raising the left ceiling to 2. Both sides now stand equal at height 2.",
    plainCaption:
      "Step `l` to 3 (`height[3] = 2`): raise `l_max = max(1, 2) = 2`. Column depth is `2 - 2 = 0`.",
  },
  {
    step: 5,
    label: "Trap +1 from Right at 9",
    l: 3,
    r: 9,
    leftMax: 2,
    rightMax: 2,
    totalWater: 2,
    activeLine: 13,
    activeSide: "R",
    trapped: [0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0],
    addedCol: 9,
    addedAmt: 1,
    storyCaption:
      "With `l_max == r_max`, [R] steps inward to dip 9 (`height = 1`) and traps +1 unit beneath the 2-high right rim.",
    plainCaption:
      "Branch `else` runs (`2 < 2` is false): decrement `r = 9` and add `r_max - height[9] = 1`. Total water is 2.",
  },
  {
    step: 6,
    label: "Peak 7 Anchors, Trap at 4",
    l: 4,
    r: 7,
    leftMax: 2,
    rightMax: 3,
    totalWater: 3,
    activeLine: 9,
    activeSide: "L",
    trapped: [0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0],
    addedCol: 4,
    addedAmt: 1,
    storyCaption:
      "[R] reaches spire 7 (`r_max = 3`), proving right support; [L] steps to 4 (`height = 1`) and safely locks +1 unit.",
    plainCaption:
      "After `r` climbs peak 7 (`r_max = 3`), `l_max < r_max` moves `l` to 4 and traps `2 - 1 = 1` unit (total 3).",
  },
  {
    step: 7,
    label: "Deepest Basin at Index 5",
    l: 5,
    r: 7,
    leftMax: 2,
    rightMax: 3,
    totalWater: 5,
    activeLine: 9,
    activeSide: "L",
    trapped: [0, 0, 1, 0, 1, 2, 0, 0, 0, 1, 0, 0],
    addedCol: 5,
    addedAmt: 2,
    storyCaption:
      "[L] drops onto the valley floor at index 5 (`height = 0`). Left ceiling 2 holds +2 units beside spire 7.",
    plainCaption:
      "`l_max (2) < r_max (3)` advances `l` to 5 (`height[5] = 0`): add `2 - 0 = 2` units. Total water reaches 5.",
  },
  {
    step: 8,
    label: "Fill Index 6 & Converge (6)",
    l: 7,
    r: 7,
    leftMax: 3,
    rightMax: 3,
    totalWater: 6,
    activeLine: 14,
    activeSide: "done",
    trapped: [0, 0, 1, 0, 1, 2, 1, 0, 0, 1, 0, 0],
    addedCol: 6,
    addedAmt: 1,
    storyCaption:
      "Index 6 traps +1 unit before [L] meets [R] atop spire 7 (`l == r`). Total trapped volume: 6 units in one sweep.",
    plainCaption:
      "Column 6 adds `2 - 1 = 1` unit (`water = 6`), then `l` meets `r` at index 7 (`while l < r` exits) and returns `6` in $O(N)$ time, $O(1)$ space.",
  },
];

interface GoalCard {
  id: string;
  title: string;
  href: string;
  badge: string;
  description: string;
  icon: "compass" | "layers" | "cpu";
}

const FTUE_GOALS: readonly GoalCard[] = [
  {
    id: "interviews",
    title: "DSA Interviews",
    href: "/problems?goal=interviews",
    badge: "14 Canonical Tracks",
    description:
      "Master converging pointers, sliding windows, DP, and graphs with Probe-and-Catch counterexamples.",
    icon: "compass",
  },
  {
    id: "cs_fundamentals",
    title: "CS Foundations",
    href: "/problems?goal=cs_fundamentals",
    badge: "Memory & Control Flow",
    description:
      "Trace stdin buffers, prefix sums, LIFO stacks, and recursive call frames step-by-step.",
    icon: "layers",
  },
  {
    id: "graphics_3d",
    title: "3D & Shaders",
    href: "/problems?goal=graphics_3d",
    badge: "Spatial & GPU Studio",
    description:
      "Experiment with Three.js conductors, Verlet spring physics, and sandboxed GLSL fragment shaders.",
    icon: "cpu",
  },
];

const THEME_STORAGE_KEY = "codeatelier-theme";
const themeListeners = new Set<() => void>();

function readClientTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // Ignore storage restriction cleanly
  }
  const attr = document.documentElement.dataset.theme;
  if (attr === "dark" || attr === "light") return attr;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribeClientTheme(onStoreChange: () => void): () => void {
  themeListeners.add(onStoreChange);
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === THEME_STORAGE_KEY) onStoreChange();
  };
  const mo = new MutationObserver(() => onStoreChange());
  mo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  window.addEventListener("storage", onStorage);
  return () => {
    themeListeners.delete(onStoreChange);
    mo.disconnect();
    window.removeEventListener("storage", onStorage);
  };
}

export function LandingPage() {
  const [stepIdx, setStepIdx] = useState(2);
  const [voice, setVoice] = useState<"story" | "plain">("story");
  const [playing, setPlaying] = useState(false);
  const theme = useSyncExternalStore<ThemeMode>(
    subscribeClientTheme,
    readClientTheme,
    () => "light"
  );

  const activeStep = HERO_TRACE_STEPS[stepIdx] ?? HERO_TRACE_STEPS[0]!;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!playing) return;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const delayMs = reducedMotion ? 1300 : 950;

    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= HERO_TRACE_STEPS.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, delayMs);

    return () => window.clearInterval(timer);
  }, [playing]);

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage restriction cleanly
    }
    document.documentElement.dataset.theme = next;
    themeListeners.forEach((notify) => notify());
  };

  const handlePlayToggle = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (stepIdx >= HERO_TRACE_STEPS.length - 1) {
      setStepIdx(0);
    }
    setPlaying(true);
  };

  const handleStepBackward = () => {
    setPlaying(false);
    setStepIdx((prev) => Math.max(0, prev - 1));
  };

  const handleStepForward = () => {
    setPlaying(false);
    setStepIdx((prev) => Math.min(HERO_TRACE_STEPS.length - 1, prev + 1));
  };

  // Schematic SVG geometry constants (viewBox 492 x 204)
  const svgWidth = 492;
  const svgHeight = 204;
  const leftPad = 32;
  const colPitch = 36;
  const barWidth = 26;
  const baseY = 166;
  const unitH = 30;
  const pointersConverged = activeStep.l === activeStep.r;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)] overflow-x-hidden">
      {/* Single 48px Architectural Top Header */}
      <header className="sticky top-0 z-30 h-12 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-[36px] items-center rounded-md px-1 text-[var(--ink-primary)]"
          >
            <CodeAtelierLogo size={26} showWordmark />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-xs font-medium text-[var(--ink-secondary)] md:flex"
          >
            <Link
              href="/problems"
              className="py-1.5 transition-colors hover:text-[var(--ink-primary)]"
            >
              Problems
            </Link>
            <Link
              href="/learn"
              className="py-1.5 transition-colors hover:text-[var(--ink-primary)]"
            >
              Learn
            </Link>
            <Link
              href="/studio"
              className="py-1.5 transition-colors hover:text-[var(--ink-primary)]"
            >
              3D Graphics Studio
            </Link>
            <Link
              href="/solve/byop"
              className="py-1.5 transition-colors hover:text-[var(--ink-primary)]"
            >
              BYOP Debugger
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/problems"
              className="inline-flex min-h-[36px] items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-control)] md:hidden"
            >
              Problems
            </Link>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="btn-tactile inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>

            <Link
              href="/solve/trapping-rain-water-hard"
              className="btn-tactile inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 text-xs font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)]"
            >
              <span className="hidden sm:inline">Open Workbench</span>
              <span className="sm:hidden">Workbench</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:py-12">
        {/* Hero Composition + Live Two Pointers Micro-Lab */}
        <section
          aria-labelledby="hero-headline"
          className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10"
        >
          {/* Left Column: Crisp Value Proposition + Immediate Actions */}
          <div className="space-y-6 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 font-mono-code text-[11px] font-medium text-[var(--ink-secondary)]">
              <span
                className="inline-block size-2 rounded-full bg-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>Zero-Eval Browser WASM &bull; 6 Languages</span>
            </div>

            <h1
              id="hero-headline"
              className="font-display text-balance font-bold tracking-[-0.03em] text-[var(--ink-primary)]"
              style={{ fontSize: "clamp(30px, 4.2vw, 52px)", lineHeight: 1.08 }}
            >
              See algorithms execute inside live memory and space.
            </h1>

            <p className="font-reading text-[15px] leading-relaxed text-[var(--ink-secondary)] sm:text-base">
              CodeAtelier turns opaque code into synchronized step traces across Python, JavaScript,
              TypeScript, C++, Java, and Go — pairing Monaco editing with deterministic 2D schematics,
              memory maps, and demand-rendered 3D rigs.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/solve/trapping-rain-water-hard"
                className="btn-tactile inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)]"
              >
                <span>Start Live Trace</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>

              <Link
                href="/problems"
                className="btn-tactile inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
              >
                <span>Explore {CURATED_CATALOG_META.length} Problems</span>
              </Link>
            </div>

            <dl className="grid grid-cols-3 gap-4 border-t border-[var(--border-subtle)] pt-5">
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">Catalog</dt>
                <dd className="font-mono-code tabular-nums text-lg font-semibold text-[var(--ink-primary)]">
                  {CURATED_CATALOG_META.length} Tracks
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">Languages</dt>
                <dd className="font-mono-code tabular-nums text-lg font-semibold text-[var(--ink-primary)]">
                  6 Runtimes
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">Sandbox</dt>
                <dd className="font-mono-code tabular-nums text-lg font-semibold text-[var(--ink-primary)]">
                  0 Eval
                </dd>
              </div>
            </dl>
          </div>

          {/* Right Column: Instant Interactive Two Pointers Micro-Lab (`trap_rain_water`) */}
          <div className="lg:col-span-7">
            <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {/* Lab Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2.5 rounded-t-[9px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-code text-xs font-semibold text-[var(--ink-primary)]">
                    Two Pointers &bull; trap_rain_water([0,1,0,2,1,0,1,3,2,1,2,1])
                  </span>
                  <span className="font-mono-code tabular-nums rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                    Step {activeStep.step}/{HERO_TRACE_STEPS.length}
                  </span>
                </div>

                {/* Story | Plain Toggle */}
                <div
                  role="group"
                  aria-label="Explanation register"
                  className="inline-flex rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] p-0.5"
                >
                  {(["story", "plain"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setVoice(mode)}
                      aria-pressed={voice === mode}
                      className={`min-h-[28px] rounded px-2.5 text-xs font-semibold capitalize transition-colors ${
                        voice === mode
                          ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                          : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Main Stage: Synchronized SVG Schematic + Live Registers & Python Trace */}
              <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] md:grid-cols-12 md:divide-x md:divide-y-0">
                {/* Schematic SVG Stage */}
                <div className="blueprint-stage-paper p-3.5 md:col-span-7">
                  <svg
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    role="img"
                    aria-label={`Two Pointers elevation schematic at step ${activeStep.step} of ${HERO_TRACE_STEPS.length}: L at ${activeStep.l}, R at ${activeStep.r}, total water ${activeStep.totalWater}`}
                    className="h-auto w-full select-none"
                  >
                    {/* Horizontal Elevation Guide Rules */}
                    {[0, 1, 2, 3].map((level) => {
                      const y = baseY - level * unitH;
                      return (
                        <g key={level}>
                          <line
                            x1={leftPad - 6}
                            y1={y}
                            x2={leftPad + HEIGHTS.length * colPitch - 4}
                            y2={y}
                            stroke="var(--border-subtle)"
                            strokeWidth={level === 0 ? 1.5 : 1}
                            strokeDasharray={level === 0 ? undefined : "3 3"}
                          />
                          <text
                            x={leftPad - 12}
                            y={y + 3.5}
                            textAnchor="end"
                            className="font-mono-code tabular-nums"
                            fontSize="10"
                            fill="var(--ink-muted)"
                          >
                            {level}
                          </text>
                        </g>
                      );
                    })}

                    {/* Running Left & Right Dam Ceiling Dashed Guides */}
                    {activeStep.leftMax > 0 ? (
                      <line
                        x1={leftPad}
                        y1={baseY - activeStep.leftMax * unitH}
                        x2={leftPad + activeStep.l * colPitch + barWidth}
                        y2={baseY - activeStep.leftMax * unitH}
                        stroke="var(--accent-primary)"
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                        opacity="0.85"
                      />
                    ) : null}

                    {activeStep.rightMax > 0 ? (
                      <line
                        x1={leftPad + activeStep.r * colPitch}
                        y1={baseY - activeStep.rightMax * unitH}
                        x2={leftPad + (HEIGHTS.length - 1) * colPitch + barWidth}
                        y2={baseY - activeStep.rightMax * unitH}
                        stroke="var(--accent-compare)"
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                        opacity="0.85"
                      />
                    ) : null}

                    {/* Elevation Bars & Trapped Rainwater Cells */}
                    {HEIGHTS.map((h, idx) => {
                      const x = leftPad + idx * colPitch;
                      const barH = h * unitH;
                      const barY = baseY - barH;
                      const waterUnits = activeStep.trapped[idx] ?? 0;
                      const waterH = waterUnits * unitH;
                      const waterY = barY - waterH;
                      const isL = idx === activeStep.l;
                      const isR = idx === activeStep.r;
                      const isNewlyFilled = activeStep.addedCol === idx;

                      return (
                        <g key={idx}>
                          {/* Trapped Water Column */}
                          {waterUnits > 0 ? (
                            <g>
                              <rect
                                x={x}
                                y={waterY}
                                width={barWidth}
                                height={waterH}
                                rx="2"
                                fill="var(--accent-water)"
                                fillOpacity={isNewlyFilled ? 0.34 : 0.22}
                                stroke="var(--accent-water)"
                                strokeWidth={isNewlyFilled ? 1.8 : 1}
                              />
                              <line
                                x1={x + 2}
                                y1={waterY + 2}
                                x2={x + barWidth - 2}
                                y2={waterY + 2}
                                stroke="var(--accent-water)"
                                strokeWidth="1.5"
                              />
                              <text
                                x={x + barWidth / 2}
                                y={waterY + waterH / 2 + 3.5}
                                textAnchor="middle"
                                className="font-mono-code tabular-nums font-semibold"
                                fontSize="10"
                                fill="var(--ink-primary)"
                              >
                                {SEMANTIC_MARKERS.water.glyph}
                                {waterUnits}
                              </text>
                            </g>
                          ) : null}

                          {/* Solid Terrain Column */}
                          {h > 0 ? (
                            <rect
                              x={x}
                              y={barY}
                              width={barWidth}
                              height={barH}
                              rx="2"
                              fill="var(--bg-surface)"
                              stroke={
                                isL
                                  ? "var(--accent-primary)"
                                  : isR
                                    ? "var(--accent-compare)"
                                    : "var(--border-control)"
                              }
                              strokeWidth={isL || isR ? 2 : 1.25}
                            />
                          ) : (
                            <line
                              x1={x}
                              y1={baseY}
                              x2={x + barWidth}
                              y2={baseY}
                              stroke={
                                isL
                                  ? "var(--accent-primary)"
                                  : isR
                                    ? "var(--accent-compare)"
                                    : "var(--border-control)"
                              }
                              strokeWidth="2.5"
                            />
                          )}

                          {/* Index Tick Label */}
                          <text
                            x={x + barWidth / 2}
                            y={baseY + 14}
                            textAnchor="middle"
                            className="font-mono-code tabular-nums"
                            fontSize="10"
                            fontWeight={isL || isR ? 700 : 500}
                            fill={
                              isL
                                ? "var(--accent-primary)"
                                : isR
                                  ? "var(--accent-compare-ink)"
                                  : "var(--ink-muted)"
                            }
                          >
                            {idx}
                          </text>
                        </g>
                      );
                    })}

                    {/* Non-Color Pointer Markers: ◆ [L] & ▲ [R] */}
                    {(() => {
                      const lx = leftPad + activeStep.l * colPitch + barWidth / 2;
                      const rx = leftPad + activeStep.r * colPitch + barWidth / 2;
                      const lTop = baseY - (HEIGHTS[activeStep.l] ?? 0) * unitH - (activeStep.trapped[activeStep.l] ?? 0) * unitH;
                      const rTop = baseY - (HEIGHTS[activeStep.r] ?? 0) * unitH - (activeStep.trapped[activeStep.r] ?? 0) * unitH;
                      const lLabelY = pointersConverged ? 16 : 20;
                      const rLabelY = pointersConverged ? 38 : 20;

                      return (
                        <g>
                          {/* Pointer L Stem & Badge */}
                          <line
                            x1={lx}
                            y1={lLabelY + 9}
                            x2={lx}
                            y2={Math.max(lLabelY + 12, lTop - 4)}
                            stroke="var(--accent-primary)"
                            strokeWidth="1.5"
                            strokeDasharray="2 2"
                          />
                          <rect
                            x={lx - 21}
                            y={lLabelY - 11}
                            width="42"
                            height="18"
                            rx="4"
                            fill="var(--accent-primary)"
                          />
                          <text
                            x={lx}
                            y={lLabelY + 1.5}
                            textAnchor="middle"
                            className="font-mono-code font-bold"
                            fontSize="10"
                            fill="var(--accent-primary-ink)"
                          >
                            {SEMANTIC_MARKERS.pointerL.glyph} [L]
                          </text>

                          {/* Pointer R Stem & Badge */}
                          <line
                            x1={rx}
                            y1={rLabelY + 9}
                            x2={rx}
                            y2={Math.max(rLabelY + 12, rTop - 4)}
                            stroke="var(--accent-compare)"
                            strokeWidth="1.5"
                            strokeDasharray="2 2"
                          />
                          <rect
                            x={rx - 21}
                            y={rLabelY - 11}
                            width="42"
                            height="18"
                            rx="4"
                            fill="var(--bg-surface)"
                            stroke="var(--accent-compare)"
                            strokeWidth="1.5"
                          />
                          <text
                            x={rx}
                            y={rLabelY + 1.5}
                            textAnchor="middle"
                            className="font-mono-code font-bold"
                            fontSize="10"
                            fill="var(--accent-compare-ink)"
                          >
                            {SEMANTIC_MARKERS.pointerR.glyph} [R]
                          </text>
                        </g>
                      );
                    })()}

                    {/* Bottom Legend */}
                    <text
                      x={leftPad}
                      y={svgHeight - 8}
                      className="font-mono-code"
                      fontSize="10"
                      fill="var(--ink-muted)"
                    >
                      idx 0..11 &bull; {SEMANTIC_MARKERS.water.glyph} water = {activeStep.totalWater} units
                    </text>
                  </svg>

                  {/* Live Local Registers Strip */}
                  <div className="mt-2 grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2.5 font-mono-code text-[11px] tabular-nums">
                    <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1">
                      <span className="text-[var(--ink-muted)]">leftMax </span>
                      <strong className="text-[var(--accent-primary)]">{activeStep.leftMax}</strong>
                    </div>
                    <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1">
                      <span className="text-[var(--ink-muted)]">rightMax </span>
                      <strong className="text-[var(--accent-compare-ink)]">{activeStep.rightMax}</strong>
                    </div>
                    <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1">
                      <span className="text-[var(--ink-muted)]">totalWater </span>
                      <strong className="text-[var(--accent-water)]">{activeStep.totalWater}</strong>
                    </div>
                  </div>
                </div>

                {/* Synchronized Monospace Python Trace (Zero Ligatures) */}
                <div className="bg-[var(--bg-surface)] p-3 md:col-span-5 flex flex-col justify-between">
                  <div>
                    <div className="mb-2 flex items-center justify-between text-[11px] font-mono-code text-[var(--ink-muted)]">
                      <span>trap_rain_water.py</span>
                      <span className="tabular-nums">line {activeStep.activeLine}</span>
                    </div>
                    <div
                      tabIndex={0}
                      role="region"
                      className="font-mono-code rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] py-1.5 text-[11px] leading-[1.55] overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                      aria-label="Synchronized Python source lines"
                    >
                      {PYTHON_SOURCE_LINES.map((src, idx) => {
                        const lineNo = idx + 1;
                        const active = lineNo === activeStep.activeLine;
                        return (
                          <div
                            key={lineNo}
                            className={`flex items-center gap-2 px-2 py-[1px] ${
                              active
                                ? "bg-[var(--ember-soft)] border-l-2 border-[var(--accent-primary)] font-semibold text-[var(--ink-primary)]"
                                : "border-l-2 border-transparent text-[var(--ink-secondary)]"
                            }`}
                          >
                            <span className="w-4 shrink-0 select-none text-right tabular-nums text-[var(--ink-muted)]">
                              {lineNo}
                            </span>
                            <span className="whitespace-pre">{src}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Pointer Register Pill */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 font-mono-code text-[11px] tabular-nums text-[var(--ink-secondary)]">
                    <span>
                      <strong className="text-[var(--accent-primary)]">
                        {SEMANTIC_MARKERS.pointerL.glyph} L={activeStep.l}
                      </strong>{" "}
                      &bull;{" "}
                      <strong className="text-[var(--accent-compare-ink)]">
                        {SEMANTIC_MARKERS.pointerR.glyph} R={activeStep.r}
                      </strong>
                    </span>
                    <span className="font-semibold text-[var(--accent-success-ink)]">
                      {activeStep.addedAmt > 0
                        ? `+${activeStep.addedAmt} col[${activeStep.addedCol}]`
                        : activeStep.label}
                    </span>
                  </div>
                </div>
              </div>

              {/* Scrubber & Transport Controls */}
              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-3 space-y-2.5 rounded-b-[9px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleStepBackward}
                      disabled={stepIdx === 0}
                      aria-label="Prev step"
                      className="btn-tactile inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <ChevronLeft className="size-3.5" aria-hidden="true" />
                      <span>Prev</span>
                    </button>

                    <button
                      type="button"
                      onClick={handlePlayToggle}
                      aria-label={
                        playing
                          ? "Pause trace playback"
                          : stepIdx >= HERO_TRACE_STEPS.length - 1
                            ? "Replay trace playback"
                            : "Play trace playback"
                      }
                      className="btn-tactile inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
                    >
                      {playing ? (
                        <>
                          <Pause className="size-3.5" aria-hidden="true" />
                          <span>Pause</span>
                        </>
                      ) : stepIdx >= HERO_TRACE_STEPS.length - 1 ? (
                        <>
                          <RotateCcw className="size-3.5" aria-hidden="true" />
                          <span>Replay</span>
                        </>
                      ) : (
                        <>
                          <Play className="size-3.5" aria-hidden="true" />
                          <span>Play</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleStepForward}
                      disabled={stepIdx >= HERO_TRACE_STEPS.length - 1}
                      className="btn-tactile inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 text-xs font-semibold text-[var(--accent-primary-ink)] hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <span>Step Forward</span>
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Direct Step 1..8 Chips */}
                  <div
                    role="group"
                    aria-label="Jump to trace step"
                    className="flex flex-wrap items-center gap-1"
                  >
                    {HERO_TRACE_STEPS.map((s, idx) => (
                      <button
                        key={s.step}
                        type="button"
                        onClick={() => {
                          setPlaying(false);
                          setStepIdx(idx);
                        }}
                        aria-label={`Step ${s.step}`}
                        aria-pressed={stepIdx === idx}
                        className={`font-mono-code tabular-nums h-7 min-w-[28px] rounded px-1.5 text-[11px] font-semibold transition-colors ${
                          stepIdx === idx
                            ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                            : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                        }`}
                      >
                        {s.step}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Continuous Range Scrubber */}
                <div className="flex items-center gap-3">
                  <label htmlFor="hero-step-slider" className="sr-only">
                    Trace step scrubber
                  </label>
                  <input
                    id="hero-step-slider"
                    type="range"
                    min={0}
                    max={HERO_TRACE_STEPS.length - 1}
                    value={stepIdx}
                    onChange={(e) => {
                      setPlaying(false);
                      setStepIdx(Number(e.target.value));
                    }}
                    className="h-2 w-full cursor-pointer accent-[var(--accent-primary)]"
                  />
                </div>

                {/* Synchronized Voice Narration */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  <p className="max-w-[65ch]">
                    <strong className="text-[var(--ink-primary)]">{activeStep.label}: </strong>
                    <RichCodeProse
                      text={voice === "story" ? activeStep.storyCaption : activeStep.plainCaption}
                    />
                  </p>
                  <Link
                    href="/solve/trapping-rain-water-hard"
                    className="font-mono-code shrink-0 text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    Open in Full Workbench &rarr;
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Goal FTUE Router */}
        <section aria-labelledby="ftue-router-heading" className="mt-12 border-t border-[var(--border-subtle)] pt-8">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="ftue-router-heading"
              className="font-display text-lg font-semibold tracking-tight text-[var(--ink-primary)]"
            >
              Choose your starting track
            </h2>
            <span className="text-xs text-[var(--ink-muted)]">
              No sign-up required &bull; Progress persists locally in IndexedDB
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {FTUE_GOALS.map((goal) => (
              <Link
                key={goal.id}
                href={goal.href}
                className="group flex flex-col justify-between rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-colors hover:border-[var(--border-control)]"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex size-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--accent-primary)]">
                      {goal.icon === "compass" ? (
                        <Compass className="size-4" aria-hidden="true" />
                      ) : goal.icon === "layers" ? (
                        <Layers className="size-4" aria-hidden="true" />
                      ) : (
                        <Cpu className="size-4" aria-hidden="true" />
                      )}
                    </span>
                    <span className="font-mono-code rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                      {goal.badge}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold tracking-tight text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)]">
                    {goal.title}
                  </h3>

                  <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                    {goal.description}
                  </p>
                </div>

                <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)]">
                  <span>Enter track</span>
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-5 text-xs text-[var(--ink-secondary)] sm:px-6">
          <div className="flex items-center gap-2">
            <CodeAtelierLogo size={20} showWordmark={false} />
            <span>&copy; {new Date().getFullYear()} CodeAtelier &mdash; Local-first algorithm &amp; 3D workbench.</span>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-5">
            <Link href="/problems" className="hover:text-[var(--ink-primary)]">
              14-Pattern Hub
            </Link>
            <Link href="/studio" className="hover:text-[var(--ink-primary)]">
              Graphics &amp; Shader Lab
            </Link>
            <Link href="/notices" className="hover:text-[var(--ink-primary)]">
              Open-Source Notices
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
