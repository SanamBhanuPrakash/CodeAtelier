"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { ExplanationDepth } from "@/lib/explanation-engine";
import type { WorkbenchProblem } from "@/lib/schemas";
import type { MemoryFlowModel } from "@/lib/trace-narration";
import { getVizThemePalette } from "@/lib/viz-tokens";
import {
  CAMERA_PRESET_SPECS,
  bindOrbitalCameraController,
  observeSceneVisibility,
  paintArchitecturalPlateCanvas,
  webglContextPool,
  type CameraPresetId,
  type OrbitalCameraController,
} from "@/lib/webgl-context-pool";
import { VisualExplanationFooter } from "./VisualExplanationFooter";

export interface InstancedSwarmStageProps {
  memFlow: MemoryFlowModel | null;
  currentStepIndex: number;
  problem?: WorkbenchProblem | undefined;
  theme?: "light" | "dark";
  paused?: boolean;
  voice?: "story" | "plain" | undefined;
  depth?: ExplanationDepth | undefined;
}

interface SwarmRuntime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  dynamicGroup: THREE.Group;
  benchMat: THREE.MeshStandardMaterial;
  gridHelper: THREE.GridHelper;
  instanced: THREE.InstancedMesh | null;
  nVal: number;
  disposables: Array<{ dispose: () => void }>;
  orbit: OrbitalCameraController;
  triggerRender: (durationMs?: number) => void;
  updateGridTheme: (dark: boolean) => void;
}

