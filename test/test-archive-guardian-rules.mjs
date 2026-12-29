// The Archive Guardian's rules (client/encounters/archive-guardian/), each fought
// out in the engine on the trimmed cache: its shield takes the damage while it
// flies and melee cannot reach it there; a battery's blast takes 40% of the
// shield, in a hitsplat 4 ticks after the battery's death; the hit that breaks the shield shows what was left of
// it, none of it reaching its hitpoints, and it falls for 3 ticks on which every hit is 0, then lands; the vines grow beside the player and swipe; it
// rises 35 ticks later with its shield whole, its Defence lower and its Magic
// higher; standing under it the tick before its turn goads its slam, which lands on
// a player still under it; 5 tiles off its edge, it flies to him; behind a wall the
// Hyper Beam is a third less, and it goes through to an Inert Guardian and destroys it; a mushroom bursts beside a player without a Serpentine helm,
// poisons him and turns his run off for 12 ticks (the helm keeps both off); Ancient
// Magicks miss it, and the Eye of Ayak's special drains none of its Magic; fire spells hit it harder; the batteries carry -4 flat armour; melee from beside it while it flies is refused with the game's message; its setups are the wiki's (loadouts.js).
// Plain Node with the harness's module hooks and the trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { archiveGuardianDefinition } = await import("../client/encounters/archive-guardian/encounter.js");

// --- the setups ----------------------------------------------------------------
const loadouts = archiveGuardianDefinition.descriptor.loadouts;
assert.deepEqual(Object.keys(loadouts), ["max", "recorded", "budget"]);
for (const [key, { equipment, inventory, supplies }] of Object.entries(loadouts)) {
  assert.ok(inventory.length <= 28, key);
  assert.equal(equipment.head, 12931, `${key}: the Serpentine helm, against the mushrooms' poison`);
  assert.ok(supplies.equippedAmmo, key);
}
assert.equal(loadouts.max.equipment.weapon, 34681); // WIKI: the Ascension crossbows while it flies
assert.equal(loadouts.max.inventory[0], 34715); // WIKI: the Obligator once it is grounded
assert.equal(loadouts.max.inventory.length, 28);

await prepareArena("archive_guardian");
const BOSS = "archive-guardian";
// The encounter draws its own seed from Math.random as it is made: a seeded one for that, as the harness
// does, so that every run places the same mushrooms.
const seededRandom = (seed) => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32);
const fight = ({ seed = 2, ...rest } = {}) => {
  const random = Math.random;
  Math.random = seededRandom(seed);
  try {
    return makeFight({ seed, ...rest });
  } finally {
    Math.random = random;
  }
};
const makeFight = ({ equipment = { weapon: 20997 }, ammo = 11212, inventory = [], seed = 2, supplies = {} } = {}) =>
  engineModule.createSimulationEngine({
    encounterConfig: { kind: "archive_guardian", mechanics: { infiniteHealth: true } },
    objTypeLoader,
    combatSeed: seed,
    inventory: inventory.map((id) => ({ id })),
    equipment,
    combatSupplies: { ...engineModule.createEmptyCombatSupplies(), equippedAmmo: ammo === null ? null : { id: ammo }, ...supplies },
  });
const state = (engine) => engine.getEncounterSnapshot().state;
const boss = (engine) => engine.worldState.actors.get(BOSS);
// A tick as the application gives it: the player's clicked tile, or where he stands.
const tick = (engine, tile) => engine.advanceTick(tile ?? engine.getState().playerPosition);
const run = (engine, ticks, each = () => {}) => {
  for (let i = 0; i < ticks; i++) {
    each(engine);
    tick(engine);
  }
};
const attackBoss = (engine, id = BOSS) => engine.injectAction({ type: "attackTarget", targetId: id });

// --- it wakes, then flies ------------------------------------------------------------
{
  const engine = fight();
  assert.equal(state(engine).phase, "dormant");
  run(engine, 2);
  assert.equal(state(engine).phase, "waking");
  run(engine, 5);
  assert.equal(state(engine).phase, "flying");
  assert.equal(boss(engine).npcTypeId, 16659);
  assert.deepEqual(boss(engine).vitals, { hp: 550, maxHp: 550 }); // WIKI: its shield, team size 1
  // The boss bar shows its shield while it flies (Grid.js: a shield bar with its points).
  assert.deepEqual(engine.getState().npcs.find((npc) => npc.id === BOSS).shieldBar, { ratio: 1, value: 550, max: 550 });
  assert.equal(engine.worldState.actors.get("archive-battery-se").untargetable, true); // WIKI: only the beam destroys it
}

