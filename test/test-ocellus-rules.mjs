// Ocellus's rules (client/encounters/ocellus/), his four phases, each fought out
// in the engine on the trimmed cache: he starts with his line, his fighting form
// and, 4 ticks later, sets off with Protect from Melee, a tile a tick, an attack
// every 5 ticks (Protect from Magic stops the orange, Protect from Missiles the
// blue); in the quadrant he drops his prayer and gathers seven cracks, whose
// tiles are the recordings'; a crack blocked hurts the player 3 to 5, one missed
// heals Ocellus; his slam hurts a player within 2 tiles of his edge, not one at
// 3; a third of his shield gone, he charges, teleports to the centre and turns
// clockwise through four rounds, then releases one blow for a centre blocked and
// eight for one missed; his shield gone, he breaks; the Blade's phase (its
// lanes, the orange portals); his third phase (voidPhase.js): the arms fall, he
// comes to the player's quadrant, his void shot, melee and sweep (the band is the
// recordings'), each threshold's charge, the jump across an arm, the quadrant
// destroyed, and "End..." after the third; the room is his plane 1's floor; his
// setups are the wiki's (loadouts.js).
// Plain Node with the harness's module hooks and the trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { ocellusDefinition, quadrantCrack, centreCrack } = await import("../client/encounters/ocellus/encounter.js");
const { quadrants, isFloor, sceneSpotAnimIds, bossSize } = await import("../client/encounters/ocellus/ids.js");
const { setLanes, inLanes, gapPatterns, quadrantOf } = await import("../client/encounters/ocellus/bladePhase.js");
const { sweepTiles, sweepDirection, insolenceTiles, islandOf, nextClick, footprintIn, islands } = await import("../client/encounters/ocellus/voidGeometry.js");
const { ocellusAudio } = await import("../client/encounters/ocellus/audio.js");
const { resolveAttackResources } = await import("../client/engine/attackResources.js");
const { setNpcDefenceDrain } = await import("../client/engine/npcState.js");
const { getDrainedNpcFormulaStats } = await import("../client/engine/combatFormulas.js");

// --- the setups ----------------------------------------------------------------
const loadouts = ocellusDefinition.descriptor.loadouts;
assert.deepEqual(Object.keys(loadouts), ["max", "recorded", "budget"]);
for (const [key, { inventory }] of Object.entries(loadouts)) assert.ok(inventory.length <= 28, key);
assert.equal(loadouts.max.equipment.weapon, 34681); // WIKI: the Ascension crossbows
assert.equal(loadouts.max.inventory[0], 34715); // WIKI: the Obligator, for his gathering
assert.equal(loadouts.max.inventory.length, 28);
assert.deepEqual(loadouts.budget.supplies.blowpipe, { id: 11230 }); // the Toxic blowpipe's darts

// --- his cracks are the recordings' ---------------------------------------------
// OBS (REC: outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw, ticks 15 to 32): in the north-west quadrant, his
// middle row from the east, the diagonal to his inner corner, the two beside it, his middle column from the south.
const tiles = (crack) => crack.tiles.map((tile) => tile.join()).join(" ");
const nw = quadrants.northWest;
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "row")), "34,47 33,47 32,47 31,47 30,47 29,47 28,47 27,47");
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "diagonal")), "34,38 33,39 32,40 31,41 30,42 29,43 28,44 27,45");
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "diagonalInner")), "33,38 32,39 31,40 30,41 29,42 28,43 27,44 26,45");
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "diagonalOuter")), "34,39 33,40 32,41 31,42 30,43 29,44 28,45 27,46");
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "column")), "25,38 25,39 25,40 25,41 25,42 25,43 25,44 25,45");
// OBS (REC, 21 of 152): the row and the column a tile toward the room's inside.
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "rowInner")), "34,46 33,46 32,46 31,46 30,46 29,46 28,46 27,46");
assert.equal(tiles(quadrantCrack(nw.position, nw.inward, "columnInner")), "26,38 26,39 26,40 26,41 26,42 26,43 26,44 26,45");
assert.deepEqual(quadrantCrack(nw.position, nw.inward, "row").flow, [-1, 0]);
// OBS (REC, ticks 81 to 111): the centre's rounds, facing west, north, east, south: each from its front corners.
assert.equal(tiles(centreCrack([-1, 0], "left")), "24,35 25,36 26,37 27,38 28,39 29,40");
assert.equal(tiles(centreCrack([-1, 0], "right")), "24,47 25,46 26,45 27,44 28,43 29,42");
assert.equal(tiles(centreCrack([0, 1], "left")), "25,48 26,47 27,46 28,45 29,44 30,43");
assert.equal(tiles(centreCrack([0, 1], "right")), "37,48 36,47 35,46 34,45 33,44 32,43");
assert.equal(tiles(centreCrack([1, 0], "left")), "38,47 37,46 36,45 35,44 34,43 33,42");
assert.equal(tiles(centreCrack([0, -1], "right")), "25,34 26,35 27,36 28,37 29,38 30,39");
// OBS (REC): the floor of plane 1, an octagon.
assert.ok(isFloor([31, 41]) && isFloor([19, 41]) && isFloor([31, 52]) && !isFloor([19, 52]) && !isFloor([44, 41]));

await prepareArena("ocellus");
const BOSS = "ocellus";
// The encounter draws its own seed from Math.random as it is made: a seeded one for that, as the harness does.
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
const makeFight = ({ equipment = { weapon: 20997 }, ammo = 11212, seed = 2, startAt = "phase1", inventory = [], supplies } = {}) =>
  engineModule.createSimulationEngine({
    encounterConfig: { kind: "ocellus", mechanics: { infiniteHealth: true, ocellusStartPhase: startAt } },
    objTypeLoader,
    combatSeed: seed,
    inventory: inventory.map((id) => ({ id })),
    equipment,
    combatSupplies: { ...engineModule.createEmptyCombatSupplies(), equippedAmmo: ammo === null ? null : { id: ammo }, ...supplies },
  });
const state = (engine) => engine.getEncounterSnapshot().state;
const boss = (engine) => engine.worldState.actors.get(BOSS);
const defence = (engine) => getDrainedNpcFormulaStats(boss(engine)).levels.defence;
const drainFully = (engine) => setNpcDefenceDrain(boss(engine), boss(engine).formulaStats.levels.defence);
// Every graphic played in these fights, each checked at the end to be one the scene loads.
const played = new Set();
const tick = (engine, tile) => {
  engine.advanceTick(tile ?? engine.getState().playerPosition);
  for (const event of engine.getLastTickEvents()) if (event.type === "inferno_visual") for (const { spotAnimId } of event.graphics ?? []) played.add(spotAnimId);
  for (const event of engine.getLastTickEvents()) if (event.type === "inferno_visual") for (const { spotAnimId } of event.projectiles ?? []) played.add(spotAnimId);
};
const run = (engine, ticks, each = () => {}) => {
  for (let i = 0; i < ticks; i++) {
    each(engine);
    tick(engine);
  }
};
const until = (engine, done, limit = 400, each = () => {}) => {
  for (let i = 0; i < limit && !done(engine); i++) {
    each(engine);
    tick(engine);
  }
  assert.ok(done(engine), "never came");
};
// The graphics of the last tick: each spot animation's id, what it is on (an actor's id, or a tile as "x,y") and height.
const playedGraphics = (engine) => engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.graphics ?? [])
  .map(({ spotAnimId, target, height }) => ({ id: spotAnimId, on: target?.kind === "tile" ? target.position.join() : target?.actorId, height }));
const said = (engine, text) => engine.getLastTickEvents().some((event) => event.type === "overhead_text" && event.overheadText === text);
const hits = (engine, source, from = 0) => engine.damageHistory.filter((entry) => entry.source === source && entry.tick >= from);

// OBS: both bolt types from the Recorded setup. CACHE: weapon and arrow IDs.
{
  const engine = fight(structuredClone(loadouts.recorded));
  const player = engine.player();
  const equip = (itemId, type = "equipFromInventory") => {
    const inventoryIndex = player.inventory.findIndex((item) => item?.id === itemId);
    assert.ok(inventoryIndex >= 0, "missing switch " + itemId);
    engine.injectAction({ type, inventoryIndex, itemId, slot: "weapon" });
    tick(engine);
  };
  const checkAmmo = (weaponId, ammoId) => {
    assert.equal(player.equipment.weapon, weaponId);
    const resources = resolveAttackResources({ weaponId, supplies: player.combatSupplies, formulaStyle: "ranged", equipment: player.equipment });
    assert.equal(resources.ammoId, ammoId);
  };
  checkAmmo(34681, 34696);
  equip(11212, "equipAmmoFromInventory");
  for (const bow of [20997, 27610]) {
    equip(bow);
    checkAmmo(bow, 11212);
  }
  equip(26374);
  checkAmmo(26374, 9242);
  equip(34696, "equipAmmoFromInventory");
  equip(34681);
  checkAmmo(34681, 34696);
  assert.ok(player.inventory.some((item) => item?.id === 11212));
}

// --- the start, and his travel ---------------------------------------------------------
{
  // CACHE: Scorching bow. WIKI: its bind can hold Ocellus away from a corner.
  const engine = fight({ equipment: { weapon: 29591 }, seed: 4 });
  tick(engine);
  engine.injectAction({ type: "specialAttackToggle" });
  engine.injectAction({ type: "attackTarget", targetId: BOSS });
  tick(engine);
  const { boundFromTick, boundUntilTick } = boss(engine).debuffs;
  assert.ok(boundUntilTick > boundFromTick);
  engine.injectAction({ type: "attackTarget", targetId: null });
  const start = [...boss(engine).position];
  let shots = 0;
  while (engine.worldState.tick + 1 < boundUntilTick) {
    tick(engine);
    assert.deepEqual(boss(engine).position, start);
    if (engine.getLastTickEvents().some(({ type }) => type === "ocellus_magic" || type === "ocellus_ranged")) shots++;
  }
  assert.ok(shots > 1, "a bind must not stop travel attacks");
  tick(engine);
  assert.notDeepEqual(boss(engine).position, start, "walk resumes as the bind expires");
}
{
  // Inferred test window spanning the first attack slot and centre teleport.
  const engine = fight();
  tick(engine);
  boss(engine).debuffs = { ...boss(engine).debuffs, boundUntilTick: 40 };
  boss(engine).vitals.hp = 1600; // below the first WIKI shield threshold
  until(engine, (e) => state(e).phase === "centre", 25);
  assert.deepEqual(boss(engine).position, [30, 40]); // OBS: arena centre
}
{
  const engine = fight();
  assert.equal(state(engine).phase, "dormant");
  assert.equal(boss(engine).untargetable, true);
  assert.equal(boss(engine).facing, 1024); // OBS (REC, 17 of 17): north
  let started = false;
  run(engine, 2, (e) => (started ||= said(e, "Now... ascension...")));
  started ||= said(engine, "Now... ascension...");
  assert.ok(started); // OBS (REC, 6 of 6)
  assert.equal(boss(engine).npcTypeId, 16674); // OBS (REC): his fighting form
  assert.deepEqual(boss(engine).vitals, { hp: 2500, maxHp: 2500 }); // WIKI: phase 1, team size 1
  assert.deepEqual(engine.getState().npcs.find((npc) => npc.id === BOSS).shieldBar, { ratio: 1, value: 2500, max: 2500 });
  until(engine, (e) => state(e).phase === "travel");
  assert.equal(engine.worldState.tick, 5); // OBS (REC, 6 of 6): 4 ticks after the start
  const rules = engine.encounter.getEngineRules();
  // WIKI: Protect from Melee as he travels; drawn over him.
  run(engine, 1);
  assert.deepEqual(boss(engine).overheadPrayers, ["melee"]);
  assert.equal(rules.isPlayerAttackProtected("melee", boss(engine)), true);
  assert.equal(rules.isPlayerAttackProtected("range", boss(engine)), false);
  // A tile a tick toward his quadrant: OBS (REC, 4s6ZkB and ZpDI5R) from his start, 3 tiles north, then
  // diagonally to the north-west or north-east.
  const destination = quadrants[state(engine).heading].position;
  const path = [boss(engine).position.join()];
  until(engine, (e) => state(e).phase === "gather", 40, (e) => path.at(-1) !== boss(e).position.join() && path.push(boss(e).position.join()));
  if (path.at(-1) !== boss(engine).position.join()) path.push(boss(engine).position.join());
  const side = destination[0] < 30 ? -1 : 1;
  const expected = ["30,37", "30,38", "30,39", "30,40", ...[1, 2, 3, 4, 5, 6].map((k) => `${30 + side * k},${40 + k}`)];
  assert.ok(path.length >= 5);
  assert.deepEqual(path, expected.slice(-path.length));
  assert.deepEqual(boss(engine).position, destination);
  // OBS (REC, 16 of 16): his attacks 4 and 9 ticks after the start, and the first crack shown 15 after it.
  assert.equal(engine.worldState.tick, 15);
  tick(engine);
  assert.equal(engine.getLastTickEvents().filter((event) => event.type === "ocellus_crack_telegraph").length, 1);
  assert.equal(boss(engine).overheadPrayers, undefined); // WIKI: he drops it to gather
  assert.equal(rules.isPlayerAttackProtected("melee", boss(engine)), false);
}

// --- his attacks: the orange through Protect from Magic, the blue through Protect from Missiles ----------------
{
  const attacks = (prayer) => {
    const engine = fight({ seed: 6 });
    let travelled = 0;
    for (let i = 0; i < 600 && travelled < 400; i++) {
      if (prayer && engine.player().activePrayer !== prayer) engine.injectAction({ type: "protectionPrayer", prayer });
      tick(engine);
      travelled++;
    }
    return hits(engine, "Ocellus");
  };
  const open = attacks(null);
  assert.ok(open.some(({ attackType }) => attackType === "magic") && open.some(({ attackType }) => attackType === "range"));
  assert.ok(Math.max(...open.map(({ effectiveDamage }) => effectiveDamage)) <= 36); // WIKI
  assert.ok(open.some(({ effectiveDamage }) => effectiveDamage > 0));
  // OBS (REC): streaky, the same style again 39 times in 57.
  const styles = [...attacks(null), ...attacks("ProtectMagic"), ...attacks("ProtectRange")].map(({ attackType }) => attackType);
  const again = styles.slice(1).filter((style, i) => style === styles[i]).length / (styles.length - 1);
  assert.ok(again > 0.55 && again < 0.85, String(again));
  const magic = attacks("ProtectMagic");
  assert.ok(magic.filter(({ attackType }) => attackType === "magic").every(({ effectiveDamage }) => effectiveDamage === 0));
  const range = attacks("ProtectRange");
  assert.ok(range.filter(({ attackType }) => attackType === "range").every(({ effectiveDamage }) => effectiveDamage === 0));
}

