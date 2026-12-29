// The salve amulets against the undead (client/engine/playerAttack/profiles.js, getSalveRatio). WIKI (Salve
// amulet(ei), its comparison table): melee 16.67% with the plain amulet and (i), 20% with (e) and (ei); ranged 16.67%
// with (i), 20% with (ei); magic 15% with (i), 20% with (ei); nothing on a target that is not undead. They replace the
// Slayer helmet's bonus instead of stacking with it.
// For magic the accuracy is a stage of the profile and the damage is added to the magic damage bonus (WIKI: Maximum
// magic hit; client/engine/combatFormulas.js), so with magic damage gear the two bonuses add: they do not multiply.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { selectPlayerAttackProfile, getSalveMagicDamageBonus } = await import("../client/engine/playerAttack/profiles.js");
const { getFormulaMaxHit } = await import("../client/engine/combatFormulas.js");
const { buildPlayerAttackPlan } = await import("../client/engine/playerAttack/plan.js");

// The profile's max hit and attack roll stages, as fractions, for this amulet, style and target.
function stages({ amuletId, formulaStyle, undead = true, headId }) {
  const resources = formulaStyle === "magic" ? { kind: "spell", spellId: "Fire Surge" } : formulaStyle === "ranged" ? { kind: "ammo", ammoId: 9244 } : { kind: "none" };
  const profile = selectPlayerAttackProfile({
    weaponId: formulaStyle === "magic" ? 21006 : formulaStyle === "ranged" ? 9185 : 4151,
    amuletId, headId, formulaStyle, resources, targetSize: 1,
    targetAttributes: undead ? ["undead"] : [],
  });
  const fractions = (list) => (list ?? []).map(({ numerator, denominator }) => numerator / denominator);
  return { maxHit: fractions(profile.maxHit.stages), accuracy: fractions(profile.hit.accuracy.attackRollStages) };
}
const near = (a, b) => Math.abs(a - b) < 1e-9;
const bonus = (args) => {
  const { maxHit, accuracy } = stages(args);
  const product = (list) => list.reduce((total, value) => total * value, 1);
  return [product(maxHit), product(accuracy)];
};

for (const [amuletId, style, expected] of [
  [4081, "melee_slash", 7 / 6], [4081, "ranged", 1], [4081, "magic", 1],
  [10588, "melee_slash", 6 / 5], [10588, "ranged", 1],
  [12017, "melee_slash", 7 / 6], [12017, "ranged", 7 / 6], [12017, "magic", 23 / 20],
  [12018, "melee_slash", 6 / 5], [12018, "ranged", 6 / 5], [12018, "magic", 6 / 5],
  [26782, "magic", 6 / 5],
]) {
  const [damage, accuracy] = bonus({ amuletId, formulaStyle: style });
  // Magic: the profile's stage is the accuracy's only; the damage is the formula's (below).
  assert.ok(near(damage, style === "magic" ? 1 : expected) && near(accuracy, expected), `${amuletId} ${style}: ${damage} ${accuracy}`);
}

