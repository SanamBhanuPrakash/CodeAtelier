"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { ExplanationDepth } from "@/lib/explanation-engine";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { CompiledEventsArtifact, WorkbenchProblem } from "@/lib/schemas";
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

export interface RecursionExtrusionTowerProps {
  memFlow: MemoryFlowModel | null;
  currentStepIndex: number;
  artifact?: CompiledEventsArtifact | null | undefined;
  problem?: WorkbenchProblem | undefined;
  theme?: "light" | "dark";
  paused?: boolean;
  voice?: "story" | "plain" | undefined;
  depth?: ExplanationDepth | undefined;
  sceneModel?: StepVisualSceneModel | null | undefined;
}

interface CallTreeNode {
  id: string;
  parentId: string | null;
  depth: number;
  label: string;
  subtitle: string;
  status: "active" | "done" | "root";
  x: number;
  y: number;
  z: number;
}

interface TowerRuntime {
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

function deriveCallHierarchyNodes(
  artifact: CompiledEventsArtifact | null | undefined,
  memFlow: MemoryFlowModel | null,
  currentStepIndex: number,
  problem: WorkbenchProblem | undefined
): CallTreeNode[] {
  // 1. Reconstruct authentic call-tree edges across steps 0..currentStepIndex when artifact exists
  if (artifact && artifact.steps.length > 0) {
    const rawMap = new Map<
      string,
      {
        id: string;
        parentId: string | null;
        depth: number;
        fnName: string;
        argsText: string;
        retText: string | null;
        active: boolean;
        order: number;
      }
    >();
    const activeStack: string[] = [];
    const seenIds: string[] = [];
    const upto = Math.min(artifact.steps.length - 1, Math.max(0, currentStepIndex));

    for (let s = 0; s <= upto; s += 1) {
      const st = artifact.steps[s]!;
      for (const fd of st.frameDelta) {
        if (fd.op === "push") {
          const isModule = fd.name === "<module>";
          const uid = `${fd.frameId}#${s}`;
          const parentId = activeStack.length > 0 ? activeStack[activeStack.length - 1]! : null;
          const localsPreview = (fd.localsSet ?? [])
            .filter(([k]) => !k.startsWith("__"))
            .slice(0, 2)
            .map(([k, v]) => `${k}=${formatTaggedPyValue(v)}`)
            .join(", ");
          rawMap.set(uid, {
            id: uid,
            parentId,
            depth: activeStack.length,
            fnName: isModule ? "main()" : `${fd.name}()`,
            argsText: localsPreview || `L${fd.line}`,
            retText: null,
            active: true,
            order: seenIds.length,
          });
          seenIds.push(uid);
          activeStack.push(uid);
        } else if (fd.op === "pop") {
          const topId = activeStack.pop();
          if (topId && rawMap.has(topId)) {
            rawMap.get(topId)!.active = false;
          }
        }
      }
      if (st.event === "return" && activeStack.length > 0) {
        const topId = activeStack[activeStack.length - 1]!;
        const node = rawMap.get(topId);
        const expr = st.exprs?.[st.exprs.length - 1];
        if (node && expr) {
          node.retText = `-> ${formatTaggedPyValue(expr.value)}`;
        }
      }
    }

    // Filter out solitary <module> wrapper when inner function calls exist
    const nonModule = seenIds.filter((id) => rawMap.get(id)?.fnName !== "main()");
    const chosenIds = (nonModule.length > 0 ? nonModule : seenIds).slice(0, 15);

    if (chosenIds.length >= 2) {
      const chosenSet = new Set(chosenIds);
      const childrenByParent = new Map<string | null, string[]>();
      for (const id of chosenIds) {
        const node = rawMap.get(id)!;
        const pId = node.parentId && chosenSet.has(node.parentId) ? node.parentId : null;
        const list = childrenByParent.get(pId) ?? [];
        list.push(id);
        childrenByParent.set(pId, list);
      }

      // Compute clean (x, y, depth) tree layout by depth bucket
      const depthBuckets = new Map<number, string[]>();
      let maxDepth = 0;

      const assignDepth = (id: string, d: number) => {
        maxDepth = Math.max(maxDepth, d);
        const list = depthBuckets.get(d) ?? [];
        list.push(id);
        depthBuckets.set(d, list);
        for (const ch of childrenByParent.get(id) ?? []) {
          assignDepth(ch, d + 1);
        }
      };

      const roots = childrenByParent.get(null) ?? [chosenIds[0]!];
      roots.forEach((r) => assignDepth(r, 0));

      const out: CallTreeNode[] = [];
      for (const [depth, ids] of depthBuckets.entries()) {
        const span = Math.max(1, ids.length);
        const xStep = span > 4 ? 1.85 : 2.25;
        const startX = -((ids.length - 1) * xStep) / 2;
        ids.forEach((id, idx) => {
          const raw = rawMap.get(id)!;
          const pId = raw.parentId && chosenSet.has(raw.parentId) ? raw.parentId : null;
          out.push({
            id,
            parentId: pId,
            depth,
            label: raw.fnName,
            subtitle: raw.retText ?? raw.argsText,
            status: raw.active ? "active" : depth === 0 ? "root" : "done",
            x: startX + idx * xStep,
            y: 0.45 + (maxDepth - depth) * 1.28,
            z: (depth % 2 === 0 ? 0.16 : -0.16) * (ids.length > 1 ? 1 : 0),
          });
        });
      }
      return out;
    }
  }

  // 2. Active stack frames fallback or Example-1 branching preview
  const frames = memFlow?.stackFrames ?? [];
  if (frames.length >= 2) {
    const maxDepth = frames.length - 1;
    return frames.slice(0, 8).map((fr, idx) => {
      const bindStr = fr.bindings
        .slice(0, 2)
        .map((b) => `${b.varName}=${b.displayVal}`)
        .join(", ");
      return {
        id: fr.frameId,
        parentId: idx > 0 ? frames[idx - 1]!.frameId : null,
        depth: idx,
        label: fr.name,
        subtitle: bindStr || `L${fr.line}`,
        status: fr.isActiveTop ? "active" : idx === 0 ? "root" : "done",
        x: (idx % 2 === 0 ? -0.55 : 0.55) * (idx === 0 ? 0 : 1),
        y: 0.45 + (maxDepth - idx) * 1.22,
        z: 0,
      };
    });
  }

  // Deterministic Example-1 branching call preview
  const fnName = problem?.entryFunction ? `${problem.entryFunction}()` : "dfs()";
  const ex = problem?.examples[0];
  const rootArg = ex?.input[0] !== undefined ? formatTaggedPyValue(ex.input[0]).slice(0, 14) : "root";
  const expectedOut = ex ? formatTaggedPyValue(ex.expected).slice(0, 12) : "ans";
  const topFrame = frames[0];
  const topVar = topFrame?.bindings[0]
    ? `${topFrame.bindings[0].varName}=${topFrame.bindings[0].displayVal}`
    : rootArg;

  return [
    {
      id: "tree-root",
      parentId: null,
      depth: 0,
      label: topFrame ? topFrame.name : fnName,
      subtitle: topVar,
      status: "root",
      x: 0,
      y: 2.15,
      z: 0,
    },
    {
      id: "tree-left",
      parentId: "tree-root",
      depth: 1,
      label: `${fnName} · L`,
      subtitle: "branch 1",
      status: "active",
      x: -1.65,
      y: 0.87,
      z: 0.22,
    },
    {
      id: "tree-right",
      parentId: "tree-root",
      depth: 1,
      label: `${fnName} · R`,
      subtitle: `goal -> ${expectedOut}`,
      status: "done",
      x: 1.65,
      y: 0.87,
      z: -0.22,
    },
  ];
}

/**
 * 3D Call Tower: True `(x, y, depth)` Branching Call Hierarchy & Active Return Paths.
 * - Renders horizontal translucent depth-tier blueprint plates labeled `Depth 0`, `Depth 1`, ...
 * - Crisp active-vs-returned color coding (`Active Call`, `Returned`, `Root`) + upward return chevrons
 * - Standardized Camera HUD (`Iso | Front | Top | Reset`), zero auto-orbit, demand-only rendering (`0%` idle CPU)
 */
export function RecursionExtrusionTower({
  memFlow,
  currentStepIndex,
  artifact,
  problem,
  theme = "light",
  voice = "plain",
  depth = "standard",
  sceneModel,
}: RecursionExtrusionTowerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runtimeRef = useRef<TowerRuntime | null>(null);
  const [lost, setLost] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  const [activePreset, setActivePreset] = useState<CameraPresetId | null>("iso");

  const treeNodes = useMemo(
    () => deriveCallHierarchyNodes(artifact, memFlow, currentStepIndex, problem),
    [artifact, memFlow, currentStepIndex, problem]
  );

  const depthStats = useMemo(() => {
    const levels = treeNodes.reduce((acc, n) => Math.max(acc, n.depth + 1), 1);
    const activeCount = treeNodes.filter((n) => n.status === "active").length;
    const returnedCount = treeNodes.filter((n) => n.status === "done").length;
    return { levels, maxDepthIndex: Math.max(0, levels - 1), activeCount, returnedCount };
  }, [treeNodes]);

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
      80
    );

