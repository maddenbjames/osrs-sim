// The example scenarios the editor offers, each with the gear it is meant to
// be played with. Each is a scenario of the format of scenario.js, checked
// when the module loads (normalizeScenario throws on a mistake). Every
// footprint stands on walkable tiles of its arena, clear of the others and
// of the host boss's NPCs: test/test-sandbox-examples.mjs checks it.
//
// Two for every arena, one against the player ("versus") and one
// free-for-all ("ffa"), each built round the arena's main boss: its host
// with all its mechanics (options.bossMechanics) where the arena has one,
// else the catalog's boss of that room (the Colosseum's Sol Heredit, the
// Inferno's TzKal-Zuk, Zebak in the nexus, Phosani's Nightmare in the open
// arena). One more, the challenge "Sol and Jad", in the Colosseum's gear.
import { normalizeScenario } from "./scenario.js";

// Item ids (the game's object ids, as tools/determinism/scenarios/common.mjs has them).
const item = {
  twistedBow: 20997, dragonArrow: 11212, masoriMask: 27235, masoriBody: 27238, masoriChaps: 27241, zaryteVambraces: 26235,
  pegasianBoots: 13237, necklaceOfAnguish: 19547, avasAssembler: 22109, venatorRing: 28310, toxicBlowpipe: 12926,
  osmumtensFang: 26219, avernicDefender: 22322, torvaHelm: 26382, torvaBody: 26384, torvaLegs: 26386,
  infernalCape: 21295, amuletOfRancour: 29801, ferociousGloves: 22981, primordialBoots: 13239, ultorRing: 28307, dragonClaws: 13652,
  tumekensShadow: 27275, ancestralHat: 21018, ancestralTop: 21021, ancestralBottom: 21024, occultNecklace: 12002,
  tormentedBracelet: 19544, eternalBoots: 13235, imbuedSaradominCape: 21791, lightbearer: 25975, kodaiWand: 21006,
  saradominBrew: 6685, superRestore: 3024, anglerfish: 13441, divineSuperCombat: 23685, rangingPotion: 2444,
};
const slots = (...ids) => ids.map((id) => ({ id }));
// The rune pouch of the Colosseum's preset (assets/application.js, Ile): death, fire, blood and aether runes.
const divineRunePouch = { kind: "divine", slots: [{ id: 560 }, { id: 554 }, { id: 565 }, { id: 30843 }] };
const repeat = (id, count) => Array.from({ length: count }, () => id);

const rangedGear = {
  name: "Max ranged",
  equipment: {
    weapon: item.twistedBow, head: item.masoriMask, body: item.masoriBody, legs: item.masoriChaps, hands: item.zaryteVambraces,
    boots: item.pegasianBoots, amulet: item.necklaceOfAnguish, cape: item.avasAssembler, ring: item.venatorRing,
  },
  inventory: slots(item.toxicBlowpipe, item.rangingPotion, ...repeat(item.saradominBrew, 10), ...repeat(item.superRestore, 8), ...repeat(item.anglerfish, 8)),
  supplies: { equippedAmmo: { id: item.dragonArrow } },
};
const meleeGear = {
  name: "Max melee",
  equipment: {
    weapon: item.osmumtensFang, shield: item.avernicDefender, head: item.torvaHelm, body: item.torvaBody, legs: item.torvaLegs,
    hands: item.ferociousGloves, boots: item.primordialBoots, amulet: item.amuletOfRancour, cape: item.infernalCape, ring: item.ultorRing,
  },
  inventory: slots(item.dragonClaws, item.divineSuperCombat, ...repeat(item.saradominBrew, 10), ...repeat(item.superRestore, 8), ...repeat(item.anglerfish, 8)),
  supplies: {},
};
const mageGear = {
  name: "Max magic",
  equipment: {
    weapon: item.tumekensShadow, head: item.ancestralHat, body: item.ancestralTop, legs: item.ancestralBottom, hands: item.tormentedBracelet,
    boots: item.eternalBoots, amulet: item.occultNecklace, cape: item.imbuedSaradominCape, ring: item.lightbearer,
  },
  inventory: slots(item.kodaiWand, ...repeat(item.saradominBrew, 11), ...repeat(item.superRestore, 8), ...repeat(item.anglerfish, 8)),
  supplies: {},
};

