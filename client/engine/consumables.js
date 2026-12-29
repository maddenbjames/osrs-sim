import { combatStatNames, decayingStatNames, cloneStats } from "./playerState.js";
import { computePrayerRestoreAmount } from "./prayers.js";
function createFourDosePotionEntries(doseItemIds, createEffects) {
  const [fourDoseItemId, threeDoseItemId, twoDoseItemId, oneDoseItemId] = doseItemIds;
  return {
    [fourDoseItemId]: {
      track: "potion",
      delayTicks: 3,
      consume: {
        type: "replace",
        withId: threeDoseItemId,
      },
      effects: createEffects(),
    },
    [threeDoseItemId]: {
      track: "potion",
      delayTicks: 3,
      consume: {
        type: "replace",
        withId: twoDoseItemId,
      },
      effects: createEffects(),
    },
    [twoDoseItemId]: {
      track: "potion",
      delayTicks: 3,
      consume: {
        type: "replace",
        withId: oneDoseItemId,
      },
      effects: createEffects(),
    },
    [oneDoseItemId]: {
      track: "potion",
      delayTicks: 3,
      consume: {
        type: "replace",
        withId: 229,
      },
      effects: createEffects(),
    },
  };
}
// WIKI (Divine super combat potion, Divine ranging potion): the line when the
// player has 10 Hitpoints or fewer.
var divinePotionMinHpMessage = "You need more than 10 hitpoints to survive the power of a divine potion.";
var extraPotionConsumables = {
  ...createDosedConsumableEntries([23885, 23884, 23883, 23882], 229, "potion", 3, () => [ // CACHE: Egniol potion doses; WIKI: restores prayer and run energy, with stamina
    { op: "restore_prayer_formula", formula: "prayer_potion" },
    { op: "restore_run", amount: 4000 },
    { op: "apply_timed_effect", effectType: "stamina", durationTicks: 200 },
  ]),
  ...createFourDosePotionEntries([22461, 22464, 22467, 22470], () => [
    {
      op: "boost_formula",
      stat: "ranged",
      scaleStat: "ranged",
      percent: 0.1,
      flat: 4,
    },
    {
      op: "boost_formula",
      stat: "defence",
      scaleStat: "defence",
      percent: 0.15,
      flat: 5,
    },
  ]),
  ...createFourDosePotionEntries([12625, 12627, 12629, 12631], () => [
    {
      op: "restore_run",
      amount: 2000,
    },
    {
      op: "apply_timed_effect",
      effectType: "stamina",
      durationTicks: 200,
    },
  ]),
  ...createFourDosePotionEntries([30125, 30128, 30131, 30134], () => [
    {
      op: "apply_timed_effect",
      effectType: "prayer_regeneration",
      durationTicks: 800,
    },
  ]),
  ...createFourDosePotionEntries([31650, 31653, 31656, 31659], () => [
    {
      op: "overheal_formula",
      scaleStat: "hitpoints",
      percent: 0.1,
      flat: 2,
    },
    {
      op: "boost_formula",
      stat: "ranged",
      scaleStat: "ranged",
      percent: 0.1,
      flat: 4,
    },
    {
      op: "drain_formula",
      stat: "attack",
      percent: 0.1,
      flat: 2,
    },
    {
      op: "drain_formula",
      stat: "strength",
      percent: 0.1,
      flat: 2,
    },
    {
      op: "drain_formula",
      stat: "defence",
      percent: 0.1,
      flat: 2,
    },
    {
      op: "drain_formula",
      stat: "magic",
      percent: 0.1,
      flat: 2,
    },
  ]),
};
var ATTACK_DELAY_TICKS_BY_CONSUMABLE_TRACK = {
  food: 3,
  combo_food: 2,
  potion: 0,
};
var STAT_RESTORE_FORMULAS = {
  restore: {
    percent: 0.3, // WIKI (Restore potion): "10 + 30% of the related maximum level"
    flat: 10,
  },
  super_restore: {
    percent: 0.25,
    flat: 8,
  },
  sanfew: {
    percent: 0.3,
    flat: 4,
  },
  revitalisation_plus: {
    percent: 0.3, // WIKI (Revitalisation (+)): "11 + 30% of the player's base level"
    flat: 11,
  },
};
function createRangingBoostEffects() {
  return [
    {
      op: "boost_formula",
      stat: "ranged",
      scaleStat: "ranged",
      percent: 0.1,
      flat: 4,
    },
  ];
}
function createSuperCombatBoostEffects() {
  return ["attack", "strength", "defence"].map((stat) => ({
    op: "boost_formula",
    stat: stat,
    scaleStat: stat,
    percent: 0.15,
    flat: 5,
  }));
}
// The Chambers of Xeric's potions (the overload, the prayer enhance, Xeric's aid and the revitalisation potion). Item
// ids: CACHE (doses 4 to 1). Their gourd vial is gone with the last dose (OBS, a solo raid of 30 November 2026: "You
// have finished your potion. The gourd vial disintegrates."): an empty container of null.
//
// WIKI (Overload (Chambers of Xeric), (-), (+)): Attack, Strength, Defence, Ranged and Magic boosted by 10% + 4, 13% + 5
// and 16% + 6; "This boost is repeated every 15 seconds for five minutes until the effects wear off, and the player is
// then healed 50 hitpoints"; 50 hitpoints of damage, "in hits of 10 over a few ticks". OBS (the same raid, three
// overload (+) doses):
// - the boost on the tick of the drink (99 to 120), the hits 3, 5, 7, 9 and 11 ticks after it;
// - the boost again every 25 ticks from the drink, from the level the stat is at (a stat drained to 78 goes to 99, one
//   at 119 to 120): a boost as any potion's;
// - between them the boost decays as any (120 to 119);
// - "You need more than 50 hitpoints to survive the power of overload.";
// - a death ends it: no hit and no boost after the player stands up;
// - on each hit the player kneels (animation 3170) under a skull (spot animation 560), the tick before its hitsplat.
// A second overload is not drunk while one runs, of any strength (OBS, the user's, 1 December 2026).
// None of the three ran its five minutes, so the end (the stats back to their levels and the 50 healed) is the wiki's.
// The hits leave 1 hitpoint at least, as a divine potion's (inferred).
function createOverloadEffects(percent, flat) {
  const boosts = combatStatNames.map((stat) => ({ op: "boost_formula", stat: stat, scaleStat: stat, percent: percent, flat: flat }));
  return [
    ...boosts,
    {
      op: "pulsed_effect",
      effectType: "overload_damage",
      pulses: [
        { firstTick: 2, everyTicks: 2, count: 5, effects: [{ op: "player_animation", sequenceId: 3170, spotAnimId: 560 }] },
        { firstTick: 3, everyTicks: 2, count: 5, effects: [{ op: "self_damage", amount: 10 }] },
      ],
    },
    {
      op: "pulsed_effect",
      effectType: "overload",
      prepot: true,
      durationTicks: 500,
      pulses: [{ firstTick: 25, everyTicks: 25, count: 19, effects: boosts }],
      endEffects: [
        { op: "remove_boost", stats: combatStatNames },
        { op: "heal", amount: 50 },
      ],
    },
  ];
}
// WIKI (Xeric's aid, (-), (+)): hitpoints raised by 7% + 1, 12% + 2 and 15% + 5 of the hitpoints level, above it; Defence
// by 14% + 1, 18% + 2 and 20% + 5; Attack, Strength, Ranged and Magic lowered by 7% + 1, 9% + 2 and 10% + 4 of their
// current level. OBS (the raid, the (+)): 19 hitpoints at a level of 99, to 118 at most; Defence 120 to 123; 120 to 104,
// 104 to 90.
function createXericsAidEffects(heal, defence, drain) {
  return [
    { op: "overheal_formula", scaleStat: "hitpoints", percent: heal[0], flat: heal[1] },
    { op: "boost_formula", stat: "defence", scaleStat: "defence", percent: defence[0], flat: defence[1] },
    ...["attack", "strength", "ranged", "magic"].map((stat) => ({ op: "drain_formula", stat: stat, percent: drain[0], flat: drain[1] })),
  ];
}
// An overload's doses: more than 50 hitpoints to drink, and none while an overload runs.
function asOverloadEntries(consumableEntries) {
  return Object.fromEntries(
    Object.entries(withMinHpToUse(consumableEntries, 51)).map(([itemId, consumableDefinition]) => [
      itemId,
      { ...consumableDefinition, refusedWhileEffect: "overload" },
    ]),
  );
}
var raidPotionConsumables = {
  ...asOverloadEntries(createDosedConsumableEntries([20988, 20987, 20986, 20985], null, "potion", 3, () => createOverloadEffects(0.1, 4))), // Overload (-)(4)
  ...asOverloadEntries(createDosedConsumableEntries([20992, 20991, 20990, 20989], null, "potion", 3, () => createOverloadEffects(0.13, 5))), // Overload (4)
  ...asOverloadEntries(createDosedConsumableEntries([20996, 20995, 20994, 20993], null, "potion", 3, () => createOverloadEffects(0.16, 6))), // Overload (+)(4)
  ...createDosedConsumableEntries([20976, 20975, 20974, 20973], null, "potion", 3, () => createXericsAidEffects([0.07, 1], [0.14, 1], [0.07, 1])), // Xeric's aid (-)(4)
  ...createDosedConsumableEntries([20980, 20979, 20978, 20977], null, "potion", 3, () => createXericsAidEffects([0.12, 2], [0.18, 2], [0.09, 2])), // Xeric's aid (4)
  ...createDosedConsumableEntries([20984, 20983, 20982, 20981], null, "potion", 3, () => createXericsAidEffects([0.15, 5], [0.2, 5], [0.1, 4])), // Xeric's aid (+)(4)
  // WIKI (Revitalisation (+)): drained stats and prayer restored by 11 + 30% of their level. OBS (the raid): 67 to 99;
  // prayer 56 to its level of 86. The (-) and the standard strength have no numbers on the wiki: not here.
  ...createDosedConsumableEntries([20960, 20959, 20958, 20957], null, "potion", 3, () => [ // Revitalisation (+)(4)
    { op: "restore_all_stats", formula: "revitalisation_plus" },
    { op: "restore_prayer_formula", formula: "revitalisation_plus" },
  ]),
  // WIKI (Prayer enhance (+)): ⌊Prayer level / 2 + 31⌋ activations of one Prayer point each, ⌊500 / activations⌋ ticks
  // apart (Mod Ash, quoted there); "one Prayer point every 6 game ticks" at 82 and above. OBS (the raid, a level of 86):
  // a point every 6 ticks. The (-) and the standard strength have no numbers on the wiki: not here.
  ...createDosedConsumableEntries([20972, 20971, 20970, 20969], null, "potion", 3, () => [ // Prayer enhance (+)(4)
    {
      op: "pulsed_effect",
      effectType: "prayer_enhance",
      prepot: true,
      pulses: [{ count: { scaleStat: "prayer", percent: 0.5, flat: 31 }, spreadOverTicks: 500, effects: [{ op: "restore_prayer", amount: 1 }] }],
    },
  ]),
};
function createDosedConsumableEntries(doseItemIds, emptyContainerItemId, track, delayTicks, createEffects) {
  const [fourDoseItemId, threeDoseItemId, twoDoseItemId, oneDoseItemId] = doseItemIds;
  return {
    [fourDoseItemId]: {
      track: track,
      delayTicks: delayTicks,
      consume: {
        type: "replace",
        withId: threeDoseItemId,
      },
      effects: createEffects(),
    },
    [threeDoseItemId]: {
      track: track,
      delayTicks: delayTicks,
      consume: {
        type: "replace",
        withId: twoDoseItemId,
      },
      effects: createEffects(),
    },
    [twoDoseItemId]: {
      track: track,
      delayTicks: delayTicks,
      consume: {
        type: "replace",
        withId: oneDoseItemId,
      },
      effects: createEffects(),
    },
    [oneDoseItemId]: {
      track: track,
      delayTicks: delayTicks,
      // No container (null): the last dose leaves nothing.
      consume:
        emptyContainerItemId === null
          ? { type: "remove" }
          : {
              type: "replace",
              withId: emptyContainerItemId,
            },
      effects: createEffects(),
    },
  };
}
function createSteppedDoseConsumableEntries(fourDoseItemId, itemIdStep, emptyContainerItemId, track, delayTicks, createEffects) {
  return createDosedConsumableEntries([fourDoseItemId, fourDoseItemId + itemIdStep, fourDoseItemId + itemIdStep * 2, fourDoseItemId + 3 * itemIdStep], emptyContainerItemId, track, delayTicks, createEffects);
}
function withMinHpToUse(consumableEntries, minHpToUse, minHpMessage) {
  return Object.fromEntries(
    Object.entries(consumableEntries).map(([itemId, consumableDefinition]) => [
      itemId,
      {
        ...consumableDefinition,
        minHpToUse: minHpToUse,
        ...(minHpMessage !== undefined ? { minHpMessage } : {}),
      },
    ]),
  );
}
function withPlayerGraphic(consumableEntries, playerGraphic) {
  return Object.fromEntries(
    Object.entries(consumableEntries).map(([itemId, consumableDefinition]) => [
      itemId,
      {
        ...consumableDefinition,
        playerGraphic: playerGraphic,
      },
    ]),
  );
}
// Food that heals a set amount in one bite and does nothing else. WIKI (Food/All food): what each heals. CACHE: the
// ids, by the names the wiki lists. An item of the same name with another id (a quest's, a minigame's) is not here.
var plainFoodHeals = {
  315: 3, // Shrimps
  319: 1, // Anchovies
  325: 4, // Sardine
  329: 9, // Salmon
  333: 7, // Trout
  337: 6, // Giant carp
  339: 7, // Cod
  347: 5, // Herring
  351: 8, // Pike
  355: 6, // Mackerel
  361: 10, // Tuna
  365: 13, // Bass
  373: 14, // Swordfish
  379: 12, // Lobster
  385: 20, // Shark
  391: 22, // Manta ray
  397: 21, // Sea turtle
  403: 4, // Edible seaweed
  1861: 3, // Ugthanki meat
  1883: 19, // Ugthanki kebab
  1942: 1, // Potato
  1957: 1, // Onion
  1959: 14, // Pumpkin
  1961: 14, // Easter egg
  1963: 2, // Banana
  1965: 1, // Cabbage
  1969: 2, // Spinach roll
  1973: 3, // Chocolate bar
  1982: 2, // Tomato
  1985: 2, // Cheese
  2102: 2, // Lemon
  2104: 2, // Lemon chunks
  2106: 2, // Lemon slices
  2108: 2, // Orange
  2110: 2, // Orange chunks
  2112: 2, // Orange slices
  2116: 2, // Pineapple chunks
  2118: 2, // Pineapple ring
  2120: 2, // Lime
  2122: 2, // Lime chunks
  2124: 2, // Lime slices
  2126: 2, // Dwellberries
  2128: 1, // Equa leaves
  2140: 3, // Cooked chicken
  2142: 3, // Cooked meat
  2149: 11, // Lava eel
  2152: 3, // Toad's legs
  2162: 2, // King worm
  2185: 15, // Chocolate bomb
  2187: 15, // Tangled toad's legs
  2191: 12, // Worm hole
  2195: 12, // Veg ball
  2205: 8, // Worm crunchies
  2209: 7, // Chocchip crunchies
  2213: 7, // Spicy crunchies
  2217: 8, // Toad crunchies
  2219: 11, // Premade w'm batta
  2221: 11, // Premade t'd batta
  2223: 11, // Premade c+t batta
  2225: 11, // Premade fr't batta
  2227: 11, // Premade veg batta
  2229: 15, // Premade choc bomb
  2231: 15, // Premade ttl
  2233: 12, // Premade worm hole
  2235: 12, // Premade veg ball
  2237: 8, // Premade w'm crun'
  2239: 8, // Premade ch' crunch
  2241: 7, // Premade s'y crunch
  2243: 8, // Premade t'd crunch
  2253: 11, // Worm batta
  2255: 11, // Toad batta
  2259: 11, // Cheese+tom batta
  2277: 11, // Fruit batta
  2281: 11, // Vegetable batta
  2309: 5, // Bread
  2343: 14, // Cooked oomlie wrap
  2878: 11, // Cooked chompy
  3162: 2, // Sliced banana
  3228: 5, // Cooked rabbit
  4012: 4, // Monkey nuts
  4014: 5, // Monkey bar
  4485: 2, // White pearl
  4517: 6, // Giant frog legs
  5972: 8, // Papaya fruit
  6311: 12, // Gout tuber
  6469: 3, // White tree fruit
  6701: 4, // Baked potato
  6703: 14, // Potato with butter
  6705: 16, // Potato with cheese
  6794: 7, // Choc-ice
  6883: 8, // Peach
  6961: 6, // Baguette
  6962: 6, // Triangle sandwich
  6963: 6, // Roll
  6965: 6, // Square sandwich
  7054: 14, // Chilli potato
  7056: 16, // Egg potato
  7058: 20, // Mushroom potato
  7060: 22, // Tuna potato
  7223: 7, // Roast rabbit
  7530: 11, // Cooked fishcake
  7568: 15, // Cooked jubbly
  7572: 5, // Red banana
  7573: 5, // Tchiki monkey nuts
  7574: 5, // Sliced red banana
  7579: 20, // Stuffed snake
  7934: 10, // Field ration
  7943: 1, // Fresh monkfish
  7946: 16, // Monkfish
  9052: 3, // Locust meat
  9980: 6, // Roast bird meat
  9988: 8, // Roast beast meat
  10136: 11, // Rainbow fish
  10962: 2, // Frogburger
  10963: 2, // Coated frogs' legs
  10964: 2, // Bat shish
  10965: 2, // Fingers
  10966: 2, // Grubs à la mode
  10967: 2, // Roast frog
  10968: 2, // Mushrooms
  10969: 2, // Fillets
  10970: 3, // Loach
  10971: 10, // Eel sushi
  11324: 3, // Roe
  11326: 5, // Caviar
  11936: 22, // Dark crab
  20856: 5, // Pysk fish (0)
  20858: 8, // Suphi fish (1)
  20860: 11, // Leckish fish (2)
  20862: 14, // Brawk fish (3)
  20864: 17, // Mycil fish (4)
  20866: 20, // Roqed fish (5)
  20868: 23, // Kyren fish (6)
  20871: 5, // Guanic bat (0)
  20873: 8, // Prael bat (1)
  20875: 11, // Giral bat (2)
  20877: 14, // Phluxia bat (3)
  20879: 17, // Kryket bat (4)
  20881: 20, // Murng bat (5)
  20883: 23, // Psykk bat (6)
  22929: 10, // Dragonfruit
  24785: 5, // Cooked mystery meat
  25631: 6, // Steak sandwich
  30937: 2, // Caerula berries
  31128: 4, // Blueberry muffin
  31556: 15, // Swordtip squid
  31564: 17, // Jumbo squid
  31689: 8, // Red crab meat
  31695: 14, // Blue crab meat
  31703: 19, // Rainbow crab meat
  32312: 17, // Giant krill
  32352: 24, // Marlin
};
var plainFood = (amount, track = "food") => ({ track, delayTicks: 3, consume: { type: "remove" }, effects: [{ op: "heal", amount }] });
// The hunter meats (WIKI, Food/All food: so much at once, "then an additional" so much): the second heal as the cooked
// moonlight antelope's below, without its cure. WIKI (Cooked sunlight antelope): "restored after a delay of 7 ticks".
var hunterMeat = (amount, later, extra = {}) => ({
  track: "food",
  delayTicks: 3,
  consume: { type: "remove" },
  effects: [{ op: "heal", amount }, { op: "delayed_heal", amount: later, delayTicks: 7, group: "hunter_meat", ...extra }],
});
// Food eaten in bites. WIKI (each item's page): what a bite heals and what is left. WIKI (Food/Fast foods): the wait
// before the next food, "the first slice of anchovy pizza or the first slice of apple pie, both of which have a 1 tick
// eat delay", "Pizza halves, as well as apple pie halves, have a higher eat delay of 2 ticks", "Members' pies have a
// 1 tick eat delay for both slices"; the next attack waits 3 ticks as after any food ("This would still incur a 3 tick
// attack delay on all three bites"). The plain and meat pizzas as the anchovy one, and the redberry and meat pies as
// the apple pie: inferred, the wiki names only those. The cakes are not among its fast foods: 3 ticks.
var bite = (amount, delayTicks, leftItemId, extra = []) => ({
  track: "food",
  delayTicks,
  consume: leftItemId === null ? { type: "remove" } : { type: "replace", withId: leftItemId },
  effects: [{ op: "heal", amount }, ...extra],
});
var pieDish = 2313; // CACHE: Pie dish. WIKI: "A pie dish will remain after both bites are consumed."
var twoBites = (wholeItemId, halfItemId, amount, firstDelayTicks, secondDelayTicks, leftItemId, extra) => ({
  [wholeItemId]: bite(amount, firstDelayTicks, halfItemId, extra),
  [halfItemId]: bite(amount, secondDelayTicks, leftItemId, extra),
});
var bittenFoodConsumables = {
  1891: bite(4, 3, 1893), // Cake. WIKI: "3 bites each healing for 4"
  1893: bite(4, 3, 1895), // 2/3 cake
  1895: bite(4, 3, null), // Slice of cake
  1897: bite(5, 3, 1899), // Chocolate cake. WIKI: "3 bites each healing for 5"
  1899: bite(5, 3, 1901), // 2/3 chocolate cake
  1901: bite(5, 3, null), // Chocolate slice
  ...twoBites(2289, 2291, 7, 1, 2, null), // Plain pizza
  ...twoBites(2293, 2295, 8, 1, 2, null), // Meat pizza
  ...twoBites(2297, 2299, 9, 1, 2, null), // Anchovy pizza
  ...twoBites(2301, 2303, 11, 1, 2, null), // Pineapple pizza
  ...twoBites(2325, 2333, 5, 1, 2, pieDish), // Redberry pie
  ...twoBites(2327, 2331, 6, 1, 2, pieDish), // Meat pie
  ...twoBites(2323, 2335, 7, 1, 2, pieDish), // Apple pie
  // The members' pies. Their boosts to skills the engine has no level for (Farming, Fishing, Herblore, Crafting,
  // Fletching, Slayer, Agility) are left out.
  ...twoBites(7178, 7180, 6, 1, 1, pieDish), // Garden pie
  ...twoBites(7188, 7190, 6, 1, 1, pieDish), // Fish pie
  ...twoBites(19662, 19659, 7, 1, 1, pieDish), // Botanical pie
  ...twoBites(21690, 21687, 8, 1, 1, pieDish), // Mushroom pie
  ...twoBites(7198, 7200, 8, 1, 1, pieDish), // Admiral pie
  ...twoBites(22795, 22792, 10, 1, 1, pieDish), // Dragonfruit pie
  // WIKI (Wild pie): "temporarily boosts Slayer by 5 levels ... and Ranged by 4 levels".
  ...twoBites(7208, 7210, 11, 1, 1, pieDish, [{ op: "boost_formula", stat: "ranged", scaleStat: "ranged", percent: 0, flat: 4 }]),
  // WIKI (Summer pie): "It also restores 10% run energy ... per bite."
  ...twoBites(7218, 7220, 11, 1, 1, pieDish, [{ op: "restore_run", amount: 1000 }]),
  // Jug of wine. WIKI: "restores 11 Hitpoints and temporarily lowers Attack by 2, leaving behind an empty jug". CACHE: Jug
  1993: bite(11, 3, 1935, [{ op: "drain_formula", stat: "attack", percent: 0, flat: 2 }]),
  // Cooked dashing kebbit. WIKI: "13 are restored immediately, 10 are restored after a delay of 7 ticks (4.2s). The
  // secondary heal also restores 10 points of run energy."
  29134: hunterMeat(13, 10, { restoresRun: 1000 }),
};
var wikiFoodConsumables = {
  ...Object.fromEntries(Object.entries(plainFoodHeals).map(([itemId, amount]) => [itemId, plainFood(amount)])),
  2003: { ...plainFood(11), consume: { type: "replace", withId: 1923 } }, // Stew. WIKI: "Once eaten, an empty bowl remains in the inventory." CACHE: Bowl
  2011: { ...plainFood(19), consume: { type: "replace", withId: 1923 } }, // Curry. WIKI: "Once eaten, an empty bowl remains in the inventory." CACHE: Bowl
  4016: { ...plainFood(11), consume: { type: "replace", withId: 1923 } }, // Banana stew. WIKI: "Once eaten, an empty bowl remains in the inventory." CACHE: Bowl
  29140: hunterMeat(12, 9), // Cooked sunlight antelope
  29149: hunterMeat(8, 6), // Cooked graahk
  29137: hunterMeat(11, 8), // Cooked pyre fox
  29152: hunterMeat(9, 8), // Cooked kyatt
  29131: hunterMeat(7, 5), // Cooked barb-tailed kebbit
  29146: hunterMeat(6, 5), // Cooked larupia
  29128: hunterMeat(4, 4), // Cooked wild kebbit
  32336: plainFood(20, "combo_food"), // Halibut. WIKI: 20; "Can be eaten in the same tick as another piece of food", its attack delay 2 ticks, as the karambwan has
  32328: { ...plainFood(19), effects: [{ op: "heal", amount: 19 }, { op: "restore_run", amount: 2000 }] }, // Yellowfin. WIKI: 19; "Restores 20% Energy when eaten."
  33109: { ...plainFood(9), effects: [{ op: "heal", amount: 9 }, { op: "boost_formula", stat: "strength", scaleStat: "strength", percent: 0, flat: 2 }] }, // Cooked t-bone steak. WIKI: 9; "Boosts Strength by 2."
};
// Potions that only boost combat stats. WIKI (Temporary skill boost): each boost, flat + floor(level * percent). CACHE:
// the ids, doses 4 to 1.
var statBoost = (stat, percent, flat) => ({ op: "boost_formula", stat, scaleStat: stat, percent, flat });
// WIKI (Divine potion): "Drinking these will inflict 10 damage to the player but provide the stat boost for five
// minutes. Natural stat decay is disabled for the stats affected". As the divine super combat potion below.
var divinePotion = (doseItemIds, createBoosts) =>
  withMinHpToUse(
    createDosedConsumableEntries(doseItemIds, 229, "potion", 3, () => [
      ...createBoosts(),
      { op: "self_damage", amount: 10 },
      { op: "divine_decay_lock", stats: createBoosts().map((boost) => boost.stat), durationTicks: 500 },
    ]),
    11,
    divinePotionMinHpMessage,
  );
