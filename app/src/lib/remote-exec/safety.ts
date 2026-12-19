import {
  MAX_REMOTE_SOURCE_BYTES,
  type RemoteLanguage,
  utf8ByteLength,
} from "./contracts";

export type RemoteSafetyResult =
  | { readonly safe: true }
  | {
      readonly safe: false;
      readonly code: string;
      readonly reason: string;
      readonly line?: number | undefined;
    };

const MAX_CPP_MACRO_DEPTH = 8;
const MAX_CPP_MACRO_FANOUT = 4096;
const MAX_CPP_TEMPLATE_DEPTH = 24;
const MAX_DELIMITER_NESTING = 64;
const MAX_DELIMITER_IMBALANCE = 64;

function fail(code: string, reason: string, line?: number): RemoteSafetyResult {
  if (line !== undefined && Number.isInteger(line) && line >= 1) {
    return { safe: false, code, reason, line };
  }
  return { safe: false, code, reason };
}

function lineNumberAt(text: string, index: number): number {
  let line = 1;
  const end = Math.min(index, text.length);
  for (let i = 0; i < end; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/**
 * Strip C-style comments (`//` and `/* ... *\/`) while preserving exact line
 * numbers and optionally masking string/char literal interiors.
 */
function stripCommentsAndStrings(
  source: string,
  options: { preserveStrings: boolean; allowRawBacktickStrings: boolean }
): string {
  const out: string[] = [];
  const len = source.length;
  let i = 0;

  while (i < len) {
    const ch = source[i] ?? "";
    const next = source[i + 1] ?? "";

    // Line comment
    if (ch === "/" && next === "/") {
      out.push("  ");
      i += 2;
      while (i < len && source[i] !== "\n") {
        out.push(" ");
        i += 1;
      }
      continue;
    }

    // Block comment
    if (ch === "/" && next === "*") {
      out.push("  ");
      i += 2;
      while (i < len) {
        const c = source[i] ?? "";
        const n = source[i + 1] ?? "";
        if (c === "*" && n === "/") {
          out.push("  ");
          i += 2;
          break;
        }
        out.push(c === "\n" ? "\n" : " ");
        i += 1;
      }
      continue;
    }

    // Go raw backtick string
    if (options.allowRawBacktickStrings && ch === "`") {
      if (options.preserveStrings) {
        out.push(ch);
        i += 1;
        while (i < len) {
          const c = source[i] ?? "";
          out.push(c);
          i += 1;
          if (c === "`") break;
        }
      } else {
        out.push("`");
        i += 1;
        while (i < len) {
          const c = source[i] ?? "";
          if (c === "`") {
            out.push("`");
            i += 1;
            break;
          }
          out.push(c === "\n" ? "\n" : " ");
          i += 1;
        }
      }
      continue;
    }

    // Double-quoted or single-quoted literal
    if (ch === '"' || ch === "'") {
      const quote = ch;
      out.push(quote);
      i += 1;
      while (i < len) {
        const c = source[i] ?? "";
        if (c === "\\") {
          const esc = source[i + 1] ?? "";
          if (options.preserveStrings) {
            out.push(c);
            if (i + 1 < len) out.push(esc);
          } else {
            out.push(" ");
            if (i + 1 < len) out.push(esc === "\n" ? "\n" : " ");
          }
          i += 2;
          continue;
        }
        if (c === quote) {
          out.push(quote);
          i += 1;
          break;
        }
        if (options.preserveStrings) {
          out.push(c);
        } else {
          out.push(c === "\n" ? "\n" : " ");
        }
        i += 1;
      }
      continue;
    }

    out.push(ch);
    i += 1;
  }

  return out.join("");
}

/**
 * Join backslash-newline C/C++ continuations while shifting blank lines
 * downward so diagnostic line numbers remain close to original lines.
 */
function joinCppLineContinuations(source: string): string {
  const normalized = source.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const joined: string[] = [];
  let i = 0;

  while (i < lines.length) {
    let current = lines[i] ?? "";
    let extraLines = 0;
    while (current.endsWith("\\") && i + 1 < lines.length) {
      i += 1;
      extraLines += 1;
      current = current.slice(0, -1) + (lines[i] ?? "");
    }
    joined.push(current);
    for (let k = 0; k < extraLines; k += 1) {
      joined.push("");
    }
    i += 1;
  }

  return joined.join("\n");
}

function checkDelimiterSanity(codeNoStrings: string, language: RemoteLanguage): RemoteSafetyResult {
  let brace = 0;
  let paren = 0;
  let bracket = 0;
  let maxBrace = 0;
  let maxParen = 0;
  let maxBracket = 0;

  for (let i = 0; i < codeNoStrings.length; i += 1) {
    const ch = codeNoStrings[i];
    switch (ch) {
      case "{":
        brace += 1;
        if (brace > maxBrace) maxBrace = brace;
        if (brace > MAX_DELIMITER_NESTING) {
          return fail(
            "EXCESSIVE_NESTING",
            `Brace nesting exceeds maximum allowed depth (${MAX_DELIMITER_NESTING}) for ${language}`,
            lineNumberAt(codeNoStrings, i)
          );
        }
        break;
      case "}":
        brace -= 1;
        if (brace < -MAX_DELIMITER_IMBALANCE) {
          return fail("UNBALANCED_DELIMITERS", "Severely unbalanced closing braces", lineNumberAt(codeNoStrings, i));
        }
        break;
      case "(":
        paren += 1;
        if (paren > maxParen) maxParen = paren;
        if (paren > MAX_DELIMITER_NESTING) {
          return fail(
            "EXCESSIVE_NESTING",
            `Parenthesis nesting exceeds maximum allowed depth (${MAX_DELIMITER_NESTING}) for ${language}`,
            lineNumberAt(codeNoStrings, i)
          );
        }
        break;
      case ")":
        paren -= 1;
        if (paren < -MAX_DELIMITER_IMBALANCE) {
          return fail(
            "UNBALANCED_DELIMITERS",
            "Severely unbalanced closing parentheses",
            lineNumberAt(codeNoStrings, i)
          );
        }
        break;
      case "[":
        bracket += 1;
        if (bracket > maxBracket) maxBracket = bracket;
        if (bracket > MAX_DELIMITER_NESTING) {
          return fail(
            "EXCESSIVE_NESTING",
            `Bracket nesting exceeds maximum allowed depth (${MAX_DELIMITER_NESTING}) for ${language}`,
            lineNumberAt(codeNoStrings, i)
          );
        }
        break;
      case "]":
        bracket -= 1;
        if (bracket < -MAX_DELIMITER_IMBALANCE) {
          return fail("UNBALANCED_DELIMITERS", "Severely unbalanced closing brackets", lineNumberAt(codeNoStrings, i));
        }
        break;
      default:
        break;
    }
  }

  if (
    Math.abs(brace) > MAX_DELIMITER_IMBALANCE ||
    Math.abs(paren) > MAX_DELIMITER_IMBALANCE ||
    Math.abs(bracket) > MAX_DELIMITER_IMBALANCE
  ) {
    return fail("UNBALANCED_DELIMITERS", `Severely unbalanced delimiters detected in ${language} source`);
  }

  return { safe: true };
}

function checkCppMacroRecursion(codeNoComments: string): RemoteSafetyResult {
  const macroBodies = new Map<string, { body: string; line: number }>();
  const defineRe = /^[ \t]*#[ \t]*define[ \t]+([A-Za-z_][A-Za-z0-9_]*)(?:\([^)]*\))?(.*)$/gm;
  let match: RegExpExecArray | null;

  while ((match = defineRe.exec(codeNoComments)) !== null) {
    const name = match[1];
    const body = match[2] ?? "";
    if (!name) continue;
    macroBodies.set(name, { body, line: lineNumberAt(codeNoComments, match.index) });
  }

  if (macroBodies.size === 0) return { safe: true };

  // Map each macro to referenced macro counts so exponential billion-laughs chains are detected.
  const refs = new Map<string, Map<string, number>>();
  const identRe = /\b([A-Za-z_][A-Za-z0-9_]*)\b/g;

  for (const [name, info] of macroBodies.entries()) {
    const counts = new Map<string, number>();
    identRe.lastIndex = 0;
    let im: RegExpExecArray | null;
    while ((im = identRe.exec(info.body)) !== null) {
      const refName = im[1];
      if (!refName || !macroBodies.has(refName)) continue;
      counts.set(refName, (counts.get(refName) ?? 0) + 1);
    }
    refs.set(name, counts);
  }

  const memoDepth = new Map<string, number>();
  const memoWeight = new Map<string, number>();
  const visiting = new Set<string>();

  function visit(name: string): RemoteSafetyResult {
    if (memoDepth.has(name)) return { safe: true };
    const info = macroBodies.get(name);
    if (!info) return { safe: true };
    visiting.add(name);

    const targets = refs.get(name);
    let maxChildDepth = 0;
    let weight = 1;

    if (targets) {
      for (const [target, count] of targets.entries()) {
        if (target === name) {
          // Self-referencing object-like macros terminate in ISO C++, ignore self edge.
          continue;
        }
        if (visiting.has(target)) {
          visiting.delete(name);
          return fail(
            "CPP_MACRO_RECURSION",
            `Cyclic #define macro chain involving '${name}' and '${target}' is disallowed`,
            info.line
          );
        }
        const sub = visit(target);
        if (!sub.safe) {
          visiting.delete(name);
          return sub;
        }
        const childDepth = memoDepth.get(target) ?? 1;
        const childWeight = memoWeight.get(target) ?? 1;
        if (childDepth > maxChildDepth) maxChildDepth = childDepth;
        weight += childWeight * count;
        if (weight > MAX_CPP_MACRO_FANOUT) {
          visiting.delete(name);
          return fail(
            "CPP_MACRO_BOMB",
            `Macro '${name}' exceeds maximum safe preprocessor expansion fanout (${MAX_CPP_MACRO_FANOUT})`,
            info.line
          );
        }
      }
    }

    const totalDepth = maxChildDepth + 1;
    visiting.delete(name);
    memoDepth.set(name, totalDepth);
    memoWeight.set(name, weight);

    if (totalDepth > MAX_CPP_MACRO_DEPTH) {
      return fail(
        "CPP_MACRO_RECURSION",
        `Macro '${name}' exceeds maximum preprocessor expansion depth (${MAX_CPP_MACRO_DEPTH})`,
        info.line
      );
    }
    return { safe: true };
  }

  for (const name of macroBodies.keys()) {
    const res = visit(name);
    if (!res.safe) return res;
  }

  return { safe: true };
}

function checkCppTemplateNesting(codeNoStrings: string): RemoteSafetyResult {
  // Track angle-bracket depth specifically in template/generic type positions
  // while skipping shift/stream operators (`<<`) and comparison operators.
  const len = codeNoStrings.length;
  let angleDepth = 0;
  let inTemplateContext = false;
  let prevWord = "";

  for (let i = 0; i < len; i += 1) {
    const ch = codeNoStrings[i] ?? "";
    const next = codeNoStrings[i + 1] ?? "";

    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < len && /[A-Za-z0-9_]/.test(codeNoStrings[j] ?? "")) {
        j += 1;
      }
      prevWord = codeNoStrings.slice(i, j);
      if (prevWord === "template") {
        inTemplateContext = true;
      }
      i = j - 1;
      continue;
    }

    if (ch === ";" || ch === "{" || ch === "}") {
      angleDepth = 0;
      inTemplateContext = false;
      prevWord = "";
      continue;
    }

    if (ch === "<") {
      if (next === "<" || next === "=") {
        i += 1;
        continue;
      }
      // Count `<` as template/generic opening when inside `template` context or attached to a type/ident.
      const prevChar = i > 0 ? codeNoStrings[i - 1] ?? "" : "";
      const isAttachedType = prevWord.length > 0 && (inTemplateContext || /[A-Za-z0-9_>]/.test(prevChar));
      if (inTemplateContext || isAttachedType || angleDepth > 0) {
        angleDepth += 1;
        if (angleDepth > MAX_CPP_TEMPLATE_DEPTH) {
          return fail(
            "CPP_TEMPLATE_DEPTH_BOMB",
            `Template angle-bracket nesting exceeds maximum allowed depth (${MAX_CPP_TEMPLATE_DEPTH})`,
            lineNumberAt(codeNoStrings, i)
          );
        }
      }
      continue;
    }

    if (ch === ">") {
      if (next === "=") {
        i += 1;
        continue;
      }
      if (angleDepth > 0) {
        angleDepth -= 1;
        if (angleDepth === 0) {
          inTemplateContext = false;
        }
      }
      continue;
    }

    if (
      (ch === "&" && next === "&") ||
      (ch === "|" && next === "|") ||
      (ch === "=" && next === "=") ||
      (ch === "!" && next === "=")
    ) {
      angleDepth = 0;
      inTemplateContext = false;
      i += 1;
      continue;
    }

    if (!/\s/.test(ch) && ch !== ":" && ch !== "," && ch !== "*") {
      if (angleDepth === 0) {
        prevWord = "";
      }
    }
  }

  return { safe: true };
}

