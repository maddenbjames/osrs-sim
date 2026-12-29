import assert from "node:assert/strict";
import { test } from "node:test";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";

const { rendering } = await loadEnvironment(); // the client uses web-root imports resolved by the harness loader
const { corruptedHunllefPresentation } = await import("../client/encounters/corrupted-hunllef/presentation.js");

const practice = (seed, ticks, extra = {}) => ({ name: "hunllef-attack-test", kind: "corrupted_hunllef",
  seed, ticks, mechanics: { infiniteHealth: true, ...extra }, script() {} });

test("corrupted staff and bow retain their crystal projectiles", () => {
  for (let offset = 0; offset < 3; offset++) {
    assert.equal(rendering.FD(23852 + offset)?.projectileId, 1723);
    assert.equal(rendering.FD(23855 + offset)?.projectileId, 249);
    assert.equal(rendering.FD(23855 + offset)?.hitSpotanim, 250);
  }
});

test("scene resolves its render config and the encounter's audio layer", () => {
  class Scene {
    setEncounterRenderConfig(config) { this.config = config; this.controller = config.createSceneObjectController(); }
    setEventAudioPlayer() {}
    setFrameSoundTracker() {}
    setGroundItemLoaderSource() {}
  }
  const presentation = corruptedHunllefPresentation(Scene);
  const scene = presentation.sceneBuilder({ encounterRenderConfig: { ...presentation.renderConfig, mapOffset: [40, 40] } });
  assert.deepEqual(scene.config.mapOffset, [40, 40]);
  scene.controller.consumeEvents([{ type: "inferno_visual", eventId: 1, animations: [] }]); // the renderer calls it every frame
  const { rules } = presentation.audio;
  assert.deepEqual(rules.inferno_visual.resolve({ hunllefSounds: [{ id: 6994 }, { id: 1315, range: 16, position: [56, 56] }] }),
    { kind: "play", sound: [{ id: 6994, delayCycles: 0, channel: "sfx" },
      { id: 1315, delayCycles: 0, range: 16, position: [56, 56], channel: "area" }] });
  assert.deepEqual(rules.inferno_visual.resolve({ animations: [] }), { kind: "pass" });
  const hurt = (hit) => rules.hit_applied.resolve({ targetId: "corrupted-hunllef", damage: 0, ...hit }).kind;
  assert.equal(hurt({ attackKind: "ranged", accurate: false }), "play", "OBS: a zero is still a hitsplat");
  assert.equal(hurt({ attackKind: "magic", accurate: false }), "pass", "a splash makes none");
  assert.equal(hurt({ targetId: "player", attackKind: "ranged", accurate: true }), "pass");
});

test("Hunllef's cues are sent on the recorded ticks with the recorded delays", async () => {
  const heard = [];
  await runScenario(practice(71, 70), { onTick(tick, engine) {
    for (const event of engine.getLastTickEvents().filter(event => event.type === "inferno_visual"))
      for (const { id, delayCycles = 0 } of event.hunllefSounds ?? []) heard.push([tick, id, delayCycles]);
  } });
  const at = (tick) => heard.filter(([when]) => when === tick).map(([, id, delay]) => [id, delay]);
  assert.deepEqual(at(7), [[4161, 2], [1965, 6]], "OBS: the ranged attack");
  assert.deepEqual(at(20), [[6997, 0]], "OBS: the growl three ticks after the third, before magic");
  assert.deepEqual(at(24), [[6994, 0], [6994, 0]], "OBS: the switch");
  const magic = at(27);
  assert.deepEqual(magic.slice(0, 2), [[4154, 2], [222, 6]], "OBS: the magic attack");
  assert.ok([223, 135].includes(magic[2][0]) && magic[2][1] >= 54, "the spell's hit as it lands");
  assert.deepEqual(at(11), [[1315, 0]], "OBS: the first pattern's warning");
  assert.deepEqual(at(19), [[1315, 0]], "OBS: and its burn");
  const growls = heard.filter(([, id]) => id === 6996 || id === 6997).map(([tick, id]) => [tick, id]);
  assert.deepEqual(growls, [[20, 6997], [40, 6996], [60, 6997]], "by the style that follows");
});

