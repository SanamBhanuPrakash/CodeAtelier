# CodeAtelier Tier-2 Remote Polyglot Runner (`C++20` / `Java 21` / `Go 1.23`)

> **Local Environment Honesty Notice:** On local Windows development machines (and any deployment where `REMOTE_EXEC_URL` / `REMOTE_EXEC_SECRET` are unset), `/api/v1/execute/remote` uses **`DisabledLocalAdapter`** and returns **`HTTP 503 REMOTE_COMPILER_UNCONFIGURED`**. It **never** fakes or simulates native GCC/OpenJDK/Go verdicts. Interactive stepping in local mode uses the Tier-1 browser AST dialect honestly until this blueprint is deployed onto Linux **`gVisor` (`runsc`)** or **Firecracker** MicroVM workers.

---

## 1. Execution Tier Topology

| Tier | Runtime | Where It Runs | Latency / Cost | Trust Boundary |
|---|---|---|---|---|
| **Tier 1A** | Pyodide 3.14 WASM (real CPython) | Browser null-origin iframe + Web Worker | Warm `< 80ms`, `$0` COGS | Browser WASM sandbox + CSP + SRI |
| **Tier 1B** | JS/TS/C++/Java/Go AST Stepper | Browser null-origin iframe + Web Worker | `0ms` cold boot, `$0` COGS | Zero-`eval` AST interpreter + Zod RPC gate |
| **Tier 2** | GCC (`-std=c++20`), OpenJDK 21, Go 1.23 | Remote Linux `gVisor` (`runsc`) / Firecracker + `nsjail` | Target `P95 < 2.2s` uncached | Pre-flight static validator + HMAC transport + namespaces + cgroups + seccomp + `network=none` |

---

## 2. Request & Security Pipeline

```mermaid
flowchart LR
  Client["CodeAtelier UI"] --> API["POST /api/v1/execute/remote"]
  API --> Gates["Host / Origin / Sec-Fetch-Site / Content-Type / Auth / 196 KB cap"]
  Gates --> Zod["Zod v4 Contract Validation"]
  Zod --> Safety["validateRemoteSourceSafety (C++ / Java / Go)"]
  Safety --> Guard["InProcessConcurrencyGuard (dev) / redis-quota.lua (prod)"]
  Guard --> Adapter{"REMOTE_EXEC_URL set?"}
  Adapter -- "No" --> Disabled["503 REMOTE_COMPILER_UNCONFIGURED"]
  Adapter -- "Yes" --> HMAC["HMAC-SHA256 Signed POST (12s timeout)"]
  HMAC --> Worker["Linux gVisor / Firecracker Worker"]
  Worker --> Cache["Compile Cache (SHA-256)"]
  Cache --> Compile["Phase 1: nsjail Compile (4s, tmpfs 16MB noexec scratch)"]
  Compile --> Run["Phase 2: nsjail Run (2s CPU, 256MB, 24 PIDs, network=none)"]
  Run --> Clamp["Clamp stdout/stderr <= 64 KB + Zod validate"]
  Clamp --> Client
```

### HMAC-SHA256 Wire Contract
- Outbound headers sent by `RemoteHttpWorkerAdapter`:
  - `x-codeatelier-timestamp`: Unix epoch seconds
  - `x-codeatelier-signature`: `sha256=<hex(HMAC-SHA256(secret, "${timestamp}.${rawBody}"))>`
  - `x-codeatelier-request-id`: UUID per dispatch
  - `x-codeatelier-idempotency-key`: forwarded when supplied
- Workers verify signature with constant-time comparison and reject clock skew `> 300s`.
- Responses carrying `x-codeatelier-signature` (or always when `REMOTE_EXEC_VERIFY_RESPONSE_SIG=true`) are verified identically; invalid signatures fail closed with `502 REMOTE_WORKER_SIGNATURE_INVALID`.

### Compile Cache Key Derivation
```text
sha256(language + "\0" + toolchainVersion + "\0" + compileArgv.join("\0") + "\0" + normalizedCode)
```
Line endings are normalized (`CRLF`/`CR` → `LF`, leading BOM stripped) without altering string literals. Redis key format: `codeatelier:compile:v1:<sha256>`.

---

## 3. Defense-in-Depth Threat Model