// --- melee cannot reach it while it flies --------------------------------------------
{
  const engine = fight({ equipment: { weapon: 22325 }, ammo: null });
  run(engine, 8);
  run(engine, 40, (e) => e.player().attackTarget !== BOSS && attackBoss(e));
  assert.equal(boss(engine).vitals.hp, 550);
}

// Beside it with a scythe: "It's flying too high to hit using melee.", no swing, his target dropped. With a
// halberd, no message (WIKI: it reaches).
{
  const tryMelee = (weapon) => {
    const engine = fight({ equipment: { weapon }, ammo: null });
    while (state(engine).phase !== "flying") tick(engine, [31, 28]);
    let messages = 0;
    let swings = 0;
    let droppedAfterMessage = true;
    for (let i = 0; i < 12; i++) {
      if (engine.player().attackTarget !== BOSS) attackBoss(engine);
      tick(engine, [31, 28]);
      const events = engine.getLastTickEvents();
      const told = events.some((event) => event.type === "game_message" && event.segments.some(({ text }) => text === "It's flying too high to hit using melee."));
      messages += told;
      swings += events.filter((event) => event.type === "attack_started" && event.sourceId === engine.player().id).length;
      if (told) droppedAfterMessage &&= engine.player().attackTarget === null;
    }
    return { messages, swings, droppedAfterMessage };
  };
  const scythe = tryMelee(22325);
  assert.ok(scythe.messages >= 6, JSON.stringify(scythe));
  assert.equal(scythe.swings, 0);
  assert.ok(scythe.droppedAfterMessage);
  const halberd = tryMelee(3204);
  assert.equal(halberd.messages, 0);
  assert.ok(halberd.swings > 0);
}

// --- the slam: goaded by standing under it the tick before; it lands on a player under it ------------
{
  const slamHits = (engine) => engine.damageHistory.filter((entry) => entry.source === "Slam");
  let slamsStarted = 0;
  const countSlams = (engine) => {
    slamsStarted += engine.getLastTickEvents().filter((event) => event.type === "zuk_attack" && event.attack === "archive_guardian_slam").length;
  };

  // Beside it: never a slam (OBS (REC)), its rocks instead.
  const beside = fight();
  slamsStarted = 0;
  for (let i = 0; i < 80; i++) {
    tick(beside, [31, 28]);
    countSlams(beside);
  }
  assert.equal(slamsStarted, 0);
  assert.ok(beside.damageHistory.some((entry) => entry.source !== "Slam" && entry.source !== "Mushroom" && entry.source !== "Poison"), "its rocks");

  // Under it, and staying: most turns a slam, and it lands.
  const under = fight();
  for (let i = 0; i < 120; i++) tick(under, [31, 31]);
  assert.ok(slamHits(under).length >= 4, `under it: ${slamHits(under).length} slams landed`);
  assert.ok(Math.max(...slamHits(under).map((entry) => entry.baseDamage)) > 27);

  // Through Protect from Melee, at most 27 (inferred, as the vines' 20 to 11).
  const prayed = fight();
  prayed.injectAction({ type: "protectionPrayer", prayer: "ProtectMelee" });
  for (let i = 0; i < 160; i++) tick(prayed, [31, 31]);
  assert.ok(slamHits(prayed).length >= 4);
  assert.ok(slamHits(prayed).every((entry) => entry.activePrayer === "ProtectMelee" && entry.baseDamage <= 27), JSON.stringify(slamHits(prayed).map((entry) => entry.baseDamage)));

  // WIKI: under it the tick before its attack, out from under it as it comes: it slams, and misses.
  const goaded = fight();
  while (state(goaded).phase !== "flying") tick(goaded, [31, 29]);
  slamsStarted = 0;
  for (let turn = 0; turn < 10; turn++) {
    while (goaded.worldState.tick + 1 < state(goaded).nextAttackAt) tick(goaded, [31, 29]);
    tick(goaded, [31, 28]); // its turn: he steps out
    countSlams(goaded);
    tick(goaded, [31, 28]); // it lands
    assert.deepEqual(goaded.getState().playerPosition, [31, 28]);
  }
  assert.ok(slamsStarted >= 3, `goaded: ${slamsStarted} slams`);
  assert.equal(slamHits(goaded).length, 0);
}