// Every launch of a run: [tick, the clip, the projectile's spot animation].
async function launchesOf(scenario, extra = () => {}) {
  const launches = [];
  await runScenario(scenario, { onTick(tick, engine) {
    for (const event of engine.getLastTickEvents().filter(event => event.type === "inferno_visual")) {
      const clip = event.animations?.find(animation => animation.actorId === "corrupted-hunllef")?.clipId;
      if (clip) launches.push([tick, clip, event.projectiles?.[0]?.spotAnimId, engine.encounter.attackStyle]);
    }
    extra(tick, engine);
  } });
  return launches;
}

test("Hunllef opens ranged and switches two ticks after four counted attacks", async () => {
  const launches = await launchesOf(practice(71, 70));
  const attacks = launches.filter(([, clip]) => clip === "attack" || clip === "tornado");
  assert.deepEqual(attacks.slice(0, 5).map(([tick, , , style]) => [tick, style]),
    [[7, "range"], [12, "range"], [17, "range"], [22, "range"], [27, "magic"]], "OBS: three ticks in, then every five");
  assert.deepEqual(launches.filter(([, clip]) => clip.startsWith("switch")).slice(0, 2).map(([tick, clip]) => [tick, clip]),
    [[24, "switchMagic"], [44, "switchRange"]], "OBS: two ticks after the fourth");
});

test("tornadoes come every 10 to 14 attacks and never as the fourth of a style", async () => {
  const attacks = (await launchesOf(practice(5, 900))).filter(([, clip]) => clip === "attack" || clip === "tornado");
  const summons = attacks.flatMap(([, clip], index) => clip === "tornado" ? [index] : []);
  assert.ok(summons.length > 10);
  assert.ok(summons.every(index => index % 4 !== 3), "not the fourth");
  const gaps = summons.map((index, i) => index - (i ? summons[i - 1] : -1));
  assert.ok(gaps.every(gap => gap >= 10 && gap <= 15), `gaps ${gaps}`);
  assert.ok(new Set(gaps).size >= 3, "the gap varies");
});

test("the projectile lands, and hits, by the distance from Hunllef's footprint", async () => {
  const flights = new Map();
  for (const start of [[55, 52], [56, 55], [56, 56]]) { // five, two and one tiles from the footprint at (56, 57)
    await runScenario({ ...practice(71, 8, { corruptedHunllefRandomStart: false }), start }, { onTick(tick, engine) {
      const projectile = engine.getLastTickEvents().find(event => event.type === "inferno_visual" && event.projectiles?.length)?.projectiles[0];
      const pending = engine.worldState.pendingHits?.find(hit => hit.targetId === "player");
      if (projectile) flights.set(start.join(","), [projectile.startDelayCycles, projectile.endDelayCycles, pending?.impactTick - tick]);
    } });
  }
  assert.deepEqual([...flights.values()], [[19, 74, 2], [19, 59, 1], [19, 54, 1]]);
});

test("Protect from Missiles starts active in every practice phase", async () => {
  for (const phase of ["full", "middle", "low"]) {
    await runScenario(practice(71, 0, { corruptedHunllefStartPhase: phase }), { onTick(tick, engine) {
      if (tick !== 0) return;
      assert.equal(engine.player().activePrayer, "ProtectRange");
      assert.deepEqual(engine.player().prayerState.activePrayers, ["ProtectRange"]);
      assert.equal(engine.player().offensivePrayer, null);
    } });
  }
});

test("a protected bow hit has zero applied max, zero HP loss, and no damage XP", async () => {
  const hits = [];
  let final;
  const scenario = { ...practice(1, 20), equipment: { weapon: 23855 },
    script(tick, api) { if (tick === 1) api.act({ type: "attackTarget", targetId: "corrupted-hunllef" }); } };
  await runScenario(scenario, { onTick(tick, engine) {
    if (tick === 0) {
      assert.equal(engine.encounter.protection, "range");
      assert.equal(engine.getAdjustedTheoreticalDps().maxHit, 0);
    }
    hits.push(...engine.getLastTickEvents().filter(event => event.type === "hit_applied" && event.targetId === "corrupted-hunllef"));
    final = { hp: engine.worldState.getNpc("corrupted-hunllef").vitals.hp,
      xp: { ...engine.player().xpCounters }, offProtectionHits: engine.encounter.offProtectionHits };
  } });
  assert.ok(hits.length > 0);
  assert.ok(hits.every(hit => hit.damage === 0));
  assert.deepEqual(final, { hp: 1000, xp: {}, offProtectionHits: 0 });
});

