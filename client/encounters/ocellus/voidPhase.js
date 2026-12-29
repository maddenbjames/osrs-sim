// Ocellus's third phase (encounter.js starts it with his third form, 116 ticks
// into the second). He wields the Blade. The arms between the quadrants fall
// away into the void, leaving four islands with three floating rocks ("Gap",
// Jump) across each arm; he appears in the player's quadrant and fights there:
// - Every 3 ticks a standard attack: his melee on a player beside him, or, if he
//   cannot reach him, a void shot (Protect from Magic stops it). After two, a
//   sweep: a band three tiles wide from his side or corner the way he faces, to
//   the edge of the quadrant. After two sweeps, a special.
// - At 75%, 50% and 25% of his hitpoints he charges ("Obliteration..."), and 11
//   ticks later destroys the quadrant: the player still on it dies. He appears in
//   the quadrant the player ran to, and the rocks to the old one fall. After the
//   third, "End..." (his fourth phase, cursePhase.js).
//
// - His specials: Void Spin (a spin, then one explosion more for each quadrant
//   destroyed: drop the overhead the tick before, Protect from Melee on it; rubble
//   on the player's tile), Untether (he floats out of melee's reach and throws
//   magic; the ground erupts off his footprint, then he slams it) and Insolence
//   (three bands at the player, leaving cracks).
//
// His void bombs are bombs.js's.
//
// Sources: OBS (REC): the six recordings of encounter.js (their phases 3: 405 to
// 645 ticks), read tick by tick for 4s6ZkB; WIKI (Ocellus infobox, phase 3;
// The Fractured Archive/Strategies, Ocellus: Phase 3). Numbers no source gives are
// marked inferred.
import { Prayer } from "../../engine/prayerTables.js";
import { setNpcDefenceDrain } from "../../engine/npcState.js";
import { setArenaConfig, getArenaDefaultWalkable } from "../../engine/arena.js";
import { computePlayerStepToTile } from "../../engine/playerMovement.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget } from "../shared/npcHelpers.js";
import { voidVine, voidSpots, voidLocs, spotAnims, quadrants, isFloor, bossSize, playerJump, sameTile, islandMarks } from "./ids.js";
import { islands, islandOf, counterClockwise, arms, landing, sweepTiles, sweepDirection, insolenceTiles, meleeReach, footprintIn, covers, orientation } from "./voidGeometry.js";

