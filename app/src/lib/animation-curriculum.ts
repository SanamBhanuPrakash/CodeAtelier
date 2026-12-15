export type LabEngineId =
  | "spring_svg"
  | "particles_2d"
  | "galaxy_gpu"
  | "mesh_3d"
  | "glsl_shader"
  | "boids_verlet"
  | "generative_art"
  | "webgpu_perf";

export interface AnimationModuleSpec {
  id: LabEngineId;
  level: string;
  category: string;
  title: string;
  tagline: string;
  formulaLatexText: string;
  teachPoints: {
    whatItIs: string;
    howItLooks: string;
    whatHappensVisually: string;
    mathPrinciple: string;
    internalMechanism: string;
    technologies: string;
    realWorldApps: string;
    perfLimitations: string;
    basicVsPro: string;
    advancedVariations: string;
  };
  sourceCodeSnippet: string;
}

export const MASTER_TAXONOMY_GROUPS = [
  {
    code: "A",
    name: "Particle Systems",
    items: "Emitters, trails, explosions, clouds, networks, attract/repel, gravity, magnetic dipoles, fire/smoke, snow/rain, cosmic galaxies, audio-reactive, morphing, millions-of-particles GPU instancing",
    tech: "Canvas 2D -> THREE.Points / InstancedMesh -> WebGPU Compute",
  },
  {
    code: "B",
    name: "3D Graphics & Animation",
    items: "Procedural geometry, 3D typography, floating/orbiting, camera choreography, morph targets, 3D product showcases, skeletal/FK/IK character rigs, PBR environments",
    tech: "Three.js, React Three Fiber, Blender glTF, WebGL2 / WebGPU",
  },
  {
    code: "C",
    name: "Shader & GPU Effects",
    items: "Vertex displacement, Fragment shaders (GLSL/WGSL), Simplex/Perlin noise, procedural textures, Fresnel holograms, alpha dissolve, refraction, bloom/glow, water waves, liquid ripples",
    tech: "GLSL (THREE.ShaderMaterial), WGSL (TSL / WebGPU), Post-processing FBO ping-pong",
  },
  {
    code: "D",
    name: "Physics & Math Simulations",
    items: "Gravity, AABB/circle collisions, Eulerian/SPH fluid, Verlet cloth, Hooke springs, pendulums, Reynolds boids, swarm intelligence, cellular automata, Brownian motion, 2D wave grids, soft-body",
    tech: "Semi-implicit Euler, Verlet, RK4, TypeScript + WASM / GPU Ping-Pong Textures",
  },
  {
    code: "E",
    name: "Generative & Procedural Art",
    items: "Fractals (Mandelbrot/Julia), L-systems, Voronoi/Delaunay, Gray-Scott reaction-diffusion, Perlin/Simplex curl flow fields, recursive subdivision, algorithmic sculptures",
    tech: "Canvas 2D, SVG, p5.js, GLSL Fragment Shaders",
  },
  {
    code: "F",
    name: "Interactive Website UI Motion",
    items: "Scroll-linked timelines, multi-plane parallax, View Transitions, kinetic typography, SVG path morphing, magnetic buttons, 3D tilt cards, liquid curtains, narrative scrollytelling",
    tech: "CSS transforms/WAAPI, GSAP ScrollTrigger, Motion, Lenis, View Transitions API",
  },
  {
    code: "G",
    name: "Engines, Audio & Compute Pipelines",
    items: "Motion capture (BVH/ARKit), facial blendshapes, Rive state machines, Lottie/dotLottie vectors, Web Audio FFT visualizers, WebGPU storage-buffer compute simulations, interactive SVG/Canvas data viz",
    tech: "Rive Runtime, Lottie, Web Audio AnalyserNode, WebGPU WGSL Compute, D3 + Canvas",
  },
] as const;

