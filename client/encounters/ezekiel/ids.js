// Ezekiel's ids and his room's tiles. The ids are the game cache's (CACHE:
// `node tools/cache-objects.mjs npc 16652 16653 16654 16655 16656`) and the
// recordings' (OBS (REC): outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw, a
// raid of The Fractured Archive by four, game revision 243, his room from tick
// 280 to 551, read tick by tick; the same ids in the three of sendtherapy, below).
// The room is an instance of map square 63,86 (region 16214), level 0, copied
// unrotated: a tile here is the recording's world tile minus (4032, 5504).
export const npcTypeIds = {
  ezekiel: 16652, // CACHE "Ezekiel", 3 x 3, stands 14683, walks 14684
  animatedSword: 16653, // CACHE "Animated Sword", 3 x 3, stands 14707: the swords of his special
  fallenSword: 16654, // CACHE, 3 x 3, stands 14729; OBS (REC): the seven that drop round the middle in his last phase
  lightningSword: 16655, // CACHE, 1 x 1, stands 14713; OBS (REC): the three in a V under him in his last phase
  sword: 16656, // CACHE "Sword", 3 x 3, stands 14690; OBS (REC): where he stood, as he dies
};

export const seqIds = {
  idle: 14683, // CACHE, OBS (REC): his pose standing
  walk: 14684, // CACHE, OBS (REC): his pose walking
  cleave: 14685, // OBS (REC, 74 cleaves in 4 raids)
  special: 14687, // OBS (REC, 18 of 18): the Star Explosion and the swords
  magic: 14686, // OBS (REC2, 1 of 1, SzJnqG): his magic attack, the tank under him
  stunned: 14691, // OBS (REC, 17 of 17): "Agh!", a sword struck him
  stunnedPose: 14692, // OBS (REC, 17 of 17): the pose he holds, stunned, until he recovers
  recover: 14693, // OBS (REC, 16 of 16): 8 ticks after it
  strengthen: 14688, // OBS (REC2, 3 of 3): "Saradomin, give me strength.", no sword struck him
  enrage: 14694, // OBS (REC, 4 of 4): his last phase begins
  lastPhasePose: 14696, // OBS (REC, 4 of 4): the pose he holds from his enrage to his death
  death: 14697, // OBS (REC, 4 of 4)
  animatedSword: 14707, // CACHE
  fallenSword: 14729, // CACHE
  lightningSword: 14713, // CACHE
  sword: 14690, // CACHE
};

// OBS (REC, 4 of 4, the same in both rooms seen): the animation each fallen sword drops with, and the pose it then
// holds, by its block's south-west tile (a 3 x 3 of the 9 x 9 middle).
export const fallenSwordDrops = {
  "27,33": { drop: 14731, hold: 14732 }, "30,33": { drop: 14733, hold: 14734 }, "33,33": { drop: 14735, hold: 14736 },
  "27,30": { drop: 14739, hold: 14740 }, "33,30": { drop: 14737, hold: 14738 },
  "27,27": { drop: 14741, hold: 14742 }, "30,27": { drop: 14743, hold: 14744 }, "33,27": { drop: 14731, hold: 14732 },
};
// OBS (REC, 4 of 4): the V's swords, the tip toward the middle and the two at his sides (left and right as he faces
// it): their animations as they come, the pose each then holds, as he dies, and the spot animation on each as it is
// struck.
export const lightningSwords = {
  tip: { rise: 14710, hold: 14713, fall: 14712, struck: 4182 },
  left: { rise: 14718, hold: 14721, fall: 14720, struck: 4190 },
  right: { rise: 14722, hold: 14725, fall: 14724, struck: 4194 },
};
// OBS (REC, 4 of 4): each of the V's swords comes with a model of its own in place of its type's (62639, CACHE), its hilt
// coloured: the tip 62639, the left 62641 and the right 62642 (by its tile, as the animations above), in every raid.
export const veeModels = { tip: 62639, left: 62641, right: 62642 };

