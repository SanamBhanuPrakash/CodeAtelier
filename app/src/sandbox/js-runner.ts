import { z } from "zod";
import {
  lintPolyglotCode,
  runPolyglotComplexityProbe,
  runPolyglotTests,
  tracePolyglotCode,
  type PolyglotTestCaseInput,
} from "../lib/polyglot-stepper";

// Prevent Zod v4 from probing `new Function` under strict CSP (avoids securitypolicyviolation reports).
z.config({ jitless: true });

const PolyglotLanguageSchema = z.enum([
  "javascript",
  "typescript",
  "cpp",
  "java",
  "go",
]);

const OracleModeSchema = z.enum([
  "exact",
  "unordered_multiset",
  "unordered_nested",
  "float_close",
]);

const TestCaseInputSchema = z.object({
  id: z.string().min(1).max(128),
  input: z.array(z.unknown()).max(16),
  expected: z.unknown(),
});

const InitMessageSchema = z.object({
  type: z.literal("js-sandbox:init"),
});

const JsRpcRequestSchema = z.discriminatedUnion("method", [
  z.object({
    id: z.string().min(1).max(64),
    method: z.literal("trace"),
    code: z.string().max(131_072),
    language: PolyglotLanguageSchema,
    entryFunction: z.string().max(128).nullable().optional(),
    args: z.array(z.unknown()).max(16).optional(),
  }),
  z.object({
    id: z.string().min(1).max(64),
    method: z.literal("run_tests"),
    code: z.string().max(131_072),
    language: PolyglotLanguageSchema,
    entryFunction: z.string().min(1).max(128),
    tests: z.array(TestCaseInputSchema).max(100),
    oracleMode: OracleModeSchema,
  }),
  z.object({
    id: z.string().min(1).max(64),
    method: z.literal("lint"),
    code: z.string().max(131_072),
    language: PolyglotLanguageSchema,
  }),
  z.object({
    id: z.string().min(1).max(64),
    method: z.literal("complexity_probe"),
    code: z.string().max(131_072),
    language: PolyglotLanguageSchema,
    entryFunction: z.string().max(128).nullable(),
    baseArgs: z.array(z.unknown()).max(16).optional(),
  }),
]);

function lockDownJsSandboxGlobals(): void {
  const blockedGlobals = [
    "eval",
    "Function",
    "importScripts",
    "localStorage",
    "sessionStorage",
    "indexedDB",
    "caches",
    "cookieStore",
    "fetch",
    "XMLHttpRequest",
    "WebSocket",
    "EventSource",
    "Worker",
    "SharedWorker",
    "ServiceWorkerContainer",
    "navigator",
  ];
  for (const name of blockedGlobals) {
    try {
      Object.defineProperty(globalThis, name, {
        value: undefined,
        writable: false,
        configurable: false,
      });
    } catch {
      // Ignore non-configurable browser properties
    }
  }
}

lockDownJsSandboxGlobals();

let connected = false;

window.addEventListener("message", (event: MessageEvent) => {
  if (connected) return;
  if (event.source !== window.parent) return;
  const initParsed = InitMessageSchema.safeParse(event.data);
  if (!initParsed.success) return;
  const port = event.ports[0];
  if (!port) return;

  connected = true;
  port.onmessage = (msgEvent: MessageEvent<unknown>) => {
    const parsed = JsRpcRequestSchema.safeParse(msgEvent.data);
    if (!parsed.success) {
      const maybeObj = msgEvent.data as { id?: unknown } | null | undefined;
      if (maybeObj && typeof maybeObj.id === "string" && maybeObj.id.length > 0 && maybeObj.id.length <= 64) {
        port.postMessage({
          id: maybeObj.id,
          ok: false,
          error: `Invalid RPC request: ${parsed.error.issues[0]?.message ?? "validation failed"}`,
        });
      }
      return;
    }

    const req = parsed.data;
    try {
      let result: unknown;
      switch (req.method) {
        case "trace":
          result = tracePolyglotCode(
            req.code,
            req.language,
            req.entryFunction ?? null,
            req.args ?? []
          );
          break;
        case "run_tests":
          result = runPolyglotTests(
            req.code,
            req.language,
            req.entryFunction,
            req.tests as PolyglotTestCaseInput[],
            req.oracleMode
          );
          break;
        case "lint":
          result = lintPolyglotCode(req.code, req.language);
          break;
        case "complexity_probe":
          result = runPolyglotComplexityProbe(
            req.code,
            req.language,
            req.entryFunction,
            req.baseArgs ?? []
          );
          break;
      }
      port.postMessage({ id: req.id, ok: true, result });
    } catch (err) {
      port.postMessage({
        id: req.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };
  port.postMessage({ type: "js-sandbox:booted" });
});

window.parent.postMessage({ type: "js-sandbox:ready" }, "*");
