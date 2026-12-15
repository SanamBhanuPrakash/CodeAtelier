"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { MemoryFlowModel } from "@/lib/trace-narration";
import { webglContextPool } from "@/lib/webgl-context-pool";
import { buildStudioEnvironment, createConductorMaterial } from "@/lib/studio-pmrem";

export interface InstancedSwarmStageProps {
  memFlow: MemoryFlowModel | null;
  currentStepIndex: number;
  theme?: "light" | "dark";
  paused?: boolean;
}

/**
 * Engine 08: Single-Draw GPU Instanced Swarm
 * Persistent WebGL context across step increments — zero context recreation;
 * smoothly updates attractor tension & instance tints in rAF via refs.
 */
export function InstancedSwarmStage({
  memFlow,
  currentStepIndex,
  theme = "dark",
  paused = false,
}: InstancedSwarmStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [lost, setLost] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);

  const hasMutation = Boolean(memFlow?.heapObjects.some((h) => h.isMutated));
  const pausedRef = useRef(paused);
  const mutationRef = useRef(hasMutation);
  const stepNudgeRef = useRef(0);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const instancedRef = useRef<THREE.InstancedMesh | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    mutationRef.current = hasMutation;
    stepNudgeRef.current = currentStepIndex * 0.22;
    const mesh = instancedRef.current;
    if (!mesh) return;
    const color = new THREE.Color();
    for (let i = 0; i < mesh.count; i += 1) {
      if (hasMutation && i % 4 === 0) color.set("#f59e0b");
      else if (i % 5 === 0) color.set("#38bdf8");
      else color.set("#cbd5e1");
      mesh.setColorAt(i, color);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [hasMutation, currentStepIndex]);

  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(theme === "dark" ? "#0d1017" : "#ece8dc");
    }
  }, [theme]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
      return;
    }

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
      },
    });

    const isDark = theme === "dark";
    renderer.setPixelRatio(lease.getDpr());
    renderer.setSize(Math.max(300, container.clientWidth), Math.max(260, container.clientHeight), false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? "#0d1017" : "#ece8dc");
    sceneRef.current = scene;
    const studio = buildStudioEnvironment(renderer, theme);
    scene.environment = studio.envMap;

    const camera = new THREE.PerspectiveCamera(
      38,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      50
    );
    camera.position.set(0, 2.2, 8.2);
    camera.lookAt(0, 0, 0);

    const key = new THREE.DirectionalLight("#fff5e6", 2.0);
    key.position.set(4, 6, 5);
    scene.add(key);
    scene.add(new THREE.HemisphereLight("#38bdf8", "#0f172a", 0.5));

    const COUNT = 640;
    const tokenGeo = new THREE.OctahedronGeometry(0.08, 0);
    const tokenMat = createConductorMaterial("steel", studio.envMap, 0.18, studio.grainMap);
    const instanced = new THREE.InstancedMesh(tokenGeo, tokenMat, COUNT);
    instancedRef.current = instanced;
    scene.add(instanced);

    const phases = new Float32Array(COUNT);
    const radii = new Float32Array(COUNT);
    const speeds = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i += 1) {
      const frac = ((i * 2654435761) >>> 0) / 4294967296;
      const frac2 = ((i * 1597334677) >>> 0) / 4294967296;
      phases[i] = frac * Math.PI * 2;
      radii[i] = 1.1 + frac2 * 2.4;
      speeds[i] = 0.45 + frac * 0.85;
    }

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < COUNT; i += 1) {
      if (mutationRef.current && i % 4 === 0) color.set("#f59e0b");
      else if (i % 5 === 0) color.set("#38bdf8");
      else color.set("#cbd5e1");
      instanced.setColorAt(i, color);
    }
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;

    let rafId: number | null = null;
    let lastTs = performance.now();
    let elapsed = 0;
    let smoothedNudge = 0;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    const tick = (now: number) => {
      const dt = Math.min(1 / 30, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      if (!document.hidden) {
        if (!pausedRef.current && !reduced) elapsed += dt;
        smoothedNudge += (stepNudgeRef.current - smoothedNudge) * (1 - Math.exp(-6 * dt));
        const t = elapsed + smoothedNudge;
        const mut = mutationRef.current;

        for (let i = 0; i < COUNT; i += 1) {
          const ang = phases[i]! + t * speeds[i]! * 0.55;
          const r = radii[i]! * (mut ? 0.85 + 0.18 * Math.sin(t * 2 + i) : 1.0);
          const y = Math.sin(ang * 2 + phases[i]!) * 0.9;
          dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
          dummy.rotation.set(ang, t * 0.7, 0);
          const sc = 0.75 + 0.35 * Math.sin(phases[i]! + t);
          dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          instanced.setMatrixAt(i, dummy.matrix);
        }
        instanced.instanceMatrix.needsUpdate = true;
        renderer?.render(scene, camera);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      instancedRef.current = null;
      sceneRef.current = null;
      if (rafId !== null) cancelAnimationFrame(rafId);
      tokenGeo.dispose();
      tokenMat.dispose();
      studio.dispose();
      lease.release();
      try {
        renderer?.dispose();
      } catch {
        // ignore
      }
    };
    // Mount WebGL once cleanly, re-initializing after GPU restore
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreEpoch]);

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[320px] w-full overflow-hidden rounded-lg border border-[var(--border-hairline)]"
      data-engine="instanced_swarm"
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-label="GPU Instanced Mesh Swarm" />
      {lost ? (
        <div
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-[var(--bg-inset)]/90 text-xs text-[var(--ink-secondary)]"
        >
          Recovering GPU context...
        </div>
      ) : null}
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between font-mono text-[11px] text-slate-300">
        <span className="rounded bg-slate-950/75 px-2 py-0.5">
          640 INSTANCED MESH TOKENS • 1 WEBGL DRAW CALL
        </span>
        <span className="rounded bg-slate-950/75 px-2 py-0.5">
          {hasMutation ? "ATTRACTOR: HEAP MUTATION PULSE" : "ATTRACTOR: READ FLUX ORBIT"}
        </span>
      </div>
    </div>
  );
}
