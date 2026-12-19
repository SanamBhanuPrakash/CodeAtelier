import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  lintPolyglotCode,
  preprocessPolyglot,
  runPolyglotComplexityProbe,
  runPolyglotTests,
  tracePolyglotCode,
} from "../../src/lib/polyglot-stepper";
import {
  getSolutionCodeForLanguage,
  getStarterCodeForLanguage,
} from "../../src/lib/polyglot-adapters";
import { CURATED_SEED_PROBLEMS } from "../../src/lib/curated-seed";
import type { SupportedLanguage } from "../../src/lib/language-config";

const POLYGLOT_LANGS: SupportedLanguage[] = [
  "javascript",
  "typescript",
  "cpp",
  "java",
  "go",
];

describe("Wave 4 — Median of Two Sorted Arrays Asymmetric Swap Parity", () => {
  it("passes asymmetric swap edge cases across JS, TS, C++, Java, and Go", () => {
    const rawJson = JSON.parse(
      fs.readFileSync(
        path.join(process.cwd(), "content", "dsa", "27-median-two-sorted-hard.json"),
        "utf8"
      )
    ) as {
      entryFunction: string;
      hiddenTests: Array<{ id: string; input: unknown[]; expected: unknown }>;
      unseenDay3Tests: Array<{ id: string; input: unknown[]; expected: unknown }>;
    };

    const problem = CURATED_SEED_PROBLEMS.find((p) => p.id === "median-two-sorted-hard");
    expect(problem).toBeDefined();

    const asymmetricIds = new Set(["md-h3", "md-u2", "md-u3", "md-u4"]);
    const asymmetricTests = [...rawJson.hiddenTests, ...rawJson.unseenDay3Tests].filter((t) =>
      asymmetricIds.has(t.id)
    );
    expect(asymmetricTests.map((t) => t.id).sort()).toEqual([
      "md-h3",
      "md-u2",
      "md-u3",
      "md-u4",
    ]);

    for (const lang of POLYGLOT_LANGS) {
      const code = getSolutionCodeForLanguage(problem!, lang);
      const results = runPolyglotTests(
        code,
        lang,
        rawJson.entryFunction,
        asymmetricTests,
        "float_close"
      );
      const failures = results.filter((r) => !r.passed);
      expect(
        failures,
        `median-two-sorted-hard [${lang}] asymmetric failure: ${JSON.stringify(failures)}`
      ).toEqual([]);
    }

    // Confirm starter stubs remain unimplemented across all 5 non-Python languages
    for (const lang of POLYGLOT_LANGS) {
      const stub = getStarterCodeForLanguage(problem!, lang);
      const res = runPolyglotTests(
        stub,
        lang,
        rawJson.entryFunction,
        [asymmetricTests[0]!],
        "float_close"
      );
      expect(res[0]?.passed, `median stub [${lang}] must fail`).toBe(false);
    }
  });
});

