/**
 * Shared Three.js PMREM Studio & Conductor Material Helpers
 * Derived from `MengTo/Skills` (`3d-metal-material` & `light-a-threejs-workspace`, MIT License).
 * Upgrades primitives into calibrated chamfered conductors with procedural micro-grain brushed
 * roughness/bump detail, soft contact-grounded AO shadows, and multi-card HDR reflections.
 */
import * as THREE from "three";

export interface StudioRig {
  envMap: THREE.Texture;
  grainMap: THREE.CanvasTexture;
  shadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function buildBrushedGrainTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#b8b8b8";
    ctx.fillRect(0, 0, 256, 256);
    // Deterministic subtle brushed striations (avoid random jitter on reload)
    for (let y = 0; y < 256; y += 1) {
      const h = ((y * 2654435761) >>> 0) % 36;
      const v = 165 + (h - 18);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 256, 1);
    }
    for (let i = 0; i < 180; i += 1) {
      const x = ((i * 1597334677) >>> 0) % 240;
      const y = ((i * 2246822519) >>> 0) % 256;
      const w = 12 + (i % 28);
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.16)" : "rgba(40,40,40,0.14)";
      ctx.fillRect(x, y, w, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function buildContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, "rgba(6, 10, 20, 0.58)");
    grad.addColorStop(0.55, "rgba(6, 10, 20, 0.24)");
    grad.addColorStop(1, "rgba(6, 10, 20, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

/**
 * Generates a real prefiltered HDR environment map from bright window cards & fill panels
 * inside a closed room so metallic conductors reflect structured bars & rims rather than uniform grey.
 */
export function buildStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  mode: "dark" | "light" = "dark"
): StudioRig {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const isDark = mode === "dark";
  envScene.background = new THREE.Color().setRGB(
    isDark ? 0.04 : 0.16,
    isDark ? 0.048 : 0.17,
    isDark ? 0.065 : 0.19,
    THREE.LinearSRGBColorSpace
  );

  const addCard = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    rgb: [number, number, number]
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    mat.color.setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // Multi-pane key window (warm crisp bars like a real industrial studio)
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      addCard(
        1.15,
        1.25,
        [-4.8 + col * 1.4, 3.6 + row * 1.5, 4.6],
        [0, 0, 0],
        isDark ? [3.4, 3.2, 2.85] : [4.1, 3.9, 3.5]
      );
    }
  }

  // Cool sky fill card & warm rim card
  addCard(3.2, 5.2, [6.2, 1.8, 2.2], [0, 0, 0], [0.55, 0.72, 0.96]);
  addCard(2.2, 4.8, [2.6, 2.3, -5.8], [0, 0, 0], [1.65, 1.25, 0.88]);
  addCard(7.2, 2.0, [0, 6.2, 0], [0, 0, 0], [0.52, 0.56, 0.62]);
  addCard(9.0, 9.0, [0, -4.2, 0], [0, 0, 0], [0.16, 0.12, 0.08]);

  const rt = pmrem.fromScene(envScene, 0.008);
  const grainMap = buildBrushedGrainTexture();
  const shadowMap = buildContactShadowTexture();

  // Dispose temporary geometry & materials immediately after PMREM bake
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });
  pmrem.dispose();

  return {
    envMap: rt.texture,
    grainMap,
    shadowMap,
    dispose: () => {
      rt.dispose();
      grainMap.dispose();
      shadowMap.dispose();
    },
  };
}

/**
 * True conductor F0 reflectance materials (metalness: 1, linear F0 tint, micro-grain roughness)
 * so registers, calipers, and busbars catch realistic anisotropic studio reflections.
 */
export function createConductorMaterial(
  metal: "steel" | "brass" | "copper" | "obsidian",
  envMap: THREE.Texture,
  roughness = 0.24,
  grainMap?: THREE.Texture
): THREE.MeshPhysicalMaterial {
  const f0: Record<typeof metal, [number, number, number]> = {
    steel: [0.56, 0.58, 0.61],
    brass: [0.89, 0.72, 0.36],
    copper: [0.95, 0.64, 0.54],
    obsidian: [0.14, 0.16, 0.2],
  };
  const [r, g, b] = f0[metal];
  const color = new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);

  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: metal === "obsidian" ? 0.35 : 1.0,
    roughness,
    ...(grainMap ? { roughnessMap: grainMap, bumpMap: grainMap, bumpScale: 0.008 } : {}),
    clearcoat: metal === "obsidian" ? 0.45 : 0.18,
    clearcoatRoughness: 0.22,
    envMap,
    envMapIntensity: metal === "brass" ? 0.94 : 0.98,
  });
}

/**
 * Ground contact shadow card anchoring hardware units smoothly onto the drafting bench.
 */
export function createContactShadowMesh(
  w: number,
  d: number,
  shadowMap: THREE.Texture
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w * 1.45, d * 1.45);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/**
 * Builds a chamfered rectangular slab geometry using ExtrudeGeometry bevels so every
 * edge catches specular highlights instead of razor-flat zero-normal 90-degree corners.
 */
export function createChamferSlabGeometry(
  w: number,
  h: number,
  d: number,
  bevel = 0.04
): THREE.BufferGeometry {
  const bw = Math.max(0.05, w - bevel * 2);
  const bd = Math.max(0.05, d - bevel * 2);
  const r = Math.min(bevel * 1.5, bw * 0.22, bd * 0.22);

  const shape = new THREE.Shape();
  shape.moveTo(-bw / 2 + r, -bd / 2);
  shape.lineTo(bw / 2 - r, -bd / 2);
  shape.quadraticCurveTo(bw / 2, -bd / 2, bw / 2, -bd / 2 + r);
  shape.lineTo(bw / 2, bd / 2 - r);
  shape.quadraticCurveTo(bw / 2, bd / 2, bw / 2 - r, bd / 2);
  shape.lineTo(-bw / 2 + r, bd / 2);
  shape.quadraticCurveTo(-bw / 2, bd / 2, -bw / 2, bd / 2 - r);
  shape.lineTo(-bw / 2, -bd / 2 + r);
  shape.quadraticCurveTo(-bw / 2, -bd / 2, -bw / 2 + r, -bd / 2);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.04, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 4,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}
