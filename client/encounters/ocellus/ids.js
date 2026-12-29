// Ocellus's ids and his chamber's tiles. The ids are the game cache's (CACHE:
// `node tools/cache-objects.mjs npc 16671 ... 16677`) and the recordings'
// (OBS (REC): outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw, a raid of four
// of The Fractured Archive, game revision 243, his room from tick 1413 to 2374,
// read tick by tick; the five other raids of encounter.js for the counts). The
// room is an instance of map square 64,88 (region 16472) on PLANE 1, copied
// unrotated: a tile here is the recording's world tile minus (4096, 5632).
export const npcTypeIds = {
  dormant: 16673, // CACHE "Ocellus" (16671's form, as the recordings show him before the fight), stands 14804
  phase1: 16674, // CACHE "Ocellus", level 1,121; OBS (REC): his form as the fight starts
  phase2: 16675, // CACHE, OBS (REC, 6 of 6): his form 7 ticks after his shield breaks; no "Attack" option
  phase3: 16677, // CACHE "Ocellus", OBS (REC, 6 of 6): his form 116 ticks into his second phase
  blade: 16676, // CACHE "The Blade", 3 x 3, hitpoints 1,000, Defence 250, Magic 220; OBS (REC): in his second phase
};

export const seqIds = {
  idle: 14804, // CACHE: his stance
  move: 14805, // CACHE: his walk, his pose as he travels
  travel: 14806, // OBS (REC, 6 of 6): as he sets off for a quadrant
  arrive: 14807, // OBS (REC): as he comes to it
  gather: 14809, // OBS (REC): as he gathers energy through the cracks
  release: 14810, // OBS (REC, 8 of 8): the energy released, after the centre's fourth slam
  slam: 14811, // OBS (REC): his slam of the ring round him
  charge: 14812, // OBS (REC): a third or three quarters of his shield gone, before he teleports
  teleport: 14813, // OBS (REC): to the centre
  breakShield: 14814, // OBS (REC, 6 of 6): his shield gone
  phase2Start: 14837, // OBS (REC, 6 of 6): as he takes his second form
  phase2Idle: 14839, // CACHE: his second form's stance
  enough: 14878, // OBS (REC, 6 of 6): "This... is enough..."
  phase3Start: 14881, // OBS (REC, 6 of 6): as he takes his third form
  phase3Idle: 14840, // CACHE: his third form's stance
  portalOpen: 14830, // OBS (REC): the border's portals as the Blade comes
  // OBS (REC, 6 of 6, all 24 portals on one tick): the portals closing, 2 ticks after "This... is enough...", until
  // they go with the void's split 7 ticks later.
  portalClose: 14831,
};

export const spotAnims = {
  magicCast: 4228, // OBS (REC): on him as he throws the orange attack
  magicProjectile: 4229, // OBS (REC): the orange attack, at each player; Protect from Magic stops it
  rangedCast: 4231, // OBS (REC): on him as he throws the blue attack
  rangedProjectile: 4232, // OBS (REC): the blue attack; Protect from Missiles stops it
  slam: 4261, // OBS (REC): on him as he slams in a quadrant; not in the centre (encounter.js, slam())
  crackStrike: 4260, // OBS (REC, 6 of 6): on him as each crack strikes, in the quadrants and the centre
  swordGlow: 4304, // OBS (REC, 6 of 6): on the room's middle tile every 3 ticks (1 after the start, on its beat), until the sword goes
  charge: 4266, // OBS (REC)
  teleport: 4267, // OBS (REC)
  release: 4307, // OBS (REC): on each player, a tick before the release hits
  broken: 4268, // OBS (REC): on him as his second form comes
  laneProjectile: 4269, // OBS (REC): what a border portal fires across the quadrant
  pool: 4270, // OBS (REC): the purple pools before the orange portal
  orangePortalOpen: 4271, // OBS (REC)
  orangePortal: 4272, // OBS (REC): every tick while it is open
  orangePortalClose: 4273, // OBS (REC)
  bladeDischarge: 4305, // OBS (REC, 6 of 6): on him the tick before the Blade's stored damage reaches him, the first two times
  enoughMiddle: 4280, // OBS (REC): on the room's middle tile, "This... is enough..."
  enoughAfter: 4388, // OBS (REC, 6 of 6): on the middle tile a tick after
  thirdForm: 4345, // OBS (REC, 6 of 6): on him as his third form comes, 8 ticks after "This... is enough..." (at thirdFormHeight)
  enough: [4281, 4282, 4283], // OBS (REC): on him then
};

