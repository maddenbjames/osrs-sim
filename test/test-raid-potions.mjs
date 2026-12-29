// The Chambers of Xeric's potions (client/engine/consumables.js): the overload, Xeric's aid, the revitalisation potion
// and the prayer enhance, each dose. The overload and the prayer enhance act over time (a pulsed effect): the
// overload's five hits of 10, its boost again every 25 ticks and its end; the prayer enhance's points, one at a time.
// On the fixture encounter (test/fixtures/training-ground/), through the harness, its sparring partner held back.
// The numbers: WIKI and OBS, as consumables.js gives them.
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { use } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const { getConsumableDefinition } = await import("../client/engine/consumables.js");
const { SimulationEngine } = await import("../client/engine/SimulationEngine.js");

// CACHE: doses 4, 3, 2 and 1.
const potions = {
  overloadMinus: [20988, 20987, 20986, 20985],
  overload: [20992, 20991, 20990, 20989],
  overloadPlus: [20996, 20995, 20994, 20993],
  xericsAidMinus: [20976, 20975, 20974, 20973],
  xericsAid: [20980, 20979, 20978, 20977],
  xericsAidPlus: [20984, 20983, 20982, 20981],
  revitalisationPlus: [20960, 20959, 20958, 20957],
  prayerEnhancePlus: [20972, 20971, 20970, 20969],
};
const combatStats = ["attack", "strength", "defence", "ranged", "magic"];

// Every dose: a potion, the same effect, the next dose after it and nothing after the last (the gourd vial goes).
for (const [name, doses] of Object.entries(potions)) {
  doses.forEach((id, index) => {
    const dose = getConsumableDefinition(id);
    assert.ok(dose, `${name} dose ${4 - index} (${id}) is a consumable`);
    assert.equal(dose.track, "potion");
    assert.equal(dose.delayTicks, 3);
    assert.deepEqual(dose.effects, getConsumableDefinition(doses[0]).effects, `${name}: each dose does the same`);
    assert.deepEqual(dose.consume, index < 3 ? { type: "replace", withId: doses[index + 1] } : { type: "remove" }, `${name} dose ${4 - index}`);
    assert.equal(dose.minHpToUse, name.startsWith("overload") ? 51 : undefined);
  });
}

// A run on the fixture with the potions in the inventory and no pre-pot; `script` and `onTick` as the harness's,
// `setup` on tick 1 before the inputs.
function run({ inventory, ticks, startHp = 99, prepot = false, setup, script, onTick }) {
  return runScenario(
    {
      name: "raid-potions",
      kind: "training_ground",
      seed: 3,
      ticks,
      startHp,
      inventory,
      mechanics: { autoPrepot: prepot },
      script(tick, api) {
        for (const npc of api.npcs()) npc.combat.nextActionTick = Number.MAX_SAFE_INTEGER; // the partner holds back
        if (tick === 1) setup?.(api.player());
        script?.(tick, api);
      },
    },
    { onTick: (tick, engine) => onTick?.(tick, engine.player(), engine) },
  );
}
const levels = (player) => Object.fromEntries(combatStats.map((stat) => [stat, player.stats[stat].current]));
const setLevel = (player, stat, current) => {
  player.stats = { ...player.stats, [stat]: { ...player.stats[stat], current } };
};

// The overload's boost on the drink, by strength: 10% + 4, 13% + 5, 16% + 6 of 99.
for (const [name, boost] of [["overloadMinus", 13], ["overload", 17], ["overloadPlus", 21]]) {
  let after = null;
  await run({
    inventory: [potions[name][0]],
    ticks: 1,
    script: (tick, api) => tick === 1 && use(api, 0),
    onTick: (tick, player) => tick === 1 && (after = levels(player)),
  });
  assert.deepEqual(after, Object.fromEntries(combatStats.map((stat) => [stat, 99 + boost])), name);
}

// The overload (+) from tick 1: hits of 10 on ticks 4, 6, 8, 10 and 12; the boost again on tick 26 from the level the
// stat is at; on tick 501 the stats back to their levels and 50 hitpoints healed.
{
  const hitsAt = [];
  const hp = new Map();
  const attack = new Map();
  const defence = new Map();
  let overloadLeft = null;
  await run({
    inventory: [potions.overloadPlus[0]],
    ticks: 505,
    script(tick, api) {
      if (tick === 1) use(api, 0);
      if (tick === 20) setLevel(api.player(), "attack", 78); // drained, as by Xeric's aid
      if (tick === 480) setLevel(api.player(), "defence", 90); // drained before the end: it stays drained
    },
    onTick(tick, player, engine) {
      hp.set(tick, player.vitals.hp);
      attack.set(tick, player.stats.attack.current);
      defence.set(tick, player.stats.defence.current);
      if (engine.getLastTickEvents().some((event) => event.type === "hitsplat_spawned" && event.targetId === player.id && event.amount === 10)) hitsAt.push(tick);
      if (tick === 505) overloadLeft = player.activeEffects.filter((effect) => effect.type.startsWith("overload")).length;
    },
  });
  assert.deepEqual(hitsAt, [4, 6, 8, 10, 12], "five hits, two ticks apart, from the third tick");
  assert.equal(hp.get(12), 49, "50 hitpoints in all");
  assert.equal(attack.get(25), 78);
  assert.equal(attack.get(26), 99, "boosted again from 78: 78 + 21");
  assert.equal(attack.get(51), 120, "and again 25 ticks later, to its boost");
  assert.ok(attack.get(500) > 99, "boosted to the end");
  assert.equal(attack.get(501), 99, "back to its level at the end");
  assert.ok(defence.get(501) <= 91, "a drained stat stays drained at the end (a point back by recovery at most)");
  assert.equal(hp.get(501), Math.min(99, hp.get(500) + 50), "healed 50 at the end");
  assert.equal(overloadLeft, 0, "over");
}