describe("Wave 4 — Destructuring, Container Semantics, Division & Preprocessors", () => {
  it("handles recursive ArrayPattern/ObjectPattern destructuring, holes, defaults, rest, const, and __proto__ block", () => {
    const code = `
      function solve(input) {
        let a = 1, b = 2;
        [a, b] = [b, a];
        const [, second, ...tail] = [10, 20, 30, 40];
        const { x: [y, z = 5], ...rest } = input;
        return [a, b, second, tail.length, y, z, rest.keep];
      }
    `;
    const res = runPolyglotTests(
      code,
      "javascript",
      "solve",
      [{ id: "d1", input: [{ x: [7], keep: 9 }], expected: [2, 1, 20, 2, 7, 5, 9] }],
      "exact"
    );
    expect(res[0]?.passed, JSON.stringify(res[0])).toBe(true);

    const constReassign = `
      function bad() {
        const x = 1;
        [x] = [2];
        return x;
      }
    `;
    const constTrace = tracePolyglotCode(constReassign, "javascript", "bad", []);
    expect(constTrace.autopsy).not.toBeNull();

    const protoLiteral = `
      function bad() {
        const { "__proto__": p } = { a: 1 };
        return p;
      }
    `;
    const protoLitTrace = tracePolyglotCode(protoLiteral, "javascript", "bad", []);
    expect(protoLitTrace.autopsy?.exceptionType).toBe("SecurityError");

    const protoComputed = `
      function bad() {
        const key = "__proto__";
        const { [key]: p } = { a: 1 };
        return p;
      }
    `;
    const protoCompTrace = tracePolyglotCode(protoComputed, "javascript", "bad", []);
    expect(protoCompTrace.autopsy?.exceptionType).toBe("SecurityError");
  });

  it("distinguishes C++20 stack.pop() LIFO vs queue.pop() FIFO, deque ops, auto bindings, integer division, char math, and div-by-zero", () => {
    const cppCode = `
      class Solution {
      public:
        vector<int> demo() {
          std::stack<int> st;
          st.push(1);
          st.push(2);
          int stTop = st.top();
          st.pop();
          int stNext = st.top();

          std::queue<int> q;
          q.push(10);
          q.push(20);
          int qFront = q.front();
          q.pop();
          int qNext = q.front();

          std::deque<int> dq;
          dq.push_back(5);
          dq.push_front(3);
          int dqFront = dq.front();
          int dqBack = dq.back();
          dq.pop_front();
          int dqAfterPopFront = dq.front();

          int mid = (3 + 4) / 2;
          int neg = -3 / 2;
          int ch = 'c' - 'a';
          std::pair<int, int> pr = {7, 8};
          auto [pa, pb] = pr;
          return {stTop, stNext, qFront, qNext, dqFront, dqBack, dqAfterPopFront, mid, neg, ch, pa, pb};
        }
      };
    `;
    const res = runPolyglotTests(
      cppCode,
      "cpp",
      "demo",
      [
        {
          id: "cpp-1",
          input: [],
          expected: [2, 1, 10, 20, 3, 5, 5, 3, -1, 2, 7, 8],
        },
      ],
      "exact"
    );
    expect(res[0]?.passed, JSON.stringify(res[0])).toBe(true);

    const cppFloat = `
      double avg(int a, int b) {
        return (a + b) / 2.0;
      }
    `;
    const floatRes = runPolyglotTests(
      cppFloat,
      "cpp",
      "avg",
      [{ id: "cpp-f", input: [2, 3], expected: 2.5 }],
      "float_close"
    );
    expect(floatRes[0]?.passed, JSON.stringify(floatRes[0])).toBe(true);

    const cppCast = `
      double avgCast(int a, int b) {
        return (double)(a + b) / 2;
      }
    `;
    const castRes = runPolyglotTests(
      cppCast,
      "cpp",
      "avgCast",
      [{ id: "cpp-c", input: [2, 3], expected: 2.5 }],
      "float_close"
    );
    expect(castRes[0]?.passed, JSON.stringify(castRes[0])).toBe(true);

    const cppDivZero = `
      int boom(int a) {
        return a / 0;
      }
    `;
    const divZeroTrace = tracePolyglotCode(cppDivZero, "cpp", "boom", [5]);
    expect(divZeroTrace.autopsy).not.toBeNull();
    expect(divZeroTrace.autopsy?.rawMessage.toLowerCase()).toContain("division by zero");
  });

  it("distinguishes Java 21 Queue FIFO vs Stack LIFO, boolean/String array defaults, and Collections.sort", () => {
    const javaCode = `
      class Solution {
        public int[] demo() {
          Queue<Integer> q = new LinkedList<>();
          q.offer(10);
          q.offer(20);
          int qPeek = q.peek();
          int qPoll = q.poll();
          int qNext = q.peek();

          Stack<Integer> st = new Stack<>();
          st.push(1);
          st.push(2);
          int stPeek = st.peek();
          int stPop = st.pop();
          int stNext = st.peek();

          boolean[] flags = new boolean[3];
          int flagCount = (flags[0] == false && flags[2] == false) ? 1 : 0;
          String[] words = new String[2];
          int nullCount = (words[0] == null && words[1] == null) ? 1 : 0;

          List<Integer> nums = new ArrayList<>();
          nums.add(10);
          nums.add(2);
          nums.add(30);
          Collections.sort(nums);

          return new int[]{qPeek, qPoll, qNext, stPeek, stPop, stNext, flagCount, nullCount, nums.get(0), nums.get(1), nums.get(2)};
        }
      }
    `;
    const res = runPolyglotTests(
      javaCode,
      "java",
      "demo",
      [{ id: "java-1", input: [], expected: [10, 10, 20, 2, 2, 1, 1, 1, 2, 10, 30] }],
      "exact"
    );
    expect(res[0]?.passed, JSON.stringify(res[0])).toBe(true);

    const javaStrSort = `
      class Solution {
        public List<String> sortWords() {
          List<String> list = new ArrayList<>();
          list.add("pear");
          list.add("apple");
          list.add("banana");
          Collections.sort(list);
          return list;
        }
      }
    `;
    const strRes = runPolyglotTests(
      javaStrSort,
      "java",
      "sortWords",
      [{ id: "java-str", input: [], expected: ["apple", "banana", "pear"] }],
      "exact"
    );
    expect(strRes[0]?.passed, JSON.stringify(strRes[0])).toBe(true);
  });

  it("handles Go 1.23 multi-var :=, tuple swap, single-var range, 3-arg make, char math, and float64 casts", () => {
    const goCode = `
      func demo(nums []int) []float64 {
        a, b := 1, 2
        a, b = b, a
        idxSum := 0
        for i := range nums {
          idxSum += i
        }
        buf := make([]int, 3, 8)
        flags := make([]bool, 2, 4)
        flagOk := 0.0
        if !flags[0] && !flags[1] {
          flagOk = 1.0
        }
        ch := 'c' - 'a'
        half := float64(3+2) / 2.0
        return []float64{float64(a), float64(b), float64(idxSum), float64(len(buf)), flagOk, float64(ch), half}
      }
    `;
    const res = runPolyglotTests(
      goCode,
      "go",
      "demo",
      [{ id: "go-1", input: [[10, 20, 30]], expected: [2, 1, 3, 3, 1, 2, 2.5] }],
      "float_close"
    );
    expect(res[0]?.passed, JSON.stringify(res[0])).toBe(true);
  });

  it("strips TypeScript as const, satisfies, as <Type>, and readonly annotations cleanly", () => {
    const tsCode = `
      function demo(items: readonly number[]): number {
        const pair = [3, 4] as const;
        const cfg = { factor: 2 } satisfies { factor: number };
        const first = items[0] as number;
        return (pair[0] + pair[1]) * cfg.factor + first;
      }
    `;
    const preprocessed = preprocessPolyglot(tsCode, "typescript");
    expect(preprocessed).not.toContain("satisfies");
    expect(preprocessed).not.toContain("as const");

    const res = runPolyglotTests(
      tsCode,
      "typescript",
      "demo",
      [{ id: "ts-1", input: [[5]], expected: 19 }],
      "exact"
    );
    expect(res[0]?.passed, JSON.stringify(res[0])).toBe(true);
  });
});

