import crypto from "node:crypto";
import {
  clampUtf8Bytes,
  MAX_REMOTE_OUTPUT_BYTES,
  type RemoteErrorCode,
  type RemoteExecRequest,
  type RemoteExecResponse,
  RemoteExecResponseSchema,
  type RemoteHealthMode,
  type RemoteHealthResponse,
  RemoteHealthResponseSchema,
} from "./contracts";
import {
  computeCompileCacheKey,
  DRIVER_PROFILES,
  normalizeSourceForCache,
  REMOTE_RESOURCE_LIMITS,
} from "./driver-profiles";

const DEFAULT_WORKER_TIMEOUT_MS = 12_000;
const MAX_RAW_WORKER_RESPONSE_BYTES = 512 * 1024;
const MAX_SIGNATURE_SKEW_SECONDS = 300;
const RATE_WINDOW_MS = 60_000;
const MAX_TRACKED_IDENTITIES = 2048;

export interface RemoteExecContext {
  readonly requestId: string;
  readonly identity: string;
  readonly signal?: AbortSignal | undefined;
}

export type RemoteAdapterResult =
  | { readonly ok: true; readonly response: RemoteExecResponse }
  | {
      readonly ok: false;
      readonly status: 400 | 429 | 502 | 503 | 504;
      readonly code: RemoteErrorCode;
      readonly message: string;
      readonly retryAfterSec?: number | undefined;
    };

export interface RemoteExecutionAdapter {
  readonly mode: RemoteHealthMode;
  readonly configured: boolean;
  execute(request: RemoteExecRequest, context: RemoteExecContext): Promise<RemoteAdapterResult>;
}

export function computeWorkerSignature(
  secret: string,
  timestamp: string,
  rawBody: string
): string {
  const hex = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  return `sha256=${hex}`;
}

export function verifyWorkerSignature(
  secret: string,
  timestamp: string | null,
  signature: string | null,
  rawBody: string,
  options?: { nowMs?: number | undefined; maxSkewSec?: number | undefined }
): boolean {
  if (!secret || !timestamp || !signature) return false;
  if (!/^\d{1,15}$/.test(timestamp)) return false;
  if (!/^sha256=[a-f0-9]{64}$/.test(signature)) return false;

  const tsSec = Number(timestamp);
  const nowSec = Math.floor((options?.nowMs ?? Date.now()) / 1000);
  const maxSkew = options?.maxSkewSec ?? MAX_SIGNATURE_SKEW_SECONDS;
  if (!Number.isSafeInteger(tsSec) || Math.abs(nowSec - tsSec) > maxSkew) {
    return false;
  }

  const expected = computeWorkerSignature(secret, timestamp, rawBody);
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Honest default adapter when no remote Linux gVisor/nsjail worker is configured.
 * Never fabricates or simulates passing C++20/Java 21/Go 1.23 test verdicts.
 */
export class DisabledLocalAdapter implements RemoteExecutionAdapter {
  readonly mode: RemoteHealthMode = "local_disabled";
  readonly configured = false;

  async execute(): Promise<RemoteAdapterResult> {
    return {
      ok: false,
      status: 503,
      code: "REMOTE_COMPILER_UNCONFIGURED",
      message:
        "Tier-2 native compiler worker (C++20/Java 21/Go 1.23) is not configured in this environment. Use the local browser AST stepper for instant tracing or configure REMOTE_EXEC_URL and REMOTE_EXEC_SECRET pointing to a Linux gVisor/nsjail runner.",
    };
  }
}

export interface RemoteHttpWorkerAdapterOptions {
  readonly workerUrl: string;
  readonly signingSecret: string;
  readonly timeoutMs?: number | undefined;
  readonly fetchImpl?: typeof fetch | undefined;
  readonly verifyResponseSignature?: boolean | undefined;
}

function validateWorkerUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("REMOTE_EXEC_URL must be a valid absolute URL");
  }
  if (parsed.username || parsed.password) {
    throw new Error("REMOTE_EXEC_URL must not embed credentials");
  }
  if (parsed.hash) {
    throw new Error("REMOTE_EXEC_URL must not contain a URL fragment");
  }
  const hostname = parsed.hostname.toLowerCase();
  const isLoopback = hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1" || hostname === "[::1]";
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLoopback)) {
    throw new Error("REMOTE_EXEC_URL must use https:// (http:// is allowed only for loopback dev/tests)");
  }
  return parsed.toString();
}

