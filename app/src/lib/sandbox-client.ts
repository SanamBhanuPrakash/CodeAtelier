"use client";

import manifest from "./sandbox-manifest.json";
import {
  CompiledEventsArtifactSchema,
  ComplexityProbeResultSchema,
  ProbeRunResultSchema,
  TestRunResultSchema,
  type CompiledEventsArtifact,
} from "./schemas";
import { z } from "zod";

export interface LintItem {
  line: number;
  col: number;
  message: string;
  severity: "error" | "warning";
}

interface VerifiedSandboxAssets {
  wasmBuf: ArrayBuffer;
  stdlibBuf: ArrayBuffer;
  lockJsonStr: string;
  wheelBuffers: ArrayBuffer[];
  tracerPy: string;
  errorRulesPy: string;
}

const SANDBOX_TIMEOUT_MS = 6500;

async function sha256HexBrowser(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function fetchVerifiedBuffer(
  url: string,
  expectedSha256: string,
  immutableAsset = false
): Promise<ArrayBuffer> {
  const sep = url.includes("?") ? "&" : "?";
  const cacheBusted = `${url}${sep}v=${encodeURIComponent(manifest.generatedAt.slice(0, 19))}`;
  const res = await fetch(cacheBusted, { cache: immutableAsset ? "force-cache" : "no-cache" });
  if (!res.ok) throw new Error(`Failed to fetch sandbox asset ${url}: ${res.status}`);
  const buf = await res.arrayBuffer();
  const actual = await sha256HexBrowser(buf);
  if (actual !== expectedSha256) {
    throw new Error(`SHA-256 integrity mismatch for ${url}`);
  }
  return buf;
}

async function loadVerifiedAssets(): Promise<VerifiedSandboxAssets> {
  const assets = manifest.assets as Record<string, string>;
  const [wasmBuf, stdlibBuf, lockBuf, tracerBuf, errorRulesBuf, ...wheelBuffers] = await Promise.all([
    fetchVerifiedBuffer("/pyodide/pyodide.asm.wasm", assets["/pyodide/pyodide.asm.wasm"]!, true),
    fetchVerifiedBuffer("/pyodide/python_stdlib.zip", assets["/pyodide/python_stdlib.zip"]!, true),
    fetchVerifiedBuffer("/pyodide/pyodide-lock.json", assets["/pyodide/pyodide-lock.json"]!, true),
    fetchVerifiedBuffer("/pyodide/tracer.py", assets["/pyodide/tracer.py"]!, false),
    fetchVerifiedBuffer("/pyodide/error_rules.py", assets["/pyodide/error_rules.py"]!, false),
    ...manifest.wheels.map((w) => fetchVerifiedBuffer(w.url, w.sha256, true)),
  ]);

  const dec = new TextDecoder("utf-8");
  return {
    wasmBuf: wasmBuf!,
    stdlibBuf: stdlibBuf!,
    lockJsonStr: dec.decode(lockBuf!),
    wheelBuffers,
    tracerPy: dec.decode(tracerBuf!),
    errorRulesPy: dec.decode(errorRulesBuf!),
  };
}

export class SandboxClient {
  private iframe: HTMLIFrameElement | null = null;
  private port: MessagePort | null = null;
  private bootPromise: Promise<void> | null = null;
  private cachedAssets: VerifiedSandboxAssets | null = null;
  private pending = new Map<string, { resolve: (val: unknown) => void; reject: (err: Error) => void }>();

  async ensureReady(): Promise<void> {
    if (this.port && this.iframe) return;
    if (this.bootPromise) return this.bootPromise;
    this.bootPromise = this.bootInternal().finally(() => {
      this.bootPromise = null;
    });
    return this.bootPromise;
  }

  private async getAssetsCopy(): Promise<VerifiedSandboxAssets> {
    if (!this.cachedAssets) {
      this.cachedAssets = await loadVerifiedAssets();
    }
    // Clone ArrayBuffers before transferring via MessageChannel so cached copies stay intact on teardown/reboot
    return {
      wasmBuf: this.cachedAssets.wasmBuf.slice(0),
      stdlibBuf: this.cachedAssets.stdlibBuf.slice(0),
      lockJsonStr: this.cachedAssets.lockJsonStr,
      wheelBuffers: this.cachedAssets.wheelBuffers.map((b) => b.slice(0)),
      tracerPy: this.cachedAssets.tracerPy,
      errorRulesPy: this.cachedAssets.errorRulesPy,
    };
  }

  private async bootInternal(): Promise<void> {
    this.teardown("Resetting sandbox");
    const assetsPromise = this.getAssetsCopy();

    const iframe = document.createElement("iframe");
    iframe.src = "/sandbox/runner.html";
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.display = "none";
    iframe.title = "Python Execution Sandbox";

    await new Promise<void>((resolveReady, rejectReady) => {
      const timeout = window.setTimeout(() => {
        window.removeEventListener("message", onReady);
        iframe.removeEventListener("error", onIframeError);
        this.teardown("Sandbox iframe ready timeout");
        rejectReady(new Error("Sandbox iframe ready timeout"));
      }, 15_000);

      function onIframeError() {
        window.clearTimeout(timeout);
        window.removeEventListener("message", onReady);
        rejectReady(new Error("Failed to load isolated sandbox runner.html"));
      }

      function onReady(ev: MessageEvent) {
        if (ev.origin !== "null" || ev.source !== iframe.contentWindow) return;
        if ((ev.data as { type?: string } | undefined)?.type === "sandbox:ready") {
          window.clearTimeout(timeout);
          window.removeEventListener("message", onReady);
          iframe.removeEventListener("error", onIframeError);
          resolveReady();
        }
      }
      window.addEventListener("message", onReady);
      iframe.addEventListener("error", onIframeError, { once: true });
      document.body.appendChild(iframe);
      this.iframe = iframe;
    });

    try {
      const assets = await assetsPromise;
      const channel = new MessageChannel();

      await new Promise<void>((resolveBoot, rejectBoot) => {
        const timeout = window.setTimeout(() => {
          rejectBoot(new Error("Pyodide boot timeout inside sandbox"));
        }, 25_000);

        channel.port1.onmessage = (msgEv: MessageEvent) => {
          const d = msgEv.data as {
            type?: string;
            id?: string;
            ok?: boolean;
            result?: unknown;
            error?: string;
          };
          if (d.type === "sandbox:booted") {
            window.clearTimeout(timeout);
            this.port = channel.port1;
            resolveBoot();
            return;
          }
          if (d.type === "sandbox:boot_error") {
            window.clearTimeout(timeout);
            rejectBoot(new Error(d.error || "Pyodide sandbox boot error"));
            return;
          }
          if (d.id) {
            const waiter = this.pending.get(d.id);
            if (waiter) {
              this.pending.delete(d.id);
              if (d.ok) waiter.resolve(d.result);
              else waiter.reject(new Error(d.error || "Sandbox RPC failed"));
            }
          }
        };

        const transferList: Transferable[] = [
          channel.port2,
          assets.wasmBuf,
          assets.stdlibBuf,
          ...assets.wheelBuffers,
        ];

        iframe.contentWindow!.postMessage(
          {
            type: "sandbox:init",
            wasmBuf: assets.wasmBuf,
            stdlibBuf: assets.stdlibBuf,
            lockJsonStr: assets.lockJsonStr,
            wheelBuffers: assets.wheelBuffers,
            tracerPy: assets.tracerPy,
            errorRulesPy: assets.errorRulesPy,
          },
          "*",
          transferList
        );
      });
    } catch (bootErr) {
      this.teardown(bootErr instanceof Error ? bootErr.message : "Sandbox boot failed");
      throw bootErr;
    }
  }

  teardown(reason = "Execution aborted"): void {
    for (const [, w] of this.pending) {
      w.reject(new Error(reason));
    }
    this.pending.clear();
    if (this.port) {
      try {
        this.port.close();
      } catch {}
      this.port = null;
    }
    if (this.iframe) {
      try {
        this.iframe.remove();
      } catch {}
      this.iframe = null;
    }
  }

  private async callRpc<T>(payload: Record<string, unknown>, timeoutMs = SANDBOX_TIMEOUT_MS): Promise<T> {
    await this.ensureReady();
    const port = this.port;
    if (!port) throw new Error("Sandbox port unavailable");

    const id = crypto.randomUUID();
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        // Tear down frozen iframe immediately (C/WASM hang or OOM recovery)
        this.teardown("Execution timed out after 6.5s and sandbox was reset cleanly.");
        reject(new Error("Execution timed out (6.5s wall limit); sandbox reset cleanly."));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: (val) => {
          window.clearTimeout(timer);
          resolve(val as T);
        },
        reject: (err) => {
          window.clearTimeout(timer);
          reject(err);
        },
      });

      port.postMessage({ id, ...payload });
    });
  }

  async trace(params: {
    code: string;
    inputs: string[];
    eofClosed: boolean;
    runSeed: number;
    runBaseNs: number;
    entryFunction?: string;
    callArgsJson?: string;
  }): Promise<CompiledEventsArtifact & { staticWarnings?: Array<{ id: string; line: number; plain: string; story: string }> }> {
    const raw = await this.callRpc<unknown>({ method: "trace", ...params }, 10_000);
    const parsed = CompiledEventsArtifactSchema.parse(raw);
    const extra = raw as { staticWarnings?: Array<{ id: string; line: number; plain: string; story: string }> };
    return { ...parsed, ...(extra.staticWarnings ? { staticWarnings: extra.staticWarnings } : {}) };
  }

  async runTests(params: {
    code: string;
    entryFunction: string;
    testsJson: string;
    oracleMode: string;
  }) {
    const raw = await this.callRpc<unknown>({ method: "run_tests", ...params }, 10_000);
    return z.array(TestRunResultSchema).parse(raw);
  }

  async runChaffProbe(params: {
    entryFunction: string;
    probeArgsJson: string;
    oracleMode: string;
    wheatCode: string | null;
    chaffsJson: string;
  }) {
    const raw = await this.callRpc<unknown>({ method: "run_chaff_probe", ...params }, 8_000);
    return ProbeRunResultSchema.parse(raw);
  }

  async lint(code: string): Promise<LintItem[]> {
    const raw = await this.callRpc<unknown>({ method: "lint", code }, 4_000);
    return z
      .array(
        z.object({
          line: z.number(),
          col: z.number(),
          message: z.string(),
          severity: z.enum(["error", "warning"]),
        })
      )
      .parse(raw);
  }

  async runComplexityProbe(params: {
    code: string;
    entryFunction?: string;
    baseArgsJson?: string;
  }) {
    const raw = await this.callRpc<unknown>({ method: "complexity_probe", ...params }, 6_000);
    return ComplexityProbeResultSchema.parse(raw);
  }
}

export const sharedSandboxClient = typeof window !== "undefined" ? new SandboxClient() : null;
