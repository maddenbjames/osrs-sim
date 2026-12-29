// Duke Sucellus's combat achievements (client/encounters/duke-sucellus/combatAchievements.js), on made-up fights.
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

  // Duke: the icicles' chip is forgiven; his magic fails it even for a 0 on the prayer.
  assert.equal(fails("duke_sucellus", "Cold Feet", fight({ "Duke Sucellus' icicles": hit(3, { damaged: 3 }) })), false);
  assert.equal(fails("duke_sucellus", "Cold Feet", fight({ "Duke Sucellus": hit(1) })), true);
  assert.equal(fails("duke_sucellus", "Cold Feet", fight({}, { ran: true })), true);
  const duke = getCombatAchievements("duke_sucellus").judges ?? null;
  assert.equal(duke, null, "the judges are folded into the tasks");
  const { dukeSucellusCombatAchievements } = await import("../client/encounters/duke-sucellus/combatAchievements.js");
  const offBeat = (his) => {
    const facts = {};
    dukeSucellusCombatAchievements.observe({}, facts, { events: [{ type: "attack_started", sourceId: "player", targetId: "duke-sucellus" }, ...(his ? [{ type: "zuk_attack", sourceId: "duke-sucellus" }] : [])] });
    return facts.offBeat;
  };
  assert.equal(offBeat(true), undefined, "on his tick");
  assert.equal(offBeat(false), true, "off his tick");
}

console.log("duke-sucellus combat achievements ok");
