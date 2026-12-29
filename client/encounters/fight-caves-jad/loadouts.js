// TzTok-Jad's setups (the descriptor's `loadouts`, encounters/registry.js), from the wiki's strategy guide (WIKI:
// TzHaar Fight Cave/Strategies, read 2026-12-04). It has a Ranged table and recommends ranged for the cave; these
// are its first column, and a mid-level one from its third and fourth.
//
// What differs from the guide, and why:
// - Max: the Ascension crossbows are the guide's first weapon with the Twisted bow; the Twisted bow, "the strongest
//   weapon against TzTok-Jad", is the one here, with dragon arrows (the seeking dragon arrow is not in the client).
//   Its two-handed bow leaves the shield slot empty.
// - Mid: the Bow of Faerdhinen ("faster than the blowpipe against Jad") with the guide's crystal armour, and its
//   neck, back, hands, boots and ring a column or two down; the inventory of its cheaper note ("4 Saradomin brews,
//   4 super restores, 3 Ranging potions, and prayer potions for the rest").
// - Inventories: the guide's "2-3 Bastion potions, 4-6 Saradomin brews, the rest super restores or prayer potions,
//   at least one restore per three brews". Its rune pouch and blood spells are for the Tz-Keks of earlier waves: left
//   out, as this is wave 63 alone.
const bastion = 22461; // Bastion potion(4)
const ranging = 2444; // Ranging potion(4)
const brew = 6685; // Saradomin brew(4)
const superRestore = 3024; // Super restore(4)
const prayerPotion = 2434; // Prayer potion(4)
const many = (id, count) => Array(count).fill(id);

export const fightCavesJadLoadouts = {
  max: {
    name: "Max (Twisted bow)",
    equipment: {
      head: 27235, // Masori mask (f)
      cape: 28951, // Dizana's quiver
      amulet: 33639, // Necklace of rupture
      weapon: 20997, // Twisted bow
      body: 27238, // Masori body (f)
      legs: 27241, // Masori chaps (f)
      hands: 26235, // Zaryte vambraces
      boots: 31097, // Avernic treads (max)
      ring: 28310, // Venator ring
    },
    inventory: [...many(bastion, 3), ...many(brew, 6), ...many(superRestore, 8), ...many(prayerPotion, 11)],
    supplies: {
      equippedAmmo: { id: 11212 }, // Dragon arrow
      selectedSpell: null,
      spellbook: "standard",
    },
  },
  mid: {
    name: "Mid (Bow of Faerdhinen)",
    equipment: {
      head: 23971, // Crystal helm
      cape: 22109, // Ava's assembler
      amulet: 19547, // Necklace of anguish
      weapon: 25865, // Bow of Faerdhinen
      body: 23975, // Crystal body
      legs: 23979, // Crystal legs
      hands: 7462, // Barrows gloves
      boots: 13237, // Pegasian boots
      ring: 13202, // Ring of the gods (i)
    },
    inventory: [...many(ranging, 3), ...many(brew, 4), ...many(superRestore, 4), ...many(prayerPotion, 17)],
    supplies: {
      equippedAmmo: { id: 22947 }, // Rada's blessing 4
      selectedSpell: null,
      spellbook: "standard",
    },
  },
};
