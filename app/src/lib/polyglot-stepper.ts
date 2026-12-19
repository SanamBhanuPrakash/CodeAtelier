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
const MAX_REGEX_LEN = 200;

const FORBIDDEN_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
  "__defineGetter__",
  "__defineSetter__",
  "__lookupGetter__",
  "__lookupSetter__",
]);

const DSA_MAP_METHODS = new Set([
  "has",
  "count",
  "containsKey",
  "get",
  "getOrDefault",
  "set",
  "put",
  "delete",
  "erase",
  "clear",
  "keys",
  "keySet",
  "values",
  "entries",
]);

const DSA_SET_METHODS = new Set([
  "has",
  "contains",
  "count",
  "add",
  "insert",
  "delete",
  "erase",
  "remove",
  "clear",
  "values",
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

class UnsupportedSyntaxError extends Error {
  readonly nodeType: string;
  readonly line: number;
  constructor(nodeType: string, line: number, message?: string) {
    super(
      message ??
        `Syntax '${nodeType}' is not supported in the browser AST stepper (line ${line}). Switch to the Tier-2 Native Compiler for full language support.`
    );
    this.name = "UnsupportedSyntaxError";
    this.nodeType = nodeType;
    this.line = line;
  }
}

class ReturnSignal {
  constructor(public readonly value: unknown) {}
}

class BreakSignal {}
class ContinueSignal {}

function isUncatchableError(err: unknown): boolean {
  return (
    err instanceof ReturnSignal ||
    err instanceof BreakSignal ||
    err instanceof ContinueSignal ||
    err instanceof SecurityViolationError ||
    err instanceof StepBudgetError ||
    err instanceof RecursionBudgetError ||
    err instanceof UnsupportedSyntaxError
  );
}

function assertValidArrayLen(len: number): void {
  if (!Number.isFinite(len) || !Number.isInteger(len) || len < 0 || len > MAX_ARRAY_LEN) {
    throw new RangeError(`Array length out of sandbox bounds (0..${MAX_ARRAY_LEN})`);
  }
}

function assertSafeRegExp(pattern: string): void {
  if (pattern.length > MAX_REGEX_LEN) {
    throw new SecurityViolationError("unsafe-regex");
  }
  if (/\\[1-9]/.test(pattern)) {
    throw new SecurityViolationError("unsafe-regex");
  }
  // Collapse escaped tokens and character classes before checking quantifier nesting
  let stripped = "";
  let inCharClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i]!;
    if (ch === "\\") {
      i++;
      stripped += "a";
      continue;
    }
    if (ch === "[" && !inCharClass) {
      inCharClass = true;
      stripped += "c";
      continue;
    }
    if (ch === "]" && inCharClass) {
      inCharClass = false;
      continue;
    }
    if (!inCharClass) stripped += ch;
  }
  // Block adjacent quantifiers (allow single lazy `?` modifier such as `+?`, `*?`, `??`, `{m,n}?`)
  if (/(?:[+*]|\{\d+(?:,\d*)?\})\s*(?:[+*]|\{\d+(?:,\d*)?\})/.test(stripped)) {
    throw new SecurityViolationError("unsafe-regex");
  }
  if (/\?\s*[+*]|\?\s*\{\d/.test(stripped)) {
    throw new SecurityViolationError("unsafe-regex");
  }
  // Block nested quantifiers across arbitrary group depth: (a+)+, ((a)b*)+, (?:a+)*, etc.
  const groupHasQuant: boolean[] = [];
  for (let i = 0; i < stripped.length; i++) {
    const ch = stripped[i]!;
    if (ch === "(") {
      groupHasQuant.push(false);
    } else if (ch === ")") {
      const hasInnerQuant = groupHasQuant.pop() ?? false;
      const rest = stripped.slice(i + 1);
      const isOuterQuant = /^(?:[+*]|\{\d+(?:,\d*)?\})/.test(rest);
      if (hasInnerQuant && isOuterQuant) {
        throw new SecurityViolationError("unsafe-regex");
      }
      if ((hasInnerQuant || isOuterQuant) && groupHasQuant.length > 0) {
        groupHasQuant[groupHasQuant.length - 1] = true;
      }
    } else if (ch === "+" || ch === "*" || (ch === "{" && /^\{\d+(?:,\d*)?\}/.test(stripped.slice(i)))) {
      if (groupHasQuant.length > 0) {
        groupHasQuant[groupHasQuant.length - 1] = true;
      }
    }
  }
  // Extra guard matching non-lazy nested/repeated quantifier patterns
  const withoutLazy = stripped.replace(/([+*?]|\{\d+(?:,\d*)?\})\?(?![+*?{])/g, "$1");
  if (/(\([^()]*[+*][^()]*\)|[+*?])\s*[+*?{]/.test(withoutLazy)) {
    throw new SecurityViolationError("unsafe-regex");
  }
}

class DsaMap {
  readonly #defaultVal: unknown;
  readonly #map = new Map<unknown, unknown>();
  constructor(defaultVal: unknown = undefined) {
    this.#defaultVal = defaultVal;
  }
  get size(): number {
    return this.#map.size;
  }
  has(k: unknown): boolean {
    return this.#map.has(k);
  }
  count(k: unknown): number {
    return this.#map.has(k) ? 1 : 0;
  }
  containsKey(k: unknown): boolean {
    return this.#map.has(k);
  }
  get(k: unknown): unknown {
    return this.#map.has(k) ? this.#map.get(k) : this.#defaultVal;
  }
  getOrDefault(k: unknown, fallback: unknown): unknown {
    return this.#map.has(k) ? this.#map.get(k) : fallback;
  }
  set(k: unknown, v: unknown): this {
    this.#map.set(k, v);
    return this;
  }
  put(k: unknown, v: unknown): unknown {
    const prev = this.#map.get(k);
    this.#map.set(k, v);
    return prev;
  }
  delete(k: unknown): boolean {
    return this.#map.delete(k);
  }
  erase(k: unknown): boolean {
    return this.#map.delete(k);
  }
  clear(): void {
    this.#map.clear();
  }
  keys(): unknown[] {
    return Array.from(this.#map.keys());
  }
  keySet(): unknown[] {
    return Array.from(this.#map.keys());
  }
  values(): unknown[] {
    return Array.from(this.#map.values());
  }
  entries(): [unknown, unknown][] {
    return Array.from(this.#map.entries());
  }
}

class DsaSet {
  readonly #set = new Set<unknown>();
  get size(): number {
    return this.#set.size;
  }
  has(v: unknown): boolean {
    return this.#set.has(v);
  }
  contains(v: unknown): boolean {
    return this.#set.has(v);
  }
  count(v: unknown): number {
    return this.#set.has(v) ? 1 : 0;
  }
  add(v: unknown): this {
    this.#set.add(v);
    return this;
  }
  insert(v: unknown): this {
    this.#set.add(v);
    return this;
  }
  delete(v: unknown): boolean {
    return this.#set.delete(v);
  }
  erase(v: unknown): boolean {
    return this.#set.delete(v);
  }
  remove(v: unknown): boolean {
    return this.#set.delete(v);
  }
  clear(): void {
    this.#set.clear();
  }
  values(): unknown[] {
    return Array.from(this.#set.values());
  }
}

interface IterMarker {
  __iterTarget: unknown[];
  kind: "begin" | "end";
}

interface PreprocessMeta {
  code: string;
  floatVarsByFn: Map<string, Set<string>>;
}

function addFloatVar(map: Map<string, Set<string>>, fnName: string, varName: string): void {
  let set = map.get(fnName);
  if (!set) {
    set = new Set<string>();
    map.set(fnName, set);
  }
  set.add(varName);
}

function makeLitPrefix(source: string): string {
  let prefix = "__CALIT";
  while (source.includes(prefix)) {
    prefix += "X";
  }
  return prefix;
}

interface MaskedLine {
  code: string;
  comment: string;
  literals: string[];
  inBlockComment: boolean;
}

function maskLineLiteralsAndComments(
  line: string,
  prefix: string,
  inBlockCommentInit: boolean,
  opts: { rawBacktick?: boolean; tsTemplate?: boolean } = {}
): MaskedLine {
  const literals: string[] = [];
  let code = "";
  let comment = "";
  let inBlockComment = inBlockCommentInit;
  let i = 0;

  while (i < line.length) {
    const ch = line[i]!;
    const next = line[i + 1];

    if (inBlockComment) {
      const endIdx = line.indexOf("*/", i);
      if (endIdx === -1) {
        comment += line.slice(i);
        i = line.length;
        break;
      }
      comment += line.slice(i, endIdx + 2);
      code += " ";
      inBlockComment = false;
      i = endIdx + 2;
      continue;
    }

    if (ch === "/" && next === "/") {
      comment += line.slice(i);
      break;
    }

    if (ch === "/" && next === "*") {
      const endIdx = line.indexOf("*/", i + 2);
      if (endIdx === -1) {
        inBlockComment = true;
        comment += line.slice(i);
        break;
      }
      // Preserve inline block comment safely as a space token
      code += " ";
      i = endIdx + 2;
      continue;
    }

    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === "\\") {
          j += 2;
          continue;
        }
        if (line[j] === ch) {
          j++;
          break;
        }
        j++;
      }
      const token = `${prefix}${literals.length}__`;
      literals.push(line.slice(i, j));
      code += token;
      i = j;
      continue;
    }

    if (ch === "`" && (opts.rawBacktick || opts.tsTemplate)) {
      if (opts.rawBacktick) {
        const endIdx = line.indexOf("`", i + 1);
        const end = endIdx === -1 ? line.length : endIdx + 1;
        const token = `${prefix}${literals.length}__`;
        literals.push(line.slice(i, end));
        code += token;
        i = end;
        continue;
      }
      // TS template literal: mask static portions only if no interpolation `${` exists on line
      let j = i + 1;
      let hasInterp = false;
      while (j < line.length) {
        if (line[j] === "\\") {
          j += 2;
          continue;
        }
        if (line[j] === "$" && line[j + 1] === "{") {
          hasInterp = true;
          break;
        }
        if (line[j] === "`") {
          j++;
          break;
        }
        j++;
      }
      if (!hasInterp) {
        const token = `${prefix}${literals.length}__`;
        literals.push(line.slice(i, j));
        code += token;
        i = j;
        continue;
      }
    }

    code += ch;
    i++;
  }

  return { code, comment, literals, inBlockComment };
}

function restoreLineLiterals(code: string, literals: string[], prefix: string): string {
  if (literals.length === 0) return code;
  const re = new RegExp(`${prefix}(\\d+)__`, "g");
  return code.replace(re, (_, idx: string) => literals[Number(idx)] ?? "");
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
      // C++/Java typed param: vector<int>& nums, const string& s, int[] nums, int target, readonly int x
      const cleaned = p
        .replace(/\b(?:const|readonly|final)\b/g, "")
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

function stripTsTypeKeywordAssertion(code: string, keyword: "as" | "satisfies"): string {
  const re = new RegExp(`\\s+${keyword}\\s+`, "g");
  let out = "";
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = re.exec(code)) !== null) {
    // Skip `import * as name`
    const before = code.slice(0, match.index);
    if (keyword === "as" && /^\s*import\b/.test(before)) {
      continue;
    }
    const start = match.index;
    let i = match.index + match[0].length;
    if (keyword === "as" && /^const\b/.test(code.slice(i))) {
      out += code.slice(cursor, start);
      i += "const".length;
      cursor = i;
      re.lastIndex = i;
      continue;
    }
    // Consume optional leading `readonly `
    const roMatch = /^readonly\s+/.exec(code.slice(i));
    if (roMatch) i += roMatch[0].length;

    let angle = 0;
    let paren = 0;
    let brace = 0;
    let bracket = 0;
    while (i < code.length) {
      const ch = code[i]!;
      if (ch === "<") {
        // Only treat `<` as generic open when directly following an identifier char (not `x as number < 5`)
        const prev = i > 0 ? code[i - 1]! : "";
        if (/[A-Za-z0-9_$\])]/.test(prev) || angle > 0) {
          angle++;
          i++;
          continue;
        }
        break;
      }
      if (ch === ">" && angle > 0) {
        angle--;
        i++;
        continue;
      }
      if (ch === "(") { paren++; i++; continue; }
      if (ch === ")") {
        if (paren > 0) { paren--; i++; continue; }
        break;
      }
      if (ch === "{") { brace++; i++; continue; }
      if (ch === "}") {
        if (brace > 0) { brace--; i++; continue; }
        break;
      }
      if (ch === "[") { bracket++; i++; continue; }
      if (ch === "]") {
        if (bracket > 0) { bracket--; i++; continue; }
        break;
      }
      if (angle === 0 && paren === 0 && brace === 0 && bracket === 0) {
        if (ch === "," || ch === ";" || ch === "." || ch === "?" || ch === ":") {
          break;
        }
        if (ch === "=" || ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "%" || ch === ">") {
          break;
        }
        if (ch === "!" && (code[i + 1] === "=")) {
          break;
        }
        if ((ch === "&" && code[i + 1] === "&") || (ch === "|" && code[i + 1] === "|")) {
          break;
        }
        if (/\s/.test(ch)) {
          const rest = code.slice(i);
          if (/^\s+(?:[|&](?![|&]))/.test(rest)) {
            i += /^\s+[|&]/.exec(rest)![0].length;
            while (i < code.length && /\s/.test(code[i]!)) i++;
            continue;
          }
          if (/^\s+(?:as|satisfies)\b/.test(rest)) {
            break;
          }
          if (/^\s*(?:[=<>!+\-*/%,;)\]}?:.]|&&|\|\||\?\?)/.test(rest)) {
            break;
          }
          break;
        }
      }
      i++;
    }
    out += code.slice(cursor, start);
    cursor = i;
    re.lastIndex = i;
  }
  out += code.slice(cursor);
  return out;
}

