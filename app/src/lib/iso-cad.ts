/**
 * Isometric CAD Projection & Three-Tone Ink Shader Utilities
 * Adapted from `rohitg00/ai-engineering-from-scratch` (`kit/iso-kit.mjs` & `kit/ink.mjs`, MIT License).
 * Zero external runtime dependencies; deterministic pure math for crisp SVG architectural dioramas.
 */

export const AZIMUTH_DEFAULT = 45;
export const ELEVATION_DEFAULT = 30;
const RADIANS = Math.PI / 180;
const UNIT = Math.sqrt(1.6);
const SHADES = 4;

export interface IsoProjection {
  origin: [number, number];
  scale: number;
  azimuth?: number;
  elevation?: number;
}

export interface PlanRect {
  x: number;
  y: number;
  w: number;
  d: number;
  r: number;
}

export interface ExtrudedSolid {
  fill: string;
  outline: string;
  crease: string;
  top: string;
  shades: string[];
  bevel?: string | undefined;
}

export function cameraOf(projection: Pick<IsoProjection, "scale" | "azimuth" | "elevation">) {
  const a = (projection.azimuth ?? AZIMUTH_DEFAULT) * RADIANS;
  const e = (projection.elevation ?? ELEVATION_DEFAULT) * RADIANS;
  return {
    sinA: Math.sin(a),
    cosA: Math.cos(a),
    sinE: Math.sin(e),
    cosE: Math.cos(e),
    k: projection.scale * UNIT,
  };
}

export function iso(point: [number, number, number], projection: IsoProjection): [number, number] {
  const [x, y, z] = point;
  const { sinA, cosA, sinE, cosE, k } = cameraOf(projection);
  return [
    projection.origin[0] + (x * sinA - y * cosA) * k,
    projection.origin[1] + ((x * cosA + y * sinA) * sinE - z * cosE) * k,
  ];
}

export function depthOf(point: [number, number, number], projection: IsoProjection): number {
  const [x, y, z] = point;
  const { sinA, cosA, sinE, cosE } = cameraOf(projection);
  return (x * cosA + y * sinA) * cosE + z * sinE;
}

function towardViewer(projection: IsoProjection): [number, number] {
  const { sinA, cosA } = cameraOf(projection);
  return [cosA, sinA];
}

const tenth = (value: number): string => {
  const text = (Math.round(value * 10) / 10).toFixed(1).replace(/\.0$/, "");
  return text === "-0" ? "0" : text;
};

export function pathOf(points: [number, number][], closed = false): string {
  if (!points.length) return "";
  return (
    points.map(([x, y], at) => `${at ? "L" : "M"}${tenth(x)} ${tenth(y)}`).join("") +
    (closed ? "Z" : "")
  );
}

export function roundedPlan({ x, y, w, d, r }: PlanRect, steps = 6): [number, number][] {
  const radius = Math.max(0, Math.min(r, w / 2, d / 2));
  const corners: [number, number, number][] = [
    [x + w - radius, y + radius, -90],
    [x + w - radius, y + d - radius, 0],
    [x + radius, y + d - radius, 90],
    [x + radius, y + radius, 180],
  ];
  const out: [number, number][] = [];
  for (const [cx, cy, start] of corners) {
    const count = radius > 0 ? steps : 0;
    for (let step = 0; step <= count; step++) {
      const angle = (start + (count ? (90 * step) / count : 45)) * RADIANS;
      out.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
    }
  }
  return out;
}

function signedArea(points: [number, number][]): number {
  let area = 0;
  for (let index = 0; index < points.length; index++) {
    const a = points[index]!;
    const b = points[(index + 1) % points.length]!;
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2;
}

const oriented = (points: [number, number][]): [number, number][] =>
  signedArea(points) < 0 ? [...points].reverse() : points;

export function convexHull2D(points: [number, number][]): [number, number][] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (sorted.length < 3) return sorted;
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, point) <= 0) {
      lower.pop();
    }
    lower.push(point);
  }
  const upper: [number, number][] = [];
  for (let index = sorted.length - 1; index >= 0; index--) {
    const point = sorted[index]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, point) <= 0) {
      upper.pop();
    }
    upper.push(point);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

function runsOf(flags: boolean[], want: boolean): number[][] {
  const count = flags.length;
  const runs: number[][] = [];
  const start = flags.findIndex((flag, index) => flag !== flags[(index + count - 1) % count]);
  if (start < 0) {
    return flags[0] === want ? [Array.from({ length: count + 1 }, (_, index) => index % count)] : [];
  }
  let run: number[] | null = null;
  for (let step = 0; step < count; step++) {
    const index = (start + step) % count;
    if (flags[index] === want) {
      if (!run) run = [index];
      run.push((index + 1) % count);
    } else if (run) {
      runs.push(run);
      run = null;
    }
  }
  if (run) runs.push(run);
  return runs;
}

