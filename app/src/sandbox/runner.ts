import { loadPyodide } from "pyodide";
// @ts-expect-error pyodide.asm.mjs is a JS Emscripten module exporting default factory
import createPyodideModule from "pyodide/pyodide.asm.mjs";

type InitMessage = {
  type: "sandbox:init";
  wasmBuf: ArrayBuffer;
  stdlibBuf: ArrayBuffer;
  lockJsonStr: string;
  wheelBuffers: ArrayBuffer[];
  tracerPy: string;
  errorRulesPy: string;
};

type RpcRequest =
  | {
      id: string;
      method: "trace";
      code: string;
      inputs: string[];
      eofClosed: boolean;
      runSeed: number;
      runBaseNs: number;
      entryFunction?: string;
      callArgsJson?: string;
    }
  | {
      id: string;
      method: "run_tests";
      code: string;
      entryFunction: string;
      testsJson: string;
      oracleMode: string;
    }
  | {
      id: string;
      method: "run_chaff_probe";
      entryFunction: string;
      probeArgsJson: string;
      oracleMode: string;
      wheatCode: string | null;
      chaffsJson: string;
    }
  | {
      id: string;
      method: "lint";
      code: string;
    }
  | {
      id: string;
      method: "complexity_probe";
      code: string;
      entryFunction?: string;
      baseArgsJson?: string;
    };

let initialized = false;
let pyodideInstance: Awaited<ReturnType<typeof loadPyodide>> | null = null;

function lockDownBrowserGlobals(): void {
  const blockedFetch = () => Promise.reject(new TypeError("Network access disabled in Python sandbox"));
  try {
    Object.defineProperty(globalThis, "XMLHttpRequest", { value: undefined, configurable: false, writable: false });
  } catch {}
  try {
    Object.defineProperty(globalThis, "WebSocket", { value: undefined, configurable: false, writable: false });
  } catch {}
  try {
    Object.defineProperty(globalThis, "EventSource", { value: undefined, configurable: false, writable: false });
  } catch {}
  try {
    Object.defineProperty(globalThis, "BroadcastChannel", { value: undefined, configurable: false, writable: false });
  } catch {}
  try {
    Object.defineProperty(globalThis, "RTCPeerConnection", { value: undefined, configurable: false, writable: false });
  } catch {}
  try {
    if (typeof window !== "undefined") {
      Object.defineProperty(window, "open", { value: () => null, configurable: false, writable: false });
    }
  } catch {}
  try {
    if (typeof navigator !== "undefined") {
      Object.defineProperty(navigator, "sendBeacon", { value: () => false, configurable: false, writable: false });
    }
  } catch {}
  try {
    // Ensure sessionStorage property exists if pyodide environment check probes `"sessionStorage" in window`
    if (typeof window !== "undefined" && !("sessionStorage" in window)) {
      Object.defineProperty(window, "sessionStorage", { get: () => undefined, configurable: true });
    }
  } catch {}
  return void blockedFetch;
}

async function bootPyodideFromBuffers(init: InitMessage): Promise<void> {
  lockDownBrowserGlobals();

  const virtualFiles = new Map<string, { data: ArrayBuffer; mime: string }>([
    ["https://pyodide.internal/pyodide.asm.wasm", { data: init.wasmBuf, mime: "application/wasm" }],
    ["https://pyodide.internal/python_stdlib.zip", { data: init.stdlibBuf, mime: "application/zip" }],
  ]);

  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const hit = virtualFiles.get(urlStr);
    if (!hit) {
      return Promise.reject(new TypeError(`Blocked by sandbox connect-src 'none': ${urlStr}`));
    }
    return new Response(hit.data, {
      status: 200,
      headers: { "Content-Type": hit.mime },
    });
  }) as typeof fetch;

  try {
    const pyodide = await loadPyodide({
      indexURL: "https://pyodide.internal/",
      stdLibURL: "https://pyodide.internal/python_stdlib.zip",
      createPyodideModule,
      lockFileContents: JSON.parse(init.lockJsonStr),
      checkAPIVersion: false,
    });

    // Clear bootstrap binary buffers and permanently deny fetch
    virtualFiles.clear();
    Object.defineProperty(globalThis, "fetch", {
      value: () => {
        throw new TypeError("Network access blocked by Python sandbox");
      },
      configurable: false,
      writable: false,
    });
    void origFetch;

    // Extract bundled pure-Python wheels offline
    const siteDir =
      (pyodide as unknown as { _api?: { sitePackages?: string } })._api?.sitePackages ||
      "/lib/python3.14/site-packages";

    for (const whlBuf of init.wheelBuffers) {
      pyodide.unpackArchive(whlBuf, "zip", { extractDir: siteDir });
    }

    pyodide.FS.mkdirTree("/sandbox");
    pyodide.FS.writeFile("/sandbox/error_rules.py", init.errorRulesPy);
    pyodide.FS.writeFile("/sandbox/tracer.py", init.tracerPy);

    await pyodide.runPythonAsync(`
import importlib, sys
importlib.invalidate_caches()
if "/sandbox" not in sys.path:
    sys.path.insert(0, "/sandbox")
import tracer, error_rules
`);

    pyodideInstance = pyodide;
  } catch (err) {
    virtualFiles.clear();
    throw err;
  }
}

