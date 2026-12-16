import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { loadPyodide, type PyodideInterface } from "pyodide";

const anthropicMocks = vi.hoisted(() => {
  const create = vi.fn();
  const ctor = vi.fn();
  class MockAPIError extends Error {
    status: number;
    constructor(status: number, message = "Upstream API error") {
      super(message);
      this.name = "APIError";
      this.status = status;
    }
  }
  class MockAnthropic {
    static APIError = MockAPIError;
    messages = { create };
    constructor(opts: { apiKey?: string }) {
      ctor(opts);
    }
  }
  return { create, ctor, MockAnthropic, MockAPIError };
});

vi.mock("@anthropic-ai/sdk", () => ({
  default: anthropicMocks.MockAnthropic,
  APIError: anthropicMocks.MockAPIError,
}));

import { POST as aiPost } from "@/app/api/ai/route";
import { isAllowedLocalHostHeader, proxy } from "@/proxy";
import {
  getStage1LocalToken,
  signScopedSessionToken,
  verifyScopedSessionToken,
  verifyStage1LocalToken,
} from "@/lib/local-auth-token";
import { PlaybackClock } from "@/lib/playback-clock";
import { JsSandboxClient, LintItemSchema } from "@/lib/js-sandbox-client";
import { CompiledEventsArtifactSchema, ExportBackupSchema, scrubAiPii } from "@/lib/schemas";
import { CURATED_SEED_PROBLEMS } from "@/lib/curated-seed";
import manifest from "@/lib/sandbox-manifest.json";

const ENV_SNAPSHOT = {
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  STAGE1_AI_DAILY_LIMIT: process.env.STAGE1_AI_DAILY_LIMIT,
  APP_HOSTNAMES: process.env.APP_HOSTNAMES,
  ALLOWED_HOSTS: process.env.ALLOWED_HOSTS,
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
  STAGE1_LOCAL_SECRET: process.env.STAGE1_LOCAL_SECRET,
};

function restoreEnv(): void {
  for (const [k, v] of Object.entries(ENV_SNAPSHOT)) {
    if (v === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = v;
    }
  }
}