// --- the chase: 5 tiles off its edge, it flies to him in a tick ----------------------------------
{
  const engine = fight();
  while (state(engine).phase !== "flying") tick(engine);
  assert.deepEqual(boss(engine).position, [29, 29]);
  const edge = () => {
    const [x, y] = boss(engine).position;
    const [px, py] = engine.getState().playerPosition;
    return Math.max(Math.max(x - px, 0, px - (x + 4)), Math.max(y - py, 0, py - (y + 4)));
  };
  let chased = 0;
  for (let i = 0; i < 14; i++) {
    tick(engine, [31, 12]);
    chased += engine.getLastTickEvents().filter((event) => event.type === "inferno_visual" && event.animations.some((clip) => clip.clipId === "chase")).length;
    // It follows a tick behind a running player (2 tiles a tick).
    assert.ok(edge() <= 6, `tick ${engine.worldState.tick}: ${edge()} tiles off its edge`);
  }
  assert.deepEqual(engine.getState().playerPosition, [31, 12]);
  tick(engine);
  assert.ok(edge() <= 4, `stopped: ${edge()} tiles off its edge`);
  assert.ok(chased >= 1);
  assert.ok(boss(engine).position[1] < 29, `it flew south: ${boss(engine).position}`);
}

// --- the Hyper Beam: a third off for the prayer, a third again when its line runs into a wall ---------
{
  // Enraged at once, he stands at the tile, praying against magic; the first beam's hit.
  const beamAt = (tile) => {
    const engine = fight();
    engine.injectAction({ type: "protectionPrayer", prayer: "ProtectMagic" });
    while (state(engine).phase !== "flying") tick(engine, tile);
    engine.setBossHp(1);
    for (let i = 0; i < 60 && state(engine).phase !== "grounded"; i++) {
      if (engine.player().attackTarget !== BOSS) attackBoss(engine);
      tick(engine, tile);
    }
    engine.injectAction({ type: "attackTarget", targetId: null });
    engine.setBossHp(300); // under a third: enraged, it rises
    for (let i = 0; i < 60 && !engine.damageHistory.some((entry) => entry.source === "Hyper Beam"); i++) tick(engine, tile);
    assert.deepEqual(engine.getState().playerPosition, tile);
    beamAt.last = engine;
    return engine.damageHistory.find((entry) => entry.source === "Hyper Beam").baseDamage;
  };
  // South of it: its line runs on to the far wall, open. 96, a third off: 64.
  assert.equal(beamAt([31, 25]), 64);
  // East of it: its line runs into the low wall at 40,24. A third off again: 42.
  assert.equal(beamAt([35, 28]), 42);
  // North-east of it, as a recorded beam (outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw, tick 184): through the
  // wall to the north-east Inert Guardian, which it destroys, in one hitsplat of all its hitpoints.
  assert.equal(beamAt([35, 33]), 42);
  const engine = beamAt.last;
  const splat = engine.getLastTickEvents().find((event) => event.type === "hitsplat_spawned" && event.targetId === "archive-battery-ne");
  assert.equal(splat?.amount, 150);
  assert.equal(engine.worldState.actors.get("archive-battery-ne").vitals.hp, 0);
  assert.deepEqual(state(engine).batteries, ["archive-battery-sw", "archive-battery-nw", "archive-battery-se"]);
}

// --- Ancient Magicks miss it (WIKI: immune); the other spellbooks' spells do not ------------------------------
{
  const rules = (engine) => engine.encounter.getEngineRules();
  const engine = fight();
  const ask = (player) => rules(engine).validateAttack("magic_fire", BOSS, { player });
  assert.equal(ask({ manualCastSpell: "Ice Barrage", equipment: { weapon: 21006 }, combatSupplies: {} }), false);
  assert.equal(ask({ manualCastSpell: "Fire Surge", equipment: { weapon: 21006 }, combatSupplies: {} }), null);
  assert.equal(rules(engine).validateAttack("magic_fire", "archive-battery-sw", { player: { manualCastSpell: "Ice Barrage", equipment: {}, combatSupplies: {} } }), null);

  // Cast at it while it flies, a minute each, in the Leviathan's magic setup with a Kodai wand: the barrages
  // take nothing off its shield, the surges do.
  const mage = { head: 21018, cape: 21791, amulet: 12002, weapon: 21006, body: 21021, legs: 21024, hands: 31106, boots: 31097, ring: 28313 };
  const shieldAfter = (spellName, supplies) => {
    const caster = fight({ equipment: mage, ammo: null, supplies });
    while (state(caster).phase !== "flying") tick(caster);
    for (let i = 0; i < 100; i++) {
      if (caster.player().attackTarget !== BOSS) caster.injectAction({ type: "manualCast", targetId: BOSS, spellName });
      tick(caster);
    }
    return boss(caster).vitals.hp;
  };
  assert.equal(shieldAfter("Ice Barrage", { spellbook: "ancient", runePouch: { kind: "divine", slots: [{ id: 555 }, { id: 565 }, { id: 560 }] } }), 550);
  assert.ok(shieldAfter("Fire Surge", { spellbook: "standard", runePouch: { kind: "divine", slots: [{ id: 556 }, { id: 554 }, { id: 21880 }] } }) < 550);
}

