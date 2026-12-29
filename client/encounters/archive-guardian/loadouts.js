// The Archive Guardian's setups (the descriptor's `loadouts`, encounters/registry.js).
//
// - max: the wiki's (WIKI: The_Fractured_Archive/Strategies, read 2026-11-28). Its
//   Archive Guardian weapons are, while it flies, the Ascension crossbows first, and
//   once it is grounded the Obligator first; the other slots are the first column of
//   the raid's Ranged and Melee tables. Its Archive Guardian inventory row is an
//   antipoison or the Serpentine helm: here the helm is worn, and the potions are
//   those of the page's example setups.
// - recorded: what the player of the recording wore and carried into the room (OBS
//   (REC): outside.wiki/vaerric/fight/JifG6Bs1xiWcVmrCQTT9JA, tick 0 to 42), its
//   Ascension crossbows on after the opening Tonalztics special.
// - budget: the page's third tier, the Armadyl crossbow while it flies and the
//   Abyssal bludgeon once it is grounded.
//
// What differs from the guide, and why:
// - The quiver, cape, amulet and rune pouch are the plain items, not the recording's
//   "(l)" and blessed ones: the same stats in the client.
// - Two-handed melee: the Obligator leaves the shield slot empty, so no Avernic
//   defender in the melee switch.
// - Food: the page's example setups carry anglerfish and Saradomin brews; the
//   recording no food at all (brews only). The max setup follows the page.
const superRestore = 3024;
const brew = 6685; // Saradomin brew(4)
const anglerfish = 13441;

const meleeSwitch = [
  34715, // Obligator: WIKI, the first grounded weapon
  28256, // Sanguine torva platebody
  28258, // Sanguine torva platelegs
  29804, // Amulet of rancour (s)
  21295, // Infernal cape
  28307, // Ultor ring
];

export const archiveGuardianLoadouts = {
  max: {
    name: "Max (Ascension crossbows, Obligator)",
    equipment: {
      head: 12931, // Serpentine helm: WIKI, against the mushrooms' poison (the page's head is the Masori mask (f))
      cape: 28951, // Dizana's quiver
      amulet: 33639, // Necklace of rupture
      weapon: 34681, // Ascension crossbows
      body: 27238, // Masori body (f)
      legs: 27241, // Masori chaps (f)
      hands: 26235, // Zaryte vambraces
      boots: 31097, // Avernic treads (max)
      ring: 28310, // Venator ring
    },
    inventory: [
      ...meleeSwitch,
      28922, // Tonalztics of Ralos: WIKI, the special that takes its Defence to its floor
      23733, // Divine ranging potion(4)
      23685, // Divine super combat potion(4)
      30881, // Surge potion(2)
      superRestore, superRestore, superRestore, superRestore,
      brew, brew, brew,
      ...Array(10).fill(anglerfish),
      27281, // Divine rune pouch
    ],
    supplies: {
      equippedAmmo: { id: 34696 }, // Diamond ascension bolts (e)
      quiverAmmo: { id: 21944 }, // Ruby dragon bolts (e)
      runePouch: { kind: "divine", slots: [null, null, null, null] },
      selectedSpell: null,
      spellbook: "standard",
    },
  },
  recorded: {
    name: "Recorded (Ascension crossbows, Obligator)",
    equipment: {
      head: 12931, // Serpentine helm
      cape: 28951, // Dizana's quiver (the recording's blessed (l) one)
      amulet: 33639, // Necklace of rupture
      weapon: 34681, // Ascension crossbows
      body: 27238, // Masori body (f)
      legs: 27241, // Masori chaps (f)
      hands: 7462, // Barrows gloves
      boots: 31097, // Avernic treads (max)
      ring: 25975, // Lightbearer
    },
    inventory: [
      ...meleeSwitch,
      33631, // Crimson kisten
      27610, // Venator bow
      21021, // Ancestral robe top
      27253, // Elidinis' ward (or)
      28922, // Tonalztics of Ralos
      21006, // Kodai wand
      20997, // Twisted bow
      26374, // Zaryte crossbow
      superRestore,
      brew,
      31650, // Armadyl brew(4)
      2444, // Ranging potion(4)
      12695, // Super combat potion(4)
      31650, 31650,
      superRestore,
      10925, // Sanfew serum(4)
      30881, // Surge potion(2)
      30131, // Prayer regeneration potion(2)
      25818, // Book of the Dead
      27281, // Divine rune pouch (the recording's (l) one)
    ],
    supplies: {
      equippedAmmo: { id: 34696 }, // Diamond ascension bolts (e)
      quiverAmmo: { id: 9242 }, // Ruby bolts (e), the recording's second ammunition, for the Zaryte crossbow
      runePouch: { kind: "divine", slots: [null, null, null, null] },
      selectedSpell: null,
      spellbook: "standard",
    },
  },
  budget: {
    name: "Budget (Armadyl crossbow, Abyssal bludgeon)",
    equipment: {
      head: 12931, // Serpentine helm
      cape: 22109, // Ava's assembler
      amulet: 19547, // Necklace of anguish
      weapon: 11785, // Armadyl crossbow: WIKI, the third flying weapon
      body: 11828, // Armadyl chestplate
      shield: 22002, // Dragonfire ward: WIKI, with a crossbow
      legs: 11830, // Armadyl chainskirt
      hands: 7462, // Barrows gloves
      boots: 31097, // Avernic treads (max)
      ring: 28310, // Venator ring
    },
    inventory: [
      13263, // Abyssal bludgeon: WIKI, the fourth grounded weapon
      2444, // Ranging potion(4)
      12695, // Super combat potion(4)
      superRestore, superRestore, superRestore, superRestore,
      brew, brew, brew, brew,
      ...Array(16).fill(anglerfish),
      12791, // Rune pouch
    ],
    supplies: {
      equippedAmmo: { id: 21944 }, // Ruby dragon bolts (e)
      runePouch: { kind: "standard", slots: [null, null, null] },
      selectedSpell: null,
      spellbook: "standard",
    },
  },
};
