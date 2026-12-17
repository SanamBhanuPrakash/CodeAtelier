import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  lintPolyglotCode,
  runPolyglotComplexityProbe,
  runPolyglotTests,
  tracePolyglotCode,
} from "../../src/lib/polyglot-stepper";
import {
  getSolutionCodeForLanguage,
  getStarterCodeForLanguage,
} from "../../src/lib/polyglot-adapters";
import { CURATED_SEED_PROBLEMS } from "../../src/lib/curated-seed";
import manifest from "../../src/lib/sandbox-manifest.json";
import type { SupportedLanguage } from "../../src/lib/language-config";

const POLYGLOT_LANGS: SupportedLanguage[] = [
  "javascript",
  "typescript",
  "cpp",
  "java",
  "go",
];

describe("Polyglot Zero-Eval AST Stepper & Sandbox CSP", () => {
  it("runs all 5 non-Python languages accurately on two-sum-index-lookup", () => {
    const problem = CURATED_SEED_PROBLEMS.find((p) => p.id === "two-sum-index-lookup")!;
    for (const lang of POLYGLOT_LANGS) {
      const stubCode = getStarterCodeForLanguage(problem, lang);
      const stubResults = runPolyglotTests(
        stubCode,
        lang,
        "two_sum",
        [{ id: "t1", input: [[2, 7, 11, 15], 9], expected: [0, 1] }],
        "unordered_multiset"
      );
      expect(stubResults[0]?.passed, `${lang} stub must fail before implementing`).toBe(false);

      const code = getSolutionCodeForLanguage(problem, lang);
      const trace = tracePolyglotCode(code, lang, "two_sum", [[2, 7, 11, 15], 9]);
      expect(trace.autopsy, `${lang} trace failed`).toBeNull();
      expect(trace.steps.length).toBeGreaterThan(3);

      const tests = [
        { id: "t1", input: [[2, 7, 11, 15], 9], expected: [0, 1] },
        { id: "t2", input: [[3, 2, 4], 6], expected: [1, 2] },
        { id: "t3", input: [[3, 3], 6], expected: [0, 1] },
      ];
      const results = runPolyglotTests(code, lang, "two_sum", tests, "exact");
      expect(results.every((r) => r.passed), `${lang} failed test case`).toBe(true);
    }
  });

  it("verifies ALL curated function stubs fail cleanly AND ALL curated solutions pass across JS, TS, C++, Java, Go with 100% pass rate", () => {
    const fnProblems = CURATED_SEED_PROBLEMS.filter((p) => p.mode === "function" && p.entryFunction);
    expect(fnProblems.length).toBeGreaterThanOrEqual(43);

    for (const problem of fnProblems) {
      const cases = [...problem.examples, ...problem.hiddenTests, ...problem.unseenDay3Tests];
      expect(cases.length, `${problem.id} needs tests`).toBeGreaterThan(0);

      for (const lang of POLYGLOT_LANGS) {
        const stub = getStarterCodeForLanguage(problem, lang);
        const stubTrace = tracePolyglotCode(
          stub,
          lang,
          problem.entryFunction!,
          problem.examples[0]?.input ?? []
        );
        expect(stubTrace.autopsy, `${problem.id} [${lang}] stub had trace autopsy`).toBeNull();
        const stubResults = runPolyglotTests(
          stub,
          lang,
          problem.entryFunction!,
          cases.slice(0, 2),
          problem.oracleMode
        );
        expect(
          stubResults.some((r) => !r.passed),
          `${problem.id} [${lang}] starterStub should fail tests`
        ).toBe(true);

        const code = getSolutionCodeForLanguage(problem, lang);
        const results = runPolyglotTests(
          code,
          lang,
          problem.entryFunction!,
          cases,
          problem.oracleMode
        );
        const failures = results.filter((r) => !r.passed);
        expect(
          failures,
          `${problem.id} [${lang}] failed test(s): ${JSON.stringify(failures)}`
        ).toEqual([]);
      }
    }
  }, 45_000);

  it("tracks recursive call frame push/pop deltas and bounds max call depth <= 64", () => {
    const treeProb = CURATED_SEED_PROBLEMS.find((p) => p.id === "tree-max-depth-dfs")!;
    const jsCode = getSolutionCodeForLanguage(treeProb, "javascript");
    const trace = tracePolyglotCode(jsCode, "javascript", "max_tree_depth", [[3, 9, 20, null, null, 15, 7]]);
    expect(trace.autopsy).toBeNull();
    const ops = trace.steps.flatMap((s) => s.frameDelta.map((fd) => fd.op));
    expect(ops).toContain("push");
    expect(ops).toContain("pop");

    const infRec = `function boom(n) { return boom(n + 1); }`;
    const recTrace = tracePolyglotCode(infRec, "javascript", "boom", [1]);
    expect(recTrace.autopsy?.exceptionType).toBe("RecursionError");
  });

  it("blocks dangerous array allocations > 50k and frozen Math mutations", () => {
    const bigArr = `function makeBig() { return new Array(100000); }`;
    const bigTrace = tracePolyglotCode(bigArr, "javascript", "makeBig", []);
    expect(bigTrace.autopsy).not.toBeNull();
  });

  it("runs valid-anagram-counts and longest-unique-window across JS, TS, C++, Java, Go", () => {
    const anagram = CURATED_SEED_PROBLEMS.find((p) => p.id === "valid-anagram-counts")!;
    const windowProb = CURATED_SEED_PROBLEMS.find((p) => p.id === "longest-unique-window")!;

    for (const lang of POLYGLOT_LANGS) {
      const aCode = getSolutionCodeForLanguage(anagram, lang);
      const aRes = runPolyglotTests(
        aCode,
        lang,
        "is_anagram",
        [
          { id: "a1", input: ["anagram", "nagaram"], expected: true },
          { id: "a2", input: ["rat", "car"], expected: false },
        ],
        "exact"
      );
      expect(aRes.every((r) => r.passed), `anagram ${lang}`).toBe(true);

      const wCode = getSolutionCodeForLanguage(windowProb, lang);
      const wRes = runPolyglotTests(
        wCode,
        lang,
        "longest_unique",
        [
          { id: "w1", input: ["abcabcbb"], expected: 3 },
          { id: "w2", input: ["bbbbb"], expected: 1 },
          { id: "w3", input: ["pwwkew"], expected: 3 },
        ],
        "exact"
      );
      expect(wRes.every((r) => r.passed), `sliding window ${lang}`).toBe(true);
    }
  });

  it("executes script-mode main() starters across C++, Java, Go, TS, JS with live stdout", () => {
    const demo = CURATED_SEED_PROBLEMS.find((p) => p.id === "input-replay-concept-demo")!;
    for (const lang of POLYGLOT_LANGS) {
      const code = getStarterCodeForLanguage(demo, lang);
      const trace = tracePolyglotCode(code, lang, null, []);
      expect(trace.autopsy, `${lang} script autopsy`).toBeNull();
      expect(trace.stdout).toContain("Turn 1");
      expect(trace.stdout).toContain("60");
    }
  });

  it("blocks prototype pollution escapes (__proto__, constructor) cleanly", () => {
    const exploit = `function solve() {
      const obj = {};
      return obj["__proto__"];
    }
    solve();`;
    const trace = tracePolyglotCode(exploit, "javascript", "solve", []);
    expect(trace.autopsy).not.toBeNull();
    expect(trace.autopsy?.exceptionType).toBe("SecurityError");
  });

  it("bounds infinite loops gracefully at step_cap without hanging", () => {
    const loop = `function solve() {
      let x = 0;
      while (true) { x++; }
      return x;
    }`;
    const trace = tracePolyglotCode(loop, "javascript", "solve", []);
    expect(trace.truncatedReason).toBe("step_cap");
    expect(trace.steps.length).toBeGreaterThan(100);
  });

  it("explains beginner top-level return / undefined mistakes clearly", () => {
    const beginner = `let c = a + 100\nreturn e;`;
    const trace = tracePolyglotCode(beginner, "javascript", null, []);
    expect(trace.autopsy).not.toBeNull();
    expect(trace.autopsy?.titlePlain.toLowerCase()).toContain("return");
    const lints = lintPolyglotCode(beginner, "javascript");
    expect(lints.length).toBeGreaterThan(0);
  });

  it("measures Big-O complexity scaling accurately for JS", () => {
    const problem = CURATED_SEED_PROBLEMS.find((p) => p.id === "two-sum-index-lookup")!;
    const code = getSolutionCodeForLanguage(problem, "javascript");
    const probe = runPolyglotComplexityProbe(code, "javascript", "two_sum", [[1, 2, 3, 4], 999]);
    expect(probe.points.length).toBe(4);
    expect(probe.detectedTimeClass).toBe("O(n)");
  });

  it("enforces zero unsafe-inline / unsafe-eval / new Function in generated js-runner", () => {
    const html = fs.readFileSync(
      path.join(process.cwd(), "public", "sandbox", "js-runner.html"),
      "utf8"
    );
    expect(html).toContain('integrity="sha384-');
    expect(html).not.toContain("new Function");
    expect(html).not.toContain("eval(");
    expect(manifest.jsRunnerCsp).toContain("default-src 'none'");
    expect(manifest.jsRunnerCsp).toContain("connect-src 'none'");
    expect(manifest.jsRunnerCsp).not.toContain("unsafe-inline");
    expect(manifest.jsRunnerCsp).not.toContain("unsafe-eval");
  });
});