// --- a quadrant: seven cracks, a crack blocked hurts 3 to 5, one missed heals him; the slam ----------------------
{
  // He stands far off: every crack missed, each heals him 4 (OBS (REC): a duo's, a player missing); the slam out of
  // reach.
  const engine = fight();
  until(engine, (e) => state(e).phase === "gather");
  const start = engine.worldState.tick;
  boss(engine).vitals.hp = 2400;
  let telegraphs = 0;
  const heals = [];
  until(engine, (e) => state(e).phase === "travel", 30, (e) => {
    telegraphs += e.getLastTickEvents().filter((event) => event.type === "ocellus_crack_telegraph").length;
    for (const event of e.getLastTickEvents()) if (event.type === "hitsplat_spawned" && event.targetId === BOSS && event.hitsplatType === "heal") heals.push(event.amount);
  });
  assert.equal(state(engine).unblocked, 7);
  assert.ok(heals.length >= 6 && heals.every((amount) => amount === 4), JSON.stringify(heals));
  assert.equal(boss(engine).vitals.hp, 2428);
  assert.equal(hits(engine, "Slam", start).length, 0);
  assert.ok(telegraphs >= 6);
}
{
  // Standing on each crack's near end as it strikes, then 2 tiles out before the slam: seven blocks, 3 to 5 each,
  // no slam. Then on the next quadrant, he stays beside him: the slam lands, 25 to 35.
  const engine = fight();
  // He waits where the quadrant's cracks end, at its inner corner (no two cracks running are in one place).
  until(engine, (e) => state(e).heading !== null, 10);
  const { position: [qx, qy], inward: [ix, iy] } = quadrants[state(engine).heading];
  const corner = [ix > 0 ? qx + 3 : qx - 1, iy > 0 ? qy + 3 : qy - 1];
  for (let i = 0; i < 60 && state(engine).phase !== "gather"; i++) tick(engine, corner);
  assert.equal(state(engine).phase, "gather");
  const bossTile = [...boss(engine).position];
  const start = engine.worldState.tick;
  let shown = false;
  for (let i = 0; i < 25 && state(engine).phase !== "travel"; i++) {
    const next = state(engine).cracks.find(({ inTicks }) => inTicks >= 2);
    shown ||= state(engine).cracks.length > 0;
    let goal = next ? next.tiles[next.tiles.length - 1] : null;
    if (!next && shown && state(engine).phase === "gather") {
      const [px, py] = engine.player().position;
      goal = [px + Math.sign(px - bossTile[0] - 1) * 2, py + Math.sign(py - bossTile[1] - 1) * 2];
    }
    tick(engine, goal ?? undefined);
  }
  const blocks = hits(engine, "Crack", start);
  assert.ok(state(engine).blocked >= 6, JSON.stringify(state(engine)));
  assert.ok(blocks.every(({ effectiveDamage }) => effectiveDamage >= 3 && effectiveDamage <= 5));
  assert.equal(hits(engine, "Slam", start).length, 0);
  // A healing charge for each block, all spent on his next attack: 3 to 5 each (OBS (REC), the duos and trios of
  // 2026-12-01), not past his hitpoints.
  const charges = state(engine).healingCharges;
  assert.equal(charges, state(engine).blocked);
  const player = engine.player();
  player.vitals.hp = 10;
  let healed = null;
  until(engine, () => healed !== null, 20, (e) => {
    if (e.player().attackTarget !== BOSS) e.injectAction({ type: "attackTarget", targetId: BOSS });
    healed ??= e.getLastTickEvents().find((event) => event.type === "hitsplat_spawned" && event.targetId === player.id && event.hitsplatType === "heal")?.amount ?? null;
  });
  assert.ok(healed >= 3 * charges && healed <= 5 * charges, `${healed} for ${charges}`);
  assert.equal(state(engine).healingCharges, 0);
  player.vitals.hp = player.vitals.maxHp;
  player.attackTarget = null; // he walks again
  // The next quadrant: he waits beside it.
  until(engine, (e) => state(e).phase === "gather");
  const here = boss(engine).position;
  const beside = [here[0] + 3, here[1] + 1];
  const slamFrom = engine.worldState.tick;
  for (let i = 0; i < 25 && state(engine).phase !== "travel"; i++) tick(engine, beside);
  const slams = hits(engine, "Slam", slamFrom);
  assert.equal(slams.length, 1);
  assert.ok(slams[0].effectiveDamage >= 25 && slams[0].effectiveDamage <= 35);
}

// --- the centre: a third of the shield gone, the charge, the teleport, four rounds clockwise, the release -----------
{
  const engine = fight();
  run(engine, 2);
  engine.setBossHp(1600);
  until(engine, (e) => state(e).phase === "charge");
  assert.equal(boss(engine).overheadPrayers, undefined); // no lingering travel prayer on the charge tick
  const charged = engine.worldState.tick;
  until(engine, (e) => boss(e).position[0] === 30 && boss(e).position[1] === 40);
  assert.equal(engine.worldState.tick - charged, 4); // OBS (REC): 4 ticks
  const facings = [];
  until(engine, (e) => state(e).release !== null, 80, (e) => {
    if (state(e).phase === "centre" && facings.at(-1) !== boss(e).facing) facings.push(boss(e).facing);
  });
  // OBS (REC, 22 centres): one of his first two cracks toward the quarter he charged in (here the south-west, he
  // charging on the room's middle column before any quadrant): he faces west (his front-left there) or south (his
  // front-right), then turns clockwise.
  assert.ok([512, 0].includes(facings[0]), String(facings));
  assert.deepEqual(facings, [0, 1, 2, 3].map((k) => (facings[0] + 512 * k) % 2048));
  // Either, over the fights: his front-left oftener (OBS (REC): 14 of 22).
  const firsts = [];
  for (let seed = 1; seed <= 30; seed++) {
    const other = fight({ seed });
    run(other, 2);
    other.setBossHp(1600);
    until(other, (e) => state(e).phase === "centre", 60);
    firsts.push(boss(other).facing);
  }
  // (A fight where he has left the middle column for the south-east by then faces south or east.)
  const west = firsts.filter((facing) => facing === 512).length;
  const south = firsts.filter((facing) => facing === 0).length;
  assert.ok(west + south >= 25 && west > south && south > 3, String(firsts));
  // Every crack of the centre missed, 4 each: his counter at 32 as he speaks, and 16 of it spent (OBS (REC)); from
  // 32 "Eradicate...", four blows of 17 to 19 (inferred: encounter.js, releases).
  assert.equal(state(engine).release, "Eradicate...");
  assert.equal(state(engine).meter, 16);
  const released = engine.worldState.tick;
  run(engine, 4);
  const blows = hits(engine, "Release", released);
  assert.equal(blows.length, 4);
  assert.ok(blows.every(({ effectiveDamage }) => effectiveDamage >= 17 && effectiveDamage <= 19));
  // He sets off again, to the quadrant he was heading for.
  until(engine, (e) => state(e).phase === "travel", 20);
  assert.equal(state(engine).centresDone, 1);
}

// --- his shield gone: he breaks, and 7 ticks later his second phase starts ------------------------------------------
const BLADE = "ocellus-blade";
const toBlade = (engine) => {
  until(engine, (e) => state(e).phase === "travel");
  engine.setBossHp(1);
  let heard = false;
  until(engine, (e) => state(e).phase === "broken", 60, (e) => {
    if (e.player().attackTarget !== BOSS && state(e).shield > 0) e.injectAction({ type: "attackTarget", targetId: BOSS });
    heard ||= said(e, "You... will disappear...");
  });
  return heard;
};
{
  const engine = fight();
  assert.ok(toBlade(engine));
  assert.equal(state(engine).shield, 0);
  assert.equal(boss(engine).untargetable, true);
  assert.deepEqual(boss(engine).position, [30, 40]); // OBS (REC): he breaks in the centre
  assert.equal(engine.getEncounterOutcome().phase, "active");
  const broke = engine.worldState.tick;
  until(engine, (e) => state(e).phase === "blade", 10);
  assert.equal(engine.worldState.tick - broke, 7); // OBS (REC, 6 of 6)
  assert.equal(boss(engine).npcTypeId, 16675);
  assert.deepEqual(boss(engine).vitals, { hp: 5250, maxHp: 5250 }); // WIKI: phases 2 to 4, team size 1
  assert.equal(boss(engine).untargetable, true); // CACHE: no "Attack"
  // OBS (REC, 6 of 6): "Your time... comes..." and the Blade, 7 ticks in.
  let heard = false;
  until(engine, (e) => Boolean(e.worldState.actors.get(BLADE)), 10, (e) => (heard ||= said(e, "Your time... comes...")));
  heard ||= said(engine, "Your time... comes...");
  assert.ok(heard);
  // Its hits are stored and it does not die; as the first orange portal opens, half reaches him.
  const blade = engine.worldState.actors.get(BLADE);
  assert.deepEqual(blade.vitals, { hp: 1000, maxHp: 1000 });
  const rules = engine.encounter.getEngineRules();
  assert.equal(rules.playerDamageOnNpc(1500, { target: blade, attack: {} }), 1500);
  assert.equal(state(engine).blade.stored, 1500);
  until(engine, (e) => state(e).blade.stored === 0, 60);
  assert.equal(boss(engine).vitals.hp, 5250 - 750);
}

// Phase 2 practice and restart. OBS: borders appear at +2, then open at +7.
{
  const engine = fight({ seed: 4, startAt: "blade" });
  until(engine, (e) => state(e).phase === "blade", 6);
  assert.equal(state(engine).blade.portalsPlaced, false);
  tick(engine);
  assert.equal(state(engine).blade.portalsPlaced, false);
  tick(engine);
  assert.equal(state(engine).blade.portalsPlaced, true);
  until(engine, (e) => state(e).blade.nextLanes !== null, 12);
  engine.reset([...engine.player().position]);
  tick(engine);
  assert.equal(state(engine).blade.nextLanes, null);
  assert.deepEqual(state(engine).blade.charging, []);
  assert.equal(state(engine).blade.portalsPlaced, false);
}
// Inferred movement rule: neither a two-tile run nor an ordinary walk can cross
// a portal border. The old quadrant's sweep still catches a player who stays.
{
  const engine = fight({ seed: 4, startAt: "blade" });
  until(engine, (e) => state(e).phase === "blade");
  const start = engine.worldState.tick;
  for (let i = 0; i < 39; i++) tick(engine, [30, 36]);
  assert.deepEqual(engine.player().position, [30, 36]);
  assert.ok(state(engine).blade.orangePortal);
  for (let i = 0; i < 10; i++) tick(engine, [34, 36]);
  assert.deepEqual(engine.player().position, [30, 36]);
  assert.deepEqual(hits(engine, "Portal", start + 46).map((h) => h.tick - start), [48]);
  for (let i = 0; i < 6; i++) tick(engine, [30, 45]);
  assert.equal(quadrantOf(engine.player().position), "southWest");
}
// The practice spawn, the entrance and an ordinary tile all receive a pool.
// OBS: 13 warnings, catch after three ticks, damage one tick later.
for (const tile of [undefined, [30, 27], [29, 25], [25, 36]]) {
  const engine = fight({ seed: 4, startAt: "blade" });
  until(engine, (e) => state(e).phase === "blade");
  for (let i = 0; i < 34; i++) tick(engine, tile);
  const pools = playedGraphics(engine).filter(({ id }) => id === 4270).map(({ on }) => on);
  assert.equal(new Set(pools).size, 13);
  assert.ok(pools.includes(engine.player().position.join()));
  assert.ok(engine.player().position[1] >= 29 && engine.player().position[0] !== 31);
  run(engine, 5);
  assert.equal(hits(engine, "Void pool").length, 1);
}
// OBS: opening, idle and closing are separate graphics, even with early travel.
for (const cross of [false, true]) {
  const engine = fight({ seed: 4, startAt: "blade" });
  until(engine, (e) => state(e).phase === "blade");
  for (let i = 0; i < 39; i++) tick(engine, [25, 36]);
  const portal = state(engine).blade.orangePortal;
  const graphics = () => playedGraphics(engine).filter(({ on }) => on === portal.join()).map(({ id }) => id);
  assert.deepEqual(graphics(), [4271]);
  for (let i = 0; i < (cross ? 1 : 6); i++) {
    tick(engine, cross ? portal : undefined);
    assert.deepEqual(graphics(), [4272]);
  }
  tick(engine, cross ? portal : undefined);
  assert.deepEqual(graphics(), [4273]);
  assert.equal(quadrantOf(engine.player().position), cross ? "northWest" : "southWest");
  if (cross) {
    // A second clockwise crossing still works after the old click is spent.
    until(engine, (e) => state(e).blade.orangePortal !== null, 40);
    const next = state(engine).blade.orangePortal;
    for (let i = 0; i < 7; i++) tick(engine, next);
    assert.equal(quadrantOf(engine.player().position), "northEast");
  }
}

// --- the portals' lanes ----------------------------------------------------------------------------------------------
{
  // OBS (REC: outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw, its first set): in the south-west, the vertical border's
  // third portal (31,36) and the horizontal border's third (26,41) closed; the recorder stood on 25,35, in the gap.
  const lanes = setLanes("southWest", gapPatterns[0][0]);
  assert.equal(lanes.length, 10);
  for (const tile of [[25, 35], [26, 35], [25, 36], [26, 36]]) assert.equal(inLanes("southWest", lanes, tile), false, tile.join());
  for (const tile of [[25, 37], [27, 35], [22, 30], [31, 35], [28, 41]]) assert.equal(inLanes("southWest", lanes, tile), true, tile.join());
  assert.equal(inLanes("southWest", lanes, [25, 47]), false); // another quadrant
  // OBS (REC): three patterns of five sets.
  assert.equal(gapPatterns.length, 3);
  assert.ok(gapPatterns.every((pattern) => pattern.length === 5));
}
{
  // Standing still in a lane: hit, 20 to 25. In the gap: never.
  const stand = (pick) => {
    const engine = fight({ seed: 7 });
    toBlade(engine);
    until(engine, (e) => state(e).blade.nextLanes !== null, 40);
    const { quadrant, lanes } = state(engine).blade.nextLanes;
    const tile = pick(quadrant, lanes);
    const from = engine.worldState.tick;
    for (let i = 0; i < 12; i++) tick(engine, tile);
    return hits(engine, "Portal", from);
  };
  const inside = stand((quadrant, lanes) => {
    for (let x = 20; x < 43; x++) for (let y = 30; y < 52; y++) if (isFloor([x, y]) && inLanes(quadrant, lanes, [x, y]) && x !== 31 && y !== 41) return [x, y];
  });
  assert.ok(inside.length >= 1);
  assert.ok(inside.every(({ effectiveDamage }) => effectiveDamage >= 20 && effectiveDamage <= 25));
  const gap = stand((quadrant, lanes) => {
    for (let x = 20; x < 43; x++) for (let y = 30; y < 52; y++) if (isFloor([x, y]) && !inLanes(quadrant, lanes, [x, y]) && quadrantOf([x, y]) === quadrant) return [x, y];
  });
  assert.ok(gap.length <= inside.length);
}