function maskTsNonNullAndGenerics(code: string): string {
  // Remove explicit type assertions like "seen.get(ch)!" without clobbering "!=" / "!==" / "!flag"
  let out = code.replace(/([a-zA-Z0-9_)\]])!(?!=)/g, "$1");
  // Remove new Map<K, V>() or new Set<T>() generic arguments safely
  out = out.replace(/\bnew\s+(Map|Set|Array)\s*<[^>]+>/g, "new $1");
  // Strip `readonly ` modifiers in parameter lists/declarations outside strings/comments
  out = out.replace(/\breadonly\s+(?=[A-Za-z_\[{])/g, "");
  // Strip `satisfies <Type>` then `as const` / `as <Type>` assertions outside strings/comments
  out = stripTsTypeKeywordAssertion(out, "satisfies");
  out = stripTsTypeKeywordAssertion(out, "as");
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
  const litPrefix = makeLitPrefix(source);
  let inBlockComment = false;
  let skippingBlockType = 0;

  return lines
    .map((raw) => {
      const masked = maskLineLiteralsAndComments(raw, litPrefix, inBlockComment, {
        tsTemplate: true,
      });
      inBlockComment = masked.inBlockComment;
      const trimmed = masked.code.trim();
      if (!trimmed) {
        return raw;
      }

      if (skippingBlockType > 0) {
        for (const ch of trimmed) {
          if (ch === "{") skippingBlockType++;
          if (ch === "}") skippingBlockType = Math.max(0, skippingBlockType - 1);
        }
        return `// ${restoreLineLiterals(trimmed, masked.literals, litPrefix)}${masked.comment}`;
      }

      if (/^(?:export\s+)?(?:interface|type)\s+[A-Za-z_]\w*/.test(trimmed)) {
        if (trimmed.includes("{") && !trimmed.includes("}")) {
          skippingBlockType = 1;
        }
        return `// ${restoreLineLiterals(trimmed, masked.literals, litPrefix)}${masked.comment}`;
      }

      let code = masked.code;
      code = stripTsFunctionSignature(code);
      code = stripTsVarAnnotations(code);
      code = stripTsArrowAnnotations(code);
      code = maskTsNonNullAndGenerics(code);
      return restoreLineLiterals(code, masked.literals, litPrefix) + masked.comment;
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

function lookupContainerKind<T extends string>(
  scopes: Map<string, T>[],
  name: string
): T | undefined {
  for (let i = scopes.length - 1; i >= 0; i--) {
    const found = scopes[i]!.get(name);
    if (found) return found;
  }
  return undefined;
}

function hasScopedName(scopes: Set<string>[], name: string): boolean {
  for (let i = scopes.length - 1; i >= 0; i--) {
    if (scopes[i]!.has(name)) return true;
  }
  return false;
}

function extractCommaDeclaredNames(tail: string): string[] {
  const cleaned = tail.replace(/;\s*$/, "").trim();
  const parts = splitTopLevelCommas(cleaned);
  const names: string[] = [];
  for (const part of parts) {
    const m = /^([A-Za-z_]\w*)\b/.exec(part.trim());
    if (m?.[1]) names.push(m[1]);
  }
  return names;
}

function rewriteCppSwapCalls(code: string): string {
  const re = /(^|[;{}]\s*)swap\s*\(/g;
  let out = "";
  let cursor = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    const openIdx = code.indexOf("(", m.index + m[1]!.length);
    const closeIdx = findMatchingDelimiter(code, openIdx, "(", ")");
    if (closeIdx === -1) break;
    const args = splitTopLevelCommas(code.slice(openIdx + 1, closeIdx)).map((s) => s.trim());
    if (args.length === 2 && args[0] && args[1]) {
      out += code.slice(cursor, m.index + m[1]!.length);
      out += `[${args[0]}, ${args[1]}] = [${args[1]}, ${args[0]}]`;
      cursor = closeIdx + 1;
      re.lastIndex = cursor;
    }
  }
  out += code.slice(cursor);
  return out;
}

function rewriteCppFloatCasts(code: string): string {
  return code.replace(
    /\(\s*(?:double|float)\s*\)\s*(\([^()]+\)|[A-Za-z_]\w*(?:\([^()]*\)|\[[^\]]*\])*|\d+(?:\.\d+)?)/g,
    "__toFloat($1)"
  );
}

function rewriteCppContainerCalls(
  code: string,
  containerScopes: Map<string, "stack" | "queue" | "deque">[]
): string {
  return code.replace(
    /(?<![A-Za-z0-9_$.])([A-Za-z_]\w*)\s*\.\s*(top|pop|front|back|push_front|push_back|pop_front|pop_back)\s*\(/g,
    (full, varName: string, method: string) => {
      const kind = lookupContainerKind(containerScopes, varName);
      if (kind === "stack") {
        if (method === "top") return `${varName}.back(`;
        if (method === "pop") return `${varName}.pop(`;
        return full;
      }
      if (kind === "queue") {
        if (method === "front") return `${varName}.__peekFront(`;
        if (method === "back") return `${varName}.back(`;
        if (method === "pop") return `${varName}.shift(`;
        return full;
      }
      if (kind === "deque") {
        if (method === "push_front") return `${varName}.unshift(`;
        if (method === "push_back") return `${varName}.push(`;
        if (method === "pop_front") return `${varName}.shift(`;
        if (method === "pop_back") return `${varName}.pop(`;
        if (method === "front") return `${varName}.__peekFront(`;
        if (method === "back") return `${varName}.back(`;
        return full;
      }
      return full;
    }
  );
}

function preprocessCppWithMeta(source: string): PreprocessMeta {
  const lines = source.split("\n");
  const litPrefix = makeLitPrefix(source);
  const floatVarsByFn = new Map<string, Set<string>>();
  let inBlockComment = false;
  let classBraceDepth = 0;
  let braceDepth = 0;
  let currentFnName = "<global>";
  let fnStartDepth = -1;

  const containerScopes: Map<string, "stack" | "queue" | "deque">[] = [new Map()];
  const mapScopes: Set<string>[] = [new Set()];
  let pendingContainers = new Map<string, "stack" | "queue" | "deque">();
  let pendingMaps = new Set<string>();
  let pendingFloats = new Set<string>();
  let pendingFnName: string | null = null;

  const transformed = lines
    .map((raw) => {
      const masked = maskLineLiteralsAndComments(raw, litPrefix, inBlockComment);
      inBlockComment = masked.inBlockComment;
      let code = masked.code;
      const trimmed = code.trim();

      if (!trimmed) {
        return raw;
      }
      if (
        trimmed.startsWith("#include") ||
        trimmed.startsWith("using namespace") ||
        trimmed === "public:" ||
        trimmed === "private:" ||
        trimmed === "protected:"
      ) {
        return `// ${raw.trim()}`;
      }

      // Safe std:: prefix stripping outside strings/comments
      code = code.replace(
        /\bstd::(vector|unordered_map|unordered_set|map|set|stack|queue|deque|pair|make_pair|string|max|min|abs|sort|reverse|cout|endl|swap)\b/g,
        "$1"
      );

      // Unwrap class Solution { ... }; using masked braces (supports both multi-line and single-line classes)
      let dropLineAsComment = false;
      const preOpens = (code.match(/\{/g) || []).length;
      const preCloses = (code.match(/\}/g) || []).length;
      if (classBraceDepth === 0 && /^class\s+Solution\b/.test(trimmed)) {
        const classOpenIdx = code.indexOf("{");
        if (classOpenIdx !== -1 && code.slice(classOpenIdx + 1).trim().length > 0) {
          const classCloseIdx = findMatchingDelimiter(code, classOpenIdx, "{", "}");
          if (classCloseIdx !== -1) {
            code = code
              .slice(classOpenIdx + 1, classCloseIdx)
              .replace(/^\s*(?:public|private|protected)\s*:\s*/, "");
          } else {
            classBraceDepth = preOpens - preCloses;
            code = code
              .slice(classOpenIdx + 1)
              .replace(/^\s*(?:public|private|protected)\s*:\s*/, "");
          }
        } else {
          classBraceDepth = code.includes("{") ? 1 : -1;
          dropLineAsComment = true;
        }
      } else if (classBraceDepth === -1) {
        if (preOpens > 0) {
          classBraceDepth = preOpens - preCloses;
          if (trimmed === "{") dropLineAsComment = true;
        }
      } else if (classBraceDepth > 0) {
        classBraceDepth += preOpens - preCloses;
        if (classBraceDepth <= 0) {
          classBraceDepth = 0;
          if (/^};?$/.test(trimmed)) {
            dropLineAsComment = true;
          }
        }
      }

      if (dropLineAsComment) {
        for (let k = 0; k < preOpens; k++) {
          braceDepth++;
          containerScopes.push(new Map());
          mapScopes.push(new Set());
        }
        for (let k = 0; k < preCloses; k++) {
          braceDepth = Math.max(0, braceDepth - 1);
          if (containerScopes.length > 1) containerScopes.pop();
          if (mapScopes.length > 1) mapScopes.pop();
          if (fnStartDepth !== -1 && braceDepth < fnStartDepth) {
            currentFnName = "<global>";
            fnStartDepth = -1;
          }
        }
        return `// ${restoreLineLiterals(code.trim(), masked.literals, litPrefix)}${masked.comment}`;
      }

      // Detect function header and inspect params BEFORE stripping types
      const fnMatch =
        /^(\s*)(?:inline\s+|static\s+|virtual\s+|public\s+|private\s+)?(?:(?:unsigned\s+|signed\s+|long\s+)*(?:vector\s*<(?:[^<>]|<[^<>]*>)+>|unordered_map\s*<(?:[^<>]|<[^<>]*>)+>|map\s*<(?:[^<>]|<[^<>]*>)+>|set\s*<(?:[^<>]|<[^<>]*>)+>|stack\s*<(?:[^<>]|<[^<>]*>)+>|queue\s*<(?:[^<>]|<[^<>]*>)+>|deque\s*<(?:[^<>]|<[^<>]*>)+>|pair\s*<[^>]+>|int|long|double|float|bool|string|void|auto|char))\s*[&*]?\s+([A-Za-z_]\w*)\s*\(([^)]*)\)(\s*\{)/.exec(
          code
        );
      if (fnMatch) {
        const fnName = fnMatch[2]!;
        const rawParams = fnMatch[3]!;
        pendingFnName = fnName;
        pendingContainers = new Map();
        pendingMaps = new Set();
        pendingFloats = new Set();
        for (const rawP of splitTopLevelCommas(rawParams)) {
          const p = rawP.trim();
          const cm = /\b(stack|queue|deque)\s*<(?:[^<>]|<[^>]*>)+>\s*[&*]?\s*([A-Za-z_]\w*)$/.exec(p);
          if (cm?.[1] && cm[2]) {
            pendingContainers.set(cm[2], cm[1] as "stack" | "queue" | "deque");
          }
          const mm = /\b(?:unordered_map|map)\s*<(?:[^<>]|<[^>]*>)+>\s*[&*]?\s*([A-Za-z_]\w*)$/.exec(p);
          if (mm?.[1]) pendingMaps.add(mm[1]);
          const fm = /^(?:const\s+)?(?:vector\s*<\s*(?:double|float)\s*>|double|float)\s*[&*]?\s*([A-Za-z_]\w*)$/.exec(p);
          if (fm?.[1]) pendingFloats.add(fm[1]);
        }
        code =
          code.slice(0, fnMatch.index) +
          `${fnMatch[1]}function ${fnName}(${stripParamsTypes(rawParams)})${fnMatch[4]}` +
          code.slice(fnMatch.index + fnMatch[0].length);
      }

      // Advance scope stack BEFORE recording local vars when line opens a new block/function
      const opensCount = (code.match(/\{/g) || []).length;
      const closesCount = (code.match(/\}/g) || []).length;
      // Only treat `{` as pushing scope if not an initializer brace literal like `= {1, 2}`
      const codeNoBraces = code
        .replace(/\breturn\s+\{[^{}]*\}/g, "return []")
        .replace(/=\s*\{[^{};]*\}/g, "= []")
        .replace(/\.push_back\(\s*\{[^{}]*\}\s*\)/g, ".push_back([])")
        .replace(/\bvector\s*<(?:[^<>]|<[^>]*>)+>\s*\{[^{}]*\}/g, "[]");
      const scopeOpens = (codeNoBraces.match(/\{/g) || []).length;
      const scopeCloses = (codeNoBraces.match(/\}/g) || []).length;
      void opensCount;
      void closesCount;

      if (pendingFnName && scopeOpens > 0) {
        currentFnName = pendingFnName;
        fnStartDepth = braceDepth + 1;
        pendingFnName = null;
        for (const fVar of pendingFloats) {
          addFloatVar(floatVarsByFn, currentFnName, fVar);
        }
        braceDepth++;
        containerScopes.push(new Map(pendingContainers));
        mapScopes.push(new Set(pendingMaps));
        pendingContainers = new Map();
        pendingMaps = new Set();
        pendingFloats = new Set();
        for (let k = 1; k < scopeOpens; k++) {
          braceDepth++;
          containerScopes.push(new Map());
          mapScopes.push(new Set());
        }
      } else {
        for (let k = 0; k < scopeOpens; k++) {
          braceDepth++;
          containerScopes.push(new Map());
          mapScopes.push(new Set());
        }
      }

      const activeContainers = containerScopes[containerScopes.length - 1]!;
      const activeMaps = mapScopes[mapScopes.length - 1]!;

      // Track container declarations (stack / queue / deque / map / double / float) before rewriting
      const containerDeclRe =
        /\b(stack|queue|deque)\s*<(?:[^<>]|<[^>]*>)+>\s+([A-Za-z_]\w*)\b/g;
      let cdMatch: RegExpExecArray | null;
      while ((cdMatch = containerDeclRe.exec(code)) !== null) {
        activeContainers.set(cdMatch[2]!, cdMatch[1] as "stack" | "queue" | "deque");
      }
      const mapDeclRe =
        /\b(?:unordered_map|map)\s*<(?:[^<>]|<[^>]*>)+,\s*(?:[^<>]|<[^>]*>)+\s*>\s+([A-Za-z_]\w*)\b/g;
      let mdMatch: RegExpExecArray | null;
      while ((mdMatch = mapDeclRe.exec(code)) !== null) {
        activeMaps.add(mdMatch[1]!);
      }

      // Track double / float variable declarations (including comma lists, multiple per line, and vector<vector<double>>)
      const floatVecRe =
        /\bvector\s*<\s*(?:vector\s*<\s*)?(?:double|float)\s*>?\s*>\s+([A-Za-z_]\w*)\b/g;
      let fvMatch: RegExpExecArray | null;
      while ((fvMatch = floatVecRe.exec(code)) !== null) {
        addFloatVar(floatVarsByFn, currentFnName, fvMatch[1]!);
      }
      const floatDeclRe = /\b(?:const\s+)?(?:double|float)\s*[&*]?\s+([^;]+);/g;
      let fdMatch: RegExpExecArray | null;
      while ((fdMatch = floatDeclRe.exec(code)) !== null) {
        const before = code.slice(0, fdMatch.index);
        const openP = (before.match(/\(/g) || []).length;
        const closeP = (before.match(/\)/g) || []).length;
        if (openP === closeP && fdMatch[1] && !/^\s*\(/.test(fdMatch[1])) {
          for (const name of extractCommaDeclaredNames(fdMatch[1])) {
            addFloatVar(floatVarsByFn, currentFnName, name);
          }
        }
      }
      const floatShortRe =
        /\b(?:const\s+)?(?:double|float)\s*[&*]?\s+([A-Za-z_]\w*)\b(?=\s*(?:=|;|,|$))/g;
      let fsMatch: RegExpExecArray | null;
      while ((fsMatch = floatShortRe.exec(code)) !== null) {
        const before = code.slice(0, fsMatch.index);
        const openP = (before.match(/\(/g) || []).length;
        const closeP = (before.match(/\)/g) || []).length;
        if (openP === closeP) {
          addFloatVar(floatVarsByFn, currentFnName, fsMatch[1]!);
        }
      }

      code = code.replace(/\bNULL\b|\bnullptr\b/g, "null");
      code = rewriteCppFloatCasts(code);

      // Rewrite container method calls PER tracked variable name (NO global .pop() -> .shift()!)
      code = rewriteCppContainerCalls(code, containerScopes);

      // Structured bindings: for (const auto& [k, v] : mp) and auto [a, b] = ...;
      code = code.replace(
        /\bfor\s*\(\s*(?:const\s+)?auto\s*[&*]?\s*\[([^\]]+)\]\s*:\s*([^)]+)\)/g,
        (_, binding: string, iterRaw: string) => {
          const iter = iterRaw.trim();
          if (hasScopedName(mapScopes, iter)) {
            return `for (let [${binding}] of __entries(${iter}))`;
          }
          return `for (let [${binding}] of ${iter})`;
        }
      );
      code = code.replace(
        /\b(?:const\s+)?auto\s*[&*]?\s*\[([^\]]+)\]\s*=/g,
        "let [$1] ="
      );

      // Rewrite stack / queue / deque declarations cleanly (supporting nested template args)
      code = code.replace(
        /\b(?:stack|queue|deque)\s*<(?:[^<>]|<[^>]*>)+>\s+([A-Za-z_]\w*)(?=\s*=)/g,
        "let $1"
      );
      code = code.replace(
        /\b(?:stack|queue|deque)\s*<(?:[^<>]|<[^>]*>)+>\s+([A-Za-z_]\w*)\b/g,
        "let $1 = []"
      );

      // C++ lambdas: [](const auto& a, auto b) { ... } -> (a, b) => { ... }
      code = code.replace(
        /\[[^\]]*\]\s*\(([^)]*)\)\s*(?:->\s*[^{]+)?\{/g,
        (_, params: string) => `(${stripParamsTypes(params)}) => {`
      );

      // Inline C++ vector initializer expressions like `vector<int>{}` or `vector<int>{1, 2}`
      code = code.replace(
        /\bvector\s*<(?:[^<>]|<[^>]*>)+>\s*\{([^{}]*)\}/g,
        (_, inner: string) => `[${inner}]`
      );
      code = code.replace(/\.push_back\(\s*\{([^{}]*)\}\s*\)/g, ".push_back([$1])");

      // Nested vector<vector<int>> dp(rows, vector<int>(cols, val));
      code = code.replace(
        /\bvector\s*<\s*vector\s*<[^>]+>\s*>\s+([A-Za-z_]\w*)\s*\(([^,]+),\s*vector\s*<[^>]+>\s*\(([^,]+),\s*([^)]+)\)\s*\)/g,
        "let $1 = Array.from({ length: $2 }, () => new Array($3).fill($4))"
      );
      code = code.replace(
        /\bvector\s*<\s*vector\s*<[^>]+>\s*>\s+([A-Za-z_]\w*)\s*=\s*\{([^{}]*)\}/g,
        "let $1 = [$2]"
      );
      code = code.replace(
        /\bvector\s*<\s*vector\s*<[^>]+>\s*>\s+([A-Za-z_]\w*)\s*=/g,
        "let $1 ="
      );
      code = code.replace(
        /\bvector\s*<\s*vector\s*<[^>]+>\s*>\s+([A-Za-z_]\w*)(?!\s*=)/g,
        "let $1 = []"
      );

      // C++ pair<T1, T2> and make_pair(a, b)
      code = code.replace(
        /\bpair\s*<(?:[^<>]|<[^>]*>)+>\s+([A-Za-z_]\w*)\s*=\s*\{([^{}]*)\}/g,
        "let $1 = [$2]"
      );
      code = code.replace(
        /\bpair\s*<(?:[^<>]|<[^>]*>)+>\s+([A-Za-z_]\w*)\s*=/g,
        "let $1 ="
      );
      code = code.replace(
        /\bpair\s*<(?:[^<>]|<[^>]*>)+>\s+([A-Za-z_]\w*)(?!\s*=)/g,
        "let $1 = [0, 0]"
      );
      code = code.replace(/\bmake_pair\s*\(([^,()]+),\s*([^()]+)\)/g, "[$1, $2]");

      code = code.replace(/\bINT_MAX\b/g, "2147483647");
      code = code.replace(/\bINT_MIN\b/g, "-2147483648");

      // C++ STL containers
      code = code.replace(
        /\bvector\s*<[^>]+>\s+([A-Za-z_]\w*)\s*\(((?:[^(),]|\([^)]*\))+),\s*((?:[^()]|\([^)]*\))+)\)(?=\s*[;=]|$)/g,
        "let $1 = new Array($2).fill($3)"
      );
      code = code.replace(
        /\bvector\s*<[^>]+>\s+([A-Za-z_]\w*)\s*\(((?:[^()]|\([^)]*\))+)\)(?=\s*[;=]|$)/g,
        "let $1 = new Array($2).fill(0)"
      );
      code = code.replace(
        /\bvector\s*<[^>]+>\s+([A-Za-z_]\w*)\s*=\s*\{([^{}]*)\}/g,
        "let $1 = [$2]"
      );
      code = code.replace(
        /\bvector\s*<[^>]+>\s+([A-Za-z_]\w*)\s*=/g,
        "let $1 ="
      );
      code = code.replace(
        /\bvector\s*<[^>]+>\s+([A-Za-z_]\w*)(?!\s*=)/g,
        "let $1 = []"
      );
      code = code.replace(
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
      code = code.replace(
        /\b(?:unordered_set|set)\s*<(?:[^<>]|<[^>]*>)+>\s+([A-Za-z_]\w*)/g,
        "let $1 = __dsaSet()"
      );

      // cout << a << b << endl; -> C++ stream concatenation without extra commas/spaces
      if (/\bcout\s*<</.test(code)) {
        const semi = code.trimEnd().endsWith(";") ? ";" : "";
        const m = /\bcout\s*<<(.+?)(?:<<\s*endl)?\s*;?\s*$/.exec(code);
        if (m?.[1]) {
          const parts = m[1]
            .split("<<")
            .map((p) => p.trim())
            .filter((p) => p && p !== "endl");
          code = `${code.slice(0, code.indexOf("cout"))}console.log([${parts.join(", ")}].join(""))${semi}`;
        }
      }

      // Range-based for loops: for (auto ch : s) / for (int x : nums) / for (const auto& x : nums)
      code = code.replace(
        /\bfor\s*\(\s*(?:const\s+)?(?:auto|int|long(?:\s+long)?|char|double|float|bool|string)\s*[&*]?\s*([A-Za-z_]\w*)\s*:\s*([^)]+)\)/g,
        "for (let $1 of $2)"
      );

      // Standard for loops: for (int i = 0; ...)
      code = code.replace(
        /\bfor\s*\(\s*(?:int|size_t|long(?:\s+long)?|double|float|auto)\s+/g,
        "for (let "
      );

      // Scalar variable declarations: int left = 0; / double avg = 0; / auto ch = s[right];
      code = code.replace(
        /\b(?:const\s+)?(?:unsigned\s+|long\s+long|long|int|double|float|bool|char|string|auto)\s*[&*]?\s+([A-Za-z_]\w*)\b(?=\s*(=|;|,))/g,
        "let $1"
      );

      // Standalone swap(a, b); -> [a, b] = [b, a];
      code = rewriteCppSwapCalls(code);

      // C++ helpers
      code = code.replace(/\.substr\(/g, ".__cppSubstr(");
      code = convertCppBraceLiterals(code);
      code = code.replace(/\bNULL\b|\bnullptr\b/g, "null");

      // Pop scopes for closing braces
      for (let k = 0; k < scopeCloses; k++) {
        braceDepth = Math.max(0, braceDepth - 1);
        if (containerScopes.length > 1) containerScopes.pop();
        if (mapScopes.length > 1) mapScopes.pop();
        if (fnStartDepth !== -1 && braceDepth < fnStartDepth) {
          currentFnName = "<global>";
          fnStartDepth = -1;
        }
      }

      return restoreLineLiterals(code, masked.literals, litPrefix) + masked.comment;
    })
    .join("\n");

  return { code: transformed, floatVarsByFn };
}

