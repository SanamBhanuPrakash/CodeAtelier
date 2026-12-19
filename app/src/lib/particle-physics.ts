export type SemanticParticleMode =
  | "hash"
  | "pointers"
  | "window"
  | "sorting"
  | "graph_bfs"
  | "dp_lattice"
  | "backtracking";

export const PARTICLE_MODE_LABELS: Record<SemanticParticleMode, string> = {
  hash: "HASH WELLS & COMPLEMENT BONDS",
  pointers: "CALIPER MAGNETS & WATER MIST",
  window: "ELASTIC [L..R] MEMBRANE",
  sorting: "HEIGHT-WEIGHTED SWAP ARCS",
  graph_bfs: "BFS WAVEFRONT & DFS REWIND",
  dp_lattice: "DP ANCESTOR FILAMENTS",
  backtracking: "DECISION TENDRILS & PRUNE WAVE",
};

export type ParticleRole =
  | "token"
  | "bucket"
  | "active"
  | "partner"
  | "left_caliper"
  | "right_caliper"
  | "pivot"
  | "sorted"
  | "vertex"
  | "dp_cell"
  | "branch_pick"
  | "branch_skip"
  | "pruned";

export type ParticleState =
  | "idle"
  | "active"
  | "matched"
  | "duplicate"
  | "visited"
  | "queued"
  | "sorted"
  | "discarded"
  | "pruned"
  | "optimal";

export interface ParticlePointerHint {
  index: number;
  varName: string;
  slot?: "A" | "B" | undefined;
  role?: string | undefined;
}

export interface ParticleSemanticInput {
  tokens: string[];
  activeIndices?: number[] | undefined;
  pointerLabels?: ParticlePointerHint[] | undefined;
  bucketEntries?: Array<[string, string]> | undefined;
  targetValue?: number | null | undefined;
  targetLabel?: string | undefined;
  compact?: boolean | undefined;
  depth?: "beginner" | "standard" | "deep" | undefined;
}

export interface ParticleTarget {
  id: string;
  idx: number;
  label: string;
  val: string;
  x: number;
  y: number;
  radius: number;
  role: ParticleRole;
  state: ParticleState;
  bucket?: number | undefined;
  hashHex?: string | undefined;
  complement?: string | undefined;
  heightNorm?: number | undefined;
  waterFill?: number | undefined;
  depth?: number | undefined;
  duplicate?: boolean | undefined;
}

export type ParticleBondKind =
  | "hash_probe"
  | "complement_bond"
  | "edge_pulse"
  | "dfs_rewind"
  | "swap_arc"
  | "dp_ancestor"
  | "dp_optimal"
  | "branch_pick"
  | "branch_skip"
  | "prune_wave"
  | "caliper_span";

export interface ParticleBond {
  id: string;
  fromId: string;
  toId: string;
  kind: ParticleBondKind;
  label?: string | undefined;
  active: boolean;
  strength: number;
  direction?: "forward" | "backward" | undefined;
}

export interface ParticleOverlayRegion {
  kind:
    | "window_membrane"
    | "water_column"
    | "comparator_gate"
    | "prune_ring"
    | "sorted_rail"
    | "caliper_marker"
    | "bucket_well";
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string | undefined;
  value?: number | undefined;
  tone?: "primary" | "compare" | "success" | "danger" | "water" | "memory" | "muted" | undefined;
}

export interface ParticleLayoutResult {
  mode: SemanticParticleMode;
  targets: ParticleTarget[];
  bonds: ParticleBond[];
  overlays: ParticleOverlayRegion[];
  bucketCount: number;
  metrics: {
    activeCount: number;
    bondCount: number;
    waterTotal?: number | undefined;
    duplicateCount?: number | undefined;
    prunedCount?: number | undefined;
  };
  summary: string;
}

/**
 * True 32-bit FNV-1a hash over UTF-8 bytes.
 * Used for deterministic physical bucket placement — never `idx % buckets.length`.
 */
export function fnv1aHash32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    let code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const low = input.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
        i += 1;
      }
    }
    if (code < 0x80) {
      hash ^= code;
      hash = Math.imul(hash, 0x01000193);
    } else if (code < 0x800) {
      hash ^= 0xc0 | (code >> 6);
      hash = Math.imul(hash, 0x01000193);
      hash ^= 0x80 | (code & 0x3f);
      hash = Math.imul(hash, 0x01000193);
    } else if (code < 0x10000) {
      hash ^= 0xe0 | (code >> 12);
      hash = Math.imul(hash, 0x01000193);
      hash ^= 0x80 | ((code >> 6) & 0x3f);
      hash = Math.imul(hash, 0x01000193);
      hash ^= 0x80 | (code & 0x3f);
      hash = Math.imul(hash, 0x01000193);
    } else {
      hash ^= 0xf0 | (code >> 18);
      hash = Math.imul(hash, 0x01000193);
      hash ^= 0x80 | ((code >> 12) & 0x3f);
      hash = Math.imul(hash, 0x01000193);
      hash ^= 0x80 | ((code >> 6) & 0x3f);
      hash = Math.imul(hash, 0x01000193);
      hash ^= 0x80 | (code & 0x3f);
      hash = Math.imul(hash, 0x01000193);
    }
  }
  return hash >>> 0;
}

function formatHashHex(hash: number): string {
  return `0x${(hash >>> 0).toString(16).padStart(8, "0").slice(0, 4)}`;
}