// --- the orange portal, and the end --------------------------------------------------------------------------------
{
  const engine = fight();
  toBlade(engine);
  // Waiting in the middle of the south-east quadrant, where its orange portal opens near.
  until(engine, (e) => state(e).blade.orangePortal !== null, 80, (e) => tick(e, [37, 36]));
  const { orangePortal, quadrant } = state(engine).blade;
  until(engine, (e) => state(e).blade.orangePortal === null, 12, (e) => tick(e, orangePortal));
  // OBS (REC): to the next quadrant clockwise.
  const next = { southWest: "northWest", northWest: "northEast", northEast: "southEast", southEast: "southWest" };
  assert.equal(quadrantOf(engine.player().position), next[quadrant]);
  // OBS (REC, 10 crossings): within 2 tiles of the portal's tile turned a quarter round the middle (31,41), and off
  // the new quadrant's borders.
  const landed = [...engine.player().position];
  const turned = [31 + (orangePortal[1] - 41), 41 - (orangePortal[0] - 31)];
  assert.ok(landed[0] !== 31 && landed[1] !== 41, String(landed));
  if (quadrantOf(turned) === next[quadrant] && turned[0] !== 31 && turned[1] !== 41) assert.ok(Math.max(Math.abs(landed[0] - turned[0]), Math.abs(landed[1] - turned[1])) <= 2, landed + " from " + turned);
  // The application holds the clicked tile as his destination: he does not walk back to the portal's.
  for (let i = 0; i < 6; i++) tick(engine, orangePortal);
  assert.deepEqual(engine.player().position, landed);
  // Another click moves him again.
  tick(engine, [landed[0] + (landed[0] < 31 ? -1 : 1), landed[1]]);
  assert.notDeepEqual(engine.player().position, landed);
  // OBS (REC, 6 of 6): "This... is enough...", and his third form 116 ticks in.
  until(engine, (e) => state(e).phase === "void", 120);
  assert.equal(boss(engine).npcTypeId, 16677);
  assert.equal(engine.worldState.actors.get(BLADE), undefined);
  assert.equal(engine.getEncounterOutcome().phase, "active");
}

// --- his third phase: the sweep's band is the recordings' -------------------------------------------------------------
{
  const ring = (rings) => rings.map((tiles) => tiles.map((tile) => tile.join()).join(" "));
  // OBS (REC: 4s6ZkB, P3+19): from 37,46 to the south-east, out to the island's edge.
  assert.deepEqual(ring(sweepTiles([37, 46], [1, -1], "northEast")), ["40,45 39,45 40,46", "41,44 40,44 41,45", "42,43 41,43 42,44", "43,43"]);
  // OBS (REC: 5 sweeps from 24,46 to the north-east): 2,3 3,2 3,3, then 3,4 4,3 4,4 ...
  assert.deepEqual(ring(sweepTiles([24, 46], [1, 1], "northWest")).slice(0, 2), ["27,49 26,49 27,48", "28,50 27,50 28,49"]);
  // OBS (REC: from 36,46 to the north): rows of three above him.
  assert.deepEqual(ring(sweepTiles([36, 46], [0, 1], "northEast"))[0], "36,49 37,49 38,49");
  assert.deepEqual(sweepDirection([36, 46], [40, 50]), [1, 1]);
  assert.deepEqual(sweepDirection([36, 46], [37, 50]), [0, 1]);
  assert.deepEqual(sweepDirection([36, 46], [33, 47]), [-1, 0]);
  assert.equal(islandOf([31, 45]), null); // an arm
  assert.equal(islandOf([33, 43]), "northEast");
}

// --- his third phase: the arms fall, he comes to the player's quadrant, and fights there -------------------------------
const VOID = (engine) => state(engine).void;
// A tick at a time, the player clicking a tile (or the one a function picks).
const go = (engine, to) => tick(engine, typeof to === "function" ? to(engine) : to);
const walk = (engine, ticks, to) => {
  for (let i = 0; i < ticks; i++) go(engine, to);
};
const walkUntil = (engine, done, limit, to) => {
  for (let i = 0; i < limit && !done(engine); i++) go(engine, to);
  assert.ok(done(engine), "never came");
};
const toVoid = (engine, stand = [40, 49]) => {
  toBlade(engine);
  walkUntil(engine, (e) => state(e).phase === "void", 200, stand);
};
{
  const engine = fight();
  toVoid(engine);
  const started = engine.worldState.tick;
  assert.equal(VOID(engine).split, false);
  tick(engine);
  assert.equal(VOID(engine).split, true); // OBS (REC, 6 of 6): a tick after his third form
  assert.equal(VOID(engine).rocks.length, 12);
  walkUntil(engine, (e) => VOID(e).quadrant !== null, 10, [40, 49]);
  assert.equal(engine.worldState.tick - started, 6); // OBS (REC, 6 of 6)
  assert.equal(VOID(engine).quadrant, "northEast"); // the player's
  assert.deepEqual(boss(engine).position, [36, 46]);
  assert.equal(boss(engine).untargetable, false);
  // Far from him at his first attack (10 ticks in): a void shot, 2 ticks later.
  const from = engine.worldState.tick;
  walk(engine, 7, [42, 44]);
  const shots = hits(engine, "Void shot", from);
  assert.equal(shots.length, 1);
  assert.ok(shots[0].effectiveDamage >= 11 && shots[0].effectiveDamage <= 29, String(shots[0].effectiveDamage));
  assert.equal(shots[0].tick - started, 12);
}
{
  // Beside him: his melee, every 3 ticks; through Protect from Melee no more than 7 (OBS (REC)).
  const engine = fight({ seed: 5 });
  toVoid(engine, [37, 45]);
  const from = engine.worldState.tick;
  walk(engine, 40, (e) => {
    if (e.player().activePrayer !== "ProtectMelee") e.injectAction({ type: "protectionPrayer", prayer: "ProtectMelee" });
    return [37, 45];
  });
  const melee = hits(engine, "Ocellus", from);
  assert.ok(melee.length >= 4, String(melee.length));
  assert.ok(melee.every(({ effectiveDamage }) => effectiveDamage <= 7));
}
{
  // A player standing in the sweep's band is hit, 22 to 28 (OBS (REC)); one who steps out of it on his swing's tick
  // (it is aimed at where he stood the tick before, and hits where he stands after) is not.
  const swept = (dodge) => {
    const engine = fight({ seed: 5 });
    toVoid(engine, [39, 49]);
    const from = engine.worldState.tick;
    walk(engine, 30, (e) => {
      const here = e.player().position;
      const next = VOID(e).next;
      if (!dodge || next?.action !== "sweep" || next.inTicks !== 1) return [39, 49];
      const at = boss(e).position;
      const band = sweepTiles(at, sweepDirection(at, here), VOID(e).quadrant).flat();
      const inBand = (tile) => band.some((t) => t[0] === tile[0] && t[1] === tile[1]);
      return [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([dx, dy]) => [here[0] + dx, here[1] + dy]).find((tile) => islandOf(tile) && !inBand(tile) && !(tile[0] >= at[0] && tile[0] <= at[0] + 2 && tile[1] >= at[1] && tile[1] <= at[1] + 2)) ?? here;
    });
    return hits(engine, "Sweep", from);
  };
  const standing = swept(false);
  assert.ok(standing.length >= 1);
  assert.ok(standing.every(({ effectiveDamage }) => effectiveDamage >= 22 && effectiveDamage <= 28));
  assert.equal(swept(true).length, 0);
}

