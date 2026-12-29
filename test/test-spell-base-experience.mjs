// A cast spell's base Magic experience (client/data/combatSpells.js, getSpellBaseExperience; awarded in
// client/engine/playerAttack/launch.js, awardAttackXp): WIKI (Combat spells) the spell's base experience on every
// cast, splashes included, and 2 Magic experience a point of damage. On engine/spells-standard's set-up
// (tools/determinism/scenarios/engine.mjs), Fire Surge autocast on Yama.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/engine.mjs";
import { attack, boss } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const { getSpellBaseExperience } = await import("../client/data/combatSpells.js");
assert.equal(getSpellBaseExperience("Fire Surge"), 50.5);
assert.equal(getSpellBaseExperience("Ice Barrage"), 52);
assert.equal(getSpellBaseExperience("Dark Demonbane"), 43.5);

const base = scenarios.find((scenario) => scenario.name === "engine/spells-standard");
const casts = [];
await runScenario({
  ...base,
  ticks: 40,
  script(tick, api) {
    if (tick !== 1) return;
    api.act({ type: "attackStyleChange", index: 3 });
    api.act({ type: "selectedSpellChange", spellName: "Fire Surge" });
    attack(api, boss(api).id);
  },
}, {
  onTick(tick, engine) {
    const player = engine.player();
    for (const event of engine.getLastTickEvents()) {
      if (event.type === "attack_started" && event.sourceId === player.id) casts.push({ tick, magicXp: player.xpCounters.magic ?? 0 });
    }
  },
});
// Each cast's Magic experience: 50.5 for a splash, more for a hit (the damage's part raised by Yama's experience bonus).
assert.ok(casts.length >= 4, JSON.stringify(casts));
let before = 0;
let splashes = 0;
for (const cast of casts) {
  const gained = cast.magicXp - before;
  assert.ok(gained >= 50.5 - 1e-9, "cast on " + cast.tick + ": " + gained);
  if (Math.abs(gained - 50.5) < 1e-9) splashes += 1;
  before = cast.magicXp;
}
assert.ok(splashes > 0, "a splash gives the base experience alone: " + JSON.stringify(casts));
console.log("ok: spells' base experience", casts.length, "casts,", splashes, "for nothing");