function replaceJavaNewArrays(code: string): string {
  const re = /\bnew\s+(int|long|double|float|boolean|String|char|Object|Integer)\s*\[/g;
  let out = "";
  let cursor = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    const elemType = m[1]!;
    const open1 = code.indexOf("[", m.index);
    const close1 = findMatchingDelimiter(code, open1, "[", "]");
    if (close1 === -1) break;
    const dim1 = code.slice(open1 + 1, close1).trim();
    if (!dim1) {
      // `new T[] { ... }` handled elsewhere
      continue;
    }
    const defVal =
      elemType === "boolean" ? "false" : elemType === "String" ? "null" : "0";

    const after1 = code.slice(close1 + 1);
    const open2Match = /^\s*\[/.exec(after1);
    if (open2Match) {
      const open2 = close1 + 1 + open2Match[0].length - 1;
      const close2 = findMatchingDelimiter(code, open2, "[", "]");
      if (close2 !== -1) {
        const dim2 = code.slice(open2 + 1, close2).trim();
        if (dim2) {
          out += code.slice(cursor, m.index);
          out += `Array.from({ length: ${dim1} }, () => new Array(${dim2}).fill(${defVal}))`;
          cursor = close2 + 1;
          re.lastIndex = cursor;
          continue;
        }
      }
    }

    out += code.slice(cursor, m.index);
    out += `new Array(${dim1}).fill(${defVal})`;
    cursor = close1 + 1;
    re.lastIndex = cursor;
  }
  out += code.slice(cursor);
  return out;
}

function rewriteJavaContainerCalls(
  code: string,
  containerScopes: Map<string, "stack" | "queue">[]
): string {
  return code.replace(
    /(?<![A-Za-z0-9_$.])([A-Za-z_]\w*)\s*\.\s*(peek|pop|push|offer|poll|addFirst|offerFirst|addLast|offerLast|pollFirst|removeFirst|pollLast|removeLast|peekFirst|peekLast)\s*\(/g,
    (full, varName: string, method: string) => {
      const kind = lookupContainerKind(containerScopes, varName);
      if (kind === "stack") {
        if (method === "peek") return `${varName}.back(`;
        if (method === "pop") return `${varName}.pop(`;
        if (method === "push") return `${varName}.push(`;
        return full;
      }
      if (kind === "queue") {
        if (method === "offer" || method === "addLast" || method === "offerLast") {
          return `${varName}.push(`;
        }
        if (method === "poll" || method === "pollFirst" || method === "removeFirst") {
          return `${varName}.shift(`;
        }
        if (method === "peek" || method === "peekFirst") {
          return `${varName}.__peekFront(`;
        }
        if (method === "addFirst" || method === "offerFirst") {
          return `${varName}.unshift(`;
        }
        if (method === "pollLast" || method === "removeLast") {
          return `${varName}.pop(`;
        }
        if (method === "peekLast") {
          return `${varName}.back(`;
        }
        return full;
      }
      return full;
    }
  );
}

function preprocessJavaWithMeta(source: string): PreprocessMeta {
  const lines = source.split("\n");
  const litPrefix = makeLitPrefix(source);
  const floatVarsByFn = new Map<string, Set<string>>();
  let inBlockComment = false;
  let insideSolutionClass = false;
  let classBraceBalance = 0;
  let braceDepth = 0;
  let currentFnName = "<global>";
  let fnStartDepth = -1;

  const containerScopes: Map<string, "stack" | "queue">[] = [new Map()];
  let pendingContainers = new Map<string, "stack" | "queue">();
  let pendingFloats = new Set<string>();
  let pendingFnName: string | null = null;

  const transformed = lines
    .map((raw) => {
      const masked = maskLineLiteralsAndComments(raw, litPrefix, inBlockComment);
      inBlockComment = masked.inBlockComment;
      let code = masked.code;
      const trimmed = code.trim();

      if (!trimmed) {
        return raw;
      }
      if (/^(?:package|import)\s+/.test(trimmed)) {
        return `// ${raw.trim()}`;
      }

      const preOpens = (code.match(/\{/g) || []).length;
      const preCloses = (code.match(/\}/g) || []).length;

      if (!insideSolutionClass && /^(?:public\s+)?class\s+\w+\s*\{?/.test(trimmed)) {
        const classOpenIdx = code.indexOf("{");
        if (classOpenIdx !== -1 && code.slice(classOpenIdx + 1).trim().length > 0) {
          const classCloseIdx = findMatchingDelimiter(code, classOpenIdx, "{", "}");
          if (classCloseIdx !== -1) {
            code = code.slice(classOpenIdx + 1, classCloseIdx);
          } else {
            insideSolutionClass = true;
            classBraceBalance = preOpens - preCloses;
            code = code.slice(classOpenIdx + 1);
            for (let k = 0; k < preOpens - preCloses; k++) {
              braceDepth++;
              containerScopes.push(new Map());
            }
          }
        } else {
          insideSolutionClass = true;
          classBraceBalance = preOpens;
          for (let k = 0; k < preOpens; k++) {
            braceDepth++;
            containerScopes.push(new Map());
          }
          return `// ${restoreLineLiterals(code.trim(), masked.literals, litPrefix)}${masked.comment}`;
        }
      } else if (insideSolutionClass) {
        classBraceBalance += preOpens - preCloses;
        if (classBraceBalance <= 0 && trimmed === "}") {
          insideSolutionClass = false;
          braceDepth = Math.max(0, braceDepth - 1);
          if (containerScopes.length > 1) containerScopes.pop();
          if (fnStartDepth !== -1 && braceDepth < fnStartDepth) {
            currentFnName = "<global>";
            fnStartDepth = -1;
          }
          return `// }${masked.comment}`;
        }
      }

      // Java static main -> function main()
      code = code.replace(
        /\bpublic\s+static\s+void\s+main\s*\([^)]*\)/g,
        () => {
          pendingFnName = "main";
          pendingContainers = new Map();
          pendingFloats = new Set();
          return "function main()";
        }
      );

      // Method declaration inside class (require `{`, exclude control/return keywords)
      code = code.replace(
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
          pendingFnName = fnName;
          pendingContainers = new Map();
          pendingFloats = new Set();
          for (const rawP of splitTopLevelCommas(params)) {
            const p = rawP.trim();
            const cm = /\b(Stack|Queue|Deque|ArrayDeque|LinkedList)\s*(?:<(?:[^<>]|<[^>]*>)+>)?\s+([A-Za-z_]\w*)$/.exec(p);
            if (cm?.[1] && cm[2]) {
              pendingContainers.set(cm[2], cm[1] === "Stack" ? "stack" : "queue");
            }
            const fm = /^(?:final\s+)?(?:double|float)(?:\[\])*\s+([A-Za-z_]\w*)$/.exec(p);
            if (fm?.[1]) pendingFloats.add(fm[1]);
          }
          return `${indent}function ${fnName}(${stripParamsTypes(params)})${tail}`;
        }
      );

      const codeNoArrayInit = code.replace(
        /\bnew\s+(?:int|long|double|float|boolean|String|char|Object|Integer)\[\]\s*\{[^{}]*\}/g,
        "[]"
      );
      const scopeOpens = (codeNoArrayInit.match(/\{/g) || []).length;
      const scopeCloses = (codeNoArrayInit.match(/\}/g) || []).length;

      if (pendingFnName && scopeOpens > 0) {
        currentFnName = pendingFnName;
        fnStartDepth = braceDepth + 1;
        pendingFnName = null;
        for (const fVar of pendingFloats) {
          addFloatVar(floatVarsByFn, currentFnName, fVar);
        }
        braceDepth++;
        containerScopes.push(new Map(pendingContainers));
        pendingContainers = new Map();
        pendingFloats = new Set();
        for (let k = 1; k < scopeOpens; k++) {
          braceDepth++;
          containerScopes.push(new Map());
        }
      } else {
        for (let k = 0; k < scopeOpens; k++) {
          braceDepth++;
          containerScopes.push(new Map());
        }
      }

      const activeContainers = containerScopes[containerScopes.length - 1]!;

      // Track Java Stack / Queue / Deque / ArrayDeque / LinkedList declarations BEFORE stripping types
      const jDeclRe =
        /\b(Stack|Queue|Deque|ArrayDeque|LinkedList)\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)+>)?\s+([A-Za-z_]\w*)\b/g;
      let jdMatch: RegExpExecArray | null;
      while ((jdMatch = jDeclRe.exec(code)) !== null) {
        activeContainers.set(jdMatch[2]!, jdMatch[1] === "Stack" ? "stack" : "queue");
      }
      const varCtorRe =
        /\bvar\s+([A-Za-z_]\w*)\s*=\s*new\s+(Stack|ArrayDeque|LinkedList)\b/g;
      let vcMatch: RegExpExecArray | null;
      while ((vcMatch = varCtorRe.exec(code)) !== null) {
        activeContainers.set(vcMatch[1]!, vcMatch[2] === "Stack" ? "stack" : "queue");
      }

      // Track double / float variable declarations (including comma lists, multiple per line, and double[] arrays)
      const jFloatFullRe = /\b(?:final\s+)?(?:double|float)(?:\[\])*\s+([^;]+);/g;
      let jffMatch: RegExpExecArray | null;
      while ((jffMatch = jFloatFullRe.exec(code)) !== null) {
        const before = code.slice(0, jffMatch.index);
        const openP = (before.match(/\(/g) || []).length;
        const closeP = (before.match(/\)/g) || []).length;
        if (openP === closeP && jffMatch[1] && !/^\s*\(/.test(jffMatch[1])) {
          for (const name of extractCommaDeclaredNames(jffMatch[1])) {
            addFloatVar(floatVarsByFn, currentFnName, name);
          }
        }
      }
      const jFloatShort =
        /\b(?:final\s+)?(?:double|float)(?:\[\])*\s+([A-Za-z_]\w*)\b(?=\s*(?:=|;|,|$))/g;
      let jfMatch: RegExpExecArray | null;
      while ((jfMatch = jFloatShort.exec(code)) !== null) {
        const before = code.slice(0, jfMatch.index);
        const openP = (before.match(/\(/g) || []).length;
        const closeP = (before.match(/\)/g) || []).length;
        if (openP === closeP) {
          addFloatVar(floatVarsByFn, currentFnName, jfMatch[1]!);
        }
      }

      code = rewriteCppFloatCasts(code);

      // Rewrite container methods PER tracked variable name (NO global .peek() -> .back()!)
      code = rewriteJavaContainerCalls(code, containerScopes);

      // Constructors: new HashMap<>() / new HashSet<>() / new ArrayList<>() / new String(chars) / new T[r][c]
      code = code.replace(/\bnew\s+(?:Hash|Tree|LinkedHash)?Map\s*(?:<(?:[^<>]|<[^>]*>)*>)?\s*\(\s*\)/g, "__dsaMap()");
      code = code.replace(/\bnew\s+(?:Hash|Tree|LinkedHash)?Set\s*(?:<(?:[^<>]|<[^>]*>)*>)?\s*\(\s*\)/g, "__dsaSet()");
      code = code.replace(/\bnew\s+(?:ArrayList|LinkedList)\s*(?:<(?:[^<>]|<[^>]*>)*>)?\s*\(\s*\)/g, "[]");
      code = code.replace(/\bnew\s+(?:ArrayList|LinkedList)\s*(?:<(?:[^<>]|<[^>]*>)*>)?\s*\(([^)]+)\)/g, "Array.from($1)");
      code = code.replace(/\bnew\s+String\s*\(\s*([A-Za-z_]\w*)\s*\)/g, '$1.join("")');
      code = code.replace(/\bArrays\.fill\s*\(\s*([^,]+),\s*([^)]+)\)/g, "$1.fill($2)");
      code = code.replace(/\bnew\s+(?:int|long|double|float|boolean|String|char|Object|Integer)\[\]\s*\{([^}]*)\}/g, "[$1]");
      code = replaceJavaNewArrays(code);

      // Local declarations: List<List<Integer>> res = ...; / Queue<Integer> q = ...;
      code = code.replace(
        /\b(?:final\s+)?(?:Map|HashMap|TreeMap|LinkedHashMap|Set|HashSet|TreeSet|LinkedHashSet|List|ArrayList|LinkedList|Queue|Deque|ArrayDeque|Stack)\s*<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)+>\s+([A-Za-z_]\w*)\b/g,
        "let $1"
      );
      code = code.replace(
        /\bnew\s+(?:ArrayDeque|Stack)\s*(?:<(?:[^<>]|<[^>]*>)*>)?\s*\(\s*\)/g,
        "[]"
      );
      code = code.replace(/\.toCharArray\(\)/g, ".split('')");
      code = code.replace(
        /\bfor\s*\(\s*(?:(?:int|long|double|float|boolean|char|String|Integer|Object|var)(?:\[\])*|List\s*<[^>]+>)\s+([A-Za-z_]\w*)\s*:\s*([^)]+)\)/g,
        "for (let $1 of $2)"
      );
      code = code.replace(
        /\b(?:final\s+)?(?:int|long|double|float|boolean|char|String|Object|Integer)\s*(?:\[\])*\s+([A-Za-z_]\w*)\b(?=\s*(=|;|,))/g,
        "let $1"
      );
      code = code.replace(
        /\bfor\s*\(\s*(?:int|long|double|float|char|String|var)\s+/g,
        "for (let "
      );

      code = code.replace(/\bSystem\.out\.println\b/g, "console.log");
      code = code.replace(/\bSystem\.out\.print\b/g, "console.log");
      code = code.replace(/\bInteger\.MAX_VALUE\b/g, "2147483647");
      code = code.replace(/\bInteger\.MIN_VALUE\b/g, "-2147483648");
      code = code.replace(/(\([^()]*\))\s*->/g, (_, params: string) => `(${stripParamsTypes(params.slice(1, -1))}) =>`);
      code = code.replace(/(?<![A-Za-z0-9_])([A-Za-z_]\w*)\s*->/g, "$1 =>");

      for (let k = 0; k < scopeCloses; k++) {
        braceDepth = Math.max(0, braceDepth - 1);
        if (containerScopes.length > 1) containerScopes.pop();
        if (fnStartDepth !== -1 && braceDepth < fnStartDepth) {
          currentFnName = "<global>";
          fnStartDepth = -1;
        }
      }

      return restoreLineLiterals(code, masked.literals, litPrefix) + masked.comment;
    })
    .join("\n");

  return { code: transformed, floatVarsByFn };
}

