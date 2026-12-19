import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as remoteGet, POST as remotePost } from "@/app/api/v1/execute/remote/route";
import {
  getStage1LocalToken,
  signScopedSessionToken,
} from "@/lib/local-auth-token";
import {
  clampUtf8Bytes,
  MAX_REMOTE_OUTPUT_BYTES,
  MAX_REMOTE_REQUEST_BODY_BYTES,
  MAX_REMOTE_SOURCE_BYTES,
  type RemoteExecRequest,
} from "@/lib/remote-exec/contracts";
import {
  buildNsjailArgv,
  computeCompileCacheKey,
  DRIVER_PROFILES,
  REMOTE_RESOURCE_LIMITS,
} from "@/lib/remote-exec/driver-profiles";
import { validateRemoteSourceSafety } from "@/lib/remote-exec/safety";
import {
  buildRemoteHealthResponse,
  computeWorkerSignature,
  DisabledLocalAdapter,
  getGlobalRemoteConcurrencyGuard,
  InProcessConcurrencyGuard,
  RemoteHttpWorkerAdapter,
  resolveRemoteExecutionAdapter,
  verifyWorkerSignature,
} from "@/lib/remote-exec/service";

const VALID_CPP_REQUEST: RemoteExecRequest = {
  language: "cpp",
  code: `class Solution {\npublic:\n  int add(int a, int b) { return a + b; }\n};`,
  entryFunction: "add",
  tests: [{ id: "t1", input: [2, 3], expected: 5 }],
  oracleMode: "exact",
};

const ENV_SNAPSHOT = {
  REMOTE_EXEC_URL: process.env.REMOTE_EXEC_URL,
  REMOTE_EXEC_SECRET: process.env.REMOTE_EXEC_SECRET,
  REMOTE_EXEC_VERIFY_RESPONSE_SIG: process.env.REMOTE_EXEC_VERIFY_RESPONSE_SIG,
};

