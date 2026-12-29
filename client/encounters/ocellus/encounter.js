// Ocellus (https://oldschool.runescape.wiki/w/Ocellus), the last boss of The
// Fractured Archive raid ("TFA"), in his chamber. Solo: the wiki's team scale
// 1, a first phase of 2,500.
//
// The whole fight, four phases: his second, the Blade, is bladePhase.js; his
// third, the quadrants he destroys, voidPhase.js; his fourth, Ancient Curses,
// cursePhase.js.
//
// The fight starts, and four ticks later he sets off for a quadrant:
// - Travelling, he prays Protect from Melee and throws an attack every 5 ticks:
//   an orange one that Protect from Magic stops, or a blue one that Protect
//   from Missiles stops (up to 36).
// - In the quadrant he stops, drops his prayer and gathers energy: seven cracks,
//   one every 2 ticks, run along the floor to him, each striking 5 ticks after
//   it shows. The player on one as it strikes blocks it (3 to 5 to him); one he
//   misses heals Ocellus a little. Then a slam of the two tiles round him (up to
//   35), and he travels on to the next quadrant, counter-clockwise.
// - A third of his shield gone, and again three quarters, he teleports to the
//   centre: four rounds of two cracks from his front corners, turning clockwise,
//   each round with its slam; then he releases what he gathered, one blow to the
//   player if he blocked nearly all, more the fewer he blocked.
// - His shield gone, he says so, goes to the centre and breaks; 7 ticks later his
//   second phase starts (bladePhase.js), and 116 ticks into it his third
//   (voidPhase.js).
//
// Sources: WIKI Ocellus and The_Fractured_Archive/Strategies (read 2026-11-28).
// OBS (REC): six recordings of the game, raids of The Fractured Archive on
// 2026-11-27 by groups of 3 to 7 (none solo), each with a kill of Ocellus:
// outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw (read tick by tick: the ids,
// tiles, cracks and timings) and bp4f8KmYqjsRgGBgkwxa3Q, outside.wiki/sendtherapy/
// fight/ZpDI5RpfPGUVdqCxF8WUng, EjrQqf4kX6DKr-twvD2a9w and nWRWLSQJjIUNmfMTl-R2CQ, and
// a sixth raid of vaerric's (the timings, counted across all six). Where they and
// the wiki differ, they win and the line says so. He is not in the monster table:
// his stats are the wiki's infobox. Numbers no source gives are marked inferred.
// OBS (REC, five more raids on 2026-12-01, two of them duos: outside.wiki/vaerric/
// fight/WUMKrx8FIkr9F32bTFm04A and V-MGWgKUgkx1wl4eBFz4MQ, SwUF-qROjEIRdFDG-Hvsjg and
// _0zWUZEWxAsWhzxqBU9Obg, outside.wiki/sendtherapy/fight/AuxPIu6dckhkFoiftM_aFA):
// the healing charges (below), and his hitpoints on his second form (5,250 with two,
// 7,610 with three, 9,820 with four: the wiki's table).
//
// The censers are censers.js; the void bombs, bombs.js.
import { createSeededRandom } from "../../engine/random.js";
import { isNpcBoundAtTick } from "../../engine/npcState.js";
import { CollisionFlag } from "../../engine/collision.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, healNpc } from "../shared/npcHelpers.js";
import { emitInfernoVisual } from "../inferno/events.js";
import {
  npcTypeIds, spotAnims, crackGraphics, slamRing, mapSquare, bossSize, bossStart, playerStart, quadrants, centre,
  isFloor, floorBounds, edgeDistance, sameTile, playerJump, curseSpots, vineLocs, thirdFormHeight,
} from "./ids.js";
import { ocellusLoadouts } from "./loadouts.js";
import { BladePhase, bladeActorId, bladeDefinition } from "./bladePhase.js";
import { VoidPhase } from "./voidPhase.js";
import { CursePhase } from "./cursePhase.js";
import { Censers } from "./censers.js";
import { VoidBombs, bombDefinition, isBombId } from "./bombs.js";
import { setArenaConfig, getArenaDefaultWalkable } from "../../engine/arena.js";

export const ocellusKind = "ocellus";
export const ocellusMapSquare = mapSquare;
export const bossActorId = "ocellus";

