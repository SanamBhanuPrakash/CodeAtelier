import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { build } from "esbuild";

const ROOT = process.cwd();
const PUBLIC_SANDBOX = path.join(ROOT, "public", "sandbox");
const PUBLIC_PYODIDE = path.join(ROOT, "public", "pyodide");
const PUBLIC_WHEELS = path.join(PUBLIC_PYODIDE, "wheels");
const VENDOR_WHEELS = path.join(ROOT, "vendor", "wheels");
const PYODIDE_PKG_DIR = path.join(ROOT, "node_modules", "pyodide");

fs.mkdirSync(PUBLIC_SANDBOX, { recursive: true });
fs.mkdirSync(PUBLIC_WHEELS, { recursive: true });

function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function sha384Base64(buf) {
  return crypto.createHash("sha384").update(buf).digest("base64");
}

function buildSandboxCsp(scriptSrcTokens) {
  const metaCsp = [
    "default-src 'none'",
    `script-src ${scriptSrcTokens.join(" ")}`,
    "worker-src 'none'",
    "child-src 'none'",
    "connect-src 'none'",
    "img-src 'none'",
    "media-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ].join("; ") + ";";
  // frame-ancestors is enforced via HTTP response headers; HTML spec forbids it inside <meta>.
  const httpCsp = `${metaCsp} frame-ancestors 'self';`;
  return { metaCsp, httpCsp };
}

async function main() {
  // 1. Bundle src/sandbox/runner.ts -> public/sandbox/runner.bundle.js
  const bundleOut = path.join(PUBLIC_SANDBOX, "runner.bundle.js");
  await build({
    entryPoints: [path.join(ROOT, "src", "sandbox", "runner.ts")],
    outfile: bundleOut,
    bundle: true,
    minify: true,
    format: "esm",
    platform: "browser",
    target: ["es2022"],
    external: ["node:*", "ws"],
    logLevel: "info",
  });

  const bundleBytes = fs.readFileSync(bundleOut);
  const runnerSri = `sha384-${sha384Base64(bundleBytes)}`;
  const runnerPolicy = buildSandboxCsp([`'${runnerSri}'`, "'wasm-unsafe-eval'"]);

  // 2. Emit static opaque-iframe runner.html with exact SRI integrity & embedded meta CSP
  const runnerHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="${runnerPolicy.metaCsp}" />
  <title>Python Execution Sandbox</title>
</head>
<body>
  <script type="module" src="/sandbox/runner.bundle.js" integrity="${runnerSri}" crossorigin="anonymous"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(PUBLIC_SANDBOX, "runner.html"), runnerHtml, "utf8");

  // 3. Copy self-hosted Pyodide core artifacts & wheels + verify checksums
  const pyodideCoreFiles = ["pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];
  const assetHashes = {};

  for (const file of pyodideCoreFiles) {
    const src = path.join(PYODIDE_PKG_DIR, file);
    const dst = path.join(PUBLIC_PYODIDE, file);
    const data = fs.readFileSync(src);
    fs.writeFileSync(dst, data);
    assetHashes[`/pyodide/${file}`] = sha256Hex(data);
  }

  const wheelManifest = JSON.parse(fs.readFileSync(path.join(VENDOR_WHEELS, "manifest.json"), "utf8"));
  const wheels = [];
  for (const w of wheelManifest) {
    const src = path.join(VENDOR_WHEELS, w.filename);
    const dst = path.join(PUBLIC_WHEELS, w.filename);
    const data = fs.readFileSync(src);
    const actualSha = sha256Hex(data);
    if (actualSha !== w.sha256) {
      throw new Error(`Wheel checksum mismatch for ${w.filename}: ${actualSha} !== ${w.sha256}`);
    }
    fs.writeFileSync(dst, data);
    wheels.push({
      url: `/pyodide/wheels/${w.filename}`,
      sha256: actualSha,
      bytes: data.length,
    });
  }

  const tracerPy = fs.readFileSync(path.join(ROOT, "src", "python", "tracer.py"), "utf8");
  const errorRulesPy = fs.readFileSync(path.join(ROOT, "src", "python", "error_rules.py"), "utf8");
  fs.writeFileSync(path.join(PUBLIC_PYODIDE, "tracer.py"), tracerPy, "utf8");
  fs.writeFileSync(path.join(PUBLIC_PYODIDE, "error_rules.py"), errorRulesPy, "utf8");
  assetHashes["/pyodide/tracer.py"] = sha256Hex(Buffer.from(tracerPy, "utf8"));
  assetHashes["/pyodide/error_rules.py"] = sha256Hex(Buffer.from(errorRulesPy, "utf8"));

  // Copy self-hosted VS Code Monaco Editor runtime files (`public/vs/`) for offline strict CSP `'self'`
  // Keep AMD module entrypoints/shims intact while pruning heavy unused HTML/CSS/JSON worker blobs (~2.3 MB)
  // and unused non-English NLS translations (~2.9 MB).
  const monacoSrc = path.join(ROOT, "node_modules", "monaco-editor", "min", "vs");
  const monacoDst = path.join(ROOT, "public", "vs");
  if (fs.existsSync(monacoSrc)) {
    fs.rmSync(monacoDst, { recursive: true, force: true });
    fs.cpSync(monacoSrc, monacoDst, { recursive: true });
    fs.rmSync(path.join(monacoDst, "nls", "lang"), { recursive: true, force: true });
    const assetsDir = path.join(monacoDst, "assets");
    if (fs.existsSync(assetsDir)) {
      for (const entry of fs.readdirSync(assetsDir)) {
        if (/^(css|html|json)\.worker-/.test(entry)) {
          fs.rmSync(path.join(assetsDir, entry), { force: true });
        }
      }
    }
  }

  // Build zero-eval AST polyglot runner bundle (`src/sandbox/js-runner.ts` -> `public/sandbox/js-runner.bundle.js`)
  const jsBundleOut = path.join(PUBLIC_SANDBOX, "js-runner.bundle.js");
  await build({
    entryPoints: [path.join(ROOT, "src", "sandbox", "js-runner.ts")],
    outfile: jsBundleOut,
    bundle: true,
    minify: true,
    format: "esm",
    platform: "browser",
    target: ["es2022"],
    external: ["node:*", "ws"],
    logLevel: "info",
  });
  const jsBundleBytes = fs.readFileSync(jsBundleOut);
  const jsRunnerSri = `sha384-${sha384Base64(jsBundleBytes)}`;
  const jsRunnerPolicy = buildSandboxCsp([`'${jsRunnerSri}'`]);

  // Emit strict zero-eval, zero-unsafe-inline JS/Polyglot sandbox shell with embedded meta CSP
  const jsRunnerHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="${jsRunnerPolicy.metaCsp}" />
  <title>Polyglot AST Sandbox</title>
</head>
<body>
  <script type="module" src="/sandbox/js-runner.bundle.js" integrity="${jsRunnerSri}" crossorigin="anonymous"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(PUBLIC_SANDBOX, "js-runner.html"), jsRunnerHtml, "utf8");

  const manifest = {
    generatedAt: new Date().toISOString(),
    runnerSri,
    runnerCsp: runnerPolicy.httpCsp,
    jsRunnerSri,
    jsRunnerCsp: jsRunnerPolicy.httpCsp,
    assets: assetHashes,
    wheels,
  };

  fs.writeFileSync(path.join(ROOT, "src", "lib", "sandbox-manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
  console.log("Sandbox built cleanly:", {
    runnerBundleBytes: bundleBytes.length,
    runnerSri,
    wheelsCount: wheels.length,
    monacoSynced: fs.existsSync(monacoDst),
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