    const target = new THREE.Vector3(0, 1.35, 0);
    let baseDist = 10.6;

    const key = new THREE.DirectionalLight("#FFFFFF", isDark ? 1.55 : 1.35);
    key.position.set(-4.5, 9.5, 6.0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);

    const fill = new THREE.DirectionalLight("#CBD5E1", 0.5);
    fill.position.set(5.5, 4.0, 4.0);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(isDark ? "#C4B5FD" : "#E0F2FE", isDark ? 0.85 : 0.6);
    rim.position.set(4.5, 7.0, -7.0);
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
    bench.position.y = -0.08;
    bench.receiveShadow = true;
    scene.add(bench);

    const createGrid = (dark: boolean) => {
      const p = getVizThemePalette(dark ? "dark" : "light");
      const g = new THREE.GridHelper(18, 18, p.borderControl, p.borderSubtle);
      g.position.y = -0.072;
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
        renderSingleFrame();
      },
      onDispose: disposeAll,
    });

    renderer.setPixelRatio(lease.getDpr());
    renderer.setSize(Math.max(300, container.clientWidth), Math.max(260, container.clientHeight), false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;

    const rt: TowerRuntime = {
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
    const isDark = theme === "dark";
    const posMap = new Map<string, THREE.Vector3>();

    // Group tiers to draw horizontal blueprint plates labeled `Depth 0`, `Depth 1`, ...
    const tierInfo = new Map<number, { y: number; count: number; hasActive: boolean }>();
    let minX = -1.65;
    let maxX = 1.65;
    let minY = Infinity;
    let maxY = -Infinity;

    treeNodes.forEach((node) => {
      minX = Math.min(minX, node.x - 1.05);
      maxX = Math.max(maxX, node.x + 1.05);
      minY = Math.min(minY, node.y - 0.3);
      maxY = Math.max(maxY, node.y + 0.35);
      const cur = tierInfo.get(node.depth);
      if (cur) {
        cur.count += 1;
        cur.hasActive = cur.hasActive || node.status === "active";
      } else {
        tierInfo.set(node.depth, { y: node.y, count: 1, hasActive: node.status === "active" });
      }
    });

    if (!Number.isFinite(minY)) minY = 0.2;
    if (!Number.isFinite(maxY)) maxY = 2.4;

    // Wide enough blueprint plate to house left `Depth k` tab cleanly without overlapping nodes
    const nodeSpanW = Math.max(4.4, maxX - minX + 1.2);
    const plateW = nodeSpanW + 1.9;
    const plateCenterX = -0.7;
    const plateD = 2.05;
    const sortedTiers = Array.from(tierInfo.entries()).sort((a, b) => a[0] - b[0]);

    const framingDist = Math.max(11.4, plateW * 1.18, (maxY - minY + 1.8) * 2.05);
    rt.setFraming(plateCenterX * 0.45, (minY + maxY) * 0.5, 0, framingDist);

    // Subtle vertical blueprint corner rails connecting lowest to highest depth tier
    if (sortedTiers.length >= 2) {
      const yBottom = Math.min(...sortedTiers.map(([, t]) => t.y - 0.25));
      const yTop = Math.max(...sortedTiers.map(([, t]) => t.y - 0.25));
      const railGeo = new THREE.BoxGeometry(0.025, Math.max(0.2, yTop - yBottom), 0.025);
      const railMat = new THREE.MeshBasicMaterial({
        color: pal.borderControl,
        transparent: true,
        opacity: isDark ? 0.45 : 0.38,
      });
      const halfW = plateW / 2;
      const halfD = plateD / 2;
      const corners: Array<[number, number]> = [
        [plateCenterX - halfW, -halfD],
        [plateCenterX + halfW, -halfD],
        [plateCenterX - halfW, halfD],
        [plateCenterX + halfW, halfD],
      ];
      corners.forEach(([cx, cz]) => {
        const pillar = new THREE.Mesh(railGeo, railMat);
        pillar.position.set(cx, (yBottom + yTop) / 2, cz);
        rt.dynamicGroup.add(pillar);
      });
      rt.disposables.push(railGeo, railMat);
    }

    // Translucent horizontal depth-tier blueprint plates (`Depth 0`, `Depth 1`, ...)
    sortedTiers.forEach(([tierDepth, info]) => {
      const plateY = info.y - 0.25;
      const plateAccent = info.hasActive
        ? pal.accentLatency
        : tierDepth === 0
          ? pal.accentPrimary
          : pal.borderControl;

      const planeGeo = new THREE.BoxGeometry(plateW, 0.018, plateD);
      const planeMat = new THREE.MeshBasicMaterial({
        color: info.hasActive ? pal.accentLatency : pal.accentPrimary,
        transparent: true,
        opacity: isDark ? (info.hasActive ? 0.14 : 0.07) : info.hasActive ? 0.11 : 0.055,
        depthWrite: false,
      });
      const tierPlate = new THREE.Mesh(planeGeo, planeMat);
      tierPlate.position.set(plateCenterX, plateY, 0);
      tierPlate.renderOrder = 1;
      rt.dynamicGroup.add(tierPlate);

      const borderGeo = new THREE.EdgesGeometry(planeGeo, 20);
      const borderMat = new THREE.LineBasicMaterial({
        color: plateAccent,
        transparent: true,
        opacity: info.hasActive ? 0.85 : 0.5,
      });
      tierPlate.add(new THREE.LineSegments(borderGeo, borderMat));

      // Horizontal + front-facing `Depth k` blueprint tab on left edge of plate
      const tabTex = buildPlateTexture({
        width: 192,
        height: 88,
        theme,
        badge: info.hasActive ? "ACTIVE TIER" : tierDepth === 0 ? "ROOT TIER" : "TIER",
        title: `Depth ${tierDepth}`,
        subtitle: `${info.count} call${info.count === 1 ? "" : "s"}`,
        accentHex: plateAccent,
        align: "center",
      });
      const tabMat = new THREE.MeshBasicMaterial({
        map: tabTex,
        toneMapped: false,
        side: THREE.DoubleSide,
      });
      const flatTabGeo = new THREE.PlaneGeometry(1.38, 0.62);
      const flatTab = new THREE.Mesh(flatTabGeo, tabMat);
      flatTab.rotation.x = -Math.PI / 2;
      flatTab.position.set(plateCenterX - plateW / 2 + 0.82, plateY + 0.015, 0.55);
      rt.dynamicGroup.add(flatTab);

      const uprightTabGeo = new THREE.PlaneGeometry(1.22, 0.54);
      const uprightTab = new THREE.Mesh(uprightTabGeo, tabMat);
      uprightTab.position.set(plateCenterX - plateW / 2 + 0.78, plateY + 0.28, plateD / 2 + 0.02);
      rt.dynamicGroup.add(uprightTab);

      rt.disposables.push(planeGeo, planeMat, borderGeo, borderMat, tabTex, tabMat, flatTabGeo, uprightTabGeo);
    });

    // Call-tree node blocks
    treeNodes.forEach((node) => {
      posMap.set(node.id, new THREE.Vector3(node.x, node.y, node.z));
      const accent =
        node.status === "active"
          ? pal.accentLatency
          : node.status === "root"
            ? pal.accentPrimary
            : pal.accentSuccess;

      const geo = new THREE.BoxGeometry(1.74, 0.44, 0.96);
      const mat = new THREE.MeshStandardMaterial({
        color: node.status === "active" ? pal.bgSurface : pal.bgInset,
        roughness: 0.6,
        metalness: 0.08,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(node.x, node.y, node.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      rt.dynamicGroup.add(mesh);

      const edgeGeo = new THREE.EdgesGeometry(geo, 20);
      const edgeMat = new THREE.LineBasicMaterial({ color: accent });
      mesh.add(new THREE.LineSegments(edgeGeo, edgeMat));

      const tex = buildPlateTexture({
        width: 240,
        height: 112,
        theme,
        badge: `${node.status === "done" ? "RETURNED" : node.status.toUpperCase()} · D${node.depth}`,
        title: node.label,
        subtitle: node.subtitle,
        accentHex: accent,
      });
      const frontGeo = new THREE.PlaneGeometry(1.64, 0.4);
      const plateMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const frontPlate = new THREE.Mesh(frontGeo, plateMat);
      frontPlate.position.set(0, 0, 0.485);
      mesh.add(frontPlate);

      const topGeo = new THREE.PlaneGeometry(1.6, 0.86);
      const topPlate = new THREE.Mesh(topGeo, plateMat);
      topPlate.rotation.x = -Math.PI / 2;
      topPlate.position.set(0, 0.225, 0);
      mesh.add(topPlate);

      rt.disposables.push(geo, mat, edgeGeo, edgeMat, tex, frontGeo, topGeo, plateMat);
    });

    // Parent <-> child call edges (with upward green cone on returned branches!)
    treeNodes.forEach((node) => {
      if (!node.parentId) return;
      const pPos = posMap.get(node.parentId);
      const cPos = posMap.get(node.id);
      if (!pPos || !cPos) return;

      const start = new THREE.Vector3(pPos.x, pPos.y - 0.22, pPos.z);
      const end = new THREE.Vector3(cPos.x, cPos.y + 0.22, cPos.z);
      const mid = new THREE.Vector3(
        (start.x + end.x) * 0.5,
        (start.y + end.y) * 0.5 + 0.14,
        (start.z + end.z) * 0.5
      );
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const edgeGeo = new THREE.TubeGeometry(curve, 16, 0.032, 8, false);
      const edgeColor =
        node.status === "active"
          ? pal.accentLatency
          : node.status === "done"
            ? pal.accentSuccess
            : pal.borderControl;
      const edgeMat = new THREE.MeshStandardMaterial({
        color: edgeColor,
        roughness: 0.45,
        metalness: 0.1,
      });
      const beam = new THREE.Mesh(edgeGeo, edgeMat);
      rt.dynamicGroup.add(beam);

      // Show directional arrow: downward when descending into Active call, upward when returning result
      const coneGeo = new THREE.ConeGeometry(0.085, 0.2, 8);
      const cone = new THREE.Mesh(coneGeo, edgeMat);
      const arrowPt = curve.getPoint(0.5);
      const tangent = curve.getTangent(0.5).normalize();
      if (node.status === "done") tangent.negate();
      cone.position.copy(arrowPt);
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
      rt.dynamicGroup.add(cone);

      rt.disposables.push(edgeGeo, edgeMat, coneGeo);
    });

    rt.triggerRender(240);
  }, [treeNodes, theme, restoreEpoch]);

  const lineSuffix = sceneModel ? ` (line ${sceneModel.cleanLine})` : "";

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--stage-bg)]"
      data-engine="recursion_3d_tower"
    >
      <div
        ref={containerRef}
        className="relative min-h-[360px] w-full flex-1 overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
          aria-label="3D Branching Call Tower"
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

        {/* Active vs Returned vs Root semantic color legend pill */}
        <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex flex-wrap items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block size-2 rounded-full bg-[var(--accent-latency)]" />
            Active Call
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block size-2 rounded-full bg-[var(--accent-success)]" />
            Returned
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block size-2 rounded-full bg-[var(--accent-primary)]" />
            Root
          </span>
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
            CALL TREE &bull; {treeNodes.length} CALLS &bull; DEPTH 0&ndash;{depthStats.maxDepthIndex}
          </span>
          <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-muted)]">
            Drag to orbit &middot; Scroll to zoom
          </span>
        </div>
      </div>

      <VisualExplanationFooter
        title="3D Recursion & Call Tower"
        depth={depth}
        voice={voice}
        liveMetricLabel="Call Depth"
        liveMetricValue={`${treeNodes.length} calls · max depth ${depthStats.maxDepthIndex}`}
        whatPlain={`Currently tracking ${treeNodes.length} function call${treeNodes.length === 1 ? "" : "s"} across ${depthStats.levels} horizontal depth tier${depthStats.levels === 1 ? "" : "s"} (Depth 0 at top to Depth ${depthStats.maxDepthIndex} at base)${lineSuffix}. Violet cones point down into ${depthStats.activeCount} active call${depthStats.activeCount === 1 ? "" : "s"}; green cones point back up from ${depthStats.returnedCount} returned call${depthStats.returnedCount === 1 ? "" : "s"}.`}
        whatStory={`Each translucent glass floor is a deeper level of nested teamwork. When a function calls itself, work descends to the next blueprint floor below (Depth +1); once a floor hits its base case, it hands its finished answer back upward to wake the waiting caller above.`}
        beginnerTip="Every Depth plate pauses the layer above it until the lower call finishes and sends a green return arrow back up."
        whyThisViewHelps="Stacking calls on labeled Depth plates separates horizontal branching (sibling subproblems) from vertical call-stack depth (memory overhead)."
        deepNote={`Peak space complexity scales with the deepest active vertical floor (O(D) frames for Depth 0..${depthStats.maxDepthIndex}), whereas total runtime scales with the total count of call nodes across all tiers.`}
        testId="recursion-tower-footer"
      />
    </div>
  );
}