const shieldHitpoints = 2500; // WIKI: phase 1, team size 1
const remainderHitpointsSolo = 5250; // WIKI: phases 2 to 4, team size 1 (bladePhase.js)
const thresholds = [2 / 3, 1 / 4]; // WIKI: "At 66%", "At 25%"; OBS (REC, 6 raids): a third, then three quarters, of the shield gone
const wakeTick = 1; // inferred: the fight starts as the countdown ends
const middleTile = [centre[0] + 1, centre[1] + 1]; // the room's middle tile, 31,41
// OBS (REC, 25 fights in 24 recordings): his first quadrant the north-west in 9, the north-east in 7, the south-west in
// 6 and the south-east in 3, and the first settles the second (9 of 9, 7 of 7, 6 of 6, 3 of 3); after the north-west
// and the south-west, the south-east in 5 and the north-east in 4; the fourth is the one left, and the tour then
// repeats in its order (3 fights that went round). inferred: drawn as often as recorded.
const tours = [
  [["northWest", "southWest", "southEast", "northEast"], 5],
  [["northWest", "southWest", "northEast", "southEast"], 4],
  [["northEast", "northWest", "southWest", "southEast"], 7],
  [["southWest", "northEast", "northWest", "southEast"], 6],
  [["southEast", "northEast", "southWest", "northWest"], 3],
];
const firstTravelTicks = 4; // OBS (REC, 6 of 6): he sets off 4 ticks after "Challenge started"
const slotTicks = 5; // WIKI: attack speed 5; OBS (REC): an attack every 5 ticks as he travels
const attackMax = 36; // WIKI: max hit 36
const firstStyleMagic = 19 / 25; // OBS (REC): see attack()
const sameStyleAgain = 163 / 216;
// OBS (REC, 644 projectiles in 17 fights): the projectile from his middle tile lands 95 cycles on up to 4 tiles away
// (530 of 530) and 125 beyond (114 of 114: 5 to 8 tiles, and one at 13), and the hit comes in the tick it lands (3
// and 4 ticks). Both tiles are those of the tick before: his middle before his step (644 of 644).
const attackFlightEnd = (distance) => (distance <= 4 ? 95 : 125);
const attackFlight = { start: 30, startHeight: 578, endHeight: 124, slope: 40 }; // OBS (REC), cycles
const cracksPerQuadrant = 7; // WIKI, OBS (REC)
const crackEveryTicks = 2; // OBS (REC)
const quadrantCrackLength = 8; // OBS (REC): tiles
const centreCrackLength = 6; // OBS (REC)
const quadrantStrikeTicks = 5; // OBS (REC): each strikes 5 ticks after its telegraph
const telegraphDelay = 60; // OBS (REC): the telegraph shows 60 cycles after it is sent
const sayOnStrike = 6; // OBS (REC, 6 raids): his line comes with the sixth strike
const quadrantSlamTicks = 18; // OBS (REC): the slam 18 ticks after he starts gathering
const afterSlamTicks = 3; // OBS (REC): he travels on 3 ticks after it
const slamHitTicks = 1; // OBS (REC): the ring drawn, and its hit, a tick after the slam
// WIKI: "within two tiles"; OBS (REC, 186 slams in 17 fights): a player within 2 tiles of his edge as the slam's tick
// ends is hit (21 of 21, 4 of them out of reach a tick before); one who stepped out on that tick never (0 of 555).
const slamRange = 2;
const slamDamage = [25, 35]; // WIKI: up to 35; OBS (REC, 21 hits): 25 to 34
const blockDamage = [3, 5]; // OBS (REC, every block): 3 to 5
// OBS (REC): a crack heals him for each player who missed it, on its strike: 4 each in a duo (2 of 2, one player
// missing), 2 each with three (9 of 9: 2, 4 and 6 for one, two and three missing) and four, 1 in the biggest raids.
// inferred: 4 solo, as a duo (WIKI: his hitpoints are the same for one player and two).
const unblockedHeal = 4;
// WIKI: a block gives a "healing charge"; "when attacking, these charges will be expended and the player will be
// healed proportional to charges consumed". OBS (REC, the first phases of the duos and trios, 142 blocks): the heals
// on the recorder on ticks he attacked (89 of 90); in WUMKrx's the charges since the last heal spent together, 3 to
// 5 each (1 charge 3 to 5, 2 7 to 9, 3 12 or 13, 4 18), never above his hitpoints, in the centre on the attack after
// the slam. inferred: every
// attack spends them, on any target, and a block on the attack's tick counts (the recordings have it both ways).
const healingChargeHeal = [3, 5];
const chargeToTeleportTicks = 4; // OBS (REC, 12 of 12)
const teleportToRoundTicks = 4; // OBS (REC, 12 of 12)
const poolCatchTicks = 3; // OBS (REC): see poolsCome()
const poolDamage = [24, 25];
const firstRoundLeft = 31 / 49; // OBS (REC): see firstFacing()
const centreRounds = 4; // WIKI, OBS (REC)
const roundTicks = 8; // OBS (REC): a round every 8 ticks
const centreStrikes = [4, 6]; // OBS (REC): the two cracks strike 4 and 6 ticks into the round, the second with the slam
const releaseSayTicks = 8; // OBS (REC, 8 of 8): his line 8 ticks into the last round
const releaseTicks = 10; // OBS (REC, 8 of 8): the release 10 ticks into it
// OBS (REC, 27 releases): within 3 tiles of his footprint, its graphic 39 cycles on and the hit a tick after the
// release (94 of 94); at 4 tiles, 54 cycles and 2 ticks (1 of 1). inferred: the same beyond 4.
const releaseHit = (distance) => (distance <= 3 ? { delay: 39, ticks: 1 } : { delay: 54, ticks: 2 });
const prayAfterReleaseTicks = 1; // OBS (REC, 27 of 27): Protect from Melee up again a tick after the release
const releaseDamage = [17, 19]; // WIKI, OBS (REC, 32 hits): 17 to 19
const afterReleaseTicks = 7; // OBS (REC, 8 of 8)
// WIKI: the fewer cracks he was denied, the more blows. OBS (REC: the game's own counter, varbit 16570, of 96, varbit
// 16571): it rises by his heal on every unblocked crack, in a quadrant as in the centre (94 of 94 in 17 fights), and
// falls by 16, to no less than 0, as he says his line (30 of 30 in 25 fights). Of 40 lines in 25 fights, with it at 0
// to 26, every one "Death... awaits...", one blow. inferred: the other two lines at a third and two thirds of the 96,
// and their 4 and 8 blows (no recording has it at 32 or more; one of a line beyond the first would settle them).
const meterMax = 96;
const meterSpent = 16;
const releases = [
  { below: 32, say: "Death... awaits...", blows: 1 },
  { below: 64, say: "Eradicate...", blows: 4 },
  { below: Infinity, say: "Embrace... annihilation...", blows: 8 },
];
const quadrantLines = ["You... fail...", "Pointless...", "Unworthy..."]; // OBS (REC)
const breakSay = "You... will disappear..."; // OBS (REC, 6 of 6)
const breakInCentreTicks = 3; // OBS (REC): in the centre, he breaks 3 ticks after his line
const breakChargeTicks = 2; // OBS (REC, 2 of 2): elsewhere, he charges 2 ticks after it, teleports, and breaks
const breakAfterTeleportTicks = 2; // OBS (REC, 2 of 2)
const phaseTwoTicks = 7; // OBS (REC, 6 of 6): his next form 7 ticks after he breaks
// OBS (REC, 3 raids read for it): his death's sequence (14872) on the tick of his death or the one after, its sounds 4
// or 5, 7 and 11 ticks into it (12826, 12815, 12812 with 12813), and he is gone 14 ticks into it.
const deathTicks = 15;
const baseDefence = 215; // WIKI
// WIKI (The Fractured Archive/Strategies): "Like Xarth, he possesses 20% demonbane resistance": demonbane does four
// fifths of its usual effect on his first form and his third (the Blade is no demon).
export const demonbaneVulnerability = 0.8;
const defenceFloor = 129; // WIKI: 60% of it

// WIKI (Ocellus infobox, phase 1).
const bossStats = () => ({
  burnImmunity: null,
  freezeResistance: 0,
  poisonResistance: 100,
  attributes: ["demon"],
  demonbaneVulnerability,
  levels: { attack: 1, strength: 1, defence: baseDefence, ranged: 250, magic: 350 },
  offensive: { atk: 1, ranged: 150, magic: 150, str: 1, rangedStr: 0, magicStr: 0 },
  defensive: { stab: 150, slash: 95, crush: 60, rangedLight: 50, rangedStandard: 135, rangedHeavy: 50, magic: 100 },
});

const bossDefinition = defineNpc({ id: "ocellus", move: false, tick: ({ actor, context, config }) => config.bossTurn(actor, context) });
const animations = { idle: null, walk: null, run: null, attack: null, death: null };
const onActor = (spotAnimId, actor, delayCycles = 0, height = 0) => ({ spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles });
const onTile = (spotAnimId, position, delayCycles = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height: 0, delayCycles, onGround: true });
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const scale = (a, k) => [a[0] * k, a[1] * k];
// OSRS orientation of a way he faces: 0 south, 512 west, 1024 north, 1536 east.
const orientation = ([dx, dy]) => (Math.round(Math.atan2(-dx, -dy) * (2048 / (Math.PI * 2))) + 2048) % 2048;
const leftOf = ([dx, dy]) => [-dy, dx];
const clockwise = ([dx, dy]) => [dy, -dx];
const facings = [[0, -1], [-1, 0], [0, 1], [1, 0]];

