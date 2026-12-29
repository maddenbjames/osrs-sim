// Vardorvis's combat achievements (client/encounters/vardorvis/combatAchievements.js), on made-up fights.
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
  // His own judges: what each counts as avoidable, and what it forgives.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((t) => t.name === name);
  const hit = (count, extra = {}) => ({ count, damage: 0, damaged: 0, unprayed: 0, unprayedDamaged: 0, ...extra });
  const fight = (hits = {}, more = {}) => Object.assign(newRun("x", 0), { ended: "kill", killTick: 50, lastTick: 50, hits }, more);
  const fails = (kind, name, run) => Boolean(task(kind, name).failed(run));

  // Vardorvis: his melee on the prayer, even for damage, is forgiven; off it, or a special's damage, is not.
  assert.equal(fails("vardorvis", "Perfect Vardorvis", fight({ Vardorvis: hit(4, { damaged: 2 }) })), false);
  assert.equal(fails("vardorvis", "Perfect Vardorvis", fight({ Vardorvis: hit(1, { damaged: 1, unprayed: 1, unprayedDamaged: 1 }) })), true);
  assert.equal(fails("vardorvis", "Perfect Vardorvis", fight({ "Vardorvis' axe": hit(1, { damaged: 1 }) })), true);

  // Five perfect kills in one visit: a kill that is not perfect does not start the count again.
  const perfect = task("vardorvis", "Perfect Vardorvis");
  assert.equal(perfect.keepOnMiss, true);
}

{
  // Axe Enthusiast, on made-up ticks.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((each) => each.name === name);
  const engine = ({ tick = 10, player = {}, npcs = [], history = [] } = {}) => ({
    getState: () => ({ currentTick: tick }), player: () => player, worldState: { getNpcs: () => npcs }, damageHistory: history,
  });

  const { vardorvisCombatAchievements: vardorvis } = await import("../client/encounters/vardorvis/combatAchievements.js");
  const axes = (leaveAt) => {
    const run = Object.assign(newRun("vardorvis", 0), { variant: "vardorvis" });
    vardorvis.observe({}, run.facts, { run, engine: engine({ tick: 100, npcs: [{ id: "vardorvis", vitals: { hp: 231 } }], player: { position: [41, 26] } }) });
    vardorvis.observe({}, run.facts, { run, engine: engine({ tick: 200, npcs: [{ id: "vardorvis", vitals: { hp: 150 } }], player: { position: leaveAt ?? [43, 28] } }) });
    return run;
  };
  const axe = task("vardorvis", "Axe Enthusiast");
  assert.equal(axe.check(Object.assign(axes(), { killTick: 400 })), true);
  assert.equal(axe.check(Object.assign(axes(), { killTick: 399 })), false, "299 ticks");
  assert.equal(axe.check(Object.assign(axes([44, 26]), { killTick: 400 })), false, "out of the centre");
}

console.log("vardorvis combat achievements ok");