// The Colosseum's best in slot: its "Max" preset (EQUIPMENT_PRESETS.colosseum.max in assets/application.js, the
// maintainer's own setup there), as the sandbox's presets offer it ("Max (Fortis Colosseum)").
const colosseumMaxGear = {
  name: "Max (Fortis Colosseum)",
  equipment: { head: 27235, cape: 28951, amulet: 33639, weapon: 24425, body: 27238, shield: 25818, legs: 27241, hands: 26235, boots: 31097, ring: 28310 },
  inventory: slots(
    30434, 30779, 28254, 22325, // Echo venator bow, radiant oathplate chest, sanguine Torva full helm, scythe of Vitur
    30781, 29801, 21295, 28307, // Radiant oathplate legs, amulet of rancour, infernal cape, ultor ring
    20997, 30955, 22981, 21003, // Twisted bow, Arkan blade, ferocious gloves, elder maul
    3024, 3024, 3024, 12695, // Three super restores, a super combat potion
    12695, 2444, 10925, 6685, // A super combat potion, a ranging potion, a Sanfew serum, a Saradomin brew
    6685, 6685, 3024, 3024, // Two Saradomin brews, two super restores
    3024, 3024, 3024, 27281, // Three super restores, the divine rune pouch
  ),
  supplies: { equippedAmmo: { id: 22947 }, quiverAmmo: { id: 33595 }, runePouch: divineRunePouch, spellbook: "arceuus" },
};

const npc = (id, type, x, y, extra = {}) => ({ id, npc: type, position: [x, y], ...extra });
const example = (key, meta, arena, mode, gear, npcs, options = {}, obstacles = []) => ({
  key,
  scenario: normalizeScenario({
    format: "openscim-sandbox", version: 1, meta: { author: "OpenScim", ...meta }, arena, mode, options, gear, npcs,
    ...(obstacles.length > 0 ? { obstacles } : {}),
  }),
});
// Boulders (obstacles.js) in a line from [x, y], `length` of them, a step of [dx, dy].
const wall = (x, y, length, dx, dy) => Array.from({ length }, (_, index) => [x + index * dx, y + index * dy]);
// The same of jugs: low obstacles, walked around but shot over.
const lowWall = (x, y, length, dx, dy) => wall(x, y, length, dx, dy).map((tile) => [...tile, "low"]);
const team = (name) => ({ team: name });

const boss = (options = {}) => ({ bossMechanics: true, ...options });
const ally = team("player");

