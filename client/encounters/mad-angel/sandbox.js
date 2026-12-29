// The Mad Angel in the sandbox (client/encounters/sandbox/): her catalog
// entry, in the format sandbox/catalog.js describes. Her blast (the ball of
// light bounced off the nave's floor), her sweeps and her enrage are her
// nave's: here she is the plain version, her swing and, every fourth attack
// (after three swings, encounter.js), her smite. Her own fight never reads
// this file.
import { npcTypeIds, seqIds, spotAnims } from "./ids.js";

export const madAngelSandboxEntries = [
  {
    id: "mad_angel", name: "Mad Angel", group: "Bosses", npcTypeId: npcTypeIds.madAngel, size: 3, attackSpeed: 6, // TABLE, WIKI, OBS: 6 ticks apart
    attacks: [
      { style: "melee", range: 1, clip: "melee", maxHit: 31, impactDelayTicks: 2 }, // WIKI: up to 31; OBS: its hitsplat 2 ticks after the swing
      // WIKI: her lightning, up to 32, for Protect from Magic; OBS: it strikes 6 ticks after her smite, the impact on
      // its target. inferred: its reach, the nave's width.
      { style: "magic", range: 10, clip: "smite", maxHit: 32, impactDelayTicks: 6, everyNth: 4, targetGraphic: { spotAnimId: spotAnims.smiteImpact, height: 0 } },
    ],
    // She walks after her target with her stand: the cache gives her no walk.
    idleSeqId: seqIds.idle, deathSeqId: seqIds.death,
    clips: { melee: seqIds.melee, smite: seqIds.smite },
    spotAnimIds: [spotAnims.smite],
  },
];