// OBS (REC, 6 raids): his third phase's sequences, by what the presentation calls them.
// OBS (REC, 6 of 6): the height his third form's graphic (spotAnims.thirdForm) plays at.
export const thirdFormHeight = 154;

export const voidSeqs = {
  voidMelee: 14842, // his melee
  voidShot: 14851, // the void shot, when he cannot reach
  sweep: 14846,
  spin: 14869, // Void Spin
  spinPulse: 14870, // from his second quadrant on
  spinEnd: 14871,
  untether: 14857,
  untetherFloat: 14858,
  untetherSlam: 14861,
  insolence: 14848,
  obliterate: 14859, // "Obliteration..."
  obliterateHold: 14860,
  destroy: 14862, // the quadrant destroyed
};
export const voidWalk = 14849; // OBS (REC): his pose as he moves in his third form
export const voidSpots = {
  // CACHE: VFX_OCELLUS_SPELL_ENTANGLE01_START, IDLE and END.
  vineStart: 4290,
  vineIdle: 4291,
  vineEnd: 4292,
  voidShotCast: 4294, // OBS (REC): on him, 30 cycles on
  voidShot: 4297, // OBS (REC): the projectile, at each player
  sweep: 4335, // OBS (REC): the sweep's band, ring by ring
  charge: 4331, // OBS (REC): on him as he charges
  chargeHold: 4332,
  destroy: [4334, 4333], // OBS (REC): on him as the quadrant goes
  split: [4391, 4392, 4393, 4390], // OBS (REC): out along the arms every 3 tiles as they fall
  splitMiddle: 4390, // OBS (REC): on the middle tile then
  spin: 4325, // OBS (REC): on him as he spins
  spinCharge: 4326, // OBS (REC): on him between the explosions, from his second quadrant on
  spinBurst: 4327, // OBS (REC): on him before his last explosion
  rubble: 4346, // OBS (REC): falling on each player's tile
  untetherCast: 4293, // OBS (REC): on each player, 4 ticks before each of his magic hits as he floats
  untetherCastWith: 4298, // OBS (REC, 7 Untethers in 3 raids): on each player with it, on the same tick
  untetherMark: 4321, // OBS (REC): on him 11 ticks before he slams
  untetherGlow: 4319, // OBS (REC): on his middle tile 4 ticks before he slams
  insolence: 4336, // OBS (REC): the band of each swing, ring by ring
};
// OBS (REC: the objects of 6 raids' phases 3, each at the tile the recording gives: its middle, of a size w x l): the
// arms falling (with their sequences) and fallen, and each quadrant's ruin as it is destroyed (15030).
export const voidLocs = {
  armsFalling: [
    { locId: 62929, tile: [31, 33], size: [3, 11], seqId: 15042 },
    { locId: 62930, tile: [23, 41], size: [11, 3], seqId: 15043 },
    { locId: 62931, tile: [31, 49], size: [3, 11], seqId: 15044 },
    { locId: 62932, tile: [39, 41], size: [11, 3], seqId: 15045 },
  ],
  armsFallen: [
    { locId: 62933, tile: [31, 33], size: [3, 11], seqId: 15046 },
    { locId: 62934, tile: [23, 41], size: [11, 3], seqId: 15047 },
    { locId: 62935, tile: [31, 49], size: [3, 11], seqId: 15048 },
    { locId: 62936, tile: [39, 41], size: [11, 3], seqId: 15049 },
  ],
  ruins: {
    southWest: [{ locId: 62937, tile: [25, 31], size: [9, 6] }, { locId: 62938, tile: [21, 36], size: [6, 8] }, { locId: 62939, tile: [27, 37], size: [8, 8] }],
    northWest: [{ locId: 62940, tile: [21, 47], size: [6, 9] }, { locId: 62941, tile: [26, 52], size: [8, 6] }, { locId: 62942, tile: [27, 46], size: [8, 8] }],
    northEast: [{ locId: 62943, tile: [37, 52], size: [9, 6] }, { locId: 62944, tile: [42, 47], size: [6, 8] }, { locId: 62945, tile: [36, 46], size: [8, 8] }],
    southEast: [{ locId: 62946, tile: [42, 35], size: [6, 9] }, { locId: 62947, tile: [37, 31], size: [8, 6] }, { locId: 62948, tile: [36, 37], size: [8, 8] }],
  },
  ruinSeqId: 15030,
  rockFalling: [15054, 15053, 15052], // OBS (REC): an arm's rocks as they fall, from its inner end
  debris: 62702, // OBS (REC): "Debris", where the Void Spin's rubble fell
  crack: 62703, // OBS (REC): Insolence's cracks; the band's far ring 62704
  crackEnd: 62704,
  crackFade: 14938, // OBS (REC): a crack the tick before it goes
};
// The player's jump from rock to rock: OBS (REC) 12196, as at Yama's stones; a forced move of 30 cycles in steps at
// its frames' ends (CACHE: frames of 3, 5, 4, 4, 2, 4, 4, 4, 3 and 4 cycles), as Yama's fullFightData.js has it.
const jumpFrames = [3, 5, 4, 4, 2, 4, 4, 4, 3, 4];
export const playerJump = {
  seqId: 12196,
  cycles: 30,
  steps: jumpFrames.map((_, i) => jumpFrames.slice(0, i + 1).reduce((sum, cycles) => sum + cycles, 0)).filter((cycle) => cycle < 30),
};

