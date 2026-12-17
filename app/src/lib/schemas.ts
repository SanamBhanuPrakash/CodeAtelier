import { z } from "zod";

export const SafeKeySchema = z
  .string()
  .min(1)
  .max(128)
  .refine((k) => k !== "__proto__" && k !== "constructor" && k !== "prototype", {
    message: "Forbidden structural key",
  });

export const SafeSlugSchema = SafeKeySchema.refine(
  (k) => /^[a-z0-9-]+$/.test(k) && k.length >= 2 && k.length <= 64,
  { message: "Slug must be 2-64 chars of [a-z0-9-]" }
);

export const PyIdentifierSchema = SafeKeySchema.refine(
  (k) => /^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/.test(k),
  { message: "Must be a valid Python identifier" }
);

export type TaggedPyValue =
  | null
  | boolean
  | number
  | string
  | { __pyType: "nan" | "inf" | "neg_inf" | "neg_zero" }
  | { __pyType: "bigint"; value: string }
  | { __pyType: "bytes"; preview: string; totalLen: number }
  | { __pyType: "ref"; id: string }
  | { __pyType: "tuple" | "set" | "list"; items: TaggedPyValue[]; truncatedLen?: number | undefined }
  | { __pyType: "dict"; entries: [TaggedPyValue, TaggedPyValue][]; truncatedLen?: number | undefined };

export const TaggedPyValueSchema: z.ZodType<TaggedPyValue> = z.lazy(() =>
  z.union([
    z.null(),
    z.boolean(),
    z.number().finite(),
    z.string().max(4096),
    z.object({ __pyType: z.enum(["nan", "inf", "neg_inf", "neg_zero"]) }),
    z.object({ __pyType: z.literal("bigint"), value: z.string().max(512) }),
    z.object({
      __pyType: z.literal("bytes"),
      preview: z.string().max(512),
      totalLen: z.number().int().nonnegative(),
    }),
    z.object({ __pyType: z.literal("ref"), id: z.string().max(64) }),
    z.object({
      __pyType: z.enum(["tuple", "set", "list"]),
      items: z.array(TaggedPyValueSchema).max(120),
      truncatedLen: z.number().int().nonnegative().optional(),
    }),
    z.object({
      __pyType: z.literal("dict"),
      entries: z.array(z.tuple([TaggedPyValueSchema, TaggedPyValueSchema])).max(120),
      truncatedLen: z.number().int().nonnegative().optional(),
    }),
  ])
);

export const DualVoiceShortSchema = z.object({
  plain: z.string().min(1).max(1200),
  story: z.string().min(1).max(1200),
});

export const VoiceCopySchema = z.object({
  original: z.string().min(1),
  plain: z.string().min(1),
  story: z.string().min(1),
  breaks: z.string().min(25),
});

export const TestCaseSchema = z.object({
  id: SafeKeySchema,
  input: z.array(TaggedPyValueSchema).max(16),
  expected: TaggedPyValueSchema,
  label: z.string().max(120).optional(),
  explanationPlain: z.string().max(500).optional(),
});

export const HiddenRuleSchema = z.object({
  id: SafeKeySchema,
  clause: z.string().min(2).max(240),
  highlightExampleTokens: z.array(z.string().max(64)).max(10),
  plainExplain: z.string().min(2).max(400),
  storyExplain: z.string().min(2).max(400),
});

export const ChaffRobotSchema = z.object({
  id: SafeKeySchema,
  name: z.string().min(2).max(80),
  misconceptionSummary: z.string().min(5).max(300),
  buggyPython: z.string().min(5).max(2000),
  whyCaughtPlain: z.string().min(5).max(500),
  whyCaughtStory: z.string().min(5).max(500),
  violatedRuleId: SafeKeySchema.optional(),
});

export const SubgoalSchema = z
  .object({
    label: z.string().min(2).max(100),
    startLine: z.number().int().positive(),
    endLine: z.number().int().positive(),
    plainWhy: z.string().min(2).max(400),
    storyWhy: z.string().min(2).max(400),
  })
  .refine((s) => s.endLine >= s.startLine, "endLine >= startLine");

export const ReferenceSolutionSchema = z.object({
  level: z.enum(["brute", "better", "best"]),
  cleanCode: z.string().min(5).max(20_000),
  subgoals: z.array(SubgoalSchema).default([]),
  complexity: z.object({
    time: z.string().min(1).max(60),
    space: z.string().min(1).max(60),
    plain: z.string().min(5).max(400),
    story: z.string().min(5).max(400),
  }),
});

export const LanguageKeySchema = z.enum(["python", "javascript", "typescript", "cpp", "java", "go"]);
export type SchemaSupportedLanguage = z.infer<typeof LanguageKeySchema>;