describe("Wave 4 — Control Flow, Loud UnsupportedSyntaxError & Uncatchable Guards", () => {
  it("supports short-circuit ??=/||=/&&=, object spread, switch fallthrough, do-while, try/catch/finally, ?., and rest params", () => {
    const code = `
      function sumAll(...xs) {
        let total = 0;
        for (const x of xs) total += x;
        return total;
      }
      function demo(obj) {
        let calls = 0;
        const bump = () => { calls++; return 99; };
        let a = 1;
        a ||= bump();
        let b = null;
        b ??= 7;
        let c = false;
        c &&= bump();

        const merged = { ...obj, added: 5 };
        const deep = obj?.nested?.val ?? -1;

        let sw = 0;
        switch (2) {
          case 1:
            sw += 100;
            break;
          case 2:
            sw += 10;
          case 3:
            sw += 5;
            break;
          default:
            sw = -1;
        }

        let dw = 0;
        do {
          dw += 1;
        } while (dw < 3);

        let caught = 0;
        let fin = 0;
        try {
          throw new Error("boom");
        } catch (err) {
          caught = err.message === "boom" ? 1 : 0;
        } finally {
          fin = 1;
        }

        return [calls, a, b, c, merged.added, deep, sw, dw, caught, fin, sumAll(1, 2, 3, 4)];
      }
    `;
    const res = runPolyglotTests(
      code,
      "javascript",
      "demo",
      [
        {
          id: "cf-1",
          input: [{ base: 1 }],
          expected: [0, 1, 7, false, 5, -1, 15, 3, 1, 1, 10],
        },
      ],
      "exact"
    );
    expect(res[0]?.passed, JSON.stringify(res[0])).toBe(true);
  });

  it("raises loud UnsupportedSyntaxError mentioning Tier-2 Native Compiler instead of silently dropping", () => {
    const unsupported = `
      function bad() {
        label: for (let i = 0; i < 3; i++) {
          break label;
        }
        return 1;
      }
    `;
    const trace = tracePolyglotCode(unsupported, "javascript", "bad", []);
    expect(trace.autopsy).not.toBeNull();
    expect(trace.autopsy?.exceptionType).toBe("UnsupportedSyntaxError");
    const combined = `${trace.autopsy?.whatPlain ?? ""} ${trace.autopsy?.fixPlain ?? ""}`;
    expect(combined.toLowerCase()).toContain("tier-2");
  });

  it("ensures SecurityError, RecursionError, StepLimitExceeded, and UnsupportedSyntaxError bypass catch AND finally", () => {
    const payloads: Array<{ name: string; code: string; expectedType: string }> = [
      {
        name: "SecurityError",
        code: `function exploit() {
          let escaped = false;
          try { const o = {}; return o["__proto__"]; }
          catch (e) { escaped = true; }
          finally { escaped = true; }
          return escaped;
        }`,
        expectedType: "SecurityError",
      },
      {
        name: "RecursionError",
        code: `function rec(n) {
          try { return rec(n + 1); }
          catch (e) { return 42; }
          finally { console.log("SHOULD_NOT_RUN"); }
        }`,
        expectedType: "RecursionError",
      },
      {
        name: "StepLimitExceeded",
        code: `function spin() {
          try { while (true) {} }
          catch (e) { return 42; }
          finally { console.log("SHOULD_NOT_RUN"); }
        }`,
        expectedType: "step_cap",
      },
      {
        name: "UnsupportedSyntaxError",
        code: `function unsup() {
          try {
            let obj = { a: 1 };
            with (obj) { return a; }
          } catch (e) { return 42; }
          finally { console.log("SHOULD_NOT_RUN"); }
        }`,
        expectedType: "SyntaxError",
      },
    ];

    for (const p of payloads) {
      if (p.expectedType === "step_cap") {
        // Call explicitly via entryFunction
        const t2 = tracePolyglotCode(p.code, "javascript", "spin", []);
        expect(t2.truncatedReason, p.name).toBe("step_cap");
        expect(t2.stdout, p.name).not.toContain("SHOULD_NOT_RUN");
      } else if (p.name === "SecurityError") {
        const t2 = tracePolyglotCode(p.code, "javascript", "exploit", []);
        expect(t2.autopsy?.exceptionType, p.name).toBe("SecurityError");
      } else if (p.name === "RecursionError") {
        const t2 = tracePolyglotCode(p.code, "javascript", "rec", [0]);
        expect(t2.autopsy?.exceptionType, p.name).toBe("RecursionError");
        expect(t2.stdout, p.name).not.toContain("SHOULD_NOT_RUN");
      } else {
        const t2 = tracePolyglotCode(p.code, "javascript", "unsup", []);
        expect(t2.autopsy?.exceptionType, p.name).toBe("UnsupportedSyntaxError");
        expect(t2.stdout, p.name).not.toContain("SHOULD_NOT_RUN");
      }
    }

    // Explicit runtime UnsupportedSyntaxError inside try/catch/finally (e.g. LabeledStatement)
    const runtimeUnsup = `function unsupRuntime() {
      try {
        outer: { break outer; }
      } catch (e) { return 42; }
      finally { console.log("SHOULD_NOT_RUN_FIN"); }
      return 0;
    }`;
    const ruTrace = tracePolyglotCode(runtimeUnsup, "javascript", "unsupRuntime", []);
    expect(ruTrace.autopsy?.exceptionType).toBe("UnsupportedSyntaxError");
    expect(ruTrace.stdout).not.toContain("SHOULD_NOT_RUN_FIN");
  });
});

