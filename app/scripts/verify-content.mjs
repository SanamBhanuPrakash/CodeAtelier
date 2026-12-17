import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { loadPyodide } from "pyodide";

const ROOT = process.cwd();
const GENERATED_SEED_PATH = path.join(ROOT, "src", "lib", "generated", "seed-problems.generated.ts");
const POLYGLOT_STEPPER_PATH = path.join(ROOT, "src", "lib", "polyglot-stepper.ts");
const PYODIDE_DIR = path.join(ROOT, "node_modules", "pyodide");
const VENDOR_WHEELS_DIR = path.join(ROOT, "vendor", "wheels");
const POLYGLOT_LANGS = ["javascript", "typescript", "cpp", "java", "go"];

async function bundleModule(entryPoint, outfile) {
  await build({
    entryPoints: [entryPoint],
    outfile,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    logLevel: "silent",
  });
  return await import(pathToFileURL(outfile).href);
}

async function bootPyodideRuntime() {
  const py = await loadPyodide({
    indexURL: PYODIDE_DIR + path.sep,
  });

  const manifestPath = path.join(VENDOR_WHEELS_DIR, "manifest.json");
  if (fs.existsSync(manifestPath)) {
    const siteDir = py._api?.sitePackages || "/lib/python3.14/site-packages";
    const wheelManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    for (const w of wheelManifest) {
      const whlPath = path.join(VENDOR_WHEELS_DIR, w.filename);
      if (fs.existsSync(whlPath)) {
        const buf = fs.readFileSync(whlPath);
        py.unpackArchive(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "zip", {
          extractDir: siteDir,
        });
      }
    }
  }

  py.FS.mkdirTree("/sandbox");
  py.FS.writeFile(
    "/sandbox/error_rules.py",
    fs.readFileSync(path.join(ROOT, "src", "python", "error_rules.py"), "utf8")
  );
  py.FS.writeFile(
    "/sandbox/tracer.py",
    fs.readFileSync(path.join(ROOT, "src", "python", "tracer.py"), "utf8")
  );

  await py.runPythonAsync(`
import ast, json, sys
if "/sandbox" not in sys.path:
    sys.path.insert(0, "/sandbox")
import tracer, error_rules
`);
  return py;
}

function deletePyGlobals(py, keys) {
  for (const key of keys) {
    try {
      py.globals.delete(key);
    } catch {
      // Ignore missing global key
    }
  }
}

async function checkPythonSyntax(py, code) {
  py.globals.set("_chk_code", code);
  try {
    const errMsg = await py.runPythonAsync(`
_chk_err = None
try:
    compile(ast.parse(_chk_code, "<verify>", "exec"), "<verify>", "exec")
except BaseException as exc:
    _chk_err = f"{type(exc).__name__}: {exc}"
_chk_err
`);
    return errMsg ? String(errMsg) : null;
  } finally {
    deletePyGlobals(py, ["_chk_code", "_chk_err"]);
  }
}

async function runPythonTests(py, code, entryFunction, tests, oracleMode) {
  const keys = ["_req_code", "_req_entry", "_req_tests_json", "_req_oracle"];
  py.globals.set("_req_code", code);
  py.globals.set("_req_entry", entryFunction);
  py.globals.set("_req_tests_json", JSON.stringify(tests));
  py.globals.set("_req_oracle", oracleMode);
  try {
    const rawJson = await py.runPythonAsync(
      "json.dumps(tracer.run_tests(_req_code, _req_entry, _req_tests_json, _req_oracle))"
    );
    return JSON.parse(String(rawJson));
  } finally {
    deletePyGlobals(py, keys);
  }
}

async function runPythonScriptTrace(py, code, inputs) {
  const keys = ["_req_code", "_req_inputs_json"];
  py.globals.set("_req_code", code);
  py.globals.set("_req_inputs_json", JSON.stringify(inputs));
  try {
    const rawJson = await py.runPythonAsync(
      "json.dumps(tracer.run_trace(_req_code, inputs=json.loads(_req_inputs_json), eof_closed=True))"
    );
    return JSON.parse(String(rawJson));
  } finally {
    deletePyGlobals(py, keys);
  }
}

function recordFailure(failures, problemId, target, testId, detail) {
  const msg = `(problemId=${problemId}, target=${target}, testId=${testId}) ${detail}`;
  failures.push(msg);
  console.error(`  FAIL ${msg}`);
}

