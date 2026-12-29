// The obsidian melee weapons' bonuses (client/engine/playerAttack/profiles.js, applyObsidianBonuses): WIKI (Obsidian
// armour) 10% accuracy and damage with the full set; WIKI (Berserker necklace) 20% damage, stacking with the set.
// The set's 10% is a tenth of the base attack roll and of the base max hit, rounded down and added after the salve or
// Slayer helmet stage (WIKI: its DPS calculator): not a multiplier of what those gave.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");
const { buildPlayerAttackPlan } = await import("../client/engine/playerAttack/plan.js");

const fullSet = { headId: 21298, bodyId: 21301, legsId: 21304 };
const tenthOfBase = { numerator: 1, denominator: 10, ofBase: true };
const fifthMore = { numerator: 6, denominator: 5 };
// The profile's max hit and attack roll stages for what is worn.
function stages({ weaponId = 6528, formulaStyle = "melee_crush", targetAttributes = [], ...worn }) {
  const profile = selectPlayerAttackProfile({ weaponId, formulaStyle, resources: { kind: "none" }, targetSize: 1, targetAttributes, ...worn });
  return [profile.maxHit.stages ?? [], profile.hit.accuracy.attackRollStages ?? []];
}

assert.deepEqual(stages({}), [[], []], "no obsidian armour, no necklace");
assert.deepEqual(stages(fullSet), [[tenthOfBase], [tenthOfBase]], "the full set: a tenth of the base, damage and accuracy");
assert.deepEqual(stages({ ...fullSet, legsId: undefined }), [[], []], "two pieces: nothing");
assert.deepEqual(stages({ amuletId: 11128 }), [[fifthMore], []], "the necklace: 20% damage only");
assert.deepEqual(stages({ amuletId: 23240 }), [[fifthMore], []], "its (or) alike");
assert.deepEqual(stages({ ...fullSet, amuletId: 11128 }), [[tenthOfBase, fifthMore], [tenthOfBase]], "both stack: the set's, then the necklace's");
assert.deepEqual(stages({ ...fullSet, amuletId: 11128, weaponId: 4151, formulaStyle: "melee_slash" }), [[], []], "not with a whip");
for (const weaponId of [6523, 6525, 6527, 23235]) assert.deepEqual(stages({ ...fullSet, weaponId }), [[tenthOfBase], [tenthOfBase]], String(weaponId));
// With a Salve amulet (e) on an undead: the salve's stage first, then the set's tenth of the base.
assert.deepEqual(stages({ ...fullSet, amuletId: 10588, targetAttributes: ["undead"] }), [[fifthMore, tenthOfBase], [fifthMore, tenthOfBase]]);

// The same through the plan of an attack (plan.js): a Tzhaar-ket-om's crush at a monster of level 1.
const stat = (level) => ({ current: level, max: level });
const noStats = {
  attackStab: 0, attackSlash: 0, attackCrush: 0, attackMagic: 0, attackRanged: 0, defenceStab: 0, defenceSlash: 0, defenceCrush: 0, defenceMagic: 0, defenceRanged: 0,
  meleeStrength: 0, rangedStrength: 0, magicDamage: 0, prayer: 0, attackSpeed: 7, attackRange: 1,
};
// The plan's max hit and hit chance, with a melee strength bonus chosen to give the base max hit wanted.
function planned({ meleeStrength, targetAttributes = [], defence = 1, ...worn }) {
  const resources = { kind: "none" };
  const target = {
    npcTypeId: 1, size: 1,
    formulaStats: {
      attributes: targetAttributes,
      levels: { attack: 1, strength: 1, defence, ranged: 1, magic: 1 },
      offensive: { atk: 0, str: 0, ranged: 0, rangedStr: 0, magic: 0, magicStr: 0 },
      defensive: { stab: 0, slash: 0, crush: 0, magic: 0, rangedLight: 0, rangedStandard: 0, rangedHeavy: 0 },
    },
  };
  const profile = selectPlayerAttackProfile({ weaponId: 6528, formulaStyle: "melee_crush", resources, targetSize: 1, targetAttributes, ...worn });
  const plan = buildPlayerAttackPlan({
    player: {
      equipment: { weapon: 6528, head: worn.headId, body: worn.bodyId, legs: worn.legsId, amulet: worn.amuletId },
      equipmentStats: { ...noStats, meleeStrength },
      stats: { attack: stat(99), strength: stat(99), defence: stat(99), ranged: stat(99), magic: stat(99), prayer: stat(99), hitpoints: stat(99) },
      selectedAttackStyleIndex: 0, independentPrayers: [],
    },
    target, formulaStyle: "melee_crush", resources, attackSpeedTicks: 7, delivery: { style: "melee" }, application: {}, profile,
  });
  return { maxHit: plan.diagnostics.profileMaxHit, chance: plan.hits[0].accuracy.chance, roll: plan.diagnostics.baseAttackRoll };
}
// A melee strength bonus that gives a base max hit of 45, as the review's example has it.
let meleeStrength = 0;
while (planned({ meleeStrength }).maxHit < 45) meleeStrength++;
assert.equal(planned({ meleeStrength }).maxHit, 45);
const undead = ["undead"];
assert.equal(planned({ meleeStrength, ...fullSet }).maxHit, 45 + 4, "the set: 45 + floor(45 / 10)");
assert.equal(planned({ meleeStrength, amuletId: 10588, targetAttributes: undead }).maxHit, 54, "the Salve amulet (e) alone: floor(45 x 6/5)");
// WIKI (its DPS calculator): 54 + floor(45 / 10) = 58, where a multiplier of the salve's 54 gave floor(54 x 11/10) = 59.
assert.equal(planned({ meleeStrength, ...fullSet, amuletId: 10588, targetAttributes: undead }).maxHit, 58);
assert.equal(planned({ meleeStrength, ...fullSet, amuletId: 11128 }).maxHit, Math.floor((49 * 6) / 5), "the set, then the necklace: floor(49 x 6/5)");
// Accuracy: the set's tenth of the base roll, added to the salve's. At a defence where every chance is under 1.
const at = { meleeStrength, defence: 400 };
const { roll, chance } = planned(at);
const defenceRoll = (400 + 9) * 64;
const chanceOf = (attackRoll) => (attackRoll > defenceRoll ? 1 - (defenceRoll + 2) / (2 * (attackRoll + 1)) : attackRoll / (2 * (defenceRoll + 1)));
assert.ok(Math.abs(chance - chanceOf(roll)) < 1e-12, "the formula of a hit chance, as the plan has it");
assert.ok(Math.abs(planned({ ...at, ...fullSet }).chance - chanceOf(roll + Math.floor(roll / 10))) < 1e-12, "the set: the roll and a tenth of it");
assert.ok(
  Math.abs(planned({ ...at, ...fullSet, amuletId: 10588, targetAttributes: undead }).chance - chanceOf(Math.floor((roll * 6) / 5) + Math.floor(roll / 10))) < 1e-12,
  "with the salve: floor(roll x 6/5) + floor(roll / 10)",
);

console.log("ok: the obsidian set and the berserker necklace");