describe("Wave 4 — Security Hardening, Complexity Probe Saturation & Sandbox Caching", () => {
  it("blocks ReDoS nested quantifiers, OOM array/string allocations, and prototype-key escapes", () => {
    const redosLiteral = `function bad() { return /(a+)+$/.test("aaaaaaaaaaaaaaaaaaaa!"); }`;
    expect(tracePolyglotCode(redosLiteral, "javascript", "bad", []).autopsy?.exceptionType).toBe(
      "SecurityError"
    );

    const redosCtor = `function bad() { return new RegExp("(a+)+$"); }`;
    expect(tracePolyglotCode(redosCtor, "javascript", "bad", []).autopsy?.exceptionType).toBe(
      "SecurityError"
    );

    const redosMatch = `function bad() { return "aaa".match("(a+)+$"); }`;
    expect(tracePolyglotCode(redosMatch, "javascript", "bad", []).autopsy?.exceptionType).toBe(
      "SecurityError"
    );

    const oomNew = `function bad() { return new Array(100000000); }`;
    expect(tracePolyglotCode(oomNew, "javascript", "bad", []).autopsy).not.toBeNull();

    const oomFrom = `function bad() { return Array.from({ length: 100000000 }); }`;
    expect(tracePolyglotCode(oomFrom, "javascript", "bad", []).autopsy).not.toBeNull();

    const oomRepeat = `function bad() { return "a".repeat(100000000); }`;
    expect(tracePolyglotCode(oomRepeat, "javascript", "bad", []).autopsy).not.toBeNull();

    // Cyclic tagged dict passed as input must NOT crash stack
    const cyclic: Record<string, unknown> = { __pyType: "dict", entries: [] };
    (cyclic.entries as unknown[]).push(["self", cyclic]);
    const cyclicTrace = tracePolyglotCode(`function ok(x) { return 1; }`, "javascript", "ok", [
      cyclic,
    ]);
    expect(cyclicTrace.autopsy).toBeNull();

    // DsaMap private field isolation: cannot read internal backing store or pollute prototypes
    const mapEscape = `function bad() {
      const m = new Map();
      m.set("k", 1);
      return m["__proto__"];
    }`;
    expect(tracePolyglotCode(mapEscape, "javascript", "bad", []).autopsy?.exceptionType).toBe(
      "SecurityError"
    );

    const badDate = `function bad() { return new Date(); }`;
    expect(["ReferenceError", "SecurityError", "TypeError"]).toContain(
      tracePolyglotCode(badDate, "javascript", "bad", []).autopsy?.exceptionType
    );

    const badCtor = `function Foo() {} function bad() { return new Foo(); }`;
    expect(tracePolyglotCode(badCtor, "javascript", "bad", []).autopsy?.exceptionType).toBe(
      "TypeError"
    );

    // Beginner lint still works
    expect(lintPolyglotCode("let x = a + 1;\nreturn x;", "javascript").length).toBeGreaterThan(0);
  });

  it("reports truncated: true and never mislabels saturated O(N^2) work as O(1)", () => {
    const quadratic = `
      function quad(nums) {
        let s = 0;
        for (let i = 0; i < nums.length; i++) {
          for (let j = 0; j < nums.length; j++) {
            s += nums[i] + nums[j];
          }
        }
        return s;
      }
    `;
    const probe = runPolyglotComplexityProbe(quadratic, "javascript", "quad", [[1, 2, 3, 4]]);
    expect(probe.truncated).toBe(true);
    expect(probe.detectedTimeClass).not.toBe("O(1)");
    expect(probe.note.toLowerCase()).toContain("truncated");
  });

  it("uses deterministic content-hash cache busting (no Date.now), immutable bundle headers, and jitless Zod in js-runner", () => {
    const root = process.cwd();
    const clientSrc = fs.readFileSync(
      path.join(root, "src", "lib", "js-sandbox-client.ts"),
      "utf8"
    );
    expect(clientSrc).not.toContain("Date.now()");
    expect(clientSrc).toContain("/sandbox/js-runner.html?h=");

    const nextCfgSrc = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");
    expect(nextCfgSrc).toContain("public, max-age=31536000, immutable");
    expect(nextCfgSrc).toContain("/sandbox/:file([^/]+\\\\.bundle\\\\.js)");
    expect(nextCfgSrc).toContain("/pyodide/:path*");

    const bundleBytes = fs.readFileSync(
      path.join(root, "public", "sandbox", "js-runner.bundle.js")
    );
    const bundleText = bundleBytes.toString("utf8");
    expect(bundleText).toContain("jitless");

    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, "src", "lib", "sandbox-manifest.json"), "utf8")
    ) as { jsRunnerSri: string; jsRunnerCsp: string };
    const actualSri = `sha384-${crypto.createHash("sha384").update(bundleBytes).digest("base64")}`;
    expect(manifest.jsRunnerSri).toBe(actualSri);
    expect(manifest.jsRunnerCsp).not.toContain("unsafe-eval");
    expect(manifest.jsRunnerCsp).not.toContain("unsafe-inline");
  });
});
