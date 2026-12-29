// Ezekiel's rules (client/encounters/ezekiel/), each fought out in the engine on
// the trimmed cache: his beat (his line 2 ticks in, cleaves 6 and 11 ticks in,
// his special 16); the cleave's 13 tiles, the 3 behind him safe, turning with
// him, and little of it through Protect from Melee; his magic at a player not
// beside him; the Star Explosion twice on its tiles; a sword's flight 14 ticks
// after it came, its lane's damage and bleed, the dodge out of it as it flies
// (the leap, its animation and its special energy); a sword through him stuns him ("Agh!") and puts off his next cleave
// by 12 ticks; none, and he heals and grows stronger; wind spells charge a sword
// for their max and more, and a charged one strikes him harder; his Defence floor;
// at 35% his last phase: to his side, the middle closed, the V, the lightning on
// the tiles its unstruck sword shows, every 11 ticks; his death; his setups
// (loadouts.js). Plain Node with the harness's module hooks and the trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { ezekielDefinition } = await import("../client/encounters/ezekiel/encounter.js");

// --- the setups ----------------------------------------------------------------
const loadouts = ezekielDefinition.descriptor.loadouts;
assert.deepEqual(Object.keys(loadouts), ["max", "recorded", "budget"]);
for (const [key, { inventory }] of Object.entries(loadouts)) assert.ok(inventory.length <= 28, key);
assert.equal(loadouts.max.equipment.weapon, 34715); // WIKI: the Obligator, his first weapon
assert.equal(loadouts.max.inventory[0], 21003); // WIKI: the Elder maul for his Defence
assert.equal(loadouts.max.inventory.length, 28);
assert.equal(loadouts.recorded.equipment.weapon, 34715); // OBS: the tank's Obligator

await prepareArena("ezekiel");
const BOSS = "ezekiel";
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
const makeFight = ({ equipment = { weapon: 34715 }, inventory = [], seed = 2, supplies = {}, mechanics = {} } = {}) =>
  engineModule.createSimulationEngine({
    encounterConfig: { kind: "ezekiel", mechanics: { infiniteHealth: true, ...mechanics } },
    objTypeLoader,
    combatSeed: seed,
    inventory: inventory.map((id) => ({ id })),
    equipment,
    combatSupplies: { ...engineModule.createEmptyCombatSupplies(), ...supplies },
  });
const state = (engine) => engine.getEncounterSnapshot().state;
const boss = (engine) => engine.worldState.actors.get(BOSS);
const encounter = (engine) => engine.encounter;
const tick = (engine, tile) => engine.advanceTick(tile ?? engine.getState().playerPosition);
const run = (engine, ticks, each = () => {}) => {
  for (let i = 0; i < ticks; i++) {
    each(engine);
    tick(engine);
  }
};
const attackBoss = (engine, id = BOSS) => engine.injectAction({ type: "attackTarget", targetId: id });
// A tick with him held wholly in the lane of the next sword to fly, if one is out (a sword strikes him only so: OBS).
const tickInLane = (engine) => {
  const sword = encounter(engine).swords.find((entry) => entry.flewAt === undefined);
  if (sword) {
    const position = [...boss(engine).position];
    position[sword.lane.axis] = sword.lane.low;
    boss(engine).position = position;
    boss(engine).previousPosition = [...position];
  }
  tick(engine);
};
const said = (engine) => engine.getLastTickEvents().filter((event) => event.type === "overhead_text").map((event) => event.overheadText);
const hitsFrom = (engine, source) => engine.damageHistory.filter((entry) => entry.source === source && entry.targetId === "player");
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const prayMelee = (engine) => engine.injectAction({ type: "protectionPrayer", prayer: "ProtectMelee" });

// --- his beat ----------------------------------------------------------------------
// OBS (REC, 4 of 4): his line 2 ticks after the start (tick 1), cleaves 6 and 11 ticks in, the special 16.
{
  const engine = fight();
  const lines = [];
  const turns = [];
  for (let i = 0; i < 20; i++) {
    tick(engine);
    lines.push(...said(engine).map((text) => [engine.worldState.tick, text]));
    if (engine.getLastTickEvents().some((event) => event.type === "attack_started" && event.sourceId === BOSS)) turns.push(engine.worldState.tick);
    if (engine.getLastTickEvents().some((event) => event.type === "ezekiel_special")) turns.push("special@" + engine.worldState.tick);
  }
  assert.equal(lines[0][0], 3);
  assert.ok(["Your defence of this place ends with me.", "To stand against good is to be evil, regardless of reason.", "You choose to stand against me? Fall then."].includes(lines[0][1]));
  assert.deepEqual(turns, [7, 12, "special@17"]);
}

// --- the cleave ------------------------------------------------------------------------
// OBS (REC, 74 cleaves): the 16 tiles round him but the 3 opposite his facing.
{
  const engine = fight();
  const ezekiel = boss(engine);
  ezekiel.position = [30, 30];
  const tiles = (facing) => {
    ezekiel.facing = facing;
    return encounter(engine).cleaveTiles(ezekiel).map((tile) => tile.join());
  };
  const south = tiles(0);
  assert.equal(south.length, 13);
  for (const safe of ["30,33", "31,33", "32,33"]) assert.ok(!south.includes(safe), safe); // facing south, the north side's middle
  assert.ok(south.includes("29,33") && south.includes("33,33")); // the corners are struck
  const west = tiles(512);
  for (const safe of ["33,30", "33,31", "33,32"]) assert.ok(!west.includes(safe), safe); // facing west, the east side's
  const between = tiles(366); // OBS (REC, 4s6ZkB t303): o366, the north-east corner and the two below it safe
  for (const safe of ["33,31", "33,32", "33,33"]) assert.ok(!between.includes(safe), safe);
}
// Beside him, through Protect from Melee: 0 to 9 (OBS, 32 splats); without it, more.
{
  const prayed = fight({ seed: 6 });
  prayMelee(prayed);
  run(prayed, 200, (e) => e.player().attackTarget !== BOSS && attackBoss(e));
  const throughPrayer = hitsFrom(prayed, "Ezekiel").map((entry) => entry.effectiveDamage);
  assert.ok(throughPrayer.length >= 15, String(throughPrayer.length));
  assert.ok(Math.max(...throughPrayer) <= 9, String(throughPrayer));
  const bare = fight({ seed: 6 });
  run(bare, 60, (e) => e.player().attackTarget !== BOSS && attackBoss(e));
  assert.ok(Math.max(...hitsFrom(bare, "Ezekiel").map((entry) => entry.effectiveDamage)) > 9);
}
// A player not beside him on his turn: his magic instead (WIKI), Protect from Magic answering it.
{
  const engine = fight({ seed: 8 });
  const corners = [[27, 27], [35, 35]];
  let goal = corners[0];
  const casts = [];
  for (let i = 0; i < 40; i++) {
    if (same(engine.player().position, goal)) goal = goal === corners[0] ? corners[1] : corners[0];
    tick(engine, goal);
    const graphics = engine.getLastTickEvents().flatMap((event) => event.graphics ?? []);
    if (graphics.some((graphic) => graphic.spotAnimId === 4167)) casts.push({ tick: engine.worldState.tick, graphics });
  }
  const magic = engine.damageHistory.filter((entry) => entry.source === "Ezekiel" && entry.attackType === "magic");
  assert.ok(magic.length > 0, "no magic attack");
  // OBS: 14686 and 4167 on him, 4168 on the player 30 cycles on, the splat 2 ticks after.
  assert.ok(casts.length > 0);
  for (const { graphics } of casts) assert.ok(graphics.some((graphic) => graphic.spotAnimId === 4168 && graphic.delayCycles === 30));
  for (const { tick: at } of magic) assert.ok(casts.some((cast) => cast.tick === at - 2), String(at));
}

