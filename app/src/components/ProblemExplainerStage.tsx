"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  Box,
  Download,
  Film,
  Layers,
  Network,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { WorkbenchProblem } from "@/lib/schemas";
import { formatTaggedPyValue } from "@/lib/py-format";
import { PlaybackClock } from "@/lib/playback-clock";
import {
  buildStudioEnvironment,
  createChamferSlabGeometry,
  createConductorMaterial,
  createContactShadowMesh,
} from "@/lib/studio-pmrem";
import { webglContextPool } from "@/lib/webgl-context-pool";
import { PaperCadExplainer } from "./visuals/PaperCadExplainer";
import { ParticleAlgoStage } from "./visuals/ParticleAlgoStage";
import { ProtocolNetworkStage } from "./visuals/ProtocolNetworkStage";
import type { VoiceMode } from "./VisualInspector";

export type ExplainerMode = "2d" | "particle" | "cad" | "network" | "3d" | "video";

export interface ProblemExplainerStageProps {
  problem: WorkbenchProblem;
  voice: VoiceMode;
  theme?: "light" | "dark" | undefined;
}

interface BeatSpec {
  id: string;
  title: string;
  plainCaption: string;
  storyCaption: string;
  activeIndices: number[];
  highlightPair?: [number, number] | undefined;
  mapSnapshot: Array<[string, string]>;
  targetBadge: string;
}

function extractSampleItems(problem: WorkbenchProblem): {
  items: string[];
  targetText: string;
  expectedText: string;
} {
  const ex = problem.examples[0];
  if (!ex) {
    return {
      items: ["2", "7", "11", "15"],
      targetText: "target = 9",
      expectedText: "[0, 1]",
    };
  }
  const first = ex.input[0];
  let items: string[] = [];
  if (typeof first === "string") {
    items = Array.from(first.slice(0, 10));
  } else if (
    first &&
    typeof first === "object" &&
    "__pyType" in first &&
    (first.__pyType === "list" || first.__pyType === "tuple")
  ) {
    items = first.items.slice(0, 10).map((it) => formatTaggedPyValue(it));
  } else if (Array.isArray(first)) {
    items = (first as unknown[]).slice(0, 10).map((it) => String(it));
  } else {
    items = [formatTaggedPyValue(first ?? 0)];
  }
  if (items.length === 0) items = ["0"];

  const second = ex.input.length > 1 ? `target = ${formatTaggedPyValue(ex.input[1]!)}` : problem.patternTag;
  const expectedText = formatTaggedPyValue(ex.expected);
  return { items, targetText: second, expectedText };
}

