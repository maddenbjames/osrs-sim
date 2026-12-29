// The Obligator in the browser: its Thrust and its Smash are heard as the recordings have them
// (client/assets/application.js, STYLE_ANIMATION_ATTACK_SOUNDS), not as the ordinary crush's 2555.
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
    p.inventory[0] = {id: 34715}; // Obligator
    engine.queueEquipFromInventory(0, 34715, "weapon");
    engine.advanceTick(p.position);
    engine.setAttackStyleIndex(0); // Thrust
    window.events = [];
    const emit = engine.tickEvents.emit.bind(engine.tickEvents);
    engine.tickEvents.emit = event => { events.push(event); return emit(event); };
    playedSounds.length = 0;
    engine.queueAttackTarget("zebak");
  });
  // OBS: the Thrust (15123) with 12657, 12654 and 12655.
  await page.waitForFunction(() => [12657, 12654, 12655].every(id => playedSounds.includes(id)), null, {timeout: 20000});
  const thrust = await page.evaluate(() => ({
    weapon: engine.player().equipment.weapon,
    animation: events.find(e => e.type === "attack_started" && e.sourceId === engine.player().id)?.attackAnimationId,
    sounds: playedSounds.slice(),
  }));
  assert.equal(thrust.weapon, 34715);
  assert.equal(thrust.animation, 15123);
  assert.ok(!thrust.sounds.includes(2555), JSON.stringify(thrust.sounds));

  await page.evaluate(() => {
    engine.setAttackStyleIndex(2); // Smash
    events.length = 0;
    playedSounds.length = 0;
  });
  // OBS: the Smash (15122) with 12652 and 12653.
  await page.waitForFunction(() => [12652, 12653].every(id => playedSounds.includes(id)), null, {timeout: 20000});
  const smash = await page.evaluate(() => ({
    animation: events.find(e => e.type === "attack_started" && e.sourceId === engine.player().id)?.attackAnimationId,
    sounds: playedSounds.slice(),
  }));
  assert.equal(smash.animation, 15122);
  assert.ok(!smash.sounds.includes(2555), JSON.stringify(smash.sounds));
  assert.deepEqual(errors, []);
  console.log("obligator sounds: ok", thrust.sounds.join(" "), "|", smash.sounds.join(" "));
} finally {
  await browser.close();
}