export function extrude(
  ring: [number, number][],
  z: number,
  height: number,
  projection: IsoProjection,
  options: { convex?: boolean; bevel?: number } = {}
): ExtrudedSolid {
  const convex = options.convex ?? true;
  const count = ring.length;
  const counter = signedArea(ring) > 0;
  const [vx, vy] = towardViewer(projection);
  const { sinA, cosA } = cameraOf(projection);

  const normals = ring.map(([ax, ay], index): [number, number] => {
    const b = ring[(index + 1) % count]!;
    const dx = b[0] - ax;
    const dy = b[1] - ay;
    const length = Math.hypot(dx, dy) || 1;
    return counter ? [dy / length, -dx / length] : [-dy / length, dx / length];
  });

  const facing = normals.map(([nx, ny]) => nx * vx + ny * vy > 1e-9);
  const top = ring.map(([x, y]) => iso([x, y, z + height], projection));
  const bottom = ring.map(([x, y]) => iso([x, y, z], projection));

  const outline: string[] = [];
  const crease: string[] = [];

  for (const run of runsOf(facing, false)) {
    outline.push(pathOf(run.map((index) => top[index]!)));
  }
  for (const run of runsOf(facing, true)) {
    crease.push(pathOf(run.map((index) => top[index]!)));
    if (height > 0) outline.push(pathOf(run.map((index) => bottom[index]!)));
  }
  if (height > 0) {
    for (let index = 0; index < count; index++) {
      if (facing[(index + count - 1) % count] !== facing[index]) {
        outline.push(pathOf([top[index]!, bottom[index]!]));
      }
    }
  }

  let fill: string;
  if (convex) {
    fill = pathOf(convexHull2D([...top, ...bottom]), true);
  } else {
    const parts = [pathOf(oriented(top), true), pathOf(oriented(bottom), true)];
    for (let index = 0; index < count; index++) {
      if (!facing[index]) continue;
      const next = (index + 1) % count;
      parts.push(pathOf(oriented([top[index]!, top[next]!, bottom[next]!, bottom[index]!]), true));
    }
    fill = parts.join("");
  }

  const buckets: string[][] = Array.from({ length: SHADES }, () => []);
  if (height > 0) {
    const [lx, ly] = [-sinA, cosA];
    for (let index = 0; index < count; index++) {
      if (!facing[index]) continue;
      const [nx, ny] = normals[index]!;
      const lit = (nx * lx + ny * ly + 1) / 2;
      const shade = Math.min(SHADES - 1, Math.max(0, Math.floor(lit * SHADES)));
      const next = (index + 1) % count;
      buckets[shade]!.push(
        pathOf(oriented([top[index]!, top[next]!, bottom[next]!, bottom[index]!]), true)
      );
    }
  }

  let bevel: string | undefined;
  if (options.bevel && options.bevel > 0) {
    const by = options.bevel;
    const inset = ring.map(([x, y], index): [number, number] => {
      const [ax, ay] = normals[(index + count - 1) % count]!;
      const [bx, by2] = normals[index]!;
      const mx = ax + bx;
      const my = ay + by2;
      const length = Math.hypot(mx, my) || 1;
      return [x - (mx / length) * by, y - (my / length) * by];
    });
    const insetTop = inset.map(([x, y]) => iso([x, y, z + height], projection));
    bevel = runsOf(facing, true)
      .map((run) => {
        const firstIdx = run[0]!;
        const lastIdx = run[run.length - 1]!;
        return pathOf([
          top[firstIdx]!,
          ...run.slice(1, -1).map((index) => insetTop[index]!),
          top[lastIdx]!,
        ]);
      })
      .join("");
  }

  return {
    fill,
    outline: outline.join(""),
    crease: crease.join(""),
    top: pathOf(oriented(top), true),
    shades: buckets.map((paths) => paths.join("")),
    ...(bevel !== undefined ? { bevel } : {}),
  };
}

export function slabOf(
  plan: PlanRect,
  z: number,
  height: number,
  projection: IsoProjection,
  steps = 6,
  bevel = 0
): ExtrudedSolid {
  return extrude(roundedPlan(plan, steps), z, height, projection, { convex: true, bevel });
}

export function castShadowPath(
  plan: PlanRect,
  z0: number,
  zTop: number,
  projection: IsoProjection,
  light: [number, number] = [-0.1, 0.28]
): string {
  const pts3: [number, number, number][] = [
    [plan.x, plan.y, z0],
    [plan.x + plan.w, plan.y, z0],
    [plan.x + plan.w, plan.y + plan.d, z0],
    [plan.x, plan.y + plan.d, z0],
    [plan.x, plan.y, zTop],
    [plan.x + plan.w, plan.y, zTop],
    [plan.x + plan.w, plan.y + plan.d, zTop],
    [plan.x, plan.y + plan.d, zTop],
  ];
  const projected = pts3.map(([x, y, z]) =>
    iso([x + (z - z0) * light[0], y + (z - z0) * light[1], z0], projection)
  );
  return pathOf(convexHull2D(projected), true);
}

export function fitProjection(
  points: [number, number, number][],
  width: number,
  height: number,
  { pad = 28, headroom = 10, azimuth = AZIMUTH_DEFAULT, elevation = ELEVATION_DEFAULT } = {}
): IsoProjection {
  const unit: IsoProjection = { origin: [0, 0], scale: 1, azimuth, elevation };
  const flat = points.map((point) => iso(point, unit));
  const xs = flat.map(([x]) => x);
  const ys = flat.map(([, y]) => y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const up = Math.min(...ys);
  const down = Math.max(...ys);
  const scale = Math.min(
    (width - pad * 2) / Math.max(0.1, right - left),
    (height - pad * 2 - headroom) / Math.max(0.1, down - up)
  );
  return {
    origin: [
      width / 2 - ((left + right) / 2) * scale,
      headroom + (height - headroom) / 2 - ((up + down) / 2) * scale,
    ],
    scale,
    azimuth,
    elevation,
  };
}
