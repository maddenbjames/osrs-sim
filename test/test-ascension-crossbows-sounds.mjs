// The Ascension crossbows in the browser: a shot from either hand is heard as the recordings have it, 12648
// (client/assets/application.js), not as the ordinary crossbow's 2695.
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    window.soundIds = new WeakMap();
    window.playedSounds = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      playedSounds.push(soundIds.get(this.buffer));
      return start.apply(this, args);
    };
  });
  await page.route("**/application.js*", async route => {
    const response = await route.fetch();
    const body = await response.text();
    const soundMarker = "this.bufferCache.set(h2, h8);";
    assert.ok(body.includes(soundMarker));
    await route.fulfill({response, body: body.replace(soundMarker, soundMarker + "soundIds.set(h8,h2);")});
  });
  await page.route("**/engine/SimulationEngine.js*", async route => {
    const response = await route.fetch();
    const marker = "this.encounter = options.encounter;";
    const body = await response.text();
    assert.ok(body.includes(marker));
    await route.fulfill({response, body: body.replace(marker, marker + "window.engine=this;")});
  });
  await page.goto(process.env.TEST_ORIGIN + "/zebak/");
  await page.waitForFunction(() => window.engine?.objTypeLoader && engine.worldState.actors.has("zebak"));
  await page.locator(".loading-screen").waitFor({state: "hidden"});
  // The first click resumes the audio context; it is also a walk, so let its tick pass.
  await page.mouse.click(640, 425);
  const clickTick = await page.evaluate(() => engine.currentTick);
  await page.waitForFunction((tick) => engine.currentTick > tick + 1, clickTick);

  await page.evaluate(() => {
    const p = engine.player();
    engine.setMechanicsConfig({...engine.mechanicsConfig, infiniteHealth: true});
    p.inventory[0] = {id: 34681}; // Ascension crossbows
    engine.queueEquipFromInventory(0, 34681, "weapon");
    p.combatSupplies.equippedAmmo = {id: 34696}; // Diamond ascension bolts (e)
    engine.advanceTick(p.position);
    engine.teleportPlayer([23, 32], p.facing);
    window.events = [];
    const emit = engine.tickEvents.emit.bind(engine.tickEvents);
    engine.tickEvents.emit = event => { events.push(event); return emit(event); };
    playedSounds.length = 0;
    engine.queueAttackTarget("zebak");
  });
  // Two shots: the right hand's (15116), then the left's (15114), each with 12648.
  await page.waitForFunction(() => events.filter(e => e.type === "attack_started" && e.sourceId === engine.player().id).length >= 2
    && playedSounds.filter(id => id === 12648).length >= 2, null, {timeout: 20000});
  const result = await page.evaluate(() => ({
    weapon: engine.player().equipment.weapon,
    hands: events.filter(e => e.type === "attack_started" && e.sourceId === engine.player().id).map(e => e.attackAnimationId),
    sounds: playedSounds.slice(),
  }));
  assert.equal(result.weapon, 34681);
  assert.deepEqual(result.hands.slice(0, 2), [15116, 15114], JSON.stringify(result.hands));
  assert.ok(!result.sounds.includes(2695), JSON.stringify(result.sounds));
  assert.deepEqual(errors, []);
  console.log("ascension crossbows sounds: ok", result.sounds.join(" "));
} finally {
  await browser.close();
}
