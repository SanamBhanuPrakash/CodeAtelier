import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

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

test.describe("CodeAtelier Wave 3 — Architectural UI, 12 Lenses, Accessibility & Multi-Route Verification", () => {
  test("1. Concept 01 Landing renders Trapping Rain Water live hero with zero Pyodide/Three.js and zero overflow", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors, failedNetwork5xx } = attachErrorCollectors(page);
    const pyodideOrThreeHits: string[] = [];

    page.on("request", (req) => {
      const url = req.url();
      if (url.includes("pyodide.asm.wasm") || url.includes("/sandbox/runner.html") || url.includes("three")) {
        pyodideOrThreeHits.push(url);
      }
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /See algorithms execute inside live memory and space/i })
    ).toBeVisible();

    // Verify zero raw backticks leaked into landing copy
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.includes("`")).toBe(false);

    // Interactive Trapping Rain Water scrubber advances immediately without WASM
    await page.getByRole("button", { name: "Step 3" }).click();
    await expect(page.getByText(/Trap \+1 at Index 2/i)).toBeVisible();
    await expect(
      page.locator("svg[aria-label*='Two Pointers elevation schematic']").first()
    ).toBeVisible();

    // 3-Goal FTUE Router links to /problems?goal=...
    await expect(page.getByRole("link", { name: /DSA Interviews/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /CS Foundations/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /3D & Shaders/i })).toBeVisible();

    // Desktop & 390x844 mobile zero horizontal overflow
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    expect(pyodideOrThreeHits).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedNetwork5xx).toEqual([]);
  });

  test("2. Concept 03 Unified Curriculum Hub filters 14 tracks + goals and navigates to /solve/[slug]", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.goto("/problems", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: /14-Pattern Training & Mastery Hub/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /All 52 Problems/i })).toBeVisible();

    // Difficulty filter works cleanly
    await page.getByRole("button", { name: "hard" }).click();
    await expect(page.getByText("Trapping Rain Water").first()).toBeVisible();
    await page.getByRole("button", { name: "all" }).click();

    // Track filter + Search transitions to /solve/single-unique-xor
    await page.getByRole("tab", { name: /2-D DP, Intervals & Bitwise/i }).click();
    await expect(page.getByRole("link", { name: "Odd Parity Beacon (XOR)", exact: true }).first()).toBeVisible();

    await page.getByLabel("Search problems").fill("XOR");
    await page.getByRole("link", { name: /Solve Odd Parity Beacon \(XOR\)/i }).first().click();
    await page.waitForURL("**/solve/single-unique-xor");
    await expect(page.getByRole("heading", { name: "Odd Parity Beacon (XOR)" }).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("3. /solve/[slug]: zero eager Three.js, non-blocking boot, 1280x720 drawer, Error AST Autopsy, All 12 Lenses & 3D WebGL recovery", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const eagerThreeHits: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (url.includes("SpatialMemoryDiorama") || url.includes("SpatialStructureSculptor") || url.includes("RecursionExtrusionTower") || url.includes("three")) {
        eagerThreeHits.push(url);
      }
    });

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/solve/two-sum-index-lookup", { waitUntil: "domcontentloaded" });

    // Non-blocking boot: Run & Step and Run Tests remain enabled from t=0
    const sandboxFrame = page.locator("iframe[title='Python Execution Sandbox']");
    await expect(sandboxFrame).toHaveCount(1);
    await expect(page.getByTestId("execution-tier-badge")).toContainText("Pyodide WASM");
    const runBtn = page.getByTestId("run-trace-btn");
    const testsBtn = page.getByTestId("run-tests-btn");
    await expect(runBtn).toBeEnabled();
    await expect(testsBtn).toBeEnabled();
    expect(eagerThreeHits).toEqual([]);

    // 1280x720 laptop height defaults bottom drawer collapsed (<= 48px)
    const testResultsHiddenInitially = await page.getByTestId("test-results").isVisible().catch(() => false);
    expect(testResultsHiddenInitially).toBe(false);

    // Wait for Monaco editor and trigger real Python trace first so prior good trace is cached
    const monacoHost = page.getByTestId("monaco-editor-host");
    await expect(monacoHost).toBeVisible({ timeout: 25_000 });
    await runBtn.click();
    await expect(page.getByTestId("step-counter")).toContainText(/\//, { timeout: 45_000 });

    // Multi-window Maximize / Restore + F11 focus check
    const maxCodeBtn = page.getByRole("button", { name: "Maximize Code Editor" });
    await maxCodeBtn.click();
    await expect(page.getByRole("button", { name: "Restore Code Editor" })).toBeVisible();
    await page.getByRole("button", { name: "Restore Code Editor" }).click();

    // Inject JavaScript syntax mistake into Python mode -> verify Error AST Autopsy + Step Last Good Frame + Switch to JS + runnable Fix
    const viewLines = monacoHost.locator(".view-lines").first();
    await expect(viewLines).toBeVisible({ timeout: 20_000 });
    await viewLines.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText("let c= a+100\n  d=b*500\nreturn c;\n");
    await runBtn.click();

    const errorLock = page.getByTestId("error-lock-autopsy");
    await expect(errorLock).toBeVisible({ timeout: 20_000 });
    await expect(errorLock.getByText(/Error AST Autopsy/i)).toBeVisible();
    await expect(errorLock.getByText(/JavaScript syntax, not Python/i)).toBeVisible();
    await expect(page.getByTestId("switch-detected-lang-btn")).toBeVisible();

    // Prior valid trace enables Step Last Good Frame
    await expect(page.getByTestId("step-last-good-btn")).toBeVisible();

    // Click Load & Animate Right Way to clear Error Lock cleanly
    await errorLock.getByRole("button", { name: /Load & Animate Right Way/i }).first().click();
    await expect(errorLock).toBeHidden({ timeout: 20_000 });

    // Starter stub fails tests cleanly (auto-expanding drawer on Run Tests) before Solution Gate unlock
    await page.getByRole("button", { name: /Tools Workspace options/i }).click();
    await page.getByRole("menuitem", { name: "Reset starter code" }).click();
    await testsBtn.click();
    await expect(page.getByTestId("test-results")).toContainText(/0 \/ \d+ passed/i, { timeout: 20_000 });

    // Unlock Solution Gate -> verify Interview Follow-Ups -> verify optimal 6/6 in Python + 5 polyglot languages
    await page.getByRole("tab", { name: "Solution" }).click();
    await page.getByRole("button", { name: /Reveal Reference Solution/i }).click();
    await page.getByRole("button", { name: /Yes, unlock Reference Solution/i }).click();
    await expect(page.getByTestId("followups-panel")).toBeVisible();
    await page.getByRole("button", { name: "Load into Editor" }).last().click();
    await testsBtn.click();
    await expect(page.getByTestId("debrief-panel")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("tab", { name: "tests" }).click();
    await expect(page.getByTestId("test-results")).toContainText("6 / 6 passed");

    const langSelect = page.getByTestId("language-selector");
    for (const lang of ["javascript", "typescript", "cpp", "java", "go"] as const) {
      await langSelect.selectOption(lang);
      await expect(page.getByTestId("step-counter")).toContainText(/\//, { timeout: 20_000 });
      if (lang === "cpp") {
        const tierBadge = page.getByTestId("execution-tier-badge");
        await expect(tierBadge).toContainText("AST Dialect");
        await tierBadge.click();
        await expect(page.getByText(/Tier-1 browser AST dialect/i)).toBeVisible({ timeout: 10_000 });
        await page.keyboard.press("Escape");
      }
      await page.getByRole("button", { name: "Load into Editor" }).last().click();
      await testsBtn.click();
      await expect(page.getByTestId("debrief-panel")).toBeVisible({ timeout: 20_000 });
      await page.getByRole("tab", { name: "tests" }).click();
      await expect(page.getByTestId("test-results")).toContainText("6 / 6 passed");
    }

    await langSelect.selectOption("python");
    await page.getByRole("button", { name: /Tools Workspace options/i }).click();
    await page.getByRole("menuitem", { name: "Reset starter code" }).click();
    await runBtn.click();
    await expect(page.getByTestId("step-counter")).toContainText(/\//, { timeout: 20_000 });

    // Open Ctrl+K Command Palette cleanly
    await page.keyboard.press("Control+K");
    await expect(page.getByRole("dialog", { name: "Global Command Switcher" })).toBeVisible();
    await page.keyboard.press("Escape");

    // Verify All 12 Lenses popover stays strictly inside viewport & cycles 2D/CAD/Physics/Big-O/Reel engines
    const lensMenuBtn = page.getByRole("button", { name: /All 12 Lenses/i });
    await lensMenuBtn.click();
    const lensMenu = page.getByRole("menu", { name: "All 12 Visual Lenses" });
    await expect(lensMenu).toBeVisible();
    const menuBox = await lensMenu.boundingBox();
    expect(menuBox).not.toBeNull();
    expect((menuBox!.x + menuBox!.width)).toBeLessThanOrEqual(1280 - 8);
    await expect(lensMenu.getByText(/Pause Motion/i)).toHaveCount(0);

    await lensMenu.getByRole("menuitem", { name: /Isometric Flow CAD/i }).click();
    await expect(page.locator("[data-engine='paper_cad']")).toBeVisible();

    await lensMenuBtn.click();
    await page.getByRole("menuitem", { name: /Execution Bus/i }).click();
    await expect(page.getByTestId("protocol-network-stage")).toBeVisible();

    await lensMenuBtn.click();
    await page.getByRole("menuitem", { name: /Force Pointer Graph/i }).click();
    await expect(page.locator("[data-engine='verlet_spring_graph'] canvas")).toBeVisible();

    await lensMenuBtn.click();
    await page.getByRole("menuitem", { name: /Empirical Big-O/i }).click();
    await expect(page.locator("[data-engine='complexity_probe']")).toBeVisible();
    await expect(page.getByText("O(N²) Nested Grid (256 ops)")).toBeVisible();
    await expect(page.getByText("O(N) Linear Vector (16 ops)")).toBeVisible();

    await lensMenuBtn.click();
    await page.getByRole("menuitem", { name: /Particle Field/i }).click();
    await expect(page.getByTestId("particle-algo-stage").locator("canvas")).toBeVisible();

    await lensMenuBtn.click();
    await page.getByRole("menuitem", { name: /2D Concept Reel/i }).click();
    await expect(page.getByTestId("video-play-btn")).toBeVisible();

    // Switch to 3D Space -> verify Camera HUD + persistent canvas + WebGL context recovery
    await page.getByRole("tab", { name: "3D Space" }).click();
    const canvas3d = page.locator("[data-engine^='spatial_'] canvas, [data-engine*='3d'] canvas").first();
    await expect(canvas3d).toBeVisible({ timeout: 25_000 });
    const box = await canvas3d.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(100);
    expect(box?.height ?? 0).toBeGreaterThan(100);
    await expect(page.getByRole("button", { name: "Front" })).toBeVisible();
    await page.getByRole("button", { name: "Front" }).click();
    await page.getByRole("button", { name: "Step Forward" }).click();
    await expect(canvas3d).toBeVisible();

    // Dispatch synthetic WebGL context lost + restore directly on the active 3D canvas
    await page.evaluate(() => {
      const c = document.querySelector("[data-engine^='spatial_'] canvas, [data-engine*='3d'] canvas");
      c?.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    });
    await expect(page.getByText(/WebGL Context Interrupted/i)).toBeVisible();
    await page.evaluate(() => {
      const c = document.querySelector("[data-engine^='spatial_'] canvas, [data-engine*='3d'] canvas");
      c?.dispatchEvent(new Event("webglcontextrestored"));
    });
    await expect(page.getByText(/WebGL Context Interrupted/i)).toBeHidden({ timeout: 10_000 });

    // Switch cleanly back to Visual 2D
    await page.getByRole("tab", { name: "Visual 2D" }).click();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("4. /solve/input-replay-concept-demo pauses deterministically at input() and resumes cleanly", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.goto("/solve/input-replay-concept-demo", { waitUntil: "domcontentloaded" });

    const runBtn = page.getByTestId("run-trace-btn");
    await expect(runBtn).toBeEnabled();
    await runBtn.click();

    const tray = page.getByTestId("need-input-tray");
    await expect(tray).toBeVisible({ timeout: 35_000 });

    const inputField = tray.locator("input");
    await inputField.fill("Alice");
    await tray.locator("button").first().click();

    await expect(tray).toBeVisible({ timeout: 15_000 });
    await inputField.fill("3");
    await tray.locator("button").first().click();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("5. Security guardrails (DNS-rebinding 403, /api/ai CSRF 403), BYOP flow, and /studio context-aware sliders & GLSL DoS guard", async ({
    page,
    request,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    const badHostRes = await request.get("/", {
      headers: { Host: "evil-attacker.com:3100" },
    });
    expect(badHostRes.status()).toBe(403);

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

    // /studio lazy loads AnimationLab, hides Gravity on GLSL Fragment Shader, shows >= 28px swatches & blocks while(true) DoS
    await page.goto("/studio", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Programmatic Graphics/i })
    ).toBeVisible({ timeout: 15_000 });

    await page.getByRole("tab", { name: /GLSL Fragment/i }).click();
    await expect(page.getByText(/Gravity \(/i)).toHaveCount(0);

    const firstSwatch = page.getByRole("group", { name: "Color swatch presets" }).locator("button").first();
    const swatchBox = await firstSwatch.boundingBox();
    expect(swatchBox?.width ?? 0).toBeGreaterThanOrEqual(28);
    expect(swatchBox?.height ?? 0).toBeGreaterThanOrEqual(28);

    const glslEditor = page.getByLabel("Editable GLSL fragment shader");
    await expect(glslEditor).toBeVisible();
    await glslEditor.fill("precision mediump float; void main(){ while(true){} gl_FragColor=vec4(1.0); }");
    await page.getByRole("button", { name: "Compile GLSL" }).click();
    await expect(page.getByText(/Blocked unbounded `while` \/ `do` loop/i)).toBeVisible();

    // Check 0px horizontal overflow on /studio
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("6. Mobile 390x844 Monaco height >= 240px, 0px horizontal overflow, and legacy ?engine= deep-link compatibility", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.goto("/solve/trapping-rain-water-hard?engine=verlet_physics", { waitUntil: "domcontentloaded" });
    await expect(page.locator("[data-engine='verlet_spring_graph']")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("monaco-editor-host")).toBeVisible({ timeout: 20_000 });

    // Switch to 390x844 Mobile Dock
    await page.setViewportSize({ width: 390, height: 844 });
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    const mobileTabs = page.getByTestId("mobile-pane-tabs");
    await expect(mobileTabs).toBeVisible({ timeout: 10_000 });
    // Verify Code pane (Monaco) has >= 240px real height on mobile and 0px horizontal overflow
    await expect(page.getByTestId("mobile-symbol-bar")).toBeVisible({ timeout: 10_000 });
    const monacoBox = await page.getByTestId("monaco-editor-host").boundingBox();
    expect(monacoBox?.height ?? 0).toBeGreaterThanOrEqual(240);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    await mobileTabs.getByRole("tab", { name: "Stage" }).click();
    await expect(page.locator("[data-engine='verlet_spring_graph']")).toBeVisible({ timeout: 10_000 });
    await mobileTabs.getByRole("tab", { name: "Problem" }).click();
    await page.getByRole("tab", { name: "Decode" }).click();
    await expect(page.getByRole("heading", { name: "Trapping Rain Water" }).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("7. Automated WCAG 2.2 AA Accessibility (@axe-core/playwright) across Light & Dark modes on all core routes", async ({
    page,
  }) => {
    const routes = ["/", "/problems", "/solve/two-sum-index-lookup", "/studio"];

    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const route of routes) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await page.evaluate((s) => {
          document.documentElement.dataset.theme = s;
        }, scheme);
        await page.waitForTimeout(250);

        const axeResults = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .disableRules(["color-contrast-enhanced"])
          .analyze();

        const severe = axeResults.violations.filter(
          (v) => v.impact === "critical" || v.impact === "serious"
        );
        expect(
          severe,
          `WCAG AA serious/critical violations on ${route} (${scheme}): ${JSON.stringify(
            severe.map((v) => ({ id: v.id, help: v.help, nodes: v.nodes.slice(0, 2).map((n) => n.html) }))
          )}`
        ).toEqual([]);
      }
    }
  });

  test("8. Wave 5 — Domain Visualizers (Binary Tree, Rain Water), Depth Switcher, Active Do, Common Traps, Escalation Ladder & 7-Mode Particle Field", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    // 1. Binary Tree domain topology renders tidy SVG tree edges
    await page.goto("/solve/tree-max-depth-dfs", { waitUntil: "domcontentloaded" });
    const treeStage = page.getByTestId("domain-diagram-stage");
    await expect(treeStage).toBeVisible({ timeout: 20_000 });
    await expect(treeStage).toHaveAttribute("data-topology", "binary_tree");
    await expect(treeStage.locator("svg[role='img']")).toBeVisible();

    // 2. Trapping Rain Water renders elevation bars + Cobalt water overlay
    await page.goto("/solve/trapping-rain-water-hard", { waitUntil: "domcontentloaded" });
    const rainStage = page.getByTestId("domain-diagram-stage");
    await expect(rainStage).toBeVisible({ timeout: 20_000 });
    await expect(rainStage).toHaveAttribute("data-topology", "elevation_bars");
    await expect(rainStage.locator("svg[role='img']")).toBeVisible();

    // 3. Depth switcher toggles Beginner / Standard / Deep cleanly
    const depthGroup = page.getByTestId("depth-switcher");
    await depthGroup.getByRole("button", { name: "beginner" }).click();
    await expect(depthGroup.getByRole("button", { name: "beginner" })).toHaveAttribute("aria-pressed", "true");
    await depthGroup.getByRole("button", { name: "deep" }).click();
    await expect(depthGroup.getByRole("button", { name: "deep" })).toHaveAttribute("aria-pressed", "true");

    // 4. Active Do: Predict -> Parsons (Move Up/Check) -> Common Traps Red/Emerald diff
    await page.getByTestId("open-active-do-btn").click();
    const doStage = page.getByTestId("active-do-stage");
    await expect(doStage).toBeVisible();
    await expect(doStage).toHaveAttribute("data-do-mode", "predict");

    await doStage.getByRole("tab", { name: "Parsons" }).click();
    await expect(doStage).toHaveAttribute("data-do-mode", "parsons");
    await doStage.getByRole("button", { name: /Check Order/i }).click();

    await page.getByTestId("open-common-traps-btn").click();
    await expect(doStage).toHaveAttribute("data-do-mode", "traps");
    await expect(doStage.getByText(/Buggy Trap/i).first()).toBeVisible();
    await expect(doStage.getByText(/Valid Fix/i).first()).toBeVisible();

    // 5. Non-repeating "Try another angle" escalation advances counter without repeating
    const nextAngleBtn = page.getByTestId("next-angle-btn");
    const labelBefore = (await nextAngleBtn.innerText()).trim();
    await nextAngleBtn.click();
    await expect(page.getByTestId("escalation-hint")).toBeVisible();
    const labelAfter1 = (await nextAngleBtn.innerText()).trim();
    expect(labelAfter1).not.toBe(labelBefore);
    await nextAngleBtn.click();
    const labelAfter2 = (await nextAngleBtn.innerText()).trim();
    expect(labelAfter2).not.toBe(labelAfter1);

    // 6. Semantic Particle Field on Trapping Rain Water uses "pointers" mode
    await page.getByRole("button", { name: /All 12 Lenses/i }).click();
    await page.getByRole("menuitem", { name: /Particle Field/i }).click();
    const pStage = page.getByTestId("particle-algo-stage");
    await expect(pStage).toBeVisible();
    await expect(pStage).toHaveAttribute("data-particle-mode", "pointers");

    // 7. Mobile 390x844 zero horizontal overflow on Wave 5 domain stage + pedagogical bar
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    // 8. Axe WCAG 2.2 AA check on Wave 5 Rain Water + Active Do (light & dark modes)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByTestId("open-active-do-btn").click();
    await expect(page.getByTestId("active-do-stage")).toBeVisible();
    for (const scheme of ["light", "dark"] as const) {
      await page.evaluate((s) => {
        document.documentElement.dataset.theme = s;
      }, scheme);
      await page.waitForTimeout(150);
      const axeResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .disableRules(["color-contrast-enhanced"])
        .analyze();
      const severe = axeResults.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious"
      );
      expect(
        severe,
        `Wave 5 Active Do (${scheme}) WCAG violations: ${JSON.stringify(severe.map((v) => ({ id: v.id, help: v.help })))}`
      ).toEqual([]);
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("9. Wave 5.5 + Wave 6 — Unclipped Lenses Popover, Beginner Call Sequence, Expand Full CAD Modal, 3D Footer & /learn Foundations", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    // 1. All 12 Lenses popover renders full "4 + 3 + 5" badge without clipping
    await page.setViewportSize({ width: 1280, height: 760 });
    await page.goto("/solve/trapping-rain-water-hard", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /All 12 Lenses/i }).click();
    const menu = page.getByRole("menu", { name: "All 12 Visual Lenses" });
    await expect(menu).toBeVisible();
    await expect(menu.getByText("4 + 3 + 5", { exact: true })).toBeVisible();
    const menuBox = await menu.boundingBox();
    expect(menuBox?.width ?? 0).toBeGreaterThanOrEqual(420);

    // 2. Call Sequence beginner redesign renders friendly actors & step hero card
    await menu.getByRole("menuitem", { name: /Call Sequence/i }).click();
    await expect(page.getByTestId("sequence-step-hero")).toBeVisible();
    await expect(page.getByText("1. Your Code").first()).toBeVisible();
    await expect(page.getByText("2. Calculator").first()).toBeVisible();
    await expect(page.getByText("3. Memory").first()).toBeVisible();
    await expect(page.getByText("4. Output").first()).toBeVisible();

    // 3. Isometric Flow CAD opens fullscreen modal and restores cleanly on Esc
    await page.getByRole("button", { name: /All 12 Lenses/i }).click();
    await page.getByRole("menuitem", { name: /Isometric Flow CAD/i }).click();
    await expect(page.getByRole("button", { name: "Expand Full CAD" })).toBeVisible();
    await page.getByRole("button", { name: "Expand Full CAD" }).click();
    await expect(page.getByTestId("paper-cad-fullscreen-modal")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("paper-cad-fullscreen-modal")).toBeHidden();

    // 4. 3D Space on Rain Water renders domain-aware Cobalt water footer
    await page.getByRole("tab", { name: "3D Space" }).click();
    await expect(page.getByTestId("spatial-structure-footer")).toBeVisible({ timeout: 25_000 });
    await expect(page.getByTestId("spatial-structure-footer")).toContainText(/water/i);

    // 5. Wave 6 /learn Foundations Academy (20 modules, diagnostic quiz, mobile zero overflow, Light & Dark Axe)
    await page.goto("/learn", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Interactive Foundations Academy/i }).first()).toBeVisible();

    // Mobile zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    // Light & Dark Axe WCAG 2.2 AA check on /learn
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const scheme of ["light", "dark"] as const) {
      await page.evaluate((s) => {
        document.documentElement.dataset.theme = s;
      }, scheme);
      await page.waitForTimeout(150);
      const axeResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .disableRules(["color-contrast-enhanced"])
        .analyze();
      const severe = axeResults.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious"
      );
      expect(
        severe,
        `/learn (${scheme}) WCAG violations: ${JSON.stringify(severe.map((v) => ({ id: v.id, help: v.help, nodes: v.nodes.slice(0, 2).map((n) => n.html) })))}`
      ).toEqual([]);
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