function buildStoryboard(problem: WorkbenchProblem): {
  items: string[];
  targetText: string;
  expectedText: string;
  beats: BeatSpec[];
} {
  const { items, targetText, expectedText } = extractSampleItems(problem);
  const trap = problem.asked?.hiddenRules[0];
  const midIdx = Math.min(items.length - 1, 1);
  const bestTime = problem.solutions.find((s) => s.level === "best")?.complexity.time ?? "O(N)";
  const lowerPattern = problem.patternTag.toLowerCase();

  let actionDesc = `look up state in ${problem.patternTag} in ${bestTime}`;
  if (lowerPattern.includes("window")) {
    actionDesc = `expand right edge and shrink left edge whenever constraint breaks (${bestTime})`;
  } else if (lowerPattern.includes("pointer")) {
    actionDesc = `steer converging calipers L and R across bounds in ${bestTime}`;
  } else if (lowerPattern.includes("stack")) {
    actionDesc = `push unresolved items onto LIFO stack and pop immediately on match`;
  } else if (lowerPattern.includes("binary")) {
    actionDesc = `discard half the sorted search space every midpoint check in ${bestTime}`;
  } else if (lowerPattern.includes("tree") || lowerPattern.includes("graph")) {
    actionDesc = `traverse nodes depth-first / level-by-level while marking visited state`;
  } else if (lowerPattern.includes("dp") || lowerPattern.includes("interval")) {
    actionDesc = `transition state from prior subproblems into optimal DP recurrence (${bestTime})`;
  }

  const beats: BeatSpec[] = [
    {
      id: "b1",
      title: "1. Read Input Shape",
      plainCaption: `Inspect ${items.length} elements (${items.join(", ")}) with goal: ${targetText}.`,
      storyCaption: `Open all ${items.length} indexed slots (${items.join(", ")}) while keeping ${targetText} clipped beside you.`,
      activeIndices: [0],
      mapSnapshot: items[0] ? [[items[0], "idx 0"]] : [],
      targetBadge: targetText,
    },
    {
      id: "b2",
      title: "2. Avoid the Hidden Trap",
      plainCaption: trap ? `${trap.clause}: ${trap.plainExplain}` : "Watch edge bounds, duplicates, and return type format.",
      storyCaption: trap ? `${trap.clause}: ${trap.storyExplain}` : "Never double-count the same locker twice or mix index with value.",
      activeIndices: [0, midIdx],
      mapSnapshot: items.slice(0, 2).map((val, i) => [val, `idx ${i}`]),
      targetBadge: "Constraint Gate",
    },
    {
      id: "b3",
      title: `3. Optimal ${bestTime} Mechanics`,
      plainCaption: `Instead of brute scanning, ${actionDesc}.`,
      storyCaption: `Skip quadratic checks — ${actionDesc}.`,
      activeIndices: [0, midIdx],
      highlightPair: [0, midIdx],
      mapSnapshot: items.slice(0, 3).map((val, i) => [val, `idx ${i}`]),
      targetBadge: `${bestTime} Pattern`,
    },
    {
      id: "b4",
      title: "4. Emit Verified Result",
      plainCaption: `Condition satisfied -> return ${expectedText}. Every hidden invariant holds.`,
      storyCaption: `Verified output locked: ${expectedText}. Ready to code or trace live.`,
      activeIndices: [0, midIdx],
      highlightPair: [0, midIdx],
      mapSnapshot: items.slice(0, 3).map((val, i) => [val, `idx ${i}`]),
      targetBadge: `Out: ${expectedText}`,
    },
  ];

  return { items, targetText, expectedText, beats };
}

/**
 * Embedded Problem Statement Explainer (`2D Visual | Particle | Paper-CAD | Packet Net | 3D Scene | Video`).
 * Visualizes what a problem asks before coding, with pooled WebGL recovery, zero 60Hz React churn, and full .webm capture.
 */
