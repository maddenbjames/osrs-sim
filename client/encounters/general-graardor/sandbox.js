// General Graardor and his bodyguards in the sandbox (client/encounters/sandbox/):
// their catalog entries, in the format sandbox/catalog.js describes. The
// stronghold's doors and altar (the red-X stalls) are his room's: here each
// is the plain version of what it does in encounter.js. His own fight never
// reads this file.
import { graardorNpcTypeId, grimspikeNpcTypeId, steelwillNpcTypeId, strongstackNpcTypeId } from "./encounter.js";

// encounter.js: the projectiles' timings (inferred there).
const timing = { delay: 41, lengthAdjustment: 5, stepMultiplier: 5, progress: 64 };
// CACHE (presentation.js): the bodyguards share their stand, walk and death.
const sergeant = { group: "General Graardor", size: 1, attackSpeed: 5, idleSeqId: 6153, walkSeqId: 6152, deathSeqId: 6156 }; // WIKI, TABLE: 5 ticks

export const generalGraardorSandboxEntries = [
  {
    id: "general_graardor", name: "General Graardor", group: "Bosses", npcTypeId: graardorNpcTypeId, size: 4, attackSpeed: 6, // WIKI, TABLE
    attacks: [
      { style: "melee", range: 1, clip: "melee", maxHit: 60 }, // WIKI, TABLE
      // WIKI: his shockwave, 15 to 35 (the sandbox rolls 0 to 35), and only from beside his target (encounter.js).
      { style: "range", range: 1, clip: "ranged", maxHit: 35, projectile: { spotAnimId: 1202, timing, slope: 5, startHeight: 40, endHeight: 36 }, targetGraphic: { spotAnimId: 1203 } },
    ],
    idleSeqId: 7017, walkSeqId: 7016, deathSeqId: 7020, // CACHE
    clips: { melee: 7018, ranged: 7021 }, // CACHE
  },
  {
    id: "general_graardor.strongstack", name: "Sergeant Strongstack", npcTypeId: strongstackNpcTypeId, ...sergeant,
    attacks: [{ style: "melee", range: 1, clip: "attack", maxHit: 15 }], // WIKI, TABLE
    clips: { attack: 6154 }, // CACHE
  },
  {
    id: "general_graardor.steelwill", name: "Sergeant Steelwill", npcTypeId: steelwillNpcTypeId, ...sergeant,
    // WIKI: across the chamber (16 tiles), up to 15; CACHE: its cast's graphic and projectile.
    attacks: [{ style: "magic", range: 16, clip: "attack", maxHit: 15, projectile: { spotAnimId: 1217, timing, slope: 12, startHeight: 43, endHeight: 36 } }],
    spotAnimIds: [1216],
    clips: { attack: 7071 }, // CACHE
  },
  {
    id: "general_graardor.grimspike", name: "Sergeant Grimspike", npcTypeId: grimspikeNpcTypeId, ...sergeant,
    attacks: [{ style: "range", range: 16, clip: "attack", maxHit: 21, projectile: { spotAnimId: 1220, timing, slope: 10, startHeight: 40, endHeight: 36 } }], // WIKI, TABLE
    clips: { attack: 7073 }, // CACHE
  },
];