// --- weak to fire (WIKI: 80%), flying and grounded; the batteries' flat armour of -4 (WIKI) ------------------
{
  const engine = fight();
  assert.deepEqual(boss(engine).formulaStats.elementalWeakness, { element: "fire", percent: 80 });
  assert.equal(engine.worldState.actors.get("archive-battery-sw").formulaStats.defensive.flatArmour, -4);
  // Half a minute of surges each, from the same seed and the same runes: fire takes far more off its shield.
  const mage = { head: 21018, cape: 21791, amulet: 12002, weapon: 21006, body: 21021, legs: 21024, hands: 31106, boots: 31097, ring: 28313 };
  const takenBy = (spellName) => {
    const caster = fight({ equipment: mage, ammo: null, supplies: { spellbook: "standard", runePouch: { kind: "divine", slots: [{ id: 556 }, { id: 554 }, { id: 21880 }] } } });
    while (state(caster).phase !== "flying") tick(caster);
    for (let i = 0; i < 50; i++) {
      if (caster.player().attackTarget !== BOSS) caster.injectAction({ type: "manualCast", targetId: BOSS, spellName });
      tick(caster);
    }
    return 550 - boss(caster).vitals.hp;
  };
  const fire = takenBy("Fire Surge");
  const wind = takenBy("Wind Surge");
  assert.ok(fire > wind * 1.4, `fire ${fire}, wind ${wind}`);
}

// --- the Eye of Ayak's special drains nothing of it (WIKI); of a battery, it does ------------------------------
{
  const mage = { head: 21018, cape: 21791, amulet: 12002, weapon: 31113, body: 21021, legs: 21024, hands: 31106, boots: 31097, ring: 28313 };
  // Two specials at the target while it flies (100% energy, 50 each); what they took off and drained.
  const specials = (targetId) => {
    const engine = fight({ equipment: mage, ammo: null });
    while (state(engine).phase !== "flying") tick(engine);
    const target = engine.worldState.actors.get(targetId);
    const hp = target.vitals.hp;
    let specs = 0;
    for (let i = 0; i < 12 && specs < 2; i++) {
      const player = engine.player();
      if (!player.isSpecialAttackActive) engine.injectAction({ type: "specialAttackToggle" });
      if (player.attackTarget !== targetId) engine.injectAction({ type: "attackTarget", targetId });
      tick(engine);
      specs += engine.getLastTickEvents().filter((event) => event.type === "attack_started" && event.sourceId === player.id && event.usingSpecialAttack).length;
    }
    // Their hits land, nothing after them.
    engine.injectAction({ type: "attackTarget", targetId: null });
    for (let i = 0; i < 4; i++) tick(engine);
    return { specs, taken: hp - target.vitals.hp, drained: target.debuffs?.magicDrain ?? 0 };
  };
  const onBoss = specials(BOSS);
  assert.equal(onBoss.specs, 2);
  assert.ok(onBoss.taken > 0, JSON.stringify(onBoss));
  assert.equal(onBoss.drained, 0);
  const onBattery = specials("archive-battery-sw");
  assert.equal(onBattery.specs, 2);
  assert.ok(onBattery.taken > 0 && onBattery.drained > 0, JSON.stringify(onBattery));
}

