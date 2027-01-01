import test from "node:test";
import assert from "node:assert/strict";
import { webkit } from "playwright";

test("AXI Studio runs in WebKit on desktop and mobile without runtime errors or external requests", async () => {
  const browser = await webkit.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  const externalRequests = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    if (new URL(request.url()).origin !== "http://127.0.0.1:4173") externalRequests.push(request.url());
  });

  try {
    await page.goto("http://127.0.0.1:4173/studio.html", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#universe");
    await page.waitForFunction(() => {
      const canvas = document.querySelector("#universe");
      return canvas && canvas.width > 0 && canvas.height > 0 &&
        document.querySelector("#particleCount")?.textContent === "650";
    });

    assert.equal(await page.locator("#messages .message").count(), 1);
    await page.locator("#density").evaluate(el => {
      el.value = "780";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    assert.equal(await page.locator("#particleCount").innerText(), "780");
    await page.locator("#shape").selectOption("wave");
    assert.equal(await page.locator("#modeMetric").innerText(), "Волна");
    await page.locator("#pause").click();
    assert.match(await page.locator("#sceneState").innerText(), /PAUSED/);

    await page.locator("#chatInput").fill("Расскажи о сцене");
    await page.locator("#send").click();
    assert.match(await page.locator("#messages").innerText(), /трёхмерных координат/);

    await page.locator("#code").fill("const webkitCheck = true;");
    await page.locator("#resetCode").click();
    assert.match(await page.locator("#code").inputValue(), /particleCount/);

    const privacyText = await page.locator("body").innerText();
    assert.match(privacyText, /Нет регистрации/);
    assert.doesNotMatch(privacyText, /@|DID|SHA-256|дата рождения|место рождения/i);
    assert.deepEqual(externalRequests, [], "the demo must not call external services");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(100);
    const mobile = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      viewport: innerWidth,
      canvasWidth: document.querySelector("#universe").width
    }));
    assert.ok(mobile.width <= mobile.viewport + 1, "mobile layout must not overflow horizontally");
    assert.ok(mobile.canvasWidth > 0, "the scene canvas must remain initialized on mobile");
    assert.deepEqual(errors, [], "WebKit must not report uncaught page errors");
  } finally {
    await browser.close();
  }
});
