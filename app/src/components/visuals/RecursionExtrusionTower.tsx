"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { MemoryFlowModel } from "@/lib/trace-narration";
import { webglContextPool } from "@/lib/webgl-context-pool";
import {
  buildStudioEnvironment,
  createChamferSlabGeometry,
  createConductorMaterial,
  createContactShadowMesh,
  type StudioRig,
} from "@/lib/studio-pmrem";

export interface RecursionExtrusionTowerProps {
  memFlow: MemoryFlowModel | null;
  currentStepIndex: number;
  theme?: "light" | "dark";
  paused?: boolean;
}

interface TowerRuntime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  dynamicGroup: THREE.Group;
  studio: StudioRig;
  steel: THREE.MeshPhysicalMaterial;
  brass: THREE.MeshPhysicalMaterial;
  copper: THREE.MeshPhysicalMaterial;
  rodMat: THREE.MeshStandardMaterial;
  slabs: THREE.Mesh[];
  towerCount: number;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Engine 04: 3D Recursion & Epoch Extrusion Tower
 * Persistent WebGL context across step increments — swaps only stack rings seamlessly in place.
 */
export function RecursionExtrusionTower({
  memFlow,
  currentStepIndex,
  theme = "dark",
  paused = false,
}: RecursionExtrusionTowerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runtimeRef = useRef<TowerRuntime | null>(null);
  const pausedRef = useRef(paused);
  const [lost, setLost] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const depth = memFlow?.stackFrames.length ?? 0;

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
      ownerId: "recursion_3d_tower",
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
    renderer.shadowMap.enabled = true;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? "#0d1017" : "#ebe6da");
    const studio = buildStudioEnvironment(renderer, theme);
    scene.environment = studio.envMap;

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      60
    );
    camera.position.set(4.5, 4.8, 7.6);
    camera.lookAt(0, 1.3, 0);

    const key = new THREE.DirectionalLight("#fff5e6", 2.2);
    key.position.set(-4, 8, 5);
    key.castShadow = true;
    scene.add(key);
    scene.add(new THREE.HemisphereLight("#93c5fd", "#1e293b", 0.4));

    const steel = createConductorMaterial("steel", studio.envMap, 0.24, studio.grainMap);
    const brass = createConductorMaterial("brass", studio.envMap, 0.16, studio.grainMap);
    const copper = createConductorMaterial("copper", studio.envMap, 0.15, studio.grainMap);
    const rodMat = new THREE.MeshStandardMaterial({
      color: "#38bdf8",
      emissive: "#0284c7",
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.78,
    });

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    const rt: TowerRuntime = {
      renderer,
      scene,
      dynamicGroup,
      studio,
      steel,
      brass,
      copper,
      rodMat,
      slabs: [],
      towerCount: 2,
      disposables: [],
    };
    runtimeRef.current = rt;

    let rafId: number | null = null;
    let lastTs = performance.now();
    let elapsed = 0;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    const tick = (now: number) => {
      const dt = Math.min(1 / 30, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      if (!document.hidden) {
        if (!pausedRef.current && !reduced) elapsed += dt;
        const rot = pausedRef.current || reduced ? 0.35 : elapsed * 0.38;
        camera.position.set(Math.sin(rot) * 8.1, 4.4, Math.cos(rot) * 8.1);
        camera.lookAt(0, Math.max(0.8, (rt.towerCount * 0.44) / 2), 0);

        const topSlab = rt.slabs[rt.slabs.length - 1];
        if (topSlab && !pausedRef.current && !reduced) {
          topSlab.position.y = 0.22 + (rt.slabs.length - 1) * 0.44 + Math.sin(elapsed * 3.5) * 0.04;
        }
        renderer?.render(scene, camera);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      runtimeRef.current = null;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rt.disposables.forEach((d) => d.dispose());
      steel.dispose();
      brass.dispose();
      copper.dispose();
      rodMat.dispose();
      studio.dispose();
      lease.release();
      try {
        renderer?.dispose();
      } catch {
        // ignore dispose error
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreEpoch]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.scene.background = new THREE.Color(theme === "dark" ? "#0d1017" : "#ebe6da");
  }, [theme]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;

    rt.dynamicGroup.clear();
    rt.disposables.forEach((d) => d.dispose());
    rt.disposables = [];
    rt.slabs = [];

    const frames = memFlow?.stackFrames ?? [];
    const towerCount = Math.max(2, Math.min(8, frames.length > 1 ? frames.length : Math.min(6, currentStepIndex + 1)));
    rt.towerCount = towerCount;

    const shadow = createContactShadowMesh(2.6, 1.8, rt.studio.shadowMap);
    shadow.position.set(0, -0.02, 0);
    rt.dynamicGroup.add(shadow);
    rt.disposables.push(shadow.geometry, shadow.material as THREE.Material);

    for (let i = 0; i < towerCount; i += 1) {
      const shrink = 1 - i * 0.08;
      const geo = createChamferSlabGeometry(2.6 * shrink, 0.34, 1.8 * shrink, 0.035);
      const isTop = i === towerCount - 1;
      const mesh = new THREE.Mesh(geo, isTop ? rt.copper : i % 2 === 0 ? rt.brass : rt.steel);
      mesh.position.set(0, 0.22 + i * 0.44, 0);
      mesh.rotation.y = i * 0.12;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      rt.dynamicGroup.add(mesh);
      rt.slabs.push(mesh);
      rt.disposables.push(geo);
    }

    const rodGeo = new THREE.CylinderGeometry(0.05, 0.05, Math.max(1.2, towerCount * 0.5), 12);
    const rod = new THREE.Mesh(rodGeo, rt.rodMat);
    rod.position.set(0, (towerCount * 0.44) / 2, 0);
    rt.dynamicGroup.add(rod);
    rt.disposables.push(rodGeo);
  }, [memFlow, currentStepIndex, restoreEpoch]);

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[320px] w-full overflow-hidden rounded-lg border border-[var(--border-hairline)]"
      data-engine="recursion_3d_tower"
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-label="3D Recursion Extrusion Tower" />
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
          {depth > 1 ? `CALL STACK DEPTH: ${depth} FRAMES` : `ITERATION EPOCH: STEP ${currentStepIndex + 1}`}
        </span>
        <span className="rounded bg-slate-950/75 px-2 py-0.5">ACTIVE RETURN AXIS</span>
      </div>
    </div>
  );
}
