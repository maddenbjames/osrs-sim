// Scurrius' ids and his lair's tiles. The ids are the game cache's, as
// RSPSApp/tsps (docs/scurrius.md, server/plugins/bosses/scurrius/) lists them
// from the cache and its rsprox captures. Tiles are local to map square
// 51,154 (region 13210): tsps gives them in world coordinates, and a local
// tile is the world one minus (3264, 9856). "Encounter Recorder" below is four
// solo kills recorded with that RuneLite plugin (rev 243, 2026-11-26).
export const npcTypeIds = {
  solo: 7222, // CACHE rat_boss_instance, 3x3; TABLE "Scurrius" (Solo), 500 hitpoints
  public: 7221, // CACHE rat_boss_normal; TABLE "Scurrius" (Group), 1,500 hitpoints. The set-up's public lair (encounter.js)
  rat: 7223, // CACHE rat_boss_giant_rat, 2x2; TABLE "Giant rat", 15 hitpoints
};

export const seqIds = {
  idle: 10687, // CACHE: the stand of his NPC type
  walk: 10690, // CACHE: the walk of his NPC type
  run: 10691, // OBS (Encounter Recorder): his pose on his two-tile-a-tick runs, to a pile (encounter.js)
  spawn: 10686, // CACHE npc_rat_boss_spawn_01 (tsps docs), OBS (Encounter Recorder)
  melee: 10693, // CACHE, OBS (Encounter Recorder): the tail swipe
  ranged: 10694, // CACHE, OBS (Encounter Recorder)
  magic: 10696, // CACHE, OBS (Encounter Recorder)
  stomp: 10698, // CACHE, OBS (Encounter Recorder): the stomp that brings the rubble down
  feedingIdle: 10689, // CACHE, OBS (tsps rsprox captures): his stand while he eats
  feedingRanged: 10695, // CACHE, OBS (Encounter Recorder)
  feedingMagic: 10697, // CACHE, OBS (Encounter Recorder)
  feedingStomp: 10699, // CACHE, OBS (Encounter Recorder)
  feedingSummon: 10703, // CACHE, OBS (Encounter Recorder): the rats called from the pile
  enragedSummon: 10706, // OBS (Encounter Recorder): the screech that calls them below 30%
  death: 10705, // CACHE, OBS (Encounter Recorder)
  ratIdle: 4931, // CACHE: the stand of the rat's NPC type
  ratWalk: 4932, // CACHE: the walk of the rat's NPC type
  ratAttack: 4933, // OBS (Encounter Recorder): each bite, 4 ticks apart (30 of 33 gaps)
  ratBlock: 4934, // OBS (Encounter Recorder): as the killing hit comes in, 12 of 19 deaths. Not played: the engine plays a block only on a hit the NPC lives through
  ratDeath: 4935, // OBS (Encounter Recorder): after the killing hit, in all 19 deaths
};

export const spotAnims = {
  magicCast: 2638, // CACHE vfx_rat_boss_* (tsps docs), OBS (Encounter Recorder): on him as he casts below 30%
  feedingMagicCast: 2639, // CACHE (tsps docs), OBS (Encounter Recorder): on him as he casts at a pile
  magicProjectile: 2640, // CACHE, OBS (Encounter Recorder): the bolt of electricity
  magicImpact: 2641, // CACHE, OBS (Encounter Recorder): on the player as it lands
  rangedProjectile: 2642, // CACHE, OBS (Encounter Recorder): the fur ball
  rangedImpact: 2643, // CACHE, OBS (Encounter Recorder)
  debris: 2644, // CACHE, OBS (Encounter Recorder): the falling rubble, on each of its tiles
};

// CACHE: the map square the lair is in.
export const mapSquare = { x: 51, y: 154 };
export const bossSize = 3; // CACHE
export const ratSize = 2; // CACHE

// OBS (Encounter Recorder): every rubble tile (290) and rat lands on this floor (tsps rsprox captures give its bounds).
export const floor = { minX: 26, maxX: 42, minY: 4, maxY: 19 };
// OBS (Encounter Recorder): he appears here, facing south (3 of 3 in the private lair).
export const bossStart = [37, 11];
// OBS (Encounter Recorder): below 30% he runs to the middle of the room (4 of 4).
export const centreTile = [34, 11];
// OBS (tsps rsprox captures): where a player lands, through the broken bars.
export const playerStart = [26, 12];
// OBS (Encounter Recorder: all three, and his facing): the tile he stands on to eat from each food pile (his south-west
// corner), the tile he faces as he eats, and the pile's side of him (he never
// steps off towards it). The piles are 2x2: north 34,20, east 43,11, south 34,2.
export const feedingSpots = [
  { name: "north", stand: [33, 17], face: [34, 20], pile: [0, 1] },
  { name: "east", stand: [40, 10], face: [43, 11], pile: [1, 0] },
  { name: "south", stand: [34, 4], face: [35, 3], pile: [0, -1] },
];

export const onFloor = ([x, y]) => x >= floor.minX && x <= floor.maxX && y >= floor.minY && y <= floor.maxY;
export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