// --- his third phase: a threshold, the charge, the jump across, the quadrant destroyed --------------------------------
{
  const engine = fight({ seed: 3 });
  toVoid(engine, [34, 46]);
  walkUntil(engine, (e) => VOID(e).quadrant !== null, 12, [34, 46]);
  const ocellus = boss(engine);
  const rules = engine.encounter.getEngineRules();
  ocellus.vitals = { ...ocellus.vitals, hp: 3900 }; // under 75%
  // WIKI: from the threshold, the damage on him is halved.
  assert.equal(rules.playerDamageOnNpc(100, { target: ocellus, attack: {} }), 50);
  let charged = false;
  walkUntil(engine, (e) => (charged ||= said(e, "Obliteration...") || said(e, "Run... It matters not...")) && VOID(e).obliterating !== null, 10, [34, 46]);
  assert.ok(charged);
  // OBS (REC): his stance and walk 14860 as he holds it, until the quadrant goes.
  assert.equal(state(engine).bossPose, "obliterateHold");
  // Across the north arm, one rock a click (OBS (REC), a tick a jump): from beside its landing (33,45) onto 31,45, then
  // 31,48, 31,51 and, a click on the island beyond, off onto 29,51. A rock further along, or the island beyond from
  // the first rock, does nothing.
  const path = [];
  const froms = [];
  for (const click of [[31, 48], [31, 45], [31, 51], [27, 50], [31, 48], [31, 51], [27, 50]]) {
    tick(engine, click);
    path.push(engine.player().position.join());
    froms.push(engine.player().previousPosition.join());
  }
  assert.deepEqual(path, ["34,46", "31,45", "31,45", "31,45", "31,48", "31,51", "29,51"]);
  // OBS (REC, 80 of 80): the jump onto the rock drawn from its landing (33,45), not from 34,46 a step off.
  assert.equal(froms[1], "33,45");
  walkUntil(engine, (e) => VOID(e).destroyed.length === 1, 12, [27, 50]);
  assert.deepEqual(VOID(engine).destroyed, ["northEast"]);
  // OBS (REC): out of reach from the quadrant's going until he is on the next.
  assert.equal(boss(engine).untargetable, true);
  walkUntil(engine, (e) => VOID(e).obliterating === null, 8, [27, 50]);
  assert.equal(boss(engine).untargetable, false);
  assert.equal(hits(engine, "The void").length, 0);
  assert.equal(VOID(engine).quadrant, "northWest"); // where the player went
  assert.deepEqual(boss(engine).position, [24, 46]);
  assert.equal(rules.playerDamageOnNpc(100, { target: ocellus, attack: {} }), 100);
  // The north and east arms fall.
  walk(engine, 4, [27, 50]);
  assert.ok(VOID(engine).rocks.every(({ arm }) => arm === "west" || arm === "south"));
}
{
  // Left on the quadrant as it goes: the void takes him.
  const engine = fight({ seed: 3 });
  toVoid(engine, [40, 49]);
  walkUntil(engine, (e) => VOID(e).quadrant !== null, 12, [40, 49]);
  boss(engine).vitals = { ...boss(engine).vitals, hp: 3900 };
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: false });
  walkUntil(engine, (e) => VOID(e).destroyed.length === 1, 20, [40, 49]);
  assert.equal(hits(engine, "The void").length, 1);
  assert.equal(engine.getLastTickEvents().filter((v) => v.type === "actor_died" && v.actorId === engine.player().id).length, 1);
}
{
  // CACHE: the octagonal floor cuts the north-west and south-east corners
  // across the other diagonal. Every tile of his footprint must fit.
  for (const [name, r] of Object.entries(islands)) {
    for (let x = r.minX; x <= r.maxX; x++) for (let y = r.minY; y <= r.maxY; y++) {
      const fits = Array.from({ length: bossSize * bossSize }, (_, i) =>
        islandOf([x + i % bossSize, y + Math.floor(i / bossSize)]) === name).every(Boolean);
      assert.equal(footprintIn([x, y], name), fits, name + " " + [x, y]);
    }
  }
}
{
  // OBS: the south bridge ends at [31,31] with its landing at [33,31].
  // No Jump option while falling. A player already there can still leave.
  const lastRock = [31, 31];
  const landing = [33, 31];
  for (const finishCrossing of [true, false]) {
    const engine = fight({ seed: 4, startAt: "void" });
    until(engine, (e) => VOID(e).quadrant === "southWest");
    boss(engine).vitals.hp = 3900; // inferred test setup: below the first threshold
    until(engine, (e) => VOID(e).obliterating !== null);
    walkUntil(engine, (e) => e.player().position.join() === lastRock.join(), 10,
      (e) => nextClick(e.player().position, landing));
    if (!finishCrossing) tick(engine, landing);
    until(engine, (e) => VOID(e).rocks.some((rock) => rock.arm === "south" && rock.fallingAt !== null), 20);
    tick(engine, finishCrossing ? landing : lastRock);
    assert.deepEqual(engine.player().position, landing);
    tick(engine, landing);
    assert.equal(hits(engine, "The void").length, 0);
  }
}
{
  // Inferred test setup: cross after each threshold, leaving the last
  // Spin's debris behind as the third island collapses.
  const engine = fight({ seed: 4, startAt: "void" });
  until(engine, (e) => VOID(e).quadrant === "southWest");
  for (const [hp, dest] of [[3700, [35, 32]], [2400, [40, 45]], [1100, [27, 50]]]) {
    if (VOID(engine).destroyed.length === 2) {
      until(engine, (e) => VOID(e).special === "spin" && VOID(e).ground.some((piece) => piece.kind === "debris"));
    }
    boss(engine).vitals.hp = hp;
    until(engine, (e) => VOID(e).obliterating !== null);
    walkUntil(engine, (e) => VOID(e).obliterating === null, 30, (e) => nextClick(e.player().position, dest));
    assert.ok(VOID(engine).ground.every((piece) => !VOID(engine).destroyed.includes(islandOf(piece.tile))));
  }
  assert.equal(state(engine).phase, "curses");
  assert.deepEqual(VOID(engine).ground, []);
}
{
  // The third quadrant destroyed: "End...", and his fourth phase.
  const engine = fight({ seed: 3 });
  // WIKI: each form starts fresh. The floor applies to effective Defence immediately.
  drainFully(engine);
  assert.equal(defence(engine), 129);
  toVoid(engine, [34, 46]);
  assert.equal(defence(engine), 250);
  drainFully(engine);
  walkUntil(engine, (e) => VOID(e).quadrant !== null, 12, [34, 46]);
  let ended = false;
  // OBS (REC, 5 of 5): "Ocellus turns to <name>." 18 ticks after each Obliteration starts, but the third's.
  const turns = [];
  const starts = [];
  const note = (e) => {
    for (const event of e.getLastTickEvents()) {
      if (event.type === "game_message" && event.segments.map(({ text }) => text).join("") === "Ocellus turns to you.") turns.push(e.worldState.tick);
    }
    // The state gives the ticks to the quadrant's going, 11 after the start (voidPhase.js, obliteration.destroy).
    const obliterating = VOID(e).obliterating;
    const startedAt = obliterating ? e.worldState.tick + obliterating.destroyInTicks - 11 : undefined;
    if (startedAt !== undefined && !starts.includes(startedAt)) starts.push(startedAt);
  };
  // North-east to north-west (the north arm), to south-west (the west arm), to south-east (the south arm).
  for (const [hp, next] of [[3900, [27, 50]], [2600, [21, 36]], [1300, [35, 32]]]) {
    assert.equal(defence(engine), 150, "drain persists across phase three quadrants");
    boss(engine).vitals = { ...boss(engine).vitals, hp };
    walkUntil(engine, (e) => (note(e), VOID(e).obliterating !== null), 40, (e) => e.player().position);
    walkUntil(engine, (e) => (note(e), (ended ||= said(e, "End...")) || VOID(e).obliterating === null), 30, (e) => nextClick(e.player().position, next));
  }
  walkUntil(engine, (e) => (note(e), (ended ||= said(e, "End..."))), 3, (e) => e.player().position);
  assert.ok(ended);
  assert.equal(starts.length, 3, JSON.stringify(starts));
  assert.deepEqual(turns.map((at, i) => at - starts[i]), [18, 18], JSON.stringify({ turns, starts }));
  assert.deepEqual(VOID(engine).destroyed, ["northEast", "northWest", "southWest"]);
  assert.equal(hits(engine, "The void").length, 0);
  assert.equal(state(engine).phase, "curses");
  assert.equal(engine.getEncounterOutcome().phase, "active");
  // inferred: the final bridge falls on "End..." and is gone before the first curse cycle.
  assert.equal(VOID(engine).obliterating, null);
  assert.ok(VOID(engine).rocks.every((rock) => rock.fallingAt === engine.worldState.tick));
  const lastRock = [31, 31]; // OBS: south arm, next to the surviving island
  walkUntil(engine, (e) => state(e).curse.cycleTick === 0, 6, lastRock);
  assert.deepEqual(VOID(engine).rocks, []);
  assert.ok(!engine.encounter.refineArenaConfig(engine.encounter.getArenaConfig()).walkableTiles.has(lastRock.join()));
  walk(engine, 10, lastRock);
  assert.equal(islandOf(engine.player().position), "southEast");
  assert.ok(engine.encounter.curse.allowed(engine.player().position));

  const practice = fight({ seed: 3, startAt: "curses" });
  until(practice, (e) => state(e).curse.active, 5);
  assert.deepEqual(boss(practice).formulaStats, boss(engine).formulaStats);
  for (const fight of [engine, practice]) {
    assert.equal(defence(fight), 166);
    drainFully(fight);
    assert.equal(defence(fight), 150);
  }
}
{
  // OBS (REC: 4 raids, to the tick): the island's marks. They appear 11 ticks after the arms fall, stand from the next
  // tick, flash on the tick of his Obliteration line and go; the next island's appear 5 ticks after the ruin comes; none
  // on the last island.
  const engine = fight({ seed: 3 });
  toVoid(engine, [34, 46]);
  const seen = [];
  const record = (e) => {
    const { marks, obliterating } = VOID(e);
    const last = seen[seen.length - 1];
    const now = e.worldState.tick;
    if (obliterating && !seen.some((entry) => entry.line === obliterating.quadrant)) seen.push({ line: obliterating.quadrant, at: now });
    const key = marks ? `${marks.island} ${marks.stage} ${marks.startTick}` : null;
    if ((last?.key ?? null) !== key) seen.push({ key, at: now });
  };
  const step = (tile) => {
    tick(engine, typeof tile === "function" ? tile(engine) : tile);
    record(engine);
  };
  const stepUntil = (done, limit, tile) => {
    for (let i = 0; i < limit && !done(engine); i++) step(tile);
  };
  stepUntil((e) => VOID(e).quadrant !== null && VOID(e).marks?.stage === "stand", 20, [34, 46]);
  const splitAt = VOID(engine).splitAt;
  for (const [hp, next] of [[3900, [27, 50]], [2600, [21, 36]], [1300, [35, 32]]]) {
    stepUntil((e) => VOID(e).marks?.stage === "stand", 12, (e) => e.player().position);
    boss(engine).vitals = { ...boss(engine).vitals, hp };
    stepUntil((e) => VOID(e).obliterating !== null, 40, (e) => e.player().position);
    stepUntil((e) => state(e).phase === "curses" || VOID(e).obliterating === null, 30, (e) => nextClick(e.player().position, next));
  }
  stepUntil((e) => state(e).phase === "curses", 6, (e) => e.player().position);
  stepUntil(() => false, 10, (e) => e.player().position);
  const { destroyedAt } = VOID(engine);
  const lines = Object.fromEntries(seen.filter((entry) => entry.line).map(({ line, at }) => [line, at]));
  assert.deepEqual(seen.filter((entry) => !entry.line).map(({ key, at }) => [key, at]), [
    [`northEast appear ${splitAt + 11}`, splitAt + 11],
    [`northEast stand ${splitAt + 12}`, splitAt + 12],
    [`northEast flash ${lines.northEast}`, lines.northEast],
    [null, lines.northEast + 1],
    [`northWest appear ${destroyedAt.northEast + 5}`, destroyedAt.northEast + 5],
    [`northWest stand ${destroyedAt.northEast + 6}`, destroyedAt.northEast + 6],
    [`northWest flash ${lines.northWest}`, lines.northWest],
    [null, lines.northWest + 1],
    [`southWest appear ${destroyedAt.northWest + 5}`, destroyedAt.northWest + 5],
    [`southWest stand ${destroyedAt.northWest + 6}`, destroyedAt.northWest + 6],
    [`southWest flash ${lines.southWest}`, lines.southWest],
    [null, lines.southWest + 1],
  ]);
}
{
  // OBS (REC, 6 of 6): the sword's glow (4304) on the middle tile every 3 ticks, 1 after the start on its beat, until
  // "This... is enough..."; and on him as each crack strikes, 4260.
  const engine = fight();
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const graphics = (e) => e.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.graphics ?? []);
  const glows = [];
  let strikes = 0;
  let onHim = 0;
  const watch = (e) => {
    const now = graphics(e);
    if (now.some(({ spotAnimId, target }) => spotAnimId === 4304 && target?.position?.[0] === 31 && target?.position?.[1] === 41)) glows.push(e.worldState.tick);
    strikes += e.getLastTickEvents().filter((event) => event.type === "ocellus_crack").length;
    onHim += now.filter(({ spotAnimId }) => spotAnimId === 4260).length;
  };
  for (let i = 0; i < 80; i++) {
    tick(engine);
    watch(engine);
  }
  assert.ok(glows.length >= 25);
  assert.ok(glows.every((at, i) => at % 3 === 2 && (i === 0 || at - glows[i - 1] === 3)), JSON.stringify(glows));
  assert.ok(strikes >= 7);
  assert.equal(onHim, strikes);
  // None once the sword goes.
  assert.ok(toBlade(engine));
  until(engine, (e) => state(e).blade.sword === null && state(e).blade.came, 200);
  glows.length = 0;
  for (let i = 0; i < 9; i++) {
    tick(engine);
    watch(engine);
  }
  assert.deepEqual(glows, []);
}
{
  // OBS (REC, 6 of 6, to the tick): the tick before each of the Blade's three discharges (33, 70 and 101 ticks after it
  // comes, the last on "This... is enough..."), the room's middle sounds: 4428, and 444 a tick later. With the first
  // two, 4305 on him; the damage reaches him the tick after.
  const engine = fight();
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  assert.ok(toBlade(engine));
  until(engine, (e) => Boolean(e.worldState.actors.get(BLADE)), 20);
  const came = engine.worldState.tick;
  const sounds = [];
  const shown = [];
  while (state(engine).phase === "blade") {
    tick(engine);
    const at = engine.worldState.tick - came;
    if (engine.getLastTickEvents().some((event) => event.type === "ocellus_blade_discharge")) sounds.push(at);
    if (playedGraphics(engine).some(({ id, on }) => id === 4305 && on === BOSS)) shown.push(at);
  }
  assert.deepEqual(sounds, [33, 70, 101]);
  assert.deepEqual(shown, [33, 70]);
  const played = ocellusAudio.rules.ocellus_blade_discharge.resolve({ tile: [31, 41], tick: 0 });
  assert.deepEqual(played.sound.map(({ id, range, delayCycles }) => [id, range, delayCycles]), [[4428, 15, 0], [444, 10, 30]]);
}
{
  // OBS (REC, 6 of 6, to the tick): the corridor's vines close behind the player as he says "Now... ascension...":
  // 62953 (closing, 15028) on that tick, 62952 (closed, 15029) 3 ticks later; none before (the map's, open), and none
  // once the arms fall (they go with the corridor's end).
  const engine = fight();
  assert.equal(state(engine).vines, null);
  until(engine, (e) => said(e, "Now... ascension..."), 4);
  const started = engine.worldState.tick;
  assert.deepEqual(state(engine).vines, { locId: 62953, seqId: 15028, startTick: started });
  run(engine, 3);
  assert.deepEqual(state(engine).vines, { locId: 62952, seqId: 15029, startTick: started + 3 });
  const third = fight({ startAt: "void" });
  until(third, (e) => VOID(e).split, 10);
  assert.equal(state(third).vines, null);
}
{
  // OBS (REC, 6 of 6, to the tick): the room's sword (62706) is swapped as the Blade comes for 62707, its animation
  // (14873) from the start; 27 ticks later for 62709 (14875); and it goes as he says "This... is enough...".
  const engine = fight();
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  assert.ok(toBlade(engine));
  assert.equal(state(engine).blade.sword, null);
  assert.equal(state(engine).blade.came, false);
  until(engine, (e) => Boolean(e.worldState.actors.get(BLADE)), 20);
  const came = engine.worldState.tick;
  assert.equal(state(engine).blade.came, true);
  assert.deepEqual(state(engine).blade.sword, { locId: 62707, seqId: 14873, startTick: came });
  until(engine, (e) => state(e).blade.sword?.locId === 62709, 30);
  assert.equal(engine.worldState.tick - came, 27);
  assert.deepEqual(state(engine).blade.sword, { locId: 62709, seqId: 14875, startTick: came + 27 });
  until(engine, (e) => state(e).blade.sword === null, 90);
  assert.equal(engine.worldState.tick - came, 101);
  assert.ok(said(engine, "This... is enough..."));
  assert.equal(state(engine).blade.came, true);
  // OBS (REC, 6 of 6): 4388 on the middle tile a tick after, and 4345 on him (at height 154) as his third form comes,
  // 8 ticks after.
  assert.equal(state(engine).blade.portalsClosing, null);
  tick(engine);
  assert.ok(playedGraphics(engine).some(({ id, on }) => id === 4388 && on === "31,41"));
  // OBS (REC, 6 of 6): every portal closing (14831) from 2 ticks after the line.
  assert.equal(state(engine).blade.portalsClosing, null);
  tick(engine);
  assert.equal(state(engine).blade.portalsClosing, came + 103);
  until(engine, (e) => state(e).phase === "void", 10);
  assert.equal(engine.worldState.tick - came, 109);
  const ended = state(engine).blade;
  assert.equal(ended.active, false);
  assert.equal(ended.portalsPlaced, false);
  assert.equal(ended.portalsClosing, null);
  assert.equal(ended.quadrant, null);
  assert.equal(ended.nextLanes, null);
  assert.equal(ended.sword, null);
  assert.ok(playedGraphics(engine).some(({ id, on, height }) => id === 4345 && on === BOSS && height === 154));
}
{
  // The practice choice: from his second phase, or his third (the player put on the nearest island as the arms fall).
  const blade = fight({ startAt: "blade" });
  walk(blade, 2, (e) => e.player().position);
  assert.equal(state(blade).phase, "blade");
  assert.equal(boss(blade).npcTypeId, 16675);
  const third = fight({ startAt: "void" });
  walkUntil(third, (e) => VOID(e).quadrant !== null, 10, (e) => e.player().position);
  assert.equal(state(third).phase, "void");
  assert.equal(boss(third).npcTypeId, 16677);
  assert.deepEqual(boss(third).vitals, { hp: 5250, maxHp: 5250 });
  assert.ok(islandOf(third.player().position));
}

// --- his third phase's specials ------------------------------------------------------------------------------------------
{
  // OBS (REC: 40 swings): Insolence's band runs from his middle through the player, out to the island's edge.
  const rel = (pos, rings) => rings.flat().map(([x, y]) => `${x - pos[0]},${y - pos[1]}`).sort().join(" ");
  assert.equal(rel([24, 46], insolenceTiles([24, 46], [24, 45], "northWest")), "-1,-1 -1,-2 -1,-3 -2,-3 0,-1 0,-2 0,-3 1,-1");
  assert.equal(rel([24, 46], insolenceTiles([24, 46], [27, 48], "northWest")), "3,1 3,2 3,3 4,2 4,3 5,2 5,3 5,4");
}
// OBS: the bind follows the Spin line by three ticks. Inferred solo escape and expiry.
for (const outcome of ["kill", "expire", "charge"]) {
  // Use the encounter's crossbows for the escape. A Twisted bow scales poorly
  // against the vine's provisional zero Magic level.
  const engine = fight({ seed: 4, startAt: "void", equipment: loadouts.max.equipment, ammo: loadouts.max.supplies.equippedAmmo?.id });
  until(engine, (e) => VOID(e).special === "spin");
  until(engine, (e) => VOID(e).special === null);
  const line = engine.worldState.tick;
  until(engine, (e) => VOID(e).vine, 3);
  assert.equal(engine.worldState.tick - line, 3);
  const { id, expires } = VOID(engine).vine;
  const vine = engine.worldState.actors.get(id);
  assert.equal(vine.npcTypeId, 16681); // CACHE
  assert.equal(vine.vitals.hp, 44); // WIKI
  assert.equal(vine.formulaStats.elementalWeakness, null);
  assert.equal(vine.formulaStats.levels.defence, 0); // inferred
  assert.ok(played.has(4290)); // CACHE: entangle start
  const home = [...engine.player().position];
  const step = [home[0] - 1, home[1]];
  tick(engine, step);
  assert.deepEqual(engine.player().position, home);
  if (outcome === "kill") engine.injectAction({ type: "attackTarget", targetId: id });
  if (outcome === "charge") boss(engine).vitals.hp = 3900; // inferred test threshold
  until(engine, (e) => !VOID(e).vine, 30);
  assert.equal(engine.worldState.actors.has(id), false);
  assert.ok(played.has(4292)); // CACHE: entangle end
  if (outcome === "expire") {
    assert.ok(played.has(4291)); // CACHE: entangle idle
    assert.equal(engine.worldState.tick, expires);
  } else assert.ok(engine.worldState.tick < expires, outcome);
  tick(engine, step);
  assert.deepEqual(engine.player().position, step);
  if (outcome !== "charge") until(engine, (e) => e.worldState.tick > expires);
  assert.deepEqual(hits(engine, "Void Vine").map((hit) => hit.baseDamage), outcome === "expire" ? [50] : []);
}
// OBS south crossing. A rock click can trigger either an approach or a direct leap.
for (const atLanding of [false, true]) {
  const engine = fight({ seed: 4, startAt: "void" });
  until(engine, (e) => VOID(e).quadrant !== null);
  const rock = [31, 37];
  if (atLanding) walkUntil(engine, (e) => e.player().position[1] === 37, 10, [29, 37]);
  until(engine, (e) => VOID(e).vine, 80);
  const home = [...engine.player().position];
  const { expires } = VOID(engine).vine;
  while (engine.worldState.tick < expires - 1) {
    tick(engine, rock);
    assert.deepEqual(engine.player().position, home);
  }
  tick(engine);
  assert.ok(!VOID(engine).vine);
  tick(engine, rock);
  assert.notDeepEqual(engine.player().position, home);
  assert.deepEqual(hits(engine, "Void Vine").map((hit) => hit.baseDamage), [50]);
}
{
  const engine = fight({ seed: 4, startAt: "void" });
  until(engine, (e) => VOID(e).quadrant !== null);
  const dest = [35, 32];
  walkUntil(engine, (e) => islandOf(e.player().position) === "southEast", 15, (e) => nextClick(e.player().position, dest));
  until(engine, (e) => VOID(e).special === "spin" && VOID(e).specialTick === 2);
  engine.injectAction({ type: "protectionPrayer", prayer: "ProtectMelee" });
  run(engine, 12);
  assert.equal(engine.player().activePrayer, "ProtectMelee");
  assert.equal(hits(engine, "Void Spin").length, 0);
  assert.ok(!VOID(engine).vine);
  until(engine, (e) => VOID(e).special === "untether" && VOID(e).specialTick === 31);
  // Inferred: targeted magic follows the player across islands, the ground eruption does not.
  assert.equal(hits(engine, "Untether").length, 4);
  assert.equal(hits(engine, "Void eruption").length, 0);
}