async function main() {
  if (!fs.existsSync(GENERATED_SEED_PATH)) {
    throw new Error(
      `Missing ${GENERATED_SEED_PATH}. Run "npm run build:content" before "npm run verify:content".`
    );
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lc-verify-content-"));
  try {
    const [stepperMod, seedMod, py] = await Promise.all([
      bundleModule(POLYGLOT_STEPPER_PATH, path.join(tmpDir, "polyglot-stepper.mjs")),
      bundleModule(GENERATED_SEED_PATH, path.join(tmpDir, "seed-problems.mjs")),
      bootPyodideRuntime(),
    ]);

    const { lintPolyglotCode, runPolyglotTests, tracePolyglotCode } = stepperMod;
    const problems = seedMod.GENERATED_SEED_PROBLEMS;
    if (!Array.isArray(problems) || problems.length < 44) {
      throw new Error(`Expected >= 44 generated problems, found ${problems?.length ?? 0}`);
    }

    const functionProblems = problems.filter((p) => p.mode === "function");
    const scriptProblems = problems.filter((p) => p.mode === "script");
    if (functionProblems.length < 43) {
      throw new Error(`Expected >= 43 function-mode problems, found ${functionProblems.length}`);
    }

    const failures = [];

    // Verify script-mode problem(s) (e.g. #04 input-replay-concept-demo)
    for (const problem of scriptProblems) {
      const pySyntaxErr = await checkPythonSyntax(py, problem.starterCode);
      if (pySyntaxErr) {
        recordFailure(failures, problem.id, "python/script", "compile", pySyntaxErr);
      } else {
        const trace = await runPythonScriptTrace(py, problem.starterCode, ["Alice", "3"]);
        if (trace.autopsy) {
          recordFailure(
            failures,
            problem.id,
            "python/script",
            "trace",
            `${trace.autopsy.exceptionType}: ${trace.autopsy.rawMessage}`
          );
        }
      }

      for (const lang of POLYGLOT_LANGS) {
        const code = problem.starterStubs?.[lang] ?? problem.languageSolutions?.[lang];
        if (!code) {
          recordFailure(failures, problem.id, `${lang}/script`, "missing", "Missing polyglot script code");
          continue;
        }
        const lints = lintPolyglotCode(code, lang);
        if (lints.length > 0) {
          recordFailure(failures, problem.id, `${lang}/script`, "lint", lints[0].message);
          continue;
        }
        const trace = tracePolyglotCode(code, lang, null, []);
        if (trace.autopsy) {
          recordFailure(
            failures,
            problem.id,
            `${lang}/script`,
            "trace",
            `${trace.autopsy.exceptionType}: ${trace.autopsy.rawMessage}`
          );
        }
      }
    }

    // Verify ALL function-mode problems
    for (const problem of functionProblems) {
      const allTests = [...problem.examples, ...problem.hiddenTests, ...problem.unseenDay3Tests];
      const entryFn = problem.entryFunction;

      if (!entryFn) {
        recordFailure(failures, problem.id, "metadata", "entryFunction", "Missing entryFunction");
        continue;
      }
      if (allTests.length === 0) {
        recordFailure(failures, problem.id, "metadata", "tests", "Problem has 0 test cases");
        continue;
      }

      // 1. Python starterStub MUST compile cleanly and FAIL at least 1 test
      const pyStub = problem.starterStub ?? problem.starterCode;
      const stubSyntaxErr = await checkPythonSyntax(py, pyStub);
      if (stubSyntaxErr) {
        recordFailure(failures, problem.id, "python/starterStub", "compile", stubSyntaxErr);
      } else {
        const stubResults = await runPythonTests(py, pyStub, entryFn, allTests, problem.oracleMode);
        if (!stubResults.some((r) => !r.passed)) {
          recordFailure(
            failures,
            problem.id,
            "python/starterStub",
            "all-tests",
            "starterStub passed 100% of tests instead of failing"
          );
        }
      }

      // 2. EVERY tier in solutions (brute, better, best) MUST pass 100% of tests in Pyodide
      const verifiedPyCodes = new Set();
      for (const sol of problem.solutions) {
        verifiedPyCodes.add(sol.cleanCode.trim());
        const solResults = await runPythonTests(py, sol.cleanCode, entryFn, allTests, problem.oracleMode);
        for (const r of solResults) {
          if (!r.passed) {
            recordFailure(
              failures,
              problem.id,
              `python/${sol.level}`,
              r.id,
              r.error || `expected=${JSON.stringify(r.expected)} actual=${JSON.stringify(r.actual)}`
            );
          }
        }
      }

      // Also verify languageSolutions.python if distinct from solution tiers
      const langPySol = problem.languageSolutions?.python;
      if (langPySol && !verifiedPyCodes.has(langPySol.trim())) {
        const pyLangResults = await runPythonTests(py, langPySol, entryFn, allTests, problem.oracleMode);
        for (const r of pyLangResults) {
          if (!r.passed) {
            recordFailure(
              failures,
              problem.id,
              "python/languageSolution",
              r.id,
              r.error || `expected=${JSON.stringify(r.expected)} actual=${JSON.stringify(r.actual)}`
            );
          }
        }
      }

      // 3. EVERY chaff in chaffs MUST fail at least one test (or raise cleanly)
      for (const chaff of problem.chaffs) {
        const chaffResults = await runPythonTests(
          py,
          chaff.buggyPython,
          entryFn,
          allTests,
          problem.oracleMode
        );
        if (!chaffResults.some((r) => !r.passed)) {
          recordFailure(
            failures,
            problem.id,
            `chaff/${chaff.id}`,
            "all-tests",
            `Buggy chaff "${chaff.name}" passed 100% of tests`
          );
        }
      }

      // 4. Polyglot starterStubs[lang] (fails without syntax/autopsy) & languageSolutions[lang] (100% pass)
      const firstArgs = allTests[0].input;
      for (const lang of POLYGLOT_LANGS) {
        const langStub = problem.starterStubs?.[lang];
        if (!langStub) {
          recordFailure(failures, problem.id, `${lang}/starterStub`, "missing", "Missing starterStub");
        } else {
          const lints = lintPolyglotCode(langStub, lang);
          if (lints.length > 0) {
            recordFailure(failures, problem.id, `${lang}/starterStub`, "lint", lints[0].message);
          } else {
            const trace = tracePolyglotCode(langStub, lang, entryFn, firstArgs);
            if (trace.autopsy) {
              recordFailure(
                failures,
                problem.id,
                `${lang}/starterStub`,
                allTests[0].id,
                `autopsy ${trace.autopsy.exceptionType}: ${trace.autopsy.rawMessage}`
              );
            }
            const stubResults = runPolyglotTests(langStub, lang, entryFn, allTests, problem.oracleMode);
            const runtimeErr = stubResults.find((r) => Boolean(r.error));
            if (runtimeErr) {
              recordFailure(failures, problem.id, `${lang}/starterStub`, runtimeErr.id, runtimeErr.error);
            } else if (!stubResults.some((r) => !r.passed)) {
              recordFailure(
                failures,
                problem.id,
                `${lang}/starterStub`,
                "all-tests",
                "starterStub passed 100% of tests instead of failing"
              );
            }
          }
        }

        const langSol = problem.languageSolutions?.[lang];
        if (!langSol) {
          recordFailure(failures, problem.id, `${lang}/solution`, "missing", "Missing languageSolution");
        } else {
          const lints = lintPolyglotCode(langSol, lang);
          if (lints.length > 0) {
            recordFailure(failures, problem.id, `${lang}/solution`, "lint", lints[0].message);
          } else {
            const solResults = runPolyglotTests(langSol, lang, entryFn, allTests, problem.oracleMode);
            for (const r of solResults) {
              if (!r.passed) {
                recordFailure(
                  failures,
                  problem.id,
                  `${lang}/solution`,
                  r.id,
                  r.error || `expected=${JSON.stringify(r.expected)} actual=${JSON.stringify(r.actual)}`
                );
              }
            }
          }
        }
      }
    }

    if (failures.length > 0) {
      console.error(`\nverify-content failed with ${failures.length} failure(s).`);
      process.exit(1);
    }

    console.log("Content verification passed 100%:", {
      functionProblems: functionProblems.length,
      scriptProblems: scriptProblems.length,
      languagesVerified: ["python", ...POLYGLOT_LANGS],
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
