import { getCanonicalEquipmentId, getEquipmentDefinition } from "../../data/equipment.js";
import { getBaseItemId } from "../../data/itemVariants.js";
import { variantArrowsByItemId } from "../ammunition.js";
import {
  wearsVeracSet,
  VERAC_EFFECT_CHANCE_PERCENT,
  VERAC_EXTRA_DAMAGE,
  wearsDamnedKarilSet,
  wearsDamnedAhrimSet,
  DAMNED_EFFECT_CHANCE_PERCENT,
  KARIL_SECOND_HIT_FRACTION,
  AHRIM_DAMAGE_RATIO,
} from "../barrowsSets.js";
import { hasSpecialAttack, getSpecialAttackDefinition } from "../../data/specialAttackDefinitions.js";
import {
  ECLIPSE_SPECIAL_FORMULA_GAP,
  ANIMATION_ONLY_SPECIAL_GAP,
  getChinchompaAreaConfig,
  CHINCHOMPA_ACCURACY_PERCENT_BY_STYLE,
  crystalBowIdSet,
  percentToRatio,
  computeFormulaStages,
} from "./formula.js";
var scytheOfViturIdSet = new Set([22325, 22486, 25736, 25738, 25739, 25741, 28543, 28545]);
var dualMacuahuitlIdSet = new Set([28997, 29850]);
var dragonClawsIdSet = new Set([13652, 20784]);
var purgingStaffSpecialIdSet = new Set([29594]);
var scorchingBowIdSet = new Set([29591]);
var burningClawsIdSet = new Set([29577]);
var abyssalBludgeonIdSet = new Set([13263]);
var dragonHunterCrossbowIdSet = new Set([21012, 25916, 25918]); // Dragon hunter crossbow, (t), (b)
var eclipseAtlatlIdSet = new Set([29000, 29851]);
var zaryteCrossbowIdSet = new Set([26374, 27186]); // Zaryte crossbow, and its Last Man Standing copy
// Enchanted bolts against monsters (WIKI: Enchanted bolts, and each bolt's
// page; the Wiki DPS calculator, osrs-dps-calc src/lib/dists/bolts.ts).
// `chancePercent` is the PvM chance without the Hard Kandarin Diary.
// `ignoresAccuracy`: the effect is rolled on a miss too. `spotAnimId`: the
// graphic on the target (CACHE, as tsps server/plugins/combat/data/enchanted-bolts.json).
// Jade and topaz work on players only (WIKI), so they have no entry.
var ascensionCrossbowIdSet = new Set([34681]);
var enchantedBoltByGem = {
  opal: { chancePercent: 5, ignoresAccuracy: true, spotAnimId: 749 },
  pearl: { chancePercent: 6, ignoresAccuracy: true, spotAnimId: 750 },
  sapphire: { chancePercent: 25, ignoresAccuracy: false, spotAnimId: 751 },
  emerald: { chancePercent: 55, ignoresAccuracy: false, spotAnimId: 752 },
  ruby: { chancePercent: 6, ignoresAccuracy: true, spotAnimId: 754 },
  diamond: { chancePercent: 10, ignoresAccuracy: true, spotAnimId: 758 },
  dragonstone: { chancePercent: 6, ignoresAccuracy: false, spotAnimId: 756 },
  onyx: { chancePercent: 11, ignoresAccuracy: false, spotAnimId: 753 },
};
function getEnchantedBoltGem(ammoId) {
  const name = getEquipmentDefinition(ammoId)?.name ?? getEquipmentDefinition(getCanonicalEquipmentId(ammoId))?.name;
  return /^(\w+) (?:dragon |ascension )?bolts \(e\)$/i.exec(name ?? "")?.[1]?.toLowerCase();
}
var RATIO_ONE = {
  numerator: 1,
  denominator: 1,
};
var SLAYER_HELM_MELEE_RATIO = {
  numerator: 7,
  denominator: 6,
};
var SLAYER_HELM_IMBUED_RATIO = {
  numerator: 23,
  denominator: 20,
};
var RATIO_HALF = {
  numerator: 1,
  denominator: 2,
};
var RATIO_QUARTER = {
  numerator: 1,
  denominator: 4,
};
var RATIO_ZERO = {
  numerator: 0,
  denominator: 1,
};
var RATIO_23_OVER_20 = {
  numerator: 23,
  denominator: 20,
};
var RATIO_5_OVER_4 = {
  numerator: 5,
  denominator: 4,
};
var RATIO_3_OVER_2 = {
  numerator: 3,
  denominator: 2,
};
var RATIO_DOUBLE = {
  numerator: 2,
  denominator: 1,
};
var RATIO_6_OVER_5 = {
  numerator: 6,
  denominator: 5,
};
var slayerHelmetIdSet = new Set([
  11864, 19639, 19643, 19647, 21264, 21888, 23073, 24370, 25898, 25904, 25910,
  29816, 33066, 33338, 33340,
]);
var slayerHelmetImbuedIdSet = new Set([11865, 25177, 26674]);
var defaultSingleHitProfile = {
  kind: "singleHit",
  maxHit: {
    kind: "base",
  },
  hit: {
    accuracy: {
      kind: "standard",
    },
    damage: {
      kind: "uniformToMaxHit",
    },
  },
};
var dualMacuahuitlProfile = {
  kind: "secondHitIfFirstAccurate",
  maxHit: {
    kind: "base",
  },
  first: {
    accuracy: {
      kind: "standard",
    },
    damage: {
      kind: "uniformMaxHitFractionBounds",
      minimum: {
        ratio: {
          numerator: 0,
          denominator: 1,
        },
        rounding: "floor",
      },
      maximum: {
        ratio: RATIO_HALF,
        rounding: "floor",
      },
    },
  },
  second: {
    impactDelayOffsetTicks: 1,
    accuracy: {
      kind: "standard",
    },
    damage: {
      kind: "uniformMaxHitFractionBounds",
      minimum: {
        ratio: {
          numerator: 0,
          denominator: 1,
        },
        rounding: "ceiling",
      },
      maximum: {
        ratio: RATIO_HALF,
        rounding: "ceiling",
      },
    },
  },
};
var dragonDaggerSpecialProfile = buildDoubleHitSpecialProfile(RATIO_23_OVER_20, RATIO_23_OVER_20);
var abyssalDaggerSpecialProfile = buildDoubleHitSpecialProfile(RATIO_5_OVER_4, {
  numerator: 17,
  denominator: 20,
});
var dragonWarhammerSpecialProfile = {
  kind: "singleHit",
  maxHit: {
    kind: "staged",
    stages: [RATIO_3_OVER_2],
  },
  hit: {
    accuracy: {
      kind: "standard",
    },
    damage: {
      kind: "uniformToMaxHit",
    },
  },
};
// The godswords (WIKI: Godsword): every one's special doubles the accuracy and raises the max hit by a tenth, rounded
// down. The Bandos godsword's Warstrike and the Armadyl godsword's The Judgement raise it again after that, by a tenth
// and by a quarter: "first by the hidden 1.1x multiplier every godsword special possesses (rounded down to an integer),
// then by a further" 1.1x or 1.25x (WIKI: Bandos godsword, Armadyl godsword). A max hit of 45 gives 53 and 61, where
// one multiplication by 1.21 or 1.375 gives 54 and 61, and one of 49 gives 58 and 66 against 59 and 67.
var GODSWORD_MAX_HIT_RATIO = {
  numerator: 11,
  denominator: 10,
};
function buildGodswordSpecialProfile(secondMaxHitRatio) {
  const profile = buildBoostedSingleHitProfile(RATIO_DOUBLE, GODSWORD_MAX_HIT_RATIO);
  return { ...profile, maxHit: { kind: "staged", stages: [GODSWORD_MAX_HIT_RATIO, secondMaxHitRatio] } };
}
var bandosGodswordSpecialProfile = buildGodswordSpecialProfile(GODSWORD_MAX_HIT_RATIO);
var armadylGodswordSpecialProfile = buildGodswordSpecialProfile(RATIO_5_OVER_4);
var toxicBlowpipeSpecialProfile = buildBoostedSingleHitProfile(RATIO_DOUBLE, RATIO_3_OVER_2);
var elderMaulSpecialProfile = buildBoostedSingleHitProfile(RATIO_5_OVER_4);
var weapon31113SpecialProfile = buildBoostedSingleHitProfile(RATIO_DOUBLE, {
  numerator: 13,
  denominator: 10,
});
var zamorakSaradominGodswordSpecialProfile = buildBoostedSingleHitProfile(RATIO_DOUBLE, GODSWORD_MAX_HIT_RATIO);
var OSMUMTENS_FANG_ID = 26219;
var FANG_DAMAGE_TRIM_RATIO = {
  numerator: 15,
  denominator: 100,
};
var osmumtensFangSpecialProfile = {
  kind: "singleHit",
  maxHit: {
    kind: "base",
  },
  hit: {
    accuracy: {
      kind: "doubleRoll",
      attackRollStages: [RATIO_3_OVER_2],
    },
    damage: {
      kind: "uniformMaxHitFractionBounds",
      minimum: {
        ratio: FANG_DAMAGE_TRIM_RATIO,
        rounding: "floor",
      },
      maximum: {
        ratio: RATIO_ONE,
        rounding: "floor",
      },
    },
  },
};
var accursedSceptreSpecialProfile = buildBoostedSingleHitProfile(RATIO_3_OVER_2, RATIO_3_OVER_2);
var accuracyBoostedSpecialProfile = buildBoostedSingleHitProfile(RATIO_5_OVER_4);
var arkanBladeSpecialProfile = buildBoostedSingleHitProfile(RATIO_3_OVER_2, RATIO_3_OVER_2);
var burningClawsSpecialBranches = [
  {
    totalMinimum: {
      ratio: {
        numerator: 3,
        denominator: 4,
      },
      rounding: "floor",
    },
    totalMaximum: {
      ratio: {
        numerator: 7,
        denominator: 4,
      },
      rounding: "floor",
    },
    shares: [
      {
        fraction: {
          numerator: 1,
          denominator: 4,
        },
        offset: 0,
      },
      {
        fraction: {
          numerator: 1,
          denominator: 4,
        },
        offset: 0,
      },
      {
        fraction: {
          numerator: 1,
          denominator: 2,
        },
        offset: 0,
      },
    ],
  },
  {
    totalMinimum: {
      ratio: {
        numerator: 1,
        denominator: 2,
      },
      rounding: "floor",
    },
    totalMaximum: {
      ratio: {
        numerator: 3,
        denominator: 2,
      },
      rounding: "floor",
    },
    shares: [
      {
        fraction: {
          numerator: 1,
          denominator: 2,
        },
        offset: -1,
      },
      {
        fraction: {
          numerator: 1,
          denominator: 2,
        },
        offset: -1,
      },
      {
        fraction: {
          numerator: 0,
          denominator: 1,
        },
        offset: 2,
      },
    ],
  },
  {
    totalMinimum: {
      ratio: {
        numerator: 1,
        denominator: 4,
      },
      rounding: "floor",
    },
    totalMaximum: {
      ratio: {
        numerator: 5,
        denominator: 4,
      },
      rounding: "floor",
    },
    shares: [
      {
        fraction: {
          numerator: 0,
          denominator: 1,
        },
        offset: 1,
      },
      {
        fraction: {
          numerator: 0,
          denominator: 1,
        },
        offset: 1,
      },
      {
        fraction: {
          numerator: 1,
          denominator: 1,
        },
        offset: -2,
      },
    ],
  },
];
var burningClawsAllMissOutcomes = [
  {
    weight: 20,
    damages: [0, 0, 0],
  },
  {
    weight: 40,
    damages: [0, 0, 1],
  },
  {
    weight: 40,
    damages: [0, 0, 2],
  },
];
var dragonClawsSpecialBranches = [
  {
    totalMinimum: {
      ratio: RATIO_HALF,
      rounding: "floor",
    },
    totalMaximum: {
      ratio: RATIO_ONE,
      rounding: "floor",
      offset: -1,
    },
    shares: [
      {
        fraction: RATIO_ONE,
        offset: 0,
      },
      {
        fraction: RATIO_HALF,
        offset: 0,
      },
      {
        fraction: RATIO_QUARTER,
        offset: 0,
      },
      {
        fraction: RATIO_QUARTER,
        offset: 1,
      },
    ],
  },
  {
    totalMinimum: {
      ratio: {
        numerator: 3,
        denominator: 8,
      },
      rounding: "floor",
    },
    totalMaximum: {
      ratio: {
        numerator: 7,
        denominator: 8,
      },
      rounding: "floor",
    },
    shares: [
      {
        fraction: RATIO_ZERO,
        offset: 0,
      },
      {
        fraction: RATIO_ONE,
        offset: 0,
      },
      {
        fraction: RATIO_HALF,
        offset: 0,
      },
      {
        fraction: RATIO_HALF,
        offset: 1,
      },
    ],
  },
  {
    totalMinimum: {
      ratio: RATIO_QUARTER,
      rounding: "floor",
    },
    totalMaximum: {
      ratio: {
        numerator: 3,
        denominator: 4,
      },
      rounding: "floor",
    },
    shares: [
      {
        fraction: RATIO_ZERO,
        offset: 0,
      },
      {
        fraction: RATIO_ZERO,
        offset: 0,
      },
      {
        fraction: RATIO_ONE,
        offset: 0,
      },
      {
        fraction: RATIO_ONE,
        offset: 1,
      },
    ],
  },
  {
    totalMinimum: {
      ratio: RATIO_QUARTER,
      rounding: "floor",
    },
    totalMaximum: {
      ratio: {
        numerator: 5,
        denominator: 4,
      },
      rounding: "floor",
    },
    shares: [
      {
        fraction: RATIO_ZERO,
        offset: 0,
      },
      {
        fraction: RATIO_ZERO,
        offset: 0,
      },
      {
        fraction: RATIO_ZERO,
        offset: 0,
      },
      {
        fraction: RATIO_ONE,
        offset: 0,
      },
    ],
  },
];
var dragonClawsAllMissOutcomes = [
  {
    weight: 2,
    damages: [0, 0, 0, 0],
  },
  {
    weight: 1,
    damages: [1, 1, 0, 0],
  },
  {
    weight: 1,
    damages: [0, 0, 1, 1],
  },
  {
    weight: 1,
    damages: [1, 0, 1, 0],
  },
  {
    weight: 1,
    damages: [0, 1, 0, 1],
  },
];
// Saradomin's Lightning, the Saradomin sword's special (WIKI: Saradomin sword):
// "10% more melee damage" and "1-16 extra Magic damage"; "If the melee attack
// misses, then the Magic attack will also fail." Rolled against slash
// (specialAttackDefinitions.js). The extra hit is not a magic attack to the
// engine here (protection prayers and magic immunities do not see it).
var saradominSwordSpecialProfile = {
  kind: "secondHitIfFirstAccurate",
  maxHit: { kind: "staged", stages: [{ numerator: 11, denominator: 10 }] },
  first: { accuracy: { kind: "standard" }, damage: { kind: "uniformToMaxHit" } },
  second: { accuracy: { kind: "guaranteed" }, damage: { kind: "uniform", minimumInclusive: 1, maximumInclusive: 16 } },
};
// Brutal Swing, the crimson kisten's special (WIKI: Crimson kisten): four accuracy rolls in one hit; with at least
// one success it deals 70-110% of the max hit, and each further success raises both bounds by 20%: 90-130%,
// 110-150%, 130-170%. Rounded down (inferred). Rolled against crush (specialAttackDefinitions.js) since the
// 8 July 2026 update.
var kistenBand = (minimumPercent) => ({
  minimum: { ratio: { numerator: minimumPercent, denominator: 100 }, rounding: "floor" },
  maximum: { ratio: { numerator: minimumPercent + 40, denominator: 100 }, rounding: "floor" },
});
var crimsonKistenSpecialProfile = {
  kind: "singleHit",
  maxHit: { kind: "base" },
  hit: {
    accuracy: { kind: "standard" },
    damage: { kind: "bySuccessfulRolls", rolls: 4, bands: [kistenBand(70), kistenBand(90), kistenBand(110), kistenBand(130)] },
  },
};
var specialAttackProfileByWeaponId = new Map([
  [33631, crimsonKistenSpecialProfile], // Crimson kisten
  [1434, buildBoostedSingleHitProfile(RATIO_5_OVER_4, RATIO_3_OVER_2)], // Dragon mace, Shatter: +25% accuracy, +50% damage (WIKI)
  [1305, buildBoostedSingleHitProfile(RATIO_ONE, RATIO_5_OVER_4)], // Dragon longsword, Cleave: "raises the player's maximum hit by 25% for one hit" (WIKI)
  [21009, buildBoostedSingleHitProfile(RATIO_5_OVER_4, RATIO_5_OVER_4)], // Dragon sword (the wiki's Dragon shortsword), Wild Stab: +25%, +25% (WIKI)
  [11838, saradominSwordSpecialProfile], // Saradomin sword
  [27665, accursedSceptreSpecialProfile], // Accursed sceptre
  [27679, accursedSceptreSpecialProfile], // Accursed sceptre (a)
  [27676, accursedSceptreSpecialProfile], // Accursed sceptre (au)
  [24425, defaultSingleHitProfile], // Eldritch nightmare staff: one magic hit, nothing raised
  [4153, defaultSingleHitProfile], // Granite maul, Quick Smash: "does not increase accuracy", nor damage (WIKI)
  [12848, defaultSingleHitProfile], // Granite maul (clamp)
  [24225, defaultSingleHitProfile], // Granite maul (ornate handle)
  [24424, buildBoostedSingleHitProfile(RATIO_3_OVER_2)], // Volatile nightmare staff, Immolate: "50% increased accuracy" (WIKI)
  [11061, defaultSingleHitProfile], // Ancient mace, Favour of the War God: an ordinary hit, its prayer after (WIKI)
  [12809, buildBoostedSingleHitProfile(RATIO_ONE, RATIO_5_OVER_4)], // Saradomin's blessed sword: "increases the player's max hit by 25%" (WIKI)
  [22516, defaultSingleHitProfile], // Dawnbringer: one magic hit, nothing raised
  [
    27690, // Voidwaker
    {
      kind: "singleHit",
      maxHit: {
        kind: "base",
      },
      hit: {
        accuracy: {
          kind: "guaranteed",
        },
        damage: {
          kind: "uniformMaxHitFractionBounds",
          minimum: {
            ratio: RATIO_HALF,
            rounding: "floor",
          },
          maximum: {
            ratio: RATIO_3_OVER_2,
            rounding: "floor",
          },
        },
      },
    },
  ],
  [11808, zamorakSaradominGodswordSpecialProfile], // Zamorak godsword
  [20374, zamorakSaradominGodswordSpecialProfile], // Zamorak godsword (or)
  [4151, accuracyBoostedSpecialProfile], // Abyssal whip
  [12773, accuracyBoostedSpecialProfile], // Volcanic abyssal whip
  [12774, accuracyBoostedSpecialProfile], // Frozen abyssal whip
  [26482, accuracyBoostedSpecialProfile], // Abyssal whip (or)
  [4587, accuracyBoostedSpecialProfile], // Dragon scimitar
  [30955, arkanBladeSpecialProfile], // Arkan blade
  // Abyssal tentacle, Binding Tentacle: the whip's 25% more accuracy (WIKI: Special attacks, "Attack roll modifier 25%").
  [12006, accuracyBoostedSpecialProfile],
  [26484, accuracyBoostedSpecialProfile], // Abyssal tentacle (or)
  [1215, dragonDaggerSpecialProfile], // Dragon dagger
  [1231, dragonDaggerSpecialProfile], // Dragon dagger(p)
  [5680, dragonDaggerSpecialProfile], // Dragon dagger(p+)
  [5698, dragonDaggerSpecialProfile], // Dragon dagger(p++)
  [13265, abyssalDaggerSpecialProfile], // Abyssal dagger
  [13267, abyssalDaggerSpecialProfile], // Abyssal dagger (p)
  [13269, abyssalDaggerSpecialProfile], // Abyssal dagger (p+)
  [13271, abyssalDaggerSpecialProfile], // Abyssal dagger (p++)
  [13576, dragonWarhammerSpecialProfile], // Dragon warhammer
  [11804, bandosGodswordSpecialProfile], // Bandos godsword
  [20370, bandosGodswordSpecialProfile], // Bandos godsword (or)
  [11802, armadylGodswordSpecialProfile], // Armadyl godsword
  [20368, armadylGodswordSpecialProfile], // Armadyl godsword (or)
  [11806, zamorakSaradominGodswordSpecialProfile], // Saradomin godsword
  [20372, zamorakSaradominGodswordSpecialProfile], // Saradomin godsword (or)
  [12926, toxicBlowpipeSpecialProfile], // Toxic blowpipe
  [21003, elderMaulSpecialProfile], // Elder maul
  [27100, elderMaulSpecialProfile], // Elder maul (or)
  [31113, weapon31113SpecialProfile], // Eye of Ayak
  [26219, osmumtensFangSpecialProfile], // Osmumten's fang
  // Dinh's bulwark, Shield Bash: +20% accuracy, no damage modifier, two hits (WIKI). launch.js keeps one hit on the
  // other targets, and on the target outside multicombat.
  [21015, buildDoubleHitSpecialProfile(RATIO_6_OVER_5, RATIO_ONE)],
]);
function buildSoulreaperProfile(soulreaperStacks) {
  const cappedStacks = Math.min(5, Math.max(0, Math.floor(soulreaperStacks)));
  if (0 === cappedStacks) {
    return defaultSingleHitProfile;
  } else {
    return {
      kind: "singleHit",
      maxHit: {
        kind: "staged",
        stages: [
          {
            numerator: 100 + cappedStacks * 6,
            denominator: 100,
          },
        ],
      },
      hit: {
        accuracy: {
          kind: "standard",
          attackRollStages: [
            {
              numerator: 100 + cappedStacks * 12,
              denominator: 100,
            },
          ],
        },
        damage: {
          kind: "uniformMaxHitFractionBounds",
          minimum: {
            ratio: {
              numerator: cappedStacks * 6,
              denominator: 100,
            },
            rounding: "floor",
          },
          maximum: {
            ratio: RATIO_ONE,
            rounding: "floor",
          },
        },
      },
    };
  }
}
function buildOsmumtensFangProfile(canonicalInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(canonicalInput));
  const attackRollStages = formulaStages.attackRollStages;
  return {
    kind: "singleHit",
    maxHit: maxHitSpecFromStages(formulaStages.maxHitStages),
    hit: {
      accuracy:
        "melee_stab" === canonicalInput.formulaStyle
          ? 0 === attackRollStages.length
            ? {
                kind: "doubleRoll",
              }
            : {
                kind: "doubleRoll",
                attackRollStages: attackRollStages,
              }
          : standardAccuracyFromStages(attackRollStages),
      damage: {
        kind: "uniformTrimmedMaxHit",
        trim: FANG_DAMAGE_TRIM_RATIO,
      },
    },
  };
}
// Three specials that keep what the weapon has against its target (the formula's own stages) and add theirs.
// - Dragon knife, Duality (WIKI: Dragon knife): "two dragon knives at once, with each knife having its own accuracy
//   and damage rolls", "without an extra increase in accuracy and damage".
// - Granite hammer, Hammer Blow (WIKI: Granite hammer): "50% increased accuracy, while guaranteeing 5 additional
//   damage", and "even if the special attack misses, the target will still take a minimum of 5 damage" (its DPS
//   calculator adds the 5 to the hit and to the miss). As an effect that always comes and adds to the hit as rolled
//   (roll.js, `bonusDamage`), so the hit is never a miss.
// - Barrelchest anchor, Sunder (WIKI: Barrelchest anchor): "Anchor: 200% accuracy, 110% max hit."
var dragonKnifeIdSet = new Set([22804, 22806, 22808, 22810]); // unpoisoned, (p), (p+), (p++)
var GRANITE_HAMMER_ID = 21742;
var BARRELCHEST_ANCHOR_ID = 10887;
var HAMMER_BLOW_DAMAGE = 5;
function buildDualityProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  return {
    kind: "independentMultiHit",
    maxHit: maxHitSpecFromStages(formulaStages.maxHitStages),
    accuracy: standardAccuracyFromStages(formulaStages.attackRollStages),
    maximumFractions: [RATIO_ONE, RATIO_ONE],
  };
}
function buildHammerBlowProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  return {
    kind: "singleHit",
    maxHit: maxHitSpecFromStages(formulaStages.maxHitStages),
    hit: {
      accuracy: standardAccuracyFromStages([...formulaStages.attackRollStages, RATIO_3_OVER_2]),
      damage: { kind: "uniformToMaxHit" },
      proc: { kind: "bonusBolt", chancePercent: 100, bonus: HAMMER_BLOW_DAMAGE },
    },
  };
}
function buildSunderProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  return {
    kind: "singleHit",
    maxHit: maxHitSpecFromStages([...formulaStages.maxHitStages, { numerator: 11, denominator: 10 }]),
    hit: {
      accuracy: standardAccuracyFromStages([...formulaStages.attackRollStages, RATIO_DOUBLE]),
      damage: { kind: "uniformToMaxHit" },
    },
  };
}
function selectBaseProfile(canonicalInput) {
  if (canonicalInput.isSpecialAttack) {
    if (canonicalInput.shieldSlamCharges !== undefined) {
      return buildShieldSlamProfile(canonicalInput);
    }
    if (canonicalInput.weaponId === undefined) {
      return null;
    }
    if (getSpecialAttackDefinition(canonicalInput.weaponId)?.instantEffect !== undefined) {
      return null;
    }
    if (eclipseAtlatlIdSet.has(canonicalInput.weaponId)) {
      return {
        kind: "unsupported",
        gaps: [ECLIPSE_SPECIAL_FORMULA_GAP],
      };
    }
    if (canonicalInput.weaponId === ZORYAS_TOME_PROFILE_ID) {
      return buildZoryasFlowProfile(canonicalInput, true);
    }
    if (canonicalInput.weaponId === 29589 || canonicalInput.weaponId === 19675 || canonicalInput.weaponId === 6746) { // Emberlight, Arclight, Darklight
      return buildStandardSingleHitProfile(canonicalInput);
    }
    if (canonicalInput.weaponId === 859 || canonicalInput.weaponId === 10284) { // Magic longbow, Magic comp bow: Powershot
      return buildSeercullSoulshotProfile(canonicalInput);
    }
    if (dragonKnifeIdSet.has(canonicalInput.weaponId)) {
      return buildDualityProfile(canonicalInput);
    }
    if (canonicalInput.weaponId === GRANITE_HAMMER_ID) {
      return buildHammerBlowProfile(canonicalInput);
    }
    if (canonicalInput.weaponId === BARRELCHEST_ANCHOR_ID) {
      return buildSunderProfile(canonicalInput);
    }
    if (purgingStaffSpecialIdSet.has(canonicalInput.weaponId)) {
      return buildStandardSingleHitProfile(canonicalInput);
    }
    if (scorchingBowIdSet.has(canonicalInput.weaponId)) {
      return defaultSingleHitProfile;
    }
    if (burningClawsIdSet.has(canonicalInput.weaponId)) {
      return buildBranchedSplitProfile(canonicalInput, burningClawsSpecialBranches, burningClawsAllMissOutcomes);
    }
    if (dragonClawsIdSet.has(canonicalInput.weaponId)) {
      return buildBranchedSplitProfile(canonicalInput, dragonClawsSpecialBranches, dragonClawsAllMissOutcomes);
    }
    if (abyssalBludgeonIdSet.has(canonicalInput.weaponId)) {
      const missingPrayerPoints = canonicalInput.playerMissingPrayerPoints ?? 0;
      return {
        kind: "singleHit",
        maxHit: {
          kind: "staged",
          stages: [
            {
              numerator: 200 + Math.max(0, Math.floor(missingPrayerPoints)),
              denominator: 200,
            },
          ],
        },
        hit: {
          accuracy: {
            kind: "standard",
          },
          damage: {
            kind: "uniformToMaxHit",
          },
        },
      };
    }
    if (28338 === canonicalInput.weaponId) { // Soulreaper axe
      return buildSoulreaperProfile(canonicalInput.soulreaperStacks ?? 0);
    }
    if (zaryteCrossbowIdSet.has(canonicalInput.weaponId)) {
      return buildZaryteEvokeProfile(canonicalInput);
    }
    if (canonicalInput.weaponId === SEERCULL_ID) {
      return buildSeercullSoulshotProfile(canonicalInput);
    }
    if (darkBowIdSet.has(canonicalInput.weaponId)) {
      return buildDescentProfile(canonicalInput);
    }
    if (magicShortbowIdSet.has(canonicalInput.weaponId)) {
      return buildSnapshotProfile(canonicalInput);
    }
    if (webweaverBowIdSet.has(canonicalInput.weaponId)) {
      return buildSwarmProfile(canonicalInput);
    }
    if (halberdSweepIdSet.has(canonicalInput.weaponId)) {
      return buildHalberdSweepProfile(canonicalInput);
    }
    if (armadylCrossbowIdSet.has(canonicalInput.weaponId)) {
      return buildArmadylEyeProfile(canonicalInput);
    }
    if (dragonCrossbowIdSet.has(canonicalInput.weaponId)) {
      return buildAnnihilateProfile(canonicalInput);
    }
    if (ballistaIdSet.has(canonicalInput.weaponId)) {
      return buildConcentratedShotProfile(canonicalInput);
    }
    if (tonalzticsIdSet.has(canonicalInput.weaponId)) {
      return buildTonalzticsProfile(canonicalInput);
    }
    const specialAttackProfile = specialAttackProfileByWeaponId.get(canonicalInput.weaponId);
    if (undefined !== specialAttackProfile) {
      return specialAttackProfile;
    } else if (hasSpecialAttack(canonicalInput.weaponId)) {
      return {
        kind: "unsupported",
        gaps: [ANIMATION_ONLY_SPECIAL_GAP],
      };
    } else {
      return null;
    }
  }
  if ("spell" === canonicalInput.resources?.kind) {
    return buildStandardSingleHitProfile(canonicalInput);
  } else if (canonicalInput.weaponId === OSMUMTENS_FANG_ID) {
    return buildOsmumtensFangProfile(canonicalInput);
  } else if (canonicalInput.weaponId === undefined) {
    return defaultSingleHitProfile;
  } else if (scytheOfViturIdSet.has(canonicalInput.weaponId) || dualMacuahuitlIdSet.has(canonicalInput.weaponId)) {
    if (scytheOfViturIdSet.has(canonicalInput.weaponId)) {
      return {
        kind: "independentMultiHit",
        maxHit: {
          kind: "base",
        },
        accuracy: {
          kind: "standard",
        },
        maximumFractions: scytheHitFractionsForTargetSize(canonicalInput.targetSize),
      };
    } else if (dualMacuahuitlIdSet.has(canonicalInput.weaponId)) {
      return dualMacuahuitlProfile;
    } else {
      return defaultSingleHitProfile;
    }
  } else if (darkBowIdSet.has(canonicalInput.weaponId)) {
    return buildDarkBowProfile(canonicalInput);
  } else if (twinWeaponIdSet.has(canonicalInput.weaponId)) {
    return buildTwinWeaponProfile(canonicalInput);
  } else if (tonalzticsIdSet.has(canonicalInput.weaponId)) {
    return buildTonalzticsProfile(canonicalInput);
  } else if (canonicalInput.weaponId === ZORYAS_TOME_PROFILE_ID && (canonicalInput.zoryasFlowAttacks ?? 0) > 0) {
    return buildZoryasFlowProfile(canonicalInput, false);
  } else if (canonicalInput.weaponId === CHARGED_OBLIGATOR_ID && OBLIGATOR_THRUST_STYLE_INDICES.has(canonicalInput.attackStyleIndex ?? 0)) {
    return buildObligatorThrustProfile(canonicalInput);
  } else {
    return buildStandardSingleHitProfile(canonicalInput);
  }
}
function getSlayerHelmRatio(headId, formulaStyle, weaponId) {
  if (headId === undefined || undefined === formulaStyle) {
    return null;
  }
  const canonicalHeadId = getBaseItemId(headId);
  // The Hunter's spear (29305) as the atlatl: its damage is melee's, and so is its Slayer helmet (plan.js).
  if (formulaStyle.startsWith("melee_") || (undefined !== weaponId && (eclipseAtlatlIdSet.has(weaponId) || weaponId === 29305))) {
    if (slayerHelmetIdSet.has(canonicalHeadId) || slayerHelmetImbuedIdSet.has(canonicalHeadId)) {
      return SLAYER_HELM_MELEE_RATIO;
    } else {
      return null;
    }
  } else if (slayerHelmetImbuedIdSet.has(canonicalHeadId)) {
    return SLAYER_HELM_IMBUED_RATIO;
  } else {
    return null;
  }
}
function getGreatestCommonDivisor(numerator, denominator) {
  let divisor = Math.abs(numerator);
  let remainder = Math.abs(denominator);
  while (0 !== remainder) {
    [divisor, remainder] = [remainder, divisor % remainder];
  }
  return divisor;
}
function getAdditiveMaxHitRatio(existingRatio, addedRatio) {
  const commonDenominator = existingRatio.denominator * addedRatio.denominator;
  const combinedNumerator =
    existingRatio.numerator * addedRatio.denominator + addedRatio.numerator * existingRatio.denominator - commonDenominator;
  const greatestCommonDivisor = getGreatestCommonDivisor(combinedNumerator, commonDenominator);
  return {
    numerator: combinedNumerator / greatestCommonDivisor,
    denominator: commonDenominator / greatestCommonDivisor,
  };
}
function applyScorchingBowSlayerHelm(profile, slayerHelmRatio) {
  if (
    profile.kind !== "singleHit" ||
    "staged" !== profile.maxHit.kind ||
    profile.maxHit.stages.length !== 1 ||
    "standard" !== profile.hit.accuracy.kind ||
    1 !== profile.hit.accuracy.attackRollStages?.length
  ) {
    return prependProfileMultiplierStage(profile, slayerHelmRatio);
  }
  const additiveMaxHitRatio = getAdditiveMaxHitRatio(profile.maxHit.stages[0], slayerHelmRatio);
  return {
    ...profile,
    maxHit: {
      kind: "staged",
      stages: [additiveMaxHitRatio],
    },
    hit: {
      ...profile.hit,
      accuracy: prependAttackRollStage(profile.hit.accuracy, slayerHelmRatio),
    },
  };
}
// WIKI (Dragon hunter crossbow): against a dragon its bonus "stacks additively with the Slayer helm (i)", accuracy
// and damage both (Mod Ash there: "adding the percentages (e.g. 15 + 30) and multiplying up by the resulting
// percentage"): 45% and 40%, not 49.5% and 43.75%.
function applyDragonHunterCrossbowSlayerHelm(profile, slayerHelmRatio) {
  if (
    profile.kind !== "singleHit" ||
    "staged" !== profile.maxHit.kind ||
    profile.maxHit.stages.length !== 1 ||
    "standard" !== profile.hit.accuracy.kind ||
    1 !== profile.hit.accuracy.attackRollStages?.length
  ) {
    return prependProfileMultiplierStage(profile, slayerHelmRatio);
  }
  return {
    ...profile,
    maxHit: {
      kind: "staged",
      stages: [getAdditiveMaxHitRatio(profile.maxHit.stages[0], slayerHelmRatio)],
    },
    hit: {
      ...profile.hit,
      accuracy: {
        ...profile.hit.accuracy,
        attackRollStages: [getAdditiveMaxHitRatio(profile.hit.accuracy.attackRollStages[0], slayerHelmRatio)],
      },
    },
  };
}
// The salve amulets against the undead (WIKI: Salve amulet(ei), its comparison table): accuracy and damage up by
// 16.67% (7/6) for melee with the plain amulet, 20% with (e); 16.67% for melee and ranged and 15% for magic with (i);
// 20% for all three with (ei). They "do not stack with the black mask and slayer helmet's on-task bonuses": the
// amulet's apply instead. For magic only the accuracy is a stage here: the damage is added to the magic damage bonus
// (WIKI: Maximum magic hit, the salve's bonus in the sum with the equipment's and the void's; its DPS calculator the
// same), by getSalveMagicDamageBonus, which the plan passes to the formula (plan.js, combatFormulas.js).
var SALVE_RATIO_SIXTH = { numerator: 7, denominator: 6 };
var SALVE_RATIO_FIFTH = { numerator: 6, denominator: 5 };
var SALVE_RATIO_MAGIC_IMBUED = { numerator: 23, denominator: 20 };
var salveKindByAmuletId = new Map([
  [4081, "plain"], // Salve amulet
  [10588, "e"], // Salve amulet (e)
  [12017, "i"], [25250, "i"], [26763, "i"], // Salve amulet(i)
  [12018, "ei"], [25278, "ei"], [26782, "ei"], // Salve amulet(ei)
]);
function getSalveRatio(canonicalInput) {
  const kind = canonicalInput.amuletId === undefined ? undefined : salveKindByAmuletId.get(canonicalInput.amuletId);
  const style = canonicalInput.formulaStyle;
  if (kind === undefined || style === undefined || true !== canonicalInput.targetAttributes?.includes("undead")) return null;
  const melee = style.startsWith("melee_");
  if (kind === "plain") return melee ? SALVE_RATIO_SIXTH : null;
  if (kind === "e") return melee ? SALVE_RATIO_FIFTH : null;
  if (kind === "i") return melee || style === "ranged" ? SALVE_RATIO_SIXTH : style === "magic" ? SALVE_RATIO_MAGIC_IMBUED : null;
  return SALVE_RATIO_FIFTH; // (ei)
}
// The salve's magic damage against the undead, in tenths of a percent, for the formula's magic damage sum: 150 with
// (i), 200 with (ei) (WIKI: Salve amulet(ei), its comparison table), 0 otherwise.
function getSalveMagicDamageBonus(amuletId, targetAttributes) {
  const ratio = getSalveRatio({ amuletId, formulaStyle: "magic", targetAttributes });
  return ratio === null ? 0 : Math.round((ratio.numerator * 1000) / ratio.denominator) - 1000;
}
function adjustProfileForSlayerHelm(profile, canonicalInput) {
  const salveRatio = getSalveRatio(canonicalInput);
  if (salveRatio !== null) {
    const staged = prependProfileMultiplierStage(profile, salveRatio);
    // Magic: the accuracy stage only; the damage is in the formula's magic damage sum.
    return canonicalInput.formulaStyle === "magic" ? { ...staged, maxHit: profile.maxHit } : staged;
  }
  const slayerHelmRatio = getSlayerHelmRatio(canonicalInput.headId, canonicalInput.formulaStyle, canonicalInput.weaponId);
  if (slayerHelmRatio === null) {
    return profile;
  } else if (
    canonicalInput.weaponId !== undefined &&
    scorchingBowIdSet.has(canonicalInput.weaponId) &&
    true === canonicalInput.targetAttributes?.includes("demon")
  ) {
    return applyScorchingBowSlayerHelm(profile, slayerHelmRatio);
  } else if (
    canonicalInput.weaponId !== undefined &&
    dragonHunterCrossbowIdSet.has(canonicalInput.weaponId) &&
    "spell" !== canonicalInput.resources?.kind &&
    true === canonicalInput.targetAttributes?.includes("dragon")
  ) {
    return applyDragonHunterCrossbowSlayerHelm(profile, slayerHelmRatio);
  } else if (undefined !== canonicalInput.weaponId && crystalBowIdSet.has(getBaseItemId(canonicalInput.weaponId))) {
    return appendProfileMultiplierStage(profile, slayerHelmRatio);
  } else {
    return prependProfileMultiplierStage(profile, slayerHelmRatio);
  }
}
function getInquisitorCrushRatio(canonicalInput) {
  if ("melee_crush" !== canonicalInput.formulaStyle) {
    return null;
  }
  const inquisitorCrushBonus = [canonicalInput.headId, canonicalInput.bodyId, canonicalInput.legsId].reduce(
    (total, itemId) => total + (itemId === undefined ? 0 : (inquisitorCrushBonusByItemId.get(itemId) ?? 0)),
    0,
  );
  if (inquisitorCrushBonus === 0) {
    return null;
  } else {
    return {
      numerator: 1000 + inquisitorCrushBonus,
      denominator: 1000,
    };
  }
}
function getChinchompaAccuracyRatio(weaponId, combatStyle, targetDistance) {
  if (undefined === getChinchompaAreaConfig(weaponId) || combatStyle === undefined) {
    return null;
  }
  const accuracyPercentByDistance = CHINCHOMPA_ACCURACY_PERCENT_BY_STYLE[combatStyle];
  if (undefined === accuracyPercentByDistance) {
    return null;
  }
  const accuracyPercent = targetDistance <= 3 ? accuracyPercentByDistance[0] : targetDistance <= 6 ? accuracyPercentByDistance[1] : accuracyPercentByDistance[2];
  if (accuracyPercent === 100) {
    return null;
  } else {
    return {
      numerator: accuracyPercent,
      denominator: 100,
    };
  }
}
function applyChinchompaAccuracy(profile, canonicalInput) {
  if ("ranged" !== canonicalInput.formulaStyle || canonicalInput.targetDistance === undefined) {
    return profile;
  }
  const chinchompaAccuracyRatio = getChinchompaAccuracyRatio(canonicalInput.weaponId, canonicalInput.combatStyle, canonicalInput.targetDistance);
  if (chinchompaAccuracyRatio === null) {
    return profile;
  }
  if ("singleHit" !== profile.kind) {
    throw new TypeError("A chinchompa throw is a single hit, not " + profile.kind);
  }
  return {
    ...profile,
    hit: {
      ...profile.hit,
      accuracy: appendAttackRollStage(profile.hit.accuracy, chinchompaAccuracyRatio),
    },
  };
}
// The obsidian melee weapons' bonuses. WIKI (Obsidian armour): with the helmet, platebody and platelegs, "a 10% damage
// and accuracy bonus is applied to obsidian melee weapons" (Toktz-xil-ak, Toktz-xil-ek, Tzhaar-ket-em, Tzhaar-ket-om;
// inferred: the ornamented Tzhaar-ket-om (t) too). WIKI (Berserker necklace): it "increases the amount of damage the
// wearer does when wielding an obsidian melee weapon ... by 20%", and stacks with the set; its (or) is cosmetic.
// The set's 10% is of the base attack roll and of the base max hit, each rounded down and added after the salve or
// Slayer helmet stage (WIKI: its DPS calculator; the pages do not say): a base max hit of 45 with a Salve amulet (e)
// on an undead is floor(45 x 6/5) + floor(45 / 10) = 58, not floor(54 x 11/10) = 59. inferred: the necklace's 20%
// multiplies what that gives.
var obsidianMeleeWeaponIdSet = new Set([6523, 6525, 6527, 6528, 23235]);
var OBSIDIAN_HELMET_ID = 21298;
var OBSIDIAN_PLATEBODY_ID = 21301;
var OBSIDIAN_PLATELEGS_ID = 21304;
var berserkerNecklaceIdSet = new Set([11128, 23240]);
var OBSIDIAN_SET_RATIO = { numerator: 1, denominator: 10, ofBase: true }; // a tenth of the base, added (plan.js, applyRatioStages)
var BERSERKER_NECKLACE_RATIO = { numerator: 6, denominator: 5 };
function applyObsidianBonuses(profile, canonicalInput) {
  if (profile.kind === "unsupported" || !canonicalInput.formulaStyle?.startsWith("melee_") || !obsidianMeleeWeaponIdSet.has(canonicalInput.weaponId)) {
    return profile;
  }
  let adjusted = profile;
  if (
    canonicalInput.headId === OBSIDIAN_HELMET_ID &&
    canonicalInput.bodyId === OBSIDIAN_PLATEBODY_ID &&
    canonicalInput.legsId === OBSIDIAN_PLATELEGS_ID
  ) {
    adjusted = appendProfileMultiplierStage(adjusted, OBSIDIAN_SET_RATIO);
  }
  if (canonicalInput.amuletId !== undefined && berserkerNecklaceIdSet.has(canonicalInput.amuletId)) {
    adjusted = { ...adjusted, maxHit: appendMaxHitStage(adjusted.maxHit, BERSERKER_NECKLACE_RATIO) };
  }
  return adjusted;
}
function selectPlayerAttackProfile(profileInput) {
  const canonicalInput = {
    ...profileInput,
    weaponId: profileInput.weaponId === undefined ? undefined : getBaseItemId(profileInput.weaponId),
  };
  const baseProfile = selectBaseProfile(canonicalInput);
  if (baseProfile === null || "unsupported" === baseProfile.kind) {
    return baseProfile;
  }
  const slayerAdjustedProfile = adjustProfileForSlayerHelm(baseProfile, canonicalInput);
  const inquisitorCrushRatio = getInquisitorCrushRatio(canonicalInput);
  const inquisitorAdjustedProfile = inquisitorCrushRatio === null ? slayerAdjustedProfile : appendProfileMultiplierStage(slayerAdjustedProfile, inquisitorCrushRatio);
  const sizedProfile = applyColossalBladeBonus(
    applyRatBoneBonus(applyChinchompaAccuracy(applyObsidianBonuses(inquisitorAdjustedProfile, canonicalInput), canonicalInput), canonicalInput),
    canonicalInput,
  );
  return applyDamnedSets(applyVeracSet(sizedProfile, profileInput), profileInput);
}
// WIKI (Colossal blade): its passive effect "increases the wielder's maximum hit against larger enemies", by twice the
// monster's size, "at most by 10 (at a monster size of 5)"; it "does stack with the bonus granted by Black mask". A
// blow with the blade, not a spell cast with it in hand. inferred: added after the formula's stages, as the rat bone
// weapons' 10 is; the wiki's DPS calculator adds it before the Inquisitor's armour's share, at most a point apart.
var COLOSSAL_BLADE_ID = 27021;
function applyColossalBladeBonus(profile, canonicalInput) {
  if (canonicalInput.weaponId !== COLOSSAL_BLADE_ID || canonicalInput.formulaStyle?.startsWith("melee_") !== true) {
    return profile;
  }
  const sizeBonus = 2 * Math.min(Math.max(canonicalInput.targetSize ?? 1, 1), 5);
  return { ...profile, maxHitFlatBonus: (profile.maxHitFlatBonus ?? 0) + sizeBonus };
}
// Karil's and Ahrim's sets with the amulet of the damned (barrowsSets.js). `profileInput` as given: a degraded
// crossbow or staff is an item of its own.
function applyDamnedSets(profile, profileInput) {
  if (profile === null || profile.kind !== "singleHit" || profileInput.isSpecialAttack) {
    return profile;
  }
  const worn = {
    head: profileInput.headId,
    weapon: profileInput.weaponId,
    body: profileInput.bodyId,
    legs: profileInput.legsId,
    amulet: profileInput.amuletId,
  };
  if (profileInput.formulaStyle === "ranged" && wearsDamnedKarilSet(worn)) {
    const { hit, ...rest } = profile;
    return {
      ...rest,
      kind: "priorDamageHits",
      first: hit,
      followUps: [{ referenceHitIndex: 0, fraction: KARIL_SECOND_HIT_FRACTION, chancePercent: DAMNED_EFFECT_CHANCE_PERCENT }],
    };
  }
  if (profileInput.formulaStyle === "magic" && profile.hit.proc === undefined && wearsDamnedAhrimSet(worn)) {
    return { ...profile, hit: { ...profile.hit, proc: { kind: "damageRatio", chance: DAMNED_EFFECT_CHANCE_PERCENT / 100, ...AHRIM_DAMAGE_RATIO } } };
  }
  return profile;
}
// Verac's set (barrowsSets.js): a quarter of its melee attacks are a hit that makes no accuracy roll. `profileInput`
// as given: a degraded flail is an item of its own.
function applyVeracSet(profile, profileInput) {
  if (
    profile === null ||
    profile.kind !== "singleHit" ||
    profile.hit.proc !== undefined ||
    !profileInput.formulaStyle?.startsWith("melee_") ||
    !wearsVeracSet({ head: profileInput.headId, weapon: profileInput.weaponId, body: profileInput.bodyId, legs: profileInput.legsId })
  ) {
    return profile;
  }
  return { ...profile, hit: { ...profile.hit, proc: { kind: "veracHit", chancePercent: VERAC_EFFECT_CHANCE_PERCENT, extraDamage: VERAC_EXTRA_DAMAGE } } };
}
// WIKI: the rat bone weapons (Bone mace, Bone shortbow, Bone staff) are
// "effective against all types of rats by adding 10 damage to the player's
// maximum hit": added to the max hit the rest of the formula gives
// (plan.js, maxHitFlatBonus), against a target of the "rat" attribute.
var ratBoneWeaponIdSet = new Set([28792, 28794, 28796]);
var RAT_BONE_MAX_HIT_BONUS = 10;
function isRatBoneWeapon(weaponId) {
  return weaponId !== undefined && ratBoneWeaponIdSet.has(getBaseItemId(weaponId));
}
function applyRatBoneBonus(profile, canonicalInput) {
  if (!isRatBoneWeapon(canonicalInput.weaponId) || canonicalInput.targetAttributes?.includes("rat") !== true) {
    return profile;
  }
  return { ...profile, maxHitFlatBonus: RAT_BONE_MAX_HIT_BONUS };
}
var inquisitorCrushBonusByItemId = new Map([
  [24419, 5], // Inquisitor's great helm
  [24420, 10], // Inquisitor's hauberk
  [24421, 10], // Inquisitor's plateskirt
]);
function prependProfileMultiplierStage(profile, stageRatio) {
  switch (profile.kind) {
    case "singleHit":
      return {
        ...profile,
        maxHit: prependMaxHitStage(profile.maxHit, stageRatio),
        hit: {
          ...profile.hit,
          accuracy: prependAttackRollStage(profile.hit.accuracy, stageRatio),
        },
      };
    case "independentMultiHit":
    case "accuracyBranchedSplit":
      return {
        ...profile,
        maxHit: prependMaxHitStage(profile.maxHit, stageRatio),
        accuracy: prependAttackRollStage(profile.accuracy, stageRatio),
      };
    case "secondHitIfFirstAccurate":
      return {
        ...profile,
        maxHit: prependMaxHitStage(profile.maxHit, stageRatio),
        first: {
          ...profile.first,
          accuracy: prependAttackRollStage(profile.first.accuracy, stageRatio),
        },
        second: {
          ...profile.second,
          accuracy: prependAttackRollStage(profile.second.accuracy, stageRatio),
        },
      };
    case "priorDamageHits":
      return {
        ...profile,
        maxHit: prependMaxHitStage(profile.maxHit, stageRatio),
        first: {
          ...profile.first,
          accuracy: prependAttackRollStage(profile.first.accuracy, stageRatio),
        },
      };
    case "unsupported":
      return profile;
    default:
      return throwUnhandledAttackProfile(profile);
  }
}
function appendProfileMultiplierStage(profile, stageRatio) {
  switch (profile.kind) {
    case "singleHit":
      return {
        ...profile,
        maxHit: appendMaxHitStage(profile.maxHit, stageRatio),
        hit: {
          ...profile.hit,
          accuracy: appendAttackRollStage(profile.hit.accuracy, stageRatio),
        },
      };
    case "independentMultiHit":
    case "accuracyBranchedSplit":
      return {
        ...profile,
        maxHit: appendMaxHitStage(profile.maxHit, stageRatio),
        accuracy: appendAttackRollStage(profile.accuracy, stageRatio),
      };
    case "secondHitIfFirstAccurate":
      return {
        ...profile,
        maxHit: appendMaxHitStage(profile.maxHit, stageRatio),
        first: {
          ...profile.first,
          accuracy: appendAttackRollStage(profile.first.accuracy, stageRatio),
        },
        second: {
          ...profile.second,
          accuracy: appendAttackRollStage(profile.second.accuracy, stageRatio),
        },
      };
    case "priorDamageHits":
      return {
        ...profile,
        maxHit: appendMaxHitStage(profile.maxHit, stageRatio),
        first: {
          ...profile.first,
          accuracy: appendAttackRollStage(profile.first.accuracy, stageRatio),
        },
      };
    case "unsupported":
      return profile;
    default:
      return throwUnhandledAttackProfile(profile);
  }
}
function prependMaxHitStage(maxHitSpec, stageRatio) {
  if (maxHitSpec.kind === "fixed") {
    return maxHitSpec;
  }
  if (maxHitSpec.kind === "base") {
    return {
      kind: "staged",
      stages: [stageRatio],
    };
  } else {
    return {
      kind: "staged",
      stages: [stageRatio, ...maxHitSpec.stages],
    };
  }
}
function appendMaxHitStage(maxHitSpec, stageRatio) {
  if (maxHitSpec.kind === "fixed") {
    return maxHitSpec;
  }
  if ("base" === maxHitSpec.kind) {
    return {
      kind: "staged",
      stages: [stageRatio],
    };
  } else {
    return {
      kind: "staged",
      stages: [...maxHitSpec.stages, stageRatio],
    };
  }
}
function prependAttackRollStage(accuracySpec, stageRatio) {
  switch (accuracySpec.kind) {
    case "standard":
    case "doubleRoll":
      return {
        ...accuracySpec,
        attackRollStages: [stageRatio, ...(accuracySpec.attackRollStages ?? [])],
      };
    case "guaranteed":
      return accuracySpec;
    default:
      return throwUnhandledAttackProfile(accuracySpec);
  }
}
function appendAttackRollStage(accuracySpec, stageRatio) {
  switch (accuracySpec.kind) {
    case "standard":
    case "doubleRoll":
      return {
        ...accuracySpec,
        attackRollStages: [...(accuracySpec.attackRollStages ?? []), stageRatio],
      };
    case "guaranteed":
      return accuracySpec;
    default:
      return throwUnhandledAttackProfile(accuracySpec);
  }
}
function toFormulaStageInput(profileInput) {
  return {
    weaponId: profileInput.weaponId,
    headId: profileInput.headId,
    bodyId: profileInput.bodyId,
    legsId: profileInput.legsId,
    shieldId: profileInput.shieldId,
    resources: profileInput.resources,
    targetAttributes: profileInput.targetAttributes ?? [],
    targetMagicLevel: profileInput.targetMagicLevel ?? 0,
    targetMagicAttackBonus: profileInput.targetMagicAttackBonus ?? 0,
    markOfDarknessActive: profileInput.markOfDarknessActive ?? false,
    demonbaneVulnerability: profileInput.demonbaneVulnerability ?? 1,
  };
}
// The keris and the keris partisans against kalphites and scabarites.
// WIKI (Keris): "It deals 33% bonus damage against all kalphites and scabarites, and has a 1/51 chance of ...
// dealing triple damage". WIKI (Keris partisan): it "retains the effects of the keris"; the partisan of breaching
// has "an additional 33% accuracy against all Kalphites and Scabarites". WIKI (Keris partisan of amascut): "this
// variant has a damage bonus of 15%, down from the base weapon's 33%. It retains the 1/51 chance to deal triple
// damage". The partisan of the sun's accuracy inside the Tombs was here already. CACHE (item ids): the keris and
// its three poisoned versions, then the partisans (plain, breaching, corruption, the sun, amascut).
var kerisWeaponIdSet = new Set([10581, 10582, 10583, 10584, 25979, 25981, 27287, 27291, 30891]);
function isKerisWeapon(weaponId) {
  return weaponId !== undefined && kerisWeaponIdSet.has(weaponId);
}
var KERIS_PARTISAN_OF_BREACHING_ID = 25981;
var KERIS_PARTISAN_OF_THE_SUN_ID = 27291;
var KERIS_PARTISAN_OF_AMASCUT_ID = 30891;
function buildStandardSingleHitProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  if (kerisWeaponIdSet.has(profileInput.weaponId) && profileInput.formulaStyle?.startsWith("melee_")) {
    const chitin = profileInput.targetAttributes?.includes("kalphite") || profileInput.targetAttributes?.includes("scabarite");
    const lowHp =
      profileInput.weaponId === KERIS_PARTISAN_OF_THE_SUN_ID && profileInput.isTombsOfAmascut && profileInput.targetCurrentHp < Math.floor(profileInput.targetMaxHp / 4);
    const chitinDamage = percentToRatio(profileInput.weaponId === KERIS_PARTISAN_OF_AMASCUT_ID ? 115 : 133);
    const attackRollStages = [
      ...formulaStages.attackRollStages,
      ...(chitin && profileInput.weaponId === KERIS_PARTISAN_OF_BREACHING_ID ? [percentToRatio(133)] : []),
      ...(lowHp ? [percentToRatio(125)] : []),
    ];
    return {
      kind: "singleHit",
      maxHit: maxHitSpecFromStages(chitin ? [...formulaStages.maxHitStages, chitinDamage] : formulaStages.maxHitStages),
      hit: {
        accuracy: standardAccuracyFromStages(attackRollStages),
        damage: {kind: "uniformToMaxHit"},
        ...(chitin ? {proc: {kind: "kerisCritical", chance: 1 / 51}} : {}),
      },
    };
  }
  return {
    kind: "singleHit",
    maxHit: maxHitSpecFromStages(formulaStages.maxHitStages),
    hit: {
      accuracy: standardAccuracyFromStages(formulaStages.attackRollStages),
      damage: {
        kind: "uniformToMaxHit",
      },
      ...getEnchantedBoltProc(profileInput),
    },
  };
}
// The enchanted bolt effect a shot can carry. `guaranteed`: the Zaryte
// crossbow's Evoke, which makes the effect certain on an accurate hit (WIKI:
// Zaryte crossbow). The Zaryte crossbow also strengthens every effect by
// about 10% (WIKI), in the numbers below as zaryte ? x : y.
function getEnchantedBoltProc(profileInput, guaranteed = false) {
  const gem = "ammo" === profileInput.resources?.kind ? getEnchantedBoltGem(profileInput.resources.ammoId) : undefined;
  const bolt = gem === undefined ? undefined : enchantedBoltByGem[gem];
  if (bolt === undefined) {
    return {};
  }
  const zaryte = profileInput.weaponId !== undefined && zaryteCrossbowIdSet.has(profileInput.weaponId);
  // The Ascension crossbows: "enchanted bolt effect trigger chance is reduced by 50%" (WIKI: Ascension crossbows);
  // the bolts' own pages give the result, 5% for Armour Piercing and 5.5% for Life Leech (WIKI: Diamond ascension
  // bolts (e), Onyx ascension bolts (e)). Their effects are those of the diamond and onyx bolts (e).
  const ascension = profileInput.weaponId !== undefined && ascensionCrossbowIdSet.has(getBaseItemId(profileInput.weaponId));
  const attributes = profileInput.targetAttributes ?? [];
  const rangedLevel = profileInput.playerRangedLevel ?? 0;
  const common = {
    chancePercent: ascension ? bolt.chancePercent / 2 : bolt.chancePercent,
    ignoresAccuracy: bolt.ignoresAccuracy,
    guaranteed: guaranteed,
    spotAnimId: bolt.spotAnimId,
  };
  const bonus = (extraDamage, effects) => ({
    proc: { kind: "bonusBolt", ...common, bonus: extraDamage, ...(effects ? { effects } : {}) },
  });
  switch (gem) {
    case "opal": // Lucky Lightning: + visible Ranged / 10 (/ 9 Zaryte)
      return bonus(Math.trunc(rangedLevel / (zaryte ? 9 : 10)));
    case "pearl": { // Sea Curse: + Ranged / 20, / 15 on fiery targets (2 less Zaryte)
      const divisor = attributes.includes("fiery") ? 15 : 20;
      return bonus(Math.trunc(rangedLevel / (zaryte ? divisor - 2 : divisor)));
    }
    // Clear Mind: drains a tenth of the target's Ranged level from its prayer; the shooter gets an eighth of that.
    // The Zaryte page both lists a sapphire bonus and says rounding cancels it; left without one.
    case "sapphire": {
      const restored = Math.floor(Math.floor((profileInput.targetRangedLevel ?? 0) / 10) / 8);
      return restored > 0 ? bonus(0, [{ effect: "restore_prayer", points: restored }]) : {};
    }
    case "emerald": // Magical Poison: poison of 5 (6 Zaryte); severity 25 and 27 (getPoisonDamage)
      return bonus(0, [{ effect: "poison", severity: zaryte ? 27 : 25 }]);
    case "dragonstone": // Dragon's Breath: + 20% of visible Ranged (22% Zaryte); fiery and dragon monsters are immune
      return attributes.includes("fiery") || attributes.includes("dragon")
        ? {}
        : bonus(Math.trunc((rangedLevel * (zaryte ? 22 : 20)) / 100));
    case "ruby": // Blood Forfeit: 20% of the target's hitpoints, at most 100 (22% and 110 Zaryte); costs 10% of the shooter's
      if (undefined === profileInput.targetCurrentHp || profileInput.playerCurrentHp === undefined || profileInput.playerCurrentHp < 10) {
        return {};
      }
      return {
        proc: {
          kind: "rubyBolt",
          ...common,
          targetCurrentHp: profileInput.targetCurrentHp,
          percent: zaryte ? 22 : 20,
          cap: zaryte ? 110 : 100,
        },
      };
    case "diamond": // Armour Piercing: 0 to 115% of the max hit (126% Zaryte)
      return { proc: { kind: "maxHitBolt", ...common, maxHitPercent: zaryte ? 126 : 115 } };
    case "onyx": // Life Leech: 0 to 120% of the max hit (132% Zaryte), heals a quarter of the damage; not on the undead
      return attributes.includes("undead")
        ? {}
        : {
            proc: {
              kind: "maxHitBolt",
              ...common,
              maxHitPercent: zaryte ? 132 : 120,
              effects: [{ effect: "heal_hp", percentOfDamage: 25, minimumHeal: 0 }],
            },
          };
    default:
      return {};
  }
}
// Zaryte crossbow's Evoke: doubled accuracy, and the bolt's effect certain on
// an accurate hit (WIKI: Zaryte crossbow, Special attacks).
// Seercull's Soulshot. WIKI: "guaranteed to hit", and its damage "only
// boosted strictly through ammunition and visible range level": Maximum Hit =
// floor(0.5 + (Visible Ranged Level + 10) * (Ammo Ranged Strength + 64) / 640),
// "a stance bonus of 10 ... regardless of attack style used". Prayers, Void,
// the Slayer helmet and every other Ranged strength have no part in it, so
// the maximum is the profile's own and no stage is put on it.
var SEERCULL_ID = 6724;
function getSeercullSoulshotMaxHit(visibleRangedLevel, ammoRangedStrength) {
  return Math.floor((320 + (visibleRangedLevel + 10) * (ammoRangedStrength + 64)) / 640);
}
function buildSeercullSoulshotProfile(profileInput) {
  return {
    kind: "singleHit",
    maxHit: {
      kind: "fixed",
      maxHit: getSeercullSoulshotMaxHit(profileInput.playerRangedLevel ?? 1, profileInput.ammoRangedStrength ?? 0),
    },
    hit: {
      accuracy: {
        kind: "guaranteed",
      },
      damage: {
        kind: "uniformToMaxHit",
      },
    },
  };
}
function buildZaryteEvokeProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  return {
    kind: "singleHit",
    maxHit: maxHitSpecFromStages(formulaStages.maxHitStages),
    hit: {
      accuracy: standardAccuracyFromStages([...formulaStages.attackRollStages, RATIO_DOUBLE]),
      damage: {
        kind: "uniformToMaxHit",
      },
      ...getEnchantedBoltProc(profileInput, true),
    },
  };
}
// The charged Obligator's Thrust (WIKI: Obligator): "multiple damage rolls per hitsplat, and the highest roll is
// used", at least 2, and one more for each of the target's stab and slash defence that is higher than its crush
// defence. On a target that fills 2 tiles of the 3x1 line the Thrust strikes it does 20% more damage, 3 tiles 40%:
// a target in front of the player fills as many of those tiles as its size, up to 3 (inferred; a diagonal approach
// is not told apart). The extra targets behind the first that the Thrust also hits are not modelled, nor its charges
// (one an attack), as no weapon's are. The Smash (the third style) and the uncharged Obligator attack as usual.
var CHARGED_OBLIGATOR_ID = 34715;
var OBLIGATOR_THRUST_STYLE_INDICES = new Set([0, 1]);
var OBLIGATOR_LARGE_TARGET_RATIOS = [RATIO_ONE, RATIO_ONE, { numerator: 6, denominator: 5 }, { numerator: 7, denominator: 5 }];
function getObligatorDamageRolls(targetDefensive) {
  if (targetDefensive === undefined) {
    return 2;
  }
  return 2 + (targetDefensive.stab > targetDefensive.crush ? 1 : 0) + (targetDefensive.slash > targetDefensive.crush ? 1 : 0);
}
function buildObligatorThrustProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  const largeTargetRatio = OBLIGATOR_LARGE_TARGET_RATIOS[Math.min(3, Math.max(1, profileInput.targetSize ?? 1))];
  return {
    kind: "singleHit",
    maxHit: maxHitSpecFromStages(largeTargetRatio === RATIO_ONE ? formulaStages.maxHitStages : [...formulaStages.maxHitStages, largeTargetRatio]),
    hit: {
      accuracy: standardAccuracyFromStages(formulaStages.attackRollStages),
      damage: { kind: "highestOfUniformToMaxHit", rolls: getObligatorDamageRolls(profileInput.targetDefensive) },
    },
  };
}
// Shield Slam, the Rondache's special (WIKI: Rondache): "x + x%" damage, x the charges it uses (20 give 24), and
// no roll of the damage ("Damage is flat"). It "scales with damage modifiers" (the hallowed flail's 24 against
// Venators is 30): a Slayer helmet's first, as on any melee hit, then the formula's own stages (salve amulet,
// demonbane, ...). The helmet's accuracy is put on after, as on every profile. Its accuracy, a roll against crush
// with 6 more crush bonus a charge, is the plan's (planPlayerAttack.js).
function buildShieldSlamProfile(profileInput) {
  const charges = profileInput.shieldSlamCharges;
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  const slayerHelmRatio = getSlayerHelmRatio(profileInput.headId, "melee_crush", profileInput.weaponId);
  const damage = [...(slayerHelmRatio === null ? [] : [slayerHelmRatio]), ...formulaStages.maxHitStages].reduce(
    (amount, ratio) => Math.floor((amount * ratio.numerator) / ratio.denominator),
    charges + Math.floor((charges * charges) / 100),
  );
  return {
    kind: "singleHit",
    maxHit: { kind: "fixed", maxHit: damage },
    hit: {
      accuracy: standardAccuracyFromStages(formulaStages.attackRollStages),
      damage: { kind: "fixed", damage },
    },
  };
}
// Zorya's tome (WIKI: Zorya's tome, zoryasFlow.js): Zorya's flow, and each attack it buffs, has "150% increased
// accuracy and 60% increased damage", on top of the tome's own spell. A Flow while buffs remain "stacks with Zorya's
// flow first hit, resulting in a total 300% increased accuracy, and 120% increased damage": four times the accuracy
// and 2.2 times the damage.
var ZORYAS_TOME_PROFILE_ID = 34725;
var ZORYAS_FLOW_ACCURACY_RATIO = { numerator: 5, denominator: 2 };
var ZORYAS_FLOW_DAMAGE_RATIO = { numerator: 8, denominator: 5 };
var ZORYAS_FLOW_STACKED_ACCURACY_RATIO = { numerator: 4, denominator: 1 };
var ZORYAS_FLOW_STACKED_DAMAGE_RATIO = { numerator: 11, denominator: 5 };
function buildZoryasFlowProfile(profileInput, isFlow) {
  const stacked = isFlow && (profileInput.zoryasFlowAttacks ?? 0) > 0;
  const profile = buildStandardSingleHitProfile(profileInput);
  return {
    ...profile,
    maxHit: appendMaxHitStage(profile.maxHit, stacked ? ZORYAS_FLOW_STACKED_DAMAGE_RATIO : ZORYAS_FLOW_DAMAGE_RATIO),
    hit: {
      ...profile.hit,
      accuracy: appendAttackRollStage(profile.hit.accuracy, stacked ? ZORYAS_FLOW_STACKED_ACCURACY_RATIO : ZORYAS_FLOW_ACCURACY_RATIO),
    },
  };
}
// Sweep, the dragon and crystal halberds' special (WIKI: Dragon halberd,
// Crystal halberd, Special attacks): "Damage in all cases is increased by 10%
// of your max hit"; against a target larger than 1x1 it hits twice, each hit
// rolled separately, "the second hit has -25% accuracy". Against a 1x1 target
// it is one hit; the multi-combat sweep onto up to 10 nearby NPCs (a 3x1 line
// on the target) is not modelled. Rolls against slash (specialAttackDefinitions.js).
var halberdSweepIdSet = new Set([3204, 23987]); // Dragon halberd, Crystal halberd (24125 is a variant of 23987)
var SWEEP_MAX_HIT_RATIO = { numerator: 11, denominator: 10 };
var SWEEP_SECOND_HIT_ACCURACY_RATIO = { numerator: 3, denominator: 4 };
function buildHalberdSweepProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  const maxHit = { kind: "staged", stages: [...formulaStages.maxHitStages, SWEEP_MAX_HIT_RATIO] };
  const accuracy = standardAccuracyFromStages(formulaStages.attackRollStages);
  if ((profileInput.targetSize ?? 1) <= 1) {
    return { kind: "singleHit", maxHit, hit: { accuracy, damage: { kind: "uniformToMaxHit" } } };
  }
  return {
    kind: "independentMultiHit",
    maxHit,
    accuracy,
    maximumFractions: [RATIO_ONE, RATIO_ONE],
    hitAttackRollStages: [[], [SWEEP_SECOND_HIT_ACCURACY_RATIO]],
  };
}
// Armadyl Eye, the Armadyl crossbow's special (WIKI: Armadyl crossbow): one
// shot at double accuracy, and the enchanted bolt's chance doubled ("diamond
// bolts (e) ... from 10% to 20%"). The Hard Kandarin Diary's bonus is not modelled.
var armadylCrossbowIdSet = new Set([11785]);
function buildArmadylEyeProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  const bolt = getEnchantedBoltProc(profileInput);
  return {
    kind: "singleHit",
    maxHit: maxHitSpecFromStages(formulaStages.maxHitStages),
    hit: {
      accuracy: standardAccuracyFromStages([...formulaStages.attackRollStages, RATIO_DOUBLE]),
      damage: { kind: "uniformToMaxHit" },
      ...(bolt.proc === undefined ? {} : { proc: { ...bolt.proc, chancePercent: bolt.proc.chancePercent * 2 } }),
    },
  };
}
// Annihilate, the dragon crossbow's special (WIKI: Dragon crossbow): 20% more
// damage on the target; enchanted bolts "cannot activate their effects". The
// multi-combat 3x3 splash (each further target 80% of the one before) is not
// modelled: in single-way combat it "only hit[s] one target with 20% extra damage".
// Tonalztics of Ralos (WIKI: Tonalztics of Ralos): "it hits a target for 0-75% of the player's maximum ranged hit.
// When charged, the weapon will hit twice, with two independent damage rolls"; uncharged, once. Division, its
// special, "increases accuracy by 50%" on the same throw; the Defence it takes is the definition's post-hit effect
// (specialAttackDefinitions.js). The three quarters come after the formula's own stages (inferred).
var CHARGED_TONALZTICS_ID = 28922;
var tonalzticsIdSet = new Set([CHARGED_TONALZTICS_ID, 28919]);
var TONALZTICS_MAX_HIT_RATIO = { numerator: 3, denominator: 4 };
function buildTonalzticsProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  const maxHit = { kind: "staged", stages: [...formulaStages.maxHitStages, TONALZTICS_MAX_HIT_RATIO] };
  const accuracy = standardAccuracyFromStages(
    profileInput.isSpecialAttack ? [...formulaStages.attackRollStages, RATIO_3_OVER_2] : formulaStages.attackRollStages,
  );
  return profileInput.weaponId === CHARGED_TONALZTICS_ID
    ? { kind: "independentMultiHit", maxHit, accuracy, maximumFractions: [RATIO_ONE, RATIO_ONE] }
    : { kind: "singleHit", maxHit, hit: { accuracy, damage: { kind: "uniformToMaxHit" } } };
}
var dragonCrossbowIdSet = new Set([21902]);
var ANNIHILATE_MAX_HIT_RATIO = { numerator: 6, denominator: 5 };
function buildAnnihilateProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  return {
    kind: "singleHit",
    maxHit: { kind: "staged", stages: [...formulaStages.maxHitStages, ANNIHILATE_MAX_HIT_RATIO] },
    hit: {
      accuracy: standardAccuracyFromStages(formulaStages.attackRollStages),
      damage: { kind: "uniformToMaxHit" },
    },
  };
}
// Concentrated Shot, the light and heavy ballistas' special (WIKI: Heavy
// ballista): "25% increased accuracy" and 25% more damage, one shot, no extra delay.
var ballistaIdSet = new Set([19478, 19481]); // Light ballista, Heavy ballista
function buildConcentratedShotProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  return {
    kind: "singleHit",
    maxHit: { kind: "staged", stages: [...formulaStages.maxHitStages, RATIO_5_OVER_4] },
    hit: {
      accuracy: standardAccuracyFromStages([...formulaStages.attackRollStages, RATIO_5_OVER_4]),
      damage: { kind: "uniformToMaxHit" },
    },
  };
}
// The dark bow (WIKI: Dark bow): every attack "fires two arrows per attack,
// which roll independent accuracy checks", each to the full max hit. Whether
// the second hitsplat lands a tick later is not stated; both land together here.
// The twin weapons (WIKI: Multi-hit weapons): "two independently rolled hits per attack, hitting twice on the same game
// tick. The maximum damage of each hit is determined by calculating the combined max hit as normal and dividing it by
// two. If the combined max hit is odd, one max hit is rounded up while the other is rounded down (e.g., 45 -> 22 +
// 23)". The first is the one rounded down (inferred, as the wiki's DPS calculator has it). Torag's hammers at each
// stage of wear, but not broken (4962).
var twinWeaponIdSet = new Set([
  29084, // Sulphur blades
  29889, // Glacial temotli
  30957, // Earthbound tecpatl
  33243, // Infernal tecpatl
  4747, 4958, 4959, 4960, 4961, // Torag's hammers
]);
function buildTwinWeaponProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  return {
    kind: "independentMultiHit",
    maxHit: maxHitSpecFromStages(formulaStages.maxHitStages),
    accuracy: standardAccuracyFromStages(formulaStages.attackRollStages),
    maximumFractions: [RATIO_HALF, { ...RATIO_HALF, rounding: "ceiling" }],
  };
}
var darkBowIdSet = new Set([11235, 12765, 12766, 12767, 12768]); // Dark bow and its four painted versions
function buildDarkBowProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  return {
    kind: "independentMultiHit",
    maxHit: maxHitSpecFromStages(formulaStages.maxHitStages),
    accuracy: standardAccuracyFromStages(formulaStages.attackRollStages),
    maximumFractions: [RATIO_ONE, RATIO_ONE],
  };
}
// Descent of Darkness and Descent of Dragons, the dark bow's special (WIKI:
// Dark bow): two arrows; with dragon arrows (seeking dragon arrows too) "up
// to 50% more damage with a minimum of 8 damage per arrow, while capping the
// max hit at 48 damage per arrow", otherwise "up to 30% more damage with a
// minimum of 5 damage per arrow". The minimum is dealt on a failed accuracy
// roll too: the specials "have to pass regular accuracy check to be able to
// deal more damage than their minimum guaranteed hit".
var DESCENT_OF_DRAGONS_RATIO = RATIO_3_OVER_2;
var DESCENT_OF_DARKNESS_RATIO = { numerator: 13, denominator: 10 };
function isDragonArrow(ammoId) {
  const baseArrowId = variantArrowsByItemId[ammoId]?.baseArrowId ?? ammoId;
  return /^dragon (?:fire )?arrows?/i.test(getEquipmentDefinition(baseArrowId)?.name ?? "");
}
function buildDescentProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  const dragons = "ammo" === profileInput.resources?.kind && isDragonArrow(profileInput.resources.ammoId);
  return {
    kind: "independentMultiHit",
    maxHit: { kind: "staged", stages: [...formulaStages.maxHitStages, dragons ? DESCENT_OF_DRAGONS_RATIO : DESCENT_OF_DARKNESS_RATIO] },
    accuracy: standardAccuracyFromStages(formulaStages.attackRollStages),
    maximumFractions: [RATIO_ONE, RATIO_ONE],
    minimumOnMiss: dragons ? 8 : 5,
    ...(dragons ? { damageCap: 48 } : {}),
  };
}
// Snapshot, the magic shortbow's special (WIKI: Magic shortbow (i)): two
// arrows "in rapid succession", with the max hit the Seercull's Soulshot has:
// floor(0.5 + (visible Ranged level + 10) * (ammo ranged strength + 64) / 640),
// in which only the arrow's ranged strength counts and prayers, Void and the
// Slayer helmet or salve do not. Accuracy: the wiki's "accuracy boost of 107
// or about 43%", here 10/7 of the attack roll (inferred from that). The two
// hits roll separately and land together here (the wiki does not say).
var magicShortbowIdSet = new Set([861, 12788]); // Magic shortbow, Magic shortbow (i)
var SNAPSHOT_ACCURACY_RATIO = { numerator: 10, denominator: 7 };
function buildSnapshotProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  return {
    kind: "independentMultiHit",
    maxHit: { kind: "fixed", maxHit: getSeercullSoulshotMaxHit(profileInput.playerRangedLevel ?? 1, profileInput.ammoRangedStrength ?? 0) },
    accuracy: standardAccuracyFromStages([...formulaStages.attackRollStages, SNAPSHOT_ACCURACY_RATIO]),
    maximumFractions: [RATIO_ONE, RATIO_ONE],
  };
}
// Swarm, the Webweaver bow's special (WIKI: Webweaver bow): "hits an enemy four times in
// succession with doubled accuracy, each dealing up to 40%, rounded up, of the player's max
// hit". The four hits roll separately and land together here (the wiki does not say). The
// per-hit poison's chance is unpublished, so it is not applied.
var webweaverBowIdSet = new Set([27652, 27655]); // Webweaver bow (u), Webweaver bow
var SWARM_ACCURACY_RATIO = { numerator: 2, denominator: 1 };
var SWARM_MAX_HIT_FRACTION = { numerator: 2, denominator: 5, rounding: "ceiling" };
function buildSwarmProfile(profileInput) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  return {
    kind: "independentMultiHit",
    maxHit: maxHitSpecFromStages(formulaStages.maxHitStages),
    accuracy: standardAccuracyFromStages([...formulaStages.attackRollStages, SWARM_ACCURACY_RATIO]),
    maximumFractions: [SWARM_MAX_HIT_FRACTION, SWARM_MAX_HIT_FRACTION, SWARM_MAX_HIT_FRACTION, SWARM_MAX_HIT_FRACTION],
  };
}
function maxHitSpecFromStages(maxHitStages) {
  const [firstStage, ...otherStages] = maxHitStages;
  if (firstStage === undefined) {
    return {
      kind: "base",
    };
  } else {
    return {
      kind: "staged",
      stages: [firstStage, ...otherStages],
    };
  }
}
function standardAccuracyFromStages(attackRollStages) {
  if (attackRollStages.length === 0) {
    return {
      kind: "standard",
    };
  } else {
    return {
      kind: "standard",
      attackRollStages: attackRollStages,
    };
  }
}
function buildBranchedSplitProfile(profileInput, branches, allMissOutcomes) {
  const formulaStages = computeFormulaStages(toFormulaStageInput(profileInput));
  return {
    kind: "accuracyBranchedSplit",
    maxHit: maxHitSpecFromStages(formulaStages.maxHitStages),
    accuracy: standardAccuracyFromStages(formulaStages.attackRollStages),
    branches: branches,
    allMiss: allMissOutcomes,
  };
}
function buildDoubleHitSpecialProfile(attackRollRatio, maxHitRatio) {
  return {
    kind: "independentMultiHit",
    maxHit: {
      kind: "staged",
      stages: [maxHitRatio],
    },
    accuracy: {
      kind: "standard",
      attackRollStages: [attackRollRatio],
    },
    maximumFractions: [RATIO_ONE, RATIO_ONE],
  };
}
function buildBoostedSingleHitProfile(attackRollRatio, maxHitRatio) {
  return {
    kind: "singleHit",
    maxHit:
      undefined === maxHitRatio
        ? {
            kind: "base",
          }
        : {
            kind: "staged",
            stages: [maxHitRatio],
          },
    hit: {
      accuracy: {
        kind: "standard",
        attackRollStages: [attackRollRatio],
      },
      damage: {
        kind: "uniformToMaxHit",
      },
    },
  };
}
function throwUnhandledAttackProfile(unhandledProfile) {
  throw new TypeError("Unhandled player attack profile: " + JSON.stringify(unhandledProfile));
}
function scytheHitFractionsForTargetSize(targetSize) {
  if (targetSize === 1) {
    return [RATIO_ONE];
  } else if (targetSize === 2) {
    return [RATIO_ONE, RATIO_HALF];
  } else {
    return [RATIO_ONE, RATIO_HALF, RATIO_QUARTER];
  }
}
export { selectPlayerAttackProfile, isRatBoneWeapon, isKerisWeapon, getSalveMagicDamageBonus };