export const WorkbenchProblemSchema = z.object({
  id: SafeSlugSchema,
  title: z.string().min(1).max(140),
  sourceRef: z.string().max(120).default("Custom BYOP"),
  patternId: z.string().max(64).optional(),
  patternTag: z.string().max(80).default("Custom / General"),
  difficulty: z.enum(["easy", "medium", "hard"]).default("easy"),
  mode: z.enum(["function", "script"]).default("function"),
  entryFunction: PyIdentifierSchema.optional(),
  oracleMode: z.enum(["exact", "unordered_multiset", "unordered_nested", "float_close"]).default("exact"),
  oneLiner: z.string().max(240).optional(),
  timeTarget: z.string().max(64).optional(),
  spaceTarget: z.string().max(64).optional(),
  contentHash: z.string().max(64).optional(),
  rawStatement: z.string().min(1).max(20_000),
  statement: VoiceCopySchema.optional(),
  asked: z
    .object({
      inputShape: z.string().max(400),
      outputShape: z.string().max(400),
      hiddenRules: z.array(HiddenRuleSchema).max(8),
      glossaryWords: z.array(z.string().max(64)).max(16),
    })
    .optional(),
  starterCode: z.string().max(50_000),
  starterStub: z.string().max(50_000).optional(),
  starterStubs: z.record(LanguageKeySchema, z.string().max(50_000)).optional(),
  languageSolutions: z.record(LanguageKeySchema, z.string().max(50_000)).optional(),
  userCode: z.string().max(50_000),
  examples: z.array(TestCaseSchema).max(12).default([]),
  hiddenTests: z.array(TestCaseSchema).max(20).default([]),
  unseenDay3Tests: z.array(TestCaseSchema).max(12).default([]),
  chaffs: z.array(ChaffRobotSchema).max(4).default([]),
  solutions: z.array(ReferenceSolutionSchema).max(3).default([]),
  followUps: z.array(z.string().max(320)).max(6).optional(),
  relatedProblemIds: z.array(SafeSlugSchema).max(6).optional(),
  solutionRevealed: z.boolean().default(false),
  solvedUnaided: z.boolean().default(false),
  explainBackTier: z.enum(["none", "missing", "partial", "clear"]).default("none"),
  explainBackText: z.string().max(4000).default(""),
  gotItConfirmed: z.boolean().default(false),
  lastSolvedAtIso: z.string().optional(),
  nextReviewAtIso: z.string().optional(),
  reviewStepDays: z.number().int().nonnegative().default(0),
});

export type WorkbenchProblem = z.infer<typeof WorkbenchProblemSchema>;

export const CatalogEntrySchema = z.object({
  id: SafeSlugSchema,
  title: z.string().min(1).max(140),
  patternId: z.string().min(1).max(64),
  patternTag: z.string().min(1).max(80),
  difficulty: z.enum(["easy", "medium", "hard"]),
  mode: z.enum(["function", "script"]),
  entryFunction: PyIdentifierSchema.optional(),
  oneLiner: z.string().min(1).max(240),
  timeTarget: z.string().min(1).max(64),
  spaceTarget: z.string().min(1).max(64),
  chaffCount: z.number().int().nonnegative(),
  hiddenTestCount: z.number().int().nonnegative(),
  unseenDay3Count: z.number().int().nonnegative().default(0),
  tierCount: z.number().int().positive().default(1),
  contentHash: z.string().min(8).max(64),
  practicePath: z.string().min(1).max(200),
});

export type CatalogEntry = z.infer<typeof CatalogEntrySchema>;

export const CatalogManifestSchema = z.object({
  generatedAt: z.string(),
  totalProblems: z.number().int().nonnegative(),
  entries: z.array(CatalogEntrySchema),
});

export const TraceExprSchema = z.object({
  span: z.tuple([z.number().int(), z.number().int(), z.number().int(), z.number().int()]),
  source: z.string().max(240),
  value: TaggedPyValueSchema,
});

export const FrameDeltaSchema = z.object({
  op: z.enum(["push", "pop", "update"]),
  frameId: SafeKeySchema,
  name: z.string().max(128),
  line: z.number().int().nonnegative(),
  localsSet: z.array(z.tuple([z.string().max(128), TaggedPyValueSchema])).max(64).optional(),
  localsDel: z.array(z.string().max(128)).max(64).optional(),
});

export const PipelineMetaSchema = z.object({
  parseMs: z.number().nonnegative(),
  compileMs: z.number().nonnegative(),
  astNodeCount: z.number().int().nonnegative(),
  bytecodeLen: z.number().int().nonnegative(),
  coNames: z.array(z.string().max(128)).max(40).default([]),
  coConstsCount: z.number().int().nonnegative().default(0),
});

