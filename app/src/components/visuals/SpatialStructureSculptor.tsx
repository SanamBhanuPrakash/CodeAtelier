"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { WorkbenchProblem } from "@/lib/schemas";
import type { StepVisualSceneModel } from "@/lib/trace-narration";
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

export interface SpatialStructureSculptorProps {
  sceneModel: StepVisualSceneModel | null;
  problem?: WorkbenchProblem | undefined;
  theme?: "light" | "dark";
  paused?: boolean;
}

interface SculptorRuntime {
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

/**
 * 3D Structure Rig: Matte Architectural Columns + Dual Non-Color Calipers + Etched Hash Vault Rack.
 * - Replaces dark metallic blocks and spinning drum with crisp two-tone architectural geometry + EdgesGeometry
 * - Etches `[idx]` and values directly onto 2x HiDPI CanvasTexture plates (zero floating DOM pin drift)
 * - Includes Camera HUD (`Iso | Front | Top | Reset`), touch/mouse drag, and demand-only rendering (`0%` idle CPU)
 */
export function SpatialStructureSculptor({
  sceneModel,
  problem,
  theme = "light",
}: SpatialStructureSculptorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runtimeRef = useRef<SculptorRuntime | null>(null);
  const [lost, setLost] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  const [activePreset, setActivePreset] = useState<CameraPresetId | null>("iso");

  const resolvedStructure = useMemo(() => {
    const seq = sceneModel?.sequences[0];
    const dict = sceneModel?.dicts[0];
    if (seq && seq.cells.length > 0) {
      return {
        name: seq.name,
        cells: seq.cells.slice(0, 12),
        pointers: seq.pointers.slice(0, 2),
        dictName: dict?.name ?? null,
        dictEntries: dict?.entries.slice(0, 6) ?? [],
        isPreview: false,
      };
    }

    const ex = problem?.examples[0];
    let cells: Array<{ index: number; label: string }> = [
      { index: 0, label: "2" },
      { index: 1, label: "7" },
      { index: 2, label: "11" },
      { index: 3, label: "15" },
    ];
    if (ex?.input[0] !== undefined) {
      const first = ex.input[0];
      if (typeof first === "string") {
        cells = Array.from(first.slice(0, 10)).map((ch, idx) => ({ index: idx, label: `'${ch}'` }));
      } else if (
        first &&
        typeof first === "object" &&
        "__pyType" in first &&
        (first.__pyType === "list" || first.__pyType === "tuple")
      ) {
        cells = first.items.slice(0, 10).map((it, idx) => ({ index: idx, label: formatTaggedPyValue(it) }));
      }
    }
    return {
      name: "input",
      cells,
      pointers: [
        { varName: "L", index: 0, slot: "A" as const },
        ...(cells.length > 1 ? [{ varName: "R", index: cells.length - 1, slot: "B" as const }] : []),
      ],
      dictName: dict?.name ?? null,
      dictEntries: dict?.entries.slice(0, 6) ?? [],
      isPreview: true,
    };
  }, [sceneModel, problem]);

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
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      60
    );

    const target = new THREE.Vector3(0, 0.72, 0);
    const baseDist = 9.2;

