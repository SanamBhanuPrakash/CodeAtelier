"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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

export interface SpatialMemoryDioramaProps {
  memFlow: MemoryFlowModel | null;
  theme?: "light" | "dark";
  paused?: boolean;
  onFallbackTo2D?: () => void;
}

interface PinSpec {
  id: string;
  label: string;
  sub: string;
  worldPos: THREE.Vector3;
  tone: "stack" | "heap" | "wire";
}

interface DioramaRuntime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  dynamicGroup: THREE.Group;
  benchMat: THREE.MeshStandardMaterial;
  stackMat: THREE.MeshPhysicalMaterial;
  heapMat: THREE.MeshPhysicalMaterial;
  activeMat: THREE.MeshPhysicalMaterial;
  beadGeo: THREE.SphereGeometry;
  beadMat: THREE.MeshBasicMaterial;
  studio: StudioRig;
  electronBeads: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number }>;
  dynamicDisposables: Array<{ dispose: () => void }>;
}

/**
 * Engine 01: 3D Conductive Memory Vaults & Call Stack Diorama
 * Mounts WebGLRenderer & PMREM studio ONCE per component lifecycle (zero per-step teardown!).
 * Stepping updates only lightweight geometries inside `dynamicGroup` while maintaining smooth camera inertia.
 */