// OBS (REC, 6 raids): his fourth phase's sequences, spot animations and objects.
export const curseSeqs = {
  curseFloat: 14863, // he floats, the void under him
  curseHover: 14864,
  curseLand: 14865,
  curseBlast: 14844, // a Void Blast
  curseSiphon: 14855, // the second Soul Siphon of a cycle
  curseRelease: 14856,
  death: 14872,
};
export const curseSpots = {
  siphon: 4313, // on the player, as his hitpoints are taken
  siphonCast: 4315, // on him
  firstSiphon: 4316, // OBS (REC, 6 of 6): on him a tick after the cycle's first siphon
  fragmentBack: 4314, // OBS (REC, 6 raids): on the player as he takes his hitpoints back from the fragment
  fragment: 4311, // the Soul Fragment, as he floats
  fragmentRing: 4309, // ... and in the ring round him
  fragmentShown: 4310,
  fragmentTaken: 4312,
  chain: 4340, // the void chain over the player
  chainCrash: 4339, // where it crashes
  blastMelee: 4328, // on him as he charges a Void Blast: Protect from Melee stops it
  blastMagic: 4329,
  blastRanged: 4330,
  death: [4275, 4274, 4276], // on him as he dies
  // OBS (REC, 6 of 6): the void round him, on his middle tile (the game puts them on an NPC there, 16668): opening, every
  // 3 ticks while it lasts, closing; the ring beside him as he floats, then everything but it. CACHE: model 62686, a
  // starfield texture with a purple rim.
  innerVoid: [4367, 4368, 4369],
  outerVoid: [4370, 4371, 4372],
};
// CACHE (map square 64,88, plane 1) and OBS (REC: their objects in each raid): the room's floor is objects, two slabs a
// quadrant (south-west tile, shape 10, turned), and the arms between them; the game takes a quadrant's slabs away as it
// is destroyed, and the arms as they fall.
export const floorSlabs = {
  northWest: [{ locId: 62924, at: [18, 43], rotation: 1, size: [12, 9] }, { locId: 62925, at: [21, 43], rotation: 2, size: [9, 12] }],
  southWest: [{ locId: 62924, at: [21, 28], rotation: 0, size: [9, 12] }, { locId: 62925, at: [18, 31], rotation: 1, size: [12, 9] }],
  southEast: [{ locId: 62924, at: [33, 31], rotation: 3, size: [12, 9] }, { locId: 62925, at: [33, 28], rotation: 0, size: [9, 12] }],
  northEast: [{ locId: 62925, at: [33, 43], rotation: 3, size: [12, 9] }, { locId: 62926, at: [33, 44], rotation: 2, size: [9, 12] }],
};
// The map's objects the scene stops drawing once the arms fall (CACHE): the slabs (drawn again by the encounter while
// their quadrant stands), the arms, the corridor's end and the middle.
export const floorLocIds = [62924, 62925, 62926, 62927, 62928, 62950, 62954, 62955];
// OBS (REC, 6 of 6 raids, to the tick): "The Blade", the map's object on the middle tile (31,41; shape 10, unturned;
// animation 14873), the sword (CACHE: model 62699; the NPC's own model, 43034, is not it). On the tick the Blade (16676)
// comes it is swapped for 62707 (the same sword and animation, from its start); 27 ticks later for 62709 (animation
// 14875); and on the tick he says "This... is enough..." that goes, never to return.
// OBS (REC: objects of 4 raids, each placed by its tile, shape and rotation): a pair at each quadrant's outer corner, 62894
// (shape 22) and 62895 (shape 10, animated: 10772), standing until the quadrant is destroyed: they go on the tick its ruin
// comes. The map's are hidden from the split (by id, as the loc renderer hides) and the standing ones drawn by the scene.
export const cornerLocs = {
  southWest: [{ locId: 62894, tile: [22, 32], rotation: 0, shape: 22 }, { locId: 62895, tile: [22, 32], rotation: 0, shape: 10 }],
  northWest: [{ locId: 62894, tile: [22, 50], rotation: 1, shape: 22 }, { locId: 62895, tile: [22, 50], rotation: 3, shape: 10 }],
  northEast: [{ locId: 62894, tile: [40, 50], rotation: 2, shape: 22 }, { locId: 62895, tile: [40, 50], rotation: 2, shape: 10 }],
  southEast: [{ locId: 62894, tile: [40, 32], rotation: 3, shape: 22 }, { locId: 62895, tile: [40, 32], rotation: 1, shape: 10 }],
};
export const cornerLocIds = [62894, 62895];
// OBS (REC: 4 raids, to the tick): on the island he and the player are on, a pair of objects (shape 10) on its edge
// beside its two arms' middle rocks: each appears (63003 or 63004, 14977) 11 ticks after the arms fall, or 5 after a
// quadrant's ruin comes, the next tick stands (63000 or 63001, 14970), and on the tick he says his Obliteration line
// flashes (63006 or 63007, 14978) and goes. None on the last island. The two models: 62102 (the first of each pair) and
// 62103 (CACHE).
export const islandMarks = {
  tiles: {
    northEast: [{ tile: [39, 42], rotation: 1 }, { tile: [32, 48], rotation: 2 }],
    northWest: [{ tile: [30, 49], rotation: 0 }, { tile: [24, 42], rotation: 1 }],
    southWest: [{ tile: [23, 40], rotation: 3 }, { tile: [30, 34], rotation: 0 }],
    southEast: [{ tile: [32, 33], rotation: 2 }, { tile: [38, 40], rotation: 3 }],
  },
  appear: { locIds: [63003, 63004], seqId: 14977 },
  stand: { locIds: [63000, 63001], seqId: 14970 },
  flash: { locIds: [63006, 63007], seqId: 14978 },
  afterSplit: 11,
  afterRuin: 5,
};
// OBS (REC, 6 of 6 raids, to the tick): the vines across the corridor's end behind the player (31,28; 3x1, shape 22,
// unturned; CACHE: model 62273), open (62951, 15027) until he says "Now... ascension...": on that tick swapped for 62953
// (closing, 15028), 3 ticks later for 62952 (closed, 15029), which go with the corridor's end as the arms fall.
export const vineLocs = {
  tile: [31, 28],
  size: [3, 1],
  map: 62951,
  closing: { locId: 62953, seqId: 15028 },
  closed: { locId: 62952, seqId: 15029, after: 3 },
};
export const bladeLocs = {
  map: 62706,
  came: { locId: 62707, seqId: 14873 },
  rising: { locId: 62709, seqId: 14875, after: 27 },
};

