"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { formatTaggedPyValue } from "@/lib/py-format";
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

export interface SpatialMemoryDioramaProps {
  memFlow: MemoryFlowModel | null;
  problem?: WorkbenchProblem | undefined;
  theme?: "light" | "dark";
  paused?: boolean;
  onFallbackTo2D?: () => void;
}

interface DioramaRuntime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  dynamicGroup: THREE.Group;
  benchMat: THREE.MeshStandardMaterial;
  gridHelper: THREE.GridHelper;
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

function addMatteBlockWithPlate(
  group: THREE.Group,
  disposables: Array<{ dispose: () => void }>,
  opts: {
    w: number;
    h: number;
    d: number;
    x: number;
    y: number;
    z: number;
    fillHex: string;
    edgeHex: string;
    plateOpts: Parameters<typeof paintArchitecturalPlateCanvas>[0];
  }
) {
  const geo = new THREE.BoxGeometry(opts.w, opts.h, opts.d);
  const mat = new THREE.MeshStandardMaterial({
    color: opts.fillHex,
    roughness: 0.62,
    metalness: 0.08,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(opts.x, opts.y, opts.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const edgeGeo = new THREE.EdgesGeometry(geo, 20);
  const edgeMat = new THREE.LineBasicMaterial({ color: opts.edgeHex });
  const edges = new THREE.LineSegments(edgeGeo, edgeMat);
  mesh.add(edges);

  const plateTex = buildPlateTexture(opts.plateOpts);
  const plateGeo = new THREE.PlaneGeometry(opts.w * 0.9, opts.d * 0.88);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex, toneMapped: false });
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.rotation.x = -Math.PI / 2;
  plate.position.set(0, opts.h / 2 + 0.004, 0);
  mesh.add(plate);

  disposables.push(geo, mat, edgeGeo, edgeMat, plateTex, plateGeo, plateMat);
}

/**
 * 3D Stack & Heap: Architectural Matte CAD Diorama.
 * - Matte two-tone blocks (`roughness: 0.62`, `metalness: 0.08`) + `THREE.EdgesGeometry` line overlays
 * - `2x` HiDPI `CanvasTexture` etched face plates directly on frames & heap blocks
 * - Standardized Camera HUD (`Iso | Front | Top | Reset`), zero auto-orbit, demand-only rendering (`0%` idle CPU)
 */
export function SpatialMemoryDiorama({
  memFlow,
  problem,
  theme = "light",
  onFallbackTo2D,
}: SpatialMemoryDioramaProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runtimeRef = useRef<DioramaRuntime | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  const [activePreset, setActivePreset] = useState<CameraPresetId | null>("iso");

  const effectiveSummary = useMemo(() => {
    const frames = memFlow?.stackFrames ?? [];
    const heaps = memFlow?.heapObjects ?? [];
    const sparse =
      heaps.length === 0 &&
      (frames.length === 0 || (frames.length === 1 && frames[0]!.bindings.length === 0));
    if (!sparse) {
      return { frames, heaps, wires: memFlow?.wires ?? [], isPreview: false };
    }
    const ex = problem?.examples[0];
    const fnLabel = problem?.entryFunction ? `${problem.entryFunction}()` : "solve()";
    const arg0 = ex?.input[0] !== undefined ? formatTaggedPyValue(ex.input[0]) : "[2, 7, 11, 15]";
    const arg1 =
      ex && ex.input.length > 1
        ? formatTaggedPyValue(ex.input[1])
        : ex
          ? formatTaggedPyValue(ex.expected)
          : "9";
    return {
      isPreview: true,
      frames: [
        {
          frameId: "preview-f0",
          name: fnLabel,
          line: 1,
          isActiveTop: true,
          bindings: [
            {
              varName: "nums",
              displayVal: arg0,
              targetHeapId: "preview-h0",
              scalarId: null,
              changed: true,
              isAlias: false,
              isRetVal: false,
            },
          ],
        },
      ],
      heaps: [
        {
          objId: "preview#0",
          entityId: "preview#0",
          pyType: (typeof ex?.input[0] === "string" ? "str" : "list") as "list" | "str",
          ownerNames: ["nums"],
          refCount: 1,
          isMutated: false,
          isAliased: false,
          isRead: true,
          preview: arg0,
        },
        {
          objId: "preview#1",
          entityId: "preview#1",
          pyType: "dict" as const,
          ownerNames: ["seen"],
          refCount: 1,
          isMutated: true,
          isAliased: false,
          isRead: false,
          preview: `goal: ${arg1}`,
        },
      ],
      wires: [
        {
          id: "preview-w0",
          fromFrameId: "preview-f0",
          fromVar: "nums",
          toObjId: "preview#0",
          kind: "active_read" as const,
          label: "REF",
        },
        {
          id: "preview-w1",
          fromFrameId: "preview-f0",
          fromVar: "seen",
          toObjId: "preview#1",
          kind: "active_write" as const,
          label: "STATE",
        },
      ],
    };
  }, [memFlow, problem]);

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

    const pal = getVizThemePalette(theme);
    const isDark = theme === "dark";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(pal.stageBg);

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      60
    );

    const target = new THREE.Vector3(0, 0.75, 0);
    const baseDist = 9.4;

    const key = new THREE.DirectionalLight("#FFFFFF", isDark ? 1.55 : 1.35);
    key.position.set(-5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);

    const fill = new THREE.DirectionalLight("#CBD5E1", 0.55);
    fill.position.set(6, 4, -4);
    scene.add(fill);
    scene.add(new THREE.HemisphereLight(isDark ? "#94A3B8" : "#FFFFFF", isDark ? "#0F172A" : "#CBD5E1", 0.7));

    const benchGeo = new THREE.PlaneGeometry(18, 12);
    const benchMat = new THREE.MeshStandardMaterial({
      color: pal.bgInset,
      roughness: 0.85,
      metalness: 0.04,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.rotation.x = -Math.PI / 2;
    bench.position.y = -0.16;
    bench.receiveShadow = true;
    scene.add(bench);

    const createGrid = (dark: boolean) => {
      const p = getVizThemePalette(dark ? "dark" : "light");
      const g = new THREE.GridHelper(14, 14, p.borderControl, p.borderSubtle);
      g.position.y = -0.15;
      return g;
    };

    let gridHelper = createGrid(isDark);
    scene.add(gridHelper);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    let rafId: number | null = null;
    let activeUntilMs = 0;
    let lastTs = performance.now();
    let visState = { visible: true, reducedMotion: false };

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

    const renderSingleFrame = () => {
      if (!renderer || !visState.visible) return;
      applyCameraFromPose();
      renderer.render(scene, camera);
    };

    const tick = (now: number) => {
      rafId = null;
      if (!visState.visible) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const stillDamping = orbit.stepDamp(dt);
      applyCameraFromPose();
      renderer?.render(scene, camera);
      if (stillDamping || now < activeUntilMs) {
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
      onDemandRender: () => triggerRender(180),
      onPresetActive: setActivePreset,
    });

    const visObserver = observeSceneVisibility(container, (next) => {
      visState = next;
      if (next.visible) {
        renderSingleFrame();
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
      runtime.disposables.forEach((d) => d.dispose());
      runtime.disposables = [];
      orbit.dispose();
      visObserver.dispose();
      gridHelper.dispose();
      benchGeo.dispose();
      benchMat.dispose();
      try {
        renderer?.dispose();
      } catch {
        // ignore dispose error
      }
    };

    const lease = webglContextPool.acquire({
      canvas,
      ownerId: "spatial_3d_memory",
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
        renderSingleFrame();
      },
      onDispose: disposeAll,
    });

    renderer.setPixelRatio(lease.getDpr());
    renderer.setSize(
      Math.max(300, container.clientWidth),
      Math.max(260, container.clientHeight),
      false
    );
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const runtime: DioramaRuntime = {
      renderer,
      scene,
      camera,
      dynamicGroup,
      benchMat,
      gridHelper,
      disposables: [],
      orbit,
      triggerRender,
      updateGridTheme: (dark: boolean) => {
        scene.remove(gridHelper);
        gridHelper.dispose();
        gridHelper = createGrid(dark);
        scene.add(gridHelper);
        runtime.gridHelper = gridHelper;
      },
    };
    runtimeRef.current = runtime;
    renderSingleFrame();

    return () => {
      runtimeRef.current = null;
      lease.release();
      disposeAll();
    };
    // Mount WebGL once cleanly, re-initializing only on GPU context restore
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreEpoch]);

  // Theme sync without recreating WebGL context
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    const pal = getVizThemePalette(theme);
    const isDark = theme === "dark";
    rt.scene.background = new THREE.Color(pal.stageBg);
    rt.benchMat.color.set(pal.bgInset);
    rt.updateGridTheme(isDark);
    rt.triggerRender(0);
  }, [theme]);

  // Rebuild architectural stack frames, heap blocks & conduits cleanly on step/theme update
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;

    rt.dynamicGroup.clear();
    rt.disposables.forEach((d) => d.dispose());
    rt.disposables = [];

    const pal = getVizThemePalette(theme);
    const { frames, heaps, wires } = effectiveSummary;

    const stackPositions = new Map<string, THREE.Vector3>();
    frames.slice(0, 5).forEach((fr, idx) => {
      const y = 0.14 + idx * 0.64;
      const pos = new THREE.Vector3(-2.15, y, 0.2);
      stackPositions.set(fr.frameId, pos);
      const varPreview = fr.bindings
        .slice(0, 2)
        .map((b) => `${b.varName}=${b.displayVal}`)
        .join("  ");
      addMatteBlockWithPlate(rt.dynamicGroup, rt.disposables, {
        w: 2.35,
        h: 0.44,
        d: 1.45,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        fillHex: fr.isActiveTop ? pal.bgSurface : pal.bgInset,
        edgeHex: fr.isActiveTop ? pal.accentPrimary : pal.borderControl,
        plateOpts: {
          theme,
          badge: fr.isActiveTop ? "ACTIVE STACK" : "FRAME",
          title: fr.name,
          subtitle: `${fr.bindings.length} locals · L${fr.line}`,
          lines: varPreview ? [varPreview] : [],
          accentHex: fr.isActiveTop ? pal.accentPrimary : pal.borderControl,
        },
      });
    });

    const heapPositions = new Map<string, THREE.Vector3>();
    heaps.slice(0, 6).forEach((hp, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const pos = new THREE.Vector3(1.55 + col * 1.95, 0.18 + row * 0.72, -0.5 + col * 0.95);
      heapPositions.set(hp.objId, pos);
      const accent = hp.isMutated
        ? pal.accentCompare
        : hp.isRead
          ? pal.accentPrimary
          : pal.accentMemory;
      addMatteBlockWithPlate(rt.dynamicGroup, rt.disposables, {
        w: 1.72,
        h: 0.48,
        d: 1.24,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        fillHex: hp.isMutated || hp.isRead ? pal.bgSurface : pal.bgInset,
        edgeHex: accent,
        plateOpts: {
          theme,
          badge: `${hp.pyType.toUpperCase()} ×${hp.refCount}`,
          title: hp.ownerNames[0] ? `${hp.ownerNames[0]} (${hp.objId})` : hp.objId,
          subtitle: hp.preview,
          accentHex: accent,
        },
      });
    });

    wires.slice(0, 6).forEach((w, idx) => {
      const startCenter = stackPositions.get(w.fromFrameId) ?? new THREE.Vector3(-2.15, 0.18, 0.2);
      const endCenter = heapPositions.get(w.toObjId);
      if (!endCenter) return;
      const start = new THREE.Vector3(startCenter.x + 1.18, startCenter.y + 0.08, startCenter.z);
      const end = new THREE.Vector3(endCenter.x - 0.88, endCenter.y + 0.08, endCenter.z);
      const mid = new THREE.Vector3(
        (start.x + end.x) * 0.5,
        Math.max(start.y, end.y) + 0.52 + (idx % 3) * 0.16,
        (start.z + end.z) * 0.5
      );
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const tubeGeo = new THREE.TubeGeometry(curve, 22, 0.028, 8, false);
      const wireColor =
        w.kind === "active_write" || w.kind === "alias"
          ? pal.accentCompare
          : w.kind === "active_read"
            ? pal.accentPrimary
            : pal.accentMemory;
      const tubeMat = new THREE.MeshStandardMaterial({
        color: wireColor,
        roughness: 0.45,
        metalness: 0.1,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      rt.dynamicGroup.add(tube);

      const tipGeo = new THREE.ConeGeometry(0.08, 0.2, 8);
      const tip = new THREE.Mesh(tipGeo, tubeMat);
      const tangent = curve.getTangent(1).normalize();
      tip.position.copy(end);
      tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
      rt.dynamicGroup.add(tip);

      rt.disposables.push(tubeGeo, tubeMat, tipGeo);
    });

    rt.triggerRender(280);
  }, [effectiveSummary, theme, restoreEpoch]);

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[340px] w-full overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--stage-bg)]"
      data-engine="spatial_3d_memory"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
        aria-label="3D Stack and Heap Architectural Diorama"
      />

      {/* Standardized Camera HUD Toolbar */}
      <div
        role="toolbar"
        aria-label="3D camera presets"
        className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-1"
      >
        {CAMERA_PRESET_SPECS.map((preset) => {
          const isAct = activePreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => runtimeRef.current?.orbit.applyPreset(preset.id)}
              className={`min-h-[28px] rounded px-2 font-mono text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent-primary)] ${
                isAct
                  ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {effectiveSummary.isPreview ? (
        <div className="pointer-events-none absolute top-3 right-3 z-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
          Example 1 Preview
        </div>
      ) : null}

      {webglFailed || contextLost ? (
        <div
          role="status"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[var(--bg-inset)]/95 p-6 text-center"
        >
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            {contextLost ? "WebGL Context Interrupted" : "3D Hardware Acceleration Unavailable"}
          </p>
          <p className="max-w-md text-xs text-[var(--ink-secondary)]">
            The canvas stays mounted so GPU recovery runs automatically when restored. All stepping and memory wires remain active in 2D Flow and Isometric Flow CAD.
          </p>
          {onFallbackTo2D ? (
            <button
              type="button"
              onClick={onFallbackTo2D}
              className="rounded-md bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-medium text-[var(--accent-primary-ink)]"
            >
              Switch to Isometric Flow CAD
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 font-mono text-[11px]">
        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-secondary)]">
          STACK ({effectiveSummary.frames.length}) &rarr; HEAP ({effectiveSummary.heaps.length})
        </span>
        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-muted)]">
          Drag to orbit &middot; Scroll to zoom
        </span>
      </div>
    </div>
  );
}
