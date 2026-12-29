import { getRangedDefenceType, getPoweredStaffBaseMaxHit, getSalamanderBlazeMaxHit } from "../weapons.js";
import { getBaseItemId } from "../../data/itemVariants.js";
import { isArrowOrBolt, variantArrowsByItemId, isAmmoCompatibleWithWeapon } from "../ammunition.js";
import { getPummelStrengthBonus } from "../bulwark.js";
import { combatSpells, getSpellDefinition } from "../../data/combatSpells.js";
import { getMonsterElementalWeakness } from "../monsterStats.js";
import { getRequiredMagicLevel } from "../spells.js";
import {
  getSteadyStateHitChance,
  getSingleRollHitChance,
  getPlayerAccuracyRolls,
  getPlayerStance,
  getFormulaMaxHit,
  getDoubleRollHitChance,
  getPrayerMultipliers,
} from "../combatFormulas.js";
import { applyGuaranteedHitOverrides } from "./roll.js";
import { getSalveMagicDamageBonus } from "./profiles.js";
function buildReadyAttackPlan(attackSetup, profile) {
  const weaknessPercent = attackSetup.elementalWeaknessPercent ?? 0;
  const formulaAccuracyRolls = applyElementalWeaknessToAccuracy(
    getPlayerAccuracyRolls(
      attackSetup.attacker,
      attackSetup.target,
      attackSetup.formulaStyle,
      attackSetup.equipmentStats,
      attackSetup.prayerMultipliers,
      attackSetup.defenceStyle,
      attackSetup.rangedDefenceType,
    ),
    weaknessPercent,
  );
  const accuracyRolls =
    attackSetup.brimstoneRing === true
      ? { ...formulaAccuracyRolls, brimstoneDefenceRoll: Math.floor((formulaAccuracyRolls.defenceRoll * 9) / 10) }
      : formulaAccuracyRolls;
  const baseMaxHit = getFormulaMaxHit(
    attackSetup.attacker,
    attackSetup.formulaStyle,
    attackSetup.equipmentStats,
    attackSetup.prayerMultipliers,
  );
  const attackContext = {
    formulaStyle: attackSetup.formulaStyle,
    delivery: attackSetup.delivery,
    // maxHitFlatBonus: damage added to the max hit, after its stages (profiles.js: the rat bone weapons against rats).
    maxHit:
      resolveProfileMaxHit(baseMaxHit, profile.maxHit) +
      Math.floor(((attackSetup.attacker.magicBaseMaxHit ?? 0) * weaknessPercent) / 100) +
      (profile.maxHitFlatBonus ?? 0),
    accuracyRolls: accuracyRolls,
    standardAccuracyMode: attackSetup.standardAccuracyMode ?? "single_roll",
  };
  return {
    kind: "ready",
    attackSpeedTicks: attackSetup.attackSpeedTicks,
    application: attackSetup.application,
    diagnostics: {
      baseAttackRoll: accuracyRolls.attackRoll,
      baseDefenceRoll: accuracyRolls.defenceRoll,
      baseMaxHit: baseMaxHit,
      profileMaxHit: attackContext.maxHit,
    },
    hits: buildPlannedHitsForProfile(profile, attackContext),
    ...(profile.kind === "accuracyBranchedSplit"
      ? {
          branchSelection: buildAccuracyBranchSelection(profile.branches, profile.allMiss, profile.accuracy, attackContext),
        }
      : {}),
  };
}
// Eight switches of this module end in a `default:` that returns what was
// switched on (a mode, a rounding) or the profile or spec whose `kind` was:
// a value without a case comes back as it went in. Three others throw in
// the same place: two with throwUnhandledAttackRuntimeValue, and
// getBranchSelectionHitChance with a TypeError of its own.
function buildAttackPlanFromProfile(attackSetup) {
  switch (attackSetup.profile.kind) {
    case "unsupported":
      return {
        kind: "unsupported",
        gaps: attackSetup.profile.gaps,
      };
    case "singleHit":
    case "independentMultiHit":
    case "secondHitIfFirstAccurate":
    case "priorDamageHits":
    case "accuracyBranchedSplit":
      return buildReadyAttackPlan(attackSetup, attackSetup.profile);
    default:
      return attackSetup.profile;
  }
}
// Elemental weakness (WIKI: Elemental weakness, Maximum magic hit). A spell of the standard spellbook whose
// element the monster is weak to, a Strike to a Surge (not Flames of Zamorak, Ice Rush or a powered staff's attack):
// - Damage: "Base Max x Elemental Weakness%", floored on its own, is added after the other magic damage sources
//   (the profile's stages, the Slayer helmet's and the salve's among them).
// - Accuracy: "1% magic accuracy" a point. inferred: the attack roll goes up by that share, floored, before the
//   profile's own stages.
// Each monster has one weakness ("we can only apply one weakness at a time"): the table's (monsterStats.js), or the
// NPC's own formulaStats.elementalWeakness where an encounter sets one. The table's is read by NPC type, so a boss of
// several versions (monsterStats.js) takes its default version's; they share one weakness so far. A target without
// formulaStats (null: the sandbox's obstacles) has the table's, if any.
function getElementalWeaknessPercent(resources, target) {
  const formulaStats = target?.formulaStats;
  const weakness =
    formulaStats != null && "elementalWeakness" in formulaStats
      ? formulaStats.elementalWeakness
      : getMonsterElementalWeakness(target?.npcTypeId);
  if (resources?.kind !== "spell" || !(weakness?.percent > 0)) {
    return 0;
  }
  const spell = combatSpells.find((candidate) => candidate.name === resources.spellId);
  return spell?.spellbook === "standard" && spell.element === weakness.element ? weakness.percent : 0;
}
function applyElementalWeaknessToAccuracy(accuracyRolls, weaknessPercent) {
  if (weaknessPercent === 0) {
    return accuracyRolls;
  }
  const attackRoll = accuracyRolls.attackRoll + Math.floor((accuracyRolls.attackRoll * weaknessPercent) / 100);
  return {
    attackRoll: attackRoll,
    defenceRoll: accuracyRolls.defenceRoll,
    chance: getSingleRollHitChance(attackRoll, accuracyRolls.defenceRoll),
  };
}
function getBranchSelectionHitChance(resolvedAccuracy) {
  switch (resolvedAccuracy.kind) {
    case "roll":
      return resolvedAccuracy.chance;
    case "guaranteed":
      return 1;
    default:
      throw new TypeError(
        "Accuracy " + resolvedAccuracy.kind + " cannot select a damage branch",
      );
  }
}
function buildAccuracyBranchSelection(branches, allMissOutcomes, accuracySpec, attackContext) {
  const hitChance = getBranchSelectionHitChance(resolveAccuracySpec(accuracySpec, attackContext.accuracyRolls, attackContext.standardAccuracyMode));
  const [firstBranch, ...otherBranches] = branches;
  if (firstBranch === undefined) {
    throw new RangeError("Expected at least one accuracy branch");
  }
  const buildAttempt = (branch) => ({
    chance: hitChance,
    total: {
      minimumInclusive: resolveMaxHitFractionBound(attackContext.maxHit, branch.totalMinimum),
      maximumInclusive: resolveMaxHitFractionBound(attackContext.maxHit, branch.totalMaximum),
    },
  });
  const [firstAllMissOutcome, ...otherAllMissOutcomes] = allMissOutcomes;
  return {
    attempts: [buildAttempt(firstBranch), ...otherBranches.map(buildAttempt)],
    allMissWeights: [firstAllMissOutcome.weight, ...otherAllMissOutcomes.map((allMissOutcome) => allMissOutcome.weight)],
  };
}
function buildPlannedHitsForProfile(profile, attackContext) {
  switch (profile.kind) {
    case "singleHit":
      return [
        buildPlannedHit(
          profile.hit,
          {
            kind: "always",
          },
          attackContext,
        ),
      ];
    case "independentMultiHit": {
      const [firstMaximumFraction, ...otherMaximumFractions] = profile.maximumFractions;
      // `hitAttackRollStages[i]`: stages applied to hit i's attack roll only
      // (the halberd's Sweep: the second hit at 25% less accuracy).
      const hitAccuracy = (index) => {
        const extraStages = profile.hitAttackRollStages?.[index];
        return extraStages === undefined || extraStages.length === 0 || profile.accuracy.kind === "guaranteed"
          ? profile.accuracy
          : { ...profile.accuracy, attackRollStages: [...(profile.accuracy.attackRollStages ?? []), ...extraStages] };
      };
      const floor = profile.minimumOnMiss === undefined ? undefined : { minimum: profile.minimumOnMiss, cap: profile.damageCap };
      return [
        buildMaxHitFractionHit(firstMaximumFraction, hitAccuracy(0), attackContext, floor),
        ...otherMaximumFractions.map((maximumFraction, index) => buildMaxHitFractionHit(maximumFraction, hitAccuracy(index + 1), attackContext, floor)),
      ];
    }
    case "secondHitIfFirstAccurate":
      return [
        buildPlannedHit(
          profile.first,
          {
            kind: "always",
          },
          attackContext,
        ),
        buildPlannedHit(
          profile.second,
          {
            kind: "ifPriorAccurate",
            priorHitIndex: 0,
          },
          attackContext,
        ),
      ];
    case "priorDamageHits": {
      const [firstFollowUp, ...otherFollowUps] = profile.followUps;
      return [
        buildPlannedHit(
          profile.first,
          {
            kind: "always",
          },
          attackContext,
        ),
        buildPriorDamageFollowUpHit(firstFollowUp, attackContext),
        ...otherFollowUps.map((followUp) => buildPriorDamageFollowUpHit(followUp, attackContext)),
      ];
    }
    case "accuracyBranchedSplit": {
      const [firstBranch, ...otherBranches] = profile.branches;
      const shareCount = firstBranch.shares.length;
      for (const branch of otherBranches) {
        if (branch.shares.length !== shareCount) {
          throw new RangeError(
            "Every accuracy branch must split the total across the same number of hitsplats",
          );
        }
      }
      if (profile.allMiss.some((allMissOutcome) => allMissOutcome.damages.length !== shareCount)) {
        throw new RangeError(
          "Every all-miss outcome must cover the same number of hitsplats as each accuracy branch",
        );
      }
      return [
        buildBranchedSplitHitsplat(profile, 0, attackContext),
        ...firstBranch.shares.slice(1).map((share, index) => buildBranchedSplitHitsplat(profile, index + 1, attackContext)),
      ];
    }
    default:
      return profile;
  }
}
function buildBranchedSplitHitsplat(profile, hitsplatIndex, attackContext) {
  const [firstBranch, ...otherBranches] = profile.branches;
  const getBranchShare = (branch) => {
    const share = branch.shares[hitsplatIndex];
    if (share === undefined) {
      throw new RangeError("Missing branch share for hitsplat " + hitsplatIndex);
    }
    return {
      fraction: share.fraction,
      offset: share.offset,
    };
  };
  const getAllMissDamage = (allMissOutcome) => {
    const damage = allMissOutcome.damages[hitsplatIndex];
    if (undefined === damage) {
      throw new RangeError("Missing all-miss damage for hitsplat " + hitsplatIndex);
    }
    return damage;
  };
  const [firstAllMissOutcome, ...otherAllMissOutcomes] = profile.allMiss;
  return {
    ...attackContext.delivery,
    gate: {
      kind: "always",
    },
    accuracy: {
      kind: "whenDamagePositive",
    },
    damage: {
      kind: "bySelectedBranch",
      branches: [getBranchShare(firstBranch), ...otherBranches.map(getBranchShare)],
      allMiss: [getAllMissDamage(firstAllMissOutcome), ...otherAllMissOutcomes.map(getAllMissDamage)],
    },
  };
}
function buildPlannedHit(hitSpec, gate, attackContext) {
  if (hitSpec.damage.kind === "bySuccessfulRolls") {
    return buildSuccessfulRollsHit(hitSpec, gate, attackContext);
  }
  return {
    ...addImpactDelayOffset(attackContext.delivery, hitSpec.impactDelayOffsetTicks),
    gate: gate,
    accuracy: resolveAccuracySpec(hitSpec.accuracy, attackContext.accuracyRolls, attackContext.standardAccuracyMode),
    damage: resolveDamageSpecForMaxHit(hitSpec.damage, attackContext),
    ...(hitSpec.proc === undefined
      ? {}
      : {
          proc: resolveBoltProcSpec(hitSpec.proc, attackContext.maxHit),
        }),
  };
}
// A hit that makes `rolls` accuracy rolls (the crimson kisten's Brutal Swing, profiles.js): it lands when one
// succeeds, and the number that succeed picks the damage band, bands[k - 1] for k successes, each a fraction of the
// max hit. A target the hit is sure against takes the last band, "as if all four rolls were successful" (WIKI:
// Crimson kisten). As one accuracy roll, the chance that any succeeds, and weighted damage, the bands weighted by
// the chance of exactly k of the rolls succeeding given that one does.
function buildSuccessfulRollsHit(hitSpec, gate, attackContext) {
  const perRoll = resolveAccuracySpec(hitSpec.accuracy, attackContext.accuracyRolls, attackContext.standardAccuracyMode);
  const { anyChance, outcomes } = getSuccessfulRollsOutcomes(perRoll.kind === "roll" ? perRoll.chance : 1, hitSpec.damage, attackContext.maxHit);
  return {
    ...addImpactDelayOffset(attackContext.delivery, hitSpec.impactDelayOffsetTicks),
    gate: gate,
    accuracy: anyChance >= 1 ? { kind: "guaranteed" } : { kind: "roll", chance: anyChance },
    damage: { kind: "weighted", outcomes },
  };
}
// The chance that any of the rolls succeeds, and the damage when one does, given each roll's chance.
function getSuccessfulRollsOutcomes(chance, { rolls, bands }, maxHit) {
  if (bands.length !== rolls) {
    throw new RangeError("A damage band is needed for each number of successful rolls");
  }
  const anyChance = chance >= 1 ? 1 : 1 - (1 - chance) ** rolls;
  const outcomes = [];
  for (let successes = 1; successes <= rolls; successes += 1) {
    const exactChance =
      chance >= 1 ? (successes === rolls ? 1 : 0) : binomial(rolls, successes) * chance ** successes * (1 - chance) ** (rolls - successes);
    if (exactChance <= 0) continue;
    const band = bands[successes - 1];
    const minimum = resolveMaxHitFractionBound(maxHit, band.minimum);
    const maximum = Math.max(minimum, resolveMaxHitFractionBound(maxHit, band.maximum));
    for (let damage = minimum; damage <= maximum; damage += 1) {
      outcomes.push({ damage, weight: exactChance / anyChance / (maximum - minimum + 1) });
    }
  }
  return { anyChance, outcomes };
}
function binomial(n, k) {
  let result = 1;
  for (let i = 1; i <= k; i += 1) result = (result * (n - k + i)) / i;
  return result;
}
// An enchanted bolt's effect (profiles.js getEnchantedBoltProc) as rolled:
// `ignoresAccuracy`, `guaranteed`, `spotAnimId` and `effects` (applied to the
// target or the shooter when the hit lands) carry over.
function resolveBoltProcSpec(procSpec, maxHit) {
  const boltFields = (spec) => ({
    chance: spec.chancePercent / 100,
    ignoresAccuracy: spec.ignoresAccuracy,
    ...(spec.guaranteed ? { guaranteed: true } : {}),
    spotAnimId: spec.spotAnimId,
    ...(spec.effects ? { effects: spec.effects } : {}),
  });
  switch (procSpec.kind) {
    case "rubyBolt":
      return {
        kind: "fixedDamage",
        ...boltFields(procSpec),
        damage: Math.min(procSpec.cap, Math.floor((procSpec.targetCurrentHp * procSpec.percent) / 100)),
        selfDamageRatio: {
          numerator: 1,
          denominator: 10,
        },
      };
    case "maxHitBolt":
      return {
        kind: "uniformDamage",
        ...boltFields(procSpec),
        minimumInclusive: 0,
        maximumInclusive: Math.floor((maxHit * procSpec.maxHitPercent) / 100),
      };
    // Verac's set (barrowsSets.js): a hit of its own in place of the accuracy roll, 1 over what it rolls.
    case "veracHit":
      return {
        kind: "uniformDamage",
        chance: procSpec.chancePercent / 100,
        ignoresAccuracy: true,
        minimumInclusive: procSpec.extraDamage,
        maximumInclusive: maxHit + procSpec.extraDamage,
      };
    case "bonusBolt":
      return {
        kind: "bonusDamage",
        ...boltFields(procSpec),
        bonus: procSpec.bonus,
      };
    default:
      return procSpec;
  }
}
function buildMaxHitFractionHit(maximumFraction, accuracySpec, attackContext, floor) {
  const accuracy = resolveAccuracySpec(accuracySpec, attackContext.accuracyRolls, attackContext.standardAccuracyMode);
  // WIKI: round up for Webweaver Swarm and the second hit of a twin weapon.
  const maximumInclusive =
    maximumFraction.rounding === "ceiling"
      ? Math.ceil((attackContext.maxHit * maximumFraction.numerator) / maximumFraction.denominator)
      : floorMultiplyByRatio(attackContext.maxHit, maximumFraction);
  if (floor !== undefined) {
    return {
      ...attackContext.delivery,
      gate: { kind: "always" },
      accuracy: { kind: "guaranteed" },
      damage: buildFloorOnMissDamage(accuracy, maximumInclusive, floor),
    };
  }
  return {
    ...attackContext.delivery,
    gate: {
      kind: "always",
    },
    accuracy: accuracy,
    damage: {
      kind: "uniform",
      minimumInclusive: 0,
      maximumInclusive: maximumInclusive,
    },
  };
}
// A hit that deals `floor.minimum` even when its accuracy roll fails, and on
// an accurate roll at least the minimum and at most `floor.cap` (the dark
// bow's special, WIKI: Dark bow). As weighted outcomes, so the hit is always
// "accurate" to the rest of the engine: the miss is folded into the damage.
function buildFloorOnMissDamage(accuracy, maximumInclusive, floor) {
  const chance = accuracy.kind === "roll" ? accuracy.chance : 1;
  const outcomes = [];
  if (chance < 1) outcomes.push({ damage: floor.minimum, weight: 1 - chance });
  for (let rolled = 0; rolled <= maximumInclusive; rolled += 1) {
    const damage = Math.min(floor.cap ?? Infinity, Math.max(floor.minimum, rolled));
    outcomes.push({ damage, weight: chance / (maximumInclusive + 1) });
  }
  return { kind: "weighted", outcomes };
}
function buildPriorDamageFollowUpHit(followUp, attackContext) {
  return {
    ...addImpactDelayOffset(attackContext.delivery, followUp.impactDelayOffsetTicks),
    gate: {
      kind: "ifPriorAccurate",
      priorHitIndex: followUp.referenceHitIndex,
      // A follow-up that comes only some of the time (Karil's set with the amulet of the damned): when it does
      // not come there is no hit at all, not a miss.
      ...(followUp.chancePercent === undefined ? {} : { chance: followUp.chancePercent / 100 }),
    },
    accuracy: {
      kind: "guaranteed",
    },
    damage: {
      kind: "floorFractionOfPriorHit",
      priorHitIndex: followUp.referenceHitIndex,
      numerator: followUp.fraction.numerator,
      denominator: followUp.fraction.denominator,
    },
  };
}
function addImpactDelayOffset(delivery, impactDelayOffsetTicks = 0) {
  if (!Number.isInteger(impactDelayOffsetTicks) || impactDelayOffsetTicks < 0) {
    throw new RangeError(
      "impactDelayOffsetTicks must be a non-negative integer",
    );
  }
  return {
    ...delivery,
    impactDelayTicks: delivery.impactDelayTicks + impactDelayOffsetTicks,
  };
}
function resolveAccuracySpec(accuracySpec, accuracyRolls, standardAccuracyMode) {
  switch (accuracySpec.kind) {
    case "standard":
      return {
        kind: "roll",
        chance: withBrimstoneRing(accuracyRolls, (defenceRoll) =>
          hitChanceForAccuracyMode(applyRatioStages(accuracyRolls.attackRoll, accuracySpec.attackRollStages ?? []), defenceRoll, standardAccuracyMode),
        ),
      };
    case "doubleRoll":
      return {
        kind: "roll",
        chance: withBrimstoneRing(accuracyRolls, (defenceRoll) =>
          getDoubleRollHitChance(applyRatioStages(accuracyRolls.attackRoll, accuracySpec.attackRollStages ?? []), defenceRoll),
        ),
      };
    case "guaranteed":
      return {
        kind: "guaranteed",
      };
    default:
      return accuracySpec;
  }
}
// The Brimstone ring (WIKI: Brimstone ring): "Each time the player attacks using a spell or magical attack (powered
// staves included), there is a 25% chance that the target's defensive roll will be reduced by 10% for that attack."
// The chance to hit is then three quarters of the chance against the whole roll and a quarter of the chance against
// nine tenths of it, rounded down (the wiki's DPS calculator's reading). Only the intended target benefits from the
// defence reduction when a spell hits several targets (WIKI: Brimstone ring).
var BRIMSTONE_RING_ID = 22975;
function withBrimstoneRing(accuracyRolls, chanceAgainst) {
  const chance = chanceAgainst(accuracyRolls.defenceRoll);
  return accuracyRolls.brimstoneDefenceRoll === undefined ? chance : 0.75 * chance + 0.25 * chanceAgainst(accuracyRolls.brimstoneDefenceRoll);
}
function hitChanceForAccuracyMode(attackRoll, defenceRoll, standardAccuracyMode) {
  const singleRollChance = getSingleRollHitChance(attackRoll, defenceRoll);
  switch (standardAccuracyMode) {
    case "single_roll":
      return singleRollChance;
    case "double_roll":
      return getDoubleRollHitChance(attackRoll, defenceRoll);
    case "steady_state":
      return getSteadyStateHitChance(singleRollChance, getDoubleRollHitChance(attackRoll, defenceRoll));
    default:
      return standardAccuracyMode;
  }
}
function resolveDamageSpecForMaxHit(damageSpec, attackContext) {
  switch (damageSpec.kind) {
    case "uniformToMaxHit": {
      const uniformDamage = {
        kind: "uniform",
        minimumInclusive: 0,
        maximumInclusive: attackContext.maxHit,
      };
      if ("magic" === attackContext.formulaStyle) {
        return {
          kind: "minimum",
          base: uniformDamage,
          minimumDamage: 1,
        };
      } else {
        return uniformDamage;
      }
    }
    // The highest of `rolls` uniform rolls from 0 to the max hit, as the weights of each damage: k is the highest
    // in (k + 1)^n - k^n of the (max + 1)^n ways the rolls can fall (the charged Obligator's Thrust, profiles.js).
    case "highestOfUniformToMaxHit":
      return {
        kind: "weighted",
        outcomes: Array.from({ length: attackContext.maxHit + 1 }, (_, damage) => ({
          damage,
          weight: (damage + 1) ** damageSpec.rolls - damage ** damageSpec.rolls,
        })),
      };
    case "uniformMaxHitFractionBounds":
      return {
        kind: "uniform",
        minimumInclusive: resolveMaxHitFractionBound(attackContext.maxHit, damageSpec.minimum),
        maximumInclusive: resolveMaxHitFractionBound(attackContext.maxHit, damageSpec.maximum),
      };
    case "uniformTrimmedMaxHit": {
      const trimAmount = floorMultiplyByRatio(attackContext.maxHit, damageSpec.trim);
      return {
        kind: "uniform",
        minimumInclusive: trimAmount,
        maximumInclusive: attackContext.maxHit - trimAmount,
      };
    }
    default:
      return damageSpec;
  }
}
function resolveProfileMaxHit(baseMaxHit, maxHitSpec) {
  switch (maxHitSpec.kind) {
    case "base":
      return baseMaxHit;
    case "staged":
      return applyRatioStages(baseMaxHit, maxHitSpec.stages);
    // A maximum of the profile's own, which the formula's has no part in (Seercull's Soulshot).
    case "fixed":
      return maxHitSpec.maxHit;
    default:
      return maxHitSpec;
  }
}
// A stage multiplies what the stages before it gave, rounded down. One marked `ofBase` adds its fraction of the base
// amount instead, rounded down (profiles.js: the obsidian set's 10% of the base roll and of the base max hit).
function applyRatioStages(baseAmount, ratioStages) {
  return ratioStages.reduce(
    (amount, ratio) => (ratio.ofBase === true ? amount + floorMultiplyByRatio(baseAmount, ratio) : floorMultiplyByRatio(amount, ratio)),
    baseAmount,
  );
}
function floorMultiplyByRatio(amount, ratio) {
  return Math.floor((amount * ratio.numerator) / ratio.denominator);
}
function roundMaxHitBound(unroundedBound, rounding) {
  switch (rounding) {
    case "floor":
      return Math.floor(unroundedBound);
    case "ceiling":
      return Math.ceil(unroundedBound);
    default:
      return rounding;
  }
}
function resolveMaxHitFractionBound(maxHit, fractionBound) {
  const scaledMaxHit = (maxHit * fractionBound.ratio.numerator) / fractionBound.ratio.denominator;
  return Math.max(
    0,
    roundMaxHitBound(scaledMaxHit, fractionBound.rounding) + (fractionBound.offset ?? 0),
  );
}
var voidTopIdSet = new Set([
  8839, 20465, 24177, 33476, 33478, 26463, 27000, 13072, 20467, 24178, 33480,
  33482, 26469, 27003,
]);
var eliteVoidTopIdSet = new Set([13072, 20467, 24178, 33480, 33482, 26469, 27003]);
var voidRobeIdSet = new Set([
  8840, 20469, 24179, 33484, 33486, 26465, 27001, 13073, 20471, 24180, 33488,
  33490, 26471, 27004,
]);
var eliteVoidRobeIdSet = new Set([13073, 20471, 24180, 33488, 33490, 26471, 27004]);
var voidGlovesIdSet = new Set([8842, 20475, 24182, 33492, 33494, 26467, 27002]);
var voidMageHelmIdSet = new Set([11663, 20477, 24183, 33468, 33470, 26473, 27005]);
var voidRangerHelmIdSet = new Set([11664, 20479, 24184, 33472, 33474, 26475, 27006]);
var voidMeleeHelmIdSet = new Set([11665, 20481, 24185, 33464, 33466, 26477, 27007]);
// Ranged weapons whose damage is from the Strength level and the melee strength bonus: the Eclipse atlatl, and the
// Hunter's spear ("the player's melee strength bonuses are used when determining the amount of ranged damage", WIKI:
// Hunter's spear; the Strength level as the atlatl's, which the wiki's DPS calculator gives both).
var strengthScaledRangedWeaponIdSet = new Set([29000, 29851, 29305]);
var dizanasQuiverIdSet = new Set([28951, 28953, 28955, 28957, 28902, 28906]);
function buildFormulaTarget(target) {
  const formulaStats = target.formulaStats;
  if (undefined === formulaStats) {
    return null;
  } else {
    return {
      kind: "npc",
      id: target.npcTypeId,
      toaRaidLevel: formulaStats.toaRaidLevel,
      levels: {
        ...formulaStats.levels,
        defence: Math.max(
          0,
          formulaStats.levels.defence - (target.debuffs?.defenceDrain ?? 0),
        ),
        magic: Math.max(
          0,
          formulaStats.levels.magic - (target.debuffs?.magicDrain ?? 0),
        ),
      },
      offensive: {
        ...formulaStats.offensive,
      },
      defensive: {
        ...formulaStats.defensive,
      },
      ...(undefined === formulaStats.maxHit
        ? {}
        : {
            maxHit: formulaStats.maxHit,
          }),
    };
  }
}
function addAmmoStats(wornEquipmentStats, addedAmmoStats) {
  return {
    attackStab: wornEquipmentStats.attackStab + addedAmmoStats.attackStab,
    attackSlash: wornEquipmentStats.attackSlash + addedAmmoStats.attackSlash,
    attackCrush: wornEquipmentStats.attackCrush + addedAmmoStats.attackCrush,
    attackMagic: wornEquipmentStats.attackMagic + addedAmmoStats.attackMagic,
    attackRanged: wornEquipmentStats.attackRanged + addedAmmoStats.attackRanged,
    defenceStab: wornEquipmentStats.defenceStab + addedAmmoStats.defenceStab,
    defenceSlash: wornEquipmentStats.defenceSlash + addedAmmoStats.defenceSlash,
    defenceCrush: wornEquipmentStats.defenceCrush + addedAmmoStats.defenceCrush,
    defenceMagic: wornEquipmentStats.defenceMagic + addedAmmoStats.defenceMagic,
    defenceRanged: wornEquipmentStats.defenceRanged + addedAmmoStats.defenceRanged,
    meleeStrength: wornEquipmentStats.meleeStrength + addedAmmoStats.meleeStrength,
    rangedStrength: wornEquipmentStats.rangedStrength + addedAmmoStats.rangedStrength,
    magicDamage: wornEquipmentStats.magicDamage + addedAmmoStats.magicDamage,
    prayer: wornEquipmentStats.prayer + addedAmmoStats.prayer,
    attackSpeed: wornEquipmentStats.attackSpeed,
    attackRange: wornEquipmentStats.attackRange,
  };
}
function getAttackEquipmentStats(planInput) {
  switch (planInput.resources.kind) {
    case "ammo": {
      const ammoStats = planInput.lookupItemStats?.(planInput.resources.ammoId) ?? null;
      if (ammoStats === null) {
        return null;
      } else {
        return adjustEquipmentStatsForAttack(planInput, addAmmoStats(planInput.player.equipmentStats, ammoStats));
      }
    }
    case "spell":
    case "none":
      return adjustEquipmentStatsForAttack(planInput, planInput.player.equipmentStats);
    case "unavailable":
      return null;
    default:
      return throwUnhandledAttackRuntimeValue(planInput.resources);
  }
}
// The elemental spells (WIKI: Wind Strike to Fire Surge): a spell's max hit is its tier's highest (combatSpells.js,
// Fire's) less a step for each element of the tier the player's Magic level has not reached yet: Wind Strike hits 2
// below level 5, 4 from 5, 6 from 9, 8 from 13; Wind Bolt 9 to 12 (at 23, 29, 35). The step is 2 for the strikes,
// 1 for the rest. inferred: the Magic level is the current one, boosted, as for Magic Dart. WIKI (Chaos gauntlets):
// worn, a bolt spell's max hit is 3 more.
var elementalTierSteps = { Strike: 2, Bolt: 1, Blast: 1, Wave: 1, Surge: 1 };
var elementOrder = ["Wind", "Water", "Earth", "Fire"];
var CHAOS_GAUNTLETS_ITEM_ID = 777;
function getStandardSpellMaxHit(spell, magicLevel, handsItemId) {
  const tier = spell.name.split(" ")[1];
  const step = elementalTierSteps[tier];
  if (spell.element === null || step === undefined) {
    return spell.maxHit;
  }
  const unreached = magicLevel === undefined ? 0 : elementOrder.filter((element) => (getRequiredMagicLevel(element + " " + tier) ?? 0) > magicLevel).length;
  const chaosGauntlets = tier === "Bolt" && handsItemId !== undefined && getBaseItemId(handsItemId) === CHAOS_GAUNTLETS_ITEM_ID ? 3 : 0;
  return spell.maxHit - step * unreached + chaosGauntlets;
}
function getMagicBaseMaxHit(planInput) {
  if ("magic" !== planInput.formulaStyle) {
    return;
  }
  switch (planInput.resources.kind) {
    case "spell": {
      const spellId = planInput.resources.spellId;
      const selectedSpell = combatSpells.find((spell) => spell.name === spellId);
      if (undefined === selectedSpell) {
        return null;
      } else if ("Magic Dart" === selectedSpell.name) {
        // WIKI (Magic Dart, Slayer's staff (e)): floor(Magic / 10) + 10, or floor(Magic / 6) + 13 from a
        // Slayer's staff (e) on the player's Slayer task. Here every target counts as one, as for the Slayer helmet.
        const magicLevel = planInput.player.stats.magic.current;
        return getBaseItemId(planInput.player.equipment.weapon) === 21255
          ? Math.floor(magicLevel / 6) + 13
          : Math.floor(magicLevel / 10) + 10;
      } else {
        return getStandardSpellMaxHit(selectedSpell, planInput.player.stats.magic.current, planInput.player.equipment.hands);
      }
    }
    case "none":
      return (
        getPoweredStaffBaseMaxHit(planInput.player.equipment.weapon, planInput.player.stats.magic.current) ??
        null
      );
    case "ammo":
      // A salamander's Blaze: a magic attack on its tar (attackResources.js).
      return getSalamanderBlazeMaxHit(planInput.player.equipment.weapon, planInput.player.stats.magic.current) ?? null;
    case "unavailable":
      return null;
    default:
      return throwUnhandledAttackRuntimeValue(planInput.resources);
  }
}
function buildPlayerAttackPlan(planInput) {
  if ("unsupported" === planInput.profile.kind) {
    return {
      kind: "unsupported",
      gaps: planInput.profile.gaps,
    };
  }
  const formulaTarget = buildFormulaTarget(planInput.target);
  if (formulaTarget === null) {
    return null;
  }
  const equipmentStats = getAttackEquipmentStats(planInput);
  if (equipmentStats === null) {
    return null;
  }
  const magicBaseMaxHit =
    planInput.magicBaseMaxHitOverride ??
    getMagicBaseMaxHit(planInput);
  if (magicBaseMaxHit === null) {
    return null;
  }
  const attackPlan = buildAttackPlanFromProfile({
    attacker: {
      kind: "player",
      levels: {
        attack: planInput.player.stats.attack.current,
        strength: planInput.player.stats.strength.current,
        defence: planInput.player.stats.defence.current,
        ranged: planInput.player.stats.ranged.current,
        magic: planInput.player.stats.magic.current,
      },
      stance: planInput.manualCast ? "Manual Cast" : getPlayerStance(planInput.player),
      voidSet: detectVoidSetKind(planInput.player.equipment),
      ...(planInput.formulaStyle === "magic"
        ? { salveMagicDamageBonus: getSalveMagicDamageBonus(planInput.player.equipment.amulet, planInput.target.formulaStats?.attributes) }
        : {}),
      ...(isStrengthScaledRangedWeapon(planInput.player.equipment.weapon)
        ? {
            rangedStrengthLevel: planInput.player.stats.strength.current,
          }
        : {}),
      ...(magicBaseMaxHit === undefined
        ? {}
        : {
            magicBaseMaxHit: magicBaseMaxHit,
          }),
      ...(planInput.meleeStrengthBonusPercent
        ? {
            meleeStrengthBonusPercent: planInput.meleeStrengthBonusPercent,
          }
        : {}),
    },
    target: formulaTarget,
    formulaStyle: planInput.formulaStyle,
    equipmentStats: equipmentStats,
    prayerMultipliers: getPrayerMultipliers(
      planInput.player.activePrayer,
      planInput.player.offensivePrayer,
      planInput.player.independentPrayers,
    ),
    attackSpeedTicks: planInput.attackSpeedTicks,
    delivery: planInput.delivery,
    application: planInput.application,
    profile: planInput.profile,
    ...(planInput.standardAccuracyMode === undefined
      ? {}
      : {
          standardAccuracyMode: planInput.standardAccuracyMode,
        }),
    ...(planInput.defenceStyle === undefined
      ? {}
      : {
          defenceStyle: planInput.defenceStyle,
        }),
    rangedDefenceType: getRangedDefenceType(planInput.player.equipment.weapon),
    ...(planInput.isPrimaryTarget !== false && planInput.formulaStyle === "magic" && planInput.player.equipment.ring === BRIMSTONE_RING_ID ? { brimstoneRing: true } : {}),
    elementalWeaknessPercent: getElementalWeaknessPercent(planInput.resources, planInput.target),
  });
  if (
    "ready" === attackPlan.kind &&
    "ranged" === planInput.formulaStyle &&
    "ammo" === planInput.resources.kind &&
    "blowpipe" !== planInput.resources.source &&
    variantArrowsByItemId[planInput.resources.ammoId] !== undefined &&
    planInput.player.equipment.weapon !== undefined &&
    isAmmoCompatibleWithWeapon(planInput.player.equipment.weapon, planInput.resources.ammoId)
  ) {
    return applyGuaranteedHitOverrides(attackPlan, {
      guaranteedAccuracy: false,
      guaranteedMaximum: false,
      minimumDamage: () => 3,
    });
  } else {
    return attackPlan;
  }
}
// Virtus robes (WIKI: Virtus robes): "When using combat spells from Ancient Magicks, an additional 3% magic damage is
// given per piece, taking the bonus to 5% per piece for a total of 15% for the full set." The 2% a piece is the
// item's own bonus; this is the 3% more, a piece at a time. CACHE (item ids): mask, robe top and bottom, and the
// second copies of the top and the bottom.
var virtusPieceIdsBySlot = { head: new Set([26241]), body: new Set([26243, 33196]), legs: new Set([26245, 33198]) };
var VIRTUS_ANCIENT_MAGIC_DAMAGE = 3;
function getVirtusAncientMagicDamage(planInput) {
  if (planInput.resources.kind !== "spell" || getSpellDefinition(planInput.resources.spellId)?.spellbook !== "ancient") {
    return 0;
  }
  const equipment = planInput.player.equipment;
  return VIRTUS_ANCIENT_MAGIC_DAMAGE * Object.entries(virtusPieceIdsBySlot).filter(([slot, ids]) => equipment[slot] !== undefined && ids.has(equipment[slot])).length;
}
function adjustEquipmentStatsForAttack(planInput, unadjustedStats) {
  const weapon = planInput.player.equipment.weapon;
  const virtusMagicDamage = getVirtusAncientMagicDamage(planInput);
  const virtusAdjustedStats = virtusMagicDamage === 0 ? unadjustedStats : { ...unadjustedStats, magicDamage: unadjustedStats.magicDamage + virtusMagicDamage };
  const crushAdjustedStats =
    planInput.addedAttackCrush === undefined ? virtusAdjustedStats : { ...virtusAdjustedStats, attackCrush: virtusAdjustedStats.attackCrush + planInput.addedAttackCrush };
  // Dinh's bulwark in Pummel: a strength bonus from the player's defences (bulwark.js).
  const pummelStrength = getPummelStrengthBonus(weapon, planInput.player.selectedAttackStyleIndex, crushAdjustedStats);
  const equipmentStats = pummelStrength === 0 ? crushAdjustedStats : { ...crushAdjustedStats, meleeStrength: crushAdjustedStats.meleeStrength + pummelStrength };
  const quiverAdjustedStats =
    "ammo" === planInput.resources.kind &&
    planInput.player.equipment.cape !== undefined &&
    dizanasQuiverIdSet.has(planInput.player.equipment.cape) &&
    isArrowOrBolt(planInput.resources.ammoId)
      ? {
          ...equipmentStats,
          attackRanged: equipmentStats.attackRanged + 10,
          rangedStrength: equipmentStats.rangedStrength + 1,
        }
      : equipmentStats;
  if (isStrengthScaledRangedWeapon(weapon)) {
    return {
      ...quiverAdjustedStats,
      rangedStrength: quiverAdjustedStats.meleeStrength,
    };
  } else if (weapon !== 27275 || planInput.resources.kind !== "none") { // Tumeken's shadow
    return quiverAdjustedStats;
  } else {
    const shadowMultiplier = planInput.isTombsOfAmascut ? 4 : 3;
    return {
      ...quiverAdjustedStats,
      attackMagic: quiverAdjustedStats.attackMagic * shadowMultiplier,
      magicDamage: Math.min(100, shadowMultiplier * quiverAdjustedStats.magicDamage),
    };
  }
}
function isStrengthScaledRangedWeapon(weaponId) {
  return weaponId !== undefined && strengthScaledRangedWeaponIdSet.has(weaponId);
}
function detectVoidSetKind(equipment) {
  const [headId, bodyId, legsId, handsId] = [equipment.head, equipment.body, equipment.legs, equipment.hands].map((itemId) =>
    itemId === undefined ? undefined : getBaseItemId(itemId),
  );
  if (
    bodyId === undefined ||
    undefined === legsId ||
    handsId === undefined ||
    !voidTopIdSet.has(bodyId) ||
    !voidRobeIdSet.has(legsId) ||
    !voidGlovesIdSet.has(handsId)
  ) {
    return "none";
  }
  const hasEliteVoid = eliteVoidTopIdSet.has(bodyId) && eliteVoidRobeIdSet.has(legsId);
  if (headId !== undefined && voidMageHelmIdSet.has(headId)) {
    if (hasEliteVoid) {
      return "elite_magic";
    } else {
      return "magic";
    }
  } else if (headId !== undefined && voidRangerHelmIdSet.has(headId)) {
    if (hasEliteVoid) {
      return "elite_ranged";
    } else {
      return "ranged";
    }
  } else if (headId !== undefined && voidMeleeHelmIdSet.has(headId)) {
    return "melee";
  } else {
    return "none";
  }
}
function throwUnhandledAttackRuntimeValue(runtimeValue) {
  throw new TypeError("Unhandled attack runtime value: " + JSON.stringify(runtimeValue));
}
export { buildPlayerAttackPlan, resolveBoltProcSpec, getSuccessfulRollsOutcomes, getElementalWeaknessPercent, getStandardSpellMaxHit };