// OBS (REC): the border's portals (map objects of shape 10), one every 2 tiles on each of the four arms between
// the quadrants: idle, and open (charging) for the 4 ticks before they fire.
export const portalLocs = { idle: 62684, open: 62685 };

// OBS (REC): a crack's graphics by the way its energy flows (toward him), [dx, dy]: the tip at its far end and
// the body of its telegraph, and its strike, along it from the far end to him. Each is three ids of a run of 24
// (4236 to 4259); CACHE: 4237, the east row's tip, the one the recordings never showed.
const crackIds = {
  "0,1": [4236, 4240, 4241],
  "0,-1": [4238, 4244, 4245],
  "-1,0": [4239, 4246, 4247],
  "1,0": [4237, 4242, 4243],
  "1,1": [4248, 4252, 4253],
  "1,-1": [4249, 4254, 4255],
  "-1,-1": [4250, 4256, 4257],
  "-1,1": [4251, 4258, 4259],
};
export const crackGraphics = ([dx, dy]) => crackIds[`${dx},${dy}`];
// OBS (REC): the slam's ring is drawn with these four, mixed.
export const slamRing = [4262, 4263, 4264, 4265];

export const mapSquare = { x: 64, y: 88 }; // OBS (REC): the scene's templates
export const plane = 1; // OBS (REC): the room is on plane 1
export const bossSize = 3; // CACHE
// OBS (REC, 6 of 6): his south-west tile before the fight.
export const bossStart = [30, 37];
// inferred: the player comes in from the corridor south of him (OBS (REC): the raiders stood round him).
export const playerStart = [31, 33];

