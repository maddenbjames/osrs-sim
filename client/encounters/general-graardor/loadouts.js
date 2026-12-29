// General Graardor's setups (client/encounters/general-graardor/: the descriptor's `loadouts`,
// encounters/registry.js), from the wiki's strategy guide
// (WIKI: General_Graardor/Strategies, read 2026-11-29): the first item of each slot of its Solo Ranged, Magic and
// Melee equipment tables, with each tab's example inventory in the guide's order. Ranged comes first: the Altar-door
// method and 6:0 kiting are done in it (the guide's Altar-door section points to the Ranged (Solo) setup).
//
// What differs from the guide, and why:
// - Off a Slayer task: the Slayer helmet (i) the guide puts first is left out (Ranged: Crystal helm; Magic:
//   Ancestral hat).
// - Its Ring of suffering (i) is the charged Ring of suffering (ri): the uncharged ring does not recoil.
// - Divine bastion potions are not drinkable in the client: Bastion potion(4).
// - Bones to peaches and Teleport to house tablets and Explorer's ring 4 do nothing in a simulator: one more
//   anglerfish each, as the guide's "rest high-healing food".
// - The two-handed weapons (Bow of Faerdhinen, Tumeken's shadow) leave the shield slot empty.
// - Melee: the guide's body is Torva platebody "only if flicking", Masori body (f) otherwise. The simulator's
//   player flicks: Torva.
// - The guide does not name the blowpipe's darts: dragon darts (inferred).
const anglerfish = 13441;
const brew = 6685; // Saradomin brew(4)
const superRestore = 3024; // Super restore(4)
const karambwan = 3144; // Cooked karambwan
const superCombat = 12695; // Super combat potion(4)
const stamina = 12625; // Stamina potion(4)
const bastion = 22461; // Bastion potion(4), for the guide's Divine bastion potion(4)
const divineRunePouch = 27281;
const runePouch = 12791;
const blood = 565;
const death = 560;
const soul = 566;
const water = 555;

export const generalGraardorLoadouts = {
  ranged: {
    name: "Ranged (Bow of Faerdhinen)",
    equipment: {
      head: 23971, // Crystal helm, with the Bow of Faerdhinen and full crystal armour
      cape: 28951, // Dizana's quiver
      amulet: 33639, // Necklace of rupture
      weapon: 25865, // Bow of Faerdhinen
      body: 23975, // Crystal body
      legs: 23979, // Crystal legs
      hands: 26235, // Zaryte vambraces
      boots: 31097, // Avernic treads (max)
      ring: 20657, // Ring of suffering (ri)
    },
    // WIKI, rows of four: Kodai wand, Occult necklace, 2 Divine bastion potion(4) / 2 Saradomin brew(4), 2 Cooked
    // karambwan / the same again / 8 Super restore(4) / 2 Super restore(4), Stamina potion(4), Teleport to house /
    // Divine rune pouch, Toxic blowpipe, Bones to peaches, Explorer's ring 4.
    inventory: [
      21006, 12002, bastion, bastion, // Kodai wand, Occult necklace
      brew, brew, karambwan, karambwan,
      brew, brew, karambwan, karambwan,
      ...Array(8).fill(superRestore),
      superRestore, superRestore, stamina, anglerfish, // the guide's Teleport to house
      divineRunePouch, 12926, anglerfish, anglerfish, // Toxic blowpipe; the guide's Bones to peaches, Explorer's ring 4
    ],
    supplies: {
      equippedAmmo: { id: 20232 }, // War blessing
      quiverAmmo: null,
      runePouch: { kind: "divine", slots: [{ id: blood }, { id: death }, { id: soul }, null] }, // WIKI: Blood Barrage
      blowpipe: { id: 11230 }, // Dragon dart
      selectedSpell: "Blood Barrage",
      spellbook: "ancient",
    },
  },
  magic: {
    name: "Magic (Tumeken's shadow)",
    equipment: {
      head: 21018, // Ancestral hat
      cape: 21795, // Imbued zamorak cape
      amulet: 12002, // Occult necklace
      weapon: 27275, // Tumeken's shadow
      body: 21021, // Ancestral robe top
      legs: 21024, // Ancestral robe bottom
      hands: 31106, // Confliction gauntlets
      boots: 31097, // Avernic treads (max)
      ring: 28313, // Magus ring
    },
    // WIKI: Kodai wand, Saturated heart, 2 Saradomin brew(4), 8 Anglerfish, 11 Super restore(4), Teleport to house,
    // Stamina potion(4), Divine rune pouch, Bones to peaches, Explorer's ring 4.
    inventory: [
      21006, 27641, brew, brew, // Kodai wand, Saturated heart
      ...Array(8).fill(anglerfish),
      ...Array(11).fill(superRestore),
      anglerfish, stamina, divineRunePouch, anglerfish, // the guide's Teleport to house and Bones to peaches
      anglerfish, // the guide's Explorer's ring 4
    ],
    supplies: {
      equippedAmmo: { id: 20232 }, // War blessing
      quiverAmmo: null,
      // WIKI: Ice Barrage and Blood Barrage
      runePouch: { kind: "divine", slots: [{ id: soul }, { id: blood }, { id: death }, { id: water }] },
      blowpipe: null,
      selectedSpell: "Blood Barrage",
      spellbook: "ancient",
    },
  },
  melee: {
    name: "Melee (Osmumten's fang)",
    equipment: {
      head: 26382, // Torva full helm
      cape: 21295, // Infernal cape
      amulet: 24780, // Amulet of blood fury
      weapon: 26219, // Osmumten's fang
      body: 26384, // Torva platebody
      shield: 34719, // Rondache
      legs: 26386, // Torva platelegs
      hands: 7462, // Barrows gloves
      boots: 31097, // Avernic treads (max)
      ring: 25975, // Lightbearer
    },
    // WIKI: Blood ancient sceptre, Virtus robe top, Saradomin godsword, Rune pouch, 3 Super combat potion(4),
    // 5 Super restore(4), 8 Saradomin brew(4), 6 Anglerfish, Bones to peaches, Teleport to house.
    inventory: [
      28260, 26243, 11806, runePouch, // Blood ancient sceptre, Virtus robe top, Saradomin godsword
      superCombat, superCombat, superCombat,
      ...Array(5).fill(superRestore),
      ...Array(8).fill(brew),
      ...Array(6).fill(anglerfish),
      anglerfish, anglerfish, // the guide's Bones to peaches and Teleport to house
    ],
    supplies: {
      equippedAmmo: { id: 20223 }, // Unholy blessing
      quiverAmmo: null,
      runePouch: { kind: "standard", slots: [{ id: blood }, { id: death }, { id: soul }] }, // WIKI: Blood Barrage
      blowpipe: null,
      selectedSpell: "Blood Barrage",
      spellbook: "ancient",
    },
  },
};