// From his third phase's start, beside him on his south side, praying as `pray` says each tick, until his first special
// of a name has run its course; the hits taken, and the ticks of each prayer change.
const specialFight = (name, pray, { stand = null, seed = 4, limit = 400 } = {}) => {
  const engine = fight({ seed, startAt: "void" });
  walkUntil(engine, (e) => VOID(e).quadrant !== null, 12, (e) => e.player().position);
  const from = engine.worldState.tick;
  let seen = false;
  let started = null;
  for (let i = 0; i < limit; i++) {
    const v = VOID(engine);
    if (v.special === name && v.specialTick !== null) {
      seen = true;
      started ??= engine.worldState.tick - v.specialTick;
    }
    if (seen && v.special !== name) break;
    if (seen && v.specialTick > 40) break;
    const want = pray(engine, seen ? v.specialTick : null);
    if (want !== undefined && engine.player().activePrayer !== want) engine.injectAction({ type: "protectionPrayer", prayer: want ?? engine.player().activePrayer });
    const at = boss(engine).position;
    tick(engine, stand ? stand(engine, seen ? v.specialTick : null) : [at[0] + 1, at[1] - 1]);
  }
  assert.ok(seen, "no " + name);
  assert.equal(VOID(engine).special, null, name);
  assert.equal(VOID(engine).specialTick, null, name);
  return { engine, hits: (source) => hits(engine, source, from), started };
};
{
  // OBS (REC, 16 of 18, to the tick): as his first Void Spin with a count of quadrants destroyed ends (9 ticks in with
  // none), one of three lines; his next Spin says nothing.
  const engine = fight({ seed: 4, startAt: "void" });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const spins = [];
  const said = [];
  for (let i = 0; i < 600 && spins.length < 2; i++) {
    tick(engine);
    const v = VOID(engine);
    if (v.special === "spin" && v.specialTick === 0) spins.push(engine.worldState.tick);
    for (const event of engine.getLastTickEvents()) if (event.type === "overhead_text") said.push([engine.worldState.tick, event.overheadText]);
  }
  assert.equal(spins.length, 2);
  const spinLines = said.filter(([, text]) => ["Await... the void...", "Your panic... is futile...", "The void... will take you..."].includes(text));
  assert.deepEqual(spinLines.map(([at]) => at), [spins[0] + 9], JSON.stringify(said));
}
{
  // Void Spin in his first quadrant: Protect from Melee for the spin, the overhead down the tick before his explosion
  // (5 ticks in) and up on it: nothing. Kept up: the explosion hits and the prayer is taken down.
  const flicked = specialFight("spin", (e, t) => (t === 3 ? null : "ProtectMelee"));
  assert.equal(flicked.hits("Void Spin").filter(({ effectiveDamage }) => effectiveDamage > 0).length, 0);
  let down = false;
  const rubbleTicks = [];
  const severed = [];
  const kept = specialFight("spin", (e, t) => {
    if (t === 5 && e.player().activePrayer === null) down = true;
    // OBS (REC, 3 of 3): "Ocellus disrupts your concentration, severing your prayer!", in red, as it is taken down.
    for (const event of e.getLastTickEvents()) if (event.type === "game_message" && event.segments[0].text.startsWith("Ocellus disrupts")) severed.push([t, event.segments[0].color]);
    // OBS (REC, 6 raids): the rubble's sound (12619, range 1) on its tile with its graphic.
    const fell = playedGraphics(e).filter(({ id }) => id === 4346).map(({ on }) => on);
    const heard = e.getLastTickEvents().filter((event) => event.type === "ocellus_rubble").map((event) => event.tile.join());
    if (fell.length || heard.length) rubbleTicks.push([fell, heard]);
    return t !== null && t >= 4 && t <= 5 ? undefined : "ProtectMelee";
  });
  const spin = kept.hits("Void Spin").filter(({ effectiveDamage }) => effectiveDamage > 0);
  assert.equal(spin.length, 1);
  assert.ok(spin[0].effectiveDamage >= 14 && spin[0].effectiveDamage <= 27);
  assert.equal(spin[0].tick - kept.started, 5);
  assert.ok(down);
  assert.equal(severed.length, 1, JSON.stringify(severed));
  assert.equal(severed[0][1], "#ff3045");
  // Rubble falls on the player's tile 3 ticks in and lands 5 later: standing there, a hit of 14 to 20, then debris.
  const rubble = kept.hits("Rubble");
  assert.ok(rubble.length === 1 && rubble[0].effectiveDamage >= 14 && rubble[0].effectiveDamage <= 20, JSON.stringify(rubble));
  assert.equal(rubble[0].tick - kept.started, 8);
  assert.ok(rubbleTicks.length >= 1 && rubbleTicks.every(([fell, heard]) => fell.length > 0 && JSON.stringify(fell) === JSON.stringify(heard)), JSON.stringify(rubbleTicks));
  assert.deepEqual(ocellusAudio.rules.ocellus_rubble.resolve({ tile: [24, 45], tick: 0 }).sound.map(({ id, range }) => [id, range]), [[12619, 1]]);
}
{
  // Untether: off his footprint as the ground erupts (29 ticks in): 34 to 40. Under him then, and out on the tick of
  // the eruption: nothing. Melee does not reach him as he floats.
  const outside = specialFight("untether", () => "ProtectMagic", { limit: 600 });
  const erupted = outside.hits("Void eruption");
  assert.equal(erupted.length, 1);
  assert.ok(erupted[0].effectiveDamage >= 34 && erupted[0].effectiveDamage <= 40);
  assert.equal(erupted[0].tick - outside.started, 29);
  assert.ok(outside.hits("Untether").every(({ effectiveDamage }) => effectiveDamage === 0)); // Protect from Magic
  let immune = false;
  const poses = [];
  const casts = [];
  const under = specialFight("untether", (e, t) => {
    if (t !== null) poses[t] = state(e).bossPose;
    const onPlayer = playedGraphics(e).filter(({ on }) => on === "player").map(({ id }) => id);
    if (onPlayer.includes(4293) || onPlayer.includes(4298)) casts.push([onPlayer.includes(4293), onPlayer.includes(4298)]);
    if (t === 10) immune = e.encounter.getEngineRules().isPlayerAttackProtected("melee", boss(e));
    return "ProtectMagic";
  }, { limit: 600, stand: (e, t) => {
    const at = boss(e).position;
    // In on the clicks for ticks 21 to 28, out on the click for 29 (the snapshot is a tick behind the step it decides).
    return t !== null && t >= 20 && t < 28 ? [at[0] + 1, at[1] + 1] : [at[0] + 1, at[1] - 1];
  } });
  assert.ok(immune);
  // OBS (REC): his stance and walk 14858 from the cast to the tick after his slam (30 ticks), so he stays up.
  assert.ok(poses.slice(0, 30).every((pose) => pose === "untetherFloat"), JSON.stringify(poses));
  assert.equal(poses[30], null);
  assert.equal(under.hits("Void eruption").length, 0);
  assert.equal(under.hits("Untether").filter(({ effectiveDamage }) => effectiveDamage > 0).length, 0);
  // OBS (REC, 7 Untethers in 3 raids): his four casts at the player, each 4293 and 4298 on the same tick.
  assert.deepEqual(casts, [[true, true], [true, true], [true, true], [true, true]]);
}
{
  // Insolence: three swings at the player; standing still in the band, 35 to 45, and its cracks hurt 6 to 7 a tick.
  const still = specialFight("insolence", () => "ProtectMelee", { limit: 900 });
  const struck = still.hits("Insolence");
  assert.ok(struck.length >= 1);
  assert.ok(struck.every(({ effectiveDamage }) => effectiveDamage >= 35 && effectiveDamage <= 45));
  assert.equal(struck[0].tick - still.started, 5);
  const cracked = still.hits("Insolence's crack");
  assert.ok(cracked.length >= 1 && cracked.every(({ effectiveDamage }) => effectiveDamage >= 6 && effectiveDamage <= 7));
}

