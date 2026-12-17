import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const ROOT = process.cwd();
const CONTENT_DIR = path.join(ROOT, "content", "dsa");
const PUBLIC_CONTENT_DIR = path.join(ROOT, "public", "content");
const PUBLIC_PRACTICE_DIR = path.join(PUBLIC_CONTENT_DIR, "practice");
const GENERATED_DIR = path.join(ROOT, "src", "lib", "generated");

const ALL_LANGUAGES = ["python", "javascript", "typescript", "cpp", "java", "go"];

const CANONICAL_PATTERN_IDS = new Set([
  "foundations",
  "arrays-hashing",
  "two-pointers",
  "sliding-window",
  "stack",
  "binary-search",
  "linked-list",
  "trees",
  "tries",
  "heap",
  "backtracking",
  "graphs",
  "1d-dp",
  "2d-dp-intervals",
]);

const FEATURED_ON_LANDING_IDS = new Set([
  "two-sum-index-lookup",
  "longest-unique-window",
  "island-cluster-count",
]);

const MOJIBAKE_MARKERS = [
  { label: "U+FFFD replacement char", pattern: "\uFFFD" },
  { label: "mojibake em-dash (â€”)", pattern: "\u00e2\u20ac\u201d" },
  { label: "mojibake apostrophe (â€™)", pattern: "\u00e2\u20ac\u2122" },
  { label: "mojibake open-quote (â€œ)", pattern: "\u00e2\u20ac\u0153" },
  { label: "mojibake close-quote (â€\\x9d)", pattern: "\u00e2\u20ac\u009d" },
  { label: "mojibake en-dash (â€“)", pattern: "\u00e2\u20ac\u201c" },
  { label: "mojibake e-acute (Ã©)", pattern: "\u00c3\u00a9" },
];

const CLASSIC_LEETCODE_REFS = [
  {
    name: "LeetCode #1 (Two Sum)",
    text: "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. You may assume that each input would have exactly one solution, and you may not use the same element twice. You can return the answer in any order.",
  },
  {
    name: "LeetCode #242 (Valid Anagram)",
    text: "Given two strings s and t, return True if t is an anagram of s, and False otherwise. An anagram is a word or phrase formed by rearranging the letters of a different word or phrase, typically using all the original letters exactly once.",
  },
  {
    name: "LeetCode #242 (Valid Anagram concise)",
    text: "Given two strings s and t, return True if t is an anagram of s, and False otherwise. An anagram uses all the original letters exactly once.",
  },
  {
    name: "LeetCode #3 (Longest Substring Without Duplicate Characters)",
    text: "Given a string s, find the length of the longest substring without duplicate characters.",
  },
  {
    name: "LeetCode #3 (Longest Substring Without Repeating Characters)",
    text: "Given a string s, find the length of the longest substring without repeating characters.",
  },
];

const FIVE_GRAM_THRESHOLD = 0.2;

/** Load compiled Zod schemas from src/lib/schemas.ts via esbuild in an isolated temp dir. */
async function loadSchemas(tmpDir) {
  const outfile = path.join(tmpDir, "schemas.bundle.mjs");
  await build({
    entryPoints: [path.join(ROOT, "src", "lib", "schemas.ts")],
    outfile,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    logLevel: "silent",
  });
  return await import(pathToFileURL(outfile).href);
}

