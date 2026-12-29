// The Mad Angel (https://oldschool.runescape.wiki/w/Mad_Angel), the
// post-quest golem in the nave of Ardeaglais, on Wyrmscraig.
//
// She wakes as the fight starts and walks after the player. Her standard
// attack is melee, every 6 ticks, up to 31; Protect from Melee leaves up to 5
// of it. After three standard attacks she does a special: each round of the
// three in an order of its own, never one twice in a row:
// - blast: a ball of light thrown to a tile; standing on the tile bounces it
//   back to her, three times; one that lands explodes over the whole nave.
//   Her standard attacks go on meanwhile.
// - sweep: she draws her sword to a side and cleaves, four times (six
//   enraged), the side the player is on and the side she drew from.
// - smite: lightning, once (three strikes enraged), for Protect from Magic.
// At 350 hitpoints she enrages ("...!") at her next turn, a ball in flight or
// not: her specials come quicker, and from then on one after another, a fresh
// round of the three first.
//
// Her mechanics are whole: a cleave dodged to her side earns the player's
// next attack a sure hit of at least half his maximum, a perfect prayer
// against her smite a maximum hit.
//
// Sources: WIKI Mad Angel and Mad Angel/Strategies; TABLE her stats
// (client/data/monsters.js, 16305); CACHE her ids (ids.js); OBS one kill
// recorded with the Encounter Recorder (2026-11-26, 248 ticks), which gives
// the ticks; OBS 19 kills: one player's (sburb's) 20 Outside recordings of
// 2026-11-28 (format 6, revision 243: 19 kills and a fight cut short), read
// tick by tick: 176 swings, 28 sweeps (131 cleaves), 29 blasts (78 throws, 69
// bounces, 6 explosions), 29 smites (43 strikes), 19 enrages, their ticks read
// as the one kill's are. Numbers no source gives are marked inferred.
import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget } from "../shared/npcHelpers.js";
import { getNpcPursuitMoves, isArenaFootprintWalkable } from "../shared/npcMovement.js";
import { emitInfernoNpcAttack, emitInfernoVisual } from "../inferno/events.js";
import { npcTypeIds, formIds, seqIds, spotAnims, soundIds, mapSquare, bossSize, bossStart, playerStart } from "./ids.js";
import { madAngelLoadouts } from "./loadouts.js";
import { madAngelCombatAchievements } from "./combatAchievements.js";
import { madAngelKindOf, readMadAngelTakeover } from "./takeover.js";

export const madAngelKind = "mad_angel";
export const madAngelMapSquare = mapSquare;
export const bossActorId = "mad-angel";

const wakeTick = 1; // inferred: she wakes on the fight's first tick (OBS: the wake 2 ticks into the recording, which began before it)
const awakeAfterTicks = 3; // OBS: 16307 on the wake's tick, 16305 three ticks later; inferred: untouchable till then
const firstAttackAfterTicks = 4; // OBS: the wake t2, her first swing t6
const attackSpeed = 6; // TABLE, WIKI, OBS: swings 6 ticks apart
const standardsBetweenSpecials = 3; // WIKI, OBS: three standard attacks after a special, then the next
// OBS 19 kills: each round has all three, in an order of its own (14 of the 15 runs of three within a phase; the one
// kill had blast, sweep, smite twice), and none comes twice in a row (67 of 67, the enrage's fresh round included). One
// enraged run broke the rounds (sweep, smite, sweep): not modelled.
const specials = ["blast", "sweep", "smite"];
// The setup menu's switches, one a special, all on: one switched off is skipped and the next one on comes instead; with
// none on she only swings, enraged too. For practising one special at a time.
const specialKeys = { blast: "madAngelBlast", sweep: "madAngelSweep", smite: "madAngelSmite" };
const defaultMechanics = Object.fromEntries(Object.values(specialKeys).map((key) => [key, true]));
const specialToggles = [
  { key: specialKeys.blast, label: "Blast", info: "The ball of light: stand on its tile to bounce it back to her." },
  { key: specialKeys.sweep, label: "Sweep", info: "Her sword's cleaves: step to the side opposite the sword, or behind her." },
  { key: specialKeys.smite, label: "Smite", info: "Her lightning: Protect from Magic on the tick it strikes." },
].map((toggle) => ({ ...toggle, section: "Specials", setup: true }));
const meleeMaxHit = 31; // WIKI: "will reduce the max hit of its standard attacks from 31 to 5"
// WIKI; OBS: prayed hits of 0 to 5. OBS 19 kills: 5 about as often as 1 to 4. The engine rounds a share to hundredths:
// 5/31 is 0.16, which leaves at most 4; 0.19 leaves 0 to 5 about evenly.
const meleePrayedShare = 0.19;
const meleeImpactTicks = 2; // OBS: each hitsplat 2 ticks after her swing
// WIKI: "Upon reaching 350 Hitpoints (~45%)". OBS 19 kills: at a turn, a swing of a blast standing in for it while
// a ball flew (2 of 19); the blast goes on.
const enrageHitpoints = 350;
const enrageToSpecialTicks = 4; // OBS: "...!" t144, her first enraged special t148
const deathTicks = 8; // OBS 19 kills: her remains (16308) 8 ticks after the killing hit (18 of 18)

