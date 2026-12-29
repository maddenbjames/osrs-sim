// Phosani's Nightmare's combat achievements (client/encounters/phosanis-nightmare/combatAchievements.js), on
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
  // Dreamland Express.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((t) => t.name === name);
  const hit = (count, extra = {}) => ({ count, damage: 0, damaged: 0, unprayed: 0, unprayedDamaged: 0, ...extra });
  const fight = (hits = {}, more = {}) => Object.assign(newRun("x", 0), { ended: "kill", killTick: 50, lastTick: 50, hits }, more);
  const fails = (kind, name, run) => Boolean(task(kind, name).failed(run));
  assert.equal(fails("phosanis_nightmare", "Dreamland Express", fight({ Sleepwalker: hit(1) })), true);
}

{
  // Her prayer disable seen, and a husk or parasite hit twice.
  const { phosanisNightmareCombatAchievements: phosani } = await import("../client/encounters/phosanis-nightmare/combatAchievements.js");
  const engineWith = (activePrayer) => ({ player: () => ({ activePrayer }) });
  const attack = { type: "zuk_attack", sourceId: "phosanis-nightmare" };
  const facts = {};
  const third = { phase: 3 };
  phosani.observe(third, facts, { events: [], engine: engineWith("ProtectMagic") });
  phosani.observe(third, facts, { events: [attack], engine: engineWith("ProtectMagic") });
  assert.equal(facts.prayerDisabled, undefined, "kept on through her attack");
  phosani.observe(third, facts, { events: [attack], engine: engineWith(null) });
  assert.equal(facts.prayerDisabled, true, "off as she attacked");
  // WIKI: the disable is in her third phase only; a protection turned off as she attacks before it is the player's.
  const early = {};
  phosani.observe({ phase: 2 }, early, { events: [], engine: engineWith("ProtectMagic") });
  phosani.observe({ phase: 2 }, early, { events: [attack], engine: engineWith(null) });
  assert.equal(early.prayerDisabled, undefined, "off as she attacked in her second phase");
  const crush = {};
  const hit = (targetId) => ({ type: "hit_applied", targetId, damage: 20 });
  phosani.observe({}, crush, { events: [hit("nightmare-husk-0-magic"), hit("nightmare-parasite-1")], engine: engineWith(null) });
  assert.equal(crush.crushMissed, undefined);
  phosani.observe({}, crush, { events: [hit("nightmare-parasite-1")], engine: engineWith(null) });
  assert.equal(crush.crushMissed, true);
}

{
  // Perfect Phosani's Nightmare.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((each) => each.name === name);
  const engine = ({ tick = 10, player = {}, npcs = [], history = [] } = {}) => ({
    getState: () => ({ currentTick: tick }), player: () => player, worldState: { getNpcs: () => npcs }, damageHistory: history,
  });

  // Phosani's Nightmare: husks, the power blast and weakened parasites only; no spore; no full-grown burst.
  const { phosanisNightmareCombatAchievements: phosani } = await import("../client/encounters/phosanis-nightmare/combatAchievements.js");
  const perfect = task("phosanis_nightmare", "Perfect Phosani's Nightmare");
  const hit = (source, sourceNpcTypeId, effectiveDamage = 10) => ({ targetId: "player", source, sourceNpcTypeId, effectiveDamage });
  const pn = newRun("phosanis_nightmare", 0);
  const ph = [hit("Husk", 9466), hit("The Nightmare's blast"), hit("Parasite", 9469), hit("Phosani's Nightmare", 9416, 0)];
  phosani.observe({}, pn.facts, { events: [], run: pn, engine: engine({ history: ph }) });
  assert.equal(perfect.check(pn), true);
  ph.push(hit("Parasite", 9468));
  phosani.observe({}, pn.facts, { events: [], run: pn, engine: engine({ history: ph }) });
  assert.equal(perfect.check(pn), false, "a parasite at full strength");
  const message = (text) => ({ type: "game_message", segments: [{ text }] });
  const spore = newRun("phosanis_nightmare", 0);
  phosani.observe({}, spore.facts, { events: [message("The Nightmare's spores have infected you, making you feel drowsy!")], run: spore, engine: engine() });
  assert.equal(perfect.check(spore), false);
  const burst = newRun("phosanis_nightmare", 0);
  phosani.observe({}, burst.facts, { events: [message("The parasite bursts out of you, weakened by your potion!")], run: burst, engine: engine() });
  assert.equal(perfect.check(burst), true);
  phosani.observe({}, burst.facts, { events: [message("The parasite bursts out of you, fully grown!")], run: burst, engine: engine() });
  assert.equal(perfect.check(burst), false);
}

console.log("phosanis-nightmare combat achievements ok");
