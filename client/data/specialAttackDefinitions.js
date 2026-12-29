import { getBaseItemId } from "./itemVariants.js";
import { spotAnimIds } from "./spotAnimIds.js";
var elderMaulSpecial = {
  energyCost: 50,
  defenceStyle: "melee_crush",
  animationId: 11124,
  graphicId: 2804,
  postHitEffects: [
    {
      effect: "drain_defence",
      percent: 35,
    },
  ],
};
var accursedSceptreSpecial = {
  energyCost: 50,
  poweredSpellWeaponId: 27665,
  styleOverride: "magic",
  attackKindOverride: "magic_fire",
  animationId: 9961,
  postHitEffects: [
    {
      effect: "condemn",
    },
  ],
};
var abyssalTentacleSpecial = {
  energyCost: 50,
  animationId: 1658,
  targetGraphic: {
    spotAnimId: 341,
    delayCycles: 0,
    height: 96,
  },
  onFireEffects: [
    {
      effect: "freeze",
      durationTicks: 8,
    },
    {
      effect: "poison",
      severity: 4,
      chancePercent: 50,
    },
  ],
};
var zaryteCrossbowSpecial = {
  energyCost: 75,
  animationId: 9168,
};
// Swarm, the Webweaver bow's special (WIKI: Webweaver bow): "consumes 50% of the player's
// special attack energy" and "hits an enemy four times in succession with doubled accuracy,
// each dealing up to 40%, rounded up, of the player's max hit". The hits are profiles.js
// buildSwarmProfile's; the wiki's per-hit poison chance is unpublished, so the poison is not
// applied (WEAPON_VERIFICATION_LIMITATIONS). CACHE: sequence 9964 HUMAN_SPECIAL01_WEBWEAVER;
// its graphics are the renderer's (rendering.js webweaverSwarmVisuals).
var webweaverSwarmSpecial = {
  energyCost: 50,
  animationId: 9964,
};
// Tonalztics of Ralos, Division (WIKI: Tonalztics of Ralos): 50%, "increases accuracy by 50% and reduces the
// target's Defence level by 1/8 of the target's Magic level upon a successful hit. This effect occurs for each
// individual hit". The accuracy and the two hits are profiles.js buildTonalzticsProfile. The animation and the
// graphic on the player: OBS, 126 of the recorder's 126 charged Divisions, each taking 50% of the energy, in 46
// Fractured Archive and Archive Guardian recordings (issue #370). The uncharged glaive's Division has an animation
// of its own (WIKI) that no recording shows: it is drawn as the charged one (inferred).
var tonalzticsDivision = {
  energyCost: 50,
  animationId: 10914,
  graphicId: 2725,
  postHitEffects: [
    {
      effect: "drain_defence_by_magic",
      divisor: 8,
    },
  ],
};
var specialAttackDefinitionByWeaponId = {
  // Webweaver bow, uncharged and charged: the charged bow is its own item, not a variant.
  27652: webweaverSwarmSpecial,
  27655: webweaverSwarmSpecial,
  28922: tonalzticsDivision,
  28919: tonalzticsDivision,
  // Crimson kisten, Brutal Swing (WIKI: Crimson kisten): 50%, against crush since the 8 July 2026 update. CACHE:
  // sequence 14255 HUMAN_WEAPONS_CRIMSON_KISTEN_SPECIAL, spot animation 3908 VFX_CRIMSON_KISTEN_SPECIAL (on the
  // player: OBS, 178 graphics on the swinging player in 175 Brutal Swings, 46 Fractured Archive and Archive Guardian
  // recordings, issue #369). The damage is profiles.js crimsonKistenSpecialProfile.
  33631: {
    energyCost: 50,
    defenceStyle: "melee_crush",
    animationId: 14255,
    graphicId: 3908,
  },
  29589: {
    energyCost: 50,
    defenceStyle: "melee_stab",
    animationId: 11138,
    graphicId: 2810,
    postHitEffects: [
      {
        effect: "weaken",
      },
    ],
  },
  // Arclight and Darklight, Weaken (WIKI: Arclight, Darklight): 50%, rolled "against an opponent's stab defence";
  // it "lowers the opponent's Strength, Attack, and Defence levels by 5% (10% for demons) of their base level + 1",
  // and "its drain effect only applies to successful hits". CACHE: sequence 2890 DARK_SPEC_PLAYER. Not shown: its
  // graphic.
  19675: {
    energyCost: 50,
    defenceStyle: "melee_stab",
    animationId: 2890,
    postHitEffects: [{ effect: "weaken", demonPercent: 10 }],
  },
  6746: {
    energyCost: 50,
    defenceStyle: "melee_stab",
    animationId: 2890,
    postHitEffects: [{ effect: "weaken", demonPercent: 10 }],
  },
  // Granite hammer, Hammer Blow (WIKI: Granite hammer): 60%, "50% increased accuracy, while guaranteeing 5
  // additional damage ... Even if the special attack misses, the target will still take a minimum of 5 damage". The
  // damage is profiles.js buildHammerBlowProfile. CACHE: spot animation 1450 GRANITE_HAMMER_SA_SPOTANIM;
  // inferred: the warhammer's special animation, 1378 DRAGON_WARHAMMER_SA_PLAYER.
  21742: {
    energyCost: 60,
    animationId: 1378,
    graphicId: 1450,
  },
  // Barrelchest anchor, Sunder (WIKI: Barrelchest anchor): 50%; it "doubles the player's accuracy, increases max
  // damage by 10%, and drains the opponent's combat stats equivalent by 10% of the damage dealt ... in the
  // following order: Defence, Attack, Ranged, then Magic", "10% of the damage *rolled*", one stat: "if Defence is
  // already on 1, it drains Attack, etc." CACHE: sequence 5870 BRAIN_PLAYER_ANCHOR_SPECIAL_ATTACK, spot animation
  // 1027 BRAIN_ANCHOR_SPECIAL_ATTACK_SPOT.
  10887: {
    energyCost: 50,
    animationId: 5870,
    graphicId: 1027,
    postHitEffects: [{ effect: "drain_first_undrained", percentOfDamage: 10, order: ["defence", "attack", "ranged", "magic"] }],
  },
  // Magic longbow and Magic comp bow, Powershot (WIKI: Magic longbow): 35%, "guaranteed to hit the target", its max
  // hit Seercull's own formula (profiles.js). Animation: the bows' own shot, as the other bows here.
  859: {
    energyCost: 35,
    animationId: 426,
  },
  10284: {
    energyCost: 35,
    animationId: 426,
  },
  // Dragon knife, Duality (WIKI: Dragon knife): 25%, "two dragon knives at once, with each knife having its own
  // accuracy and damage rolls", "without an extra increase in accuracy and damage". CACHE: sequences 8291
  // HUMAN_DRAGON_TKNIVES_SPEC and 8292 HUMAN_DRAGON_TKNIVES_SPEC_POISON.
  22804: { energyCost: 25, animationId: 8291 },
  22806: { energyCost: 25, animationId: 8292 },
  22808: { energyCost: 25, animationId: 8292 },
  22810: { energyCost: 25, animationId: 8292 },
  // Dawnbringer, "Pulsate" (oldschool.runescape.wiki/w/Dawnbringer, read 2026-12-01): 35 % of the energy, a
  // magic hit that needs no runes. What it does to Verzik Vitur's shield (75 to 150, never a miss) is her
  // encounter's rule (client/encounters/verzik/). A recording of the game (2026-11-30, five casts): the animation
  // and the effect on the player on the tick of the cast, the hitsplat 2 ticks after.
  22516: {
    energyCost: 35,
    poweredSpellWeaponId: 22516,
    styleOverride: "magic",
    attackKindOverride: "magic_fire",
    attackRange: 10,
    hitDelayTicks: 2,
    animationId: 1167,
    graphicId: 1546,
    targetGraphic: {
      spotAnimId: 1548,
      delayCycles: 0,
      height: 0,
    },
  },
  27665: accursedSceptreSpecial,
  27679: accursedSceptreSpecial,
  27676: accursedSceptreSpecial,
  27291: { energyCost: 75, instantEffect: "tumekensLight" },
  11791: {
    energyCost: 100,
    instantEffect: "powerOfDeath",
  },
  12904: {
    energyCost: 100,
    instantEffect: "powerOfDeath",
  },
  22296: {
    energyCost: 100,
    instantEffect: "powerOfDeath",
  },
  24144: {
    energyCost: 100,
    instantEffect: "powerOfDeath",
  },
  12006: abyssalTentacleSpecial,
  26484: abyssalTentacleSpecial,
  13652: {
    defenceStyle: "melee_slash",
    energyCost: 50,
    isMultiHit: true,
    animationId: 7514,
    graphicId: 1171,
  },
  20784: {
    defenceStyle: "melee_slash",
    energyCost: 50,
    isMultiHit: true,
    animationId: 7514,
    graphicId: 1171,
  },
  11806: {
    defenceStyle: "melee_slash",
    energyCost: 50,
    animationId: 7640,
    graphicId: 1209,
    postHitEffects: [
      {
        effect: "heal_hp",
        percentOfDamage: 50,
      },
      {
        effect: "restore_prayer",
        percentOfDamage: 25,
      },
    ],
  },
  20372: {
    defenceStyle: "melee_slash",
    energyCost: 50,
    animationId: 7640,
    graphicId: 1209,
    postHitEffects: [
      {
        effect: "heal_hp",
        percentOfDamage: 50,
      },
      {
        effect: "restore_prayer",
        percentOfDamage: 25,
      },
    ],
  },
  11804: {
    defenceStyle: "melee_slash",
    energyCost: 50,
    animationId: 7642,
    postHitEffects: [
      {
        effect: "drain_defence",
        flat: true,
      },
    ],
  },
  20370: {
    defenceStyle: "melee_slash",
    energyCost: 50,
    animationId: 7642,
    postHitEffects: [
      {
        effect: "drain_defence",
        flat: true,
      },
    ],
  },
  11802: {
    defenceStyle: "melee_slash",
    energyCost: 50,
    animationId: 7644,
    graphicId: 1211,
  },
  20368: {
    defenceStyle: "melee_slash",
    energyCost: 50,
    animationId: 7644,
    graphicId: 1211,
  },
  11808: {
    defenceStyle: "melee_slash",
    energyCost: 50,
    animationId: 7638,
    graphicId: 1210,
    postHitEffects: [
      {
        effect: "freeze",
        durationTicks: 32,
      },
    ],
  },
  20374: {
    defenceStyle: "melee_slash",
    energyCost: 50,
    animationId: 7638,
    graphicId: 1210,
    postHitEffects: [
      {
        effect: "freeze",
        durationTicks: 32,
      },
    ],
  },
  13576: {
    defenceStyle: "melee_crush",
    energyCost: 50,
    animationId: 1378,
    graphicId: 1292,
    postHitEffects: [
      {
        effect: "drain_defence",
        percent: 30,
      },
    ],
  },
  // The Rondache, Shield Slam (WIKI: Rondache): the shield's own special, "barehanded or with any one-handed
  // weapon", from melee range, needing 10 charges and using "no special attack energy". It rolls against crush.
  // Its damage and accuracy are the profile's (profiles.js), its charges engine/rondache.js's.
  // TFA_HUMAN_RONDACHE_SPECIAL and VFX_TFA_RONDACHE_SPECIAL (CACHE: sequence and spot animation names).
  34719: {
    energyCost: 0,
    formulaStyleOverride: "melee_crush",
    defenceStyle: "melee_crush",
    styleOverride: "melee",
    attackKindOverride: "melee_crush",
    attackRange: 1,
    minimumRondacheCharges: 10,
    excludedTargetAttribute: "flying", // "Cannot be used against flying enemies" (WIKI: Rondache)
    animationId: 15108,
    graphicId: 4422,
  },
  // Zorya's tome, Zorya's flow (WIKI: Zorya's tome): 50%. Its accuracy and damage, and the attacks it speeds up
  // after it, are the profile's and launch.js's. It does not get Longrange's 2 more tiles (WIKI, "Known bugs"): 7.
  // TFA_HUMAN_ZORYA_TOME_SPECIAL_ATTACK and VFX_ZORYA_TOME_SPEC_SPOTANIM (CACHE: sequence and spot animation names).
  34725: {
    energyCost: 50,
    attackRange: 7,
    animationId: 15140,
    graphicId: 4432,
  },
  31113: {
    energyCost: 50,
    animationId: 12394,
    graphicId: 3364,
    attackSpeedOverride: 5,
    postHitEffects: [
      {
        effect: "drain_magic",
        base: 0,
        percentOfDamage: 100,
      },
    ],
  },
  29594: {
    energyCost: 25,
    styleOverride: "magic",
    onKillEffect: {
      refundSpecEnergy: 25,
      reduceAttackDelayTicks: 3,
      targetGraphicBySize: [
        spotAnimIds.VFX_IGNITE_STAFF_01_1X1,
        spotAnimIds.VFX_IGNITE_STAFF_01_2X2,
        spotAnimIds.VFX_IGNITE_STAFF_01_3X3,
      ],
    },
  },
  27690: {
    energyCost: 50,
    styleOverride: "magic",
    attackKindOverride: "magic_fire",
    guaranteedHit: true,
    animationId: 11275,
    graphicId: 2834,
    targetGraphic: {
      spotAnimId: 2363,
      delayCycles: 0,
      height: 0,
    },
  },
  29591: {
    energyCost: 25,
    targetAttribute: "demon",
    animationId: 11133,
    graphicId: 2806,
    targetGraphic: {
      spotAnimId: 2808,
      delayCycles: "projectile_arrival",
      height: 0,
    },
    hitDelayTicks: 3,
    onFireEffects: [
      {
        effect: "bind",
        delayTicks: 2,
        durationTicks: 21,
      },
      {
        effect: "burn",
        firstPulseDelayTicks: 3,
        pulses: 6,
        severity: "normal",
      },
    ],
  },
  29577: {
    energyCost: 35,
    isMultiHit: true,
    animationId: 11140,
    graphicId: 2814,
    postHitEffects: [
      {
        effect: "burn",
        pulses: 10,
        severity: "normal",
        chancePercentByBranch: [15, 30, 45],
      },
    ],
  },
  11785: {
    energyCost: 50,
    animationId: 7552,
  },
  // Zaryte crossbow, Evoke: 75% (WIKI, and OBS: energy 1000 -> 250 on the
  // shot); animation 9168, the crossbow's ordinary shot (OBS: all 18 Evokes of
  // two players in 12 recorded Nex kills, 2026). tsps had 9166 from an older
  // rsprox transcript; no recorded Evoke plays it.
  26374: zaryteCrossbowSpecial,
  27186: zaryteCrossbowSpecial,
  12926: {
    energyCost: 50,
    animationId: 5061,
    launchHeal: {
      percentOfDamage: 50,
      minimumHeal: 0,
    },
  },
  // Dragon dagger, Puncture: 25% (WIKI: Special attacks). Abyssal dagger, Abyssal Puncture: 25% (WIKI: Abyssal
  // dagger). An entry without energyCost costs 50 (launch.js).
  1215: {
    energyCost: 25,
    defenceStyle: "melee_slash",
    animationId: 1062,
  },
  1231: {
    energyCost: 25,
    defenceStyle: "melee_slash",
    animationId: 1062,
  },
  5680: {
    energyCost: 25,
    defenceStyle: "melee_slash",
    animationId: 1062,
  },
  5698: {
    energyCost: 25,
    defenceStyle: "melee_slash",
    animationId: 1062,
  },
  13265: {
    energyCost: 25,
    defenceStyle: "melee_slash",
    animationId: 3300,
  },
  13267: {
    energyCost: 25,
    defenceStyle: "melee_slash",
    animationId: 3300,
  },
  13269: {
    energyCost: 25,
    defenceStyle: "melee_slash",
    animationId: 3300,
  },
  13271: {
    energyCost: 25,
    defenceStyle: "melee_slash",
    animationId: 3300,
  },
  // Dragon longsword, Cleave: 25%, against slash (WIKI)
  1305: {
    defenceStyle: "melee_slash",
    energyCost: 25,
    animationId: 1058,
  },
  // Dragon sword (the wiki's Dragon shortsword), Wild Stab: 40% (WIKI). Protect from Melee is not ignored here.
  21009: {
    defenceStyle: "melee_stab",
    energyCost: 40,
    animationId: 7515,
  },
  4587: {
    energyCost: 55,
    defenceStyle: "melee_slash",
    animationId: 1872,
  },
  // Arkan blade, "Flames of Ralos" (oldschool.runescape.wiki/w/Arkan_blade,
  // read 2026-11-23): 30 % of the energy; one hit, rolled against slash
  // defence, with accuracy and damage raised by half (playerAttack/profiles.js);
  // a hit burns the target for 10 damage over 40 ticks, a strong burn. The
  // wiki has no ids: the animation and the effect on the player are the
  // cache's vmq4_arkan_blade_special and vmq4_arkan_blade_special_spotanim.
  30955: {
    energyCost: 30,
    defenceStyle: "melee_slash",
    animationId: 12297,
    graphicId: 3336,
    postHitEffects: [
      {
        effect: "burn",
        pulses: 10,
        severity: "strong",
      },
    ],
  },
  // Eldritch nightmare staff, "Invocate"
  // (oldschool.runescape.wiki/w/Eldritch_Nightmare_staff, read 2026-11-23): 55 %
  // of the energy; a magic hit that needs no runes, with a base max hit by
  // the Magic level (engine/weapons.js), cast from 10 tiles; it restores
  // prayer points by half the damage rolled, beyond the player's level too,
  // up to 120. A recording of the game (2026-11-23, four casts) has the rest: the hitsplat and the prayer come
  // 3 ticks after the animation; the animation and the two effects, one on
  // the player and one on the target, start on the tick of the cast; a hit
  // that the target's 48 hitpoints cut short restored 28.
  // Volatile nightmare staff, Immolate (WIKI: Volatile nightmare staff): 55%; a magic hit that needs no runes, with
  // 50% more accuracy (profiles.js) and a base max hit by the Magic level (engine/weapons.js), cast from 10 tiles.
  // inferred: its hit 2 ticks after the cast (the wiki's 2019 change log: "hits two ticks after it is cast"), and the
  // Eldritch staff's animation and fire hit; no graphic is named.
  24424: {
    energyCost: 55,
    poweredSpellWeaponId: 24424,
    styleOverride: "magic",
    attackKindOverride: "magic_fire",
    attackRange: 10,
    hitDelayTicks: 2,
    animationId: 8532,
  },
  24425: {
    energyCost: 55,
    poweredSpellWeaponId: 24425,
    styleOverride: "magic",
    attackKindOverride: "magic_fire",
    attackRange: 10,
    hitDelayTicks: 3,
    animationId: 8532,
    graphicId: 1762,
    targetGraphic: {
      spotAnimId: 1761,
      delayCycles: 0,
      height: 0,
    },
    postHitEffects: [
      {
        effect: "restore_prayer",
        percentOfDamage: 50,
        ofRolledDamage: true,
        minimumRestore: 0,
        maximumPoints: 120,
      },
    ],
  },
  // Dragon mace, Shatter: 25% (WIKI)
  1434: {
    defenceStyle: "melee_crush",
    energyCost: 25,
    animationId: 1060,
  },
  // Ancient mace, Favour of the War God (WIKI: Ancient mace): an ordinary crush hit that "hits through Protect from
  // Melee", which NPCs' prayers included (22 October 2025), and recharges the player's prayer by the damage, above
  // the maximum by up to that much.
  11061: {
    defenceStyle: "melee_crush",
    energyCost: 100,
    animationId: 6147,
    ignoresNpcProtectionPrayers: true,
    postHitEffects: [
      {
        effect: "restore_prayer",
        percentOfDamage: 100,
        minimumRestore: 0,
        aboveMaximum: true,
      },
    ],
  },
  // Granite maul, Quick Smash: 60% (WIKI: Granite maul; 50% with the ornate handle). Dragon battleaxe, Rampage, and
  // Ancient mace, Favour of the War God: 100% (WIKI: Special attacks).
  // Quick Smash (WIKI: Granite maul): "deals an instant attack" with no more accuracy, and "does not give the player
  // any attack cooldown" (launch.js, isInstantAttackSpecialReady). Not done: two in one tick, the bar clicked twice.
  4153: {
    energyCost: 60,
    instantAttack: true,
    animationId: 1667,
  },
  12848: {
    energyCost: 60,
    instantAttack: true,
    animationId: 1667,
  },
  // The ornate handle's mauls: 50% (WIKI: Granite maul).
  24225: {
    energyCost: 50,
    instantAttack: true,
    animationId: 1667,
  },
  // Dragon battleaxe, Rampage: no attack, a Strength boost for drains of the other combat levels (specialAttacks.js).
  1377: {
    energyCost: 100,
    instantEffect: "rampage",
    animationId: 1056,
  },
  // Dragon and crystal halberd, Sweep: 30% (WIKI: Special attacks)
  3204: {
    defenceStyle: "melee_slash",
    energyCost: 30,
    animationId: 1203,
  },
  23987: {
    defenceStyle: "melee_slash",
    energyCost: 30,
    animationId: 1203,
  },
  23986: {
    defenceStyle: "melee_slash",
    animationId: 1203,
  },
  // The spears' Shove (WIKI: Dragon spear, Zamorakian spear, Zamorakian hasta): 25%. "If it takes up more than one
  // game tile, it cannot be shoved": the game says "That creature is too large to knock back!" and no energy is used
  // (launch.js). On a one-tile target it stuns for 5 ticks and pushes it back, which this engine does not do yet.
  1249: {
    energyCost: 25,
    animationId: 1064,
    shove: true,
  },
  1263: {
    energyCost: 25,
    animationId: 1064,
    shove: true,
  },
  5716: {
    energyCost: 25,
    animationId: 1064,
    shove: true,
  },
  5730: {
    energyCost: 25,
    animationId: 1064,
    shove: true,
  },
  // The karambwan-poisoned spear is the same weapon (WIKI: Dragon spear lists it as a version).
  3176: {
    energyCost: 25,
    animationId: 1064,
    shove: true,
  },
  11824: {
    energyCost: 25,
    animationId: 1064,
    shove: true,
  },
  11889: {
    energyCost: 25,
    animationId: 1064,
    shove: true,
  },
  4151: {
    energyCost: 50,
    defenceStyle: "melee_slash",
    animationId: 1658,
    targetGraphic: {
      spotAnimId: 341,
      delayCycles: 0,
      height: 96,
    },
  },
  12773: {
    energyCost: 50,
    defenceStyle: "melee_slash",
    animationId: 1658,
    targetGraphic: {
      spotAnimId: 341,
      delayCycles: 0,
      height: 96,
    },
  },
  12774: {
    energyCost: 50,
    defenceStyle: "melee_slash",
    animationId: 1658,
    targetGraphic: {
      spotAnimId: 341,
      delayCycles: 0,
      height: 96,
    },
  },
  26482: {
    energyCost: 50,
    defenceStyle: "melee_slash",
    animationId: 1658,
    targetGraphic: {
      spotAnimId: 341,
      delayCycles: 0,
      height: 96,
    },
  },
  // Saradomin sword, Saradomin's Lightning: 100%, against slash (WIKI)
  11838: {
    defenceStyle: "melee_slash",
    energyCost: 100,
    animationId: 1132,
  },
  // Saradomin's blessed sword, Saradomin's Lightning (WIKI: Saradomin's blessed sword): 65%; its max hit 25% up
  // (profiles.js); it "counts as melee, though it rolls against the target's magical defence".
  12809: {
    defenceStyle: "magic",
    energyCost: 65,
    animationId: 1132,
  },
  13263: {
    animationId: 3299,
    targetGraphic: {
      spotAnimId: 1284,
      delayCycles: 15,
      height: 0,
    },
  },
  21003: elderMaulSpecial,
  27100: elderMaulSpecial,
  // Dinh's bulwark, Shield Bash (WIKI: Dinh's bulwark, Special attacks): 50%, "20% increased accuracy" rolled against
  // crush, no damage modifier (profiles.js). In the Pummel style only. In multicombat it "hits up to 10 enemies" within
  // five tiles of the player, the target twice and the others once (launch.js); each one hit has "their highest
  // offensive stats reduced by 5%", not again by the target's second hit.
  // The graphic on the player: OBS, 3 of 3 Shield Bashes in the same recordings (issue #369).
  21015: {
    energyCost: 50,
    defenceStyle: "melee_crush",
    animationId: 7511,
    graphicId: 1336,
    shieldBash: true,
    postHitEffectsOnFirstHitOnly: true,
    postHitEffects: [
      {
        effect: "drain_highest_offensive",
        percent: 5,
      },
    ],
  },
  // Dark bow and its painted versions, Descent of Darkness / Dragons: 55% (WIKI: Dark bow)
  11235: {
    energyCost: 55,
    animationId: 426,
  },
  12765: {
    energyCost: 55,
    animationId: 426,
  },
  12766: {
    energyCost: 55,
    animationId: 426,
  },
  12767: {
    energyCost: 55,
    animationId: 426,
  },
  12768: {
    energyCost: 55,
    animationId: 426,
  },
  // Magic shortbow, Snapshot: 55%; the (i), 50% (WIKI: Magic shortbow, Magic shortbow (i))
  861: {
    energyCost: 55,
    animationId: 426,
  },
  // Seercull, Soulshot. WIKI: "consumes 100% of the player's special attack
  // energy", "is guaranteed to hit" and "lowers the opponent's Magic level
  // equal to damage dealt", and "will only drain the opponent's Magic level
  // if it is not already reduced". The hit and its damage are the profile's
  // (playerAttack/profiles.js). Animation: the bows' own shot, as the other
  // bows here; its graphics are the renderer's (rendering.js, PD).
  6724: {
    energyCost: 100,
    animationId: 426,
    postHitEffects: [
      {
        effect: "drain_magic",
        base: 0,
        percentOfDamage: 100,
        onlyIfUndrained: true,
      },
    ],
  },
  12788: {
    energyCost: 50,
    animationId: 426,
  },
  // Light and heavy ballista, Concentrated Shot: 65% (WIKI: Heavy ballista)
  19478: {
    energyCost: 65,
    animationId: 7555,
  },
  19481: {
    energyCost: 65,
    animationId: 7555,
  },
  // Dragon crossbow, Annihilate: 60% (WIKI: Dragon crossbow)
  21902: {
    energyCost: 60,
    animationId: 4230,
  },
  26219: {
    defenceStyle: "melee_stab",
    energyCost: 25,
    animationId: 11222,
    graphicId: 2833,
  },
  27246: {
    defenceStyle: "melee_stab",
    energyCost: 25,
    animationId: 11222,
    graphicId: 2833,
  },
  28338: {
    energyCost: 0,
    animationId: 10173,
    graphicId: 2430,
  },
  // No entry for the Blade of Saeldor (23995) or its (c) versions: it has no special attack (WIKI: Blade of
  // Saeldor; one was polled and did not pass). An entry gave it a special button that did nothing.
  // Vesta's longsword and spear, Statius's warhammer and Morrigan's javelin and throwing axe are Bounty Hunter
  // weapons now (WIKI: each item's (bh) page): their specials "cannot be used for PvM or PvP combat activities" outside
  // a few PvP areas, and using one elsewhere only interrupts the player. `pvpOnly`: the special bar is not armed.
  // Vesta's longsword, Feint: 25% (WIKI: Special attacks).
  22613: {
    pvpOnly: true,
    energyCost: 25,
    defenceStyle: "melee_stab",
    animationId: 7515,
  },
  // Statius's warhammer, Smash: 35%, crush (WIKI: Special attacks). The crush entry with animation 1378 was keyed
  // to 22616, Vesta's chainbody, and this one had the longsword's stab (inferred: the two were swapped).
  22622: {
    pvpOnly: true,
    defenceStyle: "melee_crush",
    energyCost: 35,
    animationId: 1378,
  },
  22610: {
    pvpOnly: true,
    animationId: 8184,
  },
  22634: {
    pvpOnly: true,
    animationId: 929,
  },
  22636: {
    pvpOnly: true,
    animationId: 929,
  },
  11920: {
    animationId: 400,
  },
  12797: {
    animationId: 400,
  },
  23677: {
    animationId: 400,
  },
  25376: {
    animationId: 400,
  },
};
// What a version of a weapon draws differently from its base item, whose definition it otherwise shares.
var specialAttackVisualsByVariantId = {
  28688: { animationId: 10656 }, // Blazing blowpipe
  // OBS (46 Fractured Archive and Archive Guardian recordings, other players' specials, issue #369):
  20372: { animationId: 7641 }, // Saradomin godsword (or): 6 of 6, with the plain godsword's graphic 1209
  33335: { graphicId: 4008 }, // Soulreaper axe (o): 41 graphics in 40 specials, the plain axe's animation 10173
  28682: { graphicId: 2623 }, // Dinh's blazing bulwark: 7 of 7
};
function getSpecialAttackDefinition(weaponId) {
  const definition = specialAttackDefinitionByWeaponId[getBaseItemId(weaponId)];
  const visuals = specialAttackVisualsByVariantId[weaponId];
  return definition !== undefined && visuals !== undefined ? { ...definition, ...visuals } : definition;
}
function hasSpecialAttack(weaponId) {
  return getSpecialAttackDefinition(weaponId) !== undefined;
}
// The item whose special attack the player's spec bar uses: the weapon's, or else the Rondache's, the one shield
// with a special of its own (CACHE: of the shields in enum 906, the table of special attacks, only the Rondache has
// a value above 0). A weapon with a special of its own keeps it (inferred). A two-handed weapon leaves no shield.
var RONDACHE_SPECIAL_ID = 34719;
function getEquippedSpecialAttackItemId(equipment) {
  const weapon = equipment?.weapon;
  if (weapon !== undefined && hasSpecialAttack(weapon)) {
    return weapon;
  }
  return equipment?.shield === RONDACHE_SPECIAL_ID ? RONDACHE_SPECIAL_ID : undefined;
}
// Whether the special bar can be armed: there is a special, and it is not one of the Bounty Hunter weapons' (pvpOnly).
function canArmSpecialAttack(equipment) {
  const itemId = getEquippedSpecialAttackItemId(equipment);
  return itemId !== undefined && getSpecialAttackDefinition(itemId)?.pvpOnly !== true;
}
export { getSpecialAttackDefinition, hasSpecialAttack, getEquippedSpecialAttackItemId, canArmSpecialAttack };
