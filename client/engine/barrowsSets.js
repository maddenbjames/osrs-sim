// The Barrows brothers' set effects that change what the player's attack does.
//
// Dharok the Wretched's equipment, Wretched Strength (WIKI: Dharok the Wretched's equipment): "The full set,
// including Dharok's greataxe, must be equipped", and with it "the following damage modifier is applied to a
// player's hit after the damage roll": 1 + (maximum Hitpoints - current Hitpoints) / 100 x maximum Hitpoints / 100.
// "At 99 hitpoints ... reduced to 1, the set effect will deal close to double damage (97.02% higher)."
// - After the roll, so it goes with the attack's damage multiplier (launch.js), which the hit takes rounded down,
//   not into the max hit's stages. The wiki's DPS calculator scales the same way: damage x (10000 + (maximum -
//   current) x maximum) / 10000, rounded down.
// - On melee attacks only (the calculator's condition; the set's weapon has no other).
// - inferred: Hitpoints boosted over the level do not lower the damage; the modifier is at least 1.
//
// Guthan the Infested's equipment, Infestation (WIKI: Guthan the Infested's equipment): "Successful attacks have a
// 25% chance of healing the wielder an amount of Hitpoints equal to the damage dealt", and "Players wearing Guthan's
// set with the amulet of the damned will be able to heal 10 above their base Hitpoints level."
// - Inferred: check the melee equipment at launch and roll at impact after the target's damage limits.
// - Not shown: the effect's graphic on the target.
//
// Verac the Defiled's equipment, Defiler (WIKI: Verac the Defiled's equipment): "Attacks have a 25% chance of having
// a guaranteed hit, ignoring accuracy. This includes monsters that make use of protection prayers. Further, when the
// effect activates against monsters, the attack will do 1 extra damage."
// - The hit that the effect makes is rolled as any hit, 0 to the max hit, and 1 is added: 1 to the max hit + 1 (the
//   wiki's DPS calculator has the same). It is the attack's effect in profiles.js (applyVeracSet), rolled before the
//   accuracy roll, which it replaces, as an enchanted bolt's effect that ignores accuracy is.
// - On melee attacks only (the calculator's condition).
// - Such a hit is not stopped by a monster's protection prayer (launch.js isAttackRejectedByEncounter).
//
// With the Amulet of the Damned (WIKI: Amulet of the Damned, Karil the Tainted's equipment, Ahrim the Blighted's
// equipment), "in addition to the armours' set effects":
// - Karil's: "25% chance of hitting twice with one attack. The second hit will deal half the damage of the first
//   hit." Half of the first hit as rolled, rounded down, on a first hit that landed (the wiki's DPS calculator has
//   the same); when the chance does not come up there is no second hit (profiles.js applyDamnedSets).
// - Ahrim's: "a 25% chance for any combat spell to deal a hit with 30% increased damage": the hit as rolled x 13/10,
//   rounded down (the calculator's), the accuracy roll made as ever.
// - inferred: neither on a special attack; neither set's weapon has one.
// - Dharok's: "a 25% chance per hit of recoiling 15% of the damage taken. This effect stacks with those of Vengeance
//   and a Ring of recoil", each "individually calculated, and ... always rounded down" (WIKI: Dharok the Wretched's
//   equipment). On the hits the ring of recoil answers, an NPC's that deal damage, and not to a monster immune to
//   recoil (CombatSystem.applyHit). inferred: a recoil that rounds down to nothing makes no hit.
// - Not modelled: Ahrim's staff autocasting Ancient Magicks with the amulet, and the second hit giving no
//   experience.
//
// Each piece counts whole or degraded (100, 75, 50, 25); a broken one (0) cannot be worn in the game.

// CACHE (item ids): the piece as bought, then its degraded states 100, 75, 50 and 25.
const dharokSet = {
  head: new Set([4716, 4880, 4881, 4882, 4883]),
  weapon: new Set([4718, 4886, 4887, 4888, 4889]),
  body: new Set([4720, 4892, 4893, 4894, 4895]),
  legs: new Set([4722, 4898, 4899, 4900, 4901]),
};

