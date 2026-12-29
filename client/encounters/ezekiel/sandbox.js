// Ezekiel in the sandbox (client/encounters/sandbox/): his catalog entry, in
// the format sandbox/catalog.js describes, from encounter.js, ids.js and
// presentation.js. He walks after his target and cleaves beside it every 5
// ticks, or casts at it from afar; below 35% of his hitpoints he takes his
// last phase's pose and fights faster (`enrage`). His stats are his fight's
// own (he is not in the monster table). What is his room's is left out: the
// Star Explosion and the Animated Swords that fly across the room, the stun
// they give him, the swords of his last phase and its lightning. His own
// fight never reads this file.
import { npcTypeIds, seqIds, spotAnims } from "./ids.js";
import { ezekielStats, ezekielHitpoints } from "./encounter.js";

const clips = { cleave: seqIds.cleave, magic: seqIds.magic, enrage: seqIds.enrage };

export const ezekielSandboxEntries = [
  {
    // encounter.js: his cleaves 5 ticks apart (OBS), size 3 (CACHE).
    id: "ezekiel", name: "Ezekiel", group: "Bosses", npcTypeId: npcTypeIds.ezekiel, size: 3, attackSpeed: 5,
    formulaStats: ezekielStats(), hitpoints: ezekielHitpoints,
    attacks: [
      // encounter.js: the cleave, up to 77 (WIKI), at once (OBS).
      { style: "melee", range: 1, clip: "cleave", maxHit: 77, impactDelayTicks: 0, targetGraphic: { spotAnimId: spotAnims.cleave, height: 0 } },
      // encounter.js: his magic, up to 77 (inferred there), 2 ticks after it (OBS); its reach inferred, the room's width.
      { style: "magic", range: 12, clip: "magic", maxHit: 77, impactDelayTicks: 2, targetGraphic: { spotAnimId: spotAnims.magicHit, height: 0 } },
    ],
    // encounter.js: his last phase at 35% of his hitpoints (WIKI, OBS); inferred: an attack every 4 ticks in it.
    enrage: { belowFraction: 0.35, attackSpeed: 4, clip: "enrage" },
    spotAnimIds: [spotAnims.magic],
    idleSeqId: seqIds.idle, walkSeqId: seqIds.walk, deathSeqId: seqIds.death, clips,
  },
];