/** Deterministic recursive JSON serializer sorting plain-object keys and dropping undefined values. */
function canonicalStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(",")}]`;
  }
  const obj = value;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`).join(",")}}`;
}

/** Recursively strip any hypothetical assessmentTests property before emitting static artifacts. */
function stripAssessmentTests(value) {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripAssessmentTests(item));
  }
  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    if (key === "assessmentTests") {
      continue;
    }
    clean[key] = stripAssessmentTests(val);
  }
  return clean;
}

/** Scan raw text and parsed JSON strings recursively for mojibake sequences. */
function findMojibakeHits(rawText, parsedJson) {
  const hits = [];
  for (const marker of MOJIBAKE_MARKERS) {
    if (rawText.includes(marker.pattern)) {
      hits.push(`raw file contains ${marker.label}`);
    }
  }
  const walk = (node, jsonPath) => {
    if (typeof node === "string") {
      for (const marker of MOJIBAKE_MARKERS) {
        if (node.includes(marker.pattern)) {
          hits.push(`${jsonPath} contains ${marker.label}`);
        }
      }
      return;
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i += 1) {
        walk(node[i], `${jsonPath}[${i}]`);
      }
      return;
    }
    if (node !== null && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        walk(v, `${jsonPath}.${k}`);
      }
    }
  };
  walk(parsedJson, "$");
  return [...new Set(hits)];
}

/** Extract normalized lowercase word 5-grams from a problem statement string. */
function extractWord5Grams(text) {
  const words = String(text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const grams = new Set();
  for (let i = 0; i <= words.length - 5; i += 1) {
    grams.add(`${words[i]} ${words[i + 1]} ${words[i + 2]} ${words[i + 3]} ${words[i + 4]}`);
  }
  return grams;
}

const PRECOMPUTED_REFS = CLASSIC_LEETCODE_REFS.map((ref) => ({
  name: ref.name,
  grams: extractWord5Grams(ref.text),
}));

/** Check candidate text against classic verbatim LeetCode statements via word 5-gram containment. */
function checkFiveGramOriginality(fileLabel, fieldName, text) {
  const candGrams = extractWord5Grams(text);
  if (candGrams.size === 0) return null;

  for (const ref of PRECOMPUTED_REFS) {
    let overlap = 0;
    for (const g of candGrams) {
      if (ref.grams.has(g)) {
        overlap += 1;
      }
    }
    if (overlap < 2) continue;
    const candContainment = overlap / candGrams.size;
    const refContainment = overlap / ref.grams.size;
    const maxContainment = Math.max(candContainment, refContainment);
    if (maxContainment >= FIVE_GRAM_THRESHOLD) {
      return `${fileLabel} (${fieldName}): word 5-gram containment ${(maxContainment * 100).toFixed(1)}% >= ${(FIVE_GRAM_THRESHOLD * 100).toFixed(0)}% against ${ref.name} (${overlap} overlapping 5-grams)`;
    }
  }
  return null;
}

/** Compute deterministic 12-char SHA-256 contentHash over immutable problem fields. */
function computeContentHash(problem) {
  const immutablePayload = {
    id: problem.id,
    title: problem.title,
    sourceRef: problem.sourceRef,
    patternId: problem.patternId,
    patternTag: problem.patternTag,
    difficulty: problem.difficulty,
    mode: problem.mode,
    entryFunction: problem.entryFunction,
    oracleMode: problem.oracleMode,
    rawStatement: problem.rawStatement,
    statement: problem.statement,
    asked: problem.asked,
    starterStub: problem.starterStub ?? problem.starterCode,
    starterStubs: problem.starterStubs,
    examples: problem.examples,
    hiddenTests: problem.hiddenTests,
    unseenDay3Tests: problem.unseenDay3Tests,
    chaffs: problem.chaffs,
    solutions: problem.solutions,
    followUps: problem.followUps,
    relatedProblemIds: problem.relatedProblemIds,
  };
  return crypto
    .createHash("sha256")
    .update(canonicalStringify(immutablePayload), "utf8")
    .digest("hex")
    .slice(0, 12);
}

/** Validate Wave 2 quality gates for a single validated problem once all IDs are known. */
function validateProblemQualityGates(record, validIds, errors) {
  const { file, raw, problem } = record;
  const tag = `${file} [${problem.id}]`;

  if (!problem.patternId || !CANONICAL_PATTERN_IDS.has(problem.patternId)) {
    errors.push(`${tag}: invalid or missing canonical patternId (${String(problem.patternId)})`);
  }
  if (!problem.oneLiner || problem.oneLiner.trim().length === 0) {
    errors.push(`${tag}: missing non-empty oneLiner`);
  }
  if (!problem.timeTarget || problem.timeTarget.trim().length === 0) {
    errors.push(`${tag}: missing non-empty timeTarget`);
  }
  if (!problem.spaceTarget || problem.spaceTarget.trim().length === 0) {
    errors.push(`${tag}: missing non-empty spaceTarget`);
  }

  const rawStmtHit = checkFiveGramOriginality(tag, "rawStatement", problem.rawStatement);
  if (rawStmtHit) errors.push(rawStmtHit);
  if (problem.statement?.original) {
    const origStmtHit = checkFiveGramOriginality(tag, "statement.original", problem.statement.original);
    if (origStmtHit) errors.push(origStmtHit);
  }

  for (const relId of problem.relatedProblemIds ?? []) {
    if (!validIds.has(relId)) {
      errors.push(`${tag}: relatedProblemIds contains unknown problem id "${relId}"`);
    }
  }

  if (problem.mode === "function") {
    if (!problem.entryFunction || problem.entryFunction.trim().length === 0) {
      errors.push(`${tag}: function-mode problem requires entryFunction`);
    }

    const followUps = problem.followUps ?? [];
    if (followUps.length < 2 || followUps.some((q) => q.trim().length === 0)) {
      errors.push(`${tag}: followUps.length must be >= 2 non-empty strings (got ${followUps.length})`);
    }

    const relatedIds = problem.relatedProblemIds ?? [];
    if (relatedIds.length < 2) {
      errors.push(`${tag}: relatedProblemIds.length must be >= 2 (got ${relatedIds.length})`);
    }

    const stub = problem.starterStub;
    if (typeof stub !== "string" || stub.trim().length === 0) {
      errors.push(`${tag}: starterStub must be a non-empty string`);
    } else {
      if (stub !== problem.starterCode || problem.starterCode !== problem.userCode) {
        errors.push(`${tag}: starterStub, starterCode, and userCode MUST be identical`);
      }
      if (!stub.includes("# TODO") && !/\bpass\b/.test(stub)) {
        errors.push(`${tag}: starterStub must contain "# TODO" or "pass"`);
      }
    }

    const solutions = problem.solutions ?? [];
    const tiers = new Set(solutions.map((s) => s.level));
    if (!tiers.has("brute")) {
      errors.push(`${tag}: solutions must include a "brute" tier`);
    }
    const bestSol = solutions.find((s) => s.level === "best");
    if (!bestSol) {
      errors.push(`${tag}: solutions must include a "best" tier`);
    } else if (typeof stub === "string" && (stub === bestSol.cleanCode || stub.trim() === bestSol.cleanCode.trim())) {
      errors.push(`${tag}: starterCode/starterStub must NOT equal best solution cleanCode`);
    }
    if (tiers.size !== solutions.length) {
      errors.push(`${tag}: solutions contains duplicate difficulty tiers`);
    }

    for (const sol of solutions) {
      const lineCount = sol.cleanCode.trimEnd().split(/\r?\n/).length;
      if (!Array.isArray(sol.subgoals) || sol.subgoals.length < 2) {
        errors.push(`${tag}: solution[${sol.level}] must have subgoals.length >= 2 (got ${sol.subgoals?.length ?? 0})`);
        continue;
      }
      for (let i = 0; i < sol.subgoals.length; i += 1) {
        const sg = sol.subgoals[i];
        if (sg.startLine < 1 || sg.startLine > sg.endLine || sg.endLine > lineCount) {
          errors.push(
            `${tag}: solution[${sol.level}].subgoals[${i}] line range [${sg.startLine}..${sg.endLine}] out of bounds [1..${lineCount}]`
          );
        }
        if (lineCount > 1 && sg.startLine === 1 && sg.endLine === lineCount) {
          errors.push(
            `${tag}: solution[${sol.level}].subgoals[${i}] cannot be a lazy [1..${lineCount}] full-file wrapper`
          );
        }
      }
    }

    const stubsMap = problem.starterStubs;
    const solsMap = problem.languageSolutions;
    if (!stubsMap || !solsMap) {
      errors.push(`${tag}: both starterStubs and languageSolutions are required on function problems`);
    } else {
      for (const lang of ALL_LANGUAGES) {
        const langStub = stubsMap[lang];
        const langSol = solsMap[lang];
        if (typeof langStub !== "string" || langStub.trim().length === 0) {
          errors.push(`${tag}: starterStubs.${lang} must be a non-empty string`);
        }
        if (typeof langSol !== "string" || langSol.trim().length === 0) {
          errors.push(`${tag}: languageSolutions.${lang} must be a non-empty string`);
        }
        if (
          typeof langStub === "string" &&
          typeof langSol === "string" &&
          (langStub === langSol || langStub.trim() === langSol.trim())
        ) {
          errors.push(`${tag}: starterStubs.${lang} must differ from languageSolutions.${lang}`);
        }
      }
    }
  } else {
    // Script mode: ensure polyglot maps exist cleanly for polyglot-generated.ts
    for (const lang of ALL_LANGUAGES) {
      const langStub = problem.starterStubs?.[lang] ?? (lang === "python" ? problem.starterCode : undefined);
      const langSol = problem.languageSolutions?.[lang] ?? langStub;
      if (typeof langStub !== "string" || langStub.trim().length === 0) {
        errors.push(`${tag}: script mode missing starterStubs.${lang}`);
      }
      if (typeof langSol !== "string" || langSol.trim().length === 0) {
        errors.push(`${tag}: script mode missing languageSolutions.${lang}`);
      }
    }
  }

  if ("assessmentTests" in raw) {
    // Note: stripped cleanly before emission; track count only for logging if desired.
  }
}

function buildLanguageRecord(problem, sourceMap) {
  const rec = {};
  for (const lang of ALL_LANGUAGES) {
    rec[lang] = sourceMap?.[lang] ?? problem.starterCode;
  }
  return rec;
}

/** Read existing catalog.json entries to preserve generatedAt on identical builds. */
function readExistingCatalog() {
  const catalogPath = path.join(PUBLIC_CONTENT_DIR, "catalog.json");
  if (!fs.existsSync(catalogPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(catalogPath, "utf8"));
  } catch {
    return null;
  }
}

/** Write file only if contents changed, avoiding unnecessary disk churn on deterministic builds. */
function writeTextIfChanged(targetPath, content) {
  if (fs.existsSync(targetPath)) {
    const existing = fs.readFileSync(targetPath, "utf8");
    if (existing === content) return false;
  }
  fs.writeFileSync(targetPath, content, "utf8");
  return true;
}

async function main() {
  if (!fs.existsSync(CONTENT_DIR)) {
    throw new Error(`Missing content directory: ${CONTENT_DIR}`);
  }

  const files = fs
    .readdirSync(CONTENT_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  if (files.length < 44) {
    throw new Error(`Expected >= 44 DSA content JSON files in content/dsa, found ${files.length}`);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lc-build-content-"));
  try {
    const { WorkbenchProblemSchema, CatalogManifestSchema } = await loadSchemas(tmpDir);
    const errors = [];
    const records = [];
    const seenIds = new Set();

    for (const file of files) {
      const fullPath = path.join(CONTENT_DIR, file);
      const rawText = fs.readFileSync(fullPath, "utf8");
      let rawParsed;
      try {
        rawParsed = JSON.parse(rawText);
      } catch (err) {
        errors.push(`${file}: invalid JSON (${err instanceof Error ? err.message : String(err)})`);
        continue;
      }

      const mojibakeHits = findMojibakeHits(rawText, rawParsed);
      for (const hit of mojibakeHits) {
        errors.push(`${file}: mojibake detected (${hit})`);
      }

      const strippedRaw = stripAssessmentTests(rawParsed);
      const zodRes = WorkbenchProblemSchema.safeParse(strippedRaw);
      if (!zodRes.success) {
        for (const issue of zodRes.error.issues) {
          errors.push(`${file}: Zod [${issue.path.join(".") || "<root>"}] ${issue.message}`);
        }
        continue;
      }

      const problem = zodRes.data;
      if (seenIds.has(problem.id)) {
        errors.push(`${file}: duplicate problem id "${problem.id}"`);
        continue;
      }
      seenIds.add(problem.id);

      records.push({ file, raw: rawParsed, problem });
    }

    if (errors.length === 0) {
      for (const record of records) {
        validateProblemQualityGates(record, seenIds, errors);
      }
    }

    if (errors.length > 0) {
      console.error(`build-content failed with ${errors.length} validation error(s):`);
      for (const err of errors) {
        console.error(`  - ${err}`);
      }
      process.exit(1);
    }

    // Compute deterministic hashes & build output structures before touching disk
    const practicePayloads = [];
    const catalogEntries = [];
    const catalogMetaEntries = [];
    const seedProblems = [];
    const polyglotStarters = {};
    const polyglotSolutions = {};

    for (const { raw, problem } of records) {
      const contentHash = computeContentHash(problem);
      const practiceFilename = `${problem.id}.${contentHash}.json`;
      const practicePath = `/content/practice/${practiceFilename}`;

      const finalizedProblem = stripAssessmentTests({
        ...problem,
        contentHash,
      });
      const validatedPractice = WorkbenchProblemSchema.parse(finalizedProblem);

      const serializedPractice = JSON.stringify(validatedPractice, null, 2) + "\n";
      if (serializedPractice.includes('"assessmentTests"')) {
        throw new Error(`Security invariant failure: assessmentTests leaked in ${practiceFilename}`);
      }

      practicePayloads.push({
        filename: practiceFilename,
        json: serializedPractice,
      });

      const featured =
        raw.featuredOnLanding === true ||
        (raw.featuredOnLanding !== false && FEATURED_ON_LANDING_IDS.has(problem.id));

      const catalogEntry = {
        id: problem.id,
        title: problem.title,
        patternId: problem.patternId,
        patternTag: problem.patternTag,
        difficulty: problem.difficulty,
        mode: problem.mode,
        ...(problem.entryFunction ? { entryFunction: problem.entryFunction } : {}),
        oneLiner: problem.oneLiner,
        timeTarget: problem.timeTarget,
        spaceTarget: problem.spaceTarget,
        chaffCount: problem.chaffs.length,
        hiddenTestCount: problem.hiddenTests.length,
        unseenDay3Count: problem.unseenDay3Tests.length,
        tierCount: Math.max(1, problem.solutions.length),
        contentHash,
        practicePath,
      };
      catalogEntries.push(catalogEntry);

      const metaEntry = {
        id: problem.id,
        title: problem.title,
        patternId: problem.patternId,
        patternTag: problem.patternTag,
        difficulty: problem.difficulty,
        mode: problem.mode,
        entryFunction: problem.entryFunction ?? "",
        oneLiner: problem.oneLiner,
        timeTarget: problem.timeTarget,
        spaceTarget: problem.spaceTarget,
        chaffCount: problem.chaffs.length,
        hiddenTestCount: problem.hiddenTests.length,
        unseenDay3Count: problem.unseenDay3Tests.length,
        tierCount: Math.max(1, problem.solutions.length),
        contentHash,
        practicePath,
        ...(featured ? { featuredOnLanding: true } : {}),
      };
      catalogMetaEntries.push(metaEntry);

      seedProblems.push(validatedPractice);
      polyglotStarters[problem.id] = buildLanguageRecord(problem, problem.starterStubs);
      polyglotSolutions[problem.id] = buildLanguageRecord(
        problem,
        problem.languageSolutions ?? problem.starterStubs
      );
    }

    const existingCatalog = readExistingCatalog();
    const sameEntries =
      existingCatalog &&
      JSON.stringify(existingCatalog.entries) === JSON.stringify(catalogEntries) &&
      existingCatalog.totalProblems === catalogEntries.length;

    const generatedAt = sameEntries
      ? existingCatalog.generatedAt
      : process.env.SOURCE_DATE_EPOCH
        ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString()
        : new Date().toISOString();

    const catalogManifest = CatalogManifestSchema.parse({
      generatedAt,
      totalProblems: catalogEntries.length,
      entries: catalogEntries,
    });

    // Emit static practice JSONs cleanly (deleting any stale hash filenames first)
    fs.mkdirSync(PUBLIC_PRACTICE_DIR, { recursive: true });
    const expectedPracticeFiles = new Set(practicePayloads.map((p) => p.filename));
    for (const existingFile of fs.readdirSync(PUBLIC_PRACTICE_DIR)) {
      if (!expectedPracticeFiles.has(existingFile)) {
        fs.unlinkSync(path.join(PUBLIC_PRACTICE_DIR, existingFile));
      }
    }
    for (const payload of practicePayloads) {
      writeTextIfChanged(path.join(PUBLIC_PRACTICE_DIR, payload.filename), payload.json);
    }

    // Emit public/content/catalog.json
    const catalogJson = JSON.stringify(catalogManifest, null, 2) + "\n";
    if (catalogJson.includes('"assessmentTests"')) {
      throw new Error("Security invariant failure: assessmentTests leaked in catalog.json");
    }
    writeTextIfChanged(path.join(PUBLIC_CONTENT_DIR, "catalog.json"), catalogJson);

    // Emit src/lib/generated/*.ts
    fs.mkdirSync(GENERATED_DIR, { recursive: true });

    const catalogMetaTs = [
      "// AUTO-GENERATED BY scripts/build-content.mjs — DO NOT EDIT MANUALLY.",
      'import type { CanonicalPatternId } from "../curated-catalog";',
      "",
      "export interface CatalogProblemMeta {",
      "  id: string;",
      "  title: string;",
      "  patternId: CanonicalPatternId;",
      "  patternTag: string;",
      '  difficulty: "easy" | "medium" | "hard";',
      '  mode: "function" | "script";',
      "  entryFunction: string;",
      "  oneLiner: string;",
      "  timeTarget: string;",
      "  spaceTarget: string;",
      "  chaffCount: number;",
      "  hiddenTestCount: number;",
      "  unseenDay3Count: number;",
      "  tierCount: number;",
      "  contentHash?: string;",
      "  practicePath?: string;",
      "  featuredOnLanding?: boolean;",
      "}",
      "",
      `export const GENERATED_CATALOG_META: CatalogProblemMeta[] = ${JSON.stringify(catalogMetaEntries, null, 2)};`,
      "",
    ].join("\n");

    const seedProblemsTs = [
      "// AUTO-GENERATED BY scripts/build-content.mjs — DO NOT EDIT MANUALLY.",
      'import type { WorkbenchProblem } from "../schemas";',
      "",
      `export const GENERATED_SEED_PROBLEMS: WorkbenchProblem[] = ${JSON.stringify(seedProblems, null, 2)};`,
      "",
    ].join("\n");

    const polyglotGeneratedTs = [
      "// AUTO-GENERATED BY scripts/build-content.mjs — DO NOT EDIT MANUALLY.",
      'import type { SupportedLanguage } from "../language-config";',
      "",
      "export type GeneratedPolyglotBundle = Record<SupportedLanguage, string>;",
      "",
      `export const GENERATED_POLYGLOT_STARTERS: Record<string, GeneratedPolyglotBundle> = ${JSON.stringify(polyglotStarters, null, 2)};`,
      "",
      `export const GENERATED_POLYGLOT_SOLUTIONS: Record<string, GeneratedPolyglotBundle> = ${JSON.stringify(polyglotSolutions, null, 2)};`,
      "",
    ].join("\n");

    for (const [label, body] of [
      ["catalog-meta.generated.ts", catalogMetaTs],
      ["seed-problems.generated.ts", seedProblemsTs],
      ["polyglot-generated.ts", polyglotGeneratedTs],
    ]) {
      if (body.includes('"assessmentTests"')) {
        throw new Error(`Security invariant failure: assessmentTests leaked in ${label}`);
      }
      writeTextIfChanged(path.join(GENERATED_DIR, label), body);
    }

    console.log("Content compiled cleanly:", {
      totalProblems: catalogEntries.length,
      functionProblems: seedProblems.filter((p) => p.mode === "function").length,
      scriptProblems: seedProblems.filter((p) => p.mode === "script").length,
      practiceFilesEmitted: practicePayloads.length,
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