function buildPlateTexture(opts: Parameters<typeof paintArchitecturalPlateCanvas>[0]): THREE.CanvasTexture {
  const canvas = paintArchitecturalPlateCanvas(opts);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 3D Big-O Swarm: Single-Draw Instanced `O(N)` Linear vs `O(N^2)` Matrix Comparison.
 * - Renders calibrated architectural matte cubes via 1 `InstancedMesh` draw call + `2x` HiDPI floor plates
 * - Strictly demand-driven rendering (`0%` idle CPU when static/offscreen); explicit `[Simulate]` toggle + `<=360ms` step transitions
 * - Standardized Camera HUD (`Iso | Front | Top | Reset`) + mouse/touch drag + wheel zoom
 */
export function InstancedSwarmStage({
  memFlow,
  currentStepIndex,
  theme = "light",
  paused = false,
  voice = "plain",
  depth = "standard",
}: InstancedSwarmStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runtimeRef = useRef<SwarmRuntime | null>(null);
  const [lost, setLost] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  const [activePreset, setActivePreset] = useState<CameraPresetId | null>("iso");
  const [nSize, setNSize] = useState<8 | 12 | 16>(12);
  const [simRunning, setSimRunning] = useState(false);

  const simActiveRef = useRef(false);
  const stepRef = useRef(currentStepIndex);

  useEffect(() => {
    simActiveRef.current = simRunning && !paused;
    if (simActiveRef.current) {
      runtimeRef.current?.triggerRender(100);
    }
  }, [simRunning, paused]);

  useEffect(() => {
    stepRef.current = currentStepIndex;
    runtimeRef.current?.triggerRender(340);
  }, [currentStepIndex]);

  const effectiveN = useMemo(() => {
    const seqLen = memFlow?.heapObjects[0]?.cells?.length ?? 0;
    if (seqLen >= 6 && seqLen <= 16) return seqLen;
    return nSize;
  }, [memFlow, nSize]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    } catch {
      queueMicrotask(() => setWebglFailed(true));
      return;
    }

    const pal = getVizThemePalette(theme);
    const isDark = theme === "dark";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(pal.stageBg);

    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      60
    );

    const target = new THREE.Vector3(-0.35, 0.35, 0.25);
    const baseDist = 13.6;

    const key = new THREE.DirectionalLight("#FFFFFF", isDark ? 1.55 : 1.35);
    key.position.set(-5, 9, 6);
    key.castShadow = true;
    scene.add(key);
    scene.add(new THREE.HemisphereLight(isDark ? "#94A3B8" : "#FFFFFF", isDark ? "#0F172A" : "#CBD5E1", 0.72));

    const benchGeo = new THREE.PlaneGeometry(20, 14);
    const benchMat = new THREE.MeshStandardMaterial({
      color: pal.bgInset,
      roughness: 0.85,
      metalness: 0.04,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.rotation.x = -Math.PI / 2;
    bench.position.y = -0.02;
    bench.receiveShadow = true;
    scene.add(bench);

    const createGrid = (dark: boolean) => {
      const p = getVizThemePalette(dark ? "dark" : "light");
      const g = new THREE.GridHelper(16, 16, p.borderControl, p.borderSubtle);
      g.position.y = -0.01;
      return g;
    };
    let gridHelper = createGrid(isDark);
    scene.add(gridHelper);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    let rafId: number | null = null;
    let activeUntilMs = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let visState = { visible: true, reducedMotion: false };
    const dummy = new THREE.Object3D();

    const applyCameraFromPose = () => {
      const pose = orbit.getPose();
      const dist = baseDist * pose.distanceScale;
      const horiz = Math.cos(pose.pitch) * dist;
      camera.position.set(
        target.x + Math.sin(pose.yaw) * horiz,
        target.y + Math.sin(pose.pitch) * dist,
        target.z + Math.cos(pose.yaw) * horiz
      );
      camera.lookAt(target);
    };

    const updateMatrices = (timeSec: number) => {
      const mesh = rt.instanced;
      if (!mesh) return;
      const n = rt.nVal;
      const activeIdx = stepRef.current % n;
      const spacing = 0.28;

      // 0..n-1: O(N) Linear Vector Column on left (centered cleanly inside viewport at N=8,12,16)
      const matWidth = (n - 1) * spacing;
      const linearX = -matWidth / 2 - 1.55;
      const matStartX = -matWidth / 2 + 0.85;
      for (let i = 0; i < n; i += 1) {
        const isHit = i === activeIdx;
        const pulse = simActiveRef.current && !visState.reducedMotion ? Math.sin(timeSec * 3.5 + i * 0.45) * 0.08 : 0;
        const hScale = (isHit ? 2.2 : 1.0) + pulse;
        dummy.position.set(linearX, 0.14 * hScale, (i - (n - 1) / 2) * spacing);
        dummy.scale.set(1.0, hScale, 1.0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }

      // n..n+n*n-1: O(N^2) Nested Matrix on right
      let idx = n;
      for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) {
          const activeCell = r === activeIdx || c === activeIdx;
          const wave =
            simActiveRef.current && !visState.reducedMotion
              ? Math.max(0, Math.sin(timeSec * 3.5 - (r + c) * 0.25)) * 0.12
              : 0;
          const hScale = (activeCell ? 1.55 : 0.72) + wave;
          dummy.position.set(
            matStartX + c * spacing,
            0.14 * hScale,
            (r - (n - 1) / 2) * spacing
          );
          dummy.scale.set(0.92, hScale, 0.92);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);
          idx += 1;
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    const renderSingleFrame = () => {
      if (!renderer || !visState.visible) return;
      updateMatrices(elapsed);
      applyCameraFromPose();
      renderer.render(scene, camera);
    };

    const tick = (now: number) => {
      rafId = null;
      if (!visState.visible) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const simTick = simActiveRef.current && !visState.reducedMotion;
      if (simTick) elapsed += dt;

      const stillDamping = orbit.stepDamp(dt);
      updateMatrices(elapsed);
      applyCameraFromPose();
      renderer?.render(scene, camera);

      if (stillDamping || simTick || now < activeUntilMs) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const triggerRender = (durationMs = 0) => {
      if (durationMs > 0 && !visState.reducedMotion) {
        activeUntilMs = Math.max(activeUntilMs, performance.now() + Math.min(450, durationMs));
      }
      if (!visState.visible) return;
      if (rafId === null) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const orbit = bindOrbitalCameraController(container, {
      defaultYaw: 0.42,
      defaultPitch: 0.62,
      onDemandRender: () => triggerRender(180),
      onPresetActive: setActivePreset,
    });

    const visObserver = observeSceneVisibility(container, (next) => {
      visState = next;
      if (next.visible) {
        renderSingleFrame();
        if (simActiveRef.current && !next.reducedMotion) triggerRender(100);
      } else if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    });
    visState = visObserver.getState();

    const disposeAll = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      rt.disposables.forEach((d) => d.dispose());
      rt.disposables = [];
      orbit.dispose();
      visObserver.dispose();
      gridHelper.dispose();
      benchGeo.dispose();
      benchMat.dispose();
      try {
        renderer?.dispose();
      } catch {
        // ignore dispose
      }
    };

    const lease = webglContextPool.acquire({
      canvas,
      ownerId: "instanced_swarm",
      onContextLost: () => setLost(true),
      onContextRestored: () => {
        setLost(false);
        setRestoreEpoch((n) => n + 1);
      },
      onResize: (w, h, dpr) => {
        if (!renderer) return;
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderSingleFrame();
      },
      onDispose: disposeAll,
    });

    renderer.setPixelRatio(lease.getDpr());
    renderer.setSize(Math.max(300, container.clientWidth), Math.max(260, container.clientHeight), false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;

    const rt: SwarmRuntime = {
      renderer,
      scene,
      camera,
      dynamicGroup,
      benchMat,
      gridHelper,
      instanced: null,
      nVal: effectiveN,
      disposables: [],
      orbit,
      triggerRender,
      updateGridTheme: (dark: boolean) => {
        scene.remove(gridHelper);
        gridHelper.dispose();
        gridHelper = createGrid(dark);
        scene.add(gridHelper);
        rt.gridHelper = gridHelper;
      },
    };
    runtimeRef.current = rt;
    renderSingleFrame();

    return () => {
      runtimeRef.current = null;
      lease.release();
      disposeAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreEpoch]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    const pal = getVizThemePalette(theme);
    rt.scene.background = new THREE.Color(pal.stageBg);
    rt.benchMat.color.set(pal.bgInset);
    rt.updateGridTheme(theme === "dark");
    rt.triggerRender(0);
  }, [theme]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;

    rt.dynamicGroup.clear();
    rt.disposables.forEach((d) => d.dispose());
    rt.disposables = [];

    const pal = getVizThemePalette(theme);
    const n = effectiveN;
    rt.nVal = n;
    const totalCount = n + n * n;

    const boxGeo = new THREE.BoxGeometry(0.22, 0.28, 0.22);
    const boxMat = new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      roughness: 0.62,
      metalness: 0.08,
    });
    const instanced = new THREE.InstancedMesh(boxGeo, boxMat, totalCount);
    instanced.castShadow = true;
    instanced.receiveShadow = true;

    const color = new THREE.Color();
    const activeIdx = currentStepIndex % n;
    for (let i = 0; i < n; i += 1) {
      color.set(i === activeIdx ? pal.accentPrimary : pal.accentSuccess);
      instanced.setColorAt(i, color);
    }
    let idx = n;
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        const hit = r === activeIdx || c === activeIdx;
        color.set(hit ? pal.accentCompare : pal.accentDanger);
        instanced.setColorAt(idx, color);
        idx += 1;
      }
    }
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
    rt.instanced = instanced;
    rt.dynamicGroup.add(instanced);

    // Architectural etched floor legend plates
    const linearTex = buildPlateTexture({
      width: 224,
      height: 112,
      theme,
      badge: "OPTIMAL",
      title: `O(N) = ${n} ops`,
      subtitle: "Single linear vector",
      accentHex: pal.accentSuccess,
      align: "center",
    });
    const linearGeo = new THREE.PlaneGeometry(1.75, 0.88);
    const linearMat = new THREE.MeshBasicMaterial({ map: linearTex, toneMapped: false });
    const spacing = 0.28;
    const matWidth = (n - 1) * spacing;
    const linearX = -matWidth / 2 - 1.55;
    const matStartX = -matWidth / 2 + 0.85;
    const linearPlate = new THREE.Mesh(linearGeo, linearMat);
    linearPlate.rotation.x = -Math.PI / 2;
    linearPlate.position.set(linearX, 0.02, (n * spacing) / 2 + 0.72);
    rt.dynamicGroup.add(linearPlate);

    const quadTex = buildPlateTexture({
      width: 240,
      height: 112,
      theme,
      badge: "BRUTE FORCE",
      title: `O(N²) = ${n * n} ops`,
      subtitle: `${n}x quadratic expansion`,
      accentHex: pal.accentDanger,
      align: "center",
    });
    const quadGeo = new THREE.PlaneGeometry(2.15, 0.96);
    const quadMat = new THREE.MeshBasicMaterial({ map: quadTex, toneMapped: false });
    const quadPlate = new THREE.Mesh(quadGeo, quadMat);
    quadPlate.rotation.x = -Math.PI / 2;
    quadPlate.position.set(matStartX + matWidth / 2, 0.02, (n * spacing) / 2 + 0.72);
    rt.dynamicGroup.add(quadPlate);

    rt.disposables.push(boxGeo, boxMat, linearTex, linearGeo, linearMat, quadTex, quadGeo, quadMat);
    rt.triggerRender(280);
  }, [effectiveN, currentStepIndex, theme, restoreEpoch]);

  return (
    <div
      className="flex flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      data-engine="instanced_swarm"
    >
      <div
        ref={containerRef}
        className="relative h-[340px] w-full overflow-hidden bg-[var(--stage-bg)]"
      >
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
        aria-label="3D Big-O Instanced Scaling Swarm"
      />

      {/* Standardized Camera HUD + Simulation Controls */}
      <div
        role="toolbar"
        aria-label="3D camera presets and swarm scale"
        className="absolute top-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none"
      >
        <div className="pointer-events-auto flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-1">
          {CAMERA_PRESET_SPECS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => runtimeRef.current?.orbit.applyPreset(preset.id)}
              className={`min-h-[28px] rounded px-2 font-mono text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent-primary)] ${
                activePreset === preset.id
                  ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-1 font-mono text-[11px]">
          {([8, 12, 16] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setNSize(sz)}
              className={`min-h-[28px] rounded px-2 font-semibold ${
                effectiveN === sz
                  ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)]"
              }`}
            >
              N={sz}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSimRunning((s) => !s)}
            className="min-h-[28px] rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 font-semibold text-[var(--ink-primary)] hover:border-[var(--border-control)]"
          >
            {simRunning && !paused ? "Pause Wave" : "Pulse Wave"}
          </button>
        </div>
      </div>

      {lost || webglFailed ? (
        <div
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-[var(--bg-inset)]/95 p-6 text-center text-xs text-[var(--ink-secondary)]"
        >
          {lost ? "WebGL Context Interrupted — Recovering GPU context..." : "3D Hardware Acceleration Unavailable"}
        </div>
      ) : null}

      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 font-mono text-[11px]">
        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-secondary)]">
          1 DRAW CALL &bull; {effectiveN} vs {effectiveN * effectiveN} INSTANCES
        </span>
        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-muted)]">
          Drag to orbit &middot; Scroll to zoom
        </span>
      </div>
      </div>

      <VisualExplanationFooter
        title="3D Big-O Scaling Swarm"
        depth={depth}
        voice={voice}
        liveMetricLabel={`N=${effectiveN} ratio`}
        liveMetricValue={`${effectiveN} vs ${effectiveN * effectiveN} (${effectiveN}x slower)`}
        whatPlain={`Left shows one O(N) strip of ${effectiveN} cubes; right shows an O(N²) grid of ${effectiveN * effectiveN} cubes. Every highlighted cross-pair marks one extra comparison when nested loops rescan the array.`}
        whatStory={`Imagine checking ${effectiveN} lockers in a single hallway walk (left) versus opening every possible pair of lockers across a giant floor grid (right) — ${effectiveN}× more work!`}
        beginnerTip="Try switching N=8 → N=12 → N=16 and notice the left strip grows steadily while the right square explodes in area."
        whyThisViewHelps="Seeing volume and area side-by-side makes quadratic blowup immediately memorable compared to formulas alone."
        deepNote={`All ${effectiveN + effectiveN * effectiveN} blocks render inside a single WebGL2 \`InstancedMesh\` draw call using matrix transforms, keeping GPU cost O(1) draw calls.`}
      />
    </div>
  );
}
