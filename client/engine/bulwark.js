// Dinh's bulwark (WIKI: Dinh's bulwark), and its blazing version, the same item:
// - Block makes no attack (launch.js) and, from 8 ticks after the bulwark is wielded, "incoming damage is reduced by
//   20% (except in PvP)".
// - Changing from Block to Pummel gives "a 8-tick (4.8 seconds) delay when trying to attack. This delay persists even
//   when switching to another weapon" (SimulationEngine.setAttackStyleIndex).
// - In Pummel the strength bonus is raised by max(0, (Stab + Slash + Crush + Ranged defence - 800) / 12 - 38).
import { getWeaponCategory } from "../data/weaponCategories.js";

const BULWARK_DELAY_TICKS = 8;
const BLOCK_DAMAGE_RATIO = 0.8;
const PUMMEL_STYLE_INDEX = 0;
const BLOCK_STYLE_INDEX = 1;

function isBulwark(weaponId) {
  return getWeaponCategory(weaponId) === "bulwark";
}
function isBulwarkInBlock(player) {
  return isBulwark(player.equipment?.weapon) && player.selectedAttackStyleIndex === BLOCK_STYLE_INDEX;
}
// `bulwarkWieldedTick`: the tick the bulwark was put in hand (SimulationEngine's equipment ops); none when it was worn
// from the start, which counts as long enough ago (inferred).
function reducesIncomingDamage(player, tick) {
  return isBulwarkInBlock(player) && (player.bulwarkWieldedTick === undefined || tick >= player.bulwarkWieldedTick + BULWARK_DELAY_TICKS);
}
function applyBulwarkBlock(player, damage, tick) {
  // The damage is floored after the 20% (inferred: the wiki gives no rounding).
  return damage > 0 && reducesIncomingDamage(player, tick) ? Math.floor(damage * BLOCK_DAMAGE_RATIO) : damage;
}
function isBlockToPummel(weaponId, fromStyleIndex, toStyleIndex) {
  return isBulwark(weaponId) && fromStyleIndex === BLOCK_STYLE_INDEX && toStyleIndex === PUMMEL_STYLE_INDEX;
}
// The extra strength bonus in Pummel, floored as the strength bonus is a whole number (inferred: the wiki gives no
// rounding). 0 while the four defences add up to less than 1256 ("While average defence is under 314").
function getPummelStrengthBonus(weaponId, styleIndex, stats) {
  if (!isBulwark(weaponId) || styleIndex !== PUMMEL_STYLE_INDEX) {
    return 0;
  }
  const defences = stats.defenceStab + stats.defenceSlash + stats.defenceCrush + stats.defenceRanged;
  return Math.max(0, Math.floor((defences - 800) / 12 - 38));
}
export { BULWARK_DELAY_TICKS, isBulwark, applyBulwarkBlock, isBlockToPummel, getPummelStrengthBonus };
