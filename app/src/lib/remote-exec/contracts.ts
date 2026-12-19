import { z } from "zod";

const UTF8_ENCODER = new TextEncoder();
const UTF8_DECODER = new TextDecoder("utf-8", { fatal: false });

export const MAX_REMOTE_SOURCE_BYTES = 128 * 1024;
export const MAX_REMOTE_TESTS = 64;
export const MAX_REMOTE_REQUEST_BODY_BYTES = 196 * 1024;
export const MAX_REMOTE_OUTPUT_BYTES = 64 * 1024;
export const MAX_REMOTE_JSON_DEPTH = 12;

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function utf8ByteLength(text: string): number {
  return UTF8_ENCODER.encode(text).byteLength;
}

/**
 * Clamp a UTF-8 string cleanly at a byte boundary without splitting multi-byte
 * code points or producing trailing replacement characters.
 */
export function clampUtf8Bytes(
  text: string,
  maxBytes: number = MAX_REMOTE_OUTPUT_BYTES
): { value: string; truncated: boolean } {
  const bytes = UTF8_ENCODER.encode(text);
  if (bytes.byteLength <= maxBytes) {
    return { value: text, truncated: false };
  }
  let end = Math.max(0, Math.floor(maxBytes));
  // Step backward over UTF-8 continuation bytes (0b10xxxxxx).
  while (end > 0) {
    const byte = bytes[end];
    if (byte === undefined || (byte & 0b1100_0000) !== 0b1000_0000) {
      break;
    }
    end -= 1;
  }
  return {
    value: UTF8_DECODER.decode(bytes.subarray(0, end)),
    truncated: true,
  };
}

function isSafeStructuralKey(key: string): boolean {
  return !FORBIDDEN_KEYS.has(key);
}

function exceedsJsonDepth(value: unknown, maxDepth: number, depth = 0): boolean {
  if (depth > maxDepth) return true;
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (exceedsJsonDepth(item, maxDepth, depth + 1)) return true;
    }
    return false;
  }
  const entries = Object.entries(value as Record<string, unknown>);
  for (const [key, nested] of entries) {
    if (!isSafeStructuralKey(key)) return true;
    if (exceedsJsonDepth(nested, maxDepth, depth + 1)) return true;
  }
  return false;
}

export const RemoteLanguageSchema = z.enum(["cpp", "java", "go"]);
export type RemoteLanguage = z.infer<typeof RemoteLanguageSchema>;

export const RemoteOracleModeSchema = z.enum([
  "exact",
  "unordered_multiset",
  "unordered_nested",
  "float_close",
]);
export type RemoteOracleMode = z.infer<typeof RemoteOracleModeSchema>;

export const SafeEntryFunctionSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/, "entryFunction must be a valid identifier")
  .refine(isSafeStructuralKey, { message: "Forbidden identifier" });

export const SafeIdempotencyKeySchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/^[A-Za-z0-9._:-]{8,128}$/, "idempotencyKey contains disallowed characters");

export const SafeTestIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9._:-]{1,64}$/, "test id contains disallowed characters")
  .refine(isSafeStructuralKey, { message: "Forbidden test id" });

export const SafeProblemSlugSchema = z
  .string()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9-]{2,64}$/, "problemSlug must be 2-64 chars of [a-z0-9-]");

export type RemoteJsonValue =
  | null
  | boolean
  | number
  | string
  | RemoteJsonValue[]
  | { [key: string]: RemoteJsonValue };

const RemoteJsonObjectKeySchema = z
  .string()
  .min(1)
  .max(128)
  .refine(isSafeStructuralKey, { message: "Forbidden structural key" });

const BaseRemoteJsonValueSchema: z.ZodType<RemoteJsonValue> = z.lazy(() =>
  z.union([
    z.null(),
    z.boolean(),
    z.number().finite(),
    z.string().max(4096),
    z.array(BaseRemoteJsonValueSchema).max(256),
    z.record(RemoteJsonObjectKeySchema, BaseRemoteJsonValueSchema),
  ])
);

export const RemoteJsonValueSchema: z.ZodType<RemoteJsonValue> =
  BaseRemoteJsonValueSchema.superRefine((val, ctx) => {
    if (exceedsJsonDepth(val, MAX_REMOTE_JSON_DEPTH)) {
      ctx.addIssue({
        code: "custom",
        message: `JSON value exceeds maximum nesting depth (${MAX_REMOTE_JSON_DEPTH}) or contains forbidden keys`,
      });
    }
  });

export const RemoteTestCaseSchema = z.strictObject({
  id: SafeTestIdSchema,
  input: z.array(RemoteJsonValueSchema).max(16),
  expected: RemoteJsonValueSchema,
  label: z.string().max(120).optional(),
  timeoutMs: z.number().int().min(50).max(2000).optional(),
});
export type RemoteTestCase = z.infer<typeof RemoteTestCaseSchema>;

export const RemoteExecRequestSchema = z.strictObject({
  language: RemoteLanguageSchema,
  code: z
    .string()
    .min(1, "Source code must not be empty")
    .refine((s) => utf8ByteLength(s) <= MAX_REMOTE_SOURCE_BYTES, {
      message: `Source code exceeds ${MAX_REMOTE_SOURCE_BYTES} bytes`,
    }),
  entryFunction: SafeEntryFunctionSchema,
  tests: z.array(RemoteTestCaseSchema).min(1).max(MAX_REMOTE_TESTS),
  oracleMode: RemoteOracleModeSchema.default("exact"),
  idempotencyKey: SafeIdempotencyKeySchema.optional(),
  problemSlug: SafeProblemSlugSchema.optional(),
});
export type RemoteExecRequest = z.infer<typeof RemoteExecRequestSchema>;

