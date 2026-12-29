import { zNumber, zObject, zDiscriminatedUnion, zString, zArray, zEnum, zLiteral } from "../assets/vendor.js";
var combatSpells = [
  {
    name: "Wind Strike",
    spellbook: "standard",
    element: "air",
    maxHit: 8,
  },
  {
    name: "Water Strike",
    spellbook: "standard",
    element: "water",
    maxHit: 8,
  },
  {
    name: "Earth Strike",
    spellbook: "standard",
    element: "earth",
    maxHit: 8,
  },
  {
    name: "Fire Strike",
    spellbook: "standard",
    element: "fire",
    maxHit: 8,
  },
  {
    name: "Wind Bolt",
    spellbook: "standard",
    element: "air",
    maxHit: 12,
  },
  {
    name: "Water Bolt",
    spellbook: "standard",
    element: "water",
    maxHit: 12,
  },
  {
    name: "Earth Bolt",
    spellbook: "standard",
    element: "earth",
    maxHit: 12,
  },
  {
    name: "Fire Bolt",
    spellbook: "standard",
    element: "fire",
    maxHit: 12,
  },
  {
    name: "Wind Blast",
    spellbook: "standard",
    element: "air",
    maxHit: 16,
  },
  {
    name: "Water Blast",
    spellbook: "standard",
    element: "water",
    maxHit: 16,
  },
  {
    name: "Earth Blast",
    spellbook: "standard",
    element: "earth",
    maxHit: 16,
  },
  {
    name: "Fire Blast",
    spellbook: "standard",
    element: "fire",
    maxHit: 16,
  },
  {
    name: "Wind Wave",
    spellbook: "standard",
    element: "air",
    maxHit: 20,
  },
  {
    name: "Water Wave",
    spellbook: "standard",
    element: "water",
    maxHit: 20,
  },
  {
    name: "Earth Wave",
    spellbook: "standard",
    element: "earth",
    maxHit: 20,
  },
  {
    name: "Fire Wave",
    spellbook: "standard",
    element: "fire",
    maxHit: 20,
  },
  {
    name: "Wind Surge",
    spellbook: "standard",
    element: "air",
    maxHit: 24,
  },
  {
    name: "Water Surge",
    spellbook: "standard",
    element: "water",
    maxHit: 24,
  },
  {
    name: "Earth Surge",
    spellbook: "standard",
    element: "earth",
    maxHit: 24,
  },
  {
    name: "Fire Surge",
    spellbook: "standard",
    element: "fire",
    maxHit: 24,
  },
  {
    name: "Saradomin Strike",
    spellbook: "standard",
    element: null,
    maxHit: 20,
  },
  {
    name: "Claws of Guthix",
    spellbook: "standard",
    element: null,
    maxHit: 20,
  },
  {
    name: "Flames of Zamorak",
    spellbook: "standard",
    element: null,
    maxHit: 20,
  },
  {
    name: "Crumble Undead",
    spellbook: "standard",
    element: null,
    maxHit: 15,
  },
  {
    name: "Iban Blast",
    spellbook: "standard",
    element: null,
    maxHit: 25,
  },
  {
    name: "Magic Dart",
    spellbook: "standard",
    element: null,
    maxHit: 0,
    scalesWithMagic: "magic_dart",
  },
  {
    name: "Smoke Rush",
    spellbook: "ancient",
    element: null,
    maxHit: 13,
    secondaryEffect: {
      kind: "poison",
      severity: 10,
    },
  },
  {
    name: "Shadow Rush",
    spellbook: "ancient",
    element: null,
    maxHit: 14,
    secondaryEffect: {
      kind: "drain_attack",
      percent: 10,
    },
  },
  {
    name: "Blood Rush",
    spellbook: "ancient",
    element: null,
    maxHit: 15,
    secondaryEffect: {
      kind: "leech_hp",
      percentOfDamage: 25,
    },
  },
  {
    name: "Ice Rush",
    spellbook: "ancient",
    element: null,
    maxHit: 16,
    secondaryEffect: {
      kind: "freeze",
      durationTicks: 8,
    },
  },
  {
    name: "Smoke Burst",
    spellbook: "ancient",
    element: null,
    maxHit: 17,
    secondaryEffect: {
      kind: "poison",
      severity: 10,
    },
  },
  {
    name: "Shadow Burst",
    spellbook: "ancient",
    element: null,
    maxHit: 18,
    secondaryEffect: {
      kind: "drain_attack",
      percent: 10,
    },
  },
  {
    name: "Blood Burst",
    spellbook: "ancient",
    element: null,
    maxHit: 21,
    secondaryEffect: {
      kind: "leech_hp",
      percentOfDamage: 25,
    },
  },
  {
    name: "Ice Burst",
    spellbook: "ancient",
    element: null,
    maxHit: 22,
    secondaryEffect: {
      kind: "freeze",
      durationTicks: 16,
    },
  },
  {
    name: "Smoke Blitz",
    spellbook: "ancient",
    element: null,
    maxHit: 23,
    secondaryEffect: {
      kind: "poison",
      severity: 20,
    },
  },
  {
    name: "Shadow Blitz",
    spellbook: "ancient",
    element: null,
    maxHit: 24,
    secondaryEffect: {
      kind: "drain_attack",
      percent: 15,
    },
  },
  {
    name: "Blood Blitz",
    spellbook: "ancient",
    element: null,
    maxHit: 25,
    secondaryEffect: {
      kind: "leech_hp",
      percentOfDamage: 25,
    },
  },
  {
    name: "Ice Blitz",
    spellbook: "ancient",
    element: null,
    maxHit: 26,
    secondaryEffect: {
      kind: "freeze",
      durationTicks: 24,
    },
  },
  {
    name: "Smoke Barrage",
    spellbook: "ancient",
    element: null,
    maxHit: 27,
    secondaryEffect: {
      kind: "poison",
      severity: 20,
    },
  },
  {
    name: "Shadow Barrage",
    spellbook: "ancient",
    element: null,
    maxHit: 28,
    secondaryEffect: {
      kind: "drain_attack",
      percent: 15,
    },
  },
  {
    name: "Blood Barrage",
    spellbook: "ancient",
    element: null,
    maxHit: 29,
    secondaryEffect: {
      kind: "leech_hp",
      percentOfDamage: 25,
    },
  },
  {
    name: "Ice Barrage",
    spellbook: "ancient",
    element: null,
    maxHit: 30,
    secondaryEffect: {
      kind: "freeze",
      durationTicks: 32,
    },
  },
  // WIKI (Ghostly Grasp, Skeletal Grasp, Undead Grasp, Grasp spells): a successful hit binds the target 10%, 25% or
  // 50% of the time, for 2, 3 or 4 ticks; Mark of Darkness doubles the chance; the target cannot be bound again for
  // 2 ticks after.
  {
    name: "Ghostly Grasp",
    spellbook: "arceuus",
    element: null,
    maxHit: 12,
    secondaryEffect: {
      kind: "grasp",
      chancePercent: 10,
      durationTicks: 2,
    },
  },
  {
    name: "Skeletal Grasp",
    spellbook: "arceuus",
    element: null,
    maxHit: 17,
    secondaryEffect: {
      kind: "grasp",
      chancePercent: 25,
      durationTicks: 3,
    },
  },
  {
    name: "Undead Grasp",
    spellbook: "arceuus",
    element: null,
    maxHit: 24,
    secondaryEffect: {
      kind: "grasp",
      chancePercent: 50,
      durationTicks: 4,
    },
  },
  {
    name: "Inferior Demonbane",
    spellbook: "arceuus",
    element: null,
    maxHit: 16,
  },
  {
    name: "Superior Demonbane",
    spellbook: "arceuus",
    element: null,
    maxHit: 23,
  },
  {
    name: "Dark Demonbane",
    spellbook: "arceuus",
    element: null,
    maxHit: 30,
  },
];
var spellSecondaryEffectSchema = zDiscriminatedUnion("kind", [
  zObject({
    kind: zLiteral("poison"),
    severity: zNumber(),
  }),
  zObject({
    kind: zLiteral("drain_attack"),
    percent: zNumber(),
  }),
  zObject({
    kind: zLiteral("leech_hp"),
    percentOfDamage: zNumber(),
  }),
  zObject({
    kind: zLiteral("freeze"),
    durationTicks: zNumber(),
  }),
  zObject({
    kind: zLiteral("grasp"),
    chancePercent: zNumber(),
    durationTicks: zNumber(),
  }),
]);
var parsedCombatSpells = zArray(
  zObject({
    name: zString(),
    spellbook: zEnum(["standard", "ancient", "lunar", "arceuus"]),
    element: zEnum(["air", "water", "earth", "fire"]).nullable(),
    maxHit: zNumber(),
    scalesWithMagic: zLiteral("magic_dart").optional(),
    secondaryEffect: spellSecondaryEffectSchema.optional(),
  }),
).parse(combatSpells);
var unsupportedSpellNames = new Set([
  "Dark Lure",
  "Lesser Corruption",
  "Greater Corruption",
  "Bind",
  "Snare",
  "Entangle",
  "Confuse",
  "Weaken",
  "Curse",
  "Vulnerability",
  "Enfeeble",
  "Stun",
  "Tele Block",
]);
var fixedHitDelayBySpellName = {
  "Inferior Demonbane": 2,
  "Superior Demonbane": 2,
  "Dark Demonbane": 2,
};
var multiTargetSpellNames = new Set([
  "Smoke Burst",
  "Shadow Burst",
  "Blood Burst",
  "Ice Burst",
  "Smoke Barrage",
  "Shadow Barrage",
  "Blood Barrage",
  "Ice Barrage",
]);
function getSpellIconName(spellName) {
  return spellName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}
