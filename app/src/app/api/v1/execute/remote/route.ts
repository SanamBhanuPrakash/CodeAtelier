import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAllowedLocalHostHeader } from "@/proxy";
import {
  verifyScopedSessionToken,
  verifyStage1LocalToken,
} from "@/lib/local-auth-token";
import {
  MAX_REMOTE_REQUEST_BODY_BYTES,
  type RemoteErrorCode,
  RemoteExecRequestSchema,
} from "@/lib/remote-exec/contracts";
import { validateRemoteSourceSafety } from "@/lib/remote-exec/safety";
import {
  buildRemoteHealthResponse,
  getGlobalRemoteConcurrencyGuard,
  resolveRemoteExecutionAdapter,
} from "@/lib/remote-exec/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(
  status: number,
  code: RemoteErrorCode,
  message: string,
  extra?: {
    detail?: string | undefined;
    line?: number | undefined;
    retryAfterSec?: number | undefined;
    issues?: readonly unknown[] | undefined;
  }
): NextResponse {
  const payload: Record<string, unknown> = {
    ok: false,
    code,
    message,
  };
  if (extra?.detail !== undefined) payload.detail = extra.detail;
  if (extra?.line !== undefined) payload.line = extra.line;
  if (extra?.retryAfterSec !== undefined) payload.retryAfterSec = extra.retryAfterSec;
  if (extra?.issues !== undefined) payload.issues = extra.issues.slice(0, 32);

  const headers: Record<string, string> = {
    "cache-control": "no-store",
  };
  if (extra?.retryAfterSec !== undefined) {
    headers["retry-after"] = String(extra.retryAfterSec);
  }
  return NextResponse.json(payload, { status, headers });
}

function isAllowedOrigin(req: NextRequest, host: string | null): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const normalizedHost = host?.trim().toLowerCase() ?? "";
  const expectedLocalOrigin = `http://${normalizedHost}`;
  const customOrigins =
    process.env.ALLOWED_ORIGINS?.split(",")
      .map((s) => s.trim())
      .filter(Boolean) ?? [];
  return (
    origin === expectedLocalOrigin ||
    origin === `https://${normalizedHost}` ||
    customOrigins.includes(origin)
  );
}

function authenticateRequest(
  req: NextRequest
): { ok: true; identity: string } | { ok: false; message: string } {
  const authHeader = req.headers.get("authorization");
  if (authHeader !== null) {
    const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
    if (!match || !match[1]) {
      return { ok: false, message: "Malformed Authorization Bearer header" };
    }
    const verified = verifyScopedSessionToken(match[1], {
      requiredScope: "remote:exec",
    });
    if (!verified.ok) {
      return { ok: false, message: "Invalid or expired scoped session token" };
    }
    return { ok: true, identity: `session:${verified.claims.sub}` };
  }

  const localToken = req.headers.get("x-local-app-token");
  if (!verifyStage1LocalToken(localToken)) {
    return { ok: false, message: "Invalid local session capability token" };
  }
  // Never key localhost rate limits off spoofable X-Forwarded-For headers.
  return { ok: true, identity: "local:stage1" };
}

async function readBodyWithinLimit(
  req: NextRequest,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false; tooLarge: true }> {
  const declaredLen = req.headers.get("content-length");
  if (declaredLen !== null) {
    const parsedLen = Number(declaredLen);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return { ok: false, tooLarge: true };
    }
  }

  if (!req.body) {
    const text = await req.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      return { ok: false, tooLarge: true };
    }
    return { ok: true, text };
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          return { ok: false, tooLarge: true };
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder("utf-8", { fatal: false }).decode(combined) };
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const host = req.headers.get("host");
  if (!isAllowedLocalHostHeader(host)) {
    return jsonError(403, "INVALID_HOST", "Invalid Host header");
  }

  const health = buildRemoteHealthResponse(resolveRemoteExecutionAdapter());
  return NextResponse.json(health, {
    status: 200,
    headers: { "cache-control": "no-store" },
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  // 1. Strict Host, Fetch-Metadata, Origin, Content-Type, and Token checks matching /api/ai
  const host = req.headers.get("host");
  if (!isAllowedLocalHostHeader(host)) {
    return jsonError(403, "INVALID_HOST", "Invalid Host header");
  }

  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin") {
    return jsonError(403, "INVALID_ORIGIN", "Cross-site fetch rejected");
  }

  if (!isAllowedOrigin(req, host)) {
    return jsonError(403, "INVALID_ORIGIN", "Origin mismatch");
  }

  const contentType = req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return jsonError(415, "UNSUPPORTED_MEDIA_TYPE", "Content-Type must be application/json");
  }

  const auth = authenticateRequest(req);
  if (!auth.ok) {
    return jsonError(401, "UNAUTHORIZED", auth.message);
  }

  // 2. Hard body byte cap (streaming check prevents spoofed Content-Length OOM)
  const rawBody = await readBodyWithinLimit(req, MAX_REMOTE_REQUEST_BODY_BYTES);
  if (!rawBody.ok) {
    return jsonError(
      413,
      "PAYLOAD_TOO_LARGE",
      `Request body exceeds ${MAX_REMOTE_REQUEST_BODY_BYTES} bytes`
    );
  }

  // 3. Parse JSON & enforce Zod v4 request contract
  let bodyJson: unknown;
  try {
    bodyJson = JSON.parse(rawBody.text);
  } catch {
    return jsonError(400, "INVALID_REQUEST", "Invalid JSON body");
  }

  const parsed = RemoteExecRequestSchema.safeParse(bodyJson);
  if (!parsed.success) {
    return jsonError(400, "INVALID_REQUEST", "Request validation failed", {
      issues: parsed.error.issues,
    });
  }

  // 4. Pre-flight static source security validator (blocks bombs, escapes, syscalls)
  const safety = validateRemoteSourceSafety(parsed.data.language, parsed.data.code);
  if (!safety.safe) {
    return jsonError(400, "SAFETY_POLICY_VIOLATION", safety.reason, {
      detail: safety.code,
      line: safety.line,
    });
  }

  // 5. Admission guard: per-identity concurrency (2), global queue (50), rate limit (20/min)
  const guard = getGlobalRemoteConcurrencyGuard();
  const slot = guard.acquire(auth.identity);
  if (!slot.allowed) {
    return jsonError(slot.status, slot.code, slot.message, {
      retryAfterSec: slot.retryAfterSec,
    });
  }

  try {
    const adapter = resolveRemoteExecutionAdapter();
    const result = await adapter.execute(parsed.data, {
      requestId: crypto.randomUUID(),
      identity: auth.identity,
      signal: req.signal,
    });

    if (!result.ok) {
      return jsonError(result.status, result.code, result.message, {
        retryAfterSec: result.retryAfterSec,
      });
    }

    return NextResponse.json(result.response, {
      status: 200,
      headers: { "cache-control": "no-store" },
    });
  } finally {
    slot.release();
  }
}