async function readResponseTextCapped(
  res: Response,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false }> {
  const declaredLen = res.headers.get("content-length");
  if (declaredLen !== null) {
    const parsedLen = Number(declaredLen);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return { ok: false };
    }
  }
  if (!res.body) {
    const text = await res.text();
    return Buffer.byteLength(text, "utf8") <= maxBytes ? { ok: true, text } : { ok: false };
  }

  const reader = res.body.getReader();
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
          return { ok: false };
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

function isAbortOrTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === "AbortError" || err.name === "TimeoutError";
}

/**
 * Signed HTTP adapter dispatching validated submissions to a Linux gVisor/nsjail
 * Tier-2 worker service. Fails closed on bad signatures, timeouts, or schema errors.
 */
export class RemoteHttpWorkerAdapter implements RemoteExecutionAdapter {
  readonly mode: RemoteHealthMode = "remote_worker";
  readonly configured = true;

  private readonly workerUrl: string;
  private readonly signingSecret: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly verifyResponseSignature: boolean;

  constructor(options: RemoteHttpWorkerAdapterOptions) {
    this.workerUrl = validateWorkerUrl(options.workerUrl.trim());
    const secret = options.signingSecret.trim();
    if (secret.length < 16) {
      throw new Error("REMOTE_EXEC_SECRET must be at least 16 characters");
    }
    this.signingSecret = secret;
    const rawTimeout = options.timeoutMs ?? DEFAULT_WORKER_TIMEOUT_MS;
    this.timeoutMs =
      Number.isFinite(rawTimeout) && rawTimeout >= 500 && rawTimeout <= 60_000
        ? Math.floor(rawTimeout)
        : DEFAULT_WORKER_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.verifyResponseSignature = options.verifyResponseSignature ?? false;
  }

