import { projectileTimings } from "./projectiles.js";
import { getBaseItemId } from "../data/itemVariants.js";
import { getSpecialAttackDefinition, getEquippedSpecialAttackItemId } from "../data/specialAttackDefinitions.js";
import { weaponCategoryDefinitions, getActiveSpell, getWeaponCategory } from "../data/weaponCategories.js";
function getPoweredStaffBaseMaxHit(weaponId, magicLevel) {
  switch (weaponId === undefined ? undefined : getBaseItemId(weaponId)) {
    case 11905: // Trident of the Seas (full)
    case 11907: // Trident of the Seas
    case 22288: // Trident of the Seas (e)
      return Math.max(1, Math.floor(magicLevel / 3) - 5);
    case 12899: // Trident of the Swamp
    case 22292: // Trident of the Swamp (e)
      return Math.max(1, Math.floor(magicLevel / 3) - 2);
    case 22516: // Dawnbringer: the Trident of the swamp's, halved, at least 2 (WIKI: Dawnbringer)
      return Math.max(2, Math.floor((Math.floor(magicLevel / 3) - 2) / 2));
    case 22323: // Sanguinesti staff
      return Math.max(6, Math.floor(magicLevel / 3));
    case 27275: // Tumeken's shadow
    case 28547: // Corrupted tumeken's shadow
      return Math.max(1, Math.floor(magicLevel / 3) + 1);
    case 28585: // Warped sceptre: floor((8 Magic + 96) / 37), 16 at 62 to 24 at 99 (WIKI: Warped sceptre)
      return Math.floor((magicLevel * 8 + 96) / 37);
    case 22555: // Thammaron's sceptre
      return Math.floor(magicLevel / 3) - 8;
    case 27665: // Accursed sceptre
      return Math.floor(magicLevel / 3) - 6;
    case 28796: // Bone staff
      return Math.floor(magicLevel / 3) + 5;
    case 23898: // Crystal staff (basic)
    case 23852: // Corrupted staff (basic); inferred same max hit as crystal counterpart
      return 23;
    case 23899: // Crystal staff (attuned)
    case 23853: // Corrupted staff (attuned); inferred same max hit as crystal counterpart
      return 31;
    case 23900: // Crystal staff (perfected)
    case 23854: // Corrupted staff (perfected); inferred same max hit as crystal counterpart
      return 39;
    case 31113: // Eye of Ayak
      return Math.max(1, Math.floor(magicLevel / 3) - 6);
    case 34725: // Zorya's tome: floor(Magic / 3) - 10 (WIKI: Zorya's tome)
      return Math.max(1, Math.floor(magicLevel / 3) - 10);
    case 24424: // Volatile nightmare staff: its special attack, Immolate (WIKI: Volatile nightmare staff)
      return Math.min(58, Math.floor((58 * magicLevel) / 99 + 1));
    case 24425: // Eldritch nightmare staff: its special attack, Invocate, and nothing else of it
      return Math.min(44, Math.floor((44 * magicLevel) / 99 + 1));
    default:
      return;
  }
}
// The salamanders: the tar each is fuelled with (WIKI: Salamander, "Salamanders and fuel") and the hidden magic damage
// bonus of its Blaze. WIKI (Black salamander, Tecu salamander): 92 and 104. The Orange's 59 and the Red's 77 are the
// wiki's DPS calculator's (weirdgloop/osrs-dps-calc, PlayerVsNPCCalc.ts); the Swamp lizard's 56 is inferred, from the
// same calculator as summarised, not read.
var salamanders = {
  10149: { tarId: 10142, blazeBonus: 56 }, // Swamp lizard: Guam tar
  10146: { tarId: 10143, blazeBonus: 59 }, // Orange salamander: Marrentill tar
  10147: { tarId: 10144, blazeBonus: 77 }, // Red salamander: Tarromin tar
  10148: { tarId: 10145, blazeBonus: 92 }, // Black salamander: Harralander tar
  28834: { tarId: 28837, blazeBonus: 104 }, // Tecu salamander: Irit tar
};
function getSalamander(weaponId) {
  return weaponId === undefined ? undefined : salamanders[getBaseItemId(weaponId)];
}
// Blaze's max hit (WIKI: Black salamander, Tecu salamander, which agree with the calculator's
// trunc((Magic * (bonus + 64) + 320) / 640)): 17 for a Black salamander at 70 Magic, 33 for a Tecu at 125. The Magic
// level is the current one, boosted, as for the powered staves (inferred).
function getSalamanderBlazeMaxHit(weaponId, magicLevel) {
  const salamander = getSalamander(weaponId);
  return salamander === undefined ? undefined : Math.floor((magicLevel * (salamander.blazeBonus + 64) + 320) / 640);
}
var hitDelayKindByWeaponCategory = {
  bow: "bow",
  crossbow: "bow",
  thrown: "thrown",
  chinchompa: "thrown",
  powered_staff: "magic",
  salamander: "melee", // every style at melee distance (WIKI: Salamander); the delay is inferred
  staff: "melee",
  "2h_sword": "melee",
  axe: "melee",
  banner: "melee",
  blunt: "melee",
  bludgeon: "melee",
  bulwark: "melee",
  claw: "melee",
  partisan: "melee",
  obligator: "melee",
  pickaxe: "melee",
  polearm: "melee",
  scythe: "melee",
  slash_sword: "melee",
  spear: "melee",
  spiked: "melee",
  stab_sword: "melee",
  unarmed: "melee",
  whip: "melee",
};
var hitDelayKindByWeaponId = {
  27275: "magic_slow", // Tumeken's shadow
};
function getHitDelayWeaponKind(weaponId, formulaStyle) {
  if (weaponId !== undefined) {
    const weaponKind = hitDelayKindByWeaponId[getBaseItemId(weaponId)];
    if (weaponKind) {
      return weaponKind;
    }
    const category = getWeaponCategory(weaponId);
    if (category) {
      const categoryKind = hitDelayKindByWeaponCategory[category];
      if (categoryKind) {
        return categoryKind;
      }
    }
  }
  if (formulaStyle === "magic") {
    return "magic";
  } else {
    return "melee";
  }
}
var rangedDefenceTypeByWeaponCategory = {
  thrown: "light",
  bow: "standard",
  crossbow: "heavy",
  chinchompa: "heavy",
};
function getRangedDefenceType(weaponId) {
  const category = getWeaponCategory(weaponId);
  return (category === undefined ? undefined : rangedDefenceTypeByWeaponCategory[category]) ?? "standard";
}
var formulaStyleByAttackType = {
  Stab: "melee_stab",
  Slash: "melee_slash",
  Crush: "melee_crush",
  Ranged: "ranged",
  Magic: "magic",
};
function getWeaponFormulaStyle(weaponId, styleIndex = 0) {
  const category = getWeaponCategory(weaponId);
  const categoryDefinition = category ? weaponCategoryDefinitions[category] : weaponCategoryDefinitions.unarmed;
  if (!categoryDefinition) {
    return "melee_crush";
  }
  const style = categoryDefinition.styles[styleIndex] ?? categoryDefinition.styles[0];
  if (style) {
    return formulaStyleByAttackType[style.attackType] ?? "melee_crush";
  } else {
    return "melee_crush";
  }
}
var castingCombatStyles = new Set(["Casting", "Defensive Casting"]);
function computeStyleCombatParams(baseAttackSpeed, baseAttackRange, weaponId, selectedStyleIndex) {
  const category = getWeaponCategory(weaponId);
  const categoryDefinition = category ? weaponCategoryDefinitions[category] : weaponCategoryDefinitions.unarmed;
  if (!categoryDefinition) {
    return {
      attackSpeed: baseAttackSpeed,
      attackRange: baseAttackRange,
    };
  }
  const styleIndex = Math.min(Math.max(0, selectedStyleIndex), categoryDefinition.styles.length - 1);
  const style = categoryDefinition.styles[styleIndex];
  if (!style) {
    return {
      attackSpeed: baseAttackSpeed,
      attackRange: baseAttackRange,
    };
  }
  let attackSpeed = baseAttackSpeed;
  let attackRange = baseAttackRange;
  if (style.attackSpeed !== undefined) { // a style with a speed of its own (the Obligator's Smash)
    attackSpeed = style.attackSpeed;
  } else if (style.attackType === "Ranged" && style.combatStyle === "Rapid") {
    attackSpeed -= 1;
  } else if (castingCombatStyles.has(style.combatStyle)) {
    attackSpeed = 5;
  }
  if (style.combatStyle === "Longrange") {
    attackRange += 2;
  }
  attackRange = Math.min(attackRange, 10);
  attackSpeed = Math.max(attackSpeed, 1);
  return {
    attackSpeed: attackSpeed,
    attackRange: attackRange,
  };
}
var HARMONISED_NIGHTMARE_STAFF_ITEM_ID = 24423;
var TWINFLAME_STAFF_ITEM_ID = 30634;
function computePlayerCombatParams(player) {
  const combatParams = computeStyleCombatParams(
    player.equipmentStats.attackSpeed,
    player.equipmentStats.attackRange,
    player.equipment.weapon,
    player.selectedAttackStyleIndex,
  );
  const activeSpell = getActiveSpell({
    weaponId: player.equipment.weapon,
    selectedStyleIndex: player.selectedAttackStyleIndex,
    selectedSpell: player.combatSupplies?.selectedSpell,
    spellbook: player.combatSupplies?.spellbook ?? "arceuus",
  });
  if (activeSpell) {
    combatParams.attackRange = activeSpell.attackRange;
    // WIKI (Harmonised Nightmare staff): an autocast spell of the standard book takes 4 ticks, not 5; a hand cast
    // keeps its 5 (launch.js, resolvePlayerCombatParams).
    if (activeSpell.spellbook === "standard" && getBaseItemId(player.equipment.weapon) === HARMONISED_NIGHTMARE_STAFF_ITEM_ID) {
      combatParams.attackSpeed = 4;
    }
    // WIKI (Twinflame staff): "an attack and cast speed of 6".
    if (getBaseItemId(player.equipment.weapon) === TWINFLAME_STAFF_ITEM_ID) {
      combatParams.attackSpeed = 6;
    }
  }
  // A special attack with a reach of its own is made from that far while
  // it is switched on, whatever the weapon's attack style is.
  const specialAttackItemId = player.isSpecialAttackActive ? getEquippedSpecialAttackItemId(player.equipment) : undefined;
  const specialAttackRange = specialAttackItemId === undefined ? undefined : getSpecialAttackDefinition(specialAttackItemId)?.attackRange;
  if (specialAttackRange !== undefined) {
    combatParams.attackRange = specialAttackRange;
  }
  return combatParams;
}
function formulaStyleToAttackStyle(formulaStyle) {
  if (formulaStyle === "ranged") {
    return "range";
  } else if (formulaStyle === "magic") {
    return "magic";
  } else {
    return "melee";
  }
}
function formulaStyleToAttackKind(formulaStyle) {
  switch (formulaStyle) {
    case "melee_stab":
      return "melee_stab";
    case "melee_slash":
      return "melee_slash";
    case "melee_crush":
      return "melee_crush";
    case "ranged":
      return "range_arrow";
    case "magic":
      return "magic_fire";
  }
}
var projectileTimingByWeaponCategory = {
  bow: projectileTimings.arrow,
  crossbow: projectileTimings.arrow,
  thrown: projectileTimings.thrown,
  chinchompa: {
    delay: 21,
    lengthAdjustment: 11,
    stepMultiplier: 5,
    progress: 11,
  },
  powered_staff: projectileTimings.magic_spell,
};
var accursedSceptreSpecialProjectileTiming = {
  delay: 50,
  lengthAdjustment: -4,
  stepMultiplier: 10,
  progress: 70,
};
var projectileTimingByWeaponId = {
  12926: { // Toxic blowpipe
    ...projectileTimings.thrown,
    progress: 105,
  },
  27275: projectileTimings.tumekens_shadow, // Tumeken's shadow
  31113: projectileTimings.eye_of_ayak, // Eye of Ayak
  34725: projectileTimings.magic_spell, // Zorya's tome (inferred: a spell's)
  30070: projectileTimings.magic_spell, // Dragon hunter wand
  27665: { // Accursed sceptre
    delay: 46,
    lengthAdjustment: 0,
    stepMultiplier: 10,
    progress: 64,
  },
  27610: { // Venator bow
    delay: 31,
    lengthAdjustment: 15,
    stepMultiplier: 2,
    progress: 11,
  },
};
var specialProjectileTimingByWeaponId = {
  12926: { // Toxic blowpipe
    delay: 32,
    lengthAdjustment: 0,
    stepMultiplier: 7,
    progress: 105,
  },
  27665: accursedSceptreSpecialProjectileTiming, // Accursed sceptre
  27679: accursedSceptreSpecialProjectileTiming, // Accursed sceptre (a)
  27676: accursedSceptreSpecialProjectileTiming, // Accursed sceptre (au)
  29591: { // Scorching bow
    delay: 46,
    lengthAdjustment: 4,
    stepMultiplier: 4,
    progress: 80,
  },
};
function getWeaponProjectileTiming(weaponId, isSpecialAttack = false) {
  if (weaponId !== undefined) {
    const baseWeaponId = getBaseItemId(weaponId);
    const specialTiming = isSpecialAttack ? specialProjectileTimingByWeaponId[baseWeaponId] : undefined;
    if (specialTiming) {
      return specialTiming;
    }
    const weaponTiming = projectileTimingByWeaponId[baseWeaponId];
    if (weaponTiming) {
      return weaponTiming;
    }
    const category = getWeaponCategory(weaponId);
    if (category) {
      return projectileTimingByWeaponCategory[category];
    }
  }
}
export {
  getPoweredStaffBaseMaxHit,
  getSalamander,
  getSalamanderBlazeMaxHit,
  getHitDelayWeaponKind,
  getRangedDefenceType,
  getWeaponFormulaStyle,
  computePlayerCombatParams,
  formulaStyleToAttackStyle,
  formulaStyleToAttackKind,
  getWeaponProjectileTiming,
};
