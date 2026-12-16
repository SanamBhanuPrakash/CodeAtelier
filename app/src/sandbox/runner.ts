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
let rpcQueue: Promise<void> = Promise.resolve();

function defineLockedGlobal(target: object, prop: string, descriptor: PropertyDescriptor): void {
  try {
    Object.defineProperty(target, prop, descriptor);
  } catch {
    // Non-configurable host property in strict browser/iframe contexts
  }
}

function lockDownBrowserGlobals(): void {
  const blockedGlobals = [
    "XMLHttpRequest",
    "WebSocket",
    "EventSource",
    "BroadcastChannel",
    "RTCPeerConnection",
    "Worker",
    "SharedWorker",
    "SharedArrayBuffer",
    "Atomics",
    "localStorage",
    "indexedDB",
    "caches",
  ];
  for (const name of blockedGlobals) {
    defineLockedGlobal(globalThis, name, { value: undefined, configurable: false, writable: false });
  }
  if (typeof window !== "undefined") {
    defineLockedGlobal(window, "open", { value: () => null, configurable: false, writable: false });
    // Ensure sessionStorage property exists if pyodide environment check probes `"sessionStorage" in window`
    if (!("sessionStorage" in window)) {
      defineLockedGlobal(window, "sessionStorage", { get: () => undefined, configurable: false });
    }
  }
  if (typeof navigator !== "undefined") {
    defineLockedGlobal(navigator, "sendBeacon", { value: () => false, configurable: false, writable: false });
  }
}

function lockDownDynamicEvalGlobals(): void {
  defineLockedGlobal(globalThis, "eval", {
    value: () => {
      throw new EvalError("eval disabled in Python sandbox");
    },
    configurable: false,
    writable: false,
  });

  const origFunction = globalThis.Function;
  function BlockedFunction(): never {
    throw new EvalError("Function constructor disabled in Python sandbox");
  }
  // Preserve Function.prototype so Emscripten/Pyodide create_once_callable (.apply/.call/.bind) continues working
  BlockedFunction.prototype = origFunction.prototype;
  defineLockedGlobal(globalThis, "Function", {
    value: BlockedFunction,
    configurable: false,
    writable: false,
  });
  defineLockedGlobal(origFunction.prototype, "constructor", {
    value: BlockedFunction,
    configurable: false,
    writable: false,
  });
  for (const probeFn of [
    async function () {},
    function* () {},
    async function* () {},
  ]) {
    const proto = Object.getPrototypeOf(probeFn);
    if (proto) {
      defineLockedGlobal(proto, "constructor", {
        value: BlockedFunction,
        configurable: false,
        writable: false,
      });
    }
  }
}

function deletePyGlobals(py: NonNullable<typeof pyodideInstance>, keys: string[]): void {
  for (const key of keys) {
    try {
      py.globals.delete(key);
    } catch {
      // Ignore if key was never set
    }
  }
}

