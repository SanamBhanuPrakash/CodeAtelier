import type { TaggedPyValue } from "./schemas";

export function unwrapTaggedPreview(
  val: TaggedPyValue | undefined,
  heap?: ReadonlyMap<string, TaggedPyValue>,
  depth = 0
): TaggedPyValue | undefined {
  if (val === undefined || depth > 3) return val;
  if (typeof val === "object" && val !== null && "__pyType" in val && val.__pyType === "ref" && heap) {
    return heap.get(val.id) ?? val;
  }
  return val;
}

export function formatTaggedPyValue(
  val: TaggedPyValue | undefined,
  heap?: ReadonlyMap<string, TaggedPyValue>,
  depth = 0
): string {
  if (val === undefined) return "undefined";
  if (val === null) return "None";
  if (typeof val === "boolean") return val ? "True" : "False";
  if (typeof val === "number") return String(val);
  if (typeof val === "string") return JSON.stringify(val);

  if (typeof val === "object" && "__pyType" in val) {
    switch (val.__pyType) {
      case "nan":
        return "float('nan')";
      case "inf":
        return "float('inf')";
      case "neg_inf":
        return "float('-inf')";
      case "neg_zero":
        return "-0.0";
      case "bigint":
        return val.value;
      case "bytes":
        return `b'${val.preview}' (${val.totalLen}B)`;
      case "ref": {
        if (depth < 2 && heap?.has(val.id)) {
          return formatTaggedPyValue(heap.get(val.id), heap, depth + 1);
        }
        return `<ref ${val.id}>`;
      }
      case "list": {
        if (depth >= 2) return `[... (${val.items.length})]`;
        const inner = val.items.slice(0, 14).map((x) => formatTaggedPyValue(x, heap, depth + 1)).join(", ");
        const extra = val.truncatedLen && val.truncatedLen > val.items.length ? `, ... (+${val.truncatedLen - val.items.length})` : val.items.length > 14 ? ", ..." : "";
        return `[${inner}${extra}]`;
      }
      case "tuple": {
        if (depth >= 2) return `(... (${val.items.length}))`;
        const inner = val.items.slice(0, 14).map((x) => formatTaggedPyValue(x, heap, depth + 1)).join(", ");
        const suffix = val.items.length === 1 ? "," : "";
        return `(${inner}${suffix})`;
      }
      case "set": {
        if (val.items.length === 0) return "set()";
        if (depth >= 2) return `{... (${val.items.length})}`;
        const inner = val.items.slice(0, 14).map((x) => formatTaggedPyValue(x, heap, depth + 1)).join(", ");
        return `{${inner}}`;
      }
      case "dict": {
        if (depth >= 2) return `{... (${val.entries.length})}`;
        const inner = val.entries
          .slice(0, 10)
          .map(([k, v]) => `${formatTaggedPyValue(k, heap, depth + 1)}: ${formatTaggedPyValue(v, heap, depth + 1)}`)
          .join(", ");
        const extra = val.truncatedLen && val.truncatedLen > val.entries.length ? `, ... (+${val.truncatedLen - val.entries.length})` : val.entries.length > 10 ? ", ..." : "";
        return `{${inner}${extra}}`;
      }
    }
  }
  return String(val);
}

export function getRefEntityId(val: TaggedPyValue | undefined): string | null {
  if (typeof val === "object" && val !== null && "__pyType" in val && val.__pyType === "ref") {
    return val.id;
  }
  return null;
}

export function isSequenceOrDict(val: TaggedPyValue | undefined): boolean {
  if (typeof val !== "object" || val === null || !("__pyType" in val)) return false;
  return val.__pyType === "list" || val.__pyType === "tuple" || val.__pyType === "set" || val.__pyType === "dict";
}

export type PointerRole = "primary" | "secondary" | "mid" | "row" | "col" | "pivot" | "slow" | "fast";

export interface DetectedPointerBadge {
  varName: string;
  index: number;
  slot: "A" | "B";
  role?: PointerRole | undefined;
}

const PTR_A_NAMES = new Set(["i", "left", "l", "low", "lo", "slow", "start", "head", "idx", "prev", "row"]);
const PTR_B_NAMES = new Set([
  "j",
  "right",
  "r",
  "high",
  "hi",
  "fast",
  "end",
  "k",
  "cur",
  "curr",
  "mid",
  "nxt",
  "top",
  "col",
  "c",
  "mask",
  "pivot",
]);

const SPECIALIZED_PTR_ROLES: Readonly<Record<string, PointerRole>> = {
  mid: "mid",
  row: "row",
  col: "col",
  c: "col",
  pivot: "pivot",
  slow: "slow",
  fast: "fast",
};

export function getPointerRole(varName: string): PointerRole | undefined {
  const specialized = SPECIALIZED_PTR_ROLES[varName];
  if (specialized) return specialized;
  if (PTR_A_NAMES.has(varName)) return "primary";
  if (PTR_B_NAMES.has(varName)) return "secondary";
  return undefined;
}

export function detectIndexPointers(
  locals: ReadonlyMap<string, TaggedPyValue>,
  seqLength: number
): DetectedPointerBadge[] {
  if (seqLength <= 0) return [];
  const badges: DetectedPointerBadge[] = [];
  for (const [name, rawVal] of locals.entries()) {
    if (typeof rawVal !== "number" || !Number.isInteger(rawVal)) continue;
    if (rawVal < 0 || rawVal >= seqLength) continue;
    const specializedRole = SPECIALIZED_PTR_ROLES[name];
    if (PTR_A_NAMES.has(name)) {
      badges.push(
        specializedRole
          ? { varName: name, index: rawVal, slot: "A", role: specializedRole }
          : { varName: name, index: rawVal, slot: "A" }
      );
    } else if (PTR_B_NAMES.has(name)) {
      badges.push(
        specializedRole
          ? { varName: name, index: rawVal, slot: "B", role: specializedRole }
          : { varName: name, index: rawVal, slot: "B" }
      );
    }
  }
  return badges;
}