// Arena by arena, as arenas.js lists them: the "versus" one, then the "ffa" one.
export const sandboxExamples = [
  // --- Fortis Colosseum: Sol Heredit from the catalog -------------------------
  example("colosseum-champion", { name: "Colosseum Champion", description: "Sol Heredit's spear and shield in the open Colosseum, with two manticores and a javelin colossus covering him. Kill the manticores before their orbs line up with his strikes." }, "colosseum", "versus", meleeGear, [
    npc("sol", "sol_heredit", 30, 38),
    npc("manticore-west", "colosseum.manticore", 20, 44),
    npc("manticore-east", "colosseum.manticore", 42, 44),
    npc("javelin", "colosseum.javelin", 42, 22),
  ]),
  example("sols-duel", { name: "Sol's Duel", description: "Sol Heredit (1) and JalTok-Jad (2) meet in the middle, three jaguars (3) prowl the south, and every one of them is your enemy. Let them wear each other down: the last one standing should be you." }, "colosseum", "ffa", rangedGear, [
    npc("sol", "sol_heredit", 18, 31, team("1")),
    npc("jad", "inferno.jad", 42, 31, team("2")),
    npc("jaguar-1", "colosseum.jaguar", 28, 20, team("3")),
    npc("jaguar-2", "colosseum.jaguar", 32, 20, team("3")),
    npc("jaguar-3", "colosseum.jaguar", 36, 20, team("3")),
  ], { playerStart: [31, 46] }),

  // --- Sol Heredit's arena: the host --------------------------------------------
  example("trial-of-the-sun", { name: "Trial of the Sun", description: "Sol Heredit with all his phases, and two Fremennik seers freezing you from the corners. Every grapple and triple attack lands while you stand still." }, "sol_heredit", "versus", meleeGear, [
    npc("seer-west", "warband.seer", 26, 30),
    npc("seer-east", "warband.seer", 39, 30),
  ], boss()),
  example("sun-and-sand", { name: "Sun and Sand", description: "Sol Heredit with all his mechanics against a manticore (2) and against you, with two jaguars on your side. Keep your jaguars alive: Sol turns on whoever is nearest." }, "sol_heredit", "ffa", meleeGear, [
    npc("manticore", "colosseum.manticore", 26, 29, team("2")),
    npc("jaguar-1", "colosseum.jaguar", 37, 29, ally),
    npc("jaguar-2", "colosseum.jaguar", 37, 33, ally),
  ], boss()),
  // The challenge: Sol Heredit and JalTok-Jad at once, in the Colosseum's own best gear.
  example("sol-and-jad", { name: "Sol and Jad", description: "Challenge: Sol Heredit with every mechanic of his fight and JalTok-Jad beside him, in the Colosseum's best gear. Jad's styles and Sol's ground attacks never wait for each other: pray, move and kill Jad's healers before Sol's enrage." }, "sol_heredit", "versus", colosseumMaxGear, [
    npc("jad", "inferno.jad", 26, 29),
  ], boss()),

  // --- The Inferno (no pillars): TzKal-Zuk from the catalog ---------------------
  example("zuks-last-wave", { name: "Zuk's Last Wave", description: "TzKal-Zuk at the far end with no shield to hide behind, a JalTok-Jad on each side and an Inferno mager that brings the dead back. Below 40 % Zuk calls another Jad." }, "inferno", "versus", rangedGear, [
    npc("zuk", "inferno.zuk", 27, 40),
    npc("jad-west", "inferno.jad", 18, 30),
    npc("jad-east", "inferno.jad", 41, 30),
    npc("mager", "inferno.mager", 30, 20),
  ]),
  example("inferno-melee", { name: "Inferno Melee", description: "TzKal-Zuk (1) at the far end and two JalTok-Jads (2 and 3) side by side, you in a corner and everyone's enemy. While the Jads fight each other, stay out of Zuk's reach; the winner comes for you." }, "inferno", "ffa", mageGear, [
    npc("zuk", "inferno.zuk", 27, 40, team("1")),
    npc("jad-west", "inferno.jad", 18, 18, team("2")),
    npc("jad-east", "inferno.jad", 26, 18, team("3")),
  ], { playerStart: [44, 30] }),

  // --- Yama's room: the host ------------------------------------------------------
  example("throne-of-contracts", { name: "Throne of Contracts", description: "Yama with his fireballs, shadow waves, glyphs and void flares, and two bats and a seer harrying you while you dodge. Flares heal him as they explode." }, "yama", "versus", mageGear, [
    npc("bat-west", "inferno.bat", 20, 33),
    npc("bat-east", "inferno.bat", 40, 33),
    npc("seer", "warband.seer", 36, 38),
  ], boss()),
  example("void-hunt", { name: "Void Hunt", description: "Yama with all his mechanics against you and two jaguars of yours. Your jaguars go for his void flares first; keep him busy so they live long enough to stop his heals." }, "yama", "ffa", meleeGear, [
    npc("jaguar-west", "colosseum.jaguar", 22, 25, ally),
    npc("jaguar-east", "colosseum.jaguar", 38, 25, ally),
  ], boss()),

  // --- Zebak's room: the host -----------------------------------------------------
  example("crocodile-pit", { name: "Crocodile Pit", description: "Zebak with his waves, jugs, boulders and acid, an Inferno ranger and a meleer in the room with you. The meleer digs to you whenever you hide." }, "zebak", "versus", rangedGear, [
    npc("ranger", "inferno.ranger", 33, 38),
    npc("meleer", "inferno.meleer", 33, 24),
  ], boss()),
  example("jaws-unleashed", { name: "Jaws Unleashed", description: "Zebak with all his mechanics, a manticore (2) and a jaguar (3), all against each other and against you. His roar and waves hit whoever he is fighting." }, "zebak", "ffa", rangedGear, [
    npc("manticore", "colosseum.manticore", 30, 38, team("2")),
    npc("jaguar", "colosseum.jaguar", 30, 24, team("3")),
  ], boss()),

  // --- Vardorvis' clearing: the host ----------------------------------------------
  example("stranglewood-siege", { name: "Stranglewood Siege", description: "Vardorvis with his axes, bleeds and head gazes, and two javelin colossi throwing from the trees. His heals off every hit make a slow kill a lost one." }, "vardorvis", "versus", meleeGear, [
    npc("javelin-north", "colosseum.javelin", 33, 32),
    npc("javelin-south", "colosseum.javelin", 46, 18),
  ], boss()),
  example("axes-and-arrows", { name: "Axes and Arrows", description: "Vardorvis, woken at once, against a Fremennik warband (2) and against you. The warband freezes and shoots whoever is nearest: make sure it is him." }, "vardorvis", "ffa", meleeGear, [
    npc("berserker", "warband.berserker", 35, 20, team("2")),
    npc("archer", "warband.archer", 47, 30, team("2")),
    npc("seer", "warband.seer", 34, 30, team("2")),
  ], boss()),

  // --- Doom of Mokhaiotl, delve 1: the host --------------------------------------
  example("delve-gauntlet", { name: "Delve Gauntlet", description: "The Doom with his orbs, rocks and larvae, and two acidic araxytes spraying from the sides. Larvae that reach him heal him." }, "doom", "versus", rangedGear, [
    npc("acidic-west", "araxxor.acidic", 21, 30),
    npc("acidic-east", "araxxor.acidic", 41, 30),
  ], boss()),
  example("larva-patrol", { name: "Larva Patrol", description: "The Doom with all his mechanics against you, two archers of yours who shoot his larvae first, and a minotaur (2) that heals whoever it fights beside." }, "doom", "ffa", rangedGear, [
    npc("archer-west", "warband.archer", 22, 30, ally),
    npc("archer-east", "warband.archer", 40, 30, ally),
    npc("minotaur", "colosseum.minotaur", 30, 44, team("2")),
  ], boss()),

  // --- Doom of Mokhaiotl, deeper room: the host -----------------------------------
  example("deep-delve", { name: "Deep Delve", description: "The deeper Doom with his shield and burrows, and two Colosseum shamans casting at you from the north." }, "doom_deep", "versus", mageGear, [
    npc("shaman-west", "colosseum.shaman", 22, 42),
    npc("shaman-east", "colosseum.shaman", 40, 42),
  ], boss()),
  example("deeper-brawl", { name: "Deeper Brawl", description: "The deeper Doom against JalTok-Jad (2) and against you. Jad's healers come below half his hitpoints: keep Jad alive long enough to soak the Doom's orbs." }, "doom_deep", "ffa", rangedGear, [
    npc("jad", "inferno.jad", 20, 40, team("2")),
  ], boss()),

  // --- Duke Sucellus' asylum: the host ---------------------------------------------
  example("frozen-asylum", { name: "Frozen Asylum", description: "Duke Sucellus with his gaze, gas vents and slams, and two archers shooting you between the ice pillars." }, "duke", "versus", meleeGear, [
    npc("archer-west", "warband.archer", 27, 46),
    npc("archer-east", "warband.archer", 35, 46),
  ], boss()),
  example("gaze-and-gas", { name: "Gaze and Gas", description: "Duke Sucellus, woken at once, a jaguar (2) and an Inferno mager (3) that brings the dead back for its own side. Everyone is your enemy." }, "duke", "ffa", meleeGear, [
    npc("jaguar", "colosseum.jaguar", 26, 42, team("2")),
    npc("mager", "inferno.mager", 28, 36, team("3")),
  ], boss()),

  // --- The Leviathan's Scar: the host ----------------------------------------------
  example("the-scars-depths", { name: "The Scar's Depths", description: "The Leviathan with its orb volleys, falling rocks and lightning, and two bats diving at you on the bridge." }, "leviathan", "versus", rangedGear, [
    npc("bat-west", "inferno.bat", 25, 42),
    npc("bat-east", "inferno.bat", 38, 42),
  ], boss()),
  example("abyssal-feud", { name: "Abyssal Feud", description: "The Leviathan against Vardorvis (2), a Fremennik seer (3) and you. Vardorvis heals off whoever he hits." }, "leviathan", "ffa", rangedGear, [
    npc("vardorvis", "vardorvis", 23, 35, team("2")),
    npc("seer", "warband.seer", 41, 30, team("3")),
  ], boss()),

  // --- Araxxor's lair: the host ------------------------------------------------------
  example("spiders-nest", { name: "Spider's Nest", description: "Araxxor with his eggs, acid and specials, a Ruptura araxyte walking up to blow up beside you and a Mirrorback that throws back your melee." }, "araxxor", "versus", rangedGear, [
    npc("ruptura", "araxxor.ruptura", 56, 25),
    npc("mirrorback", "araxxor.mirrorback", 40, 25),
  ], boss()),
  example("egg-hunt", { name: "Egg Hunt", description: "Araxxor against a jaguar (2) and against you and your minotaur. His araxytes hatch for whoever he fights; your minotaur heals you between them." }, "araxxor", "ffa", meleeGear, [
    npc("minotaur", "colosseum.minotaur", 56, 17, ally),
    npc("jaguar", "colosseum.jaguar", 40, 30, team("2")),
  ], boss()),

  // --- The Maggot King's lair: the host --------------------------------------------
  example("bone-row", { name: "Bone Row", description: "The Maggot King with his screeches, bile and carrion, and two berserkers on the row of bones with you. Nowhere to run." }, "maggot_king", "versus", rangedGear, [
    npc("berserker-west", "warband.berserker", 25, 35),
    npc("berserker-east", "warband.berserker", 37, 35),
  ], boss()),
  example("feast-or-famine", { name: "Feast or Famine", description: "The Maggot King against you and two archers of yours, who shoot his larvae before they heal him. Turn your prayer off as he screeches." }, "maggot_king", "ffa", rangedGear, [
    npc("archer-west", "warband.archer", 24, 34, ally),
    npc("archer-east", "warband.archer", 38, 34, ally),
  ], boss()),

  // --- The Corrupted Hunllef's room: the host --------------------------------------
  example("corrupted-gauntlet", { name: "Corrupted Gauntlet", description: "The Corrupted Hunllef with its tornadoes and floor, and two shamans in the corners. Switch your prayer every four of its attacks and keep off the lit tiles." }, "corrupted_hunllef", "versus", rangedGear, [
    npc("shaman-west", "colosseum.shaman", 50, 50),
    npc("shaman-east", "colosseum.shaman", 61, 50),
  ], boss()),
  example("crystal-rivalry", { name: "Crystal Rivalry", description: "Two Hunllefs: the room's own with all its mechanics, and the catalog's (2) with its tornadoes, each praying against what hits it most. Their tornadoes chase you too." }, "corrupted_hunllef", "ffa", mageGear, [
    npc("rival", "corrupted_hunllef", 50, 55, team("2")),
  ], boss()),

  // --- The Alchemical Hydra's chamber: the host -------------------------------------
  example("chemical-chamber", { name: "Chemical Chamber", description: "The Alchemical Hydra with its vents, poison, lightning and fire, and two acidic araxytes. Its shield comes off only over the right vent." }, "alchemical_hydra", "versus", rangedGear, [
    npc("acidic-north", "araxxor.acidic", 30, 34),
    npc("acidic-south", "araxxor.acidic", 30, 18),
  ], boss()),
  example("hydras-heads", { name: "Hydra's Heads", description: "The Alchemical Hydra against the Maggot King (2) and against you. Its shield takes three quarters off the King's hits too: lure it over a vent." }, "alchemical_hydra", "ffa", rangedGear, [
    npc("maggot-king", "maggot_king", 27, 31, team("2")),
  ], boss()),

  // --- Phosani's dream: the host -----------------------------------------------------
  example("nightmare-reborn", { name: "Nightmare Reborn", description: "Phosani's Nightmare with her shield, totems, sleepwalkers and specials, and two bats that never let you stand still." }, "phosanis_nightmare", "versus", mageGear, [
    npc("bat-west", "inferno.bat", 26, 35),
    npc("bat-east", "inferno.bat", 37, 25),
  ], boss()),
  example("totem-rush", { name: "Totem Rush", description: "Phosani's Nightmare against you and two jaguars of yours: break her shield, charge her four totems, and kill the parasites before they heal it." }, "phosanis_nightmare", "ffa", meleeGear, [
    npc("jaguar-west", "colosseum.jaguar", 26, 25, ally),
    npc("jaguar-east", "colosseum.jaguar", 37, 35, ally),
  ], boss()),

  // --- Scurrius' lair: the host ------------------------------------------------------
  example("rat-kings-court", { name: "Rat King's Court", description: "Scurrius with his rubble, food piles and calls, and four giant rats already in the room." }, "scurrius", "versus", meleeGear, [
    npc("rat-1", "scurrius.rat", 30, 16),
    npc("rat-2", "scurrius.rat", 30, 6),
    npc("rat-3", "scurrius.rat", 39, 16),
    npc("rat-4", "scurrius.rat", 39, 6),
  ], boss()),
  example("plague-of-rats", { name: "Plague of Rats", description: "Scurrius against three nibblers (2), three jaguars (3) and you. Keep the jaguars off you and between him and his food." }, "scurrius", "ffa", meleeGear, [
    npc("nibbler-1", "inferno.nibbler", 33, 17, team("2")),
    npc("nibbler-2", "inferno.nibbler", 33, 5, team("2")),
    npc("nibbler-3", "inferno.nibbler", 41, 15, team("2")),
    npc("jaguar-1", "colosseum.jaguar", 29, 4, team("3")),
    npc("jaguar-2", "colosseum.jaguar", 40, 4, team("3")),
    npc("jaguar-3", "colosseum.jaguar", 40, 18, team("3")),
  ], boss()),

  // --- Bandos' Stronghold: the host ---------------------------------------------------
  example("bandos-wrath", { name: "Bandos' Wrath", description: "General Graardor and his three sergeants, and two berserkers coming from the north. Tank the General or kite him: either way the sergeants are on you." }, "general_graardor", "versus", meleeGear, [
    npc("berserker-west", "warband.berserker", 50, 54),
    npc("berserker-east", "warband.berserker", 58, 54),
  ], boss()),
  example("godwars-brawl", { name: "God Wars Brawl", description: "General Graardor and his sergeants against a minotaur (2), an Inferno ranger (3) and you, in his stronghold." }, "general_graardor", "ffa", rangedGear, [
    npc("minotaur", "colosseum.minotaur", 49, 52, team("2")),
    npc("ranger", "inferno.ranger", 57, 53, team("3")),
  ], boss()),

  // --- The Mad Angel's nave: the host --------------------------------------------------
  example("fallen-angel", { name: "Fallen Angel", description: "The Mad Angel with her blasts, sweeps and smites, and two seers freezing you where her sword falls." }, "mad_angel", "versus", meleeGear, [
    npc("seer-north", "warband.seer", 34, 44),
    npc("seer-south", "warband.seer", 39, 35),
  ], boss()),
  example("angels-judgment", { name: "Angel's Judgment", description: "The Mad Angel, two jaguars (2) and you, every one against the others in her small nave. Lure the jaguars under her sweeps and her blast, and keep out of both yourself." }, "mad_angel", "ffa", meleeGear, [
    npc("jaguar-south", "colosseum.jaguar", 33, 35, team("2")),
    npc("jaguar-north", "colosseum.jaguar", 33, 43, team("2")),
  ], boss()),

  // --- Vorkath's crater: the host --------------------------------------------------------
  example("crater-ambush", { name: "Crater Ambush", description: "Vorkath with her breaths, fireballs, acid and icy spawn, and three more zombified spawn already walking at you." }, "vorkath", "versus", rangedGear, [
    npc("spawn-west", "vorkath.spawn", 24, 26),
    npc("spawn-east", "vorkath.spawn", 40, 26),
    npc("spawn-north", "vorkath.spawn", 32, 40),
  ], boss()),
  example("dragons-due", { name: "Dragon's Due", description: "Vorkath against General Graardor (2) and against you. The General walks; she never does." }, "vorkath", "ffa", rangedGear, [
    npc("graardor", "general_graardor", 22, 38, team("2")),
  ], boss()),

  // --- Zulrah's shrine: Zulrah with all her mechanics ---------------------------------------
  example("serpents-brood", { name: "Serpent's Brood", description: "Zulrah with her four rotations, clouds and venom, and two snakelings already on the shore. Kill them between her forms or her slams pin you in the clouds." }, "zulrah", "versus", mageGear, [
    npc("snakeling-west", "zulrah.snakeling_melee", 22, 62),
    npc("snakeling-east", "zulrah.snakeling_magic", 33, 62),
  ], boss()),
  example("shrine-brawl", { name: "Shrine Brawl", description: "Zulrah (her team) against a Fremennik archer and seer (2) and you on her narrow shore: only what reaches her in the water can hurt her." }, "zulrah", "ffa", rangedGear, [
    npc("archer", "warband.archer", 24, 61, team("2")),
    npc("seer", "warband.seer", 32, 61, team("2")),
  ], boss()),

  // --- The Archive Guardian's chamber: the Guardian with all its mechanics --------------------
  example("archive-siege", { name: "Archive Siege", description: "The Archive Guardian with its shield, vines, mushrooms, batteries and Hyper Beam, and two Fremennik archers in the aisle behind you." }, "archive_guardian", "versus", mageGear, [
    npc("archer-west", "warband.archer", 24, 18),
    npc("archer-east", "warband.archer", 36, 18),
  ], boss()),
  example("fractured-rivals", { name: "Fractured Rivals", description: "The Archive Guardian (its team) against Ezekiel (2), brought down from his hall, and against you. Two bosses of the raid, one room." }, "archive_guardian", "ffa", rangedGear, [
    npc("ezekiel", "ezekiel", 26, 15, team("2")),
  ], boss()),

  // --- Ezekiel's hall: Ezekiel with all his mechanics -----------------------------------------
  example("divine-judgement", { name: "Divine Judgement", description: "Ezekiel with his cleaves, the Star Explosion, the Animated Swords and his last phase's lightning, and two Fremennik archers in the corners of the platform." }, "ezekiel", "versus", meleeGear, [
    npc("archer-south-west", "warband.archer", 27, 27),
    npc("archer-north-west", "warband.archer", 27, 35),
  ], boss()),
  example("blades-of-the-archive", { name: "Blades of the Archive", description: "Ezekiel (his team) against two jaguar warriors (2) and you on his platform. Stand where his swords do not fly." }, "ezekiel", "ffa", meleeGear, [
    npc("jaguar-south-west", "colosseum.jaguar", 27, 27, team("2")),
    npc("jaguar-north-east", "colosseum.jaguar", 33, 34, team("2")),
  ], boss()),

  // --- Open arena: Phosani's Nightmare from the catalog -----------------------------------
  example("open-season", { name: "Open Season", description: "Phosani's Nightmare walking at you across the open floor, two manticores on the flanks and a javelin colossus behind. Nowhere to hide but behind the boulders." }, "open", "versus", mageGear, [
    npc("nightmare", "phosanis_nightmare", 29, 40),
    npc("manticore-west", "colosseum.manticore", 15, 30),
    npc("manticore-east", "colosseum.manticore", 45, 30),
    npc("javelin", "colosseum.javelin", 30, 50),
  ], {}, [...wall(26, 20, 9, 1, 0), ...wall(20, 26, 4, 0, 1), ...wall(42, 26, 4, 0, 1)]),
  example("grand-melee", { name: "Grand Melee", description: "Phosani's Nightmare (1), Yama (2), Sol Heredit (3) and Araxxor (4) in the four corners, and you in the middle, everyone's enemy." }, "open", "ffa", rangedGear, [
    npc("nightmare", "phosanis_nightmare", 12, 45, team("1")),
    npc("yama", "yama", 45, 45, team("2")),
    npc("sol", "sol_heredit", 12, 12, team("3")),
    npc("araxxor", "araxxor", 44, 10, team("4")),
  ], { playerStart: [31, 31] }),

  // --- Tombs of Amascut nexus: Zebak from the catalog --------------------------------------
  example("nexus-guardian", { name: "Nexus Guardian", description: "Zebak with his tail across the nexus' crossing, and two shamans on the sides. He never moves; his bite and spits reach most of the floor." }, "toa_nexus", "versus", rangedGear, [
    npc("zebak", "zebak", 27, 21),
    npc("shaman-west", "colosseum.shaman", 22, 27),
    npc("shaman-east", "colosseum.shaman", 40, 27),
  ], { playerStart: [31, 33] }),
  example("tomb-raiders", { name: "Tomb Raiders", description: "Zebak (1) holds the crossing against a Fremennik warband (2) and you. Make the warband come past his jaws." }, "toa_nexus", "ffa", rangedGear, [
    npc("zebak", "zebak", 27, 21, team("1")),
    npc("berserker", "warband.berserker", 24, 33, team("2")),
    npc("archer", "warband.archer", 25, 34, team("2")),
    npc("seer", "warband.seer", 23, 34, team("2")),
  ], { playerStart: [31, 33] }),
];

export const getSandboxExample = (key) => sandboxExamples.find((entry) => entry.key === key);
