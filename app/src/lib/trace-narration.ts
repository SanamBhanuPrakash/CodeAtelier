import { detectIndexPointers, formatTaggedPyValue, getRefEntityId, unwrapTaggedPreview, type DetectedPointerBadge } from "./py-format";
import type { CompiledEventsArtifact, ComplexityProbeResult, TaggedPyValue, WorkbenchProblem } from "./schemas";
import type { MaterializedStep } from "./stepper-store";

export interface VisualSequenceModel {
  key: string;
  entityId: string;
  name: string;
  kind: "list" | "tuple" | "set" | "str";
  cells: Array<{ index: number; label: string }>;
  pointers: DetectedPointerBadge[];
}

export interface VisualDictModel {
  key: string;
  entityId: string;
  name: string;
  entries: Array<{ key: string; value: string }>;
}

export interface VisualScalarModel {
  name: string;
  display: string;
  numericVal: number | null;
}

export interface StepVisualSceneModel {
  stepIndex: number;
  totalSteps: number;
  cleanLine: number;
  codeLineText: string;
  codeLines: string[];
  event: string;
  caption: string;
  sequences: VisualSequenceModel[];
  dicts: VisualDictModel[];
  scalars: VisualScalarModel[];
  frames: Array<{ frameId: string; name: string; line: number; localCount: number }>;
  exprSummary: Array<{ source: string; value: string }>;
  stdoutDelta: string;
}

export interface TimelineSeries {
  name: string;
  points: Array<{ step: number; val: number }>;
  min: number;
  max: number;
}

export type BlueprintStationId = "code_laptop" | "alu_router" | "array_conveyor" | "dict_tower" | "error_gate";

export interface BlueprintEdgeFlow {
  id: string;
  from: BlueprintStationId;
  to: BlueprintStationId;
  opTag: string;
  packetTitle: string;
  packetDetail: string;
  kind: "read" | "write" | "compare" | "return" | "error" | "idle";
  active: boolean;
}

export interface BlueprintStationState {
  id: BlueprintStationId;
  label: string;
  sublabel: string;
  active: boolean;
  errored: boolean;
  metricBadge: string;
}

export interface BlueprintFlowModel {
  stations: BlueprintStationState[];
  activeEdge: BlueprintEdgeFlow;
  allConduits: BlueprintEdgeFlow[];
  packetLine: number;
  returnValueLabel: string | null;
}

export interface SequenceEventRow {
  stepIndex: number;
  cleanLine: number;
  event: string;
  fromLane: "code" | "alu" | "memory" | "output";
  toLane: "code" | "alu" | "memory" | "output";
  badge: string;
  detail: string;
  isError: boolean;
  isReturn: boolean;
  codeSnippet: string;
}

function summarizeDictDiff(prev: StepVisualSceneModel | null, cur: StepVisualSceneModel): string | null {
  for (const d of cur.dicts) {
    const old = prev?.dicts.find((pd) => pd.name === d.name);
    if (!old || d.entries.length > old.entries.length) {
      const latest = d.entries[d.entries.length - 1];
      return latest ? `${d.name}[${latest.key}] = ${latest.value}` : `${d.name} (${d.entries.length} keys)`;
    }
    for (let i = 0; i < d.entries.length; i += 1) {
      const curEnt = d.entries[i]!;
      const oldEnt = old.entries[i];
      if (!oldEnt || oldEnt.key !== curEnt.key || oldEnt.value !== curEnt.value) {
        return `${d.name}[${curEnt.key}] = ${curEnt.value}`;
      }
    }
  }
  return null;
}

function summarizeSeqDiff(prev: StepVisualSceneModel | null, cur: StepVisualSceneModel): string | null {
  for (const seq of cur.sequences) {
    const old = prev?.sequences.find((ps) => ps.name === seq.name);
    if (!old) continue;
    if (seq.cells.length > old.cells.length) {
      const last = seq.cells[seq.cells.length - 1];
      return `${seq.name}.append(${last?.label ?? "..."})`;
    }
    for (let i = 0; i < seq.cells.length; i += 1) {
      if (old.cells[i]?.label !== seq.cells[i]?.label) {
        return `${seq.name}[${i}] = ${seq.cells[i]?.label ?? "?"}`;
      }
    }
  }
  return null;
}