// --- the special: the star and the swords -----------------------------------------------
// The star: on its tiles, a hit 3 ticks on and another 5 on (OBS), each 20 to 35, through Protect from Melee too (OBS: 20 to 34; WIKI: 35 at most).
{
  const engine = fight({ seed: 9 });
  while (!state(engine).star) tick(engine);
  const { tiles, hitsAt } = state(engine).star;
  const [cx, cy] = [boss(engine).position[0] + 1, boss(engine).position[1] + 1];
  for (const [x, y] of tiles) assert.ok(Math.abs(x - cx) + Math.abs(y - cy) <= 4 && x >= 27 && x <= 35 && y >= 27 && y <= 35);
  const castAt = engine.worldState.tick;
  assert.deepEqual(hitsAt, [castAt + 3, castAt + 5]);
  const onStar = tiles.some((tile) => same(tile, engine.player().position));
  run(engine, 6);
  const stars = hitsFrom(engine, "Star Explosion");
  if (onStar) {
    assert.deepEqual(stars.map((entry) => entry.tick), hitsAt);
    for (const { baseDamage } of stars) assert.ok(baseDamage >= 20 && baseDamage <= 35);
  } else assert.equal(stars.length, 0);
}
{
  const engine = fight({ seed: 9 });
  prayMelee(engine);
  while (!state(engine).star) tick(engine);
  const { tiles } = state(engine).star;
  // Onto one of its tiles nearest him, and held there through both hits.
  const [bx, by] = boss(engine).position;
  const tile = tiles.find(([x, y]) => x >= bx - 1 && x <= bx + 3 && y >= by - 1 && y <= by + 3);
  for (let i = 0; i < 6; i++) tick(engine, tile);
  assert.ok(same(engine.player().position, tile), String(engine.player().position));
  const stars = hitsFrom(engine, "Star Explosion");
  assert.equal(stars.length, 2);
  for (const { baseDamage, effectiveDamage } of stars) assert.ok(effectiveDamage === baseDamage && effectiveDamage >= 20 && effectiveDamage <= 35, String(effectiveDamage));
}
// Where the player was as the tick before ended: off it as it strikes, still hit; onto it as it strikes, not
// (OBS: 20 of 20 on it so hit, 15 of 15 who walked onto it not).
{
  const offStar = (engine) => {
    const { tiles } = state(engine).star;
    const on = new Set(tiles.map(String));
    const [px, py] = engine.player().position;
    const edges = [];
    for (const tile of tiles) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = [tile[0] + dx, tile[1] + dy];
      if (!on.has(String(next)) && next[0] >= 27 && next[0] <= 35 && next[1] >= 27 && next[1] <= 35) edges.push({ tile, next });
    }
    // The edge nearest the player, to be there before it strikes.
    const far = ({ tile }) => Math.max(Math.abs(tile[0] - px), Math.abs(tile[1] - py));
    return edges.sort((a, b) => far(a) - far(b))[0];
  };
  const leaving = fight({ seed: 9 });
  while (!state(leaving).star) tick(leaving);
  const out = offStar(leaving);
  const [first] = state(leaving).star.hitsAt;
  while (leaving.worldState.tick < first - 1) tick(leaving, out.tile);
  assert.ok(same(leaving.player().position, out.tile));
  tick(leaving, out.next);
  assert.ok(same(leaving.player().position, out.next));
  assert.equal(hitsFrom(leaving, "Star Explosion").filter((entry) => entry.tick === first).length, 1, "off it as it struck: hit");

  const arriving = fight({ seed: 9 });
  while (!state(arriving).star) tick(arriving);
  while (arriving.worldState.tick < first - 1) tick(arriving, out.next);
  assert.ok(same(arriving.player().position, out.next));
  tick(arriving, out.tile);
  assert.ok(same(arriving.player().position, out.tile));
  assert.equal(hitsFrom(arriving, "Star Explosion").filter((entry) => entry.tick === first).length, 0, "onto it as it struck: not hit");
}
// A sword flies 14 ticks after it came, across the room along its lane; a player in it is hit (up to 55, uncharged)
// and bleeds 2, at 6, 11 and 16 ticks and by chance between. In it as the tick before ended, a tile clicked as it flies: the dodge (OBS, 75 of 75).
{
  const engine = fight({ seed: 10 });
  while (state(engine).swords.length === 0) tick(engine);
  const sword = state(engine).swords[0];
  assert.equal(sword.fliesAt, engine.worldState.tick + 14);
  const actor = engine.worldState.actors.get(sword.id);
  assert.equal(actor.npcTypeId, 16653);
  assert.ok(sword.position[0] === 24 || sword.position[0] === 36 || sword.position[1] === 24 || sword.position[1] === 36);
  // Its timer bar, from the tick it came, empty a tick before it flies (OBS: a bar over each sword; the renderer's
  // chargeBar, drawn emptying: presentation.js).
  assert.deepEqual(engine.getState().npcs.find((npc) => npc.id === sword.id).chargeBar, { fromTick: sword.fliesAt - 14, toTick: sword.fliesAt - 1 });
  while (engine.worldState.tick < sword.fliesAt) tick(engine);
  assert.deepEqual(engine.worldState.actors.get(sword.id).position, sword.lane.to);
  assert.equal(engine.worldState.actors.get(sword.id).chargeBar, undefined);
  run(engine, 3);
  assert.ok(!engine.worldState.actors.get(sword.id), "gone 2 ticks after it flew");
}
{
  // In the lane as the tick before ended, the tile beside it clicked as it flies: on that tile the same tick (2 tiles
  // on: 14705), not hit, and 5% special energy. Out of it a tick early: neither hit nor energy.
  const engine = fight({ seed: 10 });
  while (state(engine).swords.length === 0) tick(engine);
  const { lane, fliesAt } = state(engine).swords[0];
  const laneTile = lane.axis === 0 ? [lane.low + 1, 28] : [28, lane.low + 1];
  const outTile = lane.axis === 0 ? [lane.low >= 30 ? lane.low - 1 : lane.high + 1, 28] : [28, lane.low >= 30 ? lane.low - 1 : lane.high + 1];
  while (engine.worldState.tick < fliesAt - 1) tick(engine, laneTile);
  assert.deepEqual(engine.player().position, laneTile);
  engine.player().specialAttack = { ...engine.player().specialAttack, energy: 50 };
  const runEnergy = engine.player().runEnergy?.energy;
  tick(engine, outTile);
  assert.equal(engine.worldState.tick, fliesAt);
  assert.deepEqual(engine.player().position, outTile, "landed the tick it flew");
  assert.equal(hitsFrom(engine, "Animated Sword").length, 0, "dodged");
  assert.equal(engine.player().specialAttack.energy, 55);
  assert.equal(engine.player().runEnergy?.energy, runEnergy);
  assert.deepEqual(state(engine).playerAnimation, { seqId: 14705, tick: fliesAt });
  assert.ok(engine.getLastTickEvents().some((event) => event.type === "ezekiel_dodge" && event.seqId === 14705));
  // Drawn as a forced move that tick (the scene's movement of him, with no walk under it).
  assert.equal(state(engine).forcedMoveCycles, 15);
  tick(engine, outTile);
  assert.equal(state(engine).forcedMoveCycles, null);

  const early = fight({ seed: 10 });
  while (state(early).swords.length === 0) tick(early);
  while (early.worldState.tick < fliesAt - 1) tick(early, early.worldState.tick < fliesAt - 3 ? laneTile : outTile);
  assert.deepEqual(early.player().position, outTile);
  early.player().specialAttack = { ...early.player().specialAttack, energy: 50 };
  tick(early, outTile);
  assert.equal(hitsFrom(early, "Animated Sword").length, 0);
  assert.equal(early.player().specialAttack.energy, 50, "no dodge, no energy");
  assert.equal(state(early).playerAnimation, null);
}
{
  // A dodge of 1 tile: 14706; a click 5 tiles off: 3 toward it (OBS: 2 clicks 4 off, 3 toward each). A first set whose
  // first lane has a tile 3 off it that no other lane of the set crosses (two lanes side by side leave none).
  let seed = 10;
  let lane, fliesAt, edgeTile, step, along;
  for (; seed <= 60; seed++) {
    const probe = fight({ seed });
    while (state(probe).swords.length === 0) tick(probe);
    const swords = state(probe).swords;
    ({ lane, fliesAt } = swords[0]);
    edgeTile = lane.axis === 0 ? [lane.low >= 30 ? lane.low : lane.high, 28] : [28, lane.low >= 30 ? lane.low : lane.high];
    step = lane.low >= 30 ? -1 : 1;
    along = (tile, by) => (lane.axis === 0 ? [tile[0] + step * by, tile[1]] : [tile[0], tile[1] + step * by]);
    const landing = along(edgeTile, 3);
    if (swords.every((sword) => sword.fliesAt !== fliesAt || landing[sword.lane.axis] < sword.lane.low || landing[sword.lane.axis] > sword.lane.high)) break;
  }
  const engine = fight({ seed });
  while (state(engine).swords.length === 0) tick(engine);
  while (engine.worldState.tick < fliesAt - 1) tick(engine, edgeTile);
  tick(engine, along(edgeTile, 1));
  assert.deepEqual(engine.player().position, along(edgeTile, 1));
  assert.deepEqual(state(engine).playerAnimation, { seqId: 14706, tick: fliesAt });
  // A backstep: he faces away from where he went (OBS: 27 of 27); a roll faces where he goes (42 of 42).
  const away = Math.round((Math.atan2(along([0, 0], 1)[0], along([0, 0], 1)[1]) * 1024) / Math.PI) & 2047;
  assert.equal(engine.player().facing, away);

  const far = fight({ seed });
  while (state(far).swords.length === 0) tick(far);
  while (far.worldState.tick < fliesAt - 1) tick(far, edgeTile);
  tick(far, along(edgeTile, 5));
  assert.deepEqual(far.player().position, along(edgeTile, 3));
  assert.equal(far.player().facing, (away + 1024) & 2047);
  assert.equal(hitsFrom(far, "Animated Sword").length, 0);
}
{
  // Standing in its lane: hit, and the bleed. A first set whose first lane is its own (a row's).
  let engine = null;
  for (let seed = 10; seed <= 60; seed++) {
    engine = fight({ seed });
    while (state(engine).swords.length === 0) tick(engine);
    if (state(engine).swords.length === 3) break;
  }
  const { lane, fliesAt } = state(engine).swords[0];
  const laneTile = lane.axis === 0 ? [lane.low + 1, 28] : [28, lane.low + 1];
  while (engine.worldState.tick < fliesAt) tick(engine, laneTile);
  const hit = hitsFrom(engine, "Animated Sword").filter((entry) => entry.tick === fliesAt);
  assert.ok(hit.length >= 1);
  for (const { baseDamage } of hit) assert.ok(baseDamage >= 28 && baseDamage <= 55, String(baseDamage));
  run(engine, 18, (e) => tick(e, laneTile) && false);
  for (const { baseDamage } of hitsFrom(engine, "Bleed")) assert.equal(baseDamage, 2);
  // OBS (16 of 16): 6, 11 and 16 ticks after the hit, and others from 2 to 15 by chance; none after 16.
  const first = hit[0].tick;
  const at = hitsFrom(engine, "Bleed").filter((entry) => entry.tick > first && entry.tick <= first + 18).map((entry) => entry.tick - first);
  for (const ticks of [6, 11, 16]) assert.ok(at.includes(ticks), String(at));
  for (const ticks of at) assert.ok(ticks >= 2 && ticks <= 16, String(at));
}
// A sword's hit on the player, uncharged: 28 to 55, the recorded range (OBS: 19 hits), over many swords; and both
// halves of it come.
{
  const damages = [];
  for (let seed = 20; seed < 60; seed++) {
    const engine = fight({ seed });
    while (state(engine).swords.length === 0) tick(engine);
    const { lane, fliesAt } = state(engine).swords[0];
    const laneTile = lane.axis === 0 ? [lane.low + 1, 28] : [28, lane.low + 1];
    while (engine.worldState.tick < fliesAt) tick(engine, laneTile);
    damages.push(...hitsFrom(engine, "Animated Sword").filter((entry) => entry.tick === fliesAt).map((entry) => entry.baseDamage));
  }
  assert.ok(damages.length >= 20, String(damages.length));
  for (const damage of damages) assert.ok(damage >= 28 && damage <= 55, String(damage));
  assert.ok(damages.some((damage) => damage <= 41) && damages.some((damage) => damage > 41), String(damages));
}
// A lane two swords share (a pair, flying at each other): one hit and one bleed, not two (OBS: 5 of 5, one splat).
{
  let engine = null;
  for (let seed = 10; seed <= 60; seed++) {
    engine = fight({ seed });
    while (state(engine).swords.length === 0) tick(engine);
    if (state(engine).swords.length === 4) break;
  }
  const { lane, fliesAt } = state(engine).swords[0];
  assert.equal(state(engine).swords.filter((sword) => sword.lane.axis === lane.axis && sword.lane.low === lane.low).length, 2);
  const others = state(engine).swords.filter((sword) => sword.lane.axis !== lane.axis);
  // A tile of its lane the other pair's lane does not cross.
  let laneTile = null;
  for (let along = 27; along <= 35 && !laneTile; along++) {
    const tile = lane.axis === 0 ? [lane.low + 1, along] : [along, lane.low + 1];
    if (others.every((sword) => tile[sword.lane.axis] < sword.lane.low || tile[sword.lane.axis] > sword.lane.high) && !(tile[0] >= boss(engine).position[0] && tile[0] <= boss(engine).position[0] + 2 && tile[1] >= boss(engine).position[1] && tile[1] <= boss(engine).position[1] + 2)) laneTile = tile;
  }
  assert.ok(laneTile);
  while (engine.worldState.tick < fliesAt) tick(engine, laneTile);
  assert.ok(same(engine.player().position, laneTile), String(engine.player().position));
  assert.equal(hitsFrom(engine, "Animated Sword").filter((entry) => entry.tick === fliesAt).length, 1);
  run(engine, 17, (e) => tick(e, laneTile) && false);
  // One bleed: each of its ticks once (two would put two splats on a tick).
  const bleeds = hitsFrom(engine, "Bleed").filter((entry) => entry.tick > fliesAt && entry.tick <= fliesAt + 16).map((entry) => entry.tick);
  assert.equal(new Set(bleeds).size, bleeds.length, String(bleeds));
  for (const ticks of [6, 11, 16]) assert.ok(bleeds.includes(fliesAt + ticks));
}
// A sword through him: "Agh!", the stun, its strike on him a tick on; his next cleave 12 ticks after (OBS, 16 of 16).
{
  const engine = fight({ seed: 11 });
  while (state(engine).swords.length === 0) tick(engine);
  // Him wholly in the first sword's lane (OBS: struck only so, 41 sets of 41), held there until it flies.
  const { lane } = encounter(engine).swords[0];
  let aghAt = null;
  for (let i = 0; i < 20 && aghAt === null; i++) {
    const position = [...boss(engine).position];
    position[lane.axis] = lane.low;
    boss(engine).position = position;
    boss(engine).previousPosition = [...position];
    tick(engine);
    if (said(engine).includes("Agh!")) aghAt = engine.worldState.tick;
  }
  assert.ok(aghAt !== null, "no sword struck him");
  assert.equal(aghAt, encounter(engine).swords[0]?.flewAt ?? aghAt);
  const through = encounter(engine).swords.filter((sword) => sword.flewAt === aghAt && boss(engine).position[sword.lane.axis] === sword.lane.low).length;
  assert.equal(state(engine).stunnedUntil, aghAt + 8);
  let nextCleave = null;
  for (let i = 0; i < 20 && nextCleave === null; i++) {
    tick(engine);
    if (engine.getLastTickEvents().some((event) => event.type === "attack_started" && event.sourceId === BOSS)) nextCleave = engine.worldState.tick;
  }
  assert.equal(nextCleave, aghAt + 12);
  // One hit of all that flew through him (OBS: one splat; 12 to 16 a sword, uncharged).
  const strikes = engine.damageHistory.filter((entry) => entry.source === "Animated Sword" && entry.targetId === BOSS && entry.tick === aghAt + 1);
  assert.equal(strikes.length, 1);
  assert.ok(through >= 1 && strikes[0].baseDamage >= 12 * through && strikes[0].baseDamage <= 16 * through, strikes[0].baseDamage + " of " + through);
}
// A lane over a part of him only (a row or two of his 3): it flies by him, no "Agh!" (OBS: 5 such).
{
  const engine = fight({ seed: 11 });
  while (state(engine).swords.length === 0) tick(engine);
  let agh = false;
  for (let i = 0; i < 20; i++) {
    // Each tick, a lane over his two eastern rows, wherever he walked.
    const [low] = boss(engine).position;
    for (const sword of encounter(engine).swords) sword.lane = { ...sword.lane, axis: 0, low: low + 1, high: low + 3 };
    tick(engine);
    agh ||= said(engine).includes("Agh!");
  }
  assert.ok(!agh, "a lane over a part of him struck him");
}
// A fight whose first set of swords is of `size` (four, or a row of three), with their lanes moved off him.
const firstSetOf = (size) => {
  for (let seed = 11; seed <= 80; seed++) {
    const engine = fight({ seed });
    while (state(engine).swords.length === 0) tick(engine);
    if (state(engine).swords.length !== size) continue;
    for (const sword of encounter(engine).swords) sword.lane = { ...sword.lane, low: 90, high: 92 }; // lanes that miss him
    return engine;
  }
  throw new Error("no set of " + size);
};
const lastFlight = (engine) => Math.max(...encounter(engine).swords.map((sword) => sword.fliesAt));
// His cleaves' ticks, his special's (new swords come), and whether he said the line, over the next ticks.
const watch = (engine, ticks) => {
  const seen = { cleaves: [], special: null, line: false };
  const ids = new Set(state(engine).swords.map((sword) => sword.id));
  for (let i = 0; i < ticks; i++) {
    tick(engine);
    if (engine.getLastTickEvents().some((event) => event.type === "attack_started" && event.sourceId === BOSS)) seen.cleaves.push(engine.worldState.tick);
    if (seen.special === null && state(engine).swords.some((sword) => !ids.has(sword.id))) seen.special = engine.worldState.tick;
    seen.line ||= said(engine).includes("Saradomin, give me strength.");
  }
  return seen;
};
// No sword of four through him: "Saradomin, give me strength." and 14688 2 ticks after they flew, the heal (a tenth of
// his hitpoints) 4 after, and his levels (not Ranged) rise (WIKI); his cleaves 7 and 12 after, his special 17 (OBS, 3 of 3).
{
  const engine = firstSetOf(4);
  const flown = lastFlight(engine);
  boss(engine).vitals = { ...boss(engine).vitals, hp: 2000 };
  const levels = { ...boss(engine).formulaStats.levels };
  let saidAt = null;
  let healedAt = null;
  while (engine.worldState.tick < flown + 6) {
    tick(engine);
    if (said(engine).includes("Saradomin, give me strength.")) saidAt = engine.worldState.tick;
    if (healedAt === null && boss(engine).vitals.hp > 2000) healedAt = engine.worldState.tick;
  }
  assert.equal(saidAt, flown + 2);
  assert.equal(healedAt, flown + 4);
  assert.equal(boss(engine).vitals.hp, 2300);
  const now = boss(engine).formulaStats.levels;
  for (const skill of ["attack", "strength", "defence", "magic"]) assert.ok(now[skill] >= levels[skill] + 10, skill);
  assert.equal(now.ranged, levels.ranged);
  assert.ok(now.defence <= 300); // WIKI: 150% of his Defence at most
  const next = watch(engine, 12);
  assert.deepEqual(next.cleaves, [flown + 7, flown + 12]);
  assert.equal(next.special, flown + 17);
}
{
  // He stands through 14688 (OBS, 3 of 3): from the line, 3 ticks.
  const engine = firstSetOf(4);
  const flown = lastFlight(engine);
  while (engine.worldState.tick < flown + 1) tick(engine);
  const from = [...boss(engine).position];
  for (let i = 0; i < 3; i++) tick(engine, [27, 27]); // 2, 3 and 4 ticks after they flew
  assert.deepEqual(boss(engine).position, from);
}
// A row of three by him: no line, no heal; his cleaves on their beat, 5 after the one before, two, then his special (OBS, 1 of 1).
{
  const engine = firstSetOf(3);
  const flown = lastFlight(engine);
  boss(engine).vitals = { ...boss(engine).vitals, hp: 2000 };
  let line = false;
  while (engine.worldState.tick < flown) {
    tick(engine);
    line ||= said(engine).includes("Saradomin, give me strength.");
  }
  const lastCleave = encounter(engine).lastAttackAt;
  const next = watch(engine, 16);
  assert.ok(!line && !next.line, "no line");
  assert.equal(boss(engine).vitals.hp, 2000, "no heal");
  assert.deepEqual(next.cleaves.slice(0, 2), [lastCleave + 5, lastCleave + 10]);
  assert.equal(next.special, lastCleave + 15);
}
// The eleven layouts (OBS: all seen, 44 sets): nine sets of four and two rows, the west edge and the north; each set
// one of them, a row about half the time (OBS: 19 of 44).
{
  const { swordFours, swordRows } = await import("../client/encounters/ezekiel/ids.js");
  assert.equal(swordFours.length + swordRows.length, 11);
  const known = new Set([...swordFours, ...swordRows].map((set) => JSON.stringify(set)));
  let rows = 0;
  const seeds = 40;
  for (let seed = 1; seed <= seeds; seed++) {
    const engine = fight({ seed });
    while (state(engine).swords.length === 0) tick(engine);
    const set = state(engine).swords.map((sword) => sword.position);
    assert.ok(known.has(JSON.stringify(set)), JSON.stringify(set));
    if (set.length === 3) rows++;
  }
  assert.ok(rows >= 8 && rows <= 32, String(rows));
}
// A row of three (OBS): all come the same tick, and fly 14, 15 and 16 ticks after it, along the row; four fly at 14.
{
  let checked = 0;
  for (let seed = 1; seed <= 40 && checked < 2; seed++) {
    const engine = fight({ seed });
    while (state(engine).swords.length === 0 && engine.worldState.tick < 60) tick(engine);
    const swords = state(engine).swords;
    if (swords.length === 0) continue;
    const came = engine.worldState.tick;
    const flies = swords.map((sword) => sword.fliesAt - came);
    if (swords.length === 3) {
      assert.deepEqual(flies, [14, 15, 16], String(seed));
      checked++;
    } else assert.deepEqual(flies, [14, 14, 14, 14], String(seed));
  }
  assert.equal(checked, 2, "no row of three");
}
// A charged sword's hit on the player: 35 to 70 (WIKI its max; its least inferred, half of it, encounter.js), over many
// swords, each charged by a Wind Surge first; and both ends of it come. With the uncharged roll it would stop at 55.
{
  const rolls = [];
  let charged = 0; // swords that were charged and then stood under: each must hit once
  for (let seed = 1; seed <= 60; seed++) {
    const engine = fight({ seed, equipment: { weapon: 1405 }, inventory: [12791], supplies: { runePouch: { kind: "standard", slots: [{ id: 21880 }, null, null] }, spellbook: "standard" } });
    while (state(engine).swords.length === 0) tick(engine);
    const { id, lane, fliesAt } = state(engine).swords[0];
    // No other sword flies on its tick, so the hit in its lane is that sword's and no other's.
    if (state(engine).swords.some((sword) => sword.id !== id && sword.fliesAt === fliesAt)) continue;
    const laneTile = lane.axis === 0 ? [lane.low + 1, 28] : [28, lane.low + 1];
    while (engine.worldState.tick < fliesAt - 1) {
      if (engine.player().attackTarget !== id && engine.worldState.actors.get(id)?.vitals.hp === 120) engine.injectAction({ type: "manualCast", targetId: id, spellName: "Wind Surge" });
      tick(engine);
    }
    if (!(engine.worldState.actors.get(id)?.vitals.hp < 120)) continue;
    charged++;
    engine.player().position = [...laneTile];
    engine.player().previousPosition = [...laneTile];
    while (engine.worldState.tick < fliesAt) tick(engine);
    rolls.push(...hitsFrom(engine, "Animated Sword").filter((entry) => entry.tick === fliesAt).map((entry) => entry.baseDamage));
  }
  assert.ok(charged >= 20, charged + " charged swords of 60 seeds");
  assert.equal(rolls.length, charged, rolls.length + " hits of " + charged + " charged swords");
  for (const roll of rolls) assert.ok(roll >= 35 && roll <= 70, String(roll));
  assert.ok(Math.min(...rolls) <= 40 && Math.max(...rolls) > 55, "both ends: " + Math.min(...rolls) + " to " + Math.max(...rolls));
}
// Wind Surge on a sword: always its max, and 125% more (WIKI): 24 x 2.25 = 54. The charged sword strikes him harder.
{
  const engine = fight({ seed: 12, equipment: { weapon: 1405 }, inventory: [12791], supplies: { runePouch: { kind: "standard", slots: [{ id: 21880 }, null, null] }, spellbook: "standard" } });
  while (state(engine).swords.length === 0) tick(engine);
  const { id, fliesAt } = state(engine).swords[0];
  const casts = [];
  while (engine.worldState.tick < fliesAt - 1) {
    if (engine.player().attackTarget !== id && engine.worldState.actors.get(id)?.vitals.hp === 120) engine.injectAction({ type: "manualCast", targetId: id, spellName: "Wind Surge" });
    tick(engine);
    casts.push(...engine.damageHistory.filter((entry) => entry.targetId === id && entry.tick === engine.worldState.tick).map((entry) => entry.effectiveDamage));
  }
  assert.ok(casts.length >= 1);
  for (const damage of casts) assert.equal(damage, 54);
  // It is charged, not killed: it keeps a hitpoint. Its charge bar (yellow, presentation.js): what it took of its 120,
  // to its end (OBS: 36 of 70 after one hit, 70 after two); none on a sword not hit.
  assert.equal(engine.worldState.actors.get(id).vitals.hp, Math.max(1, 120 - 54 * casts.length));
  const charged = () => engine.getState().npcs.find((npc) => npc.id === id)?.shieldBar;
  assert.deepEqual(charged(), { ratio: (120 - engine.worldState.actors.get(id).vitals.hp) / 120 });
  const other = state(engine).swords.find((sword) => sword.id !== id);
  if (other) assert.equal(engine.getState().npcs.find((npc) => npc.id === other.id).shieldBar, undefined);
  while (engine.worldState.tick <= fliesAt) tick(engine);
  if (engine.worldState.actors.get(id)) assert.ok(charged()?.ratio > 0, "kept as it flies");
}

