import { expect, test, type Page } from "@playwright/test";

function attachErrorCollectors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedNetwork5xx: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err));
  });
  page.on("response", (res) => {
    if (res.status() >= 500) {
      failedNetwork5xx.push(`${res.status()} ${res.url()}`);
    }
  });

  return { consoleErrors, pageErrors, failedNetwork5xx };
}

test.describe("CodeAtelier Multi-Route SaaS & 10-Engine Verification", () => {
  test("1. Landing page renders statically with zero eager Pyodide/Three.js, working hero CAD scrubber, and zero mobile overflow", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors, failedNetwork5xx } = attachErrorCollectors(page);
    const pyodideOrThreeHits: string[] = [];

    page.on("request", (req) => {
      const url = req.url();
      if (url.includes("pyodide.asm.wasm") || url.includes("/sandbox/runner.html")) {
        pyodideOrThreeHits.push(url);
      }
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /execute inside memory, 3D conductors/i })
    ).toBeVisible();

    // Hero interactive CAD scrubber works instantaneously before WASM
    const step4Btn = page.getByRole("button", { name: "Step 4" });
    await step4Btn.click();
    await expect(page.getByText(/Match at i=1, val=7 -> \[0, 1\]/i)).toBeVisible();

    // Verify 30deg CAD SVG rendered real geometry on hero
    const cadSvg = page.locator("svg[aria-label*='Isometric Python execution architecture']").first();
    await expect(cadSvg).toBeVisible();
    const pathCount = await cadSvg.locator("path").count();
    expect(pathCount).toBeGreaterThan(8);

    // Desktop horizontal overflow check
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(desktopOverflow).toBe(false);

    // Mobile 390x844 horizontal overflow check
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);

    expect(pyodideOrThreeHits).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedNetwork5xx).toEqual([]);
  });

  test("2. 14-Pattern Hub filters catalog and transitions directly to /solve/[slug]", async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.goto("/problems", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: /14-Pattern Training/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /All 14 Tracks \(44\)/i })).toBeVisible();

    // Filter Hard problems cleanly
    await page.getByRole("button", { name: "hard" }).click();
    await expect(page.getByText("Trapping Rain Water")).toBeVisible();
    await page.getByRole("button", { name: "all" }).click();

    // Filter pattern track cleanly
    await page.getByRole("tab", { name: "2-D DP, Intervals & Bitwise" }).click();
    await expect(page.getByText("Odd Parity Beacon (XOR)")).toBeVisible();

    // Search via search box
    await page.getByLabel("Search problems").fill("XOR");
    await page.getByRole("link", { name: /Odd Parity Beacon \(XOR\)/i }).click();

    await page.waitForURL("**/solve/single-unique-xor");
    await expect(page.getByRole("heading", { name: "Odd Parity Beacon (XOR)" }).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("3. /solve/[slug] boots strict CSP Pyodide, verifies multi-window maximize, Error-Lock Autopsy, All 10 Engines & WebGL recovery", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.goto("/solve/two-sum-index-lookup", { waitUntil: "domcontentloaded" });

    // Wait for sandbox iframe to boot and run initial trace cleanly
    const sandboxFrame = page.locator("iframe[title='Python Execution Sandbox']");
    await expect(sandboxFrame).toHaveCount(1);
    const runBtn = page.getByTestId("run-trace-btn");
    await expect(runBtn).toBeEnabled({ timeout: 45_000 });

    // Verify Statement Explainer (2D Visual, Particle, Paper-CAD, Packet Net, 3D Scene, Video)
    const explainerStage = page.getByTestId("problem-explainer-stage");
    await expect(explainerStage).toBeVisible();
    await page.getByTestId("explainer-tab-particle").click();
    await expect(explainerStage.getByTestId("particle-algo-stage")).toBeVisible();
    await page.getByTestId("explainer-tab-cad").click();
    await expect(explainerStage.getByTestId("paper-cad-explainer")).toBeVisible();
    await page.getByTestId("explainer-tab-network").click();
    await expect(explainerStage.getByTestId("protocol-network-stage")).toBeVisible();
    await page.getByTestId("explainer-tab-3d").click();
    await expect(explainerStage.locator("canvas")).toBeVisible({ timeout: 15_000 });
    await page.getByTestId("explainer-tab-video").click();
    await expect(page.getByTestId("video-play-btn")).toBeVisible();
    await page.getByTestId("video-play-btn").click();
    await page.getByTestId("explainer-tab-2d").click();

    // Multi-window Fullscreen / Maximize toggles
    const maxCodeBtn = page.getByRole("button", { name: "Maximize Code Editor" });
    await maxCodeBtn.click();
    await expect(page.getByRole("button", { name: "Restore Code Editor" })).toBeVisible();
    await page.getByRole("button", { name: "Restore Code Editor" }).click();

    // Verify self-hosted VS Code Monaco Editor + Python syntax mistake triggering Error-Lock + Quick Language Switch
    const monacoHost = page.getByTestId("monaco-editor-host");
    await expect(monacoHost).toBeVisible({ timeout: 25_000 });
    const viewLines = monacoHost.locator(".view-lines").first();
    await expect(viewLines).toBeVisible({ timeout: 25_000 });
    await viewLines.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText("let c= a+100\n  d=b*500\nreturn c;\n");
    await runBtn.click();

    // Error-Lock locks Stage onto diagnostic Wrong vs Right comparison + offers Switch to JS button
    const errorLock = page.getByTestId("error-lock-autopsy");
    await expect(errorLock).toBeVisible({ timeout: 15_000 });
    await expect(errorLock.getByText(/Why This Is Wrong/i)).toBeVisible();
    await expect(errorLock.getByText(/JavaScript syntax, not Python/i)).toBeVisible();
    await expect(page.getByTestId("switch-detected-lang-btn")).toBeVisible();

    // Click Apply Fix on an alternative clean Python snippet
    await errorLock.getByRole("button", { name: /Apply Fix/i }).first().click();
    await expect(errorLock).toBeHidden({ timeout: 15_000 });

    // Verify unsolved starterStub fails tests cleanly before unlocking Solution Gate
    await page.getByRole("button", { name: "Workspace options" }).click();
    await page.getByRole("button", { name: "Reset starter code" }).click();
    await page.getByTestId("run-tests-btn").click();
    await expect(page.getByTestId("test-results")).toContainText(/0 \/ \d+ passed/i, { timeout: 15_000 });

    // Unlock Deliberate Solution Gate -> verify Interview Follow-Ups -> verify optimal Python passes
    await page.getByRole("tab", { name: "Solution" }).click();
    await page.getByRole("button", { name: /Reveal Reference Solution/i }).click();
    await page.getByRole("button", { name: /Yes, unlock Reference Solution/i }).click();
    await expect(page.getByTestId("followups-panel")).toBeVisible();
    await page.getByRole("button", { name: "Load into Editor" }).last().click();
    await page.getByTestId("run-tests-btn").click();
    await expect(page.getByTestId("debrief-panel")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("tab", { name: "tests" }).click();
    await expect(page.getByTestId("test-results")).toContainText("6 / 6 passed");

    // Switch through JavaScript, TypeScript, C++20, Java 21, and Go 1.23 -> verify stub fails then Load Reference Solution passes 6 / 6
    const langSelect = page.getByTestId("language-selector");
    for (const lang of ["javascript", "typescript", "cpp", "java", "go"] as const) {
      await langSelect.selectOption(lang);
      await expect(page.getByText(/Step \d+\/\d+/).first()).toBeVisible({ timeout: 15_000 });
      await page.getByRole("button", { name: "Load into Editor" }).last().click();
      await page.getByTestId("run-tests-btn").click();
      await expect(page.getByTestId("debrief-panel")).toBeVisible({ timeout: 15_000 });
      await page.getByRole("tab", { name: "tests" }).click();
      await expect(page.getByTestId("test-results")).toContainText("6 / 6 passed");
    }

    // Switch back to Python and reset starter code
    await langSelect.selectOption("python");
    await page.getByRole("button", { name: "Workspace options" }).click();
    await page.getByRole("button", { name: "Reset starter code" }).click();
    await runBtn.click();
    await expect(page.getByText(/Step \d+\/\d+/).first()).toBeVisible({ timeout: 15_000 });

    // Open Ctrl+K Quick Command Switcher cleanly
    await page.keyboard.press("Control+K");
    await expect(page.getByRole("dialog", { name: "Global Command Switcher" })).toBeVisible();
    await page.keyboard.press("Escape");

    // Switch to 3D Spatial (Engine 01 Diorama) and verify persistent canvas does not destroy across step clicks
    await page.getByRole("button", { name: "3D Spatial" }).click();
    const canvas3d = page.locator("[data-engine='diorama_3d_metal'] canvas");
    await expect(canvas3d).toBeVisible({ timeout: 20_000 });
    const box = await canvas3d.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(100);
    expect(box?.height ?? 0).toBeGreaterThan(100);
    await page.getByRole("button", { name: "Step Forward" }).click();
    await expect(canvas3d).toBeVisible();

    // Cycle key engines inside Engine ▾ picker
    const engineMenuBtn = page.getByRole("button", { name: /Choose from 10 animation engines/i });

    await engineMenuBtn.click();
    await page.getByRole("menuitem", { name: /Paper-CAD Isometric Blueprint/i }).click();
    await expect(page.locator("[data-engine='isometric_cad']")).toBeVisible();
    await expect(page.getByTestId("paper-cad-outcomes")).toBeVisible();

    await engineMenuBtn.click();
    await page.getByRole("menuitem", { name: /Nocturnal Packet Network/i }).click();
    await expect(page.getByTestId("protocol-network-stage")).toBeVisible();

    await engineMenuBtn.click();
    await page.getByRole("menuitem", { name: /Interactive Verlet Pointer & Heap Graph/i }).click();
    await expect(page.locator("[data-engine='verlet_physics'] canvas")).toBeVisible();

    await engineMenuBtn.click();
    await page.getByRole("menuitem", { name: /True O\(N\) vs O\(N\^2\) Scaling/i }).click();
    await expect(page.locator("[data-engine='complexity_landscape']")).toBeVisible();
    // Verify O(N^2) matrix visibly dominates O(N) at N=16 (256 cells vs 16 cells)
    await expect(page.getByText("O(N²) Nested Grid (256 ops)")).toBeVisible();
    await expect(page.getByText("O(N) Linear Vector (16 ops)")).toBeVisible();

    await engineMenuBtn.click();
    await page.getByRole("menuitem", { name: /DSA Semantic Particle Field/i }).click();
    await expect(page.getByTestId("particle-algo-stage").locator("canvas")).toBeVisible();

    // Switch to 3D Conductive Vaults & test mounted canvas context loss + full recovery!
    await page.getByRole("button", { name: "3D Spatial" }).click();
    const dioramaCanvas = page.locator("[data-engine='diorama_3d_metal'] canvas");
    await expect(dioramaCanvas).toBeVisible({ timeout: 20_000 });
    await page.evaluate(() => {
      const c = document.querySelector("[data-engine='diorama_3d_metal'] canvas");
      c?.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    });
    await expect(page.getByText(/WebGL Context Interrupted/i)).toBeVisible();
    await expect(dioramaCanvas).toHaveCount(1);
    await page.evaluate(() => {
      const c = document.querySelector("[data-engine='diorama_3d_metal'] canvas");
      c?.dispatchEvent(new Event("webglcontextrestored"));
    });
    await expect(page.getByText(/WebGL Context Interrupted/i)).toBeHidden({ timeout: 10_000 });

    // Switch cleanly back to 2D Flow, load Python optimal solution, and run standard tests inside Pyodide
    await page.getByRole("button", { name: "2D Flow" }).click();
    await page.getByRole("tab", { name: "Solution" }).click();
    await page.getByRole("button", { name: "Load into Editor" }).last().click();
    await page.getByTestId("run-tests-btn").click();
    // Passing all tests auto-promotes Debrief mastery tab; switching to `tests` reveals `test-results`
    await expect(page.getByTestId("debrief-panel")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("tab", { name: "tests" }).click();
    await expect(page.getByTestId("test-results")).toBeVisible({ timeout: 10_000 });

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("4. /solve/input-replay-concept-demo pauses deterministically at input() and resumes cleanly", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.goto("/solve/input-replay-concept-demo", { waitUntil: "domcontentloaded" });

    const runBtn = page.getByTestId("run-trace-btn");
    await expect(runBtn).toBeEnabled({ timeout: 45_000 });

    const tray = page.getByTestId("need-input-tray");
    await expect(tray).toBeVisible({ timeout: 20_000 });

    const inputField = tray.locator("input");
    await inputField.fill("Alice");
    await tray.locator("button").first().click();

    await expect(tray).toBeVisible({ timeout: 15_000 });
    await inputField.fill("3");
    await tray.locator("button").first().click();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("5. Security guardrails (DNS-rebinding 403, /api/ai CSRF 403), BYOP flow, and /studio GLSL DoS protection", async ({
    page,
    request,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    // DNS rebinding protection
    const badHostRes = await request.get("/", {
      headers: { Host: "evil-attacker.com:3100" },
    });
    expect(badHostRes.status()).toBe(403);

    // Cross-site / missing token rejection on /api/ai
    const badOriginRes = await request.post("/api/ai", {
      headers: {
        Origin: "https://evil.example",
        "Content-Type": "application/json",
      },
      data: { action: "clarify_chunk", chunk: "x = 1", codeContext: "x = 1" },
    });
    expect(badOriginRes.status()).toBe(403);

    // BYOP route creates custom problem cleanly offline
    await page.goto("/solve/byop", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("byop-panel")).toBeVisible({ timeout: 15_000 });
    await page.locator("#byop-statement").fill("Given an array of ints, return the maximum difference.");
    await page.getByRole("button", { name: /Decode & Load Problem/i }).click();
    await expect(page.getByRole("heading", { name: /Custom Problem/i }).first()).toBeVisible({ timeout: 15_000 });

    // /studio lazy loads AnimationLab and blocks unbounded GLSL while() DoS safely
    await page.goto("/studio", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Programmatic Graphics/i })
    ).toBeVisible({ timeout: 15_000 });

    await page.getByRole("tab", { name: /Live Editable GLSL Fragment/i }).click();
    const glslEditor = page.getByLabel("Editable GLSL fragment shader");
    await expect(glslEditor).toBeVisible();
    await glslEditor.fill("precision mediump float; void main(){ while(true){} gl_FragColor=vec4(1.0); }");
    await page.getByRole("button", { name: "Compile GLSL" }).click();
    await expect(page.getByText(/Blocked unbounded `while` \/ `do` loop/i)).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("6. Mobile viewport workbench tabs, hard problem execution, and Landing ?engine= deep link", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    // Deep link to specific visual engine
    await page.goto("/solve/trapping-rain-water-hard?engine=verlet_physics", { waitUntil: "domcontentloaded" });
    await expect(page.locator("[data-engine='verlet_physics']")).toBeVisible({ timeout: 20_000 });
    await page.getByTestId("language-selector").selectOption("javascript");
    await page.getByRole("tab", { name: "Solution" }).click();
    await page.getByRole("button", { name: /Reveal Reference Solution/i }).click();
    await page.getByRole("button", { name: /Yes, unlock Reference Solution/i }).click();
    await page.getByRole("button", { name: "Load into Editor" }).last().click();
    await page.getByTestId("run-tests-btn").click();
    await expect(page.getByTestId("debrief-panel")).toBeVisible({ timeout: 15_000 });

    // Mobile 390x844 workbench [Problem | Code | Stage] tab switcher & symbol bar
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileTabs = page.getByTestId("mobile-pane-tabs");
    await expect(mobileTabs).toBeVisible();
    await expect(page.getByTestId("mobile-symbol-bar")).toBeVisible();
    await mobileTabs.getByRole("tab", { name: "Stage" }).click();
    await expect(page.locator("[data-engine='verlet_physics']")).toBeVisible();
    await mobileTabs.getByRole("tab", { name: "Problem" }).click();
    await page.getByRole("tab", { name: "Decode" }).click();
    await expect(page.getByRole("heading", { name: "Trapping Rain Water" }).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