function getCombatSpellsOfSpellbook(spellbook) {
  return parsedCombatSpells.filter((spell) => spell.spellbook === spellbook && !unsupportedSpellNames.has(spell.name));
}
function isCombatSpellName(name) {
  return parsedCombatSpells.some((spell) => spell.name === name);
}
function isSupportedCombatSpell(spellName) {
  return (
    !unsupportedSpellNames.has(spellName) &&
    isCombatSpellName(spellName)
  );
}
// A combat spell's base Magic experience, given on every cast, a splash's too (WIKI: Combat spells, its tables:
// "When splashing, the caster will receive only the base experience for that spell").
var baseExperienceBySpellName = {
  "Wind Strike": 5.5, "Water Strike": 7.5, "Earth Strike": 9.5, "Fire Strike": 11.5,
  "Wind Bolt": 13.5, "Water Bolt": 16.5, "Earth Bolt": 19.5, "Fire Bolt": 22.5,
  "Wind Blast": 25.5, "Water Blast": 28.5, "Earth Blast": 31.5, "Fire Blast": 34.5,
  "Wind Wave": 36, "Water Wave": 37.5, "Earth Wave": 40, "Fire Wave": 42.5,
  "Wind Surge": 44.5, "Water Surge": 46.5, "Earth Surge": 48.5, "Fire Surge": 50.5,
  "Saradomin Strike": 35, "Claws of Guthix": 35, "Flames of Zamorak": 35, "Crumble Undead": 24.5,
  "Iban Blast": 30, "Magic Dart": 30, "Smoke Rush": 30, "Shadow Rush": 31,
  "Blood Rush": 33, "Ice Rush": 34, "Smoke Burst": 36, "Shadow Burst": 37,
  "Blood Burst": 39, "Ice Burst": 40, "Smoke Blitz": 42, "Shadow Blitz": 43,
  "Blood Blitz": 45, "Ice Blitz": 46, "Smoke Barrage": 48, "Shadow Barrage": 49,
  "Blood Barrage": 51, "Ice Barrage": 52, "Ghostly Grasp": 22.5, "Skeletal Grasp": 33,
  "Undead Grasp": 46.5, "Inferior Demonbane": 27, "Superior Demonbane": 36, "Dark Demonbane": 43.5,
};
function getSpellBaseExperience(spellName) {
  return baseExperienceBySpellName[spellName] ?? 0;
}
function getSpellDefinition(spellName) {
  const spell = parsedCombatSpells.find((candidate) => candidate.name === spellName);
  if (!spell) {
    return null;
  }
  const fixedHitDelay = fixedHitDelayBySpellName[spell.name];
  const multiTarget = multiTargetSpellNames.has(spell.name)
    ? {
        radius: 1,
        maxTargets: 9,
      }
    : undefined;
  return {
    name: spell.name,
    spellbook: spell.spellbook,
    icon: getSpellIconName(spell.name),
    attackRange: 10,
    ...(fixedHitDelay === undefined
      ? {}
      : {
          fixedHitDelay: fixedHitDelay,
        }),
    ...(multiTarget === undefined
      ? {}
      : {
          multiTarget: multiTarget,
        }),
    ...(spell.secondaryEffect === undefined
      ? {}
      : {
          secondaryEffect: spell.secondaryEffect,
        }),
  };
}
export { combatSpells, getSpellIconName, getCombatSpellsOfSpellbook, isSupportedCombatSpell, getSpellDefinition, getSpellBaseExperience };