export type PipelineMeta = z.infer<typeof PipelineMetaSchema>;

export const MemStatsSchema = z.object({
  tracedBytes: z.number().int().nonnegative(),
  peakBytes: z.number().int().nonnegative(),
  liveHeapCount: z.number().int().nonnegative(),
  scalarIds: z.array(z.tuple([z.string().max(128), z.string().max(32)])).max(32).default([]),
  refCounts: z.array(z.tuple([SafeKeySchema, z.number().int().nonnegative()])).max(64).default([]),
});

export type MemStats = z.infer<typeof MemStatsSchema>;

export const ComplexityPointSchema = z.object({
  n: z.number().int().positive(),
  ops: z.number().int().nonnegative(),
  peakBytes: z.number().int().nonnegative(),
});

export const ComplexityProbeResultSchema = z.object({
  points: z.array(ComplexityPointSchema),
  detectedTimeClass: z.enum(["O(1)", "O(log n)", "O(n)", "O(n log n)", "O(n^2)"]),
  detectedSpaceClass: z.enum(["O(1)", "O(n)", "O(n^2)"]),
  note: z.string().max(400),
  truncated: z.boolean().default(false),
});

export type ComplexityProbeResult = z.infer<typeof ComplexityProbeResultSchema>;

export const HeapDeltaSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("set"), objId: SafeKeySchema, value: TaggedPyValueSchema }),
  z.object({ op: z.literal("del"), objId: SafeKeySchema, reason: z.enum(["frame_pop", "rebound_gc"]).optional() }),
]);

export const TraceStepSchema = z.object({
  step: z.number().int().nonnegative(),
  cleanLine: z.number().int().nonnegative(),
  event: z.enum(["step_line", "call", "return", "exception"]),
  frameDelta: z.array(FrameDeltaSchema).max(64),
  heapDelta: z.array(HeapDeltaSchema).max(128).default([]),
  exprs: z.array(TraceExprSchema).max(64).optional(),
  stdoutDelta: z.string().max(16_384).default(""),
  memStats: MemStatsSchema.optional(),
});

export type TraceStep = z.infer<typeof TraceStepSchema>;

export const TraceKeyframeSchema = z.object({
  step: z.number().int().nonnegative(),
  stdoutSoFar: z.string().max(65_536),
  frames: z.array(
    z.object({
      frameId: SafeKeySchema,
      name: z.string().max(128),
      line: z.number().int().nonnegative(),
      locals: z.array(z.tuple([z.string().max(128), TaggedPyValueSchema])).max(64),
    })
  ),
  heap: z.array(z.tuple([SafeKeySchema, TaggedPyValueSchema])).max(500),
});

export const AutopsyInfoSchema = z.object({
  exceptionType: z.string().max(120),
  rawMessage: z.string().max(2000),
  line: z.number().int().nonnegative(),
  colStart: z.number().int().nonnegative().optional(),
  colEnd: z.number().int().nonnegative().optional(),
  failingExpr: z.string().max(400).optional(),
  localsAtError: z.array(z.tuple([z.string().max(128), TaggedPyValueSchema])).max(32).default([]),
  ruleId: z.string().max(120),
  titlePlain: z.string().max(300),
  titleStory: z.string().max(300),
  whatPlain: z.string().max(1000),
  whatStory: z.string().max(1000),
  fixPlain: z.string().max(1000),
  fixStory: z.string().max(1000),
  breaks: z.string().max(500).optional(),
  badExample: z.string().max(400).optional(),
  goodExample: z.string().max(400).optional(),
  whyWrongPlain: z.string().max(1000).optional(),
  whyWrongStory: z.string().max(1000).optional(),
  alternatives: z
    .array(
      z.object({
        label: z.string().max(120),
        explanation: z.string().max(600),
        code: z.string().max(2500),
      })
    )
    .max(4)
    .optional(),
  allIssues: z
    .array(
      z.object({
        line: z.number().int().nonnegative(),
        issue: z.string().max(300),
        fix: z.string().max(300),
      })
    )
    .max(12)
    .optional(),
});

export type AutopsyInfo = z.infer<typeof AutopsyInfoSchema>;

export const CompiledEventsArtifactSchema = z.object({
  schemaVersion: z.literal(4),
  cleanCode: z.string().max(100_000),
  heapInit: z.array(z.tuple([SafeKeySchema, TaggedPyValueSchema])).max(500),
  keyframes: z.array(TraceKeyframeSchema).max(500),
  steps: z.array(TraceStepSchema).max(5000),
  stdout: z.string().max(65_536),
  truncatedReason: z
    .enum(["none", "step_cap", "time_cap", "memory_cap", "byte_cap", "stdout_cap"])
    .default("none"),
  autopsy: AutopsyInfoSchema.nullable().default(null),
  pipelineMeta: PipelineMetaSchema.optional(),
  needInput: z
    .object({
      prompt: z.string().max(1000),
      mode: z.enum(["line", "eof"]),
    })
    .nullable()
    .default(null),
});

