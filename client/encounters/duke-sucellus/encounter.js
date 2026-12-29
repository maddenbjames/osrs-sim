// Duke Sucellus, the second boss of Desert Treasure II: the post-quest version
// and the awakened one (versions, below).
// https://oldschool.runescape.wiki/w/Duke_Sucellus/Strategies
//
// He sits at the north end of his asylum and never moves. He sleeps until the
// player has clicked on him and is beside him: a click from further off has them
// run up to him. That stands for the last of the poison that wakes him in the
// game: he wakes two ticks later, can be attacked from the tick after, and then
// acts every five ticks, every four once enraged:
// - with the player beside him, diagonals included, icicles (they hit at
//   once) and, two ticks later, a slam on the player if they are in the row
//   in front of him by then, which cannot reach a diagonal;
// - otherwise a magic cluster that Protect from Magic only halves;
// - after every five of those, the Freezing Gaze: five ticks later the
//   player must stand directly behind a pillar, or be hit a tick after;
// - from three attacks after the first gaze, gas spat at the vent nearest the
//   player, once or more by his hitpoints, every five, four or three attacks.
//
// Sources, beside the usual: OBS 11/24 is three Outside recordings of 24
// November 2026 (an ordinary world, the post-quest Duke, two kills and a
// death: 59 melee attacks, 11 gazes and 18 spits of gas; no magic attack, no
// gaze that found the player, no one hurt by the gas). Plain OBS is rsprox
// recordings 1703 (an ordinary world's quest fight), 1751 and 1827 (Leagues
// worlds, the post-quest Duke) as RSPSApp/tsps reads them (its
// docs/duke-sucellus.md and server/plugins/bosses/data/duke-sucellus.json).
// What RSPSApp calls provisional or chose without a recording is marked
// inferred here, as is what no source says. The awakened bile and Orb of
// Darkness are from Roe's osrs-boss-simulator (github.com/roe69/
// osrs-boss-simulator, MIT, Copyright (c) 2026 Roe), docs/bosses/duke.md 6
// and 7, which read them from Leagues and Grid Master recordings (event
// worlds: their timings, not their damage); "OBS (Roe's)" below.
// Ids are the cache's; their names are from its gameval index.
import { getMonsterFormulaStats } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { monsterByNpcTypeId, monsterByNpcTypeIdAndVersion } from "../../data/monsters.js";
import { CollisionFlag } from "../../engine/collision.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget } from "../shared/npcHelpers.js";
import { emitInfernoNpcAttack, emitInfernoVisual } from "../inferno/events.js";
import { dukeLoadouts } from "./loadouts.js";
import { dukeSucellusCombatAchievements } from "./combatAchievements.js";

export const dukeKind = "duke_sucellus";
export const dukeAwakenedKind = "duke_sucellus_awakened"; // dt2/bosses.js, awakenedKind
// CACHE: the asylum of Ghorrock Prison, region 12132. Its floor is x 26 to 36,
// y 35 to 51; he takes the 7 x 7 north of it.
export const dukeMapSquare = { x: 47, y: 100 };
export const bossStart = [28, 52]; // CACHE: the floor's 7 x 7 north of the asylum; OBS
export const bossSize = 7; // CACHE, WIKI
const mouth = [31, 53]; // inferred (RSPSApp's): where his projectiles start
// In the room, out of his reach (inferred: the game brings the player in at
// the gate, 31,34, to gather and feed him first; the simulator skips that).
export const playerStart = [31, 40];
// The engine reads a tile of the map as walkable only where it has an
// underlay; the asylum's ice between the vents has an overlay alone (CACHE).
// The arena is built from a tile that has one, and refineArenaConfig adds
// the rest of the room's floor.
export const arenaSeed = [31, 47];
const room = { minX: 26, maxX: 36, minY: 35, maxY: 51 }; // CACHE
// CACHE (loc 47513): the six 3 x 1 pillars along the walls, two beside him.
const pillars = [[25, 52], [25, 44], [25, 40], [35, 52], [35, 44], [35, 40]];
// CACHE (loc 47555, dt2_duke_floor_vent_middle): the middle of each vent's 3 x 3.
const vents = [28, 31, 34].flatMap((x) => [42, 46, 50].map((y) => [x, y]));

export const ids = {
  // CACHE duke_sucellus_asleep: only drawn (presentation.js). Its one action is
  // "Feed", so a click on it would not reach the fight as an attack.
  asleep: 12167,
  boss: 12191, // CACHE duke_sucellus_awake
  orb: 11708, // CACHE; OBS (Roe's): the Orb of Darkness, 1 x 1
  biles: 30032, // OBS (Roe's): the bile's pools, loc 30032, shape 10, turned once
};
export const models = {
  // CACHE: his NPC types name one model, 49194, which has none of the faces
  // the gaze brings in (labels 94 to 108 of its alpha transforms; every other
  // animation of his keeps them out of sight). 49193 has those labels, hangs
  // on his skeleton's bone 61 and sits in his mouth: the eye. That the game
  // adds it to him is inferred.
  gazeEye: 49193,
};
export const seqs = {
  sleep: 10174, // CACHE npc_duke_sucellus01_idle_sleep_01
  idle: 10175, // CACHE npc_duke_sucellus01_rig_idle_awake_01
  wake: 10179, // CACHE npc_duke_sucellus01_wake_up_01
  melee: 10176, // CACHE npc_duke_sucellus01_attack_melee_01
  magic: 10177, // CACHE npc_duke_sucellus01_magic_attack_01
  gas: 10178, // CACHE npc_duke_sucellus01_magic_attack_faster01; his gas spit: inferred (RSPSApp's)
  gaze: 10180, // CACHE npc_duke_sucellus01_sight_attack_01
  death: 10181, // CACHE npc_duke_sucellus01_death_01
  orbIdle: 8652, // CACHE: the orb's NPC's own; OBS (Roe's)
  orbWalk: 9542, // CACHE: the orb's NPC's own; OBS (Roe's)
};
export const spots = {
  gasSpawn: 2431, // CACHE spotanim_duke_vent_01_spawn_01
  gasIdle: 2432, // CACHE spotanim_duke_vent_01_idle_01
  gasEnd: 2433, // CACHE spotanim_duke_vent_01_despawn_01
  magicProjectile: 2434, // CACHE vfx_duke_sucellus_attack_magic_projectile_01
  magicImpact: 2435, // CACHE vfx_duke_sucellus_attack_magic_projectile_impact_01
  gasProjectile: 2436, // CACHE projanim_duke_spit_01
  meleeBody: 2439, // CACHE vfx_duke_sucellus_attack_melee_spotanim_npc_01
  // CACHE vfx_duke_sucellus_attack_melee_spotanim_tile_01 to _04. OBS: all
  // seven along the row in front of him, in this order, with every melee.
  meleeRow: [2440, 2441, 2442, 2443, 2442, 2441, 2440],
  bileProjectile: 1354, // OBS (Roe's): from his mouth to the player, with the gas spit's sequence
  orbWarning: 382, // OBS (Roe's): on the tile the orb comes from, 3 ticks before
  orbSpawn: 379, // OBS (Roe's): as the orb comes and as it goes
};

