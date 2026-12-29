// Blood Moon armour's set effect, Bloodrager (WIKI: Blood Moon armour): "When the dual macuahuitl is worn with all
// the blood moon armour pieces, the player gains the Bloodrager set effect where the dual macuahuitl has a 33% chance
// upon a successful hit to attack one tick earlier than usual, allowing the player to attack again after 3 ticks.
// More precisely, a value 0-99 inclusive is rolled, and the set effect triggers if the result is 32 or below. If both
// hits are successful, it rolls twice and takes the lower of the two values, giving a 55.11% chance to trigger the
// set effect." "It is possible for the set effect to activate even if one or more of the armour pieces are broken."
// - Rolled as the attack is made, when its two hits are (launch.js), and taken off that attack's own delay.
// - Not modelled: the weapon's special attack, Blood Infusion, which needs the set; the damage preview's speed.
// CACHE (item ids): each piece's three copies, then its broken state.
const bloodMoonSet = {
  head: new Set([29028, 29047, 29848, 29073]),
  body: new Set([29022, 29043, 29846, 29067]),
  legs: new Set([29025, 29045, 29847, 29070]),
  weapon: new Set([28997, 29850]), // Dual macuahuitl
};
const BLOODRAGER_ROLL_UNDER = 33; // "triggers if the result is 32 or below"

export function wearsBloodMoonSet(equipment) {
  return Object.entries(bloodMoonSet).every(([slot, ids]) => equipment?.[slot] !== undefined && ids.has(equipment[slot]));
}

/**
 * The delay of an attack of `speed` ticks whose hits landed `landedHits` times: a tick shorter when Bloodrager comes
 * up. `random` is drawn once for each hit that landed, and not at all without the set or for an attack that missed.
 */
export function getBloodragerAttackSpeed(player, formulaStyle, speed, landedHits, random) {
  if (landedHits <= 0 || !formulaStyle?.startsWith("melee_") || !wearsBloodMoonSet(player.equipment)) return speed;
  let lowest = 100;
  for (let roll = 0; roll < Math.min(2, landedHits); roll++) lowest = Math.min(lowest, Math.floor(random() * 100));
  return lowest < BLOODRAGER_ROLL_UNDER ? speed - 1 : speed;
}