// --- his fourth phase: Ancient Curses --------------------------------------------------------------------------------
const CURSE = (engine) => state(engine).curse;
// From the practice start at his fourth phase: the player on the last quadrant, south-west of him.
const toCurses = (seed = 3) => {
  const engine = fight({ seed, startAt: "curses" });
  walkUntil(engine, (e) => CURSE(e).active, 4, (e) => e.player().position);
  return engine;
};
{
  const engine = toCurses();
  assert.equal(state(engine).phase, "curses");
  assert.equal(VOID(engine).quadrant, "southEast");
  assert.deepEqual(boss(engine).position, [36, 34]);
  // WIKI: Defence 166, ranged and magic defence +100.
  assert.equal(boss(engine).formulaStats.levels.defence, 166);
  assert.equal(boss(engine).formulaStats.defensive.rangedStandard, 100);
  // OBS (REC, 6 of 6): the cycle starts 3 ticks after "End...": he floats with Deflect Melee, and the ring beside him
  // is void.
  walkUntil(engine, (e) => CURSE(e).cycleTick === 0, 6, (e) => e.player().position);
  assert.equal(CURSE(engine).deflect, "melee");
  assert.equal(CURSE(engine).ring, "inner");
  assert.equal(state(engine).bossPose, "curseHover"); // OBS (REC): his stance and walk as he floats
  const rules = engine.encounter.getEngineRules();
  const before = boss(engine).vitals.hp;
  // Deflect Melee: a melee hit on him is turned back on the player.
  assert.equal(rules.playerDamageOnNpc(30, { target: boss(engine), attack: { style: "melee" } }), 0);
  assert.equal(rules.playerDamageOnNpc(30, { target: boss(engine), attack: { style: "range" } }), 30);
  walk(engine, 1, (e) => e.player().position);
  assert.ok(hits(engine, "Deflect").some(({ effectiveDamage }) => effectiveDamage === 30));
  assert.equal(boss(engine).vitals.hp, before);
  // Soul Siphon 3 ticks in: half the player's hitpoints, into a fragment on the far side of him; walking onto it gives
  // them back.
  const hp = engine.player().vitals.hp;
  walkUntil(engine, (e) => CURSE(e).fragment !== null, 6, (e) => e.player().position);
  // OBS (REC, 6 of 6): on him a tick after the cycle's first siphon, 4316.
  assert.ok(playedGraphics(engine).some(({ id, on }) => id === 4316 && on === BOSS));
  const { fragment } = CURSE(engine);
  assert.equal(fragment.amount, Math.floor(hp / 2));
  assert.ok(Math.max(Math.abs(fragment.tile[0] - 37), Math.abs(fragment.tile[1] - 35)) >= 3); // 2 or more off his edge
  walkUntil(engine, (e) => CURSE(e).fragment === null, 30, () => fragment.tile);
  assert.equal(engine.player().vitals.hp, hp);
  // OBS (REC: the heal splat's tick): on the player as he takes them back, 4314.
  assert.ok(playedGraphics(engine).some(({ id, on }) => id === 4314 && on === "player"));
  assert.equal(boss(engine).vitals.hp, before);
}
{
  // OBS: take a fragment on the tick after standing on it. The second siphon can
  // mirror the centre onto itself, or a run can reach the opposite tile on the cast.
  for (const [from, to] of [[[37, 35], [37, 35]], [[36, 35], [38, 35]]]) {
    const engine = toCurses();
    until(engine, (e) => CURSE(e).cycleTick === 26);
    walkUntil(engine, (e) => CURSE(e).cycleTick === 33, 10, from);
    assert.deepEqual(engine.player().position, from);
    tick(engine, to);
    assert.deepEqual(engine.player().position, to);
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: false });
    const hp = engine.player().vitals.hp;
    tick(engine, to);
    const amount = Math.floor(hp / 2); // WIKI: Soul Siphon takes half
    assert.equal(engine.player().vitals.hp, hp - amount);
    assert.deepEqual(CURSE(engine).fragment?.tile, to);
    tick(engine, to);
    assert.equal(CURSE(engine).fragment, null);
    assert.equal(engine.player().vitals.hp, hp);
    assert.deepEqual(engine.getLastTickEvents().filter((v) => v.hitsplatType === "heal" && v.targetId === "player").map((v) => v.amount), [amount]);
  }
}
{
  // The void chains: six, 2 ticks apart; standing still, each hits 14 to 16; stepping each tick, none.
  const chained = (moving) => {
    const engine = toCurses();
    walkUntil(engine, (e) => CURSE(e).cycleTick === 6, 12, (e) => e.player().position);
    let flip = false;
    walk(engine, 18, (e) => {
      if (!moving) return e.player().position;
      flip = !flip;
      return flip ? [33, 30] : [33, 31];
    });
    return hits(engine, "Void chain");
  };
  const still = chained(false);
  assert.equal(still.length, 6);
  assert.ok(still.every(({ effectiveDamage }) => effectiveDamage >= 14 && effectiveDamage <= 16));
  assert.equal(chained(true).length, 0);
}
{
  // Inferred: dodge one tile on the crash to cut three ticks from the
  // current attack, never the next one. OBS: first crash at cycle tick 9.
  for (const [steps, attacking] of [[0, true], [1, true], [2, true], [1, false]]) {
    const engine = toCurses();
    until(engine, (e) => CURSE(e).cycleTick === 7);
    if (attacking) engine.injectAction({ type: "attackTarget", targetId: BOSS });
    tick(engine);
    const player = engine.player();
    const ready = engine.getPlayerNextAttackTick(player.id);
    if (attacking) assert.equal(ready, engine.worldState.tick + 5); // WIKI: twisted bow on Rapid
    player.attackTarget = null;
    const [x, y] = player.position;
    tick(engine, [x, y + steps]);
    assert.deepEqual(player.position, [x, y + steps]);
    tick(engine);
    assert.equal(hits(engine, "Void chain").length, steps === 0 ? 1 : 0);
    assert.equal(engine.getPlayerNextAttackTick(player.id), attacking && steps === 1 ? ready - 3 : ready);
    if (!attacking) {
      engine.injectAction({ type: "attackTarget", targetId: BOSS });
      tick(engine);
      assert.equal(engine.getPlayerNextAttackTick(player.id), engine.worldState.tick + 5);
    }
  }
}
{
  // The Void Blast 24 ticks in, hitting 5 later: through the right prayer 5 to 10, and he is not healed; without it,
  // 40 to 60, and he heals what it dealt.
  const blasted = (pray) => {
    const engine = toCurses();
    walkUntil(engine, (e) => CURSE(e).blast !== null, 40, (e) => e.player().position);
    const { style } = CURSE(engine).blast;
    const prayer = { melee: "ProtectMelee", magic: "ProtectMagic", range: "ProtectRange" }[style];
    if (pray) engine.injectAction({ type: "protectionPrayer", prayer });
    const hp = boss(engine).vitals.hp;
    walkUntil(engine, (e) => CURSE(e).blast === null, 8, (e) => e.player().position);
    walk(engine, 1, (e) => e.player().position);
    return { hit: hits(engine, "Void Blast")[0], healed: boss(engine).vitals.hp - hp };
  };
  const prayed = blasted(true);
  assert.ok(prayed.hit.effectiveDamage >= 5 && prayed.hit.effectiveDamage <= 10);
  assert.equal(prayed.healed, 0);
  const open = blasted(false);
  assert.ok(open.hit.effectiveDamage >= 40 && open.hit.effectiveDamage <= 60);
  assert.equal(open.healed, open.hit.effectiveDamage);
}
{
  // OBS: the first two Rifts expire with the next cycle's first Blast. The
  // Blast can heal only the HP left after both Rift hits (inferred).
  const engine = toCurses();
  until(engine, (e) => CURSE(e).cycleTick === 59);
  until(engine, (e) => CURSE(e).cycleTick === 28);
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: false });
  const before = boss(engine).vitals.hp;
  tick(engine);
  const now = engine.worldState.tick;
  const rifts = hits(engine, "Void Rift", now);
  const [blast] = hits(engine, "Void Blast", now);
  assert.equal(rifts.length, 2);
  assert.equal(blast.hpBefore, rifts[1].hpAfter);
  assert.ok(blast.hpBefore > 0 && blast.hpBefore < blast.effectiveDamage);
  assert.equal(boss(engine).vitals.hp - before, blast.hpBefore);
  assert.deepEqual(engine.getLastTickEvents().filter((v) => v.targetId === BOSS && v.hitsplatType === "heal").map((v) => v.amount), [blast.hpBefore]);
}
{
  // After his first blast: Deflect Ranged, and everything but the ring round him void; the player there is put beside
  // him. The fragment then at the corner opposite his.
  const engine = toCurses();
  walkUntil(engine, (e) => CURSE(e).cycleTick === 31, 40, (e) => e.player().position);
  assert.equal(CURSE(engine).deflect, "range");
  assert.equal(CURSE(engine).ring, "outer");
  const near = (e) => {
    const [x, y] = e.player().position;
    const [bx, by] = boss(e).position;
    return Math.max(Math.max(bx - x, 0, x - bx - 2), Math.max(by - y, 0, y - by - 2));
  };
  assert.ok(near(engine) <= 1);
  walkUntil(engine, (e) => CURSE(e).fragment !== null, 6, (e) => e.player().position);
  const [px, py] = engine.player().position;
  assert.deepEqual(CURSE(engine).fragment.tile, [2 * 37 - px, 2 * 35 - py]);
}
{
  // Every fragment lands where the player can walk: on the last island's floor, and off the void as it is then
  // (beside him in the ring, 2 or more off his edge as he floats). He stays where phase 3 left him, so here by the
  // island's cut south-east corner, the player at the far corner from it.
  const byCut = [36, 33];
  assert.ok([0, 1, 2].every((dx) => [0, 1, 2].every((dy) => isFloor([byCut[0] + dx, byCut[1] + dy]))));
  assert.ok(!isFloor([37, 30])); // the cut, on his far side from the player
  for (const seed of [1, 2, 3, 4]) {
    const engine = fight({ seed, startAt: "curses" });
    walkUntil(engine, (e) => CURSE(e).active, 5, (e) => e.player().position);
    boss(engine).position = [...byCut];
    let seen = 0;
    walk(engine, 130, (e) => {
      const { fragment, ring } = CURSE(e);
      if (fragment && fragment.inTicks === 18) {
        seen++;
        const [bx, by] = boss(e).position;
        const [x, y] = fragment.tile;
        const d = Math.max(Math.max(bx - x, 0, x - bx - 2), Math.max(by - y, 0, y - by - 2));
        assert.ok(isFloor(fragment.tile) && islandOf(fragment.tile) === "southEast", `${seed}: ${fragment.tile}`);
        assert.ok(ring === "outer" ? d <= 1 : d >= 2, `${seed} ${ring}: ${fragment.tile}`);
      }
      if (boss(e).alive) boss(e).vitals = { ...boss(e).vitals, hp: 3000 };
      return ring === "outer" ? e.player().position : [33, 39];
    });
    assert.equal(seen, 5, `${seed}`); // siphons 3 and 34 ticks into each cycle
  }
}
{
  // OBS: end the fight during each chain sequence and while a Blast is charging.
  for (const at of [9, 24, 40, 52]) {
    const engine = toCurses();
    until(engine, (e) => CURSE(e).cycleTick === at);
    assert.ok(CURSE(engine).chain || CURSE(engine).blast);
    engine.setBossHp(0);
    until(engine, (e) => e.getEncounterOutcome().phase === "victory", 24);
    const c = CURSE(engine);
    assert.equal(c.active, false);
    assert.equal(c.chainsLeft, 0);
    for (const key of ["chain", "fragment", "blast", "cycleTick", "deflect", "ring"]) assert.equal(c[key], null, key);
    const arena = engine.encounter.getArenaConfig();
    assert.deepEqual(engine.encounter.refineArenaConfig(arena).walkableTiles, engine.encounter.void.refine(arena).walkableTiles);
    assert.equal(state(engine).bossPose, null);
    assert.equal(VOID(engine).next, null);
  }
}
{
  // His death: the fight ends. With a whip, beside him in the ring (Deflect Ranged then).
  const engine = fight({ seed: 3, startAt: "curses", equipment: { weapon: 4151 }, ammo: null });
  walkUntil(engine, (e) => CURSE(e).cycleTick === 32, 50, (e) => e.player().position);
  walkUntil(engine, (e) => e.getEncounterOutcome().phase === "victory", 40, (e) => {
    if (boss(e).alive) boss(e).vitals = { ...boss(e).vitals, hp: 1 };
    if (boss(e).alive && e.player().attackTarget !== BOSS) e.injectAction({ type: "attackTarget", targetId: BOSS });
    return e.player().position;
  });
}


// --- his void bombs (bombs.js) -------------------------------------------------------------------
{
  // OBS (REC): each quadrant one type, all three once; in his first a wave 84 ticks after he appears; one alone
  // (inferred), on his island 2 to 5 tiles from him.
  const engine = fight({ seed: 4, startAt: "void" });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const bombs = engine.encounter.bombs;
  assert.deepEqual([...bombs.order].sort(), ["augmenter", "rift", "siphon"]);
  bombs.order = ["siphon", "rift", "augmenter"];
  until(engine, (e) => VOID(e).quadrant !== null, 20);
  const appeared = engine.worldState.tick;
  const island = VOID(engine).quadrant;
  until(engine, (e) => state(e).bombs.length > 0, 100);
  assert.equal(engine.worldState.tick - appeared, 84);
  const [bomb] = state(engine).bombs;
  assert.deepEqual({ kind: bomb.kind, island: bomb.island, n: state(engine).bombs.length }, { kind: "siphon", island, n: 1 });
  const npc = engine.worldState.actors.get(bomb.id);
  assert.equal(npc.npcTypeId, 16679);
  assert.equal(npc.vitals.hp, 44);
  assert.equal(islandOf(npc.position), island);
  const b = boss(engine);
  const away = Math.max(Math.max(b.position[0] - npc.position[0], 0, npc.position[0] - (b.position[0] + 2)), Math.max(b.position[1] - npc.position[1], 0, npc.position[1] - (b.position[1] + 2)));
  assert.ok(away >= 2 && away <= 5, String(away));
  assert.ok(engine.getLastTickEvents().some((event) => event.type === "inferno_visual" && event.animations?.some(({ actorId, clipId }) => actorId === bomb.id && clipId === "spawn")));
  tick(engine);
  assert.ok(engine.getLastTickEvents().some((event) => event.type === "ocellus_bomb" && event.sound === "spawn"));
  assert.deepEqual(ocellusAudio.rules.ocellus_bomb.resolve({ sound: "spawn", tile: [1, 2] }).sound.map(({ id, range }) => [id, range]), [[12643, 7]]);
  // OBS (REC, 19 Siphons): from 4 ticks, every 4, its shot at Ocellus (4303), and he heals 12 or 14.
  b.vitals = { ...b.vitals, hp: b.vitals.hp - 200 };
  const heals = [];
  for (let i = 0; i < 11; i++) {
    const before = b.vitals.hp;
    tick(engine);
    if (b.vitals.hp > before) heals.push([state(engine).bombs[0].age, b.vitals.hp - before]);
  }
  assert.deepEqual(heals.map(([age]) => age), [4, 8, 12]);
  assert.ok(heals.every(([, amount]) => amount === 12 || amount === 14), JSON.stringify(heals));
  // WIKI: not destroyed in 30 ticks, it explodes, its damage its hitpoints left (inferred): 44 on the player.
  const from = engine.worldState.tick;
  until(engine, (e) => state(e).bombs.length === 0 || state(e).bombs[0].dying, 30);
  assert.equal(engine.worldState.tick - from + 12, 30);
  tick(engine);
  assert.deepEqual(hits(engine, "Void Siphon", from).map(({ baseDamage, attackType }) => [baseDamage, attackType]), [[44, "typeless"]]);
  assert.equal(hits(engine, "Void Siphon", from).length, 1);
}
{
  // WIKI: the sweep deals 12–18 to each bomb in its band, once per swing.
  const engine = fight({ seed: 4, startAt: "void" });
  until(engine, (e) => VOID(e).quadrant !== null);
  const { bombs, context } = engine.encounter;
  for (const kind of ["siphon", "augmenter", "rift"]) bombs.spawn(context, kind, VOID(engine).quadrant);
  const [siphon, augmenter, rift] = bombs.bombs.map(({ id }) => context.world.getNpc(id));
  const player = engine.player();
  player.vitals.hp = 50;
  siphon.vitals.hp = 1;
  bombs.sweep(context, [siphon.position, augmenter.position, augmenter.position]);
  assert.equal(siphon.vitals.hp, 0);
  assert.equal(siphon.alive, false);
  assert.equal(player.vitals.hp, 50);
  assert.ok(augmenter.vitals.hp >= 26 && augmenter.vitals.hp <= 32);
  assert.equal(rift.vitals.hp, 44);
  run(engine, 3);
  assert.ok(!engine.worldState.actors.has(siphon.id));
}
{
  // WIKI: an intercepted shot heals the player for 6 instead of healing Ocellus.
  const engine = fight({ seed: 4, startAt: "void" });
  until(engine, (e) => VOID(e).quadrant !== null);
  const { bombs, context } = engine.encounter;
  bombs.spawn(context, "siphon", VOID(engine).quadrant);
  const npc = context.world.getNpc(bombs.bombs[0].id);
  const player = engine.player();
  const b = boss(engine);
  const [x, y] = b.position;
  b.vitals.hp -= 100;
  const before = b.vitals.hp;
  for (const dy of [0, 4]) {
    npc.position = [x + 5, y + 1 + dy];
    player.position = [x + 3, y + 1 + dy / 2];
    player.vitals.hp = 50;
    bombs.siphon(context, npc);
    assert.equal(player.vitals.hp, 56);
    assert.equal(b.vitals.hp, before);
    player.vitals.hp = player.vitals.maxHp;
    bombs.siphon(context, npc);
    assert.equal(b.vitals.hp, before);
    assert.equal(player.vitals.hp, player.vitals.maxHp);
  }
  player.position = [x + 3, y + 2];
  bombs.siphon(context, npc);
  assert.ok([12, 14].includes(b.vitals.hp - before));
}
{
  // WIKI: killed, its gift: the Augmenter's boost, the Siphon's 22 hitpoints, the Rift's attack at once; max hits by its
  // style (the twisted bow is ranged: the Rift's and the Siphon's, not the Augmenter's). OBS (REC): its death a tick on,
  // gone 3 ticks after it dies.
  const engine = fight({ seed: 4, startAt: "void" });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const bombs = engine.encounter.bombs;
  for (const kind of ["augmenter", "siphon", "rift"]) {
    bombs.order = [kind, kind, kind];
    bombs.wave = null;
    until(engine, (e) => VOID(e).quadrant !== null, 20);
    bombs.spawn(engine.encounter.context, kind, VOID(engine).quadrant);
    const { id } = bombs.bombs.at(-1);
    const player = engine.player();
    player.attackTarget = id;
    assert.equal(bombs.maxHitOn(player, engine.worldState), kind !== "augmenter", kind);
    player.attackTarget = null;
    const npc = engine.worldState.actors.get(id);
    // WIKI DPS calculator: the Siphon has no elemental weakness.
    assert.deepEqual(npc.formulaStats.elementalWeakness, kind === "siphon" ? null : { element: "earth", percent: 75 });
    player.vitals = { ...player.vitals, hp: 50 };
    const before = { attack: player.stats.attack.current, ranged: player.stats.ranged.current };
    let died = null;
    for (let i = 0; i < 40 && died === null; i++) {
      npc.vitals = { ...npc.vitals, hp: Math.min(npc.vitals.hp, 1) };
      if (engine.player().attackTarget !== id && npc.alive) engine.injectAction({ type: "attackTarget", targetId: id });
      tick(engine);
      if (!npc.alive) died = engine.worldState.tick;
    }
    assert.ok(died !== null, kind + " never died");
    tick(engine);
    assert.ok(engine.getLastTickEvents().some((event) => event.type === "inferno_visual" && event.animations?.some(({ actorId, clipId }) => actorId === id && clipId === "death")), kind);
    tick(engine);
    tick(engine);
    assert.equal(engine.worldState.actors.has(id), false, kind);
    assert.equal(engine.worldState.tick - died, 3);
    if (kind === "augmenter") assert.deepEqual([player.stats.attack.current, player.stats.ranged.current], [Math.max(before.attack, player.stats.attack.max + 5 + Math.floor(player.stats.attack.max * 0.15)), Math.max(before.ranged, player.stats.ranged.max + 4 + Math.floor(player.stats.ranged.max * 0.1))]);
    if (kind === "siphon") assert.ok(player.vitals.hp >= 72, String(player.vitals.hp));
    if (kind === "rift") {
      // WIKI: a Rift resets the current cooldown. Waiting cannot bank another attack.
      assert.ok(engine.getPlayerNextAttackTick(player.id) <= died);
      run(engine, 6);
      engine.injectAction({ type: "attackTarget", targetId: BOSS });
      tick(engine);
      const next = engine.getPlayerNextAttackTick(player.id);
      assert.ok(next > engine.worldState.tick + 1);
      tick(engine);
      assert.equal(engine.getPlayerNextAttackTick(player.id), next);
      assert.ok(!engine.getLastTickEvents().some((event) => event.type === "attack_started" && event.sourceId === player.id));
    }
  }
}
{
  // OBS (REC, 6 of 6): in his fourth phase, on the last tick of each 60-tick cycle, Void Rifts: two, then three.
  const engine = fight({ seed: 4, startAt: "curses" });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const waves = [];
  for (let i = 0; i < 160 && waves.length < 2; i++) {
    const before = new Set(state(engine).bombs.map(({ id }) => id));
    tick(engine);
    const fresh = state(engine).bombs.filter(({ id }) => !before.has(id));
    if (fresh.length) waves.push([state(engine).curse.cycleTick, fresh.length, fresh.every(({ kind }) => kind === "rift")]);
    for (const each of state(engine).bombs) if (!each.dying) engine.encounter.bombs.remove(engine.encounter.context, engine.encounter.bombs.bombs.find(({ id }) => id === each.id));
  }
  assert.deepEqual(waves, [[59, 2, true], [59, 3, true]]);
}

