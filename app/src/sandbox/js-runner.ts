import {
  lintPolyglotCode,
  runPolyglotComplexityProbe,
  runPolyglotTests,
  tracePolyglotCode,
  type PolyglotTestCaseInput,
} from "../lib/polyglot-stepper";
import type { SupportedLanguage } from "../lib/language-config";

type JsRpcRequest =
  | {
      id: string;
      method: "trace";
      code: string;
      language: SupportedLanguage;
      entryFunction?: string | null;
      args?: unknown[];
    }
  | {
      id: string;
      method: "run_tests";
      code: string;
      language: SupportedLanguage;
      entryFunction: string;
      tests: PolyglotTestCaseInput[];
      oracleMode: string;
    }
  | {
      id: string;
      method: "lint";
      code: string;
      language: SupportedLanguage;
    }
  | {
      id: string;
      method: "complexity_probe";
      code: string;
      language: SupportedLanguage;
      entryFunction: string | null;
      baseArgs?: unknown[];
    };

function lockDownJsSandboxGlobals(): void {
  const blockedGlobals = [
    "eval",
    "Function",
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
  const data = event.data as { type?: string } | undefined;
  if (!data || data.type !== "js-sandbox:init") return;
  const port = event.ports[0];
  if (!port) return;

  connected = true;
  port.onmessage = (msgEvent: MessageEvent<JsRpcRequest>) => {
    const req = msgEvent.data;
    if (!req || !req.id) return;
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
            req.tests,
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
        default:
          throw new Error("Unknown JS sandbox method");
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