test("final phase summons four tornadoes that expire after twenty ticks", async () => {
  const counts = new Map();
  const positions = new Map();
  let summon;
  await runScenario(practice(71, 160, { corruptedHunllefStartPhase: "low" }), { onTick(tick, engine) {
    if (summon === undefined && engine.getLastTickEvents().some(event => event.type === "inferno_visual" &&
      event.animations?.some(animation => animation.clipId === "tornado"))) summon = tick;
    const tornadoes = engine.worldState.getNpcs().filter(npc => npc.id.startsWith("hunllef-tornado-"));
    counts.set(tick, tornadoes.length);
    positions.set(tick, tornadoes.map(npc => [...npc.position]));
  } });
  assert.ok(summon);
  // OBS: three ticks after the summon animation; WIKI: twenty ticks.
  assert.deepEqual([2, 3, 22, 23].map(offset => counts.get(summon + offset)), [0, 4, 4, 0]);
  assert.ok(positions.get(summon + 4).some(([x, y], index) =>
    x !== positions.get(summon + 3)[index][0] || y !== positions.get(summon + 3)[index][1]),
  "tornadoes wait through the spawn tick before their first chase step");
});

test("an active tornado set blocks another summon", async () => {
  let alive;
  const launches = await launchesOf(practice(71, 160, { corruptedHunllefStartPhase: "low" }), (tick, engine) => {
    if (alive === undefined && engine.encounter.tornadoes.size) alive = tick;
    if (engine.encounter.tornadoes.size) engine.encounter.tornadoDueAttack = 0;
  });
  const during = launches.filter(([tick, clip]) => tick > alive && tick < alive + 20 && (clip === "attack" || clip === "tornado"));
  assert.ok(during.length >= 3);
  assert.ok(during.every(([, clip]) => clip === "attack"));
});

test("the prayer disable is any Magic attack's, sometimes twice in a cycle", async () => {
  const launches = await launchesOf(practice(1, 300));
  const magic = launches.filter(([, clip, spot]) => clip === "attack" && (spot === 1708 || spot === 1714));
  const disables = magic.filter(([, , spot]) => spot === 1714);
  assert.ok(launches.every(([, , spot, style]) => spot !== 1714 || style === "magic"));
  // OBS: 23 of 103 Magic attacks.
  assert.ok(disables.length / magic.length > 0.1 && disables.length / magic.length < 0.4, `${disables.length} of ${magic.length}`);
  const perCycle = new Map();
  for (const [tick] of disables) {
    const cycle = launches.filter(([at, clip]) => at < tick && clip === "switchMagic").length;
    perCycle.set(cycle, (perCycle.get(cycle) ?? 0) + 1);
  }
  assert.ok([...perCycle.values()].some(count => count > 1));
});

test("the special Magic projectile disables all active prayers on impact", async () => {
  let launchedAt;
  let disabled = false;
  const scenario = { ...practice(2, 40), script(tick, api) {
    if (tick === 1) {
      api.act({ type: "protectionPrayer", prayer: "ProtectMagic" });
      api.act({ type: "offensivePrayer", prayer: "Piety" });
      api.act({ type: "independentPrayer", prayer: "Preserve" });
    }
  } };
  await runScenario(scenario, { onTick(tick, engine) {
    if (launchedAt === undefined && engine.getLastTickEvents().some(event => event.type === "inferno_visual" &&
      event.projectiles?.some(projectile => projectile.spotAnimId === 1714))) {
      launchedAt = tick;
      assert.equal(engine.player().activePrayer, "ProtectMagic");
    }
    if (launchedAt !== undefined && tick === launchedAt + 2) disabled = engine.player().activePrayer === null &&
      engine.player().offensivePrayer === null && engine.player().independentPrayers.length === 0 &&
      engine.player().prayerState.points > 0;
  } });
  assert.ok(launchedAt);
  assert.equal(disabled, true);
});