export const bossActorId = "duke-sucellus";
const attackTicks = 5; // WIKI, TABLE
const enragedAttackTicks = 4; // WIKI
// OBS 11/24 (2 of 2): the poison is fed from the row before him; the last of it
// shows on him a tick after ("Duke is waking up."), he wakes a tick after that,
// and the player's first attack went off a tick later still, at the first click
// on him awake.
const poisonTicks = 1;
const wakeDelayTicks = 2;
const attackableTicks = 1;
const wakeTicks = 5; // OBS, OBS 11/24: his first attack 5 ticks after he wakes
export const wakeAnimationTicks = 3; // CACHE: the wake sequence is 90 cycles
const slamTicks = 2; // OBS, OBS 11/24: the slam lands 2 ticks after the icicles
const magicTicks = 4; // OBS
// Protect from Melee lets half of the icicles through, three quarters of the
// slam (WIKI: 11 to 5, 56 to 42; awakened 81 to 60).
const iciclePrayerReduction = { type: "reduce", value: 0.5 };
const slamPrayerReduction = { type: "reduce", value: 0.75 };
// WIKI: "slightly less" through Protect from Magic; the awakened 71 to 36 is a
// half (WIKI), and the post-quest 48 to 24 is RSPSApp's (inferred).
const magicPrayerReduction = { type: "reduce", value: 0.5 };
// OBS: from cycle 50 to 120, from height 350 to 100 (87 and 25 as the game
// sends them, a quarter); the slope is RSPSApp's (inferred).
const magicProjectile = { startDelayCycles: 50, endDelayCycles: 120, slope: 5, startHeight: 350, endHeight: 100 };
// inferred: RSPSApp's, no recording cited for it.
const gasProjectile = { startDelayCycles: 20, endDelayCycles: 90, slope: 5, startHeight: 350, endHeight: 0 };
// The gaze. WIKI: every fifth standard attack ("every five auto-attacks"), the
// whole of it 6 ticks. OBS 11/24: it is told whether it was avoided 4 ticks
// after it starts (11 of 11; the WIKI's check is at 5), with the player where
// they were before they move that tick, as for the slam. OBS: a gaze that
// finds the player hits a tick after the check.
const autosPerGaze = 5;
const gazeCheckTicks = 4;
const gazeHitTicks = gazeCheckTicks + 1;
const gazeTicks = 6;
// The gaze's overlay (sight.js). OBS 11/24: it opens with the gaze and closes
// 6 ticks later, with his next attack (11 of 11), also for a player behind a
// pillar all the while. CACHE: its model fades in over 120 cycles (seq 10216),
// which are the 4 ticks to the check, and out over 64 (10215), the 2 that are
// left; that it plays one and then the other is inferred from that. OBS: so it
// looks in the wiki's clip (sight.js).
export const sightAppearCycles = 120;
const sightDisappearCycles = 64;
const sightTicks = 6;
const cyclesPerTick = 30;
// The tint under the eye. OBS (the wiki's clip, sight.js): it comes evenly with
// the eye, up to the check, and is gone a tick later, before the eye is. It is
// there for a player behind a pillar (the one in the clip is).
const tintDisappearCycles = 30;
export function sightTint(startTick, cycle) {
  const strength = sightStrength(startTick, cycle);
  const past = cycle - (startTick ?? Infinity) * cyclesPerTick - sightAppearCycles;
  return past <= 0 ? strength / sightAppearCycles : Math.max(0, 1 - past / tintDisappearCycles);
}
// How far in the overlay is at `cycle`, of sightAppearCycles; `startTick` is
// the gaze's, null when there is none.
export function sightStrength(startTick, cycle) {
  const elapsed = cycle - (startTick ?? Infinity) * cyclesPerTick;
  if (!(elapsed >= 0) || elapsed >= sightTicks * cyclesPerTick) return 0;
  if (elapsed <= sightAppearCycles) return elapsed;
  return Math.max(0, sightAppearCycles * (1 - (elapsed - sightAppearCycles) / sightDisappearCycles));
}
// The gas. WIKI: the first spit three standard attacks after the first gaze,
// never straight after a gaze (one more standard attack first).
const firstGasAutos = 3;
// When each spit of a volley comes, from the first. OBS, OBS 11/24: two spits
// three ticks apart. OBS (Roe's osrs-boss-simulator, docs/bosses/duke.md 2:
// two awakened volleys recorded, 2 of 2): the awakened four come 3, 2 and 2
// ticks apart.
const spitOffsets = [0, 3, 5, 7];
// OBS 11/24: his next attack is an attack's time after the spit, and 2 ticks
// more after two spits (4 of 4 after one, 6 of 6 after two, enraged or not).
// More for each further one (the awakened four) is inferred.
const furtherSpitTicks = 2;
const gasHolderTicks = 2; // OBS, OBS 11/24: the gas rises at the vent 2 ticks after the spit,
const gasWarnTicks = 1; // OBS: shows for a tick before it hurts,
// and OBS 11/24 goes 16 ticks after it rises, 14 once he is enraged; that of a
// second spit a tick after that of the first (14 of 14). A tick more for each
// further one (the awakened four) is inferred.
const gasLifeTicks = 16;
const enragedGasLifeTicks = 14;
const gasIdleEvery = 2; // OBS 11/24: its cloud is drawn again every 2 ticks
// WIKI: the vents' gas drains 4 Prayer as it hurts. Said of the vents that go
// off before the fight; that his spat gas does the same is RSPSApp's (inferred).
const gasPrayerDrain = 4;
const deathTicks = 4; // OBS 11/24: the kill is told 4 and 5 ticks after the last hit
const demonbaneVulnerability = 0.7; // WIKI: demonbane does 70% of its usual effect