  async execute(
    request: RemoteExecRequest,
    context: RemoteExecContext
  ): Promise<RemoteAdapterResult> {
    const profile = DRIVER_PROFILES[request.language];
    const normalizedCode = normalizeSourceForCache(request.code);
    const compileCacheKey = computeCompileCacheKey(request.language, normalizedCode);

    const payload = {
      requestId: context.requestId,
      compileCacheKey,
      toolchainId: profile.toolchainId,
      toolchainVersion: profile.toolchainVersion,
      language: request.language,
      code: normalizedCode,
      entryFunction: request.entryFunction,
      tests: request.tests,
      oracleMode: request.oracleMode,
      ...(request.idempotencyKey !== undefined ? { idempotencyKey: request.idempotencyKey } : {}),
      ...(request.problemSlug !== undefined ? { problemSlug: request.problemSlug } : {}),
      limits: REMOTE_RESOURCE_LIMITS,
    };

    const rawBody = JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = computeWorkerSignature(this.signingSecret, timestamp, rawBody);

    const headers: Record<string, string> = {
      "content-type": "application/json",
      "x-codeatelier-timestamp": timestamp,
      "x-codeatelier-signature": signature,
      "x-codeatelier-request-id": context.requestId,
    };
    if (request.idempotencyKey) {
      headers["x-codeatelier-idempotency-key"] = request.idempotencyKey;
    }

    const timeoutSignal = AbortSignal.timeout(this.timeoutMs);
    const signal = context.signal
      ? AbortSignal.any([timeoutSignal, context.signal])
      : timeoutSignal;

    let res: Response;
    try {
      res = await this.fetchImpl(this.workerUrl, {
        method: "POST",
        headers,
        body: rawBody,
        redirect: "error",
        cache: "no-store",
        signal,
      });
    } catch (err) {
      if (isAbortOrTimeoutError(err)) {
        return {
          ok: false,
          status: 504,
          code: "REMOTE_WORKER_TIMEOUT",
          message: `Remote compiler worker timed out after ${this.timeoutMs}ms`,
        };
      }
      return {
        ok: false,
        status: 502,
        code: "REMOTE_WORKER_ERROR",
        message: "Failed to reach remote compiler worker",
      };
    }

    const cappedBody = await readResponseTextCapped(res, MAX_RAW_WORKER_RESPONSE_BYTES);
    if (!cappedBody.ok) {
      return {
        ok: false,
        status: 502,
        code: "REMOTE_WORKER_BAD_RESPONSE",
        message: "Remote compiler worker returned an oversized response",
      };
    }

    const respSig = res.headers.get("x-codeatelier-signature");
    const respTs = res.headers.get("x-codeatelier-timestamp");
    if (this.verifyResponseSignature || respSig !== null) {
      if (!verifyWorkerSignature(this.signingSecret, respTs, respSig, cappedBody.text)) {
        return {
          ok: false,
          status: 502,
          code: "REMOTE_WORKER_SIGNATURE_INVALID",
          message: "Remote compiler worker response failed HMAC signature verification",
        };
      }
    }

    if (!res.ok) {
      if (res.status === 429) {
        return {
          ok: false,
          status: 429,
          code: "RATE_LIMIT_EXCEEDED",
          message: "Remote compiler worker rejected request due to rate limits",
          retryAfterSec: 5,
        };
      }
      if (res.status === 503) {
        return {
          ok: false,
          status: 503,
          code: "QUEUE_OVERLOADED",
          message: "Remote compiler worker queue is temporarily overloaded",
          retryAfterSec: 5,
        };
      }
      if (res.status === 504) {
        return {
          ok: false,
          status: 504,
          code: "REMOTE_WORKER_TIMEOUT",
          message: "Remote compiler worker execution timed out",
        };
      }
      return {
        ok: false,
        status: 502,
        code: "REMOTE_WORKER_ERROR",
        message: `Remote compiler worker returned HTTP ${res.status}`,
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(cappedBody.text);
    } catch {
      return {
        ok: false,
        status: 502,
        code: "REMOTE_WORKER_BAD_RESPONSE",
        message: "Remote compiler worker returned malformed JSON",
      };
    }

    // Clamp stdout/stderr to 64 KB BEFORE schema validation so slightly oversized
    // worker streams are safely truncated and explicitly flagged.
    let candidate = parsedJson;
    if (typeof candidate === "object" && candidate !== null && !Array.isArray(candidate)) {
      const obj = { ...(candidate as Record<string, unknown>) };
      let wasTruncated = obj.truncated === true;
      if (typeof obj.stdout === "string") {
        const clampedOut = clampUtf8Bytes(obj.stdout, MAX_REMOTE_OUTPUT_BYTES);
        obj.stdout = clampedOut.value;
        if (clampedOut.truncated) wasTruncated = true;
      }
      if (typeof obj.stderr === "string") {
        const clampedErr = clampUtf8Bytes(obj.stderr, MAX_REMOTE_OUTPUT_BYTES);
        obj.stderr = clampedErr.value;
        if (clampedErr.truncated) wasTruncated = true;
      }
      obj.truncated = wasTruncated;
      candidate = obj;
    }

    const validated = RemoteExecResponseSchema.safeParse(candidate);
    if (!validated.success) {
      return {
        ok: false,
        status: 502,
        code: "REMOTE_WORKER_BAD_RESPONSE",
        message: "Remote compiler worker response failed schema validation",
      };
    }

    if (
      validated.data.language !== request.language ||
      validated.data.passedCount > validated.data.totalCount
    ) {
      return {
        ok: false,
        status: 502,
        code: "REMOTE_WORKER_BAD_RESPONSE",
        message: "Remote compiler worker returned inconsistent verdict metadata",
      };
    }

    return { ok: true, response: validated.data };
  }
}

export interface ConcurrencyGuardOptions {
  readonly maxActivePerIdentity?: number | undefined;
  readonly maxGlobalQueue?: number | undefined;
  readonly maxPerMinute?: number | undefined;
  readonly windowMs?: number | undefined;
}

export type ConcurrencyAcquireResult =
  | { readonly allowed: true; readonly release: () => void }
  | {
      readonly allowed: false;
      readonly status: 429 | 503;
      readonly code: "RATE_LIMIT_EXCEEDED" | "CONCURRENCY_LIMIT_EXCEEDED" | "QUEUE_OVERLOADED";
      readonly message: string;
      readonly retryAfterSec: number;
    };

/**
 * Single-node in-process admission guard enforcing per-identity concurrency,
 * global queue backpressure, and sliding-window per-minute rate limits.
 * Multi-node production deployments enforce the same contract atomically via
 * `infra/remote-runner/redis-quota.lua`.
 */
export class InProcessConcurrencyGuard {
  private readonly maxActivePerIdentity: number;
  private readonly maxGlobalQueue: number;
  private readonly maxPerMinute: number;
  private readonly windowMs: number;