function replaceGoSliceLiterals(line: string): string {
  const re = /(?:^|[^A-Za-z0-9_])((?:\[\])+(?:int|int64|int32|uint|byte|rune|string|bool|float64|float32)\s*\{)/g;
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

function collectGoParamFloats(paramList: string): Set<string> {
  const out = new Set<string>();
  const parts = splitTopLevelCommas(paramList);
  let pendingNames: string[] = [];
  for (const raw of parts) {
    const p = raw.trim();
    if (!p) continue;
    const m = /^([A-Za-z_]\w*)(?:\s+(.+))?$/.exec(p);
    if (!m) continue;
    pendingNames.push(m[1]!);
    if (m[2]) {
      const typeStr = m[2].trim();
      if (/^(?:\[\])*float(?:64|32)\b/.test(typeStr)) {
        for (const n of pendingNames) out.add(n);
      }
      pendingNames = [];
    }
  }
  return out;
}

function goDefaultForType(elemType: string): string {
  if (elemType === "bool") return "false";
  if (elemType === "string") return '""';
  return "0";
}

function replaceGoMake(code: string): string {
  const re = /\bmake\s*\(/g;
  let out = "";
  let cursor = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    const openIdx = code.indexOf("(", m.index);
    const closeIdx = findMatchingDelimiter(code, openIdx, "(", ")");
    if (closeIdx === -1) break;
    const args = splitTopLevelCommas(code.slice(openIdx + 1, closeIdx)).map((s) => s.trim());
    const typeArg = args[0] ?? "";
    let replacement: string | null = null;

    const mapMatch = /^map\[[^\]]+\]\s*([\[\]A-Za-z0-9_]+)$/.exec(typeArg);
    if (mapMatch?.[1]) {
      const valType = mapMatch[1];
      if (valType.startsWith("[]")) replacement = "__dsaMap(undefined)";
      else replacement = `__dsaMap(${goDefaultForType(valType)})`;
    } else {
      const slice2dMatch = /^\[\]\[\](?:int|int64|int32|uint|byte|rune|string|bool|float64|float32)$/.exec(typeArg);
      const slice1dMatch = /^\[\](int|int64|int32|uint|byte|rune|string|bool|float64|float32)$/.exec(typeArg);
      if (slice2dMatch && args.length >= 2) {
        replacement = `Array.from({ length: ${args[1]} }, () => [])`;
      } else if (slice1dMatch?.[1] && args.length >= 2) {
        // Supports both 2-arg make([]T, len) and 3-arg make([]T, len, cap)
        replacement = `new Array(${args[1]}).fill(${goDefaultForType(slice1dMatch[1])})`;
      }
    }

    if (replacement !== null) {
      out += code.slice(cursor, m.index) + replacement;
      cursor = closeIdx + 1;
      re.lastIndex = cursor;
    }
  }
  out += code.slice(cursor);
  return out;
}

const GO_LVALUE_RE = /^[A-Za-z_]\w*(?:\[[^\]]+\]|\.[A-Za-z_]\w*)*$/;
const GO_RESERVED_LHS = new Set([
  "let",
  "const",
  "var",
  "if",
  "else",
  "for",
  "while",
  "switch",
  "case",
  "return",
  "func",
  "function",
  "break",
  "continue",
]);