// His earth weakness (WIKI: 25%), the engine's: a standard earth spell 25% more, nothing else; none on a sword (its
// air weakness is the encounter's own rule, above).
{
  const { getElementalWeaknessPercent } = await import("../client/engine/playerAttack/plan.js");
  const engine = fight({ seed: 12 });
  const spell = (spellId) => ({ kind: "spell", spellId });
  assert.equal(getElementalWeaknessPercent(spell("Earth Surge"), boss(engine)), 25);
  assert.equal(getElementalWeaknessPercent(spell("Fire Surge"), boss(engine)), 0);
  while (state(engine).swords.length === 0) tick(engine);
  const sword = engine.worldState.actors.get(state(engine).swords[0].id);
  assert.equal(getElementalWeaknessPercent(spell("Wind Surge"), sword), 0);
}
// Earth spells always hit him from +75 magic attack (WIKI); below it, or another element, or on a sword, not.
{
  const engine = fight({ seed: 12 });
  const { playerAlwaysAccurate } = encounter(engine).getEngineRules();
  const caster = (spell, attackMagic) => ({ player: { manualCastSpell: spell, equipmentStats: { attackMagic } } });
  const onHim = { style: "magic", target: boss(engine) };
  assert.equal(playerAlwaysAccurate(caster("Earth Surge", 75), onHim), true);
  assert.equal(playerAlwaysAccurate(caster("Earth Strike", 120), onHim), true);
  assert.equal(playerAlwaysAccurate(caster("Earth Surge", 74), onHim), false);
  assert.equal(playerAlwaysAccurate(caster("Fire Surge", 120), onHim), false);
  assert.equal(playerAlwaysAccurate(caster("Earth Surge", 120), { style: "melee", target: boss(engine) }), false);
  while (state(engine).swords.length === 0) tick(engine);
  const sword = engine.worldState.actors.get(state(engine).swords[0].id);
  assert.equal(playerAlwaysAccurate(caster("Earth Surge", 120), { style: "magic", target: sword }), false);
  assert.equal(playerAlwaysAccurate(caster("Wind Surge", 0), { style: "magic", target: sword }), true);
}
// His magic resistance (WIKI): 85% of a spell's damage on him taken off; his melee damage as it is.
{
  const engine = fight();
  const { playerDamageOnNpc } = encounter(engine).getEngineRules();
  assert.equal(playerDamageOnNpc(40, { target: boss(engine), attack: { style: "magic", spellId: "Fire Surge" } }), 6);
  assert.equal(playerDamageOnNpc(40, { target: boss(engine), attack: { style: "melee" } }), 40);
}