// The bile (awakened). WIKI: from 65% of his hitpoints, only ever after gas,
// "not guaranteed each time"; it covers the player, who leaks poison and drips
// pools; a pool hurts 9 to 12 a tick (OBS (Roe's): 8 to 11) and poisons from 2.
// OBS (Roe's): after a volley of four spits, 3 ticks after the last; then a
// pool on each tile the player ends a tick on or runs through, from the tick
// after to the eighth, all gone at the ninth; a pool under the player hurts
// from the tick after it came. How often it follows the gas: 2 of 4 volleys
// recorded, so half (inferred).
const bileShare = 0.65;
const bileChance = 0.5;
const bileTicks = 3; // after the last spit, and as much later his next attack
const bilePoolsFrom = 1;
const bilePoolsUntil = 8;
const bileClearTicks = 9;
const bilePoolHit = [8, 12];
const bilePoison = 10; // the engine's poison scale: 2 a hit (ceil(10 / 5))
// OBS (Roe's): its projectile, in cycles.
const bileProjectile = { startDelayCycles: 32, endDelayCycles: 51, slope: 0, startHeight: 32, endHeight: 40 };
const bileMessage = "Duke Sucellus covers you in bile. It slowly drips off your body and onto the floor."; // WIKI

// The Orb of Darkness (awakened). WIKI: from about 32% of his hitpoints, side
// to side along the row in front of him, until the fight ends; it hits up to 27
// and drains every stat by 8. OBS (Roe's): first from the east end of the row
// (first seen at 30% and 29%), the warning 3 ticks before it comes, 2 ticks on
// its first tile and then a tile a tick, to the far end 11 ticks after it came,
// where it goes; the next comes there the tick after, going back. That it hits
// once a pass, as it moves onto the player's tile, is Roe's (inferred).
const orbShare = 0.32;
const orbWarnTicks = 3;
const orbPassTicks = 11;
const orbRow = { y: bossStart[1] - 1, east: 36, west: 26 }; // the row in front of him, between the pillars (CACHE)
const orbHit = [0, 27];
const orbDrain = 8;
export const orbActorId = "duke-orb";
// Where the orb is `age` ticks into its pass from `fromX`.
export const orbX = (fromX, age) => fromX + Math.sign(orbRow.east + orbRow.west - 2 * fromX) * Math.max(0, Math.min(age, orbPassTicks) - 1);

const key = ([x, y]) => x + "," + y;
const pillarTiles = new Set(pillars.flatMap(([x, y]) => [0, 1, 2].map((dx) => key([x + dx, y]))));
const inFootprint = ([x, y]) => x >= bossStart[0] && x < bossStart[0] + bossSize && y >= bossStart[1] && y < bossStart[1] + bossSize;
// Beside him, diagonals included (WIKI).
const isBeside = ([x, y]) =>
  !inFootprint([x, y]) && x >= bossStart[0] - 1 && x <= bossStart[0] + bossSize && y >= bossStart[1] - 1 && y <= bossStart[1] + bossSize;
// Beside him, and not on a diagonal: where he is woken from and where the slam
// lands. WIKI: the slam cannot reach a diagonal. OBS 11/24: it lands on a player
// anywhere else beside him (the row of seven before him, the rest being
// walled off), wherever they were when he struck: 59 of 59 fit, the 4 that
// hit were struck at a player on a diagonal who had stepped into the row, and
// 13 struck at one in it, who had stepped out, missed.
const isSquarelyBeside = ([x, y]) => {
  const [bx, by] = bossStart;
  const alongX = x >= bx && x < bx + bossSize, alongY = y >= by && y < by + bossSize;
  return (alongX && (y === by - 1 || y === by + bossSize)) || (alongY && (x === bx - 1 || x === bx + bossSize));
};
// WIKI: safe from the gaze "directly behind a pillar". Read as: the tile north
// of the player, towards him, is a pillar's (inferred).
export const isBehindPillar = ([x, y]) => pillarTiles.has(key([x, y + 1]));
const inGas = ([x, y], [vx, vy]) => Math.abs(x - vx) <= 1 && Math.abs(y - vy) <= 1; // WIKI: a 3 x 3
const distance = ([x, y], [vx, vy]) => Math.hypot(x - vx, y - vy);
const tileTarget = (position) => ({ kind: "tile", position: [...position] });

