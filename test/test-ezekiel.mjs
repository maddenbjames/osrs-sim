// Ezekiel loads on his route and is drawn from the trimmed cache (his room's
// map square, he and his swords); his special's swords are drawn at the room's
// edges and his call is heard; swords that miss him, and his strengthening is
// heard, its recorded sound too; in his last phase the fallen swords and the V are
// drawn and the lightning heard, and a dodge played on the player and heard; he
// dies in his death animation into the victory screen. The mechanics themselves
// are digested by the determinism harness (tools/determinism/scenarios/ezekiel.mjs)
// and fought out in test/test-ezekiel-rules.mjs.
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
  // The sounds it plays, by id (as test-archive-guardian.mjs hears them).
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
    ["**/engine/SimulationEngine.js*", "this.encounter = options.encounter;", "if (options.encounter.kind === 'ezekiel') window.engine = this;"],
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

  await page.goto(origin + "/ezekiel/");
  await page.waitForFunction(() => window.engine && window.scene, null, { timeout: 60000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  assert.equal(new URL(page.url()).pathname, "/ezekiel/");
  // A click lets the page's audio start, as a player's would.
  await page.mouse.click(640, 700);

  // The first setup (loadouts.js): the Obligator and the Inquisitor's helm.
  const setup = await page.evaluate(() => {
    const { equipment } = engine.player();
    return { weapon: equipment.weapon, head: equipment.head };
  });
  assert.deepEqual(setup, { weapon: 34715, head: 24419 });

  // His special: the swords come at the room's edges, drawn as the game's Animated Swords (16653), and his call is
  // heard (OBS: 12454).
  await page.evaluate(() => engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true }));
  await page.waitForFunction(() => {
    const drawn = [...scene.npcInstanceManager.instanceRegistry.entries()].filter(([id]) => id.startsWith("ezekiel-sword-"));
    return drawn.length >= 3 && drawn.every(([, instance]) => instance.npcTypeId === 16653);
  }, null, { timeout: 60000, polling: 100 });
  await page.waitForFunction(() => playedSounds.includes(12454), null, { timeout: 10000 });
  // No sword of a set of four through him: he strengthens (14688), and its frames' sounds are heard from the trimmed
  // cache (CACHE: 12426, 12428, 12429 and 12804, the last a Vorbis recording). The sets' lanes are moved off him until
  // one of four misses (a row that misses does not strengthen him).
  await page.evaluate(() => {
    window.missHim = setInterval(() => {
      for (const sword of engine.encounter.swords) sword.lane = { ...sword.lane, low: 90, high: 92 };
    }, 20);
  });
  await page.waitForFunction(() => engine.encounter.strengthenUntil > 0, null, { timeout: 240000, polling: 50 });
  await page.evaluate(() => clearInterval(window.missHim));
  await page.waitForFunction(() => [12426, 12428, 12429, 12804].every((id) => playedSounds.includes(id)), null, { timeout: 15000 });
  // A sword through him: he holds his stunned pose (OBS: 14692) as his stand while stunned, and his own after.
  const stand = () => page.evaluate(() => scene.npcInstanceManager.instanceRegistry.get("primary-npc")?.animController?.baseTrack?.clip?.seqId);
  // A sword strikes him only with all of him in its lane (OBS): he is held in the next one to fly until it does.
  await page.evaluate(() => {
    const hold = setInterval(() => {
      if (engine.getEncounterSnapshot().state.pose === "stunned") return clearInterval(hold);
      const sword = engine.encounter.swords.find((entry) => entry.flewAt === undefined);
      const boss = engine.worldState.actors.get("ezekiel");
      if (!sword || !boss) return;
      const position = [...boss.position];
      position[sword.lane.axis] = sword.lane.low;
      boss.position = position;
      boss.previousPosition = [...position];
    }, 20);
  });
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.pose === "stunned", null, { timeout: 60000, polling: 50 });
  await page.waitForFunction(() => scene.npcInstanceManager.instanceRegistry.get("primary-npc")?.animController?.baseTrack?.clip?.seqId === 14692, null, { timeout: 5000, polling: 50 });
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.pose === null, null, { timeout: 30000, polling: 50 });
  await page.waitForFunction(() => scene.npcInstanceManager.instanceRegistry.get("primary-npc")?.animController?.baseTrack?.clip?.seqId === 14683, null, { timeout: 5000, polling: 50 });

  // Below 35% with the boss hitpoints control: his last phase. The fallen swords (16654) and the V are drawn, and the
  // lightning heard (OBS: 12407, each bolt). The V's tip is its type (16655); its sides that type with their own
  // models (OBS: 62641 on the left, 62642 on the right), types of the scene's own.
  await page.evaluate(() => engine.setBossHp(1000));
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.phase === "last", null, { timeout: 10000 });
  await page.waitForFunction(() => {
    const drawn = [...scene.npcInstanceManager.instanceRegistry.entries()];
    const typeOf = (id) => drawn.find(([drawnId]) => drawnId.endsWith(id))?.[1].npcTypeId;
    return drawn.filter(([, instance]) => instance.npcTypeId === 16654).length === 7 && typeOf("lightning-sword-tip") === 16655
      && typeOf("lightning-sword-left") === 1_062_641 && typeOf("lightning-sword-right") === 1_062_642;
  }, null, { timeout: 30000, polling: 100 });
  // Each holds the pose of its block or of its place in the V (OBS: 14732 to 14744; 14713, 14721, 14725), not its
  // type's one stand animation.
  const poses = await page.evaluate(() => Object.fromEntries([...scene.npcInstanceManager.instanceRegistry.entries()]
    .filter(([id]) => /^ezekiel-(fallen-sword|lightning-sword)/.test(id))
    .map(([id, instance]) => [id.replace("ezekiel-", ""), instance.animController?.baseTrack?.clip?.seqId])));
  const holds = { "27,33": 14732, "30,33": 14734, "33,33": 14736, "27,30": 14740, "33,30": 14738, "27,27": 14742, "30,27": 14744, "33,27": 14732 };
  for (const [id, seqId] of Object.entries(poses)) {
    const block = /^fallen-sword-(\d+)-(\d+)$/.exec(id);
    const expected = block ? holds[block[1] + "," + block[2]] : { "lightning-sword-tip": 14713, "lightning-sword-left": 14721, "lightning-sword-right": 14725 }[id];
    assert.equal(seqId, expected, id);
  }
  assert.equal(Object.keys(poses).length, 10);
  // He holds his last phase's stance (OBS: 14696) from his enrage on; its animation's sounds are heard (OBS: 12401 to 12403,
  // 12420 and 12422, 1 to 3 ticks after it, from the cache's frames).
  assert.equal(await stand(), 14696);
  await page.waitForFunction(() => [12401, 12402, 12403, 12420, 12422].every((id) => playedSounds.includes(id)), null, { timeout: 10000 });
  await page.waitForFunction(() => playedSounds.includes(12407), null, { timeout: 30000 });
  // A dodge (the encounter's, as a bolt strikes: test-ezekiel-rules.mjs): its animation on the player (OBS: 14705, a
  // dodge of 2 tiles or 3), from the trimmed cache, and its sounds (OBS: 11867 to 11869).
  await page.evaluate(() => {
    engine.encounter.playerAnimation = { seqId: 14705, tick: engine.worldState.tick };
    engine.tickEvents.emit({ type: "ezekiel_dodge", seqId: 14705 });
  });
  await page.waitForFunction(() => scene.playedOnPlayer?.endsWith(":14705"), null, { timeout: 10000, polling: 50 });
  assert.equal(await page.evaluate(() => [14705, 14706].map((id) => scene.playerAnimationSystem.loadSeqType(id)?.isSkeletalSeq())).then(String), "false,false");
  await page.waitForFunction(() => [11867, 11868, 11869].every((id) => playedSounds.includes(id)), null, { timeout: 10000 });

  // Killed, he dies in his death animation (14697), into the victory screen.
  await page.evaluate(() => engine.setBossHp(0));
  await page.waitForFunction(() => {
    const dying = scene.npcInstanceManager.dyingInstances?.get("primary-npc")?.instance;
    return dying?.animController?.primaryTrack?.clip?.seqId === 14697;
  }, null, { timeout: 30000, polling: 50 });
  // Its sounds (OBS: 12391 to 12397, 1 to 5 ticks after it).
  await page.waitForFunction(() => [12391, 12392, 12393, 12394, 12395, 12396, 12397].every((id) => playedSounds.includes(id)), null, { timeout: 10000 });
  await page.waitForFunction(() => engine.getEncounterOutcome().phase === "victory" && document.body.innerText.includes("EZEKIEL DEFEATED"), null, { timeout: 120000 });
  assert.deepEqual(errors, []);
  console.log("ezekiel: ok");
} finally {
  await browser.close();
}
