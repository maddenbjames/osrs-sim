// Three specials the review of the wiki found without their effect: the Volatile nightmare staff's Immolate, the
// Saradomin's blessed sword's lightning and the Ancient mace's Favour of the War God
// (client/data/specialAttackDefinitions.js, client/engine/playerAttack/profiles.js, client/engine/weapons.js,
// client/engine/specialAttacks.js).
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { getSpecialAttackDefinition } = await import("../client/data/specialAttackDefinitions.js");
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");
const { getPoweredStaffBaseMaxHit } = await import("../client/engine/weapons.js");
const { applySpecialAttackEffects } = await import("../client/engine/specialAttacks.js");

const product = (stages) => (stages ?? []).reduce((total, { numerator, denominator }) => total * (numerator / denominator), 1);
const special = (weaponId, formulaStyle) => selectPlayerAttackProfile({ weaponId, formulaStyle, isSpecialAttack: true, resources: { kind: "none" }, targetSize: 1, targetAttributes: [] });

{
  // WIKI (Volatile nightmare staff): 55%, "50% increased accuracy", min(floor(58 Magic / 99 + 1), 58), no runes, 10 tiles.
  const immolate = getSpecialAttackDefinition(24424);
  assert.equal(immolate.energyCost, 55);
  assert.equal(immolate.poweredSpellWeaponId, 24424);
  assert.equal(immolate.attackRange, 10);
  assert.equal(getPoweredStaffBaseMaxHit(24424, 99), 58);
  assert.equal(getPoweredStaffBaseMaxHit(24424, 82), Math.floor((58 * 82) / 99 + 1));
  assert.equal(product(special(24424, "magic").hit.accuracy.attackRollStages), 1.5);
}
{
  // WIKI (Saradomin's blessed sword): 65%, "increases the player's max hit by 25%", rolled against magic defence.
  const lightning = getSpecialAttackDefinition(12809);
  assert.equal(lightning.energyCost, 65);
  assert.equal(lightning.defenceStyle, "magic");
  const profile = special(12809, "melee_slash");
  assert.equal(profile.kind, "singleHit");
  assert.equal(product(profile.maxHit.stages), 1.25);
}
{
  // WIKI (Ancient mace): 100%; "recharging the user's prayer points by the same amount", above the maximum by up to
  // the damage; it hits through NPCs' protection prayers.
  const favour = getSpecialAttackDefinition(11061);
  // A special without a profile is given up (launch.js): the mace's must have one.
  assert.equal(special(11061, "melee_crush").kind, "singleHit");
  assert.equal(favour.energyCost, 100);
  assert.equal(favour.ignoresNpcProtectionPrayers, true);
  const player = { prayerState: { points: 95, maxPoints: 99 }, stats: { prayer: { current: 95, max: 99 } } };
  applySpecialAttackEffects(player, { debuffs: {} }, 20, favour.postHitEffects, 1, "on-hit");
  assert.equal(player.prayerState.points, 115, "95 and 20 more, above the 99");
  const full = { prayerState: { points: 120, maxPoints: 99 }, stats: { prayer: { current: 120, max: 99 } } };
  applySpecialAttackEffects(full, { debuffs: {} }, 10, favour.postHitEffects, 1, "on-hit");
  assert.equal(full.prayerState.points, 120, "no more than the level and the damage: 109, and points above are kept");
}
console.log("ok: Immolate, Saradomin's Lightning, Favour of the War God");
