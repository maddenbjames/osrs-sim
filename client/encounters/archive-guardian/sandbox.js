// The Archive Guardian in the sandbox (client/encounters/sandbox/): its
// catalog entry, in the format sandbox/catalog.js describes, from
// encounter.js, ids.js and presentation.js. It flies after its target and
// throws rocks every 5 ticks, slams what stands beside it, and below a third
// of its hitpoints it is enraged and fires its Hyper Beam every other attack
// (`enrage`, an attack `enragedOnly`). Its stats are its fight's own (it is
// not in the monster table): those of its flight, with its grounded
// hitpoints. What is its chamber's is left out: its shield and the fall
// that grounds it, the vines, the mushrooms and the four batteries. Its own
// fight never reads this file.
import { npcTypeIds, seqIds, spotAnims } from "./ids.js";
import { archiveGuardianStats, archiveGuardianHitpoints } from "./encounter.js";

// encounter.js: the rocks leave 48 cycles in and land at 116 (OBS, 21 of 21), from the ground to the ground, slope 127.
const rocks = { spotAnimId: spotAnims.rockProjectile, startDelayCycles: 48, endDelayCycles: 116, slope: 127, startOffset: 0, startHeight: 0, endHeight: 0 };
const clips = { rocks: seqIds.rocks, slam: seqIds.slam, beam: seqIds.hyperBeam };

export const archiveGuardianSandboxEntries = [
  {
    // encounter.js: an attack every 5 ticks (OBS); size 5 (CACHE).
    id: "archive_guardian", name: "Archive Guardian", group: "Bosses", npcTypeId: npcTypeIds.flying, size: 5, attackSpeed: 5,
    formulaStats: archiveGuardianStats(false), hitpoints: archiveGuardianHitpoints,
    attacks: [
      // encounter.js: rocks up to 50 (WIKI), from afar (inferred: 10 tiles, the chamber's half).
      { style: "range", range: 10, clip: "rocks", maxHit: 50, flight: rocks },
      // encounter.js: the slam, up to 50 (inferred there), a tick after it (OBS); here beside it (it slams who is under it).
      { style: "melee", range: 1, clip: "slam", maxHit: 50, impactDelayTicks: 1 },
      // encounter.js: enraged, the Hyper Beam every other attack, 96 (WIKI), 10 ticks after it starts (OBS).
      { style: "magic", range: 15, clip: "beam", maxHit: 96, impactDelayTicks: 10, everyNth: 2, enragedOnly: true },
    ],
    // encounter.js: enraged below a third of its hitpoints (WIKI).
    enrage: { belowFraction: 1 / 3, attackSpeed: 5 },
    spotAnimIds: [spotAnims.hyperBeam, spotAnims.rocks],
    idleSeqId: seqIds.flyingIdle, walkSeqId: seqIds.flyingIdle, deathSeqId: seqIds.death, clips,
  },
];