export const spotAnims = {
  special: 4169, // OBS (REC, 18 of 18): on him as he casts
  magic: 4167, // OBS (REC2, 1 of 1): on him as he casts his magic attack
  magicHit: 4168, // OBS (REC2, 4 of 4): on each player, 30 cycles after (no projectile)
// The floor's graphics: OBS (REC): their z is -250, the floor's own height there; drawn on the floor (height 0).
  star: [4170, 4171, 4172], // OBS (REC): on each tile of the star, 36, 66 and 96 cycles on
  cleave: 4394, // OBS (REC): on each of the 13 tiles it strikes
  enrage: [4175, 4177], // OBS (REC, 4 of 4): on him as his last phase begins
  lightning: [4197, 4198], // OBS (REC): on each tile struck, the one or the other at random
};

export const mapSquare = { x: 63, y: 86 }; // OBS (REC): the scene's templates
export const bossSize = 3; // CACHE
export const swordSize = 3; // CACHE
// His south-west tile as the fight starts: the middle of the floor (30 to 32, as the middle 3 x 3). In the game he walks
// round the room before the fight, so he is found where his walk took him: OBS (REC) 32,32 in 4s6ZkB, 33,33, 27,33 and
// 27,27 in the others. Here he stands in the middle instead.
export const bossStart = [30, 30];
// OBS (REC, 21 players in 4 raids): each comes in from the east, from 42,31 to 34,31 in a tick, and the fight starts as the
// first of them does.
export const playerStart = [34, 31];

// CACHE (the map's collision): the floor is the 9 x 9 from 27 to 35; OBS (REC, 18 stars): the star is cut off at its
// edges. OBS (REC, 64 swords): the swords stand off it, their south-west tiles at x (or y) 24 and 36, and fly from the
// one to the other.
export const roomLow = 24;
export const roomHigh = 36;
export const platform = { low: 27, high: 35 };
export const middle = { low: 30, high: 32 }; // OBS (REC): the 3 x 3 the players are held in at the last
// OBS (REC, REC2 and REC3, 13 of 13): his south-west tile in his last phase, by the side of the middle he went to; and
// his facing there: the west 7 times, the south and the east 3 each, the north never.
export const lastPhasePlaces = {
  west: { position: [27, 30], facing: 1536 },
  south: { position: [30, 27], facing: 1024 },
  east: { position: [33, 30], facing: 512 },
  north: { position: [30, 33], facing: 0 }, // inferred: as the south, turned
};

// The swords of his special, by their south-west tiles (WIKI: three or four, "at the edges of the arena in one of
// eleven possible configurations"). OBS (REC and REC2, 44 specials in 8 raids): each pair of four shares a lane and
// the two fly at each other; three stand along one edge. All eleven seen: nine sets of four and two rows, the west
// edge and the north; no row along the south or the east (0 of 19 rows).
// A row of three flies in the order given (OBS (REC and REC2, 19 rows): the west edge north to south, the north edge
// west to east).
export const swordFours = [
  [[27, 36], [27, 24], [24, 30], [36, 30]], // OBS: 9 of 25
  [[33, 36], [33, 24], [24, 33], [36, 33]], // 2
  [[33, 36], [33, 24], [24, 30], [36, 30]], // 4
  [[24, 32], [36, 32], [24, 28], [36, 28]], // 2
  [[32, 36], [32, 24], [28, 36], [28, 24]], // 2
  [[27, 36], [27, 24], [24, 33], [36, 33]], // 2
  [[33, 36], [33, 24], [24, 27], [36, 27]], // 1 (REC2)
  [[24, 28], [36, 28], [24, 33], [36, 33]], // 1 (REC2)
  [[30, 36], [30, 24], [24, 33], [36, 33]], // 1 (REC2)
];
export const swordRows = [
  [[24, 33], [24, 30], [24, 27]], // OBS: 6 of 19
  [[27, 36], [30, 36], [33, 36]], // 13
];
// OBS (REC and REC2): a row 19 times of 44. inferred: a row or a set of four, half and half, and then any of its kind.
export const swordRowShare = 0.5;

export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
export const within = (position, size, [x, y]) => x >= position[0] && x < position[0] + size && y >= position[1] && y < position[1] + size;
// Edge to edge, Chebyshev: 0 under it, 1 beside it (diagonally too).
export const edgeDistance = (position, size, [x, y]) =>
  Math.max(Math.max(position[0] - x, 0, x - (position[0] + size - 1)), Math.max(position[1] - y, 0, y - (position[1] + size - 1)));
export const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
export const centreOf = (position, size = bossSize) => [position[0] + (size >> 1), position[1] + (size >> 1)];