function restoreEnv(): void {
  for (const [k, v] of Object.entries(ENV_SNAPSHOT)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

function buildRemotePost(
  body: string | unknown,
  headers: Record<string, string> = {},
  tokenOverride?: string | null
): NextRequest {
  const token = tokenOverride === undefined ? getStage1LocalToken() : tokenOverride;
  const baseHeaders: Record<string, string> = {
    host: "127.0.0.1:3000",
    origin: "http://127.0.0.1:3000",
    "sec-fetch-site": "same-origin",
    "content-type": "application/json",
  };
  if (token !== null) {
    baseHeaders["x-local-app-token"] = token;
  }
  return new NextRequest("http://127.0.0.1:3000/api/v1/execute/remote", {
    method: "POST",
    headers: { ...baseHeaders, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("Wave 4 — Remote Exec Static Source Safety Validator", () => {
  it("accepts clean C++20, Java 21, and Go 1.23 DSA solutions", () => {
    expect(
      validateRemoteSourceSafety(
        "cpp",
        `#include <vector>\n#include <unordered_map>\nstd::vector<int> two_sum(std::vector<int>& n, int t) { return {}; }`
      )
    ).toEqual({ safe: true });

    expect(
      validateRemoteSourceSafety(
        "java",
        `import java.util.*;\nclass Solution { public int[] twoSum(int[] n, int t) { return new int[]{}; } }`
      )
    ).toEqual({ safe: true });

    expect(
      validateRemoteSourceSafety(
        "go",
        `package main\nimport "sort"\nfunc demo(a []int) []int { sort.Ints(a); return a }`
      )
    ).toEqual({ safe: true });
  });

  it("blocks C++20 includes, /dev|/proc, #embed, asm, syscalls, macro fanout bombs, and template depth bombs", () => {
    expect(validateRemoteSourceSafety("cpp", `#include "/dev/urandom"`).safe).toBe(false);
    expect(validateRemoteSourceSafety("cpp", `#include "/proc/self/environ"`).safe).toBe(false);
    expect(validateRemoteSourceSafety("cpp", `#embed "secret.bin"`).safe).toBe(false);
    expect(validateRemoteSourceSafety("cpp", `int f() { __asm__("syscall"); return 0; }`).safe).toBe(false);
    expect(validateRemoteSourceSafety("cpp", `int f() { return system("id"); }`).safe).toBe(false);
    expect(validateRemoteSourceSafety("cpp", `int f() { return 0; }\x00`).safe).toBe(false);

    // Billion-laughs macro fanout bomb
    const macroBomb = [
      "#define A0 x",
      "#define A1 A0 A0 A0 A0",
      "#define A2 A1 A1 A1 A1",
      "#define A3 A2 A2 A2 A2",
      "#define A4 A3 A3 A3 A3",
      "#define A5 A4 A4 A4 A4",
      "#define A6 A5 A5 A5 A5",
      "#define A7 A6 A6 A6 A6",
      "#define A8 A7 A7 A7 A7",
      "#define A9 A8 A8 A8 A8",
      "int main() { A9; }",
    ].join("\n");
    expect(validateRemoteSourceSafety("cpp", macroBomb).safe).toBe(false);

    // Deep nested templates > 24
    const tmplBomb = `${"std::vector<".repeat(26)}int${">".repeat(26)} x;`;
    expect(validateRemoteSourceSafety("cpp", tmplBomb).safe).toBe(false);

    // Oversized > 128 KB
    const oversized = `int x = 0;\n${"// padding\n".repeat(Math.ceil(MAX_REMOTE_SOURCE_BYTES / 10))}`;
    expect(validateRemoteSourceSafety("cpp", oversized).safe).toBe(false);
  });

  it("blocks Java 21 unicode null escape, Runtime/ProcessBuilder, IO/net/reflection/Unsafe, and System.exit", () => {
    expect(validateRemoteSourceSafety("java", `class S { String s = "\\u0000"; }`).safe).toBe(false);
    expect(validateRemoteSourceSafety("java", `class S { void f(){ Runtime.getRuntime(); } }`).safe).toBe(false);
    expect(validateRemoteSourceSafety("java", `class S { ProcessBuilder p; }`).safe).toBe(false);
    expect(validateRemoteSourceSafety("java", `import java.io.File; class S {}`).safe).toBe(false);
    expect(validateRemoteSourceSafety("java", `import java.net.Socket; class S {}`).safe).toBe(false);
    expect(validateRemoteSourceSafety("java", `import java.lang.reflect.Method; class S {}`).safe).toBe(false);
    expect(validateRemoteSourceSafety("java", `import sun.misc.Unsafe; class S {}`).safe).toBe(false);
    expect(validateRemoteSourceSafety("java", `class S { void f(){ System.exit(0); } }`).safe).toBe(false);
  });

  it("blocks Go 1.23 os/exec, syscall, unsafe, net/http, CGo, //go:embed, and //go:linkname", () => {
    expect(validateRemoteSourceSafety("go", `import "os/exec"\nfunc f(){}`).safe).toBe(false);
    expect(validateRemoteSourceSafety("go", `import "syscall"\nfunc f(){}`).safe).toBe(false);
    expect(validateRemoteSourceSafety("go", `import "unsafe"\nfunc f(){}`).safe).toBe(false);
    expect(validateRemoteSourceSafety("go", `import "net/http"\nfunc f(){}`).safe).toBe(false);
    expect(validateRemoteSourceSafety("go", `import "C"\nfunc f(){}`).safe).toBe(false);
    expect(validateRemoteSourceSafety("go", `//go:embed secret.txt\nvar s string`).safe).toBe(false);
    expect(validateRemoteSourceSafety("go", `//go:linkname x runtime.exit\nfunc x()`).safe).toBe(false);
  });
});

describe("Wave 4 — Driver Profiles, HMAC Signing, Concurrency Guard & Worker Adapter", () => {
  afterEach(() => {
    restoreEnv();
    getGlobalRemoteConcurrencyGuard().reset();
  });

  it("produces deterministic SHA-256 compile cache keys and safe nsjail argv", () => {
    const k1 = computeCompileCacheKey("cpp", "int main() {\r\n  return 0;\r\n}");
    const k2 = computeCompileCacheKey("cpp", "\uFEFFint main() {\n  return 0;\n}");
    const k3 = computeCompileCacheKey("go", "int main() {\n  return 0;\n}");
    expect(k1).toMatch(/^[a-f0-9]{64}$/);
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);

    const argv = buildNsjailArgv(DRIVER_PROFILES.cpp, "/tmp/job-123", "run");
    expect(argv).toContain("--cgroup_pids_max");
    expect(argv).toContain(String(REMOTE_RESOURCE_LIMITS.pidsLimit));
    expect(argv).toContain("--cgroup_mem_max");
    expect(argv).toContain(String(REMOTE_RESOURCE_LIMITS.memoryBytes));
    expect(argv).toContain("/tmp/job-123:/work");

    expect(() => buildNsjailArgv(DRIVER_PROFILES.cpp, "/tmp/../etc", "run")).toThrow();
    expect(() => buildNsjailArgv(DRIVER_PROFILES.cpp, "relative/dir", "run")).toThrow();
  });

  it("verifies HMAC-SHA256 worker signatures and rejects tampered or stale payloads", () => {
    const secret = "test-worker-secret-0123456789";
    const body = JSON.stringify({ ok: true });
    const nowMs = 1_797_300_000_000;
    const ts = String(Math.floor(nowMs / 1000));
    const sig = computeWorkerSignature(secret, ts, body);

    expect(verifyWorkerSignature(secret, ts, sig, body, { nowMs })).toBe(true);
    expect(verifyWorkerSignature(secret, ts, sig, JSON.stringify({ ok: false }), { nowMs })).toBe(false);
    expect(
      verifyWorkerSignature(secret, ts, sig, body, { nowMs: nowMs + 301_000 })
    ).toBe(false);
    expect(verifyWorkerSignature(secret, ts, "sha256=bad", body, { nowMs })).toBe(false);
  });

  it("enforces InProcessConcurrencyGuard limits (2 active, 50 queue, 20/min) with idempotent release()", () => {
    const guard = new InProcessConcurrencyGuard({
      maxActivePerIdentity: 2,
      maxGlobalQueue: 50,
      maxPerMinute: 20,
    });
    const now = 1_000_000;
    const s1 = guard.acquire("u1", now);
    const s2 = guard.acquire("u1", now + 10);
    const s3 = guard.acquire("u1", now + 20);
    expect(s1.allowed).toBe(true);
    expect(s2.allowed).toBe(true);
    expect(s3.allowed).toBe(false);
    if (!s3.allowed) expect(s3.code).toBe("CONCURRENCY_LIMIT_EXCEEDED");

    if (s1.allowed) {
      s1.release();
      s1.release(); // idempotent double-release must NOT decrement below real active count
    }
    expect(guard.snapshot().activeGlobal).toBe(1);
    if (s2.allowed) s2.release();
    expect(guard.snapshot().activeGlobal).toBe(0);

    // Rate limit 20/min (2 already used above -> 18 more allowed, 19th rejected)
    for (let i = 0; i < 18; i += 1) {
      const slot = guard.acquire("u1", now + 100 + i);
      expect(slot.allowed, `slot ${i}`).toBe(true);
      if (slot.allowed) slot.release();
    }
    const overRate = guard.acquire("u1", now + 200);
    expect(overRate.allowed).toBe(false);
    if (!overRate.allowed) expect(overRate.code).toBe("RATE_LIMIT_EXCEEDED");

    // Global queue cap 50 across 25 distinct users
    const qGuard = new InProcessConcurrencyGuard({
      maxActivePerIdentity: 2,
      maxGlobalQueue: 50,
      maxPerMinute: 20,
    });
    const held: Array<() => void> = [];
    for (let i = 0; i < 50; i += 1) {
      const slot = qGuard.acquire(`user-${Math.floor(i / 2)}`, now);
      expect(slot.allowed).toBe(true);
      if (slot.allowed) held.push(slot.release);
    }
    const qFull = qGuard.acquire("overflow", now);
    expect(qFull.allowed).toBe(false);
    if (!qFull.allowed) expect(qFull.code).toBe("QUEUE_OVERLOADED");
    held.forEach((rel) => rel());
  });

  it("clamps oversized UTF-8 stdout cleanly and verifies RemoteHttpWorkerAdapter HMAC & fail-closed checks", async () => {
    const oversized = "😀".repeat(20_000); // 80 KB UTF-8
    const clamped = clampUtf8Bytes(oversized, MAX_REMOTE_OUTPUT_BYTES);
    expect(clamped.truncated).toBe(true);
    expect(Buffer.byteLength(clamped.value, "utf8")).toBeLessThanOrEqual(MAX_REMOTE_OUTPUT_BYTES);
    expect(clamped.value.includes("\uFFFD")).toBe(false);

    const secret = "worker-hmac-secret-1234567890";
    const cacheKey = computeCompileCacheKey("cpp", VALID_CPP_REQUEST.code);
    const validResponsePayload = {
      ok: true,
      language: "cpp" as const,
      compileCacheKey: cacheKey,
      compileCacheHit: false,
      toolchainVersion: DRIVER_PROFILES.cpp.toolchainVersion,
      passed: true,
      passedCount: 1,
      totalCount: 1,
      verdicts: [
        {
          id: "t1",
          passed: true,
          status: "pass" as const,
          runtimeMs: 4.2,
          actual: 5,
          expected: 5,
        },
      ],
      stdout: "x".repeat(MAX_REMOTE_OUTPUT_BYTES + 2048),
      stderr: "",
      runtimeMs: 4.2,
      peakBytes: 1024,
      truncated: false,
    };

    const okFetch = vi.fn<typeof fetch>(async (_url, init) => {
      const hdrs = init?.headers as Record<string, string>;
      expect(hdrs["x-codeatelier-signature"]).toMatch(/^sha256=[a-f0-9]{64}$/);
      expect(hdrs["x-codeatelier-timestamp"]).toMatch(/^\d+$/);

      const raw = JSON.stringify(validResponsePayload);
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = computeWorkerSignature(secret, ts, raw);
      return new Response(raw, {
        status: 200,
        headers: {
          "content-type": "application/json",
          "x-codeatelier-timestamp": ts,
          "x-codeatelier-signature": sig,
        },
      });
    });

    const adapter = new RemoteHttpWorkerAdapter({
      workerUrl: "https://runner.example.com/execute",
      signingSecret: secret,
      fetchImpl: okFetch,
      verifyResponseSignature: true,
    });
    const res = await adapter.execute(VALID_CPP_REQUEST, {
      requestId: "req-1",
      identity: "local:stage1",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.response.truncated).toBe(true);
      expect(Buffer.byteLength(res.response.stdout, "utf8")).toBeLessThanOrEqual(
        MAX_REMOTE_OUTPUT_BYTES
      );
    }

    // Fail closed on tampered response signature
    const badSigFetch = vi.fn<typeof fetch>(async () => {
      const ts = String(Math.floor(Date.now() / 1000));
      return new Response(JSON.stringify(validResponsePayload), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "x-codeatelier-timestamp": ts,
          "x-codeatelier-signature": `sha256=${"0".repeat(64)}`,
        },
      });
    });
    const badSigAdapter = new RemoteHttpWorkerAdapter({
      workerUrl: "https://runner.example.com/execute",
      signingSecret: secret,
      fetchImpl: badSigFetch,
      verifyResponseSignature: true,
    });
    const badSigRes = await badSigAdapter.execute(VALID_CPP_REQUEST, {
      requestId: "req-2",
      identity: "local:stage1",
    });
    expect(badSigRes.ok).toBe(false);
    if (!badSigRes.ok) {
      expect(badSigRes.code).toBe("REMOTE_WORKER_SIGNATURE_INVALID");
    }

    // Fail closed when response signature is required but omitted
    const missingSigFetch = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify(validResponsePayload), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    const missingSigAdapter = new RemoteHttpWorkerAdapter({
      workerUrl: "https://runner.example.com/execute",
      signingSecret: secret,
      fetchImpl: missingSigFetch,
      verifyResponseSignature: true,
    });
    const missingSigRes = await missingSigAdapter.execute(VALID_CPP_REQUEST, {
      requestId: "req-3",
      identity: "local:stage1",
    });
    expect(missingSigRes.ok).toBe(false);
    if (!missingSigRes.ok) {
      expect(missingSigRes.code).toBe("REMOTE_WORKER_SIGNATURE_INVALID");
    }
  });
});

describe("Wave 4 — /api/v1/execute/remote Route Security & Honest Local 503", () => {
  afterEach(() => {
    restoreEnv();
    getGlobalRemoteConcurrencyGuard().reset();
  });

  it("GET returns honest local_disabled capabilities without secrets", async () => {
    delete process.env.REMOTE_EXEC_URL;
    delete process.env.REMOTE_EXEC_SECRET;

    const badHost = await remoteGet(
      new NextRequest("http://evil.com/api/v1/execute/remote", {
        headers: { host: "evil.com" },
      })
    );
    expect(badHost.status).toBe(403);

    const res = await remoteGet(
      new NextRequest("http://127.0.0.1:3000/api/v1/execute/remote", {
        headers: { host: "127.0.0.1:3000" },
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { configured: boolean; mode: string };
    expect(json.configured).toBe(false);
    expect(json.mode).toBe("local_disabled");
    expect(buildRemoteHealthResponse(new DisabledLocalAdapter()).configured).toBe(false);
    expect(resolveRemoteExecutionAdapter({ NODE_ENV: "test" }).mode).toBe("local_disabled");
  });

  it("POST enforces Host, Origin, Content-Type, Auth (local & scoped Bearer), body cap, Zod, safety, and returns honest 503", async () => {
    delete process.env.REMOTE_EXEC_URL;
    delete process.env.REMOTE_EXEC_SECRET;

    expect((await remotePost(buildRemotePost(VALID_CPP_REQUEST, { host: "evil.com" }))).status).toBe(403);
    expect(
      (await remotePost(buildRemotePost(VALID_CPP_REQUEST, { origin: "https://evil.example" }))).status
    ).toBe(403);
    expect(
      (await remotePost(buildRemotePost(VALID_CPP_REQUEST, { "content-type": "text/plain" }))).status
    ).toBe(415);
    expect((await remotePost(buildRemotePost(VALID_CPP_REQUEST, {}, null))).status).toBe(401);
    expect((await remotePost(buildRemotePost(VALID_CPP_REQUEST, {}, "wrong-token"))).status).toBe(401);

    // Scoped Bearer without remote:exec fails 401
    const wrongScope = signScopedSessionToken({ sub: "u1", scope: "ai:clarify", ttlSeconds: 60 });
    expect(
      (
        await remotePost(
          buildRemotePost(VALID_CPP_REQUEST, { authorization: `Bearer ${wrongScope}` }, null)
        )
      ).status
    ).toBe(401);

    // Oversized body > 196 KB -> 413
    const huge = JSON.stringify({ pad: "x".repeat(MAX_REMOTE_REQUEST_BODY_BYTES + 100) });
    expect((await remotePost(buildRemotePost(huge))).status).toBe(413);

    // Invalid Zod request (unknown key under strictObject) -> 400
    expect(
      (await remotePost(buildRemotePost({ ...VALID_CPP_REQUEST, extra: true }))).status
    ).toBe(400);

    // Safety policy violation -> 400
    const unsafeRes = await remotePost(
      buildRemotePost({ ...VALID_CPP_REQUEST, code: `int f() { return system("ls"); }` })
    );
    expect(unsafeRes.status).toBe(400);
    expect(await unsafeRes.json()).toMatchObject({ ok: false, code: "SAFETY_POLICY_VIOLATION" });

    // Valid request with local token -> honest 503 REMOTE_COMPILER_UNCONFIGURED
    const localRes = await remotePost(buildRemotePost(VALID_CPP_REQUEST));
    expect(localRes.status).toBe(503);
    expect(await localRes.json()).toMatchObject({
      ok: false,
      code: "REMOTE_COMPILER_UNCONFIGURED",
    });

    // Valid request with scoped Bearer token ("remote:exec") -> honest 503
    const validScope = signScopedSessionToken({ sub: "u2", scope: "remote:exec", ttlSeconds: 60 });
    const bearerRes = await remotePost(
      buildRemotePost(VALID_CPP_REQUEST, { authorization: `Bearer ${validScope}` }, null)
    );
    expect(bearerRes.status).toBe(503);
    expect(await bearerRes.json()).toMatchObject({
      ok: false,
      code: "REMOTE_COMPILER_UNCONFIGURED",
    });
  });
});