// --- his Defence floor -------------------------------------------------------------------
{
  const engine = fight();
  boss(engine).formulaStats.levels.defence = 40;
  tick(engine);
  assert.equal(boss(engine).formulaStats.levels.defence, 120); // WIKI: 60% of 200
}

// --- the last phase ----------------------------------------------------------------------
{
  const engine = fight({ seed: 13 });
  run(engine, 10, (e) => e.player().attackTarget !== BOSS && attackBoss(e));
  engine.setBossHp(1040); // below 35% of 3,000
  // OBS: it begins 1 to 6 ticks after the hit that took him below 35% (here, the control between two ticks).
  let waited = 0;
  while (state(engine).phase !== "last" && waited < 8) {
    tick(engine);
    waited++;
  }
  assert.ok(waited >= 1 && waited <= 6, String(waited));
  const start = engine.worldState.tick;
  assert.equal(state(engine).phase, "last");
  assert.equal(state(engine).swords.length, 0);
  const place = boss(engine).position.join();
  assert.ok(["27,30", "30,27", "33,30", "30,33"].includes(place), place);
  run(engine, 5);
  assert.ok(state(engine).middleClosed); // OBS: 5 ticks on
  const [px, py] = engine.player().position;
  assert.ok(px >= 30 && px <= 32 && py >= 30 && py <= 32, "held in the middle");
  run(engine, 3, (e) => tick(e, [27, 27]) && false); // he cannot walk out
  const [qx, qy] = engine.player().position;
  assert.ok(qx >= 30 && qx <= 32 && qy >= 30 && qy <= 32, "still in the middle");
  while (!state(engine).lightning) tick(engine);
  assert.equal(state(engine).lightning.at, start + 12); // OBS: 12 ticks on
  const vee = engine.getState().npcs.filter((npc) => npc.npcTypeId === 16655);
  assert.equal(vee.length, 3);
  assert.equal(engine.getState().npcs.filter((npc) => npc.npcTypeId === 16654).length, 7);
  // Each bolt strikes the tiles its unstruck sword leaves.
  const { strikes, at } = state(engine).lightning;
  assert.deepEqual(strikes.map((strike) => strike.at), [at + 4, at + 5, at + 6]);
  for (const strike of strikes) assert.ok(strike.tiles.length === 6 || strike.tiles.length === 7);
  assert.ok(strikes.at(-1).tiles.length === 7, "the tip's (the middle) is never last");
  engine.injectAction({ type: "attackTarget", targetId: null });
  engine.injectAction({ type: "protectionPrayer", prayer: "ProtectMagic" });
  // A bolt finds the player where the tick before ended. On the first bolt's tiles, and the second's: struck by the
  // first (15 to 24 rolled; praying Protect from Magic, three fifths of it: 9 to 14, OBS); a safe tile clicked as the
  // second strikes, the dodge: there, not hit, 5% special energy.
  const middleTiles = [];
  for (let x = 30; x <= 32; x++) for (let y = 30; y <= 32; y++) middleTiles.push([x, y]);
  const strikesOn = (strike, tile) => strike.tiles.some((struck) => same(struck, tile));
  const struckTile = middleTiles.find((tile) => strikesOn(strikes[0], tile) && strikesOn(strikes[1], tile));
  while (engine.worldState.tick < strikes[0].at) tick(engine, struckTile);
  const first = hitsFrom(engine, "Lightning").filter((entry) => entry.tick === strikes[0].at);
  assert.equal(first.length, 1);
  assert.ok(first[0].baseDamage >= 15 && first[0].baseDamage <= 24, String(first[0].baseDamage));
  assert.equal(first[0].effectiveDamage, Math.floor(first[0].baseDamage * 0.6));
  assert.ok(first[0].effectiveDamage >= 9 && first[0].effectiveDamage <= 14);
  const safeTile = middleTiles.find((tile) => !strikesOn(strikes[1], tile));
  engine.player().specialAttack = { ...engine.player().specialAttack, energy: 50 };
  tick(engine, safeTile);
  assert.deepEqual(engine.player().position, safeTile);
  assert.equal(hitsFrom(engine, "Lightning").filter((entry) => entry.tick === strikes[1].at).length, 0);
  assert.equal(engine.player().specialAttack.energy, 55);
  assert.equal(state(engine).playerAnimation.tick, strikes[1].at);
  // Standing off the third's tiles: nothing, and no energy (OBS: none without a dodge); on them, a dodge again.
  if (!strikesOn(strikes[2], safeTile)) {
    tick(engine, safeTile);
    assert.equal(engine.player().specialAttack.energy, 55);
  } else {
    tick(engine, middleTiles.find((tile) => !strikesOn(strikes[2], tile)));
    assert.equal(engine.player().specialAttack.energy, 60);
  }
  assert.equal(hitsFrom(engine, "Lightning").filter((entry) => entry.tick === strikes[2].at).length, 0);
  // The next burst 11 ticks after.
  while (state(engine).lightning.at === at) tick(engine);
  assert.equal(state(engine).lightning.at, at + 11);
  // A bolt finds the player where he ends the tick. From a tile the first bolt spares, a click on one it strikes: no
  // dodge, and hit there (OBS: 7 of 7); from there, spared by the second, a click on another tile it spares: a dodge
  // all the same, and its energy (OBS: 36 of 36).
  const near = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) === 1;
  let walkedIn = null;
  for (let burst = 0; burst < 6 && !walkedIn; burst++) {
    const { strikes: bolts } = state(engine).lightning;
    for (const from of middleTiles.filter((tile) => !strikesOn(bolts[0], tile))) {
      for (const to of middleTiles.filter((tile) => near(from, tile) && strikesOn(bolts[0], tile) && !strikesOn(bolts[1], tile))) {
        const onward = middleTiles.find((tile) => near(to, tile) && !strikesOn(bolts[1], tile));
        if (!walkedIn && onward) walkedIn = { bolts, from, to, onward };
      }
    }
    if (!walkedIn) { const was = state(engine).lightning.at; while (state(engine).lightning.at === was) tick(engine); }
  }
  assert.ok(walkedIn, "no burst to walk into");
  const { bolts, from, to, onward } = walkedIn;
  while (engine.worldState.tick < bolts[0].at - 1) tick(engine, from);
  assert.deepEqual(engine.player().position, from);
  const energy = engine.player().specialAttack.energy;
  tick(engine, to);
  assert.deepEqual(engine.player().position, to);
  assert.equal(hitsFrom(engine, "Lightning").filter((entry) => entry.tick === bolts[0].at).length, 1);
  assert.notEqual(state(engine).playerAnimation?.tick, bolts[0].at);
  tick(engine, onward);
  assert.deepEqual(engine.player().position, onward);
  assert.equal(state(engine).playerAnimation.tick, bolts[1].at);
  assert.equal(hitsFrom(engine, "Lightning").filter((entry) => entry.tick === bolts[1].at).length, 0);
  assert.equal(engine.player().specialAttack.energy, Math.min(100, energy + 5));
  // His death: "...Formidable.", the middle open again, a sword where he stood, and the room done 10 ticks on.
  engine.setBossHp(0);
  let deathAt = null;
  for (let i = 0; i < 5 && deathAt === null; i++) {
    tick(engine);
    if (said(engine).includes("...Formidable.")) deathAt = engine.worldState.tick;
  }
  assert.ok(deathAt !== null);
  assert.equal(state(engine).middleClosed, false);
  assert.ok(engine.getState().npcs.some((npc) => npc.npcTypeId === 16656));
  run(engine, 11);
  assert.equal(engine.getEncounterOutcome().phase, "victory");
  assert.equal(engine.getState().npcs.filter((npc) => npc.npcTypeId === 16654 || npc.npcTypeId === 16655).length, 0);
}
// --- practice: the setup option that starts at his last phase -------------------------------
{
  const controls = ezekielDefinition.controls;
  assert.equal(controls.defaultMechanicsConfig.ezekielStartAtLastPhase, false);
  assert.ok(controls.mechanicsToggles.some((toggle) => toggle.key === "ezekielStartAtLastPhase" && toggle.setup));
  const engine = fight({ seed: 14, mechanics: { ezekielStartAtLastPhase: true } });
  run(engine, 4);
  assert.equal(state(engine).phase, "last");
  assert.equal(boss(engine).vitals.hp, 1049); // a point under 35% of 3,000
  run(engine, 12);
  assert.ok(state(engine).lightning, "the lightning 12 ticks on");
  const plain = fight({ seed: 14 });
  run(plain, 14);
  assert.equal(state(plain).phase, "fighting");
}
// --- practice: the debug actions and the tile markers -------------------------------------
{
  const { debugActions } = ezekielDefinition.controls;
  const special = debugActions.find((action) => action.label === "His special now").command;
  const lightning = debugActions.find((action) => action.label === "Lightning now").command;
  const command = (engine, encounterCommand) => engine.injectAction({ type: "encounterCommand", command: encounterCommand });
  // His special now: on the next tick, before his first cleave (due at tick 7).
  const engine = fight({ seed: 15 });
  run(engine, 3);
  command(engine, special);
  tick(engine);
  tick(engine);
  assert.ok(state(engine).swords.length > 0 && state(engine).star, "the special came at once");
  assert.ok(engine.worldState.tick < 7);
  // Lightning now: a burst on the next tick, and the beat goes on from it, 11 ticks on.
  const last = fight({ seed: 15, mechanics: { ezekielStartAtLastPhase: true } });
  run(last, 15); // the V stands 8 ticks into the last phase, which begins 1 to 6 ticks in
  command(last, lightning);
  tick(last);
  tick(last);
  const at = state(last).lightning.at;
  assert.equal(at, last.worldState.tick - 1);
  run(last, 11);
  assert.equal(state(last).lightning.at, at + 11, "one beat, from the burst asked for");
  run(last, 11);
  assert.equal(state(last).lightning.at, at + 22);
  // Asked for with a burst's bolts still due: they do not land, and the new burst's do, on their own ticks.
  const again = fight({ seed: 15, mechanics: { ezekielStartAtLastPhase: true } });
  while (!state(again).lightning) tick(again);
  const old = state(again).lightning;
  const middleTiles = [];
  for (let x = 30; x <= 32; x++) for (let y = 30; y <= 32; y++) middleTiles.push([x, y]);
  const everyBolt = (burst) => middleTiles.find((tile) => burst.strikes.every((strike) => strike.tiles.some((struck) => same(struck, tile))));
  const stand = everyBolt(old);
  while (again.worldState.tick < old.strikes[0].at - 1) tick(again, stand);
  assert.ok(same(again.player().position, stand));
  command(again, lightning);
  for (let i = 0; i < 3; i++) tick(again, stand); // the ticks the old burst's bolts were due
  assert.equal(hitsFrom(again, "Lightning").length, 0, "the dropped burst's bolts landed");
  const fresh = state(again).lightning;
  assert.notEqual(fresh.at, old.at);
  const onFresh = everyBolt(fresh);
  while (again.worldState.tick < fresh.strikes[2].at) tick(again, onFresh);
  const landed = hitsFrom(again, "Lightning").map((entry) => entry.tick);
  assert.equal(new Set(landed).size, landed.length, "two bolts on a tick");
  assert.ok(landed.length >= 1 && landed.every((at) => fresh.strikes.some((strike) => strike.at === at)), String(landed));
}
{
  const presets = ezekielDefinition.descriptor.tileMarkerPresets;
  assert.deepEqual(presets.map((preset) => preset.id), ["ezekiel_middle", "ezekiel_tank"]);
  assert.equal(presets[0].markers.length, 9);
}
// --- what is drawn and heard --------------------------------------------------------------
// The star's graphics 2 cycles later each tile out from his middle (OBS: 34, 36, 38 at 2, 3, 4); the cleave's 5 to 7.
{
  const engine = fight({ seed: 16 });
  let star = null;
  let cleave = null;
  for (let i = 0; i < 40 && !(star && cleave); i++) {
    tick(engine);
    const graphics = engine.getLastTickEvents().flatMap((event) => event.graphics ?? []);
    if (!star && graphics.some((graphic) => graphic.spotAnimId === 4170)) star = { graphics, position: [...boss(engine).position] };
    if (!cleave && graphics.some((graphic) => graphic.spotAnimId === 4394)) cleave = graphics.filter((graphic) => graphic.spotAnimId === 4394);
  }
  assert.ok(star && cleave);
  const [cx, cy] = [star.position[0] + 1, star.position[1] + 1];
  for (const graphic of star.graphics.filter((entry) => entry.spotAnimId === 4170)) {
    const [x, y] = graphic.target.position;
    assert.equal(graphic.delayCycles, 34 + 2 * (Math.max(Math.abs(x - cx), Math.abs(y - cy)) - 2));
    assert.equal(graphic.height, 0); // on the floor
  }
  for (const graphic of cleave) assert.ok(graphic.delayCycles >= 5 && graphic.delayCycles <= 7);
}
// A sword's flight: one of the four sounds once that tick; a stun: 12398's event a tick after.
{
  const engine = fight({ seed: 11 });
  const events = [];
  for (let i = 0; i < 120 && !events.some((event) => event.type === "ezekiel_struck"); i++) {
    tickInLane(engine);
    events.push(...engine.getLastTickEvents().filter((event) => event.type.startsWith("ezekiel_")).map((event) => ({ ...event, tick: engine.worldState.tick })));
  }
  const flights = events.filter((event) => event.type === "ezekiel_sword");
  assert.ok(flights.length > 0);
  for (const flight of flights) assert.ok(flight.variant >= 0 && flight.variant <= 3);
  assert.equal(new Set(flights.map((flight) => flight.tick)).size, flights.length, "once a tick");
  const stunned = events.find((event) => event.type === "ezekiel_stunned");
  assert.equal(events.find((event) => event.type === "ezekiel_struck").tick, stunned.tick + 1);
}
// The pose he holds: stunned until he recovers, and from his enrage on (OBS: 14692, 14696; presentation.js).
{
  const engine = fight({ seed: 11 });
  let poses = [];
  for (let i = 0; i < 120 && !poses.includes("stunned"); i++) {
    tickInLane(engine);
    poses.push(state(engine).pose);
  }
  const stunnedAt = engine.worldState.tick;
  assert.equal(state(engine).stunnedUntil, stunnedAt + 8);
  run(engine, 8);
  assert.equal(state(engine).pose, null);
  const last = fight({ seed: 11, mechanics: { ezekielStartAtLastPhase: true } });
  while (state(last).phase !== "last") tick(last);
  assert.equal(state(last).pose, null); // he moves, then enrages 3 ticks on
  run(last, 3);
  assert.equal(state(last).pose, "lastPhase");
}