// Every tile of the room that the map's collision leaves open (arenaSeed):
// the fight's arena, and the sandbox's in his asylum (sandbox/arenas.js).
export function dukeRoomArena(arena) {
  if (!arena.collisionMap || !arena.walkableTiles) return arena;
  const walkableTiles = new Set(arena.walkableTiles);
  for (let x = room.minX; x <= room.maxX; x++)
    for (let y = room.minY; y <= room.maxY; y++)
      if (!arena.collisionMap.hasFlag(x, y, CollisionFlag.FLOOR_BLOCKED | CollisionFlag.OBJECT)) walkableTiles.add(key([x, y]));
  const { minX, maxX, minY, maxY } = arena.bounds ?? room;
  const bounds = { minX: Math.min(minX, room.minX), maxX: Math.max(maxX, room.maxX), minY: Math.min(minY, room.minY), maxY: Math.max(maxY, room.maxY) };
  return { ...arena, walkableTiles, bounds: { ...bounds, width: bounds.maxX - bounds.minX + 1, height: bounds.maxY - bounds.minY + 1 } };
}

// What differs between the two versions.
// https://oldschool.runescape.wiki/w/Duke_Sucellus/Strategies (Awakened mode)
// Nothing of the awakened fight has been read from a recording: its numbers
// are the WIKI's, and where the WIKI gives none, the post-quest one scaled to
// his max hits (inferred); its bile and orb are Roe's (above). Not yet in
// either: face protection against the gas, his immunity to stat drains.
export const versions = {
  postQuest: {
    tableVersion: undefined, // TABLE: the first entry of 12191, 485 hitpoints
    maxHp: 485, // WIKI, TABLE
    // OBS 11/24: enraged at 126, not yet at 130. Not the WIKI's 121: 25% counted
    // in whole percents goes on to 126, as the awakened 440 of the WIKI's does.
    enrageHp: 126,
    iciclesMaxHit: 11, // WIKI
    slamMaxHit: 56, // WIKI
    magicMaxHit: 48, // WIKI
    // OBS (Roe's osrs-boss-simulator, docs/bosses/duke.md 3.3): four gazes
    // that found the player, the least 80. WIKI: "almost assured to kill".
    gazeMinHit: 80,
    gazeMaxHit: 101, // WIKI
    // OBS (Roe's osrs-boss-simulator, docs/bosses/duke.md 4.3): 11 hits of 10
    // to 12. WIKI: up to 12.
    gasHit: [10, 12],
    // WIKI: one spit above half his hitpoints (242), two below.
    spits: (hp) => (hp > 242 ? 1 : 2),
    bile: false,
    orb: false,
  },
  awakened: {
    tableVersion: "Awake", // TABLE: the second "Awake" entry of 12191, 1,697 hitpoints
    maxHp: 1697, // WIKI, TABLE
    enrageHp: 440, // WIKI
    iciclesMaxHit: 16, // inferred: the post-quest 11 of 56, of his 81
    slamMaxHit: 81, // WIKI
    magicMaxHit: 71, // WIKI
    gazeMinHit: 96, // inferred: the post-quest 80 of 101, of his 121
    gazeMaxHit: 121, // WIKI
    // WIKI: "about 26-27". The least is Roe's (osrs-boss-simulator,
    // docs/bosses/duke.md 4.3), near the post-quest 10 of 12: inferred.
    gasHit: [24, 27],
    // WIKI: one spit above 76% of his hitpoints, four in a row below.
    spits: (hp) => (hp >= 1697 * 0.76 ? 1 : 4),
    bile: true, // WIKI
    orb: true, // WIKI
  },
};

// WIKI: gas every five standard attacks above three quarters of his
// hitpoints, every four above the enrage, every three below it. The awakened
// bands as the post-quest ones (inferred).
function gasInterval(hp, version) {
  return hp > version.maxHp * 0.75 ? 5 : hp > version.enrageHp ? 4 : 3;
}

// The monster table has two entries for each of his NPC types, the post-quest
// and the awakened stats under one version name; each version names the one
// it takes, and this checks that it got it.
function tableFormulaStats(version) {
  const entry = version.tableVersion === undefined ? monsterByNpcTypeId.get(ids.boss) : monsterByNpcTypeIdAndVersion.get(ids.boss + ":" + version.tableVersion);
  if (entry?.levels.hitpoints !== version.maxHp) throw new Error(`Duke Sucellus: the monster table's ${ids.boss} has no entry with ${version.maxHp} hitpoints`);
  return structuredClone(getMonsterFormulaStats(ids.boss, version.tableVersion));
}

