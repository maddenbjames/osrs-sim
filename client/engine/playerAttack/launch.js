import { applyFlatArmour } from "../damage.js";
import {
  getHitDelayWeaponKind,
  formulaStyleToAttackKind,
  getWeaponProjectileTiming,
  formulaStyleToAttackStyle,
  computePlayerCombatParams,
  getWeaponFormulaStyle,
} from "../weapons.js";
import { combatXpBonusByNpcTypeId } from "../../data/combatXpBonus.js";
import { getCanonicalEquipmentId } from "../../data/equipment.js";
import { combatSpells, getSpellDefinition, getSpellBaseExperience } from "../../data/combatSpells.js";
import { getBaseItemId } from "../../data/itemVariants.js";
import { getSpecialAttackDefinition, getEquippedSpecialAttackItemId } from "../../data/specialAttackDefinitions.js";
import { getBloodragerAttackSpeed } from "../bloodMoonSet.js";
import { getDharokDamageMultiplier, getGuthanOverheal, wearsVeracSet } from "../barrowsSets.js";
import { RONDACHE_ID, getRondacheCharges, noteRondacheAttack } from "../rondache.js";
var ASCENSION_CROSSBOWS_ID = 34681;
import { getActiveSpell, getWeaponCategory, getWeaponCategoryDefinition } from "../../data/weaponCategories.js";
import { scheduleNpcRetaliation } from "../npcRetaliation.js";
import { isTileInsideFootprint, getDistanceToFootprint, hasLineOfSight, isTileInAttackRange } from "../attackRange.js";
import { isActorAlive, isNpcAttackableAtTick, isActorAliveOrDeathPending } from "../npcState.js";
import { getHitDelayTicksFromCycles, getProjectileFlightCycles, getHitDelayTicks, projectileTimings } from "../projectiles.js";
import {
  isSoulreaperAxe,
  getSoulreaperStackCount,
  spendSpecialAttackEnergy,
  normalizeOptionalItemId,
  applySpecialAttackEffects,
} from "../specialAttacks.js";
import { NO_ATTACK_RESOURCES, resolveAttackResources } from "../attackResources.js";
import { getAmmoRefusalMessage } from "../ammunition.js";
import { getRequiredMagicLevel } from "../spells.js";
import { ZORYAS_FLOW_ATTACK_SPEED, isZoryasTome, getZoryasFlowAttacks, getZoryasFlowAfterAttack } from "../zoryasFlow.js";
import { isConflictionGauntletsAttack, isSameConflictionAttack } from "./projection.js";
import { getChinchompaAreaConfig } from "./formula.js";
import { planPlayerAttack, summarizePrimaryHitAccuracy, rollAttackPlanOutcome } from "./planPlayerAttack.js";
import { isRatBoneWeapon, isKerisWeapon } from "./profiles.js";
// WIKI (Crumble Undead), its chatbox line on a target that is not undead.
const CRUMBLE_UNDEAD_REFUSAL = "This spell only affects skeletons, zombies, ghosts and shades.";
// What the game says when an attack has nothing to fire or cast with (resolveAttackResources' reason). The wrong
// ammunition line is OBS (TFA recordings: "with your bow", "with your crossbow"; "weapon" for anything else is
// inferred). The no ammunition line is WIKI (Ammunition, trivia: "certain weapons" give it; the ammo slot is the
// "quiver", which is where atlatl darts are worn too). The spell lines are the game's as remembered, not recorded
// (inferred), and the level is the spell's (spells.js). A reason not listed here (a spell of another book) stays as
// silent as it was.
function getResourceRefusalMessage(resources, weaponId) {
  switch (resources.reason) {
    case "no-ammo":
      return "There is no ammo left in your quiver.";
    case "wrong-ammo": {
      const category = getWeaponCategory(weaponId);
      const weaponName = category === "bow" || category === "crossbow" ? category : "weapon";
      return "You can't use that ammo with your " + weaponName + ".";
    }
    case "missing-runes":
      return "You do not have enough runes to cast this spell.";
    case "missing-level": {
      const level = getRequiredMagicLevel(resources.spellId);
      return level ? "You need a Magic level of " + level + " to cast this spell." : null;
    }
    default:
      return null;
  }
}
// The hand an Ascension crossbows shot takes on `tick` (OBS: see performPlayerAutoAttack's use).
const ASCENSION_CROSSBOWS_RESET_TICKS = 9;
function getAscensionCrossbowsHand(lastShot, tick) {
  if (lastShot === undefined || tick - lastShot.tick >= ASCENSION_CROSSBOWS_RESET_TICKS) return "right";
  return lastShot.hand === "right" ? "left" : "right";
}
// The energy a special costs, after the encounter's cost multiplier (`specialAttacks.energyCostMultiplier`).
function resolveSpecialAttackEnergyCost(definition, player, deps) {
  const energyCost = definition.energyCost ?? 50;
  const energyCostMultiplier = resolveValueOrCallback(deps.encounterRules?.specialAttacks?.energyCostMultiplier, {
    tick: deps.world.tick,
    player: player,
    world: deps.world,
  });
  return undefined === energyCostMultiplier ? energyCost : Math.max(0, Math.floor(energyCost * energyCostMultiplier));
}
// The special switched on is an instant attack the player has the energy for, at the cost the attack spends.
function isInstantAttackSpecialReady(player, deps) {
  if (!player.isSpecialAttackActive) return false;
  const itemId = getEquippedSpecialAttackItemId(player.equipment);
  const definition = itemId === undefined ? undefined : getSpecialAttackDefinition(itemId);
  return (
    definition?.instantAttack === true &&
    (player.specialAttack?.energy ?? 0) >= resolveSpecialAttackEnergyCost(definition, player, deps)
  );
}
// The Arceuus spells that only demons can be targeted with, and what is said on another target (see their use).
const demonbaneSpellNames = new Set(["Inferior Demonbane", "Superior Demonbane", "Dark Demonbane"]);
const DEMONBANE_REFUSAL = "This spell can only be cast on demons.";
// WIKI (Twinflame staff): with the standard book's "elemental spells (excluding Strike and Surge spells)", a second
// spell lands a tick after the first, "dealing 40% of the damage dealt by the first", rounded down; it takes no runes
// and gives no experience. inferred: by hand and by autocast alike; only after a first that landed (a splash deals
// none), from its rolled damage; no projectile of its own is drawn (none is named).
const TWINFLAME_STAFF_WEAPON_ID = 30634;
function getTwinflameSecondSpellDamage(weaponId, spellId, firstLanded, firstDamage) {
  if (weaponId === undefined || getBaseItemId(weaponId) !== TWINFLAME_STAFF_WEAPON_ID || !firstLanded) return undefined;
  const spell = spellId === undefined ? undefined : combatSpells.find((candidate) => candidate.name === spellId);
  if (spell?.spellbook !== "standard" || !spell.element || !/ (Bolt|Blast|Wave)$/.test(spell.name)) return undefined;
  const damage = Math.floor((firstDamage * 40) / 100);
  return damage > 0 ? damage : undefined;
}
function resolveValueOrCallback(valueOrCallback, encounterContext) {
  if (typeof valueOrCallback == "function") {
    return valueOrCallback(encounterContext);
  } else {
    return valueOrCallback;
  }
}
function canPlayerTargetActor(player, actor) {
  if (player.manualCastSpell) {
    return isActorAliveOrDeathPending(actor);
  } else {
    return isActorAlive(actor);
  }
}
function clearPlayerAttackTarget(player) {
  player.attackTarget = null;
  player.attackInteractionActive = false;
  player.manualCastSpell = null;
}
function setPlayerAttackTarget(player, worldState, inputOp) {
  const targetNpc = null === inputOp.targetId ? null : worldState.getNpc(inputOp.targetId);
  if (!targetNpc || isNpcAttackableAtTick(targetNpc, worldState.tick)) {
    player.attackTarget = inputOp.targetId;
    if (targetNpc) {
      player.lastAttackTarget = targetNpc.id;
    }
    player.attackInteractionActive = inputOp.targetId !== null;
    player.manualCastSpell = inputOp.targetId === null ? null : inputOp.manualCastSpell;
  } else {
    clearPlayerAttackTarget(player);
  }
}
function clearInvalidPlayerAttackTarget(player, worldState) {
  const targetNpc = null === player.attackTarget ? null : worldState.getNpc(player.attackTarget);
  if (!targetNpc || isNpcAttackableAtTick(targetNpc, worldState.tick)) {
    return false;
  }
  clearPlayerAttackTarget(player);
  return true;
}
var SHARED_XP_PER_DAMAGE = 4 / 3;
var BLOOD_FURY_HEAL_GRAPHIC = {
  spotAnimId: 1542,
  height: 92,
};
function rollBloodFuryHeal(landedHit) {
  if (
    landedHit.amuletId !== 24780 || // Amulet of blood fury
    landedHit.attackType !== "melee" ||
    landedHit.damage <= 0 ||
    landedHit.roll() >= 0.2
  ) {
    return null;
  } else {
    return Math.floor(0.3 * landedHit.damage);
  }
}
var ancientSceptreIdSet = new Set([27624, 28260, 28264, 28262, 28266]);
function applyAncientSceptreBonus(effectMagnitude) {
  return (effectMagnitude * 11) / 10;
}
function isAncientSceptreEquipped(equipment) {
  const weapon = equipment.weapon;
  return weapon !== undefined && ancientSceptreIdSet.has(getCanonicalEquipmentId(weapon));
}
var GRASP_BIND_IMMUNITY_TICKS = 2; // WIKI: Grasp spells, "An immunity period of 2 ticks"
function rollSpellSecondaryEffects(spellId, random, player) {
  const equipment = player.equipment;
  const secondaryEffect = getSpellSecondaryEffect(spellId);
  if (undefined === secondaryEffect) {
    return;
  }
  const hasAncientSceptre = isAncientSceptreEquipped(equipment);
  switch (secondaryEffect.kind) {
    case "poison":
      if (random() >= 0.125) {
        return;
      }
      return [
        {
          effect: "poison",
          severity: hasAncientSceptre ? Math.floor(applyAncientSceptreBonus(secondaryEffect.severity)) : secondaryEffect.severity,
        },
      ];
    case "drain_attack":
      return [
        {
          effect: "drain_attack",
          percent: hasAncientSceptre ? applyAncientSceptreBonus(secondaryEffect.percent) : secondaryEffect.percent,
        },
      ];
    case "freeze":
      return [
        {
          effect: "freeze",
          durationTicks: hasAncientSceptre
            ? Math.floor(applyAncientSceptreBonus(secondaryEffect.durationTicks))
            : secondaryEffect.durationTicks,
        },
      ];
    case "leech_hp":
      return;
    case "grasp": {
      // Rolled at the cast; a freeze lands only on a successful hit (CombatSystem.applyFreezeOnLaunch).
      const chancePercent = secondaryEffect.chancePercent * ((player.combatTimers?.markOfDarknessActiveTicks ?? 0) > 0 ? 2 : 1);
      if (100 * random() >= chancePercent) {
        return;
      }
      return [{ effect: "freeze", durationTicks: secondaryEffect.durationTicks, immunityTicks: GRASP_BIND_IMMUNITY_TICKS }];
    }
  }
}
function getSpellSecondaryEffect(spellId) {
  if (spellId === undefined) {
    return undefined;
  } else {
    return getSpellDefinition(spellId)?.secondaryEffect;
  }
}
// An enchanted bolt's landing effects (Life Leech's heal, Magical Poison,
// Clear Mind) join the hit's other effects.
function withBoltProcEffects(postHitEffects, procEffects) {
  if (procEffects === undefined) {
    return postHitEffects;
  }
  return [...(postHitEffects ?? []), ...procEffects];
}
function filterPostHitEffectsByChance(postHitEffects, selectedBranchIndex, random) {
  if (undefined !== postHitEffects) {
    return postHitEffects.filter((postHitEffect) => {
      if ("poison" === postHitEffect.effect && postHitEffect.chancePercent !== undefined) {
        return 100 * random() < postHitEffect.chancePercent;
      }
      if ("burn" !== postHitEffect.effect || postHitEffect.chancePercentByBranch === undefined) {
        return true;
      }
      if (null === selectedBranchIndex) {
        return false;
      }
      const branchChancePercent = postHitEffect.chancePercentByBranch[selectedBranchIndex];
      return branchChancePercent !== undefined && 100 * random() < branchChancePercent;
    });
  }
}
function getSpellLaunchHeal(spellId) {
  const secondaryEffect = getSpellSecondaryEffect(spellId);
  if (secondaryEffect?.kind === "leech_hp") {
    return {
      percentOfDamage: secondaryEffect.percentOfDamage,
      minimumHeal: 0,
    };
  } else {
    return undefined;
  }
}
function applyBloodFuryHeal(attack, launchedHits) {
  const random = attack.deps.random ?? Math.random;
  let bloodFuryTriggered = false;
  let bloodFuryHealTotal = 0;
  for (const { hit: hit, landed: landed } of launchedHits) {
    if (!landed) {
      continue;
    }
    const bloodFuryHeal = rollBloodFuryHeal({
      amuletId: attack.player.equipment.amulet,
      attackType: hit.style,
      damage: applyOutgoingDamageMultipliers(attack, hit.damage),
      roll: random,
    });
    if (null !== bloodFuryHeal) {
      bloodFuryTriggered = true;
      bloodFuryHealTotal += bloodFuryHeal;
    }
  }
  if (!bloodFuryTriggered) {
    return;
  }
  attack.player.vitals.hp = Math.min(
    attack.player.vitals.maxHp,
    attack.player.vitals.hp + bloodFuryHealTotal,
  );
  attack.player.stats.hitpoints.current = attack.player.vitals.hp;
  attack.deps.tickEvents.emit({
    type: "npc_graphic_applied",
    targetId: attack.target.id,
    ...BLOOD_FURY_HEAL_GRAPHIC,
  });
}
function resolvePendingConflictionAttack(pendingConflictionAttack, conflictionAttack, primaryLanded) {
  if (null === conflictionAttack || (pendingConflictionAttack !== null && !isSameConflictionAttack(pendingConflictionAttack, conflictionAttack))) {
    return pendingConflictionAttack;
  } else if (primaryLanded) {
    return null;
  } else {
    return conflictionAttack;
  }
}
function applyXpGains(xpCounters, xpGains) {
  const skillDrops = [];
  for (const xpGain of xpGains) {
    const previousXp = xpCounters[xpGain.skill] ?? 0;
    const updatedXp = previousXp + xpGain.xp;
    xpCounters[xpGain.skill] = updatedXp;
    const amount = Math.floor(updatedXp) - Math.floor(previousXp);
    if (amount > 0) {
      skillDrops.push({
        skill: xpGain.skill,
        amount: amount,
      });
    }
  }
  return skillDrops;
}
function computeXpGains(finalStyle, combatStyle, predictedHit) {
  if (predictedHit <= 0) {
    return [];
  }
  const xpGains = [];
  switch (finalStyle) {
    case "melee":
      if ("Controlled" === combatStyle) {
        xpGains.push(
          {
            skill: "attack",
            xp: predictedHit * SHARED_XP_PER_DAMAGE,
          },
          {
            skill: "strength",
            xp: predictedHit * SHARED_XP_PER_DAMAGE,
          },
          {
            skill: "defence",
            xp: predictedHit * SHARED_XP_PER_DAMAGE,
          },
        );
      } else if ("Defensive" === combatStyle) {
        xpGains.push({
          skill: "defence",
          xp: 4 * predictedHit,
        });
      } else if ("Aggressive" === combatStyle) {
        xpGains.push({
          skill: "strength",
          xp: 4 * predictedHit,
        });
      } else {
        xpGains.push({
          skill: "attack",
          xp: predictedHit * 4,
        });
      }
      break;
    case "range":
      if (combatStyle === "Longrange") {
        xpGains.push(
          {
            skill: "ranged",
            xp: predictedHit * 2,
          },
          {
            skill: "defence",
            xp: predictedHit * 2,
          },
        );
      } else {
        xpGains.push({
          skill: "ranged",
          xp: predictedHit * 4,
        });
      }
      break;
    case "magic":
      if ("Defensive Casting" === combatStyle || "Longrange" === combatStyle) {
        xpGains.push(
          {
            skill: "magic",
            xp: predictedHit * SHARED_XP_PER_DAMAGE,
          },
          {
            skill: "defence",
            xp: predictedHit,
          },
        );
      } else {
        xpGains.push({
          skill: "magic",
          xp: predictedHit * 2,
        });
      }
      break;
    default:
      return [];
  }
  xpGains.push({
    skill: "hitpoints",
    xp: predictedHit * SHARED_XP_PER_DAMAGE,
  });
  return xpGains;
}
// What a point of damage to the target is worth in combat experience, the
// normal being 1: 1 + its bonus / 100, the bonus being the encounter's for
// the NPC type (engine rule combatXpBonusOverrides, for a fight of another
// version than the table keeps) or the monster's (WIKI,
// client/data/combatXpBonus.js). It multiplies every combat skill and
// Hitpoints alike (WIKI, Combat, "PvM bonus experience").
function combatXpMultiplier(target, encounterRules) {
  const npcTypeId = target?.npcTypeId;
  if (npcTypeId === undefined) {
    return 1;
  }
  const bonus =
    encounterRules?.combatXpBonusOverrides?.[npcTypeId] ??
    combatXpBonusByNpcTypeId.get(npcTypeId) ??
    0;
  return (100 + bonus) / 100;
}
// predictedHit is the damage the attack will deal as far as it is known at
// launch: for each target the accurate hits, at least 1 each, after the
// encounter's two multipliers, and together no more than the target's
// hitpoints at launch. A target counts for nothing when its hits are a
// forced miss: the first target when the encounter rejected the attack
// (isAttackRejectedByEncounter), another target only when every one of its
// hits was forced to miss. launchPlayerAttack gives the experience from
// this number, each target's damage times its combat experience bonus
// (combatXpMultiplier), and the xp_drop event carries the number itself:
// the "(hit)" of the XP drop is the hit, not the experience over 4. An
// encounter whose playerDamageOnNpc lowers a hit as it lands says the same
// at launch with predictPlayerDamageOnNpc (optional, without side effects).
function awardAttackXp(attack, hitGroups) {
  const predictDamage = attack.deps.encounterRules?.predictPlayerDamageOnNpc;
  let predictedHit = 0;
  let xpDamage = 0;
  for (const hitGroup of hitGroups) {
    let damageToTarget = 0;
    for (const hit of hitGroup.hits) {
      if (hitGroup.forcedMiss || !hit.accurate) {
        continue;
      }
      const rolledDamage = Math.max(1, Math.max(0, Math.floor(hit.damage)));
      const scaledDamage = Math.max(
        0,
        Math.floor(rolledDamage * attack.outgoingDamageMultiplier),
      );
      const multipliedDamage = Math.max(
        0,
        Math.floor(scaledDamage * attack.specialAttackDamageMultiplier),
      );
      // The target's flat armour, as applyHit takes it off as the hit lands (damage.js).
      const armouredDamage = hitGroup.target
        ? applyFlatArmour(multipliedDamage, hitGroup.target, { accuracySucceeded: true, style: hit.style ?? attack.finalStyle })
        : multipliedDamage;
      const finalDamage =
        predictDamage && hitGroup.target
          ? Math.max(0, Math.floor(predictDamage(armouredDamage, { target: hitGroup.target, attack })))
          : armouredDamage;
      const remainingHp = Math.max(0, hitGroup.hpAtLaunch - damageToTarget);
      damageToTarget += Math.min(finalDamage, remainingHp);
    }
    predictedHit += damageToTarget;
    xpDamage += damageToTarget * combatXpMultiplier(hitGroup.target, attack.deps.encounterRules);
  }
  // A cast spell's base experience, splash or hit (WIKI: Combat spells). inferred: once a cast, whatever the targets,
  // not raised by a monster's experience bonus; none for a powered staff's own spell, which has no spellId here.
  const baseExperience = attack.finalStyle === "magic" && attack.spellId !== undefined ? getSpellBaseExperience(attack.spellId) : 0;
  if (predictedHit === 0 && baseExperience === 0) {
    return;
  }
  const styles = getWeaponCategoryDefinition(attack.player.equipment.weapon).styles;
  const combatStyle = (styles[attack.styleIndex] ?? styles[0]).combatStyle;
  const xpGains = computeXpGains(attack.finalStyle, combatStyle, xpDamage);
  if (baseExperience > 0) {
    const magicGain = xpGains.find((gain) => gain.skill === "magic");
    if (magicGain) magicGain.xp += baseExperience;
    else xpGains.unshift({ skill: "magic", xp: baseExperience });
  }
  const xpDrops = applyXpGains(attack.player.xpCounters, xpGains);
  if (xpDrops.length > 0) {
    attack.deps.tickEvents.emit({
      type: "xp_drop",
      skills: xpDrops,
      predictedHit: predictedHit,
    });
  }
}
function launchPlayerAttack(attack) {
  // A follow-up whose own chance did not come up is left out: no hit is made for it (roll.js, `omitted`).
  const [primaryHit, ...followUpHits] = attack.hits.filter((hit, index) => index === 0 || hit.omitted !== true);
  const random = attack.deps.random ?? Math.random;
  const specialPostHitEffects = attack.isSpecialAttack
    ? attack.specialAttackDef?.postHitEffects
    : undefined;
  const rollPostHitEffects = () =>
    attack.isSpecialAttack
      ? filterPostHitEffectsByChance(specialPostHitEffects, attack.selectedBranchIndex, random)
      : rollSpellSecondaryEffects(attack.spellId, random, attack.player);
  const forcedMiss = isAttackRejectedByEncounter(attack, attack.target, primaryHit);
  const supplementalTargets = (attack.supplementalTargets ?? []).map((supplementalTarget) => ({
    ...supplementalTarget,
    hpAtLaunch: supplementalTarget.target.vitals.hp,
    forcedMisses: supplementalTarget.hits.map((hit) => isAttackRejectedByEncounter(attack, supplementalTarget.target, hit)),
  }));
  const sunKerisMelee = attack.player.equipment.weapon === 27291 && attack.formulaStyle.startsWith("melee_") && !attack.isSpecialAttack; // Keris partisan of the sun
  // Any keris or keris partisan (profiles.js, kerisWeaponIdSet): the line of its critical hit.
  const kerisMelee = isKerisWeapon(attack.player.equipment.weapon) && attack.formulaStyle.startsWith("melee_") && !attack.isSpecialAttack;
  const onKillEffect = attack.isSpecialAttack ? attack.specialAttackDef?.onKillEffect :
    sunKerisMelee && attack.deps.encounterRules?.isTombsOfAmascut ? {sunKerisHeal:true} : undefined;
  const hpAtLaunch = attack.target.vitals.hp;
  const equipment = attack.player.equipment;
  // Snapshot the set and amulet at launch. Damage is known only at impact.
  const guthanOverheal = attack.finalStyle === "melee" ? getGuthanOverheal(equipment) : undefined;
  const equipmentHitEffects = {
    ...(guthanOverheal === undefined ? {} : { guthanOverheal }),
    eclipseBurn:
      "ranged" === attack.formulaStyle &&
      29000 === normalizeOptionalItemId(equipment.weapon) && // Eclipse atlatl
      29010 === normalizeOptionalItemId(equipment.head) && // Eclipse Moon helm
      normalizeOptionalItemId(equipment.body) === 29004 && // Eclipse Moon chestplate
      29007 === normalizeOptionalItemId(equipment.legs), // Eclipse Moon tassets
  };
  const primaryLanded = !forcedMiss && primaryHit.accurate;
  // A protected or rejected attack misses with both hits. It consumes no Bloodrager rolls.
  const attackSpeed = forcedMiss || attack.isSpecialAttack
    ? attack.finalSpeed
    : getBloodragerAttackSpeed(attack.player, attack.formulaStyle, attack.finalSpeed, attack.hits.filter((hit) => hit.accurate).length, random);
  // Sanguinesti staff (the holy one is its variant): 1 in 5 that a successful hit deals 8 more damage and heals half
  // of what it dealt, the 8 included (WIKI: Sanguinesti staff, as changed on 22 July 2026; its healing formula has
  // the 8 in the heal). The heal comes at launch, as the blood spells' does here (inferred). The impact is spot
  // animation 1542 (inferred: the Amulet of blood fury's above; the wiki names no id, only an "upwards spiral").
  const sanguinestiHeals =
    getBaseItemId(equipment.weapon) === 22323 &&
    attack.formulaStyle === "magic" &&
    !attack.isSpecialAttack &&
    !attack.spellId &&
    primaryLanded &&
    random() < 1 / 5;
  if (sanguinestiHeals) {
    primaryHit.damage += 8;
  }
  const hitGraphicId = sanguinestiHeals ? BLOOD_FURY_HEAL_GRAPHIC.spotAnimId : attack.hitGraphicId;
  const attackOptions = {
    events: attack.deps.tickEvents,
    infiniteHealth: attack.deps.infiniteHealth,
    enablePendingHits: primaryHit.impactDelayTicks > 0,
    // The encounter's say over the hit at impact (the Doom of Mokhaiotl's demonbane rules): with it, the queued hit keeps the weapon and spell.
    playerDamageOnNpc: attack.deps.encounterRules?.playerDamageOnNpc,
    outgoingDamageMultiplier: attack.outgoingDamageMultiplier,
    specDamageMultiplier: attack.specialAttackDamageMultiplier,
    getAttackSpeed: () => attackSpeed,
    ...(attack.attackOnCooldown ? { attackOnCooldown: attack.attackOnCooldown } : {}),
    ...(attack.keepsReady ? { keepsReady: true } : {}),
    resolveAttack: () => ({
      style: primaryHit.style,
      attackKind: primaryHit.attackKind,
      rolledDamage: primaryHit.damage,
      accuracySucceeded: primaryLanded,
      impactDelayTicks: primaryHit.impactDelayTicks,
      spellId: attack.spellId,
      usingSpecialAttack: attack.isSpecialAttack,
      onKillEffect: onKillEffect,
      postHitEffects: withBoltProcEffects(rollPostHitEffects(), primaryLanded ? primaryHit.procEffects : undefined),
      procSpotAnimId: primaryLanded ? primaryHit.procSpotAnimId : undefined,
      equipmentHitEffects: equipmentHitEffects,
      weaponId: attack.player.equipment.weapon,
      // The item whose special this is, where it is not the weapon (the Rondache's Shield Slam), for its animation.
      ...(attack.attackAnimationId === undefined ? {} : { attackAnimationId: attack.attackAnimationId }),
      ...(hitGraphicId === undefined ? {} : { hitGraphicId: hitGraphicId }),
      ...(attack.isSpecialAttack && getEquippedSpecialAttackItemId(attack.player.equipment) !== attack.player.equipment.weapon
        ? { specialAttackItemId: getEquippedSpecialAttackItemId(attack.player.equipment) }
        : {}),
      ...(primaryHit.protectedByNpcPrayer === undefined ? {} : { protectedByNpcPrayer: primaryHit.protectedByNpcPrayer }),
      ammoId: attack.resources.kind === "ammo" ? attack.resources.ammoId : undefined,
      ammoSource: attack.resources.source,
      expectedHit: attack.expectedHit,
      sourceSelfDamageRatio: primaryLanded ? primaryHit.procSelfDamageRatio : undefined,
      ...(attack.ricochets === undefined
        ? {}
        : {
            ricochets: attack.ricochets,
          }),
    }),
    onDamageApplied: (damageApplication) => attack.deps.onDamageApplied(damageApplication),
    onAttackStarted: () => {
      if (kerisMelee && primaryLanded && primaryHit.procActivated) {
        attack.deps.tickEvents.emit({
          type: "game_message",
          kind: "game",
          segments: [{text: "You slip your weapon through a gap in the creature's chitin, landing a vicious blow."}],
        });
      }
      const launchHeal = attack.isSpecialAttack
        ? attack.specialAttackDef?.launchHeal
        : getSpellLaunchHeal(attack.spellId);
      if (undefined !== launchHeal) {
        if (primaryLanded && primaryHit.damage > 0) {
          healPlayerFromDamageDealt(attack, launchHeal, primaryHit.damage);
        }
        for (const supplementalTarget of supplementalTargets) {
          for (const [hitIndex, hit] of supplementalTarget.hits.entries()) {
            if (supplementalTarget.forcedMisses[hitIndex] !== true && hit.accurate && hit.damage > 0) {
              healPlayerFromDamageDealt(attack, launchHeal, hit.damage);
            }
          }
        }
      }
      if (sanguinestiHeals) {
        healPlayerFromDamageDealt(attack, { percentOfDamage: 50, minimumHeal: 0 }, primaryHit.damage);
      }
      const launchedHits = [
        {
          hit: primaryHit,
          landed: primaryLanded,
        },
        ...followUpHits.map((followUpHit) => ({
          hit: followUpHit,
          landed: !forcedMiss && followUpHit.accurate,
        })),
      ];
      applyBloodFuryHeal(attack, launchedHits);
      if (attack.onLaunchEffects && attack.onLaunchEffects.length > 0) {
        const player = attack.player;
        const target = attack.target;
        const launchEffects = filterPostHitEffectsByChance(attack.onLaunchEffects, attack.selectedBranchIndex, random) ?? [];
        const tick = attack.deps.world.tick;
        applySpecialAttackEffects(player, target, 0, launchEffects, tick, "on-fire");
      }
      if (attack.spellId !== undefined) attack.deps.onSpellCast?.(attack.spellId);
      attack.deps.onPlayerAttackStarted?.({
        tick: attack.deps.world.tick,
        sourceId: attack.player.id,
        targetId: attack.target.id,
        attackType: primaryHit.style,
        attackKind: primaryHit.attackKind,
      });
    },
  };
  if (
    attack.deps.combatSystem.tryAttack(attack.deps.world, attack.player, attack.target, attackOptions, {
      acceptKillTickTarget: attack.manualCast,
    })
  ) {
    for (const supplementalTarget of supplementalTargets) {
      for (const [hitIndex, hit] of supplementalTarget.hits.entries()) {
        attack.deps.combatSystem.tryLaunchContinuationAttack(
          attack.deps.world,
          {
            attacker: attack.player,
            target: supplementalTarget.target,
            attack: {
              style: hit.style,
              attackKind: hit.attackKind,
              rolledDamage: hit.damage,
              accuracySucceeded: supplementalTarget.forcedMisses[hitIndex] !== true && hit.accurate,
              impactDelayTicks: hit.impactDelayTicks,
              spellId: attack.spellId,
              usingSpecialAttack: attack.isSpecialAttack,
              onKillEffect: onKillEffect,
              postHitEffects: attack.isSpecialAttack
                ? attack.specialAttackDef?.postHitEffects
                : rollSpellSecondaryEffects(attack.spellId, random, attack.player),
              equipmentHitEffects: equipmentHitEffects,
              weaponId: attack.player.equipment.weapon,
              ...(hit.protectedByNpcPrayer === undefined ? {} : { protectedByNpcPrayer: hit.protectedByNpcPrayer }),
              ammoId:
                "ammo" === attack.resources.kind ? attack.resources.ammoId : undefined,
              ammoSource: attack.resources.source,
              expectedHit: supplementalTarget.expectedHit,
            },
          },
          {
            events: attack.deps.tickEvents,
            infiniteHealth: attack.deps.infiniteHealth,
            enablePendingHits: hit.impactDelayTicks > 0,
            playerDamageOnNpc: attack.deps.encounterRules?.playerDamageOnNpc,
            outgoingDamageMultiplier: attack.outgoingDamageMultiplier,
            specDamageMultiplier: attack.specialAttackDamageMultiplier,
            onDamageApplied: (damageApplication) => attack.deps.onDamageApplied(damageApplication),
          },
        );
      }
    }
    attack.player.pendingConflictionAttack = resolvePendingConflictionAttack(attack.player.pendingConflictionAttack, attack.conflictionAttack, primaryLanded);
    if (attack.manualCast) {
      clearPlayerAttackTarget(attack.player);
    }
    for (const followUpHit of followUpHits) {
      const pendingHit = attack.deps.combatSystem.queuePendingHit(
        attack.deps.world,
        {
          sourceId: attack.player.id,
          targetId: attack.target.id,
          style: followUpHit.style,
          attackKind: followUpHit.attackKind,
          launchTick: attack.deps.world.tick,
          impactTick: attack.deps.world.tick + followUpHit.impactDelayTicks,
          rolledDamage: followUpHit.damage,
          accuracySucceeded: !forcedMiss && followUpHit.accurate,
          usingSpecialAttack: attack.isSpecialAttack,
          onKillEffect: onKillEffect,
          // A special whose effect comes from its first hit only (Shield Bash's drain).
          postHitEffects: attack.isSpecialAttack && attack.specialAttackDef?.postHitEffectsOnFirstHitOnly ? undefined : rollPostHitEffects(),
          equipmentHitEffects: equipmentHitEffects,
          ...(attack.deps.encounterRules?.playerDamageOnNpc ? { weaponId: attack.player.equipment.weapon, spellId: attack.spellId } : {}),
          ...(primaryHit.protectedByNpcPrayer === undefined ? {} : { protectedByNpcPrayer: primaryHit.protectedByNpcPrayer }),
          sourceSelfDamageRatio:
            !forcedMiss && followUpHit.accurate ? followUpHit.procSelfDamageRatio : undefined,
          launchDamageMultipliers: {
            incomingDamageMultiplier: undefined,
            outgoingDamageMultiplier: attack.outgoingDamageMultiplier,
            specDamageMultiplier: attack.specialAttackDamageMultiplier,
          },
          sourceDeathPolicy: "persist",
        },
        {
          source: attack.player,
          target: attack.target,
        },
      );
      scheduleNpcRetaliation(attack.target, pendingHit);
    }
    const twinflameDamage = getTwinflameSecondSpellDamage(attack.player.equipment.weapon, attack.spellId, primaryLanded, primaryHit.damage);
    if (twinflameDamage !== undefined) {
      attack.deps.combatSystem.queuePendingHit(
        attack.deps.world,
        {
          sourceId: attack.player.id,
          targetId: attack.target.id,
          style: primaryHit.style,
          attackKind: primaryHit.attackKind,
          launchTick: attack.deps.world.tick,
          impactTick: attack.deps.world.tick + primaryHit.impactDelayTicks + 1,
          rolledDamage: twinflameDamage,
          accuracySucceeded: true,
          onKillEffect: onKillEffect,
          ...(attack.deps.encounterRules?.playerDamageOnNpc ? { weaponId: attack.player.equipment.weapon, spellId: attack.spellId } : {}),
          ...(primaryHit.protectedByNpcPrayer === undefined ? {} : { protectedByNpcPrayer: primaryHit.protectedByNpcPrayer }),
          launchDamageMultipliers: {
            incomingDamageMultiplier: undefined,
            outgoingDamageMultiplier: attack.outgoingDamageMultiplier,
            specDamageMultiplier: attack.specialAttackDamageMultiplier,
          },
          sourceDeathPolicy: "persist",
        },
        {
          source: attack.player,
          target: attack.target,
        },
      );
    }
    awardAttackXp(attack, [
      {
        target: attack.target,
        hits: attack.hits,
        forcedMiss: forcedMiss,
        hpAtLaunch: hpAtLaunch,
      },
      ...supplementalTargets.map((supplementalTarget) => ({
        target: supplementalTarget.target,
        hits: supplementalTarget.hits,
        forcedMiss: supplementalTarget.forcedMisses.every(Boolean),
        hpAtLaunch: supplementalTarget.hpAtLaunch,
      })),
    ]);
  }
}
function applyOutgoingDamageMultipliers(attack, damage) {
  const scaledDamage = Math.max(
    0,
    Math.floor(Math.floor(damage) * attack.outgoingDamageMultiplier),
  );
  return Math.max(0, Math.floor(scaledDamage * attack.specialAttackDamageMultiplier));
}
function healPlayerFromDamageDealt(attack, launchHeal, damage) {
  if (attack.player.vitals.hp >= attack.player.vitals.maxHp) {
    return;
  }
  const appliedDamage = applyOutgoingDamageMultipliers(attack, damage);
  const healAmount = Math.max(
    launchHeal.minimumHeal,
    Math.floor((appliedDamage * launchHeal.percentOfDamage) / 100),
  );
  attack.player.vitals.hp = Math.min(
    attack.player.vitals.maxHp,
    attack.player.vitals.hp + healAmount,
  );
  attack.player.stats.hitpoints.current = attack.player.vitals.hp;
}
function isAttackRejectedByEncounter(attack, target, hit) {
  const rules = attack.deps.encounterRules;
  // A special that hits through an NPC's protection prayer (the Ancient mace's) is never protected.
  // Nor is a hit made by Verac's set's effect (barrowsSets.js), the only effect a melee attack in the set has.
  const veracHit = hit.procActivated === true && hit.style === "melee" && wearsVeracSet(attack.player.equipment);
  if (rules?.isPlayerAttackProtected && !veracHit && !(attack.isSpecialAttack && attack.specialAttackDef?.ignoresNpcProtectionPrayers)) {
    hit.protectedByNpcPrayer = rules.isPlayerAttackProtected(hit.style, target, {
      tick: attack.deps.world.tick,
      player: attack.player,
      world: attack.deps.world,
    }) === true;
  }
  return hit.protectedByNpcPrayer === true || (
    rules?.validateAttack?.(hit.attackKind, target.id, {
      tick: attack.deps.world.tick,
      player: attack.player,
      world: attack.deps.world,
    }) === false
  );
}
var venatorBowIdSet = new Set([27610]);
var RICOCHET_MAX_HIT_RATIO = {
  numerator: 2,
  denominator: 3,
};
function getActorCenterTile(actor) {
  const centerOffset = Math.floor((actor.size - 1) / 2);
  return [actor.position[0] + centerOffset, actor.position[1] + centerOffset];
}
function getActorCenterTiles(fromActor) {
  if (fromActor.size % 2 == 1) {
    return [getActorCenterTile(fromActor)];
  }
  const [centerX, centerY] = [
    fromActor.position[0] + fromActor.size / 2 - 1,
    fromActor.position[1] + fromActor.size / 2 - 1,
  ];
  return [
    [centerX, centerY],
    [centerX + 1, centerY],
    [centerX, centerY + 1],
    [centerX + 1, centerY + 1],
  ];
}
function canRicochetBetweenActors(fromActor, toActor) {
  const [toX, toY] = getActorCenterTile(toActor);
  const withinRicochetRange = getActorCenterTiles(fromActor).some(
    ([x, y]) => Math.max(Math.abs(x - toX), Math.abs(y - toY)) <= 2,
  );
  const [fromX, fromY] = getActorCenterTile(fromActor);
  return withinRicochetRange && hasLineOfSight(fromX, fromY, toX, toY);
}
function pickLatestSpawnedActor(actors) {
  let latestActor;
  for (const actor of actors) {
    if (
      undefined === latestActor ||
      (actor.spawnTick ?? -Infinity) >= (latestActor.spawnTick ?? -Infinity)
    ) {
      latestActor = actor;
    }
  }
  return latestActor;
}
function ricochetHopStartCycles(primaryFlightCycles, hopIndex) {
  return primaryFlightCycles + hopIndex * 15;
}
function collectAreaTargetsAround(target, candidates, areaConfig, canTarget) {
  const [targetX, targetY] = target.position;
  const areaTargets = [];
  for (const candidate of candidates) {
    if (
      !(candidate.id === target.id) &&
      !!canTarget(candidate) &&
      !(Math.abs(candidate.position[0] - targetX) > areaConfig.radius) &&
      !(Math.abs(candidate.position[1] - targetY) > areaConfig.radius)
    ) {
      areaTargets.push(candidate);
      if (areaTargets.length === areaConfig.maxTargets - 1) {
        break;
      }
    }
  }
  return areaTargets;
}
// Hallowfell's passive (WIKI: Hallowfell): each attack also hits "up to two additional unique enemies" on five
// tiles, "the three tiles in front of you" and "the two tiles adjacent to you", for "up to 50% of the player's
// maximum hit each, rounded down", each with its own accuracy roll. "In front" is the side the target is on; facing a
// diagonal, the three in front are the two sides and the corner between them, and the two beside are the next
// corners round (inferred). With more than two enemies there, those on the tiles in this order, then in the
// world's order (inferred). It reaches over fences: no line of sight is asked.
var HALLOWFELL_ID = 34027;
var HALLOWFELL_CLEAVE_TARGETS = 2;
var HALLOWFELL_CLEAVE_MAX_HIT_RATIO = { numerator: 1, denominator: 2 };
function isHallowfell(weaponId) {
  return weaponId !== undefined && getBaseItemId(weaponId) === HALLOWFELL_ID;
}
function getHallowfellCleaveTiles(player, target) {
  const [playerX, playerY] = player.position;
  const nearestX = Math.min(Math.max(playerX, target.position[0]), target.position[0] + target.size - 1);
  const nearestY = Math.min(Math.max(playerY, target.position[1]), target.position[1] + target.size - 1);
  const dx = Math.sign(nearestX - playerX);
  const dy = Math.sign(nearestY - playerY);
  const offsets =
    dx === 0 || dy === 0
      ? [
          [dx - dy, dy + dx],
          [dx, dy],
          [dx + dy, dy - dx],
          [-dy, dx],
          [dy, -dx],
        ]
      : [
          [dx, 0],
          [dx, dy],
          [0, dy],
          [-dx, dy],
          [dx, -dy],
        ];
  return offsets.map(([offsetX, offsetY]) => [playerX + offsetX, playerY + offsetY]);
}
var SHIELD_BASH_TARGETS = 10;
var SHIELD_BASH_RADIUS = 5;
function collectShieldBashTargets(player, target, candidates) {
  const distance = (npc) => getDistanceToFootprint(player.position[0], player.position[1], npc.position[0], npc.position[1], npc.size);
  return candidates
    .filter((npc) => npc.id !== target.id && distance(npc) <= SHIELD_BASH_RADIUS)
    .sort((a, b) => distance(a) - distance(b) || String(a.id).localeCompare(String(b.id)))
    .slice(0, SHIELD_BASH_TARGETS - 1);
}
function collectHallowfellCleaveTargets(player, target, candidates) {
  const cleaveTargets = [];
  for (const [tileX, tileY] of getHallowfellCleaveTiles(player, target)) {
    for (const candidate of candidates) {
      if (
        cleaveTargets.length < HALLOWFELL_CLEAVE_TARGETS &&
        candidate.id !== target.id &&
        !cleaveTargets.includes(candidate) &&
        isTileInsideFootprint([tileX, tileY], candidate.position, candidate.size)
      ) {
        cleaveTargets.push(candidate);
      }
    }
  }
  return cleaveTargets;
}
function resolvePlayerCombatParams(player, deps) {
  const combatParams = player.manualCastSpell
    ? {
        // WIKI (Twinflame staff): its "cast speed of 6", by hand too (inferred).
        attackSpeed: getBaseItemId(player.equipment.weapon) === 30634 ? 6 : 5,
        attackRange: 10,
      }
    : (deps.combatParamOverrides ?? computePlayerCombatParams(player));
  return (
    deps.encounterRules?.modifyPlayerCombatParams?.(combatParams, {
      tick: deps.world.tick,
      player: player,
      world: deps.world,
    }) ?? combatParams
  );
}
// player.facing is an angle in 2048ths of a turn: 0 faces south, 512 west,
// 1024 north, 1536 east (x grows to the east, y to the north).
function facePlayerTowardTarget(player, target) {
  const targetCenterX = target.position[0] + target.size / 2;
  const targetCenterY = target.position[1] + target.size / 2;
  const dx = targetCenterX - (player.position[0] + 0.5);
  const dy = targetCenterY - (player.position[1] + 0.5);
  if (dx === 0 && 0 === dy) {
    return;
  }
  const facingRadians = Math.atan2(-dx, -dy);
  player.facing =
    ((Math.round(facingRadians * (2048 / (2 * Math.PI))) % 2048) + 2048) % 2048;
}
function getConflictionAttack(attackCandidate) {
  if (!isConflictionGauntletsAttack(attackCandidate)) {
    return null;
  }
  if ("spell" === attackCandidate.attackResources.kind) {
    return {
      kind: "spell",
      spellId: attackCandidate.attackResources.spellId,
      targetId: attackCandidate.targetId,
    };
  }
  const weapon = attackCandidate.equipment.weapon;
  if (undefined === weapon) {
    return null;
  } else {
    return {
      kind: "charged_staff",
      weaponId: weapon,
      targetId: attackCandidate.targetId,
    };
  }
}
function planAttackWithOptions(attackInput, planOptions = {}) {
  return planPlayerAttack(
    attackInput,
    planOptions.consumeGuaranteedMaximum ?? true,
    planOptions.guaranteedMaximum ?? false,
    planOptions.maximumHitScale,
  );
}
function findRicochetHopTargets(primaryTarget, candidates, primaryKilled = false) {
  const hopTargets = [];
  let lastTarget = primaryTarget;
  for (let hopNumber = 0; hopNumber < 2; hopNumber++) {
    const fromActor = lastTarget;
    const nextTarget = pickLatestSpawnedActor(
      candidates.filter(
        (candidate) =>
          isActorAlive(candidate) &&
          candidate.id !== fromActor.id &&
          (candidate.id !== primaryTarget.id || (hopNumber > 0 && !primaryKilled)) &&
          canRicochetBetweenActors(fromActor, candidate),
      ),
    );
    if (nextTarget === undefined) {
      break;
    }
    hopTargets.push(nextTarget);
    lastTarget = nextTarget;
  }
  return hopTargets;
}
function buildVenatorRicochet(primaryTarget, primaryFlightCycles, ricochetOptions) {
  const hops = [];
  const flights = [];
  let hopSource = primaryTarget;
  for (const [hopIndex, hopTarget] of findRicochetHopTargets(primaryTarget, ricochetOptions.candidates, ricochetOptions.primaryKilled).entries()) {
    const startCycles = ricochetHopStartCycles(primaryFlightCycles, hopIndex);
    flights.push({
      targetId: hopTarget.id,
      sourcePosition: getActorCenterTile(hopSource),
      targetPosition: [hopTarget.position[0], hopTarget.position[1]],
      targetSize: hopTarget.size,
      startCycles: startCycles,
      endCycles: startCycles + 15,
    });
    hopSource = hopTarget;
    const hopPlan = ricochetOptions.planTarget(hopTarget, getHitDelayTicksFromCycles(startCycles), {
      consumeGuaranteedMaximum: false,
      guaranteedMaximum: false,
      maximumHitScale: RICOCHET_MAX_HIT_RATIO,
    });
    if (null === hopPlan || hopPlan.kind === "unsupported") {
      continue;
    }
    const hopOutcome = rollAttackPlanOutcome(hopPlan, ricochetOptions.random);
    hops.push({
      target: hopTarget,
      hits: hopOutcome.hits,
      expectedHit: hopOutcome.expectedHit,
    });
  }
  return {
    hops: hops,
    flights: flights,
  };
}
function getSoulreaperAfterAttack(soulreaper, tick, isSpecialAttack) {
  if (!isSpecialAttack) {
    return {
      stacks: Math.min(5, getSoulreaperStackCount(soulreaper) + 1),
      decayTick: tick + 50,
    };
  }
}
function isVenatorBow(weaponId) {
  return weaponId !== undefined && venatorBowIdSet.has(getBaseItemId(weaponId));
}
// WIKI (Dragon spear), the line when Shove is used on a target of more than one tile.
const SHOVE_TOO_LARGE = "That creature is too large to knock back!";
function performPlayerAutoAttack(player, deps) {
  if (!player.alive || !player.attackTarget) {
    return;
  }
  if (clearInvalidPlayerAttackTarget(player, deps.world)) {
    return;
  }
  const targetActor = deps.world.actors.get(player.attackTarget);
  if (!targetActor || !canPlayerTargetActor(player, targetActor) || "npc" !== targetActor.kind) {
    player.attackTarget = null;
    return;
  }
  if (!player.attackInteractionActive) {
    return;
  }
  const target = targetActor;
  facePlayerTowardTarget(player, target);
  const autoAttackPause = player.autoAttackPause;
  if (autoAttackPause && deps.world.tick >= autoAttackPause.resumeTick) {
    player.autoAttackPause = null;
  } else if (autoAttackPause?.targetId === target.id) {
    return;
  }
  const selectedAttackStyleIndex = player.selectedAttackStyleIndex;
  const manualCastSpell = player.manualCastSpell;
  const {
    attackSpeed: attackSpeed,
    attackRange: attackRange,
    meleeReach: meleeReach,
  } = resolvePlayerCombatParams(player, deps);
  if (!isTileInAttackRange(player.position, target.position, target.size, attackRange, true, meleeReach)) {
    return;
  }
  if (isTileInsideFootprint(player.position, target.position, target.size)) {
    return;
  }
  // A style that makes no attack (Dinh's bulwark's Block): WIKI (Dinh's bulwark), "While the 'Block' attack style is
  // chosen, players lose the ability to attack". Nothing is said and the target is kept (inferred).
  if (!manualCastSpell && getWeaponCategoryDefinition(player.equipment.weapon).styles[selectedAttackStyleIndex]?.attackType === "None") {
    return;
  }
  // WIKI (Bone mace, Bone shortbow, Bone staff): "You can only use this weapon against rats", manual casts included;
  // the attack is given up. inferred: said when the attack would be made, as an ammunition refusal is.
  if (isRatBoneWeapon(player.equipment.weapon) && !target.formulaStats?.attributes?.includes("rat")) {
    deps.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: "You can only use this weapon against rats." }] });
    clearPlayerAttackTarget(player);
    return;
  }
  const nextAttackTick = deps.combatSystem.getNextAttackTick(player.id);
  const onCooldown = nextAttackTick !== undefined && deps.world.tick < nextAttackTick;
  // An encounter may let a target be attacked while the weapon cools down,
  // and say whether that attack keeps the timer or starts it again (the Doom
  // of Mokhaiotl's larvae and volatile earth). Without the rule, none is.
  // A special that is an instant attack (the Granite maul's Quick Smash) is made at once, cooling down or not, and
  // costs the weapon no time: the timer is kept, and a ready weapon starts none (specialAttackDefinitions.js).
  const instantAttackSpecial = isInstantAttackSpecialReady(player, deps);
  const attackOnCooldown = onCooldown
    ? (instantAttackSpecial ? { keepCooldown: true } : deps.encounterRules?.playerAttackOnCooldown?.(target, deps.world.tick))
    : undefined;
  if (onCooldown && !attackOnCooldown) {
    return;
  }
  // The same of a weapon that is ready: an encounter may let an attack start
  // no cooldown. Without the rule, every attack starts one.
  const keepsReady = !onCooldown && (instantAttackSpecial || deps.encounterRules?.playerAttackKeepsReady?.(target, deps.world.tick) === true);
  const isSpecialAttackActive = player.isSpecialAttackActive;
  let specialAttackDef;
  let specialAttackAfterSpend = null;
  if (isSpecialAttackActive) {
    const specialAttackItemId = getEquippedSpecialAttackItemId(player.equipment);
    if (specialAttackItemId !== undefined) {
      specialAttackDef = getSpecialAttackDefinition(specialAttackItemId);
    }
    // Shield Slam needs its charges (rondache.js).
    if (specialAttackDef?.minimumRondacheCharges !== undefined && getRondacheCharges(player) < specialAttackDef.minimumRondacheCharges) {
      specialAttackDef = undefined;
    }
    if (
      specialAttackDef?.targetAttribute !== undefined &&
      !target.formulaStats?.attributes?.includes(specialAttackDef.targetAttribute)
    ) {
      specialAttackDef = undefined;
    }
    // Shield Bash only from the Pummel style (WIKI: Dinh's bulwark: it "must be set to the pummel option").
    if (specialAttackDef?.shieldBash && getWeaponCategoryDefinition(player.equipment.weapon).styles[selectedAttackStyleIndex]?.name !== "Pummel") {
      specialAttackDef = undefined;
    }
    // A special that cannot be used on such a target (Shield Slam on a flying one).
    if (
      specialAttackDef?.excludedTargetAttribute !== undefined &&
      target.formulaStats?.attributes?.includes(specialAttackDef.excludedTargetAttribute)
    ) {
      specialAttackDef = undefined;
    }
    if (!isActorAlive(target)) {
      specialAttackDef = undefined;
    }
    // Shove on a target of more than one tile (WIKI: Dragon spear): the game says so, the special is put down and no
    // energy is used. The attack goes on as a normal one (inferred).
    if (specialAttackDef?.shove && target.size > 1) {
      deps.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: SHOVE_TOO_LARGE }] });
      player.isSpecialAttackActive = false;
      specialAttackDef = undefined;
    }
  }
  if (isSpecialAttackActive && undefined !== specialAttackDef) {
    const energyCost = resolveSpecialAttackEnergyCost(specialAttackDef, player, deps);
    specialAttackAfterSpend = spendSpecialAttackEnergy(player.specialAttack, energyCost);
  }
  const isSpecialAttack = specialAttackAfterSpend !== null;
  const isPoweredSpellSpecial = isSpecialAttack && specialAttackDef?.poweredSpellWeaponId !== undefined;
  const activeSpell = isPoweredSpellSpecial
    ? null
    : getActiveSpell({
        weaponId: player.equipment.weapon,
        selectedStyleIndex: selectedAttackStyleIndex,
        selectedSpell: player.combatSupplies.selectedSpell,
        spellbook: player.combatSupplies.spellbook,
      });
  const weaponFormulaStyle = getWeaponFormulaStyle(player.equipment.weapon, selectedAttackStyleIndex);
  const formulaStyle =
    isPoweredSpellSpecial || manualCastSpell
      ? "magic"
      : isSpecialAttack && specialAttackDef?.formulaStyleOverride !== undefined
        ? specialAttackDef.formulaStyleOverride // a special that rolls one way whatever the weapon (Shield Slam)
        : weaponFormulaStyle;
  const resources = isPoweredSpellSpecial
    ? NO_ATTACK_RESOURCES
    : resolveAttackResources({
        weaponId: player.equipment.weapon,
        equipment: player.equipment,
        inventory: player.inventory,
        formulaStyle: formulaStyle,
        supplies: deps.combatSupplies,
        magicLevel: player.stats.magic.current,
        manualCastSpell: manualCastSpell,
        activeSpell: activeSpell?.name ?? null,
      });
  if (resources.kind === "unavailable") {
    // Ammunition the weapon cannot fire, none at all, or a spell without its runes or level: the game says so and
    // the attack is given up, as there. Before this the player stood still and was told nothing.
    const ammoRefusal = manualCastSpell ? null : getAmmoRefusalMessage(player.equipment.weapon, (deps.combatSupplies.equippedAmmo ?? deps.combatSupplies.quiverAmmo)?.id);
    const refusal = ammoRefusal ?? getResourceRefusalMessage(resources, player.equipment.weapon);
    if (refusal) {
      deps.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: refusal }] });
    }
    if (manualCastSpell || refusal) {
      clearPlayerAttackTarget(player);
    }
    return;
  }
  const baseStyle = formulaStyleToAttackStyle(formulaStyle);
  const baseAttackKind = formulaStyleToAttackKind(formulaStyle);
  const spellId = resources.kind === "spell" ? resources.spellId : activeSpell?.name;
  // WIKI (Crumble Undead): it "can only be cast on" the undead; on another target the game says so and nothing is cast.
  if (spellId === "Crumble Undead" && !target.formulaStats?.attributes?.includes("undead")) {
    deps.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: CRUMBLE_UNDEAD_REFUSAL }] });
    clearPlayerAttackTarget(player);
    return;
  }
  // WIKI (Dark Demonbane): the demonbane spells "can only be cast on demonic creatures"; on another target nothing is
  // cast. The line the game gives is not on the wiki: these are plain words (inferred).
  if (demonbaneSpellNames.has(spellId) && !target.formulaStats?.attributes?.includes("demon")) {
    deps.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: DEMONBANE_REFUSAL }] });
    clearPlayerAttackTarget(player);
    return;
  }
  const conflictionAttack = getConflictionAttack({
    equipment: player.equipment,
    formulaStyle: formulaStyle,
    attackResources: resources,
    targetId: target.id,
  });
  const pendingConflictionAttack = player.pendingConflictionAttack;
  const standardAccuracyMode =
    pendingConflictionAttack !== null && conflictionAttack !== null && isSameConflictionAttack(pendingConflictionAttack, conflictionAttack) ? "double_roll" : "single_roll";
  const finalStyle = isSpecialAttack && specialAttackDef?.styleOverride ? specialAttackDef.styleOverride : baseStyle;
  const attackKind = isSpecialAttack && specialAttackDef?.attackKindOverride ? specialAttackDef.attackKindOverride : baseAttackKind;
  const zoryasFlowAttack = !manualCastSpell && isZoryasTome(player.equipment.weapon);
  const finalSpeed =
    isSpecialAttack && specialAttackDef?.attackSpeedOverride
      ? specialAttackDef.attackSpeedOverride
      : zoryasFlowAttack && !isSpecialAttack && getZoryasFlowAttacks(player.zoryasFlow) > 0
        ? ZORYAS_FLOW_ATTACK_SPEED // a tome attack that Zorya's flow buffed (zoryasFlow.js)
        : attackSpeed;
  const targetDistance = getDistanceToFootprint(
    player.position[0],
    player.position[1],
    target.position[0],
    target.position[1],
    target.size,
  );
  let impactDelayTicks;
  let projectileFlightCycles;
  const castSpell = isPoweredSpellSpecial ? null : manualCastSpell ? (getSpellDefinition(manualCastSpell) ?? activeSpell) : activeSpell;
  if (null != castSpell?.fixedHitDelay) {
    impactDelayTicks = castSpell.fixedHitDelay;
  } else if (castSpell) {
    const magicSpellHitDelay = projectileTimings.magic_spell;
    impactDelayTicks = getHitDelayTicksFromCycles(getProjectileFlightCycles(magicSpellHitDelay, targetDistance));
  } else if (isSpecialAttack && undefined !== specialAttackDef?.hitDelayTicks) {
    impactDelayTicks = specialAttackDef.hitDelayTicks;
  } else {
    const weaponProjectileTiming = getWeaponProjectileTiming(player.equipment.weapon, isSpecialAttack);
    projectileFlightCycles = weaponProjectileTiming ? getProjectileFlightCycles(weaponProjectileTiming, targetDistance) : undefined;
    impactDelayTicks = undefined !== projectileFlightCycles ? getHitDelayTicksFromCycles(projectileFlightCycles) : getHitDelayTicks(getHitDelayWeaponKind(player.equipment.weapon, formulaStyle), targetDistance);
  }
  const encounterContext = {
    tick: deps.world.tick,
    player: player,
    world: deps.world,
  };
  // With the encounter's own multiplier goes Dharok's set's, taken as the attack is made (barrowsSets.js).
  const outgoingDamageMultiplier =
    (resolveValueOrCallback(deps.encounterRules?.outgoingDamageMultiplier, encounterContext) ?? 1) * getDharokDamageMultiplier(player, formulaStyle);
  const specialAttackDamageMultiplier = isSpecialAttack
    ? (resolveValueOrCallback(deps.encounterRules?.specialAttacks?.damageMultiplier, encounterContext) ?? 1)
    : 1;
  const spellAreaConfig =
    isSpecialAttack || spellId === undefined || false === deps.encounterRules?.multiCombat
      ? undefined
      : getSpellDefinition(spellId)?.multiTarget;
  const chinchompaAreaConfig =
    isSpecialAttack ||
    manualCastSpell ||
    "ranged" !== formulaStyle ||
    deps.encounterRules?.multiCombat === false
      ? undefined
      : getChinchompaAreaConfig(player.equipment.weapon);
  const areaConfig = spellAreaConfig ?? chinchompaAreaConfig;
  const hallowfellCleave =
    !isSpecialAttack &&
    !manualCastSpell &&
    formulaStyle.startsWith("melee") &&
    deps.encounterRules?.multiCombat !== false &&
    isHallowfell(player.equipment.weapon);
  // Shield Bash in multicombat: up to 10 enemies within five tiles of the player, the target among them (WIKI: Dinh's
  // bulwark). The nearest are taken first (inferred).
  const shieldBashArea = isSpecialAttack && specialAttackDef?.shieldBash === true && deps.encounterRules?.multiCombat !== false;
  const attackTargets = shieldBashArea
    ? [
        target,
        ...collectShieldBashTargets(
          player,
          target,
          deps.world
            .getNpcs()
            .filter(
              (npc) =>
                npc.formulaStats !== undefined &&
                isActorAlive(npc) &&
                isNpcAttackableAtTick(npc, deps.world.tick) &&
                deps.encounterRules?.validateAttack?.(attackKind, npc.id, encounterContext) !== false,
            ),
        ),
      ]
    : hallowfellCleave
    ? [
        target,
        ...collectHallowfellCleaveTargets(
          player,
          target,
          deps.world
            .getNpcs()
            .filter(
              (npc) =>
                npc.formulaStats !== undefined &&
                isActorAlive(npc) &&
                isNpcAttackableAtTick(npc, deps.world.tick) &&
                deps.encounterRules?.validateAttack?.(attackKind, npc.id, encounterContext) !== false,
            ),
        ),
      ]
    : undefined === areaConfig
      ? [target]
      : [
          target,
          ...collectAreaTargetsAround(
            target,
            deps.world.getNpcs().filter((npc) => isNpcAttackableAtTick(npc, deps.world.tick)),
            areaConfig,
            undefined !== spellAreaConfig ? isActorAliveOrDeathPending : isActorAlive,
          ),
        ];
  const guaranteedMaximum =
    spellAreaConfig !== undefined &&
    (deps.encounterRules?.consumePlayerGuaranteedMaxHit?.(encounterContext) ?? false);
  const planTarget = (targetNpc, targetImpactDelayTicks, planOptions) =>
    planAttackWithOptions(
      {
        player: player,
        target: targetNpc,
        isPrimaryTarget: targetNpc.id === target.id,
        formulaStyle: formulaStyle,
        resources: resources,
        attackSpeedTicks: finalSpeed,
        delivery: {
          style: finalStyle,
          attackKind: attackKind,
          impactDelayTicks: targetImpactDelayTicks,
        },
        application: {
          outgoingDamageMultiplier: outgoingDamageMultiplier,
          specialAttackDamageMultiplier: specialAttackDamageMultiplier,
        },
        manualCast: manualCastSpell !== null,
        ...(castSpell ? { spellId: castSpell.name } : {}),
        isSpecialAttack: isSpecialAttack,
        standardAccuracyMode: standardAccuracyMode,
        ...(deps.encounterRules === undefined
          ? {}
          : {
              encounterRules: deps.encounterRules,
            }),
        encounterContext: encounterContext,
        ...(deps.lookupItemStats === undefined
          ? {}
          : {
              lookupItemStats: deps.lookupItemStats,
            }),
        targetDistance: targetDistance,
      },
      planOptions,
    );
  const random = deps.random ?? Math.random;
  const targetOutcomes = [];
  let primaryHitAccuracy;
  let selectedBranchIndex = null;
  for (const targetNpc of attackTargets) {
    const isPrimaryTarget = targetNpc.id === target.id;
    const attackPlan = planTarget(
      targetNpc,
      impactDelayTicks,
      spellAreaConfig !== undefined
        ? {
            consumeGuaranteedMaximum: false,
            guaranteedMaximum: guaranteedMaximum,
          }
        : hallowfellCleave && !isPrimaryTarget
          ? {
              consumeGuaranteedMaximum: false,
              guaranteedMaximum: false,
              maximumHitScale: HALLOWFELL_CLEAVE_MAX_HIT_RATIO,
            }
        : undefined === chinchompaAreaConfig || isPrimaryTarget
          ? {}
          : {
              consumeGuaranteedMaximum: false,
              guaranteedMaximum: false,
            },
    );
    if ("unsupported" === attackPlan?.kind || (attackPlan === null && isSpecialAttack)) {
      if (isPrimaryTarget) {
        if (isSpecialAttackActive) {
          player.isSpecialAttackActive = false;
        }
        return;
      }
      continue;
    }
    const attackOutcome =
      attackPlan === null
        ? {
            hits: [
              {
                damage: 0,
                accurate: false,
                style: finalStyle,
                attackKind: attackKind,
                impactDelayTicks: impactDelayTicks,
              },
            ],
            maximumRolledDamages: [0],
            expectedHit: 0,
            selectedBranchIndex: null,
          }
        : rollAttackPlanOutcome(attackPlan, random, isPrimaryTarget ? undefined : primaryHitAccuracy);
    if (isPrimaryTarget) {
      selectedBranchIndex = attackOutcome.selectedBranchIndex;
      if (undefined !== chinchompaAreaConfig) {
        primaryHitAccuracy = summarizePrimaryHitAccuracy(attackPlan, attackOutcome);
      }
    }
    // Shield Bash hits the target twice only in multicombat, and every other target once (WIKI: Dinh's bulwark).
    const oneHitOnly = isSpecialAttack && specialAttackDef?.shieldBash === true && (!isPrimaryTarget || !shieldBashArea);
    targetOutcomes.push({
      target: targetNpc,
      hits: oneHitOnly ? attackOutcome.hits.slice(0, 1) : attackOutcome.hits,
      expectedHit: oneHitOnly ? attackOutcome.expectedHit / attackOutcome.hits.length : attackOutcome.expectedHit,
    });
  }
  const venatorRicochet =
    undefined === projectileFlightCycles ||
    "ranged" !== formulaStyle ||
    manualCastSpell ||
    isSpecialAttack ||
    false === deps.encounterRules?.multiCombat ||
    !isVenatorBow(player.equipment.weapon)
      ? undefined
      : buildVenatorRicochet(target, projectileFlightCycles, {
          candidates: deps.world
            .getNpcs()
            .filter(
              (npc) =>
                npc.formulaStats !== undefined &&
                isNpcAttackableAtTick(npc, deps.world.tick) &&
                deps.encounterRules?.validateAttack?.(attackKind, npc.id, encounterContext) !== false,
            ),
          primaryKilled: isPrimaryTargetKilledByHits(target, targetOutcomes[0], {
            outgoingDamageMultiplier: outgoingDamageMultiplier,
            specialAttackDamageMultiplier: specialAttackDamageMultiplier,
            forcedMiss:
              false === deps.encounterRules?.validateAttack?.(attackKind, target.id, encounterContext),
          }),
          random: random,
          planTarget: planTarget,
        });
  if (venatorRicochet) {
    for (const hop of venatorRicochet.hops) {
      const existingOutcome = targetOutcomes.find((targetOutcome) => targetOutcome.target.id === hop.target.id);
      if (existingOutcome) {
        targetOutcomes[targetOutcomes.indexOf(existingOutcome)] = {
          target: existingOutcome.target,
          hits: [...existingOutcome.hits, ...hop.hits],
          expectedHit: existingOutcome.expectedHit + hop.expectedHit,
        };
      } else {
        targetOutcomes.push(hop);
      }
    }
  }
  const [primaryOutcome, ...supplementalTargets] = targetOutcomes;
  if (!primaryOutcome) {
    return;
  }
  if (isSpecialAttackActive) {
    player.isSpecialAttackActive = false;
  }
  if (specialAttackAfterSpend !== null) {
    player.specialAttack = specialAttackAfterSpend;
  }
  if (!manualCastSpell && isSoulreaperAxe(player.equipment.weapon)) {
    player.soulreaper = getSoulreaperAfterAttack(player.soulreaper, deps.world.tick, isSpecialAttack);
  }
  // The Ascension crossbows fire from the left and the right in turn (CACHE: sequences
  // TFA_HUMAN_ASCENSION_CROSSBOW_FIRE_LEFT_PVN, 15114, and _RIGHT_PVN, 15116). OBS, sendtherapy's three Fractured
  // Archive raids on outside.wiki: 771 of 771 shots 5 ticks or less after the last took the other hand; the first
  // shot, and every shot 9 or more ticks after the last, took the right (42 of 42). After 6 to 8 ticks it was
  // mixed (9 of 11 took the other hand); here they take it too. The last shot is kept on the player while it can
  // still be followed (`ascensionCrossbowsLastShot`).
  const ascensionShotAnimationId =
    !manualCastSpell && getBaseItemId(player.equipment.weapon ?? -1) === ASCENSION_CROSSBOWS_ID
      ? (getAscensionCrossbowsHand(player.ascensionCrossbowsLastShot, deps.world.tick) === "right" ? 15116 : 15114)
      : undefined;
  if (ascensionShotAnimationId !== undefined) {
    player.ascensionCrossbowsLastShot = { tick: deps.world.tick, hand: ascensionShotAnimationId === 15116 ? "right" : "left" };
  }
  // A tome attack that Zorya's flow buffed lands with VFX_ZORYA_TOME_SPECIAL_FOLLOW_UP_IMPACT (CACHE: spot animation
  // 4431; that it is these attacks' is inferred from its name).
  const zoryasFlowHitGraphicId =
    zoryasFlowAttack && !isSpecialAttack && getZoryasFlowAttacks(player.zoryasFlow) > 0 ? 4431 : undefined;
  noteRondacheAttack(player, deps.world.tick, isSpecialAttack && getEquippedSpecialAttackItemId(player.equipment) === RONDACHE_ID);
  if (zoryasFlowAttack && (isSpecialAttack || player.zoryasFlow !== undefined)) {
    player.zoryasFlow = getZoryasFlowAfterAttack(player.zoryasFlow, {
      tick: deps.world.tick,
      isSpecialAttack,
      landed: primaryOutcome.hits[0]?.accurate === true,
    });
  }
  const onLaunchEffects = isSpecialAttack ? specialAttackDef?.onFireEffects : undefined;
  launchPlayerAttack({
    player: player,
    target: target,
    deps: deps,
    ...(ascensionShotAnimationId === undefined ? {} : { attackAnimationId: ascensionShotAnimationId }),
    ...(zoryasFlowHitGraphicId === undefined ? {} : { hitGraphicId: zoryasFlowHitGraphicId }),
    ...(attackOnCooldown ? { attackOnCooldown: attackOnCooldown } : {}),
    ...(keepsReady ? { keepsReady: true } : {}),
    hits: primaryOutcome.hits,
    expectedHit: primaryOutcome.expectedHit,
    supplementalTargets: supplementalTargets,
    formulaStyle: formulaStyle,
    styleIndex: selectedAttackStyleIndex,
    finalStyle: finalStyle,
    finalSpeed: finalSpeed,
    resources: resources,
    conflictionAttack: conflictionAttack,
    spellId: spellId,
    manualCast: Boolean(manualCastSpell),
    isSpecialAttack: isSpecialAttack,
    specialAttackDef: specialAttackDef,
    outgoingDamageMultiplier: outgoingDamageMultiplier,
    specialAttackDamageMultiplier: specialAttackDamageMultiplier,
    selectedBranchIndex: selectedBranchIndex,
    ...(onLaunchEffects === undefined
      ? {}
      : {
          onLaunchEffects: onLaunchEffects,
        }),
    ...(venatorRicochet === undefined || venatorRicochet.flights.length === 0
      ? {}
      : {
          ricochets: venatorRicochet.flights,
        }),
  });
}
function isPrimaryTargetKilledByHits(primaryTarget, targetHits, damageModifiers) {
  return (
    targetHits?.target.id === primaryTarget.id &&
    !damageModifiers.forcedMiss &&
    targetHits.hits.reduce((totalDamage, hit) => {
      if (!hit.accurate) {
        return totalDamage;
      }
      const scaledDamage = Math.floor(
        Math.max(1, Math.floor(hit.damage)) * damageModifiers.outgoingDamageMultiplier,
      );
      return (
        totalDamage + Math.max(0, Math.floor(scaledDamage * damageModifiers.specialAttackDamageMultiplier))
      );
    }, 0) >= primaryTarget.vitals.hp
  );
}
export {
  rollSpellSecondaryEffects,
  resolveValueOrCallback,
  canPlayerTargetActor,
  clearPlayerAttackTarget,
  setPlayerAttackTarget,
  clearInvalidPlayerAttackTarget,
  resolvePlayerCombatParams,
  performPlayerAutoAttack,
  getHallowfellCleaveTiles,
};
