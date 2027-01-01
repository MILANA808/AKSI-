import test from "node:test";
import assert from "node:assert/strict";
let chromium = null;
try {
  ({ chromium } = await import("playwright"));
} catch (error) {
  if (error.code !== "ERR_MODULE_NOT_FOUND" || !String(error.message).includes("Cannot find package 'playwright'")) throw error;
}

test("3D lab boots in Chromium and keeps live controls/results usable at desktop and mobile sizes", { skip: chromium ? false : "Playwright is installed by the dedicated experiment-lab browser workflow" }, async () => {
  const browser = await chromium.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--enable-unsafe-swiftshader",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--disable-dev-shm-usage"
    ]
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  try {
    await page.goto("http://127.0.0.1:4173/experiment-lab.html", {
      waitUntil: "networkidle",
      timeout: 60000
    });
    await page.waitForSelector("#stage canvas", { timeout: 30000 });
    await page.waitForFunction(() => {
      const value = document.querySelector("#tableMin")?.textContent?.trim();
      return value && value !== "—";
    }, { timeout: 30000 });

    assert.equal(await page.locator("#sampleRows tr").count() > 0, true);
    assert.equal(await page.locator("#historyChart").count(), 1);

    await page.locator("#baselineToggle").click();
    assert.match(await page.locator("#baselineInfo").innerText(), /wave/);

    const desktopCanvas = await page.locator("#stage canvas").boundingBox();
    assert.ok(desktopCanvas && desktopCanvas.width > 0 && desktopCanvas.height > 0);

    const before = await page.locator("#tableMax").innerText();
    await page.locator("#amplitude").evaluate(element => {
      element.value = "4";
      element.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.waitForFunction(previous =>
      document.querySelector("#tableMax").textContent.trim() !== previous,
      before
    );
    const afterParameterChange = await page.locator("#tableMax").innerText();
    assert.notEqual(afterParameterChange, before, "changing amplitude must update calculated results");
    assert.equal(await page.locator("#comparisonRows tr").count(), 4);
    const comparisonDeltas = await page.locator("#comparisonRows tr td:last-child").allTextContents();
    assert.ok(comparisonDeltas.some(value => Number(value) !== 0), "comparison table must show the parameter-induced difference");

    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tableTime").textContent.trim() === "0.05 s");
    const pausedTime = await page.locator("#tableTime").innerText();
    const pausedFrame = await page.locator("#stage canvas").evaluate(canvas => canvas.toDataURL());
    await page.locator("#run").click();
    await page.waitForFunction(previous =>
      document.querySelector("#tableTime").textContent.trim() !== previous,
      pausedTime,
      { timeout: 5000 }
    );
    assert.match(await page.locator("#liveIndicator").innerText(), /RUNNING/);
    await page.waitForTimeout(300);
    const runningFrame = await page.locator("#stage canvas").evaluate(canvas => canvas.toDataURL());
    assert.notEqual(runningFrame, pausedFrame, "the rendered 3D scene must visibly animate while running");

    await page.locator("#model").selectOption("potential");
    assert.match(await page.locator("#equation").innerText(), /exp/);

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileLayout = await page.evaluate(() => {
      const results = document.querySelector("#resultsPanel").getBoundingClientRect();
      const controls = document.querySelector(".panel").getBoundingClientRect();
      return {
        resultsLeft: results.left,
        resultsRight: results.right,
        resultsBottom: results.bottom,
        controlsTop: controls.top,
        controlsBottom: controls.bottom,
        viewportWidth: window.innerWidth,
        mediaApplied: matchMedia("(max-width: 700px)").matches
      };
    });
    assert.equal(mobileLayout.mediaApplied, true);
    assert.ok(mobileLayout.resultsLeft >= 0);
    assert.ok(mobileLayout.resultsRight <= mobileLayout.viewportWidth);
    assert.ok(mobileLayout.resultsBottom < mobileLayout.controlsTop,
      "mobile result tables and control panel must not overlap");

    assert.deepEqual(pageErrors, [], "browser module must not raise uncaught page errors");
  } finally {
    await browser.close();
  }
});
