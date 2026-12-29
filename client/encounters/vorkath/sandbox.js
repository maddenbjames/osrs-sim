// Vorkath and her zombified spawn in the sandbox (client/encounters/sandbox/):
// their catalog entries, in the format sandbox/catalog.js describes. Her
// breaths of dragonfire, the fireball, the acid and the icy breath with its
// spawn are her crater's (they read the player's shield, potion and prayer):
// here she is the plain version, her ranged, magic and melee. Her own fight
// never reads this file.
import { npcTypeIds, seqIds, spotAnims } from "./ids.js";

// OBS (tsps): her shots leave 30 cycles in and land 70 + 5 a tile after; 35 to 31 high, slope 14. inferred: 4 tiles.
const shot = (spotAnimId) => ({ spotAnimId, startDelayCycles: 30, endDelayCycles: 90, slope: 14, startOffset: 128, startHeight: 35, endHeight: 31 });

export const vorkathSandboxEntries = [
  {
    id: "vorkath", name: "Vorkath", group: "Bosses", npcTypeId: npcTypeIds.vorkath, size: 7, attackSpeed: 5, // TABLE, WIKI
    immobile: true, // encounter.js: she never walks
    attacks: [
      { style: "melee", range: 1, clip: "melee", maxHit: 32 }, // WIKI: post-quest, beside her only
      // WIKI: post-quest max hits. inferred: their reach, the crater's width.
      { style: "range", range: 14, clip: "breath", maxHit: 32, flight: shot(spotAnims.rangedShot), targetGraphic: { spotAnimId: spotAnims.rangedImpact, height: 124 } },
      { style: "magic", range: 14, clip: "breath", maxHit: 30, flight: shot(spotAnims.magicShot), targetGraphic: { spotAnimId: spotAnims.magicImpact, height: 124 } },
    ],
    idleSeqId: seqIds.idle, deathSeqId: seqIds.death,
    clips: { melee: seqIds.melee, breath: seqIds.breath },
  },
  {
    // WIKI: it walks up to its target and explodes beside it for up to 60 (encounter.js: by its hitpoints left; here
    // the most, 60, beside it, inferred less further off); it never attacks otherwise.
    id: "vorkath.spawn", name: "Zombified Spawn", group: "Vorkath", npcTypeId: npcTypeIds.spawn, size: 1, attackSpeed: 4, // inferred: TABLE gives none
    attacks: [{ style: "melee", range: 1, clip: "explode" }],
    explodes: { fuseTicks: 1, onPlayer: [60, 30], onNpc: [60, 30], clip: "explode", spotAnimId: spotAnims.spawnExplosion }, // OBS: the hit a tick after it explodes
    spotAnimIds: [spotAnims.spawnExplosion],
    idleSeqId: seqIds.spawnIdle, walkSeqId: seqIds.spawnWalk, deathSeqId: seqIds.spawnDeath,
    clips: { explode: seqIds.spawnExplode },
  },
];