// A quadrant's crack, far end first: OBS (REC) his middle row from the room's inside, his middle column, those
// two a tile toward the room's inside, the diagonal to his inner corner and the two beside it, each 8 tiles long
// and ending beside him.
export function quadrantCrack(position, [sx, sy], shape) {
  const cx = sx > 0 ? position[0] + bossSize - 1 : position[0];
  const cy = sy > 0 ? position[1] + bossSize - 1 : position[1];
  const tile = (k) => {
    if (shape === "row") return [cx + sx * k, position[1] + 1];
    if (shape === "rowInner") return [cx + sx * k, cy];
    if (shape === "column") return [position[0] + 1, cy + sy * k];
    if (shape === "columnInner") return [cx, cy + sy * k];
    if (shape === "diagonalInner") return [cx + sx * (k - 1), cy + sy * k];
    if (shape === "diagonalOuter") return [cx + sx * k, cy + sy * (k - 1)];
    return [cx + sx * k, cy + sy * k];
  };
  const tiles = [];
  for (let k = quadrantCrackLength; k >= 1; k--) tiles.push(tile(k));
  const flow = shape.startsWith("row") ? [-sx, 0] : shape.startsWith("column") ? [0, -sy] : [-sx, -sy];
  return { tiles, flow };
}
// A quadrant's seven cracks. OBS (REC, 84 quadrants in 25 fights, 588 cracks), the shapes named as in the north-west
// and south-east quadrants (in the other two the row's and the column's change places, and the diagonal's two
// neighbours: the room turned a quarter):
// - the first, fourth and seventh are the row or the outer diagonal (252 of 252), and no other crack is (336 of 336);
//   a quadrant has one of the two all three times (26), or the other once: second (28), last (22), or first (8);
// - the two between are a pair of the other five, as often as recorded after each (168 pairs, below); the second
//   pair the first again in 11 of the 48 quadrants whose first two leads were one;
// - so none is where either of the two before it were (0 of 504, 0 of 420), nor ends on the tile the one before
//   ended on (the inner row's and the outer diagonal's, the inner column's and the inner diagonal's: 0 of 504).
// inferred: the leads and the pairs drawn apart, as often as recorded; the pair again one time in five besides.
const crackLeads = { row: 47, diagonalOuter: 37 };
const crackLeadOrders = { AAA: 26, ABA: 28, AAB: 22, ABB: 8 };
const crackPairs = {
  row: { "diagonalInner,diagonal": 25, "columnInner,column": 11, "column,diagonal": 10, "diagonal,column": 9, "column,columnInner": 9, "diagonalInner,rowInner": 9, "rowInner,column": 8, "rowInner,diagonalInner": 6, "column,rowInner": 5, "diagonal,diagonalInner": 4 },
  diagonalOuter: { "columnInner,column": 21, "diagonalInner,rowInner": 10, "diagonalInner,diagonal": 9, "diagonal,diagonalInner": 8, "column,rowInner": 8, "diagonal,column": 7, "column,diagonal": 6, "column,columnInner": 3 },
};
const crackPairAgain = 0.2;
const crackTurned = { row: "column", rowInner: "columnInner", diagonalOuter: "diagonalInner", column: "row", columnInner: "rowInner", diagonalInner: "diagonalOuter", diagonal: "diagonal" };
const crackTurnedIn = ["northEast", "southWest"];
// A centre crack: OBS (REC) from the tile beyond his front corner on the side he faces, diagonally out, 6 tiles.
export function centreCrack(facing, side) {
  const middle = [centre[0] + 1, centre[1] + 1];
  const diagonal = side === "left" ? add(facing, leftOf(facing)) : add(facing, scale(leftOf(facing), -1));
  const near = add(add(middle, diagonal), facing);
  const tiles = [];
  for (let k = centreCrackLength - 1; k >= 0; k--) tiles.push(add(near, scale(diagonal, k)));
  return { tiles, flow: scale(diagonal, -1) };
}

