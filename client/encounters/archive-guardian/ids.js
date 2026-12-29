// The Archive Guardian's ids and its chamber's tiles. The ids are the game
// cache's (CACHE: `node tools/cache-objects.mjs npc 16657 ... 16664`) and the
// recording's (OBS (REC): outside.wiki/vaerric/fight/JifG6Bs1xiWcVmrCQTT9JA, a
// trio's raid of The Fractured Archive, game revision 243, its first room from
// tick 31 to 265). The room is an instance of map square 64,87 (region 16471),
// level 0, copied unrotated: a tile here is the recording's world tile minus
// (4096, 5568).
export const npcTypeIds = {
  dormant: 16657, // CACHE "Inert Guardian", 5 x 5, stands 14757: the Guardian before it is touched
  flying: 16659, // CACHE "Archive Guardian", 5 x 5; WIKI the flying form
  grounded: 16660, // CACHE, WIKI the grounded form
  defeated: 16658, // CACHE "Archive Guardian", stands 14758; OBS (REC) its form 7 ticks after its death
  batteryInactive: 16661, // CACHE "Inert Guardian", 2 x 2: before the fight
  battery: 16662, // CACHE, stands 15024; OBS (REC) the four become this as the fight starts
  batteryDestroyed: 16663, // CACHE; OBS (REC) 2 to 3 ticks after one dies
  vine: 16664, // OBS (REC): the vines of the grounded phase
};

export const seqIds = {
  dormant: 14757, // CACHE
  wake: 14755, // OBS (REC): touched, 5 ticks before it flies
  flyingIdle: 14745, // CACHE, OBS (REC)
  rocks: 14751, // OBS (REC, 21 throws): the ranged rock throw
  slam: 14752, // OBS (REC): when its target stood under it the tick before
  chase: 14750, // OBS (REC, 2): it flies to a target far off, in a tick
  mushrooms: 14753, // OBS (REC, 5 of 5 mushroom casts)
  hyperBeam: 14754, // OBS (REC, 3 of 3 beams)
  land: 14747, // OBS (REC, 2): it falls to the ground
  groundedIdle: 14746, // OBS (REC): its pose while grounded
  rise: 14748, // OBS (REC, 2): back into the air
  death: 14749, // OBS (REC)
  defeatedIdle: 14758, // CACHE
  batteryIdle: 15024, // CACHE, OBS (REC)
  batteryDeath: 15025, // OBS (REC, 4 of 4)
  vineSpawn: 14771, // OBS (REC, 16 of 16)
  vineSwipe: 14768, // OBS (REC, 3 swipes a vine)
  vineDespawn: 14769, // OBS (REC, 16 of 16)
  vineIdle: 14770, // CACHE: the vine's stand animation
};

export const spotAnims = {
  wake: 4206, // OBS (REC): on it as it is touched
  rocks: 4199, // OBS (REC): on it as it throws
  rockProjectile: 4201, // OBS (REC): the rocks, at each player in front of it
  mushrooms: 4205, // OBS (REC)
  hyperBeam: 4204, // OBS (REC)
  land: 4202, // OBS (REC): on it as it falls
  landDust: 4389, // OBS (REC): on its middle tile as it lands, 253 below
  rise: 4203, // OBS (REC)
  death: 4345, // OBS (REC): 200 high
  vine: 4208, // OBS (REC): on each vine as it grows
};

// OBS (REC, 30 mushrooms): a mushroom is a map object that changes as it grows
// (62578, its animation 14756), is ripe 3 ticks on (62579, 8631) and bursts when a
// player comes beside it (62580, 8632): gone 2 ticks after that.
export const mushroomLocs = { growing: 62578, ripe: 62579, bursting: 62580 };
export const mushroomSeqs = { growing: 14756, ripe: 8631, bursting: 8632 };

export const mapSquare = { x: 64, y: 87 }; // OBS (REC): the scene's templates
export const bossSize = 5; // CACHE
export const batterySize = 2; // CACHE
// OBS (REC): its south-west tile (the Inert Guardian, and object 62800 there in the cache).
export const bossStart = [29, 29];
// OBS (REC): where the tank stood for its first attacks, three tiles south of it.
export const playerStart = [31, 25];

// OBS (REC): the four batteries' south-west tiles. WIKI (Strategies): the south-west
// and north-east are in melee's reach, the north-west only in ranged and magic's, the
// south-east in nobody's: only the Hyper Beam destroys it.
export const batteries = [
  { id: "archive-battery-sw", corner: "south-west", position: [18, 24], reach: "any" },
  { id: "archive-battery-nw", corner: "north-west", position: [18, 37], reach: "distance" },
  { id: "archive-battery-ne", corner: "north-east", position: [43, 37], reach: "any" },
  { id: "archive-battery-se", corner: "south-east", position: [43, 24], reach: "none" },
];

export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
// Within a footprint of `size` from its south-west tile.
export const within = (position, size, [x, y]) => x >= position[0] && x < position[0] + size && y >= position[1] && y < position[1] + size;
// Edge to edge, Chebyshev: 0 under it, 1 beside it (diagonally too).
export const edgeDistance = (position, size, [x, y]) =>
  Math.max(Math.max(position[0] - x, 0, x - (position[0] + size - 1)), Math.max(position[1] - y, 0, y - (position[1] + size - 1)));
export const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
export const centreOf = (position, size = bossSize) => [position[0] + (size >> 1), position[1] + (size >> 1)];

// OBS (REC, the room's objects on plane 0): the walls of its east and west sides, which stop the Hyper
// Beam: the pillars (object 63197, 2 x 2), the wall pieces at their sides (4451, a wall), and the
// low walls between them and by the batteries (62582, 2 x 1, turned on the sides). Tiles, as "x,y".
const pillarTiles = [[22, 22], [22, 28], [22, 35], [22, 41], [41, 22], [41, 28], [41, 35], [41, 41]]
  .flatMap(([x, y]) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]);
const wallPieceTiles = [21, 22, 40, 41].flatMap((x) => [21, 22, 27, 28, 34, 35, 40, 41].map((y) => [x, y]));
const lowWallTiles = [
  ...[[22, 24], [22, 26], [40, 24], [40, 26], [40, 37], [40, 39]].flatMap(([x, y]) => [[x, y], [x, y + 1]]),
  ...[[18, 21], [20, 21], [43, 21], [45, 21], [43, 28], [45, 28], [43, 41], [45, 41]].flatMap(([x, y]) => [[x, y], [x + 1, y]]),
];
export const beamWalls = new Set([...pillarTiles, ...wallPieceTiles, ...lowWallTiles].map((tile) => tile.join()));
