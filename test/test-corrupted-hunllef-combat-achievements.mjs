// The Corrupted Hunllef's combat achievements (client/encounters/corrupted-hunllef/combatAchievements.js), on
// made-up fights.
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
  // 3, 2, 1 - Mage and the kill counts.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((t) => t.name === name);
  const hit = (count, extra = {}) => ({ count, damage: 0, damaged: 0, unprayed: 0, unprayedDamaged: 0, ...extra });
  const fight = (hits = {}, more = {}) => Object.assign(newRun("x", 0), { ended: "kill", killTick: 50, lastTick: 50, hits }, more);
  const fails = (kind, name, run) => Boolean(task(kind, name).failed(run));
  assert.equal(fails("corrupted_hunllef", "3, 2, 1 - Mage", fight({ "Corrupted Hunllef's tornado": hit(1, { damaged: 1 }) })), false);
  assert.equal(fails("corrupted_hunllef", "3, 2, 1 - Mage", fight({ "Corrupted Hunllef": hit(1, { damaged: 1, unprayed: 1, unprayedDamaged: 1 }) })), true);
  assert.equal(task("corrupted_hunllef", "Corrupted Gauntlet Veteran").target({ kills: 2 }).of, 5);
}

{
  // Perfect Corrupted Hunllef and Corrupted Warrior.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((each) => each.name === name);
  const engine = ({ tick = 10, player = {}, npcs = [] } = {}) => ({
    getState: () => ({ currentTick: tick }), player: () => player, worldState: { getNpcs: () => npcs }, damageHistory: [],
  });

  const { corruptedHunllefCombatAchievements: hunllef } = await import("../client/encounters/corrupted-hunllef/combatAchievements.js");
  const perfect = task("corrupted_hunllef", "Perfect Corrupted Hunllef");
  const boss = { id: "corrupted-hunllef", overheadPrayers: ["magic"] };
  const attack = (style) => ({ type: "attack_started", sourceId: "player", targetId: "corrupted-hunllef", style });
  const styled = (style) => {
    const run = newRun("corrupted_hunllef", 0);
    hunllef.observe({}, run.facts, { events: [], run, engine: engine({ npcs: [boss] }) });
    hunllef.observe({}, run.facts, { events: [attack(style)], run, engine: engine({ npcs: [boss] }) });
    return run;
  };
  assert.equal(perfect.check(styled("range")), true);
  assert.equal(perfect.check(styled("magic")), false, "the style it protects");
  const floored = Object.assign(styled("range"), { hits: { "Corrupted Hunllef's floor": { count: 1, damage: 10, damaged: 1, unprayed: 0, unprayedDamaged: 0 } } });
  assert.equal(perfect.check(floored), false);
  const warrior = (legs) => {
    const run = newRun("corrupted_hunllef", 0);
    hunllef.observe({}, run.facts, { events: [], run, engine: engine({ player: { equipment: { head: 23842, body: 23845, legs } } }) });
    return task("corrupted_hunllef", "Corrupted Warrior").check(run);
  };
  assert.equal(warrior(23848), true);
  assert.equal(warrior(23847 /* attuned */), false);
}

console.log("corrupted-hunllef combat achievements ok");
