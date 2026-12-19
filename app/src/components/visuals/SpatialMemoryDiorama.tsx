"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { ExplanationDepth } from "@/lib/explanation-engine";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { WorkbenchProblem } from "@/lib/schemas";
import type { MemoryFlowModel, StepVisualSceneModel } from "@/lib/trace-narration";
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
import { VisualExplanationFooter } from "@/components/visuals/VisualExplanationFooter";

export interface SpatialMemoryDioramaProps {
  memFlow: MemoryFlowModel | null;
  problem?: WorkbenchProblem | undefined;
  theme?: "light" | "dark";
  paused?: boolean;
  onFallbackTo2D?: () => void;
  voice?: "story" | "plain" | undefined;
  depth?: ExplanationDepth | undefined;
  sceneModel?: StepVisualSceneModel | null | undefined;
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
  setFraming: (targetX: number, targetY: number, targetZ: number, dist: number) => void;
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
    roughness: 0.6,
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
  plate.position.set(0, opts.h / 2 + 0.005, 0);
  mesh.add(plate);

  disposables.push(geo, mat, edgeGeo, edgeMat, plateTex, plateGeo, plateMat);
}

function addFloorZonePad(
  group: THREE.Group,
  disposables: Array<{ dispose: () => void }>,
  opts: {
    x: number;
    z: number;
    w: number;
    d: number;
    fillHex: string;
    accentHex: string;
    plaqueZ: number;
    badge: string;
    title: string;
    subtitle: string;
    theme: "light" | "dark";
  }
) {
  const padGeo = new THREE.BoxGeometry(opts.w, 0.03, opts.d);
  const padMat = new THREE.MeshStandardMaterial({
    color: opts.fillHex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.set(opts.x, -0.135, opts.z);
  pad.receiveShadow = true;
  group.add(pad);

  const padEdgeGeo = new THREE.EdgesGeometry(padGeo, 20);
  const padEdgeMat = new THREE.LineBasicMaterial({ color: opts.accentHex });
  pad.add(new THREE.LineSegments(padEdgeGeo, padEdgeMat));

  const plaqueTex = buildPlateTexture({
    width: 280,
    height: 112,
    theme: opts.theme,
    badge: opts.badge,
    title: opts.title,
    subtitle: opts.subtitle,
    accentHex: opts.accentHex,
    align: "center",
  });
  const plaqueGeo = new THREE.PlaneGeometry(Math.min(opts.w * 0.92, 2.7), 1.05);
  const plaqueMat = new THREE.MeshBasicMaterial({ map: plaqueTex, toneMapped: false });
  const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
  plaque.rotation.x = -Math.PI / 2;
  plaque.position.set(opts.x, -0.116, opts.plaqueZ);
  group.add(plaque);

  disposables.push(padGeo, padMat, padEdgeGeo, padEdgeMat, plaqueTex, plaqueGeo, plaqueMat);
}

/**
 * 3D Stack & Heap: Architectural Matte CAD Diorama.
 * - Matte two-tone blocks (`roughness: 0.6`, `metalness: 0.08`) + `THREE.EdgesGeometry` line overlays
 * - Key, fill, and cool rim lighting for crisp matte depth separation
 * - Etched floor zone plaques (`STACK · Frames` & `HEAP · Objects`) + `2x` HiDPI block face plates
 * - Standardized Camera HUD (`Iso | Front | Top | Reset`), zero auto-orbit, demand-only rendering (`0%` idle CPU)
 */
export function SpatialMemoryDiorama({
  memFlow,
  problem,
  theme = "light",
  onFallbackTo2D,
  voice = "plain",
  depth = "standard",
  sceneModel,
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

  const aliasCount = useMemo(
    () => effectiveSummary.heaps.filter((h) => h.isAliased || h.refCount > 1).length,
    [effectiveSummary.heaps]
  );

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
      80
    );

    const target = new THREE.Vector3(0.28, 0.72, 0.28);
    let baseDist = 11.8;

    const key = new THREE.DirectionalLight("#FFFFFF", isDark ? 1.55 : 1.35);
    key.position.set(-5.5, 9.5, 6.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    scene.add(key);

    const fill = new THREE.DirectionalLight("#CBD5E1", 0.52);
    fill.position.set(6.5, 4.2, 4.0);
    scene.add(fill);

    // Subtle cool rim light carves matte silhouettes sharply off the stage backdrop
    const rim = new THREE.DirectionalLight(isDark ? "#93C5FD" : "#E0F2FE", isDark ? 0.95 : 0.65);
    rim.position.set(5.5, 6.8, -7.5);
    scene.add(rim);

    scene.add(
      new THREE.HemisphereLight(isDark ? "#94A3B8" : "#FFFFFF", isDark ? "#0F172A" : "#CBD5E1", 0.68)
    );

    const benchGeo = new THREE.PlaneGeometry(24, 16);
    const benchMat = new THREE.MeshStandardMaterial({
      color: pal.bgInset,
      roughness: 0.88,
      metalness: 0.04,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.rotation.x = -Math.PI / 2;
    bench.position.y = -0.16;
    bench.receiveShadow = true;
    scene.add(bench);

    const createGrid = (dark: boolean) => {
      const p = getVizThemePalette(dark ? "dark" : "light");
      const g = new THREE.GridHelper(18, 18, p.borderControl, p.borderSubtle);
      g.position.y = -0.152;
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
      setFraming: (tx, ty, tz, dist) => {
        target.set(tx, ty, tz);
        baseDist = dist;
      },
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

  // Rebuild architectural stack frames, heap blocks, floor zone plaques & reference conduits
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;

    rt.dynamicGroup.clear();
    rt.disposables.forEach((d) => d.dispose());
    rt.disposables = [];

    const pal = getVizThemePalette(theme);
    const { frames, heaps, wires } = effectiveSummary;
    const visibleFrames = frames.slice(0, 5);
    const visibleHeaps = heaps.slice(0, 6);

    // Adjust camera framing cleanly so Stack slabs (left) and Heap vaults (right) never clip
    const heapRows = Math.max(1, Math.ceil(visibleHeaps.length / 2));
    const maxStackH = 0.14 + Math.max(0, visibleFrames.length - 1) * 0.62;
    const maxHeapH = 0.18 + (heapRows - 1) * 0.7;
    const maxY = Math.max(maxStackH, maxHeapH, 0.8);
    const framingDist = Math.max(12.2, 11.4 + Math.max(0, visibleFrames.length - 2) * 0.55 + Math.max(0, heapRows - 1) * 0.5);
    rt.setFraming(0.25, maxY * 0.42 + 0.25, 0.35, framingDist);

    // Etched floor zone pads + plaques cleanly anchoring STACK and HEAP domains
    addFloorZonePad(rt.dynamicGroup, rt.disposables, {
      x: -2.2,
      z: 0.15,
      w: 2.95,
      d: 2.15,
      fillHex: pal.bgSurface,
      accentHex: pal.accentPrimary,
      plaqueZ: 1.88,
      badge: "CALL ZONE",
      title: "STACK · Frames",
      subtitle: `${frames.length} active frame${frames.length === 1 ? "" : "s"}`,
      theme,
    });

    addFloorZonePad(rt.dynamicGroup, rt.disposables, {
      x: 2.28,
      z: 0.05,
      w: 4.18,
      d: 2.65,
      fillHex: pal.bgSurface,
      accentHex: pal.accentMemory,
      plaqueZ: 1.98,
      badge: "OBJECT ZONE",
      title: "HEAP · Objects",
      subtitle: `${heaps.length} mutable object${heaps.length === 1 ? "" : "s"}`,
      theme,
    });

    // Subtle divider hairline separating Stack and Heap zones
    const divGeo = new THREE.BoxGeometry(0.03, 0.015, 3.8);
    const divMat = new THREE.MeshBasicMaterial({ color: pal.borderControl });
    const divider = new THREE.Mesh(divGeo, divMat);
    divider.position.set(-0.26, -0.142, 0.38);
    rt.dynamicGroup.add(divider);
    rt.disposables.push(divGeo, divMat);

    const stackPositions = new Map<string, THREE.Vector3>();
    visibleFrames.forEach((fr, idx) => {
      const y = 0.12 + idx * 0.62;
      const pos = new THREE.Vector3(-2.2, y, 0.15);
      stackPositions.set(fr.frameId, pos);
      const varPreview = fr.bindings
        .slice(0, 2)
        .map((b) => `${b.varName}=${b.displayVal}`)
        .join("  ");
      addMatteBlockWithPlate(rt.dynamicGroup, rt.disposables, {
        w: 2.32,
        h: 0.44,
        d: 1.44,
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
    visibleHeaps.forEach((hp, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const pos = new THREE.Vector3(1.36 + col * 1.88, 0.16 + row * 0.7, -0.45 + col * 0.92);
      heapPositions.set(hp.objId, pos);
      const accent = hp.isMutated
        ? pal.accentCompare
        : hp.isRead
          ? pal.accentPrimary
          : pal.accentMemory;
      addMatteBlockWithPlate(rt.dynamicGroup, rt.disposables, {
        w: 1.66,
        h: 0.48,
        d: 1.2,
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
      const startCenter = stackPositions.get(w.fromFrameId) ?? new THREE.Vector3(-2.2, 0.18, 0.15);
      const endCenter = heapPositions.get(w.toObjId);
      if (!endCenter) return;
      const start = new THREE.Vector3(startCenter.x + 1.16, startCenter.y + 0.08, startCenter.z);
      const end = new THREE.Vector3(endCenter.x - 0.85, endCenter.y + 0.08, endCenter.z);
      const mid = new THREE.Vector3(
        (start.x + end.x) * 0.5,
        Math.max(start.y, end.y) + 0.52 + (idx % 3) * 0.16,
        (start.z + end.z) * 0.5
      );
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const tubeGeo = new THREE.TubeGeometry(curve, 22, 0.03, 8, false);
      const wireColor =
        w.kind === "active_write" || w.kind === "alias"
          ? pal.accentCompare
          : w.kind === "active_read"
            ? pal.accentPrimary
            : pal.accentMemory;
      const tubeMat = new THREE.MeshStandardMaterial({
        color: wireColor,
        roughness: 0.42,
        metalness: 0.1,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      rt.dynamicGroup.add(tube);

      const tipGeo = new THREE.ConeGeometry(0.085, 0.21, 8);
      const tip = new THREE.Mesh(tipGeo, tubeMat);
      const tangent = curve.getTangent(1).normalize();
      tip.position.copy(end);
      tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
      rt.dynamicGroup.add(tip);

      rt.disposables.push(tubeGeo, tubeMat, tipGeo);
    });

    rt.triggerRender(280);
  }, [effectiveSummary, theme, restoreEpoch]);

  const liveFrames = effectiveSummary.frames.length;
  const liveHeaps = effectiveSummary.heaps.length;
  const liveWires = effectiveSummary.wires.length;
  const lineSuffix = sceneModel ? ` at line ${sceneModel.cleanLine}` : "";

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--stage-bg)]"
      data-engine="spatial_3d_memory"
    >
      <div
        ref={containerRef}
        className="relative min-h-[360px] w-full flex-1 overflow-hidden"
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

        {/* Semantic color legend + preview marker */}
        <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex flex-wrap items-center justify-end gap-1.5 font-mono text-[10px]">
          <span className="inline-flex items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-secondary)]">
            <span className="inline-block size-2 rounded-full bg-[var(--accent-primary)]" />
            Stack
            <span className="inline-block size-2 rounded-full bg-[var(--accent-memory)]" />
            Heap
            <span className="inline-block size-2 rounded-full bg-[var(--accent-compare)]" />
            Mutated
          </span>
          {effectiveSummary.isPreview ? (
            <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-secondary)]">
              Example 1 Preview
            </span>
          ) : null}
        </div>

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
            STACK ({liveFrames}) &rarr; HEAP ({liveHeaps}) &middot; {liveWires} REFS
          </span>
          <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-muted)]">
            Drag to orbit &middot; Scroll to zoom
          </span>
        </div>
      </div>

      <VisualExplanationFooter
        title="3D Stack & Heap Diorama"
        depth={depth}
        voice={voice}
        liveMetricLabel="Memory"
        liveMetricValue={`${liveFrames} frame${liveFrames === 1 ? "" : "s"} · ${liveHeaps} obj${liveHeaps === 1 ? "" : "s"} · ${liveWires} ref${liveWires === 1 ? "" : "s"}`}
        whatPlain={`Showing ${liveFrames} stack frame${liveFrames === 1 ? "" : "s"} on the left and ${liveHeaps} heap object${liveHeaps === 1 ? "" : "s"} on the right${lineSuffix}. Curved tubes represent live references pointing from local variable names to mutable values${aliasCount > 0 ? ` (${aliasCount} object${aliasCount === 1 ? " is" : "s are"} shared by multiple names)` : ""}.`}
        whatStory={`Think of the left Stack pad as your active desk trays — one small tray per running function call holding name tags. The right Heap warehouse stores the actual heavy boxes (lists and dicts), connected by ${liveWires} color-coded pointer cables${aliasCount > 0 ? `, with ${aliasCount} box${aliasCount === 1 ? "" : "es"} shared by more than one tag` : ""}.`}
        beginnerTip="A variable on the Stack does not copy a whole list or dict; it stores a lightweight reference arrow to the single object sitting on the Heap."
        whyThisViewHelps="Separating the two pads makes mutating bugs obvious: changing a Heap box through one amber cable updates what every other name pointing to that box sees."
        deepNote="Stack frames follow strict LIFO allocation and vanish on function return, while Heap objects remain alive until their reference count reaches zero (or cyclic GC reclaims them). Amber conduits flag active writes or alias hazards."
        testId="spatial-memory-footer"
      />
    </div>
  );
}
