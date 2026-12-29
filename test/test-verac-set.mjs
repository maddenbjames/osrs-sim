// Verac's set, Defiler (WIKI: Verac the Defiled's equipment): "Attacks have a 25% chance of having a guaranteed
// hit, ignoring accuracy ... when the effect activates against monsters, the attack will do 1 extra damage."
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, boss, meleeGear } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");
const { wearsVeracSet } = await import("../client/engine/barrowsSets.js");

const set = { head: 4753, weapon: 4755, body: 4757, legs: 4759 };
assert.ok(wearsVeracSet(set));
assert.ok(wearsVeracSet({ head: 4979, weapon: 4982, body: 4990, legs: 4995 }), "degraded pieces count");
for (const slot of Object.keys(set)) assert.ok(!wearsVeracSet({ ...set, [slot]: undefined }), `not without the ${slot}`);

// The attack's effect: on a melee attack in the full set, whole or degraded, and on no other.
const profile = (extra) => selectPlayerAttackProfile({ weaponId: 4755, headId: 4753, bodyId: 4757, legsId: 4759, formulaStyle: "melee_crush", isSpecialAttack: false, targetAttributes: [], ...extra });
assert.deepEqual(profile({}).hit.proc, { kind: "veracHit", chancePercent: 25, extraDamage: 1 });
assert.deepEqual(profile({ weaponId: 4985, legsId: 4994 }).hit.proc, { kind: "veracHit", chancePercent: 25, extraDamage: 1 });
assert.equal(profile({ headId: 10828 }).hit.proc, undefined, "three pieces");
assert.equal(profile({ weaponId: 4151, formulaStyle: "melee_slash" }).hit.proc, undefined, "another weapon");

// In a fight: the preview against Yama, standing as a training dummy.
const dummy = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
async function fight(equipment) {
  let preview;
  const hits = [];
  let before;
  await runScenario(
    { name: "verac", kind: "yama_p3", seed: 7, ticks: 500, mechanics: dummy, inventory: [], equipment, script: (tick, api) => tick % 50 === 1 && boss(api) && attack(api, boss(api).id) },
    {
      onTick(tick, engine) {
        if (tick === 3) preview = engine.getAdjustedTheoreticalDps();
        const yama = engine.worldState.getNpcs().find((npc) => npc.vitals);
        if (!yama) return;
        if (before !== undefined && yama.vitals.hp < before) hits.push(before - yama.vitals.hp);
        before = yama.vitals.hp;
      },
    },
  );
  return { preview, hits };
}
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} against ${expected}`);
const chance = (attackRoll, defenceRoll) => (attackRoll > defenceRoll ? 1 - (defenceRoll + 2) / ((attackRoll + 1) * 2) : attackRoll / ((defenceRoll + 1) * 2));

const worn = { ...meleeGear.equipment, ...set, shield: undefined };
const { preview, hits } = await fight(worn);
const plain = chance(preview.baseAttackRoll, preview.baseDefenceRoll);
// A quarter of attacks land by the effect; the rest make their roll.
near(preview.accuracy, 0.25 + 0.75 * plain, "the chance to hit");
// The effect's hit is 1 to the max hit + 1; an ordinary one 0 to the max hit.
assert.equal(preview.maximumRolledDamagePerAttack, preview.baseMaxHit + 1);
near(preview.expectedRolledDamagePerAttack, 0.25 * (preview.baseMaxHit / 2 + 1) + 0.75 * plain * (preview.baseMaxHit / 2), "the damage expected of an attack");
assert.ok(hits.length >= 10 && Math.max(...hits) <= preview.baseMaxHit + 1, `${hits.length} hits, none over the max + 1`);

// Three pieces: an ordinary flail.
const three = await fight({ ...worn, head: meleeGear.equipment.head });
near(three.preview.accuracy, chance(three.preview.baseAttackRoll, three.preview.baseDefenceRoll), "three pieces");
assert.equal(three.preview.maximumRolledDamagePerAttack, three.preview.baseMaxHit);
assert.ok(three.hits.length < hits.length, "and fewer hits land");
console.log("ok");