// --- where the mushrooms grow, and what the vines hit for (OBS (REC)) -----------------------------------------
{
  // Standing still south of it: each cast puts one mushroom beside him and one 3 tiles off.
  const engine = fight({ seed: 4 });
  const seen = new Set();
  const casts = [];
  for (let i = 0; i < 120; i++) {
    tick(engine, [31, 25]);
    const fresh = state(engine).mushrooms.filter(({ tile }) => !seen.has(tile.join()));
    fresh.forEach(({ tile }) => seen.add(tile.join()));
    if (fresh.length) casts.push(fresh.map(({ tile }) => Math.max(Math.abs(tile[0] - 31), Math.abs(tile[1] - 25))).sort());
  }
  assert.ok(casts.length >= 2);
  for (const cast of casts) assert.deepEqual(cast, [1, 3]);

  // Grounded, standing in the vines: 17 to 20 a swipe, 10 to 11 through Protect from Melee.
  const swipes = (prayer) => {
    const grounded = fight({ seed: 6 });
    if (prayer) grounded.injectAction({ type: "protectionPrayer", prayer });
    while (state(grounded).phase !== "flying") tick(grounded, [31, 26]);
    grounded.setBossHp(1);
    for (let i = 0; i < 60 && state(grounded).phase !== "grounded"; i++) {
      if (grounded.player().attackTarget !== BOSS) attackBoss(grounded);
      tick(grounded, [31, 26]);
    }
    grounded.injectAction({ type: "attackTarget", targetId: null });
    for (let i = 0; i < 30; i++) tick(grounded, [31, 26]);
    return grounded.damageHistory.filter((entry) => entry.source === "Vine").map((entry) => entry.baseDamage);
  };
  const open = swipes(null);
  const prayed = swipes("ProtectMelee");
  assert.ok(open.length >= 3 && open.every((damage) => damage >= 17 && damage <= 20), JSON.stringify(open));
  assert.ok(prayed.length >= 3 && prayed.every((damage) => damage >= 10 && damage <= 11), JSON.stringify(prayed));
}

// --- a battery's blast takes 40% of its shield ----------------------------------------
{
  const engine = fight();
  run(engine, 8);
  engine.worldState.actors.get("archive-battery-sw").vitals.hp = 1;
  // OBS (REC): the blast is a hitsplat of 220 on it, 4 ticks after the battery's death; nothing before.
  let destroyedAt = null;
  let blastAt = null;
  for (let i = 0; i < 40 && blastAt === null; i++) {
    if (destroyedAt === null && engine.player().attackTarget !== "archive-battery-sw") attackBoss(engine, "archive-battery-sw");
    tick(engine);
    if (destroyedAt === null && !state(engine).batteries.includes("archive-battery-sw")) destroyedAt = engine.worldState.tick;
    if (destroyedAt !== null && engine.getLastTickEvents().some((event) => event.type === "hitsplat_spawned" && event.targetId === BOSS && event.amount === 220)) blastAt = engine.worldState.tick;
    else if (destroyedAt !== null) assert.equal(boss(engine).vitals.hp, 550, "no blast yet");
  }
  assert.ok(destroyedAt !== null, "the battery destroyed");
  assert.equal(blastAt - destroyedAt, 4);
  assert.equal(boss(engine).vitals.hp, 550 - 220);
}

// --- the shield breaks, it falls, vines grow, and it rises -----------------------------
{
  const engine = fight();
  run(engine, 8);
  boss(engine).vitals.hp = 1;
  let fallingAt = null;
  let groundedAt = null;
  let vines = 0;
  let vineHits = 0;
  const splats = () => engine.getLastTickEvents().filter((event) => event.type === "hitsplat_spawned" && event.targetId === BOSS).map((event) => event.amount);
  for (let i = 0; i < 120 && (groundedAt === null || state(engine).phase !== "flying"); i++) {
    // He goes on attacking as it falls: every hit then is 0 (OBS (REC)).
    if (groundedAt === null && engine.player().attackTarget !== BOSS) attackBoss(engine);
    if (state(engine).phase === "falling") {
      if (fallingAt === null) {
        fallingAt = engine.worldState.tick;
        // OBS (REC): the hit that broke it shows what was left of the shield, 1 here.
        assert.deepEqual(splats(), [1]);
      } else {
        assert.ok(splats().every((amount) => amount === 0), `a hit as it falls: ${splats()}`);
      }
      assert.equal(boss(engine).npcTypeId, 16659); // still in its flying form
      assert.deepEqual(engine.getState().npcs.find((npc) => npc.id === BOSS).shieldBar, { ratio: 0, value: 0, max: 550 });
    }
    if (state(engine).phase === "grounded" && groundedAt === null) {
      groundedAt = engine.worldState.tick;
      assert.equal(groundedAt - fallingAt, 3); // OBS (REC, 40 of 40)
      // The hit that broke it reached nothing of its hitpoints.
      assert.deepEqual(boss(engine).vitals, { hp: 1100, maxHp: 1100 });
      assert.equal(boss(engine).npcTypeId, 16660);
      assert.equal(engine.getState().npcs.find((npc) => npc.id === BOSS).shieldBar, undefined); // grounded, its hitpoints
      engine.injectAction({ type: "attackTarget", targetId: null });
    }
    tick(engine);
    vines = Math.max(vines, state(engine).vines.length);
    vineHits += engine.getLastTickEvents().filter((event) => event.type === "hit_applied" && event.targetId === "player" && event.attackKind === "typeless").length;
  }
  assert.ok(groundedAt !== null, "the shield broke");
  assert.equal(state(engine).phase, "flying");
  assert.equal(engine.worldState.tick - groundedAt, 35); // OBS (REC): grounded at 96, flying at 131
  assert.ok(vines >= 1 && vineHits >= 1, `vines grew (${vines}) and swiped (${vineHits})`);
  assert.deepEqual(boss(engine).vitals, { hp: 550, maxHp: 550 }); // its shield whole
}