// The overload is not drunk at 50 hitpoints or less ("You need more than 50 hitpoints to survive the power of
// overload."); at 51 it is.
for (const [startHp, drunk] of [[50, false], [51, true]]) {
  let after = null;
  await run({
    inventory: [potions.overloadPlus[0]],
    ticks: 1,
    startHp,
    script: (tick, api) => tick === 1 && use(api, 0),
    onTick: (tick, player) => tick === 1 && (after = { attack: player.stats.attack.current, item: player.inventory[0]?.id }),
  });
  assert.deepEqual(after, drunk ? { attack: 120, item: potions.overloadPlus[1] } : { attack: 99, item: potions.overloadPlus[0] }, `at ${startHp} hitpoints`);
}

// On each hit the player kneels under a skull (animation 3170, spot animation 560), the tick before the hitsplat.
{
  const seen = [];
  await run({
    inventory: [potions.overloadPlus[0]],
    ticks: 14,
    script: (tick, api) => tick === 1 && use(api, 0),
    onTick(tick, player, engine) {
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "player_special_animation") seen.push([tick, "animation", event.sequenceId]);
        if (event.type === "player_graphic_applied") seen.push([tick, "graphic", event.spotAnimId]);
      }
    },
  });
  assert.deepEqual(seen, [3, 5, 7, 9, 11].flatMap((tick) => [[tick, "animation", 3170], [tick, "graphic", 560]]));
}

// A second overload, of any strength, is not drunk while one runs (its five minutes); after its end it is.
{
  const drunkAt = [];
  await run({
    inventory: [potions.overloadPlus[0], potions.overload[0]],
    ticks: 520,
    script(tick, api) {
      if (tick % 100 === 15) {
        api.player().vitals.hp = 99; // healed, so that hitpoints never refuse it
        api.engine.syncVitalsToStats();
      }
      if (tick === 1 || tick === 20) use(api, 0);
      if (tick === 30 || tick === 500 || tick === 502) use(api, 1);
    },
    onTick(tick, player, engine) {
      if (engine.getLastTickEvents().some((event) => event.type === "item_consumed")) drunkAt.push([tick, player.inventory[0]?.id, player.inventory[1]?.id]);
    },
  });
  assert.deepEqual(drunkAt, [
    [1, potions.overloadPlus[1], potions.overload[0]],
    [502, potions.overloadPlus[1], potions.overload[1]], // the first ended on tick 501
  ]);
}

// Xeric's aid, by strength, from 99: hitpoints above their level, Defence boosted, the other four drained.
for (const [name, heal, defence, drain] of [["xericsAidMinus", 7, 14, 7], ["xericsAid", 13, 19, 10], ["xericsAidPlus", 19, 24, 13]]) {
  let after = null;
  await run({
    inventory: [potions[name][0]],
    ticks: 1,
    script: (tick, api) => tick === 1 && use(api, 0),
    onTick: (tick, player) => tick === 1 && (after = { hp: player.vitals.hp, ...levels(player) }),
  });
  assert.deepEqual(after, { hp: 99 + heal, attack: 99 - drain, strength: 99 - drain, defence: 99 + defence, ranged: 99 - drain, magic: 99 - drain }, name);
}
// OBS (the raid, Xeric's aid (+) on an overload's 120): 120 to 104, then 104 to 90; hitpoints to 118 at most.
{
  const seen = [];
  await run({
    inventory: [potions.overloadPlus[0], potions.xericsAidPlus[0]],
    ticks: 30,
    script(tick, api) {
      if (tick === 1) use(api, 0);
      if (tick === 4 || tick === 7 || tick === 10) use(api, 1);
    },
    onTick: (tick, player) => [4, 7].includes(tick) && seen.push(player.stats.attack.current),
  });
  assert.deepEqual(seen, [104, 90]);
}

