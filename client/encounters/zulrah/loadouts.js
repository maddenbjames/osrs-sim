// TABLE: item IDs from client/data/equipment.js and engine/consumables.js.
// WIKI Zulrah/Strategies: ranged-only and hybrid presets from the equipment recommendations.
const suppliesDefault = [
  22461, // Bastion potion(4)
  5952, // Antidote++(4)
  2434, 2434, 2434, // Prayer potion(4)
];

const inventory = (switches, supplies = suppliesDefault) => {
  const ids = [...switches, ...supplies];
  while (ids.length < 28) ids.push(ids.length % 4 === 3 ? 3144 /* Cooked karambwan */ : 13441 /* Anglerfish */);
  return ids;
};

const ranged = {
  head: 27235, // Masori mask (f)
  cape: 28951, // Dizana's quiver
  amulet: 33639, // Necklace of rupture
  weapon: 20997, // Twisted bow
  body: 27238, // Masori body (f)
  legs: 27241, // Masori chaps (f)
  hands: 26235, // Zaryte vambraces
  boots: 31097, // Avernic treads (max)
  ring: 28310, // Venator ring
};

const mage = {
  head: 21018, // Ancestral hat
  cape: 21791, // Imbued saradomin cape
  amulet: 12002, // Occult necklace
  weapon: 27275, // Tumeken's shadow
  body: 21021, // Ancestral robe top
  legs: 21024, // Ancestral robe bottom
  hands: 31106, // Confliction gauntlets
  boots: 31097, // Avernic treads (max)
  ring: 28313, // Magus ring
};

const rangedSupplies = {
  equippedAmmo: { id: 11212 }, // Dragon arrow
  quiverAmmo: { id: 11212 }, // Dragon arrow
  blowpipe: { id: 11230 }, // Dragon dart
  spellbook: "standard",
};

export const zulrahLoadouts = {
  max_tbow: {
    name: "Max Ranged (Twisted Bow + Masori)",
    equipment: { ...ranged },
    inventory: inventory([
      12926, // Toxic blowpipe
      20657, // Ring of suffering (ri)
    ]),
    supplies: { ...rangedSupplies },
  },
  max_hybrid: {
    name: "Max Mage / Ranged (Shadow + Twisted Bow)",
    equipment: { ...mage },
    inventory: inventory(
      [
        27235, // Masori mask (f)
        27238, // Masori body (f)
        27241, // Masori chaps (f)
        20997, // Twisted bow
        28951, // Dizana's quiver
        33639, // Necklace of rupture
        26235, // Zaryte vambraces
        28310, // Venator ring
        12926, // Toxic blowpipe
        20657, // Ring of suffering (ri)
      ],
      [
        27641, // Saturated heart
        22461, // Bastion potion(4)
        5952, // Antidote++(4)
        2434, 2434, // Prayer potion(4)
      ],
    ),
    supplies: { ...rangedSupplies },
  },
  void_hybrid: {
    name: "Elite Void Mage / Ranged (Shadow + Twisted Bow)",
    equipment: {
      head: 11663, // Void mage helm
      cape: 21791, // Imbued saradomin cape
      amulet: 12002, // Occult necklace
      weapon: 27275, // Tumeken's shadow
      body: 13072, // Elite void top
      legs: 13073, // Elite void robe
      hands: 8842, // Void knight gloves
      boots: 31097, // Avernic treads (max)
      ring: 28313, // Magus ring
    },
    inventory: inventory(
      [
        11664, // Void ranger helm
        20997, // Twisted bow
        28951, // Dizana's quiver
        33639, // Necklace of rupture
        28310, // Venator ring
        12926, // Toxic blowpipe
        20657, // Ring of suffering (ri)
      ],
      [
        27641, // Saturated heart
        22461, // Bastion potion(4)
        5952, // Antidote++(4)
        2434, 2434, // Prayer potion(4)
      ],
    ),
    supplies: { ...rangedSupplies },
  },
  bowfa: {
    name: "Crystal + Bowfa",
    equipment: {
      head: 23971, // Crystal helm
      cape: 22109, // Ava's assembler
      amulet: 19547, // Necklace of anguish
      weapon: 25865, // Bow of faerdhinen
      body: 23975, // Crystal body
      legs: 23979, // Crystal legs
      hands: 7462, // Barrows gloves
      boots: 22954, // Pegasian boots
      ring: 20657, // Ring of suffering (ri)
    },
    inventory: inventory(
      [],
      [
        2444, // Ranging potion(4)
        5952, // Antidote++(4)
        2434, 2434, 2434, 2434, // Prayer potion(4)
      ],
    ),
    supplies: {
      equippedAmmo: { id: 22947 }, // Rada's blessing 4
      spellbook: "standard",
    },
  },
};