// OBS (REC, 6 of 6), ticks from his third form.
const script = { split: 1, armsSettle: 4, appear: 6, firstAttack: 10 };
const standardTicks = 3; // WIKI: attack speed 3; OBS (REC): the next 3 ticks after a standard attack
const afterSweepTicks = 4; // OBS (REC): 4 ticks after a sweep
// OBS (REC, every cycle of the six): two standard attacks, a sweep, two, a sweep, then a special.
const cycle = ["standard", "standard", "sweep", "standard", "standard", "sweep", "special"];
const meleeDamage = [0, 30]; // WIKI: max hit 30 (Melee); OBS (REC): 28 unprayed
const meleePrayer = { type: "reduce", value: 0.25 }; // OBS (REC, 80 hits through Protect from Melee): 0 to 7 (inferred: a quarter)
const voidShotDamage = [11, 29]; // WIKI: "20+ damage"; OBS (REC, 17 hits): 11 to 29, most from 14
const voidShotHitTicks = 2; // OBS (REC)
const voidShotFlight = { start: 45, end: 60, startHeight: 435, endHeight: 124, slope: 100 }; // OBS (REC), cycles
const sweepDamage = [22, 28]; // OBS (REC, 12 hits): 22 to 28, through Protect from Melee
const sweepHitTicks = 1; // OBS (REC): its graphics and its hit a tick after his swing
// OBS (REC, 6 raids: 18 Void Spins, 9 Untethers, 9 Insolences): each special's sequences, in ticks from its start, and
// the ticks to his next standard attack. The Spin's last swing comes later in each quadrant (OBS (REC): +5, +8, +11).
const specials = {
  spin: (quadrantsDone) => ({ seqs: [[0, "spin"], ...(quadrantsDone > 0 ? [[5, "spinPulse"]] : []), [5 + 3 * quadrantsDone, "spinEnd"]], next: 9 + 3 * quadrantsDone }),
  untether: () => ({ say: "Untether...", seqs: [[0, "untether"], [2, "untetherFloat"], [29, "untetherSlam"]], next: 37 }),
  insolence: () => ({ say: "Insolence...", seqs: [[2, "insolence"], [7, "insolence"], [12, "insolence"]], next: 20 }),
};
// Void Spin (OBS (REC: 18 spins in 6 raids); WIKI: Ocellus, phase 3): his spin hits a tick on; then one explosion a
// quadrant destroyed more, 5, 8 and 11 ticks in. The tick before each the player must have no overhead up (else he
// takes the prayer down and the explosion hits); on it, Protect from Melee. Rubble falls on the player's tile (3 ticks
// in, from his second quadrant 6) and lands 5 ticks later, leaving debris.
// OBS (REC): 16 of 16 binds three ticks after his line. WIKI: 50+ damage if unbroken.
// Inferred solo window and damage.
const vineHp = 44; // WIKI: Void Vine
const vineDelay = 3;
const vineDuration = 30;
const vineStartTicks = 1; // CACHE: 14888 lasts 30 cycles
const vineIdleCycles = 36; // CACHE: 14889
const cyclesPerTick = 30; // CACHE
const vineDamage = [50, 50];
const spinHitTicks = 1;
const spinExplosions = (quadrantsDone) => [5, 8, 11].slice(0, quadrantsDone + 1);
const spinDamage = [14, 27]; // WIKI: up to 30; OBS (REC, 14 hits on players without the prayer): 14 to 27
const rubbleTicks = (quadrantsDone) => (quadrantsDone === 0 ? 3 : 6);
const rubbleLandTicks = 5; // OBS (REC, 18 of 18)
const rubbleDamage = [14, 20]; // OBS (REC, 5 hits on a player on the tile as it landed)
const debrisTicks = 21; // OBS (REC: 21 ticks, some 51)
const groundDamage = [6, 7]; // WIKI: "up to 10" a tick; OBS (REC, 14 hits on players on debris or a crack): 6 to 7
// Untether (OBS (REC: 9 in 6 raids); WIKI): he floats out of melee's reach from 2 ticks in; four magic hits (Protect from
// Magic stops them), each shown on the player 4 ticks before; then the ground erupts under every player off his
// footprint (29 ticks in) and a tick later he slams his footprint, a player hit by both taking half the slam.
const untetherFloat = [2, 29];
// WIKI: "Ocellus has reduced ranged and magic defence during phase 3's Untether special and all of phase 4" (+100 in
// his fourth phase); inferred: the same +100 as he floats.
const untetheredDefence = 100;
const untetherPoseTicks = 30;
const untetherMagicHits = [10, 14, 18, 22];
const untetherMagicDamage = [12, 28]; // WIKI: max hit 36 (Magic); OBS (REC, 10 unprayed hits): 12 to 28
const untetherPoolTicks = [6, 10, 14, 18]; // OBS (REC): 12 to 14 purple pools each time
const untetherMarkTicks = 18;
const untetherGlowTicks = 25;
const eruptionTicks = 29;
const eruptionDamage = [34, 40]; // WIKI: "about 40"; OBS (REC, 6 hits): 36 to 40
const slamDamage = [35, 41]; // OBS (REC, 3 hits): 35 to 41; 19 after an eruption
// Insolence (OBS (REC: 40 swings); WIKI): three swings 5 ticks apart, each at the player as it starts; its band 3 ticks
// later, the hit on a player in it, and cracks along it for 16 ticks.
const insolenceSwings = [2, 7, 12];
const insolenceHitTicks = 3;
const insolenceDamage = [35, 45]; // WIKI: up to 45; OBS (REC, 7 hits): 35 to 43
const crackTicks = 16; // OBS (REC, 21 of 21)
// WIKI: at 75%, 50% and 25%; OBS (REC, 18 of 18): his bar at 74 to 76, 49 to 52, 25 to 26.
const thresholds = [0.75, 0.5, 0.25];
const obliterationLines = ["Obliteration...", "Run... It matters not..."]; // OBS (REC, 25 fights: 38 and 34)
const thirdLineOther = 10 / 11; // OBS (REC): see obliterationLine()
// The game's messages, in its red (mes_hl_red; inferred: the "#ff3045" the other fights' red messages use). OBS (REC:
// sendtherapy's raids of 2026-12-04, outside.wiki/sendtherapy/fight/-xkmXF03kQ9UM3KBAkYIuA and m9lNSrj2gfJYIzkFZsDwtQ):
// "Ocellus disrupts your concentration, severing your prayer!" on the tick a Void Spin takes the prayer down (3 of 3,
// the hit a tick on), all of it red; "Ocellus turns to <name>." 18 ticks after an Obliteration starts, as he moves on
// (5 of 5), the name alone red: the player's when it is them ("SendTherapy"), else "a player". inferred: "you" here, as
// the engine has no name for the player and he always turns to them.
const messageRed = "#ff3045";
const severMessage = "Ocellus disrupts your concentration, severing your prayer!";
const turnsToTicks = 18;
const destructionLines = ["You can't... escape... the end...", "This end... comes...", "Everything... ends..."]; // OBS (REC)
// OBS (REC, 16 of 18 in 6 raids, to the tick; never on a later Spin): as his first Void Spin with each count of
// quadrants destroyed ends (9, 12 or 15 ticks in), one of these (7, 5 and 4 times).
const spinLines = ["Await... the void...", "Your panic... is futile...", "The void... will take you..."];
// OBS (REC, 18 of 18), ticks from his charge: his second sequence, the quadrant destroyed with his line, the next
// one (he is there 6 ticks on), the rocks to the old one falling and gone, and his first attack there.
const obliteration = { second: 2, destroy: 11, objects: 13, appear: 17, rocksFall: 18, rocksGone: 20, nextAttack: 21, end: 18 };
// OBS (REC: 2 to 4 ticks after his last swing, or at his next slot): he charges once his hitpoints pass a threshold,
// 2 ticks or more after an attack.
const chargeAfterTicks = 2;
const voidHit = (player) => [player.vitals.hp, player.vitals.hp]; // WIKI: "instantly killed"


