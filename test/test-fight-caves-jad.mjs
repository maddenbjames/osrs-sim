// TzTok-Jad loads on his route and is drawn from the trimmed cache (the Fight
// Caves' map square, him and his Yt-HurKot); under 150 a hit calls his four
// healers, which are drawn; he dies into the victory screen. The mechanics
// themselves are digested by the determinism harness
// (tools/determinism/scenarios/fight-caves-jad.mjs).
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  // A model, an animation or a map square missing from the trimmed cache is logged, not thrown.
  page.on("console", (message) => message.text().includes("Empty container") && errors.push(message.text()));
  for (const [path, marker, probe] of [
    ["**/engine/SimulationEngine.js*", "this.encounter = options.encounter;", "if (options.encounter.kind === 'fight_caves_jad') window.engine = this;"],
    ["**/encounters/shared/buildScene.js*", "const scene = new Scene();", "window.scene = scene;"],
  ]) {
    await page.route(path, async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      assert.ok(body.includes(marker));
      await route.fulfill({ response, body: body.replace(marker, marker + probe) });
    });
  }

  await page.goto(origin + "/fight-caves-jad/");
  await page.waitForFunction(() => window.engine && window.scene, null, { timeout: 60000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  assert.equal(new URL(page.url()).pathname, "/fight-caves-jad/");
  await page.waitForFunction(() => scene.isNpcTypeLoaded(3127), null, { timeout: 60000 });

  // The first of his setups (loadouts.js): the twisted bow.
  const weapon = await page.evaluate(() => engine.player().equipment.weapon);
  assert.equal(weapon, 20997);

  // Under 150, the next hit of the player's calls the four Yt-HurKot.
  const healers = await page.evaluate(() => {
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
    engine.setBossHp(140);
    engine.injectAction({ type: "attackTarget", targetId: "tztok-jad" });
    const count = () => engine.worldState.getNpcs().filter((npc) => npc.npcTypeId === 3128 && npc.alive).length;
    for (let tick = 0; tick < 60 && count() === 0; tick++) engine.advanceTick(engine.player().position);
    return count();
  });
  assert.equal(healers, 4);
  await page.waitForFunction(() => scene.isNpcTypeLoaded(3128), null, { timeout: 60000 });

  // Killed; the application's own loop plays his death and ends the fight.
  await page.evaluate(() => engine.setBossHp(0));
  await page.waitForFunction(() => engine.getEncounterOutcome().phase === "victory" && document.body.innerText.includes("TZTOK-JAD DEFEATED"), null, { timeout: 120000 });
  assert.deepEqual(errors, []);
  console.log("TzTok-Jad loaded on /fight-caves-jad/, called his healers under 150, and was won");
} finally {
  await browser.close();
}