class OcellusEncounter {
  kind = ocellusKind;
  constructor() {
    this.definitions = new NpcDefinitionRegistry([bossDefinition, bladeDefinition, bombDefinition].map((definition) => definition.register(this)));
    this.blade = new BladePhase(this);
    this.void = new VoidPhase(this);
    this.curse = new CursePhase(this);
    this.censers = new Censers(this);
    this.bombs = new VoidBombs(this);
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = createSeededRandom(this.seed);
    this.outcome = { phase: "active" };
    this.startRun();
  }
  startRun() {
    this.now = 0;
    this.tasks = [];
    this.pending = [];
    this.startedAt = null; // the tick he said "Now... ascension..." (or a practice start's): the vines close
    this.phase = "dormant"; // "dormant" | "waiting" (his line said, not yet off) | "travel" | "gather" | "charge" | "centre" | "breaking" | "broken" | "blade" | "void" (his third phase) | "end"
    this.slotAt = Infinity;
    this.heading = null; // the quadrant he travels to
    this.tour = tours[0][0]; // the four in his order (start())
    this.lastQuadrant = null;
    this.chargedIn = null;
    this.thresholdsPassed = 0;
    this.centresDone = 0;
    this.prayingMelee = false;
    this.lastStyle = null;
    this.cracks = []; // { tiles, flow, strikeAt }
    this.meter = 0; // releases: the game's counter of his heals from unblocked cracks
    this.blocked = 0;
    this.unblocked = 0;
    this.healingCharges = 0;
    this.arrivalRandom = createSeededRandom((this.seed ^ 0x706f6f6c) >>> 0); // independent pool scatter
    this.chargeRandom = createSeededRandom((this.seed ^ 0x6865616c) >>> 0); // its own draws, as the censers'
    this.lastRelease = null;
    this.shieldBroken = false;
    this.blade?.reset();
    this.void?.reset();
    this.curse?.reset();
    this.censers?.reset();
    this.censers?.place(createSeededRandom((this.seed ^ 0x63656e73) >>> 0)); // its own draws, from the fight's seed
    this.bombs?.reset();
    this.bombs?.place(createSeededRandom((this.seed ^ 0x626f6d62) >>> 0)); // the same
    this.dead = false;
  }
  randomInt([low, high]) {
    return low + Math.floor(this.random() * (high - low + 1));
  }
  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }
  weighted(weights) {
    const entries = Object.entries(weights);
    let roll = this.random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
    return (entries.find(([, weight]) => (roll -= weight) < 0) ?? entries[0])[0];
  }
  // A quadrant's seven cracks' shapes (crackLeads and what follows them).
  pickCracks(quadrant) {
    const lead = this.weighted(crackLeads);
    const other = lead === "row" ? "diagonalOuter" : "row";
    const leads = [...this.weighted(crackLeadOrders)].map((which) => (which === "A" ? lead : other));
    const shapes = [];
    let pair = null;
    // The outer diagonal ends where the inner row ends: after that, the row.
    const leadAfter = (wanted) => (shapes[shapes.length - 1] === "rowInner" ? "row" : wanted);
    for (const wanted of leads.slice(0, 2)) {
      const now = leadAfter(wanted);
      const pairs = crackPairs[now];
      const again = pair !== null && now === shapes[0] && pairs[pair] !== undefined && this.random() < crackPairAgain;
      // Not the shape two before it: the last pair's second. Nor its own second the last pair's first (OBS (REC, 84
      // quadrants in 25 fights): the sixth crack never where the second was).
      const [was, wasSecond] = pair === null ? [] : pair.split(",");
      if (!again) pair = this.weighted(Object.fromEntries(Object.entries(pairs).filter(([key]) => pair === null || (key.split(",")[0] !== wasSecond && key.split(",")[1] !== was))));
      shapes.push(now, ...pair.split(","));
    }
    shapes.push(leadAfter(leads[2]));
    return crackTurnedIn.includes(quadrant) ? shapes.map((shape) => crackTurned[shape]) : shapes;
  }
  // `keep`: a task his shield's breaking and his death leave to run (a censer's effect, a void bomb's going).
  later(ticks, task, keep = false) {
    this.tasks.push({ tick: this.now + ticks, task, keep });
  }
  dropTasks() {
    this.tasks = this.tasks.filter(({ keep }) => keep);
  }
  boss(world) {
    return world.getNpc(bossActorId);
  }

  // --- what the engine always calls ---------------------------------------------
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { [startPhaseKey]: "phase1" };
  }
  getDefaultPlayerStart() {
    return [...playerStart];
  }
  getIntroConfig() {
    return null;
  }
  // OBS (REC): the room is on plane 1, and the application builds an arena from plane 0, so the encounter
  // makes its own from the floor of plane 1 (ids.js), as Phosani's Nightmare does for her plane 3.
  getArenaConfig() {
    return (this.arena ??= buildArena());
  }
  // His third and fourth phases take floor away (voidPhase.js, cursePhase.js); the engine takes this again as a replay
  // is rebuilt.
  refineArenaConfig(arena) {
    if (this.blade.active) return this.blade.refine(arena);
    return this.curse.refine(this.void.refine(arena));
  }
  configureRunStart(mechanics, context) {
    this.random = createSeededRandom(this.seed);
    this.startRun();
    this.startPhase = startPhases.some(({ value }) => value === mechanics?.[startPhaseKey]) ? mechanics[startPhaseKey] : "phase1";
    const boss = context?.world.actors.get(bossActorId);
    if (!boss) return;
    Object.assign(boss, { position: [...bossStart], previousPosition: [...bossStart], npcTypeId: npcTypeIds.dormant, untargetable: true, overheadPrayers: undefined, lockedFacing: undefined });
    // His third phase takes the arms and quadrants away: a new run has the whole floor again.
    setArenaConfig(this.getArenaConfig(), getArenaDefaultWalkable());
  }
  createNpcs() {
    return [
      bossDefinition.createActor(
        {
          id: bossActorId, kind: "npc", role: "boss", npcTypeId: npcTypeIds.dormant, archetypeId: "ocellus", size: bossSize, alive: true,
          untargetable: true, // until the fight starts
          position: [...bossStart], previousPosition: [...bossStart], facing: 1024, history: new Map(), // OBS (REC, 17 of 17): north
          vitals: { hp: shieldHitpoints, maxHp: shieldHitpoints },
          formulaStats: bossStats(),
          defenceDrainFloor: defenceFloor,
          combat: { attackSpeed: slotTicks, attackRange: 15, attackStyle: "magic", nextActionTick: Infinity, targetId: "player", lastAttackTick: null, animations: { ...animations } },
        },
        {},
      ),
    ];
  }

  // --- every tick ------------------------------------------------------------------
  resolveHazards(context) {
    this.now = context.tick;
    this.context = context;
    this.world = context.world;
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    const boss = this.boss(context.world);
    if (boss?.alive) {
      if (this.phase === "dormant" && context.tick >= wakeTick) {
        if (this.startPhase === "blade" || this.startPhase === "void" || this.startPhase === "curses") this.startLater(boss, context);
        else this.start(boss, context);
      }
      if (this.swordStanding() && (context.tick - wakeTick) % 3 === 1) this.visual(context, { graphics: [onTile(spotAnims.swordGlow, middleTile)] });
      if (this.blade.active) this.blade.tick(context);
      if (this.void.active && !this.curse.active) this.void.tick(context);
      if (this.void.active || this.curse.active) this.bombs.tick(context);
      if (this.curse.active) this.curse.tick(context);
      if (this.curse.active) boss.overheadPrayers = this.curse.overhead(context.tick);
      this.syncShieldBar(boss);
    }
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  processPostTick(context) {
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    // Arrival, charging and a shield break can all happen after resolveHazards.
    const boss = this.boss(context.world);
    if (boss?.alive && !this.curse.active) boss.overheadPrayers = this.prayingMelee ? ["melee"] : undefined;
    this.syncShieldBar(boss);
    return [];
  }
  // The boss bar shows his shield in the shield's colour, and a shield bar stands over him (as the Archive
  // Guardian's): his shield is his vitals in this phase.
  syncShieldBar(boss) {
    if (!boss) return;
    if (!boss.alive || this.phase === "dormant" || this.blade.active || this.void.active) return void delete boss.shieldBar;
    const value = this.shieldBroken ? 0 : boss.vitals.hp;
    boss.shieldBar = { ratio: value / shieldHitpoints, value, max: shieldHitpoints };
  }
  takeDueTask() {
    const index = this.tasks.findIndex((entry) => entry.tick <= this.now);
    return index < 0 ? null : this.tasks.splice(index, 1)[0];
  }
  hurt(source, baseDamage, extra = {}) {
    const player = this.context.world.getPlayer();
    if (!player.alive) return;
    this.pending.push({ source, baseDamage, attackType: "typeless", playerPosition: [...player.position], ...extra });
  }
  // The purple pools (the Blade's phase; Untether): WIKI "damaging". OBS (REC, 122 bursts in 11 raids): a player on
  // one 3 ticks after it shows is hit a tick later, 24 and 25 through Protect from Magic (2 of 2); of the 9 on one
  // only sooner or later, none. inferred: the Blade's pools as Untether's (no player stood on one of them then).
  poolsCome(tiles, live = () => true) {
    this.later(poolCatchTicks, (ctx) => {
      const player = ctx.world.getPlayer();
      if (!live() || !player.alive || !tiles.some((tile) => sameTile(tile, player.position))) return;
      this.later(1, () => live() && this.hurt("Void pool", poolDamage));
    });
  }
  visual(context, { animations: clips = [], graphics = [], projectiles = [] }) {
    emitInfernoVisual(context.tickEvents, { animations: clips.map(([actorId, clipId]) => ({ actorId, clipId, delayCycles: 0 })), projectiles, graphics });
  }
  say(context, boss, text) {
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId: boss.id }, overheadText: text, overheadCycle: 5 }); // inferred: as long as other bosses' lines
    context.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: `Ocellus: ${text}` }] });
  }

  // --- the start ---------------------------------------------------------------------
  // OBS (REC, 6 of 6): "Now... ascension...", his fighting form, and 4 ticks later he sets off.
  start(boss, context) {
    this.phase = "waiting";
    this.startedAt = context.tick;
    boss.npcTypeId = npcTypeIds.phase1;
    boss.untargetable = false;
    this.say(context, boss, "Now... ascension...");
    this.prayingMelee = true; // OBS (REC, 17 of 17): Protect from Melee from his fighting form's first tick
    let roll = this.random() * tours.reduce((sum, [, weight]) => sum + weight, 0);
    this.tour = (tours.find(([, weight]) => (roll -= weight) < 0) ?? tours[0])[0];
    this.heading = this.tour[0];
    this.later(firstTravelTicks, (ctx) => this.setOff(ctx));
  }
  // A practice start in a later phase: his shield already broken, he is in the centre, and the phase starts at once.
  startLater(boss, context) {
    this.startedAt = context.tick;
    this.shieldBroken = true;
    boss.npcTypeId = npcTypeIds.phase2;
    context.world.occupancy?.step(boss, boss.position, centre);
    Object.assign(boss, { position: [...centre], previousPosition: [...centre], untargetable: true });
    boss.vitals = { hp: remainderHitpointsSolo, maxHp: remainderHitpointsSolo };
    if (this.startPhase === "blade") {
      this.phase = "blade";
      this.blade.start(context);
      return;
    }
    if (this.startPhase === "curses") {
      boss.npcTypeId = npcTypeIds.phase3;
      boss.vitals = { hp: Math.floor(remainderHitpointsSolo * 0.25), maxHp: remainderHitpointsSolo };
      this.void.skipToLast(context);
      this.endPhaseThree(context);
      return;
    }
    this.endPhaseTwo(context);
  }
  // He sets off: a slot at once (OBS (REC): his travel animation and his first attack on the same tick).
  setOff(context) {
    const boss = this.boss(context.world);
    if (!boss?.alive || this.shieldBroken) return;
    this.phase = "travel";
    this.prayingMelee = true; // WIKI: he moves with Protect from Melee active
    this.slotAt = context.tick;
    this.travelStarted = false;
  }

  // --- his turn: travelling ------------------------------------------------------------
  bossTurn(boss, context) {
    this.now = context.tick;
    const none = { environmentalDamages: [] };
    if (boss.alive && this.phase === "void") return this.void.bossTurn(boss, context);
    if (!boss.alive || this.phase !== "travel") return none;
    const player = context.world.getPlayer();
    // OBS (REC, 61 of 61 quadrants): he stops at the first slot that starts with him on the quadrant's tile already,
    // and his attacks go from where he stood before this tick's step (attack()).
    const before = [...boss.position];
    // WIKI (The Fractured Archive/Strategies): the Scorching bow can root
    // his first form. Only the walk stops. Attack slots and charges continue.
    if (!isNpcBoundAtTick(boss, context.tick)) this.step(boss, context);
    if (context.tick < this.slotAt) return none;
    this.slotAt = context.tick + slotTicks;
    if (this.thresholdsPassed < thresholds.length && boss.vitals.hp <= Math.floor(shieldHitpoints * thresholds[this.thresholdsPassed])) {
      this.charge(boss, context);
      return none;
    }
    const destination = quadrants[this.heading].position;
    if (sameTile(before, destination)) {
      this.arrive(boss, context);
      return none;
    }
    if (!this.travelStarted) {
      this.travelStarted = true;
      this.visual(context, { animations: [[bossActorId, "travel"]] });
    }
    if (!player.alive) return none;
    return { environmentalDamages: [], npcAttacks: [this.attack(boss, player, context, before)] };
  }
  // A tile a tick to the quadrant, straight along the longer way until it is as far as the other, then
  // diagonally (OBS (REC, 17 legs in 4 raids): from his start 30,37 to the north-west, 3 tiles north, then 6
  // diagonally; to the south-west, 3 west, then 3 diagonally). He faces the way he goes. His facing is his own
  // all fight (lockedFacing: the engine would turn him to the player).
  step(boss, context) {
    const destination = quadrants[this.heading].position;
    if (sameTile(boss.position, destination)) return;
    const dx = destination[0] - boss.position[0];
    const dy = destination[1] - boss.position[1];
    const next = [
      boss.position[0] + (Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0),
      boss.position[1] + (Math.abs(dy) >= Math.abs(dx) ? Math.sign(dy) : 0),
    ];
    this.face(boss, [next[0] - boss.position[0], next[1] - boss.position[1]]);
    context.world.occupancy?.step(boss, boss.position, next);
    boss.previousPosition = [...boss.position];
    boss.position = next;
  }
  face(boss, direction) {
    boss.facing = orientation(direction);
    boss.lockedFacing = boss.facing;
  }
  // The orange or the blue. OBS (REC, 25 fights): his first of the fight the orange, magic, in 19; after that the same
  // as the last 163 times in 216. He does not choose against the player's prayer (6 raids): of the 36 throws made
  // while a protection prayer was up, 25 were the style it stops.
  attack(boss, player, context, stoodAt = boss.position) {
    const magic = this.lastStyle === null ? this.random() < firstStyleMagic : (this.random() < sameStyleAgain) === (this.lastStyle === "magic");
    this.lastStyle = magic ? "magic" : "ranged";
    const from = [stoodAt[0] + 1, stoodAt[1] + 1];
    const flightEnd = attackFlightEnd(Math.max(Math.abs(player.position[0] - from[0]), Math.abs(player.position[1] - from[1])));
    const impactDelayTicks = Math.floor(flightEnd / 30);
    const attack = rollNpcAttack({
      attacker: boss, target: player,
      plan: { formulaStyle: magic ? "magic" : "ranged", damageType: magic ? "magic" : "range", attackKind: magic ? "magic" : "range_arrow", maxHit: attackMax, impactDelayTicks, sourceDeathPolicy: "persist" },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for Ocellus");
    const projectile = {
      spotAnimId: magic ? spotAnims.magicProjectile : spotAnims.rangedProjectile, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target: buildActorVisualTarget(player),
      startDelayCycles: attackFlight.start, endDelayCycles: flightEnd, slope: attackFlight.slope, startOffset: 0, startHeight: attackFlight.startHeight, endHeight: attackFlight.endHeight,
    };
    this.visual(context, { projectiles: [projectile], graphics: [onActor(magic ? spotAnims.magicCast : spotAnims.rangedCast, boss)] });
    context.tickEvents.emit({ type: magic ? "ocellus_magic" : "ocellus_ranged" }); // its sounds (audio.js)
    return attack;
  }

  // --- a quadrant ------------------------------------------------------------------------
  arrive(boss, context) {
    this.phase = "gather";
    this.prayingMelee = false; // WIKI: when he stops he deactivates his prayer
    this.visual(context, { animations: [[bossActorId, "arrive"]] });
    this.later(1, (ctx) => this.gatherInQuadrant(ctx));
  }
  gatherInQuadrant(context) {
    const boss = this.boss(context.world);
    if (!boss?.alive || this.shieldBroken) return;
    const quadrant = quadrants[this.heading];
    this.lastQuadrant = this.heading;
    this.face(boss, quadrant.inward);
    this.visual(context, { animations: [[bossActorId, "gather"]] });
    const shapes = this.pickCracks(this.heading);
    for (let i = 0; i < cracksPerQuadrant; i++) {
      const telegraphAt = i * crackEveryTicks;
      const crack = { ...quadrantCrack(boss.position, quadrant.inward, shapes[i]), strikeAt: this.now + telegraphAt + quadrantStrikeTicks, withSlam: false };
      this.later(telegraphAt, (ctx) => this.telegraph(ctx, crack, telegraphDelay));
      this.later(telegraphAt + quadrantStrikeTicks, (ctx) => {
        this.strike(ctx, crack);
        if (i + 1 === sayOnStrike && !this.shieldBroken) this.say(ctx, this.boss(ctx.world), this.pick(quadrantLines));
      }, true);
    }
    this.later(quadrantSlamTicks, (ctx) => this.slam(ctx));
    this.later(quadrantSlamTicks + afterSlamTicks, (ctx) => {
      this.heading = this.tour[(this.tour.indexOf(this.lastQuadrant) + 1) % this.tour.length];
      this.setOff(ctx);
    });
  }

  // --- cracks ------------------------------------------------------------------------------
  // OBS (REC): the telegraph's tip at the far end and its body toward him, a cycle a tile; the strike runs along
  // it from the far end in 7 cycles.
  telegraph(context, crack, delay) {
    if (this.shieldBroken) return;
    const [tip, body] = crackGraphics(crack.flow);
    this.cracks.push(crack);
    this.visual(context, { graphics: crack.tiles.map((tile, i) => onTile(i === 0 ? tip : body, tile, delay + i)) });
    context.tickEvents.emit({ type: "ocellus_crack_telegraph", tile: [...crack.tiles[0]], tick: context.tick, delayCycles: delay }); // its sound (audio.js)
  }
  // OBS (REC, 8 fights): a crack telegraphed before his shield broke still strikes on its tick, 1 to 4 ticks after his
  // line, with its hit on a blocker and his heal; none is telegraphed after it.
  strike(context, crack) {
    const telegraphed = this.cracks.includes(crack);
    this.cracks = this.cracks.filter((other) => other !== crack);
    const boss = this.boss(context.world);
    if (!boss?.alive || !telegraphed || this.phase === "blade") return;
    const [, , strike] = crackGraphics(crack.flow);
    this.visual(context, { graphics: [...crack.tiles.map((tile, i) => onTile(strike, tile, i)), onActor(spotAnims.crackStrike, boss)] });
    context.tickEvents.emit({ type: "ocellus_crack", tile: [...crack.tiles[crack.tiles.length - 1]], tick: context.tick }); // its sound (audio.js)
    const player = context.world.getPlayer();
    if (player.alive && crack.tiles.some((tile) => sameTile(tile, player.position))) {
      this.blocked++;
      this.healingCharges++;
      this.hurt("Crack", blockDamage);
      return;
    }
    this.unblocked++;
    this.meter = Math.min(meterMax, this.meter + unblockedHeal);
    // WIKI: an unblocked crack heals him slightly.
    healNpc(boss, unblockedHeal, context.tickEvents);
  }
  // OBS (REC, 186 slams): the slam, with his spot animation 4261 in a quadrant (59 of 59) and never in the centre (0 of 127: there
  // only the crack's own 4260), and a tick later its ring drawn, the tiles beside him at once and the next ring 2 cycles on (7,263 of 7,263),
  // and its hit on a player within 2 tiles of his edge as the slam's tick ended (slamRange): his tile as this task
  // runs, before his step of the tick.
  slam(context, inCentre = false) {
    const boss = this.boss(context.world);
    if (!boss?.alive || this.shieldBroken) return;
    this.visual(context, { animations: [[bossActorId, "slam"]], graphics: inCentre ? [] : [onActor(spotAnims.slam, boss)] });
    this.later(slamHitTicks, (ctx) => {
      if (this.shieldBroken) return;
      const ring = [];
      for (let x = boss.position[0] - slamRange; x < boss.position[0] + bossSize + slamRange; x++) {
        for (let y = boss.position[1] - slamRange; y < boss.position[1] + bossSize + slamRange; y++) {
          const off = edgeDistance(boss.position, bossSize, [x, y]);
          if (off === 0 || !isFloor([x, y])) continue;
          ring.push(onTile(slamRing[(x * 7 + y * 13) % slamRing.length], [x, y], off === 1 ? 0 : 2));
        }
      }
      this.visual(ctx, { graphics: ring });
      const player = ctx.world.getPlayer();
      if (player.alive && edgeDistance(boss.position, bossSize, player.position) <= slamRange) this.hurt("Slam", slamDamage);
    });
  }

  // --- the centre --------------------------------------------------------------------------
  // WIKI: at 66% and at 25% of his shield; OBS (REC): at the slot after the threshold is passed, he charges, and 4
  // ticks later teleports to the centre.
  charge(boss, context) {
    this.thresholdsPassed++;
    this.phase = "charge";
    this.prayingMelee = false;
    // The quarter of the room he charges in (firstFacing): on its middle row or column, the quadrant he was last in.
    const [mx, my] = [boss.position[0] + 1 - middleTile[0], boss.position[1] + 1 - middleTile[1]];
    this.chargedIn = mx === 0 || my === 0 ? (this.lastQuadrant ?? "southWest") : (my > 0 ? "north" : "south") + (mx > 0 ? "East" : "West");
    this.visual(context, { animations: [[bossActorId, "charge"]], graphics: [onActor(spotAnims.charge, boss)] });
    this.later(chargeToTeleportTicks, (ctx) => {
      if (this.shieldBroken) return;
      const ocellus = this.boss(ctx.world);
      this.teleport(ocellus, ctx);
      // OBS (REC, 34 of 34): he faces his first round's way from the tick he is there.
      const facing = this.firstFacing();
      this.face(ocellus, facing);
      this.later(teleportToRoundTicks, (c) => this.centreRound(c, 0, facing));
    });
  }
  teleport(boss, context) {
    context.world.occupancy?.step(boss, boss.position, centre);
    boss.position = [...centre];
    boss.previousPosition = [...centre];
    this.visual(context, { animations: [[bossActorId, "teleport"]], graphics: [onActor(spotAnims.teleport, boss)] });
  }
  // OBS (REC, 50 centres in 25 fights): one of his first round's two cracks runs toward the quarter of the room he
  // charged in, where he stood then (49 of 50): his front-left one in 31, his front-right in 18. inferred: either,
  // as often.
  firstFacing() {
    const corner = quadrants[this.chargedIn ?? this.lastQuadrant ?? "southWest"].inward.map((v) => -v);
    const left = facings.find((facing) => sameTile(add(facing, leftOf(facing)), corner));
    return this.random() < firstRoundLeft ? left : leftOf(left);
  }
  centreRound(context, round, facing) {
    const boss = this.boss(context.world);
    if (!boss?.alive || this.shieldBroken) return;
    this.phase = "centre";
    this.face(boss, facing);
    this.visual(context, { animations: [[bossActorId, "gather"]] });
    // OBS (REC): the front-left crack's telegraph at once, the front-right's 60 cycles on; they strike 4 and 6
    // ticks into the round.
    const cracks = ["left", "right"].map((side, i) => ({ ...centreCrack(facing, side), strikeAt: this.now + centreStrikes[i], withSlam: i === 1 }));
    cracks.forEach((crack, i) => {
      this.telegraph(context, crack, i * telegraphDelay);
      this.later(centreStrikes[i], (ctx) => this.strike(ctx, crack), true);
    });
    this.later(centreStrikes[1], (ctx) => this.slam(ctx, true));
    if (round + 1 < centreRounds) {
      this.later(roundTicks, (ctx) => this.centreRound(ctx, round + 1, clockwise(facing)));
      return;
    }
    this.later(releaseSayTicks, (ctx) => {
      const ocellus = this.boss(ctx.world);
      if (!ocellus?.alive || this.shieldBroken) return;
      this.lastRelease = releases.find(({ below }) => this.meter < below);
      this.meter = Math.max(0, this.meter - meterSpent);
      this.say(ctx, ocellus, this.lastRelease.say);
    });
    this.later(releaseTicks, (ctx) => this.release(ctx));
  }
  // OBS (REC): his release, its graphic on the player, and the blow as it shows (releaseHit).
  release(context) {
    const boss = this.boss(context.world);
    if (!boss?.alive || this.shieldBroken) return;
    const player = context.world.getPlayer();
    const { blows } = this.lastRelease;
    const hit = releaseHit(edgeDistance(boss.position, bossSize, player.position));
    this.visual(context, { animations: [[bossActorId, "release"]], graphics: player.alive ? [onActor(spotAnims.release, player, hit.delay)] : [] });
    this.later(hit.ticks, () => {
      if (this.shieldBroken) return;
      for (let i = 0; i < blows; i++) this.hurt("Release", releaseDamage);
    });
    this.later(prayAfterReleaseTicks, () => !this.shieldBroken && (this.prayingMelee = true));
    this.centresDone++;
    this.later(afterReleaseTicks, (ctx) => this.setOff(ctx));
  }

  // --- his shield ----------------------------------------------------------------------------
  // A hit on him takes his shield. The hit that breaks it shows in full; he stays, at the last point of his
  // vitals, untargetable, to break.
  playerDamage(damage, target, attack) {
    if (target.id === bladeActorId) return this.blade.playerDamage(damage, target);
    if (target.id !== bossActorId) return damage;
    if (this.phase === "void") return this.void.playerDamage(damage, target);
    if (this.phase === "curses") return this.curse.playerDamage(damage, attack);
    if (this.phase === "dormant" || this.shieldBroken) return 0;
    if (damage < target.vitals.hp) return damage;
    target.vitals = { ...target.vitals, hp: damage + 1 };
    this.breakShield(target, this.context);
    return damage;
  }
  // OBS (REC, 6 of 6): "You... will disappear...", and in the centre he breaks 3 ticks later; elsewhere (2 of 2)
  // he charges, teleports there, and breaks. His next form 7 ticks after.
  breakShield(boss, context) {
    this.shieldBroken = true;
    boss.untargetable = true;
    this.prayingMelee = false;
    this.dropTasks();
    const wasPhase = this.phase;
    this.phase = "breaking";
    if (!context) return;
    this.say(context, boss, breakSay);
    const breakNow = (ctx) => {
      this.phase = "broken";
      this.visual(ctx, { animations: [[bossActorId, "break"]] });
      this.later(phaseTwoTicks, (c) => {
        this.phase = "blade";
        this.blade.start(c);
      });
    };
    if (sameTile(boss.position, centre) && (wasPhase === "centre" || wasPhase === "charge")) {
      this.later(breakInCentreTicks, breakNow);
      return;
    }
    this.later(breakChargeTicks, (ctx) => {
      const ocellus = this.boss(ctx.world);
      this.visual(ctx, { animations: [[bossActorId, "charge"]], graphics: [onActor(spotAnims.charge, ocellus)] });
      this.later(chargeToTeleportTicks - 1, (c) => {
        this.teleport(this.boss(c.world), c);
        this.later(breakAfterTeleportTicks, breakNow);
      });
    });
  }
  // OBS (REC, 6 of 6): his third form, 116 ticks into the second phase (voidPhase.js).
  endPhaseTwo(context) {
    const boss = this.boss(context.world);
    this.blade.reset();
    this.phase = "void";
    boss.npcTypeId = npcTypeIds.phase3;
    this.visual(context, { animations: [[bossActorId, "phase3Start"]], graphics: [onActor(spotAnims.thirdForm, boss, 0, thirdFormHeight)] });
    this.void.start(context);
  }
  // OBS (REC, 6 of 6): "End...", his fourth phase, 18 ticks after his third charge (cursePhase.js).
  endPhaseThree(context) {
    const boss = this.boss(context.world);
    this.phase = "curses";
    this.say(context, boss, "End...");
    this.curse.start(context);
  }
  // The player's feet: stopped for a censer he uses (censers.js); in his third phase, from rock to rock (voidPhase.js).
  moveDisplacedPlayer(player, targetTile, place, playerStep) {
    const censer = this.censers.moveDisplacedPlayer(player, targetTile);
    if (censer !== undefined) return censer;
    const portal = this.blade.moveDisplacedPlayer(player, targetTile);
    if (portal !== undefined) return portal;
    return this.void.active ? this.void.moveDisplacedPlayer(player, targetTile, place, playerStep) : undefined;
  }
  onActor(...args) {
    return onActor(...args);
  }
  // The room's sword stands (ids.js, bladeLocs) from the room's loading until "This... is enough...": not in a practice
  // start at the void or the curses.
  swordStanding() {
    return this.blade.enoughAt === null && this.startPhase !== "void" && this.startPhase !== "curses" && this.phase !== "void" && this.phase !== "curses";
  }
  onTile(...args) {
    return onTile(...args);
  }

  // Preserve overheal from food and brews. Fragments and intercepted shots request a heal splat.
  healPlayer(player, amount, tickEvents) {
    const restored = Math.min(amount, player.vitals.maxHp - player.vitals.hp);
    if (restored <= 0) return;
    player.vitals = { ...player.vitals, hp: player.vitals.hp + restored };
    tickEvents?.emit({ type: "hitsplat_spawned", targetId: player.id, amount: restored, hitsplatType: "heal" });
  }

  // --- the player's hits -------------------------------------------------------------------
  getEngineRules() {
    return {
      // Only the shield form has presets. Manual HP edits remain available in every phase.
      canApplyBossHpPreset: () => !this.shieldBroken && !this.dead && (this.phase !== "dormant" || this.startPhase === "phase1"),
      // WIKI: Protect from Melee as he travels; out of melee's reach as he floats (Untether, voidPhase.js).
      playerMovementLocked: () => !!this.void.vine,
      isPlayerAttackProtected: (style, target) => target.id === bossActorId && style === "melee" && (this.prayingMelee || this.void.meleeImmune(this.now)),
      onPlayerDamageTaken: (hit) => this.curse.onPlayerDamageTaken(hit),
      playerDamageOnNpc: (damage, { target, attack }) => this.playerDamage(damage, target, attack),
      // The Bandosian and Armadylean Censers' attack (censers.js): a max hit, at 4 ticks' speed.
      // A void bomb's max hit by its style (bombs.js), else the Bandosian and Armadylean Censers' (censers.js).
      // Spend a matching censer even when the bomb already guarantees a max hit.
      consumePlayerGuaranteedMaxHit: (context) => this.censers.consumeMaxHit(context) || this.bombs.maxHitOn(context.player, context.world),
      modifyPlayerCombatParams: (params, context) => this.censers.attackSpeed(params, context),
    };
  }
  // The healing charges (healingChargeHeal): all of them spent as the player attacks.
  onPlayerAttackStarted(attack, context) {
    if (this.healingCharges === 0) return;
    const player = context.world.getPlayer();
    if (!player?.alive || attack.sourceId !== player.id) return;
    const [low, high] = healingChargeHeal;
    let heal = 0;
    for (; this.healingCharges > 0; this.healingCharges--) heal += low + Math.floor(this.chargeRandom() * (high - low + 1));
    heal = Math.min(heal, player.vitals.maxHp - player.vitals.hp);
    if (heal <= 0) return;
    player.vitals = { ...player.vitals, hp: player.vitals.hp + heal };
    context.tickEvents.emit({ type: "hitsplat_spawned", targetId: player.id, amount: heal, hitsplatType: "heal" });
  }
  // His death: OBS (REC, 6 of 6) 14872 and its spot animations a tick later; he stands 14 ticks more (deathTicks).
  onNpcDefeated(defeat, context, completionOwnership) {
    if (defeat.npcId === this.void.vine?.id) return this.void.releaseVine(context);
    if (isBombId(defeat.npcId)) return this.bombs.defeated(context, defeat.npcId);
    if (defeat.npcId !== bossActorId || this.dead) return;
    this.dead = true;
    this.void.releaseVine(context);
    this.curse.finish(context);
    this.bombs.clear(context);
    this.dropTasks();
    this.pending = [];
    this.later(1, (ctx) => {
      const boss = this.boss(ctx.world);
      if (!boss) return;
      this.visual(ctx, { animations: [[bossActorId, "death"]], graphics: curseSpots.death.map((id) => onActor(id, boss)) });
      ctx.tickEvents.emit({ type: "ocellus_death", tile: [boss.position[0] + 1, boss.position[1] + 1], tick: ctx.tick }); // its graphic's sounds (audio.js)
    });
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + deathTicks, primaryActorId: bossActorId, completionActorIds: [bossActorId] };
  }
  syncBossHp(hp, { world }) {
    this.syncShieldBar(this.boss(world));
  }
  enterBossHpPhase(hp, context) {
    // A practice jump supersedes the current gather or centre. Cancel the
    // old cracks, heals, slam and release, but keep independent censer effects.
    if (["gather", "charge", "centre"].includes(this.phase)) {
      this.dropTasks();
      this.cracks = [];
      this.setOff(context);
      this.boss(context.world).overheadPrayers = ["melee"];
    }
    this.chargedIn = null;
    this.centreUnblocked = 0;
    this.lastRelease = null;
    const skipped = thresholds.filter((fraction) => hp < Math.floor(shieldHitpoints * fraction)).length;
    this.thresholdsPassed = skipped;
    this.centresDone = skipped;
  }
  getOutcome() {
    return this.outcome;
  }
  // The replay's auto markers (client/replay/markers.js).
  getAutoMarkers() {
    if (this.phase === "centre") return [{ id: "centre", label: "centre" }];
    if (this.phase === "curses") return [{ id: "curses", label: "Ancient Curses" }];
    if (this.void.active) return [{ id: "void", label: "the void" }];
    if (this.blade.active) return [{ id: "blade", label: "the Blade" }];
    return this.shieldBroken ? [{ id: "shield-broken", label: "shield broken" }] : [];
  }
  // The corridor's vines as the fight has them now (ids.js, vineLocs), for the scene (presentation.js): none before
  // the fight starts (the map's, open) or once the arms fall (they go with the corridor's end).
  vines() {
    if (this.startedAt === null || this.void.split) return null;
    const { closing, closed } = vineLocs;
    const shut = this.now - this.startedAt >= closed.after;
    const { locId, seqId } = shut ? closed : closing;
    return { locId, seqId, startTick: shut ? this.startedAt + closed.after : this.startedAt };
  }
  // A script reads what is coming (tools/determinism/scenarios/ocellus.mjs); the tests read the rest.
  getSnapshot() {
    const voidState = this.void.snapshot();
    return {
      kind: this.kind,
      state: {
        phase: this.phase,
        vines: this.vines(),
        heading: this.heading,
        shield: this.shieldBroken ? 0 : (this.world?.getNpc(bossActorId)?.vitals.hp ?? shieldHitpoints),
        prayingMelee: this.prayingMelee,
        thresholdsPassed: this.thresholdsPassed,
        centresDone: this.centresDone,
        // Each crack shown and not struck: its tiles (far end first), the ticks to its strike, and whether his slam
        // comes with it.
        cracks: this.cracks.map(({ tiles, strikeAt, withSlam }) => ({ tiles: tiles.map((tile) => [...tile]), inTicks: strikeAt - this.now, withSlam })),
        blocked: this.blocked,
        unblocked: this.unblocked,
        meter: this.meter,
        healingCharges: this.healingCharges,
        release: this.lastRelease?.say ?? null,
        blade: this.blade.snapshot(),
        void: voidState,
        curse: this.curse.snapshot(),
        censers: this.censers.snapshot(this.now),
        bombs: this.bombs.snapshot(this.now),
        // The player's jump, for the scene (presentation.js) and its path follower (rendering.js: a forced move).
        playerAnimation: voidState.playerAnimation,
        forcedMoveCycles: voidState.forcedMoveCycles,
        forcedMoveSteps: playerJump.steps,
        // His stance and walk while he floats or holds (presentation.js): the name of his clip, or null.
        bossPose: this.void.pose(this.now) ?? this.curse.pose(this.now),
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel(npcId) {
    return npcId === bladeActorId ? "The Blade" : "Ocellus";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
}

// The floor of plane 1 as an arena: every tile that is not floor blocked.
function buildArena() {
  const size = 64;
  const flags = new Int32Array(size * size);
  const walkableTiles = new Set();
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (isFloor([x, y])) walkableTiles.add(x + "," + y);
      else flags[x + y * size] |= CollisionFlag.OBJECT;
    }
  }
  const getFlag = (x, y) => (x < 0 || x >= size || y < 0 || y >= size ? -1 : flags[x + y * size]);
  return {
    bounds: { ...floorBounds, width: floorBounds.maxX - floorBounds.minX + 1, height: floorBounds.maxY - floorBounds.minY + 1 },
    walkableTiles,
    collisionMap: {
      sizeX: size, sizeY: size, flags, getFlag,
      hasFlag: (x, y, mask) => { const flag = getFlag(x, y); return flag !== -1 && (flag & mask) !== 0; },
      flag(x, y, mask) { if (getFlag(x, y) !== -1) flags[x + y * size] |= mask; },
      unflag(x, y, mask) { if (getFlag(x, y) !== -1) flags[x + y * size] &= ~mask; },
    },
  };
}

// A practice choice: the fight from the start, or from his second or third phase (as if his shield had just broken
// in the centre, or the Blade had just gone).
export const startPhaseKey = "ocellusStartPhase";
const startPhases = [
  { value: "phase1", label: "Phase 1" },
  { value: "blade", label: "Phase 2" },
  { value: "void", label: "Phase 3" },
  { value: "curses", label: "Phase 4" },
];
const phasePresets = [
  { label: "Phase 1 (full)", hp: shieldHitpoints, hint: "His shield whole, before he sets off." },
  { label: "First centre (1,666)", hp: Math.floor(shieldHitpoints * thresholds[0]), hint: "A third of his shield gone: he teleports to the centre at his next turn." },
  { label: "Second centre (625)", hp: Math.floor(shieldHitpoints * thresholds[1]), hint: "Three quarters gone: the centre again." },
  { label: "Shield at 1", hp: 1, hint: "The next hit breaks it: he breaks in the centre, and 7 ticks later his second phase, the Blade, starts." },
];

export const ocellusDefinition = {
  kind: ocellusKind,
  factory: () => new OcellusEncounter(),
  descriptor: {
    kind: ocellusKind,
    displayName: "Ocellus",
    description: "The Fractured Archive's last boss: block his cracks and survive the centre's release to break his shield; strike the Blade through the portals' lanes; jump the rocks as he destroys the quadrants; then pray against his Void Blasts and take back your siphoned soul.",
    mapSquare: ocellusMapSquare,
    playerStart,
    loadsMapLocs: true,
    // OBS (REC): the room is on plane 1 (encounter.getArenaConfig).
    collision: { mode: "custom" },
    victory: { title: "OCELLUS DEFEATED", narrative: "THE FRACTURED ARCHIVE'S LAST GUARDIAN FALLS", accent: "gold" },
    isWorkInProgress: true,
    loadouts: ocellusLoadouts,
  },
  controls: {
    defaultMechanicsConfig: { [startPhaseKey]: "phase1" },
    mechanicsToggles: [{ key: startPhaseKey, label: "Start at", setup: true, choices: startPhases }],
    bossHpPresets: phasePresets, debugActions: [] },
};
export { ocellusDefinition as definition };
export const order = 87;