function rewriteGoMultiStatement(stmt: string): string {
  const leadWs = /^(\s*)/.exec(stmt)?.[1] ?? "";
  const trailSemi = stmt.trimEnd().endsWith(";") ? ";" : "";
  const body = stmt.trim().replace(/;\s*$/, "");
  if (!body) return stmt;

  // Check multi-var short declaration `a, b := expr1, expr2` or `a, b := fn()`
  const shortIdx = findTopLevelOperator(body, ":=");
  if (shortIdx !== -1) {
    const lhsRaw = body.slice(0, shortIdx).trim();
    const rhsRaw = body.slice(shortIdx + 2).trim();
    const lhsParts = splitTopLevelCommas(lhsRaw).map((p) => p.trim());
    if (
      lhsParts.length >= 2 &&
      lhsParts.every((p) => /^[A-Za-z_]\w*$/.test(p) && !GO_RESERVED_LHS.has(p))
    ) {
      const lhsNorm = lhsParts.map((p) => (p === "_" ? "" : p)).join(", ");
      const rhsParts = splitTopLevelCommas(rhsRaw).map((p) => p.trim());
      if (rhsParts.length > 1) {
        return `${leadWs}let [${lhsNorm}] = [${rhsParts.join(", ")}]${trailSemi}`;
      }
      return `${leadWs}let [${lhsNorm}] = ${rhsRaw}${trailSemi}`;
    }
    return stmt;
  }

  // Check multi-var swap / assignment `a, b = b, a` or `nums[i], nums[j] = nums[j], nums[i]`
  const eqIdx = findTopLevelAssignEq(body);
  if (eqIdx !== -1) {
    const lhsRaw = body.slice(0, eqIdx).trim();
    const rhsRaw = body.slice(eqIdx + 1).trim();
    const lhsParts = splitTopLevelCommas(lhsRaw).map((p) => p.trim());
    if (
      lhsParts.length >= 2 &&
      lhsParts.every((p) => GO_LVALUE_RE.test(p) && !GO_RESERVED_LHS.has(p.split(/[.[]/)[0] ?? ""))
    ) {
      const lhsNorm = lhsParts.map((p) => (p === "_" ? "" : p)).join(", ");
      const rhsParts = splitTopLevelCommas(rhsRaw).map((p) => p.trim());
      if (rhsParts.length > 1) {
        return `${leadWs}[${lhsNorm}] = [${rhsParts.join(", ")}]${trailSemi}`;
      }
      return `${leadWs}[${lhsNorm}] = ${rhsRaw}${trailSemi}`;
    }
  }
  return stmt;
}

function findTopLevelOperator(text: string, op: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth = Math.max(0, depth - 1);
    else if (depth === 0 && text.startsWith(op, i)) return i;
  }
  return -1;
}

function findTopLevelAssignEq(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth = Math.max(0, depth - 1);
    else if (depth === 0 && ch === "=") {
      const prev = i > 0 ? text[i - 1]! : "";
      const next = i + 1 < text.length ? text[i + 1]! : "";
      if (prev === "=" || prev === "!" || prev === "<" || prev === ">" || prev === ":" || next === "=") {
        i++;
        continue;
      }
      return i;
    }
  }
  return -1;
}

function rewriteGoMultiVarsInLine(code: string): string {
  // Handle single-line blocks such as `if (a > b) { a, b = b, a }`
  const inlineBlock = /^(.*\{\s*)([^{}]+?)(\s*\}.*)$/.exec(code);
  if (inlineBlock && !/^\s*let\s/.test(inlineBlock[2]!)) {
    const updated = rewriteGoMultiStatement(inlineBlock[2]!);
    if (updated !== inlineBlock[2]) {
      return `${inlineBlock[1]}${updated};${inlineBlock[3]}`;
    }
  }
  const updated = rewriteGoMultiStatement(code);
  if (updated !== code) {
    const trimmed = updated.trimStart();
    // Guard against JS ASI turning `x := 1\n[a, b] = [b, a]` into `1[a, b] = [b, a]`
    const needsLeadingSemi = trimmed.startsWith("[");
    const withSemi = updated.trimEnd().endsWith(";") ? updated : `${updated};`;
    return needsLeadingSemi ? `;${withSemi}` : withSemi;
  }
  return code;
}

