// The Maggot King's combat achievements (client/encounters/maggot-king/combatAchievements.js), on made-up fights.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment(); // its module hooks resolve the client's web-root imports
const { createCombatAchievementsTracker, getCombatAchievements } = await import("../client/combatAchievements/tracker.js");
const { createCombatAchievementsStore } = await import("../client/combatAchievements/store.js");
const { newRun } = await import("../client/combatAchievements/runs.js");
const memoryStorage = () => {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) };
};

{
  // Digging in.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((t) => t.name === name);
  const hit = (count, extra = {}) => ({ count, damage: 0, damaged: 0, unprayed: 0, unprayedDamaged: 0, ...extra });
  const fight = (hits = {}, more = {}) => Object.assign(newRun("x", 0), { ended: "kill", killTick: 50, lastTick: 50, hits }, more);
  const fails = (kind, name, run) => Boolean(task(kind, name).failed(run));
  assert.equal(fails("maggot_king", "Digging in", fight({}, { tilesMoved: 40 })), false);
  assert.equal(fails("maggot_king", "Digging in", fight({}, { tilesMoved: 41 })), true);
}

{
  // The back row, and the first five kills of a visit within 9 minutes.
  const { maggotKingCombatAchievements: maggot } = await import("../client/encounters/maggot-king/combatAchievements.js");
  const at = (position) => ({ getState: () => ({ currentTick: 1 }), player: () => ({ position }) });
  const facts = {};
  maggot.observe({}, facts, { events: [], engine: at([31, 33]) });
  maggot.observe({}, facts, { events: [], engine: at([24, 33]) });
  assert.equal(facts.leftBackRow, undefined);
  maggot.observe({}, facts, { events: [], engine: at([24, 34]) });
  assert.equal(facts.leftBackRow, true);
  const speed = getCombatAchievements("maggot_king").tasks.find((task) => task.name === "Maggot King Speed Chaser");
  assert.equal(speed.check({}, { killTicks: [180, 180, 180, 180, 180] }), true); // 900 ticks, 9 minutes
  assert.equal(speed.check({}, { killTicks: [180, 180, 180, 180, 181] }), false);
  assert.equal(speed.check({}, { killTicks: [100, 100, 100, 100, 100, 100] }), false, "the first five only");
}

{
  // Vampyrium's weapons, the punish on every slam, nothing of his on the player, no heal.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((each) => each.name === name);
  const engine = ({ tick = 10, player = {}, npcs = [], history = [] } = {}) => ({
    getState: () => ({ currentTick: tick }), player: () => player, worldState: { getNpcs: () => npcs }, damageHistory: history,
  });

  const { maggotKingCombatAchievements: maggot } = await import("../client/encounters/maggot-king/combatAchievements.js");
  const mk = newRun("maggot_king", 0);
  maggot.observe({}, mk.facts, { events: [], run: mk, engine: engine({ player: { position: [30, 33], equipment: { weapon: 1377 /* Dragon battleaxe */ } } }) });
  assert.equal(task("maggot_king", "Trying to fit in").check(mk), true);
  maggot.observe({}, mk.facts, { events: [], run: mk, engine: engine({ player: { position: [30, 33], equipment: { weapon: 4151 } } }) });
  assert.equal(task("maggot_king", "Trying to fit in").check(mk), false);
  const slams = (punish) => {
    const run = newRun("maggot_king", 0);
    maggot.observe({ slam: { landsAt: 20 } }, run.facts, { events: [], run, engine: engine({ tick: 18, player: { position: [30, 33] } }) });
    const events = punish ? [{ type: "attack_started", sourceId: "player", targetId: "maggot-king", attackKind: "melee_crush" }] : [];
    maggot.observe({ slam: null }, run.facts, { events, run, engine: engine({ tick: 20, player: { position: [30, 33] } }) });
    return task("maggot_king", "King-sized clobbering").check(run);
  };
  assert.equal(slams(true), true);
  assert.equal(slams(false), false);
  const healed = newRun("maggot_king", 0);
  maggot.observe({}, healed.facts, { events: [{ type: "hitsplat_spawned", targetId: "maggot-king", hitsplatType: "heal", amount: 1 }], run: healed, engine: engine({ player: { position: [30, 33] } }) });
  assert.equal(task("maggot_king", "Perfect Maggot King").check(healed), false);
  const bile = Object.assign(newRun("maggot_king", 0), { hits: { "Poisonous bile": { count: 1, damage: 0, damaged: 0, unprayed: 0, unprayedDamaged: 0 } } });
  assert.equal(task("maggot_king", "Perfect Maggot King").check(bile), false, "a hit of 0 still fails");
}

console.log("maggot-king combat achievements ok");