// --- the Defence and Magic it rises with (WIKI's formulas) --------------------------------
{
  const engine = fight();
  run(engine, 8);
  boss(engine).vitals.hp = 1;
  for (let i = 0; i < 120 && state(engine).phase !== "grounded"; i++) {
    if (engine.player().attackTarget !== BOSS) attackBoss(engine);
    tick(engine);
  }
  assert.equal(state(engine).phase, "grounded");
  engine.injectAction({ type: "attackTarget", targetId: null });
  run(engine, 3); // a bolt loosed as it fell lands on its hitpoints
  boss(engine).vitals.hp = 550; // half its hitpoints taken
  run(engine, 37);
  assert.equal(state(engine).phase, "flying");
  assert.equal(boss(engine).formulaStats.levels.defence, 260 - 65);
  assert.equal(boss(engine).formulaStats.levels.magic, 250 + 62);
}

// --- a mushroom bursts beside a player without the helm, and poisons him ----------------------
{
  const engine = fight({ equipment: { weapon: 20997 }, seed: 8 });
  let poisoned = false;
  for (let i = 0; i < 200 && !poisoned; i++) {
    const ripe = state(engine).mushrooms.find((mushroom) => mushroom.stage === "ripe");
    tick(engine, ripe?.tile);
    poisoned = engine.player().poisonState.poisonVarp > 0;
  }
  assert.ok(poisoned, "poisoned by a mushroom");

  // And his run is off (WIKI, OBS (REC)): turned on again, it stays off, he walks a tile a tick, and it
  // comes back on by itself 12 ticks after the hit.
  const hitAt = engine.damageHistory.find((entry) => entry.source === "Mushroom").tick;
  assert.equal(engine.player().isRunEnabled, false);
  engine.queueRunToggle();
  const [x, y] = engine.getState().playerPosition;
  const far = [x, y - 8];
  while (engine.worldState.tick < hitAt + 11) {
    const before = engine.getState().playerPosition;
    tick(engine, far);
    assert.equal(engine.player().isRunEnabled, false, `tick ${engine.worldState.tick}`);
    const after = engine.getState().playerPosition;
    assert.ok(Math.max(Math.abs(after[0] - before[0]), Math.abs(after[1] - before[1])) <= 1, "walking");
  }
  tick(engine, far);
  assert.equal(engine.worldState.tick, hitAt + 12);
  assert.equal(engine.player().isRunEnabled, true);
}

// --- with the Serpentine helm, the burst hits him but leaves his run on ----------------------------
{
  const engine = fight({ equipment: { weapon: 20997, head: 12931 }, seed: 8 });
  let hit = false;
  for (let i = 0; i < 200 && !hit; i++) {
    const ripe = state(engine).mushrooms.find((mushroom) => mushroom.stage === "ripe");
    tick(engine, ripe?.tile);
    hit = engine.damageHistory.some((entry) => entry.source === "Mushroom");
  }
  assert.ok(hit, "a mushroom burst beside him");
  assert.equal(engine.player().poisonState.poisonVarp > 0, false);
  assert.equal(engine.player().isRunEnabled, true);
}

console.log("archive guardian rules: ok");
process.exit(0);