    const key = new THREE.DirectionalLight("#FFFFFF", isDark ? 1.55 : 1.35);
    key.position.set(-4.5, 8.5, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    scene.add(new THREE.HemisphereLight(isDark ? "#94A3B8" : "#FFFFFF", isDark ? "#0F172A" : "#CBD5E1", 0.72));

    const benchGeo = new THREE.PlaneGeometry(18, 12);
    const benchMat = new THREE.MeshStandardMaterial({
      color: pal.bgInset,
      roughness: 0.86,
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
      if (next.visible) renderSingleFrame();
      else if (rafId !== null) {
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
        renderSingleFrame();
      },
      onDispose: disposeAll,
    });

    renderer.setPixelRatio(lease.getDpr());
    renderer.setSize(Math.max(300, container.clientWidth), Math.max(260, container.clientHeight), false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const rt: SculptorRuntime = {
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
    const { cells, pointers, dictEntries, dictName } = resolvedStructure;
    const count = Math.max(1, cells.length);
    const spacing = count > 8 ? 0.82 : 0.98;
    const startX = -((count - 1) * spacing) / 2;

    const ptrMap = new Map<number, { slot: "A" | "B"; varName: string }>();
    pointers.forEach((p) => {
      ptrMap.set(p.index, { slot: p.slot, varName: p.varName });
    });

    const maxNum = Math.max(
      1,
      ...cells.map((c) => {
        const parsed = Number(c.label.replace(/['"]/g, ""));
        return Number.isFinite(parsed) ? Math.abs(parsed) : 4;
      })
    );

    // Base plinth rail
    const railW = Math.max(3.6, count * spacing + 0.8);
    const railGeo = new THREE.BoxGeometry(railW, 0.14, 1.35);
    const railMat = new THREE.MeshStandardMaterial({
      color: pal.bgInset,
      roughness: 0.7,
      metalness: 0.06,
    });
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(0, -0.07, 0.35);
    rail.receiveShadow = true;
    rt.dynamicGroup.add(rail);
    const railEdgeGeo = new THREE.EdgesGeometry(railGeo, 20);
    const railEdgeMat = new THREE.LineBasicMaterial({ color: pal.borderControl });
    rail.add(new THREE.LineSegments(railEdgeGeo, railEdgeMat));
    rt.disposables.push(railGeo, railMat, railEdgeGeo, railEdgeMat);

    // Architectural indexed pedestals with CanvasTexture value plates
    cells.forEach((cell, i) => {
      const parsed = Number(cell.label.replace(/['"]/g, ""));
      const colH = Number.isFinite(parsed)
        ? Math.max(0.42, (Math.abs(parsed) / maxNum) * 1.65)
        : 0.78;
      const colW = Math.min(0.72, spacing * 0.78);
      const colD = 0.82;
      const ptr = ptrMap.get(i);
      const accent =
        ptr?.slot === "A"
          ? pal.accentPrimary
          : ptr?.slot === "B"
            ? pal.accentCompare
            : pal.borderControl;

      const geo = new THREE.BoxGeometry(colW, colH, colD);
      const mat = new THREE.MeshStandardMaterial({
        color: ptr ? pal.bgSurface : pal.bgInset,
        roughness: 0.62,
        metalness: 0.08,
      });
      const block = new THREE.Mesh(geo, mat);
      const x = startX + i * spacing;
      block.position.set(x, colH / 2, 0.35);
      block.castShadow = true;
      block.receiveShadow = true;
      rt.dynamicGroup.add(block);

      const edgeGeo = new THREE.EdgesGeometry(geo, 20);
      const edgeMat = new THREE.LineBasicMaterial({ color: accent });
      block.add(new THREE.LineSegments(edgeGeo, edgeMat));

      const tex = buildPlateTexture({
        width: 160,
        height: 112,
        theme,
        badge: ptr ? (ptr.slot === "A" ? `◆ [L] ${ptr.varName}` : `▲ [R] ${ptr.varName}`) : `[${i}]`,
        title: cell.label,
        subtitle: ptr ? `slot [${i}]` : undefined,
        accentHex: accent,
        align: "center",
      });
      const plateGeo = new THREE.PlaneGeometry(colW * 0.92, colD * 0.86);
      const plateMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const topPlate = new THREE.Mesh(plateGeo, plateMat);
      topPlate.rotation.x = -Math.PI / 2;
      topPlate.position.set(0, colH / 2 + 0.004, 0);
      block.add(topPlate);

      const frontPlateGeo = new THREE.PlaneGeometry(colW * 0.9, Math.min(0.42, colH * 0.78));
      const frontPlate = new THREE.Mesh(frontPlateGeo, plateMat);
      frontPlate.position.set(0, 0, colD / 2 + 0.004);
      block.add(frontPlate);

      rt.disposables.push(geo, mat, edgeGeo, edgeMat, tex, plateGeo, frontPlateGeo, plateMat);

      // Architectural caliper marker floating cleanly above active pointer columns
      if (ptr) {
        const markerMat = new THREE.MeshStandardMaterial({
          color: accent,
          roughness: 0.45,
          metalness: 0.1,
        });
        const markerGeo =
          ptr.slot === "A"
            ? new THREE.OctahedronGeometry(0.14, 0)
            : new THREE.ConeGeometry(0.14, 0.28, 4);
        const marker = new THREE.Mesh(markerGeo, markerMat);
        if (ptr.slot === "B") marker.rotation.x = Math.PI;
        marker.position.set(x, colH + 0.36, 0.35);
        rt.dynamicGroup.add(marker);

        const badgeTex = buildPlateTexture({
          width: 168,
          height: 76,
          theme,
          title: ptr.slot === "A" ? `◆ [L] ${ptr.varName}=${i}` : `▲ [R] ${ptr.varName}=${i}`,
          accentHex: accent,
          align: "center",
        });
        const badgeGeo = new THREE.PlaneGeometry(0.88, 0.4);
        const badgeMat = new THREE.MeshBasicMaterial({ map: badgeTex, toneMapped: false, side: THREE.DoubleSide });
        const badgePlane = new THREE.Mesh(badgeGeo, badgeMat);
        badgePlane.position.set(x, colH + 0.74, 0.35);
        rt.dynamicGroup.add(badgePlane);

        rt.disposables.push(markerGeo, markerMat, badgeTex, badgeGeo, badgeMat);
      }
    });

    // Rear Architectural Hash Vault Rack (segmented readable tiles)
    if (dictName) {
      const entries = dictEntries.length > 0 ? dictEntries : [{ key: "empty", value: "{}" }];
      const rackSpacing = 1.15;
      const rackStartX = -((entries.length - 1) * rackSpacing) / 2;
      entries.forEach((ent, idx) => {
        const tileGeo = new THREE.BoxGeometry(0.98, 0.38, 0.74);
        const tileMat = new THREE.MeshStandardMaterial({
          color: pal.bgSurface,
          roughness: 0.62,
          metalness: 0.08,
        });
        const tile = new THREE.Mesh(tileGeo, tileMat);
        tile.position.set(rackStartX + idx * rackSpacing, 0.24, -1.55);
        tile.castShadow = true;
        rt.dynamicGroup.add(tile);

        const tileEdgeGeo = new THREE.EdgesGeometry(tileGeo, 20);
        const tileEdgeMat = new THREE.LineBasicMaterial({ color: pal.accentMemory });
        tile.add(new THREE.LineSegments(tileEdgeGeo, tileEdgeMat));

        const tileTex = buildPlateTexture({
          width: 192,
          height: 112,
          theme,
          badge: dictName,
          title: `${ent.key} -> ${ent.value}`,
          accentHex: pal.accentMemory,
          align: "center",
        });
        const plateGeo = new THREE.PlaneGeometry(0.9, 0.66);
        const plateMat = new THREE.MeshBasicMaterial({ map: tileTex, toneMapped: false });
        const top = new THREE.Mesh(plateGeo, plateMat);
        top.rotation.x = -Math.PI / 2;
        top.position.set(0, 0.194, 0);
        tile.add(top);

        rt.disposables.push(tileGeo, tileMat, tileEdgeGeo, tileEdgeMat, tileTex, plateGeo, plateMat);
      });
    }

    rt.triggerRender(240);
  }, [resolvedStructure, theme, restoreEpoch]);

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[340px] w-full overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--stage-bg)]"
      data-engine="caliper_3d_sculptor"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
        aria-label="3D Structure Rig and Pointer Calipers"
      />

      {/* Standardized Camera HUD */}
      <div
        role="toolbar"
        aria-label="3D camera presets"
        className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-1"
      >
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

      {resolvedStructure.isPreview ? (
        <div className="pointer-events-none absolute top-3 right-3 z-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
          Example 1 Preview
        </div>
      ) : null}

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
          {resolvedStructure.name}[{resolvedStructure.cells.length}]
          {resolvedStructure.dictName ? ` · ${resolvedStructure.dictName}{${resolvedStructure.dictEntries.length}}` : ""}
        </span>
        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-muted)]">
          Drag to orbit &middot; Scroll to zoom
        </span>
      </div>
    </div>
  );
}
