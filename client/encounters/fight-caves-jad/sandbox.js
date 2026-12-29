// TzTok-Jad and his Yt-HurKot in the sandbox (client/encounters/sandbox/):
// their catalog entries, in the format sandbox/catalog.js describes. His
// fight's rules that the sandbox has no way to give (the healers' four
// corners, the hit under 150 that calls them) are the plain version here, as
// the Inferno's Jad is in inferno/sandbox.js. His own fight never reads this
// file. Sources as in jad.js.
import { npcTypeIds, seqIds, spotAnims } from "./ids.js";

// jad.js: the fireball's three parts, 2 cycles and 8 a tile.
const fireball = {
  timing: { delay: 2, lengthAdjustment: 0, stepMultiplier: 8, progress: 32 },
  spotAnims: [
    { spotAnimId: spotAnims.magicTravel, start: 2, end: 2 },
    { spotAnimId: spotAnims.magicFollow, start: 6, end: 6 },
    { spotAnimId: spotAnims.magicEnd, start: 10, end: 12 },
  ],
  slope: 16, startOffset: 32, startHeight: 512, endHeight: 124,
};

export const fightCavesJadSandboxEntries = [
  {
    id: "fight_caves.jad", name: "TzTok-Jad", group: "Bosses", npcTypeId: npcTypeIds.jad, size: 5, attackSpeed: 8, // TABLE; OBS (Roe, jad.md 3.2)
    // jad.js: three ticks from the animation to the release, the ranged hit two after it; WIKI max hits 97, 97, 95;
    // the melee every 4 ticks. His four healers below 150 of his 250 (jad.js; in the sandbox 4 to 8 tiles away, inferred).
    summons: [{ belowFraction: 0.6, npc: "fight_caves.jad_healer", count: 4, distance: { min: 4, max: 8 } }],
    attacks: [
      { style: "melee", range: 1, clip: "melee", maxHit: 97, attackSpeed: 4 },
      { style: "range", range: 15, clip: "range", maxHit: 97, windupTicks: 3, impactDelayTicks: 2, targetGraphic: { spotAnimId: spotAnims.rockSmash, height: 92 } },
      { style: "magic", range: 15, clip: "magic", maxHit: 95, windupTicks: 3, parts: fireball },
    ],
    idleSeqId: seqIds.jadIdle, walkSeqId: seqIds.jadWalk, deathSeqId: seqIds.jadDeath,
    clips: { melee: seqIds.jadMelee, range: seqIds.jadRange, magic: seqIds.jadMagic },
  },
  {
    id: "fight_caves.jad_healer", name: "Yt-HurKot (Fight Caves)", group: "TzTok-Jad", npcTypeId: npcTypeIds.healer, size: 1, attackSpeed: 4, // TABLE
    // jad.js: it heals its Jad 5 every 4 ticks from beside him until something hits it; then it fights that, up to 14.
    attacks: [{ style: "melee", range: 1, clip: "attack", maxHit: 14 }],
    supports: { reach: 1, everyTicks: 4, heal: [5, 5], clip: "heal", graphic: { spotAnimId: spotAnims.heal, height: 256, delayCycles: 0 } },
    idleSeqId: seqIds.healerIdle, walkSeqId: seqIds.healerWalk, deathSeqId: seqIds.healerDeath,
    clips: { attack: seqIds.healerAttack, heal: seqIds.healerHeal },
  },
];
