// A replay of Yama's whole fight with two players where one dies: each frame draws the other player as that
// frame had him (presentation.js, from the snapshot's otherPlayers and deathTick): alive before his death, his
// death sequence over its ticks from it, gone after; scrubbing back to before the death draws him alive again.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack ?? String(error)));
  await page.route("**/engine/SimulationEngine.js*", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const marker = "this.encounter = options.encounter;";
    assert.ok(body.includes(marker));
    await route.fulfill({ response, body: body.replace(marker, marker + "if (options.encounter.kind === 'yama_full') window.engine = this;") });
  });
  await page.goto(origin + "/yama-full/");
  await page.waitForFunction(() => window.engine, null, { timeout: 60000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  const addedAt = await page.evaluate(async () => {
    window.remotes = await import("/net/remotePlayers.js");
    engine.addPlayer({ id: "player:1", startPosition: [30, 37], equipment: { ...engine.worldState.actors.get("player").equipment } });
    return engine.currentTick;
  });
  // The application's own loop ticks (and records) the fight on his throne.
  const tick = () => page.evaluate(() => engine.currentTick);
  const waitForTick = (n) => page.waitForFunction((n) => engine.currentTick >= n, n, { timeout: 30000 });
  const presented = () => page.evaluate(() => window.remotes.presentedRemotePlayers().map((e) => ({ id: e.id, dying: e.deathSeqId === 836 })));
  await waitForTick((await tick()) + 4);
  assert.deepEqual(await presented(), [{ id: 2, dying: false }], "player:1 drawn alive");

  // He dies; the live scene draws his death, then he is gone.
  const deathTick = await page.evaluate(() => {
    engine.applyEnvironmentalDamage({ baseDamage: 500, attackType: "typeless", source: "Test", targetPlayerId: "player:1" }, engine.currentTick);
    return engine.currentTick;
  });
  await page.waitForFunction(() => window.remotes.presentedRemotePlayers().some((e) => e.id === 2 && e.deathSeqId === 836), null, { timeout: 10000 });
  await page.waitForFunction(() => !window.remotes.presentedRemotePlayers().some((e) => e.id === 2), null, { timeout: 10000 });
  await waitForTick(deathTick + 8);

  // The replay of it, scrubbed: a frame is drawn by its own state.
  await page.locator('[data-launcher="replay"]:visible').first().click();
  const seek = page.locator(".replay-seek");
  await seek.waitFor({ timeout: 20000 });
  const frameOfTick = async (n) => {
    const [min, max] = await seek.evaluate((input) => [Number(input.min), Number(input.max)]);
    // The playhead's value is a frame's index; frame k is tick k of the run here (no intro, no restart).
    return Math.max(min, Math.min(max, n));
  };
  const at = async (n) => {
    const value = await frameOfTick(n);
    await seek.evaluate((input, value) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      set.call(input, String(value));
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, value);
    await page.waitForTimeout(700); // the frame drawn
    return presented();
  };
  assert.deepEqual(await at(deathTick + 6), [], "after his death he is not drawn");
  assert.deepEqual(await at(deathTick - 2), [{ id: 2, dying: false }], "before it, scrubbed back: alive, not dying");
  assert.deepEqual(await at(deathTick + 1), [{ id: 2, dying: true }], "in it: his death sequence");
  assert.deepEqual(await at(addedAt + 2), [{ id: 2, dying: false }], "back near the start: alive");
  assert.deepEqual(await at(deathTick + 7), [], "and forward past it: gone");
  assert.deepEqual(errors, []);
  console.log("yama duo replay death ok");
} finally {
  await browser.close();
}