async function handleRpc(req: RpcRequest): Promise<unknown> {
  if (!pyodideInstance) throw new Error("Pyodide not ready");
  const py = pyodideInstance;

  if (req.method === "trace") {
    py.globals.set("_req_code", req.code);
    py.globals.set("_req_inputs_json", JSON.stringify(req.inputs));
    py.globals.set("_req_eof", req.eofClosed);
    py.globals.set("_req_seed", req.runSeed);
    py.globals.set("_req_base_ns", req.runBaseNs);
    py.globals.set("_req_entry", req.entryFunction ?? null);
    py.globals.set("_req_args_json", req.callArgsJson ?? null);

    const outJson = (await py.runPythonAsync(`
import json, tracer
_res = tracer.run_trace(
    _req_code,
    inputs=json.loads(_req_inputs_json),
    eof_closed=bool(_req_eof),
    run_seed=int(_req_seed),
    run_base_ns=int(_req_base_ns),
    entry_function=_req_entry,
    call_args_json=_req_args_json,
)
json.dumps(_res)
`)) as string;
    return JSON.parse(outJson);
  }

  if (req.method === "run_tests") {
    py.globals.set("_req_code", req.code);
    py.globals.set("_req_entry", req.entryFunction);
    py.globals.set("_req_tests_json", req.testsJson);
    py.globals.set("_req_oracle", req.oracleMode);

    const outJson = (await py.runPythonAsync(`
import json, tracer
json.dumps(tracer.run_tests(_req_code, _req_entry, _req_tests_json, _req_oracle))
`)) as string;
    return JSON.parse(outJson);
  }

  if (req.method === "run_chaff_probe") {
    py.globals.set("_req_entry", req.entryFunction);
    py.globals.set("_req_probe_args", req.probeArgsJson);
    py.globals.set("_req_oracle", req.oracleMode);
    py.globals.set("_req_wheat", req.wheatCode);
    py.globals.set("_req_chaffs", req.chaffsJson);

    const outJson = (await py.runPythonAsync(`
import json, tracer
json.dumps(tracer.run_chaff_probe(_req_entry, _req_probe_args, _req_oracle, _req_wheat, _req_chaffs))
`)) as string;
    return JSON.parse(outJson);
  }

  if (req.method === "lint") {
    py.globals.set("_req_code", req.code);
    const outJson = (await py.runPythonAsync(`
import json
import pyflakes.api
from error_rules import translate_error

class _CollectingReporter:
    def __init__(self):
        self.items = []
    def unexpectedError(self, filename, msg):
        pass
    def syntaxError(self, filename, msg, lineno, offset, text):
        try:
            se = SyntaxError(str(msg), (filename, int(lineno or 1), int(offset or 1), str(text or "")))
            tr = translate_error(se, _req_code)
            friendly_msg = tr.get("titlePlain") or str(msg)
        except Exception:
            friendly_msg = str(msg)
        self.items.append({"line": int(lineno or 1), "col": max(0, int(offset or 1) - 1), "message": friendly_msg, "severity": "error"})
    def flake(self, message):
        self.items.append({"line": int(message.lineno), "col": int(message.col), "message": str(message.message % message.message_args), "severity": "warning"})

_rep = _CollectingReporter()
pyflakes.api.check(_req_code, "<editor>", reporter=_rep)
json.dumps(_rep.items[:5])
`)) as string;
    return JSON.parse(outJson);
  }

  if (req.method === "complexity_probe") {
    py.globals.set("_req_code", req.code);
    py.globals.set("_req_entry", req.entryFunction ?? null);
    py.globals.set("_req_args", req.baseArgsJson ?? null);
    const outJson = (await py.runPythonAsync(`
import json, tracer
json.dumps(tracer.run_complexity_probe(_req_code, _req_entry, _req_args))
`)) as string;
    return JSON.parse(outJson);
  }

  throw new Error("Unknown sandbox RPC method");
}

function onWindowInit(event: MessageEvent): void {
  if (initialized) return;
  if (event.source !== window.parent) return;
  const data = event.data as InitMessage | undefined;
  if (!data || data.type !== "sandbox:init") return;
  const port = event.ports[0];
  if (!port) return;

  initialized = true;
  window.removeEventListener("message", onWindowInit);

  bootPyodideFromBuffers(data)
    .then(() => {
      port.onmessage = async (msgEvent: MessageEvent<RpcRequest>) => {
        const req = msgEvent.data;
        if (!req || !req.id) return;
        try {
          const result = await handleRpc(req);
          port.postMessage({ id: req.id, ok: true, result });
        } catch (err) {
          port.postMessage({
            id: req.id,
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      };
      port.postMessage({ type: "sandbox:booted" });
    })
    .catch((err) => {
      port.postMessage({
        type: "sandbox:boot_error",
        error: err instanceof Error ? err.message : String(err),
      });
    });
}

window.addEventListener("message", onWindowInit);
window.parent.postMessage({ type: "sandbox:ready" }, "*");
