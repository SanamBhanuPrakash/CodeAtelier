export type LabEngineId =
  | "spring_svg"
  | "particles_2d"
  | "galaxy_gpu"
  | "mesh_3d"
  | "glsl_shader"
  | "boids_verlet"
  | "generative_art"
  | "webgpu_perf";

export type LabParamKey = "speed" | "count" | "gravity" | "stiffness" | "scale" | "color";

export interface RelatedDsaProblemRef {
  slug: string;
  title: string;
  why: string;
}

export interface AnimationModuleSpec {
  id: LabEngineId;
  level: string;
  category: string;
  title: string;
  tagline: string;
  formulaLatexText: string;
  supportedParams: LabParamKey[];
  paramLabels?: Partial<Record<LabParamKey, string>>;
  relatedProblemIds: RelatedDsaProblemRef[];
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
    supportedParams: ["speed", "stiffness", "scale", "color"],
    paramLabels: {
      speed: "Time Speed",
      stiffness: "Spring Stiffness (k)",
      scale: "Damping Ratio (c)",
    },
    relatedProblemIds: [
      {
        slug: "container-most-water",
        title: "Max Water Reservoir",
        why: "Converging opposing caliper bounds mirrors damped spring interpolation toward an equilibrium envelope.",
      },
      {
        slug: "trapping-rain-water-hard",
        title: "Trapping Rain Water",
        why: "Continuous boundary clamping and height envelopes share the same piecewise interpolation invariants.",
      },
      {
        slug: "two-sum-sorted-pointers",
        title: "Sorted Locker Converging Pair",
        why: "Target-driven inward pointer stepping models discrete retargeting toward a moving goal.",
      },
    ],
    teachPoints: {
      whatItIs: "A second-order damped harmonic oscillator driving transform coordinates and interpolated SVG control points every frame.",
      howItLooks: "Elements overshoot smoothly or settle magnetically like physical suspended dials rather than robotically easing over fixed milliseconds.",
      whatHappensVisually: "Click and drag anywhere in the viewport: the spring puck accelerates proportionally to distance from cursor, bends the SVG spline, and damps smoothly to rest.",
      mathPrinciple: "Hooke's restoring force `-k * displacement` minus viscous velocity damping `-c * v`, integrated via semi-implicit Euler per `dt` clamped <= 32ms.",
      internalMechanism: "Tracks `(x, y, vx, vy)` in mutable refs inside `requestAnimationFrame`; updates GPU `translate3d` and recalculates quadratic Bezier control handles.",
      technologies: "CSS (`--ease-out`), Web Animations API, SVG `<path d=...>`, Motion springs, Rive.",
      realWorldApps: "iOS swipe sheets, Apple Dynamic Island morphs, macOS Dock magnification, magnetic hero buttons.",
      perfLimitations: "Animating DOM `width`/`top`/`left` forces layout reflow; stick strictly to GPU `transform`, `opacity`, and SVG path `d` on lightweight vectors.",
      basicVsPro: "Basic uses fixed `transition: 300ms ease` (snaps awkwardly mid-click). Pro preserves current velocity vector on mid-flight retargeting (`interruptibility`).",
      advancedVariations: "Critically damped analytical solver (no per-frame overshoot drift), asymmetric stretch-and-squash along velocity angle, multi-node spring chains.",
    },
    sourceCodeSnippet: `// Tweak parameters & click "Apply Snippet" (safe numeric parser)
const speed = 1.0;
const stiffness = 140; // k (20..320)
const scale = 4.0;     // damping c = scale * 2.2 (1..8)

// Semi-implicit Euler 2D Spring Loop (60-120fps invariant via clamped dt)
function stepSpring(state: { x: number; y: number; vx: number; vy: number }, targetX: number, targetY: number, dt: number) {
  const safeDt = Math.min(dt, 0.032) * speed;
  const damping = scale * 2.2;
  const fx = -stiffness * (state.x - targetX) - damping * state.vx;
  const fy = -stiffness * (state.y - targetY) - damping * state.vy;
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
    supportedParams: ["count", "speed", "gravity", "scale", "color"],
    paramLabels: {
      count: "Particle Count",
      speed: "Sim Speed",
      gravity: "Gravity",
      scale: "Cursor Field Force",
    },
    relatedProblemIds: [
      {
        slug: "island-cluster-count",
        title: "Connected Land Clusters",
        why: "Grid flood-fill and 2D neighbor propagation parallel spatial cell hashing for particle interactions.",
      },
      {
        slug: "trapping-rain-water-hard",
        title: "Trapping Rain Water",
        why: "Accumulating fluid columns under downward gravity mirrors discrete heightfield containment.",
      },
      {
        slug: "kth-largest-heap",
        title: "Top-K Telemetry Gauge",
        why: "Maintaining bounded priority sets of highest-energy particles uses the exact same min-heap pruning.",
      },
    ],
    teachPoints: {
      whatItIs: "Discrete Lagrangian simulation updating hundreds of lightweight particles cleanly in contiguous typed arrays / pools.",
      howItLooks: "Luminous motes orbit, cascade under gravity, leave motion-blur trails, and swirl toward or blast away from your cursor.",
      whatHappensVisually: "Translucent canvas fade trails (`fillRect` alpha `0.18`) preserve short streaks without allocating trail arrays; particles bend cleanly around the cursor.",
      mathPrinciple: "Inverse-square gravitational/Coulomb force softened with epsilon `r*r + 650` so singularities at `r -> 0` never fling velocities to `Infinity`.",
      internalMechanism: "Pre-allocates particle objects at reset (zero GC churn inside `rAF`). Every tick integrates gravity, cursor force, boundary bounce damping (`0.82`), and age recycling.",
      technologies: "HTML5 Canvas 2D (up to ~3,000 particles), `OffscreenCanvas`, WebGL `THREE.Points` (>10,000), WebGPU Compute (>1M).",
      realWorldApps: "Magic wand sparks, atmospheric snow/rain, data packet visualizers, audio visualizer bursts.",
      perfLimitations: "CPU Canvas 2D bottlenecks past ~4,000 alpha-blended arcs or `shadowBlur` calls (never use `ctx.shadowBlur` per particle — pre-bake a radial sprite!).",
      basicVsPro: "Basic pushes/shifts GC arrays (`arr.push/splice`) causing micro-stutters. Pro uses fixed-size circular ring buffers + `Float32Array` Struct-of-Arrays (SoA).",
      advancedVariations: "Spatial hash grid for particle-to-particle collisions ($O(n)$ instead of $O(n^2)$), Curl Noise turbulence, Verlet ribbon trails.",
    },
    sourceCodeSnippet: `// Tweak parameters & click "Apply Snippet" (safe numeric parser)
const count = 320;   // active particles (50..1000)
const speed = 1.0;   // time multiplier (0.1..3.0)
const gravity = 140; // vertical bias (0..320)
const scale = 4.0;   // cursor field strength (1..8)

// Softened Inverse-Square Cursor Field inside Canvas 2D Loop
const dx = mouseX - p.x;
const dy = mouseY - p.y;
const distSq = dx * dx + dy * dy + 650; // epsilon softening prevents NaN spikes
const invDist = 1 / Math.sqrt(distSq);
const force = (mouseSign * 52000 * scale) / distSq;
p.vx += dx * invDist * force * dt * speed;
p.vy += (dy * invDist * force + (gravity - 100) * 1.4) * dt * speed;`,
  },
  {
    id: "galaxy_gpu",
    level: "Level 4 / 8",
    category: "A. GPU Millions-of-Particles",
    title: "20,000-Star GPU Vertex Galaxy (1 Draw Call)",
    tagline: "Single-draw-call `THREE.BufferGeometry` + custom Vertex Shader animating tens of thousands of stars cleanly.",
    formulaLatexText: "θ(r, t) = armAngle + spin·r + ω(r)·t  |  size = baseSize / -viewPos.z",
    supportedParams: ["count", "speed", "scale", "color"],
    paramLabels: {
      count: "Star Count",
      speed: "Orbital Speed",
      scale: "Arm Twist & Size",
    },
    relatedProblemIds: [
      {
        slug: "island-cluster-count",
        title: "Connected Land Clusters",
        why: "Grouping spatial coordinates into spiral arm clusters parallels connected component labeling.",
      },
      {
        slug: "merge-k-sorted-streams-hard",
        title: "Merge K Sorted Lists",
        why: "Streaming K parallel spiral arms into one unified render buffer mirrors K-way draw batching.",
      },
      {
        slug: "top-k-frequent-elements",
        title: "Top K Frequent Values",
        why: "Bucket-indexing dense spatial data in $O(N)$ mirrors GPU radial binning without full sorting.",
      },
    ],
    teachPoints: {
      whatItIs: "GPU-accelerated particle simulation shifting per-particle rotation & radius phasing directly into GLSL Vertex Shaders.",
      howItLooks: "A luminous logarithmic spiral nebula containing up to 25,000 colored stars rotating differentially in deep 3D space at locked frame rate.",
      whatHappensVisually: "Drag to orbit smoothly in 3D, scroll to zoom, or snap camera presets while inner core stars orbit faster angularly than outer rim stars with zero CPU vertex loop.",
      mathPrinciple: "Logarithmic spiral arm distribution + Gaussian-like radial scatter + perspective point attenuation (`gl_PointSize`).",
      internalMechanism: "Allocates static `Float32Array` attributes (`position`, `color`, `aRandomness`) once on GPU and slices active points via `geometry.setDrawRange(0, nStars)` with zero reallocation.",
      technologies: "Three.js `Points` + `BufferAttribute` + `ShaderMaterial` / TSL / WebGPU.",
      realWorldApps: "Astrophysics visualization, interactive hero brand worlds, LiDAR point-cloud viewers.",
      perfLimitations: "Overdraw (huge overlapping soft point sprites filling screen pixels repeatedly) stalls fragment fill-rate on mobile GPUs.",
      basicVsPro: "Basic updates `geometry.attributes.position.needsUpdate = true` from JS every frame (burns CPU bus). Pro keeps geometry static on VRAM and evaluates orbital curves inside GLSL.",
      advancedVariations: "GPGPU FBO ping-pong compute textures (WebGL2) or WGSL Compute Storage Buffers (WebGPU) for true N-body gravity.",
    },
    sourceCodeSnippet: `// Tweak parameters & click "Apply Snippet"
const count = 320; // x25 = 8,000 active GPU stars (50..1000)
const speed = 1.0; // orbital velocity (0.1..3.0)
const scale = 4.0; // radial spread & point scale (1..8)

// GLSL Vertex Shader rotating stars on GPU in 1 draw call
attribute vec3 aRandomness;
uniform float uTime;
uniform float uScale;
varying vec3 vColor;
void main() {
  vec4 modelPos = modelMatrix * vec4(position * (uScale * 0.25), 1.0);
  float distCenter = length(modelPos.xz);
  float angleOffset = (1.0 / (distCenter + 0.35)) * uTime;
  float c = cos(angleOffset), s = sin(angleOffset);
  modelPos.xz = mat2(c, -s, s, c) * modelPos.xz + aRandomness.xz * 0.25;
  vec4 mvPos = viewMatrix * modelPos;
  gl_PointSize = (24.0 / max(0.5, -mvPos.z)) * uPixelRatio;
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
    supportedParams: ["speed", "scale", "color"],
    paramLabels: {
      speed: "Wave Phase Speed",
      scale: "Wave Frequency",
    },
    relatedProblemIds: [
      {
        slug: "unique-grid-paths-dp",
        title: "Lattice Route Counter",
        why: "2D R×C DP lattice grids map directly to UV-indexed parametric heightfield surfaces.",
      },
      {
        slug: "edit-distance-dp-hard",
        title: "Edit Distance (Levenshtein 2D DP)",
        why: "Cost surfaces over an M×N transition table share the exact indexed triangle topology of displaced meshes.",
      },
      {
        slug: "largest-histogram-rect-hard",
        title: "Largest Histogram Rectangle",
        why: "Evaluating peak elevation profiles and bounding spans parallels 3D surface hull discretization.",
      },
    ],
    teachPoints: {
      whatItIs: "Parametric 3D surface generation & normal-aligned vertex deformation rendered through Three.js PBR shading and architectural camera presets.",
      howItLooks: "A sculpted torus knot shaded cleanly under key and rim lighting, morphing rhythmically as harmonic waves sweep along surface normals.",
      whatHappensVisually: "Switch between `Iso`, `Front`, `Top`, and `Reset` camera angles, drag to orbit, scroll to zoom, or toggle `Wireframe` to inspect live triangle topology.",
      mathPrinciple: "Analytical parametric curves mapped into indexed triangle buffers (`BufferGeometry`), plus sinusoidal wave perturbation along surface normals.",
      internalMechanism: "Snapshots original rest vertex positions once cleanly; each tick computes harmonic displacement along normals and updates vertex normals while respecting pause/offscreen `rAF` sleep.",
      technologies: "Three.js, React Three Fiber, glTF Morph Targets, Draco mesh compression.",
      realWorldApps: "3D product configurators, kinetic brand sculptures, topology CAD viewers, spatial UI interfaces.",
      perfLimitations: "Recomputing vertex normals on high-poly (>50k tri) meshes on CPU kills frame budget; deform inside Vertex Shader or cap mesh subdivision cleanly.",
      basicVsPro: "Basic drops flat unlit primitives with hard linear pans and auto-spin wobble. Pro uses intentional manual orbit, calibrated lighting, and demand rendering when paused.",
      advancedVariations: "Real-time simplex noise vertex displacement with analytical finite-difference normal recalculation inside Vertex Shader.",
    },
    sourceCodeSnippet: `// Tweak parameters & click "Apply Snippet"
const speed = 1.0; // wave temporal frequency (0.1..3.0)
const scale = 4.0; // spatial wave frequency (1..8)

// Parametric Vertex Wave along Surface Normals (Three.js)
const freq = scale * 0.65;
const amp = 0.08 + scale * 0.025;
for (let i = 0; i < posAttr.count; i++) {
  const bx = basePos[i * 3], by = basePos[i * 3 + 1], bz = basePos[i * 3 + 2];
  const disp = Math.sin(bx * freq + t * speed) * Math.cos(by * freq - t * 0.8) * amp;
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
    tagline: "Write real GLSL pixel shaders running parallel across every fragment with Plasma, Hologram, and Dissolve presets.",
    formulaLatexText: "FBM(p) = Σ (0.5^i) · noise(2^i · p)  |  Fresnel = (1 - n̂·v̂)^p",
    supportedParams: ["speed", "scale", "color"],
    paramLabels: {
      speed: "Shader Time Speed",
      scale: "Pattern Scale",
    },
    relatedProblemIds: [
      {
        slug: "unique-grid-paths-dp",
        title: "Lattice Route Counter",
        why: "Every fragment evaluates a pure coordinate recurrence `f(u, v)` without mutating global neighbor state.",
      },
      {
        slug: "binary-search-boundary",
        title: "Exact Target Bisector",
        why: "Pinpointing crisp `smoothstep` edge thresholds in shaders uses the same monotonic boundary logic.",
      },
      {
        slug: "valid-anagram-counts",
        title: "Exact Letter Inventory Match",
        why: "Deterministic lattice hashes (`fract(sin(dot(...)))`) parallel frequency signature hashing.",
      },
    ],
    teachPoints: {
      whatItIs: "SIMD pixel programs compiled directly to your GPU running in parallel for every pixel inside the viewport quad.",
      howItLooks: "Organic fluid plasmas, holographic scanline rims, noisy burn/dissolve edges, and water interference patterns impossible to paint cleanly in CSS.",
      whatHappensVisually: "Edit the GLSL fragment code directly and click `Compile GLSL`—or switch between Plasma, Hologram Scanlines, and Dissolve modes.",
      mathPrinciple: "Fractional Brownian Motion (octave-summed hash value noise), `smoothstep` threshold antialiasing (`fwidth`), and cursor UV distance distortion.",
      internalMechanism: "Creates `THREE.ShaderMaterial` over a full-view plane mesh (`uTime`, `uScale`, `uMouse`, `uColor`), running static safety checks (`validateGlslFragmentSafety`) and shader compile diagnostics cleanly.",
      technologies: "GLSL ES (`WebGL2`), WGSL (`WebGPU`), Three.js `ShaderMaterial` / TSL, Book of Shaders.",
      realWorldApps: "Interactive hero globe/mesh effects, fluid transitions, dissolve UI transitions, audio/medical spectrograms.",
      perfLimitations: "Heavy raymarching loops (64+ SDF steps inside fragment shader) can exceed 16.6ms GPU frame time on high-DPI Retina mobile screens (cap `dpr <= 2`).",
      basicVsPro: "Basic hardcodes step edges causing aliasing shimmer. Pro uses `smoothstep(edge - w, edge + w, val)`, sRGB-linear calibration, and clamped DPR.",
      advancedVariations: "Domain warping (`fbm(p + fbm(p + t))`), SDF raymarched 3D metaballs, chromatic dispersion.",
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
    supportedParams: ["count", "speed", "gravity", "stiffness", "scale", "color"],
    paramLabels: {
      count: "Flock Agents",
      speed: "Sim Speed",
      gravity: "Cloth Gravity",
      stiffness: "Constraint Stiffness",
      scale: "Separation / Wind",
    },
    relatedProblemIds: [
      {
        slug: "course-schedule-cycle",
        title: "Detect Prerequisite Cycle (DAG)",
        why: "Verlet distance constraints and topological DAG edges both propagate dependency updates across connected nodes.",
      },
      {
        slug: "reverse-linked-chain",
        title: "Rewire Linked Node Chain",
        why: "Pointer-linked node chains mirror the neighbor-index link relaxation in Verlet cloth lattices.",
      },
      {
        slug: "word-ladder-bfs-hard",
        title: "Word Ladder Shortest Morph",
        why: "Spatial neighborhood queries within local Boids radii mirror breadth-first frontier expansion.",
      },
    ],
    teachPoints: {
      whatItIs: "Two pillars of physics simulation: emergent multi-agent steering rules (Craig Reynolds Boids, 1986) and constraint-relaxed Verlet soft cloth.",
      howItLooks: "Boids swoop in lifelike murmurations steering around your cursor; switch to Verlet Cloth and drag your pointer across a hanging elastic lattice.",
      whatHappensVisually: "No central choreographer dictates flock arcs—each boid inspects nearby spatial-hash neighbors only; in Cloth mode, multi-pass relaxation restores structural rest lengths.",
      mathPrinciple: "Boids sum normalized steering deltas for cohesion/alignment/separation. Verlet removes explicit velocity drift (`x_curr - x_prev`) and satisfies spring constraints iteratively.",
      internalMechanism: "Updates agent velocities via an $O(n)$ spatial hash grid or relaxes cloth pinned node constraints across substeps derived from `stiffness` without spring explosions.",
      technologies: "Canvas 2D, Three.js `BufferGeometry` mesh cloth, Rapier WASM, WebGPU compute spatial grids.",
      realWorldApps: "Game crowd/bird flocks, UI draped fabric transitions, deformable molecular biology / soft-body robotics.",
      perfLimitations: "Naive pairwise neighbor checks cost $O(n^2)$—at >800 agents you MUST partition space with a Uniform Grid / Spatial Hash ($O(n)$) or QuadTree.",
      basicVsPro: "Basic Euler springs explode violently on high stiffness (`dt` overshoot). Pro uses Position-Based / Verlet constraints + substeps + spatial hashing.",
      advancedVariations: "Extended Position Based Dynamics (XPBD), GPU bitonic-sort spatial grid for 100k boids, tearable cloth bonds past stress threshold.",
    },
    sourceCodeSnippet: `// Tweak parameters & click "Apply Snippet"
const count = 320;     // boids divisor (50..1000)
const speed = 1.0;     // sim speed (0.1..3.0)
const gravity = 140;   // cloth gravity (0..320)
const stiffness = 140; // relaxation passes/stiffness (20..320)
const scale = 4.0;     // separation & wind (1..8)

// Position-Based Verlet Cloth Constraint Solver
const diffX = p2.x - p1.x, diffY = p2.y - p1.y;
const dist = Math.hypot(diffX, diffY) || 1;
const relax = Math.min(0.9, 0.25 + (stiffness / 320) * 0.55);
const correction = ((dist - restLength) / dist) * relax;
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
    supportedParams: ["count", "speed", "scale", "color"],
    paramLabels: {
      count: "Flow Walkers",
      speed: "Flow / Wind Speed",
      scale: "Noise Freq / Tree Depth",
    },
    relatedProblemIds: [
      {
        slug: "tree-max-depth-dfs",
        title: "Binary Tree Max Depth",
        why: "L-system fractal branches execute the exact same depth-bounded recursive DFS call stack.",
      },
      {
        slug: "subset-combinations-dfs",
        title: "Power-Set State Explorer",
        why: "Binary left/right recursive branch splits trace identical combinatorial decision trees.",
      },
      {
        slug: "n-queens-count-hard",
        title: "N-Queens Distinct Solutions Count",
        why: "Bounded recursive state exploration restoring affine transform state after each branch.",
      },
    ],
    teachPoints: {
      whatItIs: "Deterministic mathematical art engines generating infinite non-repeating organic structures directly from seed functions and recursion.",
      howItLooks: "Silky topographic ink currents curling across an invisible vector field, or an organic fractal tree swaying gently in procedural wind.",
      whatHappensVisually: "Switch between Flow Field Streamlines and Interactive Fractal Tree; adjust flow scale and recursion depth smoothly in real time.",
      mathPrinciple: "2D trigonometric multi-octave field (`angle = f(x, y, t)`) feeding unit steering vectors `(cos θ, sin θ)`, plus recursive affine rotations & length ratios `0.72`.",
      internalMechanism: "Flow Field fades background gently while hundreds of walkers sample angle field `θ(x, y)`; Fractal Tree traverses bounded depth `4..10` with animated wind phase.",
      technologies: "p5.js aesthetic patterns, HTML5 Canvas 2D, SVG algorithmic plotter export (`VPYPE`), Three.js tube extrusions.",
      realWorldApps: "Generative plotter art, weather wind-map visualizations, procedural foliage in games.",
      perfLimitations: "Unbounded recursive depth (>12 binary tree = >4,096 calls per frame) stalls JS call stack and Canvas stroke flushing; batch paths or cap depth <= 10.",
      basicVsPro: "Basic places random disconnected lines. Pro enforces seeded PRNG determinism, multi-octave curl-like fields, and color harmonies mapped to curvature.",
      advancedVariations: "Gray-Scott reaction-diffusion coral patterns, Voronoi relaxation (Lloyd's algorithm), differential growth ribbons.",
    },
    sourceCodeSnippet: `// Tweak parameters & click "Apply Snippet"
const count = 320; // active flow walkers (50..1000)
const speed = 1.0; // motion / wind rate (0.1..3.0)
const scale = 4.0; // spatial frequency / tree depth (1..8)

// Multi-Octave Flow Field Angle Function (Zero External Deps)
function fieldAngle(x: number, y: number, t: number): number {
  const freq = 0.004 * scale;
  const nx = x * freq, ny = y * freq;
  return (Math.sin(nx + t * 0.4 * speed) + Math.cos(ny - t * 0.3) + 0.5 * Math.sin((nx + ny) * 1.6)) * Math.PI;
}`,
  },
  {
    id: "webgpu_perf",
    level: "Level 8–9",
    category: "G. WebGPU Compute & Frame Telemetry",
    title: "WebGPU Compute Probe & 16.6 ms Perf Profiler",
    tagline: "Live browser `navigator.gpu` hardware adapter inspection, WGSL compute shader walkthrough, and CPU/GPU frame budget meter.",
    formulaLatexText: "Frame Budget (60 Hz) = 16.67 ms  |  Compute Dispatch: @workgroup_size(64)",
    supportedParams: ["speed", "color"],
    paramLabels: {
      speed: "Sample Cadence",
    },
    relatedProblemIds: [
      {
        slug: "koko-eating-bananas",
        title: "Minimum Speed Schedule (Binary Search)",
        why: "Tuning minimum throughput capacity under a hard frame-time ceiling mirrors monotonic binary search.",
      },
      {
        slug: "merge-overlapping-intervals",
        title: "Coalesce Time Windows",
        why: "Aggregating overlapping GPU workgroup spans in frame telemetry timelines uses interval coalescing.",
      },
      {
        slug: "two-sum-index-lookup",
        title: "Target Pair Index Lookup",
        why: "Trading $O(N)$ precomputed lookup buffers for $O(1)$ shader reads avoids redundant per-frame recomputation.",
      },
    ],
    teachPoints: {
      whatItIs: "Browser hardware capability inspector + real-time frame-delta timing meter demonstrating modern WebGPU compute architecture vs WebGL2.",
      howItLooks: "Live scrolling frame-time oscilloscope showing real frame deltas (`ms`), GPU adapter diagnostics, and copyable WGSL compute shader code.",
      whatHappensVisually: "Every `requestAnimationFrame` delta is plotted cleanly against the `16.67 ms` (60 FPS) & `8.33 ms` (120 FPS) budget lines.",
      mathPrinciple: "Moving frame-delta telemetry + Compute shader 1D/2D workgroup indexing (`@builtin(global_invocation_id) id: vec3<u32>`).",
      internalMechanism: "Calls `navigator.gpu?.requestAdapter()` safely in browser (Chrome/Edge, Firefox, Safari), reading adapter availability cleanly without crashing non-GPU VMs.",
      technologies: "WebGPU (`WGSL`), Three.js `WebGPURenderer` & TSL (Three.js Shading Language), Chrome DevTools Performance flamecharts.",
      realWorldApps: "Million-particle WebGPU fluids, browser LLM/vision tensor compute, real-time cloth/SPH engineering twins.",
      perfLimitations: "Copying GPU storage buffers back to CPU (`mapAsync` readback) stalls pipeline synchronization — keep simulation & rendering purely GPU-resident!",
      basicVsPro: "Basic ignores frame-time drift & GPU driver limits. Pro measures P95 frame time, tracks draw calls (`< 100` target), batches via `InstancedMesh`, and honors `prefers-reduced-motion`.",
      advancedVariations: "Indirect GPU draw calls (`drawIndirect`), Ping-Pong storage buffers, TSL dual-backend (WebGPU + WebGL2 fallback) pipelines.",
    },
    sourceCodeSnippet: `// Tweak sample cadence & click "Apply Snippet"
// speed = 1.0 (0.1..3.0)

// Modern WGSL Compute Shader (1 Workgroup = 64 GPU Threads)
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
