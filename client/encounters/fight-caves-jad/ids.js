// The game's ids and tiles of TzTok-Jad's wave of the Fight Caves (wave 63).
//
// Sources: CACHE (OpenRS2 cache 2746 and this client's 2762), and OBS (Roe's
// recordings): the measured spec of TzTok-Jad in Roe's osrs-boss-simulator,
// docs/bosses/jad.md and src/content/jad/data.ts
// (https://github.com/roe69/osrs-boss-simulator, MIT, Copyright (c) 2026 Roe),
// which reads them from rsprox recordings of event worlds (rev 227 to 234:
// files 83, 550, 551, 552 and 3276, eight Jads). Section numbers below are its
// jad.md's. No code of it is copied here: the numbers are.

// The cave: region 9551 (world x 2368 to 2431, y 5056 to 5119). Tiles below are within it.
export const mapSquare = { x: 37, y: 79 }; // CACHE: 9551 = 37 << 8 | 79
const base = [2368, 5056];
const local = (x, y) => [x - base[0], y - base[1]];

export const npcTypeIds = {
  jad: 3127, // CACHE: TzTok-Jad, size 5
  healer: 3128, // CACHE: Yt-HurKot (Fight Caves), size 1
};
export const jadSize = 5; // CACHE
export const healerSize = 1; // CACHE

// OBS (Roe, jad.md 2) and CACHE (stand and walk: the NPC's own).
export const seqIds = {
  jadIdle: 2650,
  jadWalk: 2651,
  jadMagic: 2656,
  jadRange: 2652,
  jadMelee: 2655,
  jadDefend: 2653,
  jadDeath: 2654,
  healerIdle: 2636,
  healerWalk: 2634,
  healerHeal: 2639,
  healerAttack: 2637,
  healerDefend: 2635,
  healerDeath: 2638,
};

// OBS (Roe, jad.md 2 and 6.3).
export const spotAnims = {
  magicLaunch: 447, // on Jad as the fireball leaves, 512 high
  magicTravel: 448,
  magicFollow: 449,
  magicEnd: 450,
  rockSmash: 451, // on the player's tile as the ranged attack is released, 92 high
  impact: 157, // on the player, as either lands
  heal: 444, // on Jad (or a Yt-HurKot) as it is healed, 256 high
};

// OBS (Roe, jad.md 2): the sounds the server sends (none is in an animation's frames).
export const soundIds = {
  magicWindup: 159, // as the magic animation starts
  magicRelease: 162, // as the fireball leaves
  rangeRelease: 163, // as the rocks land on the player's tile
  melee: 408,
  death: 409,
  hurt: 410, // after his block animation
};

// OBS (Roe, jad.md 8): the five tiles a Jad has spawned on (south-west of his 5 x 5), named by where they are in the
// cave. The wiki ties each to the rotation; here the set-up chooses one, or a random one.
export const jadSpawns = {
  centre: local(2398, 5086),
  south: local(2403, 5071),
  southWest: local(2378, 5071),
  northWest: local(2378, 5106),
  southEast: local(2418, 5081),
};

// OBS (Roe, jad.md 8): a tile a recorded player ended wave 62 on (wave 63 does not move the player).
export const playerStart = local(2396, 5083);

// OBS (Roe, jad.md 6.2): the four areas the Fight Caves' Yt-HurKot spawn in, one in each, whatever Jad's spawn
// (8 of 8). [x0, x1, y0, y1], inclusive; the tile within an area is UNVERIFIED there: uniform here (inferred).
export const healerAreas = [
  [...local(2377, 5071), ...local(2379, 5072)],
  [...local(2378, 5105), ...local(2379, 5106)],
  [...local(2402, 5071), ...local(2404, 5072)],
  [...local(2417, 5080), ...local(2418, 5082)],
].map(([x0, y0, x1, y1]) => ({ x0, x1, y0, y1 }));