// OBS (REC, 6 raids): where he stands in each quadrant, his south-west tile, and the centre. The quadrants'
// `inward` is the way to the middle of the room, from which his cracks come.
export const quadrants = {
  northWest: { position: [24, 46], inward: [1, -1] },
  southWest: { position: [24, 34], inward: [1, 1] },
  southEast: { position: [36, 34], inward: [-1, 1] },
  northEast: { position: [36, 46], inward: [-1, -1] },
};
export const centre = [30, 40];

// OBS (REC): the floor of plane 1 (the recording's collision: '#' blocked), x 19 to 43, y 52 down to 25: an
// octagon with the corridor to the south.
const floorRows = [
  "#######...........#######", // 52
  "######.............######", // 51
  "#####...............#####", // 50
  "####.................####", // 49
  "###...................###", // 48
  "##.....................##", // 47
  "#.......................#", // 46
  ".........................", // 45
  ".........................", // 44
  ".........................", // 43
  ".........................", // 42
  ".........................", // 41
  ".........................", // 40
  ".........................", // 39
  ".........................", // 38
  ".........................", // 37
  "#.......................#", // 36
  "##.....................##", // 35
  "###...................###", // 34
  "####.................####", // 33
  "#####...............#####", // 32
  "######.............######", // 31
  "#######...........#######", // 30
  "########.........########", // 29
  "###########...###########", // 28
  "###########...###########", // 27
  "###########...###########", // 26
  "#########.......#########", // 25
];
export const floorBounds = { minX: 19, maxX: 43, minY: 25, maxY: 52 };
export function isFloor([x, y]) {
  if (x < floorBounds.minX || x > floorBounds.maxX || y < floorBounds.minY || y > floorBounds.maxY) return false;
  return floorRows[floorBounds.maxY - y][x - floorBounds.minX] === ".";
}

export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
// Edge to edge, Chebyshev: 0 under him, 1 beside him (diagonally too).
export const edgeDistance = (position, size, [x, y]) =>
  Math.max(Math.max(position[0] - x, 0, x - (position[0] + size - 1)), Math.max(position[1] - y, 0, y - (position[1] + size - 1)));

