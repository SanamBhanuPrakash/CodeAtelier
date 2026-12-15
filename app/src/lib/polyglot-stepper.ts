import * as acorn from "acorn";
import type { z } from "zod";
import {
  CompiledEventsArtifactSchema,
  TraceKeyframeSchema,
  type AutopsyInfo,
  type CompiledEventsArtifact,
  type ComplexityProbeResult,
  type PipelineMeta,
  type TaggedPyValue,
  type TraceStep,
} from "./schemas";
import type { SupportedLanguage } from "./language-config";

type TraceKeyframe = z.infer<typeof TraceKeyframeSchema>;

function normalizeVarKind(kind: string): "var" | "let" | "const" {
  return kind === "const" ? "const" : kind === "var" ? "var" : "let";
}

const MAX_STEPS = 5000;
const MAX_CALL_DEPTH = 60;
const MAX_STDOUT = 32768;
const MAX_WALL_MS = 1200;
const MAX_ARRAY_LEN = 50_000;

const FORBIDDEN_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
  "__defineGetter__",
  "__defineSetter__",
  "__lookupGetter__",
  "__lookupSetter__",
]);

class SecurityViolationError extends Error {
  constructor(key: string) {
    super(`Blocked forbidden property access: ${key}`);
    this.name = "SecurityError";
  }
}

class StepBudgetError extends Error {
  readonly reason: "step_cap" | "time_cap";
  constructor(reason: "step_cap" | "time_cap", message: string) {
    super(message);
    this.name = reason === "step_cap" ? "StepLimitExceeded" : "TimeoutError";
    this.reason = reason;
  }
}

class RecursionBudgetError extends Error {
  constructor() {
    super(`Maximum call stack depth (${MAX_CALL_DEPTH}) exceeded`);
    this.name = "RecursionError";
  }
}

class ReturnSignal {
  constructor(public readonly value: unknown) {}
}

class BreakSignal {}
class ContinueSignal {}

class DsaMap {
  readonly defaultVal: unknown;
  readonly map = new Map<unknown, unknown>();
  constructor(defaultVal: unknown = undefined) {
    this.defaultVal = defaultVal;
  }
  get size(): number {
    return this.map.size;
  }
  has(k: unknown): boolean {
    return this.map.has(k);
  }
  count(k: unknown): number {
    return this.map.has(k) ? 1 : 0;
  }
  containsKey(k: unknown): boolean {
    return this.map.has(k);
  }
  get(k: unknown): unknown {
    return this.map.has(k) ? this.map.get(k) : this.defaultVal;
  }
  getOrDefault(k: unknown, fallback: unknown): unknown {
    return this.map.has(k) ? this.map.get(k) : fallback;
  }
  set(k: unknown, v: unknown): this {
    this.map.set(k, v);
    return this;
  }
  put(k: unknown, v: unknown): unknown {
    const prev = this.map.get(k);
    this.map.set(k, v);
    return prev;
  }
  delete(k: unknown): boolean {
    return this.map.delete(k);
  }
  erase(k: unknown): boolean {
    return this.map.delete(k);
  }
  clear(): void {
    this.map.clear();
  }
  keys(): unknown[] {
    return Array.from(this.map.keys());
  }
  keySet(): unknown[] {
    return Array.from(this.map.keys());
  }
  values(): unknown[] {
    return Array.from(this.map.values());
  }
  entries(): [unknown, unknown][] {
    return Array.from(this.map.entries());
  }
}

class DsaSet {
  readonly set = new Set<unknown>();
  get size(): number {
    return this.set.size;
  }
  has(v: unknown): boolean {
    return this.set.has(v);
  }
  contains(v: unknown): boolean {
    return this.set.has(v);
  }
  count(v: unknown): number {
    return this.set.has(v) ? 1 : 0;
  }
  add(v: unknown): this {
    this.set.add(v);
    return this;
  }
  insert(v: unknown): this {
    this.set.add(v);
    return this;
  }
  delete(v: unknown): boolean {
    return this.set.delete(v);
  }
  erase(v: unknown): boolean {
    return this.set.delete(v);
  }
  remove(v: unknown): boolean {
    return this.set.delete(v);
  }
  clear(): void {
    this.set.clear();
  }
  values(): unknown[] {
    return Array.from(this.set.values());
  }
}

interface IterMarker {
  __iterTarget: unknown[];
  kind: "begin" | "end";
}

function assertSafeKey(key: string): void {
  if (FORBIDDEN_KEYS.has(key)) {
    throw new SecurityViolationError(key);
  }
}

function splitTopLevelCommas(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quote) {
      if (ch === "\\") {
        i++;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
    } else if (ch === "(" || ch === "[" || ch === "{" || ch === "<") {
      depth++;
    } else if (ch === ")" || ch === "]" || ch === "}" || ch === ">") {
      depth = Math.max(0, depth - 1);
    } else if (ch === "," && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out;
}

function stripParamsTypes(paramList: string): string {
  const parts = splitTopLevelCommas(paramList);
  return parts
    .map((raw) => {
      const p = raw.trim();
      if (!p) return "";
      if (p.includes(":")) {
        // JS/TS or Go style
        const colonIdx = p.indexOf(":");
        return p.slice(0, colonIdx).replace(/^(\.\.\.)/, "$1").trim();
      }
      // C++/Java typed param: vector<int>& nums, const string& s, int[] nums, int target
      const cleaned = p
        .replace(/\bconst\b/g, "")
        .replace(/<[^>]*>/g, "")
        .replace(/\[\s*\]/g, "")
        .replace(/[&*]/g, " ")
        .trim();
      const tokens = cleaned.split(/\s+/).filter(Boolean);
      return tokens[tokens.length - 1] ?? p;
    })
    .filter(Boolean)
    .join(", ");
}

function stripGoParams(paramList: string): string {
  const parts = splitTopLevelCommas(paramList);
  const out: string[] = [];
  for (const raw of parts) {
    const p = raw.trim();
    if (!p) continue;
    // Go supports "a, b int" or "nums []int"
    const m = /^([a-zA-Z_]\w*)\b/.exec(p);
    if (m?.[1]) out.push(m[1]);
  }
  return out.join(", ");
}

function maskTsNonNullAndGenerics(line: string): string {
  // Remove explicit type assertions like "seen.get(ch)!" without clobbering "!=" / "!==" / "!flag"
  let out = line.replace(/([a-zA-Z0-9_)\]])!(?!=)/g, "$1");
  // Remove new Map<K, V>() or new Set<T>() generic arguments safely
  out = out.replace(/\bnew\s+(Map|Set|Array)\s*<[^>]+>/g, "new $1");
  // Strip `as Type` assertions outside quotes naively on common DSA types
  out = out.replace(/\s+as\s+[A-Z_a-z]\w*(?:<[^>]+>)?(?:\[\])*/g, "");
  return out;
}

