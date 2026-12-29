// The Inferno's combat achievements, waves 1 to 69 (client/encounters/inferno/combatAchievements.js), on made-up
// ticks.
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
  // The Inferno, waves 1 to 69: its own judges, on made-up ticks (client/encounters/inferno/combatAchievements.js).
  const { infernoCombatAchievements: inferno } = await import("../client/encounters/inferno/combatAchievements.js");
  const tasks = getCombatAchievements("inferno").tasks;
  const judge = (name) => tasks.find((task) => task.name === name);
  assert.equal(tasks.filter((task) => task.tracked).length, 12);
  const engine = ({ tick = 10, hp = 99, weapon, history = [] } = {}) => ({ getState: () => ({ currentTick: tick }), player: () => ({ vitals: { hp }, equipment: { weapon } }), damageHistory: history });
  const wave = (n, more = {}) => ({ wave: n, startWave: 1, pillars: [{ intact: true }, { intact: true }, { intact: true }], ...more });
  const observe = (state, run, events = [], options = {}) => inferno.observe(state, run.facts, { events, run, engine: options.engine ?? engine(options) });

  // A run from a later wave, or on a kept wave, is a practice: it does not count.
  const later = newRun("inferno", 0);
  observe(wave(30, { startWave: 30 }), later);
  assert.deepEqual([...later.assisted], ["started at wave 30"]);
  const pinned = newRun("inferno", 0);
  observe(wave(12, { pinnedWave: 12 }), pinned);
  assert.deepEqual([...pinned.assisted], ["a wave kept on"]);
  const full = newRun("inferno", 0);
  observe(wave(1), full);
  assert.equal(full.assisted.size, 0, "from wave 1");

  // Half-Way There, The Floor Is Lava, Jad? What Are You Doing Here?.
  observe(wave(10), full, [{ type: "zuk_death", npcKind: "mager" }, { type: "inferno_ability", ability: "meleer_dig_down" }]);
  assert.equal(judge("Half-Way There").check(full), true);
  assert.equal(judge("The Floor Is Lava").check(full), false);
  const jad69 = newRun("inferno", 0);
  observe(wave(68), jad69, [{ type: "zuk_death", npcKind: "jad" }]);
  assert.equal(judge("Jad? What Are You Doing Here?").check(jad69), true, "wave 68's Jads may die");
  observe(wave(69), jad69, [{ type: "zuk_death", npcKind: "jad" }]);
  assert.equal(judge("Jad? What Are You Doing Here?").check(jad69), false);

  // Playing with Jads: wave 68 ended within 50 ticks of its first Jad's death.
  const jads = (endTick) => {
    const run = newRun("inferno", 0);
    observe(wave(68), run, [{ type: "zuk_death", npcKind: "jad" }], { tick: 100 });
    observe(wave(68), run, [{ type: "zuk_death", npcKind: "jad" }], { tick: 110 });
    observe(wave(69), run, [], { tick: endTick });
    return run;
  };
  assert.equal(judge("Playing with Jads").check(jads(150)), true);
  assert.equal(judge("Playing with Jads").check(jads(151)), false);

  // No Luck Required: Zuk's attack at the player (not at his shield), or a Jad's damage (by its type).
  const luck = newRun("inferno", 0);
  observe(wave(69), luck, [{ type: "zuk_attack", sourceId: "zuk", targetId: "zuk_shield" }]);
  assert.equal(judge("No Luck Required").check(luck), true);
  observe(wave(69), luck, [], { history: [{ targetId: "player", effectiveDamage: 30, sourceNpcTypeId: 7704 }] });
  assert.equal(judge("No Luck Required").check(luck), false);
  const zukHit = newRun("inferno", 0);
  observe(wave(69), zukHit, [{ type: "zuk_attack", sourceId: "zuk", targetId: "player" }]);
  assert.equal(judge("No Luck Required").check(zukHit), false);

  // Nibblers, Begone! (a pillar down before wave 67), Wasn't Even Close (below 50), the gear.
  const pillars = newRun("inferno", 0);
  observe(wave(67, { pillars: [{ intact: false }] }), pillars);
  assert.equal(judge("Nibblers, Begone!").check(pillars), true, "from wave 67 on");
  observe(wave(66, { pillars: [{ intact: false }] }), pillars);
  assert.equal(judge("Nibblers, Begone!").check(pillars), false);
  const close = newRun("inferno", 0);
  observe(wave(5), close, [], { hp: 50 });
  assert.equal(judge("Wasn't Even Close").check(close), true);
  observe(wave(5), close, [], { hp: 49 });
  assert.equal(judge("Wasn't Even Close").check(close), false);
  const gear = newRun("inferno", 0);
  observe(wave(69), gear, [], { weapon: 20997 });
  assert.equal(judge("Facing Jad Head-on II").check(gear), true, "a bow on wave 69");
  assert.equal(judge("Budget Setup").check(gear), false);
  observe(wave(68), gear, [], { weapon: 22323 /* Sanguinesti staff */ });
  assert.equal(judge("Facing Jad Head-on II").check(gear), false);
  const melee = newRun("inferno", 0);
  observe(wave(40), melee, [], { weapon: 4151 /* Abyssal whip */ });
  assert.equal(judge("Facing Jad Head-on II").check(melee), true);
  melee.spells.add("Ice Barrage");
  assert.equal(judge("Nibbler Chaser").check(melee), false);

  // Five completions; the speed task's 65 minutes (6,499 ticks under).
  assert.equal(judge("Inferno Grandmaster").check({}, { kills: 5 }), true);
  assert.equal(judge("Inferno Speed-Runner").check(Object.assign(newRun("inferno", 0), { killTick: 6499 })), true);
  assert.equal(judge("Inferno Speed-Runner").check(Object.assign(newRun("inferno", 0), { killTick: 6500 })), false);
}

console.log("inferno combat achievements ok");
