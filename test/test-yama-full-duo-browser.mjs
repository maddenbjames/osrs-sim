// Yama's whole fight with two players, on its route (/yama-full/): the second
// player, added to the running engine (there is no other way to have one yet),
// is drawn in Yama's scene as the lobby draws its players, with a rig of his
// own, and walks where he is sent.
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

  await page.evaluate(async () => {
    window.remotes = await import("/net/remotePlayers.js");
    engine.addPlayer({ id: "player:1", startPosition: [30, 37], equipment: { ...engine.worldState.actors.get("player").equipment } });
  });
  // The application's own loop draws him.
  const drawn = () => page.evaluate(() => window.remotes.presentedRemotePlayers().map((e) => ({ id: e.id, position: e.position, meshIds: e.rig?.meshCommands.map((m) => m.meshId) ?? [], at: e.screenCenter })));
  await page.waitForFunction(() => window.remotes.presentedRemotePlayers().some((e) => e.id === 2 && e.rig?.meshCommands.length > 0 && e.screenCenter), null, { timeout: 30000 });
  const [second] = await drawn();
  assert.equal(second.id, 2, "player:1 (slot 1, id 2) is drawn as the other player");
  assert.ok(second.meshIds.every((id) => id.startsWith("remote-player-2-")), "with a rig of his own");
  assert.deepEqual(second.position.map(Math.round), [30, 37], "where he stands");

  // Sent two tiles west, he is drawn there once the engine has walked him.
  await page.evaluate(() => {
    engine.setWalkTarget([28, 37], "player:1");
    for (let tick = 0; tick < 3; tick++) engine.advanceTick(engine.getState().playerPosition);
  });
  await page.waitForFunction(() => {
    const e = window.remotes.presentedRemotePlayers().find((each) => each.id === 2);
    return e && Math.round(e.position[0]) === 28 && Math.round(e.position[1]) === 37;
  }, null, { timeout: 30000 });
  // A hit on him only: its hitsplat is drawn on him, not on the local player, and so is a health bar.
  await page.evaluate(() => engine.applyEnvironmentalDamage({ baseDamage: 7, attackType: "typeless", source: "Test", targetPlayerId: "player:1" }, engine.currentTick));
  await page.waitForFunction(() => {
    const him = window.remotes.presentedRemotePlayers().find((e) => e.id === 2)?.screenCenter; // player:1: slot 1, drawn id 2
    const splats = [...document.querySelectorAll("[data-hitsplats] > div")].filter((el) => el.textContent === "7");
    return him && splats.some((el) => {
      const box = el.getBoundingClientRect();
      return Math.abs(box.x + box.width / 2 - him.x) < 60 && Math.abs(box.y + box.height / 2 - him.y) < 80;
    });
  }, null, { timeout: 15000 });
  assert.ok(await page.evaluate(() => document.querySelectorAll("[data-healthbars] > *").length >= 1), "his health bar is drawn");
  assert.equal(await page.evaluate(() => engine.worldState.actors.get("player").vitals.hp === engine.worldState.actors.get("player").vitals.maxHp), true, "the local player took nothing");
  // YAMA_FULL_SHOTS=<directory> keeps a picture of the two of them.
  if (process.env.YAMA_FULL_SHOTS) {
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${process.env.YAMA_FULL_SHOTS}/duo.png` });
  }
  assert.deepEqual(errors, []);
  console.log("yama full duo browser ok");
} finally {
  await browser.close();
}