function findMatchingDelimiter(text: string, openIdx: number, openCh: string, closeCh: string): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i]!;
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
    } else if (ch === openCh) {
      depth++;
    } else if (ch === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function stripTsFunctionSignature(line: string): string {
  const m = /^(\s*(?:export\s+)?(?:async\s+)?function\s+[A-Za-z_]\w*)(?:<[^>]+>)?\s*\(/.exec(line);
  if (!m) return line;
  const openParenIdx = line.indexOf("(", m[1]!.length);
  const closeParenIdx = findMatchingDelimiter(line, openParenIdx, "(", ")");
  if (closeParenIdx === -1) return line;
  const cleanParams = stripParamsTypes(line.slice(openParenIdx + 1, closeParenIdx));
  const afterParen = line.slice(closeParenIdx + 1);
  // Find `{` at top-level depth (skipping `: ReturnType` which may contain `{ ... }` if object type, or stop at last `{` opening body)
  let tail = afterParen;
  const colonMatch = /^\s*:\s*/.exec(afterParen);
  if (colonMatch) {
    let i = colonMatch[0].length;
    let angle = 0;
    let paren = 0;
    let brace = 0;
    let bracket = 0;
    let quote: string | null = null;
    while (i < afterParen.length) {
      const ch = afterParen[i]!;
      if (quote) {
        if (ch === "\\") i++;
        else if (ch === quote) quote = null;
        i++;
        continue;
      }
      if (ch === "'" || ch === '"' || ch === "`") quote = ch;
      else if (ch === "<") angle++;
      else if (ch === ">" && angle > 0) angle--;
      else if (ch === "(") paren++;
      else if (ch === ")") paren = Math.max(0, paren - 1);
      else if (ch === "[") bracket++;
      else if (ch === "]") bracket = Math.max(0, bracket - 1);
      else if (ch === "{") {
        if (paren === 0 && angle === 0 && bracket === 0 && brace === 0) {
          // Determine if `{` is the function body or an inline object return type `{ ... } {`
          const matchingClose = findMatchingDelimiter(afterParen, i, "{", "}");
          const afterBrace = matchingClose >= 0 ? afterParen.slice(matchingClose + 1).trim() : "";
          if (matchingClose !== -1 && (afterBrace.startsWith("{") || afterBrace.startsWith("|") || afterBrace.startsWith("&"))) {
            brace++;
          } else {
            break;
          }
        } else {
          brace++;
        }
      } else if (ch === "}") {
        brace = Math.max(0, brace - 1);
      }
      i++;
    }
    tail = (afterParen[i] === "{" ? " " : "") + afterParen.slice(i);
  }
  return `${m[1]}(${cleanParams})${tail}`;
}

function stripTsVarAnnotations(line: string): string {
  const declStart = /^(\s*(?:export\s+)?(?:const|let|var)\s+)/.exec(line);
  if (!declStart) return line;
  let i = declStart[0].length;
  let out = line.slice(0, i);
  let depthParen = 0;
  let depthBrace = 0;
  let depthBracket = 0;
  let expectType = true;
  let quote: string | null = null;

  while (i < line.length) {
    const ch = line[i]!;
    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < line.length) {
        out += line[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    const atTop = depthParen === 0 && depthBrace === 0 && depthBracket === 0;
    if (atTop && expectType && ch === ":") {
      // Skip TS type annotation tracking nested (), {}, [], <> until top-level `=` (not `=>`), `,`, `;`
      let j = i + 1;
      let tParen = 0;
      let tBrace = 0;
      let tBracket = 0;
      let tAngle = 0;
      let tQuote: string | null = null;
      while (j < line.length) {
        const tc = line[j]!;
        if (tQuote) {
          if (tc === "\\") j += 2;
          else {
            if (tc === tQuote) tQuote = null;
            j++;
          }
          continue;
        }
        if (tc === "'" || tc === '"' || tc === "`") {
          tQuote = tc;
        } else if (tc === "(") tParen++;
        else if (tc === ")") tParen = Math.max(0, tParen - 1);
        else if (tc === "{") tBrace++;
        else if (tc === "}") tBrace = Math.max(0, tBrace - 1);
        else if (tc === "[") tBracket++;
        else if (tc === "]") tBracket = Math.max(0, tBracket - 1);
        else if (tc === "<") tAngle++;
        else if (tc === ">" && line[j - 1] !== "=") tAngle = Math.max(0, tAngle - 1);
        else if (tParen === 0 && tBrace === 0 && tBracket === 0 && tAngle === 0) {
          if ((tc === "=" && line[j + 1] !== ">") || tc === "," || tc === ";") {
            break;
          }
        }
        j++;
      }
      // Trim trailing whitespace before `:` and re-insert single space before `=` if needed
      out = out.replace(/\s+$/, "");
      if (line[j] === "=") out += " ";
      expectType = false;
      i = j;
      continue;
    }

    if (ch === "(") depthParen++;
    else if (ch === ")") depthParen = Math.max(0, depthParen - 1);
    else if (ch === "{") depthBrace++;
    else if (ch === "}") depthBrace = Math.max(0, depthBrace - 1);
    else if (ch === "[") depthBracket++;
    else if (ch === "]") depthBracket = Math.max(0, depthBracket - 1);
    else if (atTop && ch === "=" && line[i + 1] !== ">") expectType = false;
    else if (atTop && ch === ",") expectType = true;

    out += ch;
    i++;
  }
  return out;
}

function stripTsArrowAnnotations(line: string): string {
  let out = "";
  let i = 0;
  let quote: string | null = null;
  while (i < line.length) {
    const ch = line[i]!;
    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < line.length) {
        out += line[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === "(") {
      const closeIdx = findMatchingDelimiter(line, i, "(", ")");
      if (closeIdx !== -1) {
        const rest = line.slice(closeIdx + 1);
        // Check for `) =>` or `): ReturnType =>` without crossing `;` or lines
        const retMatch = /^(?:\s*:\s*([^={;]+?))?\s*=>/.exec(rest);
        // Ensure we don't accidentally match ternary inside later argument before a later arrow
        const hasTypeAnnotation = retMatch && (!retMatch[1] || !/[;{}]/.test(retMatch[1]));
        const inner = line.slice(i + 1, closeIdx);
        // Check there is no inner arrow inside `(` (so outer call `prefixes.map(...)` isn't treated as arrow params!)
        if (hasTypeAnnotation && !inner.includes("=>")) {
          out += `(${stripParamsTypes(inner)}) =>`;
          i = closeIdx + 1 + retMatch[0].length;
          continue;
        }
      }
    }
    out += ch;
    i++;
  }
  return out;
}

function preprocessTypeScript(source: string): string {
  const lines = source.split("\n");
  let inBlockComment = false;
  let skippingBlockType = 0;

  return lines
    .map((raw) => {
      let line = raw;
      const trimmed = line.trim();

      if (inBlockComment) {
        if (trimmed.includes("*/")) inBlockComment = false;
        return line;
      }
      if (trimmed.startsWith("/*") && !trimmed.includes("*/")) {
        inBlockComment = true;
        return line;
      }

      if (skippingBlockType > 0) {
        for (const ch of trimmed) {
          if (ch === "{") skippingBlockType++;
          if (ch === "}") skippingBlockType = Math.max(0, skippingBlockType - 1);
        }
        return `// ${trimmed}`;
      }

      if (/^(?:export\s+)?(?:interface|type)\s+[A-Za-z_]\w*/.test(trimmed)) {
        if (trimmed.includes("{") && !trimmed.includes("}")) {
          skippingBlockType = 1;
        }
        return `// ${trimmed}`;
      }

      line = stripTsFunctionSignature(line);
      line = stripTsVarAnnotations(line);
      line = stripTsArrowAnnotations(line);
      line = maskTsNonNullAndGenerics(line);
      return line;
    })
    .join("\n");
}

function convertCppBraceLiterals(expr: string): string {
  // Replace C++ list/return initializer literals like `return {seen[need], i};` or `= {1, 2};` or `= {};`
  let out = expr.replace(
    /\breturn\s+\{([^{}]*)\}/g,
    (_, inner: string) => `return [${inner}]`
  );
  out = out.replace(
    /=\s*\{([^{};]*)\}/g,
    (_, inner: string) => `= [${inner}]`
  );
  return out;
}

function wrapGoCondParens(cond: string): string {
  const c = cond.trim();
  if (!c.startsWith("(") || !c.endsWith(")")) return `(${c})`;
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < c.length; i++) {
    const ch = c[i]!;
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0 && i < c.length - 1) return `(${c})`;
    }
  }
  return c;
}

function preprocessCpp(source: string): string {
  const lines = source.split("\n");
  let classBraceDepth = 0;

  return lines
    .map((raw) => {
      let line = raw;
      const trimmed = line.trim();

      if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("/*")) {
        return line;
      }
      if (
        trimmed.startsWith("#include") ||
        trimmed.startsWith("using namespace") ||
        trimmed === "public:" ||
        trimmed === "private:" ||
        trimmed === "protected:"
      ) {
        return `// ${trimmed}`;
      }

      // Unwrap class Solution { ... };
      if (classBraceDepth === 0 && /^class\s+Solution\b/.test(trimmed)) {
        classBraceDepth = trimmed.includes("{") ? 1 : -1;
        return `// ${trimmed}`;
      }
      if (classBraceDepth === -1) {
        const stripped = trimmed.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/.*$/g, "");
        const opens = (stripped.match(/\{/g) || []).length;
        const closes = (stripped.match(/\}/g) || []).length;
        if (opens > 0) {
          classBraceDepth = opens - closes;
          if (trimmed === "{") return "// {";
        } else {
          return line;
        }
      } else if (classBraceDepth > 0) {
        const stripped = trimmed.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/.*$/g, "");
        const opens = (stripped.match(/\{/g) || []).length;
        const closes = (stripped.match(/\}/g) || []).length;
        classBraceDepth += opens - closes;
        if (classBraceDepth <= 0) {
          classBraceDepth = 0;
          if (/^};?$/.test(trimmed)) {
            return "// }";
          }
        }
      }

      line = line.replace(/\bNULL\b|\bnullptr\b/g, "null");

      // Function declarations MUST require `{` so `vector<int> dp(n, 0);` is never mistaken for a function definition
      line = line.replace(
        /^(\s*)(?:inline\s+|static\s+|virtual\s+|public\s+|private\s+)?(?:(?:unsigned\s+|signed\s+|long\s+)*(?:vector\s*<(?:[^<>]|<[^<>]*>)+>|unordered_map\s*<(?:[^<>]|<[^<>]*>)+>|map\s*<(?:[^<>]|<[^<>]*>)+>|set\s*<(?:[^<>]|<[^<>]*>)+>|pair\s*<[^>]+>|int|long|double|float|bool|string|void|auto|char))\s*[&*]?\s+([A-Za-z_]\w*)\s*\(([^)]*)\)(\s*\{)/,
        (_, indent: string, fnName: string, params: string, tail: string) =>
          `${indent}function ${fnName}(${stripParamsTypes(params)})${tail}`
      );
      line = line.replace(/\bqueue\s*<[^>]+>\s+([A-Za-z_]\w*)\b/g, "let $1 = []");
      line = line.replace(/\.pop\(\)\s*;/g, ".shift();");

      // C++ lambdas: [](const auto& a, auto b) { ... } -> (a, b) => { ... }
      line = line.replace(
        /\[[^\]]*\]\s*\(([^)]*)\)\s*(?:->\s*[^{]+)?\{/g,
        (_, params: string) => `(${stripParamsTypes(params)}) => {`
      );

      // Inline C++ vector initializer expressions like `vector<int>{}` or `vector<int>{1, 2}`
      line = line.replace(
        /\bvector\s*<(?:[^<>]|<[^>]*>)+>\s*\{([^{}]*)\}/g,
        (_, inner: string) => `[${inner}]`
      );
      line = line.replace(/\.push_back\(\s*\{([^{}]*)\}\s*\)/g, ".push_back([$1])");

      // Nested vector<vector<int>> dp(rows, vector<int>(cols, val));
      line = line.replace(
        /\bvector\s*<\s*vector\s*<[^>]+>\s*>\s+([A-Za-z_]\w*)\s*\(([^,]+),\s*vector\s*<[^>]+>\s*\(([^,]+),\s*([^)]+)\)\s*\)/g,
        "let $1 = Array.from({ length: $2 }, () => new Array($3).fill($4))"
      );
      line = line.replace(
        /\bvector\s*<\s*vector\s*<[^>]+>\s*>\s+([A-Za-z_]\w*)\s*=\s*\{([^{}]*)\}/g,
        "let $1 = [$2]"
      );
      line = line.replace(
        /\bvector\s*<\s*vector\s*<[^>]+>\s*>\s+([A-Za-z_]\w*)\s*=/g,
        "let $1 ="
      );
      line = line.replace(
        /\bvector\s*<\s*vector\s*<[^>]+>\s*>\s+([A-Za-z_]\w*)(?!\s*=)/g,
        "let $1 = []"
      );
      line = line.replace(
        /\bstack\s*<[^>]+>\s+([A-Za-z_]\w*)\b/g,
        "let $1 = []"
      );
      line = line.replace(/\.top\(\)/g, ".back()");
      line = line.replace(/\bINT_MAX\b/g, "2147483647");
      line = line.replace(/\bINT_MIN\b/g, "-2147483648");

      // C++ STL containers
      // vector<T> name(n, val); -> let name = new Array(n).fill(val);
      line = line.replace(
        /\bvector\s*<[^>]+>\s+([A-Za-z_]\w*)\s*\(((?:[^(),]|\([^)]*\))+),\s*((?:[^()]|\([^)]*\))+)\)(?=\s*[;=]|$)/g,
        "let $1 = new Array($2).fill($3)"
      );
      line = line.replace(
        /\bvector\s*<[^>]+>\s+([A-Za-z_]\w*)\s*\(((?:[^()]|\([^)]*\))+)\)(?=\s*[;=]|$)/g,
        "let $1 = new Array($2).fill(0)"
      );
      line = line.replace(
        /\bvector\s*<[^>]+>\s+([A-Za-z_]\w*)\s*=\s*\{([^{}]*)\}/g,
        "let $1 = [$2]"
      );
      line = line.replace(
        /\bvector\s*<[^>]+>\s+([A-Za-z_]\w*)\s*=/g,
        "let $1 ="
      );
      line = line.replace(
        /\bvector\s*<[^>]+>\s+([A-Za-z_]\w*)(?!\s*=)/g,
        "let $1 = []"
      );
      line = line.replace(
        /\b(?:unordered_map|map)\s*<(?:[^<>]|<[^>]*>)+,\s*((?:[^<>]|<[^>]*>)+)>\s+([A-Za-z_]\w*)/g,
        (_, valType: string, name: string) => {
          const defVal = /vector|</i.test(valType)
            ? "undefined"
            : /string/i.test(valType)
              ? '""'
              : /bool/i.test(valType)
                ? "false"
                : "0";
          return `let ${name} = __dsaMap(${defVal})`;
        }
      );
      line = line.replace(
        /\b(?:unordered_set|set)\s*<(?:[^<>]|<[^>]*>)+>\s+([A-Za-z_]\w*)/g,
        "let $1 = __dsaSet()"
      );

      // cout << a << b << endl; -> C++ stream concatenation without extra commas/spaces
      if (/\bcout\s*<</.test(line)) {
        const semi = line.trimEnd().endsWith(";") ? ";" : "";
        const m = /\bcout\s*<<(.+?)(?:<<\s*(?:std::)?endl)?\s*;?\s*$/.exec(line);
        if (m?.[1]) {
          const parts = m[1]
            .split("<<")
            .map((p) => p.trim())
            .filter((p) => p && p !== "endl" && p !== "std::endl");
          line = `${line.slice(0, line.indexOf("cout"))}console.log([${parts.join(", ")}].join(""))${semi}`;
        }
      }

      // Range-based for loops: for (auto ch : s) / for (int x : nums) / for (const auto& x : nums)
      line = line.replace(
        /\bfor\s*\(\s*(?:const\s+)?(?:auto|int|long(?:\s+long)?|char|double|float|bool|string)\s*[&*]?\s*([A-Za-z_]\w*)\s*:\s*([^)]+)\)/g,
        "for (let $1 of $2)"
      );

      // Standard for loops: for (int i = 0; ...)
      line = line.replace(
        /\bfor\s*\(\s*(?:int|size_t|long(?:\s+long)?|auto)\s+/g,
        "for (let "
      );

      // Scalar variable declarations: int left = 0; / auto ch = s[right];
      line = line.replace(
        /\b(?:const\s+)?(?:unsigned\s+|long\s+long|long|int|double|float|bool|char|string|auto)\s*[&*]?\s+([A-Za-z_]\w*)\b(?=\s*(=|;|,))/g,
        "let $1"
      );

      // C++ helpers
      line = line.replace(/\.substr\(/g, ".__cppSubstr(");
      line = convertCppBraceLiterals(line);
      line = line.replace(/\bNULL\b|\bnullptr\b/g, "null");
      return line;
    })
    .join("\n");
}

