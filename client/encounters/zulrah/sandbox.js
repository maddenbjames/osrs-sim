// Zulrah and her snakelings in the sandbox (client/encounters/sandbox/): their
// catalog entries, in the format sandbox/catalog.js describes, from
// encounter.js and presentation.js. She never moves; she keeps to a form
// for a few attacks and dives into the next (`rotation`): green, ranged;
// red, the tail slam (melee from where she stands); blue, magic. Her
// snakelings come beside her by the clock (`spawnsEvery`). What is her
// shrine's is left out: her spots round the shrine and her four rotations,
// the toxic clouds and the venom, the pillars that shelter from the slam.
// Her own fight never reads this file.
import { zulrahNpcIds, zulrahSeqIds, zulrahSpotIds } from "./encounter.js";

// encounter.js: her shots, a timed projectile (delay 41, 5 a tile), 43 high to 31, slope 16.
const shot = (spotAnimId) => ({ spotAnimId, timing: { delay: 41, lengthAdjustment: 0, stepMultiplier: 5, progress: 0 }, slope: 16, startHeight: 43, endHeight: 31 });
// presentation.js: the clips every form plays.
const zulrahClips = { shoot: zulrahSeqIds.shoot, submerge: zulrahSeqIds.submerge, emerge: zulrahSeqIds.emerge, slam: zulrahSeqIds.meleeAttack };
const formLoad = (npcTypeId) => ({ npcTypeId, attackClips: zulrahClips, deathSeqId: zulrahSeqIds.submerge });

export const zulrahSandboxEntries = [
  {
    // encounter.js: an attack every 3 ticks (WIKI), size 5 (CACHE).
    id: "zulrah", name: "Zulrah", group: "Bosses", npcTypeId: zulrahNpcIds.serpentine, size: 5, attackSpeed: 3, immobile: true,
    attacks: [
      // encounter.js: up to 41 ranged and magic (WIKI). inferred: the shrine's width as their reach.
      { style: "range", range: 15, clip: "shoot", maxHit: 41, projectile: shot(zulrahSpotIds.rangedProjectile) },
      { style: "magic", range: 15, clip: "shoot", maxHit: 41, projectile: shot(zulrahSpotIds.magicProjectile) },
      // encounter.js: the tail slam lands 5 ticks after her focus (OBS), up to 41 (WIKI); from where she
      // stands, so its reach is hers (inferred: 15, as her shots), every 6 ticks (inferred: the slam's length).
      { style: "melee", range: 15, clip: "slam", maxHit: 41, windupTicks: 5, attackSpeed: 6 },
    ],
    // inferred: five attacks a form (her phases are 4 to 8 actions: rotations.js), green, red, blue in turn,
    // diving between them (encounter.js: submerge).
    rotation: { every: 5, styles: ["range", "melee", "magic"], switchClips: { range: "submerge", melee: "submerge", magic: "submerge" },
      npcTypeIds: { range: zulrahNpcIds.serpentine, melee: zulrahNpcIds.magma, magic: zulrahNpcIds.tanzanite } },
    // encounter.js: snakelings from her eggs, by the clock (inferred here: one every 24 ticks, 6 at most, beside her).
    spawnsEvery: { firstTicks: 24, everyTicks: 24, max: 6, distance: { min: 1, max: 3 }, cycle: ["zulrah.snakeling_melee", "zulrah.snakeling_magic"] },
    alsoLoads: [formLoad(zulrahNpcIds.magma), formLoad(zulrahNpcIds.tanzanite)],
    spotAnimIds: [zulrahSpotIds.snakelingSpawn],
    deathSeqId: zulrahSeqIds.submerge, clips: zulrahClips,
  },
  {
    // encounter.js: up to 15 (WIKI), every 3 ticks (WIKI), stab beside its target. Its venom is left out.
    id: "zulrah.snakeling_melee", name: "Snakeling (melee)", group: "Zulrah", npcTypeId: zulrahNpcIds.snakelingMelee, size: 1, attackSpeed: 3,
    attacks: [{ style: "melee", range: 1, clip: "attack", maxHit: 15 }],
    idleSeqId: 2405, deathSeqId: 2407, clips: { attack: 2408 }, // CACHE (presentation.js)
  },
  {
    // encounter.js: magic up to 15 from 10 tiles (WIKI), its projectile 1230 (CACHE).
    id: "zulrah.snakeling_magic", name: "Snakeling (magic)", group: "Zulrah", npcTypeId: zulrahNpcIds.snakelingMagic, size: 1, attackSpeed: 3,
    attacks: [{ style: "magic", range: 10, clip: "attack", maxHit: 15, projectile: { spotAnimId: zulrahSpotIds.snakelingMagic, timing: { delay: 10, lengthAdjustment: 0, stepMultiplier: 5, progress: 0 }, slope: 0, startHeight: 20, endHeight: 31 } }],
    idleSeqId: 2405, deathSeqId: 2407, clips: { attack: 2414 }, // CACHE (presentation.js)
  },
];
