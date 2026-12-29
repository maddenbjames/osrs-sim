// Ezekiel's setups (the descriptor's `loadouts`, encounters/registry.js).
//
// - max: the wiki's (WIKI: The_Fractured_Archive/Strategies, read 2026-11-28). Its
//   Ezekiel weapons are, first, the Obligator; its special attacks for him the
//   Zaryte crossbow, Crimson kisten, Dragon claws, Burning claws and Abyssal
//   bludgeon, and for his Defence the Elder maul. The other slots are the first
//   column of the raid's Melee table. Its Ezekiel inventory row is wind spells, for
//   the swords: Wind Surge, cast from a staff of the Magic table.
// - recorded: what the tank of the recording wore and carried into the room (OBS
//   (REC): outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw, tick 286).
// - budget: the page's later tiers: the Abyssal bludgeon (its third weapon) with
//   the Bandos armour and the Dragon warhammer for his Defence.
//
// What differs from the guide, and why:
// - The Obligator is two-handed: no Avernic defender in the max setup.
// - Magic: the Table's first staves cannot cast Wind Surge (Tumeken's shadow casts
//   its own spell; the Harmonised Nightmare staff is not in the client): the
//   Twinflame staff, its next.
// - The cape, amulet and rune pouch of the recording are the plain items, not its
//   "(l)" and "(s)" ones where the client lacks them: the same stats.
// - Food and potions: the page lists none for Ezekiel; those of the raid's example
//   setups (anglerfish, Saradomin brews, super restores).
const superRestore = 3024;
const brew = 6685; // Saradomin brew(4)
const anglerfish = 13441;
const air = 556;
const wrath = 21880;
const windSurge = { selectedSpell: "Wind Surge", spellbook: "standard" }; // WIKI: wind spells on the swords

export const ezekielLoadouts = {
  max: {
    name: "Max (Obligator, Wind Surge)",
    equipment: {
      head: 24419, // Inquisitor's great helm
      cape: 21295, // Infernal cape
      amulet: 29801, // Amulet of rancour
      weapon: 34715, // Obligator: WIKI, his first weapon
      body: 24420, // Inquisitor's hauberk
      legs: 24421, // Inquisitor's plateskirt
      hands: 22981, // Ferocious gloves
      boots: 31097, // Avernic treads (max)
      ring: 28307, // Ultor ring
    },
    inventory: [
      21003, // Elder maul: WIKI, his Defence (two specials to its floor)
      33631, // Crimson kisten: WIKI, his second special
      13652, // Dragon claws: WIKI, his third
      30634, // Twinflame staff: Wind Surge on the swords
      23685, // Divine super combat potion(4)
      superRestore, superRestore, superRestore, superRestore,
      brew, brew, brew, brew,
      ...Array(14).fill(anglerfish),
      27281, // Divine rune pouch
    ],
    supplies: {
      runePouch: { kind: "divine", slots: [{ id: air }, { id: wrath }, null, null] }, // Wind Surge
      ...windSurge,
    },
  },
  recorded: {
    name: "Recorded (Obligator)",
    equipment: {
      head: 12931, // Serpentine helm
      cape: 21295, // Infernal cape (the recording's (l) one)
      amulet: 29804, // Amulet of rancour (s)
      weapon: 34715, // Obligator
      body: 28256, // Sanguine torva platebody
      legs: 28258, // Sanguine torva platelegs
      hands: 7462, // Barrows gloves
      boots: 31097, // Avernic treads (max)
      ring: 28307, // Ultor ring
    },
    inventory: [
      21021, // Ancestral robe top
      28951, // Dizana's quiver (the recording's blessed (l) one)
      27235, // Masori mask (f)
      21006, // Kodai wand
      27241, // Masori chaps (f)
      33639, // Necklace of rupture
      25975, // Lightbearer
      26374, // Zaryte crossbow
      27238, // Masori body (f)
      27253, // Elidinis' ward (or)
      28922, // Tonalztics of Ralos
      34681, // Ascension crossbows
      27610, // Venator bow
      33631, // Crimson kisten
      20997, // Twisted bow
      brew,
      31650, // Armadyl brew(4)
      2444, // Ranging potion(4)
      12695, // Super combat potion(4)
      31650, 31650,
      superRestore, superRestore, superRestore,
      30131, // Prayer regeneration potion(2)
      10925, // Sanfew serum(4)
      27281, // Divine rune pouch (the recording's (l) one)
    ],
    supplies: {
      equippedAmmo: { id: 34696 }, // Diamond ascension bolts (e)
      quiverAmmo: { id: 9242 }, // Ruby bolts (e)
      runePouch: { kind: "divine", slots: [{ id: air }, { id: wrath }, null, null] },
      ...windSurge,
    },
  },
  budget: {
    name: "Budget (Abyssal bludgeon)",
    equipment: {
      head: 24271, // Neitiznot faceguard
      cape: 6570, // Fire cape
      amulet: 19553, // Amulet of torture
      weapon: 13263, // Abyssal bludgeon: WIKI, his third weapon
      body: 11832, // Bandos chestplate
      legs: 11834, // Bandos tassets
      hands: 7462, // Barrows gloves
      boots: 13239, // Primordial boots
      ring: 11773, // Berserker ring (i)
    },
    inventory: [
      13576, // Dragon warhammer: WIKI, his Defence
      1405, // Mystic air staff: Wind Surge on the swords
      12695, // Super combat potion(4)
      superRestore, superRestore, superRestore, superRestore,
      brew, brew, brew, brew,
      ...Array(16).fill(anglerfish),
      12791, // Rune pouch
    ],
    supplies: {
      runePouch: { kind: "standard", slots: [{ id: wrath }, null, null] }, // the staff gives the air
      ...windSurge,
    },
  },
};