function preprocessJava(source: string): string {
  const lines = source.split("\n");
  let insideSolutionClass = false;
  let braceBalance = 0;

  return lines
    .map((raw) => {
      let line = raw;
      const trimmed = line.trim();

      if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("/*")) {
        return line;
      }
      if (/^(?:package|import)\s+/.test(trimmed)) {
        return `// ${trimmed}`;
      }

      if (!insideSolutionClass && /^(?:public\s+)?class\s+\w+\s*\{?/.test(trimmed)) {
        insideSolutionClass = true;
        braceBalance = trimmed.includes("{") ? 1 : 0;
        return `// ${trimmed}`;
      }
      if (insideSolutionClass) {
        const opens = (trimmed.match(/\{/g) || []).length;
        const closes = (trimmed.match(/\}/g) || []).length;
        braceBalance += opens - closes;
        if (braceBalance <= 0 && trimmed === "}") {
          insideSolutionClass = false;
          return "// }";
        }
      }

      // Java static main -> function main()
      line = line.replace(
        /\bpublic\s+static\s+void\s+main\s*\([^)]*\)/g,
        "function main()"
      );

      // Method declaration inside class (require `{`, exclude control/return keywords)
      line = line.replace(
        /^(\s*)(?:public|private|protected)?\s*(?:static\s+)?([A-Za-z_]\w*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)+>)?(?:\[\])*)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)(\s*\{)/,
        (match, indent: string, retType: string, fnName: string, params: string, tail: string) => {
          if (
            fnName === "if" ||
            fnName === "for" ||
            fnName === "while" ||
            /^(?:return|else|throw|new|case|yield|switch)$/.test(retType)
          ) {
            return match;
          }
          return `${indent}function ${fnName}(${stripParamsTypes(params)})${tail}`;
        }
      );

      // Constructors: new HashMap<>() / new HashSet<>() / new ArrayList<>() / new String(chars) / new int[] { a, b }
      line = line.replace(/\bnew\s+(?:Hash|Tree|LinkedHash)?Map\s*(?:<(?:[^<>]|<[^>]*>)*>)?\s*\(\s*\)/g, "__dsaMap()");
      line = line.replace(/\bnew\s+(?:Hash|Tree|LinkedHash)?Set\s*(?:<(?:[^<>]|<[^>]*>)*>)?\s*\(\s*\)/g, "__dsaSet()");
      line = line.replace(/\bnew\s+(?:ArrayList|LinkedList)\s*(?:<(?:[^<>]|<[^>]*>)*>)?\s*\(\s*\)/g, "[]");
      line = line.replace(/\bnew\s+(?:ArrayList|LinkedList)\s*(?:<(?:[^<>]|<[^>]*>)*>)?\s*\(([^)]+)\)/g, "Array.from($1)");
      line = line.replace(/\bnew\s+String\s*\(\s*([A-Za-z_]\w*)\s*\)/g, '$1.join("")');
      line = line.replace(/\bArrays\.fill\s*\(\s*([^,]+),\s*([^)]+)\)/g, "$1.fill($2)");
      line = line.replace(/\bnew\s+(?:int|long|double|boolean|String|char|Object|Integer)\[\]\s*\{([^}]*)\}/g, "[$1]");
      line = line.replace(
        /\bnew\s+(?:int|long|double|boolean|String|char|Object|Integer)\[([^\]]+)\]\[([^\]]+)\]/g,
        "Array.from({ length: $1 }, () => new Array($2).fill(0))"
      );
      line = line.replace(/\bnew\s+(?:int|long|double|boolean|String|char|Object|Integer)\[([^\]]+)\]/g, "new Array($1).fill(0)");

      // Local declarations: List<List<Integer>> res = ...; / Map<String, List<String>> buckets = ...;
      line = line.replace(
        /\b(?:final\s+)?(?:Map|HashMap|Set|HashSet|List|ArrayList|Queue|Deque|ArrayDeque|Stack)\s*<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)+>\s+([A-Za-z_]\w*)\b/g,
        "let $1"
      );
      line = line.replace(
        /\bnew\s+(?:ArrayDeque|Stack)\s*(?:<(?:[^<>]|<[^>]*>)*>)?\s*\(\s*\)/g,
        "[]"
      );
      line = line.replace(/\.toCharArray\(\)/g, ".split('')");
      line = line.replace(/\.charAt\(/g, ".charAt(");
      line = line.replace(/\.peek\(\)/g, ".back()");
      line = line.replace(/\.push\(/g, ".push(");
      line = line.replace(/\.pop\(\)/g, ".pop()");
      line = line.replace(
        /\bfor\s*\(\s*(?:(?:int|long|double|float|boolean|char|String|Integer|Object|var)(?:\[\])*|List\s*<[^>]+>)\s+([A-Za-z_]\w*)\s*:\s*([^)]+)\)/g,
        "for (let $1 of $2)"
      );
      line = line.replace(
        /\b(?:final\s+)?(?:int|long|double|float|boolean|char|String|Object|Integer)\s*(?:\[\])*\s+([A-Za-z_]\w*)\b(?=\s*(=|;|,))/g,
        "let $1"
      );
      line = line.replace(
        /\bfor\s*\(\s*(?:int|long|char|String|var)\s+/g,
        "for (let "
      );

      line = line.replace(/\bSystem\.out\.println\b/g, "console.log");
      line = line.replace(/\bSystem\.out\.print\b/g, "console.log");
      line = line.replace(/\bInteger\.MAX_VALUE\b/g, "2147483647");
      line = line.replace(/\bInteger\.MIN_VALUE\b/g, "-2147483648");
      line = line.replace(/(\([^()]*\))\s*->/g, (_, params: string) => `(${stripParamsTypes(params.slice(1, -1))}) =>`);
      line = line.replace(/(?<![A-Za-z0-9_])([A-Za-z_]\w*)\s*->/g, "$1 =>");
      return line;
    })
    .join("\n");
}

function replaceGoSliceLiterals(line: string): string {
  const re = /(?:^|[^A-Za-z0-9_])((?:\[\])+(?:int|string|bool|float64)\s*\{)/g;
  let out = line;
  // Iteratively convert from outermost occurrences inside-out safe enough since literals don't cross strings
  let safety = 0;
  while (safety++ < 16) {
    re.lastIndex = 0;
    const m = re.exec(out);
    if (!m) break;
    const startIdx = m.index + m[0].length - m[1]!.length;
    const openBraceIdx = out.indexOf("{", startIdx);
    const closeBraceIdx = findMatchingDelimiter(out, openBraceIdx, "{", "}");
    if (closeBraceIdx === -1) break;
    const isNested2D = m[1]!.startsWith("[][]");
    const inner = out.slice(openBraceIdx + 1, closeBraceIdx);
    let convertedInner = "";
    let depth = 0;
    let quote: string | null = null;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i]!;
      if (quote) {
        convertedInner += ch;
        if (ch === "\\" && i + 1 < inner.length) {
          convertedInner += inner[i + 1];
          i++;
        } else if (ch === quote) {
          quote = null;
        }
        continue;
      }
      if (ch === "'" || ch === '"' || ch === "`") {
        quote = ch;
        convertedInner += ch;
      } else if (ch === "{") {
        depth++;
        convertedInner += isNested2D && depth === 1 ? "[" : "{";
      } else if (ch === "}") {
        convertedInner += isNested2D && depth === 1 ? "]" : "}";
        depth = Math.max(0, depth - 1);
      } else {
        convertedInner += ch;
      }
    }
    out = out.slice(0, startIdx) + `[${convertedInner}]` + out.slice(closeBraceIdx + 1);
  }
  return out;
}

function replaceGoSlices(line: string): string {
  let out = "";
  let i = 0;
  let quote: string | null = null;
  while (i < line.length) {
    const ch = line[i]!;
    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < line.length) {
        out += line[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === "[" && out.length > 0 && /[A-Za-z0-9_)\]]/.test(out[out.length - 1]!)) {
      const closeIdx = findMatchingDelimiter(line, i, "[", "]");
      if (closeIdx !== -1) {
        const inside = line.slice(i + 1, closeIdx);
        // Find ':' at top level inside brackets
        let depth = 0;
        let q: string | null = null;
        let colonPos = -1;
        for (let k = 0; k < inside.length; k++) {
          const ic = inside[k]!;
          if (q) {
            if (ic === "\\") k++;
            else if (ic === q) q = null;
            continue;
          }
          if (ic === "'" || ic === '"' || ic === "`") q = ic;
          else if (ic === "(" || ic === "[" || ic === "{") depth++;
          else if (ic === ")" || ic === "]" || ic === "}") depth = Math.max(0, depth - 1);
          else if (ic === ":" && depth === 0) {
            colonPos = k;
            break;
          }
        }
        if (colonPos !== -1) {
          // Walk backwards on `out` to capture target identifier/member/index chain
          const tEnd = out.length;
          let tStart = tEnd;
          while (tStart > 0) {
            const pc = out[tStart - 1]!;
            if (/[A-Za-z0-9_.]/.test(pc)) {
              tStart--;
            } else if (pc === "]" || pc === ")") {
              const openMatch = pc === "]" ? "[" : "(";
              let bd = 1;
              tStart -= 2;
              while (tStart >= 0 && bd > 0) {
                if (out[tStart] === pc) bd++;
                else if (out[tStart] === openMatch) bd--;
                if (bd > 0) tStart--;
              }
              if (tStart < 0) { tStart = 0; break; }
            } else {
              break;
            }
          }
          const targetExpr = out.slice(tStart, tEnd);
          const aExpr = inside.slice(0, colonPos).trim() || "0";
          const bExpr = inside.slice(colonPos + 1).trim();
          out =
            out.slice(0, tStart) +
            (bExpr ? `__slice(${targetExpr}, ${aExpr}, ${bExpr})` : `__slice(${targetExpr}, ${aExpr})`);
          i = closeIdx + 1;
          continue;
        }
      }
    }
    out += ch;
    i++;
  }
  return out;
}

