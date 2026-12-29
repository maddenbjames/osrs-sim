// The Fortis Colosseum's combat achievements: its waves' judges (client/encounters/colosseum/combatAchievements.js) and
// Sol Heredit's (client/encounters/sol-heredit/combatAchievements.js), on made-up fights.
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
  // The Colosseum's waves and Sol Heredit: two fights, each judging the tasks of its own part.
  const { colosseumCombatAchievements } = await import("../client/encounters/colosseum/combatAchievements.js");
  const waves = getCombatAchievements("colosseum");
  const sol = getCombatAchievements("sol_heredit");
  assert.notEqual(waves, sol);
  const tracked = (achievements) => achievements.tasks.filter((task) => task.tracked).map((task) => task.name).sort();
  assert.deepEqual(tracked(waves), ["Denied", "Furball", "I was here first!", "One-off"]);
  assert.deepEqual(tracked(sol), ["Colosseum Grand Champion", "I Brought Mine Too", "Perfect Footwork", "Reinforcements", "Slow Dancing in the Sand", "Sportsmanship"]);
  // Waves 4 to 8: a manticore's hit off the prayer in wave 4 spoils Furball; a heal in wave 7 spoils Denied.
  const play = (ticks) => {
    const run = newRun("colosseum", 0);
    for (const [state, events = [], manticore = 0] of ticks) {
      run.hits.Manticore = { count: manticore, damage: 0, damaged: manticore, unprayed: manticore, unprayedDamaged: manticore };
      colosseumCombatAchievements.observe(state, run.facts, { events, run });
    }
    return run.facts;
  };
  const heal = { type: "zuk_attack", attack: "colosseum_minotaur_heal" };
  const clean = play([[{ wave: 4 }], [{ wave: 5 }], [{ wave: 7 }], [{ wave: 8 }]]);
  assert.equal(clean.wave4, true);
  assert.equal(clean.wave7, true);
  const spoiled = play([[{ wave: 4 }], [{ wave: 4 }, [], 1], [{ wave: 5 }, [], 1], [{ wave: 7 }, [heal], 1], [{ wave: 8 }, [], 1]]);
  assert.equal(spoiled.wave4, undefined);
  assert.equal(spoiled.wave7, undefined);
  // One-off: wave 11 ended with Doom II, or Red Flag, or Dynamic Duo.
  const oneOff = waves.tasks.find((task) => task.name === "One-off");
  assert.equal(oneOff.check({ facts: { wave: 11, modifiers: { doom: 2 } } }), true);
  assert.equal(oneOff.check({ facts: { wave: 11, modifiers: { doom: 1 } } }), false);
  // Sol: no damage from his spear, shield, grapple or triple attack; his light beam does not count.
  const footwork = sol.tasks.find((task) => task.name === "Perfect Footwork");
  const run = Object.assign(newRun("sol_heredit", 0), { hits: { SolLightBeam: { count: 1, damage: 9, damaged: 1, unprayed: 0, unprayedDamaged: 0 } } });
  assert.equal(Boolean(footwork.failed(run)), false);
  run.hits.SolGrapple = { count: 1, damage: 30, damaged: 1, unprayed: 0, unprayedDamaged: 0 };
  assert.equal(Boolean(footwork.failed(run)), true);
  const reinforcements = sol.tasks.find((task) => task.name === "Reinforcements");
  assert.equal(reinforcements.check({ facts: { modifiers: { bees: 2, quartet: 1, solarflare: 2 } } }), true);
  assert.equal(reinforcements.check({ facts: { modifiers: { bees: 1, quartet: 1, solarflare: 2 } } }), false);
}

{
  // I was here first!: a Jaguar Warrior dying with the player's last attack at it a claw's special.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((each) => each.name === name);
  const engine = ({ tick = 10, player = {}, npcs = [], history = [] } = {}) => ({
    getState: () => ({ currentTick: tick }), player: () => player, worldState: { getNpcs: () => npcs }, damageHistory: history,
  });

  const { colosseumCombatAchievements: colosseum } = await import("../client/encounters/colosseum/combatAchievements.js");
  const jaguar = { id: "jaguar-1", npcTypeId: 12810 };
  const clawed = (usingSpecialAttack, weapon) => {
    const run = newRun("colosseum", 0);
    const at = engine({ npcs: [jaguar], player: { equipment: { weapon } } });
    colosseum.observe({ wave: 3 }, run.facts, { events: [{ type: "attack_started", sourceId: "player", targetId: jaguar.id, usingSpecialAttack }], run, engine: at });
    colosseum.observe({ wave: 3 }, run.facts, { events: [{ type: "actor_died", actorId: jaguar.id }], run, engine: at });
    return task("colosseum", "I was here first!").check(run);
  };
  assert.equal(clawed(true, 13652 /* Dragon claws */), true);
  assert.equal(clawed(false, 13652), false, "not a special");
  assert.equal(clawed(true, 4151 /* Abyssal whip */), false, "not a claw");
}

console.log("colosseum combat achievements ok");
