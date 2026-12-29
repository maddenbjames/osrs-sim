// The Harmonised Nightmare staff (WIKI): an autocast spell of the standard book takes 4 ticks; a hand cast 5; an
// autocast with another staff 5 (client/engine/weapons.js, computePlayerCombatParams).
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/engine.mjs";
import { attack, boss, castOn } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const base = scenarios.find((scenario) => scenario.name === "engine/spells-standard");

async function attackTicks(weapon, { manual = false } = {}) {
  const ticks = [];
  await runScenario(
    {
      ...base,
      ticks: 30,
      equipment: { ...base.equipment, weapon },
      supplies: { ...base.supplies, selectedSpell: "Fire Surge" },
      script(tick, api) {
        if (manual) castOn(api, boss(api).id, "Fire Surge");
        // Autocast: the spell chosen and the staff's Casting style (its fourth).
        else if (tick === 1) {
          api.act({ type: "selectedSpellChange", spellName: "Fire Surge" });
          api.act({ type: "attackStyleChange", index: 3 });
          attack(api, boss(api).id);
        }
      },
    },
    {
      onTick(tick, engine) {
        if (engine.getLastTickEvents().some((event) => event.type === "attack_started" && event.sourceId === "player")) ticks.push(tick);
      },
    },
  );
  return ticks.slice(0, 5).map((tick, index, all) => (index ? tick - all[index - 1] : 0)).slice(1);
}

assert.deepEqual(await attackTicks(24423 /* Harmonised Nightmare staff */), [4, 4, 4, 4]);
assert.deepEqual(await attackTicks(24423, { manual: true }), [5, 5, 5, 5]);
assert.deepEqual(await attackTicks(21006 /* Kodai wand */), [5, 5, 5, 5]);
console.log("ok");