export class VoidPhase {
  constructor(encounter) {
    this.e = encounter;
    this.reset();
  }
  reset() {
    this.vine = null;
    this.started = null;
    this.split = false;
    this.splitAt = null;
    this.armsSettled = false;
    this.destroyedAt = {};
    this.quadrant = null; // his
    this.destroyed = [];
    this.fallingArms = []; // { arm, at }
    this.fallenArms = [];
    this.thresholdsPassed = 0;
    this.obliterationsSaid = [];
    this.obliterating = null; // { startedAt, quadrant }
    this.step = 0;
    this.nextAt = Infinity;
    this.lastActionAt = -Infinity;
    this.busyUntil = -Infinity;
    this.nextIsSpin = true;
    this.spokeOnSpin = -1; // the count of quadrants destroyed when he last said a Spin's line
    this.nextOther = "untether"; // OBS (REC, 6 of 6): his first quadrant's first other special Untether, every later one's Insolence
    this.special = null;
    this.sweep = null; // the sweep about to hit: { tiles, at }
    this.jump = null; // { tick }
    this.ground = []; // debris and cracks: { kind, locId, tile, rotation, from, until }
    this.rubble = []; // { tile, landsAt }
    this.floatUntil = -Infinity; // Untether: out of melee's reach until
    this.penalised = new Set(); // Void Spin: explosion ticks the player kept an overhead for
  }
  get active() {
    return this.started !== null;
  }
  // OBS (REC, 6 of 6): his third form, the arms fall a tick later, and he appears in the team's quadrant 6 ticks on.
  start(context) {
    const e = this.e;
    this.started = context.tick;
    const boss = e.boss(context.world);
    boss.lockedFacing = undefined;
    enterThirdForm(boss);
    e.later(script.split, (ctx) => this.splitArena(ctx));
    e.later(script.armsSettle, () => (this.armsSettled = true));
    e.later(script.appear, (ctx) => this.appear(ctx, this.islandForHim(ctx)));
    e.later(script.firstAttack, (ctx) => this.startCycle(ctx));
  }
  // OBS (REC): the arms' graphics run out from the middle, 15 cycles every 3 tiles.
  splitArena(context) {
    this.split = true;
    this.splitAt = context.tick;
    this.updateArena();
    const middle = [31, 41];
    const graphics = [this.e.onTile(voidSpots.splitMiddle, middle)];
    voidSpots.split.forEach((id, i) => {
      const r = 3 * (i + 1);
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const tile = [middle[0] + dx * r, middle[1] + dy * r];
        if (isFloor(tile)) graphics.push(this.e.onTile(id, tile, 15 * i));
      }
    });
    this.e.visual(context, { graphics });
    context.tickEvents.emit({ type: "ocellus_arena_split" });
    // inferred: a player on an arm as it falls is put on the nearest island (the recordings have none there).
    const player = context.world.getPlayer();
    if (player.alive && !this.standable(player.position)) context.teleportPlayer(this.nearestIslandTile(player.position));
  }
  islandForHim(context) {
    const own = islandOf(context.world.getPlayer().position);
    if (own && !this.destroyed.includes(own)) return own;
    const from = this.obliterating?.quadrant ?? "northEast";
    const i = counterClockwise.indexOf(from);
    return [1, 3, 2, 0].map((k) => counterClockwise[(i + k) % 4]).find((name) => !this.destroyed.includes(name));
  }
  appear(context, island) {
    const boss = this.e.boss(context.world);
    if (!boss?.alive) return;
    this.quadrant = island;
    boss.untargetable = false;
    const position = quadrants[island].position;
    context.world.occupancy?.step(boss, boss.position, position);
    boss.position = [...position];
    boss.previousPosition = [...position];
    // OBS (REC: 4s6ZkB): he first moves 2 ticks after he appears.
    this.busyUntil = context.tick + 1;
    // His void bombs' waves in this quadrant (bombs.js).
    this.e.bombs.quadrantStarted(context, island, this.destroyed.length);
    // Inferred: one Untether-sized burst on each Phase 3 arrival, never on the last island.
    if (this.destroyed.length < thresholds.length) {
      this.poolBurst(context, this.e.arrivalRandom, () => this.active && !this.obliterating && this.quadrant === island);
    }
  }
  // A practice start in his fourth phase: the arena as his third phase leaves it, three quadrants gone and every rock
  // fallen, he and the player on the last one (the south-east, as in 4 raids of 6).
  skipToLast(context) {
    const last = "southEast";
    // Practice skips start(), where his third form normally receives these stats.
    enterThirdForm(this.e.boss(context.world));
    this.started = context.tick;
    this.split = true;
    this.splitAt = context.tick;
    this.armsSettled = true;
    this.destroyed = counterClockwise.filter((name) => name !== last);
    for (const name of this.destroyed) this.destroyedAt[name] = context.tick;
    this.fallenArms = Object.keys(arms);
    this.thresholdsPassed = 3;
    this.updateArena();
    this.appear(context, last);
    context.teleportPlayer([33, 30]);
  }
  startCycle(context) {
    this.step = 0;
    this.nextAt = context.tick;
  }

  // --- the arena ---------------------------------------------------------------------
  intactRock(tile) {
    for (const [name, arm] of Object.entries(arms)) {
      if (this.fallenArms.includes(name)) continue;
      const index = arm.rocks.findIndex((rock) => rock[0] === tile[0] && rock[1] === tile[1]);
      if (index >= 0) return { name, arm, index };
    }
    return null;
  }
  standable(tile) {
    const island = islandOf(tile);
    return (island !== null && !this.destroyed.includes(island)) || this.intactRock(tile) !== null;
  }
  nearestIslandTile(tile) {
    let best = null;
    for (const name of Object.keys(islands)) {
      if (this.destroyed.includes(name)) continue;
      const r = islands[name];
      const near = [Math.max(r.minX, Math.min(r.maxX, tile[0])), Math.max(r.minY, Math.min(r.maxY, tile[1]))];
      if (!isFloor(near)) continue;
      const d = Math.max(Math.abs(near[0] - tile[0]), Math.abs(near[1] - tile[1]));
      if (!best || d < best.d) best = { tile: near, d };
    }
    return best?.tile ?? [...tile];
  }
  // The walkable tiles: the islands still standing, and the rocks still up (as Yama's stones: a click on one is kept,
  // and with the void round it, it is jumped to, never walked to).
  // (encounter.refineArenaConfig: the engine takes it again as a replay is rebuilt.)
  refine(base) {
    if (!this.split) return base;
    const walkableTiles = new Set([...base.walkableTiles].filter((key) => {
      const island = islandOf(key.split(",").map(Number));
      return island !== null && !this.destroyed.includes(island);
    }));
    for (const [name, arm] of Object.entries(arms)) if (!this.fallenArms.includes(name)) for (const rock of arm.rocks) walkableTiles.add(rock.join());
    return { ...base, walkableTiles };
  }
  updateArena() {
    setArenaConfig(this.e.refineArenaConfig(this.e.getArenaConfig()), getArenaDefaultWalkable());
  }

  // --- every tick --------------------------------------------------------------------
  tick(context) {
    const player = context.world.getPlayer();
    this.holdDefences(this.e.boss(context.world), context.tick);
    // The void takes a player standing where nothing is (a destroyed quadrant, a fallen rock).
    if (this.split && player.alive && !this.standable(player.position)) this.e.hurt("The void", voidHit(player));
    // Debris and cracks hurt a player standing on them, from the tick after they come.
    this.ground = this.ground.filter((piece) => context.tick < piece.until);
    const onGround = this.ground.find((piece) => piece.from < context.tick && sameTile(piece.tile, player.position));
    if (player.alive && onGround) this.e.hurt(onGround.kind === "crack" ? "Insolence's crack" : "Debris", groundDamage);
    const boss = this.e.boss(context.world);
    if (!boss?.alive || this.obliterating || this.thresholdsPassed >= thresholds.length) return;
    if (boss.vitals.hp > Math.floor(boss.vitals.maxHp * thresholds[this.thresholdsPassed])) return;
    if (context.tick < this.lastActionAt + chargeAfterTicks || context.tick <= this.busyUntil || this.quadrant === null) return;
    this.obliterate(context, boss);
  }

  // --- his turn -----------------------------------------------------------------------
  bossTurn(boss, context) {
    const none = { environmentalDamages: [] };
    if (this.quadrant === null || this.obliterating) return none;
    const player = context.world.getPlayer();
    if (context.tick < this.nextAt) {
      if (context.tick > this.busyUntil && player.alive) this.chase(boss, player, context);
      return none;
    }
    // The special is over when the normal rotation resumes.
    this.special = null;
    const action = cycle[this.step];
    this.step = (this.step + 1) % cycle.length;
    if (action === "special") return this.startSpecial(boss, context), none;
    this.lastActionAt = context.tick;
    if (action === "sweep") {
      this.nextAt = context.tick + afterSweepTicks;
      this.swing(boss, player, context);
      return none;
    }
    this.nextAt = context.tick + standardTicks;
    if (!player.alive) return none;
    if (meleeReach(boss.position, player.position)) return { environmentalDamages: [this.melee(boss, player, context)] };
    this.voidShot(boss, player, context);
    return none;
  }
  // He goes after the player, a tile a tick, on his island (OBS (REC): he follows the tank; inferred: straight, as
  // NPCs walk, and not over the player).
  chase(boss, player, context) {
    if (meleeReach(boss.position, player.position)) return;
    const [bx, by] = boss.position;
    const want = (p, b) => (p < b ? -1 : p > b + bossSize - 1 ? 1 : 0);
    const dx = want(player.position[0], bx);
    const dy = want(player.position[1], by);
    const tries = dx && dy ? [[dx, dy], [dx, 0], [0, dy]] : [[dx, dy]];
    for (const [sx, sy] of tries) {
      if (!sx && !sy) continue;
      const next = [bx + sx, by + sy];
      if (!footprintIn(next, this.quadrant) || covers(next, player.position)) continue;
      context.world.occupancy?.step(boss, boss.position, next);
      boss.previousPosition = [...boss.position];
      boss.position = next;
      return;
    }
  }
  // WIKI: his melee hits every player beside him; OBS (REC): on his swing's tick.
  melee(boss, player, context) {
    this.e.visual(context, { animations: [["ocellus", "voidMelee"]] });
    const roll = rollNpcAttack({
      attacker: boss, target: player,
      plan: { formulaStyle: "melee_slash", damageType: "melee", attackKind: "melee", maxHit: meleeDamage[1], impactDelayTicks: 0, sourceDeathPolicy: "persist" },
      random: this.e.random,
    });
    const damage = roll?.accuracySucceeded ? roll.rolledDamage : 0;
    return { source: "Ocellus", attackType: "melee", baseDamage: damage, prayerReduction: meleePrayer, playerPosition: [...player.position] };
  }
  // WIKI: out of his reach, a void shot at the whole team; OBS (REC): its hit 2 ticks on, none through Protect from Magic
  // (1 of 1).
  voidShot(boss, player, context) {
    const from = [boss.position[0] + 1.5, boss.position[1] + 1.5];
    this.e.visual(context, {
      animations: [["ocellus", "voidShot"]],
      graphics: [this.e.onActor(voidSpots.voidShotCast, boss, 30)],
      projectiles: [{ spotAnimId: voidSpots.voidShot, sourcePosition: from, target: buildActorVisualTarget(player), startDelayCycles: voidShotFlight.start, endDelayCycles: voidShotFlight.end, slope: voidShotFlight.slope, startOffset: 0, startHeight: voidShotFlight.startHeight, endHeight: voidShotFlight.endHeight }],
    });
    context.tickEvents.emit({ type: "ocellus_void_shot" });
    this.e.later(voidShotHitTicks, (ctx) => {
      if (!this.active || this.obliterating) return;
      const target = ctx.world.getPlayer();
      if (target.activePrayer === Prayer.ProtectMagic) this.e.hurt("Void shot", 0, { attackType: "magic" });
      else this.e.hurt("Void shot", voidShotDamage);
    });
  }
  // OBS (REC): his swing, and a tick later the band's graphics, ring by ring, and its hit on a player in it.
  swing(boss, player, context) {
    const direction = sweepDirection(boss.position, player.position);
    boss.facing = orientation(direction);
    const rings = sweepTiles(boss.position, direction, this.quadrant);
    this.sweep = { tiles: rings.flat(), at: context.tick + sweepHitTicks };
    this.e.visual(context, { animations: [["ocellus", "sweep"]] });
    this.e.later(sweepHitTicks, (ctx) => {
      const sweep = this.sweep;
      this.sweep = null;
      if (!sweep || this.obliterating) return;
      this.e.visual(ctx, { graphics: rings.flatMap((ring, s) => ring.map((tile) => this.e.onTile(voidSpots.sweep, tile, 2 * (s + 1)))) });
      ctx.tickEvents.emit({ type: "ocellus_sweep" });
      this.e.bombs.sweep(ctx, sweep.tiles);
      const target = ctx.world.getPlayer();
      if (target.alive && sweep.tiles.some((tile) => tile[0] === target.position[0] && tile[1] === target.position[1])) this.e.hurt("Sweep", sweepDamage);
    });
  }
  // OBS (REC, 6 of 6): Void Spin every other special; between, Untether and Insolence in turn.
  startSpecial(boss, context) {
    const name = this.nextIsSpin ? "spin" : this.nextOther;
    if (!this.nextIsSpin) this.nextOther = this.nextOther === "untether" ? "insolence" : "untether";
    this.nextIsSpin = !this.nextIsSpin;
    const special = specials[name](this.destroyed.length);
    this.special = { name, startedAt: context.tick };
    if (special.say) this.e.say(context, boss, special.say);
    const last = Math.max(...special.seqs.map(([at]) => at));
    for (const [at, clip] of special.seqs) {
      const play = (ctx) => {
        if (this.obliterating) return;
        this.e.visual(ctx, { animations: [["ocellus", clip]] });
        if (at === last) this.lastActionAt = ctx.tick;
      };
      if (at === 0) play(context);
      else this.e.later(at, play);
    }
    this.busyUntil = context.tick + last;
    this.nextAt = context.tick + special.next;
    if (name === "spin") this.voidSpin(boss, context);
    else if (name === "untether") this.untether(boss, context);
    else this.insolence(boss, context);
  }
  // A task of a special, dropped if he charges meanwhile.
  during(ticks, task) {
    const started = this.special;
    this.e.later(ticks, (ctx) => {
      if (this.obliterating || this.special !== started) return;
      task(ctx);
    });
  }
  onHisIsland(player) {
    return player.alive && islandOf(player.position) === this.quadrant;
  }
  bindVine(context, done) {
    const player = context.world.getPlayer();
    if (this.vine || !this.active || this.obliterating || done !== this.destroyed.length ||
        !this.e.boss(context.world)?.alive || !this.onHisIsland(player)) return;
    // Inferred solo placement: an adjacent target so even melee can break the bind.
    // The engine cannot attack an NPC sharing the player's tile.
    const [x, y] = player.position;
    const choices = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter((tile) =>
      islandOf(tile) === this.quadrant && isFloor(tile) && this.standable(tile) &&
      !this.e.bombs.bombs.some(({ id }) => sameTile(context.world.getNpc(id)?.position ?? [], tile)));
    const tile = choices.find((t) => !covers(this.e.boss(context.world).position, t)) ?? choices[0];
    if (!tile) return;
    const id = "ocellus-vine-" + context.tick;
    this.e.bombs.spawnTarget(context, id, tile, voidVine, vineHp);
    this.vine = { id, tile, expires: context.tick + vineDuration };
    this.e.visual(context, { graphics: [this.e.onTile(voidSpots.vineStart, tile)] });
    const idle = (ctx, delay = 0) => {
      if (this.vine?.id !== id || ctx.tick >= this.vine.expires) return;
      this.e.visual(ctx, { graphics: [this.e.onTile(voidSpots.vineIdle, tile, delay)] });
      const next = delay + vineIdleCycles;
      this.e.later(Math.floor(next / cyclesPerTick), (c) => idle(c, next % cyclesPerTick));
    };
    this.e.later(vineStartTicks, (ctx) => idle(ctx));
    this.e.later(vineDuration, (ctx) => {
      if (this.vine?.id !== id) return;
      const alive = ctx.world.getNpc(id)?.alive;
      this.releaseVine(ctx);
      if (alive && this.onHisIsland(ctx.world.getPlayer())) this.e.hurt("Void Vine", vineDamage);
    });
  }
  releaseVine(context) {
    if (!this.vine) return;
    const { id, tile } = this.vine;
    this.vine = null;
    this.e.visual(context, { graphics: [this.e.onTile(voidSpots.vineEnd, tile)] });
    if (context.world.getNpc(id)) context.despawnNpc(id);
  }
  voidSpin(boss, context) {
    const done = this.destroyed.length;
    if (this.spokeOnSpin !== done) {
      this.spokeOnSpin = done;
      this.e.later(specials.spin(done).next, (ctx) => {
        const ocellus = this.e.boss(ctx.world);
        if (!this.active || this.obliterating || !ocellus?.alive || done !== this.destroyed.length) return;
        this.e.say(ctx, ocellus, this.e.pick(spinLines));
        this.e.later(vineDelay, (c) => this.bindVine(c, done));
      });
    }
    this.e.visual(context, { graphics: [this.e.onActor(voidSpots.spin, boss)] });
    this.during(spinHitTicks, (ctx) => {
      if (this.onHisIsland(ctx.world.getPlayer())) this.e.hurt("Void Spin", spinDamage, { attackType: "melee" });
    });
    const explosions = spinExplosions(done);
    explosions.forEach((at, i) => {
      // OBS (REC): his spot animations between, the last before his last explosion.
      this.during(at - 2, (ctx) => this.e.visual(ctx, { graphics: [this.e.onActor(i === explosions.length - 1 ? voidSpots.spinBurst : voidSpots.spinCharge, this.e.boss(ctx.world))] }));
      this.during(at - 1, (ctx) => {
        // Inferred: the prayer check has the same reach as the explosion.
        const player = ctx.world.getPlayer();
        if (!this.onHisIsland(player) || !player.activePrayer) return;
        this.penalised.add(ctx.tick + 1);
        ctx.setProtectionPrayer?.(null); // WIKI: he disables the player's prayers
        ctx.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: severMessage, color: messageRed }] });
      });
      this.during(at, (ctx) => {
        const kept = this.penalised.delete(ctx.tick);
        if (!this.onHisIsland(ctx.world.getPlayer())) return;
        if (kept) this.e.hurt("Void Spin", spinDamage);
        else this.e.hurt("Void Spin", spinDamage, { attackType: "melee" });
      });
    });
    this.during(rubbleTicks(done), (ctx) => {
      const player = ctx.world.getPlayer();
      if (!this.onHisIsland(player)) return;
      const tile = [...player.position];
      const piece = { tile, landsAt: ctx.tick + rubbleLandTicks };
      this.rubble.push(piece);
      this.e.visual(ctx, { graphics: [this.e.onTile(voidSpots.rubble, tile)] });
      ctx.tickEvents.emit({ type: "ocellus_rubble", tile: [...tile], tick: ctx.tick }); // its sound (audio.js)
      this.e.later(rubbleLandTicks, (c) => {
        this.rubble = this.rubble.filter((r) => r !== piece);
        if (!this.active || this.destroyed.includes(islandOf(tile))) return;
        const target = c.world.getPlayer();
        if (target.alive && sameTile(target.position, tile)) this.e.hurt("Rubble", rubbleDamage);
        this.ground.push({ kind: "debris", locId: voidLocs.debris, tile, rotation: (tile[0] * 7 + tile[1] * 13) % 4, from: c.tick, until: c.tick + debrisTicks });
      });
    });
  }
  // OBS (REC): 12 to 14 pools during Untether. Inferred: cap placement attempts at 60.
  poolBurst(ctx, random, live) {
    const tiles = [];
    const r = islands[this.quadrant];
    const under = ctx.world.getPlayer();
    if (this.onHisIsland(under) && isFloor(under.position)) tiles.push([...under.position]);
    for (let i = 0; i < 60 && tiles.length < 12; i++) {
      const tile = [r.minX + Math.floor(random() * (r.maxX - r.minX + 1)), r.minY + Math.floor(random() * (r.maxY - r.minY + 1))];
      if (isFloor(tile) && !tiles.some((t) => sameTile(t, tile))) tiles.push(tile);
    }
    this.e.visual(ctx, { graphics: tiles.map((tile) => this.e.onTile(spotAnims.pool, tile)) });
    this.e.poolsCome(tiles, live);
  }
  untether(boss, context) {
    this.floatUntil = context.tick + untetherFloat[1];
    // OBS (REC, 100 bursts in 11 raids): one of the pools where each player stands (290 of the 408 players then).
    for (const at of untetherPoolTicks) {
      this.during(at, (ctx) => {
        const special = this.special;
        this.poolBurst(ctx, this.e.random, () => this.active && !this.obliterating && this.special === special);
        const player = ctx.world.getPlayer();
        if (player.alive) this.e.visual(ctx, { graphics: [this.e.onActor(voidSpots.untetherCast, player), this.e.onActor(voidSpots.untetherCastWith, player)] });
      });
    }
    for (const at of untetherMagicHits) this.during(at, () => this.e.hurt("Untether", untetherMagicDamage, { attackType: "magic" }));
    this.during(untetherMarkTicks, (ctx) => this.e.visual(ctx, { graphics: [this.e.onActor(voidSpots.untetherMark, this.e.boss(ctx.world))] }));
    this.during(untetherGlowTicks, (ctx) => {
      const ocellus = this.e.boss(ctx.world);
      this.e.visual(ctx, { graphics: [this.e.onTile(voidSpots.untetherGlow, [ocellus.position[0] + 1, ocellus.position[1] + 1])] });
    });
    let erupted = false;
    this.during(eruptionTicks, (ctx) => {
      const player = ctx.world.getPlayer();
      if (!this.onHisIsland(player) || covers(this.e.boss(ctx.world).position, player.position)) return;
      erupted = true;
      this.e.hurt("Void eruption", eruptionDamage);
    });
    this.during(eruptionTicks + 1, (ctx) => {
      const player = ctx.world.getPlayer();
      if (!player.alive || !covers(this.e.boss(ctx.world).position, player.position)) return;
      this.e.hurt("Untether", erupted ? slamDamage.map((d) => Math.floor(d / 2)) : slamDamage);
    });
  }
  insolence(boss, context) {
    for (const at of insolenceSwings) {
      this.during(at, (ctx) => {
        const ocellus = this.e.boss(ctx.world);
        const player = ctx.world.getPlayer();
        const rings = insolenceTiles(ocellus.position, player.position, this.quadrant);
        ocellus.facing = orientation([player.position[0] - ocellus.position[0] - 1, player.position[1] - ocellus.position[1] - 1]);
        this.e.later(insolenceHitTicks, (c) => {
          if (!this.active || this.obliterating) return; // dropped as he charges, as his other specials
          this.e.visual(c, { graphics: rings.flatMap((ring, r) => ring.map((tile) => this.e.onTile(voidSpots.insolence, tile, 2 * (r + 2)))) });
          const target = c.world.getPlayer();
          if (target.alive && rings.flat().some((tile) => sameTile(tile, target.position))) this.e.hurt("Insolence", insolenceDamage);
          rings.forEach((ring, r) => {
            for (const tile of ring) this.ground.push({ kind: "crack", locId: r === rings.length - 1 ? voidLocs.crackEnd : voidLocs.crack, tile, rotation: (tile[0] * 7 + tile[1] * 13) % 4, from: c.tick, until: c.tick + crackTicks });
          });
        });
      });
    }
  }
  // His ranged and magic defences: lower as he floats (untetheredDefence), his third form's otherwise.
  holdDefences(boss, tick) {
    if (!boss?.formulaStats) return;
    const { rangedLight, rangedStandard, rangedHeavy, magic } = voidStats().defensive;
    const d = untetheredDefence;
    const now = this.meleeImmune(tick) ? { rangedLight: d, rangedStandard: d, rangedHeavy: d, magic: d } : { rangedLight, rangedStandard, rangedHeavy, magic };
    boss.formulaStats.defensive = { ...boss.formulaStats.defensive, ...now };
  }
  // WIKI: as he floats (Untether) melee does not reach him.
  meleeImmune(tick) {
    return this.active && tick < this.floatUntil && tick >= this.floatUntil - untetherFloat[1] + untetherFloat[0];
  }

  // OBS (REC, 23 fights with all three charges): one of his two lines, and one line all three times in 1 (outside.wiki/
  // sendtherapy/fight/-xkmXF03kQ9UM3KBAkYIuA), where chance would have it in 6: when the first two were one, the third
  // the other in 10 of 11. inferred: drawn as often.
  obliterationLine() {
    const said = this.obliterationsSaid;
    const other = said.length === 2 && said[0] === said[1] && this.e.random() < thirdLineOther;
    const line = other ? obliterationLines.find((each) => each !== said[0]) : this.e.pick(obliterationLines);
    said.push(line);
    return line;
  }

  // --- a quadrant destroyed ----------------------------------------------------------------
  obliterate(context, boss) {
    const e = this.e;
    this.releaseVine(context);
    this.thresholdsPassed++;
    const quadrant = this.quadrant;
    this.obliterating = { startedAt: context.tick, quadrant };
    this.special = null;
    this.sweep = null;
    this.nextAt = Infinity;
    e.say(context, boss, this.obliterationLine());
    e.visual(context, { animations: [["ocellus", "obliterate"]], graphics: [e.onActor(voidSpots.charge, boss)] });
    e.later(obliteration.second, (ctx) => e.visual(ctx, { animations: [["ocellus", "obliterateHold"]], graphics: [e.onActor(voidSpots.chargeHold, e.boss(ctx.world))] }));
    e.later(obliteration.destroy, (ctx) => {
      const ocellus = e.boss(ctx.world);
      e.say(ctx, ocellus, e.pick(destructionLines));
      e.visual(ctx, { animations: [["ocellus", "destroy"]], graphics: voidSpots.destroy.map((id) => e.onActor(id, ocellus)) });
      // tick() applies the void hit once the floor is gone.
      this.destroyed.push(quadrant);
      this.ground = this.ground.filter((piece) => islandOf(piece.tile) !== quadrant);
      // OBS (REC, 12 quadrants in 2 raids): no hit on him in the 6 ticks from here until he is on the next.
      ocellus.untargetable = true;
      e.bombs.islandGone(ctx, quadrant);
      this.destroyedAt[quadrant] = ctx.tick + obliteration.objects - obliteration.destroy;
      this.updateArena();
      ctx.tickEvents.emit({ type: "ocellus_quadrant_destroyed", quadrant });
    });
    if (this.thresholdsPassed === thresholds.length) {
      e.later(obliteration.appear, (ctx) => this.appear(ctx, this.islandForHim(ctx)));
      e.later(obliteration.end, (ctx) => {
        this.obliterating = null;
        e.endPhaseThree(ctx);
      });
      this.collapseBridges(quadrant);
      return;
    }
    e.later(obliteration.appear, (ctx) => {
      this.appear(ctx, this.islandForHim(ctx));
      this.obliterating = null;
      this.lastActionAt = ctx.tick;
      this.nextOther = "insolence";
    });
    e.later(turnsToTicks, (ctx) => {
      if (this.thresholdsPassed >= thresholds.length || !this.e.boss(ctx.world)?.alive) return; // the last: he ends the phase instead
      ctx.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: "Ocellus turns to " }, { text: "you", color: messageRed }, { text: "." }] });
    });
    this.collapseBridges(quadrant);
    e.later(obliteration.nextAttack, (ctx) => this.startCycle(ctx));
  }
  // The last crossing follows the same fall timing as the earlier ones (inferred).
  collapseBridges(quadrant) {
    const e = this.e;
    e.later(obliteration.rocksFall, () => {
      for (const [name, arm] of Object.entries(arms)) if ((arm.inner === quadrant || arm.outer === quadrant) && !this.fallenArms.includes(name)) this.fallingArms.push({ name, at: this.e.now });
    });
    e.later(obliteration.rocksGone, (ctx) => {
      for (const { name } of this.fallingArms) this.fallenArms.push(name);
      this.fallingArms = [];
      this.updateArena();
      // Once curses start, tick() no longer checks for a player left on a fallen rock.
      const player = ctx.world.getPlayer();
      if (e.curse.active && player.alive && !this.standable(player.position)) e.hurt("The void", voidHit(player));
    });
  }

  // --- his hitpoints --------------------------------------------------------------------------
  // WIKI: from each threshold until he is in the next quadrant, the damage on him is halved. He does not die in this
  // phase (inferred: the last quarter is his fourth phase's).
  playerDamage(damage, target) {
    if (this.quadrant === null) return 0;
    const hp = target.vitals.hp;
    const next = thresholds[this.thresholdsPassed];
    const halved = this.obliterating || (next !== undefined && hp <= Math.floor(target.vitals.maxHp * next));
    let dealt = halved ? Math.floor(damage / 2) : damage;
    if (dealt >= hp) {
      target.vitals = { ...target.vitals, hp: dealt + 1 };
    }
    return dealt;
  }

  // --- the player's feet: from rock to rock --------------------------------------------------------
  // WIKI: "jumping the rocks"; OBS (REC, 6 crossings in 2 raids; the rocks are "Gap", their one action "Jump"): one rock
  // a click, a tick a jump (12196). From an island, only its end of an arm: the player goes to the tile 2 off that rock
  // (its landing), and jumps on the tick he gets there, as the game's actions on an object do (OBS (REC): from 28,36,
  // 27,44 and, running, 23,37, the landings 29,37, 27,43 and 21,39 a tick's steps off). On a rock, only the rock beside it along the arm; on the arm's last rock, a click on the island beyond
  // jumps off onto its landing. Any other click on a rock, or from a rock, does nothing.
  moveDisplacedPlayer(player, targetTile, place, playerStep) {
    if (!this.split || !targetTile || player.attackTarget) return undefined;
    // Gap clicks can replace the engine's locked step or leap directly.
    if (this.vine) return this.hold(player);
    const here = player.position;
    const clicked = this.intactRock(targetTile);
    // A falling rock no longer offers Jump. Keep its occupant able to jump off.
    if (clicked && this.fallingArms.some(({ name }) => name === clicked.name)) return this.hold(player);
    const onRock = this.intactRock(here);
    if (onRock) {
      const { arm, index } = onRock;
      let to = null;
      if (clicked?.name === onRock.name && Math.abs(clicked.index - index) === 1) to = arm.rocks[clicked.index];
      else if (!clicked && index === 0 && islandOf(targetTile) === arm.inner) to = landing(arm.rocks[0], arm.inner);
      else if (!clicked && index === arm.rocks.length - 1 && islandOf(targetTile) === arm.outer) to = landing(arm.rocks[index], arm.outer);
      if (!to || !this.standable(to)) return this.hold(player);
      return this.leap(player, to, place);
    }
    if (!clicked) return undefined;
    if (this.e.curse.active) return this.hold(player); // finish a crossing, never start one back
    const island = islandOf(here);
    const { arm, index } = clicked;
    const end = arm.inner === island ? 0 : arm.outer === island ? arm.rocks.length - 1 : null;
    if (end === null || index !== end) return this.hold(player);
    const from = landing(arm.rocks[end], island);
    const run = (player.ctrlClickOverride ? !player.isRunEnabled : player.isRunEnabled) && player.runEnergy.energy > 0;
    // OBS (REC, 80 of 80 jumps onto a rock): the jump is drawn from the landing, wherever the player was a tick before
    // (one or two steps off): he walks there and jumps from it in one tick.
    if (Math.max(Math.abs(from[0] - here[0]), Math.abs(from[1] - here[1])) <= (run ? 2 : 1)) {
      player.position = [...from];
      return this.leap(player, arm.rocks[end], place);
    }
    // On toward the landing (the engine takes the step: playerStep is its own).
    if (playerStep) Object.assign(playerStep, computePlayerStepToTile(here, from, run));
    return undefined;
  }
  leap(player, to, place) {
    const [dx, dy] = [to[0] - player.position[0], to[1] - player.position[1]];
    place([...to], orientation([dx, dy]));
    this.jump = { tick: this.e.now };
    return true;
  }
  hold(player) {
    player.previousPosition = [...player.position];
    player.movementPath = [];
    player.isMoving = false;
    player.isRunning = false;
    return false;
  }

  // OBS (REC, 2 raids): his stance and walk ("moves") 14858 from Untether's cast until the tick after his slam (30
  // ticks), and 14860 from "Obliteration..." until the quadrant goes (11).
  pose(now) {
    if (this.obliterating && now < this.obliterating.startedAt + obliteration.destroy) return "obliterateHold";
    if (this.special?.name === "untether" && now - this.special.startedAt < untetherPoseTicks) return "untetherFloat";
    return null;
  }
  // The island's pair of marks now (ids.js, islandMarks): which island, which of the three (appearing, standing,
  // flashing), and the tick its animation started; null when there are none.
  marks(now) {
    const { afterSplit, afterRuin } = islandMarks;
    if (this.obliterating) return now === this.obliterating.startedAt ? { island: this.obliterating.quadrant, stage: "flash", startTick: now } : null;
    if (this.quadrant === null || this.thresholdsPassed >= thresholds.length || this.splitAt === null) return null;
    const last = this.destroyed[this.destroyed.length - 1];
    const from = last === undefined ? this.splitAt + afterSplit : this.destroyedAt[last] + afterRuin;
    if (now < from) return null;
    return now === from ? { island: this.quadrant, stage: "appear", startTick: from } : { island: this.quadrant, stage: "stand", startTick: from + 1 };
  }
  snapshot() {
    const now = this.e.now;
    const jumping = this.jump?.tick === now;
    return {
      active: this.active,
      ...(this.vine ? { vine: { ...this.vine, tile: [...this.vine.tile] } } : {}),
      split: this.split,
      armsSettled: this.armsSettled,
      quadrant: this.quadrant,
      splitAt: this.splitAt,
      destroyed: [...this.destroyed],
      ruins: this.destroyed.filter((name) => now >= this.destroyedAt[name]), // drawn 2 ticks after (OBS (REC))
      marks: this.marks(now),
      destroyedAt: { ...this.destroyedAt },
      rocks: Object.entries(arms).flatMap(([name, arm]) => (this.fallenArms.includes(name) ? [] : arm.rocks.map((tile, i) => ({ tile: [...tile], arm: name, index: i, locId: arm.locIds[i], fallingAt: this.fallingArms.find((f) => f.name === name)?.at ?? null })))),
      // For a script: the next action and when, the sweep about to hit, his charge.
      next: this.obliterating || this.e.phase === "curses" ? null : { action: cycle[this.step], inTicks: this.nextAt - now },
      sweep: this.sweep ? { tiles: this.sweep.tiles.map((tile) => [...tile]), inTicks: this.sweep.at - now } : null,
      obliterating: this.obliterating ? { quadrant: this.obliterating.quadrant, destroyInTicks: this.obliterating.startedAt + obliteration.destroy - now } : null,
      special: this.special?.name ?? null,
      specialTick: this.special ? now - this.special.startedAt : null, // ticks into it
      now,
      ground: this.ground.map(({ kind, locId, tile, rotation, from, until }) => ({ kind, locId, tile: [...tile], rotation, from, until })),
      rubble: this.rubble.map(({ tile, landsAt }) => ({ tile: [...tile], inTicks: landsAt - now })),
      floating: this.meleeImmune(now),
      thresholdsPassed: this.thresholdsPassed,
      // The last jump stays (as Yama's does), for a frame drawn a tick late: the scene plays it once (presentation.js).
      playerAnimation: this.jump ? { seqId: playerJump.seqId, tick: this.jump.tick } : null,
      forcedMoveCycles: jumping ? playerJump.cycles : null,
    };
  }
}

// WIKI (Ocellus infobox, phase 3).
function voidStats() {
  return {
    burnImmunity: null,
    freezeResistance: 0,
    poisonResistance: 100,
    attributes: ["demon"],
    demonbaneVulnerability: 0.8, // WIKI: 20% demonbane resistance (encounter.js)
    levels: { attack: 325, strength: 250, defence: 250, ranged: 300, magic: 300 },
    offensive: { atk: 150, ranged: 0, magic: 350, str: 10, rangedStr: 0, magicStr: 10 },
    defensive: { stab: 150, slash: 100, crush: 30, rangedLight: 250, rangedStandard: 250, rangedHeavy: 250, magic: 200 },
  };
}
// WIKI: a fresh Defence pool for phase three, shared across its quadrants.
function enterThirdForm(boss) {
  boss.formulaStats = voidStats();
  boss.defenceDrainFloor = 150; // WIKI: 60% of 250
  setNpcDefenceDrain(boss, 0);
}
