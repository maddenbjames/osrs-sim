// The launcher's Pause (client/ui/pause.js): the fight stands still while it
// is paused, a click meanwhile waits for the first tick after Resume, and the
// button says which it does. Narrow, it is an icon like the rest of the row.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const TICK_MS = 600; // WIKI: a game tick is 0.6 s
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  await page.route("**/engine/SimulationEngine.js*", async (route) => {
    const marker = "this.encounter = options.encounter;";
    const response = await route.fetch();
    const body = await response.text();
    assert.ok(body.includes(marker));
    await route.fulfill({ response, body: body.replace(marker, marker + "if (options.encounter.kind === 'zebak') window.engine = this;") });
  });

  await page.goto(origin + "/zebak/");
  await page.waitForFunction(() => window.engine, null, { timeout: 60000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  const tick = () => page.evaluate(() => engine.getState().currentTick);
  const runs = (from) => page.waitForFunction((since) => engine.getState().currentTick >= since + 2, from, { timeout: 60000 });
  await runs(await tick());

  const button = page.locator('[data-tutorial="pause-launcher"]');
  assert.equal(await button.textContent(), "Pause");
  assert.equal(await button.getAttribute("aria-pressed"), "false");
  // It is in the top left, in the launcher row with the others.
  const box = await button.boundingBox();
  assert.ok(box.x < 400 && box.y < 60, `the button is at ${box.x},${box.y}`);

  // Paused: one tick already under way may still land, then none for five more.
  await button.click();
  assert.equal(await button.textContent(), "Resume");
  assert.equal(await button.getAttribute("aria-pressed"), "true");
  await page.waitForTimeout(TICK_MS);
  const held = await tick();
  await page.waitForTimeout(5 * TICK_MS);
  assert.equal(await tick(), held, "the fight ticked while paused");

  // A click on the first item of the inventory (worn gear) waits: nothing is
  // worn until the first tick after Resume.
  const worn = () => page.evaluate(() => JSON.stringify(engine.getState().playerEquipment));
  const before = await worn();
  const item = page.locator('[data-tutorial="game-panel"] button[aria-label^="Item "]').first();
  await item.click();
  await page.waitForTimeout(3 * TICK_MS);
  assert.equal(await tick(), held, "a click ticked the paused fight");
  assert.equal(await worn(), before, "an item was worn while paused");

  await button.click();
  assert.equal(await button.textContent(), "Pause");
  await runs(held);
  assert.notEqual(await worn(), before, "the click made while paused was lost");

  // Narrow, the row shows icons: Pause is the two bars, Resume the triangle.
  await page.setViewportSize({ width: 420, height: 800 });
  await page.waitForFunction(() => document.querySelector('[data-tutorial="pause-launcher"] .launcher-icon'), null, { timeout: 10000 });
  assert.equal(await page.locator('[data-tutorial="pause-launcher"] .launcher-icon').getAttribute("data-glyph"), "pause");
  assert.equal(await button.getAttribute("aria-label"), "Pause");
  await button.click();
  assert.equal(await page.locator('[data-tutorial="pause-launcher"] .launcher-icon').getAttribute("data-glyph"), "resume");
  assert.equal(await button.getAttribute("aria-label"), "Resume");
  await page.waitForTimeout(TICK_MS);
  const heldNarrow = await tick();
  await page.waitForTimeout(3 * TICK_MS);
  assert.equal(await tick(), heldNarrow, "the fight ticked while paused");
  await button.click();
  await runs(heldNarrow);

  assert.deepEqual(errors, []);
  console.log("Pause: the fight stands still while paused, a click waits for Resume, and it runs again on Resume");
} finally {
  await browser.close();
}