function validateCppSafety(rawSource: string): RemoteSafetyResult {
  const joined = joinCppLineContinuations(rawSource);
  // Reject digraph/trigraph preprocessor obfuscation (`%:include`, `??=include`).
  const trigraphMatch = /(?:\?\?=|%:)\s*(?:include|define|embed|pragma|if|ifdef|ifndef)\b/.exec(joined);
  if (trigraphMatch) {
    return fail(
      "CPP_PREPROCESSOR_OBFUSCATION",
      "Preprocessor digraph/trigraph directives are disallowed",
      lineNumberAt(joined, trigraphMatch.index)
    );
  }

  const noComments = stripCommentsAndStrings(joined, {
    preserveStrings: true,
    allowRawBacktickStrings: false,
  });

  // Check #embed directive
  const embedMatch = /^[ \t]*#[ \t]*embed\b/m.exec(noComments);
  if (embedMatch) {
    return fail(
      "CPP_FORBIDDEN_EMBED",
      "#embed directive is disallowed in the remote sandbox",
      lineNumberAt(noComments, embedMatch.index)
    );
  }

  // Check #include directives before masking strings
  const includeRe = /^[ \t]*#[ \t]*include[ \t]*(.+)$/gm;
  let incMatch: RegExpExecArray | null;
  while ((incMatch = includeRe.exec(noComments)) !== null) {
    const rawTarget = (incMatch[1] ?? "").trim();
    const line = lineNumberAt(noComments, incMatch.index);

    // Block macro-computed #include paths
    if (!rawTarget.startsWith("<") && !rawTarget.startsWith('"')) {
      return fail("CPP_DYNAMIC_INCLUDE", "Dynamic or macro-expanded #include paths are disallowed", line);
    }

    const closeChar = rawTarget[0] === "<" ? ">" : '"';
    const closeIdx = rawTarget.indexOf(closeChar, 1);
    const header = (closeIdx === -1 ? rawTarget.slice(1) : rawTarget.slice(1, closeIdx)).trim();
    const lowerHeader = header.toLowerCase().replace(/\\/g, "/");

    if (/^\/(?:dev|proc|etc|sys)\b/.test(lowerHeader)) {
      return fail("CPP_FORBIDDEN_INCLUDE", `Blocked sensitive system include '${header}'`, line);
    }
    if (lowerHeader.startsWith("/")) {
      return fail("CPP_ABSOLUTE_INCLUDE", `Absolute #include path '${header}' is disallowed`, line);
    }
    if (lowerHeader.startsWith("../") || lowerHeader.includes("/../") || lowerHeader === "..") {
      return fail("CPP_PATH_TRAVERSAL_INCLUDE", `Parent-traversal #include path '${header}' is disallowed`, line);
    }

    const blockedHeaders = new Set([
      "filesystem",
      "experimental/filesystem",
      "thread",
      "jthread",
      "future",
      "condition_variable",
      "shared_mutex",
      "unistd.h",
      "dlfcn.h",
      "spawn.h",
      "netdb.h",
      "arpa/inet.h",
      "sys/socket.h",
      "sys/syscall.h",
      "sys/ptrace.h",
      "sys/types.h",
      "sys/wait.h",
      "sys/mman.h",
      "fcntl.h",
    ]);
    if (blockedHeaders.has(lowerHeader) || lowerHeader.startsWith("sys/")) {
      return fail("CPP_FORBIDDEN_HEADER", `Header <${header}> is disallowed in the remote sandbox`, line);
    }
  }

  const macroCheck = checkCppMacroRecursion(noComments);
  if (!macroCheck.safe) return macroCheck;

  const noStrings = stripCommentsAndStrings(joined, {
    preserveStrings: false,
    allowRawBacktickStrings: false,
  });

  const delimCheck = checkDelimiterSanity(noStrings, "cpp");
  if (!delimCheck.safe) return delimCheck;

  const templateCheck = checkCppTemplateNesting(noStrings);
  if (!templateCheck.safe) return templateCheck;

  // Block inline assembly
  const asmMatch = /\b(?:asm|__asm|__asm__)\b/.exec(noStrings);
  if (asmMatch) {
    return fail(
      "CPP_INLINE_ASM",
      `Inline assembly keyword '${asmMatch[0]}' is disallowed`,
      lineNumberAt(noStrings, asmMatch.index)
    );
  }

  // Block process/exec/syscall/dlopen calls
  const callRe =
    /\b(system|popen|pclose|fork|vfork|clone|syscall|dlopen|dlsym|posix_spawn|posix_spawnp|fexecve|execl|execlp|execle|execv|execvp|execvpe|execve)\s*\(/;
  const callMatch = callRe.exec(noStrings);
  if (callMatch) {
    return fail(
      "CPP_FORBIDDEN_CALL",
      `Call to '${callMatch[1]}(...)' is disallowed in the remote sandbox`,
      lineNumberAt(noStrings, callMatch.index)
    );
  }

  // Block direct filesystem/thread namespace usage even via umbrella headers (e.g., <bits/stdc++.h>).
  const nsMatch = /\bstd\s*::\s*(?:filesystem|thread|jthread|async)\b/.exec(noStrings);
  if (nsMatch) {
    return fail(
      "CPP_FORBIDDEN_STD_API",
      `Disallowed standard library facility '${nsMatch[0].replace(/\s+/g, "")}'`,
      lineNumberAt(noStrings, nsMatch.index)
    );
  }

  return { safe: true };
}

/**
 * Decode Java Unicode escapes (`\uXXXX`) before lexical scanning so obfuscated
 * identifiers like `\u0052untime` cannot bypass static checks.
 */
function decodeJavaUnicodeEscapes(source: string): string {
  return source.replace(/\\u+([0-9a-fA-F]{4})/g, (_m, hex: string) =>
    String.fromCharCode(Number.parseInt(hex, 16))
  );
}

function validateJavaSafety(rawSource: string): RemoteSafetyResult {
  const decoded = decodeJavaUnicodeEscapes(rawSource.replace(/\r\n/g, "\n").replace(/\r/g, "\n"));
  if (decoded.includes("\0")) {
    return fail("NULL_BYTE", "Source code contains a null byte");
  }

  const noStrings = stripCommentsAndStrings(decoded, {
    preserveStrings: false,
    allowRawBacktickStrings: false,
  });

  const delimCheck = checkDelimiterSanity(noStrings, "java");
  if (!delimCheck.safe) return delimCheck;

  const patterns: ReadonlyArray<{ code: string; re: RegExp; reason: string }> = [
    {
      code: "JAVA_FORBIDDEN_API",
      re: /\bRuntime\b/,
      reason: "java.lang.Runtime is disallowed in the remote sandbox",
    },
    {
      code: "JAVA_FORBIDDEN_API",
      re: /\bProcessBuilder\b/,
      reason: "ProcessBuilder is disallowed in the remote sandbox",
    },
    {
      code: "JAVA_FORBIDDEN_API",
      re: /\bClassLoader\b|\bURLClassLoader\b/,
      reason: "Custom ClassLoader access is disallowed in the remote sandbox",
    },
    {
      code: "JAVA_FORBIDDEN_API",
      re: /\bScriptEngine\b|\bScriptEngineManager\b|\bjavax\s*\.\s*script\b/,
      reason: "javax.script / ScriptEngine is disallowed in the remote sandbox",
    },
    {
      code: "JAVA_FORBIDDEN_PACKAGE",
      re: /\bjava\s*\.\s*io\s*\.\s*File\b/,
      reason: "java.io.File is disallowed in the remote sandbox",
    },
    {
      code: "JAVA_FORBIDDEN_PACKAGE",
      re: /\bjava\s*\.\s*nio\s*\.\s*file\b/,
      reason: "java.nio.file is disallowed in the remote sandbox",
    },
    {
      code: "JAVA_FORBIDDEN_PACKAGE",
      re: /\bjava\s*\.\s*net\s*\./,
      reason: "java.net networking APIs are disallowed in the remote sandbox",
    },
    {
      code: "JAVA_FORBIDDEN_PACKAGE",
      re: /\bjava\s*\.\s*lang\s*\.\s*reflect\b/,
      reason: "java.lang.reflect is disallowed in the remote sandbox",
    },
    {
      code: "JAVA_FORBIDDEN_PACKAGE",
      re: /\bsun\s*\.\s*misc\s*\.\s*Unsafe\b/,
      reason: "sun.misc.Unsafe is disallowed in the remote sandbox",
    },
    {
      code: "JAVA_FORBIDDEN_PACKAGE",
      re: /\bjdk\s*\.\s*internal\b/,
      reason: "jdk.internal APIs are disallowed in the remote sandbox",
    },
    {
      code: "JAVA_FORBIDDEN_SYSTEM_CALL",
      re: /\bSystem\s*\.\s*(?:exit|getenv|getProperty|getProperties|load|loadLibrary|setSecurityManager)\b/,
      reason: "Disallowed System.* call (exit/getenv/getProperty/load)",
    },
    {
      code: "JAVA_FORBIDDEN_SYSTEM_CALL",
      re: /\bimport\s+static\s+java\s*\.\s*lang\s*\.\s*System\s*\.\s*(?:exit|getenv|getProperty|\*)/,
      reason: "Static import of restricted System methods is disallowed",
    },
    {
      code: "JAVA_FORBIDDEN_REFLECTION",
      re: /\bClass\s*\.\s*forName\s*\(/,
      reason: "Dynamic Class.forName loading is disallowed in the remote sandbox",
    },
  ];

  for (const rule of patterns) {
    const m = rule.re.exec(noStrings);
    if (m) {
      return fail(rule.code, rule.reason, lineNumberAt(noStrings, m.index));
    }
  }

  return { safe: true };
}

const GO_BLOCKED_IMPORTS = new Set([
  "os",
  "os/exec",
  "syscall",
  "unsafe",
  "net",
  "net/http",
  "plugin",
  "C",
]);

function isBlockedGoImport(pkgPath: string): boolean {
  if (GO_BLOCKED_IMPORTS.has(pkgPath)) return true;
  if (pkgPath.startsWith("os/")) return true;
  if (pkgPath.startsWith("net/")) return true;
  if (pkgPath.startsWith("syscall/")) return true;
  return false;
}

function unquoteGoImportToken(token: string): string | null {
  const trimmed = token.trim();
  if (trimmed.length < 2) return null;
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1);
  }
  if (trimmed.startsWith("`") && trimmed.endsWith("`")) {
    return trimmed.slice(1, -1);
  }
  return null;
}