function buildAiRequest(
  body: unknown,
  extraHeaders: Record<string, string> = {},
  tokenOverride?: string
): NextRequest {
  const token = tokenOverride ?? getStage1LocalToken();
  return new NextRequest("http://localhost:3000/api/ai", {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      "sec-fetch-site": "same-origin",
      "content-type": "application/json",
      "x-local-app-token": token,
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

describe("Gate 1 — /api/ai Route Security, BYOK Isolation, Schema & PII Scrubbing", () => {
  beforeEach(() => {
    anthropicMocks.create.mockReset();
    anthropicMocks.ctor.mockReset();
    globalThis.__stage1AiDailyCount = undefined;
  });

  afterEach(() => {
    restoreEnv();
    globalThis.__stage1AiDailyCount = undefined;
  });

  it("rejects invalid non-empty x-byok-anthropic-key with 400 and NEVER falls back to server ANTHROPIC_API_KEY", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-server-secret-key-0123456789";

    for (const badKey of ["invalid-key", "sk-ant-short", "sk-proj-wrongprefix123456"]) {
      const req = buildAiRequest(
        {
          action: "clarify_chunk",
          chunk: "enumerate(nums)",
          codeContext: "for i, x in enumerate(nums):",
          voice: "plain",
        },
        { "x-byok-anthropic-key": badKey }
      );
      const res = await aiPost(req);
      const json = (await res.json()) as { ok?: boolean; error?: string };

      expect(res.status, `Expected 400 for key "${badKey}"`).toBe(400);
      expect(json.ok).toBe(false);
      expect(json.error).toMatch(/Invalid BYOK API key/i);
    }

    expect(anthropicMocks.ctor).not.toHaveBeenCalled();
    expect(anthropicMocks.create).not.toHaveBeenCalled();
  });

  it("does NOT let empty or whitespace x-byok-anthropic-key bypass checkAndIncrementDailyCap", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-server-secret-key-0123456789";
    process.env.STAGE1_AI_DAILY_LIMIT = "1";

    anthropicMocks.create.mockResolvedValue({
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: JSON.stringify({
            plain: "Yields (index, value) pairs.",
            story: "Hands each item a numbered ticket.",
            breaks: "Tracks loop offset, not heap order.",
          }),
        },
      ],
    });

    const firstRes = await aiPost(
      buildAiRequest(
        {
          action: "clarify_chunk",
          chunk: "enumerate",
          codeContext: "for i, v in enumerate(arr):",
          voice: "plain",
        },
        { "x-byok-anthropic-key": "   " }
      )
    );
    expect(firstRes.status).toBe(200);
    const firstBody = (await firstRes.json()) as { ok?: boolean; remaining?: number };
    expect(firstBody.ok).toBe(true);
    expect(firstBody.remaining).toBe(0);
    expect(anthropicMocks.ctor).toHaveBeenCalledWith({
      apiKey: "sk-ant-server-secret-key-0123456789",
    });

    const secondRes = await aiPost(
      buildAiRequest(
        {
          action: "clarify_chunk",
          chunk: "enumerate",
          codeContext: "for i, v in enumerate(arr):",
          voice: "plain",
        },
        { "x-byok-anthropic-key": "" }
      )
    );
    expect(secondRes.status).toBe(429);
    const secondBody = (await secondRes.json()) as { ok?: boolean; offlineFallback?: boolean };
    expect(secondBody.ok).toBe(false);
    expect(secondBody.offlineFallback).toBe(true);
    expect(anthropicMocks.create).toHaveBeenCalledTimes(1);
  });

  it("isolates valid sk-ant-... BYOK calls from server daily cap and server key", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-server-secret-key-0123456789";
    process.env.STAGE1_AI_DAILY_LIMIT = "1";
    const today = new Date().toISOString().slice(0, 10);
    globalThis.__stage1AiDailyCount = { day: today, count: 1 };

    anthropicMocks.create.mockResolvedValue({
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: JSON.stringify({
            plain: "Tuple unpacking assigns both values.",
            story: "Splits a two-slot parcel into two labels.",
            breaks: "Requires exact arity match.",
          }),
        },
      ],
    });

    const byokKey = "sk-ant-api03-valid_byok_key_123456";
    const res = await aiPost(
      buildAiRequest(
        {
          action: "clarify_chunk",
          chunk: "a, b = pair",
          codeContext: "a, b = pair",
          voice: "plain",
        },
        { "x-byok-anthropic-key": byokKey }
      )
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok?: boolean; remaining?: number };
    expect(json.ok).toBe(true);
    expect(json.remaining).toBe(999);
    expect(anthropicMocks.ctor).toHaveBeenCalledWith({ apiKey: byokKey });
    expect(globalThis.__stage1AiDailyCount?.count).toBe(1);
  });

  it("returns 502 with offlineFallback: true on malformed JSON, schema mismatch, truncation, or upstream APIError without charging quota", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-server-secret-key-0123456789";
    process.env.STAGE1_AI_DAILY_LIMIT = "5";

    // 1. Malformed JSON
    anthropicMocks.create.mockResolvedValueOnce({
      stop_reason: "end_turn",
      content: [{ type: "text", text: "{not valid json" }],
    });
    const malformedRes = await aiPost(
      buildAiRequest({
        action: "clarify_chunk",
        chunk: "zip",
        codeContext: "zip(a, b)",
        voice: "plain",
      })
    );
    expect(malformedRes.status).toBe(502);
    expect(await malformedRes.json()).toMatchObject({ ok: false, offlineFallback: true });

    // 2. Valid JSON failing schema (decode_byop breaks < 25 chars)
    anthropicMocks.create.mockResolvedValueOnce({
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: JSON.stringify({
            plain: "Summary",
            story: "Analogy",
            breaks: "too short",
            inputShape: "list[int]",
            outputShape: "int",
            hiddenRules: [],
          }),
        },
      ],
    });
    const badSchemaRes = await aiPost(
      buildAiRequest({
        action: "decode_byop",
        rawStatement: "Given an integer array, return the maximum subarray sum.",
      })
    );
    expect(badSchemaRes.status).toBe(502);
    expect(await badSchemaRes.json()).toMatchObject({ ok: false, offlineFallback: true });

    // 3. Truncated output (max_tokens)
    anthropicMocks.create.mockResolvedValueOnce({
      stop_reason: "max_tokens",
      content: [{ type: "text", text: '{"plain":"cut' }],
    });
    const truncRes = await aiPost(
      buildAiRequest({
        action: "clarify_chunk",
        chunk: "zip",
        codeContext: "zip(a, b)",
        voice: "plain",
      })
    );
    expect(truncRes.status).toBe(502);
    expect(await truncRes.json()).toMatchObject({ ok: false, offlineFallback: true });

    // 4. Upstream Anthropic.APIError
    anthropicMocks.create.mockRejectedValueOnce(new anthropicMocks.MockAPIError(503, "Overloaded"));
    const apiErrRes = await aiPost(
      buildAiRequest({
        action: "clarify_chunk",
        chunk: "zip",
        codeContext: "zip(a, b)",
        voice: "plain",
      })
    );
    expect(apiErrRes.status).toBe(502);
    expect(await apiErrRes.json()).toMatchObject({ ok: false, offlineFallback: true });

    // None of the 4 failed upstream responses should increment the daily cap
    expect(globalThis.__stage1AiDailyCount?.count ?? 0).toBe(0);
  });

  it("forwards voice cleanly into clarify_chunk and explain_back_check prompts", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-server-secret-key-0123456789";

    anthropicMocks.create.mockResolvedValueOnce({
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: JSON.stringify({
            plain: "Uses a hash table lookup.",
            story: "Checks an index card cabinet.",
            breaks: "Requires hashable keys.",
          }),
        },
      ],
    });
    const clarifyRes = await aiPost(
      buildAiRequest({
        action: "clarify_chunk",
        chunk: "seen[x]",
        codeContext: "if x in seen: return seen[x]",
        voice: "story",
      })
    );
    expect(clarifyRes.status).toBe(200);
    const clarifyArg = anthropicMocks.create.mock.calls[0]?.[0] as {
      messages: Array<{ content: string }>;
    };
    expect(clarifyArg.messages[0]?.content).toContain("Preferred voice: story");

    anthropicMocks.create.mockResolvedValueOnce({
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: JSON.stringify({
            tier: "clear",
            feedbackPlain: "Accurate O(n) invariant.",
            feedbackStory: "Every locker lookup avoids rescanning.",
            missingIdea: "",
          }),
        },
      ],
    });
    const explainRes = await aiPost(
      buildAiRequest({
        action: "explain_back_check",
        problemTitle: "Two Sum",
        rawStatement: "Return two indices adding to target.",
        userCode: "def two_sum(nums, target):\n    pass",
        explainText: "I store seen numbers in a dict to look up the complement in O(1).",
        voice: "story",
      })
    );
    expect(explainRes.status).toBe(200);
    const explainArg = anthropicMocks.create.mock.calls[1]?.[0] as {
      messages: Array<{ content: string }>;
    };
    expect(explainArg.messages[0]?.content).toContain("Preferred voice: story");
  });

  it("scrubAiPii redacts emails, sk-/sk-ant- keys, and Bearer tokens while keeping @lru_cache intact", async () => {
    const raw = [
      "@lru_cache(maxsize=None)",
      "@functools.lru_cache",
      "def solve():",
      "    email = 'alice.dev+tag@example.com'",
      "    ant_key = 'sk-ant-api03-secretToken123456'",
      "    std_key = 'sk-proj-secretToken1234567890'",
      "    hdr = 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abc_123.sig=='",
    ].join("\n");

    const scrubbed = scrubAiPii(raw);
    expect(scrubbed).toContain("@lru_cache(maxsize=None)");
    expect(scrubbed).toContain("@functools.lru_cache");
    expect(scrubbed).not.toContain("alice.dev+tag@example.com");
    expect(scrubbed).toContain("[REDACTED_EMAIL]");
    expect(scrubbed).not.toContain("sk-ant-api03-secretToken123456");
    expect(scrubbed).not.toContain("sk-proj-secretToken1234567890");
    expect(scrubbed).toContain("[REDACTED_API_KEY]");
    expect(scrubbed).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(scrubbed).toContain("Bearer [REDACTED]");

    // Verify end-to-end prompt sanitization in /api/ai
    process.env.ANTHROPIC_API_KEY = "sk-ant-server-secret-key-0123456789";
    anthropicMocks.create.mockResolvedValueOnce({
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: JSON.stringify({
            plain: "Memoizes pure function outputs.",
            story: "Pins answers on a lookup board.",
            breaks: "Arguments must be hashable.",
          }),
        },
      ],
    });
    const res = await aiPost(
      buildAiRequest({
        action: "clarify_chunk",
        chunk: "@lru_cache",
        codeContext: "@lru_cache\n# owner: bob@corp.io Bearer tok_12345678 sk-ant-secret987654321",
        voice: "plain",
      })
    );
    expect(res.status).toBe(200);
    const callArg = anthropicMocks.create.mock.calls[0]?.[0] as {
      messages: Array<{ content: string }>;
    };
    const promptContent = callArg.messages[0]?.content ?? "";
    expect(promptContent).toContain("@lru_cache");
    expect(promptContent).not.toContain("bob@corp.io");
    expect(promptContent).not.toContain("tok_12345678");
    expect(promptContent).not.toContain("sk-ant-secret987654321");
  });
});

