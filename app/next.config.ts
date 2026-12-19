import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import staticManifest from "./src/lib/sandbox-manifest.json";

const isDev = process.env.NODE_ENV === "development";

const MAIN_CSP = [
  "default-src 'self'",
  isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'"
    : "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "frame-src 'self'",
  isDev ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

function readFreshRunnerCsp(): { runnerCsp: string; jsRunnerCsp: string } {
  try {
    const manifestPath = path.join(process.cwd(), "src", "lib", "sandbox-manifest.json");
    const raw = fs.readFileSync(manifestPath, "utf8");
    const parsed = JSON.parse(raw) as { runnerCsp?: string; jsRunnerCsp?: string };
    return {
      runnerCsp: parsed.runnerCsp ?? staticManifest.runnerCsp,
      jsRunnerCsp: parsed.jsRunnerCsp ?? staticManifest.jsRunnerCsp,
    };
  } catch {
    return {
      runnerCsp: staticManifest.runnerCsp,
      jsRunnerCsp: staticManifest.jsRunnerCsp,
    };
  }
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    const { runnerCsp, jsRunnerCsp } = readFreshRunnerCsp();
    return [
      {
        source: "/sandbox/runner.html",
        headers: [
          { key: "Content-Security-Policy", value: runnerCsp },
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/sandbox/js-runner.html",
        headers: [
          { key: "Content-Security-Policy", value: jsRunnerCsp },
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/sandbox/:file([^/]+\\.bundle\\.js)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/pyodide/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/sandbox/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/((?!sandbox/).*)",
        headers: [
          { key: "Content-Security-Policy", value: MAIN_CSP },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
