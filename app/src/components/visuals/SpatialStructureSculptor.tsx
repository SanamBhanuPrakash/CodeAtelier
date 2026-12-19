"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { computeWaterOverlay } from "@/lib/domain-topology";
import type { ExplanationDepth } from "@/lib/explanation-engine";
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
import { VisualExplanationFooter } from "@/components/visuals/VisualExplanationFooter";

export interface SpatialStructureSculptorProps {
  sceneModel: StepVisualSceneModel | null;
  problem?: WorkbenchProblem | undefined;
  theme?: "light" | "dark";
  paused?: boolean;
  voice?: "story" | "plain" | undefined;
  depth?: ExplanationDepth | undefined;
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

function parseNumericLabel(raw: string): number | null {
  const cleaned = raw.replace(/^["']|["']$/g, "").trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * 3D Structure Rig: Matte Architectural Columns + Domain-Aware 3D Water Overlay +
 * Dual Non-Color Caliper Gates (`◆L` / `▲R`) + Etched Hash Vault Rack.
 * - On `trapping-rain-water-hard` and `container-most-water`, renders true-scale translucent
 *   Cobalt water columns (`MeshPhysicalMaterial`, `opacity: 0.55`) via `computeWaterOverlay`
 * - Etches `[idx]` and values directly onto 2x HiDPI CanvasTexture plates (zero DOM drift)
 * - Includes Camera HUD (`Iso | Front | Top | Reset`), touch/mouse drag, and demand-only rendering
 */
export function SpatialStructureSculptor({
  sceneModel,
  problem,
  theme = "light",
  voice = "plain",
  depth = "standard",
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
    let name = "input";
    let cells: Array<{ index: number; label: string }> = [
      { index: 0, label: "2" },
      { index: 1, label: "7" },
      { index: 2, label: "11" },
      { index: 3, label: "15" },
    ];
    let pointers: Array<{ varName: string; index: number; slot: "A" | "B" }> = [];
    let isPreview = false;

    if (seq && seq.cells.length > 0) {
      name = seq.name;
      cells = seq.cells.slice(0, 12);
      pointers = seq.pointers.slice(0, 2);
    } else {
      isPreview = true;
      const ex = problem?.examples[0];
      if (ex?.input[0] !== undefined) {
        const first = ex.input[0];
        if (typeof first === "string") {
          cells = Array.from(first.slice(0, 12)).map((ch, idx) => ({ index: idx, label: `'${ch}'` }));
        } else if (
          first &&
          typeof first === "object" &&
          "__pyType" in first &&
          (first.__pyType === "list" || first.__pyType === "tuple")
        ) {
          cells = first.items.slice(0, 12).map((it, idx) => ({ index: idx, label: formatTaggedPyValue(it) }));
        }
      }
      pointers = [
        { varName: "L", index: 0, slot: "A" },
        ...(cells.length > 1 ? [{ varName: "R", index: cells.length - 1, slot: "B" as const }] : []),
      ];
    }

    const parsedVals = cells.map((c) => parseNumericLabel(c.label));
    const allNumeric = parsedVals.length >= 2 && parsedVals.every((v) => v !== null);
    const numericVals = allNumeric ? (parsedVals as number[]).map((v) => Math.max(0, v)) : null;

    const isRainWater = problem?.id === "trapping-rain-water-hard" && numericVals !== null;
    const isContainer = problem?.id === "container-most-water" && numericVals !== null;
    const waterOverlay = (isRainWater || isContainer) && numericVals ? computeWaterOverlay(numericVals) : null;

    let containerPair: { left: number; right: number; height: number; area: number } | null = null;
    if (isContainer && numericVals) {
      const ptrA = pointers.find((p) => p.slot === "A")?.index;
      const ptrB = pointers.find((p) => p.slot === "B")?.index;
      let l = ptrA !== undefined && ptrA >= 0 && ptrA < numericVals.length ? ptrA : 0;
      let r = ptrB !== undefined && ptrB >= 0 && ptrB < numericVals.length ? ptrB : numericVals.length - 1;
      if (l === r && numericVals.length > 1) {
        l = 0;
        r = numericVals.length - 1;
      }
      const lo = Math.min(l, r);
      const hi = Math.max(l, r);
      const minH = Math.min(numericVals[lo] ?? 0, numericVals[hi] ?? 0);
      containerPair = { left: lo, right: hi, height: minH, area: minH * (hi - lo) };
      if (pointers.length === 0) {
        pointers = [
          { varName: "L", index: lo, slot: "A" },
          { varName: "R", index: hi, slot: "B" },
        ];
      }
    }

    return {
      name,
      cells,
      pointers,
      dictName: dict?.name ?? null,
      dictEntries: dict?.entries.slice(0, 6) ?? [],
      isPreview,
      numericVals,
      waterMode: isRainWater ? ("rain" as const) : isContainer ? ("container" as const) : ("none" as const),
      waterOverlay,
      containerPair,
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
      33,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      80
    );

    const target = new THREE.Vector3(0, 0.72, 0.2);
    let baseDist = 9.4;

    const key = new THREE.DirectionalLight("#FFFFFF", isDark ? 1.55 : 1.35);
    key.position.set(-4.5, 9.0, 6.0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    scene.add(key);

    const fill = new THREE.DirectionalLight("#CBD5E1", 0.48);
    fill.position.set(5.5, 4.0, 4.5);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(isDark ? "#93C5FD" : "#E0F2FE", isDark ? 0.9 : 0.62);
    rim.position.set(4.5, 6.5, -7.0);
    scene.add(rim);

    scene.add(
      new THREE.HemisphereLight(isDark ? "#94A3B8" : "#FFFFFF", isDark ? "#0F172A" : "#CBD5E1", 0.7)
    );

    const benchGeo = new THREE.PlaneGeometry(24, 16);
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
    const {
      name,
      cells,
      pointers,
      dictEntries,
      dictName,
      numericVals,
      waterMode,
      waterOverlay,
      containerPair,
    } = resolvedStructure;
    const count = Math.max(1, cells.length);
    const spacing = count > 9 ? 0.78 : count > 6 ? 0.88 : 1.02;
    const startX = -((count - 1) * spacing) / 2;
    const railZ = 0.25;

    const ptrMap = new Map<number, { slot: "A" | "B"; varName: string }>();
    pointers.forEach((p) => {
      ptrMap.set(p.index, { slot: p.slot, varName: p.varName });
    });

    const maxNum = Math.max(
      1,
      ...(numericVals ??
        cells.map((c) => {
          const parsed = parseNumericLabel(c.label);
          return parsed !== null ? Math.abs(parsed) : 4;
        }))
    );

    const railW = Math.max(3.6, count * spacing + 0.9);
    const framingDist = Math.max(
      8.8,
      Math.min(14.2, railW * 1.15 + (dictName ? 1.85 : 1.1) + (waterMode !== "none" ? 0.65 : 0))
    );
    rt.setFraming(0, dictName ? 0.68 : 0.76, dictName ? -0.25 : 0.35, framingDist);

    // Base plinth rail
    const railGeo = new THREE.BoxGeometry(railW, 0.14, 1.38);
    const railMat = new THREE.MeshStandardMaterial({
      color: pal.bgInset,
      roughness: 0.72,
      metalness: 0.06,
    });
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(0, -0.07, railZ);
    rail.receiveShadow = true;
    rt.dynamicGroup.add(rail);
    const railEdgeGeo = new THREE.EdgesGeometry(railGeo, 20);
    const railEdgeMat = new THREE.LineBasicMaterial({ color: pal.borderControl });
    rail.add(new THREE.LineSegments(railEdgeGeo, railEdgeMat));
    rt.disposables.push(railGeo, railMat, railEdgeGeo, railEdgeMat);

    // Shared height scale: linear true-to-zero for water/container problems so water sits accurately!
    const maxColH = 1.92;
    const heightScale = maxColH / maxNum;
    const colW = Math.min(0.68, spacing * 0.72);
    const colD = 0.82;

    // Shared translucent Cobalt water material (`MeshPhysicalMaterial` opacity 0.55)
    const waterMat =
      waterMode !== "none"
        ? new THREE.MeshPhysicalMaterial({
            color: pal.accentWater,
            transparent: true,
            opacity: 0.55,
            roughness: 0.14,
            metalness: 0.04,
            clearcoat: 0.35,
            clearcoatRoughness: 0.18,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        : null;
    const waterEdgeMat =
      waterMode !== "none"
        ? new THREE.LineBasicMaterial({
            color: theme === "dark" ? "#7DD3FC" : "#0369A1",
            transparent: true,
            opacity: 0.85,
          })
        : null;
    if (waterMat) rt.disposables.push(waterMat);
    if (waterEdgeMat) rt.disposables.push(waterEdgeMat);

    // Architectural indexed pedestals with CanvasTexture value plates
    cells.forEach((cell, i) => {
      const parsed = parseNumericLabel(cell.label);
      const safeNum = numericVals ? numericVals[i] ?? 0 : parsed !== null ? Math.abs(parsed) : null;
      const isWaterDomain = waterMode !== "none";

      const trueBarH =
        isWaterDomain && safeNum !== null
          ? safeNum * heightScale
          : safeNum !== null
            ? Math.max(0.42, safeNum * (1.65 / maxNum))
            : 0.78;
      // Zero-height bars get a crisp thin floor tile in water mode so their slot index stays visible
      const renderH = isWaterDomain ? Math.max(0.05, trueBarH) : trueBarH;
      const ptr = ptrMap.get(i);
      const accent =
        ptr?.slot === "A"
          ? pal.accentPrimary
          : ptr?.slot === "B"
            ? pal.accentCompare
            : pal.borderControl;

      const x = startX + i * spacing;
      const geo = new THREE.BoxGeometry(colW, renderH, colD);
      const mat = new THREE.MeshStandardMaterial({
        color: ptr ? pal.bgSurface : isWaterDomain && safeNum === 0 ? pal.bgSurface : pal.bgInset,
        roughness: 0.62,
        metalness: 0.08,
      });
      const block = new THREE.Mesh(geo, mat);
      block.position.set(x, renderH / 2, railZ);
      block.castShadow = renderH > 0.08;
      block.receiveShadow = true;
      rt.dynamicGroup.add(block);

      const edgeGeo = new THREE.EdgesGeometry(geo, 20);
      const edgeMat = new THREE.LineBasicMaterial({ color: accent });
      block.add(new THREE.LineSegments(edgeGeo, edgeMat));

      const tex = buildPlateTexture({
        width: 160,
        height: 112,
        theme,
        badge: ptr ? (ptr.slot === "A" ? `◆L ${ptr.varName}` : `▲R ${ptr.varName}`) : `[${i}]`,
        title: cell.label,
        subtitle: ptr ? `idx ${i}` : undefined,
        accentHex: accent,
        align: "center",
      });
      const plateGeo = new THREE.PlaneGeometry(colW * 0.92, colD * 0.84);
      const plateMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const topPlate = new THREE.Mesh(plateGeo, plateMat);
      topPlate.rotation.x = -Math.PI / 2;
      topPlate.position.set(0, renderH / 2 + 0.005, 0);
      block.add(topPlate);

      if (renderH >= 0.28) {
        const frontPlateGeo = new THREE.PlaneGeometry(colW * 0.9, Math.min(0.4, renderH * 0.78));
        const frontPlate = new THREE.Mesh(frontPlateGeo, plateMat);
        frontPlate.position.set(0, 0, colD / 2 + 0.005);
        block.add(frontPlate);
        rt.disposables.push(frontPlateGeo);
      }

      rt.disposables.push(geo, mat, edgeGeo, edgeMat, tex, plateGeo, plateMat);

      // Floor slot tick tag in front of rail when bar is short (water/zero bars)
      if (isWaterDomain) {
        const tickTex = buildPlateTexture({
          width: 112,
          height: 68,
          theme,
          badge: `[${i}]`,
          title: cell.label,
          accentHex: accent,
          align: "center",
        });
        const tickGeo = new THREE.PlaneGeometry(Math.min(0.68, spacing * 0.82), 0.4);
        const tickMat = new THREE.MeshBasicMaterial({ map: tickTex, toneMapped: false });
        const tickPlate = new THREE.Mesh(tickGeo, tickMat);
        tickPlate.rotation.x = -Math.PI / 2;
        tickPlate.position.set(x, -0.145, railZ + colD / 2 + 0.44);
        rt.dynamicGroup.add(tickPlate);
        rt.disposables.push(tickTex, tickGeo, tickMat);
      }

      // Trapped Rain Water translucent Cobalt column accurately seated atop pedestal i
      if (waterMode === "rain" && waterOverlay && waterMat && waterEdgeMat) {
        const vol = waterOverlay.water[i] ?? 0;
        if (vol > 0) {
          const waterH = vol * heightScale;
          const wGeo = new THREE.BoxGeometry(spacing * 0.95, waterH, colD * 0.88);
          const wMesh = new THREE.Mesh(wGeo, waterMat);
          const baseH = trueBarH > 0 ? trueBarH : 0;
          wMesh.position.set(x, baseH + waterH / 2, railZ);
          wMesh.renderOrder = 4;
          rt.dynamicGroup.add(wMesh);

          const wEdgeGeo = new THREE.EdgesGeometry(wGeo, 20);
          const wLines = new THREE.LineSegments(wEdgeGeo, waterEdgeMat);
          wMesh.add(wLines);
          rt.disposables.push(wGeo, wEdgeGeo);
        }
      }

      // Crisp etched ◆L / ▲R architectural caliper gate hugging active pointer columns
      if (ptr) {
        const gateTopY = Math.max(renderH, isWaterDomain && waterOverlay ? (waterOverlay.leftMax[i] ?? 0) * heightScale : renderH);
        const postH = gateTopY + 0.42;
        const postGeo = new THREE.BoxGeometry(0.036, postH, 0.036);
        const postMat = new THREE.MeshStandardMaterial({
          color: accent,
          roughness: 0.42,
          metalness: 0.14,
        });
        const leftPost = new THREE.Mesh(postGeo, postMat);
        leftPost.position.set(x - colW / 2 - 0.05, postH / 2 - 0.04, railZ);
        const rightPost = new THREE.Mesh(postGeo, postMat);
        rightPost.position.set(x + colW / 2 + 0.05, postH / 2 - 0.04, railZ);
        rt.dynamicGroup.add(leftPost, rightPost);

        const crossGeo = new THREE.BoxGeometry(colW + 0.14, 0.036, 0.036);
        const crossBar = new THREE.Mesh(crossGeo, postMat);
        crossBar.position.set(x, postH - 0.04, railZ);
        rt.dynamicGroup.add(crossBar);

        const markerGeo =
          ptr.slot === "A"
            ? new THREE.OctahedronGeometry(0.135, 0)
            : new THREE.ConeGeometry(0.135, 0.27, 4);
        const marker = new THREE.Mesh(markerGeo, postMat);
        if (ptr.slot === "B") marker.rotation.x = Math.PI;
        marker.position.set(x, postH + 0.16, railZ);
        rt.dynamicGroup.add(marker);

        const badgeTex = buildPlateTexture({
          width: 176,
          height: 76,
          theme,
          title: ptr.slot === "A" ? `◆L ${ptr.varName}=${i}` : `▲R ${ptr.varName}=${i}`,
          subtitle: isWaterDomain ? `h=${cell.label}` : undefined,
          accentHex: accent,
          align: "center",
        });
        const badgeGeo = new THREE.PlaneGeometry(0.96, 0.42);
        const badgeMat = new THREE.MeshBasicMaterial({
          map: badgeTex,
          toneMapped: false,
          side: THREE.DoubleSide,
        });
        const badgePlane = new THREE.Mesh(badgeGeo, badgeMat);
        badgePlane.position.set(x, postH + 0.56, railZ);
        rt.dynamicGroup.add(badgePlane);

        rt.disposables.push(postGeo, postMat, crossGeo, markerGeo, badgeTex, badgeGeo, badgeMat);
      }
    });

    // Container Most Water: continuous translucent Cobalt water basin between active ◆L and ▲R walls
    if (waterMode === "container" && containerPair && waterMat && waterEdgeMat && containerPair.right > containerPair.left) {
      const basinH = containerPair.height * heightScale;
      if (basinH > 0.01) {
        const spanW = (containerPair.right - containerPair.left) * spacing - colW * 0.2;
        const centerX = startX + ((containerPair.left + containerPair.right) / 2) * spacing;
        const basinGeo = new THREE.BoxGeometry(Math.max(0.2, spanW), basinH, colD * 0.72);
        const basinMesh = new THREE.Mesh(basinGeo, waterMat);
        basinMesh.position.set(centerX, basinH / 2, railZ);
        basinMesh.renderOrder = 3;
        rt.dynamicGroup.add(basinMesh);

        const basinEdgeGeo = new THREE.EdgesGeometry(basinGeo, 20);
        basinMesh.add(new THREE.LineSegments(basinEdgeGeo, waterEdgeMat));
        rt.disposables.push(basinGeo, basinEdgeGeo);
      }
    }

    // Crisp etched floor legend plaque showing array name + active indices + live water metric
    const ptrL = pointers.find((p) => p.slot === "A");
    const ptrR = pointers.find((p) => p.slot === "B");
    const ptrSummary = [
      ptrL ? `◆L=${ptrL.index}` : null,
      ptrR ? `▲R=${ptrR.index}` : null,
    ]
      .filter(Boolean)
      .join("  ");
    const waterTag =
      waterMode === "rain" && waterOverlay
        ? ` · ≈${waterOverlay.totalWater}`
        : waterMode === "container" && containerPair
          ? ` · Area=${containerPair.area}`
          : "";
    const legendTex = buildPlateTexture({
      width: 320,
      height: 108,
      theme,
      badge:
        waterMode === "rain"
          ? "RAIN BASIN"
          : waterMode === "container"
            ? "WATER CONTAINER"
            : "STRUCTURE RIG",
      title: `${name}[${cells.length}]${waterTag}`,
      subtitle: ptrSummary || "No active caliper pointers",
      accentHex: waterMode !== "none" ? pal.accentWater : pal.accentPrimary,
      align: "center",
    });
    const legendGeo = new THREE.PlaneGeometry(Math.min(3.5, Math.max(2.6, railW * 0.48)), 0.96);
    const legendMat = new THREE.MeshBasicMaterial({ map: legendTex, toneMapped: false });
    const legendPlate = new THREE.Mesh(legendGeo, legendMat);
    legendPlate.rotation.x = -Math.PI / 2;
    legendPlate.position.set(0, -0.142, railZ + colD / 2 + (waterMode !== "none" ? 1.24 : 0.88));
    rt.dynamicGroup.add(legendPlate);
    rt.disposables.push(legendTex, legendGeo, legendMat);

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
        top.position.set(0, 0.195, 0);
        tile.add(top);

        rt.disposables.push(tileGeo, tileMat, tileEdgeGeo, tileEdgeMat, tileTex, plateGeo, plateMat);
      });
    }

    rt.triggerRender(240);
  }, [resolvedStructure, theme, restoreEpoch]);

  const ptrL = resolvedStructure.pointers.find((p) => p.slot === "A");
  const ptrR = resolvedStructure.pointers.find((p) => p.slot === "B");
  const ptrBadgeText = [
    ptrL ? `◆L=${ptrL.index} (${ptrL.varName})` : null,
    ptrR ? `▲R=${ptrR.index} (${ptrR.varName})` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const isRain = resolvedStructure.waterMode === "rain" && resolvedStructure.waterOverlay !== null;
  const isContainer = resolvedStructure.waterMode === "container" && resolvedStructure.containerPair !== null;
  const rainTotal = resolvedStructure.waterOverlay?.totalWater ?? 0;
  const containerArea = resolvedStructure.containerPair?.area ?? 0;

  const footerMetricLabel = isRain
    ? "Trapped Water"
    : isContainer
      ? "Container Water"
      : "Pointers";
  const footerMetricValue = isRain
    ? `${rainTotal} units${ptrBadgeText ? ` · ${ptrBadgeText}` : ""}`
    : isContainer
      ? `area ${containerArea}${ptrBadgeText ? ` · ${ptrBadgeText}` : ""}`
      : ptrBadgeText || `${resolvedStructure.cells.length} slots`;

  const whatPlain = isRain
    ? `Each column height represents elevation in ${resolvedStructure.name}[${resolvedStructure.cells.length}], while translucent Cobalt water blocks show trapped water above each bar: min(left_max, right_max) - height. Total trapped water across this view is ${rainTotal} units${ptrBadgeText ? ` (${ptrBadgeText})` : ""}.`
    : isContainer
      ? `The Cobalt basin between caliper gates ${ptrBadgeText || "L and R"} holds water up to the shorter wall height (${resolvedStructure.containerPair?.height ?? 0}) × width (${(resolvedStructure.containerPair?.right ?? 0) - (resolvedStructure.containerPair?.left ?? 0)}) = ${containerArea} square units.`
      : `Each architectural pedestal is one slot of ${resolvedStructure.name}[${resolvedStructure.cells.length}] with etched index/value plates${ptrBadgeText ? `. Active caliper gates mark ${ptrBadgeText}` : ""}${resolvedStructure.dictName ? `, while the rear teal rack tracks ${resolvedStructure.dictName}{${resolvedStructure.dictEntries.length}}` : ""}.`;

  const whatStory = isRain
    ? `Imagine rain falling across these ${resolvedStructure.cells.length} stone walls. Water pools inside every valley up to the shorter cliff on either side, collecting ${rainTotal} glowing Cobalt units right before your eyes${ptrBadgeText ? ` while your ${ptrBadgeText} gates inspect the walls` : ""}.`
    : isContainer
      ? `Picture two sliding glass walls (${ptrBadgeText || "L & R"}) holding a tank of Cobalt water. The waterline can only rise to the shorter wall — right now holding ${containerArea} units of water.`
      : `Think of this stage as a physical measurement bench: ${resolvedStructure.name} stands as ${resolvedStructure.cells.length} numbered stone blocks${ptrBadgeText ? ` framed by diamond ◆L and triangle ▲R caliper gates (${ptrBadgeText})` : ""}${resolvedStructure.dictName ? ` with ${resolvedStructure.dictName} lookup tiles lined up behind` : ""}.`;

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--stage-bg)]"
      data-engine="caliper_3d_sculptor"
    >
      <div
        ref={containerRef}
        className="relative min-h-[360px] w-full flex-1 overflow-hidden"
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

        <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex flex-wrap items-center justify-end gap-1.5 font-mono text-[10px]">
          <span className="inline-flex items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-secondary)]">
            <span className="text-[var(--accent-primary)]">◆L</span>
            <span className="text-[var(--accent-compare)]">▲R</span>
            {isRain || isContainer ? (
              <>
                <span className="inline-block size-2 rounded-sm bg-[var(--accent-water)]/80" />
                <span>Water</span>
              </>
            ) : null}
          </span>
          {resolvedStructure.isPreview ? (
            <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-secondary)]">
              Example 1 Preview
            </span>
          ) : null}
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
            {resolvedStructure.name}[{resolvedStructure.cells.length}]
            {isRain ? ` · ≈${rainTotal} trapped` : isContainer ? ` · Area ${containerArea}` : ""}
            {resolvedStructure.dictName ? ` · ${resolvedStructure.dictName}{${resolvedStructure.dictEntries.length}}` : ""}
          </span>
          <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-muted)]">
            Drag to orbit &middot; Scroll to zoom
          </span>
        </div>
      </div>

      <VisualExplanationFooter
        title={isRain ? "3D Rainwater Elevation Rig" : isContainer ? "3D Container Water Rig" : "3D Structure & Caliper Rig"}
        depth={depth}
        voice={voice}
        liveMetricLabel={footerMetricLabel}
        liveMetricValue={footerMetricValue}
        whatPlain={whatPlain}
        whatStory={whatStory}
        beginnerTip="Look at the diamond ◆L and triangle ▲R gates: they always highlight the exact two indices your algorithm is currently comparing, independent of color."
        whyThisViewHelps={
          isRain || isContainer
            ? "Seeing water depth in 3D makes the bottleneck wall unmistakable: water spills over whichever side is shorter, so only moving the shorter wall can raise the limit."
            : "Height shows numeric magnitude at a glance, etched plates prevent index confusion, and the rear vault rack separates O(1) dictionary lookups from linear array scans."
        }
        deepNote={
          isRain
            ? `Water depth at index i equals max(0, min(prefixMax[i], suffixMax[i]) - height[i]), computed via prefix/suffix envelopes (O(N) time) or two inward pointers with O(1) extra space. Current overlay sum: ${rainTotal}.`
            : isContainer
              ? `Moving the taller pointer strictly shrinks width without raising min(h[L], h[R]), so pruning the shorter boundary preserves every optimal candidate in O(N) time and O(1) space.`
              : `Two-pointer invariants rely on monotonic updates to ◆L and ▲R. Pairing sequential bars with hash-bucket tiles reflects the classic O(N) time / O(N) space lookup tradeoff.`
        }
        testId="spatial-structure-footer"
      />
    </div>
  );
}