const guthanSet = {
  head: new Set([4724, 4904, 4905, 4906, 4907]),
  weapon: new Set([4726, 4910, 4911, 4912, 4913]),
  body: new Set([4728, 4916, 4917, 4918, 4919]),
  legs: new Set([4730, 4922, 4923, 4924, 4925]),
};
const veracSet = {
  head: new Set([4753, 4976, 4977, 4978, 4979]),
  weapon: new Set([4755, 4982, 4983, 4984, 4985]),
  body: new Set([4757, 4988, 4989, 4990, 4991]),
  legs: new Set([4759, 4994, 4995, 4996, 4997]),
};
const karilSet = {
  head: new Set([4732, 4928, 4929, 4930, 4931]),
  weapon: new Set([4734, 4934, 4935, 4936, 4937]),
  body: new Set([4736, 4940, 4941, 4942, 4943]),
  legs: new Set([4738, 4946, 4947, 4948, 4949]),
};
const ahrimSet = {
  head: new Set([4708, 4856, 4857, 4858, 4859]),
  weapon: new Set([4710, 4862, 4863, 4864, 4865]),
  body: new Set([4712, 4868, 4869, 4870, 4871]),
  legs: new Set([4714, 4874, 4875, 4876, 4877]),
};
export const DAMNED_EFFECT_CHANCE_PERCENT = 25;
export const KARIL_SECOND_HIT_FRACTION = { numerator: 1, denominator: 2 };
export const AHRIM_DAMAGE_RATIO = { numerator: 13, denominator: 10 };
export const VERAC_EFFECT_CHANCE_PERCENT = 25;
export const VERAC_EXTRA_DAMAGE = 1;
const amuletOfTheDamnedIds = new Set([12851, 12853]); // full, and part used
const GUTHAN_HEAL_CHANCE = 0.25;
const GUTHAN_DAMNED_OVERHEAL = 10;

function wearsSet(equipment, set) {
  return Object.entries(set).every(([slot, ids]) => equipment?.[slot] !== undefined && ids.has(equipment[slot]));
}

export const wearsDharokSet = (equipment) => wearsSet(equipment, dharokSet);

/**
 * What Wretched Strength multiplies a melee hit of the player by, after its roll: 1 without the set.
 * The sum a floating-point product could land just under (1.15 x 20) is nudged over; the terms are whole
 * ten-thousandths, so nothing else moves.
 */
export function getDharokDamageMultiplier(player, formulaStyle) {
  if (!formulaStyle?.startsWith("melee_") || !wearsDharokSet(player.equipment)) return 1;
  const maximum = player.stats.hitpoints.max;
  const current = player.vitals?.hp ?? player.stats.hitpoints.current;
  const lost = Math.max(0, maximum - current);
  return lost === 0 ? 1 : (10000 + lost * maximum) / 10000 + 1e-9;
}

export const wearsGuthanSet = (equipment) => wearsSet(equipment, guthanSet);
export const wearsVeracSet = (equipment) => wearsSet(equipment, veracSet);
const wearsDamnedAmulet = (equipment) => amuletOfTheDamnedIds.has(equipment?.amulet);
const DHAROK_RECOIL_CHANCE = 0.25;
/**
 * What Dharok's set with the amulet of the damned sends back of a hit of `damage` the player took: 0 without them,
 * when the quarter chance does not come up, or when 15% rounds down to nothing. `roll` is drawn only for a wearer.
 */
export function rollDharokRecoil(player, damage, roll) {
  if (damage <= 0 || !wearsDamnedAmulet(player.equipment) || !wearsDharokSet(player.equipment) || roll() >= DHAROK_RECOIL_CHANCE) return 0;
  return Math.floor((damage * 15) / 100);
}
export const wearsDamnedKarilSet = (equipment) => wearsDamnedAmulet(equipment) && wearsSet(equipment, karilSet);
export const wearsDamnedAhrimSet = (equipment) => wearsDamnedAmulet(equipment) && wearsSet(equipment, ahrimSet);

export function getGuthanOverheal(equipment) {
  if (!wearsGuthanSet(equipment)) return undefined;
  return amuletOfTheDamnedIds.has(equipment.amulet) ? GUTHAN_DAMNED_OVERHEAL : 0;
}

/**
 * Infestation, for one landed melee hit of `damage`: the player's Hitpoints after it, or null when the set is not
 * worn, the hit dealt nothing or the quarter chance did not come up. `roll` is drawn only for a hit that could heal.
 */
export function rollGuthanHeal(player, attackStyle, damage, roll, overheal = getGuthanOverheal(player.equipment)) {
  if (attackStyle !== "melee" || damage <= 0 || overheal === undefined || roll() >= GUTHAN_HEAL_CHANCE) return null;
  const ceiling = player.vitals.maxHp + overheal;
  // A player already over the ceiling (a brew) keeps what they have.
  return Math.max(player.vitals.hp, Math.min(ceiling, player.vitals.hp + damage));
}
