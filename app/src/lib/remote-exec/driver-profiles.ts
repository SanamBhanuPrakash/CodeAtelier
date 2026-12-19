import crypto from "node:crypto";
import {
  MAX_REMOTE_OUTPUT_BYTES,
  MAX_REMOTE_SOURCE_BYTES,
  MAX_REMOTE_TESTS,
  type RemoteLanguage,
  type RemoteResourceLimits,
} from "./contracts";

export const REMOTE_RESOURCE_LIMITS: Readonly<RemoteResourceLimits> = Object.freeze({
  pidsLimit: 24,
  memoryBytes: 256 * 1024 * 1024,
  cpuLimitSec: 2,
  compileTimeoutMs: 4000,
  tmpfsBytes: 16 * 1024 * 1024,
  maxStdoutBytes: MAX_REMOTE_OUTPUT_BYTES,
  maxStderrBytes: MAX_REMOTE_OUTPUT_BYTES,
  maxSourceBytes: MAX_REMOTE_SOURCE_BYTES,
  maxTests: MAX_REMOTE_TESTS,
  maxActivePerIdentity: 2,
  maxGlobalQueue: 50,
  maxRequestsPerMinute: 20,
  networkMode: "none",
});

export interface DriverProfile {
  readonly language: RemoteLanguage;
  readonly toolchainId: string;
  readonly toolchainVersion: string;
  readonly sourceFile: string;
  readonly outputArtifact: string;
  readonly compileArgv: readonly string[];
  readonly runArgv: readonly string[];
  readonly env: Readonly<Record<string, string>>;
  readonly isolationNote: string;
}

function freezeProfile(profile: DriverProfile): Readonly<DriverProfile> {
  Object.freeze(profile.compileArgv);
  Object.freeze(profile.runArgv);
  Object.freeze(profile.env);
  return Object.freeze(profile);
}

export const DRIVER_PROFILES: Readonly<Record<RemoteLanguage, Readonly<DriverProfile>>> =
  Object.freeze({
    cpp: freezeProfile({
      language: "cpp",
      toolchainId: "gcc-cpp20",
      toolchainVersion: "g++ -std=c++20 (GCC 14 target)",
      sourceFile: "main.cpp",
      outputArtifact: "main",
      compileArgv: [
        "g++",
        "-std=c++20",
        "-O2",
        "-Wall",
        "-ftemplate-depth=64",
        "-fmax-errors=5",
        "-fno-diagnostics-color",
        "-o",
        "/work/main",
        "/work/main.cpp",
      ],
      runArgv: ["/work/main"],
      env: {
        LC_ALL: "C",
        PATH: "/usr/bin:/bin",
      },
      isolationNote:
        "Compiled with bounded template depth (-ftemplate-depth=64) and error cap (-fmax-errors=5); executed inside network-less nsjail + gVisor (runsc).",
    }),
    java: freezeProfile({
      language: "java",
      toolchainId: "openjdk-21",
      toolchainVersion: "OpenJDK 21 (javac --release 21)",
      sourceFile: "Main.java",
      outputArtifact: "Main.class",
      compileArgv: ["javac", "--release", "21", "-Xmaxerrs", "5", "-d", "/work", "/work/Main.java"],
      runArgv: [
        "java",
        "-Xmx128m",
        "-Xms32m",
        "-XX:+ExitOnOutOfMemoryError",
        "-Djava.security.manager=disallow",
        "-cp",
        "/work",
        "Main",
      ],
      env: {
        LC_ALL: "C",
        JAVA_TOOL_OPTIONS: "",
        PATH: "/usr/bin:/bin",
      },
      isolationNote:
        "OpenJDK 21 runs with -Xmx128m -Xms32m -XX:+ExitOnOutOfMemoryError -Djava.security.manager=disallow; true syscall, filesystem, and network containment is enforced externally by seccomp-bpf + nsjail + gVisor (runsc) with --network=none (not legacy Java SecurityManager).",
    }),
    go: freezeProfile({
      language: "go",
      toolchainId: "go-1.23",
      toolchainVersion: "Go 1.23 (CGO_ENABLED=0 GOMAXPROCS=1)",
      sourceFile: "main.go",
      outputArtifact: "main",
      compileArgv: ["go", "build", "-mod=readonly", "-o", "/work/main", "/work/main.go"],
      runArgv: ["/work/main"],
      env: {
        CGO_ENABLED: "0",
        GOMAXPROCS: "1",
        GOCACHE: "/work/.gocache",
        GOPROXY: "off",
        GOSUMDB: "off",
        HOME: "/work",
        LC_ALL: "C",
        PATH: "/usr/local/go/bin:/usr/bin:/bin",
      },
      isolationNote:
        "Built offline with CGO_ENABLED=0, GOMAXPROCS=1, GOPROXY=off, and -mod=readonly (stdlib only); executed inside network-less nsjail + gVisor (runsc).",
    }),
  });