describe("Gate 1 — proxy.ts Host Allowlist & local-auth-token.ts Scoped Sessions", () => {
  afterEach(() => {
    restoreEnv();
    globalThis.__stage1LocalToken = undefined;
  });

  it("merges APP_HOSTNAMES + ALLOWED_HOSTS cleanly and rejects wildcards, paths, and ports in env allowlists", () => {
    process.env.APP_HOSTNAMES = "app.internal, preview-1.example.com, *.wildcard.com, path.example.com/admin";
    process.env.ALLOWED_HOSTS = "custom.local, port-in-env.com:8080, bad..dots.com, @bad";

    expect(isAllowedLocalHostHeader("localhost:3000")).toBe(true);
    expect(isAllowedLocalHostHeader("[::1]:3100")).toBe(true);
    expect(isAllowedLocalHostHeader("app.internal")).toBe(true);
    expect(isAllowedLocalHostHeader("preview-1.example.com:443")).toBe(true);
    expect(isAllowedLocalHostHeader("custom.local:8443")).toBe(true);

    // Rejected malformed/dangerous allowlist entries & invalid Host headers
    expect(isAllowedLocalHostHeader("*.wildcard.com")).toBe(false);
    expect(isAllowedLocalHostHeader("sub.wildcard.com")).toBe(false);
    expect(isAllowedLocalHostHeader("path.example.com")).toBe(false);
    expect(isAllowedLocalHostHeader("path.example.com/admin")).toBe(false);
    expect(isAllowedLocalHostHeader("port-in-env.com:8080")).toBe(false);
    expect(isAllowedLocalHostHeader("bad..dots.com")).toBe(false);
    expect(isAllowedLocalHostHeader("localhost:0")).toBe(false);
    expect(isAllowedLocalHostHeader("localhost:65536")).toBe(false);
    expect(isAllowedLocalHostHeader("[::1]:0")).toBe(false);
    expect(isAllowedLocalHostHeader("[::1]:70000")).toBe(false);

    const okReq = new NextRequest("http://app.internal:3000/solve/two-sum-index-lookup", {
      headers: { host: "app.internal:3000" },
    });
    expect(proxy(okReq).status).toBe(200);

    const badReq = new NextRequest("http://evil.com/solve/two-sum-index-lookup", {
      headers: { host: "evil.com" },
    });
    expect(proxy(badReq).status).toBe(403);
  });

  it("verifies signScopedSessionToken / verifyScopedSessionToken signatures, scopes, expiry, and STAGE1_LOCAL_SECRET binding", () => {
    process.env.STAGE1_LOCAL_SECRET = "super-secret-stage1-key-alpha";
    const token = getStage1LocalToken();
    expect(token).not.toContain("super-secret-stage1-key-alpha");
    expect(verifyStage1LocalToken(token)).toBe(true);

    const nowMs = 1_797_240_000_000;
    const sessionToken = signScopedSessionToken({
      sub: "learner-42",
      scope: "trace:run ai:clarify",
      ttlSeconds: 120,
      nowMs,
      jti: "jti-001",
    });

    const okRes = verifyScopedSessionToken(sessionToken, {
      requiredScope: "ai:clarify",
      nowMs: nowMs + 60_000,
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.claims.sub).toBe("learner-42");
      expect(okRes.claims.jti).toBe("jti-001");
    }

    // Scope mismatch
    expect(
      verifyScopedSessionToken(sessionToken, {
        requiredScope: "admin:delete",
        nowMs,
      })
    ).toEqual({ ok: false, reason: "scope_mismatch" });

    // Expired token
    expect(
      verifyScopedSessionToken(sessionToken, {
        requiredScope: "trace:run",
        nowMs: nowMs + 120_000,
      })
    ).toEqual({ ok: false, reason: "expired" });

    // Tampered payload
    const parts = sessionToken.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({ sub: "admin", scope: "admin:delete", iat: 1, exp: 9999999999, jti: "x" }),
      "utf8"
    ).toString("base64url");
    expect(verifyScopedSessionToken(`${parts[0]}.${tamperedPayload}.${parts[2]}`, { nowMs })).toEqual({
      ok: false,
      reason: "invalid_signature",
    });

    // Malformed tokens
    expect(verifyScopedSessionToken("")).toEqual({ ok: false, reason: "malformed" });
    expect(verifyScopedSessionToken("v2.abc.def")).toEqual({ ok: false, reason: "malformed" });
    expect(verifyScopedSessionToken("v1.bad!char.sig")).toEqual({ ok: false, reason: "malformed" });

    // Secret rotation invalidates tokens & updates capability token
    process.env.STAGE1_LOCAL_SECRET = "super-secret-stage1-key-beta";
    expect(verifyStage1LocalToken(token)).toBe(false);
    expect(verifyScopedSessionToken(sessionToken, { nowMs })).toEqual({
      ok: false,
      reason: "invalid_signature",
    });
  });
});