function preprocessGoWithMeta(source: string): PreprocessMeta {
  const lines = source.split("\n");
  const litPrefix = makeLitPrefix(source);
  const floatVarsByFn = new Map<string, Set<string>>();
  let inBlockComment = false;
  let skippingImportBlock = false;
  let braceDepth = 0;
  let currentFnName = "<global>";
  let fnStartDepth = -1;
  let pendingFnName: string | null = null;
  let pendingFloats = new Set<string>();

  const transformed = lines
    .map((raw) => {
      const masked = maskLineLiteralsAndComments(raw, litPrefix, inBlockComment, {
        rawBacktick: true,
      });
      inBlockComment = masked.inBlockComment;
      let code = masked.code;
      const trimmed = code.trim();

      if (!trimmed) {
        return raw;
      }
      if (skippingImportBlock) {
        if (trimmed === ")") skippingImportBlock = false;
        return `// ${raw.trim()}`;
      }
      if (/^package\s+\w+/.test(trimmed)) return `// ${raw.trim()}`;
      if (/^import\s+\($/.test(trimmed)) {
        skippingImportBlock = true;
        return `// ${raw.trim()}`;
      }
      if (/^import\s+/.test(trimmed)) return `// ${raw.trim()}`;

      // Function declarations: func two_sum(nums []int, target int) []int {
      const fnMatch = /^(\s*)func\s+([A-Za-z_]\w*)\s*\(([^)]*)\)[^{]*(\{?)/.exec(code);
      if (fnMatch) {
        const fnName = fnMatch[2]!;
        const rawParams = fnMatch[3]!;
        pendingFnName = fnName;
        pendingFloats = collectGoParamFloats(rawParams);
        code =
          code.slice(0, fnMatch.index) +
          `${fnMatch[1]}function ${fnName}(${stripGoParams(rawParams)}) ${fnMatch[4]}` +
          code.slice(fnMatch.index + fnMatch[0].length);
      }

      // Anonymous function literals: func(a, b []int) int {
      code = code.replace(
        /\bfunc\s*\(([^)]*)\)[^{]*\{/g,
        (_, params: string) => `function(${stripGoParams(params)}) {`
      );

      // Go map check pattern: if prevIdx, ok := seen[need]; ok {  OR  if prev, ok := seen[ch]; ok && prev >= left {
      code = code.replace(
        /\bif\s+([A-Za-z_]\w*)\s*,\s*([A-Za-z_]\w*)\s*:=\s*([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\[([^\]]+)\]\s*;\s*([^{]+)\{/,
        (_, valVar: string, okVar: string, target: string, keyExpr: string, condTail: string) => {
          const decl =
            valVar === "_"
              ? `let ${okVar} = ${target}.has(${keyExpr});`
              : `let ${valVar} = ${target}.get(${keyExpr}), ${okVar} = ${target}.has(${keyExpr});`;
          return `${decl} if ${wrapGoCondParens(condTail)} {`;
        }
      );

      // Two-variable range loops: for i, val := range nums {  |  for _, val := range nums {
      code = code.replace(
        /\bfor\s+([A-Za-z_]\w*)\s*,\s*([A-Za-z_]\w*)\s*:=\s*range\s+([^{]+)\{/,
        (_, idxVar: string, valVar: string, iterExpr: string) => {
          const iter = iterExpr.trim();
          if (idxVar === "_") {
            return `for (let ${valVar} of ${iter}) {`;
          }
          return `for (let [${idxVar}, ${valVar}] of __entries(${iter})) {`;
        }
      );

      // Single-variable range loops: for i := range nums {
      code = code.replace(
        /\bfor\s+([A-Za-z_]\w*)\s*:=\s*range\s+([^{]+)\{/,
        (_, idxVar: string, iterExpr: string) => {
          const iter = iterExpr.trim();
          if (idxVar === "_") {
            return `for (let [] of __entries(${iter})) {`;
          }
          return `for (let [${idxVar}] of __entries(${iter})) {`;
        }
      );

      // C-style Go for loop: for i := 0; i < len(s); i++ {
      code = code.replace(
        /\bfor\s+([^;{]+);([^;{]+);([^{]+)\{/,
        (_, init: string, cond: string, post: string) => {
          const jsInit = rewriteGoMultiStatement(init.trim()).replace(
            /\b([A-Za-z_]\w*)\s*:=/g,
            "let $1 ="
          );
          const jsPost = rewriteGoMultiStatement(post.trim());
          return `for (${jsInit.trim()}; ${cond.trim()}; ${jsPost.trim()}) {`;
        }
      );

      // Go while-style for: only rewrite `for cond {` when NOT already `for (...`
      code = code.replace(
        /\bfor\s+(?!\()([^;{]+)\{/,
        (_, cond: string) => `while ${wrapGoCondParens(cond)} {`
      );

      // Unparenthesized if / else if
      code = wrapGoIfConds(code);

      // Track brace depth for function-scoped float64/float32 variables (excluding slice literals)
      const codeForBraces = replaceGoSliceLiterals(code);
      const opensCount = (codeForBraces.match(/\{/g) || []).length;
      const closesCount = (codeForBraces.match(/\}/g) || []).length;
      if (pendingFnName && opensCount > 0) {
        currentFnName = pendingFnName;
        fnStartDepth = braceDepth + 1;
        pendingFnName = null;
        for (const fVar of pendingFloats) {
          addFloatVar(floatVarsByFn, currentFnName, fVar);
        }
        pendingFloats = new Set();
      }
      braceDepth += opensCount;

      // Track `var x float64 = ...` / `var a, b float32 = ...`
      const varFloatMatch = /\bvar\s+([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s+(?:\[\])*float(?:64|32)\b/.exec(code);
      if (varFloatMatch?.[1]) {
        for (const name of varFloatMatch[1].split(",").map((s) => s.trim()).filter(Boolean)) {
          addFloatVar(floatVarsByFn, currentFnName, name);
        }
      }

      // Map / Slice constructors (balanced-paren supporting 2-arg & 3-arg make)
      code = replaceGoMake(code);
      code = code.replace(/\bstring\(([^)]+)\)/g, "String($1)");
      code = code.replace(/\b(?:float64|float32)\s*\(/g, "__toFloat(");
      code = code.replace(/\bdelete\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/g, "$1.delete($2)");
      code = replaceGoSliceLiterals(code);
      // Go slice spread: path... -> ...path
      code = code.replace(/\b([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\.\.\./g, "...$1");

      // Multi-variable short declarations and swaps BEFORE single-var `:=`
      code = rewriteGoMultiVarsInLine(code);

      // Single-variable short declaration: x := expr
      code = code.replace(/\b([A-Za-z_]\w*)\s*:=\s*/g, "let $1 = ");
      code = code.replace(/\bvar\s+([A-Za-z_]\w*)\s+[^\n=]+=/g, "let $1 =");

      // Slice indexing s[a:b], s[:k], s[a:], s[:] -> __slice(...)
      code = replaceGoSlices(code);

      code = code.replace(/\bfmt\.Println\b/g, "console.log");
      code = code.replace(/\bfmt\.Printf\b/g, "console.log");
      code = code.replace(/\bnil\b/g, "null");
      code = code.replace(/\bappend\(/g, "__goAppend(");

      braceDepth = Math.max(0, braceDepth - closesCount);
      if (fnStartDepth !== -1 && braceDepth < fnStartDepth) {
        currentFnName = "<global>";
        fnStartDepth = -1;
      }

      return restoreLineLiterals(code, masked.literals, litPrefix) + masked.comment;
    })
    .join("\n");

  return { code: transformed, floatVarsByFn };
}

function preprocessWithMeta(code: string, lang: SupportedLanguage): PreprocessMeta {
  switch (lang) {
    case "javascript":
      return { code, floatVarsByFn: new Map() };
    case "typescript":
      return { code: preprocessTypeScript(code), floatVarsByFn: new Map() };
    case "cpp":
      return preprocessCppWithMeta(code);
    case "java":
      return preprocessJavaWithMeta(code);
    case "go":
      return preprocessGoWithMeta(code);
    default:
      return { code, floatVarsByFn: new Map() };
  }
}

export function preprocessPolyglot(code: string, lang: SupportedLanguage): string {
  return preprocessWithMeta(code, lang).code;
}

const SAFE_ERROR = Object.freeze((msg?: unknown): Error => {
  return new Error(msg === undefined ? "" : String(msg));
});

const SAFE_ARRAY = Object.freeze(
  Object.assign(
    (...args: unknown[]): unknown[] => {
      if (args.length === 1 && typeof args[0] === "number") {
        assertValidArrayLen(args[0]);
        return new Array(args[0]);
      }
      if (args.length > MAX_ARRAY_LEN) {
        throw new RangeError(`Array length out of sandbox bounds (0..${MAX_ARRAY_LEN})`);
      }
      return new Array(...args);
    },
    {
      isArray: Array.isArray,
      of: (...items: unknown[]): unknown[] => {
        if (items.length > MAX_ARRAY_LEN) {
          throw new RangeError(`Array length out of sandbox bounds (0..${MAX_ARRAY_LEN})`);
        }
        return Array.of(...items);
      },
      from: (src: unknown, mapFn?: (v: unknown, k: number) => unknown): unknown[] => {
        if (src && typeof src === "object" && "length" in src) {
          const len = Number((src as { length: unknown }).length);
          if (!Number.isNaN(len) && (!Number.isFinite(len) || len < 0 || len > MAX_ARRAY_LEN)) {
            throw new RangeError(`Array length out of sandbox bounds (0..${MAX_ARRAY_LEN})`);
          }
        }
        if (typeof src === "string") assertValidArrayLen(src.length);
        if (src instanceof DsaSet || src instanceof Set) assertValidArrayLen(src.size);
        if (src instanceof DsaMap || src instanceof Map) assertValidArrayLen(src.size);
        const iterable =
          src instanceof DsaMap ? src.entries() : src instanceof DsaSet ? src.values() : src;
        return mapFn
          ? Array.from(iterable as ArrayLike<unknown>, mapFn)
          : Array.from(iterable as ArrayLike<unknown>);
      },
    }
  )
);

const SAFE_REGEXP = function (pattern: unknown, flags?: unknown): RegExp {
  const pat = pattern instanceof RegExp ? pattern.source : String(pattern ?? "");
  const fl = flags !== undefined ? String(flags) : pattern instanceof RegExp ? pattern.flags : "";
  assertSafeRegExp(pat);
  return new RegExp(pat, fl);
};

interface LexicalScope {
  bindings: Map<string, { value: unknown; kind: "var" | "let" | "const"; isFloat?: boolean }>;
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

  constructor(
    private readonly originalSource: string,
    private readonly lang: SupportedLanguage,
    private readonly floatVarsByFn: Map<string, Set<string>> = new Map()
  ) {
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
    bind("Array", SAFE_ARRAY);
    bind("RegExp", SAFE_REGEXP);
    bind("Error", SAFE_ERROR);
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
    bind("__toFloat", (x: unknown) => Number(x));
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
        if (Array.isArray(arr)) {
          arr.sort((x, y) =>
            typeof x === "number" && typeof y === "number"
              ? x - y
              : String(x).localeCompare(String(y))
          );
        }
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
      const locals = this.snapshotLocals(f).slice(0, 64);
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
      if (heapDeltas.length >= 128) break;
      const prev = prevHeap.get(id);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(val)) {
        heapDeltas.push({ op: "set", objId: id, value: val });
      }
    }

    const approxBytes = this.heapSerialized.size * 64 + this.frames.length * 48;
    if (approxBytes > this.peakBytes) this.peakBytes = approxBytes;

    const stepNum = this.steps.length;
    const stdoutDelta = this.stdout.slice(stdoutBefore.length, stdoutBefore.length + 16_384);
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
        stdoutSoFar: this.stdout.slice(0, 65_536),
        frames: this.frames.map((f) => ({
          frameId: f.frameId,
          name: f.name,
          line: f.line,
          locals: this.snapshotLocals(f).slice(0, 64),
        })),
        heap: Array.from(this.heapSerialized.entries()).slice(0, 500),
      });
    }
  }

  private isDeclaredFloat(name: string): boolean {
    const active = this.frames[this.frames.length - 1];
    const fnKey = active && active.name !== "<module>" ? active.name : "<global>";
    return this.floatVarsByFn.get(fnKey)?.has(name) ?? false;
  }

  private exprIsFloat(node: acorn.Node, scope: LexicalScope): boolean {
    switch (node.type) {
      case "Literal": {
        const lit = node as acorn.Literal;
        return typeof lit.value === "number" && typeof lit.raw === "string" && /[.eE]/.test(lit.raw);
      }
      case "Identifier": {
        const id = node as acorn.Identifier;
        const entry = this.lookup(id.name, scope);
        if (entry?.isFloat) return true;
        return this.isDeclaredFloat(id.name);
      }
      case "MemberExpression": {
        const mem = node as acorn.MemberExpression;
        if (mem.computed && mem.object.type === "Identifier") {
          const entry = this.lookup(mem.object.name, scope);
          if (entry?.isFloat) return true;
          return this.isDeclaredFloat(mem.object.name);
        }
        return false;
      }
      case "CallExpression": {
        const call = node as acorn.CallExpression;
        if (call.callee.type === "Identifier") {
          const name = call.callee.name;
          if (name === "__toFloat" || name === "sqrt" || name === "pow" || name === "parseFloat") {
            return true;
          }
          if (name === "max" || name === "min" || name === "abs") {
            return call.arguments.some((a) => this.exprIsFloat(a, scope));
          }
        }
        if (
          call.callee.type === "MemberExpression" &&
          !call.callee.computed &&
          call.callee.object.type === "Identifier" &&
          call.callee.object.name === "Math"
        ) {
          const prop = (call.callee.property as acorn.Identifier).name;
          if (
            prop === "sqrt" ||
            prop === "pow" ||
            prop === "log2" ||
            prop === "log10" ||
            prop === "sin" ||
            prop === "cos"
          ) {
            return true;
          }
          if (prop === "max" || prop === "min" || prop === "abs") {
            return call.arguments.some((a) => this.exprIsFloat(a, scope));
          }
        }
        return false;
      }
      case "BinaryExpression": {
        const bin = node as acorn.BinaryExpression;
        if (["+", "-", "*", "/", "%", "**"].includes(bin.operator)) {
          return this.exprIsFloat(bin.left, scope) || this.exprIsFloat(bin.right, scope);
        }
        return false;
      }
      case "UnaryExpression": {
        const un = node as acorn.UnaryExpression;
        return (un.operator === "-" || un.operator === "+") && this.exprIsFloat(un.argument, scope);
      }
      case "ConditionalExpression": {
        const cond = node as acorn.ConditionalExpression;
        return this.exprIsFloat(cond.consequent, scope) || this.exprIsFloat(cond.alternate, scope);
      }
      case "ChainExpression": {
        return this.exprIsFloat((node as acorn.ChainExpression).expression, scope);
      }
      case "SequenceExpression": {
        const exprs = (node as acorn.SequenceExpression).expressions;
        return exprs.length > 0 ? this.exprIsFloat(exprs[exprs.length - 1]!, scope) : false;
      }
      case "AssignmentExpression": {
        return this.exprIsFloat((node as acorn.AssignmentExpression).right, scope);
      }
      default:
        return false;
    }
  }

  private lookup(
    name: string,
    scope: LexicalScope
  ): { value: unknown; kind: string; isFloat?: boolean } | null {
    let cur: LexicalScope | null = scope;
    while (cur) {
      const entry = cur.bindings.get(name);
      if (entry) return entry;
      cur = cur.parent;
    }
    return null;
  }

  private setExistingOrBind(
    name: string,
    val: unknown,
    scope: LexicalScope,
    isFloatHint = false
  ): void {
    let cur: LexicalScope | null = scope;
    while (cur) {
      const entry = cur.bindings.get(name);
      if (entry) {
        if (entry.kind === "const") {
          throw new TypeError(`Assignment to constant variable '${name}'`);
        }
        entry.value = val;
        if (isFloatHint || this.isDeclaredFloat(name)) {
          entry.isFloat = true;
        }
        return;
      }
      cur = cur.parent;
    }
    // Implicit bind in top frame
    const active = this.frames[this.frames.length - 1];
    const isFloat = isFloatHint || this.isDeclaredFloat(name);
    scope.bindings.set(name, { value: val, kind: "let", ...(isFloat ? { isFloat: true } : {}) });
    if (active && !active.exportedVars.includes(name)) active.exportedVars.push(name);
  }

  private bindLocal(
    name: string,
    val: unknown,
    kind: "var" | "let" | "const",
    scope: LexicalScope,
    isFloatHint = false
  ): void {
    const isFloat = isFloatHint || this.isDeclaredFloat(name);
    scope.bindings.set(name, { value: val, kind, ...(isFloat ? { isFloat: true } : {}) });
    const active = this.frames[this.frames.length - 1];
    if (active && !active.exportedVars.includes(name)) {
      active.exportedVars.push(name);
    }
  }

  private resolvePatternPropertyKey(prop: acorn.AssignmentProperty, scope: LexicalScope): string {
    let keyStr: string;
    if (prop.computed) {
      keyStr = String(this.evalExpr(prop.key as acorn.Expression, scope));
    } else if (prop.key.type === "Identifier") {
      keyStr = prop.key.name;
    } else if (prop.key.type === "Literal") {
      keyStr = String(prop.key.value);
    } else {
      throw new UnsupportedSyntaxError(prop.key.type, this.clampLine(prop.key.loc?.start.line));
    }
    assertSafeKey(keyStr);
    return keyStr;
  }

  private toIterableElements(val: unknown): unknown[] {
    if (Array.isArray(val)) return val.slice();
    if (typeof val === "string") return Array.from(val);
    if (val instanceof DsaMap) return val.entries();
    if (val instanceof Map) return Array.from(val.entries());
    if (val instanceof DsaSet) return val.values();
    if (val instanceof Set) return Array.from(val.values());
    throw new TypeError("Value is not iterable for array destructuring");
  }

  private bindPattern(
    pattern: acorn.Pattern,
    val: unknown,
    kind: "var" | "let" | "const",
    scope: LexicalScope,
    isFloatHint = false,
    initNode?: acorn.Expression | null
  ): void {
    if (pattern.type === "Identifier") {
      this.bindLocal(pattern.name, val, kind, scope, isFloatHint);
      return;
    }
    if (pattern.type === "ArrayPattern") {
      const arr = this.toIterableElements(val);
      const initElems = initNode?.type === "ArrayExpression" ? initNode.elements : null;
      pattern.elements.forEach((el, idx) => {
        if (!el) return;
        if (el.type === "RestElement") {
          this.bindPattern(el.argument, arr.slice(idx), kind, scope);
        } else {
          const elemInit = initElems?.[idx] && initElems[idx]!.type !== "SpreadElement"
            ? (initElems[idx] as acorn.Expression)
            : null;
          const elemIsFloat = elemInit ? this.exprIsFloat(elemInit, scope) : false;
          this.bindPattern(el, arr[idx], kind, scope, elemIsFloat, elemInit);
        }
      });
      return;
    }
    if (pattern.type === "ObjectPattern") {
      if (val === null || val === undefined || typeof val !== "object") {
        throw new TypeError("Cannot destructure property of null, undefined, or primitive");
      }
      const obj = val as Record<string, unknown>;
      const usedKeys = new Set<string>();
      for (const prop of pattern.properties) {
        if (prop.type === "RestElement") {
          const restObj: Record<string, unknown> = Object.create(null);
          for (const k of Object.keys(obj)) {
            if (!usedKeys.has(k) && !FORBIDDEN_KEYS.has(k)) {
              restObj[k] = obj[k];
            }
          }
          this.bindPattern(prop.argument, restObj, kind, scope);
        } else if (prop.type === "Property") {
          const keyStr = this.resolvePatternPropertyKey(prop, scope);
          usedKeys.add(keyStr);
          const propVal = this.readMember(obj, keyStr, true);
          this.bindPattern(prop.value, propVal, kind, scope);
        }
      }
      return;
    }
    if (pattern.type === "AssignmentPattern") {
      const resolved = val !== undefined ? val : this.evalExpr(pattern.right, scope);
      const defIsFloat = val === undefined ? this.exprIsFloat(pattern.right, scope) : isFloatHint;
      this.bindPattern(pattern.left, resolved, kind, scope, defIsFloat, val === undefined ? pattern.right : initNode);
      return;
    }
    if (pattern.type === "RestElement") {
      this.bindPattern(pattern.argument, val, kind, scope);
      return;
    }
    throw new UnsupportedSyntaxError(pattern.type, this.clampLine(pattern.loc?.start.line));
  }

  private writeMember(obj: unknown, prop: unknown, val: unknown): void {
    const keyStr = String(prop);
    assertSafeKey(keyStr);
    if (obj instanceof DsaMap) {
      obj.set(prop, val);
    } else if (obj instanceof Map) {
      obj.set(prop, val);
    } else if (obj instanceof DsaSet || obj instanceof Set) {
      throw new TypeError("Cannot assign properties on Set container");
    } else if (obj && typeof obj === "object") {
      if (Array.isArray(obj) && keyStr === "length") {
        assertValidArrayLen(Number(val));
      }
      (obj as Record<string, unknown>)[keyStr] = val;
    }
  }

  private assignTarget(
    left: acorn.Pattern | acorn.Expression,
    val: unknown,
    scope: LexicalScope,
    isFloatHint = false
  ): unknown {
    if (left.type === "Identifier") {
      this.setExistingOrBind(left.name, val, scope, isFloatHint);
      return val;
    }
    if (left.type === "MemberExpression") {
      const obj = this.evalExpr(left.object, scope);
      const prop = left.computed
        ? this.evalExpr(left.property, scope)
        : (left.property as acorn.Identifier).name;
      this.writeMember(obj, prop, val);
      return val;
    }
    if (left.type === "ArrayPattern") {
      const arr = this.toIterableElements(val);
      left.elements.forEach((el, idx) => {
        if (!el) return;
        if (el.type === "RestElement") {
          this.assignTarget(el.argument, arr.slice(idx), scope);
        } else {
          this.assignTarget(el, arr[idx], scope);
        }
      });
      return val;
    }
    if (left.type === "ObjectPattern") {
      if (val === null || val === undefined || typeof val !== "object") {
        throw new TypeError("Cannot destructure property of null, undefined, or primitive");
      }
      const obj = val as Record<string, unknown>;
      const usedKeys = new Set<string>();
      for (const prop of left.properties) {
        if (prop.type === "RestElement") {
          const restObj: Record<string, unknown> = Object.create(null);
          for (const k of Object.keys(obj)) {
            if (!usedKeys.has(k) && !FORBIDDEN_KEYS.has(k)) {
              restObj[k] = obj[k];
            }
          }
          this.assignTarget(prop.argument, restObj, scope);
        } else if (prop.type === "Property") {
          const keyStr = this.resolvePatternPropertyKey(prop, scope);
          usedKeys.add(keyStr);
          const propVal = this.readMember(obj, keyStr, true);
          this.assignTarget(prop.value, propVal, scope);
        }
      }
      return val;
    }
    if (left.type === "AssignmentPattern") {
      const resolved = val !== undefined ? val : this.evalExpr(left.right, scope);
      const defIsFloat = val === undefined ? this.exprIsFloat(left.right, scope) : isFloatHint;
      this.assignTarget(left.left, resolved, scope, defIsFloat);
      return val;
    }
    throw new UnsupportedSyntaxError(left.type, this.clampLine(left.loc?.start.line));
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
        if (keyStr === "map" || keyStr === "defaultVal") return undefined;
        if (DSA_MAP_METHODS.has(keyStr)) {
          const fn = (obj as unknown as Record<string, unknown>)[keyStr];
          if (typeof fn === "function") return fn.bind(obj);
        }
      }
      return obj.get(prop);
    }
    if (obj instanceof DsaSet) {
      if (!computed) {
        if (keyStr === "size") return obj.size;
        if (DSA_SET_METHODS.has(keyStr)) {
          const fn = (obj as unknown as Record<string, unknown>)[keyStr];
          if (typeof fn === "function") return fn.bind(obj);
        }
      }
      return undefined;
    }
    if (obj instanceof Map) {
      if (keyStr === "size") return obj.size;
      if (keyStr === "containsKey") return (k: unknown) => obj.has(k);
      if (keyStr === "getOrDefault") return (k: unknown, d: unknown) => (obj.has(k) ? obj.get(k) : d);
      if (keyStr === "put") return (k: unknown, v: unknown) => { const p = obj.get(k); obj.set(k, v); return p; };
      if (keyStr === "has" || keyStr === "get" || keyStr === "set" || keyStr === "delete" || keyStr === "clear" || keyStr === "keys" || keyStr === "values" || keyStr === "entries") {
        const bound = (obj as unknown as Record<string, unknown>)[keyStr];
        if (typeof bound === "function") return bound.bind(obj);
      }
      return undefined;
    }
    if (obj instanceof Set) {
      if (keyStr === "size") return obj.size;
      if (keyStr === "contains") return (v: unknown) => obj.has(v);
      if (keyStr === "has" || keyStr === "add" || keyStr === "delete" || keyStr === "clear" || keyStr === "values") {
        const bound = (obj as unknown as Record<string, unknown>)[keyStr];
        if (typeof bound === "function") return bound.bind(obj);
      }
      return undefined;
    }
    if (Array.isArray(obj)) {
      if (keyStr === "size") return () => obj.length;
      if (keyStr === "push_back" || keyStr === "add") {
        return (...args: unknown[]) => {
          if (obj.length + args.length > MAX_ARRAY_LEN) {
            throw new RangeError(`Array length out of sandbox bounds (0..${MAX_ARRAY_LEN})`);
          }
          return obj.push(...args);
        };
      }
      if (keyStr === "push" || keyStr === "unshift") {
        return (...args: unknown[]) => {
          if (obj.length + args.length > MAX_ARRAY_LEN) {
            throw new RangeError(`Array length out of sandbox bounds (0..${MAX_ARRAY_LEN})`);
          }
          return obj[keyStr](...args);
        };
      }
      if (keyStr === "fill") {
        return (...args: unknown[]) => {
          assertValidArrayLen(obj.length);
          return obj.fill(...(args as [unknown, number?, number?]));
        };
      }
      if (keyStr === "concat") {
        return (...args: unknown[]) => {
          let total = obj.length;
          for (const a of args) total += Array.isArray(a) ? a.length : 1;
          assertValidArrayLen(total);
          return obj.concat(...args);
        };
      }
      if (keyStr === "pop_back") return () => obj.pop();
      if (keyStr === "empty" || keyStr === "isEmpty") return () => obj.length === 0;
      if (keyStr === "contains") return (x: unknown) => obj.includes(x);
      if (keyStr === "back") return () => obj[obj.length - 1];
      if (keyStr === "front" || keyStr === "__peekFront") return () => obj[0];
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
      if (keyStr === "repeat") {
        return (n: unknown) => {
          const count = Number(n);
          if (!Number.isFinite(count) || !Number.isInteger(count) || count < 0 || obj.length * count > MAX_ARRAY_LEN) {
            throw new RangeError(`String repeat length out of sandbox bounds (0..${MAX_ARRAY_LEN})`);
          }
          return obj.repeat(count);
        };
      }
      if (keyStr === "match" || keyStr === "search") {
        return (pattern: unknown) => {
          if (pattern instanceof RegExp) assertSafeRegExp(pattern.source);
          else if (typeof pattern === "string") assertSafeRegExp(pattern);
          return keyStr === "match"
            ? obj.match(pattern as RegExp | string)
            : obj.search(pattern as RegExp | string);
        };
      }
      if (keyStr === "replace" || keyStr === "replaceAll") {
        return (pattern: unknown, replacement: unknown) => {
          if (pattern instanceof RegExp) assertSafeRegExp(pattern.source);
          return keyStr === "replace"
            ? obj.replace(pattern as RegExp | string, replacement as string)
            : obj.replaceAll(pattern as RegExp | string, replacement as string);
        };
      }
      if (keyStr === "split") {
        return (sep: unknown, limit?: number) => {
          if (sep instanceof RegExp) assertSafeRegExp(sep.source);
          return obj.split(sep as RegExp | string, limit);
        };
      }
    }

    if (obj instanceof Error) {
      if (keyStr === "name" || keyStr === "message") {
        return obj[keyStr];
      }
      return undefined;
    }

    const raw = (obj as Record<string, unknown>)[keyStr];
    if (typeof raw === "function") {
      return raw.bind(obj);
    }
    return raw;
  }

  private evalCallWithCallee(
    callee: unknown,
    argNodes: Array<acorn.Expression | acorn.SpreadElement>,
    scope: LexicalScope,
    callLine: number
  ): unknown {
    const args: unknown[] = [];
    for (const a of argNodes) {
      if (a.type === "SpreadElement") {
        const sp = this.evalExpr(a.argument, scope);
        if (Array.isArray(sp)) {
          if (args.length + sp.length > MAX_ARRAY_LEN) {
            throw new RangeError(`Array length out of sandbox bounds (0..${MAX_ARRAY_LEN})`);
          }
          args.push(...sp);
        }
      } else {
        args.push(this.evalExpr(a, scope));
      }
    }
    if (isCallableFn(callee)) {
      return this.invokeCallable(callee, args, callLine);
    }
    if (typeof callee === "function") {
      const bridgedArgs = args.map((a) =>
        isCallableFn(a) ? (...cbArgs: unknown[]) => this.invokeCallable(a, cbArgs, callLine) : a
      );
      return callee(...bridgedArgs);
    }
    throw new TypeError(`${String(callee)} is not a function`);
  }

  private evalChainNode(
    node: acorn.Expression,
    scope: LexicalScope
  ): { shortCircuit: boolean; value: unknown } {
    if (node.type === "MemberExpression") {
      const objRes = this.evalChainNode(node.object as acorn.Expression, scope);
      if (objRes.shortCircuit) return objRes;
      if (node.optional && (objRes.value === null || objRes.value === undefined)) {
        return { shortCircuit: true, value: undefined };
      }
      const prop = node.computed
        ? this.evalExpr(node.property as acorn.Expression, scope)
        : (node.property as acorn.Identifier).name;
      return { shortCircuit: false, value: this.readMember(objRes.value, prop, node.computed) };
    }
    if (node.type === "CallExpression") {
      if (
        node.callee.type === "MemberExpression" &&
        !node.callee.computed &&
        (node.callee.property as acorn.Identifier).name === "length"
      ) {
        const objRes = this.evalChainNode(node.callee.object as acorn.Expression, scope);
        if (objRes.shortCircuit) return objRes;
        if (node.callee.optional && (objRes.value === null || objRes.value === undefined)) {
          return { shortCircuit: true, value: undefined };
        }
        if (typeof objRes.value === "string" || Array.isArray(objRes.value)) {
          return { shortCircuit: false, value: objRes.value.length };
        }
      }
      const calleeRes = this.evalChainNode(node.callee as acorn.Expression, scope);
      if (calleeRes.shortCircuit) return calleeRes;
      if (node.optional && (calleeRes.value === null || calleeRes.value === undefined)) {
        return { shortCircuit: true, value: undefined };
      }
      const callLine = node.loc?.start.line ?? this.lastKnownLine;
      return {
        shortCircuit: false,
        value: this.evalCallWithCallee(calleeRes.value, node.arguments, scope, callLine),
      };
    }
    return { shortCircuit: false, value: this.evalExpr(node, scope) };
  }

  private evalExpr(
    node: acorn.Expression | acorn.Super | acorn.PrivateIdentifier,
    scope: LexicalScope,
    exprs?: { span: [number, number, number, number]; source: string; value: TaggedPyValue }[]
  ): unknown {
    let val: unknown;
    switch (node.type) {
      case "Literal": {
        const rxMeta = (node as acorn.Literal & { regex?: { pattern: string; flags: string } }).regex;
        if (rxMeta) {
          assertSafeRegExp(rxMeta.pattern);
          val = new RegExp(rxMeta.pattern, rxMeta.flags);
        } else {
          val = node.value;
        }
        break;
      }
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
            if (Array.isArray(sp)) {
              if (out.length + sp.length > MAX_ARRAY_LEN) {
                throw new RangeError(`Array length out of sandbox bounds (0..${MAX_ARRAY_LEN})`);
              }
              out.push(...sp);
            }
          } else {
            out.push(this.evalExpr(el, scope));
          }
        }
        val = out;
        break;
      }
      case "ObjectExpression": {
        const obj: Record<string, unknown> = Object.create(null);
        for (const prop of node.properties) {
          if (prop.type === "SpreadElement") {
            const sp = this.evalExpr(prop.argument, scope);
            if (
              sp &&
              typeof sp === "object" &&
              !Array.isArray(sp) &&
              !(sp instanceof DsaMap) &&
              !(sp instanceof DsaSet) &&
              !(sp instanceof Map) &&
              !(sp instanceof Set)
            ) {
              for (const k of Object.keys(sp as Record<string, unknown>)) {
                assertSafeKey(k);
                obj[k] = (sp as Record<string, unknown>)[k];
              }
            }
          } else if (prop.type === "Property") {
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
        const rawL = this.evalExpr(node.left as acorn.Expression, scope);
        const rawR = this.evalExpr(node.right as acorn.Expression, scope);
        const l = rawL as number;
        const r = rawR as number;
        const isTypedDialect = this.lang === "cpp" || this.lang === "java" || this.lang === "go";
        switch (node.operator) {
          case "+": val = (rawL as string) + (rawR as string); break;
          case "-":
            if (isTypedDialect && typeof rawL === "string" && rawL.length === 1 && typeof rawR === "string" && rawR.length === 1) {
              val = rawL.charCodeAt(0) - rawR.charCodeAt(0);
            } else if (isTypedDialect && typeof rawL === "string" && rawL.length === 1 && typeof rawR === "number") {
              val = rawL.charCodeAt(0) - rawR;
            } else if (isTypedDialect && typeof rawL === "number" && typeof rawR === "string" && rawR.length === 1) {
              val = rawL - rawR.charCodeAt(0);
            } else {
              val = l - r;
            }
            break;
          case "*": val = l * r; break;
          case "/":
            if (isTypedDialect) {
              if (r === 0) throw new RangeError("Division by zero");
              if (
                Number.isInteger(l) &&
                Number.isInteger(r) &&
                !this.exprIsFloat(node.left, scope) &&
                !this.exprIsFloat(node.right, scope)
              ) {
                val = Math.trunc(l / r);
              } else {
                val = l / r;
              }
            } else {
              val = l / r;
            }
            break;
          case "%": val = l % r; break;
          case "**": val = l ** r; break;
          case "==": val = rawL == rawR; break;
          case "===": val = rawL === rawR; break;
          case "!=": val = rawL != rawR; break;
          case "!==": val = rawL !== rawR; break;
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
          case "in":
            val =
              typeof rawR === "object" &&
              rawR !== null &&
              !FORBIDDEN_KEYS.has(String(rawL)) &&
              Object.prototype.hasOwnProperty.call(rawR, String(rawL));
            break;
          default:
            throw new UnsupportedSyntaxError(
              `BinaryExpression(${node.operator})`,
              this.clampLine(node.loc?.start.line)
            );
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
        // Short-circuiting logical assignment operators: NEVER coerce prev via Number() and NEVER evaluate RHS if skipped.
        if (node.operator === "??=" || node.operator === "||=" || node.operator === "&&=") {
          if (node.left.type === "MemberExpression") {
            const obj = this.evalExpr(node.left.object, scope);
            const prop = node.left.computed
              ? this.evalExpr(node.left.property, scope)
              : (node.left.property as acorn.Identifier).name;
            const prev = this.readMember(obj, prop, node.left.computed);
            const shouldAssign =
              node.operator === "??="
                ? prev === null || prev === undefined
                : node.operator === "||="
                  ? !prev
                  : Boolean(prev);
            if (!shouldAssign) {
              val = prev;
            } else {
              const rhs = this.evalExpr(node.right, scope);
              this.writeMember(obj, prop, rhs);
              val = rhs;
            }
          } else {
            const prev = this.evalExpr(node.left as acorn.Expression, scope);
            const shouldAssign =
              node.operator === "??="
                ? prev === null || prev === undefined
                : node.operator === "||="
                  ? !prev
                  : Boolean(prev);
            if (!shouldAssign) {
              val = prev;
            } else {
              const rhs = this.evalExpr(node.right, scope);
              val = this.assignTarget(node.left, rhs, scope, this.exprIsFloat(node.right, scope));
            }
          }
          break;
        }

        const right = this.evalExpr(node.right, scope);
        const rhsIsFloat = this.exprIsFloat(node.right, scope);
        if (node.operator === "=") {
          val = this.assignTarget(node.left, right, scope, rhsIsFloat);
        } else if (node.operator === "+=") {
          const prev = this.evalExpr(node.left as acorn.Expression, scope);
          val = this.assignTarget(node.left, (prev as number) + (right as number), scope, rhsIsFloat);
        } else if (node.operator === "/=") {
          const prev = Number(this.evalExpr(node.left as acorn.Expression, scope));
          const rNum = Number(right);
          const isTypedDialect = this.lang === "cpp" || this.lang === "java" || this.lang === "go";
          let next: number;
          if (isTypedDialect) {
            if (rNum === 0) throw new RangeError("Division by zero");
            if (
              Number.isInteger(prev) &&
              Number.isInteger(rNum) &&
              !this.exprIsFloat(node.left, scope) &&
              !rhsIsFloat
            ) {
              next = Math.trunc(prev / rNum);
            } else {
              next = prev / rNum;
            }
          } else {
            next = prev / rNum;
          }
          val = this.assignTarget(node.left, next, scope, rhsIsFloat);
        } else {
          const prev = Number(this.evalExpr(node.left as acorn.Expression, scope));
          const rNum = Number(right);
          const next =
            node.operator === "-="
              ? prev - rNum
              : node.operator === "*="
                ? prev * rNum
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
                                : (() => {
                                    throw new UnsupportedSyntaxError(
                                      `AssignmentExpression(${node.operator})`,
                                      this.clampLine(node.loc?.start.line)
                                    );
                                  })();
          val = this.assignTarget(node.left, next, scope, rhsIsFloat);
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
      case "ChainExpression": {
        val = this.evalChainNode(node.expression, scope).value;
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
        const callLine = node.loc?.start.line ?? this.lastKnownLine;
        val = this.evalCallWithCallee(callee, node.arguments, scope, callLine);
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
        } else if (ctor === SAFE_ARRAY) {
          val = SAFE_ARRAY(...args);
        } else if (ctor === SAFE_REGEXP) {
          val = SAFE_REGEXP(args[0], args[1]);
        } else if (ctor === SAFE_ERROR) {
          val = SAFE_ERROR(args[0]);
        } else {
          throw new TypeError("Constructor call not supported in sandbox");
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
        throw new UnsupportedSyntaxError(node.type, this.clampLine(node.loc?.start.line));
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
          const isFloat = decl.init ? this.exprIsFloat(decl.init, scope) : false;
          this.bindPattern(decl.id, val, varKind, scope, isFloat, decl.init);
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

      case "SwitchStatement": {
        const exprs: { span: [number, number, number, number]; source: string; value: TaggedPyValue }[] = [];
        const disc = this.evalExpr(node.discriminant, scope, exprs);
        this.recordStep(line, "step_line", exprs, stdoutBefore);
        const switchScope: LexicalScope = { bindings: new Map(), parent: scope };

        let matchIdx = -1;
        let defaultIdx = -1;
        for (let i = 0; i < node.cases.length; i++) {
          const c = node.cases[i]!;
          if (!c.test) {
            defaultIdx = i;
            continue;
          }
          if (this.evalExpr(c.test, switchScope) === disc) {
            matchIdx = i;
            break;
          }
        }
        const startIdx = matchIdx !== -1 ? matchIdx : defaultIdx;
        if (startIdx !== -1) {
          try {
            for (let i = startIdx; i < node.cases.length; i++) {
              const c = node.cases[i]!;
              for (const stmt of c.consequent) {
                this.evalStatement(stmt, switchScope);
              }
            }
          } catch (sig) {
            if (!(sig instanceof BreakSignal)) throw sig;
          }
        }
        return;
      }

      case "DoWhileStatement": {
        do {
          try {
            this.evalStatement(node.body, { bindings: new Map(), parent: scope });
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (!(sig instanceof ContinueSignal)) throw sig;
          }
          const exprs: { span: [number, number, number, number]; source: string; value: TaggedPyValue }[] = [];
          const ok = Boolean(this.evalExpr(node.test, scope, exprs));
          this.recordStep(line, "step_line", exprs, this.stdout);
          if (!ok) break;
        } while (true);
        return;
      }

      case "TryStatement": {
        let pendingErr: { value: unknown } | null = null;
        let caughtByHandler = false;
        try {
          this.evalStatement(node.block, scope);
        } catch (err) {
          // NEVER allow user catch/finally to swallow sandbox security, budget, recursion, or syntax errors
          if (isUncatchableError(err)) {
            if (
              node.finalizer &&
              (err instanceof ReturnSignal ||
                err instanceof BreakSignal ||
                err instanceof ContinueSignal)
            ) {
              this.evalStatement(node.finalizer, scope);
            }
            throw err;
          }
          if (node.handler) {
            caughtByHandler = true;
            const catchScope: LexicalScope = { bindings: new Map(), parent: scope };
            if (node.handler.param) {
              this.bindPattern(node.handler.param, err, "let", catchScope);
            }
            this.evalStatement(node.handler.body, catchScope);
          } else {
            pendingErr = { value: err };
          }
        }
        if (node.finalizer) {
          this.evalStatement(node.finalizer, scope);
        }
        if (pendingErr && !caughtByHandler) {
          throw pendingErr.value;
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
        throw new UnsupportedSyntaxError(node.type, line);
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
    for (let idx = 0; idx < fn.params.length; idx++) {
      const param = fn.params[idx]!;
      if (param.type === "RestElement") {
        this.bindPattern(param.argument, args.slice(idx), "let", callScope);
        break;
      }
      this.bindPattern(param, args[idx], "let", callScope);
    }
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
      heapInit: Array.from(this.heapSerialized.entries()).slice(0, 500),
      keyframes: this.keyframes.slice(0, 500),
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
  const line = err instanceof UnsupportedSyntaxError ? err.line : (errObj?.loc?.line ?? 1);
  const col = errObj?.loc?.column ?? 0;

  if (err instanceof UnsupportedSyntaxError || errObj?.name === "UnsupportedSyntaxError") {
    const safeLine = Math.max(1, line);
    return {
      exceptionType: "UnsupportedSyntaxError",
      rawMessage,
      line: safeLine,
      colStart: col,
      colEnd: Math.max(col + 1, col + 10),
      localsAtError: [],
      ruleId: "polyglot-unsupported-syntax",
      titlePlain: `Unsupported syntax in browser AST stepper (line ${safeLine})`,
      titleStory: `The fast browser stepper encountered a blueprint piece it doesn't have a tool for yet`,
      whatPlain: rawMessage,
      whatStory: `Line ${safeLine} uses a language construct outside the instant zero-eval browser AST dialect for ${lang.toUpperCase()}.`,
      fixPlain: "Rewrite this line using standard functions/loops supported by the browser AST stepper, or enable the Tier-2 Native Compiler (GCC 14 / OpenJDK 21 / Go 1.23) for full native execution.",
      fixStory: "Either simplify line " + safeLine + " to core control flow or hand the file off to the Tier-2 Native Compiler.",
      whyWrongPlain: "The Tier-1 browser stepper refuses to silently ignore unrecognized AST nodes so execution results stay trustworthy.",
      whyWrongStory: "Stopping loudly prevents fake output from skipped lines.",
    };
  }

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

function untagPolyglotValue(val: unknown, seen = new WeakSet<object>()): unknown {
  if (val === null || val === undefined || typeof val !== "object") {
    return val;
  }
  if (seen.has(val)) {
    return null;
  }
  seen.add(val);
  try {
    if (Array.isArray(val)) {
      return val.map((item) => untagPolyglotValue(item, seen));
    }
    const rec = val as Record<string, unknown>;
    const pyType = rec.__pyType;
    if (typeof pyType === "string") {
      switch (pyType) {
        case "list":
        case "tuple":
        case "set":
          return Array.isArray(rec.items) ? rec.items.map((x) => untagPolyglotValue(x, seen)) : [];
        case "dict": {
          const out: Record<string, unknown> = Object.create(null);
          if (Array.isArray(rec.entries)) {
            for (const pair of rec.entries) {
              if (Array.isArray(pair) && pair.length >= 2) {
                const k = String(untagPolyglotValue(pair[0], seen));
                assertSafeKey(k);
                out[k] = untagPolyglotValue(pair[1], seen);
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
          return rec.value !== undefined ? untagPolyglotValue(rec.value, seen) : null;
      }
    }
    const plainObj: Record<string, unknown> = Object.create(null);
    for (const k of Object.keys(rec)) {
      assertSafeKey(k);
      plainObj[k] = untagPolyglotValue(rec[k], seen);
    }
    return plainObj;
  } finally {
    seen.delete(val);
  }
}

export function tracePolyglotCode(
  code: string,
  language: SupportedLanguage,
  entryFunction?: string | null,
  args: unknown[] = []
): CompiledEventsArtifact {
  const pre = preprocessWithMeta(code, language);
  try {
    const ast = acorn.parse(pre.code, {
      ecmaVersion: 2022,
      locations: true,
      allowReturnOutsideFunction: false,
    });
    const interp = new AstInterpreter(code, language, pre.floatVarsByFn);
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

function canonicalSerialize(v: unknown, seen = new WeakSet<object>()): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (seen.has(v)) return '"[Circular]"';
  seen.add(v);
  try {
    if (Array.isArray(v)) {
      return `[${v.map((item) => canonicalSerialize(item, seen)).join(",")}]`;
    }
    const obj = v as Record<string, unknown>;
    const keys = Object.keys(obj).sort();
    return `{${keys.map((k) => {
      assertSafeKey(k);
      return `${JSON.stringify(k)}:${canonicalSerialize(obj[k], seen)}`;
    }).join(",")}}`;
  } finally {
    seen.delete(v);
  }
}

function normalizeNested(v: unknown, seen = new WeakSet<object>()): unknown {
  if (!Array.isArray(v)) return v;
  if (seen.has(v)) return "[Circular]";
  seen.add(v);
  try {
    return v
      .map((item) => normalizeNested(item, seen))
      .sort((a, b) => canonicalSerialize(a).localeCompare(canonicalSerialize(b)));
  } finally {
    seen.delete(v);
  }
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
  const pre = preprocessWithMeta(code, language);
  const ast = acorn.parse(pre.code, { ecmaVersion: 2022, locations: true });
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
      const interp = new AstInterpreter(code, language, pre.floatVarsByFn);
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

function isSortedNumericArray(arr: unknown[]): boolean {
  if (arr.length === 0 || !arr.every((x) => typeof x === "number")) return false;
  for (let i = 1; i < arr.length; i++) {
    if ((arr[i] as number) < (arr[i - 1] as number)) return false;
  }
  return true;
}

export function runPolyglotComplexityProbe(
  code: string,
  language: SupportedLanguage,
  entryFunction: string | null,
  baseArgs: unknown[] = []
): ComplexityProbeResult {
  const pre = preprocessWithMeta(code, language);
  const ast = acorn.parse(pre.code, { ecmaVersion: 2022, locations: true });
  const sizes = [8, 16, 32, 64];
  const points: ComplexityProbeResult["points"] = [];
  let anyTruncated = false;

  const decodedBase = baseArgs.map((raw) => untagPolyglotValue(raw));
  const firstIsNumArr = Array.isArray(decodedBase[0]) && decodedBase[0].every((x) => typeof x === "number");
  const secondIsNumArr = Array.isArray(decodedBase[1]) && decodedBase[1].every((x) => typeof x === "number");
  const firstSorted = firstIsNumArr && isSortedNumericArray(decodedBase[0] as unknown[]);
  const secondSorted = secondIsNumArr && isSortedNumericArray(decodedBase[1] as unknown[]);

  for (const n of sizes) {
    const scaledArgs = decodedBase.map((arg, idx) => {
      if (idx === 0 && firstIsNumArr) {
        return firstSorted
          ? Array.from({ length: n }, (_, k) => k * 2)
          : Array.from({ length: n }, (_, k) => (k * 7 + 3) % 100);
      }
      if (idx === 1 && secondIsNumArr && (secondSorted || firstIsNumArr)) {
        return firstSorted && secondSorted
          ? Array.from({ length: n }, (_, k) => k * 2 + 1)
          : Array.from({ length: n }, (_, k) => (k * 5 + 1) % 100);
      }
      if (idx === 0 && typeof arg === "string") {
        return "abcdefghij".repeat(Math.ceil(n / 10)).slice(0, n);
      }
      if (idx === 1 && typeof arg === "string") {
        return "jihgfedcba".repeat(Math.ceil(n / 10)).slice(0, n);
      }
      return arg;
    });
    const interp = new AstInterpreter(code, language, pre.floatVarsByFn);
    const res = interp.run(
      ast,
      entryFunction ?? undefined,
      scaledArgs.length > 0 ? scaledArgs : [Array.from({ length: n }, (_, i) => i), -1]
    );
    if (res.artifact.truncatedReason !== "none") {
      anyTruncated = true;
    }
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
  if (anyTruncated && opsRatio <= Math.log2(nRatio) * 2.2) detectedTimeClass = "O(n^2)";
  else if (opsRatio <= 1.6) detectedTimeClass = "O(1)";
  else if (opsRatio <= Math.log2(nRatio) * 2.2) detectedTimeClass = "O(log n)";
  else if (opsRatio <= nRatio * 1.45) detectedTimeClass = "O(n)";
  else if (opsRatio <= nRatio * Math.log2(nRatio) * 1.3) detectedTimeClass = "O(n log n)";
  else detectedTimeClass = "O(n^2)";

  const memRatio = first && last && first.peakBytes > 0 ? last.peakBytes / first.peakBytes : 1;
  const detectedSpaceClass: ComplexityProbeResult["detectedSpaceClass"] =
    memRatio <= 1.5 ? "O(1)" : memRatio <= nRatio * 1.5 ? "O(n)" : "O(n^2)";

  const note = anyTruncated
    ? `Probe truncated by safety cap on workloads [${sizes.join(", ")}] in ${language.toUpperCase()} AST stepper — actual complexity may exceed ${detectedTimeClass}.`
    : `Measured ${sizes.join(", ")} element workloads in ${language.toUpperCase()} AST stepper.`;

  return {
    points,
    detectedTimeClass,
    detectedSpaceClass,
    note,
    truncated: anyTruncated,
  };
}