export const ANIMATION_LAB_MODULES: AnimationModuleSpec[] = [
  {
    id: "spring_svg",
    level: "Levels 1–3",
    category: "F. UI Motion & Springs",
    title: "Hooke's Law Spring + SVG Morphing",
    tagline: "Interruptible mass-spring motion with zero layout shift & live SVG cubic-bezier path interpolation.",
    formulaLatexText: "F = -k(x - x_target) - c·v  |  v += (F/m)·Δt,  x += v·Δt",
    teachPoints: {
      whatItIs: "A second-order damped harmonic oscillator driving transform coordinates and interpolated SVG control points every frame.",
      howItLooks: "Elements overshoot smoothly or settle magnetically like physical suspended dials rather than robotically easing over fixed milliseconds.",
      whatHappensVisually: "Click anywhere in the canvas: the spring puck accelerates proportionally to distance from cursor, bends the SVG spline, and damps smoothly to rest.",
      mathPrinciple: "Hooke's restoring force `-k * displacement` minus viscous velocity damping `-c * v`, integrated via semi-implicit Euler per `dt` clamped <= 32ms.",
      internalMechanism: "Tracks `(x, y, vx, vy)` in mutable refs inside `requestAnimationFrame`; updates GPU `translate3d` and recalculates cubic Bezier control handles.",
      technologies: "CSS (`--ease-out`), Web Animations API, SVG `<path d=...>`, Motion springs, Rive.",
      realWorldApps: "iOS swipe sheets, Apple Dynamic Island morphs, macOS Dock magnification, magnetic hero buttons.",
      perfLimitations: "Animating DOM `width`/`top`/`left` forces layout reflow; stick strictly to GPU `transform`, `opacity`, and SVG path `d` on lightweight vectors.",
      basicVsPro: "Basic uses fixed `transition: 300ms ease` (snaps awkwardly mid-click). Pro preserves current velocity vector on mid-flight retargeting (`interruptibility`).",
      advancedVariations: "Critically damped analytical solver (no per-frame overshoot drift), asymmetric stretch-and-squash along velocity angle, multi-node spring chains.",
    },
    sourceCodeSnippet: `// Semi-implicit Euler 2D Spring Loop (60-120fps invariant via clamped dt)
function stepSpring(state: { x: number; y: number; vx: number; vy: number }, targetX: number, targetY: number, k: number, c: number, dt: number) {
  const safeDt = Math.min(dt, 0.032);
  const fx = -k * (state.x - targetX) - c * state.vx;
  const fy = -k * (state.y - targetY) - c * state.vy;
  state.vx += fx * safeDt;
  state.vy += fy * safeDt;
  state.x += state.vx * safeDt;
  state.y += state.vy * safeDt;
}`,
  },
  {
    id: "particles_2d",
    level: "Level 4",
    category: "A. Particle Systems (Canvas)",
    title: "Force-Directed Emitter, Gravity & Trails",
    tagline: "Interactive Newtonian emitters with fade trails, inverse-square cursor wells, and bounce restitution.",
    formulaLatexText: "a = g + (±F_mouse / (r² + ε)) · r̂  |  p_next = p + v·Δt",
    teachPoints: {
      whatItIs: "Discrete Lagrangian simulation updating hundreds of lightweight particles cleanly in contiguous typed arrays / pools.",
      howItLooks: "Luminous motes orbit, cascade under gravity, leave comet motion-blur trails, and swirl toward or blast away from your cursor.",
      whatHappensVisually: "Translucent black composite trails (`fillRect` alpha `0.15`) preserve short streaks without allocating trail arrays; particles bend cleanly around the cursor.",
      mathPrinciple: "Inverse-square gravitational/Coulomb force softened with epsilon `r*r + 400` so singularities at `r -> 0` never fling velocities to Infinity.",
      internalMechanism: "Pre-allocates particle objects at reset (zero GC churn inside rAF). Every tick integrates gravity, cursor force, boundary bounce damping (`0.82`), and age recycling.",
      technologies: "HTML5 Canvas 2D (up to ~3,000 particles), OffscreenCanvas, WebGL `THREE.Points` (>10,000), WebGPU Compute (>1M).",
      realWorldApps: "Magic wand sparks, weather atmospheric snow/rain, data packet visualizers, audio visualizer bursts.",
      perfLimitations: "CPU Canvas 2D bottlenecks past ~4,000 alpha-blended arcs or `shadowBlur` calls (never use `ctx.shadowBlur` per particle — pre-bake a radial sprite!).",
      basicVsPro: "Basic pushes/shifts GC arrays (`arr.push/splice`) causing micro-stutters. Pro uses fixed-size circular ring buffers + `Float32Array` Struct-of-Arrays (SoA).",
      advancedVariations: "Spatial hash grid for particle-to-particle collisions ($O(n)$ instead of $O(n^2)$), Curl Noise turbulence, Verlet ribbon trails.",
    },
    sourceCodeSnippet: `// Softened Inverse-Square Cursor Field inside Canvas 2D Loop
const dx = mouseX - p.x;
const dy = mouseY - p.y;
const distSq = dx * dx + dy * dy + 600; // epsilon softening prevents NaN / slingshot spikes
const invDist = 1 / Math.sqrt(distSq);
const force = (mouseSign * fieldStrength) / distSq;
p.vx += dx * invDist * force * dt;
p.vy += (dy * invDist * force + gravity) * dt;`,
  },
  {
    id: "galaxy_gpu",
    level: "Level 4 / 8",
    category: "A. GPU Millions-of-Particles",
    title: "20,000-Star GPU Vertex Galaxy (1 Draw Call)",
    tagline: "Single-draw-call `THREE.BufferGeometry` + custom Vertex Shader animating tens of thousands of stars cleanly.",
    formulaLatexText: "θ(r, t) = armAngle + spin·r + ω(r)·t  |  size = baseSize / -viewPos.z",
    teachPoints: {
      whatItIs: "GPU-accelerated particle simulation shifting per-particle rotation & radius phasing directly into GLSL Vertex Shaders.",
      howItLooks: "A luminous logarithmic spiral nebula containing 20,000 colored stars rotating differentially in deep 3D space at locked frame rate.",
      whatHappensVisually: "Dragging orbit rotates smoothly in 3D while inner core stars orbit faster angularly than outer rim stars without the CPU looping over 20,000 vertices.",
      mathPrinciple: "Logarithmic spiral arm distribution + Gaussian radial scatter (Box-Muller approximation via averaged uniform randoms) + perspective point attenuation (`gl_PointSize`).",
      internalMechanism: "Allocates static `Float32Array` attributes (`position`, `color`, `aRandomness`) once on GPU. CPU sends ONLY a 4-byte `uTime` uniform per frame!",
      technologies: "Three.js `Points` + `BufferAttribute` + `ShaderMaterial` / TSL / WebGPU.",
      realWorldApps: "Astrophysics visualization, interactive hero brand worlds, LiDAR point-cloud viewers.",
      perfLimitations: "Overdraw (huge overlapping soft point sprites filling screen pixels repeatedly) stalls fragment fill-rate on mobile GPUs.",
      basicVsPro: "Basic updates `geometry.attributes.position.needsUpdate = true` from JS every frame (burns CPU bus). Pro keeps geometry static on VRAM and evaluates orbital curves inside GLSL.",
      advancedVariations: "GPGPU FBO ping-pong compute textures (WebGL2) or WGSL Compute Storage Buffers (WebGPU) for true N-body gravity.",
    },
    sourceCodeSnippet: `// GLSL Vertex Shader rotating 20,000 stars on GPU in 1 draw call
attribute vec3 aRandomness;
uniform float uTime;
varying vec3 vColor;
void main() {
  vec4 modelPos = modelMatrix * vec4(position, 1.0);
  float distCenter = length(modelPos.xz);
  float angleOffset = (1.0 / (distCenter + 0.35)) * uTime * uSpeed;
  float c = cos(angleOffset), s = sin(angleOffset);
  modelPos.xz = mat2(c, -s, s, c) * modelPos.xz + aRandomness.xz * 0.25;
  vec4 mvPos = viewMatrix * modelPos;
  gl_PointSize = (28.0 / -mvPos.z) * uPixelRatio;
  gl_Position = projectionMatrix * mvPos;
}`,
  },
  {
    id: "mesh_3d",
    level: "Level 5",
    category: "B. 3D Procedural Graphics",
    title: "3D Procedural Wave Geometry & Choreography",
    tagline: "Procedural 3D parametric surfaces (`TorusKnot` / displaced mesh) with multi-light shading and camera presets.",
    formulaLatexText: "p'(v, t) = p(v) + n̂ · A · sin(ω·p_x + φ·t) · cos(ω·p_z - φ·t)",
    teachPoints: {
      whatItIs: "Parametric 3D surface generation & normal-aligned vertex deformation rendered through Three.js PBR/Phong shading.",
      howItLooks: "A metallic sculpted torus knot shimmering under warm key lighting and cool rim light, morphing rhythmically as waves sweep across its surface.",
      whatHappensVisually: "Toggle wireframe to inspect live triangle topology; drag orbit camera smoothly or shift frequency/amplitude sliders live.",
      mathPrinciple: "Analytical parametric curves mapped into indexed triangle buffers (`BufferGeometry`), plus sinusoidal wave perturbation along surface normals.",
      internalMechanism: "Snapshots original rest vertex positions once cleanly; each tick computes harmonic displacement along normals or uploads uniform time to GPU shader.",
      technologies: "Three.js, React Three Fiber, glTF Morph Targets, Draco mesh compression.",
      realWorldApps: "3D product configurators, kinetic brand sculptures, topology CAD viewers, spatial UI interfaces.",
      perfLimitations: "Recomputing vertex normals on high-poly (>50k tri) meshes on CPU kills frame budget; deform inside Vertex Shader or cap mesh subdivision cleanly.",
      basicVsPro: "Basic drops flat unlit primitives with hard linear pans. Pro uses damped camera inertia, three-point lighting + rim separation, and instanced/shader meshes.",
      advancedVariations: "Real-time simplex noise vertex displacement with analytical finite-difference normal recalculation inside Vertex Shader.",
    },
    sourceCodeSnippet: `// Parametric Vertex Wave along Surface Normals (Three.js)
for (let i = 0; i < posAttr.count; i++) {
  const bx = basePos[i * 3], by = basePos[i * 3 + 1], bz = basePos[i * 3 + 2];
  const disp = Math.sin(bx * freq + t) * Math.cos(by * freq - t * 0.8) * amp;
  posAttr.setXYZ(i, bx + norm[i*3] * disp, by + norm[i*3+1] * disp, bz + norm[i*3+2] * disp);
}
posAttr.needsUpdate = true;
geometry.computeVertexNormals();`,
  },
  {
    id: "glsl_shader",
    level: "Level 6",
    category: "C. Custom GLSL Shaders",
    title: "Live Editable GLSL Fragment & Noise Sandbox",
    tagline: "Write real GLSL pixel shaders running parallel across every fragment with Simplex/FBM plasma, Hologram, and Dissolve presets.",
    formulaLatexText: "FBM(p) = Σ (0.5^i) · noise(2^i · p)  |  Fresnel = (1 - n̂·v̂)^p",
    teachPoints: {
      whatItIs: "SIMD pixel programs compiled directly to your GPU running in parallel for every pixel inside the viewport quad/mesh.",
      howItLooks: "Organic fluid plasmas, holographic iridescent rims, noisy burn/dissolve edges, and water interference patterns impossible to paint cleanly in CSS.",
      whatHappensVisually: "Edit the GLSL fragment code below directly and click Compile Shader—or switch between Plasma, Hologram Scanlines, Dissolve, and Ripple modes.",
      mathPrinciple: "Fractional Brownian Motion (octave-summed trigonometric/hash value noise), `smoothstep` threshold antialiasing (`fwidth`), and cursor UV distance distortion.",
      internalMechanism: "Creates `THREE.ShaderMaterial` over a full-view plane mesh (`uTime`, `uMouse`, `uSpeed`, `uScale`, `uColor`), capturing shader compile errors cleanly.",
      technologies: "GLSL ES (`WebGL2`), WGSL (`WebGPU`), Three.js `ShaderMaterial` / TSL, Book of Shaders.",
      realWorldApps: "Stripe interactive hero globe/mesh, Lusion fluid transitions, dissolve UI transitions, medical/audio spectrograms.",
      perfLimitations: "Heavy raymarching loops (64+ SDF steps inside fragment shader) can exceed 16.6ms GPU frame time on high-DPI Retina mobile screens (cap `dpr <= 2`).",
      basicVsPro: "Basic hardcodes step edges causing aliasing shimmer. Pro uses `smoothstep(edge - w, edge + w, val)`, sRGB-linear color calibration, and clamped DPR.",
      advancedVariations: "Domain warping (`fbm(p + fbm(p + t))` by Inigo Quilez), SDF raymarched 3D metaballs, chromatic dispersion.",
    },
    sourceCodeSnippet: `// Editable GLSL Fragment Shader: Domain-Warped Plasma / Interference
precision mediump float;
uniform float uTime;
uniform float uScale;
uniform vec2 uMouse;
uniform vec3 uColor;
varying vec2 vUv;

void main() {
  vec2 p = (vUv - 0.5) * uScale;
  float d = length(p - (uMouse - 0.5) * uScale);
  float wave = sin(p.x * 3.0 + uTime + sin(p.y * 2.5 - uTime * 0.7));
  float ripple = cos(d * 10.0 - uTime * 3.2) * exp(-d * 1.4);
  float intensity = 0.5 + 0.35 * wave + 0.45 * ripple;
  vec3 col = mix(vec3(0.05, 0.08, 0.14), uColor, smoothstep(0.15, 0.95, intensity));
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: "boids_verlet",
    level: "Level 7",
    category: "D. Physics & Swarm Systems",
    title: "Reynolds Boids Flocking & Verlet Pin Cloth",
    tagline: "Emergent group intelligence (Separation, Alignment, Cohesion) + Position-Based Verlet spring cloth simulation.",
    formulaLatexText: "Verlet: x_new = x + (x - x_old)·d + a·Δt² + DistanceConstraint",
    teachPoints: {
      whatItIs: "Two pillars of physics simulation: emergent multi-agent steering rules (Craig Reynolds Boids, 1986) and constraint-relaxed Verlet soft cloth.",
      howItLooks: "Boids swoop in lifelike starling murmurations avoiding your cursor; switch to Verlet Cloth and drag your mouse across a hanging elastic lattice.",
      whatHappensVisually: "No central choreographer dictates flock arcs—each boid inspects nearby neighbors only; in Cloth mode, 3-pass relaxation restores structural rest lengths.",
      mathPrinciple: "Boids sum normalized steering deltas for cohesion/alignment/separation. Verlet removes explicit velocity drift (`x_curr - x_prev`) and satisfies spring constraints iteratively.",
      internalMechanism: "Updates agent velocities or cloth pinned node positions cleanly per tick (`substeps = 3` constraint solves maintain stiffness without stiff-spring explosions).",
      technologies: "Canvas 2D, Three.js BufferGeometry mesh cloth, Rapier WASM, WebGPU compute spatial grids.",
      realWorldApps: "Game crowd/bird flocks, UI draped fabric transitions, deformable molecular biology / soft-body robotics.",
      perfLimitations: "Naive pairwise neighbor checks cost $O(n^2)$—at >800 agents you MUST partition space with a Uniform Grid / Spatial Hash ($O(n)$) or QuadTree.",
      basicVsPro: "Basic Euler springs explode violently on high stiffness (`dt` overshoot). Pro uses Position-Based / Verlet constraints + substeps + spatial hashing.",
      advancedVariations: "Extended Position Based Dynamics (XPBD), GPU bitonic-sort spatial grid for 100k boids, tearable cloth bonds past stress threshold.",
    },
    sourceCodeSnippet: `// Position-Based Verlet Cloth Constraint Solver
const diffX = p2.x - p1.x, diffY = p2.y - p1.y;
const dist = Math.hypot(diffX, diffY) || 1;
const correction = (dist - restLength) / dist * 0.5;
if (!p1.pinned) { p1.x += diffX * correction; p1.y += diffY * correction; }
if (!p2.pinned) { p2.x -= diffX * correction; p2.y -= diffY * correction; }`,
  },
  {
    id: "generative_art",
    level: "Level 7–8",
    category: "E. Generative & Procedural Art",
    title: "Noise Flow Fields & Recursive L-System Flora",
    tagline: "Continuous trigonometric/noise vector fields steering organic ink streamlines + dynamic recursive fractal branching.",
    formulaLatexText: "θ(x, y) = 2π · f_noise(x·s, y·s, t)  |  L_n -> branches ± Δα",
    teachPoints: {
      whatItIs: "Deterministic mathematical art engines generating infinite non-repeating organic structures directly from seed functions and recursion.",
      howItLooks: "Silky topographic ink currents curling across an invisible vector topography, or an organic fractal tree swaying in procedural wind.",
      whatHappensVisually: "Switch between Flow Field Streamlines and Interactive Fractal Tree; adjust wind/noise scale and recursion depth smoothly in real time.",
      mathPrinciple: "2D trigonometric multi-octave field (`angle = f(x, y, t)`) feeding unit steering vectors `(cos θ, sin θ)`, plus recursive affine rotations & length ratios `0.72`.",
      internalMechanism: "Flow Field fades background gently while hundreds of walkers sample angle field `θ(x,y)`; Fractal Tree traverses bounded depth `1..10` with animated wind phase.",
      technologies: "p5.js aesthetic patterns, HTML5 Canvas 2D, SVG algorithmic plotter export (`VPYPE`), Three.js tube extrusions.",
      realWorldApps: "Tyler Hobbs 'Fidenza' flow-field art, weather wind-map visualizations (earth.nullschool.net), procedural foliage in games.",
      perfLimitations: "Unbounded recursive depth (>12 binary tree = >4,096 calls per frame) stalls JS call stack and Canvas stroke flushing; batch paths or cap depth <= 10.",
      basicVsPro: "Basic places random disconnected lines. Pro enforces seeded PRNG determinism, multi-octave curl-like fields, and color harmonies mapped to curvature.",
      advancedVariations: "Gray-Scott reaction-diffusion coral patterns (`dU/dt = Du∇²U - UV² + F(1-U)`), Voronoi relaxation (Lloyd's algorithm), differential growth ribbons.",
    },
    sourceCodeSnippet: `// Multi-Octave Flow Field Angle Function (Zero External Deps)
function fieldAngle(x: number, y: number, scale: number, t: number): number {
  const nx = x * scale, ny = y * scale;
  return (Math.sin(nx + t * 0.4) + Math.cos(ny - t * 0.3) + 0.5 * Math.sin((nx + ny) * 1.7)) * Math.PI;
}`,
  },
  {
    id: "webgpu_perf",
    level: "Level 8–9",
    category: "G. WebGPU Compute & Frame Telemetry",
    title: "WebGPU Compute Probe & 16.6 ms Perf Profiler",
    tagline: "Live browser `navigator.gpu` hardware adapter inspection, WGSL compute shader walkthrough, and CPU/GPU frame budget meter.",
    formulaLatexText: "Frame Budget (60 Hz) = 16.67 ms  |  Compute Dispatch: @workgroup_size(64)",
    teachPoints: {
      whatItIs: "Browser hardware capability inspector + real-time frame-delta timing meter demonstrating modern WebGPU compute architecture vs WebGL2.",
      howItLooks: "Live scrolling frame-time oscilloscope showing real frame deltas (`ms`), GPU adapter diagnostics, and complete copyable WGSL compute code.",
      whatHappensVisually: "Every `requestAnimationFrame` delta is plotted cleanly against the `16.6 ms` (60 FPS) & `8.3 ms` (120 FPS) budget lines.",
      mathPrinciple: "Moving frame-delta telemetry + Compute shader 1D/2D workgroup indexing (`@builtin(global_invocation_id) id: vec3<u32>`).",
      internalMechanism: "Calls `navigator.gpu?.requestAdapter()` safely in browser (MDN 2026 spec across Chrome/Edge, Firefox 141+, Safari 26), reads adapter limits cleanly without crashing non-GPU VMs.",
      technologies: "WebGPU (`WGSL`), Three.js `WebGPURenderer` & TSL (Three.js Shading Language), Chrome DevTools Performance flamecharts.",
      realWorldApps: "Million-particle WebGPU fluids, browser LLM/vision tensor compute, real-time cloth/SPH engineering twins.",
      perfLimitations: "Copying GPU storage buffers back to CPU (`mapAsync` readback) stalls pipeline synchronization — keep simulation & rendering purely GPU-resident!",
      basicVsPro: "Basic ignores frame-time drift & GPU driver limits. Pro measures P95 frame time, tracks draw calls (`< 100` target), batches via `InstancedMesh`, and honors `prefers-reduced-motion`.",
      advancedVariations: "Indirect GPU draw calls (`drawIndirect`), Ping-Pong storage buffers, TSL dual-backend (WebGPU + WebGL2 fallback) pipelines.",
    },
    sourceCodeSnippet: `// Modern WGSL Compute Shader (1 Workgroup = 64 GPU Threads)
struct Particle { pos: vec2<f32>, vel: vec2<f32> };
@group(0) @binding(0) var<storage, read_write> particles: array<Particle>;
@group(0) @binding(1) var<uniform> dt: f32;

@compute @workgroup_size(64)
fn step(@builtin(global_invocation_id) id: vec3<u32>) {
  let i = id.x;
  if (i >= arrayLength(&particles)) { return; }
  particles[i].vel.y -= 9.81 * dt;
  particles[i].pos += particles[i].vel * dt;
}`,
  },
];