describe("Gate 1 — build-sandbox <meta> CSP & SRI Integrity", () => {
  it("embeds strict <meta http-equiv='Content-Security-Policy'> without frame-ancestors and matches exact SHA-384 SRI hashes", () => {
    const root = process.cwd();
    const runnerHtml = fs.readFileSync(path.join(root, "public", "sandbox", "runner.html"), "utf8");
    const jsRunnerHtml = fs.readFileSync(path.join(root, "public", "sandbox", "js-runner.html"), "utf8");
    const runnerBundle = fs.readFileSync(path.join(root, "public", "sandbox", "runner.bundle.js"));
    const jsRunnerBundle = fs.readFileSync(path.join(root, "public", "sandbox", "js-runner.bundle.js"));

    const expectedRunnerSri = `sha384-${crypto.createHash("sha384").update(runnerBundle).digest("base64")}`;
    const expectedJsRunnerSri = `sha384-${crypto.createHash("sha384").update(jsRunnerBundle).digest("base64")}`;

    expect(manifest.runnerSri).toBe(expectedRunnerSri);
    expect(manifest.jsRunnerSri).toBe(expectedJsRunnerSri);

    const runnerMetaMatch = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"\s*\/?>/i.exec(runnerHtml);
    const jsMetaMatch = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"\s*\/?>/i.exec(jsRunnerHtml);
    expect(runnerMetaMatch?.[1]).toBeTruthy();
    expect(jsMetaMatch?.[1]).toBeTruthy();

    const runnerMetaCsp = runnerMetaMatch![1]!;
    const jsMetaCsp = jsMetaMatch![1]!;

    expect(runnerMetaCsp).toContain("default-src 'none'");
    expect(runnerMetaCsp).toContain(`'${expectedRunnerSri}'`);
    expect(runnerMetaCsp).toContain("'wasm-unsafe-eval'");
    expect(runnerMetaCsp).toContain("connect-src 'none'");
    expect(runnerMetaCsp).not.toContain("frame-ancestors");
    expect(runnerHtml).toContain(`integrity="${expectedRunnerSri}"`);

    expect(jsMetaCsp).toContain("default-src 'none'");
    expect(jsMetaCsp).toContain(`'${expectedJsRunnerSri}'`);
    expect(jsMetaCsp).toContain("connect-src 'none'");
    expect(jsMetaCsp).not.toContain("'unsafe-eval'");
    expect(jsMetaCsp).not.toContain("'unsafe-inline'");
    expect(jsMetaCsp).not.toContain("frame-ancestors");
    expect(jsRunnerHtml).toContain(`integrity="${expectedJsRunnerSri}"`);

    // HTTP CSP in manifest retains frame-ancestors 'self'
    expect(manifest.runnerCsp).toContain("frame-ancestors 'self'");
    expect(manifest.jsRunnerCsp).toContain("frame-ancestors 'self'");

    // Verify public/pyodide/*.py matches src/python/*.py and manifest SHA-256
    for (const pyName of ["tracer.py", "error_rules.py"] as const) {
      const srcBytes = fs.readFileSync(path.join(root, "src", "python", pyName));
      const pubBytes = fs.readFileSync(path.join(root, "public", "pyodide", pyName));
      expect(pubBytes.equals(srcBytes)).toBe(true);
      const actualSha256 = crypto.createHash("sha256").update(pubBytes).digest("hex");
      expect(manifest.assets[`/pyodide/${pyName}`]).toBe(actualSha256);
    }
  });
});

