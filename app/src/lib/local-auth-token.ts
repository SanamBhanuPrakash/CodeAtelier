import crypto from "node:crypto";

declare global {
  var __stage1LocalToken: string | undefined;
}

const STAGE1_LOCAL_TOKEN_DOMAIN = "codeatelier:stage1-local-token:v1";
const SCOPED_SESSION_SIGNING_DOMAIN = "codeatelier:scoped-session-signing-key:v1";
const TOKEN_VERSION = "v1";
const DEFAULT_TTL_SECONDS = 3600;
const MAX_TTL_SECONDS = 30 * 24 * 3600;
const MAX_CLOCK_SKEW_SECONDS = 60;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export interface ScopedSessionClaims {
  sub: string;
  scope: string;
  iat: number;
  exp: number;
  jti: string;
}

export interface SignScopedSessionOptions {
  sub: string;
  scope: string;
  ttlSeconds?: number | undefined;
  nowMs?: number | undefined;
  jti?: string | undefined;
}

export interface VerifyScopedSessionOptions {
  requiredScope?: string | undefined;
  nowMs?: number | undefined;
}

export type VerifyScopedSessionResult =
  | { ok: true; claims: ScopedSessionClaims }
  | { ok: false; reason: "malformed" | "invalid_signature" | "expired" | "scope_mismatch" };

function constantTimeEqualStrings(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr, "utf8");
  const b = Buffer.from(bStr, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getEnvLocalSecret(): string | undefined {
  const raw = process.env.STAGE1_LOCAL_SECRET?.trim();
  return raw && raw.length > 0 ? raw : undefined;
}

/** Return the per-process (or STAGE1_LOCAL_SECRET-bound) 64-hex-char Stage 1 local capability token. */
export function getStage1LocalToken(): string {
  const envSecret = getEnvLocalSecret();
  if (envSecret) {
    // Derive via HMAC so STAGE1_LOCAL_SECRET itself is never exposed to client SSR HTML.
    return crypto.createHmac("sha256", envSecret).update(STAGE1_LOCAL_TOKEN_DOMAIN).digest("hex");
  }
  if (!globalThis.__stage1LocalToken) {
    globalThis.__stage1LocalToken = crypto.randomBytes(32).toString("hex");
  }
  return globalThis.__stage1LocalToken;
}

/** Verify a Stage 1 local capability token in constant time. */
export function verifyStage1LocalToken(candidate: string | null | undefined): boolean {
  if (typeof candidate !== "string" || candidate.length === 0) return false;
  return constantTimeEqualStrings(candidate, getStage1LocalToken());
}

function getScopedSessionSigningKey(): Buffer {
  const rootSecret = getEnvLocalSecret() ?? getStage1LocalToken();
  return crypto.createHmac("sha256", rootSecret).update(SCOPED_SESSION_SIGNING_DOMAIN).digest();
}

function parseScopedSessionClaims(rawJson: string): ScopedSessionClaims | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  if (Object.getOwnPropertyNames(parsed).some((k) => FORBIDDEN_KEYS.has(k))) {
    return null;
  }
  const obj = parsed as Record<string, unknown>;
  const { sub, scope, iat, exp, jti } = obj;
  if (
    typeof sub !== "string" ||
    sub.length === 0 ||
    sub.length > 128 ||
    typeof scope !== "string" ||
    scope.length === 0 ||
    scope.length > 128 ||
    typeof jti !== "string" ||
    jti.length === 0 ||
    jti.length > 128 ||
    typeof iat !== "number" ||
    !Number.isInteger(iat) ||
    iat < 0 ||
    typeof exp !== "number" ||
    !Number.isInteger(exp) ||
    exp <= iat
  ) {
    return null;
  }
  return { sub, scope, iat, exp, jti };
}

/** Sign a short-lived HMAC-SHA256 scoped session token (`v1.<payload>.<sig>`) for Cloud/Gate 4 readiness. */
export function signScopedSessionToken(options: SignScopedSessionOptions): string {
  const sub = options.sub.trim();
  const scope = options.scope.trim();
  if (!sub || sub.length > 128) {
    throw new Error("Invalid session subject");
  }
  if (!scope || scope.length > 128) {
    throw new Error("Invalid session scope");
  }

  const rawTtl = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  if (!Number.isFinite(rawTtl) || rawTtl <= 0 || rawTtl > MAX_TTL_SECONDS) {
    throw new Error("Invalid session TTL");
  }

  const nowMs = options.nowMs ?? Date.now();
  if (!Number.isFinite(nowMs) || nowMs < 0) {
    throw new Error("Invalid session timestamp");
  }

  const iat = Math.floor(nowMs / 1000);
  const exp = iat + Math.ceil(rawTtl);
  const jti = options.jti?.trim() || crypto.randomUUID();
  if (!jti || jti.length > 128) {
    throw new Error("Invalid session jti");
  }

  const claims: ScopedSessionClaims = { sub, scope, iat, exp, jti };
  const payloadB64 = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  const signingInput = `${TOKEN_VERSION}.${payloadB64}`;
  const sigB64 = crypto.createHmac("sha256", getScopedSessionSigningKey()).update(signingInput).digest("base64url");
  return `${signingInput}.${sigB64}`;
}

/** Verify an HMAC-SHA256 scoped session token's signature, expiration, and optional required scope. */
export function verifyScopedSessionToken(
  token: string | null | undefined,
  options?: VerifyScopedSessionOptions
): VerifyScopedSessionResult {
  if (typeof token !== "string" || token.length === 0 || token.length > 4096) {
    return { ok: false, reason: "malformed" };
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    return { ok: false, reason: "malformed" };
  }

  const [version, payloadB64, sigB64] = parts;
  if (
    version !== TOKEN_VERSION ||
    !payloadB64 ||
    !sigB64 ||
    !BASE64URL_RE.test(payloadB64) ||
    !BASE64URL_RE.test(sigB64)
  ) {
    return { ok: false, reason: "malformed" };
  }

  const signingInput = `${version}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac("sha256", getScopedSessionSigningKey())
    .update(signingInput)
    .digest("base64url");

  if (!constantTimeEqualStrings(sigB64, expectedSig)) {
    return { ok: false, reason: "invalid_signature" };
  }

  const claims = parseScopedSessionClaims(Buffer.from(payloadB64, "base64url").toString("utf8"));
  if (!claims) {
    return { ok: false, reason: "malformed" };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  if (nowSec >= claims.exp || claims.iat > nowSec + MAX_CLOCK_SKEW_SECONDS) {
    return { ok: false, reason: "expired" };
  }

  if (options?.requiredScope) {
    const grantedScopes = new Set(claims.scope.split(/\s+/).filter(Boolean));
    if (!grantedScopes.has(options.requiredScope)) {
      return { ok: false, reason: "scope_mismatch" };
    }
  }

  return { ok: true, claims };
}