function validateGoSafety(rawSource: string): RemoteSafetyResult {
  const normalized = rawSource.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // 1. Check Go compiler directives in raw lines BEFORE stripping comments.
  //    Match line-start directives (with optional leading whitespace) and inline /*line directives.
  const directiveRe = /^[ \t]*\/\/(?:go:embed|go:linkname|line)\b/gm;
  const dirMatch = directiveRe.exec(normalized);
  if (dirMatch) {
    return fail(
      "GO_FORBIDDEN_DIRECTIVE",
      `Compiler directive '${dirMatch[0].trim()}' is disallowed in the remote sandbox`,
      lineNumberAt(normalized, dirMatch.index)
    );
  }
  const blockLineDir = /\/\*line\b/.exec(normalized);
  if (blockLineDir) {
    return fail(
      "GO_FORBIDDEN_DIRECTIVE",
      "Compiler directive '/*line' is disallowed in the remote sandbox",
      lineNumberAt(normalized, blockLineDir.index)
    );
  }

  // 2. Strip comments (preserving strings) to inspect import statements accurately.
  const noComments = stripCommentsAndStrings(normalized, {
    preserveStrings: true,
    allowRawBacktickStrings: true,
  });

  // Single-line imports: `import [alias|_|\.] "pkg"`
  const singleImportRe = /\bimport[ \t]+(?:(?:[A-Za-z_][A-Za-z0-9_]*|\.)[ \t]+)?("[^"\n]*"|`[^`]*`)/g;
  let sim: RegExpExecArray | null;
  while ((sim = singleImportRe.exec(noComments)) !== null) {
    const pkg = unquoteGoImportToken(sim[1] ?? "");
    if (pkg && isBlockedGoImport(pkg)) {
      return fail(
        pkg === "C" ? "GO_FORBIDDEN_CGO" : "GO_FORBIDDEN_IMPORT",
        pkg === "C"
          ? 'cgo (import "C") is disallowed in the remote sandbox'
          : `Import "${pkg}" is disallowed in the remote sandbox`,
        lineNumberAt(noComments, sim.index)
      );
    }
  }

  // Grouped imports: `import ( ... )`
  const blockImportRe = /\bimport[ \t]*\(([\s\S]*?)\)/g;
  let bim: RegExpExecArray | null;
  while ((bim = blockImportRe.exec(noComments)) !== null) {
    const blockBody = bim[1] ?? "";
    const blockStart = bim.index;
    const pkgTokenRe = /("[^"\n]*"|`[^`]*`)/g;
    let ptm: RegExpExecArray | null;
    while ((ptm = pkgTokenRe.exec(blockBody)) !== null) {
      const pkg = unquoteGoImportToken(ptm[1] ?? "");
      if (pkg && isBlockedGoImport(pkg)) {
        return fail(
          pkg === "C" ? "GO_FORBIDDEN_CGO" : "GO_FORBIDDEN_IMPORT",
          pkg === "C"
            ? 'cgo (import "C") is disallowed in the remote sandbox'
            : `Import "${pkg}" is disallowed in the remote sandbox`,
          lineNumberAt(noComments, blockStart + ptm.index)
        );
      }
    }
  }

  // 3. Strip strings too for delimiter and direct package-qualifier checks.
  const noStrings = stripCommentsAndStrings(normalized, {
    preserveStrings: false,
    allowRawBacktickStrings: true,
  });

  const delimCheck = checkDelimiterSanity(noStrings, "go");
  if (!delimCheck.safe) return delimCheck;

  const qualMatch = /\b(?:unsafe|syscall|plugin)\s*\./.exec(noStrings);
  if (qualMatch) {
    return fail(
      "GO_FORBIDDEN_PACKAGE_REF",
      `Package reference '${qualMatch[0].replace(/\s+/g, "")}' is disallowed in the remote sandbox`,
      lineNumberAt(noStrings, qualMatch.index)
    );
  }

  return { safe: true };
}

/**
 * Strict multi-language pre-flight static source validator for Tier-2 remote
 * native compilation (defense-in-depth BEFORE source ever reaches gVisor/nsjail).
 */
export function validateRemoteSourceSafety(
  language: RemoteLanguage,
  code: string
): RemoteSafetyResult {
  if (typeof code !== "string" || code.length === 0) {
    return fail("EMPTY_SOURCE", "Source code must not be empty");
  }
  if (code.includes("\0")) {
    return fail("NULL_BYTE", "Source code contains a null byte");
  }
  const byteLength = utf8ByteLength(code);
  if (byteLength > MAX_REMOTE_SOURCE_BYTES) {
    return fail(
      "SOURCE_TOO_LARGE",
      `Source code (${byteLength} bytes) exceeds maximum allowed size (${MAX_REMOTE_SOURCE_BYTES} bytes)`
    );
  }

  switch (language) {
    case "cpp":
      return validateCppSafety(code);
    case "java":
      return validateJavaSafety(code);
    case "go":
      return validateGoSafety(code);
  }
}