function normalizeKey(raw: string): string {
  return raw.trim().replace(/^['"]|['"]$/g, "");
}

function parseFiniteNum(raw: string): number | null {
  const cleaned = normalizeKey(raw);
  if (cleaned === "" || cleaned === "None" || cleaned === "null") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function fallbackNumeric(raw: string, idx: number): number {
  const parsed = parseFiniteNum(raw);
  if (parsed !== null) return parsed;
  const norm = normalizeKey(raw);
  if (norm.length > 0) return norm.charCodeAt(0) - 64;
  return idx + 1;
}

/**
 * Deterministically maps any catalog pattern tag and optional problem slug
 * to one of the 7 domain-bound semantic particle physics simulators.
 */
export function resolveSemanticParticleMode(
  patternTag: string,
  problemId?: string
): SemanticParticleMode {
  const tag = (patternTag ?? "").toLowerCase();
  const id = (problemId ?? "").toLowerCase();
  const combined = `${tag} ${id}`;

  // Backtracking must precede graph_bfs because slugs like "subset-combinations-dfs" contain "dfs".
  if (
    combined.includes("backtrack") ||
    combined.includes("subset") ||
    combined.includes("queen") ||
    combined.includes("combination")
  ) {
    return "backtracking";
  }

  // Sliding window & stock span.
  if (combined.includes("window") || combined.includes("stock")) {
    return "window";
  }

  // Two pointers, rain water, histogram, binary search (excluding "binary-tree").
  const isBinarySearch =
    combined.includes("binary search") ||
    combined.includes("binary-search") ||
    combined.includes("bsearch") ||
    (tag.includes("binary") && !tag.includes("tree"));
  if (
    combined.includes("pointer") ||
    combined.includes("rain") ||
    combined.includes("water") ||
    combined.includes("histogram") ||
    isBinarySearch ||
    combined.includes("palindrome")
  ) {
    return "pointers";
  }

  // Sorting, heaps, merge-k, top-k, kth-largest.
  if (
    tag.includes("heap") ||
    tag.includes("sort") ||
    tag.includes("merge-k") ||
    tag.includes("top-k") ||
    tag.includes("kth-largest") ||
    tag.includes("priority") ||
    id.includes("sort") ||
    id.includes("heap") ||
    id.includes("kth") ||
    id.includes("merge-k") ||
    id.includes("top-k")
  ) {
    return "sorting";
  }

  // Graphs, BFS, DFS, islands, word-ladder, course schedule, trees, tries.
  if (
    combined.includes("graph") ||
    combined.includes("bfs") ||
    combined.includes("dfs") ||
    combined.includes("island") ||
    combined.includes("word-ladder") ||
    combined.includes("course") ||
    combined.includes("tree") ||
    combined.includes("trie") ||
    combined.includes("dijkstra") ||
    combined.includes("topolog")
  ) {
    return "graph_bfs";
  }

  // Dynamic programming, intervals, bit manipulation / XOR.
  if (
    combined.includes("dp") ||
    combined.includes("dynamic") ||
    combined.includes("interval") ||
    combined.includes("bit") ||
    combined.includes("xor") ||
    combined.includes("house-robber") ||
    combined.includes("coin-change") ||
    combined.includes("word-break") ||
    combined.includes("edit-distance") ||
    combined.includes("grid-paths")
  ) {
    return "dp_lattice";
  }

  // Default: hash maps, anagrams, duplicates, foundations.
  return "hash";
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function computeHashLayout(
  data: ParticleSemanticInput,
  w: number,
  h: number,
  stepIndex: number
): ParticleLayoutResult {
  const tokens = data.tokens.length > 0 ? data.tokens.slice(0, 10) : ["2", "7", "11", "15"];
  const n = tokens.length;
  const compact = Boolean(data.compact);
  const topPad = compact ? 38 : 46;
  const bottomPad = compact ? 38 : 46;
  const usableH = Math.max(100, h - topPad - bottomPad);
  const radius = compact ? 15 : 19;
  const bucketCount = compact ? 5 : 6;

  const focusIdx =
    data.activeIndices && data.activeIndices.length > 0
      ? clamp(data.activeIndices[data.activeIndices.length - 1] ?? 0, 0, n - 1)
      : Math.abs(stepIndex) % n;

  const numericTarget =
    typeof data.targetValue === "number" && Number.isFinite(data.targetValue)
      ? data.targetValue
      : null;

  const targets: ParticleTarget[] = [];
  const bonds: ParticleBond[] = [];
  const overlays: ParticleOverlayRegion[] = [];

  const wellX = w * 0.79;
  const wellW = compact ? 74 : 96;
  const wellH = clamp(usableH / bucketCount - 6, 22, 34);
  const bucketMembers = new Map<number, string[]>();
  const seenNumericIndex = new Map<number, number>();
  const tokenHashes: number[] = [];
  const tokenBuckets: number[] = [];

  // Record explicit dict entries by their TRUE FNV-1a bucket hash.
  const explicitEntries = data.bucketEntries ?? [];
  for (const [k] of explicitEntries) {
    const cleanKey = normalizeKey(k);
    const bi = fnv1aHash32(cleanKey) % bucketCount;
    const list = bucketMembers.get(bi) ?? [];
    list.push(cleanKey);
    bucketMembers.set(bi, list);
  }

  for (let i = 0; i < n; i += 1) {
    const raw = tokens[i] ?? "";
    const key = normalizeKey(raw);
    const digest = fnv1aHash32(key);
    const bucketIdx = digest % bucketCount;
    tokenHashes.push(digest);
    tokenBuckets.push(bucketIdx);

    if (explicitEntries.length === 0 && i < focusIdx) {
      const list = bucketMembers.get(bucketIdx) ?? [];
      list.push(key);
      bucketMembers.set(bucketIdx, list);
    }
  }

  // Create persistent bucket well nodes.
  const bucketCenterY: number[] = [];
  for (let b = 0; b < bucketCount; b += 1) {
    const by =
      topPad + 14 + (b / (bucketCount - 1)) * Math.max(10, usableH - 28);
    bucketCenterY.push(by);
    const members = bucketMembers.get(b) ?? [];
    const memberLabel =
      members.length > 0 ? members.slice(0, 2).join(",") : "empty";
    const isHit = tokenBuckets[focusIdx] === b;

    overlays.push({
      kind: "bucket_well",
      x: wellX - wellW / 2,
      y: by - wellH / 2,
      w: wellW,
      h: wellH,
      label: `B${b}`,
      value: members.length,
      tone: isHit ? "compare" : members.length > 0 ? "memory" : "muted",
    });

    targets.push({
      id: `bucket:${b}`,
      idx: b,
      label: `B${b}`,
      val: memberLabel,
      x: wellX,
      y: by,
      radius: compact ? 15 : 18,
      role: "bucket",
      state: members.length > 0 ? "visited" : "idle",
      bucket: b,
      hashHex: `mod ${bucketCount}`,
    });
  }

  // Place data tokens and compute true complement collision bonds.
  const leftLaneX = Math.max(radius + 18, w * 0.14);
  const midLaneX = w * 0.43;
  const bucketDepositCount = new Map<number, number>();
  let complementMatchCount = 0;

  for (let i = 0; i < n; i += 1) {
    const raw = tokens[i] ?? "";
    const key = normalizeKey(raw);
    const numVal = parseFiniteNum(raw);
    const digest = tokenHashes[i] ?? fnv1aHash32(key);
    const bucketIdx = tokenBuckets[i] ?? digest % bucketCount;
    const hashHex = formatHashHex(digest);
    const targetWellY = bucketCenterY[bucketIdx] ?? h * 0.5;
    const isActive = i === focusIdx;
    const isDeposited = i < focusIdx;

    let complementStr: string | undefined;
    let matchedPartnerIdx: number | null = null;
    if (numericTarget !== null && numVal !== null) {
      const comp = numericTarget - numVal;
      complementStr = String(comp);
      const partner = seenNumericIndex.get(comp);
      if (partner !== undefined && i <= focusIdx) {
        matchedPartnerIdx = partner;
      }
      if (i <= focusIdx && !seenNumericIndex.has(numVal)) {
        seenNumericIndex.set(numVal, i);
      }
    }

    const rowY =
      n === 1
        ? topPad + usableH / 2
        : topPad + 18 + (i / (n - 1)) * Math.max(10, usableH - 36);

    let tx = leftLaneX + ((i % 2) * (compact ? 18 : 28));
    let ty = rowY;
    let role: ParticleRole = "token";
    let state: ParticleState = "idle";

    if (matchedPartnerIdx !== null) {
      tx = midLaneX - (compact ? 4 : 6);
      ty = targetWellY;
      role = "partner";
      state = "matched";
      complementMatchCount += 1;

      const partnerTarget = targets.find((t) => t.id === `tok:${matchedPartnerIdx}`);
      if (partnerTarget) {
        partnerTarget.state = "matched";
        partnerTarget.role = "partner";
      }

      bonds.push({
        id: `comp:${matchedPartnerIdx}:${i}`,
        fromId: `tok:${matchedPartnerIdx}`,
        toId: `tok:${i}`,
        kind: "complement_bond",
        label: numericTarget !== null ? `${tokens[matchedPartnerIdx]}+${key}=${numericTarget}` : "match",
        active: true,
        strength: 1,
        direction: "forward",
      });
    } else if (isActive) {
      tx = midLaneX;
      ty = targetWellY;
      role = "active";
      state = "active";

      // Probe the complement's FNV-1a bucket when numeric target exists, else own key bucket.
      const probeKey = complementStr !== undefined ? complementStr : key;
      const probeBucket = fnv1aHash32(probeKey) % bucketCount;
      bonds.push({
        id: `probe:${i}:${probeBucket}`,
        fromId: `tok:${i}`,
        toId: `bucket:${probeBucket}`,
        kind: "hash_probe",
        label: complementStr !== undefined ? `seek ${complementStr}` : `h("${key}")→B${probeBucket}`,
        active: true,
        strength: 0.9,
        direction: "forward",
      });
    } else if (isDeposited) {
      const priorInBucket = bucketDepositCount.get(bucketIdx) ?? 0;
      bucketDepositCount.set(bucketIdx, priorInBucket + 1);
      const baseDepositX = Math.max(midLaneX + radius * 2.2, wellX - wellW * 0.88);
      tx = Math.max(leftLaneX + radius * 2.4, baseDepositX - priorInBucket * (radius * 1.45));
      ty = targetWellY;
      role = "token";
      state = "visited";

      bonds.push({
        id: `store:${i}:${bucketIdx}`,
        fromId: `tok:${i}`,
        toId: `bucket:${bucketIdx}`,
        kind: "hash_probe",
        active: false,
        strength: 0.35,
        direction: "forward",
      });
    }

    targets.push({
      id: `tok:${i}`,
      idx: i,
      label: key.slice(0, 6),
      val: key,
      x: tx,
      y: ty,
      radius: isActive || matchedPartnerIdx !== null ? radius + 2 : radius,
      role,
      state,
      bucket: bucketIdx,
      hashHex,
      complement: complementStr,
    });
  }

  return {
    mode: "hash",
    targets,
    bonds,
    overlays,
    bucketCount,
    metrics: {
      activeCount: 1 + complementMatchCount,
      bondCount: bonds.length,
    },
    summary:
      complementMatchCount > 0
        ? `Complement bond locked via FNV-1a (${bucketCount} wells)`
        : `Token [${focusIdx}]="${normalizeKey(tokens[focusIdx] ?? "")}" → B${tokenBuckets[focusIdx] ?? 0} (${formatHashHex(tokenHashes[focusIdx] ?? 0)})`,
  };
}

function computePointersLayout(
  data: ParticleSemanticInput,
  w: number,
  h: number,
  stepIndex: number
): ParticleLayoutResult {
  const tokens = data.tokens.length > 0 ? data.tokens.slice(0, 12) : ["0", "1", "0", "2", "1", "0", "1", "3"];
  const n = tokens.length;
  const compact = Boolean(data.compact);
  const topPad = compact ? 42 : 52;
  const bottomPad = compact ? 46 : 56;
  const baseY = h - bottomPad;
  const maxBarH = Math.max(56, baseY - topPad - 20);
  const sidePad = Math.max(30, w * 0.09);
  const usableW = Math.max(120, w - sidePad * 2);
  const slotW = n > 1 ? usableW / (n - 1) : usableW;
  const radius = clamp(compact ? 13 : 16, 11, Math.max(12, Math.min(18, slotW * 0.36)));

  const vals = tokens.map((tok, i) => Math.max(0, fallbackNumeric(tok, i)));
  const maxVal = Math.max(1, ...vals);

  // Resolve real L / R pointers from trace hints or deterministic convergence sweep.
  let leftIdx = 0;
  let rightIdx = Math.max(0, n - 1);
  let midIdx: number | null = null;

  const hints = data.pointerLabels ?? [];
  const leftHint = hints.find((p) => /^(l|left|lo|low|start|slow|i)$/i.test(p.varName) || p.role === "primary" || p.role === "slow");
  const rightHint = hints.find((p) => /^(r|right|hi|high|end|fast|j)$/i.test(p.varName) || p.role === "secondary" || p.role === "fast");
  const midHint = hints.find((p) => /^(m|mid|middle|pivot)$/i.test(p.varName) || p.role === "mid" || p.role === "pivot");

  if (leftHint || rightHint) {
    leftIdx = clamp(leftHint ? leftHint.index : 0, 0, Math.max(0, n - 1));
    rightIdx = clamp(rightHint ? rightHint.index : n - 1, 0, Math.max(0, n - 1));
    if (leftIdx > rightIdx) {
      const tmp = leftIdx;
      leftIdx = rightIdx;
      rightIdx = tmp;
    }
    if (midHint) midIdx = clamp(midHint.index, 0, n - 1);
  } else if (data.activeIndices && data.activeIndices.length >= 2) {
    const sorted = [...data.activeIndices].map((x) => clamp(x, 0, n - 1)).sort((a, b) => a - b);
    leftIdx = sorted[0] ?? 0;
    rightIdx = sorted[sorted.length - 1] ?? Math.max(0, n - 1);
  } else if (n > 1) {
    const cycle = Math.max(1, n - 1);
    const s = Math.abs(stepIndex) % cycle;
    leftIdx = clamp(Math.floor((s + 1) / 2), 0, n - 1);
    rightIdx = clamp(n - 1 - Math.floor(s / 2), leftIdx, n - 1);
  }

  // Compute true trapped water columns: min(leftMax, rightMax) - h[i].
  const leftMax: number[] = new Array(n).fill(0);
  const rightMax: number[] = new Array(n).fill(0);
  for (let i = 0; i < n; i += 1) {
    leftMax[i] = i === 0 ? vals[0] ?? 0 : Math.max(leftMax[i - 1] ?? 0, vals[i] ?? 0);
  }
  for (let i = n - 1; i >= 0; i -= 1) {
    rightMax[i] = i === n - 1 ? vals[n - 1] ?? 0 : Math.max(rightMax[i + 1] ?? 0, vals[i] ?? 0);
  }

  const targets: ParticleTarget[] = [];
  const bonds: ParticleBond[] = [];
  const overlays: ParticleOverlayRegion[] = [];
  let waterTotal = 0;

  const colW = clamp(slotW * 0.62, 16, 44);
  for (let i = 0; i < n; i += 1) {
    const raw = normalizeKey(tokens[i] ?? "");
    const v = vals[i] ?? 0;
    const hNorm = clamp(v / maxVal, 0.08, 1);
    const px = n === 1 ? w * 0.5 : sidePad + i * slotW;
    const barTopY = baseY - hNorm * maxBarH;
    const waterUnits = Math.max(0, Math.min(leftMax[i] ?? 0, rightMax[i] ?? 0) - v);
    const insideSpan = i >= leftIdx && i <= rightIdx;
    const effectiveWater = insideSpan ? waterUnits : 0;
    if (effectiveWater > 0) {
      waterTotal += effectiveWater;
      const waterH = (effectiveWater / maxVal) * maxBarH;
      overlays.push({
        kind: "water_column",
        x: px - colW / 2,
        y: barTopY - waterH,
        w: colW,
        h: waterH,
        label: `+${effectiveWater}`,
        value: effectiveWater,
        tone: "water",
      });
    }

    const isL = i === leftIdx;
    const isR = i === rightIdx;
    const isMid = midIdx !== null && i === midIdx;

    if (isL) {
      overlays.push({
        kind: "caliper_marker",
        x: px,
        y: topPad - 10,
        w: 0,
        h: baseY - topPad + 16,
        label: `◆ L=${leftIdx}`,
        tone: "primary",
      });
    }
    if (isR && rightIdx !== leftIdx) {
      overlays.push({
        kind: "caliper_marker",
        x: px,
        y: topPad - 10,
        w: 0,
        h: baseY - topPad + 16,
        label: `▲ R=${rightIdx}`,
        tone: "compare",
      });
    }

    targets.push({
      id: `tok:${i}`,
      idx: i,
      label: raw.slice(0, 5),
      val: raw,
      x: px,
      y: Math.max(topPad + radius, Math.min(baseY - radius * 0.6, barTopY)),
      radius: isL || isR || isMid ? radius + 2 : radius,
      role: isL ? "left_caliper" : isR ? "right_caliper" : isMid ? "pivot" : "token",
      state: isL || isR || isMid ? "active" : insideSpan ? "visited" : "discarded",
      heightNorm: hNorm,
      waterFill: effectiveWater,
    });
  }

  if (n > 1 && leftIdx !== rightIdx) {
    bonds.push({
      id: `caliper:${leftIdx}:${rightIdx}`,
      fromId: `tok:${leftIdx}`,
      toId: `tok:${rightIdx}`,
      kind: "caliper_span",
      label: waterTotal > 0 ? `water=${waterTotal}` : `span=${rightIdx - leftIdx}`,
      active: true,
      strength: 0.9,
    });
  }

  return {
    mode: "pointers",
    targets,
    bonds,
    overlays,
    bucketCount: 0,
    metrics: {
      activeCount: leftIdx === rightIdx ? 1 : 2,
      bondCount: bonds.length,
      waterTotal,
    },
    summary: `Caliper [L=${leftIdx} .. R=${rightIdx}] · Trapped water mist = ${waterTotal}`,
  };
}

function computeWindowLayout(
  data: ParticleSemanticInput,
  w: number,
  h: number,
  stepIndex: number
): ParticleLayoutResult {
  const tokens = data.tokens.length > 0 ? data.tokens.slice(0, 12) : ["a", "b", "c", "a", "b", "c", "b", "b"];
  const n = tokens.length;
  const compact = Boolean(data.compact);
  const sidePad = Math.max(28, w * 0.08);
  const usableW = Math.max(120, w - sidePad * 2);
  const stepX = n > 1 ? usableW / (n - 1) : usableW;
  const radius = clamp(compact ? 14 : 18, 12, Math.max(12, Math.min(20, stepX * 0.36)));

  let winL = 0;
  let winR = 0;
  if (data.activeIndices && data.activeIndices.length >= 2) {
    const sorted = [...data.activeIndices].map((x) => clamp(x, 0, n - 1)).sort((a, b) => a - b);
    winL = sorted[0] ?? 0;
    winR = sorted[sorted.length - 1] ?? 0;
  } else {
    // Deterministic sliding expansion & contraction replay.
    const pos = Math.abs(stepIndex) % Math.max(1, n);
    winR = pos;
    const targetSpan = Math.min(3, (Math.abs(stepIndex) % 4) + 1);
    winL = Math.max(0, pos - targetSpan);
    if (winL > winR) winL = winR;
  }

  // Real duplicate detection strictly inside [winL..winR].
  const freq = new Map<string, number[]>();
  for (let i = winL; i <= winR; i += 1) {
    const key = normalizeKey(tokens[i] ?? "");
    const list = freq.get(key) ?? [];
    list.push(i);
    freq.set(key, list);
  }

  const dupIndices = new Set<number>();
  const bonds: ParticleBond[] = [];
  for (const [k, indices] of freq.entries()) {
    if (indices.length > 1) {
      for (const idx of indices) dupIndices.add(idx);
      for (let m = 0; m < indices.length - 1; m += 1) {
        const a = indices[m]!;
        const b = indices[m + 1]!;
        bonds.push({
          id: `dup:${a}:${b}`,
          fromId: `tok:${a}`,
          toId: `tok:${b}`,
          kind: "prune_wave",
          label: `dup "${k}"`,
          active: true,
          strength: 1,
        });
      }
    }
  }

  const targets: ParticleTarget[] = [];
  for (let i = 0; i < n; i += 1) {
    const key = normalizeKey(tokens[i] ?? "");
    const px = n === 1 ? w * 0.5 : sidePad + i * stepX;
    const inside = i >= winL && i <= winR;
    const isDup = dupIndices.has(i);
    const ejected = i < winL;
    const py = inside ? h * 0.45 : ejected ? h * 0.62 : h * 0.54;

    targets.push({
      id: `tok:${i}`,
      idx: i,
      label: key.slice(0, 5),
      val: key,
      x: px,
      y: py,
      radius: isDup ? radius + 2 : radius,
      role: i === winL ? "left_caliper" : i === winR ? "right_caliper" : "token",
      state: isDup ? "duplicate" : inside ? "active" : ejected ? "discarded" : "idle",
      duplicate: isDup,
    });
  }

  const minX = (targets[winL]?.x ?? sidePad) - radius - 14;
  const maxX = (targets[winR]?.x ?? sidePad) + radius + 14;
  const memH = compact ? 74 : 96;
  const overlays: ParticleOverlayRegion[] = [
    {
      kind: "window_membrane",
      x: Math.max(8, minX),
      y: h * 0.45 - memH / 2,
      w: Math.max(54, Math.min(w - 16, maxX - minX)),
      h: memH,
      label: dupIndices.size > 0 ? `[${winL}..${winR}] ⚠ DUP` : `[L=${winL}..R=${winR}] len=${winR - winL + 1}`,
      value: winR - winL + 1,
      tone: dupIndices.size > 0 ? "compare" : "primary",
    },
  ];

  return {
    mode: "window",
    targets,
    bonds,
    overlays,
    bucketCount: 0,
    metrics: {
      activeCount: winR - winL + 1,
      bondCount: bonds.length,
      duplicateCount: dupIndices.size,
    },
    summary:
      dupIndices.size > 0
        ? `Window [${winL}..${winR}] duplicate collision — shrink L`
        : `Window [${winL}..${winR}] valid (${winR - winL + 1} unique)`,
  };
}

function computeSortingLayout(
  data: ParticleSemanticInput,
  w: number,
  h: number,
  stepIndex: number
): ParticleLayoutResult {
  const tokens = data.tokens.length > 0 ? data.tokens.slice(0, 10) : ["9", "3", "7", "1", "5", "8", "2"];
  const n = tokens.length;
  const compact = Boolean(data.compact);
  const topPad = compact ? 44 : 54;
  const bottomPad = compact ? 44 : 54;
  const baseY = h - bottomPad;
  const maxLift = Math.max(52, baseY - topPad - 18);
  const sidePad = Math.max(30, w * 0.09);
  const usableW = Math.max(120, w - sidePad * 2);
  const slotW = n > 1 ? usableW / (n - 1) : usableW;
  const radius = clamp(compact ? 13 : 17, 11, Math.max(12, Math.min(20, slotW * 0.36)));

  // Keep persistent identity via original token index while deterministically simulating bubble-sort comparisons.
  const entries = tokens.map((tok, origIdx) => ({
    origIdx,
    label: normalizeKey(tok),
    num: fallbackNumeric(tok, origIdx),
  }));
  const minNum = Math.min(...entries.map((e) => e.num));
  const maxNum = Math.max(...entries.map((e) => e.num));
  const span = Math.max(1, maxNum - minNum);

  const totalCmpSteps = Math.max(1, (n * (n - 1)) / 2);
  const stepsToRun = Math.abs(stepIndex) % (totalCmpSteps + 1);
  let cmpA = 0;
  let cmpB = Math.min(1, n - 1);
  let didSwap = false;
  let sortedFrom = n;

  let ran = 0;
  outer: for (let pass = 0; pass < n - 1; pass += 1) {
    for (let j = 0; j < n - 1 - pass; j += 1) {
      if (ran >= stepsToRun) {
        cmpA = j;
        cmpB = j + 1;
        sortedFrom = n - pass;
        break outer;
      }
      const left = entries[j]!;
      const right = entries[j + 1]!;
      cmpA = j;
      cmpB = j + 1;
      if (left.num > right.num) {
        entries[j] = right;
        entries[j + 1] = left;
        didSwap = ran === stepsToRun - 1;
      } else {
        didSwap = false;
      }
      ran += 1;
      sortedFrom = n - pass;
    }
    if (ran >= stepsToRun) {
      sortedFrom = n - 1 - pass;
    }
  }
  if (stepsToRun >= totalCmpSteps) {
    sortedFrom = 0;
  }

  const targets: ParticleTarget[] = [];
  const bonds: ParticleBond[] = [];
  const overlays: ParticleOverlayRegion[] = [];

  for (let slot = 0; slot < n; slot += 1) {
    const entry = entries[slot]!;
    const hNorm = clamp((entry.num - minNum) / span, 0.14, 1);
    const px = n === 1 ? w * 0.5 : sidePad + slot * slotW;
    const py = baseY - hNorm * maxLift;
    const isSorted = slot >= sortedFrom;
    const isCmp = sortedFrom > 0 && (slot === cmpA || slot === cmpB);

    targets.push({
      id: `tok:${entry.origIdx}`,
      idx: slot,
      label: entry.label.slice(0, 5),
      val: `${entry.label} (orig#${entry.origIdx})`,
      x: px,
      y: py,
      radius: isCmp ? radius + 2 : radius,
      role: isSorted ? "sorted" : isCmp ? "active" : "token",
      state: isSorted ? "sorted" : isCmp ? "active" : "idle",
      heightNorm: hNorm,
    });
  }

  if (sortedFrom < n) {
    const firstSortedX = sidePad + sortedFrom * slotW - radius - 8;
    const lastSortedX = sidePad + (n - 1) * slotW + radius + 8;
    overlays.push({
      kind: "sorted_rail",
      x: Math.max(8, firstSortedX),
      y: baseY + 6,
      w: Math.max(30, lastSortedX - firstSortedX),
      h: 8,
      label: sortedFrom === 0 ? "✓ SORTED INVARIANT" : `✓ sorted[${sortedFrom}..${n - 1}]`,
      tone: "success",
    });
  }

  if (n > 1 && sortedFrom > 0 && cmpA !== cmpB) {
    const eA = entries[cmpA]!;
    const eB = entries[cmpB]!;
    const xA = sidePad + cmpA * slotW;
    const xB = sidePad + cmpB * slotW;
    overlays.push({
      kind: "comparator_gate",
      x: Math.min(xA, xB) - radius - 8,
      y: topPad - 6,
      w: Math.abs(xB - xA) + radius * 2 + 16,
      h: baseY - topPad + 10,
      label: didSwap ? "SWAP ARC" : `CMP ${eA.label} ? ${eB.label}`,
      tone: didSwap ? "compare" : "primary",
    });

    bonds.push({
      id: `cmp:${eA.origIdx}:${eB.origIdx}`,
      fromId: `tok:${eA.origIdx}`,
      toId: `tok:${eB.origIdx}`,
      kind: didSwap ? "swap_arc" : "hash_probe",
      label: didSwap ? "swap" : "cmp",
      active: true,
      strength: didSwap ? 1 : 0.75,
      direction: "forward",
    });
  }

  return {
    mode: "sorting",
    targets,
    bonds,
    overlays,
    bucketCount: 0,
    metrics: {
      activeCount: sortedFrom === 0 ? n : 2,
      bondCount: bonds.length,
    },
    summary:
      sortedFrom === 0
        ? `Sorted invariant verified across all ${n} weighted orbs`
        : didSwap
          ? `Swapped slots [${cmpA}] ↔ [${cmpB}] along parabolic arc`
          : `Comparator gate probing slots [${cmpA}] vs [${cmpB}]`,
  };
}

function computeGraphBfsLayout(
  data: ParticleSemanticInput,
  w: number,
  h: number,
  stepIndex: number
): ParticleLayoutResult {
  const tokens = data.tokens.length > 0 ? data.tokens.slice(0, 10) : ["A", "B", "C", "D", "E", "F", "G"];
  const n = tokens.length;
  const compact = Boolean(data.compact);
  const topPad = compact ? 42 : 52;
  const bottomPad = compact ? 42 : 50;
  const usableH = Math.max(96, h - topPad - bottomPad);
  const radius = compact ? 14 : 18;

  // Build deterministic BFS tree + sparse cross-edge topology.
  const depthMap: number[] = new Array(n).fill(0);
  const edges: Array<{ from: number; to: number; isTree: boolean }> = [];
  const levels = new Map<number, number[]>();
  levels.set(0, [0]);

  for (let i = 1; i < n; i += 1) {
    const parent = Math.floor((i - 1) / 2);
    const d = (depthMap[parent] ?? 0) + 1;
    depthMap[i] = d;
    edges.push({ from: parent, to: i, isTree: true });
    const row = levels.get(d) ?? [];
    row.push(i);
    levels.set(d, row);
  }
  // Add up to 2 deterministic sibling/cross edges when graph has enough vertices.
  if (n >= 5) edges.push({ from: 1, to: 4, isTree: false });
  if (n >= 7) edges.push({ from: 2, to: 5, isTree: false });

  const maxDepth = Math.max(0, ...depthMap);
  const sidePad = Math.max(36, w * 0.11);
  const usableW = Math.max(120, w - sidePad * 2);

  // BFS wavefront advances left-to-right by depth; extra step triggers DFS amber rewind sparks!
  const cycleLen = maxDepth + 3;
  const phase = Math.abs(stepIndex) % cycleLen;
  const isRewind = phase > maxDepth + 1;
  const waveDepth = Math.min(maxDepth, phase);

  const targets: ParticleTarget[] = [];
  for (let i = 0; i < n; i += 1) {
    const raw = normalizeKey(tokens[i] ?? "");
    const d = depthMap[i] ?? 0;
    const row = levels.get(d) ?? [i];
    const rowIdx = row.indexOf(i);
    const px = maxDepth === 0 ? w * 0.5 : sidePad + (d / maxDepth) * usableW;
    const py =
      row.length === 1
        ? topPad + usableH / 2
        : topPad + 14 + (rowIdx / (row.length - 1)) * Math.max(10, usableH - 28);

    const state: ParticleState =
      isRewind && d >= Math.max(1, maxDepth - 1)
        ? "duplicate"
        : d < waveDepth
          ? "visited"
          : d === waveDepth
            ? "active"
            : d === waveDepth + 1
              ? "queued"
              : "idle";

    targets.push({
      id: `tok:${i}`,
      idx: i,
      label: raw.slice(0, 5),
      val: `${raw} (d=${d})`,
      x: px,
      y: py,
      radius: d === waveDepth ? radius + 2 : radius,
      role: "vertex",
      state,
      depth: d,
    });
  }

  const bonds: ParticleBond[] = edges.map((e, ei) => {
    const fd = depthMap[e.from] ?? 0;
    const td = depthMap[e.to] ?? 0;
    const activePulse = isRewind ? td >= Math.max(1, maxDepth - 1) : fd === Math.max(0, waveDepth - 1) || fd === waveDepth;
    return {
      id: `edge:${e.from}:${e.to}:${ei}`,
      fromId: isRewind ? `tok:${e.to}` : `tok:${e.from}`,
      toId: isRewind ? `tok:${e.from}` : `tok:${e.to}`,
      kind: isRewind ? "dfs_rewind" : "edge_pulse",
      active: activePulse,
      strength: activePulse ? 1 : e.isTree ? 0.45 : 0.25,
      direction: isRewind ? "backward" : "forward",
    };
  });

  return {
    mode: "graph_bfs",
    targets,
    bonds,
    overlays: [],
    bucketCount: 0,
    metrics: {
      activeCount: targets.filter((t) => t.state === "active").length,
      bondCount: bonds.length,
    },
    summary: isRewind
      ? "DFS backtrack rewind firing amber parent sparks"
      : `BFS wavefront active at depth d=${waveDepth}/${maxDepth}`,
  };
}

function computeDpLatticeLayout(
  data: ParticleSemanticInput,
  w: number,
  h: number,
  stepIndex: number
): ParticleLayoutResult {
  const tokens = data.tokens.length > 0 ? data.tokens.slice(0, 10) : ["2", "7", "9", "3", "1"];
  const n = tokens.length;
  const compact = Boolean(data.compact);
  const cols = n > 6 ? Math.ceil(n / 2) : n;
  const rows = n > 6 ? 2 : 1;
  const sidePad = Math.max(36, w * 0.11);
  const topPad = compact ? 44 : 58;
  const bottomPad = compact ? 44 : 56;
  const usableW = Math.max(120, w - sidePad * 2);
  const usableH = Math.max(84, h - topPad - bottomPad);
  const radius = compact ? 15 : 19;

  // Deterministic House-Robber style cumulative DP recurrence for honest cell values.
  const rawVals = tokens.map((tok, i) => fallbackNumeric(tok, i));
  const dpVals: number[] = new Array(n).fill(0);
  const bestParent: Array<number | null> = new Array(n).fill(null);
  for (let i = 0; i < n; i += 1) {
    const v = rawVals[i] ?? 0;
    if (i === 0) {
      dpVals[0] = v;
      bestParent[0] = null;
    } else if (i === 1) {
      if (v >= (dpVals[0] ?? 0)) {
        dpVals[1] = v;
        bestParent[1] = null;
      } else {
        dpVals[1] = dpVals[0] ?? 0;
        bestParent[1] = 0;
      }
    } else {
      const skip = dpVals[i - 1] ?? 0;
      const take = (dpVals[i - 2] ?? 0) + v;
      if (take >= skip) {
        dpVals[i] = take;
        bestParent[i] = i - 2;
      } else {
        dpVals[i] = skip;
        bestParent[i] = i - 1;
      }
    }
  }

  const activeIdx = Math.abs(stepIndex) % n;
  const targets: ParticleTarget[] = [];
  const bonds: ParticleBond[] = [];

  for (let i = 0; i < n; i += 1) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const px = cols === 1 ? w * 0.5 : sidePad + (c / (cols - 1)) * usableW;
    const py =
      rows === 1
        ? h * 0.49 + (i % 2 === 0 ? -12 : 12)
        : topPad + 16 + (r / Math.max(1, rows - 1)) * Math.max(10, usableH - 32);

    const state: ParticleState =
      i === activeIdx
        ? "active"
        : i < activeIdx
          ? "optimal"
          : "idle";

    targets.push({
      id: `tok:${i}`,
      idx: i,
      label: String(dpVals[i] ?? 0).slice(0, 5),
      val: `dp[${i}]=${dpVals[i] ?? 0} (in=${normalizeKey(tokens[i] ?? "")})`,
      x: px,
      y: py,
      radius: i === activeIdx ? radius + 3 : radius,
      role: "dp_cell",
      state,
      depth: r,
    });

    if (i >= 1) {
      const isOpt1 = bestParent[i] === i - 1;
      bonds.push({
        id: `dp:${i - 1}:${i}`,
        fromId: `tok:${i - 1}`,
        toId: `tok:${i}`,
        kind: isOpt1 ? "dp_optimal" : "dp_ancestor",
        active: i === activeIdx,
        strength: i === activeIdx ? (isOpt1 ? 1 : 0.65) : isOpt1 ? 0.55 : 0.2,
        direction: "forward",
      });
    }
    if (i >= 2) {
      const isOpt2 = bestParent[i] === i - 2;
      bonds.push({
        id: `dp:${i - 2}:${i}`,
        fromId: `tok:${i - 2}`,
        toId: `tok:${i}`,
        kind: isOpt2 ? "dp_optimal" : "dp_ancestor",
        active: i === activeIdx,
        strength: i === activeIdx ? (isOpt2 ? 1 : 0.65) : isOpt2 ? 0.55 : 0.2,
        direction: "forward",
      });
    }
    if (rows === 2 && i >= cols) {
      bonds.push({
        id: `dp_up:${i - cols}:${i}`,
        fromId: `tok:${i - cols}`,
        toId: `tok:${i}`,
        kind: "dp_ancestor",
        active: i === activeIdx,
        strength: i === activeIdx ? 0.85 : 0.22,
        direction: "forward",
      });
    }
  }

  return {
    mode: "dp_lattice",
    targets,
    bonds,
    overlays: [],
    bucketCount: 0,
    metrics: {
      activeCount: 1,
      bondCount: bonds.length,
    },
    summary: `dp[${activeIdx}] = ${dpVals[activeIdx] ?? 0} pulling ancestor filaments`,
  };
}

function computeBacktrackingLayout(
  data: ParticleSemanticInput,
  w: number,
  h: number,
  stepIndex: number
): ParticleLayoutResult {
  const tokens = data.tokens.length > 0 ? data.tokens.slice(0, 3) : ["1", "2", "3"];
  const n = Math.min(3, tokens.length);
  const compact = Boolean(data.compact);
  const topPad = compact ? 44 : 54;
  const bottomPad = compact ? 42 : 48;
  const usableH = Math.max(92, h - topPad - bottomPad);
  const sidePad = Math.max(30, w * 0.08);
  const usableW = Math.max(120, w - sidePad * 2);
  const radius = compact ? 13 : 16;

  interface BtNode {
    id: string;
    label: string;
    val: string;
    depth: number;
    pos: number;
    totalAtDepth: number;
    parentId: string | null;
    choice: "root" | "pick" | "skip";
    sum: number;
    pruned: boolean;
  }

  const numericTarget =
    typeof data.targetValue === "number" && Number.isFinite(data.targetValue)
      ? data.targetValue
      : (() => {
          const allSum = tokens.reduce((acc, t, i) => acc + Math.max(1, fallbackNumeric(t, i)), 0);
          return Math.max(2, Math.floor(allSum * 0.75));
        })();

  const nodes: BtNode[] = [
    {
      id: "bt:root",
      label: "∅",
      val: `path=[] sum=0`,
      depth: 0,
      pos: 0,
      totalAtDepth: 1,
      parentId: null,
      choice: "root",
      sum: 0,
      pruned: false,
    },
  ];

  // Expand up to depth 2 (7 nodes) or 3 (15 clamped cleanly to 11? Keeping depth 2..3 bounded <= 11 for crystal legibility).
  const maxExpand = n >= 3 && !compact ? 2 : Math.min(2, n);
  let frontier: Array<{ node: BtNode; path: string[] }> = [{ node: nodes[0]!, path: [] }];
  for (let d = 0; d < maxExpand; d += 1) {
    const tokLabel = normalizeKey(tokens[d] ?? String(d + 1));
    const tokNum = Math.max(1, fallbackNumeric(tokLabel, d));
    const nextFrontier: Array<{ node: BtNode; path: string[] }> = [];
    const total = Math.pow(2, d + 1);

    for (let fIdx = 0; fIdx < frontier.length; fIdx += 1) {
      const parent = frontier[fIdx]!;
      const pickSum = parent.node.sum + tokNum;
      const pickPath = [...parent.path, tokLabel];
      const pickNode: BtNode = {
        id: `bt:${parent.node.id}+${tokLabel}`,
        label: `+${tokLabel}`.slice(0, 5),
        val: `path=[${pickPath.join(",")}] sum=${pickSum}`,
        depth: d + 1,
        pos: fIdx * 2,
        totalAtDepth: total,
        parentId: parent.node.id,
        choice: "pick",
        sum: pickSum,
        pruned: pickSum > numericTarget,
      };
      const skipNode: BtNode = {
        id: `bt:${parent.node.id}-${tokLabel}`,
        label: `-${tokLabel}`.slice(0, 5),
        val: `path=[${parent.path.join(",")}] sum=${parent.node.sum}`,
        depth: d + 1,
        pos: fIdx * 2 + 1,
        totalAtDepth: total,
        parentId: parent.node.id,
        choice: "skip",
        sum: parent.node.sum,
        pruned: false,
      };
      nodes.push(pickNode, skipNode);
      nextFrontier.push({ node: pickNode, path: pickPath }, { node: skipNode, path: parent.path });
    }
    frontier = nextFrontier;
  }

  // Ensure at least one visible pruned node only if a real overshoot happened; never fabricate fake conflicts otherwise.
  const activeIdx = Math.abs(stepIndex) % nodes.length;
  const targets: ParticleTarget[] = [];
  const bonds: ParticleBond[] = [];
  const overlays: ParticleOverlayRegion[] = [];
  let prunedCount = 0;

  for (let i = 0; i < nodes.length; i += 1) {
    const nd = nodes[i]!;
    const px =
      nd.totalAtDepth === 1
        ? w * 0.5
        : sidePad + ((nd.pos + 0.5) / nd.totalAtDepth) * usableW;
    const py =
      maxExpand === 0
        ? topPad + usableH / 2
        : topPad + (nd.depth / maxExpand) * usableH;

    const isActive = i === activeIdx;
    if (nd.pruned) prunedCount += 1;

    if (nd.pruned) {
      overlays.push({
        kind: "prune_ring",
        x: px,
        y: py,
        w: radius * 2.4,
        h: radius * 2.4,
        label: `>${numericTarget}`,
        tone: "danger",
      });
    }

    targets.push({
      id: nd.id,
      idx: i,
      label: nd.label,
      val: nd.pruned ? `${nd.val} [PRUNED > ${numericTarget}]` : nd.val,
      x: px,
      y: py,
      radius: isActive ? radius + 2 : radius,
      role: nd.pruned
        ? "pruned"
        : nd.choice === "pick"
          ? "branch_pick"
          : nd.choice === "skip"
            ? "branch_skip"
            : "vertex",
      state: nd.pruned ? "pruned" : isActive ? "active" : i < activeIdx ? "visited" : "idle",
      depth: nd.depth,
    });

    if (nd.parentId) {
      bonds.push({
        id: `btb:${nd.parentId}:${nd.id}`,
        fromId: nd.parentId,
        toId: nd.id,
        kind: nd.pruned ? "prune_wave" : nd.choice === "pick" ? "branch_pick" : "branch_skip",
        label: nd.pruned ? "prune!" : nd.choice === "pick" ? "pick" : "skip",
        active: isActive || nd.pruned,
        strength: nd.pruned ? 1 : isActive ? 0.9 : 0.4,
        direction: "forward",
      });
    }
  }

  return {
    mode: "backtracking",
    targets,
    bonds,
    overlays,
    bucketCount: 0,
    metrics: {
      activeCount: 1,
      bondCount: bonds.length,
      prunedCount,
    },
    summary:
      prunedCount > 0
        ? `Pick/skip tendrils exploring (target=${numericTarget}) · ${prunedCount} pruned`
        : `Exploring branch [${activeIdx}/${nodes.length - 1}] (pick vs skip)`,
  };
}

/**
 * Pure, deterministic semantic particle target generator.
 * Guarantees identical coordinates, FNV-1a bucket assignments, and bond topology
 * across random step jumps and backward scrubs (zero randomness).
 */
export function computeParticleTargets(
  mode: SemanticParticleMode,
  data: ParticleSemanticInput,
  width: number,
  height: number,
  stepIndex: number
): ParticleLayoutResult {
  const safeW = Math.max(260, Number.isFinite(width) ? width : 480);
  const safeH = Math.max(180, Number.isFinite(height) ? height : 300);
  const safeStep = Number.isFinite(stepIndex) ? Math.max(0, Math.floor(stepIndex)) : 0;

  switch (mode) {
    case "hash":
      return computeHashLayout(data, safeW, safeH, safeStep);
    case "pointers":
      return computePointersLayout(data, safeW, safeH, safeStep);
    case "window":
      return computeWindowLayout(data, safeW, safeH, safeStep);
    case "sorting":
      return computeSortingLayout(data, safeW, safeH, safeStep);
    case "graph_bfs":
      return computeGraphBfsLayout(data, safeW, safeH, safeStep);
    case "dp_lattice":
      return computeDpLatticeLayout(data, safeW, safeH, safeStep);
    case "backtracking":
      return computeBacktrackingLayout(data, safeW, safeH, safeStep);
  }
}
