import { monsterByNpcTypeId, monsterByNpcTypeIdAndVersion } from "../data/monsters.js";
function getMonsterHitpoints(npcTypeId) {
  return monsterByNpcTypeId.get(npcTypeId)?.levels.hitpoints;
}
function getMonsterFormulaStats(npcTypeId, version) {
  const monster = version === undefined ? monsterByNpcTypeId.get(npcTypeId) : monsterByNpcTypeIdAndVersion.get(`${npcTypeId}:${version}`);
  if (monster) {
    return {
      burnImmunity: monster.immunities.burn,
      freezeResistance: monster.immunities.freeze,
      poisonResistance: monster.immunities.poison,
      attributes: monster.attributes,
      levels: {
        attack: monster.levels.attack,
        strength: monster.levels.strength,
        defence: monster.levels.defence,
        ranged: monster.levels.ranged,
        magic: monster.levels.magic,
      },
      offensive: {
        atk: monster.offensive.attack,
        ranged: monster.offensive.ranged,
        magic: monster.offensive.magic,
        str: monster.offensive.strength,
        rangedStr: monster.offensive.rangedStrength,
        magicStr: monster.offensive.magicDamage,
      },
      defensive: {
        stab: monster.defensive.stab,
        slash: monster.defensive.slash,
        crush: monster.defensive.crush,
        rangedLight: monster.defensive.rangedLight,
        rangedStandard: monster.defensive.rangedStandard,
        rangedHeavy: monster.defensive.rangedHeavy,
        magic: monster.defensive.magic,
        // TABLE: applied by damage.js applyFlatArmour; only where it is not 0, so that the stats of the rest stay as they were.
        ...(monster.defensive.flatArmour ? { flatArmour: monster.defensive.flatArmour } : {}),
      },
    };
  }
}
// TABLE: the monster's elemental weakness, {element, percent}, or null where it has none. A spell of that element
// hits it harder and likelier (playerAttack/plan.js), which reads it when a spell is cast; an NPC's own
// formulaStats.elementalWeakness, null included, stands in its place.
function getMonsterElementalWeakness(npcTypeId, version) {
  const monster = version === undefined ? monsterByNpcTypeId.get(npcTypeId) : monsterByNpcTypeIdAndVersion.get(`${npcTypeId}:${version}`);
  const weakness = monster?.elementalWeakness;
  return weakness?.percent > 0 ? { element: weakness.element, percent: weakness.percent } : null;
}
function applyMonsterStatOverride(formulaStats, override) {
  if (!formulaStats || !override) {
    return formulaStats;
  }
  const { skills: skills, defensive: defensive } = override;
  return {
    ...formulaStats,
    levels: {
      attack: skills?.atk ?? formulaStats.levels.attack,
      strength: skills?.str ?? formulaStats.levels.strength,
      defence: skills?.def ?? formulaStats.levels.defence,
      ranged: skills?.ranged ?? formulaStats.levels.ranged,
      magic: skills?.magic ?? formulaStats.levels.magic,
    },
    defensive: {
      stab: defensive?.stab ?? formulaStats.defensive.stab,
      slash: defensive?.slash ?? formulaStats.defensive.slash,
      crush: defensive?.crush ?? formulaStats.defensive.crush,
      rangedLight: defensive?.light ?? formulaStats.defensive.rangedLight,
      rangedStandard: defensive?.standard ?? formulaStats.defensive.rangedStandard,
      rangedHeavy: defensive?.heavy ?? formulaStats.defensive.rangedHeavy,
      magic: defensive?.magic ?? formulaStats.defensive.magic,
    },
  };
}
export { getMonsterHitpoints, getMonsterFormulaStats, getMonsterElementalWeakness, applyMonsterStatOverride };