export function ProblemExplainerStage({
  problem,
  voice,
  theme = "light",
}: ProblemExplainerStageProps) {
  const [mode, setMode] = useState<ExplainerMode>("2d");
  const [beatIdx, setBeatIdx] = useState(0);
  const [playing2d, setPlaying2d] = useState(false);

  // 3D persistent & pooled refs
  const threeHostRef = useRef<HTMLDivElement | null>(null);
  const threeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const beatIdxRef = useRef(0);
  const [threeLost, setThreeLost] = useState(false);
  const [threeRestoreEpoch, setThreeRestoreEpoch] = useState(0);

  // Video Explainer refs (decoupled from React 60Hz state updates!)
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const clockRef = useRef<PlaybackClock | null>(null);
  const scrubberRef = useRef<HTMLInputElement | null>(null);
  const progressLabelRef = useRef<HTMLSpanElement | null>(null);
  const lastChapterRef = useRef<number>(-1);
  const lastSpokenChapterRef = useRef<number>(-1);
  const recFinishCbRef = useRef<(() => void) | null>(null);

  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoSpeed, setVideoSpeed] = useState<1 | 1.5 | 2>(1);
  const [speakVoice, setSpeakVoice] = useState(false);
  const [recordingWebm, setRecordingWebm] = useState(false);
  const [videoNotice, setVideoNotice] = useState<string | null>(null);

  const story = useMemo(() => buildStoryboard(problem), [problem]);
  const safeBeat = story.beats[beatIdx % story.beats.length] ?? story.beats[0]!;
  const patternLower = problem.patternTag.toLowerCase();

  useEffect(() => {
    lastSpokenChapterRef.current = -1;
    lastChapterRef.current = -1;
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    beatIdxRef.current = beatIdx;
  }, [beatIdx]);

  // 2D / Particle / Packet Net auto-step timer
  useEffect(() => {
    if (!playing2d || (mode !== "2d" && mode !== "particle" && mode !== "network")) return;
    const t = window.setInterval(() => {
      setBeatIdx((prev) => (prev + 1) % story.beats.length);
    }, 1900);
    return () => window.clearInterval(t);
  }, [playing2d, mode, story.beats.length]);

  // Pooled 3D Concept Diorama (mounted strictly during `mode === "3d"`, canvas stays mounted across context loss)
  useEffect(() => {
    if (mode !== "3d") return;
    const host = threeHostRef.current;
    const canvas = threeCanvasRef.current;
    if (!host || !canvas) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
      const id = window.setTimeout(() => setThreeLost(true), 0);
      return () => window.clearTimeout(id);
    }

    const width = Math.max(280, host.clientWidth);
    const height = 210;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme === "dark" ? "#0b1120" : "#e9e3d5");
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 3.1, 6.8);
    camera.lookAt(0, 0.4, 0);

    const lease = webglContextPool.acquire({
      canvas,
      ownerId: "explainer_3d",
      onContextLost: () => setThreeLost(true),
      onContextRestored: () => {
        setThreeLost(false);
        setThreeRestoreEpoch((n) => n + 1);
      },
      onResize: (rw, rh, dpr) => {
        if (!renderer) return;
        const safeW = Math.max(200, rw);
        const safeH = Math.max(180, rh);
        renderer.setPixelRatio(dpr);
        renderer.setSize(safeW, safeH, false);
        camera.aspect = safeW / safeH;
        camera.updateProjectionMatrix();
      },
    });

    renderer.setPixelRatio(lease.getDpr());
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;

    const studio = buildStudioEnvironment(renderer, theme);
    scene.environment = studio.envMap;

    const key = new THREE.DirectionalLight("#fff7ed", 2.1);
    key.position.set(-4, 7, 5);
    key.castShadow = true;
    scene.add(key);
    scene.add(new THREE.HemisphereLight("#93c5fd", "#1e293b", 0.45));

    const disposables: Array<{ dispose: () => void }> = [];
    const steel = createConductorMaterial("steel", studio.envMap, 0.24, studio.grainMap);
    const brass = createConductorMaterial("brass", studio.envMap, 0.15, studio.grainMap);
    const copper = createConductorMaterial("copper", studio.envMap, 0.14, studio.grainMap);
    const obsidian = createConductorMaterial("obsidian", studio.envMap, 0.4, studio.grainMap);
    disposables.push(steel, brass, copper, obsidian);

    const benchGeo = createChamferSlabGeometry(6.8, 0.16, 2.8, 0.03);
    const bench = new THREE.Mesh(benchGeo, obsidian);
    bench.position.set(0, -0.15, 0);
    bench.receiveShadow = true;
    scene.add(bench);
    disposables.push(benchGeo);

    const count = Math.max(1, story.items.length);
    const stepX = Math.min(0.86, 5.4 / count);
    const startX = -((count - 1) * stepX) / 2;
    const itemMeshes: THREE.Mesh[] = [];

    for (let i = 0; i < count; i += 1) {
      const raw = story.items[i] ?? "0";
      const parsed = Math.abs(Number(raw));
      const h = Number.isFinite(parsed) ? Math.min(1.5, Math.max(0.32, (parsed / 16) * 1.2 + 0.3)) : 0.68;
      const geo = createChamferSlabGeometry(stepX * 0.72, h, 0.65, 0.03);
      const mesh = new THREE.Mesh(geo, i === 0 ? brass : steel);
      mesh.position.set(startX + i * stepX, h / 2 - 0.05, 0);
      mesh.castShadow = true;
      scene.add(mesh);
      itemMeshes.push(mesh);
      const cs = createContactShadowMesh(stepX * 0.75, 0.7, studio.shadowMap);
      cs.position.set(mesh.position.x, -0.055, 0);
      scene.add(cs);
      disposables.push(geo, cs.geometry, cs.material as THREE.Material);
    }

    const pairEndIdx = Math.min(count - 1, 1);
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(startX, 0.85, 0),
      new THREE.Vector3((startX + startX + pairEndIdx * stepX) / 2, 1.75, 0.25),
      new THREE.Vector3(startX + pairEndIdx * stepX, 0.85, 0),
    ]);
    const archGeo = new THREE.TubeGeometry(archCurve, 28, 0.025, 8, false);
    const archMat = new THREE.MeshStandardMaterial({
      color: "#f59e0b",
      emissive: "#b45309",
      emissiveIntensity: 0.75,
    });
    const archMesh = new THREE.Mesh(archGeo, archMat);
    scene.add(archMesh);
    disposables.push(archGeo, archMat);

    let yawTarget = 0;
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      yawTarget = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 0.65;
    };
    const onLeave = () => {
      yawTarget = 0;
    };
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);

    let rafId: number | null = null;
    let lastTs = performance.now();
    let elapsed = 0;
    let curYaw = 0;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    const tick = (now: number) => {
      const dt = Math.min(1 / 30, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      if (!document.hidden) {
        if (!reduced) elapsed += dt;
        curYaw += (yawTarget - curYaw) * (1 - Math.exp(-6 * dt));
        const activeBeat = story.beats[beatIdxRef.current % story.beats.length];
        const activeSet = new Set(activeBeat?.activeIndices ?? [0]);

        itemMeshes.forEach((m, idx) => {
          const isAct = activeSet.has(idx);
          m.material = isAct ? (idx === 0 ? brass : copper) : steel;
          const lift = isAct && !reduced ? 0.14 + Math.sin(elapsed * 3.5 + idx) * 0.04 : 0;
          const baseH = (m.geometry.boundingBox ? m.geometry.boundingBox.max.y - m.geometry.boundingBox.min.y : 0.6) / 2;
          m.position.y = baseH - 0.05 + lift;
        });

        archMesh.visible = Boolean(activeBeat?.highlightPair);
        const angle = curYaw + (reduced ? 0 : Math.sin(elapsed * 0.45) * 0.18);
        camera.position.set(Math.sin(angle) * 6.8, 3.05, Math.cos(angle) * 6.8);
        camera.lookAt(0, 0.45, 0);
        renderer?.render(scene, camera);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      disposables.forEach((d) => d.dispose());
      studio.dispose();
      lease.release();
      try {
        renderer?.dispose();
      } catch {
        // ignore dispose
      }
    };
  }, [mode, story, theme, threeRestoreEpoch]);

  // Guided Video Explainer Renderer (zero 60Hz setState! Mutates progress bar ref cleanly)
  useEffect(() => {
    if (mode !== "video") return;
    const canvas = videoCanvasRef.current;
    if (!canvas) return;

    const clock = new PlaybackClock({ durationSec: 10, loop: true });
    clockRef.current = clock;
    clock.setSpeed(videoSpeed);

    const drawFrame = (progress: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = Math.max(280, canvas.clientWidth || 440);
      const cssH = 210;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = theme === "dark" ? "#0b1120" : "#111827";
      ctx.fillRect(0, 0, cssW, cssH);

      ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
      for (let gx = 16; gx < cssW; gx += 24) {
        for (let gy = 16; gy < cssH; gy += 24) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }

      const chap = Math.min(3, Math.floor(progress * 4));
      const localT = (progress * 4) % 1;
      const b = story.beats[chap] ?? story.beats[0]!;

      ctx.fillStyle = "rgba(245, 158, 11, 0.18)";
      ctx.fillRect(14, 12, 176, 22);
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 1;
      ctx.strokeRect(14, 12, 176, 22);
      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "left";
      ctx.fillText(`CH ${chap + 1}/4 • ${b.targetBadge}`, 22, 27);

      const items = story.items.slice(0, 7);
      const bw = Math.min(46, (cssW - 60) / Math.max(1, items.length) - 8);
      const totalW = items.length * (bw + 8) - 8;
      const sx = (cssW - totalW) / 2;
      const by = 64;

      items.forEach((lbl, idx) => {
        const x = sx + idx * (bw + 8);
        const isHit = b.activeIndices.includes(idx);
        const bounce = isHit ? -Math.sin(localT * Math.PI) * 8 : 0;

        ctx.fillStyle = isHit ? "#b83d00" : "#1e293b";
        ctx.fillRect(x, by + bounce, bw, 42);
        ctx.strokeStyle = isHit ? "#fbbf24" : "#334155";
        ctx.lineWidth = isHit ? 2 : 1;
        ctx.strokeRect(x, by + bounce, bw, 42);

        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 13px monospace";
        ctx.textAlign = "center";
        ctx.fillText(lbl, x + bw / 2, by + 26 + bounce);

        ctx.fillStyle = "#94a3b8";
        ctx.font = "10px monospace";
        ctx.fillText(`[${idx}]`, x + bw / 2, by + 56);
      });

      if (b.highlightPair) {
        const [pA, pB] = b.highlightPair;
        const x1 = sx + pA * (bw + 8) + bw / 2;
        const x2 = sx + pB * (bw + 8) + bw / 2;
        ctx.beginPath();
        ctx.strokeStyle = "#34d399";
        ctx.lineWidth = 2.5;
        ctx.moveTo(x1, by + 4);
        ctx.quadraticCurveTo((x1 + x2) / 2, by - 26 * localT, x2, by + 4);
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
      ctx.fillRect(14, cssH - 64, cssW - 28, 52);
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1;
      ctx.strokeRect(14, cssH - 64, cssW - 28, 52);

      ctx.textAlign = "left";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText(b.title, 24, cssH - 44);

      const lineTxt = (voice === "story" ? b.storyCaption : b.plainCaption).slice(0, 86);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "11px sans-serif";
      ctx.fillText(lineTxt + (lineTxt.length >= 86 ? "..." : ""), 24, cssH - 25);

      ctx.restore();
    };

    drawFrame(0);

    const unsub = clock.subscribe((st) => {
      if (scrubberRef.current) {
        scrubberRef.current.value = String(Math.round(st.progress * 100));
      }
      if (progressLabelRef.current) {
        progressLabelRef.current.textContent = `${Math.round(st.progress * 100)}%`;
      }

      const chap = Math.min(3, Math.floor(st.progress * 4));
      if (chap !== lastChapterRef.current) {
        lastChapterRef.current = chap;
        setBeatIdx(chap);
      }

      drawFrame(st.progress);

      if (recFinishCbRef.current && st.progress >= 0.97) {
        const done = recFinishCbRef.current;
        recFinishCbRef.current = null;
        done();
      }

      if (
        speakVoice &&
        chap !== lastSpokenChapterRef.current &&
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof SpeechSynthesisUtterance !== "undefined"
      ) {
        lastSpokenChapterRef.current = chap;
        window.speechSynthesis.cancel();
        const b = story.beats[chap];
        if (b) {
          const u = new SpeechSynthesisUtterance(voice === "story" ? b.storyCaption : b.plainCaption);
          u.rate = videoSpeed;
          window.speechSynthesis.speak(u);
        }
      }
    });

    return () => {
      unsub();
      clock.dispose();
      clockRef.current = null;
      recFinishCbRef.current = null;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [mode, story, voice, theme, speakVoice, videoSpeed]);

  const toggleVideoPlay = () => {
    const clock = clockRef.current;
    if (!clock) return;
    if (videoPlaying) {
      clock.pause();
      setVideoPlaying(false);
    } else {
      clock.play();
      setVideoPlaying(true);
    }
  };

  const handleDownloadWebm = () => {
    const canvas = videoCanvasRef.current;
    const clock = clockRef.current;
    if (
      !canvas ||
      !clock ||
      typeof MediaRecorder === "undefined" ||
      typeof canvas.captureStream !== "function"
    ) {
      setVideoNotice("WebM canvas capture is not supported in this browser.");
      return;
    }

    setVideoNotice(null);
    const stream = canvas.captureStream(30);
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const rec = new MediaRecorder(stream, { mimeType: mime });
    const chunks: BlobPart[] = [];
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${problem.id}-explainer.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setRecordingWebm(false);
    };

    setRecordingWebm(true);
    setVideoPlaying(true);
    clock.setProgress(0);
    clock.setDuration(8);
    clock.play();
    rec.start();

    recFinishCbRef.current = () => {
      if (rec.state !== "inactive") rec.stop();
    };
    // Hard safety guard slightly after full 8s timeline
    window.setTimeout(() => {
      recFinishCbRef.current = null;
      if (rec.state !== "inactive") rec.stop();
    }, 8400);
  };

  return (
    <div
      data-testid="problem-explainer-stage"
      className="rounded-xl border border-[var(--line-control)] bg-[var(--surface-2)] overflow-hidden"
    >
      {/* Top 6-Mode Strip: 2D Visual | Particle | Paper-CAD | Packet Net | 3D Scene | Video */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
          Visual Problem Guide
        </span>
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Problem explainer visual mode">
          {[
            { id: "2d" as const, label: "2D Visual", icon: Layers },
            { id: "particle" as const, label: "Particle", icon: Sparkles },
            { id: "cad" as const, label: "Paper-CAD", icon: Box },
            { id: "network" as const, label: "Packet Net", icon: Network },
            { id: "3d" as const, label: "3D Scene", icon: Box },
            { id: "video" as const, label: "Video", icon: Film },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`explainer-tab-${tab.id}`}
                onClick={() => setMode(tab.id)}
                className={`btn-tactile inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
                  active
                    ? "bg-[var(--ember-btn)] text-white"
                    : "text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                }`}
              >
                <Icon className="h-3 w-3" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Stage Viewport */}
      <div className="p-2.5">
        {mode === "2d" ? (
          <div className="space-y-2">
            <svg
              viewBox="0 0 460 156"
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)]"
              role="img"
              aria-label={`2D walkthrough for ${problem.title}`}
            >
              <text x={14} y={20} fontSize={10} fontWeight={700} fill="var(--ink-2)" fontFamily="monospace">
                {safeBeat.title.toUpperCase()}
              </text>
              <rect x={314} y={7} width={132} height={20} rx={6} fill="var(--ember-soft)" stroke="var(--ember)" />
              <text x={380} y={21} textAnchor="middle" fontSize={10} fontWeight={700} fill="var(--ember)" fontFamily="monospace">
                {safeBeat.targetBadge.slice(0, 19)}
              </text>

              {story.items.slice(0, 7).map((item, idx) => {
                const count = Math.min(7, story.items.length);
                const cellW = 48;
                const totalW = count * 56 - 8;
                const startX = (460 - totalW) / 2;
                const x = startX + idx * 56;
                const active = safeBeat.activeIndices.includes(idx);
                return (
                  <g key={idx}>
                    <rect
                      x={x}
                      y={48}
                      width={cellW}
                      height={44}
                      rx={8}
                      fill={active ? "var(--ember-soft)" : "var(--surface-2)"}
                      stroke={active ? "var(--ember)" : "var(--line-control)"}
                      strokeWidth={active ? 2 : 1}
                    />
                    <text x={x + cellW / 2} y={75} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--ink)" fontFamily="monospace">
                      {item}
                    </text>
                    <text x={x + cellW / 2} y={106} textAnchor="middle" fontSize={10} fill="var(--ink-2)" fontFamily="monospace">
                      [{idx}]
                    </text>
                  </g>
                );
              })}

              {/* Pattern-aware visual overlay: window envelope or pair arc */}
              {patternLower.includes("window") ? (
                <rect
                  x={124}
                  y={42}
                  width={120}
                  height={56}
                  rx={10}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  strokeDasharray="5 3"
                />
              ) : safeBeat.highlightPair ? (() => {
                const count = Math.min(7, story.items.length);
                const totalW = count * 56 - 8;
                const startX = (460 - totalW) / 2;
                const x1 = startX + safeBeat.highlightPair[0] * 56 + 24;
                const x2 = startX + safeBeat.highlightPair[1] * 56 + 24;
                return (
                  <path
                    d={`M ${x1} 46 Q ${(x1 + x2) / 2} 18 ${x2} 46`}
                    fill="none"
                    stroke="var(--viz-done)"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                  />
                );
              })() : null}

              <text x={14} y={136} fontSize={10} fill="var(--ink-2)" fontFamily="monospace">
                Pattern State: {safeBeat.mapSnapshot.map(([k, v]) => `${k}->${v}`).join("  |  ") || "ready"}
              </text>
            </svg>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="flex-1 text-[var(--ink)] font-medium">
                {voice === "story" ? safeBeat.storyCaption : safeBeat.plainCaption}
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBeatIdx((i) => (i - 1 + story.beats.length) % story.beats.length)}
                  aria-label="Previous explainer step"
                  className="btn-tactile rounded border border-[var(--line-control)] bg-[var(--surface)] p-1 text-[var(--ink)]"
                >
                  <SkipBack className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setPlaying2d((p) => !p)}
                  aria-label={playing2d ? "Pause 2D walkthrough" : "Play 2D walkthrough"}
                  className="btn-tactile rounded bg-[var(--ember-btn)] px-2 py-1 text-[11px] font-semibold text-white"
                >
                  {playing2d ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => setBeatIdx((i) => (i + 1) % story.beats.length)}
                  aria-label="Next explainer step"
                  className="btn-tactile rounded border border-[var(--line-control)] bg-[var(--surface)] p-1 text-[var(--ink)]"
                >
                  <SkipForward className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        ) : mode === "particle" ? (
          <div className="space-y-2">
            <ParticleAlgoStage
              problem={problem}
              items={story.items}
              activeIndices={safeBeat.activeIndices}
              targetLabel={safeBeat.targetBadge}
              activeBeatIdx={beatIdx}
              theme={theme}
              compact
              voice={voice}
            />
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--ink)]">
                {voice === "story" ? safeBeat.storyCaption : safeBeat.plainCaption}
              </span>
              <button
                type="button"
                onClick={() => setBeatIdx((b) => (b + 1) % story.beats.length)}
                className="shrink-0 rounded border border-[var(--line-control)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[11px] font-semibold"
              >
                Next Beat ({(beatIdx % story.beats.length) + 1}/{story.beats.length})
              </button>
            </div>
          </div>
        ) : mode === "cad" ? (
          <PaperCadExplainer problem={problem} voice={voice} compact />
        ) : mode === "network" ? (
          <div className="space-y-2">
            <ProtocolNetworkStage
              problem={problem}
              activeBeatIdx={beatIdx}
              compact
              voice={voice}
            />
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--ink)]">
                {voice === "story" ? safeBeat.storyCaption : safeBeat.plainCaption}
              </span>
              <button
                type="button"
                onClick={() => setBeatIdx((b) => (b + 1) % story.beats.length)}
                className="shrink-0 rounded border border-[var(--line-control)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[11px] font-semibold"
              >
                Next Hop ({(beatIdx % story.beats.length) + 1}/{story.beats.length})
              </button>
            </div>
          </div>
        ) : mode === "3d" ? (
          <div className="space-y-2">
            <div ref={threeHostRef} className="relative h-[210px] w-full overflow-hidden rounded-lg border border-[var(--line)]">
              <canvas ref={threeCanvasRef} className="block h-full w-full" aria-label="3D Problem Concept Rig" />
              {threeLost ? (
                <div
                  role="status"
                  className="absolute inset-0 z-20 flex items-center justify-center bg-[var(--bg-inset)]/90 text-xs text-[var(--ink-secondary)]"
                >
                  Recovering GPU context...
                </div>
              ) : null}
              <div className="pointer-events-none absolute top-2 left-2.5 rounded bg-slate-950/75 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                3D CONCEPT RIG · HOVER CAMERA TO INSPECT
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--ink)]">
                {voice === "story" ? safeBeat.storyCaption : safeBeat.plainCaption}
              </span>
              <div className="flex items-center gap-1">
                {story.beats.map((b, idx) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBeatIdx(idx)}
                    className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      beatIdx === idx
                        ? "bg-[var(--ember-btn)] text-white"
                        : "border border-[var(--line-control)] bg-[var(--surface)] text-[var(--ink)]"
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <canvas
              ref={videoCanvasRef}
              className="block h-[210px] w-full rounded-lg border border-[var(--line)] bg-[#0b1120]"
              aria-label="Guided Video Lesson Canvas"
            />
            {videoNotice ? (
              <p className="text-[11px] font-medium text-[var(--viz-error)]">{videoNotice}</p>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="video-play-btn"
                  onClick={toggleVideoPlay}
                  className="btn-tactile inline-flex items-center gap-1 rounded-md bg-[var(--ember-btn)] px-2.5 py-1 font-semibold text-white"
                >
                  {videoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{videoPlaying ? "Pause" : "Play Lesson"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVideoSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
                  className="rounded border border-[var(--line-control)] bg-[var(--surface)] px-2 py-1 font-mono font-semibold text-[var(--ink)]"
                >
                  {videoSpeed}x
                </button>
                <button
                  type="button"
                  onClick={() => setSpeakVoice((v) => !v)}
                  aria-pressed={speakVoice}
                  title="Toggle browser voice narration"
                  className={`rounded border px-2 py-1 inline-flex items-center gap-1 font-semibold ${
                    speakVoice
                      ? "border-[var(--ember)] bg-[var(--ember-soft)] text-[var(--ember)]"
                      : "border-[var(--line-control)] bg-[var(--surface)] text-[var(--ink)]"
                  }`}
                >
                  {speakVoice ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                  <span>{speakVoice ? "Voice On" : "Muted"}</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={scrubberRef}
                  type="range"
                  min={0}
                  max={100}
                  defaultValue={0}
                  onChange={(e) => {
                    const p = Number(e.target.value) / 100;
                    clockRef.current?.setProgress(p);
                    if (progressLabelRef.current) progressLabelRef.current.textContent = `${e.target.value}%`;
                  }}
                  aria-label="Video timeline scrub"
                  className="w-24 accent-[var(--ember)]"
                />
                <span ref={progressLabelRef} className="font-mono text-[10px] w-7 text-[var(--ink-2)] tabular-nums">
                  0%
                </span>
                <button
                  type="button"
                  onClick={handleDownloadWebm}
                  disabled={recordingWebm}
                  className="btn-tactile inline-flex items-center gap-1 rounded border border-[var(--line-control)] bg-[var(--surface)] px-2 py-1 font-semibold text-[var(--ink)] disabled:opacity-50"
                >
                  <Download className="h-3 w-3" />
                  <span>{recordingWebm ? "Recording 8s..." : "Save .webm"}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
