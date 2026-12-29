// Yama's combat achievements (client/encounters/yama/combatAchievements.js), on made-up ticks.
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
  // Yama's whole fight: his own judges, on made-up ticks (client/encounters/yama/combatAchievements.js).
  const { yamaCombatAchievements: yama } = await import("../client/encounters/yama/combatAchievements.js");
  const tasks = getCombatAchievements("yama_full").tasks;
  const judge = (name) => tasks.find((task) => task.name === name);
  assert.equal(tasks.filter((task) => task.tracked).length, 11);
  // Contractually Unbound: a kill of the whole fight under a contract, which counts as Yama's.
  assert.equal(judge("Contractually Unbound").check({ variant: "yama_full" }), false);
  assert.equal(judge("Contractually Unbound").check({ variant: "yama_full_forfeit_breath" }), true);
  assert.equal(getCombatAchievements("yama_full_forfeit_breath").kind, "yama_full", "kept with his whole fight's progress");
  assert.equal(getCombatAchievements("yama_p3").tasks.some((task) => task.tracked), false, "phase 3 alone judges none");
  const world = (npcs = []) => ({ getNpcs: () => npcs });
  const engine = ({ npcs = [], position = [32, 37], hp = 99, history = [] } = {}) => ({ worldState: world(npcs), player: () => ({ position, vitals: { hp } }), damageHistory: history });
  const hits = (source, seen) => ({ [source]: { count: 1, damage: 10, damaged: 1, unprayed: 0, unprayedDamaged: 0, unprayedDamagedBy: {}, ...seen } });
  const fight = (more = {}) => ({ hits: {}, facts: {}, ...more });

  // Shadow dancer: a shadow's hit, his ranged off prayer, or a crash landing two tiles off.
  assert.equal(judge("Shadow dancer").check(fight({ hits: hits("Yama's fire") })), true);
  assert.equal(judge("Shadow dancer").check(fight({ hits: hits("Waves") })), false);
  assert.equal(judge("Shadow dancer").check(fight({ hits: hits("YamaAttack", { unprayedDamaged: 1, unprayedDamagedBy: { magic: 1 } }) })), true);
  assert.equal(judge("Shadow dancer").check(fight({ hits: hits("YamaAttack", { unprayedDamaged: 1, unprayedDamagedBy: { range: 1 } }) })), false);
  const crash = {};
  yama.observe({ phase: "p3" }, crash, { events: [{ type: "fireball_impact", targetPosition: [33, 38] }], engine: engine() });
  assert.equal(crash.farFromCrash, undefined, "one tile off");
  yama.observe({ phase: "p3" }, crash, { events: [{ type: "fireball_impact", targetPosition: [34, 37] }], engine: engine() });
  assert.equal(crash.farFromCrash, true, "two tiles off");

  // Fire fighter: a void flare killed after an ordinary attack, not after a special.
  const flare = { id: "voidflare-1", archetypeId: "voidflare" };
  const flares = {};
  const attack = (usingSpecialAttack) => ({ type: "attack_started", sourceId: "player", targetId: flare.id, usingSpecialAttack });
  yama.observe({ phase: "p1" }, flares, { events: [attack(false), attack(true)], engine: engine({ npcs: [flare] }) });
  yama.observe({ phase: "p1" }, flares, { events: [{ type: "actor_died", actorId: flare.id }], engine: engine({ npcs: [flare] }) });
  assert.equal(flares.flareNotSpecial, undefined, "its last attack a special");
  yama.observe({ phase: "p1" }, flares, { events: [attack(false)], engine: engine({ npcs: [flare] }) });
  yama.observe({ phase: "p1" }, flares, { events: [{ type: "actor_died", actorId: flare.id }], engine: engine({ npcs: [flare] }) });
  assert.equal(flares.flareNotSpecial, true);
  assert.equal(judge("Fire fighter").check(fight({ hits: hits("Burn") })), false);
  assert.equal(judge("Fire fighter").check(fight({ hits: hits("VoidFlare") })), true, "a flare's explosion is not fire");

  // Back so soon?: the Judge attacked on a style he prays against, and two hits in one exile.
  const theJudge = { id: "yama-judge", overheadPrayers: ["range", "melee"] };
  const wrong = {};
  const atJudge = (style) => ({ type: "attack_started", sourceId: "player", targetId: theJudge.id, style });
  yama.observe({ phase: "judge1" }, wrong, { events: [], engine: engine({ npcs: [theJudge] }) });
  yama.observe({ phase: "judge1" }, wrong, { events: [atJudge("magic")], engine: engine({ npcs: [theJudge] }) });
  assert.equal(wrong.judgeWrongStyle, undefined);
  yama.observe({ phase: "judge1" }, wrong, { events: [atJudge("melee")], engine: engine({ npcs: [theJudge] }) });
  assert.equal(wrong.judgeWrongStyle, true);
  const exile = {};
  const hit = (tick) => ({ tick, targetId: "player", source: "Cavern", effectiveDamage: 6 });
  const history = [hit(10)];
  yama.observe({ phase: "judge1" }, exile, { events: [], engine: engine({ history }) });
  yama.observe({ phase: "p2" }, exile, { events: [], engine: engine({ history }) });
  history.push(hit(90));
  yama.observe({ phase: "judge2" }, exile, { events: [], engine: engine({ history }) });
  assert.equal(exile.exileHitTwice, undefined, "one hit in each of two exiles");
  history.push(hit(95));
  yama.observe({ phase: "judge2" }, exile, { events: [], engine: engine({ history }) });
  assert.equal(exile.exileHitTwice, true);

  // Contract Choreographer: the chamber's shaking and a poison are not avoidable; a flare's explosion is.
  assert.equal(judge("Contract Choreographer").check(fight({ hits: { ...hits("Cavern"), ...hits("Poison") } })), true);
  assert.equal(judge("Contract Choreographer").check(fight({ hits: hits("VoidFlare") })), false);

  // No toppings, no drinks: a potion on his throne is allowed, one in the fight is not; a heal of more than 1.
  const meal = {};
  yama.observe({ phase: "throne" }, meal, { events: [{ type: "item_consumed", track: "potion", itemId: 10925 }], engine: engine() });
  assert.equal(meal.consumed, undefined);
  yama.observe({ phase: "p1" }, meal, { events: [{ type: "item_consumed", track: "potion", itemId: 10925 }], engine: engine() });
  assert.equal(meal.consumed, true);
  const heal = {};
  yama.observe({ phase: "p1" }, heal, { events: [], engine: engine({ hp: 50 }) });
  yama.observe({ phase: "p1" }, heal, { events: [], engine: engine({ hp: 51 }) });
  assert.equal(heal.healed, undefined, "natural regeneration");
  yama.observe({ phase: "p1" }, heal, { events: [], engine: engine({ hp: 60 }) });
  assert.equal(heal.healed, true);
}

console.log("yama combat achievements ok");
