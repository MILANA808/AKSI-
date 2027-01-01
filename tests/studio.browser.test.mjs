import test from "node:test";
import assert from "node:assert/strict";
let chromium = null;
try {
  ({ chromium } = await import("playwright"));
} catch (error) {
  if (error.code !== "ERR_MODULE_NOT_FOUND" || !String(error.message).includes("Cannot find package 'playwright'")) throw error;
}

test("public AXI studio demo works locally at desktop and mobile sizes without personal-data or server dependencies", { skip: chromium ? false : "Playwright is installed by the browser workflow" }, async () => {
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  const externalRequests = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => { if (new URL(request.url()).origin !== "http://127.0.0.1:4173") externalRequests.push(request.url()); });
  try {
    await page.goto("http://127.0.0.1:4173/studio.html", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#universe");
    await page.waitForTimeout(250);
    assert.equal(await page.locator("#universe").count(), 1);
    assert.equal(await page.locator("#messages .message").count(), 1);
    await page.locator("#density").evaluate(el => { el.value = "820"; el.dispatchEvent(new Event("input", { bubbles: true })); });
    assert.equal(await page.locator("#particleCount").innerText(), "820");
    await page.locator("#shape").selectOption("sphere");
    assert.equal(await page.locator("#modeMetric").innerText(), "Сфера");
    await page.locator("#pause").click();
    assert.match(await page.locator("#sceneState").innerText(), /PAUSED/);
    await page.locator("#chatInput").fill("Расскажи о сцене");
    await page.locator("#send").click();
    assert.match(await page.locator("#messages").innerText(), /трёхмерных координат/);
    await page.locator("#code").fill("const demo = true;");
    await page.locator("#resetCode").click();
    assert.match(await page.locator("#code").inputValue(), /particleCount/);
    const privacyText = await page.locator("body").innerText();
    assert.match(privacyText, /Нет регистрации/);
    assert.doesNotMatch(privacyText, /@|DID|SHA-256|дата рождения|место рождения/i);
    assert.deepEqual(externalRequests, [], "the demo must not call external services");
    await page.setViewportSize({ width: 390, height: 844 });
    const bounds = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
    assert.ok(bounds.width <= bounds.viewport + 1, "mobile layout must not overflow horizontally");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
