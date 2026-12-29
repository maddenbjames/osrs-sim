// Araxxor's combat achievements (client/encounters/araxxor/combatAchievements.js), on made-up fights.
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

  // Araxxor: his 0 off the prayer is forgiven, an araxyte's is not; a pool's hit is not.
  assert.equal(fails("araxxor", "Perfect Araxxor", fight({ Araxxor: hit(1, { unprayed: 1 }) })), false);
  assert.equal(fails("araxxor", "Perfect Araxxor", fight({ "Acidic Araxyte": hit(1, { unprayed: 1 }) })), true);
  assert.equal(fails("araxxor", "Perfect Araxxor", fight({ "Acid pool": hit(1) })), true);
  assert.equal(fails("araxxor", "Perfect Araxxor 2", fight({}, { facts: { hitEnraged: true } })), true);
}

{
  // His speed tasks: kills in one visit within a time, with his respawn between each two (judges.js, killsWithin).
  const araxxor = getCombatAchievements("araxxor").tasks.find((task) => task.name === "Araxxor Speed-Trialist");
  assert.equal(araxxor.tracked, true);
}

{
  // His one-fact tasks.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((each) => each.name === name);
  const engine = ({ tick = 10, player = {}, npcs = [], history = [] } = {}) => ({
    getState: () => ({ currentTick: tick }), player: () => player, worldState: { getNpcs: () => npcs }, damageHistory: history,
  });

  // Araxxor: six eggs destroyed; venom immunity (poison immunity alone allowed); three araxytes (or him) killed by araxytes.
  const { araxxorCombatAchievements: araxxor } = await import("../client/encounters/araxxor/combatAchievements.js");
  const ax = newRun("araxxor", 0);
  for (let egg = 0; egg < 6; egg++) araxxor.observe({}, ax.facts, { events: [{ type: "actor_died", actorId: `araxxor-egg-${egg}` }], run: ax, engine: engine() });
  assert.equal(task("araxxor", "Relaxxor").check(ax), true);
  araxxor.observe({}, ax.facts, { events: [], run: ax, engine: engine({ player: { poisonState: { poisonVarp: -38 } } }) });
  assert.equal(task("araxxor", "Let it seep in").check(ax), true, "poison immunity only");
  araxxor.observe({}, ax.facts, { events: [], run: ax, engine: engine({ player: { poisonState: { poisonVarp: -39 } } }) });
  assert.equal(task("araxxor", "Let it seep in").check(ax), false);
  const kill = (targetId, sourceNpcTypeId) => ({ targetId, sourceNpcTypeId, hpBefore: 20, hpAfter: 0 });
  const history = [kill("araxyte-0", 13673), kill("araxyte-1", 13673), kill("araxyte-2", 0)];
  araxxor.observe({}, ax.facts, { events: [], run: ax, engine: engine({ history }) });
  assert.equal(task("araxxor", "Araxyte Betrayal").check(ax), false, "two by an araxyte, one by the player");
  history.push(kill("araxxor", 13673));
  araxxor.observe({}, ax.facts, { events: [], run: ax, engine: engine({ history }) });
  assert.equal(task("araxxor", "Araxyte Betrayal").check(ax), true, "Araxxor himself counts");
}

console.log("araxxor combat achievements ok");