export function SpatialMemoryDiorama({
  memFlow,
  theme = "dark",
  paused = false,
  onFallbackTo2D,
}: SpatialMemoryDioramaProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pinsLayerRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<DioramaRuntime | null>(null);
  const pausedRef = useRef(paused);
  const pinSpecsRef = useRef<PinSpec[]>([]);
  const [contextLost, setContextLost] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const pinSpecs = useMemo<PinSpec[]>(() => {
    const pins: PinSpec[] = [];
    const frames = memFlow?.stackFrames ?? [];
    const heaps = memFlow?.heapObjects ?? [];
    frames.slice(0, 5).forEach((f, idx) => {
      pins.push({
        id: `stack-${f.frameId}-${idx}`,
        label: f.name,
        sub: `${f.bindings.length} vars • L${f.line}`,
        worldPos: new THREE.Vector3(-2.6, 0.35 + idx * 0.72, 0.4),
        tone: "stack",
      });
    });
    heaps.slice(0, 6).forEach((h, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      pins.push({
        id: `heap-${h.objId}`,
        label: h.objId,
        sub: h.pyType.toUpperCase(),
        worldPos: new THREE.Vector3(1.55 + col * 1.45, 0.45 + row * 0.88, -0.4 + col * 0.65),
        tone: "heap",
      });
    });
    if (pins.length === 0) {
      pins.push(
        {
          id: "stack-idle",
          label: "Call Frame Dock",
          sub: "Run Trace to allocate",
          worldPos: new THREE.Vector3(-2.5, 0.6, 0),
          tone: "stack",
        },
        {
          id: "heap-idle",
          label: "Heap Register Vault",
          sub: "Objects materialize here",
          worldPos: new THREE.Vector3(2.1, 0.6, 0),
          tone: "heap",
        }
      );
    }
    return pins;
  }, [memFlow]);

  useEffect(() => {
    pinSpecsRef.current = pinSpecs;
  }, [pinSpecs]);

  // Persistent Mount Effect: NEVER tears down WebGL context when stepping or pausing
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      queueMicrotask(() => setWebglFailed(true));
      return;
    }

    const lease = webglContextPool.acquire({
      canvas,
      ownerId: "diorama_3d_metal",
      onContextLost: () => setContextLost(true),
      onContextRestored: () => {
        setContextLost(false);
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
    renderer.setSize(
      Math.max(300, container.clientWidth),
      Math.max(260, container.clientHeight),
      false
    );
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? "#0d1017" : "#ebe7dc");
    const studio = buildStudioEnvironment(renderer, theme);
    scene.environment = studio.envMap;

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      60
    );
    const baseCam = new THREE.Vector3(0.1, 4.4, 8.9);
    camera.position.copy(baseCam);
    camera.lookAt(0, 0.85, 0);

    const key = new THREE.DirectionalLight("#fff5e6", isDark ? 2.4 : 2.1);
    key.position.set(-4.5, 8.0, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);

    const fill = new THREE.DirectionalLight("#93c5fd", 0.75);
    fill.position.set(6, 3, -3);
    scene.add(fill);
    scene.add(new THREE.HemisphereLight(isDark ? "#64748b" : "#ffffff", "#1e1b18", 0.35));

    const benchGeo = new THREE.PlaneGeometry(18, 12);
    const benchMat = new THREE.MeshStandardMaterial({
      color: isDark ? "#121622" : "#e2ddd0",
      roughness: 0.86,
      metalness: 0.08,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.rotation.x = -Math.PI / 2;
    bench.position.y = -0.15;
    bench.receiveShadow = true;
    scene.add(bench);

    const grid = new THREE.GridHelper(14, 14, isDark ? "#263046" : "#c7c0af", isDark ? "#192030" : "#d9d4c7");
    grid.position.y = -0.14;
    scene.add(grid);

    const stackMat = createConductorMaterial("brass", studio.envMap, 0.22, studio.grainMap);
    const heapMat = createConductorMaterial("steel", studio.envMap, 0.16, studio.grainMap);
    const activeMat = createConductorMaterial("copper", studio.envMap, 0.14, studio.grainMap);
    const beadGeo = new THREE.SphereGeometry(0.085, 14, 14);
    const beadMat = new THREE.MeshBasicMaterial({ color: "#38bdf8" });

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    const runtime: DioramaRuntime = {
      renderer,
      scene,
      camera,
      dynamicGroup,
      benchMat,
      stackMat,
      heapMat,
      activeMat,
      beadGeo,
      beadMat,
      studio,
      electronBeads: [],
      dynamicDisposables: [],
    };
    runtimeRef.current = runtime;

    let targetYaw = 0;
    let targetPitch = 0;
    let curYaw = 0;
    let curPitch = 0;

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const rect = container.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2));
      targetYaw = nx * 0.28;
      targetPitch = -ny * 0.09;
    };
    const handlePointerLeave = () => {
      targetYaw = 0;
      targetPitch = 0;
    };
    container.addEventListener("pointermove", handlePointerMove);
    container.addEventListener("pointerleave", handlePointerLeave);

    let rafId: number | null = null;
    let lastTs = performance.now();
    let elapsed = 0;
    let visible = true;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    const projVec = new THREE.Vector3();

    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(([entry]) => {
            visible = Boolean(entry?.isIntersecting);
          })
        : null;
    io?.observe(container);

    const tick = (now: number) => {
      const dt = Math.min(1 / 30, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      if (visible && !document.hidden) {
        if (!pausedRef.current && !reduced) {
          elapsed += dt;
        }
        const damp = 1 - Math.exp(-5.5 * dt);
        curYaw += (targetYaw - curYaw) * damp;
        curPitch += (targetPitch - curPitch) * damp;

        const idleSway = reduced || pausedRef.current ? 0 : Math.sin(elapsed * 0.6) * 0.08;
        const angle = curYaw + idleSway;
        const radius = baseCam.z;
        camera.position.set(
          Math.sin(angle) * radius,
          baseCam.y + curPitch * 1.4,
          Math.cos(angle) * radius
        );
        camera.lookAt(0, 0.75, 0);

        for (const item of runtime.electronBeads) {
          const t = ((elapsed * 0.55 + item.offset) % 1 + 1) % 1;
          item.curve.getPointAt(t, item.mesh.position);
        }

        renderer?.render(scene, camera);

        const layer = pinsLayerRef.current;
        const specs = pinSpecsRef.current;
        if (layer) {
          const w = container.clientWidth;
          const h = container.clientHeight;
          const nodes = layer.children;
          for (let i = 0; i < Math.min(nodes.length, specs.length); i += 1) {
            const spec = specs[i];
            const el = nodes[i] as HTMLElement | undefined;
            if (!spec || !el) continue;
            projVec.copy(spec.worldPos).project(camera);
            if (projVec.z > 1 || projVec.z < -1) {
              el.style.opacity = "0";
              continue;
            }
            const px = Math.max(48, Math.min(w - 48, (projVec.x * 0.5 + 0.5) * w));
            const py = Math.max(24, Math.min(h - 24, (-projVec.y * 0.5 + 0.5) * h));
            el.style.opacity = "1";
            el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      runtimeRef.current = null;
      if (rafId !== null) cancelAnimationFrame(rafId);
      io?.disconnect();
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);
      runtime.dynamicDisposables.forEach((d) => d.dispose());
      grid.dispose();
      benchGeo.dispose();
      benchMat.dispose();
      stackMat.dispose();
      heapMat.dispose();
      activeMat.dispose();
      beadGeo.dispose();
      beadMat.dispose();
      studio.dispose();
      lease.release();
      try {
        renderer?.dispose();
      } catch {
        // ignore dispose error
      }
    };
    // Mount WebGL once cleanly, only re-initializing after GPU context restore
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreEpoch]);

  // Theme sync without recreating WebGL context
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    const isDark = theme === "dark";
    rt.scene.background = new THREE.Color(isDark ? "#0d1017" : "#ebe7dc");
    rt.benchMat.color.set(isDark ? "#121622" : "#e2ddd0");
  }, [theme]);

  // Lightweight dynamic mesh sync when trace steps advance (zero WebGL teardown!)
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;

    rt.dynamicGroup.clear();
    rt.dynamicDisposables.forEach((d) => d.dispose());
    rt.dynamicDisposables = [];
    rt.electronBeads = [];

    const frames = memFlow?.stackFrames ?? [];
    const heaps = memFlow?.heapObjects ?? [];
    const wires = memFlow?.wires ?? [];

    const stackCount = Math.max(1, Math.min(5, frames.length));
    // Ground shadow beneath stack tower
    const stackShadow = createContactShadowMesh(2.2, 1.5, rt.studio.shadowMap);
    stackShadow.position.set(-2.6, -0.13, 0.15);
    rt.dynamicGroup.add(stackShadow);
    rt.dynamicDisposables.push(stackShadow.geometry, stackShadow.material as THREE.Material);

    for (let i = 0; i < stackCount; i += 1) {
      const geo = createChamferSlabGeometry(2.15, 0.42, 1.45, 0.045);
      const isTop = i === stackCount - 1;
      const mesh = new THREE.Mesh(geo, isTop ? rt.activeMat : rt.stackMat);
      mesh.position.set(-2.6, 0.12 + i * 0.64, 0.15);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      rt.dynamicGroup.add(mesh);
      rt.dynamicDisposables.push(geo);
    }

    const heapCount = Math.max(1, Math.min(6, heaps.length));
    const heapPositions = new Map<string, THREE.Vector3>();
    for (let i = 0; i < heapCount; i += 1) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const geo = createChamferSlabGeometry(1.18, 0.46, 1.18, 0.045);
      const h = heaps[i];
      const highlighted = Boolean(h?.isMutated || h?.isRead);
      const mesh = new THREE.Mesh(geo, highlighted ? rt.activeMat : rt.heapMat);
      const pos = new THREE.Vector3(1.55 + col * 1.45, 0.16 + row * 0.78, -0.35 + col * 0.7);
      mesh.position.copy(pos);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      rt.dynamicGroup.add(mesh);
      if (row === 0) {
        const hs = createContactShadowMesh(1.2, 1.2, rt.studio.shadowMap);
        hs.position.set(pos.x, -0.13, pos.z);
        rt.dynamicGroup.add(hs);
        rt.dynamicDisposables.push(hs.geometry, hs.material as THREE.Material);
      }
      if (h) heapPositions.set(h.objId, pos);
      rt.dynamicDisposables.push(geo);
    }

    const activeWires = wires.slice(0, 6);
    activeWires.forEach((w, idx) => {
      const end = heapPositions.get(w.toObjId) ?? new THREE.Vector3(2.1, 0.5, 0);
      const start = new THREE.Vector3(-1.5, 0.25 + (idx % stackCount) * 0.52, 0.15);
      const mid = new THREE.Vector3(
        (start.x + end.x) * 0.5,
        Math.max(start.y, end.y) + 0.85 + (idx % 3) * 0.22,
        (start.z + end.z) * 0.5 + (idx % 2 === 0 ? 0.35 : -0.35)
      );
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.025, 8, false);
      const activeWire = w.kind === "active_write" || w.kind === "alias";
      const tubeMat = new THREE.MeshStandardMaterial({
        color: activeWire ? "#f59e0b" : "#38bdf8",
        emissive: activeWire ? "#b45309" : "#0369a1",
        emissiveIntensity: 0.65,
        roughness: 0.3,
        metalness: 0.5,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      rt.dynamicGroup.add(tube);
      rt.dynamicDisposables.push(tubeGeo, tubeMat);

      const bead = new THREE.Mesh(rt.beadGeo, rt.beadMat);
      rt.dynamicGroup.add(bead);
      rt.electronBeads.push({ mesh: bead, curve, offset: idx * 0.18 });
    });
  }, [memFlow, restoreEpoch]);

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[320px] w-full overflow-hidden rounded-lg border border-[var(--border-hairline)]"
      data-engine="diorama_3d_metal"
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-label="3D Conductive Memory Vaults" />

      {webglFailed || contextLost ? (
        <div
          role="status"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[var(--bg-inset)]/95 p-6 text-center backdrop-blur-sm"
        >
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            {contextLost ? "WebGL Context Interrupted" : "3D Hardware Acceleration Unavailable"}
          </p>
          <p className="max-w-md text-xs text-[var(--ink-secondary)]">
            The canvas stays mounted so GPU recovery runs automatically when restored. All stepping and memory wires remain active in 2D Flow and Iso CAD.
          </p>
          {onFallbackTo2D ? (
            <button
              type="button"
              onClick={onFallbackTo2D}
              className="rounded-md bg-[var(--accent-brand)] px-3 py-1.5 text-xs font-medium text-white"
            >
              Switch to 2D Flow / Iso CAD
            </button>
          ) : null}
        </div>
      ) : null}

      <div ref={pinsLayerRef} className="pointer-events-none absolute inset-0 overflow-hidden">
        {pinSpecs.map((pin) => (
          <div
            key={pin.id}
            style={{ opacity: 0, willChange: "transform" }}
            className="absolute left-0 top-0 whitespace-nowrap rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)]/90 px-2 py-0.5 text-[11px] shadow-sm"
          >
            <span className="font-mono font-semibold text-[var(--ink-primary)]">{pin.label}</span>{" "}
            <span className="font-mono text-[10px] text-[var(--ink-muted)]">{pin.sub}</span>
          </div>
        ))}
      </div>

      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-mono text-slate-300">
        <span className="rounded bg-slate-950/75 px-2 py-0.5">
          CHAMFER CONDUCTOR RIG • STACK ({memFlow?.stackFrames.length ?? 0}) &rarr; HEAP ({memFlow?.heapObjects.length ?? 0})
        </span>
        <span className="rounded bg-slate-950/75 px-2 py-0.5">HOVER TO LEAN CAMERA</span>
      </div>
    </div>
  );
}