// Magic damage: the amulet's bonus in tenths of a percent, for the formula's magic damage sum.
const undead = ["undead"];
assert.equal(getSalveMagicDamageBonus(12017, undead), 150);
assert.equal(getSalveMagicDamageBonus(12018, undead), 200);
assert.equal(getSalveMagicDamageBonus(26782, undead), 200);
for (const [amuletId, attributes] of [[4081, undead], [10588, undead], [undefined, undead], [12018, []], [12018, undefined]]) assert.equal(getSalveMagicDamageBonus(amuletId, attributes), 0, String(amuletId));
// WIKI (Maximum magic hit): floor(base x (1 + magic damage + salve)). Fire Surge (24) with 25% magic damage and the
// (ei): floor(24 x 1.45) = 34, not floor(floor(24 x 1.25) x 6/5) = 36; with the (i), floor(24 x 1.40) = 33, not 34.
const caster = (salveMagicDamageBonus) => ({ kind: "player", levels: { attack: 99, strength: 99, defence: 99, ranged: 99, magic: 99 }, stance: "Other", voidSet: "none", magicBaseMaxHit: 24, salveMagicDamageBonus });
const magicGear = (magicDamage) => ({
  attackStab: 0, attackSlash: 0, attackCrush: 0, attackMagic: 0, attackRanged: 0, defenceStab: 0, defenceSlash: 0, defenceCrush: 0, defenceMagic: 0, defenceRanged: 0,
  meleeStrength: 0, rangedStrength: 0, magicDamage, prayer: 0, attackSpeed: 5, attackRange: 10,
});
assert.equal(getFormulaMaxHit(caster(undefined), "magic", magicGear(25)), 30);
assert.equal(getFormulaMaxHit(caster(getSalveMagicDamageBonus(12018, undead)), "magic", magicGear(25)), 34);
assert.equal(getFormulaMaxHit(caster(getSalveMagicDamageBonus(12017, undead)), "magic", magicGear(25)), 33);
assert.equal(getFormulaMaxHit(caster(getSalveMagicDamageBonus(12018, undead)), "magic", magicGear(0)), 28, "floor(24 x 1.20)");
// The same through the plan of an attack (plan.js), which passes the bonus to the formula: Fire Surge by hand with 25%
// magic damage worn, at a monster of level 1. The accuracy is the amulet's stage still.
const stat = (level) => ({ current: level, max: level });
const planned = (amulet, attributes) => {
  const resources = { kind: "spell", spellId: "Fire Surge" };
  const target = {
    npcTypeId: 1, size: 1,
    formulaStats: {
      attributes,
      levels: { attack: 1, strength: 1, defence: 1, ranged: 1, magic: 1 },
      offensive: { atk: 0, str: 0, ranged: 0, rangedStr: 0, magic: 0, magicStr: 0 },
      defensive: { stab: 0, slash: 0, crush: 0, magic: 0, rangedLight: 0, rangedStandard: 0, rangedHeavy: 0 },
    },
  };
  const profile = selectPlayerAttackProfile({ weaponId: 21006, amuletId: amulet, formulaStyle: "magic", resources, targetSize: 1, targetAttributes: attributes });
  const plan = buildPlayerAttackPlan({
    player: {
      equipment: { weapon: 21006, amulet },
      equipmentStats: magicGear(25),
      stats: { attack: stat(99), strength: stat(99), defence: stat(99), ranged: stat(99), magic: stat(99), prayer: stat(99), hitpoints: stat(99) },
      selectedAttackStyleIndex: 0, independentPrayers: [],
    },
    target, formulaStyle: "magic", resources, attackSpeedTicks: 5, delivery: { style: "magic" }, application: {}, profile, manualCast: true,
  });
  return { maxHit: plan.hits[0].damage.base.maximumInclusive, chance: plan.hits[0].accuracy.chance };
};
const bare = planned(undefined, undead);
assert.equal(bare.maxHit, 30);
assert.equal(planned(12018, undead).maxHit, 34);
assert.equal(planned(12017, undead).maxHit, 33);
assert.equal(planned(12018, []).maxHit, 30, "not undead");
assert.ok(planned(12018, undead).chance > planned(12017, undead).chance && planned(12017, undead).chance > bare.chance, "the accuracy stage stays");
assert.equal(planned(12018, []).chance, bare.chance);
// Not undead: nothing.
assert.deepEqual(bonus({ amuletId: 12018, formulaStyle: "melee_slash", undead: false }), [1, 1]);
// With a Slayer helmet (i) the amulet's applies instead: the ranged 20%, not 20% and 15%.
const [helmAndSalve] = bonus({ amuletId: 12018, formulaStyle: "ranged", headId: 11865 });
assert.ok(near(helmAndSalve, 6 / 5), String(helmAndSalve));
const [helmAlone] = bonus({ formulaStyle: "ranged", headId: 11865 });
assert.ok(near(helmAlone, 23 / 20), String(helmAlone));

console.log("ok: the salve amulets");