export function deriveBlueprintFlow(
  prevScene: StepVisualSceneModel | null,
  curScene: StepVisualSceneModel | null,
  artifact: CompiledEventsArtifact | null
): BlueprintFlowModel {
  const isError = Boolean(artifact?.autopsy) || curScene?.event === "exception";
  const line = artifact?.autopsy?.line ?? curScene?.cleanLine ?? 1;
  const trimmedCode = (curScene?.codeLineText ?? "").trim();
  const topFrame = curScene?.frames[curScene.frames.length - 1];
  const fnLabel = topFrame?.name === "<module>" ? "script.py" : `${topFrame?.name ?? "main"}()`;

  const dictMutation = curScene ? summarizeDictDiff(prevScene, curScene) : null;
  const seqMutation = curScene ? summarizeSeqDiff(prevScene, curScene) : null;
  const primaryExpr = curScene?.exprSummary[curScene.exprSummary.length - 1];
  const exprText = primaryExpr ? `${primaryExpr.source} = ${primaryExpr.value}` : trimmedCode || "ready";

  const isReturn =
    Boolean(curScene) &&
    (curScene!.event === "return" || trimmedCode.startsWith("return ")) &&
    !isError;

  let activeFrom: BlueprintStationId = "code_laptop";
  let activeTo: BlueprintStationId = "alu_router";
  let opTag = "EXEC";
  let packetTitle = `L${line} · ${fnLabel}`;
  let packetDetail = exprText.slice(0, 56);
  let kind: BlueprintEdgeFlow["kind"] = "idle";

  if (artifact?.autopsy && !curScene) {
    activeFrom = "code_laptop";
    activeTo = "error_gate";
    opTag = artifact.autopsy.exceptionType.toUpperCase().slice(0, 12);
    packetTitle = `FAULT · L${artifact.autopsy.line}`;
    packetDetail = artifact.autopsy.titlePlain.slice(0, 56);
    kind = "error";
  } else if (curScene && isError) {
    activeFrom = "alu_router";
    activeTo = "error_gate";
    opTag = artifact?.autopsy?.exceptionType.toUpperCase().slice(0, 12) ?? "EXCEPTION";
    packetTitle = `L${line} · BLOCKED`;
    packetDetail = artifact?.autopsy?.titlePlain.slice(0, 56) ?? "Execution halted on fault";
    kind = "error";
  } else if (curScene && isReturn) {
    activeFrom = "alu_router";
    activeTo = "code_laptop";
    opTag = "RETURN";
    packetTitle = `RET · ${fnLabel}`;
    packetDetail = exprText.slice(0, 56);
    kind = "return";
  } else if (curScene && dictMutation) {
    activeFrom = "alu_router";
    activeTo = "dict_tower";
    opTag = "HASH WRITE";
    packetTitle = `L${line} · ${fnLabel}`;
    packetDetail = dictMutation.slice(0, 56);
    kind = "write";
  } else if (curScene && seqMutation) {
    activeFrom = "alu_router";
    activeTo = "array_conveyor";
    opTag = "ARRAY WRITE";
    packetTitle = `L${line} · ${fnLabel}`;
    packetDetail = seqMutation.slice(0, 56);
    kind = "write";
  } else if (curScene && curScene.dicts.length > 0 && /\[|\.get\(|\bin\b/.test(trimmedCode) && curScene.dicts.some((d) => trimmedCode.includes(d.name))) {
    activeFrom = "alu_router";
    activeTo = "dict_tower";
    opTag = "HASH LOOKUP";
    packetTitle = `L${line} · ${fnLabel}`;
    packetDetail = exprText.slice(0, 56);
    kind = "read";
  } else if (curScene && curScene.sequences.length > 0 && (/\[|\bfor\b|\bwhile\b/.test(trimmedCode) || curScene.sequences.some((s) => trimmedCode.includes(s.name)))) {
    activeFrom = "alu_router";
    activeTo = "array_conveyor";
    opTag = trimmedCode.startsWith("for ") ? "STEP PTR" : "SCAN SLOT";
    packetTitle = `L${line} · ${fnLabel}`;
    packetDetail = exprText.slice(0, 56);
    kind = "compare";
  } else if (curScene) {
    activeFrom = "code_laptop";
    activeTo = "alu_router";
    opTag = trimmedCode.startsWith("if ") || trimmedCode.startsWith("elif ") ? "BRANCH" : "EVAL";
    packetTitle = `L${line} · ${fnLabel}`;
    packetDetail = exprText.slice(0, 56);
    kind = "compare";
  } else {
    opTag = "STANDBY";
    packetTitle = "READY TO TRACE";
    packetDetail = "Press Run & Animate to dispatch packets";
    kind = "idle";
  }

  const primarySeq = curScene?.sequences[0];
  const primaryDict = curScene?.dicts[0];
  const seqBadge = primarySeq
    ? `${primarySeq.name}[${primarySeq.cells.length}]`
    : "0 items";
  const dictBadge = primaryDict
    ? `${primaryDict.name}{${primaryDict.entries.length}}`
    : "0 keys";

  const isStationLit = (id: BlueprintStationId) =>
    (activeFrom as BlueprintStationId) === id || (activeTo as BlueprintStationId) === id;

  const stations: BlueprintStationState[] = [
    {
      id: "code_laptop",
      label: "Client / Code",
      sublabel: curScene ? `Line ${line} · ${fnLabel}` : "Python Source",
      active: isStationLit("code_laptop"),
      errored: Boolean(artifact?.autopsy && artifact.autopsy.ruleId.startsWith("syntax")),
      metricBadge: curScene ? `Stack ${curScene.frames.length}` : "Ready",
    },
    {
      id: "alu_router",
      label: "ALU / Branch",
      sublabel: primaryExpr ? `${primaryExpr.source} → ${primaryExpr.value}` : "Expression Unit",
      active: isStationLit("alu_router"),
      errored: isError && !artifact?.autopsy?.ruleId.startsWith("syntax"),
      metricBadge: curScene ? `${curScene.scalars.length} scalars` : "0 ops",
    },
    {
      id: "array_conveyor",
      label: "Sequence Rail",
      sublabel: primarySeq ? `${primarySeq.kind} · ${primarySeq.pointers.length} ptrs` : "List / String Heap",
      active: isStationLit("array_conveyor"),
      errored: isError && artifact?.autopsy?.ruleId.startsWith("index") === true,
      metricBadge: seqBadge,
    },
    {
      id: "dict_tower",
      label: "Dict Server",
      sublabel: primaryDict ? "O(1) Hash Buckets" : "Hash Map Heap",
      active: isStationLit("dict_tower"),
      errored: isError && artifact?.autopsy?.ruleId.startsWith("key") === true,
      metricBadge: dictBadge,
    },
    {
      id: "error_gate",
      label: isError ? "Fault Gate" : "Valid Arch",
      sublabel: isError ? (artifact?.autopsy?.exceptionType ?? "Blocked") : "Clean Bypass",
      active: isStationLit("error_gate") || isError,
      errored: isError,
      metricBadge: isError ? "HALT" : "PASS",
    },
  ];

  const baseConduits: BlueprintEdgeFlow[] = [
    {
      id: "code->alu",
      from: "code_laptop",
      to: "alu_router",
      opTag: activeFrom === "code_laptop" && activeTo === "alu_router" ? opTag : "DISPATCH",
      packetTitle,
      packetDetail,
      kind,
      active:
        (activeFrom === "code_laptop" && activeTo === "alu_router") ||
        (activeFrom === "alu_router" && activeTo === "code_laptop"),
    },
    {
      id: "alu->array",
      from: "alu_router",
      to: "array_conveyor",
      opTag: activeTo === "array_conveyor" ? opTag : "INDEX",
      packetTitle,
      packetDetail,
      kind,
      active: activeFrom === "alu_router" && activeTo === "array_conveyor",
    },
    {
      id: "alu->dict",
      from: "alu_router",
      to: "dict_tower",
      opTag: activeTo === "dict_tower" ? opTag : "HASH",
      packetTitle,
      packetDetail,
      kind,
      active: activeFrom === "alu_router" && activeTo === "dict_tower",
    },
    {
      id: "alu->gate",
      from: isError && !curScene ? "code_laptop" : "alu_router",
      to: "error_gate",
      opTag: isError ? opTag : "CHECK",
      packetTitle,
      packetDetail,
      kind: isError ? "error" : "idle",
      active: isError,
    },
  ];

  const activeEdge: BlueprintEdgeFlow = {
    id: `${activeFrom}->${activeTo}`,
    from: activeFrom,
    to: activeTo,
    opTag,
    packetTitle,
    packetDetail,
    kind,
    active: true,
  };

  return {
    stations,
    activeEdge,
    allConduits: baseConduits,
    packetLine: line,
    returnValueLabel: isReturn ? (primaryExpr?.value ?? trimmedCode.slice(7)) : null,
  };
}

export function deriveSequenceTimeline(artifact: CompiledEventsArtifact | null): SequenceEventRow[] {
  if (!artifact) return [];
  const codeLines = artifact.cleanCode.split(/\r?\n/);
  const rows: SequenceEventRow[] = [];

  for (let i = 0; i < artifact.steps.length; i += 1) {
    const st = artifact.steps[i]!;
    const snippet = (codeLines[st.cleanLine - 1] ?? "").trim();
    const hasOutput = st.stdoutDelta.length > 0;
    const hasHeap = st.heapDelta.length > 0;
    const isError = st.event === "exception";
    const isReturn = st.event === "return" || snippet.startsWith("return ");
    const exprList = st.exprs ?? [];
    const expr = exprList.length > 0 ? exprList[exprList.length - 1] : undefined;

    let fromLane: SequenceEventRow["fromLane"] = "code";
    let toLane: SequenceEventRow["toLane"] = "alu";
    let badge = `L${st.cleanLine}`;
    let detail = snippet || st.event;

    if (isError) {
      fromLane = "alu";
      toLane = "output";
      badge = artifact.autopsy?.exceptionType ?? "ERROR";
      detail = artifact.autopsy?.titlePlain ?? snippet;
    } else if (hasOutput) {
      fromLane = "alu";
      toLane = "output";
      badge = "STDOUT";
      detail = st.stdoutDelta.trim() || "(newline)";
    } else if (isReturn) {
      fromLane = "alu";
      toLane = "code";
      badge = "RETURN";
      detail = expr ? `${expr.source} = ${formatTaggedPyValue(expr.value)}` : snippet;
    } else if (hasHeap) {
      fromLane = "alu";
      toLane = "memory";
      badge = "HEAP WRITE";
      const hd = st.heapDelta[0]!;
      detail = hd.op === "set" ? `${hd.objId}: ${formatTaggedPyValue(hd.value)}` : `${hd.objId}: released`;
    } else if (/\[|\bseen\b|\bcounts\b|\bnums\b|\.get\b/.test(snippet)) {
      fromLane = "code";
      toLane = "memory";
      badge = "MEM READ";
      detail = expr ? `${expr.source} → ${formatTaggedPyValue(expr.value)}` : snippet;
    } else if (expr) {
      fromLane = "code";
      toLane = "alu";
      badge = "EVAL";
      detail = `${expr.source} = ${formatTaggedPyValue(expr.value)}`;
    }

    rows.push({
      stepIndex: i,
      cleanLine: st.cleanLine,
      event: st.event,
      fromLane,
      toLane,
      badge,
      detail,
      isError,
      isReturn,
      codeSnippet: snippet,
    });
  }

  return rows;
}

export function buildStepCaption(
  snap: MaterializedStep,
  codeLineText: string,
  voice: "story" | "plain"
): string {
  const clean = codeLineText.trim();
  const top = snap.frames[snap.frames.length - 1];
  const fnName = top?.name === "<module>" ? "program" : top?.name ?? "step";

  if (snap.event === "exception") {
    return voice === "story"
      ? `Line ${snap.cleanLine} hit an unexpected roadblock inside ${fnName}. Inspect Autopsy to trace the root cause.`
      : `Exception raised on line ${snap.cleanLine} in ${fnName}.`;
  }
  if (snap.event === "call" && snap.cleanLine <= 1) {
    return voice === "story"
      ? `Entering ${fnName} with fresh local workspace variables ready on the stack.`
      : `Call frame pushed for ${fnName} at line ${snap.cleanLine}.`;
  }
  if (clean.startsWith("return ")) {
    const exprOut = snap.exprs[snap.exprs.length - 1];
    const retText = exprOut ? formatTaggedPyValue(exprOut.value, snap.heap) : "";
    return voice === "story"
      ? `Handing back answer ${retText || clean.slice(7)} from ${fnName}.`
      : `Returning ${retText || clean.slice(7)} from line ${snap.cleanLine}.`;
  }
  if (clean.startsWith("for ") && top) {
    const firstInt = Array.from(top.locals.entries()).find(([, v]) => typeof v === "number");
    const bindHint = firstInt ? ` (pointer '${firstInt[0]}' = ${firstInt[1]})` : "";
    return voice === "story"
      ? `Advancing along the loop track at line ${snap.cleanLine}${bindHint}.`
      : `Loop step on line ${snap.cleanLine}${bindHint}.`;
  }
  if ((clean.startsWith("if ") || clean.startsWith("elif ")) && snap.exprs.length > 0) {
    const cond = snap.exprs[snap.exprs.length - 1]!;
    const condVal = formatTaggedPyValue(cond.value, snap.heap);
    return voice === "story"
      ? `Testing branch rule (${cond.source}) -> evaluates to ${condVal}.`
      : `Condition ${cond.source} evaluated to ${condVal} on line ${snap.cleanLine}.`;
  }
  if (snap.exprs.length > 0) {
    const primary = snap.exprs[snap.exprs.length - 1]!;
    return voice === "story"
      ? `Computing '${primary.source}' -> produces ${formatTaggedPyValue(primary.value, snap.heap)}.`
      : `Line ${snap.cleanLine}: ${primary.source} -> ${formatTaggedPyValue(primary.value, snap.heap)}.`;
  }
  return voice === "story"
    ? `Executing line ${snap.cleanLine}: ${clean || snap.event}`
    : `Line ${snap.cleanLine} (${snap.event}): ${clean}`;
}

export function extractStepSceneModel(
  artifact: CompiledEventsArtifact,
  snap: MaterializedStep,
  voice: "story" | "plain"
): StepVisualSceneModel {
  const codeLines = artifact.cleanCode.split(/\r?\n/);
  const codeLineText = codeLines[snap.cleanLine - 1] ?? "";
  const top = snap.frames[snap.frames.length - 1];

  const sequences: VisualSequenceModel[] = [];
  const dicts: VisualDictModel[] = [];
  const scalars: VisualScalarModel[] = [];
  const seenSeqIds = new Set<string>();
  const seenDictIds = new Set<string>();

  if (top) {
    for (const [varName, rawVal] of top.locals.entries()) {
      const refId = getRefEntityId(rawVal);
      const resolved: TaggedPyValue | undefined = unwrapTaggedPreview(rawVal, snap.heap);

      // Treat short strings (e.g. "abcabcbb", "anagram") as first-class 2D/3D sequence strips too!
      if (typeof resolved === "string" && resolved.length >= 1 && resolved.length <= 28) {
        sequences.push({
          key: `str:${top.frameId}:${varName}`,
          entityId: `str:${varName}`,
          name: varName,
          kind: "str",
          cells: Array.from(resolved).map((ch, idx) => ({ index: idx, label: `'${ch}'` })),
          pointers: detectIndexPointers(top.locals, resolved.length),
        });
        continue;
      }

      if (refId && resolved && typeof resolved === "object" && "__pyType" in resolved) {
        if (
          (resolved.__pyType === "list" || resolved.__pyType === "tuple" || resolved.__pyType === "set") &&
          !seenSeqIds.has(refId)
        ) {
          seenSeqIds.add(refId);
          const cells = resolved.items.slice(0, 24).map((it, idx) => ({
            index: idx,
            label: formatTaggedPyValue(it, snap.heap),
          }));
          sequences.push({
            key: `${top.frameId}:${varName}`,
            entityId: refId,
            name: varName,
            kind: resolved.__pyType,
            cells,
            pointers: resolved.__pyType === "set" ? [] : detectIndexPointers(top.locals, cells.length),
          });
          continue;
        }
        if (resolved.__pyType === "dict" && !seenDictIds.has(refId)) {
          seenDictIds.add(refId);
          dicts.push({
            key: `${top.frameId}:${varName}`,
            entityId: refId,
            name: varName,
            entries: resolved.entries.slice(0, 16).map(([k, v]) => ({
              key: formatTaggedPyValue(k, snap.heap),
              value: formatTaggedPyValue(v, snap.heap),
            })),
          });
          continue;
        }
      }

      scalars.push({
        name: varName,
        display: formatTaggedPyValue(resolved, snap.heap),
        numericVal: typeof rawVal === "number" && Number.isFinite(rawVal) ? rawVal : null,
      });
    }
  }

  const stepRaw = artifact.steps[snap.step];
  return {
    stepIndex: snap.step,
    totalSteps: artifact.steps.length,
    cleanLine: snap.cleanLine,
    codeLineText,
    codeLines,
    event: snap.event,
    caption: buildStepCaption(snap, codeLineText, voice),
    sequences,
    dicts,
    scalars,
    frames: snap.frames.map((f) => ({
      frameId: f.frameId,
      name: f.name,
      line: f.line,
      localCount: f.locals.size,
    })),
    exprSummary: snap.exprs.map((e) => ({
      source: e.source,
      value: formatTaggedPyValue(e.value, snap.heap),
    })),
    stdoutDelta: stepRaw?.stdoutDelta ?? "",
  };
}

export function extractNumericTimeline(artifact: CompiledEventsArtifact): TimelineSeries[] {
  const map = new Map<string, Array<{ step: number; val: number }>>();
  for (let s = 0; s < artifact.steps.length; s += 1) {
    const st = artifact.steps[s]!;
    for (const fd of st.frameDelta) {
      if (!fd.localsSet) continue;
      for (const [k, v] of fd.localsSet) {
        if (typeof v === "number" && Number.isFinite(v)) {
          let arr = map.get(k);
          if (!arr) {
            arr = [];
            map.set(k, arr);
          }
          arr.push({ step: s, val: v });
        }
      }
    }
  }
  const out: TimelineSeries[] = [];
  for (const [name, points] of map.entries()) {
    if (points.length < 2) continue;
    let min = Infinity;
    let max = -Infinity;
    for (const p of points) {
      if (p.val < min) min = p.val;
      if (p.val > max) max = p.val;
    }
    out.push({ name, points, min, max });
    if (out.length >= 4) break;
  }
  return out;
}

export interface MemoryFlowBinding {
  varName: string;
  displayVal: string;
  targetHeapId: string | null;
  scalarId: string | null;
  changed: boolean;
  isAlias: boolean;
  isRetVal: boolean;
}

export interface MemoryFlowFrame {
  frameId: string;
  name: string;
  line: number;
  isActiveTop: boolean;
  bindings: MemoryFlowBinding[];
}

export interface MemoryFlowHeapNode {
  objId: string;
  entityId: string;
  pyType: "list" | "tuple" | "set" | "dict" | "str" | "obj";
  ownerNames: string[];
  refCount: number;
  isMutated: boolean;
  isAliased: boolean;
  isRead: boolean;
  cells?: Array<{ index: number; label: string }>;
  pointers?: DetectedPointerBadge[];
  entries?: Array<{ key: string; value: string }>;
  preview: string;
}

export interface MemoryFlowWire {
  id: string;
  fromFrameId: string;
  fromVar: string;
  toObjId: string;
  kind: "active_write" | "active_read" | "alias" | "normal";
  label: string;
}

export interface MemoryFlowModel {
  stackFrames: MemoryFlowFrame[];
  heapObjects: MemoryFlowHeapNode[];
  wires: MemoryFlowWire[];
  releasedObjects: Array<{ objId: string; reason: "frame_pop" | "rebound_gc" }>;
  tracedBytes: number;
  peakBytes: number;
  caption: string;
  faultBanner: string | null;
}

export function deriveMemoryFlowModel(
  prevSnap: MaterializedStep | null,
  curSnap: MaterializedStep | null,
  artifact: CompiledEventsArtifact | null,
  voice: "story" | "plain"
): MemoryFlowModel {
  if (!curSnap || !artifact) {
    return {
      stackFrames: [],
      heapObjects: [],
      wires: [],
      releasedObjects: [],
      tracedBytes: 0,
      peakBytes: 0,
      caption:
        artifact?.autopsy
          ? `${artifact.autopsy.exceptionType} stopped execution on line ${artifact.autopsy.line} before memory allocation finished.`
          : voice === "story"
            ? "Run your code to watch Stack Frames push, Python bind names to `id()` objects, and Heap pointers light up."
            : "Execute a trace to inspect Stack Frames, Heap references, refcounts, and object mutations step by step.",
      faultBanner: artifact?.autopsy ? artifact.autopsy.titlePlain : null,
    };
  }

  const codeLines = artifact.cleanCode.split(/\r?\n/);
  const codeLine = codeLines[curSnap.cleanLine - 1] ?? "";
  const stepRaw = artifact.steps[curSnap.step];
  const mutatedHeapIds = new Set<string>();
  const releasedObjects: Array<{ objId: string; reason: "frame_pop" | "rebound_gc" }> = [];

  for (const hd of stepRaw?.heapDelta ?? []) {
    if (hd.op === "set") mutatedHeapIds.add(hd.objId);
    else if (hd.op === "del") {
      releasedObjects.push({ objId: hd.objId, reason: hd.reason ?? "rebound_gc" });
    }
  }

  const refCountMap = new Map<string, number>();
  for (const [hid, cnt] of curSnap.memStats?.refCounts ?? []) {
    refCountMap.set(hid, cnt);
  }
  const scalarIdMap = new Map<string, string>();
  for (const [vName, hexId] of curSnap.memStats?.scalarIds ?? []) {
    scalarIdMap.set(vName, hexId);
  }

  // Fallback count if step came from keyframe or older trace without memStats
  const ownersByHeapId = new Map<string, string[]>();
  for (const fr of curSnap.frames) {
    for (const [varName, rawVal] of fr.locals.entries()) {
      const refId = getRefEntityId(rawVal);
      if (refId) {
        const list = ownersByHeapId.get(refId) ?? [];
        list.push(varName);
        ownersByHeapId.set(refId, list);
      }
    }
  }

  // Track short string objects as inspectable immutable sequence nodes too
  const stackFrames: MemoryFlowFrame[] = curSnap.frames.map((fr, idx) => {
    const isActiveTop = idx === curSnap.frames.length - 1;
    const prevFrame = prevSnap?.frames.find((pf) => pf.frameId === fr.frameId);
    const bindings: MemoryFlowBinding[] = Array.from(fr.locals.entries()).map(([varName, rawVal]) => {
      const refId = getRefEntityId(rawVal);
      const prevVal = prevFrame?.locals.get(varName);
      const changed =
        prevVal === undefined ||
        formatTaggedPyValue(prevVal, prevSnap?.heap) !== formatTaggedPyValue(rawVal, curSnap.heap);
      const rc = refId ? refCountMap.get(refId) ?? (ownersByHeapId.get(refId)?.length ?? 1) : 0;
      const isStrNode = typeof rawVal === "string" && rawVal.length >= 1 && rawVal.length <= 28;
      const targetHeapId = refId ?? (isStrNode ? `str:${fr.frameId}:${varName}` : null);
      return {
        varName,
        displayVal: formatTaggedPyValue(unwrapTaggedPreview(rawVal, curSnap.heap), curSnap.heap),
        targetHeapId,
        scalarId: !refId ? scalarIdMap.get(varName) ?? null : null,
        changed,
        isAlias: rc > 1,
        isRetVal: false,
      };
    });

    if (isActiveTop && curSnap.event === "return") {
      const retExpr = curSnap.exprs.find((e) => e.source === "return") ?? curSnap.exprs[curSnap.exprs.length - 1];
      if (retExpr) {
        const retRef = getRefEntityId(retExpr.value);
        bindings.push({
          varName: "return",
          displayVal: formatTaggedPyValue(retExpr.value, curSnap.heap),
          targetHeapId: retRef,
          scalarId: null,
          changed: true,
          isAlias: false,
          isRetVal: true,
        });
      }
    }

    return {
      frameId: fr.frameId,
      name: fr.name === "<module>" ? "module (global)" : `${fr.name}()`,
      line: fr.line,
      isActiveTop,
      bindings,
    };
  });

  const topFrame = curSnap.frames[curSnap.frames.length - 1];
  const heapObjects: MemoryFlowHeapNode[] = [];
  const seenStrKeys = new Set<string>();

  for (const [objId, objVal] of curSnap.heap.entries()) {
    const owners = ownersByHeapId.get(objId) ?? ["temp"];
    const rc = refCountMap.get(objId) ?? owners.length;
    const isMutated = mutatedHeapIds.has(objId);
    const isRead = owners.some((n) => codeLine.includes(n));
    const resolved = unwrapTaggedPreview(objVal, curSnap.heap);

    if (typeof resolved === "object" && resolved !== null && "__pyType" in resolved) {
      if (resolved.__pyType === "list" || resolved.__pyType === "tuple" || resolved.__pyType === "set") {
        const cells = resolved.items.slice(0, 20).map((it, idx) => ({
          index: idx,
          label: formatTaggedPyValue(it, curSnap.heap),
        }));
        heapObjects.push({
          objId,
          entityId: objId,
          pyType: resolved.__pyType,
          ownerNames: owners,
          refCount: rc,
          isMutated,
          isAliased: rc > 1,
          isRead,
          cells,
          pointers: topFrame && resolved.__pyType !== "set" ? detectIndexPointers(topFrame.locals, cells.length) : [],
          preview: formatTaggedPyValue(resolved, curSnap.heap),
        });
        continue;
      }
      if (resolved.__pyType === "dict") {
        heapObjects.push({
          objId,
          entityId: objId,
          pyType: "dict",
          ownerNames: owners,
          refCount: rc,
          isMutated,
          isAliased: rc > 1,
          isRead,
          entries: resolved.entries.slice(0, 14).map(([k, v]) => ({
            key: formatTaggedPyValue(k, curSnap.heap),
            value: formatTaggedPyValue(v, curSnap.heap),
          })),
          preview: formatTaggedPyValue(resolved, curSnap.heap),
        });
        continue;
      }
    }

    heapObjects.push({
      objId,
      entityId: objId,
      pyType: "obj",
      ownerNames: owners,
      refCount: rc,
      isMutated,
      isAliased: rc > 1,
      isRead,
      preview: formatTaggedPyValue(resolved, curSnap.heap),
    });
  }

  // Include active short strings as immutable Heap String Tapes so users see string indexing & two-pointers
  if (topFrame) {
    for (const [varName, rawVal] of topFrame.locals.entries()) {
      if (typeof rawVal === "string" && rawVal.length >= 1 && rawVal.length <= 28) {
        const sid = `str:${topFrame.frameId}:${varName}`;
        if (seenStrKeys.has(sid)) continue;
        seenStrKeys.add(sid);
        heapObjects.push({
          objId: sid,
          entityId: `str:${varName}`,
          pyType: "str",
          ownerNames: [varName],
          refCount: 1,
          isMutated: false,
          isAliased: false,
          isRead: codeLine.includes(varName),
          cells: Array.from(rawVal).map((ch, idx) => ({ index: idx, label: `'${ch}'` })),
          pointers: detectIndexPointers(topFrame.locals, rawVal.length),
          preview: `'${rawVal}'`,
        });
      }
    }
  }

  const wires: MemoryFlowWire[] = [];
  for (const fr of stackFrames) {
    for (const b of fr.bindings) {
      if (!b.targetHeapId) continue;
      const targetNode = heapObjects.find((h) => h.objId === b.targetHeapId);
      if (!targetNode) continue;
      const kind: MemoryFlowWire["kind"] = targetNode.isMutated
        ? "active_write"
        : b.isAlias
          ? "alias"
          : targetNode.isRead && fr.isActiveTop
            ? "active_read"
            : "normal";
      wires.push({
        id: `${fr.frameId}:${b.varName}->${b.targetHeapId}`,
        fromFrameId: fr.frameId,
        fromVar: b.varName,
        toObjId: b.targetHeapId,
        kind,
        label: b.isAlias ? `ALIAS (×${targetNode.refCount})` : b.isRetVal ? "RETURN REF" : targetNode.isMutated ? "MUTATE" : "REF",
      });
    }
  }

  return {
    stackFrames,
    heapObjects,
    wires,
    releasedObjects,
    tracedBytes: curSnap.memStats?.tracedBytes ?? 0,
    peakBytes: curSnap.memStats?.peakBytes ?? 0,
    caption: buildStepCaption(curSnap, codeLine, voice),
    faultBanner: artifact.autopsy ? artifact.autopsy.titlePlain : curSnap.event === "exception" ? "Exception raised" : null,
  };
}

export interface BackgroundStageInfo {
  id: "lex_ast" | "bytecode_vm" | "stack_frame" | "heap_ref" | "eval_gc";
  stepNumber: string;
  title: string;
  status: "idle" | "done" | "active" | "failed";
  metric: string;
  detailPlain: string;
  detailStory: string;
}

export interface BackgroundPipelineModel {
  stages: BackgroundStageInfo[];
  tokensPreview: Array<{ text: string; kind: "kw" | "ident" | "op" | "num" | "str" }>;
  activeLine: number;
  activeCode: string;
  summaryText: string;
}

const PY_KEYWORDS = new Set([
  "def", "return", "for", "in", "while", "if", "elif", "else", "and", "or", "not",
  "True", "False", "None", "import", "from", "class", "pass", "break", "continue",
]);

export function deriveBackgroundPipelineModel(
  curSnap: MaterializedStep | null,
  artifact: CompiledEventsArtifact | null,
  voice: "story" | "plain"
): BackgroundPipelineModel {
  const meta = artifact?.pipelineMeta;
  const codeLines = artifact?.cleanCode.split(/\r?\n/) ?? [];
  const activeLine = artifact?.autopsy?.line ?? curSnap?.cleanLine ?? 1;
  const activeCode = (codeLines[activeLine - 1] ?? "").trim();

  const tokensPreview: BackgroundPipelineModel["tokensPreview"] = [];
  if (activeCode) {
    const rawToks = activeCode.match(/('[^']*'|"[^"]*"|\d+(?:\.\d+)?|[A-Za-z_]\w*|==|!=|<=|>=|->|[+\-*/%:=<>()[\]{}.,])/g) ?? [];
    for (const tok of rawToks.slice(0, 14)) {
      const kind: BackgroundPipelineModel["tokensPreview"][number]["kind"] =
        PY_KEYWORDS.has(tok)
          ? "kw"
          : /^['"]/.test(tok)
            ? "str"
            : /^\d/.test(tok)
              ? "num"
              : /^[A-Za-z_]/.test(tok)
                ? "ident"
                : "op";
      tokensPreview.push({ text: tok, kind });
    }
  }

  const isSyntaxErr = Boolean(artifact?.autopsy && artifact.autopsy.ruleId.startsWith("syntax"));
  const isRuntimeErr = Boolean(artifact?.autopsy && !isSyntaxErr) || curSnap?.event === "exception";
  const stepRaw = curSnap && artifact ? artifact.steps[curSnap.step] : undefined;
  const hasHeapDelta = (stepRaw?.heapDelta.length ?? 0) > 0;
  const hasFramePush = (stepRaw?.frameDelta.some((f) => f.op === "push") ?? false);
  const hasExpr = (curSnap?.exprs.length ?? 0) > 0;

  const stages: BackgroundStageInfo[] = [
    {
      id: "lex_ast",
      stepNumber: "01",
      title: "Lex & AST Parse",
      status: isSyntaxErr ? "failed" : artifact ? "done" : "idle",
      metric: isSyntaxErr ? "Syntax halt" : meta ? `${meta.astNodeCount} nodes · ${meta.parseMs}ms` : "Waiting",
      detailPlain: isSyntaxErr
        ? `Stopped before execution: invalid token grammar on Line ${activeLine}. Zero bytecode emitted.`
        : meta
          ? `Converted source text into a ${meta.astNodeCount}-node Abstract Syntax Tree before running line 1.`
          : "Splits source characters into keywords, identifiers, operators, and indentation AST blocks.",
      detailStory: isSyntaxErr
        ? `The Python blueprint checker stopped on Line ${activeLine} because two words didn't fit grammar rules—nothing ran yet.`
        : "Before any line runs, Python checks grammar cleanly and builds a tree map of loops, functions, and expressions.",
    },
    {
      id: "bytecode_vm",
      stepNumber: "02",
      title: "Bytecode Compiler",
      status: isSyntaxErr ? "idle" : artifact ? (curSnap?.step === 0 ? "active" : "done") : "idle",
      metric: meta && meta.bytecodeLen > 0 ? `${meta.bytecodeLen} B · ${meta.coNames.length} names` : "0 bytes",
      detailPlain: meta
        ? `Compiled into ${meta.bytecodeLen} bytes of CPython bytecode instructions referencing constants (${meta.coConstsCount}) and names.`
        : "Compiles the AST into compact stack-machine instructions (LOAD_FAST, BINARY_OP, STORE_SUBSCR).",
      detailStory: "Translates your readable Python into tiny numbered machine steps for Python's virtual engine.",
    },
    {
      id: "stack_frame",
      stepNumber: "03",
      title: "Call Stack & Scope",
      status: isSyntaxErr ? "idle" : curSnap ? (hasFramePush || curSnap.event === "call" ? "active" : "done") : "idle",
      metric: curSnap ? `${curSnap.frames.length} active frame(s)` : "0 frames",
      detailPlain: curSnap
        ? `Top frame \`${curSnap.frames[curSnap.frames.length - 1]?.name ?? "main"}\` tracks local variable name tags pointing to objects.`
        : "Each function call allocates an isolated Stack Frame storing parameter names and local variable slots.",
      detailStory: "Hands each function its own scratchpad tray on the Call Stack—never mixing two calls' local variables.",
    },
    {
      id: "heap_ref",
      stepNumber: "04",
      title: "Heap Alloc & id() Refs",
      status: isSyntaxErr
        ? "idle"
        : isRuntimeErr && !hasExpr
          ? "failed"
          : curSnap
            ? hasHeapDelta || curSnap.heap.size > 0
              ? "active"
              : "done"
            : "idle",
      metric: curSnap ? `${curSnap.heap.size} heap obj · ${((curSnap.memStats?.tracedBytes ?? 0) / 1024).toFixed(1)} KB` : "0 KB",
      detailPlain: curSnap
        ? `Lists & dicts live on the shared Heap; variables store memory references (re-assigning shares the object unless copied).`
        : "Python stores every value as a typed object (`PyObject`) with an `id()` and reference count on the Heap.",
      detailStory: "Sticky notes on your Stack point with strings (`id()`) to heavy shared boxes in Heap storage.",
    },
    {
      id: "eval_gc",
      stepNumber: "05",
      title: "ALU Eval / Return & GC",
      status: isRuntimeErr ? "failed" : curSnap ? (hasExpr || curSnap.event === "return" ? "active" : "done") : "idle",
      metric: curSnap ? `${curSnap.exprs.length} sub-exprs` : "Ready",
      detailPlain: isRuntimeErr
        ? `Runtime fault on Line ${activeLine}: ${artifact?.autopsy?.titlePlain ?? "exception raised"}.`
        : curSnap && curSnap.exprs.length > 0
          ? `Evaluated \`${curSnap.exprs[curSnap.exprs.length - 1]!.source}\` -> ${formatTaggedPyValue(curSnap.exprs[curSnap.exprs.length - 1]!.value, curSnap.heap)}.`
          : "Evaluates sub-expressions inner-to-outer, writes stdout, and reclaims objects once refcount hits 0.",
      detailStory: isRuntimeErr
        ? `Python paused during live execution on Line ${activeLine}—inspect Autopsy to see why and apply a working fix.`
        : "Solves the innermost brackets first, hands back return answers, and recycles unused objects automatically.",
    },
  ];

  const activeStage = stages.find((s) => s.status === "failed") ?? stages.find((s) => s.status === "active") ?? stages[0]!;
  return {
    stages,
    tokensPreview,
    activeLine,
    activeCode,
    summaryText: voice === "story" ? activeStage.detailStory : activeStage.detailPlain,
  };
}

export interface ComplexityCurveRow {
  n: number;
  o1: number;
  oLogN: number;
  oN: number;
  oNLogN: number;
  oN2: number;
}

export function deriveComplexityScalingRows(
  maxN: number,
  probe?: ComplexityProbeResult | null
): {
  rows: ComplexityCurveRow[];
  proportionalNote: string;
} {
  const checkpoints = [4, 8, 16, 32, 64, 128].filter((v) => v <= maxN);
  if (!checkpoints.includes(maxN)) checkpoints.push(maxN);

  const rows: ComplexityCurveRow[] = checkpoints.map((n) => ({
    n,
    o1: 1,
    oLogN: Math.max(1, Math.round(Math.log2(n))),
    oN: n,
    oNLogN: Math.round(n * Math.max(1, Math.log2(n))),
    oN2: n * n,
  }));

  const proportionalNote = probe && probe.points.length >= 2
    ? `${probe.detectedTimeClass} time · ${probe.detectedSpaceClass} memory — ${probe.note}`
    : `At N=${maxN}: linear O(N) does ${maxN} units of work & proportional memory, while O(N²) jumps to ${(maxN * maxN).toLocaleString()} units.`;

  return { rows, proportionalNote };
}

export type _UnusedCompatWorkbench = WorkbenchProblem;