class DukeSucellusEncounter {
  constructor(kind = dukeKind, version = versions.postQuest) {
    this.kind = kind;
    Object.defineProperty(this, "version", { value: version }); // fixed for the fight: not state
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = createSeededRandom(this.seed);
    this.outcome = { phase: "active" };
    this.wakeTick = null;
    // The order of his attacks: standard attacks since the last gaze, and
    // since the first gaze or the last gas; how many more before the gas.
    this.autos = 0;
    this.gasAutos = 0;
    this.gasEvery = firstGasAutos;
    this.seenGaze = false;
    this.justGazed = false;
    this.slams = []; // the ticks they land
    this.gaze = null; // { checkTick, hitTick, hit }
    this.sight = null; // the tick the gaze's overlay opened
    this.spits = []; // { tick, endTick }: the spits still to come, and when their gas goes
    this.clouds = []; // { vent, riseTick, hurtFrom, endTick }
    // The awakened fight's own (the post-quest one has neither).
    if (this.version.bile) {
      this.bile = null; // { tick, landed }: the tick he spits it, and once he has, the pools' start
      this.pools = new Map(); // tile key -> [x, y]
      this.trail = []; // tiles crossed last tick, including the destination
    }
    if (this.version.orb) this.orb = null; // { warnTick, fromX, pass: { start, fromX, hit } | null }
  }
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return {};
  }
  getDefaultPlayerStart() {
    return [...playerStart];
  }
  getIntroConfig() {
    return null;
  }
  getArenaConfig() {
    return { bounds: null, collisionMap: null, walkableTiles: null };
  }
  refineArenaConfig(arena) {
    return dukeRoomArena(arena);
  }
  createNpcs() {
    const formulaStats = tableFormulaStats(this.version);
    formulaStats.demonbaneVulnerability = demonbaneVulnerability;
    const { maxHp } = this.version;
    return [{
      id: bossActorId, kind: "npc", role: "boss", npcTypeId: ids.boss, archetypeId: "duke-sucellus", size: bossSize, alive: true,
      position: [...bossStart], previousPosition: [...bossStart], facing: 0, lockedFacing: 0, history: new Map(),
      vitals: { hp: maxHp, maxHp }, formulaStats,
      combat: { attackSpeed: attackTicks, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: "player", lastAttackTick: null,
        animations: { idle: seqs.idle, walk: seqs.idle, run: seqs.idle, attack: seqs.melee, death: seqs.death } },
    }];
  }
  moveNpc(npc, context) {
    // He never moves; the orb rolls along the row in front of him.
    const pass = this.orb?.pass;
    if (npc.id !== orbActorId || !pass) return [];
    const x = orbX(pass.fromX, context.tick - pass.start);
    return x === npc.position[0] ? [] : [{ npcId: npc.id, path: [[x, orbRow.y]] }];
  }

  // --- each tick, before the NPCs ---------------------------------------
  resolveHazards(context) {
    const hits = [];
    const player = context.world.getPlayer();
    const boss = context.world.getNpc(bossActorId);
    const at = [...context.playerPos];
    const alive = player?.alive;
    if (this.slams.includes(context.tick) && alive && isSquarelyBeside(at))
      hits.push({ source: "Duke Sucellus' slam", attackType: "melee", baseDamage: [0, this.version.slamMaxHit], prayerReduction: slamPrayerReduction, playerPosition: at });
    this.slams = this.slams.filter((tick) => tick > context.tick);
    if (this.sight !== null && context.tick >= this.sight + sightTicks) this.sight = null;
    if (this.gaze && context.tick === this.gaze.checkTick) {
      this.gaze.hit = alive && !isBehindPillar(at);
      // For its sound (audio.js).
      if (alive && !this.gaze.hit) emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [], graphics: [], gazeAvoided: true });
    }
    if (this.gaze && context.tick === this.gaze.hitTick) {
      if (this.gaze.hit && alive) hits.push({ source: "Duke Sucellus' gaze", attackType: "typeless", baseDamage: [this.version.gazeMinHit, this.version.gazeMaxHit], playerPosition: at });
      this.gaze = null;
    }
    this.stepClouds(context, hits, at, alive);
    if (boss?.alive) this.stepPools(context, hits, at, alive);
    if (boss?.alive && this.wakeTick !== null && context.tick > this.wakeTick) this.stepOrb(boss, context, hits, at, alive);
    return hits;
  }
  // --- each tick, after the player -------------------------------------
  processPostTick(context) {
    const boss = context.world.getNpc(bossActorId);
    const player = context.world.getPlayer();
    if (this.wakeTick === null && boss?.alive && player?.alive && player.attackTarget === boss.id && isSquarelyBeside(player.position)) this.rouse(boss, context.tick);
    for (const { endTick } of this.spits.filter(({ tick }) => tick === context.tick)) if (boss?.alive && player?.alive) this.spit(boss, player, context, endTick);
    this.spits = this.spits.filter(({ tick }) => tick > context.tick);
    if (this.bile?.tick === context.tick && boss?.alive && player?.alive) this.spitBile(boss, player, context);
    if (this.version.bile) {
      // The endpoints alone cannot tell which step was diagonal. Keep the actual
      // path for the next tick, copying it before the engine clears movement.
      this.trail = player?.movementPath?.length
        ? player.movementPath.map((tile) => [...tile])
        : [[...context.playerPos]];
    }
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    return [];
  }
  processNpcTick(npc, context) {
    const idle = { environmentalDamages: [] };
    if (npc.id !== bossActorId) return idle;
    if (this.wakeTick === null) {
      // Asleep. The player who has clicked on him keeps him as a target, to run
      // up to him whatever their weapon's range, and does not attack him (as with
      // Zebak's jugs); nor does their thrall.
      const player = context.world.getPlayer();
      if (player?.attackTarget === npc.id) player.attackInteractionActive = false;
      if (player?.thrall) player.thrall.nextAttackTick = Math.max(player.thrall.nextAttackTick, context.tick + 1);
      return idle;
    }
    // For its sound (audio.js): the last of the poison shows on him.
    if (context.tick === this.wakeTick - wakeDelayTicks + poisonTicks) emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [], graphics: [], poisonFelt: true });
    if (context.tick === this.wakeTick) {
      emitInfernoVisual(context.tickEvents, { animations: [{ actorId: npc.id, clipId: "wake", delayCycles: 0 }], projectiles: [], graphics: [] });
      return idle;
    }
    const player = context.world.getPlayer();
    if (!player?.alive || context.tick < npc.combat.nextActionTick) return idle;
    const speed = npc.vitals.hp <= this.version.enrageHp ? enragedAttackTicks : attackTicks;
    const action = this.nextAction(npc.vitals.hp);
    npc.combat.lastAttackTick = context.tick;
    if (action === "gaze") {
      npc.combat.nextActionTick = context.tick + gazeTicks;
      this.gaze = { checkTick: context.tick + gazeCheckTicks, hitTick: context.tick + gazeHitTicks, hit: false };
      this.sight = context.tick;
      emitInfernoVisual(context.tickEvents, { animations: [{ actorId: npc.id, clipId: "gaze", delayCycles: 0 }], projectiles: [], graphics: [] });
      return idle;
    }
    if (action === "gas") {
      const count = this.version.spits(npc.vitals.hp);
      npc.combat.nextActionTick = context.tick + speed + (count - 1) * furtherSpitTicks;
      const life = npc.vitals.hp <= this.version.enrageHp ? enragedGasLifeTicks : gasLifeTicks;
      for (let n = 0; n < count; n++) this.spits.push({ tick: context.tick + spitOffsets[n], endTick: context.tick + gasHolderTicks + life + n });
      // The bile, after the last spit; his next attack as much later.
      if (this.version.bile && count > 1 && npc.vitals.hp <= this.version.maxHp * bileShare && this.random() < bileChance) {
        this.bile = { tick: context.tick + spitOffsets[count - 1] + bileTicks, landed: null };
        npc.combat.nextActionTick += bileTicks;
      }
      return idle;
    }
    npc.combat.nextActionTick = context.tick + speed;
    if (isBeside(player.position)) return this.melee(npc, player, context);
    return this.magic(npc, player, context);
  }

  // He wakes two ticks from `tick`. The engine takes the player off him
  // again, and refuses further clicks, while he cannot be attacked.
  rouse(boss, tick) {
    this.wakeTick = tick + wakeDelayTicks;
    boss.attackBlockedUntilTick = this.wakeTick + attackableTicks;
    boss.combat.nextActionTick = this.wakeTick + wakeTicks;
  }
  // The sandbox's free-for-all wakes him at the start (sandbox/encounter.js):
  // there the monsters fight him, and none feeds him.
  wakeBoss(context) {
    const boss = context.world.getNpc(bossActorId);
    if (this.wakeTick === null && boss?.alive) this.rouse(boss, context.tick);
  }

  // --- his attacks ------------------------------------------------------
  // The rotation: five standard attacks, then a gaze; once he has gazed, a gas
  // after every few standard attacks (gasInterval), never straight after a gaze.
  nextAction(hp) {
    if (this.autos === autosPerGaze) {
      this.autos = 0;
      this.seenGaze = true;
      this.justGazed = true;
      return "gaze";
    }
    if (this.seenGaze && !this.justGazed && this.gasAutos >= this.gasEvery) {
      this.gasAutos = 0;
      this.gasEvery = gasInterval(hp, this.version);
      return "gas";
    }
    this.justGazed = false;
    this.autos++;
    if (this.seenGaze) this.gasAutos++;
    return "auto";
  }
  // The icicles hit the 3 x 3 round the player as they rise (WIKI; OBS: on the
  // tick of the attack), so they always hit; the slam comes down 2 ticks later.
  melee(boss, player, context) {
    const tile = [...player.position];
    this.slams.push(context.tick + slamTicks);
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "melee", kind: "duke_sucellus_melee", impactDelayTicks: 0 });
    boss.facing = boss.lockedFacing;
    emitInfernoVisual(context.tickEvents, {
      animations: [], projectiles: [],
      graphics: [
        { spotAnimId: spots.meleeBody, target: buildActorVisualTarget(boss), height: 0, delayCycles: 0 },
        ...spots.meleeRow.map((spotAnimId, n) => ({ spotAnimId, target: tileTarget([bossStart[0] + n, bossStart[1] - 1]), height: 0, delayCycles: 0 })),
      ],
    });
    return {
      environmentalDamages: [{ source: "Duke Sucellus' icicles", attackType: "melee", baseDamage: [0, this.version.iciclesMaxHit], prayerReduction: iciclePrayerReduction, playerPosition: tile }],
    };
  }
  magic(boss, player, context) {
    const attack = rollNpcAttack({
      attacker: boss, target: player, random: this.random,
      plan: { formulaStyle: "magic", damageType: "magic", attackKind: "magic_fire", maxHit: this.version.magicMaxHit, impactDelayTicks: magicTicks,
        prayerCheckAt: "impact", sourceDeathPolicy: "persist" }, // inferred: RSPSApp checks the prayer as it lands
    });
    const projectile = magicProjectileVisual(player);
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "magic", kind: "duke_sucellus_magic", impactDelayTicks: magicTicks, projectiles: [projectile] });
    boss.facing = boss.lockedFacing;
    emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [],
      graphics: [{ spotAnimId: spots.magicImpact, target: buildActorVisualTarget(player), height: 0, delayCycles: magicProjectile.endDelayCycles }] }); // OBS: as it lands
    return { environmentalDamages: [], npcAttacks: [{ ...attack, prayerReduction: magicPrayerReduction }] };
  }
  // A spit at the vent nearest the player (WIKI; OBS: each spit aims anew). OBS
  // 11/24: nearest the tile they moved to that tick, 18 of 18 (the one they
  // moved from was nearer another for all 9 second spits). The gas rises there
  // 2 ticks later.
  spit(boss, player, context, endTick) {
    const vent = [...vents].sort((a, b) => distance(player.position, a) - distance(player.position, b) || a[0] - b[0] || a[1] - b[1])[0];
    const riseTick = context.tick + gasHolderTicks;
    // A vent already in gas stays in gas the longer of the two; a tile is in
    // gas or not, and is hurt once a tick (inferred: neither source says).
    const cloud = this.clouds.find((c) => key(c.vent) === key(vent));
    if (cloud) cloud.endTick = Math.max(cloud.endTick, endTick);
    else this.clouds.push({ vent, riseTick, hurtFrom: riseTick + gasWarnTicks + 1, endTick });
    emitInfernoVisual(context.tickEvents, {
      animations: [{ actorId: boss.id, clipId: "gas", delayCycles: 0 }],
      projectiles: [{ spotAnimId: spots.gasProjectile, sourcePosition: [mouth[0] + 0.5, mouth[1] + 0.5], target: tileTarget(vent), startOffset: 0, ...gasProjectile }],
      graphics: [],
    });
  }
  // The gas hurts whoever stands in its 3 x 3 as its cloud is drawn again,
  // every 2 ticks from 2 ticks after it rises to the tick before it goes. OBS
  // (Roe's osrs-boss-simulator, docs/bosses/duke.md 4.3: a recorded kill, a
  // player in the 3 x 3 hurt on the puffs 2, 4, ... 14 ticks after it rose,
  // and 11 hits in all); OBS 11/24: the puffs every 2 ticks. RSPSApp's every
  // tick, kept till now, hurt twice as often as the game.
  stepClouds(context, hits, at, alive) {
    const graphics = [];
    for (const cloud of this.clouds) {
      const age = context.tick - cloud.riseTick;
      if (age === 0) graphics.push({ spotAnimId: spots.gasSpawn, target: tileTarget(cloud.vent), height: 0, delayCycles: 30 * gasWarnTicks });
      else if (age > 0 && age % gasIdleEvery === 0 && context.tick < cloud.endTick) graphics.push({ spotAnimId: spots.gasIdle, target: tileTarget(cloud.vent), height: 0, delayCycles: 0 });
      if (context.tick === cloud.endTick) graphics.push({ spotAnimId: spots.gasEnd, target: tileTarget(cloud.vent), height: 0, delayCycles: 0 });
      if (alive && context.tick >= cloud.hurtFrom && context.tick < cloud.endTick && age % gasIdleEvery === 0 && inGas(at, cloud.vent))
        hits.push({ source: "Duke Sucellus' gas", attackType: "typeless", baseDamage: this.version.gasHit, playerPosition: at });
    }
    if (graphics.length) emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [], graphics });
    this.clouds = this.clouds.filter((cloud) => cloud.endTick > context.tick);
  }

  // --- the bile and the orb (awakened) ------------------------------------
  spitBile(boss, player, context) {
    this.bile.landed = context.tick;
    emitInfernoVisual(context.tickEvents, {
      animations: [{ actorId: boss.id, clipId: "gas", delayCycles: 0 }],
      projectiles: [{ spotAnimId: spots.bileProjectile, sourcePosition: [mouth[0] + 0.5, mouth[1] + 0.5], target: buildActorVisualTarget(player), startOffset: 0, ...bileProjectile }],
      graphics: [],
    });
    context.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: bileMessage, color: "#ff3045" }] });
  }
  // Before the NPCs, with the player where they ended the tick before: a pool
  // under them hurts, then the bile drips on that tile (and the one they ran
  // through), as Roe's has it.
  stepPools(context, hits, at, alive) {
    if (this.bile?.landed == null) return;
    const age = context.tick - this.bile.landed;
    if (alive && this.pools.has(key(at)))
      hits.push({ source: "Duke Sucellus' bile", attackType: "typeless", baseDamage: [...bilePoolHit], playerPosition: [...at], hitsplatType: "poison", applyPoison: bilePoison });
    if (age >= bileClearTicks) {
      this.pools.clear();
      this.bile = null;
      return;
    }
    if (!alive || age < bilePoolsFrom || age > bilePoolsUntil) return;
    const tiles = this.trail.length ? this.trail : [at];
    for (const tile of tiles) if (!this.pools.has(key(tile))) this.pools.set(key(tile), [...tile]);
  }
  stepOrb(boss, context, hits, at, alive) {
    if (!this.version.orb) return;
    if (!this.orb && boss.vitals.hp <= this.version.maxHp * orbShare) this.orb = { warnTick: context.tick, fromX: orbRow.east, pass: null };
    const orb = this.orb;
    if (!orb) return;
    const graphics = [];
    const touch = (x) => {
      if (!alive || orb.pass.hit || at[1] !== orbRow.y || at[0] !== x) return;
      orb.pass.hit = true;
      hits.push({ source: "Orb of Darkness", attackType: "typeless", baseDamage: [...orbHit], playerPosition: [...at] });
    };
    if (orb.pass) {
      const age = context.tick - orb.pass.start;
      const x = orbX(orb.pass.fromX, age);
      touch(x);
      if (age >= orbPassTicks) {
        graphics.push({ spotAnimId: spots.orbSpawn, target: tileTarget([x, orbRow.y]), height: 0, delayCycles: 0 });
        if (context.world.getNpc(orbActorId)) context.despawnNpc(orbActorId);
        orb.pass = null;
      }
    }
    if (context.tick === orb.warnTick) graphics.push({ spotAnimId: spots.orbWarning, target: tileTarget([orb.fromX, orbRow.y]), height: 0, delayCycles: 0 });
    let orbCame = false;
    if (context.tick === orb.warnTick + orbWarnTicks) {
      const tile = [orb.fromX, orbRow.y];
      if (context.world.getNpc(orbActorId)) context.despawnNpc(orbActorId);
      context.spawnNpc({
        id: orbActorId, kind: "npc", role: "npc", npcTypeId: ids.orb, archetypeId: orbActorId, size: 1, alive: true,
        position: [...tile], previousPosition: [...tile], facing: 0,
        untargetable: true, blocksNpcMovement: false, passThruNpcs: true, history: new Map(),
        vitals: { hp: 1, maxHp: 1 },
        combat: { attackSpeed: 1, attackRange: 0, attackStyle: "typeless", nextActionTick: Infinity, targetId: null, lastAttackTick: null,
          animations: { idle: seqs.orbIdle, walk: seqs.orbWalk, run: seqs.orbWalk, attack: null, death: null } },
      });
      graphics.push({ spotAnimId: spots.orbSpawn, target: tileTarget(tile), height: 0, delayCycles: 0 });
      orbCame = true;
      orb.pass = { start: context.tick, fromX: orb.fromX, hit: false };
      touch(orb.fromX);
      // The next from the far end, the tick after this one goes.
      orb.fromX = orb.fromX === orbRow.east ? orbRow.west : orbRow.east;
      orb.warnTick = context.tick + orbPassTicks + 1 - orbWarnTicks;
    }
    if (graphics.length || orbCame) emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [], graphics, ...(orbCame ? { orbCame: true } : {}) });
  }

  // --- the rest --------------------------------------------------------
  getEngineRules() {
    return {
      onPlayerDamageTaken: (hit) => {
        if (hit.source === "Duke Sucellus' gas") return { prayerPointsDelta: -gasPrayerDrain };
        // WIKI: every stat drained by 8, Prayer among them.
        if (hit.source === "Orb of Darkness")
          return { prayerPointsDelta: -orbDrain, playerStatDrains: { attack: orbDrain, strength: orbDrain, defence: orbDrain, ranged: orbDrain, magic: orbDrain } };
      },
    };
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    if (defeat.npcId !== bossActorId) return;
    this.slams = [];
    this.gaze = null;
    this.sight = null;
    this.spits = [];
    // OBS 11/24: the gas that is out goes as he dies.
    if (this.clouds.length)
      emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [],
        graphics: this.clouds.filter((cloud) => cloud.riseTick <= context.tick).map((cloud) => ({ spotAnimId: spots.gasEnd, target: tileTarget(cloud.vent), height: 0, delayCycles: 0 })) });
    this.clouds = [];
    // OBS (Roe's): the orb goes as he dies; the bile stops dripping (inferred).
    if (context.world.getNpc(orbActorId)) context.despawnNpc(orbActorId);
    if (this.version.orb) this.orb = null;
    if (this.version.bile) {
      this.bile = null;
      this.pools.clear();
    }
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + deathTicks, primaryActorId: bossActorId, completionActorIds: [bossActorId] };
  }
  getOutcome() {
    return this.outcome;
  }
  getSnapshot() {
    return {
      kind: this.kind,
      state: {
        wakeTick: this.wakeTick, // null until the player has roused him; then the tick he wakes
        gaze: this.gaze && { checkTick: this.gaze.checkTick, hitTick: this.gaze.hitTick },
        sight: this.sight,
        gas: this.clouds.map((cloud) => ({ vent: [...cloud.vent], riseTick: cloud.riseTick, hurtFrom: cloud.hurtFrom, endTick: cloud.endTick })),
        // The awakened fight's own (the post-quest one has neither).
        ...(this.version.bile && {
          bile: this.bile && { tick: this.bile.tick, landed: this.bile.landed },
          pools: [...this.pools.values()].map((tile) => [...tile]), // drawn as their object (presentation.js)
        }),
        ...(this.version.orb && { orb: this.orb && { warnTick: this.orb.warnTick, fromX: this.orb.fromX, pass: this.orb.pass && { ...this.orb.pass } } }),
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel() {
    return "Duke Sucellus";
  }
}

// From his mouth, not the middle of his 7 x 7.
function magicProjectileVisual(player) {
  const { startDelayCycles, endDelayCycles, slope, startHeight, endHeight } = magicProjectile;
  return { spotAnimId: spots.magicProjectile, sourcePosition: [mouth[0] + 0.5, mouth[1] + 0.5], target: buildActorVisualTarget(player),
    startDelayCycles, endDelayCycles, slope, startOffset: 0, startHeight, endHeight };
}

export const dukeDefinition = {
  kind: dukeKind,
  factory: () => new DukeSucellusEncounter(),
  descriptor: {
    kind: dukeKind,
    displayName: "Duke Sucellus",
    description: "Desert Treasure II. Ghorrock Prison's asylum: icicles and slams, the Freezing Gaze and gas from the vents; awakened, bile and the Orb of Darkness.",
    // The texts of the page for search engines (client/seo/routes.js).
    seo: {
      title: "OSRS Duke Sucellus Simulator",
      description: "Practice Duke Sucellus from Desert Treasure II in your browser: the icicles and slams, the Freezing Gaze and the gas from the vents.",
      h1: "Duke Sucellus Simulator",
      intro: "Duke Sucellus is one of the four Desert Treasure II bosses in OSRS, fought in the asylum of Ghorrock Prison. This sim covers his icicles and slams, the Freezing Gaze and the gas from the vents, so you can drill the fight before doing it for real.",
      keywords: ["OSRS Duke Sucellus", "Duke Sucellus simulator", "Duke Sucellus practice", "Desert Treasure II bosses", "DT2 boss simulator"],
    },
    mapSquare: dukeMapSquare,
    playerStart,
    loadsMapLocs: true,
    isWorkInProgress: true,
    // No "3, 2, 1" before the fight: he sleeps until the player wakes him
    // (WIKI; OBS 11/24, his first attack 5 ticks after he wakes).
    fightStartCountdown: false,
    collision: { mode: "auto", seed: arenaSeed },
    victory: { eyebrow: "Triumphant", title: "VICTORY", narrative: "DUKE SUCELLUS DEFEATED", accent: "gold" },
    // The awakened fight is a variant kind (client/dt2/bosses.js, awakenedKind).
    variants: [
      { id: "post_quest", encounterKind: dukeKind, name: "Post-quest", subtitle: "485 hitpoints.", available: true, presetsKey: dukeKind },
      { id: "awakened", encounterKind: dukeAwakenedKind, name: "Awakened", subtitle: "1,697 hitpoints; harder hits, four spits of gas, the bile from 65% and the Orb of Darkness from 32%.", available: true, presetsKey: dukeKind },
    ],
    variantLabel: "Version",
    loadouts: dukeLoadouts,
    // Its own judges of its combat achievements (client/combatAchievements/tracker.js).
    combatAchievements: dukeSucellusCombatAchievements,
  },
  controls: { defaultMechanicsConfig: {}, mechanicsToggles: [], debugActions: [] },
  variantFactories: { [dukeAwakenedKind]: () => new DukeSucellusEncounter(dukeAwakenedKind, versions.awakened) },
  variantControls: { [dukeAwakenedKind]: { defaultMechanicsConfig: {}, mechanicsToggles: [], debugActions: [] } },
};
// How the registry finds it (encounters/registry.js), and where it stands in the encounter picker.
export { dukeDefinition as definition };
export const order = 80;
