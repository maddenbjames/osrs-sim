// Karil's and Ahrim's sets with the Amulet of the Damned (WIKI: Amulet of the Damned). Karil's: "25% chance of
// hitting twice with one attack. The second hit will deal half the damage of the first hit." Ahrim's: "a 25% chance
// for any combat spell to deal a hit with 30% increased damage."
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, boss, castOn, magicGear, rangedGear } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");
const { wearsDamnedKarilSet, wearsDamnedAhrimSet } = await import("../client/engine/barrowsSets.js");

const karil = { head: 4732, weapon: 4734, body: 4736, legs: 4738 };
const ahrim = { head: 4708, weapon: 4710, body: 4712, legs: 4714 };
const damned = 12851;
for (const [set, wears] of [[karil, wearsDamnedKarilSet], [ahrim, wearsDamnedAhrimSet]]) {
  assert.ok(wears({ ...set, amulet: damned }));
  assert.ok(wears({ ...set, amulet: 12853 }), "the used amulet counts");
  assert.ok(!wears(set), "not without the amulet");
  for (const slot of Object.keys(set)) assert.ok(!wears({ ...set, amulet: damned, [slot]: undefined }), `not without the ${slot}`);
}
assert.ok(wearsDamnedKarilSet({ head: 4931, weapon: 4934, body: 4942, legs: 4947, amulet: damned }), "degraded pieces count");
assert.ok(wearsDamnedAhrimSet({ head: 4859, weapon: 4862, body: 4870, legs: 4875, amulet: damned }), "degraded pieces count");

// The attack's profile.
const profile = (set, formulaStyle, extra) =>
  selectPlayerAttackProfile({ weaponId: set.weapon, headId: set.head, bodyId: set.body, legsId: set.legs, amuletId: damned, formulaStyle, isSpecialAttack: false, targetAttributes: [], ...extra });
const twice = profile(karil, "ranged", { resources: { kind: "ammo", ammoId: 4740 } });
assert.equal(twice.kind, "priorDamageHits");
assert.deepEqual(twice.followUps, [{ referenceHitIndex: 0, fraction: { numerator: 1, denominator: 2 }, chancePercent: 25 }]);
assert.equal(profile(karil, "ranged", { resources: { kind: "ammo", ammoId: 4740 }, amuletId: 19547 }).kind, "singleHit", "another amulet");
assert.equal(profile(karil, "ranged", { resources: { kind: "ammo", ammoId: 4740 }, headId: 27235 }).kind, "singleHit", "three pieces");

// In a fight against Yama, standing as a training dummy: what each tick took off it, and the preview.
const dummy = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
async function fight(scenario) {
  let preview;
  const hits = [];
  let before;
  await runScenario(
    { kind: "yama_p3", ticks: 900, mechanics: dummy, inventory: [], ...scenario },
    {
      onTick(tick, engine) {
        if (tick === 3) preview = engine.getAdjustedTheoreticalDps();
        const yama = engine.worldState.getNpcs().find((npc) => npc.vitals);
        if (!yama || yama.vitals.hp <= 0) return;
        if (before !== undefined && yama.vitals.hp < before) hits.push(before - yama.vitals.hp);
        before = yama.vitals.hp;
      },
    },
  );
  return { preview, hits };
}
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} against ${expected}`);
const mean = (max, value) => Array.from({ length: max + 1 }, (_, damage) => value(damage)).reduce((a, b) => a + b, 0) / (max + 1);

// Karil's: a quarter of the hits that land bring a second of half the first.
const shoot = (equipment) =>
  fight({
    name: "karil", seed: 11, equipment: { ...rangedGear.equipment, ...karil, ...equipment }, supplies: { equippedAmmo: { id: 4740 } },
    script: (tick, api) => tick % 50 === 1 && boss(api) && attack(api, boss(api).id),
  });
const tainted = await shoot({ amulet: damned });
const max = tainted.preview.baseMaxHit;
assert.equal(tainted.preview.maximumRolledDamagePerAttack, max + Math.floor(max / 2));
near(
  tainted.preview.expectedRolledDamagePerAttack,
  tainted.preview.accuracy * mean(max, (damage) => damage + 0.25 * Math.floor(damage / 2)),
  "the damage expected of an attack",
);
assert.ok(tainted.hits.length >= 20, `${tainted.hits.length} hits`);
assert.ok(Math.max(...tainted.hits) <= max + Math.floor(max / 2), "no attack over the max hit and half of it");
assert.ok(tainted.hits.some((hit) => hit > max), "some attacks hit twice");
const plain = await shoot({});
assert.equal(plain.preview.baseMaxHit > 0 && plain.preview.maximumRolledDamagePerAttack, plain.preview.baseMaxHit, "without the amulet, one hit");
assert.ok(Math.max(...plain.hits) <= plain.preview.baseMaxHit);

// Ahrim's: a quarter of spells deal 13/10 of what they rolled.
const blighted = profile(ahrim, "magic", { resources: { kind: "spell", spellId: "Fire Surge" } });
assert.deepEqual(blighted.hit.proc, { kind: "damageRatio", chance: 0.25, numerator: 13, denominator: 10 });
assert.equal(profile(ahrim, "magic", { resources: { kind: "spell", spellId: "Fire Surge" }, amuletId: 12002 }).hit.proc, undefined, "another amulet");
assert.equal(profile(ahrim, "magic", { resources: { kind: "spell", spellId: "Fire Surge" }, legsId: 21024 }).hit.proc, undefined, "three pieces");
const cast = (equipment) =>
  fight({
    name: "ahrim", seed: 13, equipment: { ...magicGear.equipment, ...ahrim, ...equipment },
    inventory: [554, 556, 565, 21880], // fire, air, blood and wrath runes
    supplies: { spellbook: "standard", selectedSpell: "Fire Surge" },
    script: (tick, api) => tick % 5 === 1 && boss(api) && castOn(api, boss(api).id, "Fire Surge"),
  });
const surge = 24; // WIKI: Fire Surge
const blightedFight = await cast({ amulet: damned });
assert.ok(blightedFight.hits.length >= 20, `${blightedFight.hits.length} spells hit`);
// Without an amulet the spell's own magic damage is the same: its hits go no higher than the spell's max hit.
const spellMax = Math.max(...(await cast({ amulet: undefined })).hits);
assert.ok(spellMax >= surge, `Fire Surge's hits reach ${spellMax}`);
const strongest = Math.max(...blightedFight.hits);
assert.ok(strongest > spellMax, `${strongest} with the amulet, over ${spellMax} without`);
assert.ok(strongest <= Math.floor((spellMax * 13) / 10), "and no more than 13/10 of the max hit");
console.log("ok");
