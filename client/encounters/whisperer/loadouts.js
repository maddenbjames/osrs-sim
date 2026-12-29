// The Whisperer's default loadouts (the descriptor's `loadouts`, encounters/registry.js), from the wiki's strategy
// guide (The Whisperer/Strategies): magic, as it recommends, in its best set of each slot. The Blackstone fragment is
// the one item she cannot be fought without; the Venator bow and its arrows are for the souls, Zorya's tome is the
// guide's special attack weapon, and the rest of the inventory is its supplies. The spellbook is the Ancient one,
// which the guide gives the less experienced "to simply freeze" her after her bind: the rune pouch casts Ice Barrage
// and Ice Blitz (and the blood spells). Ids are the cache's.
const supplies = {
  equippedAmmo: { id: 21326, quantity: 500 }, // Amethyst arrows, for the Venator bow
  quiverAmmo: null,
  runePouch: { kind: "divine", slots: [{ id: 560 }, { id: 565 }, { id: 555 }, { id: 566 }] }, // Death, blood, water, soul
  blowpipe: null,
  selectedSpell: null,
  spellbook: "ancient",
};
export const whispererLoadouts = {
  max: {
    name: "Max (Shadow)",
    equipment: {
      head: 26241, // Virtus mask
      cape: 21795, // Imbued zamorak cape
      amulet: 12002, // Occult necklace
      weapon: 27275, // Tumeken's shadow
      body: 26243, // Virtus robe top
      shield: 27251, // Elidinis' ward (f)
      legs: 26245, // Virtus robe bottom
      hands: 31106, // Confliction gauntlets
      boots: 31097, // Avernic treads (max)
      ring: 28313, // Magus ring
    },
    inventory: [
      28357, 27610, 34725, 27281, // The Blackstone fragment, the Venator bow, Zorya's tome, the divine rune pouch
      27641, 3024, 3024, 13441, // A saturated heart, two super restores, an anglerfish
      3024, 3024, 2434, 2434, // Two more super restores, two prayer potions
      6685, 6685, 13441, 13441, // Two Saradomin brews, anglerfish
      13441, 13441, 13441, 13441,
      13441, 13441, 13441, 13441,
      13441, 13441, 13441, 13441,
    ],
    supplies,
  },
};