async function bootPyodideFromBuffers(init: InitMessage): Promise<void> {
  lockDownBrowserGlobals();

  const virtualFiles = new Map<string, { data: ArrayBuffer; mime: string }>([
    ["https://pyodide.internal/pyodide.asm.wasm", { data: init.wasmBuf, mime: "application/wasm" }],
    ["https://pyodide.internal/python_stdlib.zip", { data: init.stdlibBuf, mime: "application/zip" }],
  ]);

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
    defineLockedGlobal(globalThis, "fetch", {
      value: () => {
        throw new TypeError("Network access blocked by Python sandbox");
      },
      configurable: false,
      writable: false,
    });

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
import importlib, json, sys
importlib.invalidate_caches()
if "/sandbox" not in sys.path:
    sys.path.insert(0, "/sandbox")
import tracer, error_rules, friendly_traceback
import pyflakes.api

class _CollectingReporter:
    def __init__(self, source_code: str):
        self.source_code = source_code
        self.items = []
    def unexpectedError(self, filename, msg):
        pass
    def syntaxError(self, filename, msg, lineno, offset, text):
        try:
            se = SyntaxError(str(msg), (filename, int(lineno or 1), int(offset or 1), str(text or "")))
            tr = error_rules.translate_error(se, self.source_code)
            friendly_msg = tr.get("titlePlain") or str(msg)
        except Exception:
            friendly_msg = str(msg)
        self.items.append({"line": int(lineno or 1), "col": max(0, int(offset or 1) - 1), "message": friendly_msg, "severity": "error"})
    def flake(self, message):
        self.items.append({"line": int(message.lineno), "col": int(message.col), "message": str(message.message % message.message_args), "severity": "warning"})

def _sandbox_lint(code_str: str) -> str:
    rep = _CollectingReporter(code_str)
    pyflakes.api.check(code_str, "<editor>", reporter=rep)
    return json.dumps(rep.items[:5])
`);

    // Lock eval/Function only after Pyodide & Emscripten ASM_CONSTS initialization finishes
    lockDownDynamicEvalGlobals();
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
    const tempKeys = [
      "_req_code",
      "_req_inputs_json",
      "_req_eof",
      "_req_seed",
      "_req_base_ns",
      "_req_entry",
      "_req_args_json",
    ];
    py.globals.set("_req_code", req.code);
    py.globals.set("_req_inputs_json", JSON.stringify(req.inputs));
    py.globals.set("_req_eof", req.eofClosed);
    py.globals.set("_req_seed", req.runSeed);
    py.globals.set("_req_base_ns", req.runBaseNs);
    py.globals.set("_req_entry", req.entryFunction ?? null);
    py.globals.set("_req_args_json", req.callArgsJson ?? null);

    try {
      const outJson = (await py.runPythonAsync(`
json.dumps(tracer.run_trace(
    _req_code,
    inputs=json.loads(_req_inputs_json),
    eof_closed=bool(_req_eof),
    run_seed=int(_req_seed),
    run_base_ns=int(_req_base_ns),
    entry_function=_req_entry,
    call_args_json=_req_args_json,
))
`)) as string;
      return JSON.parse(outJson);
    } finally {
      deletePyGlobals(py, tempKeys);
    }
  }

  if (req.method === "run_tests") {
    const tempKeys = ["_req_code", "_req_entry", "_req_tests_json", "_req_oracle"];
    py.globals.set("_req_code", req.code);
    py.globals.set("_req_entry", req.entryFunction);
    py.globals.set("_req_tests_json", req.testsJson);
    py.globals.set("_req_oracle", req.oracleMode);

    try {
      const outJson = (await py.runPythonAsync(`
json.dumps(tracer.run_tests(_req_code, _req_entry, _req_tests_json, _req_oracle))
`)) as string;
      return JSON.parse(outJson);
    } finally {
      deletePyGlobals(py, tempKeys);
    }
  }

  if (req.method === "run_chaff_probe") {
    const tempKeys = ["_req_entry", "_req_probe_args", "_req_oracle", "_req_wheat", "_req_chaffs"];
    py.globals.set("_req_entry", req.entryFunction);
    py.globals.set("_req_probe_args", req.probeArgsJson);
    py.globals.set("_req_oracle", req.oracleMode);
    py.globals.set("_req_wheat", req.wheatCode);
    py.globals.set("_req_chaffs", req.chaffsJson);

    try {
      const outJson = (await py.runPythonAsync(`
json.dumps(tracer.run_chaff_probe(_req_entry, _req_probe_args, _req_oracle, _req_wheat, _req_chaffs))
`)) as string;
      return JSON.parse(outJson);
    } finally {
      deletePyGlobals(py, tempKeys);
    }
  }

  if (req.method === "lint") {
    const tempKeys = ["_req_code"];
    py.globals.set("_req_code", req.code);
    try {
      const outJson = (await py.runPythonAsync(`_sandbox_lint(_req_code)`)) as string;
      return JSON.parse(outJson);
    } finally {
      deletePyGlobals(py, tempKeys);
    }
  }

  if (req.method === "complexity_probe") {
    const tempKeys = ["_req_code", "_req_entry", "_req_args"];
    py.globals.set("_req_code", req.code);
    py.globals.set("_req_entry", req.entryFunction ?? null);
    py.globals.set("_req_args", req.baseArgsJson ?? null);
    try {
      const outJson = (await py.runPythonAsync(`
json.dumps(tracer.run_complexity_probe(_req_code, _req_entry, _req_args))
`)) as string;
      return JSON.parse(outJson);
    } finally {
      deletePyGlobals(py, tempKeys);
    }
  }

  throw new Error("Unknown sandbox RPC method");
}

function isValidInitMessage(data: unknown): data is InitMessage {
  if (!data || typeof data !== "object") return false;
  const d = data as Partial<InitMessage>;
  return (
    d.type === "sandbox:init" &&
    d.wasmBuf instanceof ArrayBuffer &&
    d.stdlibBuf instanceof ArrayBuffer &&
    typeof d.lockJsonStr === "string" &&
    Array.isArray(d.wheelBuffers) &&
    d.wheelBuffers.every((b) => b instanceof ArrayBuffer) &&
    typeof d.tracerPy === "string" &&
    typeof d.errorRulesPy === "string"
  );
}

function onWindowInit(event: MessageEvent): void {
  if (initialized) return;
  if (event.source !== window.parent) return;
  if (!isValidInitMessage(event.data)) return;
  if (event.ports.length !== 1) return;
  const port = event.ports[0];
  if (!port || (typeof MessagePort !== "undefined" && !(port instanceof MessagePort))) return;

  initialized = true;
  window.removeEventListener("message", onWindowInit);
  const data = event.data;

  bootPyodideFromBuffers(data)
    .then(() => {
      port.onmessage = (msgEvent: MessageEvent<RpcRequest>) => {
        if (msgEvent.target !== port) return;
        const req = msgEvent.data;
        if (!req || typeof req !== "object" || typeof req.id !== "string" || req.id.length === 0) return;
        rpcQueue = rpcQueue
          .then(async () => {
            const result = await handleRpc(req);
            port.postMessage({ id: req.id, ok: true, result });
          })
          .catch((err) => {
            port.postMessage({
              id: req.id,
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            });
          });
      };
      port.onmessageerror = () => {
        port.postMessage({ type: "sandbox:boot_error", error: "Malformed MessagePort payload" });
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