/**
 * Normalize line endings and strip a leading UTF-8 BOM without mutating any
 * string literal content inside the source file.
 */
export function normalizeSourceForCache(code: string): string {
  const withoutBom = code.startsWith("\uFEFF") ? code.slice(1) : code;
  return withoutBom.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

/**
 * Compute deterministic SHA-256 compile cache key incorporating language,
 * toolchain version, exact compile flags, and normalized source code.
 */
export function computeCompileCacheKey(
  language: RemoteLanguage,
  normalizedCode: string
): string {
  const profile = DRIVER_PROFILES[language];
  const canonicalSource = normalizeSourceForCache(normalizedCode);
  return crypto
    .createHash("sha256")
    .update(language)
    .update("\0")
    .update(profile.toolchainVersion)
    .update("\0")
    .update(profile.compileArgv.join("\0"))
    .update("\0")
    .update(canonicalSource)
    .digest("hex");
}

function assertSafePosixWorkDir(workDir: string): string {
  if (
    !workDir ||
    !workDir.startsWith("/") ||
    workDir.includes("\0") ||
    workDir.includes("\n") ||
    workDir.includes("\r") ||
    workDir.split("/").includes("..")
  ) {
    throw new Error("workDir must be a clean absolute POSIX path without traversal segments");
  }
  return workDir;
}

/**
 * Build the immutable nsjail argv for either the compile or run phase.
 * Compilation writes artifacts into `/work` (`noexec` scratch during compile);
 * execution runs inside a separate network-less sandbox invocation.
 */
export function buildNsjailArgv(
  profile: DriverProfile,
  workDir: string,
  phase: "compile" | "run" = "run"
): string[] {
  const safeWorkDir = assertSafePosixWorkDir(workDir);
  const fsizeMb = Math.ceil(REMOTE_RESOURCE_LIMITS.tmpfsBytes / (1024 * 1024));
  const compileSec = Math.ceil(REMOTE_RESOURCE_LIMITS.compileTimeoutMs / 1000);
  const timeLimitSec = phase === "compile" ? compileSec : REMOTE_RESOURCE_LIMITS.cpuLimitSec + 1;
  const targetArgv = phase === "compile" ? profile.compileArgv : profile.runArgv;

  const argv: string[] = [
    "nsjail",
    "--mode",
    "o",
    "--config",
    "/etc/nsjail/nsjail.cfg",
    "--user",
    "65534",
    "--group",
    "65534",
    "--cwd",
    "/work",
    "--hostname",
    "codeatelier-sandbox",
    "--time_limit",
    String(timeLimitSec),
    "--rlimit_cpu",
    String(phase === "compile" ? compileSec : REMOTE_RESOURCE_LIMITS.cpuLimitSec),
    "--rlimit_fsize",
    String(fsizeMb),
    "--cgroup_pids_max",
    String(REMOTE_RESOURCE_LIMITS.pidsLimit),
    "--cgroup_mem_max",
    String(REMOTE_RESOURCE_LIMITS.memoryBytes),
    "--bindmount",
    `${safeWorkDir}:/work`,
  ];

  for (const [key, value] of Object.entries(profile.env)) {
    argv.push("--env", `${key}=${value}`);
  }

  argv.push("--", ...targetArgv);
  return argv;
}
