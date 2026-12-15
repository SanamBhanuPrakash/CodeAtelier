"use client";

import type { SupportedLanguage } from "./language-config";
import type {
  CompiledEventsArtifact,
  ComplexityProbeResult,
  TaggedPyValue,
  TestRunResultSchema,
} from "./schemas";
import type { z } from "zod";

export type TestRunResult = z.infer<typeof TestRunResultSchema>;

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

function untagToPlainJs(val: TaggedPyValue): unknown {
  if (val === null || typeof val === "boolean" || typeof val === "number" || typeof val === "string") {
    return val;
  }
  if ("__pyType" in val) {
    switch (val.__pyType) {
      case "nan":
        return NaN;
      case "inf":
        return Infinity;
      case "neg_inf":
        return -Infinity;
      case "neg_zero":
        return -0;
      case "bigint":
        return Number(val.value);
      case "list":
      case "tuple":
      case "set":
        return val.items.map(untagToPlainJs);
      case "dict": {
        const obj: Record<string, unknown> = {};
        for (const [k, v] of val.entries) {
          const ks = String(k);
          if (ks !== "__proto__" && ks !== "constructor" && ks !== "prototype") {
            obj[ks] = untagToPlainJs(v);
          }
        }
        return obj;
      }
      default:
        return null;
    }
  }
  return val;
}

/**
 * Isolated zero-eval sandbox client running inside `<iframe sandbox="allow-scripts" src="/sandbox/js-runner.html">`
 * with strict SHA-384 CSP for JavaScript, TypeScript, C++, Java, and Go AST execution.
 */
export class JsSandboxClient {
  private iframe: HTMLIFrameElement | null = null;
  private port: MessagePort | null = null;
  private bootPromise: Promise<void> | null = null;
  private pending = new Map<string, PendingCall>();
  private reqCounter = 0;

  async ensureReady(): Promise<void> {
    if (this.port) return;
    if (this.bootPromise) return this.bootPromise;

    this.bootPromise = this.bootInternal().catch((err) => {
      this.teardown();
      throw err;
    });
    try {
      await this.bootPromise;
    } finally {
      this.bootPromise = null;
    }
  }

  private async bootInternal(): Promise<void> {
    if (typeof document === "undefined") {
      throw new Error("JS Sandbox requires browser DOM environment");
    }

    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.display = "none";
    iframe.src = `/sandbox/js-runner.html?v=${Date.now()}`;

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        window.removeEventListener("message", onMsg);
        reject(new Error("Timed out waiting for polyglot AST sandbox"));
      }, 10_000);

      const onMsg = (ev: MessageEvent) => {
        if (ev.source !== iframe.contentWindow || ev.origin !== "null") return;
        const data = ev.data as { type?: string } | undefined;
        if (data?.type === "js-sandbox:ready") {
          clearTimeout(timeout);
          window.removeEventListener("message", onMsg);
          resolve();
        }
      };
      iframe.onerror = () => {
        clearTimeout(timeout);
        window.removeEventListener("message", onMsg);
        reject(new Error("Failed to load /sandbox/js-runner.html"));
      };
      window.addEventListener("message", onMsg);
      document.body.appendChild(iframe);
    });

    this.iframe = iframe;
    const channel = new MessageChannel();
    const hostPort = channel.port1;

    const booted = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Polyglot sandbox handshake timed out"));
      }, 10_000);

      hostPort.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as
          | { type: "js-sandbox:booted" }
          | { id: string; ok: boolean; result?: unknown; error?: string };

        if ("type" in msg && msg.type === "js-sandbox:booted") {
          clearTimeout(timeout);
          this.port = hostPort;
          resolve();
          return;
        }
        if ("id" in msg) {
          const item = this.pending.get(msg.id);
          if (!item) return;
          this.pending.delete(msg.id);
          clearTimeout(item.timer);
          if (msg.ok) item.resolve(msg.result);
          else item.reject(new Error(msg.error ?? "Sandbox execution error"));
        }
      };
    });

    iframe.contentWindow?.postMessage({ type: "js-sandbox:init" }, "*", [channel.port2]);
    await booted;
  }

  teardown(): void {
    for (const item of this.pending.values()) {
      clearTimeout(item.timer);
      item.reject(new Error("Sandbox reset"));
    }
    this.pending.clear();
    if (this.port) {
      this.port.close();
      this.port = null;
    }
    if (this.iframe) {
      this.iframe.remove();
      this.iframe = null;
    }
  }

  private async rpc<T>(payload: Record<string, unknown>, timeoutMs = 8000): Promise<T> {
    await this.ensureReady();
    const port = this.port;
    if (!port) throw new Error("Polyglot sandbox port not initialized");

    const id = `js_${++this.reqCounter}`;
    return await new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.teardown();
        reject(new Error("Execution timed out (possible infinite loop)"));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        timer,
      });
      port.postMessage({ id, ...payload });
    });
  }

  async trace(opts: {
    code: string;
    language: SupportedLanguage;
    entryFunction?: string | null;
    args?: TaggedPyValue[];
  }): Promise<CompiledEventsArtifact> {
    const plainArgs = (opts.args ?? []).map(untagToPlainJs);
    return await this.rpc<CompiledEventsArtifact>({
      method: "trace",
      code: opts.code,
      language: opts.language,
      entryFunction: opts.entryFunction ?? null,
      args: plainArgs,
    });
  }

  async runTests(opts: {
    code: string;
    language: SupportedLanguage;
    entryFunction: string;
    tests: { id: string; input: TaggedPyValue[]; expected: TaggedPyValue }[];
    oracleMode: string;
  }): Promise<TestRunResult[]> {
    const normalized = opts.tests.map((tc) => ({
      id: tc.id,
      input: tc.input.map(untagToPlainJs),
      expected: untagToPlainJs(tc.expected),
    }));
    return await this.rpc<TestRunResult[]>({
      method: "run_tests",
      code: opts.code,
      language: opts.language,
      entryFunction: opts.entryFunction,
      tests: normalized,
      oracleMode: opts.oracleMode,
    });
  }

  async lint(code: string, language: SupportedLanguage): Promise<
    { line: number; col: number; message: string; severity: "error" | "warning" }[]
  > {
    return await this.rpc({
      method: "lint",
      code,
      language,
    });
  }

  async runComplexityProbe(opts: {
    code: string;
    language: SupportedLanguage;
    entryFunction: string | null;
    baseArgs: TaggedPyValue[];
  }): Promise<ComplexityProbeResult> {
    return await this.rpc<ComplexityProbeResult>({
      method: "complexity_probe",
      code: opts.code,
      language: opts.language,
      entryFunction: opts.entryFunction,
      baseArgs: opts.baseArgs.map(untagToPlainJs),
    });
  }
}

export const sharedJsSandboxClient = new JsSandboxClient();