var curePoison = (seconds) => ({ op: "cure_poison", immunityTicks: Math.round(seconds / 0.6) });
// Potions the engine had every effect for already. CACHE: the ids, doses 4 to 1.
var morePotionConsumables = {
  // WIKI (Antipoison): "cures poison and provides immunity to poison for 90 seconds"; (Superantipoison): "for 6 minutes";
  // (Antidote+): "for 9 minutes". Two doses against venom, as any antipoison (cure_poison).
  ...createDosedConsumableEntries([2446, 175, 177, 179], 229, "potion", 3, () => [curePoison(90)]), // Antipoison
  ...createDosedConsumableEntries([2448, 181, 183, 185], 229, "potion", 3, () => [curePoison(360)]), // Superantipoison
  ...createDosedConsumableEntries([5943, 5945, 5947, 5949], 229, "potion", 3, () => [curePoison(540)]), // Antidote+
  // WIKI (Energy potion): "restores 15% of the player's run energy per dose"; (Super energy): "recover 20% of run
  // energy per dose".
  ...createDosedConsumableEntries([3008, 3010, 3012, 3014], 229, "potion", 3, () => [{ op: "restore_run", amount: 1500 }]), // Energy potion
  ...createDosedConsumableEntries([3016, 3018, 3020, 3022], 229, "potion", 3, () => [{ op: "restore_run", amount: 2000 }]), // Super energy
  // WIKI (Restore potion): Attack, Strength, Defence, Ranged and Magic "equal to 10 + 30% of the related maximum
  // level", never above the level, and no Prayer: those five are all the engine's stats that drain.
  ...createDosedConsumableEntries([2430, 127, 129, 131], 229, "potion", 3, () => [{ op: "restore_all_stats", formula: "restore" }]), // Restore potion
  // WIKI (Zamorak brew): Attack "2 + 20% of the player's base Attack level", Strength "2 + 12%", Defence lowered by
  // "2 + 10% of the player's current Defence level", "current Hitpoints by 12%, rounded down, though it will not lower
  // a player's Hitpoints below the minimum of 1", and Prayer restored by floor(Prayer level / 10).
  ...createDosedConsumableEntries([2450, 189, 191, 193], 229, "potion", 3, () => [ // Zamorak brew
    { op: "boost_formula", stat: "attack", scaleStat: "attack", percent: 0.2, flat: 2 },
    { op: "boost_formula", stat: "strength", scaleStat: "strength", percent: 0.12, flat: 2 },
    { op: "drain_formula", stat: "defence", percent: 0.1, flat: 2 },
    { op: "self_damage_formula", percent: 0.12, flat: 0 },
    { op: "restore_prayer_formula", formula: "zamorak_brew" },
  ]),
};
var wikiPotionConsumables = {
  ...createDosedConsumableEntries([2428, 121, 123, 125], 229, "potion", 3, () => [statBoost("attack", 0.1, 3)]), // Attack potion
  ...createDosedConsumableEntries([113, 115, 117, 119], 229, "potion", 3, () => [statBoost("strength", 0.1, 3)]), // Strength potion
  ...createDosedConsumableEntries([2432, 133, 135, 137], 229, "potion", 3, () => [statBoost("defence", 0.1, 3)]), // Defence potion
  ...createDosedConsumableEntries([9739, 9741, 9743, 9745], 229, "potion", 3, () => [statBoost("attack", 0.1, 3), statBoost("strength", 0.1, 3)]), // Combat potion
  ...createDosedConsumableEntries([2436, 145, 147, 149], 229, "potion", 3, () => [statBoost("attack", 0.15, 5)]), // Super attack
  ...createDosedConsumableEntries([2440, 157, 159, 161], 229, "potion", 3, () => [statBoost("strength", 0.15, 5)]), // Super strength
  ...createDosedConsumableEntries([2442, 163, 165, 167], 229, "potion", 3, () => [statBoost("defence", 0.15, 5)]), // Super defence
  ...createDosedConsumableEntries([3040, 3042, 3044, 3046], 229, "potion", 3, () => [statBoost("magic", 0, 4)]), // Magic potion
  ...createDosedConsumableEntries([22449, 22452, 22455, 22458], 229, "potion", 3, () => [statBoost("defence", 0.15, 5), statBoost("magic", 0, 4)]), // Battlemage potion
  ...divinePotion([23697, 23700, 23703, 23706], () => [statBoost("attack", 0.15, 5)]), // Divine super attack potion
  ...divinePotion([23709, 23712, 23715, 23718], () => [statBoost("strength", 0.15, 5)]), // Divine super strength potion
  ...divinePotion([23721, 23724, 23727, 23730], () => [statBoost("defence", 0.15, 5)]), // Divine super defence potion
  ...divinePotion([23745, 23748, 23751, 23754], () => [statBoost("magic", 0, 4)]), // Divine magic potion
  ...divinePotion([24635, 24638, 24641, 24644], () => [statBoost("defence", 0.15, 5), statBoost("ranged", 0.1, 4)]), // Divine bastion potion
  ...divinePotion([24623, 24626, 24629, 24632], () => [statBoost("defence", 0.15, 5), statBoost("magic", 0, 4)]), // Divine battlemage potion
  // The Chambers of Xeric's: their gourd vial goes with the last dose, as its other potions' (raidPotionConsumables).
  ...createDosedConsumableEntries([20916, 20915, 20914, 20913], null, "potion", 3, () => [statBoost("attack", 0.1, 4), statBoost("defence", 0.1, 4), statBoost("strength", 0.1, 4)]), // Elder (-)
  ...createDosedConsumableEntries([20928, 20927, 20926, 20925], null, "potion", 3, () => [statBoost("ranged", 0.1, 4)]), // Twisted (-)
  ...createDosedConsumableEntries([20940, 20939, 20938, 20937], null, "potion", 3, () => [statBoost("magic", 0.1, 4)]), // Kodai (-)
  ...createDosedConsumableEntries([20920, 20919, 20918, 20917], null, "potion", 3, () => [statBoost("attack", 0.13, 5), statBoost("defence", 0.13, 5), statBoost("strength", 0.13, 5)]), // Elder potion
  ...createDosedConsumableEntries([20932, 20931, 20930, 20929], null, "potion", 3, () => [statBoost("ranged", 0.13, 5)]), // Twisted potion
  ...createDosedConsumableEntries([20944, 20943, 20942, 20941], null, "potion", 3, () => [statBoost("magic", 0.13, 5)]), // Kodai potion
  ...createDosedConsumableEntries([20924, 20923, 20922, 20921], null, "potion", 3, () => [statBoost("attack", 0.16, 6), statBoost("defence", 0.16, 6), statBoost("strength", 0.16, 6)]), // Elder (+)
  ...createDosedConsumableEntries([20936, 20935, 20934, 20933], null, "potion", 3, () => [statBoost("ranged", 0.16, 6)]), // Twisted (+)
  ...createDosedConsumableEntries([20948, 20947, 20946, 20945], null, "potion", 3, () => [statBoost("magic", 0.16, 6)]), // Kodai (+)
  // Ancient brew. WIKI: Magic 2 + 5%; Prayer 2 + 10%, "with the ability to restore up to 5% over the player's base
  // Prayer level" (the forgotten brew's restore); Attack, Strength and Defence drained by 10% + 2 of the current level.
  ...createDosedConsumableEntries([26340, 26342, 26344, 26346], 229, "potion", 3, () => [
    statBoost("magic", 0.05, 2),
    { op: "restore_prayer_formula", formula: "forgotten_brew", overBasePercent: 0.05 },
    { op: "drain_formula", stat: "attack", percent: 0.1, flat: 2 },
    { op: "drain_formula", stat: "strength", percent: 0.1, flat: 2 },
    { op: "drain_formula", stat: "defence", percent: 0.1, flat: 2 },
  ]),
};
var consumableDefinitionByItemId = {
  ...extraPotionConsumables,
  ...raidPotionConsumables,
  ...wikiFoodConsumables,
  ...bittenFoodConsumables,
  ...wikiPotionConsumables,
  ...morePotionConsumables,
  23874: { // WIKI: Paddlefish heals 20 Hitpoints.
    track: "food",
    delayTicks: 3,
    consume: { type: "remove" },
    effects: [{ op: "heal", amount: 20 }],
  },
  25958: { // WIKI: Corrupted paddlefish heals 16 Hitpoints and can be combo eaten.
    track: "combo_food",
    delayTicks: 3,
    consume: { type: "remove" },
    effects: [{ op: "heal", amount: 16 }],
  },
  13441: { // Anglerfish
    track: "food",
    delayTicks: 3,
    consume: {
      type: "remove",
    },
    effects: [
      {
        op: "heal_formula",
        baseAmount: 3,
        scaleStat: "hitpoints",
      },
    ],
  },
  29143: { // Cooked moonlight antelope
    track: "food",
    delayTicks: 3,
    consume: {
      type: "remove",
    },
    effects: [
      {
        op: "heal",
        amount: 14,
      },
      {
        // WIKI (Cooked moonlight antelope): the delayed heal "also cures poison or reduces venom to poison".
        op: "delayed_heal",
        amount: 12,
        delayTicks: 7,
        group: "hunter_meat",
        curesPoison: true,
      },
    ],
  },
  3144: { // Cooked karambwan
    track: "combo_food",
    delayTicks: 3,
    consume: {
      type: "remove",
    },
    effects: [
      {
        op: "heal",
        amount: 18,
      },
    ],
  },
  27641: { // Saturated heart
    track: "potion",
    delayTicks: 0,
    consume: {
      type: "none",
    },
    effects: [
      {
        op: "saturated_heart",
      },
    ],
    playerGraphic: 2287,
  },
  ...createSteppedDoseConsumableEntries(10925, 2, 229, "potion", 3, () => [ // Sanfew serum(4)
    {
      op: "restore_all_stats",
      formula: "sanfew",
    },
    {
      op: "restore_prayer_formula",
      formula: "sanfew",
    },
    {
      op: "cure_poison",
      immunityTicks: 360, // WIKI (Sanfew serum): "6 minutes of immunity to poison"
    },
  ]),
  ...createSteppedDoseConsumableEntries(3024, 2, 229, "potion", 3, () => [ // Super restore(4)
    {
      op: "restore_all_stats",
      formula: "super_restore",
    },
    {
      op: "restore_prayer_formula",
      formula: "super_restore",
    },
  ]),
  ...createSteppedDoseConsumableEntries(6685, 2, 229, "potion", 3, () => [ // Saradomin brew(4)
    {
      op: "overheal_formula",
      scaleStat: "hitpoints",
      percent: 0.15,
      flat: 2,
    },
    {
      op: "boost_formula",
      stat: "defence",
      scaleStat: "defence",
      percent: 0.2,
      flat: 2,
    },
    {
      op: "drain_formula",
      stat: "attack",
      percent: 0.1,
      flat: 2,
    },
    {
      op: "drain_formula",
      stat: "strength",
      percent: 0.1,
      flat: 2,
    },
    {
      op: "drain_formula",
      stat: "magic",
      percent: 0.1,
      flat: 2,
    },
    {
      op: "drain_formula",
      stat: "ranged",
      percent: 0.1,
      flat: 2,
    },
  ]),
  ...createSteppedDoseConsumableEntries(12695, 2, 229, "potion", 3, createSuperCombatBoostEffects), // Super combat potion(4)
  ...withMinHpToUse(
    createDosedConsumableEntries([23685, 23688, 23691, 23694], 229, "potion", 3, () => [ // Divine super combat potion(4)
      ...createSuperCombatBoostEffects(),
      {
        op: "self_damage",
        amount: 10,
      },
      {
        op: "divine_decay_lock",
        stats: ["attack", "strength", "defence"],
        durationTicks: 500,
      },
    ]),
    11,
    divinePotionMinHpMessage,
  ),
  ...createDosedConsumableEntries([2444, 169, 171, 173], 229, "potion", 3, createRangingBoostEffects), // Ranging potion(4)
  ...withMinHpToUse(
    createDosedConsumableEntries([23733, 23736, 23739, 23742], 229, "potion", 3, () => [ // Divine ranging potion(4)
      {
        op: "boost_formula",
        stat: "ranged",
        scaleStat: "ranged",
        percent: 0.1,
        flat: 4,
      },
      {
        op: "self_damage",
        amount: 10,
      },
      {
        op: "divine_decay_lock",
        stats: ["ranged"],
        durationTicks: 500,
      },
    ]),
    11,
    divinePotionMinHpMessage,
  ),
  ...createSteppedDoseConsumableEntries(27629, 3, 229, "potion", 3, () => [ // Forgotten brew(4)
    {
      op: "boost_formula",
      stat: "magic",
      scaleStat: "magic",
      percent: 0.08,
      flat: 3,
    },
    {
      op: "restore_prayer_formula",
      formula: "forgotten_brew",
      // WIKI (Forgotten brew): "with the ability to restore up to 5% over the
      // player's base Prayer level"; rounded down (inferred), 103 at 99.
      overBasePercent: 0.05,
    },
    {
      op: "drain_formula",
      stat: "attack",
      percent: 0.1,
      flat: 2,
    },
    {
      op: "drain_formula",
      stat: "strength",
      percent: 0.1,
      flat: 2,
    },
    {
      op: "drain_formula",
      stat: "defence",
      percent: 0.1,
      flat: 2,
    },
  ]),
  ...createSteppedDoseConsumableEntries(4417, 2, 1980, "potion", 3, () => [ // Guthix rest(4)
    {
      op: "overheal",
      amount: 5,
    },
    {
      op: "restore_run",
      amount: 500,
    },
    {
      op: "reduce_poison",
      amount: 1,
    },
  ]),
  ...createSteppedDoseConsumableEntries(5952, 2, 229, "potion", 3, () => [ // Antidote++(4)
    {
      op: "cure_poison",
      immunityTicks: 1200,
    },
  ]),
  // The anti-venoms cure venom outright and keep it off while the poison
  // value is below -38 (SimulationEngine.js, VENOM_IMMUNITY_THRESHOLD).
  // WIKI (Poison, Venom): 12.3 minutes of poison immunity (41 pulses), and 36
  // to 54 seconds of venom immunity.
  ...createSteppedDoseConsumableEntries(12905, 2, 229, "potion", 3, () => [ // Anti-venom(4)
    {
      op: "cure_poison",
      immunityTicks: 1230,
      curesVenom: true,
    },
  ]),
  // WIKI: 15 minutes of poison immunity (50 pulses), 216 seconds of venom immunity.
  ...createSteppedDoseConsumableEntries(12913, 2, 229, "potion", 3, () => [ // Anti-venom+(4)
    {
      op: "cure_poison",
      immunityTicks: 1500,
      curesVenom: true,
    },
  ]),
  // OBS (Araxxor, 4 kills): a dose sets the poison value to -59; WIKI: 17.7
  // minutes of poison immunity, 378 seconds of venom immunity.
  ...createSteppedDoseConsumableEntries(29824, 3, 229, "potion", 3, () => [ // Extended anti-venom+(4)
    {
      op: "cure_poison",
      immunityTicks: 1770,
      curesVenom: true,
    },
  ]),
  // Antifire potions (WIKI: Antifire potion, Extended antifire, Super antifire
  // potion, Extended super antifire): protection from dragonfire for a time,
  // as a timed effect a fight reads (getDragonfireProtection). WIKI: 6 and 12
  // minutes of antifire, 3 and 6 of super antifire. Item ids: the game's (the
  // wiki's item list); the antifires step by 2, the super antifires by 3.
  ...createSteppedDoseConsumableEntries(2452, 2, 229, "potion", 3, () => [ // Antifire potion(4)
    {
      op: "apply_timed_effect",
      effectType: "antifire",
      durationTicks: 600,
    },
  ]),
  ...createSteppedDoseConsumableEntries(11951, 2, 229, "potion", 3, () => [ // Extended antifire(4)
    {
      op: "apply_timed_effect",
      effectType: "antifire",
      durationTicks: 1200,
    },
  ]),
  ...createSteppedDoseConsumableEntries(21978, 3, 229, "potion", 3, () => [ // Super antifire potion(4)
    {
      op: "apply_timed_effect",
      effectType: "super_antifire",
      durationTicks: 300,
    },
  ]),
  ...createSteppedDoseConsumableEntries(22209, 3, 229, "potion", 3, () => [ // Extended super antifire(4)
    {
      op: "apply_timed_effect",
      effectType: "super_antifire",
      durationTicks: 600,
    },
  ]),
  ...createSteppedDoseConsumableEntries(31638, 3, 229, "potion", 3, () => [ // Extended stamina potion(4)
    {
      op: "restore_run",
      amount: 4000,
    },
    {
      op: "apply_timed_effect",
      effectType: "stamina",
      durationTicks: 400,
    },
  ]),
  ...createSteppedDoseConsumableEntries(31614, 3, 229, "potion", 3, () => [ // Extreme energy potion(4)
    {
      op: "restore_run",
      amount: 4000, // WIKI (Extreme energy potion): "40% of the player's run energy per dose"
    },
  ]),
  ...withPlayerGraphic(
    createSteppedDoseConsumableEntries(30875, 3, 229, "potion", 3, () => [ // Surge potion(4)
      {
        op: "surge",
        percent: 25,
      },
    ]),
    3232,
  ),
  ...createDosedConsumableEntries([2434, 139, 141, 143], 229, "potion", 3, () => [ // Prayer potion(4)
    {
      op: "restore_prayer_formula",
      formula: "prayer_potion",
    },
  ]),
  29183: { // Snowy knight mix (2)
    track: "potion",
    delayTicks: 3,
    consume: {
      type: "replace",
      withId: 29201,
    },
    effects: [
      {
        op: "heal",
        amount: 8,
      },
    ],
  },
  29201: { // Snowy knight mix (1)
    track: "potion",
    delayTicks: 3,
    consume: {
      type: "remove",
    },
    effects: [
      {
        op: "heal",
        amount: 8,
      },
    ],
  },
  229: {
    track: "potion",
    delayTicks: 0,
    consume: {
      type: "none",
    },
    effects: [],
  },
  22081: { // Locator orb
    // WIKI (Locator orb): its line on use.
    useMessage: "The locator orb is unstable and hurts you as you use it.",
    consume: {
      type: "none",
    },
    effects: [
      {
        op: "self_damage",
        amount: 10,
      },
    ],
  },
  7510: { // Dwarven rock cake
    consume: {
      type: "none",
    },
    effects: [
      {
        op: "self_damage",
        amount: 1,
      },
    ],
    minHpToUse: 3,
  },
};
var rockCakeGuzzleConsumable = {
  consume: {
    type: "none",
  },
  effects: [
    {
      op: "self_damage_formula",
      percent: 0.1,
      flat: 1,
    },
  ],
};
function getConsumableDefinition(itemId, option = "default") {
  switch (option) {
    case "default":
      return consumableDefinitionByItemId[itemId];
    case "guzzle":
      if (7510 === itemId) { // Dwarven rock cake
        return rockCakeGuzzleConsumable;
      } else {
        return undefined;
      }
    default:
      // An option this table has no case for (an item's own action, as the
      // Blackstone fragment's "Activate") uses nothing here. It came back as the
      // option itself, which the callers took for a definition.
      return undefined;
  }
}
var prepotEffectOpSet = new Set([
  "boost_formula",
  "divine_decay_lock",
  "saturated_heart",
  "apply_timed_effect",
  "cure_poison",
]);
// An effect of another op is drunk before the fight when it says so (`prepot: true`: an overload's timer, not its hits).
function isPrepotEffect(effect) {
  return prepotEffectOpSet.has(effect.op) || effect.prepot === true;
}
function filterPrepotEffects(effects) {
  return effects.filter(isPrepotEffect);
}
function hasPrepotEffect(consumableDefinition) {
  return consumableDefinition.effects.some(isPrepotEffect);
}
function boostStatLevel(maxLevel, currentLevel, boostAmount) {
  return Math.max(currentLevel, Math.min(currentLevel + boostAmount, maxLevel + boostAmount));
}
function drainStatLevel(currentLevel, drainAmount) {
  return Math.max(0, currentLevel - drainAmount);
}
function restoreStatLevel(maxLevel, currentLevel, restoreAmount) {
  if (currentLevel < maxLevel) {
    return Math.min(maxLevel, currentLevel + restoreAmount);
  } else {
    return currentLevel;
  }
}
function withStatCurrentLevel(stats, statName, newLevel) {
  if (stats[statName].current === newLevel) {
    return stats;
  }
  const updatedStats = cloneStats(stats);
  updatedStats[statName] = {
    ...updatedStats[statName],
    current: newLevel,
  };
  return updatedStats;
}
function withStatDecayLocks(statDecayLocks, statNames, decayLock) {
  const updatedLocks = {
    ...statDecayLocks,
  };
  for (const statName of statNames) {
    updatedLocks[statName] = decayLock;
  }
  return updatedLocks;
}
function isDecayLockableStat(statName) {
  return combatStatNames.includes(statName);
}
function getHpRegenIntervalTicks(rapidHealActive) {
  if (rapidHealActive) {
    return 50;
  } else {
    return 100;
  }
}
var consumableTrackBlockers = {
  food: ["potion", "combo_food"],
  potion: ["combo_food"],
  combo_food: [],
};
function applyItemConsumption(inventory, inventoryIndex, consumeRule) {
  const updatedInventory = [...inventory];
  const itemRef = updatedInventory[inventoryIndex];
  switch (consumeRule.type) {
    case "remove":
      updatedInventory[inventoryIndex] = null;
      break;
    case "replace":
      updatedInventory[inventoryIndex] = {
        id: consumeRule.withId,
      };
      break;
    case "none":
      break;
    case "decrement": {
      if (itemRef === null) {
        break;
      }
      const quantity = itemRef.quantity ?? 1;
      updatedInventory[inventoryIndex] =
        quantity > 1
          ? {
              id: itemRef.id,
              quantity: quantity - 1,
            }
          : null;
      break;
    }
  }
  return updatedInventory;
}
function isCooldownTrackReady(cooldownTracks, track, tick) {
  if (tick < cooldownTracks[track]) {
    return false;
  }
  for (const blockingTrack of consumableTrackBlockers[track]) {
    if (tick < cooldownTracks[blockingTrack]) {
      return false;
    }
  }
  return true;
}
function withCooldownTrackDelay(cooldownTracks, track, tick, delayTicks) {
  const readyTick = tick + delayTicks;
  const currentReadyTick = cooldownTracks[track];
  return {
    ...cooldownTracks,
    [track]: Math.max(currentReadyTick, readyTick),
  };
}
function isSurgeEffectBlocked(effects, playerState) {
  return effects.some(
    (effect) =>
      effect.op === "surge" &&
      (playerState.combatTimers.surgePotionCooldownTicks > 0 ||
        playerState.specialAttack.energy >= 100),
  );
}
var VENOM_VARP_BASE = 1000000;
// A cure that ends poison and turns venom into poison, with no immunity after (the delayed heal of the moonlight
// antelope; inferred: the wiki names no immunity).
function cureOrReduceVenom(poisonState) {
  if (poisonState.poisonVarp >= VENOM_VARP_BASE) {
    return { ...poisonState, poisonVarp: venomVarpToPoisonVarp(poisonState.poisonVarp) };
  }
  return poisonState.poisonVarp > 0 ? { ...poisonState, poisonVarp: 0 } : poisonState;
}
function venomVarpToPoisonVarp(poisonVarp) {
  return (
    (function (venomVarp) {
      return Math.min((venomVarp - 999997) * 2, 20);
    })(poisonVarp) * 5
  );
}
function addPlayerHpCapped(playerState, healAmount, hpCap) {
  return {
    ...playerState,
    playerHP: Math.min(hpCap, playerState.playerHP + healAmount),
  };
}
function scalePercentPlusFlat(baseAmount, percent, flat) {
  return Math.floor(baseAmount * percent) + flat;
}
function scaleByOptionalMultiplier(amount, multiplier) {
  if (multiplier === undefined) {
    return amount;
  } else {
    return Math.floor(amount * multiplier);
  }
}
function applyNonLethalSelfDamage(playerState, damage) {
  const remainingHp = Math.max(1, playerState.playerHP - damage);
  return {
    ...playerState,
    playerHP: remainingHp,
  };
}
function applyHeal(playerState, healAmount) {
  const healedHp = Math.min(playerState.maxHP, playerState.playerHP + healAmount);
  return {
    ...playerState,
    playerHP: Math.max(playerState.playerHP, healedHp),
  };
}
function applyHealFormula(playerState, baseAmount, scaleStat, healingMultiplier, blockOverheal) {
  const scaleStatName = scaleStat ?? "hitpoints";
  const maxLevel = playerState.stats[scaleStatName].max;
  const formulaAmount =
    Math.floor(maxLevel / 10) +
    Math.floor(maxLevel / 25) * 2 +
    Math.floor(maxLevel / 93) * 5 +
    2;
  const healAmount = scaleByOptionalMultiplier(Math.max(formulaAmount, baseAmount), healingMultiplier);
  const hpCap = blockOverheal ? playerState.maxHP : playerState.maxHP + healAmount;
  const healedHp = Math.min(hpCap, playerState.playerHP + healAmount);
  return {
    ...playerState,
    playerHP: healedHp,
  };
}
function applyDelayedHeal(playerState, healAmount, delayTicks, group, curesPoison, restoresRun) {
  const keptEffects = group
    ? playerState.activeEffects.filter((activeEffect) => activeEffect.data?.group !== group)
    : playerState.activeEffects;
  const delayedHealEffect = {
    id: "delayed_heal_" + playerState.currentTick + "_" + healAmount + "_" + delayTicks,
    type: "delayed_heal",
    ticksRemaining: delayTicks,
    tickDuration: delayTicks,
    startedTick: playerState.currentTick,
    data: {
      amount: healAmount,
      group: group,
      ...(curesPoison ? { curesPoison: true } : {}),
      ...(restoresRun ? { restoresRun } : {}),
    },
  };
  return {
    ...playerState,
    activeEffects: [...keptEffects, delayedHealEffect],
  };
}
function applyBoostFormula(playerState, statName, boostAmount) {
  const stat = playerState.stats[statName];
  return {
    ...playerState,
    stats: withStatCurrentLevel(playerState.stats, statName, boostStatLevel(stat.max, stat.current, boostAmount)),
  };
}
function applyDrainFormula(playerState, statName, drainAmount) {
  return {
    ...playerState,
    stats: withStatCurrentLevel(playerState.stats, statName, drainStatLevel(playerState.stats[statName].current, drainAmount)),
  };
}
function applyRestorePrayerFormula(playerState, restoreAmount, overBasePercent = 0) {
  // Points raised beyond the level (a special attack can) are not lowered.
  const cap = playerState.prayerState.maxPoints + Math.floor(playerState.stats.prayer.max * overBasePercent);
  const restoredPoints = Math.max(
    playerState.prayerState.points,
    Math.min(cap, playerState.prayerState.points + restoreAmount),
  );
  return {
    ...playerState,
    prayerState: {
      ...playerState.prayerState,
      points: restoredPoints,
    },
  };
}
function applyRestoreAllStats(playerState, formula) {
  const { percent: percent, flat: flat } = STAT_RESTORE_FORMULAS[formula];
  let stats = playerState.stats;
  for (const statName of decayingStatNames) {
    const { current: current, max: maxLevel } = stats[statName];
    stats = withStatCurrentLevel(stats, statName, restoreStatLevel(maxLevel, current, scalePercentPlusFlat(maxLevel, percent, flat)));
  }
  return {
    ...playerState,
    stats: stats,
  };
}
function applyRestoreRun(playerState, runEnergyAmount) {
  return {
    ...playerState,
    runEnergy: {
      energy: Math.min(10000, playerState.runEnergy.energy + runEnergyAmount),
    },
  };
}
function applyCurePoison(playerState, immunityTicks) {
  const immunityCycles = Math.ceil(immunityTicks / 30);
  return {
    ...playerState,
    poisonState: {
      ...playerState.poisonState,
      poisonVarp: -immunityCycles,
      poisonTickCounter: 30,
      startedTick: playerState.currentTick,
    },
  };
}
function applyReducePoison(playerState, reduceAmount) {
  const { poisonVarp: poisonVarp } = playerState.poisonState;
  if (poisonVarp < 0 || 0 === poisonVarp) {
    return playerState;
  }
  const reducedPoisonVarp =
    poisonVarp >= VENOM_VARP_BASE
      ? Math.max(0, venomVarpToPoisonVarp(poisonVarp) - reduceAmount)
      : Math.max(0, poisonVarp - reduceAmount);
  return {
    ...playerState,
    poisonState: {
      ...playerState.poisonState,
      poisonVarp: reducedPoisonVarp,
    },
  };
}
function applySaturatedHeart(playerState) {
  if (playerState.combatTimers.saturatedHeartCooldownTicks > 0) {
    return playerState;
  }
  const magic = playerState.stats.magic;
  return {
    ...playerState,
    stats: withStatCurrentLevel(
      playerState.stats,
      "magic",
      boostStatLevel(magic.max, magic.current, scalePercentPlusFlat(magic.max, 0.1, 4)),
    ),
    combatTimers: {
      ...playerState.combatTimers,
      saturatedHeartCooldownTicks: 500,
      statDecayLocks: withStatDecayLocks(playerState.combatTimers.statDecayLocks, ["magic"], {
        ticksRemaining: 500,
        source: "saturated_heart",
      }),
    },
  };
}
function applyTimedEffect(playerState, effectType, durationTicks, ringExtended = false) {
  const timedEffect = {
    id: effectType + "_" + playerState.currentTick,
    type: effectType,
    ticksRemaining: durationTicks,
    tickDuration: durationTicks,
    startedTick: playerState.currentTick,
    ...(ringExtended
      ? {
          ringExtended: true,
        }
      : {}),
  };
  const keptEffects = playerState.activeEffects.filter((activeEffect) => activeEffect.type !== effectType);
  return {
    ...playerState,
    activeEffects: [...keptEffects, timedEffect],
  };
}
// A potion that acts over time (an overload, a prayer enhance): an active effect of the player's that applies other
// effects on ticks after the drink and others at its end (the engine's tickActiveEffects; getDuePulsedEffects). Each
// pulse is due `count` times, `everyTicks` apart from `firstTick` after the drink. A count may be a share of a level
// ({ scaleStat, percent, flat }); with `spreadOverTicks` in place of `everyTicks`, the pulses are that many ticks
// divided by the count apart, the first one interval after the drink. It lasts `durationTicks`, or to its last pulse.
// A second of the same type replaces it, without its end (a potion that refuses to be drunk while it runs says so:
// `refusedWhileEffect`). A death ends it, without its end too. Besides effects on the player's state, a pulse may
// show him do something: `player_animation` (an animation and a spot animation on him, as the engine's events).
function applyPulsedEffect(playerState, effect) {
  const pulses = effect.pulses.map((pulse) => {
    const count =
      typeof pulse.count === "number"
        ? pulse.count
        : scalePercentPlusFlat(playerState.stats[pulse.count.scaleStat].max, pulse.count.percent, pulse.count.flat);
    const everyTicks = pulse.everyTicks ?? Math.floor(pulse.spreadOverTicks / count);
    return { firstTick: pulse.firstTick ?? everyTicks, everyTicks: everyTicks, count: count, effects: pulse.effects };
  });
  const durationTicks = effect.durationTicks ?? Math.max(...pulses.map((pulse) => pulse.firstTick + (pulse.count - 1) * pulse.everyTicks));
  const pulsedEffect = {
    id: effect.effectType + "_" + playerState.currentTick,
    type: effect.effectType,
    ticksRemaining: durationTicks,
    tickDuration: durationTicks,
    startedTick: playerState.currentTick,
    data: { pulses: pulses, endEffects: effect.endEffects ?? [] },
  };
  return {
    ...playerState,
    activeEffects: [...playerState.activeEffects.filter((activeEffect) => activeEffect.type !== effect.effectType), pulsedEffect],
  };
}
// The effects a pulsed effect applies `elapsedTicks` after it started; at its end, its end effects after them.
function getDuePulsedEffects(activeEffect, elapsedTicks) {
  if (!activeEffect.data?.pulses) {
    return [];
  }
  const due = activeEffect.data.pulses.flatMap((pulse) => {
    const sinceFirst = elapsedTicks - pulse.firstTick;
    return sinceFirst >= 0 && sinceFirst % pulse.everyTicks === 0 && sinceFirst / pulse.everyTicks < pulse.count ? pulse.effects : [];
  });
  return elapsedTicks >= activeEffect.tickDuration ? [...due, ...activeEffect.data.endEffects] : due;
}
function isPulsedEffect(activeEffect) {
  return activeEffect.data?.pulses !== undefined;
}
// A consumable not used while an effect of a type runs (`refusedWhileEffect`: an overload while one runs).
function isRefusedByActiveEffect(consumableDefinition, activeEffects) {
  const effectType = consumableDefinition.refusedWhileEffect;
  return effectType !== undefined && activeEffects.some((activeEffect) => activeEffect.type === effectType);
}
function applyConsumableEffect(effect, playerState, effectModifiers) {
  switch (effect.op) {
    case "heal":
      return applyHeal(playerState, scaleByOptionalMultiplier(effect.amount, effectModifiers?.healing));
    case "heal_formula":
      return applyHealFormula(playerState, effect.baseAmount, effect.scaleStat, effectModifiers?.healing, effectModifiers?.blockOverheal);
    case "overheal": {
      const healAmount = scaleByOptionalMultiplier(effect.amount, effectModifiers?.healing);
      return addPlayerHpCapped(playerState, healAmount, effectModifiers?.blockOverheal ? playerState.maxHP : playerState.maxHP + healAmount);
    }
    case "overheal_formula": {
      const healAmount = scaleByOptionalMultiplier(
        scalePercentPlusFlat(playerState.stats[effect.scaleStat].max, effect.percent, effect.flat),
        effectModifiers?.healing,
      );
      return addPlayerHpCapped(playerState, healAmount, effectModifiers?.blockOverheal ? playerState.maxHP : playerState.maxHP + healAmount);
    }
    case "delayed_heal":
      return applyDelayedHeal(playerState, scaleByOptionalMultiplier(effect.amount, effectModifiers?.healing), effect.delayTicks, effect.group, effect.curesPoison, effect.restoresRun);
    case "boost_formula":
      return applyBoostFormula(playerState, effect.stat, scalePercentPlusFlat(playerState.stats[effect.scaleStat].max, effect.percent, effect.flat));
    case "divine_decay_lock":
      return {
        ...playerState,
        combatTimers: {
          ...playerState.combatTimers,
          statDecayLocks: withStatDecayLocks(playerState.combatTimers.statDecayLocks, effect.stats, {
            ticksRemaining: effect.durationTicks,
            source: "divine",
          }),
        },
      };
    case "drain_formula":
      return applyDrainFormula(playerState, effect.stat, scalePercentPlusFlat(playerState.stats[effect.stat].current, effect.percent, effect.flat));
    case "restore_prayer_formula":
      return applyRestorePrayerFormula(
        playerState,
        scaleByOptionalMultiplier(
          computePrayerRestoreAmount(
            effect.formula,
            playerState.stats.prayer.max,
            effectModifiers?.enhancedPrayerRestoration ?? false,
          ),
          effectModifiers?.prayerRestore,
        ),
        effect.overBasePercent,
      );
    case "restore_prayer":
      return applyRestorePrayerFormula(playerState, scaleByOptionalMultiplier(effect.amount, effectModifiers?.prayerRestore));
    case "restore_all_stats":
      return applyRestoreAllStats(playerState, effect.formula);
    case "remove_boost": {
      // A boost's end: each stat above its level goes back to it; a drained one stays.
      let stats = playerState.stats;
      for (const statName of effect.stats) {
        stats = withStatCurrentLevel(stats, statName, Math.min(stats[statName].current, stats[statName].max));
      }
      return stats === playerState.stats ? playerState : { ...playerState, stats: stats };
    }
    case "pulsed_effect":
      return applyPulsedEffect(playerState, effect);
    case "restore_run":
      return applyRestoreRun(playerState, effect.amount);
    case "surge":
      return {
        ...playerState,
        specialAttack: {
          ...playerState.specialAttack,
          energy: Math.min(100, playerState.specialAttack.energy + effect.percent),
        },
        combatTimers: {
          ...playerState.combatTimers,
          surgePotionCooldownTicks: 500,
        },
      };
    case "cure_poison":
      // WIKI (Venom): any antipoison turns venom into poison that starts at
      // the venom's damage; a second dose cures it. An anti-venom cures it.
      if (playerState.poisonState.poisonVarp >= VENOM_VARP_BASE && !effect.curesVenom) {
        return {
          ...playerState,
          poisonState: {
            ...playerState.poisonState,
            poisonVarp: venomVarpToPoisonVarp(playerState.poisonState.poisonVarp),
          },
        };
      }
      return applyCurePoison(playerState, effect.immunityTicks);
    case "reduce_poison":
      return applyReducePoison(playerState, effect.amount);
    case "saturated_heart":
      return applySaturatedHeart(playerState);
    case "apply_timed_effect": {
      const staminaExtendedByRing =
        "stamina" === effect.effectType && true === effectModifiers?.ringOfEnduranceEquipped;
      return applyTimedEffect(playerState, effect.effectType, effect.durationTicks * (staminaExtendedByRing ? 2 : 1), staminaExtendedByRing);
    }
    case "self_damage":
      return applyNonLethalSelfDamage(playerState, effect.amount);
    case "self_damage_formula":
      return applyNonLethalSelfDamage(playerState, scalePercentPlusFlat(playerState.playerHP, effect.percent, effect.flat));
    default:
      return playerState;
  }
}
function syncHitpointsStat(playerState) {
  if (playerState.playerHP === playerState.stats.hitpoints.current) {
    return playerState;
  }
  const updatedStats = cloneStats(playerState.stats);
  updatedStats.hitpoints = {
    ...updatedStats.hitpoints,
    current: playerState.playerHP,
  };
  return {
    ...playerState,
    stats: updatedStats,
  };
}
function applyConsumableEffects(effects, playerState, effectModifiers) {
  let newState = playerState;
  const doublesRunRestore =
    effectModifiers?.ringOfEnduranceEquipped &&
    effects.some(
      (effect) => effect.op === "apply_timed_effect" && effect.effectType === "stamina",
    );
  for (const effect of effects) {
    newState = applyConsumableEffect(
      doublesRunRestore && "restore_run" === effect.op
        ? {
            ...effect,
            amount: 2 * effect.amount,
          }
        : effect,
      newState,
      effectModifiers,
    );
  }
  return syncHitpointsStat(newState);
}
// The dragonfire protection the player's potions give now: "super" (a super
// antifire), "antifire" or "none". A super antifire and an antifire can both
// run; the super's is what counts (WIKI: dragonfire).
function getDragonfireProtection(activeEffects) {
  if (activeEffects?.some((effect) => effect.type === "super_antifire")) return "super";
  if (activeEffects?.some((effect) => effect.type === "antifire")) return "antifire";
  return "none";
}
export {
  cureOrReduceVenom,
  getDragonfireProtection,
  ATTACK_DELAY_TICKS_BY_CONSUMABLE_TRACK,
  consumableDefinitionByItemId,
  getConsumableDefinition,
  filterPrepotEffects,
  hasPrepotEffect,
  drainStatLevel,
  withStatCurrentLevel,
  isDecayLockableStat,
  getHpRegenIntervalTicks,
  applyItemConsumption,
  isCooldownTrackReady,
  withCooldownTrackDelay,
  isSurgeEffectBlocked,
  applyConsumableEffects,
  getDuePulsedEffects,
  isPulsedEffect,
  isRefusedByActiveEffect,
};
