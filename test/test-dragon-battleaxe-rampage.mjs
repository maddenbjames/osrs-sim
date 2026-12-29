// The Dragon battleaxe's Rampage (client/engine/specialAttacks.js, applyRampage), on the determinism harness's
// engine/melee-weapons (tools/determinism/scenarios/engine.mjs) with the battleaxe: WIKI (Dragon battleaxe), 100%;
// Attack, Defence, Ranged and Magic each drop by 10%, and Strength rises by 10 + a quarter of the levels drained.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/engine.mjs";

await loadEnvironment();
const base = scenarios.find((scenario) => scenario.name === "engine/melee-weapons");
const seen = {};
await runScenario({
  ...base,
  ticks: 6,
  mechanics: { ...base.mechanics, infiniteSpecialAttack: false },
  equipment: { ...base.equipment, weapon: 1377, shield: undefined },
  inventory: [],
  stats: {
    attack: { current: 99, max: 99 }, strength: { current: 99, max: 99 }, defence: { current: 99, max: 99 }, ranged: { current: 99, max: 99 },
    magic: { current: 99, max: 99 }, prayer: { current: 99, max: 99 }, hitpoints: { current: 99, max: 99 }, agility: { current: 99, max: 99 },
  },
  script(tick, api) {
    if (tick === 2) api.act({ type: "specialAttackToggle" });
  },
}, {
  onTick(tick, engine) {
    const player = engine.player();
    seen[tick] = {
      stats: Object.fromEntries(["attack", "strength", "defence", "ranged", "magic"].map((name) => [name, player.stats[name].current])),
      energy: player.specialAttack.energy,
    };
  },
});
// 9 from each of the four (10% of 99), 36 in all: Strength 99 + 10 + 9 = 118, the wiki's example.
const after = seen[3];
assert.deepEqual(after.stats, { attack: 90, strength: 118, defence: 90, ranged: 90, magic: 90 }, JSON.stringify(seen));
assert.deepEqual([seen[1].energy, after.energy], [100, 0], "100% of the energy");
console.log("ok: Rampage");