export const RemoteTestVerdictStatusSchema = z.enum([
  "pass",
  "fail",
  "runtime_error",
  "timeout",
  "memory_limit",
  "compile_error",
]);
export type RemoteTestVerdictStatus = z.infer<typeof RemoteTestVerdictStatusSchema>;

export const RemoteTestVerdictSchema = z.strictObject({
  id: SafeTestIdSchema,
  passed: z.boolean(),
  status: RemoteTestVerdictStatusSchema,
  runtimeMs: z.number().finite().nonnegative(),
  peakBytes: z.number().int().nonnegative().optional(),
  actual: RemoteJsonValueSchema.optional(),
  expected: RemoteJsonValueSchema.optional(),
  error: z.string().max(4096).optional(),
});
export type RemoteTestVerdict = z.infer<typeof RemoteTestVerdictSchema>;

export const RemoteExecResponseSchema = z.strictObject({
  ok: z.boolean(),
  language: RemoteLanguageSchema,
  compileCacheKey: z.string().regex(/^[a-f0-9]{64}$/),
  compileCacheHit: z.boolean().default(false),
  toolchainVersion: z.string().min(1).max(128),
  passed: z.boolean(),
  passedCount: z.number().int().nonnegative().max(MAX_REMOTE_TESTS),
  totalCount: z.number().int().nonnegative().max(MAX_REMOTE_TESTS),
  verdicts: z.array(RemoteTestVerdictSchema).max(MAX_REMOTE_TESTS),
  stdout: z.string().refine((s) => utf8ByteLength(s) <= MAX_REMOTE_OUTPUT_BYTES, {
    message: `stdout exceeds ${MAX_REMOTE_OUTPUT_BYTES} bytes`,
  }),
  stderr: z.string().refine((s) => utf8ByteLength(s) <= MAX_REMOTE_OUTPUT_BYTES, {
    message: `stderr exceeds ${MAX_REMOTE_OUTPUT_BYTES} bytes`,
  }),
  runtimeMs: z.number().finite().nonnegative(),
  compileMs: z.number().finite().nonnegative().optional(),
  peakBytes: z.number().int().nonnegative(),
  truncated: z.boolean(),
});
export type RemoteExecResponse = z.infer<typeof RemoteExecResponseSchema>;

export const RemoteResourceLimitsSchema = z.strictObject({
  pidsLimit: z.number().int().positive(),
  memoryBytes: z.number().int().positive(),
  cpuLimitSec: z.number().int().positive(),
  compileTimeoutMs: z.number().int().positive(),
  tmpfsBytes: z.number().int().positive(),
  maxStdoutBytes: z.number().int().positive(),
  maxStderrBytes: z.number().int().positive(),
  maxSourceBytes: z.number().int().positive(),
  maxTests: z.number().int().positive(),
  maxActivePerIdentity: z.number().int().positive(),
  maxGlobalQueue: z.number().int().positive(),
  maxRequestsPerMinute: z.number().int().positive(),
  networkMode: z.literal("none"),
});
export type RemoteResourceLimits = z.infer<typeof RemoteResourceLimitsSchema>;

export const RemoteHealthModeSchema = z.enum(["local_disabled", "remote_worker"]);
export type RemoteHealthMode = z.infer<typeof RemoteHealthModeSchema>;

export const RemoteHealthResponseSchema = z.strictObject({
  configured: z.boolean(),
  mode: RemoteHealthModeSchema,
  languages: z.array(RemoteLanguageSchema),
  toolchains: z.object({
    cpp: z.string().min(1).max(128),
    java: z.string().min(1).max(128),
    go: z.string().min(1).max(128),
  }),
  limits: RemoteResourceLimitsSchema,
  isolationTier: z.string().min(1).max(128),
  note: z.string().min(1).max(500),
});
export type RemoteHealthResponse = z.infer<typeof RemoteHealthResponseSchema>;

export const REMOTE_ERROR_CODES = [
  "INVALID_HOST",
  "INVALID_ORIGIN",
  "UNSUPPORTED_MEDIA_TYPE",
  "PAYLOAD_TOO_LARGE",
  "UNAUTHORIZED",
  "INVALID_REQUEST",
  "SAFETY_POLICY_VIOLATION",
  "RATE_LIMIT_EXCEEDED",
  "CONCURRENCY_LIMIT_EXCEEDED",
  "QUEUE_OVERLOADED",
  "REMOTE_COMPILER_UNCONFIGURED",
  "REMOTE_WORKER_ERROR",
  "REMOTE_WORKER_TIMEOUT",
  "REMOTE_WORKER_BAD_RESPONSE",
  "REMOTE_WORKER_SIGNATURE_INVALID",
] as const;

export const RemoteErrorCodeSchema = z.enum(REMOTE_ERROR_CODES);
export type RemoteErrorCode = z.infer<typeof RemoteErrorCodeSchema>;

export const RemoteErrorResponseSchema = z.strictObject({
  ok: z.literal(false),
  code: RemoteErrorCodeSchema,
  message: z.string().min(1).max(500),
  detail: z.string().max(500).optional(),
  line: z.number().int().positive().optional(),
  retryAfterSec: z.number().int().positive().optional(),
  issues: z.array(z.unknown()).max(32).optional(),
});
export type RemoteErrorResponse = z.infer<typeof RemoteErrorResponseSchema>;
