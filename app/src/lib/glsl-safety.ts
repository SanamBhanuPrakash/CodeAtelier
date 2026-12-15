// Static safety analyzer for interactive GLSL fragment shaders in Engine 07 / Studio.
// Blocks unbounded loops (while/do-while), excessive iteration caps (> 64), and infinite GPU stalls.

export interface GlslSafetyResult {
  safe: boolean;
  reason?: string;
}

export function validateGlslFragmentSafety(source: string): GlslSafetyResult {
  const cleaned = source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\n]*/g, " ");

  if (cleaned.length > 16_000) {
    return { safe: false, reason: "Shader source exceeds 16 KB safety limit." };
  }

  if (/\b(while|do)\s*\(/i.test(cleaned)) {
    return {
      safe: false,
      reason: "Blocked unbounded `while` / `do` loop: WebGL requires strictly bounded `for` loops to protect GPU watchdog timers.",
    };
  }

  // Enforce deterministic literal upper bounds on `for` loops (`<= 64`)
  const forRegex = /\bfor\s*\(([^;]*);([^;]*);([^)]*)\)/g;
  let match: RegExpExecArray | null;
  let loopCount = 0;

  while ((match = forRegex.exec(cleaned)) !== null) {
    loopCount += 1;
    if (loopCount > 6) {
      return { safe: false, reason: "Too many nested/consecutive `for` loops (max 6 per shader)." };
    }
    const cond = (match[2] ?? "").trim();
    const nums = cond.match(/\b(\d+)\b/g)?.map(Number) ?? [];
    const maxBound = nums.length ? Math.max(...nums) : Number.POSITIVE_INFINITY;
    if (!Number.isFinite(maxBound) || maxBound > 64) {
      return {
        safe: false,
        reason: `Loop condition \`${cond || "(unbounded)"}\` exceeds max static iteration cap (64) or lacks a constant bound.`,
      };
    }
  }

  return { safe: true };
}