export type CompiledEventsArtifact = z.infer<typeof CompiledEventsArtifactSchema>;

export const TestRunResultSchema = z.object({
  id: SafeKeySchema,
  passed: z.boolean(),
  input: z.array(TaggedPyValueSchema),
  expected: TaggedPyValueSchema,
  actual: TaggedPyValueSchema.optional(),
  error: z.string().max(1000).optional(),
  durationMs: z.number().nonnegative(),
});

export const ChaffProbeOutcomeSchema = z.object({
  chaffId: SafeKeySchema,
  name: z.string(),
  output: TaggedPyValueSchema.optional(),
  exceptionType: z.string().optional(),
  caught: z.boolean(),
  whyCaughtPlain: z.string(),
  whyCaughtStory: z.string(),
});

export const ProbeRunResultSchema = z.object({
  wheatOutput: TaggedPyValueSchema.optional(),
  wheatError: z.string().optional(),
  chaffOutcomes: z.array(ChaffProbeOutcomeSchema),
});

const SafeNotesMapSchema = z
  .unknown()
  .refine(
    (v): v is Record<string, string> =>
      typeof v === "object" &&
      v !== null &&
      !Array.isArray(v) &&
      !Object.getOwnPropertyNames(v).some(
        (k) => k === "__proto__" || k === "constructor" || k === "prototype"
      ),
    { message: "Forbidden structural key in backup notes" }
  )
  .pipe(z.record(SafeSlugSchema, z.string().max(20_000)));

export const ExportBackupSchema = z.object({
  version: z.literal(1),
  exportedAtIso: z.string(),
  problems: z.array(WorkbenchProblemSchema).max(500),
  notesByProblemId: SafeNotesMapSchema.default({}),
});

/** Strip optional leading/trailing markdown code fences around JSON payloads. */
export function stripJsonFence(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("```")) {
    return trimmed;
  }
  return trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

/** Redact emails, sk-/sk-ant- API keys, and Bearer tokens before AI prompt assembly or logging. */
export function scrubAiPii(text: string): string {
  return text
    .replace(/\bsk-(?:ant-[A-Za-z0-9_-]{6,}|[A-Za-z0-9_-]{10,})/g, "[REDACTED_API_KEY]")
    .replace(/\bBearer[ \t]+[A-Za-z0-9._~+/-]{6,}=*/gi, "Bearer [REDACTED]")
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}\b/g, "[REDACTED_EMAIL]");
}

export const AiClarifyResponseSchema = z.object({
  plain: z.string().min(1).max(1200),
  story: z.string().min(1).max(1200),
  breaks: z.string().max(800).default(""),
});

export type AiClarifyResponse = z.infer<typeof AiClarifyResponseSchema>;

export const AiExplainBackResponseSchema = z.object({
  tier: z.enum(["missing", "partial", "clear"]),
  feedbackPlain: z.string().min(1).max(1200),
  feedbackStory: z.string().min(1).max(1200),
  missingIdea: z.string().max(600).default(""),
});

export type AiExplainBackResponse = z.infer<typeof AiExplainBackResponseSchema>;

export const AiDecodeByopResponseSchema = z.object({
  plain: z.string().min(1).max(4000),
  story: z.string().min(1).max(4000),
  breaks: z.string().min(25).max(1500),
  inputShape: z.string().min(1).max(400),
  outputShape: z.string().min(1).max(400),
  hiddenRules: z.array(HiddenRuleSchema).max(8).default([]),
});

export type AiDecodeByopResponse = z.infer<typeof AiDecodeByopResponseSchema>;

export const AiActionRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("decode_byop"),
    rawStatement: z.string().min(5).max(15_000),
    sampleCode: z.string().max(15_000).optional(),
  }),
  z.object({
    action: z.literal("clarify_chunk"),
    chunk: z.string().min(1).max(300),
    codeContext: z.string().max(5000),
    voice: z.enum(["plain", "story"]).default("plain"),
  }),
  z.object({
    action: z.literal("explain_back_check"),
    problemTitle: z.string().min(1).max(200),
    rawStatement: z.string().min(1).max(8000),
    userCode: z.string().max(10_000),
    explainText: z.string().min(3).max(2000),
    voice: z.enum(["plain", "story"]).default("plain"),
  }),
]);