// --- the censers (censers.js) ------------------------------------------------------------------
{
  // CACHE, OBS (REC): one in each corner, ready with "Interact"; which stands where differs by fight.
  const engine = fight();
  const placed = state(engine).censers;
  assert.deepEqual(placed.map(({ tile }) => tile.join()).sort(), ["20,30", "20,52", "42,30", "42,52"]);
  assert.deepEqual(placed.map(({ god }) => god).sort(), ["ancient", "armadyl", "bandos", "saradomin"]);
  assert.ok(placed.every(({ menu, seqId }) => menu?.actions[0] === "Interact" && seqId === -1));
  assert.ok(new Set([1, 2, 3, 4, 5, 6].map((seed) => state(fight({ seed })).censers.map(({ god }) => god).join())).size > 1);
  until(engine, (e) => state(e).phase !== "dormant", 10);
  engine.encounter.censers.corners = { northEast: "saradomin", northWest: "ancient", southWest: "bandos", southEast: "armadyl" };
  const walkTo = (to, limit = 40) => {
    for (let i = 0; i < limit && engine.player().position.join() !== to.join(); i++) tick(engine, to);
    assert.deepEqual(engine.player().position, to);
  };
  const censer = (quadrant) => state(engine).censers.find((each) => each.quadrant === quadrant);
  // WIKI: from anywhere in its quadrant; the player stops there (OBS (REC): none within 3 tiles of it).
  walkTo([36, 46]);
  const player = engine.player();
  player.vitals = { ...player.vitals, hp: 30 };
  player.prayerState.points = 10;
  tick(engine, [42, 52]);
  const used = engine.worldState.tick;
  assert.deepEqual(player.position, [36, 46]);
  assert.deepEqual(censer("northEast"), { quadrant: "northEast", god: "saradomin", tile: [42, 52], locId: 62699, seqId: 14835, startTick: censer("northEast").startTick, menu: null });
  // OBS (REC, 21 of 21): a tick later its message, its graphic on the player and its sound; 40 hitpoints and 40 prayer.
  tick(engine, [42, 52]);
  const events = engine.getLastTickEvents();
  assert.ok(events.some((event) => event.type === "game_message" && event.segments[0].text === "The Saradomin Censer refreshes you!"));
  assert.ok(events.some((event) => event.type === "ocellus_censer" && event.god === "saradomin"));
  assert.ok(playedGraphics(engine).some(({ id, on }) => id === 4343 && on === player.id));
  assert.deepEqual(ocellusAudio.rules.ocellus_censer.resolve({ god: "saradomin" }).sound.map(({ id }) => id), [166]);
  assert.equal(player.vitals.hp, 70);
  assert.equal(player.prayerState.points, Math.min(player.prayerState.maxPoints, 50));
  // Its spent form 3 ticks after the use; the player held while the click stays on it.
  const usedAt = censer("northEast").startTick;
  tick(engine, [42, 52]);
  assert.equal(censer("northEast").locId, 62699);
  tick(engine, [42, 52]);
  assert.equal(engine.worldState.tick - used, 3);
  assert.deepEqual(censer("northEast"), { quadrant: "northEast", god: "saradomin", tile: [42, 52], locId: 62700, seqId: 14835, startTick: usedAt + 3, menu: null });
  assert.deepEqual(player.position, [36, 46]);
  // Used once: the other three still ready.
  assert.equal(state(engine).censers.filter(({ menu }) => menu !== null).length, 3);
  // From another quadrant: the player walks toward it and uses it as he comes into its quadrant.
  player.specialAttack.energy = 20;
  let usedFrom = null;
  for (let i = 0; i < 20 && usedFrom === null; i++) {
    tick(engine, [20, 52]);
    if (censer("northWest").menu === null) usedFrom = [...engine.player().position];
  }
  assert.ok(usedFrom && usedFrom[0] < 31 && usedFrom[1] > 41, JSON.stringify(usedFrom));
  tick(engine, [20, 52]);
  assert.equal(player.specialAttack.energy, 70);
  assert.ok(playedGraphics(engine).some(({ id }) => id === 4341));
}
{
  // WIKI: the Armadylean Censer's next ranged attack within 10 ticks a max hit, at 4 ticks' speed if slower; once.
  const engine = fight();
  until(engine, (e) => state(e).phase !== "dormant", 10);
  const censers = engine.encounter.censers;
  const rules = engine.encounter.getEngineRules();
  const now = engine.worldState.tick;
  const context = { player: engine.player(), tick: now, world: engine.worldState };
  censers.empowered = { kind: "melee", until: now + 10 };
  assert.equal(rules.consumePlayerGuaranteedMaxHit(context), false); // the twisted bow is ranged
  censers.empowered = { kind: "ranged", until: now + 10 };
  assert.deepEqual(rules.modifyPlayerCombatParams({ attackSpeed: 6, attackRange: 10 }, context), { attackSpeed: 4, attackRange: 10 });
  assert.deepEqual(rules.modifyPlayerCombatParams({ attackSpeed: 3, attackRange: 10 }, context), { attackSpeed: 3, attackRange: 10 });
  assert.equal(rules.consumePlayerGuaranteedMaxHit({ ...context, tick: now + 11 }), false);
  assert.equal(rules.consumePlayerGuaranteedMaxHit(context), true);
  assert.equal(rules.consumePlayerGuaranteedMaxHit(context), false);
  // In the fight: the player's next attack on him spends it.
  censers.empowered = { kind: "ranged", until: now + 10 };
  for (let i = 0; i < 10 && censers.empowered !== null; i++) {
    if (engine.player().attackTarget !== BOSS) engine.injectAction({ type: "attackTarget", targetId: BOSS });
    tick(engine);
  }
  assert.equal(censers.empowered, null);
}

{
  // OBS (REC, 39 quadrants in 11 raids): no crack where either of the two before it were.
  for (let seed = 1; seed <= 12; seed++) {
    const engine = fight({ seed });
    until(engine, (e) => state(e).phase === "gather");
    const far = [];
    until(engine, (e) => state(e).phase === "travel", 30, (e) => far.push(...e.getLastTickEvents().filter((event) => event.type === "ocellus_crack_telegraph").map((event) => event.tile.join())));
    far.push(...engine.getLastTickEvents().filter((event) => event.type === "ocellus_crack_telegraph").map((event) => event.tile.join()));
    assert.ok(far.length >= 6, JSON.stringify(far));
    assert.ok(far.every((tile, i) => tile !== far[i - 1] && tile !== far[i - 2]), JSON.stringify(far));
  }
  // The first, fourth and seventh the row or the outer diagonal, and no other (in the north-east and south-west the
  // column and the inner diagonal: the room turned a quarter); none ending where the one before ended; the second
  // three the first three again now and then (OBS (REC): 8 quadrants of 39).
  const { encounter } = fight();
  const sharesEnd = (a, b) => [a, b].sort().join() === "diagonalOuter,rowInner" || [a, b].sort().join() === "columnInner,diagonalInner";
  for (const [quadrant, leads] of [["northWest", ["row", "diagonalOuter"]], ["southEast", ["row", "diagonalOuter"]], ["northEast", ["column", "diagonalInner"]], ["southWest", ["column", "diagonalInner"]]]) {
    const count = {};
    let again = 0;
    for (let n = 0; n < 400; n++) {
      const shapes = encounter.pickCracks(quadrant);
      assert.equal(shapes.length, 7);
      assert.ok(shapes.every((shape, i) => leads.includes(shape) === (i % 3 === 0)), quadrant + " " + shapes.join());
      assert.ok(shapes.every((shape, i) => shape !== shapes[i - 1] && shape !== shapes[i - 2] && !sharesEnd(shape, shapes[i - 1] ?? "")), shapes.join());
      for (const shape of shapes) count[shape] = (count[shape] ?? 0) + 1;
      if (shapes.slice(0, 3).join() === shapes.slice(3, 6).join()) again++;
    }
    assert.equal(Object.keys(count).length, 7);
    assert.ok(count[leads[0]] > count[leads[1]] && count[leads[1]] > count.diagonal, JSON.stringify(count));
    assert.ok(again > 40 && again < 140, String(again));
  }
}
// --- his first quadrant, the Blade's stab, Untether's defences, and what his breaking and death leave to run ------
{
  // OBS (REC, 25 fights): the north-west in 9, the north-east in 7, the south-west in 6 and the south-east in 3.
  const first = {};
  for (let seed = 1; seed <= 80; seed++) {
    const engine = fight({ seed });
    until(engine, (e) => state(e).heading !== null, 10);
    first[state(engine).heading] = (first[state(engine).heading] ?? 0) + 1;
  }
  assert.deepEqual(Object.keys(first).sort(), ["northEast", "northWest", "southEast", "southWest"], JSON.stringify(first));
  assert.ok(first.northWest > first.southEast && first.northEast > first.southEast && first.southWest > first.southEast, JSON.stringify(first));
}
{
  // WIKI (Ocellus infobox, phase 2): the Blade's stab defence +150.
  const engine = fight({ startAt: "blade" });
  until(engine, (e) => e.worldState.actors.get("ocellus-blade") !== undefined, 20);
  assert.deepEqual(engine.worldState.actors.get("ocellus-blade").formulaStats.defensive, { stab: 150, slash: 120, crush: 10, rangedLight: 100, rangedStandard: 110, rangedHeavy: 80, magic: 100 });
}
{
  // WIKI: his ranged and magic defences lower through Untether (inferred: +100, his fourth phase's), as he floats.
  const engine = fight({ seed: 4, startAt: "void" });
  const defences = () => { const { rangedLight, rangedStandard, rangedHeavy, magic } = boss(engine).formulaStats.defensive; return [rangedLight, rangedStandard, rangedHeavy, magic].join(); };
  const seen = { floating: new Set(), standing: new Set() };
  for (let i = 0; i < 400 && !(seen.floating.size && state(engine).void.special !== "untether" && seen.after); i++) {
    tick(engine);
    const v = state(engine).void;
    if (v.quadrant === null) continue;
    (v.floating ? seen.floating : seen.standing).add(defences());
    if (seen.floating.size && !v.floating) seen.after = true;
  }
  assert.deepEqual([...seen.floating], ["100,100,100,100"]);
  assert.deepEqual([...seen.standing], ["250,250,250,200"]);
}
{
  // His death takes his void bombs with him: gone from the world 3 ticks on.
  const engine = fight({ startAt: "curses" });
  until(engine, (e) => state(e).bombs.length > 0, 80);
  const ids = state(engine).bombs.map(({ id }) => id);
  engine.setBossHp(1);
  until(engine, (e) => !boss(e).alive, 60, (e) => e.player().attackTarget !== BOSS && e.injectAction({ type: "attackTarget", targetId: BOSS }));
  run(engine, 4);
  assert.deepEqual(ids.filter((id) => engine.worldState.actors.get(id) !== undefined), []);
  // OBS (REC, 3 raids): he is gone 14 ticks into his death's sequence, a tick after his death; and its graphic's
  // sounds, which the scene does not play, are sent with it (audio.js).
  assert.equal(engine.getEncounterOutcome().phase, "resolving");
  run(engine, 11);
  assert.equal(engine.getEncounterOutcome().phase, "victory");
  assert.deepEqual(ocellusAudio.rules.ocellus_death.resolve({ tile: [37, 35] }).sound.map(({ id, delayCycles, range }) => [id, delayCycles, range]).slice(0, 2), [[12815, 201, 31], [12492, 213, 31]]);
  assert.equal(ocellusAudio.rules.ocellus_death.resolve({ tile: [37, 35] }).sound.at(-1).id, 12813);
}
{
  // A censer used as his shield breaks still gives its effect a tick later.
  const engine = fight();
  until(engine, (e) => state(e).phase === "travel");
  const { censers } = engine.encounter;
  censers.corners = { northEast: "saradomin", northWest: "ancient", southWest: "bandos", southEast: "armadyl" };
  censers.use("southWest");
  engine.encounter.breakShield(boss(engine), engine.encounter.context);
  run(engine, 2);
  assert.equal(censers.empowered?.kind, "melee");
}

