// Dharok's set, Wretched Strength (WIKI: Dharok the Wretched's equipment): with all four pieces a melee hit is
// multiplied, after its roll, by 1 + (maximum Hitpoints - current Hitpoints) / 100 x maximum Hitpoints / 100.
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, boss, meleeGear } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const { getDharokDamageMultiplier, wearsDharokSet } = await import("../client/engine/barrowsSets.js");

const set = { head: 4716, weapon: 4718, body: 4720, legs: 4722 };
const wearer = (hp, equipment = set, max = 99) => ({ equipment, stats: { hitpoints: { current: hp, max } }, vitals: { hp } });
const scaled = (damage, hp, max = 99) => Math.floor((damage * (10000 + (max - hp) * max)) / 10000);

// The set: all four, whole or degraded.
assert.ok(wearsDharokSet(set));
assert.ok(wearsDharokSet({ head: 4883, weapon: 4886, body: 4894, legs: 4899 }), "degraded pieces count");
for (const slot of Object.keys(set)) assert.ok(!wearsDharokSet({ ...set, [slot]: undefined }), `not without the ${slot}`);
assert.ok(!wearsDharokSet({ ...set, weapon: 4151 }), "not with another weapon");
assert.ok(!wearsDharokSet({ ...set, head: 4884 }), "a broken helm cannot be worn");

// The multiplier: the wiki's own figure, 97.02% more at 1 of 99.
assert.equal(getDharokDamageMultiplier(wearer(99), "melee_slash"), 1);
assert.equal(Math.floor(10000 * getDharokDamageMultiplier(wearer(1), "melee_slash")), 19702);
assert.equal(getDharokDamageMultiplier(wearer(1), "ranged"), 1, "melee only");
assert.equal(getDharokDamageMultiplier(wearer(1, { ...set, legs: 4087 }), "melee_crush"), 1, "the full set only");
assert.equal(getDharokDamageMultiplier(wearer(110), "melee_slash"), 1, "boosted Hitpoints take nothing off");
// Rounded down from the exact fraction, for every hit and every loss a level of 99 or of 70 allows.
for (const max of [99, 70]) {
  for (let hp = 1; hp <= max; hp++) {
    const multiplier = getDharokDamageMultiplier(wearer(hp, set, max), "melee_slash");
    for (let damage = 0; damage <= 120; damage++) assert.equal(Math.floor(damage * multiplier), scaled(damage, hp, max), `${damage} at ${hp} of ${max}`);
  }
}

// In a fight: the preview's largest hit, and each hit of the same rolls scaled. Yama stands as a training dummy.
const dummy = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
async function fight(hp, equipment) {
  let preview;
  const hits = [];
  let before;
  await runScenario(
    { name: "dharok", kind: "yama_p3", seed: 11, ticks: 200, mechanics: dummy, inventory: [], equipment, script: (tick, api) => tick === 1 && attack(api, boss(api).id) },
    {
      onTick(tick, engine) {
        const player = engine.player();
        player.vitals.hp = hp;
        player.stats.hitpoints.current = hp;
        if (tick === 3) preview = engine.getAdjustedTheoreticalDps();
        const yama = engine.worldState.getNpcs().find((npc) => npc.vitals);
        if (before !== undefined && yama.vitals.hp < before) hits.push(before - yama.vitals.hp);
        before = yama.vitals.hp;
      },
    },
  );
  return { preview, hits };
}
const worn = { ...meleeGear.equipment, ...set, shield: undefined };
const full = await fight(99, worn);
assert.equal(full.preview.maximumAppliedDamagePerAttack, full.preview.baseMaxHit, "nothing at full Hitpoints");
assert.ok(full.hits.length >= 4 && Math.max(...full.hits) <= full.preview.baseMaxHit);
for (const hp of [50, 1]) {
  const low = await fight(hp, worn);
  assert.equal(low.preview.baseMaxHit, full.preview.baseMaxHit, "the max hit rolled is the same");
  assert.equal(low.preview.maximumAppliedDamagePerAttack, scaled(full.preview.baseMaxHit, hp));
  assert.deepEqual(low.hits, full.hits.map((damage) => scaled(damage, hp)), `the same rolls, scaled, at ${hp}`);
}
// Three pieces: an ordinary greataxe.
const three = await fight(1, { ...worn, head: meleeGear.equipment.head });
assert.equal(three.preview.maximumAppliedDamagePerAttack, three.preview.baseMaxHit);
assert.deepEqual(three.hits, (await fight(99, { ...worn, head: meleeGear.equipment.head })).hits);
console.log("ok");