// The specials' timing (OBS), in ticks from the special's start.
const blast = {
  releaseTicks: 1, // OBS: the ball leaves the tick after her throw (the animation t24, the projectile t25)
  flightTicks: 5, // OBS: it lands 150 cycles after it leaves
  flightTicksEnraged: 4, // OBS: 120 cycles
  throws: 3, // WIKI, OBS: bounced back three times
  rethrowTicks: 1, // OBS: thrown again, as a projectile alone, the tick after it lands (landed t30, thrown t31, landed t36)
  flight: { startHeight: 220, endHeight: 30, slope: 40 }, // OBS: the projectile's heights and slope
  back: { cycles: 30, startHeight: 30, endHeight: 220, slope: 17 }, // OBS: back to her in 30 cycles
  reach: 2, // OBS: every throw within 2 tiles of the player; WIKI: since 19 August 2026 it can be his own tile
  bounceDamage: [18, 22], // WIKI; OBS 19, 20, 18
  bounceHitTicks: 2, // OBS: her hitsplat 2 ticks after the ball comes back (t30 -> t32, t36 -> t38, t42 -> t44)
  explosionDamage: [27, 33], // WIKI "30+"; OBS 33, 32 unprotected; OBS 19 kills: 27 to 33 (7 of 7)
  explosionPrayedShare: 0.5, // WIKI: "can be reduced by ~50% with Protect from Magic"
};
const sweep = {
  cleaves: 4, // WIKI, OBS
  cleavesEnraged: 6, // WIKI, OBS
  everyTicks: 6, // OBS: t66 drawn, cleaves t72, t78, t84, t90
  everyTicksEnraged: 4, // OBS: t160 drawn, cleaves t164 to t184
  // OBS 19 kills (131 cleaves, graphic 2184 on each tile swept): a cleave sweeps the half of the nave in front of her
  // and on her sword's side, cut along a diagonal through her middle tile, her own tiles too; of the diagonal itself,
  // the half counter-clockwise of her middle (RSPSApp/tsps's sweepTiles). 126 of the 131 fit it tile for tile (the
  // margin of the one kill, 0 or 1 on the diagonal, none), with her facing as below.
  // OBS 19 kills: between cleaves the sword stays or crosses to her other side about evenly, wherever the player is
  // (with him on her other side, 51 stayed and 44 crossed).
  acrossChance: 0.5,
  damage: [22, 28], // inferred: OBS 11 to 14 through Protect from Melee, which WIKI halves it
  prayedShare: 0.5, // WIKI: "Protect from Melee will reduce the damage from being caught in this attack by ~50%"
  // WIKI: "If an attack is successfully dodged to the side (not behind it), the player's next attack will be 100%
  // accurate and have its minimum hit raised to 50% of their maximum hit." inferred: rounded down.
  dodgedMinimumShare: 0.5,
};
// The four ways she faces, and her left of each (as she faces south, her left is east).
const directions = { N: [0, 1], E: [1, 0], S: [0, -1], W: [-1, 0] };
const leftOf = ([fx, fy]) => [-fy, fx];
// The engine's angle of each (computeFacingFromDelta, client/engine/SimulationEngine.js). OBS: through a sweep she
// holds one of these, turning only right after a cleave (t72 south, t73 north, held till the cleave at t78).
const facingAngles = { S: 0, W: 512, N: 1024, E: 1536 };
const smite = {
  // OBS: the strike, its sounds (12070, 12071) and its hitsplat, 6 ticks after her smite (t114 -> t120); enraged 6, 10
  // and 12 (t190 -> t196, t200, t202). WIKI: the tick to pray on is "4 ticks after ... the blue crackling first becomes
  // visible" (OBS: its sounds from t+1, t+2) and, enraged, "4 ticks after the first, ... 2 ticks after the second".
  strikeTicks: 6,
  strikesEnraged: [6, 10, 12],
  impactLeadTicks: 1, // OBS: the impact graphic on the player the tick before each strike (t119, t195, t199, t201)
  damage: [28, 32], // inferred: OBS 29 to 32 unprayed; WIKI her max hit 32
  // WIKI: "Simply having the prayer overhead will reduce the damage by ~75%". OBS 19 kills: on since the tick before
  // the strike, 7 or 8 (9 of 9: a quarter); on longer, 14 to 16 (3 of 3: a half); switched on on the strike's tick,
  // nothing (22 of 22).
  prayedShare: 0.25,
  prayedEarlyShare: 0.5,
};
// Her next turn, from the tick a special ends: the tick after its last cleave or its last strike.
// OBS: the last cleave t90 -> t96, the smite's hit t120 -> t126; inferred the blast (t158 -> t160, t223 -> t226).
const nextTurnAfterSpecialTicks = { blast: 3, sweep: attackSpeed - 1, smite: attackSpeed - 1 };

const bossDefinition = defineNpc({
  id: "mad-angel",
  // OBS: she walks after the player, but stands while she sweeps and smites.
  move: ({ actor, context, config }) => (config.standsStill() ? [] : getNpcPursuitMoves(actor, context)),
  tick: ({ actor, context, config }) => config.bossTurn(actor, context),
});