| Threat | Primary Controls |
|---|---|
| **Host/CSRF/origin abuse** | `isAllowedLocalHostHeader`, `Sec-Fetch-Site: same-origin`, strict `Origin` match, `Content-Type: application/json`, `x-local-app-token` or scoped `Bearer` token (`remote:exec`). |
| **Payload/log-flood DoS** | Streaming `196 KB` request cap, `128 KB` source cap, `64` test cap, `64 KB` UTF-8-safe stdout/stderr clamp (`truncated: true`). |
| **Preprocessor / template compile bombs** | Static `#define` DAG depth (`> 8`) + exponential fanout (`> 4096`), template nesting (`> 24`), delimiter nesting (`> 64`), `-ftemplate-depth=64`, `-fmax-errors=5`, `4s` compile timeout. |
| **Filesystem / proc / header escape** | Pre-flight block of `/dev`, `/proc`, `/etc`, `/sys`, absolute includes, `../`, `#embed`, dynamic `#include`, trigraphs/digraphs + read-only rootfs + `16 MiB` bounded tmpfs. |
| **Shell / process / fork bombs** | Static block of `asm`, `system`, `popen`, `exec*`, `fork`, `syscall`, `dlopen`, `Runtime`, `ProcessBuilder`, `os/exec`, `cgo` + `cgroup_pids_max: 24` + `rlimit_nproc: 24`. |
| **SSRF / Cloud IMDS (`169.254.169.254`)** | `clone_newnet: true`, `iface_no_lo: true`, Docker `--network=none`, seccomp socket syscall block. |
| **Java reflection / security-manager bypass** | Static block of `java.lang.reflect`, `sun.misc.Unsafe`, `jdk.internal`, `ClassLoader`, `Class.forName`, `ScriptEngine`, `System.exit/getenv/getProperty` + Unicode escape decoding + `-Djava.security.manager=disallow`. **Note:** legacy Java `SecurityManager` is deprecated/restricted in OpenJDK 21; real containment is enforced externally by `nsjail` + seccomp-bpf + `gVisor` (`runsc`). |
| **Quota / queue starvation** | Atomic per-user concurrency (`max 2`), global queue backpressure (`max 50 → HTTP 503 Retry-After: 5`), sliding window (`20/min → HTTP 429`). Fail-closed if Redis is down. |
| **Response spoofing / worker compromise** | Optional mandatory HMAC response verification, `512 KB` raw body read cap, strict Zod v4 response schema validation, consistency checks (`language`, `passedCount <= totalCount`). |

---

## 4. Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `REMOTE_EXEC_URL` | For Tier-2 | HTTPS worker endpoint (`http://` allowed only for loopback dev/tests). Never returned by `GET /api/v1/execute/remote`. |
| `REMOTE_EXEC_SECRET` | For Tier-2 | HMAC-SHA256 shared secret (`>= 16` chars, inject via KMS/Secret Manager; never bake into image). |
| `REMOTE_EXEC_VERIFY_RESPONSE_SIG` | Optional | Set `"true"` to reject unsigned worker responses fail-closed. |
| `ALLOWED_ORIGINS` | Optional | Comma-separated extra permitted origins matching `/api/ai` convention. |
| `STAGE1_LOCAL_SECRET` | Optional | Stable local capability token derivation secret. |

---

## 5. Production Deployment Checklist (Unexecuted Template)

1. Pin base image digests (`debian:bookworm-slim@sha256:...`), `NSJAIL_REF`, and `GO_SHA256` inside [Dockerfile](./Dockerfile).
2. Regression-test [nsjail.cfg](./nsjail.cfg) seccomp-bpf rules against the pinned GCC/OpenJDK/Go binaries running under `gVisor` (`runsc`) or Firecracker.
3. Verify `tmpfs` separation: compile phase mounts `/work` with `size=16m,nosuid,nodev,noexec`; run phase binds compiled artifact read-only with `exec` only on the artifact mount.
4. Load [redis-quota.lua](./redis-quota.lua) via `SCRIPT LOAD` and wire the companion `RELEASE` script inside a `finally` handler with safety TTLs (`30s`).
5. Confirm `GET /api/v1/execute/remote` reports `mode: "remote_worker"` and zero secrets in response JSON.
6. Confirm adversarial payloads (inline `asm`, `#include </proc/self/environ>`, `Runtime.getRuntime()`, `import "os/exec"`, `import "C"`, `//go:embed`) are rejected with `400 SAFETY_POLICY_VIOLATION` before leaving the API tier.