function wrapGoIfConds(line: string): string {
  let out = "";
  let i = 0;
  let quote: string | null = null;
  while (i < line.length) {
    const ch = line[i]!;
    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < line.length) {
        out += line[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    const rest = line.slice(i);
    const kwMatch = /^(else\s+if|if)\b/.exec(rest);
    const prevCh = i > 0 ? line[i - 1]! : "";
    if (kwMatch && (!prevCh || !/[A-Za-z0-9_$]/.test(prevCh))) {
      const kw = kwMatch[0];
      let condStart = i + kw.length;
      while (condStart < line.length && /\s/.test(line[condStart]!)) condStart++;
      let j = condStart;
      let q: string | null = null;
      let braceIdx = -1;
      while (j < line.length) {
        const c = line[j]!;
        if (q) {
          if (c === "\\") j += 2;
          else {
            if (c === q) q = null;
            j++;
          }
          continue;
        }
        if (c === "'" || c === '"' || c === "`") q = c;
        else if (c === "{") {
          braceIdx = j;
          break;
        }
        j++;
      }
      if (braceIdx !== -1) {
        const cond = line.slice(condStart, braceIdx).trim();
        out += `${kw} ${wrapGoCondParens(cond)} `;
        i = braceIdx;
        continue;
      }
    }
    out += ch;
    i++;
  }
  return out;
}

function preprocessGo(source: string): string {
  const lines = source.split("\n");
  let skippingImportBlock = false;

  return lines
    .map((raw) => {
      let line = raw;
      const trimmed = line.trim();

      if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("/*")) {
        return line;
      }
      if (skippingImportBlock) {
        if (trimmed === ")") skippingImportBlock = false;
        return `// ${trimmed}`;
      }
      if (/^package\s+\w+/.test(trimmed)) return `// ${trimmed}`;
      if (/^import\s+\($/.test(trimmed)) {
        skippingImportBlock = true;
        return `// ${trimmed}`;
      }
      if (/^import\s+/.test(trimmed)) return `// ${trimmed}`;

      // Function declarations: func two_sum(nums []int, target int) []int {
      line = line.replace(
        /^(\s*)func\s+([A-Za-z_]\w*)\s*\(([^)]*)\)[^{]*(\{?)/,
        (_, indent: string, fnName: string, params: string, tail: string) =>
          `${indent}function ${fnName}(${stripGoParams(params)}) ${tail}`
      );
      // Anonymous function literals: func(a, b []int) int {
      line = line.replace(
        /\bfunc\s*\(([^)]*)\)[^{]*\{/g,
        (_, params: string) => `function(${stripGoParams(params)}) {`
      );

      // Go map check pattern: if prevIdx, ok := seen[need]; ok {  OR  if prev, ok := seen[ch]; ok && prev >= left {
      line = line.replace(
        /\bif\s+([A-Za-z_]\w*)\s*,\s*([A-Za-z_]\w*)\s*:=\s*([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\[([^\]]+)\]\s*;\s*([^{]+)\{/,
        (_, valVar: string, okVar: string, target: string, keyExpr: string, condTail: string) => {
          const decl =
            valVar === "_"
              ? `let ${okVar} = ${target}.has(${keyExpr});`
              : `let ${valVar} = ${target}.get(${keyExpr}), ${okVar} = ${target}.has(${keyExpr});`;
          return `${decl} if ${wrapGoCondParens(condTail)} {`;
        }
      );

      // Range loops: for i, val := range nums {  |  for _, val := range nums {
      line = line.replace(
        /\bfor\s+([A-Za-z_]\w*)\s*,\s*([A-Za-z_]\w*)\s*:=\s*range\s+([^{]+)\{/,
        (_, idxVar: string, valVar: string, iterExpr: string) => {
          const iter = iterExpr.trim();
          if (idxVar === "_") {
            return `for (let ${valVar} of ${iter}) {`;
          }
          return `for (let [${idxVar}, ${valVar}] of __entries(${iter})) {`;
        }
      );

      // C-style Go for loop: for i := 0; i < len(s); i++ {
      line = line.replace(
        /\bfor\s+([^;{]+);([^;{]+);([^{]+)\{/,
        (_, init: string, cond: string, post: string) => {
          const jsInit = init.replace(/\b([A-Za-z_]\w*)\s*:=/g, "let $1 =");
          return `for (${jsInit.trim()}; ${cond.trim()}; ${post.trim()}) {`;
        }
      );

      // Go while-style for: only rewrite `for cond {` when NOT already `for (...`
      line = line.replace(
        /\bfor\s+(?!\()([^;{]+)\{/,
        (_, cond: string) => `while ${wrapGoCondParens(cond)} {`
      );

      // Unparenthesized if / else if (including `(m+n)%2 == 1`, single-line `if x < y { ... }`, and `"{"` inside quotes)
      line = wrapGoIfConds(line);

      // Map / Slice literals & constructors
      line = line.replace(
        /\bmake\s*\(\s*map\[[^\]]+\]\s*([\[\]A-Za-z0-9_]+)\s*\)/g,
        (_, valType: string) => {
          if (valType.startsWith("[]")) return "__dsaMap(undefined)";
          const defVal = valType === "string" ? '""' : valType === "bool" ? "false" : "0";
          return `__dsaMap(${defVal})`;
        }
      );
      line = line.replace(/\bstring\(([^)]+)\)/g, "String($1)");
      line = line.replace(/\bdelete\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/g, "$1.delete($2)");
      line = line.replace(
        /\bmake\s*\(\s*\[\]\[\](?:int|string|bool|float64)\s*,\s*((?:[^()]|\([^)]*\))+)\s*\)/g,
        "Array.from({ length: $1 }, () => [])"
      );
      line = line.replace(
        /\bmake\s*\(\s*\[\](?:int|string|bool|float64)\s*,\s*((?:[^()]|\([^)]*\))+)\s*\)/g,
        "new Array($1).fill(0)"
      );
      line = replaceGoSliceLiterals(line);
      // Go slice spread: path... -> ...path
      line = line.replace(/\b([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\.\.\./g, "...$1");

      // Variable short declaration: x := expr
      line = line.replace(/\b([A-Za-z_]\w*)\s*:=\s*/g, "let $1 = ");
      line = line.replace(/\bvar\s+([A-Za-z_]\w*)\s+[^\n=]+=/g, "let $1 =");

      // Slice indexing s[a:b], s[:k], s[a:], s[:] -> __slice(...)
      line = replaceGoSlices(line);

      line = line.replace(/\bfmt\.Println\b/g, "console.log");
      line = line.replace(/\bfmt\.Printf\b/g, "console.log");
      line = line.replace(/\bnil\b/g, "null");
      line = line.replace(/\bappend\(/g, "__goAppend(");
      return line;
    })
    .join("\n");
}

export function preprocessPolyglot(code: string, lang: SupportedLanguage): string {
  switch (lang) {
    case "javascript":
      return code;
    case "typescript":
      return preprocessTypeScript(code);
    case "cpp":
      return preprocessCpp(code);
    case "java":
      return preprocessJava(code);
    case "go":
      return preprocessGo(code);
    default:
      return code;
  }
}

interface LexicalScope {
  bindings: Map<string, { value: unknown; kind: "var" | "let" | "const" }>;
  parent: LexicalScope | null;
}

interface StackFrame {
  frameId: string;
  name: string;
  line: number;
  scope: LexicalScope;
  exportedVars: string[];
}

interface CallableFn {
  __callable: true;
  name: string;
  params: acorn.Pattern[];
  body: acorn.BlockStatement | acorn.Expression;
  closure: LexicalScope;
  expressionBody: boolean;
}

function isCallableFn(v: unknown): v is CallableFn {
  return typeof v === "object" && v !== null && "__callable" in v && (v as CallableFn).__callable === true;
}

class AstInterpreter {
  private readonly lineCount: number;
  private readonly sourceLines: string[];
  private readonly startMs = Date.now();
  private steps: TraceStep[] = [];
  private keyframes: TraceKeyframe[] = [];
  private frames: StackFrame[] = [];
  private emittedFrameIds = new Set<string>();
  private pendingPops: Array<{ frameId: string; name: string; line: number }> = [];
  private nextFrameSeq = 1;
  private nextObjSeq = 1;
  private objIds = new WeakMap<object, string>();
  private heapSerialized = new Map<string, TaggedPyValue>();
  private peakBytes = 0;
  private stdout = "";
  private truncatedReason: CompiledEventsArtifact["truncatedReason"] = "none";
  private lastKnownLine = 1;
  private readonly globalScope: LexicalScope;

  constructor(private readonly originalSource: string, private readonly lang: SupportedLanguage) {
    this.sourceLines = originalSource.split("\n");
    this.lineCount = this.sourceLines.length;
    this.globalScope = { bindings: new Map(), parent: null };
    this.installBuiltins();
  }

  private installBuiltins(): void {
    const bind = (name: string, val: unknown) => {
      this.globalScope.bindings.set(name, { value: val, kind: "const" });
    };

    bind("Math", Object.freeze({
      abs: Math.abs,
      ceil: Math.ceil,
      floor: Math.floor,
      round: Math.round,
      trunc: Math.trunc,
      max: Math.max,
      min: Math.min,
      pow: Math.pow,
      sqrt: Math.sqrt,
      log2: Math.log2,
      log10: Math.log10,
      sin: Math.sin,
      cos: Math.cos,
      PI: Math.PI,
    }));
    bind("Number", Number);
    bind("String", String);
    bind("Boolean", Boolean);
    bind("Array", Array);
    bind("Map", Map);
    bind("Set", Set);
    bind("Object", Object.freeze({
      keys: (o: unknown) => (o && typeof o === "object" ? Object.keys(o) : []),
      values: (o: unknown) => (o && typeof o === "object" ? Object.values(o) : []),
      entries: (o: unknown) => (o && typeof o === "object" ? Object.entries(o) : []),
    }));
    bind("JSON", Object.freeze({
      parse: JSON.parse,
      stringify: JSON.stringify,
    }));
    bind("parseInt", parseInt);
    bind("parseFloat", parseFloat);
    bind("isNaN", isNaN);
    bind("Infinity", Infinity);
    bind("NaN", NaN);
    bind("undefined", undefined);
    bind("console", {
      log: (...args: unknown[]) => {
        const text = args.map((a) => this.formatPrint(a)).join(" ") + "\n";
        if (this.stdout.length + text.length > MAX_STDOUT) {
          this.stdout += text.slice(0, Math.max(0, MAX_STDOUT - this.stdout.length));
          this.truncatedReason = "stdout_cap";
        } else {
          this.stdout += text;
        }
        return undefined;
      },
    });

    // DSA / C++ / Java / Go runtime helpers (strictly isolated, no eval/Function)
    bind("__dsaMap", (defVal?: unknown) => new DsaMap(defVal));
    bind("__dsaSet", () => new DsaSet());
    bind("len", (x: unknown) => {
      if (typeof x === "string" || Array.isArray(x)) return x.length;
      if (x instanceof DsaMap || x instanceof DsaSet || x instanceof Map || x instanceof Set) return x.size;
      if (x && typeof x === "object") return Object.keys(x).length;
      return 0;
    });
    bind("__entries", (x: unknown): [number | string, unknown][] => {
      if (Array.isArray(x)) return x.map((v, i) => [i, v]);
      if (typeof x === "string") return Array.from(x).map((ch, i) => [i, ch]);
      if (x instanceof DsaMap) return x.entries() as [number | string, unknown][];
      if (x instanceof Map) return Array.from(x.entries()) as [number | string, unknown][];
      return [];
    });
    bind("__slice", (seq: unknown, a: number, b?: number) => {
      if (typeof seq === "string") return seq.slice(a, b);
      if (Array.isArray(seq)) return seq.slice(a, b);
      return "";
    });
    bind("__goAppend", (arr: unknown, ...items: unknown[]) => {
      if (Array.isArray(arr)) {
        return [...arr, ...items];
      }
      return [...items];
    });
    bind("min", (...args: number[]) => Math.min(...args));
    bind("max", (...args: number[]) => Math.max(...args));
    bind("abs", (x: number) => Math.abs(x));
    bind("pow", (a: number, b: number) => Math.pow(a, b));
    bind("sqrt", (x: number) => Math.sqrt(x));
    bind("INT_MAX", 2147483647);
    bind("INT_MIN", -2147483648);
    bind("sort", (a: unknown, b?: unknown, c?: unknown) => {
      const target = this.unwrapIterMarker(a) ?? (Array.isArray(a) ? a : null);
      if (target) {
        const maybeCmp = isCallableFn(c) || typeof c === "function" ? c : b;
        const cmpFn = isCallableFn(maybeCmp)
          ? (x: unknown, y: unknown) => {
              const r = this.invokeCallable(maybeCmp, [x, y], this.lastKnownLine);
              return typeof r === "boolean" ? (r ? -1 : 1) : Number(r);
            }
          : typeof maybeCmp === "function"
            ? (maybeCmp as (u: unknown, v: unknown) => number)
            : null;
        target.sort((x, y) => {
          if (cmpFn) return cmpFn(x, y);
          if (typeof x === "number" && typeof y === "number") return x - y;
          return String(x).localeCompare(String(y));
        });
      }
    });
    bind("reverse", (a: unknown) => {
      const target = this.unwrapIterMarker(a) ?? (Array.isArray(a) ? a : null);
      if (target) target.reverse();
    });
    bind("Arrays", {
      sort: (arr: unknown) => {
        if (Array.isArray(arr)) {
          arr.sort((x, y) => (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))));
        }
      },
      copyOf: (arr: unknown[], newLen: number) => arr.slice(0, newLen),
    });
    bind("Collections", {
      reverse: (arr: unknown[]) => {
        if (Array.isArray(arr)) arr.reverse();
      },
      sort: (arr: unknown[]) => {
        if (Array.isArray(arr)) arr.sort((x, y) => Number(x) - Number(y));
      },
    });
    bind("Character", {
      isLetterOrDigit: (ch: string) => /^[a-z0-9]$/i.test(String(ch)),
      isDigit: (ch: string) => /^[0-9]$/.test(String(ch)),
      isLetter: (ch: string) => /^[a-z]$/i.test(String(ch)),
      toLowerCase: (ch: string) => String(ch).toLowerCase(),
      toUpperCase: (ch: string) => String(ch).toUpperCase(),
    });
  }

  private unwrapIterMarker(val: unknown): unknown[] | null {
    if (typeof val === "object" && val !== null && "__iterTarget" in val) {
      return (val as IterMarker).__iterTarget;
    }
    return null;
  }

  private formatPrint(v: unknown): string {
    if (v === null) return "null";
    if (v === undefined) return "undefined";
    if (typeof v === "string") return v;
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    if (Array.isArray(v)) return `[${v.map((x) => this.formatPrint(x)).join(", ")}]`;
    if (v instanceof DsaMap || v instanceof Map) {
      const entries = v instanceof DsaMap ? v.entries() : Array.from(v.entries());
      return `{${entries.map(([k, val]) => `${this.formatPrint(k)}: ${this.formatPrint(val)}`).join(", ")}}`;
    }
    if (v instanceof DsaSet || v instanceof Set) {
      const vals = v instanceof DsaSet ? v.values() : Array.from(v.values());
      return `{${vals.map((x) => this.formatPrint(x)).join(", ")}}`;
    }
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }

  private clampLine(line: number | undefined): number {
    if (!line || line < 1) return this.lastKnownLine;
    return Math.min(this.lineCount, Math.max(1, line));
  }

  private ensureObjId(obj: object): string {
    let id = this.objIds.get(obj);
    if (!id) {
      id = `h${this.nextObjSeq++}`;
      this.objIds.set(obj, id);
    }
    return id;
  }

  toTaggedValue(val: unknown, seenRefs = new WeakSet<object>(), depth = 0): TaggedPyValue {
    if (val === null || val === undefined) return null;
    if (typeof val === "boolean") return val;
    if (typeof val === "string") return val.slice(0, 4000);
    if (typeof val === "number") {
      if (Number.isNaN(val)) return { __pyType: "nan" };
      if (val === Infinity) return { __pyType: "inf" };
      if (val === -Infinity) return { __pyType: "neg_inf" };
      if (Object.is(val, -0)) return { __pyType: "neg_zero" };
      return val;
    }
    if (typeof val === "bigint") return { __pyType: "bigint", value: val.toString() };
    if (typeof val !== "object") return String(val);

    const id = this.ensureObjId(val);
    if (depth > 0) {
      return { __pyType: "ref", id };
    }
    if (seenRefs.has(val)) return { __pyType: "ref", id };
    seenRefs.add(val);

    if (Array.isArray(val)) {
      const limit = 120;
      const items = val.slice(0, limit).map((el) => this.toTaggedValue(el, seenRefs, depth + 1));
      return {
        __pyType: "list",
        items,
        ...(val.length > limit ? { truncatedLen: val.length } : {}),
      };
    }

    if (val instanceof DsaMap || val instanceof Map) {
      const entriesArr = val instanceof DsaMap ? val.entries() : Array.from(val.entries());
      const limit = 120;
      const entries: [TaggedPyValue, TaggedPyValue][] = entriesArr
        .slice(0, limit)
        .map(([k, v]) => [
          this.toTaggedValue(k, seenRefs, depth + 1),
          this.toTaggedValue(v, seenRefs, depth + 1),
        ]);
      return {
        __pyType: "dict",
        entries,
        ...(entriesArr.length > limit ? { truncatedLen: entriesArr.length } : {}),
      };
    }

    if (val instanceof DsaSet || val instanceof Set) {
      const vals = val instanceof DsaSet ? val.values() : Array.from(val.values());
      const limit = 120;
      return {
        __pyType: "set",
        items: vals.slice(0, limit).map((x) => this.toTaggedValue(x, seenRefs, depth + 1)),
        ...(vals.length > limit ? { truncatedLen: vals.length } : {}),
      };
    }

    const keys = Object.keys(val).slice(0, 120);
    const entries: [TaggedPyValue, TaggedPyValue][] = keys.map((k) => [
      k,
      this.toTaggedValue((val as Record<string, unknown>)[k], seenRefs, depth + 1),
    ]);
    return {
      __pyType: "dict",
      entries,
    };
  }

  private captureHeapObjects(value: unknown, visited = new Set<string>()): void {
    if (!value || typeof value !== "object") return;
    if (isCallableFn(value)) return;
    const id = this.ensureObjId(value);
    if (visited.has(id)) return;
    visited.add(id);

    const serialized = this.toTaggedValue(value, new WeakSet(), 0);
    this.heapSerialized.set(id, serialized);

    if (Array.isArray(value)) {
      for (const item of value.slice(0, 120)) this.captureHeapObjects(item, visited);
    } else if (value instanceof DsaMap || value instanceof Map) {
      const entries = value instanceof DsaMap ? value.entries() : Array.from(value.entries());
      for (const [, v] of entries.slice(0, 120)) this.captureHeapObjects(v, visited);
    } else if (!(value instanceof DsaSet || value instanceof Set)) {
      for (const k of Object.keys(value).slice(0, 120)) {
        this.captureHeapObjects((value as Record<string, unknown>)[k], visited);
      }
    }
  }

  private snapshotLocals(frame: StackFrame): [string, TaggedPyValue][] {
    const out: [string, TaggedPyValue][] = [];
    for (const key of frame.exportedVars) {
      const b = frame.scope.bindings.get(key);
      if (!b || isCallableFn(b.value)) continue;
      if (typeof b.value === "object" && b.value !== null) {
        this.captureHeapObjects(b.value);
        out.push([key, { __pyType: "ref", id: this.ensureObjId(b.value) }]);
      } else {
        out.push([key, this.toTaggedValue(b.value)]);
      }
    }
    return out;
  }

  private recordStep(
    line: number,
    event: TraceStep["event"],
    exprs?: { span: [number, number, number, number]; source: string; value: TaggedPyValue }[],
    stdoutBefore = ""
  ): void {
    if (this.steps.length >= MAX_STEPS) {
      this.truncatedReason = "step_cap";
      throw new StepBudgetError("step_cap", `Execution stopped at step cap (${MAX_STEPS} steps)`);
    }
    if (Date.now() - this.startMs > MAX_WALL_MS) {
      this.truncatedReason = "time_cap";
      throw new StepBudgetError("time_cap", `Execution exceeded ${MAX_WALL_MS}ms safety limit`);
    }

    const cleanLine = this.clampLine(line);
    this.lastKnownLine = cleanLine;

    const prevHeap = new Map(this.heapSerialized);
    const frameDeltas: TraceStep["frameDelta"] = [];

    for (const popped of this.pendingPops.splice(0)) {
      if (frameDeltas.length < 64) {
        frameDeltas.push({
          op: "pop",
          frameId: popped.frameId,
          name: popped.name,
          line: popped.line,
        });
      }
    }

    for (const f of this.frames) {
      f.line = cleanLine;
      const locals = this.snapshotLocals(f);
      const isNewFrame = !this.emittedFrameIds.has(f.frameId);
      if (isNewFrame) this.emittedFrameIds.add(f.frameId);
      if (frameDeltas.length < 64) {
        frameDeltas.push({
          op: isNewFrame ? "push" : "update",
          frameId: f.frameId,
          name: f.name,
          line: cleanLine,
          localsSet: locals,
        });
      }
    }

    const heapDeltas: TraceStep["heapDelta"] = [];
    for (const [id, val] of this.heapSerialized.entries()) {
      const prev = prevHeap.get(id);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(val)) {
        heapDeltas.push({ op: "set", objId: id, value: val });
      }
    }

    const approxBytes = this.heapSerialized.size * 64 + this.frames.length * 48;
    if (approxBytes > this.peakBytes) this.peakBytes = approxBytes;

    const stepNum = this.steps.length;
    const stdoutDelta = this.stdout.slice(stdoutBefore.length);
    const stepObj: TraceStep = {
      step: stepNum,
      cleanLine,
      event,
      frameDelta: frameDeltas,
      heapDelta: heapDeltas,
      ...(exprs && exprs.length > 0 ? { exprs } : {}),
      stdoutDelta,
      memStats: {
        tracedBytes: approxBytes,
        peakBytes: this.peakBytes,
        liveHeapCount: this.heapSerialized.size,
        scalarIds: [],
        refCounts: Array.from(this.heapSerialized.keys()).slice(0, 32).map((id) => [id, 1]),
      },
    };
    this.steps.push(stepObj);

    if (stepNum === 0 || stepNum % 50 === 0) {
      this.keyframes.push({
        step: stepNum,
        stdoutSoFar: this.stdout,
        frames: this.frames.map((f) => ({
          frameId: f.frameId,
          name: f.name,
          line: f.line,
          locals: this.snapshotLocals(f),
        })),
        heap: Array.from(this.heapSerialized.entries()),
      });
    }
  }

  private lookup(name: string, scope: LexicalScope): { value: unknown; kind: string } | null {
    let cur: LexicalScope | null = scope;
    while (cur) {
      const entry = cur.bindings.get(name);
      if (entry) return entry;
      cur = cur.parent;
    }
    return null;
  }

  private setExistingOrBind(name: string, val: unknown, scope: LexicalScope): void {
    let cur: LexicalScope | null = scope;
    while (cur) {
      const entry = cur.bindings.get(name);
      if (entry) {
        if (entry.kind === "const") {
          throw new TypeError(`Assignment to constant variable '${name}'`);
        }
        entry.value = val;
        return;
      }
      cur = cur.parent;
    }
    // Implicit bind in top frame
    const active = this.frames[this.frames.length - 1];
    scope.bindings.set(name, { value: val, kind: "let" });
    if (active && !active.exportedVars.includes(name)) active.exportedVars.push(name);
  }

  private bindLocal(name: string, val: unknown, kind: "var" | "let" | "const", scope: LexicalScope): void {
    scope.bindings.set(name, { value: val, kind });
    const active = this.frames[this.frames.length - 1];
    if (active && !active.exportedVars.includes(name)) {
      active.exportedVars.push(name);
    }
  }

  private bindPattern(pattern: acorn.Pattern, val: unknown, kind: "var" | "let" | "const", scope: LexicalScope): void {
    if (pattern.type === "Identifier") {
      this.bindLocal(pattern.name, val, kind, scope);
      return;
    }
    if (pattern.type === "ArrayPattern") {
      const arr = Array.isArray(val) ? val : val && typeof val === "string" ? Array.from(val) : [];
      pattern.elements.forEach((el, idx) => {
        if (!el) return;
        if (el.type === "RestElement") {
          this.bindPattern(el.argument, arr.slice(idx), kind, scope);
        } else {
          this.bindPattern(el, arr[idx], kind, scope);
        }
      });
      return;
    }
    if (pattern.type === "ObjectPattern") {
      const obj = (val && typeof val === "object" ? val : {}) as Record<string, unknown>;
      for (const prop of pattern.properties) {
        if (prop.type === "Property" && prop.key.type === "Identifier") {
          assertSafeKey(prop.key.name);
          this.bindPattern(prop.value, obj[prop.key.name], kind, scope);
        }
      }
      return;
    }
    if (pattern.type === "AssignmentPattern") {
      const resolved = val !== undefined ? val : this.evalExpr(pattern.right, scope);
      this.bindPattern(pattern.left, resolved, kind, scope);
    }
  }

  private assignTarget(
    left: acorn.Pattern | acorn.Expression,
    val: unknown,
    scope: LexicalScope
  ): unknown {
    if (left.type === "Identifier") {
      this.setExistingOrBind(left.name, val, scope);
      return val;
    }
    if (left.type === "MemberExpression") {
      const obj = this.evalExpr(left.object, scope);
      const prop = left.computed
        ? this.evalExpr(left.property, scope)
        : (left.property as acorn.Identifier).name;
      const keyStr = String(prop);
      assertSafeKey(keyStr);
      if (obj instanceof DsaMap) {
        obj.set(prop, val);
      } else if (obj instanceof Map) {
        obj.set(prop, val);
      } else if (obj && typeof obj === "object") {
        (obj as Record<string, unknown>)[keyStr] = val;
      }
      return val;
    }
    return val;
  }

  private readMember(obj: unknown, prop: unknown, computed: boolean): unknown {
    if (obj === null || obj === undefined) {
      throw new TypeError(`Cannot read properties of ${String(obj)} (reading '${String(prop)}')`);
    }
    const keyStr = String(prop);
    assertSafeKey(keyStr);

    if (obj instanceof DsaMap) {
      if (!computed) {
        if (keyStr === "size") return obj.size;
        const bound = (obj as unknown as Record<string, unknown>)[keyStr];
        if (typeof bound === "function") return bound.bind(obj);
      }
      return obj.get(prop);
    }
    if (obj instanceof DsaSet) {
      if (!computed) {
        if (keyStr === "size") return obj.size;
        const bound = (obj as unknown as Record<string, unknown>)[keyStr];
        if (typeof bound === "function") return bound.bind(obj);
      }
    }
    if (obj instanceof Map) {
      if (keyStr === "size") return obj.size;
      if (keyStr === "containsKey") return (k: unknown) => obj.has(k);
      if (keyStr === "getOrDefault") return (k: unknown, d: unknown) => (obj.has(k) ? obj.get(k) : d);
      if (keyStr === "put") return (k: unknown, v: unknown) => { const p = obj.get(k); obj.set(k, v); return p; };
      const bound = (obj as unknown as Record<string, unknown>)[keyStr];
      if (typeof bound === "function") return bound.bind(obj);
    }
    if (obj instanceof Set) {
      if (keyStr === "size") return obj.size;
      if (keyStr === "contains") return (v: unknown) => obj.has(v);
      const bound = (obj as unknown as Record<string, unknown>)[keyStr];
      if (typeof bound === "function") return bound.bind(obj);
    }
    if (Array.isArray(obj)) {
      if (keyStr === "size") return () => obj.length;
      if (keyStr === "push_back" || keyStr === "add") return (...args: unknown[]) => obj.push(...args);
      if (keyStr === "pop_back") return () => obj.pop();
      if (keyStr === "empty" || keyStr === "isEmpty") return () => obj.length === 0;
      if (keyStr === "contains") return (x: unknown) => obj.includes(x);
      if (keyStr === "back") return () => obj[obj.length - 1];
      if (keyStr === "front") return () => obj[0];
      if (keyStr === "get") return (i: number) => obj[i];
      if (keyStr === "set") return (i: number, v: unknown) => { obj[i] = v; };
      if (keyStr === "begin") return () => ({ __iterTarget: obj, kind: "begin" } satisfies IterMarker);
      if (keyStr === "end") return () => ({ __iterTarget: obj, kind: "end" } satisfies IterMarker);
    }
    if (typeof obj === "string") {
      if (keyStr === "equals") return (other: unknown) => obj === other;
      if (keyStr === "empty" || keyStr === "isEmpty") return () => obj.length === 0;
      if (keyStr === "size" || keyStr === "length") {
        // C++ `.size()` & Java `.length()` are zero-arg methods, while JS `.length` is numeric property
        if (!computed && (keyStr === "size" || (this.lang === "java" && keyStr === "length"))) {
          return () => obj.length;
        }
        return keyStr === "size" ? () => obj.length : obj.length;
      }
      if (keyStr === "__cppSubstr") {
        return (pos: number, count?: number) =>
          count === undefined ? obj.slice(pos) : obj.slice(pos, pos + count);
      }
    }

    const raw = (obj as Record<string, unknown>)[keyStr];
    if (typeof raw === "function") {
      // Java `.length()` polyfill when called on JS string via proxy helper
      return raw.bind(obj);
    }
    return raw;
  }

  private evalExpr(
    node: acorn.Expression | acorn.Super | acorn.PrivateIdentifier,
    scope: LexicalScope,
    exprs?: { span: [number, number, number, number]; source: string; value: TaggedPyValue }[]
  ): unknown {
    let val: unknown;
    switch (node.type) {
      case "Literal":
        val = node.value;
        break;
      case "Identifier": {
        const entry = this.lookup(node.name, scope);
        if (!entry) {
          throw new ReferenceError(`'${node.name}' is not defined`);
        }
        val = entry.value;
        break;
      }
      case "ArrayExpression": {
        const out: unknown[] = [];
        for (const el of node.elements) {
          if (!el) {
            out.push(undefined);
          } else if (el.type === "SpreadElement") {
            const sp = this.evalExpr(el.argument, scope);
            if (Array.isArray(sp)) out.push(...sp);
          } else {
            out.push(this.evalExpr(el, scope));
          }
        }
        val = out;
        break;
      }
      case "ObjectExpression": {
        const obj: Record<string, unknown> = {};
        for (const prop of node.properties) {
          if (prop.type === "Property") {
            const key =
              prop.computed
                ? String(this.evalExpr(prop.key as acorn.Expression, scope))
                : prop.key.type === "Identifier"
                  ? prop.key.name
                  : String((prop.key as acorn.Literal).value);
            assertSafeKey(key);
            obj[key] = this.evalExpr(prop.value as acorn.Expression, scope);
          }
        }
        val = obj;
        break;
      }
      case "TemplateLiteral": {
        let out = "";
        for (let i = 0; i < node.quasis.length; i++) {
          out += node.quasis[i]?.value.cooked ?? "";
          if (i < node.expressions.length) {
            out += this.formatPrint(this.evalExpr(node.expressions[i]!, scope));
          }
        }
        val = out;
        break;
      }
      case "BinaryExpression": {
        const l = this.evalExpr(node.left as acorn.Expression, scope) as number;
        const r = this.evalExpr(node.right as acorn.Expression, scope) as number;
        switch (node.operator) {
          case "+": val = (l as unknown as string) + (r as unknown as string); break;
          case "-": val = l - r; break;
          case "*": val = l * r; break;
          case "/": val = l / r; break;
          case "%": val = l % r; break;
          case "**": val = l ** r; break;
          case "==": val = l == r; break;
          case "===": val = l === r; break;
          case "!=": val = l != r; break;
          case "!==": val = l !== r; break;
          case "<": val = l < r; break;
          case "<=": val = l <= r; break;
          case ">": val = l > r; break;
          case ">=": val = l >= r; break;
          case "&": val = l & r; break;
          case "|": val = l | r; break;
          case "^": val = l ^ r; break;
          case "<<": val = l << r; break;
          case ">>": val = l >> r; break;
          case ">>>": val = l >>> r; break;
          case "in": val = typeof r === "object" && r !== null && String(l) in (r as object); break;
          default: val = undefined;
        }
        break;
      }
      case "LogicalExpression": {
        const l = this.evalExpr(node.left, scope);
        if (node.operator === "&&") val = l ? this.evalExpr(node.right, scope) : l;
        else if (node.operator === "||") val = l ? l : this.evalExpr(node.right, scope);
        else val = l ?? this.evalExpr(node.right, scope);
        break;
      }
      case "UnaryExpression": {
        const arg = this.evalExpr(node.argument, scope);
        switch (node.operator) {
          case "!": val = !arg; break;
          case "-": val = -(arg as number); break;
          case "+": val = +(arg as number); break;
          case "typeof": val = typeof arg; break;
          case "~": val = ~(arg as number); break;
          case "void": val = undefined; break;
          default: val = arg;
        }
        break;
      }
      case "UpdateExpression": {
        const cur = Number(this.evalExpr(node.argument as acorn.Expression, scope));
        const next = node.operator === "++" ? cur + 1 : cur - 1;
        this.assignTarget(node.argument as acorn.Pattern, next, scope);
        val = node.prefix ? next : cur;
        break;
      }
      case "AssignmentExpression": {
        const right = this.evalExpr(node.right, scope);
        if (node.operator === "=") {
          val = this.assignTarget(node.left, right, scope);
        } else if (node.operator === "+=") {
          const prev = this.evalExpr(node.left as acorn.Expression, scope);
          val = this.assignTarget(node.left, (prev as number) + (right as number), scope);
        } else {
          const prev = Number(this.evalExpr(node.left as acorn.Expression, scope));
          const rNum = Number(right);
          const next =
            node.operator === "-="
              ? prev - rNum
              : node.operator === "*="
                ? prev * rNum
                : node.operator === "/="
                  ? prev / rNum
                  : node.operator === "%="
                    ? prev % rNum
                    : node.operator === "**="
                      ? prev ** rNum
                      : node.operator === "^="
                        ? prev ^ rNum
                        : node.operator === "&="
                          ? prev & rNum
                          : node.operator === "|="
                            ? prev | rNum
                            : node.operator === "<<="
                              ? prev << rNum
                              : node.operator === ">>="
                                ? prev >> rNum
                                : node.operator === ">>>="
                                  ? prev >>> rNum
                                  : prev;
          val = this.assignTarget(node.left, next, scope);
        }
        break;
      }
      case "ConditionalExpression": {
        val = this.evalExpr(node.test, scope)
          ? this.evalExpr(node.consequent, scope)
          : this.evalExpr(node.alternate, scope);
        break;
      }
      case "MemberExpression": {
        const obj = this.evalExpr(node.object, scope);
        const prop = node.computed
          ? this.evalExpr(node.property, scope)
          : (node.property as acorn.Identifier).name;
        // Handle Java s.length() method invocation cleanly when read inside CallExpression
        val = this.readMember(obj, prop, node.computed);
        break;
      }
      case "CallExpression": {
        // Special handle for Java string.length() where JS string.length is a number
        if (
          node.callee.type === "MemberExpression" &&
          !node.callee.computed &&
          (node.callee.property as acorn.Identifier).name === "length"
        ) {
          const recv = this.evalExpr(node.callee.object, scope);
          if (typeof recv === "string" || Array.isArray(recv)) {
            val = recv.length;
            break;
          }
        }
        const callee = this.evalExpr(node.callee, scope);
        const args: unknown[] = [];
        for (const a of node.arguments) {
          if (a.type === "SpreadElement") {
            const sp = this.evalExpr(a.argument, scope);
            if (Array.isArray(sp)) args.push(...sp);
          } else {
            args.push(this.evalExpr(a, scope));
          }
        }
        const callLine = node.loc?.start.line ?? this.lastKnownLine;
        if (isCallableFn(callee)) {
          val = this.invokeCallable(callee, args, callLine);
        } else if (typeof callee === "function") {
          const bridgedArgs = args.map((a) =>
            isCallableFn(a) ? (...cbArgs: unknown[]) => this.invokeCallable(a, cbArgs, callLine) : a
          );
          val = callee(...bridgedArgs);
        } else {
          throw new TypeError(`${String(callee)} is not a function`);
        }
        break;
      }
      case "NewExpression": {
        const ctor = this.evalExpr(node.callee, scope);
        const args = node.arguments.map((a) => this.evalExpr(a as acorn.Expression, scope));
        if (ctor === Map) {
          const m = new DsaMap();
          const init = args[0];
          if (Array.isArray(init)) {
            for (const pair of init) {
              if (Array.isArray(pair) && pair.length >= 2) m.set(pair[0], pair[1]);
            }
          } else if (init instanceof DsaMap) {
            for (const [k, v] of init.entries()) m.set(k, v);
          } else if (init instanceof Map) {
            for (const [k, v] of init.entries()) m.set(k, v);
          }
          val = m;
        } else if (ctor === Set) {
          const s = new DsaSet();
          const init = args[0];
          if (Array.isArray(init)) {
            for (const item of init) s.add(item);
          } else if (typeof init === "string") {
            for (const ch of init) s.add(ch);
          } else if (init instanceof DsaSet) {
            for (const item of init.values()) s.add(item);
          } else if (init instanceof Set) {
            for (const item of init.values()) s.add(item);
          }
          val = s;
        } else if (ctor === Array) {
          if (args.length === 1 && typeof args[0] === "number" && (args[0] < 0 || args[0] > MAX_ARRAY_LEN || !Number.isFinite(args[0]))) {
            throw new RangeError(`Array length out of sandbox bounds (0..${MAX_ARRAY_LEN})`);
          }
          val = new Array(...(args as number[]));
        } else if (typeof ctor === "function") {
          val = new (ctor as new (...x: unknown[]) => unknown)(...args);
        } else {
          throw new TypeError("Constructor call not supported");
        }
        break;
      }
      case "ArrowFunctionExpression":
      case "FunctionExpression": {
        val = {
          __callable: true,
          name: (node.type === "FunctionExpression" && node.id?.name) || "<lambda>",
          params: node.params,
          body: node.body,
          closure: scope,
          expressionBody: node.body.type !== "BlockStatement",
        } satisfies CallableFn;
        break;
      }
      case "SequenceExpression": {
        for (const e of node.expressions) val = this.evalExpr(e, scope);
        break;
      }
      default:
        val = undefined;
    }

    if (exprs && node.loc && exprs.length < 16) {
      const startL = this.clampLine(node.loc.start.line);
      const endL = this.clampLine(node.loc.end.line);
      const rawLine = this.sourceLines[startL - 1] ?? "";
      const snippet = rawLine.slice(node.loc.start.column, node.loc.end.column).slice(0, 60) || node.type;
      exprs.push({
        span: [startL, node.loc.start.column, endL, node.loc.end.column],
        source: snippet,
        value: this.toTaggedValue(val),
      });
    }

    return val;
  }

  private evalStatement(node: acorn.Statement | acorn.ModuleDeclaration, scope: LexicalScope): void {
    const line = this.clampLine(node.loc?.start.line);
    const stdoutBefore = this.stdout;

    switch (node.type) {
      case "EmptyStatement":
      case "DebuggerStatement":
        return;

      case "FunctionDeclaration": {
        if (node.id?.name) {
          const fn: CallableFn = {
            __callable: true,
            name: node.id.name,
            params: node.params,
            body: node.body,
            closure: scope,
            expressionBody: false,
          };
          this.bindLocal(node.id.name, fn, "let", scope);
        }
        return;
      }

      case "VariableDeclaration": {
        const exprs: { span: [number, number, number, number]; source: string; value: TaggedPyValue }[] = [];
        const varKind = normalizeVarKind(node.kind);
        for (const decl of node.declarations) {
          const val = decl.init ? this.evalExpr(decl.init, scope, exprs) : undefined;
          this.bindPattern(decl.id, val, varKind, scope);
        }
        this.recordStep(line, "step_line", exprs, stdoutBefore);
        return;
      }

      case "ExpressionStatement": {
        const exprs: { span: [number, number, number, number]; source: string; value: TaggedPyValue }[] = [];
        this.evalExpr(node.expression, scope, exprs);
        this.recordStep(line, "step_line", exprs, stdoutBefore);
        return;
      }

      case "BlockStatement": {
        const childScope: LexicalScope = { bindings: new Map(), parent: scope };
        for (const stmt of node.body) {
          this.evalStatement(stmt, childScope);
        }
        return;
      }

      case "ReturnStatement": {
        const exprs: { span: [number, number, number, number]; source: string; value: TaggedPyValue }[] = [];
        const retVal = node.argument ? this.evalExpr(node.argument, scope, exprs) : undefined;
        this.recordStep(line, "return", exprs, stdoutBefore);
        throw new ReturnSignal(retVal);
      }

      case "IfStatement": {
        const exprs: { span: [number, number, number, number]; source: string; value: TaggedPyValue }[] = [];
        const cond = Boolean(this.evalExpr(node.test, scope, exprs));
        this.recordStep(line, "step_line", exprs, stdoutBefore);
        if (cond) {
          this.evalStatement(node.consequent, scope);
        } else if (node.alternate) {
          this.evalStatement(node.alternate, scope);
        }
        return;
      }

      case "ForStatement": {
        const loopScope: LexicalScope = { bindings: new Map(), parent: scope };
        if (node.init) {
          if (node.init.type === "VariableDeclaration") {
            this.evalStatement(node.init, loopScope);
          } else {
            this.evalExpr(node.init, loopScope);
          }
        }
        while (true) {
          if (node.test) {
            const exprs: { span: [number, number, number, number]; source: string; value: TaggedPyValue }[] = [];
            const ok = Boolean(this.evalExpr(node.test, loopScope, exprs));
            this.recordStep(line, "step_line", exprs, this.stdout);
            if (!ok) break;
          } else {
            this.recordStep(line, "step_line", undefined, this.stdout);
          }
          try {
            this.evalStatement(node.body, { bindings: new Map(), parent: loopScope });
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (!(sig instanceof ContinueSignal)) throw sig;
          }
          if (node.update) {
            this.evalExpr(node.update, loopScope);
          }
        }
        return;
      }

      case "ForOfStatement": {
        const iter = this.evalExpr(node.right, scope);
        const items: unknown[] = Array.isArray(iter)
          ? iter
          : typeof iter === "string"
            ? Array.from(iter)
            : iter instanceof DsaMap
              ? iter.keys()
              : iter instanceof Map
                ? Array.from(iter.keys())
                : iter instanceof DsaSet
                  ? iter.values()
                  : iter instanceof Set
                    ? Array.from(iter.values())
                    : [];
        for (const item of items) {
          const iterScope: LexicalScope = { bindings: new Map(), parent: scope };
          if (node.left.type === "VariableDeclaration" && node.left.declarations[0]) {
            this.bindPattern(node.left.declarations[0].id, item, normalizeVarKind(node.left.kind), iterScope);
          } else {
            this.assignTarget(node.left as acorn.Pattern, item, iterScope);
          }
          this.recordStep(line, "step_line", undefined, this.stdout);
          try {
            this.evalStatement(node.body, iterScope);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (!(sig instanceof ContinueSignal)) throw sig;
          }
        }
        return;
      }

      case "ForInStatement": {
        const obj = this.evalExpr(node.right, scope);
        const keys = obj && typeof obj === "object" ? Object.keys(obj) : [];
        for (const k of keys) {
          const iterScope: LexicalScope = { bindings: new Map(), parent: scope };
          if (node.left.type === "VariableDeclaration" && node.left.declarations[0]) {
            this.bindPattern(node.left.declarations[0].id, k, normalizeVarKind(node.left.kind), iterScope);
          } else {
            this.assignTarget(node.left as acorn.Pattern, k, iterScope);
          }
          this.recordStep(line, "step_line", undefined, this.stdout);
          try {
            this.evalStatement(node.body, iterScope);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (!(sig instanceof ContinueSignal)) throw sig;
          }
        }
        return;
      }

      case "WhileStatement": {
        while (true) {
          const exprs: { span: [number, number, number, number]; source: string; value: TaggedPyValue }[] = [];
          const ok = Boolean(this.evalExpr(node.test, scope, exprs));
          this.recordStep(line, "step_line", exprs, this.stdout);
          if (!ok) break;
          try {
            this.evalStatement(node.body, { bindings: new Map(), parent: scope });
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (!(sig instanceof ContinueSignal)) throw sig;
          }
        }
        return;
      }

      case "BreakStatement":
        throw new BreakSignal();

      case "ContinueStatement":
        throw new ContinueSignal();

      case "ThrowStatement": {
        const err = this.evalExpr(node.argument, scope);
        throw err instanceof Error ? err : new Error(String(err));
      }

      default:
        return;
    }
  }

  invokeCallable(fn: CallableFn, args: unknown[], callLine: number): unknown {
    if (this.frames.length >= MAX_CALL_DEPTH) {
      throw new RecursionBudgetError();
    }
    const callScope: LexicalScope = { bindings: new Map(), parent: fn.closure };
    const frameId = `f${this.nextFrameSeq++}`;
    const frame: StackFrame = {
      frameId,
      name: fn.name,
      line: callLine,
      scope: callScope,
      exportedVars: [],
    };
    this.frames.push(frame);
    fn.params.forEach((param, idx) => {
      this.bindPattern(param, args[idx], "let", callScope);
    });
    this.recordStep(callLine, "call");

    try {
      if (fn.expressionBody) {
        return this.evalExpr(fn.body as acorn.Expression, callScope);
      }
      for (const stmt of (fn.body as acorn.BlockStatement).body) {
        this.evalStatement(stmt, callScope);
      }
      return undefined;
    } catch (sig) {
      if (sig instanceof ReturnSignal) {
        return sig.value;
      }
      throw sig;
    } finally {
      this.frames.pop();
      if (this.emittedFrameIds.has(frame.frameId)) {
        this.emittedFrameIds.delete(frame.frameId);
        this.pendingPops.push({ frameId: frame.frameId, name: frame.name, line: this.lastKnownLine });
      }
    }
  }

  run(program: acorn.Program, entryFunction?: string, args?: unknown[]): {
    returnValue: unknown;
    artifact: CompiledEventsArtifact;
    pipelineMeta: PipelineMeta;
  } {
    const parseT0 = performance.now();
    // Hoist FunctionDeclaration
    const modFrame: StackFrame = {
      frameId: "f0",
      name: "<module>",
      line: 1,
      scope: this.globalScope,
      exportedVars: [],
    };
    this.frames.push(modFrame);

    for (const stmt of program.body) {
      if (stmt.type === "FunctionDeclaration" && stmt.id?.name) {
        const fn: CallableFn = {
          __callable: true,
          name: stmt.id.name,
          params: stmt.params,
          body: stmt.body,
          closure: this.globalScope,
          expressionBody: false,
        };
        this.bindLocal(stmt.id.name, fn, "let", this.globalScope);
      }
    }

    let returnValue: unknown = undefined;
    try {
      for (const stmt of program.body) {
        if (stmt.type !== "FunctionDeclaration") {
          this.evalStatement(stmt, this.globalScope);
        }
      }

      if (entryFunction) {
        const entry = this.lookup(entryFunction, this.globalScope);
        if (entry && isCallableFn(entry.value)) {
          returnValue = this.invokeCallable(entry.value, args ?? [], 1);
        } else {
          throw new ReferenceError(
            `Expected function '${entryFunction}' in your ${this.lang.toUpperCase()} code, but it was not found.`
          );
        }
      } else {
        const mainEntry = this.lookup("main", this.globalScope);
        if (mainEntry && isCallableFn(mainEntry.value)) {
          returnValue = this.invokeCallable(mainEntry.value, [], 1);
        }
      }
    } catch (err) {
      if (err instanceof ReturnSignal) {
        returnValue = err.value;
        // Record return cleanly, or check script-level return diagnostic
      } else if (!(err instanceof StepBudgetError)) {
        throw err;
      }
    }

    const compileT1 = performance.now();
    const coNames = Array.from(this.globalScope.bindings.keys())
      .filter((k) => !k.startsWith("__") && k !== "Math" && k !== "JSON" && k !== "Array" && k !== "Map" && k !== "Set" && k !== "Object" && k !== "String" && k !== "Number" && k !== "Boolean")
      .slice(0, 40);

    const pipelineMeta: PipelineMeta = {
      parseMs: Number((compileT1 - parseT0).toFixed(2)),
      compileMs: Number(Math.max(0.1, (compileT1 - parseT0) * 0.4).toFixed(2)),
      astNodeCount: program.body.length * 14 + this.steps.length,
      bytecodeLen: this.originalSource.length,
      coNames,
      coConstsCount: Math.max(1, coNames.length),
    };

    const artifact = CompiledEventsArtifactSchema.parse({
      schemaVersion: 4,
      cleanCode: this.originalSource,
      heapInit: Array.from(this.heapSerialized.entries()),
      keyframes: this.keyframes.slice(0, 120),
      steps: this.steps.slice(0, MAX_STEPS),
      stdout: this.stdout.slice(0, MAX_STDOUT),
      truncatedReason: this.truncatedReason,
      autopsy: null,
      pipelineMeta,
      needInput: null,
    });

    return { returnValue, artifact, pipelineMeta };
  }
}

function buildFriendlyPolyglotAutopsy(
  err: unknown,
  originalSource: string,
  lang: SupportedLanguage
): AutopsyInfo {
  const errObj = err as { name?: string; message?: string; loc?: { line: number; column: number } };
  const rawMessage = errObj?.message ?? String(err);
  const line = errObj?.loc?.line ?? 1;
  const col = errObj?.loc?.column ?? 0;

  if (/return.*outside function/i.test(rawMessage) || (errObj?.name === "SyntaxError" && originalSource.includes("return "))) {
    return {
      exceptionType: "SyntaxError",
      rawMessage,
      line,
      colStart: col,
      colEnd: col + 6,
      localsAtError: [],
      ruleId: "polyglot-top-level-return",
      titlePlain: "'return' is outside any function",
      titleStory: "A messenger tried to deliver an answer with nobody waiting outside",
      whatPlain: `'return' sends a value back from a function. At the top level of a ${lang.toUpperCase()} file (outside 'function' / method braces), there is no caller to return to.`,
      whatStory: "Only inside a boxed function room does a 'return' door exit cleanly with your output.",
      fixPlain: "Wrap your logic inside a named function (e.g. function solve(...) { ... return e; }) or replace top-level return with console.log(...).",
      fixStory: "Build the room first (function solve), compute your result inside it, and return at the end.",
      badExample: "let c = a + 100;\nreturn c;",
      goodExample: "function solve(a) {\n  let c = a + 100;\n  return c;\n}",
      whyWrongPlain: "Top-level scripts only execute top-to-bottom; only functions hand back values with 'return'.",
      whyWrongStory: "There is no caller ticket on the top shelf.",
      alternatives: [
        {
          label: "Wrap in function + call",
          explanation: "Define the function and return the computed answer.",
          code: "function solve(a, b) {\n  const c = a + 100;\n  const d = b * 500;\n  return c + d * 5;\n}",
        },
      ],
    };
  }

  if (errObj?.name === "ReferenceError") {
    return {
      exceptionType: "ReferenceError",
      rawMessage,
      line,
      colStart: col,
      colEnd: col + 10,
      localsAtError: [],
      ruleId: "polyglot-undefined-symbol",
      titlePlain: rawMessage,
      titleStory: "The program asked for a locker tag that hasn't been created yet",
      whatPlain: `${rawMessage}. You used a variable name before declaring it (with let/const) or passing it as a function parameter.`,
      whatStory: "A variable label must exist on the workbench before your expression reads from it.",
      fixPlain: "Check spelling, pass the variable as a parameter, or initialize it with let/const before this line.",
      fixStory: "Create the labeled box on an earlier line before reading inside it.",
      badExample: "let c = a + 100;",
      goodExample: "let a = 10;\nlet c = a + 100;",
      whyWrongPlain: "Undeclared names hold nothing, so arithmetic cannot compute a value.",
      whyWrongStory: "Reading an unwritten box returns nothing to calculate with.",
    };
  }

  return {
    exceptionType: errObj?.name || "RuntimeError",
    rawMessage,
    line: Math.max(1, line),
    colStart: col,
    colEnd: Math.max(col + 1, col + 6),
    localsAtError: [],
    ruleId: "polyglot-runtime-error",
    titlePlain: rawMessage,
    titleStory: `Your ${lang.toUpperCase()} program hit a stop at line ${Math.max(1, line)}`,
    whatPlain: rawMessage,
    whatStory: `Line ${Math.max(1, line)} could not execute cleanly in ${lang.toUpperCase()}.`,
    fixPlain: "Check the highlighted line's brackets, variable names, and function signature.",
    fixStory: "Inspect line " + Math.max(1, line) + " and align syntax with " + lang.toUpperCase() + ".",
  };
}

function untagPolyglotValue(val: unknown): unknown {
  if (val === null || val === undefined || typeof val !== "object") {
    return val;
  }
  if (Array.isArray(val)) {
    return val.map((item) => untagPolyglotValue(item));
  }
  const rec = val as Record<string, unknown>;
  const pyType = rec.__pyType;
  if (typeof pyType === "string") {
    switch (pyType) {
      case "list":
      case "tuple":
      case "set":
        return Array.isArray(rec.items) ? rec.items.map((x) => untagPolyglotValue(x)) : [];
      case "dict": {
        const out: Record<string, unknown> = {};
        if (Array.isArray(rec.entries)) {
          for (const pair of rec.entries) {
            if (Array.isArray(pair) && pair.length >= 2) {
              const k = String(untagPolyglotValue(pair[0]));
              out[k] = untagPolyglotValue(pair[1]);
            }
          }
        }
        return out;
      }
      case "nan":
        return Number.NaN;
      case "inf":
        return Number.POSITIVE_INFINITY;
      case "neg_inf":
        return Number.NEGATIVE_INFINITY;
      case "neg_zero":
        return -0;
      case "bigint": {
        const raw = String(rec.value ?? "0");
        const num = Number(raw);
        return Number.isSafeInteger(num) ? num : raw;
      }
      case "none":
        return null;
      default:
        return rec.value !== undefined ? untagPolyglotValue(rec.value) : null;
    }
  }
  const plainObj: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rec)) {
    plainObj[k] = untagPolyglotValue(v);
  }
  return plainObj;
}

export function tracePolyglotCode(
  code: string,
  language: SupportedLanguage,
  entryFunction?: string | null,
  args: unknown[] = []
): CompiledEventsArtifact {
  const jsSource = preprocessPolyglot(code, language);
  try {
    const ast = acorn.parse(jsSource, {
      ecmaVersion: 2022,
      locations: true,
      allowReturnOutsideFunction: false,
    });
    const interp = new AstInterpreter(code, language);
    const plainArgs = args.map((a) => untagPolyglotValue(a));
    const res = interp.run(ast, entryFunction ?? undefined, plainArgs);
    return res.artifact;
  } catch (err) {
    return CompiledEventsArtifactSchema.parse({
      schemaVersion: 4,
      cleanCode: code,
      heapInit: [],
      keyframes: [],
      steps: [],
      stdout: "",
      truncatedReason: "none",
      autopsy: buildFriendlyPolyglotAutopsy(err, code, language),
      needInput: null,
    });
  }
}

function canonicalSerialize(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalSerialize).join(",")}]`;
  const obj = v as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalSerialize(obj[k])}`).join(",")}}`;
}

function normalizeNested(v: unknown): unknown {
  if (!Array.isArray(v)) return v;
  return v.map(normalizeNested).sort((a, b) => canonicalSerialize(a).localeCompare(canonicalSerialize(b)));
}

function valuesMatch(actual: unknown, expected: unknown, oracleMode: string): boolean {
  if (oracleMode === "unordered_nested" && Array.isArray(actual) && Array.isArray(expected)) {
    return canonicalSerialize(normalizeNested(actual)) === canonicalSerialize(normalizeNested(expected));
  }
  if (oracleMode === "unordered_multiset" && Array.isArray(actual) && Array.isArray(expected)) {
    const aNorm = [...actual].map((x) => canonicalSerialize(x)).sort();
    const bNorm = [...expected].map((x) => canonicalSerialize(x)).sort();
    return aNorm.length === bNorm.length && aNorm.every((v, i) => v === bNorm[i]);
  }
  if (oracleMode === "float_close" && typeof actual === "number" && typeof expected === "number") {
    return Math.abs(actual - expected) <= 1e-5;
  }
  return canonicalSerialize(actual) === canonicalSerialize(expected);
}

export interface PolyglotTestCaseInput {
  id: string;
  input: unknown[];
  expected: unknown;
}

export function runPolyglotTests(
  code: string,
  language: SupportedLanguage,
  entryFunction: string,
  tests: PolyglotTestCaseInput[],
  oracleMode: string
) {
  const jsSource = preprocessPolyglot(code, language);
  const ast = acorn.parse(jsSource, { ecmaVersion: 2022, locations: true });
  const suiteT0 = performance.now();

  return tests.map((tc) => {
    const t0 = performance.now();
    if (t0 - suiteT0 > 3500) {
      return {
        id: tc.id,
        passed: false,
        input: tc.input,
        expected: tc.expected,
        error: "TimeoutError: Cumulative polyglot test suite limit (3500ms) exceeded",
        durationMs: Number((performance.now() - t0).toFixed(2)),
      };
    }
    try {
      const interp = new AstInterpreter(code, language);
      const rawCloned = JSON.parse(JSON.stringify(tc.input)) as unknown[];
      const clonedInputs = rawCloned.map((arg) => untagPolyglotValue(arg));
      const expectedPlain = untagPolyglotValue(tc.expected);
      const res = interp.run(ast, entryFunction, clonedInputs);
      const dt = Number((performance.now() - t0).toFixed(2));
      const passed = valuesMatch(res.returnValue, expectedPlain, oracleMode);
      return {
        id: tc.id,
        passed,
        input: tc.input,
        expected: tc.expected,
        actual: interp.toTaggedValue(res.returnValue),
        durationMs: dt,
      };
    } catch (err) {
      return {
        id: tc.id,
        passed: false,
        input: tc.input,
        expected: tc.expected,
        error: err instanceof Error ? err.message : String(err),
        durationMs: Number((performance.now() - t0).toFixed(2)),
      };
    }
  });
}

export function lintPolyglotCode(code: string, language: SupportedLanguage) {
  const jsSource = preprocessPolyglot(code, language);
  try {
    acorn.parse(jsSource, { ecmaVersion: 2022, locations: true });
    return [] as { line: number; col: number; message: string; severity: "error" | "warning" }[];
  } catch (err) {
    const e = err as { loc?: { line: number; column: number }; message?: string };
    return [
      {
        line: e.loc?.line ?? 1,
        col: e.loc?.column ?? 0,
        message: e.message ?? "Syntax error",
        severity: "error" as const,
      },
    ];
  }
}

export function runPolyglotComplexityProbe(
  code: string,
  language: SupportedLanguage,
  entryFunction: string | null,
  baseArgs: unknown[] = []
): ComplexityProbeResult {
  const jsSource = preprocessPolyglot(code, language);
  const ast = acorn.parse(jsSource, { ecmaVersion: 2022, locations: true });
  const sizes = [8, 16, 32, 64];
  const points: ComplexityProbeResult["points"] = [];

  for (const n of sizes) {
    const scaledArgs = baseArgs.map((rawArg, idx) => {
      const arg = untagPolyglotValue(rawArg);
      if (idx === 0 && Array.isArray(arg)) {
        return Array.from({ length: n }, (_, k) => (k * 7 + 3) % 100);
      }
      if (idx === 0 && typeof arg === "string") {
        return "abcdefghij".repeat(Math.ceil(n / 10)).slice(0, n);
      }
      return arg;
    });
    const interp = new AstInterpreter(code, language);
    const res = interp.run(ast, entryFunction ?? undefined, scaledArgs.length > 0 ? scaledArgs : [Array.from({ length: n }, (_, i) => i), -1]);
    const lastStep = res.artifact.steps[res.artifact.steps.length - 1];
    points.push({
      n,
      ops: res.artifact.steps.length,
      peakBytes: lastStep?.memStats?.peakBytes ?? 0,
    });
  }

  const first = points[0];
  const last = points[points.length - 1];
  const opsRatio = first && last && first.ops > 0 ? last.ops / first.ops : 1;
  const nRatio = first && last && first.n > 0 ? last.n / first.n : 8;

  let detectedTimeClass: ComplexityProbeResult["detectedTimeClass"] = "O(n)";
  if (opsRatio <= 1.6) detectedTimeClass = "O(1)";
  else if (opsRatio <= Math.log2(nRatio) * 2.2) detectedTimeClass = "O(log n)";
  else if (opsRatio <= nRatio * 1.45) detectedTimeClass = "O(n)";
  else if (opsRatio <= nRatio * Math.log2(nRatio) * 1.3) detectedTimeClass = "O(n log n)";
  else detectedTimeClass = "O(n^2)";

  const memRatio = first && last && first.peakBytes > 0 ? last.peakBytes / first.peakBytes : 1;
  const detectedSpaceClass: ComplexityProbeResult["detectedSpaceClass"] =
    memRatio <= 1.5 ? "O(1)" : memRatio <= nRatio * 1.5 ? "O(n)" : "O(n^2)";

  return {
    points,
    detectedTimeClass,
    detectedSpaceClass,
    note: `Measured ${sizes.join(", ")} element workloads in ${language.toUpperCase()} AST stepper.`,
    truncated: false,
  };
}
