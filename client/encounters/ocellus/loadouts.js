// Ocellus's setups (the descriptor's `loadouts`, encounters/registry.js), for his first phase.
//
// - max: the wiki's (WIKI: The_Fractured_Archive/Strategies, read 2026-11-28). Its "Ocellus Phase 1" weapons are
//   the Obligator, the Ascension crossbows, then the Scythe of Vitur and Inquisitor's mace, then the Emberlight; he
//   prays Protect from Melee while he travels and drops it only to gather, so the crossbows are worn and the
//   Obligator is the melee switch for his gathering. The other slots are the first column of the raid's Ranged and
//   Melee tables; the Tonalztics of Ralos for its special (WIKI: two take his Defence to its cap).
// - recorded: what the player of the recording wore and carried into his room (OBS (REC):
//   outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw, tick 1422).
// - budget: the page's next tiers, the Toxic blowpipe and the Abyssal bludgeon.
//
// What differs from the guide, and why:
// - The quiver, cape and rune pouch are the plain items, not the recording's "(l)" and blessed ones: the same
//   stats in the client.
// - Two-handed melee: the Obligator leaves the shield slot empty, so no Avernic defender in the melee switch.
// - Food: the page's example setups carry anglerfish and Saradomin brews; the recording no food at all (brews
//   only). The max setup follows the page.
const superRestore = 3024;
const brew = 6685; // Saradomin brew(4)
const anglerfish = 13441;

const meleeSwitch = [
  34715, // Obligator: WIKI, the first phase 1 weapon
  28256, // Sanguine torva platebody
  28258, // Sanguine torva platelegs
  29804, // Amulet of rancour (s)
  21295, // Infernal cape
  28307, // Ultor ring
];

export const ocellusLoadouts = {
  max: {
    name: "Max (Ascension crossbows, Obligator)",
    equipment: {
      head: 27235, // Masori mask (f)
      cape: 28951, // Dizana's quiver
      amulet: 33639, // Necklace of rupture
      weapon: 34681, // Ascension crossbows: WIKI, the second phase 1 weapon, the first that reaches him as he travels
      body: 27238, // Masori body (f)
      legs: 27241, // Masori chaps (f)
      hands: 26235, // Zaryte vambraces
      boots: 31097, // Avernic treads (max)
      ring: 28310, // Venator ring
    },
    inventory: [
      ...meleeSwitch,
      28922, // Tonalztics of Ralos: WIKI, its special takes his Defence to the cap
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
      head: 27235, // Masori mask (f)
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
      28256, // Sanguine torva platebody
      21295, // Infernal cape (the recording's (l) one)
      12931, // Serpentine helm
      27610, // Venator bow
      28258, // Sanguine torva platelegs
      29804, // Amulet of rancour (s)
      28307, // Ultor ring
      33631, // Crimson kisten
      21021, // Ancestral robe top
      27253, // Elidinis' ward (or)
      28922, // Tonalztics of Ralos
      21006, // Kodai wand
      26374, // Zaryte crossbow
      20997, // Twisted bow
      34715, // Obligator
      brew,
      31650, // Armadyl brew(4)
      2444, // Ranging potion(4)
      12695, // Super combat potion(4)
      31650, 31650,
      3026, // Super restore(3)
      superRestore, superRestore, superRestore,
      10925, // Sanfew serum(4)
      27281, // Divine rune pouch (the recording's (l) one)
      11212, // CACHE: Dragon arrows. Inferred addition in the empty slot for the Twisted and Venator bows.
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
    name: "Budget (Toxic blowpipe, Abyssal bludgeon)",
    equipment: {
      head: 11664, // Void ranger helm: WIKI, the set's last tier
      cape: 22109, // Ava's assembler
      amulet: 19547, // Necklace of anguish
      weapon: 12926, // Toxic blowpipe: WIKI, the second tier of the phase 1 ranged row
      body: 13072, // Elite void top
      legs: 13073, // Elite void robe
      hands: 8842, // Void knight gloves
      boots: 31097, // Avernic treads (max)
      ring: 28310, // Venator ring
    },
    inventory: [
      13263, // Abyssal bludgeon: WIKI, the fourth tier of the phase 1 melee row
      2444, // Ranging potion(4)
      12695, // Super combat potion(4)
      superRestore, superRestore, superRestore, superRestore,
      brew, brew, brew, brew,
      ...Array(16).fill(anglerfish),
      12791, // Rune pouch
    ],
    supplies: {
      equippedAmmo: null,
      blowpipe: { id: 11230 }, // Dragon dart, as the other fights' blowpipes
      runePouch: { kind: "standard", slots: [null, null, null] },
      selectedSpell: null,
      spellbook: "standard",
    },
  },
};