// --- into the last phase: his walk, the middle closed at 5 ticks, the player brought in at 6 (OBS) ------------------
{
  const engine = fight({ seed: 18 });
  run(engine, 3);
  engine.setBossHp(1040);
  // The player out at the floor's south-west corner as it begins.
  let walked = false;
  for (let i = 0; i < 6 && state(engine).phase !== "last"; i++) {
    tick(engine, [27, 27]);
    walked ||= engine.getLastTickEvents().some((event) => event.animations?.some((clip) => clip.actorId === BOSS && clip.clipId === "walkToSide"));
  }
  const start = engine.worldState.tick;
  assert.equal(state(engine).phase, "last");
  assert.ok(walked, "he walks to his side");
  while (engine.worldState.tick < start + 5) tick(engine, [27, 27]);
  assert.ok(state(engine).middleClosed);
  const [ox, oy] = engine.player().position;
  assert.ok(!(ox >= 30 && ox <= 32 && oy >= 30 && oy <= 32), "still out as it closes");
  tick(engine);
  assert.deepEqual(engine.player().position, [Math.min(32, Math.max(30, ox)), Math.min(32, Math.max(30, oy))]); // its nearest tile
}

// --- the boss hitpoints presets and the route's texts ---------------------------------------
{
  const presets = ezekielDefinition.controls.bossHpPresets;
  assert.deepEqual(presets.map((preset) => preset.hp), [3000, 1060, 1049]);
  const engine = fight({ seed: 17 });
  run(engine, 3);
  engine.setBossHp(1060);
  tick(engine);
  assert.equal(state(engine).phase, "fighting");
  engine.setBossHp(1049);
  run(engine, 6); // it begins 1 to 6 ticks on
  assert.equal(state(engine).phase, "last");
  const { seo } = ezekielDefinition.descriptor;
  assert.equal(seo.title, "Ezekiel Simulator");
  assert.equal(seo.noindex, true); // in beta
}
console.log("ezekiel rules: ok");