  private activeGlobal = 0;
  private readonly activeByIdentity = new Map<string, number>();
  private readonly timestampsByIdentity = new Map<string, number[]>();

  constructor(options?: ConcurrencyGuardOptions) {
    this.maxActivePerIdentity =
      options?.maxActivePerIdentity ?? REMOTE_RESOURCE_LIMITS.maxActivePerIdentity;
    this.maxGlobalQueue = options?.maxGlobalQueue ?? REMOTE_RESOURCE_LIMITS.maxGlobalQueue;
    this.maxPerMinute = options?.maxPerMinute ?? REMOTE_RESOURCE_LIMITS.maxRequestsPerMinute;
    this.windowMs = options?.windowMs ?? RATE_WINDOW_MS;
  }

  private pruneExpired(identity: string, nowMs: number): number[] {
    const cutoff = nowMs - this.windowMs;
    const existing = this.timestampsByIdentity.get(identity);
    if (!existing) return [];
    const pruned = existing.filter((ts) => ts > cutoff);
    if (pruned.length === 0) {
      this.timestampsByIdentity.delete(identity);
    } else {
      this.timestampsByIdentity.set(identity, pruned);
    }
    return pruned;
  }

  private sweepIfCrowded(nowMs: number): void {
    if (this.timestampsByIdentity.size <= MAX_TRACKED_IDENTITIES) return;
    for (const key of this.timestampsByIdentity.keys()) {
      this.pruneExpired(key, nowMs);
    }
  }