// The four censers, one in each corner of the room (CACHE: "Bandosian Censer" 62693 and the others, 1 x 1, the one
// option "Interact", models 62437 to 62440, stance 14833; each then its spent form, 62694 and the others, no option,
// stance 14834). OBS (REC, 21 uses in 6 raids): the game places them (not the map), shape 10, unturned; which stands in
// which corner differs by raid (inferred: shuffled for each fight). WIKI: a player in a censer's quadrant can use it,
// once in the fight, for the team; OBS (REC): used with no player within 3 tiles of it, the nearest on its island.
export const censerCorners = { northEast: [42, 52], northWest: [20, 52], southWest: [20, 30], southEast: [42, 30] };
// OBS (REC, 21 of 21): on its use it plays 14835; a tick later the message, its graphic on every player (h 0) and its
// sound (to the player, audio.js); 3 ticks after the use its spent form, playing 14835.
export const censerSeqs = { used: 14835 };
export const censerTicks = { effects: 1, spent: 3 };
// The colours of the game's highlights mes_hl_ora, _blu, _pur and _cya (inferred: their look in the recordings' chat).
export const censers = {
  bandos: { name: "Bandosian Censer", locId: 62693, spentId: 62694, spot: 4342, message: "The Bandosian Censer empowers you!", color: "#ff9040", empowers: "melee" },
  armadyl: { name: "Armadylean Censer", locId: 62695, spentId: 62696, spot: 4344, message: "The Armadylean Censer empowers you!", color: "#00b4ff", empowers: "ranged" },
  ancient: { name: "Ancient Censer", locId: 62697, spentId: 62698, spot: 4341, message: "The Ancient Censer invigorates you!", color: "#c050ff", special: 50 },
  saradomin: { name: "Saradomin Censer", locId: 62699, spentId: 62700, spot: 4343, message: "The Saradomin Censer refreshes you!", color: "#00ffff", hitpoints: 40, prayer: 40 },
};
// WIKI (Bandosian and Armadylean Censers): "one successful max hit on the next [melee or ranged] attack performed
// within 10 ticks", which "lowers the attack speed to 4 ticks (2.4s) if applicable"; only one hit of a multi-hit weapon.
export const empowerTicks = 10;
export const empoweredAttackSpeed = 4;

// His void bombs (CACHE: "Void Rift" 16678, "Void Siphon" 16679, "Void Augmenter" 16680, 1 x 1, each its stance;
// WIKI: 44 hitpoints, Defence 175, Magic 300, no attack). OBS (REC, 73 in 6 raids): each comes with its own animation
// and, a tick later, 12643 on its tile (range 7); killed, a tick later its death animation and 12640 (range 7), and it is
// gone 3 ticks after its death.
// CACHE: TFA_OCELLUS_P3_VOID_VINE. The entangle graphics supply its visible animation.
export const voidVine = { npcTypeId: 16681, name: "Void Vine" };
export const voidBombs = {
  rift: { npcTypeId: 16678, name: "Void Rift", stand: 14895, spawn: 14896, death: 14897, defensive: { stab: 0, slash: 0, crush: 0, rangedLight: 0, rangedStandard: 0, rangedHeavy: 0, magic: 0 } },
  siphon: { npcTypeId: 16679, name: "Void Siphon", stand: 14899, spawn: 14900, death: 14901, defensive: { stab: 50, slash: 50, crush: 50, rangedLight: 0, rangedStandard: 0, rangedHeavy: 0, magic: 0 } },
  augmenter: { npcTypeId: 16680, name: "Void Augmenter", stand: 14903, spawn: 14904, death: 14905, defensive: { stab: 50, slash: 50, crush: 50, rangedLight: 0, rangedStandard: 50, rangedHeavy: 50, magic: 0 } },
};
// OBS (REC, 19 Siphons, 41 shots): from 4 ticks after it comes, every 4 ticks, 4303 at Ocellus (30 cycles' flight,
// heights 160 to 140, slope 2), and he heals 12 or 14 on that tick.
export const siphonShot = { spotAnimId: 4303, first: 4, every: 4, flight: 30, startHeight: 160, endHeight: 140, slope: 2, heal: [12, 14] };
const crackSpots = ["0,1", "0,-1", "-1,0", "1,0", "1,1", "1,-1", "-1,-1", "-1,1"].flatMap((flow) => crackGraphics(flow.split(",").map(Number)));
export const sceneSpotAnimIds = [...new Set([...Object.values(spotAnims).flat(), ...Object.values(voidSpots).flat(), ...Object.values(curseSpots).flat(), ...crackSpots, ...slamRing, ...Object.values(censers).map(({ spot }) => spot), siphonShot.spotAnimId])];