// The revitalisation potion (+): drained stats and prayer back by 11 + 30% of their level, no further; hitpoints not.
{
  let after = null;
  await run({
    inventory: [potions.revitalisationPlus[0]],
    ticks: 1,
    startHp: 40,
    setup(player) {
      setLevel(player, "attack", 50);
      setLevel(player, "strength", 90);
      setLevel(player, "magic", 110);
      setLevel(player, "prayer", 10);
      player.prayerState = { ...player.prayerState, points: 10 };
    },
    script: (tick, api) => tick === 1 && use(api, 0),
    onTick: (tick, player) =>
      tick === 1 && (after = { attack: player.stats.attack.current, strength: player.stats.strength.current, magic: player.stats.magic.current, prayer: player.prayerState.points, hp: player.vitals.hp }),
  });
  assert.deepEqual(after, { attack: 90, strength: 99, magic: 110, prayer: 50, hp: 40 });
}

// The prayer enhance (+): ⌊level / 2 + 31⌋ points, one every ⌊500 / that⌋ ticks from the drink, then it ends.
for (const prayerLevel of [99, 50]) {
  const restoredAt = [];
  let last = 0;
  let left = null;
  await run({
    inventory: [potions.prayerEnhancePlus[0]],
    ticks: 520,
    setup(player) {
      player.stats = { ...player.stats, prayer: { current: 0, max: prayerLevel } };
      player.prayerState = { ...player.prayerState, points: 0, maxPoints: prayerLevel };
    },
    script: (tick, api) => tick === 1 && use(api, 0),
    onTick(tick, player) {
      if (tick > 0 && player.prayerState.points > last) restoredAt.push(tick); // tick 0: before the points are set
      last = player.prayerState.points;
      if (tick === 520) left = player.activeEffects.filter((effect) => effect.type === "prayer_enhance").length;
    },
  });
  const count = Math.floor(prayerLevel / 2 + 31);
  const every = Math.floor(500 / count);
  assert.equal(last, Math.min(prayerLevel, count), `level ${prayerLevel}: the points`);
  assert.deepEqual(restoredAt.slice(0, 3), [1 + every, 1 + 2 * every, 1 + 3 * every], `level ${prayerLevel}: a point every ${every} ticks`);
  if (count <= prayerLevel) assert.equal(restoredAt.at(-1), 1 + count * every);
  assert.equal(left, 0, "over");
}

// A run's reset ends an overload that runs: no hit after it, the stats as they start.
{
  const hitsAt = [];
  let afterReset = null;
  await run({
    inventory: [potions.overloadPlus[0]],
    ticks: 40,
    script(tick, api) {
      if (tick === 1) use(api, 0);
      if (tick === 6) api.restart();
    },
    onTick(tick, player, engine) {
      if (engine.getLastTickEvents().some((event) => event.type === "hitsplat_spawned" && event.targetId === player.id && event.amount === 10)) hitsAt.push(tick);
      if (tick === 6) afterReset = { effects: player.activeEffects.length, ...levels(player) };
    },
  });
  assert.deepEqual(hitsAt, [4]);
  assert.deepEqual(afterReset, { effects: 0, attack: 99, strength: 99, defence: 99, ranged: 99, magic: 99 });
}

// A death ends it, without its end: a dead player's pulsed effects are dropped (the engine's tick of active effects).
{
  const drunk = getConsumableDefinition(potions.overloadPlus[0]).effects.filter((effect) => effect.op === "pulsed_effect");
  const effects = drunk.map((effect) => ({ type: effect.effectType, startedTick: 1, ticksRemaining: 500, tickDuration: 500, data: { pulses: [], endEffects: effect.endEffects ?? [] } }));
  const player = { alive: false, activeEffects: effects, vitals: { hp: 0, maxHp: 99 } };
  let applied = 0;
  const engine = { player: () => player, applyPulsedConsumableEffects: () => applied++, syncVitalsToStats() {} };
  SimulationEngine.prototype.tickActiveEffects.call(engine, 10);
  assert.deepEqual(player.activeEffects, []);
  assert.equal(applied, 0, "no hit, no boost, no end");
}

// Pre-pot (the application's, before a run): the overload's boost and its timer, not its hits.
{
  let start = null;
  const hitsAt = [];
  await run({
    inventory: [potions.overloadPlus[0]],
    ticks: 30,
    prepot: true,
    onTick(tick, player, engine) {
      if (tick === 0) start = { types: player.activeEffects.map((effect) => effect.type), hp: player.vitals.hp, item: player.inventory[0]?.id, ...levels(player) };
      if (engine.getLastTickEvents().some((event) => event.type === "hitsplat_spawned" && event.targetId === player.id)) hitsAt.push(tick);
    },
  });
  assert.deepEqual(start, { types: ["overload"], hp: 99, item: potions.overloadPlus[0], attack: 120, strength: 120, defence: 120, ranged: 120, magic: 120 });
  assert.deepEqual(hitsAt, []);
}

console.log("raid potions: the overload's boost, five hits, boost every 25 ticks and end; Xeric's aid; the revitalisation; the prayer enhance's points over time; a reset and a death end them");
process.exit(0);