  acquire(identity: string, nowMs: number = Date.now()): ConcurrencyAcquireResult {
    const safeIdentity = identity.trim() || "anonymous";
    this.sweepIfCrowded(nowMs);

    if (this.activeGlobal >= this.maxGlobalQueue) {
      return {
        allowed: false,
        status: 503,
        code: "QUEUE_OVERLOADED",
        message: "Remote execution queue is at capacity; retry shortly.",
        retryAfterSec: 5,
      };
    }

    const activeForIdentity = this.activeByIdentity.get(safeIdentity) ?? 0;
    if (activeForIdentity >= this.maxActivePerIdentity) {
      return {
        allowed: false,
        status: 429,
        code: "CONCURRENCY_LIMIT_EXCEEDED",
        message: `Maximum concurrent remote executions (${this.maxActivePerIdentity}) reached.`,
        retryAfterSec: 2,
      };
    }

    const recent = this.pruneExpired(safeIdentity, nowMs);
    if (recent.length >= this.maxPerMinute) {
      const oldest = recent[0] ?? nowMs;
      const retryAfterSec = Math.max(
        1,
        Math.ceil((oldest + this.windowMs - nowMs) / 1000)
      );
      return {
        allowed: false,
        status: 429,
        code: "RATE_LIMIT_EXCEEDED",
        message: `Rate limit exceeded (${this.maxPerMinute} remote executions per minute).`,
        retryAfterSec,
      };
    }

    this.activeGlobal += 1;
    this.activeByIdentity.set(safeIdentity, activeForIdentity + 1);
    recent.push(nowMs);
    this.timestampsByIdentity.set(safeIdentity, recent);

    let released = false;
    const release = (): void => {
      if (released) return;
      released = true;
      this.activeGlobal = Math.max(0, this.activeGlobal - 1);
      const current = this.activeByIdentity.get(safeIdentity) ?? 0;
      if (current <= 1) {
        this.activeByIdentity.delete(safeIdentity);
      } else {
        this.activeByIdentity.set(safeIdentity, current - 1);
      }
    };

    return { allowed: true, release };
  }

  snapshot(): { activeGlobal: number; trackedIdentities: number } {
    return {
      activeGlobal: this.activeGlobal,
      trackedIdentities: this.timestampsByIdentity.size,
    };
  }

  reset(): void {
    this.activeGlobal = 0;
    this.activeByIdentity.clear();
    this.timestampsByIdentity.clear();
  }
}

export function resolveRemoteExecutionAdapter(
  env: NodeJS.ProcessEnv = process.env
): RemoteExecutionAdapter {
  const workerUrl = env.REMOTE_EXEC_URL?.trim();
  const signingSecret = env.REMOTE_EXEC_SECRET?.trim();
  if (!workerUrl || !signingSecret || signingSecret.length < 16) {
    return new DisabledLocalAdapter();
  }
  try {
    return new RemoteHttpWorkerAdapter({
      workerUrl,
      signingSecret,
      verifyResponseSignature: env.REMOTE_EXEC_VERIFY_RESPONSE_SIG === "true",
    });
  } catch {
    return new DisabledLocalAdapter();
  }
}

/**
 * Produce an honest health snapshot containing zero secrets, URLs, or credentials.
 */
export function buildRemoteHealthResponse(
  adapter: RemoteExecutionAdapter = resolveRemoteExecutionAdapter()
): RemoteHealthResponse {
  const configured = adapter.configured;
  const response: RemoteHealthResponse = {
    configured,
    mode: adapter.mode,
    languages: ["cpp", "java", "go"],
    toolchains: {
      cpp: DRIVER_PROFILES.cpp.toolchainVersion,
      java: DRIVER_PROFILES.java.toolchainVersion,
      go: DRIVER_PROFILES.go.toolchainVersion,
    },
    limits: REMOTE_RESOURCE_LIMITS,
    isolationTier: configured
      ? "remote_microvm (gVisor runsc / nsjail, network=none)"
      : "local_disabled (Tier-1 browser AST stepper only)",
    note: configured
      ? "Remote Tier-2 compiler worker configured via signed HMAC-SHA256 transport."
      : "No remote compiler worker configured (set REMOTE_EXEC_URL and REMOTE_EXEC_SECRET on Linux gVisor/nsjail deployment). Local C++20/Java 21/Go 1.23 stepping uses the browser AST dialect honestly.",
  };
  return RemoteHealthResponseSchema.parse(response);
}

declare global {
  var __codeAtelierRemoteExecGuard: InProcessConcurrencyGuard | undefined;
}

export function getGlobalRemoteConcurrencyGuard(): InProcessConcurrencyGuard {
  if (!globalThis.__codeAtelierRemoteExecGuard) {
    globalThis.__codeAtelierRemoteExecGuard = new InProcessConcurrencyGuard();
  }
  return globalThis.__codeAtelierRemoteExecGuard;
}
