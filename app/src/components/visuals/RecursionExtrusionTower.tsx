"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { formatTaggedPyValue } from "@/lib/py-format";
import type { CompiledEventsArtifact, WorkbenchProblem } from "@/lib/schemas";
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

export interface RecursionExtrusionTowerProps {
  memFlow: MemoryFlowModel | null;
  currentStepIndex: number;
  artifact?: CompiledEventsArtifact | null | undefined;
  problem?: WorkbenchProblem | undefined;
  theme?: "light" | "dark";
  paused?: boolean;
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
      const normalizedDepth = new Map<string, number>();

      const assignDepth = (id: string, d: number) => {
        normalizedDepth.set(id, d);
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
        const xStep = span > 4 ? 1.75 : 2.15;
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
            y: 0.35 + (maxDepth - depth) * 1.15,
            z: (depth % 2 === 0 ? 0.18 : -0.18) * (ids.length > 1 ? 1 : 0),
          });
        });
      }
      return out;
    }
  }

  // 2. Active stack frames fallback or Example-1 branching preview (never unlabeled washers!)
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
        y: 0.35 + (maxDepth - idx) * 1.12,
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
      y: 2.45,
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
      y: 1.3,
      z: 0.25,
    },
    {
      id: "tree-right",
      parentId: "tree-root",
      depth: 1,
      label: `${fnName} · R`,
      subtitle: `goal -> ${expectedOut}`,
      status: "done",
      x: 1.65,
      y: 1.3,
      z: -0.25,
    },
  ];
}

/**
 * 3D Call Tower: True `(x, y, depth)` Branching Call Hierarchy & Active Return Paths.
 * - Renders authentic call-tree nodes with matte two-tone blocks, EdgesGeometry, and CanvasTexture plates
 * - Standardized Camera HUD (`Iso | Front | Top | Reset`), zero auto-orbit, demand-only rendering (`0%` idle CPU)
 */
export function RecursionExtrusionTower({
  memFlow,
  currentStepIndex,
  artifact,
  problem,
  theme = "light",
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

  const maxDepth = useMemo(
    () => treeNodes.reduce((acc, n) => Math.max(acc, n.depth + 1), 1),
    [treeNodes]
  );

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

    const target = new THREE.Vector3(0, 1.35, 0);
    const baseDist = 9.6;

    const key = new THREE.DirectionalLight("#FFFFFF", isDark ? 1.55 : 1.35);
    key.position.set(-4.5, 9, 5.5);
    key.castShadow = true;
    scene.add(key);
    scene.add(new THREE.HemisphereLight(isDark ? "#94A3B8" : "#FFFFFF", isDark ? "#0F172A" : "#CBD5E1", 0.72));

    const benchGeo = new THREE.PlaneGeometry(18, 14);
    const benchMat = new THREE.MeshStandardMaterial({
      color: pal.bgInset,
      roughness: 0.85,
      metalness: 0.04,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.rotation.x = -Math.PI / 2;
    bench.position.y = -0.08;
    bench.receiveShadow = true;
    scene.add(bench);

    const createGrid = (dark: boolean) => {
      const p = getVizThemePalette(dark ? "dark" : "light");
      const g = new THREE.GridHelper(14, 14, p.borderControl, p.borderSubtle);
      g.position.y = -0.07;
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
    const posMap = new Map<string, THREE.Vector3>();

    treeNodes.forEach((node) => {
      posMap.set(node.id, new THREE.Vector3(node.x, node.y, node.z));
      const accent =
        node.status === "active"
          ? pal.accentLatency
          : node.status === "root"
            ? pal.accentPrimary
            : pal.accentSuccess;

      const geo = new THREE.BoxGeometry(1.72, 0.44, 0.96);
      const mat = new THREE.MeshStandardMaterial({
        color: node.status === "active" ? pal.bgSurface : pal.bgInset,
        roughness: 0.62,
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
        badge: `${node.status.toUpperCase()} · D${node.depth}`,
        title: node.label,
        subtitle: node.subtitle,
        accentHex: accent,
      });
      const frontGeo = new THREE.PlaneGeometry(1.62, 0.4);
      const plateMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const frontPlate = new THREE.Mesh(frontGeo, plateMat);
      frontPlate.position.set(0, 0, 0.484);
      mesh.add(frontPlate);

      const topGeo = new THREE.PlaneGeometry(1.58, 0.86);
      const topPlate = new THREE.Mesh(topGeo, plateMat);
      topPlate.rotation.x = -Math.PI / 2;
      topPlate.position.set(0, 0.224, 0);
      mesh.add(topPlate);

      rt.disposables.push(geo, mat, edgeGeo, edgeMat, tex, frontGeo, topGeo, plateMat);
    });

    // Parent -> child call edges
    treeNodes.forEach((node) => {
      if (!node.parentId) return;
      const pPos = posMap.get(node.parentId);
      const cPos = posMap.get(node.id);
      if (!pPos || !cPos) return;

      const start = new THREE.Vector3(pPos.x, pPos.y - 0.22, pPos.z);
      const end = new THREE.Vector3(cPos.x, cPos.y + 0.22, cPos.z);
      const mid = new THREE.Vector3((start.x + end.x) * 0.5, (start.y + end.y) * 0.5 + 0.14, (start.z + end.z) * 0.5);
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const edgeGeo = new THREE.TubeGeometry(curve, 16, 0.03, 8, false);
      const edgeColor = node.status === "active" ? pal.accentLatency : pal.borderControl;
      const edgeMat = new THREE.MeshStandardMaterial({
        color: edgeColor,
        roughness: 0.5,
        metalness: 0.08,
      });
      const beam = new THREE.Mesh(edgeGeo, edgeMat);
      rt.dynamicGroup.add(beam);
      rt.disposables.push(edgeGeo, edgeMat);
    });

    rt.triggerRender(240);
  }, [treeNodes, theme, restoreEpoch]);

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[340px] w-full overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--stage-bg)]"
      data-engine="recursion_3d_tower"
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
          CALL TREE &bull; {treeNodes.length} NODES &bull; DEPTH {maxDepth}
        </span>
        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[var(--ink-muted)]">
          Drag to orbit &middot; Scroll to zoom
        </span>
      </div>
    </div>
  );
}
