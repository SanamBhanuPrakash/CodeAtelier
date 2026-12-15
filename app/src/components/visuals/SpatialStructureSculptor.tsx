"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { StepVisualSceneModel } from "@/lib/trace-narration";
import { webglContextPool } from "@/lib/webgl-context-pool";
import {
  buildStudioEnvironment,
  createChamferSlabGeometry,
  createConductorMaterial,
  createContactShadowMesh,
  type StudioRig,
} from "@/lib/studio-pmrem";

export interface SpatialStructureSculptorProps {
  sceneModel: StepVisualSceneModel | null;
  theme?: "light" | "dark";
  paused?: boolean;
}

interface SculptorRuntime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  dynamicGroup: THREE.Group;
  studio: StudioRig;
  steel: THREE.MeshPhysicalMaterial;
  brass: THREE.MeshPhysicalMaterial;
  copper: THREE.MeshPhysicalMaterial;
  obsidian: THREE.MeshPhysicalMaterial;
  caliperMeshes: THREE.Mesh[];
  hashDrum: THREE.Mesh | null;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Engine 02: 3D Pointer Calipers & Hash Vault Drum
 * Persistent WebGL context across step navigation — zero flicker when stepping through array pointers.
 */
export function SpatialStructureSculptor({
  sceneModel,
  theme = "dark",
  paused = false,
}: SpatialStructureSculptorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelLayerRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<SculptorRuntime | null>(null);
  const pausedRef = useRef(paused);
  const pinTargetsRef = useRef<Array<{ id: string; text: string; pos: THREE.Vector3 }>>([]);
  const [lost, setLost] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const primarySeq = sceneModel?.sequences[0] ?? null;
  const primaryDict = sceneModel?.dicts[0] ?? null;

  const pinTargets = useMemo(() => {
    const out: Array<{ id: string; text: string; pos: THREE.Vector3 }> = [];
    if (primarySeq) {
      const cells = primarySeq.cells.slice(0, 12);
      const startX = -((cells.length - 1) * 0.72) / 2;
      cells.forEach((cell, idx) => {
        out.push({
          id: `cell-${idx}`,
          text: `[${idx}] ${cell.label}`,
          pos: new THREE.Vector3(startX + idx * 0.72, 1.35, 0.2),
        });
      });
    }
    return out;
  }, [primarySeq]);

  useEffect(() => {
    pinTargetsRef.current = pinTargets;
  }, [pinTargets]);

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
      ownerId: "caliper_3d_sculptor",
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
    scene.background = new THREE.Color(isDark ? "#0d1017" : "#ece8dd");
    const studio = buildStudioEnvironment(renderer, theme);
    scene.environment = studio.envMap;

    const camera = new THREE.PerspectiveCamera(
      35,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      50
    );
    camera.position.set(0, 3.6, 8.2);
    camera.lookAt(0, 0.5, 0);

    const key = new THREE.DirectionalLight("#fff7ed", 2.2);
    key.position.set(-4, 7, 5);
    key.castShadow = true;
    scene.add(key);
    scene.add(new THREE.HemisphereLight("#bae6fd", "#1e293b", 0.45));

    const steel = createConductorMaterial("steel", studio.envMap, 0.22, studio.grainMap);
    const brass = createConductorMaterial("brass", studio.envMap, 0.16, studio.grainMap);
    const copper = createConductorMaterial("copper", studio.envMap, 0.14, studio.grainMap);
    const obsidian = createConductorMaterial("obsidian", studio.envMap, 0.4, studio.grainMap);

    const benchGeo = createChamferSlabGeometry(9.6, 0.22, 4.4, 0.04);
    const bench = new THREE.Mesh(benchGeo, obsidian);
    bench.position.set(0, -0.2, 0);
    bench.receiveShadow = true;
    scene.add(bench);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    const rt: SculptorRuntime = {
      renderer,
      scene,
      camera,
      dynamicGroup,
      studio,
      steel,
      brass,
      copper,
      obsidian,
      caliperMeshes: [],
      hashDrum: null,
      disposables: [],
    };
    runtimeRef.current = rt;

    let rafId: number | null = null;
    let lastTs = performance.now();
    let elapsed = 0;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    const proj = new THREE.Vector3();

    const tick = (now: number) => {
      const dt = Math.min(1 / 30, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      if (!document.hidden) {
        if (!pausedRef.current && !reduced) elapsed += dt;

        rt.caliperMeshes.forEach((c, idx) => {
          c.position.y = 1.88 + (reduced || pausedRef.current ? 0 : Math.sin(elapsed * 3.4 + idx) * 0.07);
        });
        if (rt.hashDrum && !pausedRef.current && !reduced) {
          rt.hashDrum.rotation.x = elapsed * 0.65;
        }
        camera.position.x = reduced || pausedRef.current ? 0 : Math.sin(elapsed * 0.45) * 0.65;
        camera.lookAt(0, 0.5, 0);

        renderer?.render(scene, camera);

        const layer = labelLayerRef.current;
        const pts = pinTargetsRef.current;
        if (layer) {
          const w = container.clientWidth;
          const h = container.clientHeight;
          const nodes = layer.children;
          for (let i = 0; i < Math.min(nodes.length, pts.length); i += 1) {
            const t = pts[i];
            const el = nodes[i] as HTMLElement | undefined;
            if (!t || !el) continue;
            proj.copy(t.pos).project(camera);
            const px = Math.max(36, Math.min(w - 36, (proj.x * 0.5 + 0.5) * w));
            const py = Math.max(18, Math.min(h - 24, (-proj.y * 0.5 + 0.5) * h));
            el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
            el.style.opacity = "1";
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      runtimeRef.current = null;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rt.disposables.forEach((d) => d.dispose());
      benchGeo.dispose();
      steel.dispose();
      brass.dispose();
      copper.dispose();
      obsidian.dispose();
      studio.dispose();
      lease.release();
      try {
        renderer?.dispose();
      } catch {
        // ignore dispose error
      }
    };
    // Mount WebGL once cleanly, re-hydrating after GPU context restore
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreEpoch]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.scene.background = new THREE.Color(theme === "dark" ? "#0d1017" : "#ece8dd");
  }, [theme]);

  // Swap pedestals and calipers seamlessly inside existing GPU scene
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;

    rt.dynamicGroup.clear();
    rt.disposables.forEach((d) => d.dispose());
    rt.disposables = [];
    rt.caliperMeshes = [];
    rt.hashDrum = null;

    const cells = (primarySeq?.cells ?? []).slice(0, 12);
    const count = Math.max(1, cells.length);
    const startX = -((count - 1) * 0.72) / 2;

    const ptrMap = new Map<number, "A" | "B">();
    primarySeq?.pointers.forEach((p) => {
      ptrMap.set(p.index, p.slot);
    });

    const maxNum = Math.max(
      1,
      ...cells.map((c) => {
        const parsed = Number(c.label.replace(/['"]/g, ""));
        return Number.isFinite(parsed) ? Math.abs(parsed) : 4;
      })
    );

    for (let i = 0; i < count; i += 1) {
      const cell = cells[i];
      const parsed = cell ? Number(cell.label.replace(/['"]/g, "")) : i + 1;
      const norm = Number.isFinite(parsed) ? Math.max(0.28, (Math.abs(parsed) / maxNum) * 1.45) : 0.65;
      const geo = createChamferSlabGeometry(0.56, norm, 0.68, 0.035);
      const ptrSlot = ptrMap.get(i);
      const mat = ptrSlot === "A" ? rt.brass : ptrSlot === "B" ? rt.copper : rt.steel;
      const block = new THREE.Mesh(geo, mat);
      block.position.set(startX + i * 0.72, norm / 2 - 0.08, 0.25);
      block.castShadow = true;
      block.receiveShadow = true;
      rt.dynamicGroup.add(block);
      const cs = createContactShadowMesh(0.58, 0.7, rt.studio.shadowMap);
      cs.position.set(block.position.x, -0.075, 0.25);
      rt.dynamicGroup.add(cs);
      rt.disposables.push(geo, cs.geometry, cs.material as THREE.Material);
    }

    (primarySeq?.pointers ?? []).slice(0, 2).forEach((ptr) => {
      const x = startX + ptr.index * 0.72;
      const coneGeo = new THREE.ConeGeometry(0.14, 0.34, 4);
      const cone = new THREE.Mesh(coneGeo, ptr.slot === "A" ? rt.brass : rt.copper);
      cone.rotation.x = Math.PI;
      cone.position.set(x, 1.95, 0.25);
      rt.dynamicGroup.add(cone);
      rt.caliperMeshes.push(cone);
      rt.disposables.push(coneGeo);
    });

    if (primaryDict) {
      const drumGeo = new THREE.CylinderGeometry(0.58, 0.58, 1.25, 16);
      const drum = new THREE.Mesh(drumGeo, rt.copper);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(0, 0.65, -1.45);
      drum.castShadow = true;
      rt.dynamicGroup.add(drum);
      rt.hashDrum = drum;
      rt.disposables.push(drumGeo);
    }
  }, [primaryDict, primarySeq, restoreEpoch]);

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[320px] w-full overflow-hidden rounded-lg border border-[var(--border-hairline)]"
      data-engine="caliper_3d_sculptor"
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-label="3D Pointer Calipers & Hash Vault" />
      {lost ? (
        <div
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-[var(--bg-inset)]/90 text-xs text-[var(--ink-secondary)]"
        >
          Recovering GPU context...
        </div>
      ) : null}
      <div ref={labelLayerRef} className="pointer-events-none absolute inset-0 overflow-hidden">
        {pinTargets.map((pt) => (
          <span
            key={pt.id}
            style={{ opacity: 0, willChange: "transform" }}
            className="absolute left-0 top-0 whitespace-nowrap rounded bg-slate-950/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-100"
          >
            {pt.text}
          </span>
        ))}
      </div>
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between font-mono text-[11px] text-slate-300">
        <span className="rounded bg-slate-950/75 px-2 py-0.5">
          {primarySeq ? `${primarySeq.name} (${primarySeq.cells.length} slots)` : "Run Trace to populate Array Pedestals"}
        </span>
        {primaryDict ? (
          <span className="rounded bg-slate-950/75 px-2 py-0.5">
            HASH VAULT: {primaryDict.name} ({primaryDict.entries.length} keys)
          </span>
        ) : null}
      </div>
    </div>
  );
}
