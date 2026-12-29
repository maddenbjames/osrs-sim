// The Twinflame staff's second spell (client/engine/playerAttack/launch.js, getTwinflameSecondSpellDamage), on the
// determinism harness's engine/spells-standard (tools/determinism/scenarios/engine.mjs) with the staff and a script of
// its own: WIKI (Twinflame staff), a bolt, blast or wave is followed a tick later by a second for 40% of the first's
// damage, rounded down; a Surge (and a Strike) is not. inferred: nothing follows a first that splashed.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/engine.mjs";
import { attack, boss } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();

/** The hits on the boss, as [tick, damage, accurate], over 50 ticks of autocasting `spellName` with the staff. */
async function hitsWith(spellName) {
  const base = scenarios.find((scenario) => scenario.name === "engine/spells-standard");
  const hits = [];
  await runScenario({
    ...base,
    ticks: 50,
    equipment: { ...base.equipment, weapon: 30634 /* Twinflame staff */ },
    script(tick, api) {
      if (tick !== 1) return;
      api.act({ type: "attackStyleChange", index: 3 });
      api.act({ type: "selectedSpellChange", spellName });
      attack(api, boss(api).id);
    },
  }, {
    onTick(tick, engine) {
      for (const event of engine.getLastTickEvents()) if (event.type === "hit_applied" && event.targetId === "yama") hits.push([tick, event.damage, event.accurate]);
    },
  });
  return hits;
}

for (const spellName of ["Fire Wave", "Water Blast", "Earth Bolt"]) {
  const hits = await hitsWith(spellName);
  const firsts = hits.filter(([tick]) => !hits.some(([other, damage, accurate]) => other === tick - 1 && accurate && Math.floor((damage * 40) / 100) > 0));
  const landed = firsts.filter(([, damage, accurate]) => accurate && Math.floor((damage * 40) / 100) > 0);
  assert.ok(landed.length >= 2, spellName + ": " + JSON.stringify(hits));
  for (const [tick, damage] of landed) {
    const second = hits.find(([other]) => other === tick + 1);
    assert.deepEqual(second, [tick + 1, Math.floor((damage * 40) / 100), true], spellName + " after " + damage + " on " + tick + ": " + JSON.stringify(hits));
  }
  for (const [tick, , accurate] of firsts.filter(([, , accurate]) => !accurate)) {
    assert.ok(!hits.some(([other]) => other === tick + 1), spellName + ": nothing after a splash on " + tick + ": " + JSON.stringify(hits));
  }
}

{
  // A Surge is left out: one hit a cast, 6 ticks apart.
  const hits = await hitsWith("Fire Surge");
  assert.ok(hits.length >= 5, JSON.stringify(hits));
  for (const [index, [tick]] of hits.entries()) if (index > 0) assert.equal(tick - hits[index - 1][0], 6, JSON.stringify(hits));
}

console.log("ok: the Twinflame staff's second spell");