// Her geometry, from her south-west tile (`at`): the way from her middle to a tile, by the larger axis, level east or
// west (OBS 19 kills, the fit at sweep.acrossChance); a tile to her left or right as she faces, not in front of her and
// not behind her; the half of the nave a cleave sweeps, in front of her and on her sword's side, her middle tile and
// the counter-clockwise half of the diagonal through it included (sweep.acrossChance's comment); a tile under her.
const quadrantFrom = (at, [x, y]) => {
  const [cx, cy] = centreOf(at);
  const [u, v] = [x - cx, y - cy];
  if (Math.abs(u) >= Math.abs(v)) return u >= 0 ? "E" : "W";
  return v >= 0 ? "N" : "S";
};
const isBesideOf = (at, [x, y], facing) => {
  const [cx, cy] = centreOf(at);
  const [u, v] = [x - cx, y - cy];
  const [fx, fy] = directions[facing];
  const [lx, ly] = leftOf(directions[facing]);
  return Math.abs(u * lx + v * ly) > Math.abs(u * fx + v * fy);
};
const sweptFrom = (at, facing, side) => {
  const front = directions[facing];
  const left = leftOf(front);
  const toSide = side === "left" ? left : [-left[0], -left[1]];
  const [sx, sy] = [front[0] + toSide[0], front[1] + toSide[1]];
  const [cx, cy] = centreOf(at);
  return ([x, y]) => {
    const along = (x - cx) * sx + (y - cy) * sy;
    const counterClockwise = sx * (y - cy) - sy * (x - cx);
    return along > 0 || (along === 0 && (counterClockwise > 0 || (x === cx && y === cy)));
  };
};
const isUnderOf = (at, [x, y]) => x >= at[0] && x < at[0] + bossSize && y >= at[1] && y < at[1] + bossSize;

const onTile = (spotAnimId, position, delayCycles = 0, height = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height, delayCycles, onGround: true });
const onActor = (spotAnimId, actor, delayCycles = 0, height = 0) => ({ spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles });
const centreOf = (position) => [position[0] + (bossSize >> 1), position[1] + (bossSize >> 1)];

// A run that takes over a recorded fight (takeover.js, restore): the ball in flight it draws again on its first tick.
// Kept beside the encounter, not on it: a run not taken over has none.
const restoredVisualOf = new WeakMap();

class MadAngelEncounter {
  kind = madAngelKind;
  constructor(takeover = null) {
    // The recorded moment the run takes over (takeover.js), from its options: fixed for the run, not state.
    if (takeover) Object.defineProperty(this, "takeover", { value: takeover });
    this.definitions = new NpcDefinitionRegistry([bossDefinition].map((definition) => definition.register(this)));
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = createSeededRandom(this.seed);
    this.outcome = { phase: "active" };
    this.startRun();
    if (this.takeover) this.restore(this.takeover);
  }
  startRun() {
    this.now = 0;
    this.tasks = [];
    this.postTasks = [];
    this.pending = [];
    this.arenaTiles = null;
    this.phase = "waking"; // "waking" | "fighting" | "dead"
    this.nextAt = wakeTick + firstAttackAfterTicks;
    this.standards = 0; // standard attacks since the last special ended
    this.round = []; // the specials left of the round, in its order
    this.lastSpecial = null;
    this.special = null; // { name, startedAt, endsAt, ... }
    this.magicPrayedLastTick = false; // Protect from Magic on at the end of the last tick
    this.magicPrayedTwoTicksAgo = false; // and at the end of the one before
    this.startPosition = null; // the player's tile as this tick began, before his move
    this.maxHitEarned = false; // a perfect prayer against a smite: the player's next attack is a maximum hit
    this.sideDodged = false; // a cleave dodged to her side: the player's next attack is sure, and at least half his maximum
    this.enraged = false;
    this.enrageAnnounced = false;
    restoredVisualOf.delete(this);
    this.drawRound();
  }
  // The fight as a recording had it at the tick the run takes over (takeover.js says what each field is). Every run
  // start begins there again.
  restore(takeover) {
    if (!takeover.begun) return;
    Object.assign(this, {
      phase: takeover.phase, restoredWakeAt: takeover.wakeAt, restoredAwakeAt: takeover.awakeAt, nextAt: takeover.nextAt, standards: takeover.standards, lastSpecial: takeover.lastSpecial,
      enraged: takeover.enraged, magicPrayedLastTick: takeover.magicPrayedLastTick, magicPrayedTwoTicksAgo: takeover.magicPrayedTwoTicksAgo,
      maxHitEarned: takeover.maxHitEarned, sideDodged: takeover.sideDodged,
    });
    // The specials left of her round, in an order of the simulator's: the game's is not shown till she uses them.
    const left = [...takeover.round];
    for (let i = left.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [left[i], left[j]] = [left[j], left[i]];
    }
    this.round = left;
    this.drawRound();
    const special = takeover.special;
    if (!special) return;
    if (special.name === "sweep") {
      this.special = { name: "sweep", startedAt: special.startedAt, endsAt: special.endsAt, side: special.side, facing: special.facing, cleaves: special.cleaves, swept: [] };
      for (let n = special.done + 1; n <= special.cleaves; n++) this.laterAfterMove(special.startedAt + n * special.every, (ctx) => this.cleave(ctx, n));
    } else if (special.name === "smite") {
      this.special = { name: "smite", startedAt: special.startedAt, endsAt: special.endsAt, strikes: [...special.strikes] };
      for (const at of special.strikes) if (at > 0) this.scheduleStrike(at, at - smite.impactLeadTicks > 0);
    } else {
      const ball = special.ball && { tile: [...special.ball.tile], landsAt: special.ball.landsAt };
      this.special = { name: "blast", startedAt: special.startedAt, endsAt: special.endsAt ?? Infinity, flight: special.flight, throwsLeft: special.throwsLeft, ball };
      if (ball) {
        this.laterAfterMove(ball.landsAt, (ctx) => this.landBall(ctx));
        restoredVisualOf.set(this, { ball });
      } else if (this.special.endsAt === Infinity) this.later(blast.rethrowTicks, (ctx) => this.releaseBall(ctx)); // not seen: thrown again
    }
  }
  // A run that takes over draws again, on its first tick, the ball in flight: from her to its tile, landing as it was to.
  drawRestored(context) {
    const ball = restoredVisualOf.get(this)?.ball;
    const boss = this.boss(context.world);
    if (!ball || !boss) return;
    const from = centreOf(boss.position);
    const cycles = (ball.landsAt - context.tick) * 30;
    const projectiles = cycles > 0 ? [{ spotAnimId: spotAnims.ball, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target: { kind: "tile", position: [...ball.tile] }, startDelayCycles: 0, endDelayCycles: cycles, slope: blast.flight.slope, startOffset: 0, startHeight: blast.flight.startHeight, endHeight: blast.flight.endHeight }] : [];
    this.animate(context, null, [onTile(spotAnims.shadow, ball.tile)], projectiles);
  }
  later(ticks, task) {
    this.tasks.push({ tick: this.now + ticks, task });
  }
  // A task for after the player has moved on its tick (processPostTick): what a landing or a cleave finds him on.
  laterAfterMove(ticks, task) {
    this.postTasks.push({ tick: this.now + ticks, task });
  }
  takeDueTask() {
    const index = this.tasks.findIndex((entry) => entry.tick <= this.now);
    return index < 0 ? null : this.tasks.splice(index, 1)[0];
  }
  boss(world) {
    return world.getNpc(bossActorId);
  }
  // A visual event: her clip, the projectiles and graphics, and the sounds of no animation, which her audio layer plays
  // (audio.js): `madAngelSounds`, each { id, position }.
  animate(context, clipId, graphics = [], projectiles = [], sounds = []) {
    emitInfernoVisual(context.tickEvents, {
      animations: clipId ? [{ actorId: bossActorId, clipId, delayCycles: 0 }] : [],
      projectiles,
      graphics,
      ...(sounds.length ? { madAngelSounds: sounds.map(({ id, position }) => ({ id, position: [...position] })) } : {}),
    });
  }
  // She stands while she sweeps and smites (OBS), and while she wakes.
  standsStill() {
    return this.phase !== "fighting" || (this.special !== null && this.special.name !== "blast");
  }