describe("Gate 1 — PlaybackClock Reduced-Motion, JsSandboxClient & Schema Bounds", () => {
  const origWindow = globalThis.window;
  const origRaf = globalThis.requestAnimationFrame;
  const origCancelRaf = globalThis.cancelAnimationFrame;

  afterEach(() => {
    Object.defineProperty(globalThis, "window", { value: origWindow, configurable: true, writable: true });
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCancelRaf;
  });

  it("keeps PlaybackClock speed at 1x (never 4x) under prefers-reduced-motion: reduce, responds to change events, and unbinds on dispose()", () => {
    const changeListeners = new Set<(ev: MediaQueryListEvent) => void>();
    const mockMql = {
      matches: true,
      media: "(prefers-reduced-motion: reduce)",
      onchange: null,
      addEventListener: vi.fn((type: string, cb: EventListenerOrEventListenerObject) => {
        if (type === "change" && typeof cb === "function") {
          changeListeners.add(cb as (ev: MediaQueryListEvent) => void);
        }
      }),
      removeEventListener: vi.fn((type: string, cb: EventListenerOrEventListenerObject) => {
        if (type === "change" && typeof cb === "function") {
          changeListeners.delete(cb as (ev: MediaQueryListEvent) => void);
        }
      }),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    } as unknown as MediaQueryList;

    Object.defineProperty(globalThis, "window", {
      value: {
        matchMedia: vi.fn(() => mockMql),
      },
      configurable: true,
      writable: true,
    });

    const rafQueue: FrameRequestCallback[] = [];
    let rafHandle = 0;
    globalThis.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      rafQueue.push(cb);
      return ++rafHandle;
    });
    globalThis.cancelAnimationFrame = vi.fn();

    const clock = new PlaybackClock({ durationSec: 1.0, loop: true });
    expect(clock.isReducedMotion()).toBe(true);
    expect(clock.getState().speed).toBe(1);
    expect(changeListeners.size).toBe(1);

    const seenStates: Array<{ speed: number; reducedMotion: boolean; progress: number }> = [];
    clock.subscribe((st) => {
      seenStates.push({ speed: st.speed, reducedMotion: st.reducedMotion, progress: st.progress });
    });

    // Advance one frame clamped at dt = 1/30s on 1.0s duration -> progress advances 1x (~0.0333), NEVER 4x (~0.1333)
    clock.play();
    const firstCb = rafQueue.shift();
    expect(firstCb).toBeDefined();
    firstCb!(performance.now() + 100);
    expect(clock.getState().speed).toBe(1);
    expect(clock.getState().progress).toBeCloseTo(1 / 30, 3);
    expect(clock.getState().progress).toBeLessThan(0.05);

    // Dynamic "change" event toggling reduced motion off, then on
    for (const listener of changeListeners) {
      listener({ matches: false } as MediaQueryListEvent);
    }
    expect(clock.isReducedMotion()).toBe(false);
    expect(clock.getState().reducedMotion).toBe(false);

    for (const listener of changeListeners) {
      listener({ matches: true } as MediaQueryListEvent);
    }
    expect(clock.isReducedMotion()).toBe(true);
    expect(clock.getState().speed).toBe(1);

    // Dispose unbinds change listener cleanly
    clock.dispose();
    expect(mockMql.removeEventListener).toHaveBeenCalledWith("change", expect.any(Function));
    expect(changeListeners.size).toBe(0);
    const countBefore = seenStates.length;
    for (const listener of changeListeners) {
      listener({ matches: false } as MediaQueryListEvent);
    }
    expect(seenStates.length).toBe(countBefore);
  });

  it("enforces ExportBackupSchema <= 500 problems, CompiledEventsArtifactSchema <= 500 keyframes, and JsSandboxClient guardrails", async () => {
    const sampleProblem = CURATED_SEED_PROBLEMS[0]!;
    const okBackup = ExportBackupSchema.safeParse({
      version: 1,
      exportedAtIso: new Date().toISOString(),
      problems: Array.from({ length: 500 }, (_, i) => ({
        ...sampleProblem,
        id: `prob-${i}`,
      })),
      notesByProblemId: {},
    });
    expect(okBackup.success).toBe(true);

    const tooManyBackup = ExportBackupSchema.safeParse({
      version: 1,
      exportedAtIso: new Date().toISOString(),
      problems: Array.from({ length: 501 }, (_, i) => ({
        ...sampleProblem,
        id: `prob-${i}`,
      })),
      notesByProblemId: {},
    });
    expect(tooManyBackup.success).toBe(false);

    const okKeyframes = CompiledEventsArtifactSchema.safeParse({
      schemaVersion: 4,
      cleanCode: "let x = 1;",
      heapInit: [],
      keyframes: Array.from({ length: 500 }, (_, step) => ({
        step,
        stdoutSoFar: "",
        frames: [],
        heap: [],
      })),
      steps: [],
      stdout: "",
      truncatedReason: "none",
      autopsy: null,
      needInput: null,
    });
    expect(okKeyframes.success).toBe(true);

    const tooManyKeyframes = CompiledEventsArtifactSchema.safeParse({
      schemaVersion: 4,
      cleanCode: "let x = 1;",
      heapInit: [],
      keyframes: Array.from({ length: 501 }, (_, step) => ({
        step,
        stdoutSoFar: "",
        frames: [],
        heap: [],
      })),
      steps: [],
      stdout: "",
      truncatedReason: "none",
      autopsy: null,
      needInput: null,
    });
    expect(tooManyKeyframes.success).toBe(false);

    expect(
      LintItemSchema.safeParse({ line: 1, col: 0, message: "Syntax error", severity: "error" }).success
    ).toBe(true);
    const client = new JsSandboxClient();
    await expect(client.ensureReady()).rejects.toThrow(/requires browser DOM/i);
    client.teardown();
  });
});

