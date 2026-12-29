// The Archive Guardian loads on its route and is drawn from the trimmed cache
// (its chamber's map square, it, its batteries and its vines); its mushrooms
// are drawn where they grow, as the game's objects; its batteries are drawn
// burning once they come alive; its waking is heard (a Vorbis recording), and a vine as it grows; its Hyper Beam goes on through a change of form; it dies in its grounded form, its death
// sounds heard, into the victory screen. The mechanics themselves are digested by the determinism harness
// (tools/determinism/scenarios/archive-guardian.mjs) and fought out in
// test/test-archive-guardian-rules.mjs.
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
  // The sounds it plays, by id (as test-phosanis-nightmare-attacks.mjs hears them).
  await page.addInitScript(() => {
    window.soundIds = new WeakMap();
    window.playedSounds = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      playedSounds.push(soundIds.get(this.buffer));
      return start.apply(this, args);
    };
  });
  for (const [path, marker, probe] of [
    ["**/application.js*", "this.bufferCache.set(h2, h8);", "soundIds.set(h8,h2);"],
    ["**/engine/SimulationEngine.js*", "this.encounter = options.encounter;", "if (options.encounter.kind === 'archive_guardian') window.engine = this;"],
    // The first scene built is the fight's (a second, which draws nothing, follows it).
    ["**/encounters/shared/buildScene.js*", "const scene = new Scene();", "window.scene ??= scene;"],
  ]) {
    await page.route(path, async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      assert.ok(body.includes(marker));
      await route.fulfill({ response, body: body.replace(marker, marker + probe) });
    });
  }

  await page.goto(origin + "/archive-guardian/");
  await page.waitForFunction(() => window.engine && window.scene, null, { timeout: 60000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  assert.equal(new URL(page.url()).pathname, "/archive-guardian/");
  // A click lets the page's audio start, as a player's would.
  await page.mouse.click(640, 700);
  // It wakes: among its sounds a Vorbis recording of the cache (12739, about 2 s), decoded (client/audio/vorbis.js).
  await page.waitForFunction(() => playedSounds.includes(12739), null, { timeout: 30000 });

  // The first setup (loadouts.js): the Ascension crossbows with their bolts, the Serpentine helm.
  const setup = await page.evaluate(() => {
    const { equipment, combatSupplies } = engine.player();
    return { weapon: equipment.weapon, head: equipment.head, ammo: combatSupplies.equippedAmmo.id };
  });
  assert.deepEqual(setup, { weapon: 34681, head: 12931, ammo: 34696 });

  // It wakes and flies; the first mushrooms are drawn as the game's objects.
  const mushrooms = await page.evaluate(() => {
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
    for (let tick = 0; tick < 200; tick++) {
      engine.advanceTick(engine.getState().playerPosition);
      const encounter = engine.getEncounterSnapshot();
      if (encounter.state.mushrooms.length > 0) {
        const drawn = scene.sceneObjectController.update({ state: { encounter }, interpolatedTick: engine.worldState.tick });
        return { phase: encounter.state.phase, count: encounter.state.mushrooms.length, locs: [...new Set(drawn.map((object) => object.data.locId))] };
      }
    }
    return null;
  });
  assert.ok(mushrooms, "mushrooms were sown");
  assert.equal(mushrooms.phase, "flying");
  assert.equal(mushrooms.count, 2);
  assert.deepEqual(mushrooms.locs, [62578]); // CACHE, OBS: a mushroom growing

  // The batteries came alive as it flew, and are drawn so: the form with their fire (CACHE: 16662).
  await page.waitForFunction(() => {
    const drawn = [...scene.npcInstanceManager.instanceRegistry.entries()].filter(([id]) => id.startsWith("archive-battery"));
    return drawn.length === 4 && drawn.every(([, instance]) => instance.npcTypeId === 16662);
  }, null, { timeout: 10000 });

  // Its shield to 1 with the boss hitpoints control and an arrow: it falls. Grounded, killed;
  // the application's own loop plays its death and ends the fight.
  const grounded = await page.evaluate(() => {
    engine.setBossHp(1);
    for (let tick = 0; tick < 100 && engine.getEncounterSnapshot().state.phase !== "grounded"; tick++) {
      if (engine.player().attackTarget !== "archive-guardian") engine.injectAction({ type: "attackTarget", targetId: "archive-guardian" });
      engine.advanceTick(engine.getState().playerPosition);
    }
    return { phase: engine.getEncounterSnapshot().state.phase, npcTypeId: engine.worldState.actors.get("archive-guardian").npcTypeId };
  });
  assert.deepEqual(grounded, { phase: "grounded", npcTypeId: 16660 });
  // Grounded, the application's own loop runs on: the vines grow beside him, each with its sound (OBS: 12218).
  await page.waitForFunction(() => playedSounds.includes(12218), null, { timeout: 30000 });

  // Enraged, it rises and fires its Hyper Beam. Its shield broken as it charges, it is drawn in its grounded form, its
  // beam's animation (14754) going on in it, not cut off with the old one.
  await page.evaluate(() => { engine.injectAction({ type: "attackTarget", targetId: null }); engine.setBossHp(300); });
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.beamLandsAt !== null, null, { timeout: 30000 });
  await page.evaluate(() => engine.setBossHp(1));
  await page.waitForFunction(() => {
    if (engine.player().attackTarget !== "archive-guardian") engine.injectAction({ type: "attackTarget", targetId: "archive-guardian" });
    const drawn = scene.npcInstanceManager.instanceRegistry.get("primary-npc");
    return drawn?.npcTypeId === 16660;
  }, null, { timeout: 30000, polling: 100 });
  const beamGoesOn = await page.evaluate(() => scene.npcInstanceManager.instanceRegistry.get("primary-npc").animController.primaryTrack?.clip?.seqId);
  assert.equal(beamGoesOn, 14754);
  // Killed, it dies in its grounded form (14749), its two death sounds heard (Vorbis recordings, OBS: 12744 and 12745).
  await page.evaluate(() => engine.setBossHp(0));
  await page.waitForFunction(() => {
    const dying = scene.npcInstanceManager.dyingInstances?.get("primary-npc")?.instance;
    return dying?.npcTypeId === 16660 && dying.animController?.primaryTrack?.clip?.seqId === 14749;
  }, null, { timeout: 30000, polling: 50 });
  await page.waitForFunction(() => playedSounds.includes(12744) && playedSounds.includes(12745), null, { timeout: 30000 });
  await page.waitForFunction(() => engine.getEncounterOutcome().phase === "victory" && document.body.innerText.includes("ARCHIVE GUARDIAN DEFEATED"), null, { timeout: 120000 });
  assert.deepEqual(errors, []);
  console.log("archive guardian: ok");
} finally {
  await browser.close();
}