  // --- what the engine always calls --------------------------------------------
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { ...defaultMechanics };
  }
  getDefaultPlayerStart() {
    return [...(this.takeover?.playerStart ?? playerStart)]; // a run that takes over: where the recording had the player
  }
  getIntroConfig() {
    return null;
  }
  getArenaConfig() {
    return { bounds: null, collisionMap: null, walkableTiles: null };
  }
  configureRunStart(mechanics, context) {
    this.random = createSeededRandom(this.seed);
    this.startRun();
    if (this.takeover) this.restore(this.takeover);
    const boss = context?.world.actors.get(bossActorId);
    if (!boss) return;
    const start = this.takeover?.boss.position ?? bossStart;
    boss.position = [...start];
    boss.previousPosition = [...start];
    this.releaseFacing(boss);
    if (this.special?.name === "sweep") this.holdFacing(boss, this.special.facing); // a run that takes over mid-sweep
  }
  createNpcs() {
    const hp = getMonsterHitpoints(npcTypeIds.madAngel); // TABLE: 755
    const boss = bossDefinition.createActor(
        {
          id: bossActorId, kind: "npc", role: "boss", npcTypeId: npcTypeIds.madAngel, archetypeId: "mad_angel", size: bossSize, alive: true,
          position: [...bossStart], previousPosition: [...bossStart], facing: 0, history: new Map(),
          vitals: { hp, maxHp: hp },
          formulaStats: structuredClone(getMonsterFormulaStats(npcTypeIds.madAngel)),
          combat: {
            attackSpeed, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: "player", lastAttackTick: null,
            animations: { idle: null, walk: null, run: null, attack: null, death: null },
          },
        },
        {},
      );
    if (!this.takeover?.begun) return [boss];
    // A run that takes over: her as the recording had her, turned the way a sweep holds her (restore).
    const { position, hp: hpNow } = this.takeover.boss;
    Object.assign(boss, { position: [...position], previousPosition: [...position] });
    boss.vitals.hp = hpNow;
    if (this.special?.name === "sweep") this.holdFacing(boss, this.special.facing);
    return [boss];
  }

  // --- every tick ----------------------------------------------------------------
  resolveHazards(context, mechanics) {
    if (mechanics) this.mechanics = mechanics;
    this.now = context.tick;
    this.context = context;
    const player = context.world.getPlayer();
    this.startPosition = player ? [...player.position] : null;
    if (restoredVisualOf.has(this) && context.tick === 1) this.drawRestored(context);
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    return [];
  }
  processPostTick(context) {
    this.now = context.tick;
    this.context = context;
    for (let index = this.postTasks.findIndex((entry) => entry.tick <= this.now); index >= 0; index = this.postTasks.findIndex((entry) => entry.tick <= this.now)) {
      this.postTasks.splice(index, 1)[0].task(context);
    }
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    this.magicPrayedTwoTicksAgo = this.magicPrayedLastTick;
    this.magicPrayedLastTick = this.praysMagic(context.world.getPlayer());
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  hurt(source, baseDamage, attackType, prayedShare) {
    const player = this.context.world.getPlayer();
    if (!player.alive) return;
    this.pending.push({ source, baseDamage, attackType, prayerReduction: { type: "reduce", value: prayedShare }, playerPosition: [...player.position] });
  }
  // The tiles of the nave the player can stand on (the explosion's, and the cleaves' within it).
  arena() {
    if (!this.arenaTiles) {
      this.arenaTiles = [];
      for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) if (isArenaFootprintWalkable([x, y], 1)) this.arenaTiles.push([x, y]);
    }
    return this.arenaTiles;
  }
  randomInt([low, high]) {
    return low + Math.floor(this.random() * (high - low + 1));
  }

  // --- her turn ---------------------------------------------------------------------
  bossTurn(boss, context) {
    this.now = context.tick;
    const none = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (!boss.alive || this.phase === "dead") return none;
    if (this.phase === "waking") {
      const wakeAt = this.restoredWakeAt ?? wakeTick; // a run that takes over: as the recording had her waking (restore)
      if (context.tick === wakeAt) this.animate(context, "wake", [onActor(spotAnims.wake, boss)]);
      if (context.tick >= (this.restoredAwakeAt ?? wakeAt + awakeAfterTicks)) this.phase = "fighting";
      if (this.phase === "waking") return none;
    }
    if (this.special && context.tick >= this.special.endsAt) this.endSpecial(context);
    if (context.tick < this.nextAt || !player.alive) return none;
    // The blast lets her standard attacks go on; the others hold them till they end.
    if (this.special && this.special.name !== "blast") return none;
    if (!this.enraged && boss.vitals.hp <= enrageHitpoints) return this.enrage(boss, context);
    if (!this.special) this.drawRound();
    const next = this.special ? null : this.nextEnabledSpecial();
    if (next && (this.enraged || this.standards >= standardsBetweenSpecials)) {
      this.startSpecial(next, boss, player, context);
      return none;
    }
    this.nextAt = context.tick + attackSpeed;
    if (!this.special) this.standards++;
    return { environmentalDamages: [], npcAttacks: [this.melee(boss, player, context)] };
  }
  // WIKI: at 350 she enrages "at the next available opportunity", with "...!" over her head.
  enrage(boss, context) {
    this.enraged = true;
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId: bossActorId }, overheadText: "...!", overheadCycle: 90 });
    this.nextAt = context.tick + enrageToSpecialTicks;
    // WIKI: all three of her specials, one after another. OBS 19 kills: a fresh round, the first of it not the special
    // she used last (19 of 19); the one kill's began with the blast.
    this.round = [];
    return { environmentalDamages: [] };
  }
  melee(boss, player, context) {
    // inferred: slash, her sword; prayer counted as it lands (OBS: the hitsplat 2 ticks after the swing).
    const attack = rollNpcAttack({
      attacker: boss, target: player,
      plan: { formulaStyle: "melee_slash", damageType: "melee", attackKind: "melee_slash", maxHit: meleeMaxHit, impactDelayTicks: meleeImpactTicks, prayerCheckAt: "impact", sourceDeathPolicy: "cancel-before-impact" },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for the Mad Angel");
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "melee", kind: "mad_angel_melee", impactDelayTicks: meleeImpactTicks });
    return { ...attack, prayerReduction: { type: "reduce", value: meleePrayedShare } };
  }

  // --- her specials -------------------------------------------------------------------
  enabled(name) {
    return this.mechanics?.[specialKeys[name]] !== false;
  }
  // Her next special that the setup has on, or none: the next of the round that is on. Asked by the snapshot too, so it
  // draws nothing: the round is drawn on her turn (drawRound).
  nextEnabledSpecial() {
    return this.round.find((name) => this.enabled(name)) ?? null;
  }
  // A new round when the one going has none left that is on: the specials on, in an order of its own that does not
  // begin with the special she used last (when another is on).
  drawRound() {
    const on = specials.filter((name) => this.enabled(name));
    this.round = this.round.filter((name) => this.enabled(name));
    if (this.round.length === 0 && on.length > 0) {
      const order = [...on];
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      if (order.length > 1 && order[0] === this.lastSpecial) order.push(order.shift());
      this.round = order;
    }
  }
  startSpecial(name, boss, player, context) {
    this.round = this.round.filter((each) => each !== name);
    this.lastSpecial = name;
    this.drawRound(); // the next is known from now on (the snapshot's nextSpecial)
    this.standards = 0;
    if (name === "blast") this.startBlast(boss, player, context);
    else if (name === "sweep") this.startSweep(boss, player, context);
    else this.startSmite(boss, player, context);
    this.nextAt = name === "blast" ? context.tick + attackSpeed : this.special.endsAt;
  }
  // A special over: sweep and smite give her next turn 6 ticks on; the blast left her standard attacks going. Enraged,
  // her next turn is her next special.
  endSpecial(context) {
    const name = this.special.name;
    this.special = null;
    if (name === "sweep") this.releaseFacing(this.boss(context.world));
    if (name !== "blast" || this.enraged) this.nextAt = Math.max(this.nextAt, context.tick + nextTurnAfterSpecialTicks[name]);
  }
  // A ball of light thrown to a tile near the player. On the tile as it lands, he bounces it back to her for 18 to 22, and
  // she throws it again; three times. Off it, it explodes over the whole nave and the blast is over.
  startBlast(boss, player, context) {
    const flight = this.enraged ? blast.flightTicksEnraged : blast.flightTicks;
    this.special = { name: "blast", startedAt: context.tick, endsAt: Infinity, flight, throwsLeft: blast.throws, ball: null };
    this.animate(context, "blast", [onActor(spotAnims.blastThrow, boss)]);
    this.later(blast.releaseTicks, (ctx) => this.releaseBall(ctx));
  }
  // inferred: any tile within 2 of the player he can stand on (OBS: all within 2).
  ballTile(player) {
    const tiles = [];
    for (let dx = -blast.reach; dx <= blast.reach; dx++) {
      for (let dy = -blast.reach; dy <= blast.reach; dy++) {
        const tile = [player.position[0] + dx, player.position[1] + dy];
        if (isArenaFootprintWalkable(tile, 1)) tiles.push(tile);
      }
    }
    return tiles.length ? tiles[Math.floor(this.random() * tiles.length)] : [...player.position];
  }
  releaseBall(context) {
    const boss = this.boss(context.world);
    const player = context.world.getPlayer();
    const special = this.special;
    if (!boss?.alive || special?.name !== "blast") return;
    const tile = this.ballTile(player);
    const from = centreOf(boss.position);
    special.ball = { tile, landsAt: context.tick + special.flight };
    this.animate(
      context,
      null,
      [onTile(spotAnims.shadow, tile)],
      [{ spotAnimId: spotAnims.ball, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target: { kind: "tile", position: [...tile] }, startDelayCycles: 0, endDelayCycles: special.flight * 30, slope: blast.flight.slope, startOffset: 0, startHeight: blast.flight.startHeight, endHeight: blast.flight.endHeight }],
    );
    this.laterAfterMove(special.flight, (ctx) => this.landBall(ctx));
  }
  landBall(context) {
    const boss = this.boss(context.world);
    const player = context.world.getPlayer();
    const special = this.special;
    if (!boss?.alive || special?.name !== "blast" || !special.ball) return;
    const { tile } = special.ball;
    special.ball = null;
    // OBS 19 kills: it bounces with the player on its tile as the tick began or after his move of it (of the landings
    // that bounced, 48 both, 10 only before, 8 only after; none of the 6 that exploded had him on it either time).
    const onIt = (position) => position && position[0] === tile[0] && position[1] === tile[1];
    if (player.alive && (onIt(player.position) || onIt(this.startPosition))) {
      // OBS: back to her in 30 cycles, the bounce graphic on her as it arrives, her hitsplat 2 ticks on.
      this.animate(
        context,
        null,
        [onActor(spotAnims.bounce, boss, blast.back.cycles)],
        [{ spotAnimId: spotAnims.ball, sourcePosition: [tile[0] + 0.5, tile[1] + 0.5], target: buildActorVisualTarget(boss), startDelayCycles: 0, endDelayCycles: blast.back.cycles, slope: blast.back.slope, startOffset: 0, startHeight: blast.back.startHeight, endHeight: blast.back.endHeight }],
        [{ id: soundIds.bounce, position: tile }],
      );
      // OBS: her hit by it heard from her, with her hitsplat.
      this.later(blast.bounceHitTicks, (ctx) => {
        const her = this.boss(ctx.world);
        if (her?.alive) this.animate(ctx, null, [], [], [{ id: soundIds.bounceHit, position: centreOf(her.position) }]);
      });
      context.queueNpcHit({ attackerId: bossActorId, targetId: bossActorId, style: "typeless", attackKind: "typeless", rolledDamage: this.randomInt(blast.bounceDamage), accuracySucceeded: true, impactDelayTicks: blast.bounceHitTicks, sourceDeathPolicy: "persist" });
      special.throwsLeft--;
      if (special.throwsLeft > 0) this.later(blast.rethrowTicks, (ctx) => this.releaseBall(ctx));
      else special.endsAt = context.tick + 1;
      return;
    }
    // OBS: the explosion's graphic on every tile of the nave, the player hit on the same tick; nothing thrown after it.
    this.animate(context, null, this.arena().map((each) => onTile(spotAnims.explosion, each)), [], [{ id: soundIds.explosion, position: tile }]);
    this.hurt("Exploding light", blast.explosionDamage, "magic", blast.explosionPrayedShare);
    special.endsAt = context.tick + 1;
  }
  // She draws her sword to a side and cleaves, four times (six enraged). Each cleave sweeps the half of the nave in front
  // of her and on her sword's side; she faces where the player was at the last swing. When he is on her other side, the
  // cleave goes across and the sword stays there. Out of the half (the side opposite the sword, or behind her) he is safe.
  // inferred: the side she draws to first (OBS: left twice, right once).
  startSweep(boss, player, context) {
    const cleaves = this.enraged ? sweep.cleavesEnraged : sweep.cleaves;
    const every = this.enraged ? sweep.everyTicksEnraged : sweep.everyTicks;
    const side = this.random() < 0.5 ? "left" : "right";
    this.special = { name: "sweep", startedAt: context.tick, endsAt: context.tick + cleaves * every + 1, side, facing: this.quadrantOf(boss, player), cleaves, swept: [] };
    this.holdFacing(boss, this.special.facing);
    this.animate(context, this.sweepClip(side, "draw"));
    for (let n = 1; n <= cleaves; n++) this.laterAfterMove(n * every, (ctx) => this.cleave(ctx, n));
  }
  // She holds the way she faces through the sweep: the engine turns no NPC with `lockedFacing` to its target.
  holdFacing(boss, facing) {
    boss.facing = facingAngles[facing];
    boss.lockedFacing = facingAngles[facing];
  }
  releaseFacing(boss) {
    if (boss) delete boss.lockedFacing;
  }
  // To her left or right as she faces, not in front of her and not behind her.
  isBeside(boss, player, facing) {
    return isBesideOf(boss.position, player.position, facing);
  }
  sweepClip(side, step) {
    // CACHE: enraged she has her own draw, cleave and across, and the reset of her calm sweep (OBS: 14432 at t184).
    return step !== "reset" && this.enraged ? `sweep_${side}Enraged_${step}` : `sweep_${side}_${step}`;
  }
  ownTiles(boss) {
    const tiles = [];
    for (let dx = 0; dx < bossSize; dx++) for (let dy = 0; dy < bossSize; dy++) tiles.push([boss.position[0] + dx, boss.position[1] + dy]);
    return tiles;
  }
  // The way from her middle to the player, by the larger axis; level, east or west (OBS 19 kills, the fit above).
  quadrantOf(boss, player, position = player.position) {
    return quadrantFrom(boss.position, position);
  }
  // The half a cleave sweeps: in front of her and on her sword's side, her middle tile and the counter-clockwise half of
  // the diagonal through it included (sweep.acrossChance's comment).
  sweptBy(boss, facing, side) {
    return sweptFrom(boss.position, facing, side);
  }
  cleave(context, n) {
    const boss = this.boss(context.world);
    const player = context.world.getPlayer();
    const special = this.special;
    if (!boss?.alive || special?.name !== "sweep") return;
    const inHalf = this.sweptBy(boss, special.facing, special.side);
    // OBS 19 kills: the dust on her own tiles too.
    const underBoss = (tile) => isUnderOf(boss.position, tile);
    const swept = [...this.arena(), ...this.ownTiles(boss)].filter((tile) => inHalf(tile));
    special.swept = swept;
    // The sword stays or goes across, at random; the last cleave is her reset.
    const across = n < special.cleaves && this.random() < sweep.acrossChance;
    const clip = n === special.cleaves ? this.sweepClip(special.side, "reset") : this.sweepClip(special.side, across ? "across" : "cleave");
    this.animate(context, clip, swept.map((tile) => onTile(spotAnims.cleave, tile)));
    if (player.alive && inHalf(player.position) && !underBoss(player.position)) this.hurt("Sweep", sweep.damage, "melee", sweep.prayedShare);
    else if (player.alive && this.isBeside(boss, player, special.facing)) this.sideDodged = true;
    if (across) special.side = special.side === "left" ? "right" : "left";
    // OBS 19 kills: the next cleave's way is the player's as this tick began, before his move (126 of 131; with his tile
    // after the move, 82).
    special.facing = this.quadrantOf(boss, player, this.startPosition ?? player.position);
    if (n < special.cleaves) this.holdFacing(boss, special.facing);
  }
  // Lightning: once, or three strikes enraged (WIKI, OBS). Each strike is judged on its tick: Protect from Magic switched
  // on that very tick negates it and earns a maximum hit for the player's next attack; already on, it takes ~75% off;
  // off, the strike lands whole, on that tick. Its impact graphic shows the tick before.
  startSmite(boss, player, context) {
    const strikes = this.enraged ? smite.strikesEnraged : [smite.strikeTicks];
    this.special = { name: "smite", startedAt: context.tick, endsAt: context.tick + strikes[strikes.length - 1] + 1, strikes: strikes.map((at) => context.tick + at) };
    this.animate(context, this.enraged ? "smite_enraged" : "smite", [onActor(this.enraged ? spotAnims.smiteEnraged : spotAnims.smite, boss)]);
    for (const at of strikes) this.scheduleStrike(at);
  }
  // A strike `at` ticks on, and its impact graphic on the player the tick before (none for a run that takes over the
  // tick it showed).
  scheduleStrike(at, withImpact = true) {
    if (withImpact) {
      this.later(at - smite.impactLeadTicks, (ctx) => {
        const you = ctx.world.getPlayer();
        if (you.alive && this.boss(ctx.world)?.alive) this.animate(ctx, null, [onActor(spotAnims.smiteImpact, you)]);
      });
    }
    this.laterAfterMove(at, (ctx) => this.strike(ctx));
  }
  praysMagic(player) {
    return player?.activePrayer === "ProtectMagic";
  }
  // WIKI: "activating the prayer at the same tick that the lightning strikes will fully negate the damage, as well as
  // guarantee a maximum hit for the next attack"; a 1-tick flick switches it on that tick too.
  strike(context) {
    const player = context.world.getPlayer();
    if (!player.alive || !this.boss(context.world)?.alive || this.special?.name !== "smite") return;
    const prayed = this.praysMagic(player);
    const perfect = prayed && !this.magicPrayedLastTick;
    const roll = this.randomInt(smite.damage);
    const share = this.magicPrayedTwoTicksAgo ? smite.prayedEarlyShare : smite.prayedShare;
    const damage = perfect ? 0 : prayed ? Math.floor(roll * share) : roll;
    if (perfect) this.maxHitEarned = true;
    this.hurtFixed("Smite", damage);
  }
  // A hit already judged: typeless, so that the prayer of the tick it lands on changes nothing.
  hurtFixed(source, damage) {
    const player = this.context.world.getPlayer();
    if (!player.alive) return;
    this.pending.push({ source, baseDamage: damage, attackType: "typeless", playerPosition: [...player.position] });
  }

  // --- the rules, the end, the snapshot -------------------------------------------------
  getEngineRules() {
    return {
      // inferred: untouchable till she has woken.
      playerDamageOnNpc: (damage, { target }) => (target.id === bossActorId && this.phase === "waking" ? 0 : damage),
      // WIKI: a perfect prayer against her smite guarantees "a maximum hit for the next attack". The engine asks this
      // only as an attack is launched.
      // WIKI: after a cleave dodged to her side, the player's next attack is "100% accurate" and at least half his
      // maximum. Spent as the attack starts (onPlayerAttackStarted): the engine plans an attack before it starts it.
      playerAlwaysAccurate: (context, { target }) => this.sideDodged && target?.id === bossActorId,
      playerMinimumHit: (maximum, context, { target }) =>
        this.sideDodged && target?.id === bossActorId ? Math.floor(maximum * sweep.dodgedMinimumShare) : 0,
      consumePlayerGuaranteedMaxHit: () => {
        if (!this.maxHitEarned) return false;
        this.maxHitEarned = false;
        return true;
      },
    };
  }
  onPlayerAttackStarted(attack) {
    if (attack.targetId === bossActorId) this.sideDodged = false;
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    if (defeat.npcId !== bossActorId) return;
    this.phase = "dead";
    this.tasks = [];
    this.postTasks = [];
    this.pending = [];
    this.special = null;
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
        phase: this.phase,
        enraged: this.enraged,
        standardsSinceSpecial: this.standards,
        nextSpecial: this.nextEnabledSpecial(),
        nextAttackAt: this.nextAt,
        maxHitEarned: this.maxHitEarned,
        sideDodged: this.sideDodged,
        special: this.special && {
          name: this.special.name,
          startedAt: this.special.startedAt,
          endsAt: Number.isFinite(this.special.endsAt) ? this.special.endsAt : null,
          side: this.special.side ?? null,
          facing: this.special.facing ?? null,
          ball: this.special.ball ? { tile: [...this.special.ball.tile], landsAt: this.special.ball.landsAt } : null,
          strikes: this.special.strikes ? [...this.special.strikes] : null,
        },
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel() {
    return "Mad Angel";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
}

// How a run takes over a recorded fight (takeover.js): her numbers and her geometry, handed to it.
export const madAngelTakeoverRules = {
  kind: madAngelKind,
  ids: { ...formIds, forms: Object.values(formIds) },
  seqs: seqIds,
  // Each sweep sequence: its side, calm or enraged, and its step (draw, cleave, across, reset).
  sweepOfSeq: Object.fromEntries(
    Object.entries(seqIds.sweep).flatMap(([name, steps]) =>
      Object.entries(steps).map(([step, seq]) => [seq, { side: name.startsWith("left") ? "left" : "right", enraged: name.endsWith("Enraged"), step }]),
    ),
  ),
  spots: spotAnims,
  enrageText: "...!", // WIKI, OBS: over her head as she enrages
  notAttacks: [829], // CACHE: eating and drinking (the player's animation while still set on her)
  maxHp: getMonsterHitpoints(npcTypeIds.madAngel),
  awakeAfterTicks, firstAttackAfterTicks, attackSpeed, enrageToSpecialTicks, meleeImpactTicks, nextTurnAfterSpecialTicks,
  specials,
  blast, sweep, smite,
  quadrantOf: quadrantFrom, isBeside: isBesideOf, sweptBy: sweptFrom, isUnder: isUnderOf,
};

export const madAngelDefinition = {
  kind: madAngelKind,
  factory: (options) => new MadAngelEncounter(options?.takeover),
  descriptor: {
    kind: madAngelKind,
    displayName: "Mad Angel",
    description: "Ardeaglais. Her sword sweeps, the ball of light to bounce back, the smite to pray against on the tick, and her enrage.",
    mapSquare: madAngelMapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "THE MAD ANGEL DEFEATED", accent: "gold" },
    isWorkInProgress: true,
    loadouts: madAngelLoadouts,
    // Her own judges of her combat achievements (client/combatAchievements/tracker.js).
    combatAchievements: madAngelCombatAchievements,
  },
  controls: { defaultMechanicsConfig: { ...defaultMechanics }, mechanicsToggles: specialToggles, debugActions: [] },
  // Taking over a recording of a fight of hers (engine/recordingTakeover.js, takeover.js).
  recordingTakeover: {
    kindOf: (observation, asked) => madAngelKindOf(observation, asked, madAngelTakeoverRules),
    read: (observation, { toLocal, recording }) => readMadAngelTakeover(observation, { toLocal, recording }, madAngelTakeoverRules),
  },
};
export { madAngelDefinition as definition };
export const order = 86;