{
  // OBS (REC, 166 bombs): a void bomb comes 2 to 5 tiles from his footprint and 3 or more from the player.
  for (let seed = 1; seed <= 6; seed++) {
    const engine = fight({ seed, startAt: "curses" });
    until(engine, (e) => state(e).bombs.length > 0, 80);
    const [px, py] = engine.player().position;
    const [bx, by] = boss(engine).position;
    for (const { id } of state(engine).bombs) {
      const [x, y] = engine.worldState.actors.get(id).position;
      const away = Math.max(Math.max(bx - x, 0, x - bx - 2), Math.max(by - y, 0, y - by - 2));
      assert.ok(away >= 2 && away <= 5, seed + ": " + away);
      assert.ok(Math.max(Math.abs(x - px), Math.abs(y - py)) >= 3, seed + ": " + [x, y] + " by " + [px, py]);
    }
  }
}
{
  // OBS (REC, 100 bursts): one of Untether's pools (4270) where the player stands, each time they come.
  const engine = fight({ seed: 4, startAt: "void" });
  until(engine, (e) => VOID(e).quadrant !== null, 15);
  const arrival = engine.worldState.tick;
  assert.ok(playedGraphics(engine).some(({ id, on }) => id === 4270 && on === engine.player().position.join()));
  run(engine, 5);
  assert.deepEqual(hits(engine, "Void pool").map((hit) => hit.tick - arrival), [4]);
  const from = engine.worldState.tick;
  let bursts = 0;
  for (let i = 0; i < 400 && bursts < 4; i++) {
    const before = engine.player().position.join();
    tick(engine);
    const pools = playedGraphics(engine).filter(({ id }) => id === 4270).map(({ on }) => on);
    if (state(engine).void.special !== "untether" || pools.length === 0) continue;
    bursts++;
    assert.ok(pools.includes(before), before + " not in " + pools.join(" "));
  }
  assert.equal(bursts, 4);
  // OBS (REC): still on a pool 3 ticks after it shows, he is hit a tick later, 24 to 25: standing through all four.
  run(engine, 6);
  const stood = hits(engine, "Void pool", from);
  assert.equal(stood.length, 4);
  assert.ok(stood.every(({ effectiveDamage }) => effectiveDamage >= 24 && effectiveDamage <= 25), JSON.stringify(stood.map(({ effectiveDamage }) => effectiveDamage)));
  assert.deepEqual(stood.map(({ tick }, i) => tick - stood[0].tick), [0, 4, 8, 12]);
}
{
  // Break the vine first, then step onto an unmarked tile for each Untether burst.
  const engine = fight({ seed: 4, startAt: "void" });
  until(engine, (e) => VOID(e).vine);
  engine.worldState.actors.get(VOID(engine).vine.id).vitals.hp = 1; // inferred test setup: finish a weakened vine
  engine.injectAction({ type: "attackTarget", targetId: VOID(engine).vine.id });
  until(engine, (e) => VOID(e).special === "untether");
  assert.ok(!VOID(engine).vine);
  const from = engine.worldState.tick;
  let step;
  let bursts = 0;
  for (let i = 0; i < 30; i++) {
    tick(engine, step);
    const pools = playedGraphics(engine).filter(({ id }) => id === 4270).map(({ on }) => on);
    if (!pools.length) continue;
    const [x, y] = engine.player().position;
    step = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].find((t) =>
      islandOf(t) === VOID(engine).quadrant && isFloor(t) && !pools.includes(t.join()));
    assert.ok(step);
    bursts++;
  }
  assert.equal(bursts, 4);
  assert.equal(hits(engine, "Void pool", from).length, 0);
}

{
  // OBS (REC, 31 fragments): as he floats, the Soul Fragment 7 steps from the player along the rows and columns
  // (nearer only where the island has no such tile), 2 tiles or more off his edge.
  let seven = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const engine = fight({ seed, startAt: "curses" });
    until(engine, (e) => state(e).curse.fragment !== null, 30);
    const [fx, fy] = state(engine).curse.fragment.tile;
    const [px, py] = engine.player().position;
    const [bx, by] = boss(engine).position;
    const steps = Math.abs(fx - px) + Math.abs(fy - py);
    assert.ok(steps <= 7 && steps >= 4, seed + ": " + steps);
    assert.ok(Math.max(Math.max(bx - fx, 0, fx - bx - 2), Math.max(by - fy, 0, fy - by - 2)) >= 2, seed + ": " + [fx, fy]);
    if (steps === 7) seven++;
  }
  assert.ok(seven >= 8, String(seven));
}
{
  // OBS (REC, 26 orange portals): never on the player's tile, and beside him in 16 of 26.
  let beside = 0;
  for (let seed = 1; seed <= 16; seed++) {
    const engine = fight({ seed, startAt: "blade" });
    until(engine, (e) => state(e).blade.orangePortal !== null, 80);
    const [x, y] = state(engine).blade.orangePortal;
    const [px, py] = engine.player().position;
    const away = Math.max(Math.abs(x - px), Math.abs(y - py));
    assert.ok(away >= 1, seed + ": on his tile");
    if (away === 1) beside++;
  }
  assert.ok(beside >= 6 && beside <= 14, String(beside));
}

{
  // WIKI: 20% demonbane resistance, on his first form and his third; the Blade is no demon.
  const engine = fight();
  run(engine, 2);
  assert.equal(boss(engine).formulaStats.demonbaneVulnerability, 0.8);
  const third = fight({ startAt: "void" });
  until(third, (e) => state(e).void.quadrant !== null, 20);
  assert.equal(boss(third).formulaStats.demonbaneVulnerability, 0.8);
  const blade = fight({ startAt: "blade" });
  until(blade, (e) => e.worldState.actors.get("ocellus-blade") !== undefined, 20);
  assert.equal(blade.worldState.actors.get("ocellus-blade").formulaStats.demonbaneVulnerability, undefined);
  // Named as the game names them where their hitpoints show (the name is read from the archetype): CACHE "The Blade",
  // "Void Rift".
  assert.equal(blade.worldState.actors.get("ocellus-blade").archetypeId, "the-blade");
  const rifts = fight({ startAt: "curses" });
  until(rifts, (e) => state(e).bombs.length > 0, 80);
  assert.equal(rifts.worldState.actors.get(state(rifts).bombs[0].id).archetypeId, "void-rift");
}
{
  // WIKI: the Blade gives him half of what it stored, a quarter once he is at 90% of his hitpoints.
  const engine = fight({ startAt: "blade" });
  until(engine, (e) => e.worldState.actors.get("ocellus-blade") !== undefined, 20);
  const { blade, context } = engine.encounter;
  const ocellus = boss(engine);
  blade.stored = 400;
  blade.discharge(context);
  assert.equal(ocellus.vitals.hp, 5250 - 200);
  ocellus.vitals = { ...ocellus.vitals, hp: 4725 }; // 90%
  blade.stored = 400;
  blade.discharge(context);
  assert.equal(ocellus.vitals.hp, 4725 - 100);
}
{
  // OBS (REC, 23 fights): one Obliteration line all three times in 1; when the first two were one, the third the
  // other in 10 of 11.
  const { void: v } = fight().encounter;
  const lines = new Set();
  let firstTwoOne = 0, thirdOther = 0;
  for (let n = 0; n < 400; n++) {
    v.reset();
    const said = [v.obliterationLine(), v.obliterationLine(), v.obliterationLine()];
    if (said[0] === said[1]) firstTwoOne++, thirdOther += said[2] !== said[0];
    said.forEach((line) => lines.add(line));
  }
  assert.deepEqual([...lines].sort(), ["Obliteration...", "Run... It matters not..."]);
  assert.ok(thirdOther < firstTwoOne && thirdOther > 0.8 * firstTwoOne, `${thirdOther} of ${firstTwoOne}`);
}
{
  // OBS (REC, his head icon): Deflect Melee from 0 to 24 of each cycle, Soul Split from 25 to 29, Deflect Ranged from
  // 31 to 52, Soul Split from 53 to 58; none at 30 and 59.
  const engine = fight({ startAt: "curses" });
  until(engine, (e) => state(e).curse.cycleTick === 0, 20);
  const shown = [];
  for (let t = 0; t < 60; t++) {
    shown.push(boss(engine).overheadPrayers?.[0] ?? null);
    tick(engine);
  }
  const want = (t) => (t < 25 ? "deflectMelee" : t < 30 ? "soulSplit" : t === 30 ? null : t < 53 ? "deflectRange" : t < 59 ? "soulSplit" : null);
  assert.deepEqual(shown, Array.from({ length: 60 }, (_, t) => want(t)));
}

// Exercise the same action as Jump to phase, including reads while paused.
const preset = (engine, index) => engine.injectAction({ type: "applyBossHpPreset", hp: ocellusDefinition.controls.bossHpPresets[index].hp });
const shieldBar = (engine) => engine.getState().npcs.find((npc) => npc.id === BOSS).shieldBar;
for (const startAt of ["blade", "void", "curses"]) {
  const engine = fight({ startAt });
  preset(engine, 3);
  assert.equal(boss(engine).vitals.hp, 2500); // WIKI: shield before the practice start
  run(engine, 10);
  const before = boss(engine).vitals.hp;
  for (const index of [0, 1, 2, 3]) {
    preset(engine, index);
    assert.equal(boss(engine).vitals.hp, before, startAt);
    assert.equal(state(engine).phase, startAt);
  }
  engine.injectAction({ type: "setBossHp", hp: before - 1 });
  assert.equal(boss(engine).vitals.hp, before - 1);
  assert.equal(shieldBar(engine), undefined);
}
{
  const engine = fight();
  run(engine, 10);
  preset(engine, 2);
  assert.deepEqual(shieldBar(engine), { value: 625, max: 2500, ratio: 0.25 }); // WIKI: second centre
  engine.setBossHp(1600);
  assert.equal(shieldBar(engine).value, 1600);
  assert.equal(state(engine).thresholdsPassed, 1);
}
for (const index of [1, 2]) {
  const engine = fight();
  until(engine, (e) => state(e).cracks.length > 0);
  preset(engine, index);
  assert.deepEqual(state(engine).cracks, []);
  assert.deepEqual(boss(engine).overheadPrayers, ["melee"]);
  tick(engine);
  assert.equal(state(engine).phase, "charge");
  assert.equal(boss(engine).overheadPrayers, undefined);
  until(engine, (e) => state(e).phase === "centre", 10);
  assert.equal(state(engine).shield, ocellusDefinition.controls.bossHpPresets[index].hp);
  assert.deepEqual([state(engine).thresholdsPassed, state(engine).centresDone], [index, index - 1]);
}
for (const from of ["charge", "centre", "release"]) {
  const engine = fight();
  run(engine, 2);
  preset(engine, 1);
  until(engine, (e) => from === "release" ? state(e).release !== null : state(e).phase === from);
  const before = engine.worldState.tick;
  preset(engine, 0);
  assert.deepEqual(state(engine).cracks, []);
  assert.equal(state(engine).release, null);
  assert.equal(state(engine).phase, "travel");
  run(engine, 55);
  assert.equal(hits(engine, "Release", before).length, 0);
  assert.deepEqual([state(engine).thresholdsPassed, state(engine).centresDone], [0, 0]);
}
{
  const engine = fight({ seed: 6 });
  tick(engine);
  preset(engine, 3);
  until(engine, (e) => state(e).phase === "breaking", 60, (e) => {
    if (e.player().attackTarget !== BOSS) e.injectAction({ type: "attackTarget", targetId: BOSS });
  });
  assert.equal(boss(engine).overheadPrayers, undefined);
  const hp = boss(engine).vitals.hp;
  preset(engine, 0);
  assert.equal(boss(engine).vitals.hp, hp);
  until(engine, (e) => state(e).phase === "blade", 20);
  assert.equal(shieldBar(engine), undefined);
}

// Practice presets account for the centres before the one requested.
{
  const engine = fight();
  run(engine, 2);
  const presets = ocellusDefinition.controls.bossHpPresets;
  engine.applyBossHpPreset(presets[2].hp);
  until(engine, (e) => state(e).phase === "centre");
  assert.deepEqual([state(engine).thresholdsPassed, state(engine).centresDone], [2, 1]);
  until(engine, (e) => state(e).phase === "travel");
  engine.applyBossHpPreset(presets[0].hp);
  assert.equal(state(engine).thresholdsPassed, 0);
  engine.applyBossHpPreset(presets[1].hp);
  until(engine, (e) => state(e).phase === "centre");
  assert.deepEqual([state(engine).thresholdsPassed, state(engine).centresDone], [1, 0]);
}
{
  const engine = fight();
  until(engine, (e) => state(e).unblocked > 0);
  const heals = () => engine.getLastTickEvents().filter((event) => event.hitsplatType === "heal" && event.targetId === BOSS);
  assert.deepEqual(heals(), []);
  boss(engine).vitals.hp -= 1;
  until(engine, (e) => state(e).unblocked > 1);
  assert.deepEqual(heals().map((event) => event.amount), [1]);
}
{
  const engine = toCurses();
  assert.deepEqual(state(engine).censers.map((c) => c.quadrant), [VOID(engine).quadrant]);
  walkUntil(engine, (e) => CURSE(e).fragment !== null, 20, (e) => e.player().position);
  const { tile } = CURSE(engine).fragment;
  const player = engine.player();
  player.vitals.hp = player.vitals.maxHp - 4;
  walkUntil(engine, (e) => CURSE(e).fragment === null, 30, () => tile);
  assert.equal(player.vitals.hp, player.vitals.maxHp);
  assert.deepEqual(engine.getLastTickEvents().filter((event) => event.hitsplatType === "heal" && event.targetId === player.id).map((event) => event.amount), [4]);
}
{
  // A ranged attack on a Siphon still spends Armadyl's one attack (WIKI).
  const engine = fight({ seed: 4, startAt: "void" });
  until(engine, (e) => VOID(e).quadrant !== null, 20);
  const { bombs, censers } = engine.encounter;
  const player = engine.player();
  const boosted = player.vitals.maxHp + 16; // inferred test setup: overhealed with a brew
  player.vitals.hp = boosted;
  censers.corners[VOID(engine).quadrant] = "saradomin";
  censers.use(VOID(engine).quadrant);
  tick(engine);
  assert.equal(player.vitals.hp, boosted);
  bombs.spawn(engine.encounter.context, "siphon", VOID(engine).quadrant);
  const { id } = bombs.bombs.at(-1);
  const npc = engine.worldState.actors.get(id);
  npc.vitals.hp = 1;
  censers.empowered = { kind: "ranged", until: engine.worldState.tick + 10 }; // WIKI: ten ticks
  engine.injectAction({ type: "attackTarget", targetId: id });
  until(engine, () => !npc.alive, 12);
  assert.equal(censers.empowered, null);
  assert.equal(player.vitals.hp, boosted);
}

// The scene loads every graphic these fights played (ids.js, sceneSpotAnimIds): one it does not is never drawn.
const unloaded = [...played].filter((id) => !sceneSpotAnimIds.includes(id));
assert.deepEqual(unloaded, [], "played, never loaded: " + unloaded.join(", "));

console.log("ocellus rules: ok");