test("a tornado steps along the straight line to the player's last tile, as recorded", async () => {
  const { tornadoStep } = await import("../client/encounters/corrupted-hunllef/encounter.js");
  // OBS: steps of the two recorded kills, arena-local: [from, player's tile a tick earlier, to].
  const recorded = [
    [[8, 9], [2, 6], [7, 9]], // a half tile west: stays on its row (rounds up)
    [[7, 9], [2, 6], [6, 8]],
    [[0, 9], [2, 5], [0, 8]], // a half tile south: stays on its column (rounds down)
    [[4, 4], [7, 0], [5, 3]],
    [[7, 2], [11, 0], [8, 1]], // a half tile east: rounds down
    [[1, 7], [2, 5], [1, 6]],
    [[10, 1], [11, 4], [10, 2]],
    [[0, 2], [2, 4], [1, 3]],
    [[9, 7], [11, 8], [10, 7]],
    [[3, 6], [2, 8], [3, 7]], // a half tile north: rounds up
  ];
  for (const [from, target, to] of recorded) assert.deepEqual(tornadoStep(from, target), to, `${from} toward ${target}`);
  assert.equal(tornadoStep([4, 4], [4, 4]), null);
});

test("each tornado of a summon rises in a corner of its own", async () => {
  const corners = [];
  await runScenario(practice(71, 70, { corruptedHunllefStartPhase: "low" }), { onTick(tick, engine) {
    const tornadoes = engine.worldState.getNpcs().filter(npc => npc.id.startsWith("hunllef-tornado-"));
    if (tornadoes.length && !corners.length) corners.push(...tornadoes.map(({ position: [x, y] }) =>
      `${x - 50 < 4 ? "west" : x - 50 >= 8 ? "east" : "middle"}-${y - 50 < 4 ? "south" : y - 50 >= 8 ? "north" : "middle"}`));
  } });
  assert.deepEqual(corners.sort(), ["east-north", "east-south", "west-north", "west-south"]);
});

test("Hunllef swaps its prayer as the sixth attack of another style is launched", async () => {
  const launches = [];
  let opened;
  let swappedAt;
  let swapSound;
  const scenario = { ...practice(1, 60), start: [55, 52], equipment: { weapon: 23854 },
    script(tick, api) { if (tick === 1) api.act({ type: "attackTarget", targetId: "corrupted-hunllef" }); } };
  await runScenario(scenario, { onTick(tick, engine) {
    opened ??= engine.encounter.protection;
    if (engine.getLastTickEvents().some(event => event.type === "attack_started" && event.targetId === "corrupted-hunllef")) launches.push(tick);
    if (swappedAt === undefined && engine.encounter.protection === "magic") swappedAt = tick;
    for (const event of engine.getLastTickEvents().filter(event => event.type === "inferno_visual"))
      for (const sound of event.hunllefSounds ?? []) if (sound.id === 2675) swapSound = [tick, sound];
  } });
  assert.equal(opened, "range", "seed 1 opens on Protect from Missiles");
  assert.ok(launches.length >= 6);
  assert.equal(swappedAt, launches[5], "OBS: on the sixth cast's launch, not its landing");
  const boss = [swapSound[1].position[0] - 2, swapSound[1].position[1] - 2];
  assert.deepEqual([swapSound[0], swapSound[1].range], [swappedAt, 16], "OBS: heard from its middle, range 16");
  assert.ok(boss.every(coordinate => coordinate >= 50 && coordinate <= 57));
});

test("Hunllef's death cry follows the kill by a tick", async () => {
  let killedAt;
  const cries = [];
  const scenario = { ...practice(1, 40), start: [55, 52], equipment: { weapon: 23854 },
    script(tick, api) { if (tick === 1) api.act({ type: "attackTarget", targetId: "corrupted-hunllef" }); } };
  await runScenario(scenario, { onTick(tick, engine) {
    if (tick === 1) engine.worldState.actors.get("corrupted-hunllef").vitals.hp = 1;
    killedAt ??= engine.encounter.outcome?.decisiveTick;
    for (const event of engine.getLastTickEvents().filter(event => event.type === "inferno_visual"))
      if (event.hunllefSounds?.some(({ id }) => id === 4167)) cries.push(tick);
  } });
  assert.ok(killedAt !== undefined, "the boss died");
  assert.deepEqual(cries, [killedAt + 1], "OBS: 2 of 2");
});
