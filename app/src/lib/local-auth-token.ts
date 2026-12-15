import crypto from "node:crypto";

declare global {
  var __stage1LocalToken: string | undefined;
}

export function getStage1LocalToken(): string {
  if (!globalThis.__stage1LocalToken) {
    globalThis.__stage1LocalToken = crypto.randomBytes(32).toString("hex");
  }
  return globalThis.__stage1LocalToken;
}

export function verifyStage1LocalToken(candidate: string | null): boolean {
  if (!candidate) return false;
  const expected = getStage1LocalToken();
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