describe("Gate 1 — Real Pyodide CPython 3.14 WASM Sandbox & Diagnostic Checks", () => {
  let py: PyodideInterface;

  beforeAll(async () => {
    const root = process.cwd();
    py = await loadPyodide({
      indexURL: path.join(root, "node_modules", "pyodide"),
      checkAPIVersion: false,
    });

    const siteDir =
      (py as unknown as { _api?: { sitePackages?: string } })._api?.sitePackages ||
      "/lib/python3.14/site-packages";
    const wheelManifest = JSON.parse(
      fs.readFileSync(path.join(root, "vendor", "wheels", "manifest.json"), "utf8")
    ) as Array<{ filename: string }>;
    for (const w of wheelManifest) {
      const buf = fs.readFileSync(path.join(root, "vendor", "wheels", w.filename));
      py.unpackArchive(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "zip", {
        extractDir: siteDir,
      });
    }

    py.FS.mkdirTree("/sandbox");
    py.FS.writeFile(
      "/sandbox/error_rules.py",
      fs.readFileSync(path.join(root, "src", "python", "error_rules.py"), "utf8")
    );
    py.FS.writeFile(
      "/sandbox/tracer.py",
      fs.readFileSync(path.join(root, "src", "python", "tracer.py"), "utf8")
    );

    await py.runPythonAsync(`
import sys
if "/sandbox" not in sys.path:
    sys.path.insert(0, "/sandbox")
import tracer, error_rules
`);
  }, 30_000);

  it("passes kth-largest-heap (import heapq) through run_chaff_probe cleanly", async () => {
    const prob = CURATED_SEED_PROBLEMS.find((p) => p.id === "kth-largest-heap");
    expect(prob).toBeDefined();
    const wheatCode = prob!.solutions[0]?.cleanCode ?? prob!.starterCode;
    const probeArgs = prob!.examples[1]!.input;

    py.globals.set("_t_entry", prob!.entryFunction!);
    py.globals.set("_t_args", JSON.stringify(probeArgs));
    py.globals.set("_t_oracle", prob!.oracleMode);
    py.globals.set("_t_wheat", wheatCode);
    py.globals.set("_t_chaffs", JSON.stringify(prob!.chaffs));

    try {
      const outStr = (await py.runPythonAsync(`
import json
json.dumps(tracer.run_chaff_probe(_t_entry, _t_args, _t_oracle, _t_wheat, _t_chaffs))
`)) as string;
      const out = JSON.parse(outStr) as {
        wheatOutput?: unknown;
        wheatError?: string;
        chaffOutcomes: Array<{ chaffId: string; caught: boolean; exceptionType?: string }>;
      };

      expect(out.wheatError).toBeUndefined();
      expect(out.wheatOutput).toBe(4);
      expect(out.chaffOutcomes.length).toBeGreaterThanOrEqual(2);
      for (const ch of out.chaffOutcomes) {
        expect(ch.caught, `Chaff ${ch.chaffId} should be caught`).toBe(true);
      }
    } finally {
      for (const k of ["_t_entry", "_t_args", "_t_oracle", "_t_wheat", "_t_chaffs"]) {
        py.globals.delete(k);
      }
    }
  });

  it("validate_safe_byop_ast rejects import os, wildcard import, x **= 99, and starred unpacking", async () => {
    const resStr = (await py.runPythonAsync(`
import json
cases = [
    ("import os", "import os"),
    ("wildcard", "from math import *"),
    ("aug_pow", "x = 2\\nx **= 99"),
    ("starred", "a, *b = [1, 2, 3]"),
    ("valid_heapq", "import heapq\\ndef f(nums):\\n    return heapq.nsmallest(1, nums)"),
]
out = {}
for name, code in cases:
    ok, reason = tracer.validate_safe_byop_ast(code)
    out[name] = {"ok": ok, "reason": reason}
json.dumps(out)
`)) as string;
    const out = JSON.parse(resStr) as Record<string, { ok: boolean; reason: string }>;

    expect(out["import os"]?.ok).toBe(false);
    expect(out["wildcard"]?.ok).toBe(false);
    expect(out["aug_pow"]?.ok).toBe(false);
    expect(out["starred"]?.ok).toBe(false);
    expect(out["valid_heapq"]?.ok).toBe(true);
  });

  it("blocks __class__.__mro__[1].__subclasses__() via BYOP AST, _safe_getattr, and missing reflection builtins", async () => {
    const resStr = (await py.runPythonAsync(`
import json
byop_ok, byop_reason = tracer.validate_safe_byop_ast("x = ().__class__.__mro__[1].__subclasses__()")
r_getattr = tracer.run_trace("x = getattr((), '__class__')")
r_vars = tracer.run_trace("x = vars()")
r_dir = tracer.run_trace("x = dir()")
r_globals = tracer.run_trace("x = globals()")
r_locals = tracer.run_trace("x = locals()")
json.dumps({
    "byop_ok": byop_ok,
    "byop_reason": byop_reason,
    "getattr_exc": r_getattr["autopsy"]["exceptionType"] if r_getattr["autopsy"] else None,
    "vars_exc": r_vars["autopsy"]["exceptionType"] if r_vars["autopsy"] else None,
    "dir_exc": r_dir["autopsy"]["exceptionType"] if r_dir["autopsy"] else None,
    "globals_exc": r_globals["autopsy"]["exceptionType"] if r_globals["autopsy"] else None,
    "locals_exc": r_locals["autopsy"]["exceptionType"] if r_locals["autopsy"] else None,
})
`)) as string;

    const out = JSON.parse(resStr) as {
      byop_ok: boolean;
      getattr_exc: string | null;
      vars_exc: string | null;
      dir_exc: string | null;
      globals_exc: string | null;
      locals_exc: string | null;
    };

    expect(out.byop_ok).toBe(false);
    expect(out.getattr_exc).toBe("AttributeError");
    expect(out.vars_exc).toBe("NameError");
    expect(out.dir_exc).toBe("NameError");
    expect(out.globals_exc).toBe("NameError");
    expect(out.locals_exc).toBe("NameError");
  });

  it("blocks direct dot-attribute __class__.__mro__[1].__subclasses__() escape in run_trace", async () => {
    const resStr = (await py.runPythonAsync(`
import json
r = tracer.run_trace("""
subs = ().__class__.__mro__[1].__subclasses__()
hits = [c for c in subs if 'catch_warnings' in str(c)]
g = hits[0].__init__.__globals__
print('TRACER_LEAK:', 'tracer' in g['sys'].modules)
""")
json.dumps({"stdout": r["stdout"], "autopsy": r["autopsy"]})
`)) as string;

    const out = JSON.parse(resStr) as { stdout: string; autopsy: unknown };
    expect(out.autopsy).not.toBeNull();
    expect(out.stdout).not.toContain("TRACER_LEAK: True");
  });

  it("contains shared stdlib mutations across run_trace calls (collections.UserFlag, math.pi, Counter.UserFlag)", async () => {
    const resStr = (await py.runPythonAsync(`
import json
r_col_mut = tracer.run_trace("import collections\\ncollections.UserFlag = 1")
r_col_next = tracer.run_trace("import collections\\nprint(hasattr(collections, 'UserFlag'))")
r_math_mut = tracer.run_trace("import math\\nmath.pi = 0")
r_math_next = tracer.run_trace("import math\\nprint(round(math.pi, 2))")
r_cls_mut = tracer.run_trace("from collections import Counter\\nCounter.UserFlag = 1")
r_cls_next = tracer.run_trace("from collections import Counter\\nprint(hasattr(Counter, 'UserFlag'))")
json.dumps({
    "col_exc": r_col_mut["autopsy"]["exceptionType"] if r_col_mut["autopsy"] else None,
    "col_next_stdout": r_col_next["stdout"],
    "math_exc": r_math_mut["autopsy"]["exceptionType"] if r_math_mut["autopsy"] else None,
    "math_next_stdout": r_math_next["stdout"],
    "cls_next_stdout": r_cls_next["stdout"],
})
`)) as string;

    const out = JSON.parse(resStr) as {
      col_exc: string | null;
      col_next_stdout: string;
      math_exc: string | null;
      math_next_stdout: string;
      cls_next_stdout: string;
    };

    expect(out.col_exc).toBe("PermissionError");
    expect(out.col_next_stdout.trim()).toBe("False");
    expect(out.math_exc).toBe("PermissionError");
    expect(out.math_next_stdout.trim()).toBe("3.14");
    expect(out.cls_next_stdout.trim()).toBe("False");
  }, 15_000);

  it("serializes __slots__ class attributes cleanly in serialize_value", async () => {
    const resStr = (await py.runPythonAsync(`
import json
class Node:
    __slots__ = ("val", "next")
    def __init__(self, val, next=None):
        self.val = val
        self.next = next

n = Node(42, Node(99))
heap_out = {}
ref = tracer.serialize_value(n, heap_out, {}, 0)
json.dumps({"ref": ref, "heap_out": heap_out})
`)) as string;

    const out = JSON.parse(resStr) as {
      ref: { __pyType: string; id: string };
      heap_out: Record<string, { __pyType: string; entries: Array<[string, unknown]> }>;
    };

    expect(out.ref.__pyType).toBe("ref");
    const serializedNode = out.heap_out[out.ref.id];
    expect(serializedNode?.__pyType).toBe("dict");
    expect(serializedNode?.entries).toContainEqual(["__class__", "Node"]);
    expect(serializedNode?.entries).toContainEqual(["val", 42]);
  });

  it("evaluates _strict_py_equal([0.1 + 0.2], [0.3], 'float_close') as True", async () => {
    const res = await py.runPythonAsync(`
tracer._strict_py_equal([0.1 + 0.2], [0.3], "float_close")
`);
    expect(res).toBe(true);
  });

  it("detect_static_dsa_warnings skips bool-or-value-precedence on 'if x == 1 or flag:' and flags 'if x == 1 or 2:'", async () => {
    const resStr = (await py.runPythonAsync(`
import json
w_flag = [w for w in error_rules.detect_static_dsa_warnings("if x == 1 or flag:\\n    pass") if w["id"] == "bool-or-value-precedence"]
w_const = [w for w in error_rules.detect_static_dsa_warnings("if x == 1 or 2:\\n    pass") if w["id"] == "bool-or-value-precedence"]
json.dumps({"flag_count": len(w_flag), "const_count": len(w_const)})
`)) as string;

    const out = JSON.parse(resStr) as { flag_count: number; const_count: number };
    expect(out.flag_count).toBe(0);
    expect(out.const_count).toBe(1);
  });
});
