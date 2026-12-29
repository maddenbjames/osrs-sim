// Yama, the whole fight (kind "yama_full"): he sits on his throne until he is
// challenged, fights phases 1 and 2 in the arena with a visit to his Judge
// after each, and then phase 3, which is YamaEncounter's own.
//
// The numbers, and where each is from, are in fullFightData.js. What is left
// out of the first two phases is said where it would be (search "ponytail").
//
// One tick, before phase 3 (docs/ARCHITECTURE.md, "One tick"):
//   executeCommand   the challenge
//   resolveHazards   everything that was set for this tick (`pending`), the
//                    glyph under the player, streaks, waves, flares, the
//                    Judge and his spells: the damage the player takes
//   moveNpc, processNpcTick
//                    Yama's turn: a slot every 8 ticks
//   processPostTick  the waves' event
import { getMonsterFormulaStats } from "../../engine/monsterStats.js";
import { isArenaTileWalkable } from "../../engine/arena.js";
import { CollisionFlag } from "../../engine/collision.js";
import { getDistanceToFootprint } from "../../engine/attackRange.js";
import { canNpcActAtTick } from "../../engine/npcState.js";
import { createSeededRandom } from "../../engine/random.js";
import { defineNpc } from "../shared/npcDefinitions.js";
import { getBossPursuitMoves } from "../shared/npcRoutes.js";
import { emitColosseumVisual } from "../sol-heredit/constants.js";
import { getYamaWaveTiles } from "./shadowWaves.js";
import { yamaNpcTypeId, yamaSize, mixSeed, getYamaAttackKind, yamaDefeatOverheadTexts } from "./constants.js";
import { yamaBasePosition, isYamaSealedRow } from "./sceneConstants.js";
import { buildYamaControls } from "./controls.js";
import { healNpc, faceActorToward } from "../shared/npcHelpers.js";
import { createYamaAttackPolicyState, getYamaState, buildYamaAttack } from "./boss.js";
import { voidFlareNpcDefinition, destroyVoidFlare, getExplosionHeal } from "./voidFlares.js";
import { getFireballAngle } from "./fireballBursts.js";
import { YamaEncounter, createYamaActor, createFireballState, isPlayerOnYamaWave, yamaActorId, yamaPursuitMovement } from "./YamaEncounter.js";
import {
  yamaFullKind, npcTypeIds, throneActorId, judgeActorId, meteorActorId, throneTile,
  challengeLine, lineToThroneSeqTicks, lineToArrivalTicks, arrivalToEmptyThroneTicks, arrivalToGlyphsTicks, yamaDeath, fightDuration,
  slotTicks, yamaWalk, autoWindupTicks, earlyAutoDamage, earlyMeleePrayerReduction,
  earlyRangedMagicPrayerReduction, autoPoison, phaseEndHp, p2SpecialLines, glyphSpots, glyphProtectionTicks, glyphRelightTicks, glyphFireDamage, glyphShadowDrain,
  otherElement, elementOfStyle, p1Special, p1Burn, shadowStomp, meteor, meteorDamage, earlyFlares, streaks, streakHit, waves,
  transitionTeleportTicks, glyphFadeTicks, judgeArrivalTile, judgeTile, duoRoomOffsetX, stoneRows, startPlatform, judgePlatform, fireSpells,
  judgeTiming, judgeFireball, cavernShake, judgeDeath, returnTiles, spots, sounds, waveSoundTiles, playerSeqs, stoneJump, landOf, judgeRiseTicks, jumpMove, jumpMoveSteps, streakTiles, isStreakWarning,
  createSlotPlan, nextSlotBlock,
  throneChallengeCycles, inRect, earlyFight, contractEarlyFight, forfeitBreathEarlyFight,
} from "./fullFightData.js";
import { noContract, contractLevelOverrides, yamaContractVariants } from "./contracts.js";

const never = 1e9;
const north = 1024; // a facing, in 2048ths of a turn from south
const key = ([x, y]) => `${x},${y}`;
const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
const fighting = (phase) => phase === "p1" || phase === "p2";

const challengeCommand = { encounter: yamaFullKind, type: "challenge" };

// --- Two players (Yama duo) ----------------------------------------------------
// The engine hands a run with more than one player `context.players` (slot 0, "player", first); a solo run's
// context has none. Every helper below is then the solo fight's own, so that a solo run's state, its draws and
// its events stay as they were: what only a duo needs lives in `this.full.duo`, made on first use.
const livingPlayers = (context) => (context.players ?? [context.world.getPlayer()]).filter((player) => player?.alive);
// The field that sends damage to one player of several; none in a solo run (it lands on the only one).
const toPlayer = (context, player) => (context.players ? { targetPlayerId: player.id } : {});
const slotOf = (playerId) => (playerId === "player" ? 0 : Number(playerId.slice("player:".length)));
const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
// The salts of the duo's own streams (mixSeed with the encounter seed).
const duoSalts = { aggro: 1095190354, poison: 1347373385, accuracy: 1094927189, lanes: 1279348293, judgeTiles: 1246973011, returnTile: 1380275285 };
const glyphName = { fire: "Fire", shadow: "Shadow" };
// The game's highlight colours for his fire, his shadow and a warning (the colours of phase 3's glyph note, controls.js).
const glyphColor = { fire: "#dd8d4b", shadow: "#b58cd9" };
const warningColor = "#ff3045";

// The NPCs that only stand or are moved by the encounter.
const propDefinition = defineNpc({ id: "yama-full-prop", move: false });
function propActor({ id, npcTypeId, size, position, tick, hp = 1, extra = {} }) {
  return propDefinition.createActor({
    id, kind: "npc", role: "minion", alive: true, npcTypeId, archetypeId: id, size,
    position: [...position], previousPosition: [...position], facing: 0, history: new Map(), spawnTick: tick,
    vitals: { hp, maxHp: hp }, untargetable: true, blocksNpcMovement: false, passThruNpcs: true,
    combat: { attackSpeed: 0, attackRange: 0, attackStyle: "typeless", nextActionTick: 0, targetId: null, lastAttackTick: null, animations: { idle: null, walk: null, run: null, attack: null, death: null } },
    ...extra,
  }, {});
}

function createFullState(run) {
  const majority = run.openingStyleSeed === "range" ? "shadow" : "fire"; // WIKI: phase 3 opens with the style of the majority
  return {
    phase: "throne", // throne, approach, rising, p1, p1-end, judge1, judge1-end, p2, p2-end, judge2, judge2-end, p3
    tick: 0,
    random: createSeededRandom(mixSeed(run.encounterSeed, 1178944589)),
    majority,
    // relightTick: when a taken glyph is lit again, while the phase lasts
    glyphs: glyphSpots.map((spot) => ({ tile: spot.tile, element: spot.majority ? majority : otherElement(majority), state: "dark", changedTick: 0, relightTick: null })),
    protection: { shadow: 0, fire: 0 }, // the tick each glyph's immunity ends on
    pending: [], // { tick, type, ... }: what resolveHazards does on that tick
    queue: [], // the slots to come: { tick, kind, style? | element? }
    plan: null,
    hazards: 0,
    windup: null,
    pastMark: false, // a slot of this phase saw his hitpoints at or under its mark
    firstSlotTick: 0,
    streaks: [],
    flareImpacts: [],
    rootedUntil: 0,
    playerAnimation: null, // { seqId, tick }: a sequence the scene plays on the player (presentation.js)
    challengeTick: null,
    approachFrom: null, // where the player stood a tick ago on his way to the throne
    clockStartTick: null, // "Fight duration" counts from here
    runWasEnabled: null, // the player's run setting while a special keeps it off, until `runOffUntil`
    runOffUntil: 0,
    lastPlayerStyle: null,
    judge: null,
    judgeRiseUntil: 0, // the player does not move before this tick of a visit (judgeRiseTicks)
    spells: [],
    spellCount: 0,
    fireballs: [],
    flamesLit: false, // the entrance flames (entranceFlames; presentation.js draws them)
    staleTile: null, // the tile clicked before the challenge, while the interface still hands it in
    lastTargetTile: null,
    snapTick: null, // phase 3: when the scene is shown a snap burst's 12144 (processPostTick)
  };
}

export class YamaFullEncounter extends YamaEncounter {
  full;
  // A blast a glyph takes heals him nothing: the flares' definition leaves the heal to stepFlares (voidFlares.js).
  flareHealsOnImpact = true;
  // Getters, not fields: the digests of the fight without a contract read the encounter's own fields.
  get early() {
    return this.contract.contractId === null ? earlyFight : (contractEarlyFights[this.contract.contractId] ?? contractEarlyFight);
  }
  get fullControls() {
    return this.contract.contractId === null ? yamaFullControls : buildYamaFullControls(this.contract);
  }
  contractName() {
    return yamaContractVariants.find((variant) => variant.id === this.contract.contractId)?.name ?? null;
  }
  // A contract is phase 3's (contracts.js) and, before it, `this.early` (fullFightData.js, "Under a contract").
  // `takeover`: the recorded moment a run takes over (takeover.js), from its options: fixed for the run, not state.
  constructor(contract = noContract, takeover = null) {
    super(contract);
    if (takeover) Object.defineProperty(this, "takeover", { value: takeover });
    this.kind = yamaFullKindOf(contract);
    // The flares' definition keeps this object: its numbers are those of the
    // phase (voidFlares.js, getExplosionDamageRange).
    this.p3FlareExplosion = this.resolvedConfig.voidFlares.explosionDamage;
    this.flareExplosion = this.resolvedConfig.voidFlares.explosionDamage = structuredClone(earlyFlares.explosion);
    this.p3BeatStartTick = this.resolvedConfig.attackPattern.beatStartTick;
    this.p3SnapFireballBeats = this.resolvedConfig.attackPattern.snapFireballBeats;
    // OBS: no hitpoints bar over a flare, in any phase, also after a hit (its bar is a timer and stays full
    // through hits), and nothing on its tiles; the timer over it stays (rendering.js, UIOverlayRenderer.BL and
    // VoidFlareController).
    const spawnFlareAt = this.voidFlareCoordinator.spawnFlareAt.bind(this.voidFlareCoordinator);
    this.voidFlareCoordinator.spawnFlareAt = (voidFlares, context, spawn) => {
      const event = spawnFlareAt(voidFlares, context, spawn);
      const flare = context.world.getNpc(event.flareId);
      if (flare) {
        delete flare.alwaysShowHealthBar;
        Object.assign(flare, { noHealthBar: true, noTileFill: true });
      }
      return event;
    };
    this.reset();
  }
  reset(seeds) {
    if (this.flareExplosion) Object.assign(this.flareExplosion, structuredClone(earlyFlares.explosion));
    this.flareHealsOnImpact = true;
    // Phase 3's clock starts when phase 3 does (startPhase3); the fireball beats change in its second cycle (processPostTick).
    this.resolvedConfig.attackPattern.beatStartTick = never;
    if (this.p3SnapFireballBeats) this.resolvedConfig.attackPattern.snapFireballBeats = this.p3SnapFireballBeats;
    super.reset(seeds);
    this.full = createFullState(this.state.run);
    this.state.run.waveConfig = { ...this.state.run.waveConfig, startDelay: never };
    if (this.takeover) this.restore(this.takeover);
  }
  getDefaultPlayerStart() {
    return this.takeover ? [...this.takeover.playerStart] : [32, 37]; // a run that takes over: where the recording had the player
  }
  getIntroConfig() {
    return null;
  }

  // --- A run that takes over a recording ----------------------------------------
  // The fight as a recording had it at the tick the run takes over (takeover.js says what each field is): that
  // tick is the run's 0, what was set for a tick after it stays set. What stands in the fight is put back by
  // restoreNpcs (createNpcs), and what needs the arena too.
  restore(takeover) {
    const f = this.full;
    if (takeover.majority) {
      // WIKI: phase 3 opens with the style of the majority (createFullState).
      this.state.run.openingStyleSeed = takeover.majority === "shadow" ? "range" : "magic";
      f.majority = takeover.majority;
      f.glyphs.forEach((glyph, index) => (glyph.element = glyphSpots[index].majority ? f.majority : otherElement(f.majority)));
    }
    if (takeover.side) this.state.fireballs.side = takeover.side;
    f.flamesLit = takeover.flamesLit;
    f.clockStartTick = takeover.clockStartTick;
    takeover.glyphs.forEach(({ state, changedTick, relightTick }, index) => Object.assign(f.glyphs[index], { state, changedTick, relightTick }));
    f.protection = { ...takeover.protection };
    f.rootedUntil = takeover.rootedUntil;
    // inferred: the player ran before the hold (the game gives back what it was).
    if (takeover.runOffUntil > 0) Object.assign(f, { runWasEnabled: true, runOffUntil: takeover.runOffUntil });
    const { phase } = takeover;
    if (fighting(phase)) this.restoreSlots(takeover);
    f.phase = phase;
    f.pending.push(...takeover.pending.map((effect) => structuredClone(effect)));
    if (takeover.judge !== undefined) {
      const judge = takeover.judge;
      // After his death his spells walk on until he is gone (judgeGone): his state stays, he attacks no more.
      f.judge = judge ? { nextAttackTick: judge.nextAttackTick, attacks: judge.attacks, magicProtection: judge.magicProtection } : { nextAttackTick: never, attacks: 0, magicProtection: false };
      f.judgeRiseUntil = judge?.riseUntil ?? 0;
      f.spells = takeover.spells.map((spell, index) => ({ id: `yama-fire-spell-${index}`, spawnTick: spell.spawnTick }));
      f.spellCount = f.spells.length;
      f.fireballs = (takeover.judgeFireballs ?? []).map(({ tile, landTick }) => ({ tile: [...tile], landTick }));
    }
    if (phase === "p3") this.restorePhase3(takeover.p3);
  }
  // Phases 1 and 2: the plan played from its first slot through the slots taken (takeTurn's shift and refill),
  // its flares where the recording put them; of the streaks and waves it set before the run, the streaks are the
  // recording's (restoreNpcs) and the last waves are set again, from the side the recording had them.
  restoreSlots({ phase, slots, windup, lastPlayerStyle, streaks: lit, waves: sent }) {
    const f = this.full;
    this.beginPhase(phase, slots.first);
    if (slots.flareBefore !== null) f.plan.flareBeforeShadowSpecial = slots.flareBefore; // its first block is never flares
    for (let taken = 0; taken < slots.taken; taken++) {
      f.queue.shift();
      this.refillQueue();
    }
    f.pastMark = slots.pastMark;
    f.windup = windup && { ...windup };
    f.lastPlayerStyle = lastPlayerStyle;
    const past = f.pending.filter((effect) => effect.tick <= 0);
    f.pending = f.pending.filter((effect) => effect.tick > 0);
    const lastWaves = past.filter((effect) => effect.type === "waves").at(-1);
    if (lastWaves) {
      this.setWaves(lastWaves.tick, sent.find(([tick]) => tick > lastWaves.tick)?.[1] ?? (f.random() < 0.5 ? "L" : "R"));
    }
    f.streaks = lit.map(({ startTick, y, from, direction }) => ({ startTick, y, from, direction }));
  }
  // Phase 3: its clocks, his attacks so far, the bursts under way (manual fireballs, each with the centre the
  // recording had or the one it will take), the next flare's tile.
  restorePhase3(p3) {
    const pattern = this.resolvedConfig.attackPattern;
    this.setUpPhase3(p3.beatStartTick);
    // Its second cycle has begun: beat 3 is an attack and a burst from then on (processPostTick).
    if (p3.beatStartTick + pattern.beatsPerCycle * pattern.beatIntervalTicks <= 0) pattern.snapFireballBeats = this.p3SnapFireballBeats.filter((beat) => beat !== 3);
    const fireballs = this.state.fireballs;
    for (const fireball of p3.fireballs) {
      const id = -++fireballs.manualNextId;
      const angle = fireball.angle ?? getFireballAngle(fireball.burst, fireball.index, fireballs.seed, "random", fireballs.side ?? "player1");
      fireballs.manual.set(id, { startTick: fireball.startTick, angle });
      fireballs.registeredIds.add(id);
      if (fireball.centre) fireballs.startPositions.set(id, [...fireball.centre]);
    }
    if (p3.spawnIndex !== null) this.state.voidFlares.spawnIndex = p3.spawnIndex;
  }
  // What stands in the fight the run takes over: the throne as it is, Yama, the Judge and his spells, the meteor,
  // the flares; the streaks' far ends (the arena's).
  restoreNpcs(throne, takeover) {
    const f = this.full;
    const npcs = [];
    if (takeover.clockStartTick !== null) Object.assign(throne, { npcTypeId: npcTypeIds.throne, untargetable: true, hoverShowsOption: false }); // emptyThrone
    if (takeover.boss) {
      const was = takeover.boss;
      const boss = createYamaActor({
        position: [...was.position], hp: was.hp, maxHp: this.resolvedConfig.boss.maxHp, openingStyle: this.state.run.openingStyleSeed,
        attackPattern: this.resolvedConfig.attackPattern, defenceDrainFloor: 145,
      });
      boss.facing = was.facing;
      if (f.phase === "p3") this.setUpPhase3Boss(boss, takeover.p3);
      else boss.formulaStats = { ...this.yamaStats("Normal"), demonbaneVulnerability: 1.2 };
      if (!fighting(f.phase) && f.phase !== "p3") boss.untargetable = true; // beginTransition
      this.yamaActor = boss;
      npcs.push(boss);
    }
    if (takeover.judge) {
      const { position, hp, magicProtection } = takeover.judge;
      const judge = propActor({
        id: judgeActorId, npcTypeId: npcTypeIds.judge, size: 3, position, tick: 0, hp,
        extra: {
          untargetable: false, blocksNpcMovement: true, passThruNpcs: false, overheadPrayers: ["range", magicProtection ? "magic" : "melee"],
          formulaStats: { ...getMonsterFormulaStats(npcTypeIds.judge), alwaysMaximumPlayerHit: true, alwaysAccuratePlayerHit: true },
        },
      });
      judge.vitals.maxHp = 400; // TABLE; WIKI: 400 (arriveAtJudge)
      npcs.push(judge);
    }
    (takeover.spells ?? []).forEach((spell, index) => {
      const actor = propActor({ id: f.spells[index].id, npcTypeId: npcTypeIds.fireSpell, size: 1, position: spell.position, tick: spell.spawnTick });
      actor.previousPosition = [...spell.previousPosition];
      npcs.push(actor);
    });
    if (takeover.meteor) npcs.push(propActor({ id: meteorActorId, npcTypeId: npcTypeIds.meteor, size: 7, position: takeover.meteor.position, tick: 0 }));
    // The flares, as spawnFlares and phase 3's coordinator make them, each on the tick it came.
    const flares = takeover.p3?.flares ?? takeover.flares ?? [];
    for (const flare of flares) {
      const made = [];
      const context = { tick: flare.spawnTick, spawnNpc: (npc) => made.push(npc), world: { getNpc: (id) => made.find((npc) => npc.id === id) } };
      const { flareId } = this.voidFlareCoordinator.spawnFlareAt(this.state.voidFlares, context, { position: [...flare.position], hp: flare.hp, variant: flare.variant });
      const actor = made.find((npc) => npc.id === flareId);
      actor.despawnTick = flare.explodeTick;
      voidFlareNpcDefinition.getState(actor).explodeTick = flare.explodeTick;
      if (f.phase !== "p3") actor.despawnTimerLeadTicks = earlyFlares.timerLeadTicks;
      npcs.push(actor);
    }
    // Each streak runs to the far end of its row (lightStreaks).
    for (const streak of f.streaks) {
      if (streak.to !== undefined) continue;
      const xs = [];
      for (let x = 14; x <= 50; x++) if (isArenaTileWalkable(x, streak.y)) xs.push(x);
      streak.to = streak.direction > 0 ? (xs.at(-1) ?? streak.from) : (xs[0] ?? streak.from);
    }
    return npcs;
  }
  getDefaultMechanicsConfig() {
    return this.fullControls.defaultMechanicsConfig;
  }
  // OBS (Forfeit Breath, all 5 kills): the contract holds from the tick after it burns up (the challenge's line)
  // to Yama's death tick, through the Judge and the transitions.
  contractHolds() {
    return !["throne", "approach"].includes(this.full.phase) && !this.state.lifecycle.defeated;
  }
  // The level overrides of a contract (contracts.js) hold in every phase. OBS (FB): his level is 1423 from phase 1 on.
  yamaStats(table) {
    const stats = getMonsterFormulaStats(yamaNpcTypeId, table);
    return this.contract.contractId === null ? stats : { ...stats, levels: { ...stats.levels, ...contractLevelOverrides } };
  }
  // The arena of the map without the passage south of the flames, and with
  // the Judge's side: two platforms and the stones between them.
  refineArenaConfig(arena) {
    if (!arena?.walkableTiles) return arena;
    const walkableTiles = new Set([...arena.walkableTiles].filter((tile) => !isYamaSealedRow(Number(tile.slice(tile.indexOf(",") + 1)))));
    // The platforms are the tiles of their squares that the map leaves open (a cross and a diamond).
    const open = (x, y) => !arena.collisionMap || !arena.collisionMap.hasFlag(x, y, CollisionFlag.FLOOR_BLOCKED | CollisionFlag.OBJECT);
    // The second player of a duo has the same room 50 tiles east (duoRoomOffsetX).
    for (const offset of [0, duoRoomOffsetX]) {
      for (const rect of [startPlatform, judgePlatform])
        for (let x = rect.minX + offset; x <= rect.maxX + offset; x++) for (let y = rect.minY; y <= rect.maxY; y++) if (open(x, y)) walkableTiles.add(key([x, y]));
      for (const row of stoneRows) for (const x of row.xs) walkableTiles.add(key([x + offset, row.y]));
    }
    if (!arena.bounds) return { ...arena, walkableTiles };
    // The player's steps are kept within the bounds. The waves are not drawn or dealt by them: their diamond
    // (shadowWaves.js) is the arena's.
    const bounds = { ...arena.bounds, minX: Math.min(arena.bounds.minX, judgePlatform.minX), maxX: Math.max(arena.bounds.maxX, judgePlatform.maxX + duoRoomOffsetX), maxY: Math.max(arena.bounds.maxY, judgePlatform.maxY) };
    return { ...arena, walkableTiles, bounds: { ...bounds, width: bounds.maxX - bounds.minX + 1, height: bounds.maxY - bounds.minY + 1 } };
  }
  createNpcs() {
    this.yamaActor = null;
    const throne = propActor({ id: throneActorId, npcTypeId: npcTypeIds.throneYama, size: 1, position: throneTile, tick: 0, extra: { hoverShowsOption: true, untargetable: false } }); // he can be clicked; his cache type has no "Attack"
    return this.takeover ? [throne, ...this.restoreNpcs(throne, this.takeover)] : [throne];
  }
  npcDefinitionEntries() {
    return [...super.npcDefinitionEntries(), propDefinition.register({})];
  }
  getEngineRules() {
    const contractRules = this.contract.engineRules ?? {};
    const whileHeld = (rule) => (...args) => (this.contractHolds() ? rule(...args) : null);
    return {
      ...contractRules,
      ...(contractRules.onTickStart && { onTickStart: whileHeld(contractRules.onTickStart) }),
      ...(contractRules.onPlayerDamageTaken && { onPlayerDamageTaken: whileHeld(contractRules.onPlayerDamageTaken) }),
      // WIKI: the Judge prays against two styles: ranged always, and melee until a magic hit, then magic until a melee one.
      isPlayerAttackProtected: (style, target) =>
        this.isJudge(target.id) && (style === "range" || style === (this.judgeHost(target.id)?.judge?.magicProtection ? "magic" : "melee")),
      // inferred: he cannot die before phase 3. OBS: 7 of 7 kills went through every phase; the wiki's "not a
      // hard cap" lets him go below a phase's mark before it ends, not skip it. Every hit of the player's on him
      // comes here: his own, his thrall's, a recoil, a poison or burn he set.
      playerDamageOnNpc: (damage, { target }) => {
        if (target.id === yamaActorId && this.full.phase !== "p3") return Math.min(damage, target.vitals.hp - 1);
        if (this.isJudge(target.id)) this.shareJudgeDamage(target, damage);
        return damage;
      },
      // The same at launch, which the experience and the XP drop are given from (as the Alchemical Hydra's shield).
      predictPlayerDamageOnNpc: (damage, { target }) => (target.id === yamaActorId && this.full.phase !== "p3" ? Math.min(damage, Math.max(0, target.vitals.hp - 1)) : damage),
    };
  }
  duo() {
    return (this.full.duo ??= { streams: {}, players: {}, rooms: {}, judgeActors: {}, fireballs: {} });
  }
  // What the fight keeps of one player: slot 0's (and a solo run's) is `this.full` itself; another's is his own.
  mine(player) {
    if (!player || player.id === "player") return this.full;
    return (this.duo().players[player.id] ??= { runWasEnabled: null, runOffUntil: 0, rootedUntil: 0, playerAnimation: null, staleTile: null, lastTargetTile: null });
  }
  // A sequence the scene plays on every player (a sink, a rise).
  animateAll(context, seqId, tick) {
    for (const player of context.players ?? [undefined]) this.mine(player).playerAnimation = { seqId, tick };
  }
  // A stream of the duo's own: `name`'s, or one player's (slot 0 keeps `solo`, the solo fight's stream).
  duoStream(name, player, solo) {
    if (solo && (!player || player.id === "player")) return solo;
    const duo = this.duo();
    const key = player ? `${name}:${player.id}` : name;
    return (duo.streams[key] ??= createSeededRandom(mixSeed(this.state.run.encounterSeed, duoSalts[name] + (player ? slotOf(player.id) : 0))));
  }
  // The player he is after: with two, one picked at the start of each phase (pickAggro; OBS: he keeps him the
  // whole phase, whatever is done to him, 15 picks in the five duo kills), and the engine hands him the other
  // when that one dies; alone, the only one.
  aggroTarget(context, boss) {
    if (!context.players) return context.world.getPlayer();
    const target = context.world.actors.get(boss?.combat.targetId);
    return target?.alive ? target : livingPlayers(context)[0];
  }
  // inferred: at random (7 of one player, 8 of the other in the 15 picks).
  pickAggro(context, boss) {
    const living = livingPlayers(context);
    if (!context.players || !boss || living.length === 0) return;
    boss.combat.targetId = living[Math.floor(this.duoStream("aggro")() * living.length)].id;
  }
  // With two players his magic and ranged attacks hit both, each with his own roll, prayer and poison (OBS: 80 of
  // the 125 autos of the five duo kills put a hitsplat on both, whichever of them he faced).
  autoTargets(context) {
    if (!context.players) return undefined;
    return livingPlayers(context).map((player) => ({ target: player, accuracyRandom: this.duoStream("accuracy", player, this.state.run.accuracyRng) }));
  }
  // WIKI (Yama/Strategies): his melee "will hit everyone within three tiles of his main target".
  meleeTargets(context, boss) {
    if (!context.players) return undefined;
    const target = this.aggroTarget(context, boss);
    if (!target) return [];
    return livingPlayers(context)
      .filter((player) => player === target || chebyshev(player.position, target.position) <= 3)
      .map((player) => ({ target: player, accuracyRandom: this.duoStream("accuracy", player, this.state.run.accuracyRng) }));
  }
  glyphActive(element, tick) {
    return element !== null && tick < this.full.protection[element];
  }
  // The poison of a magic or ranged auto, in every phase (buildYamaAttack; phase 3's through YamaEncounter).
  autoPoison(target) {
    return this.duoStream("poison", target, this.full.random)() < autoPoison.chance ? autoPoison.severity : undefined;
  }
  schedule(tick, effect) {
    this.full.pending.push({ tick, ...effect });
  }
  // A line of the chat box, in the game's colours (OBS: its text); no colour is the plain one.
  say(context, text, color, kind = "game") {
    context.tickEvents.emit({ type: "game_message", kind, segments: [color ? { text, color } : { text }] });
  }
  overhead(context, actorId, overheadText, overheadCycle = 5) {
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId }, overheadText, overheadCycle });
  }
  // A glyph takes a hit: the game's line, and its shield of 0 on the player (OBS: hitsplat type 44; the
  // interface draws "absorb", rendering.js).
  absorb(context, element, player) {
    this.say(context, `The Glyph of ${glyphName[element]} absorbs the damage from the attack.`, glyphColor[element], "spam");
    context.tickEvents.emit({ type: "hitsplat_spawned", targetId: player?.id ?? "player", amount: 0, hitsplatType: "absorb" });
  }
  // Running is off until `untilTick` (a meteor, a stomp), then as the player had it.
  holdRun(player, untilTick) {
    const f = this.mine(player);
    if (f.runWasEnabled === null) f.runWasEnabled = player.isRunEnabled;
    player.isRunEnabled = false;
    f.runOffUntil = Math.max(f.runOffUntil, untilTick);
  }
  visual(context, { animations = [], graphics = [], projectiles = [], sounds: heard }) {
    emitColosseumVisual(context.tickEvents, { animations, graphics, projectiles, ...(heard ? { sounds: heard } : {}) });
  }
  // Sounds with nothing to see: visual() drops an event without an animation, a graphic or a projectile.
  hear(context, heard) {
    context.tickEvents.emit({ type: "colosseum_visual", animations: [], graphics: [], projectiles: [], sounds: structuredClone(heard) });
  }

  // --- The challenge ---------------------------------------------------------
  // A click on "Challenge" (Grid.js asks acceptsInput, then sends the option
  // as a command); the debug action sends the same.
  acceptsInput(input) {
    return input.kind === "npcOption" && input.actorId === throneActorId && input.option === "Challenge" && this.full.phase === "throne";
  }
  executeCommand(command, context) {
    // The click names the kind being played (a contract's own); the debug action names "yama_full".
    if (command.encounter !== yamaFullKind && command.encounter !== this.kind) return undefined;
    const challenge = command.type === "challenge" || (command.type === "npc-option" && command.actorId === throneActorId && command.option === "Challenge");
    const player = context.world.getPlayer();
    if (!challenge || this.full.phase !== "throne" || !player?.alive) return undefined;
    // As with any NPC, the player goes up to him first: the throne is his target to walk to, not to attack (as
    // Zebak's jugs are, toa/zebak/phases.js), and the challenge is made where he can get no nearer (stepChallenge).
    this.full.phase = "approach";
    this.full.challengeTick = context.tick;
    this.full.approachFrom = null;
    player.attackTarget = throneActorId;
    player.attackInteractionActive = false;
    player.manualCastSpell = null;
    return { gameEvents: [] };
  }
  approachRange(targetId) {
    return targetId === throneActorId ? 1 : undefined;
  }
  stepChallenge(context) {
    const f = this.full;
    if (f.phase !== "approach") return;
    const player = context.world.getPlayer();
    // He is there on the tick after he can get no nearer: no open tile next to him is nearer the throne.
    const [x, y] = player.position;
    const fromThrone = (tx, ty) => Math.max(Math.abs(tx - throneTile[0]), Math.abs(ty - throneTile[1]));
    let nearest = true;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (isArenaTileWalkable(x + dx, y + dy) && fromThrone(x + dx, y + dy) < fromThrone(x, y)) nearest = false;
    // A click elsewhere calls it off.
    if (player.attackTarget !== throneActorId) {
      f.phase = "throne";
    } else if (context.tick > f.challengeTick && (nearest || (f.approachFrom && sameTile(f.approachFrom, player.position)))) {
      player.attackTarget = null;
      // He stays where he is: the interface still hands in the tile clicked before (moveDisplacedPlayer).
      this.mine(player).staleTile = this.mine(player).lastTargetTile;
      f.phase = "rising";
      const contractName = this.contractName();
      // OBS (FB): the contract burns up as the throne says "Good luck." (the dialogue before it is left out).
      if (contractName) this.say(context, `The Contract of ${contractName} burns up and Yama breathes a contented sigh...`);
      this.overhead(context, throneActorId, contractName ? "Good luck." : challengeLine);
      this.schedule(context.tick + this.early.lineToThroneSeqTicks, { type: "throneSeq" });
      this.schedule(context.tick + this.early.lineToArrivalTicks, { type: "arrive" });
    } else f.approachFrom = [...player.position];
  }
  arrive(context) {
    const tick = context.tick;
    this.schedule(tick + arrivalToEmptyThroneTicks, { type: "emptyThrone" });
    const boss = createYamaActor({
      position: [...yamaBasePosition],
      hp: this.resolvedConfig.boss.maxHp,
      maxHp: this.resolvedConfig.boss.maxHp,
      openingStyle: this.state.run.openingStyleSeed,
      attackPattern: this.resolvedConfig.attackPattern,
      defenceDrainFloor: 145,
    });
    boss.formulaStats = { ...this.yamaStats("Normal"), demonbaneVulnerability: 1.2 };
    this.yamaActor = boss;
    context.spawnNpc(boss);
    this.visual(context, {
      animations: [{ actorId: yamaActorId, clipId: "arrive", delayCycles: 0 }],
      graphics: [{ spotAnimId: spots.yamaArrive, actorId: yamaActorId, delayCycles: 0 }],
      sounds: sounds.arrive,
    });
    this.schedule(tick + arrivalToGlyphsTicks, { type: "glyphsLight" });
    this.pickAggro(context, boss);
    this.beginPhase("p1", tick + this.early.slotTicks);
  }

  // --- Slots -----------------------------------------------------------------
  beginPhase(phase, firstSlotTick) {
    const f = this.full;
    f.phase = phase;
    f.plan = createSlotPlan(f.majority, f.random);
    f.queue = [{ tick: firstSlotTick, ...f.plan.opening }];
    f.hazards = 0;
    f.windup = null;
    f.pastMark = false;
    f.firstSlotTick = firstSlotTick;
    f.lastPlayerStyle = null; // he comes to melee until the player attacks him from afar (yamaWalk)
    this.refillQueue();
  }
  refillQueue() {
    const f = this.full;
    while (f.queue.length < 4) {
      const start = f.queue[f.queue.length - 1].tick + this.early.slotTicks;
      const first = f.plan.blocks === 0;
      nextSlotBlock(f.plan, this.early.blockAutos).forEach((slot, index) => f.queue.push({ ...slot, tick: start + index * this.early.slotTicks }));
      if (!first) this.scheduleHazard(start);
    }
  }
  scheduleHazard(slotTick) {
    const f = this.full;
    const fire = (f.hazards++ % 2 === 0) === (f.majority === "shadow");
    if (!fire) {
      this.schedule(slotTick - this.early.waveLeadTicks, { type: "waves" });
      return;
    }
    for (const offset of this.early.streakBatches[f.phase]) this.schedule(slotTick - this.early.streakLeadTicks + offset, { type: "streaks" });
  }
  moveNpc(npc, context, mechanics) {
    const f = this.full;
    if (f.phase === "p3") return super.moveNpc(npc, context, mechanics);
    const tick = context.tick;
    // A fire spell walks a tile south a tick, drawn smoothly (fireSpells); it is gone before it would leave y 22.
    const spell = this.allSpells().find((candidate) => candidate.id === npc.id);
    if (spell) return tick - spell.spawnTick >= fireSpells.waitTicks ? [{ npcId: npc.id, path: [[npc.position[0], npc.position[1] - 1]] }] : [];
    if (npc.id !== yamaActorId || !fighting(f.phase) || f.windup || !canNpcActAtTick(npc, tick)) return [];
    // He comes to melee a player who has not attacked him this phase or last attacked him with melee, and walks
    // towards one too far off (yamaWalk).
    const position = context.players ? this.aggroTarget(context, npc)?.position : context.playerPos;
    if (!position) return [];
    const far = getDistanceToFootprint(position[0], position[1], npc.position[0], npc.position[1], yamaSize) > yamaWalk.keepWithinTiles;
    if (!far && f.lastPlayerStyle !== null && f.lastPlayerStyle !== "melee") return [];
    return getBossPursuitMoves(npc, position, this.state.run.pursuitRng, yamaPursuitMovement);
  }
  onPlayerAttackStarted(attack, context) {
    const f = this.full;
    // With two, the style of the one he is after.
    if (attack.targetId === yamaActorId && (!context.players || attack.sourceId === context.world.getNpc(yamaActorId)?.combat.targetId)) f.lastPlayerStyle = attack.attackType;
    // OBS: the Judge's prayers change as the attack starts; the attack was judged unprotected before this
    // (playerAttack/launch.js), so it still lands.
    const judge = this.isJudge(attack.targetId) ? this.judgeHost(attack.targetId)?.judge : null;
    if (!judge || (attack.attackType !== "magic" && attack.attackType !== "melee")) return;
    judge.magicProtection = attack.attackType === "magic";
    const actor = context.world.getNpc(attack.targetId);
    if (actor) actor.overheadPrayers = ["range", judge.magicProtection ? "magic" : "melee"];
  }
  processNpcTick(npc, context, mechanics) {
    if (this.full.phase === "p3") return super.processNpcTick(npc, context, mechanics);
    if (npc.id !== yamaActorId || this.state.lifecycle.defeated) return { environmentalDamages: [] };
    return { environmentalDamages: [], npcAttacks: this.takeTurn(npc, context, mechanics) };
  }
  takeTurn(boss, context, mechanics) {
    const f = this.full;
    const tick = context.tick;
    const state = getYamaState(boss);
    // What the scene animates him by (rendering.js reads the snapshot).
    state.latestAttackKind = null;
    state.latestAttackTick = null;
    const player = this.aggroTarget(context, boss);
    if (!boss.alive || !player?.alive) return [];
    const attacks = [];
    const attackEnvironment = {
      world: context.world,
      config: {
        meleeDamage: earlyAutoDamage, rangedMagicDamage: earlyAutoDamage, meleePrayerReduction: earlyMeleePrayerReduction,
        rangedMagicPrayerReduction: earlyRangedMagicPrayerReduction, wretchedStrength: false, accuracyRandom: this.state.run.accuracyRng,
        autoPoison: () => this.autoPoison(),
      },
    };
    if (f.windup && tick >= f.windup.releaseTick) {
      // WIKI: a glyph also takes the attacks of its element.
      const element = elementOfStyle(f.windup.style);
      for (const target of this.autoTargets(context) ?? [undefined]) {
        if (this.glyphActive(element, tick)) this.absorb(context, element, target?.target);
        else attacks.push(buildYamaAttack(boss, f.windup, { ...attackEnvironment, ...target }));
      }
      f.windup = null;
    }
    const slot = fighting(f.phase) && f.queue[0]?.tick <= tick ? f.queue.shift() : null;
    if (!slot) return attacks;
    // OBS: the slot that sees the mark is an ordinary one; he goes on the next (phaseEndHp).
    if (f.pastMark) {
      this.beginTransition(boss, context);
      return attacks;
    }
    f.pastMark = boss.vitals.hp <= phaseEndHp(boss.vitals.maxHp, this.early.phaseEnds)[f.phase];
    this.refillQueue();
    const play = (clipId, spotAnimId, heard) => this.visual(context, {
      animations: [{ actorId: yamaActorId, clipId, delayCycles: 0 }],
      graphics: [{ spotAnimId, actorId: yamaActorId, delayCycles: 0 }],
      sounds: heard,
    });
    if (slot.kind === "auto") {
      const adjacent = getDistanceToFootprint(player.position[0], player.position[1], boss.position[0], boss.position[1], yamaSize) <= 1;
      if (adjacent && mechanics.yamaMelee) {
        state.latestAttackKind = "melee_crush";
        state.latestAttackTick = tick;
        for (const target of this.meleeTargets(context, boss) ?? [undefined])
          attacks.push(buildYamaAttack(boss, { style: "melee", attackKind: "melee_crush" }, { ...attackEnvironment, ...target }));
      } else if (mechanics.yamaMageRange) {
        const attackKind = getYamaAttackKind(slot.style);
        state.latestAttackKind = attackKind;
        state.latestAttackTick = tick;
        f.windup = { style: slot.style, attackKind, releaseTick: tick + autoWindupTicks };
        boss.combat.lastAttackTick = tick;
        for (const target of this.autoTargets(context) ?? [undefined])
          context.tickEvents.emit({ type: "attack_started", sourceId: boss.id, targetId: target?.target.id ?? "player", style: slot.style, attackKind, impactDelayTicks: autoWindupTicks });
      }
    } else if (slot.kind === "flares") {
      if (mechanics.voidFlares) {
        state.latestAttackKind = "fireball"; // the snap of his fingers, as on a fireball beat of phase 3
        state.latestAttackTick = tick;
        this.hear(context, sounds.snap);
        this.schedule(tick + earlyFlares.spawnTicks, { type: "flares" });
      }
    } else if (mechanics.yamaSpecials) {
      const shadow = slot.element === "shadow";
      if (f.phase === "p1") {
        play("p1special", shadow ? spots.p1ShadowCast : spots.p1FireCast, shadow ? sounds.p1Shadow : sounds.p1Fire);
        this.say(context, shadow ? "Yama launches a shadow-based attack at you." : "Yama conjures a fire-based attack at you.", glyphColor[slot.element]);
        this.schedule(tick + this.early.p1Special.projectileTicks, { type: "p1projectile", element: slot.element });
        this.schedule(tick + this.early.p1Special.impactTicks, { type: "p1impact", element: slot.element });
      } else if (shadow) {
        this.overhead(context, yamaActorId, p2SpecialLines.shadow[Math.floor(f.random() * 3)]);
        play("p2special", spots.stompCast, sounds.stomp);
        this.schedule(tick + this.early.shadowStomp.projectileTicks, { type: "stompProjectile" });
        this.schedule(tick + this.early.shadowStomp.impactTicks, { type: "stompImpact" });
      } else {
        this.overhead(context, yamaActorId, p2SpecialLines.fire[Math.floor(f.random() * 3)]);
        play("p2special", spots.meteorCast, sounds.meteor);
        this.schedule(tick + meteor.markTicks, { type: "meteorMark" });
      }
    }
    return attacks;
  }

  // --- What was set for a tick -------------------------------------------------
  resolveHazards(context, mechanics) {
    const f = this.full;
    // After his death only the throne's effects are left (onNpcDefeated).
    if (this.state.lifecycle.defeated) {
      this.runPending(context, mechanics, []);
      return [];
    }
    // OBS (solo 1, 339): the game's line a tick after the hit that poisons; the engine posts none.
    // ponytail: a line has no reader; with two players each one's poisoning is said to both.
    for (const player of context.players ? livingPlayers(context) : [context.world.getPlayer()]) {
      const poison = player?.poisonState;
      if (poison?.poisonVarp > 0 && poison.startedTick === context.tick - 1) this.say(context, "You have been poisoned!");
    }
    if (f.phase === "p3") return super.resolveHazards(context, mechanics);
    f.tick = context.tick;
    const damages = [];
    for (const player of context.players ?? [context.world.getPlayer()]) {
      const mine = this.mine(player);
      if (mine.runWasEnabled !== null && context.tick >= mine.runOffUntil) this.restoreRun(player);
    }
    this.stepChallenge(context);
    // The glyph under the player first: it takes what lands on this same tick.
    this.stepGlyphs(context, damages);
    this.runPending(context, mechanics, damages);
    if (f.phase === "p3") return damages;
    this.stepStreaks(context, damages);
    for (const player of context.players ? livingPlayers(context) : [undefined]) {
      const [x, y] = player ? player.position : context.playerPos;
      if (mechanics.waves && isPlayerOnYamaWave(x, y, context.tick, this.state.run.waveConfig)) this.waveHit(context, damages, player);
    }
    this.stepFlares(context, damages);
    this.stepJudge(context, damages);
    return damages;
  }
  runPending(context, mechanics, damages) {
    const f = this.full;
    for (let index = 0; index < f.pending.length; ) {
      if (f.pending[index].tick > context.tick) index++;
      else this.runEffect(f.pending.splice(index, 1)[0], context, mechanics, damages);
    }
  }
  // A wave touches the player, in every phase (YamaEncounter.resolveHazards in phase 3). OBS: a Glyph of Shadow
  // takes it; otherwise it turns his protection prayers off for a while (waves), and the offensive ones stay.
  // Nothing happens to a player who sinks out of the arena.
  // `player`: the one it touches, with two (the engine then locks his prayers alone).
  waveHit(context, damages, player) {
    const f = this.full;
    if (f.phase.endsWith("-end")) return;
    if (this.glyphActive("shadow", context.tick)) return this.absorb(context, "shadow", player);
    this.say(context, "You've been injured and can't use protection prayers!", warningColor);
    damages.push({ baseDamage: this.resolvedConfig.waves.damage, attackType: "typeless", source: "Waves", disablesProtectionPrayersForTicks: waves.prayerLockTicks, ...(player ? toPlayer(context, player) : {}) });
  }
  runEffect(effect, context, mechanics, damages) {
    const f = this.full;
    const tick = context.tick;
    const player = context.world.getPlayer();
    const boss = context.world.getNpc(yamaActorId);
    const onPlayer = (target, spotAnimId, extra = {}) => this.visual(context, { graphics: [{ spotAnimId, actorId: target.id, delayCycles: 0, ...extra }] });
    const fromYama = (target, spotAnimId, endDelayCycles, flight) => boss && this.visual(context, {
      projectiles: [{
        spotAnimId, sourcePosition: [boss.position[0] + 2, boss.position[1] + 2],
        target: { kind: "actor", actorId: target.id, size: 1, position: [...target.position] }, startDelayCycles: 0, endDelayCycles, ...flight,
      }],
    });
    // His specials are at both of two players (inferred: they are said "at you" to each, OBS stomp 4 of 4 at both).
    const targets = context.players ? livingPlayers(context) : [player];
    switch (effect.type) {
      case "throneSeq":
        f.flamesLit = true;
        return this.visual(context, {
          animations: [{ actorId: throneActorId, clipId: "challenge", delayCycles: 0, durationCycles: throneChallengeCycles }],
          graphics: [{ spotAnimId: spots.throneChallenge, actorId: throneActorId, delayCycles: 0 }],
          sounds: sounds.challenge,
        });
      case "arrive":
        return this.arrive(context);
      case "emptyThrone": {
        // OBS: the same NPC turns into the empty throne while its sequence goes on (presentation.js draws it again
        // and carries the sequence over to the new model, from the frame it was on).
        const throne = context.world.getNpc(throneActorId);
        if (throne) Object.assign(throne, { npcTypeId: npcTypeIds.throne, untargetable: true, hoverShowsOption: false });
        f.clockStartTick = tick;
        return;
      }
      case "throneBack": {
        const throne = context.world.getNpc(throneActorId);
        if (throne) throne.npcTypeId = npcTypeIds.throneYama;
        this.visual(context, {
          animations: [{ actorId: throneActorId, clipId: "back", delayCycles: 0 }],
          graphics: [{ spotAnimId: spots.throneBack, actorId: throneActorId, delayCycles: 0 }],
        });
        if (this.contractName()) this.say(context, `Contract of ${this.contractName()}, fulfilled.`); // OBS (FB): before the duration
        this.say(context, `Fight duration: ${fightDuration(tick - f.clockStartTick)}.`);
        return;
      }
      case "defeatLine":
        // OBS: 9 ticks after his death (yamaDeath).
        if (context.world.getNpc(throneActorId)) this.overhead(context, throneActorId, yamaDefeatOverheadTexts[Math.floor(f.random() * yamaDefeatOverheadTexts.length)], 7);
        return;
      case "glyphsLight":
        for (const glyph of f.glyphs) Object.assign(glyph, { state: "lit", changedTick: tick, relightTick: null });
        return;
      case "playerAnimation":
        this.animateAll(context, effect.seqId, tick);
        return;
      case "glyphsFade": {
        const lit = f.glyphs.filter((glyph) => glyph.state === "lit");
        for (const glyph of lit) Object.assign(glyph, { state: "fade", changedTick: tick });
        return; // OBS: silent
      }
      case "streaks":
        if (mechanics.fireStreaks) this.lightStreaks(tick);
        return;
      case "waves":
        return this.setWaves(tick, f.random() < 0.5 ? "L" : "R");
      case "p1projectile":
        // OBS: 115 cycles (p1Special.flightCycles), from 2000 high.
        for (const target of targets) fromYama(target, effect.element === "shadow" ? spots.p1ShadowProjectile : spots.p1FireProjectile, this.early.p1Special.flightCycles, { slope: 60, startOffset: 100, startHeight: 2000, endHeight: 0 });
        return;
      case "p1impact":
        for (const target of targets) {
          // OBS: its spot on the player whether it lands or a glyph takes it (solo 1: 3255 on 25, 3258 on 63).
          onPlayer(target, effect.element === "shadow" ? spots.p1ShadowImpact : spots.p1FireImpact);
          if (this.glyphActive(effect.element, tick)) {
            this.absorb(context, effect.element, target);
            continue;
          }
          damages.push({ baseDamage: this.early.p1Special.damage, attackType: "typeless", source: effect.element === "shadow" ? "Yama's shadow" : "Yama's fire", ...toPlayer(context, target) });
          if (effect.element === "shadow") this.drainPrayer(context, this.early.p1Special.shadowPrayerDrain, target);
          else this.schedule(tick + p1Burn.delayTicks, { type: "burn", left: p1Burn.hits, ...(context.players ? { playerId: target.id } : {}) });
        }
        return;
      case "burn": {
        // A transition drops what is left of it (beginTransition). With two players, it burns the one it was set on.
        const target = effect.playerId === undefined ? player : context.world.actors.get(effect.playerId);
        if (!target?.alive) return;
        if (effect.left === p1Burn.hits) {
          this.say(context, "You have been set alight!", glyphColor.fire);
          this.hear(context, sounds.setAlight);
        }
        damages.push({ baseDamage: p1Burn.damage, attackType: "typeless", source: "Burn", hitsplatType: "burn", noBlockAnimation: true, ...toPlayer(context, target) }); // OBS: solo 1, 256, 260, 264: no block
        if (effect.left > 1) this.schedule(tick + p1Burn.intervalTicks, { type: "burn", left: effect.left - 1, ...(effect.playerId === undefined ? {} : { playerId: effect.playerId }) });
        return;
      }
      case "stompProjectile":
        this.say(context, "Yama conjures a shadow-based attack at you.", glyphColor.shadow); // OBS: 2 ticks after the slot
        for (const target of targets) fromYama(target, spots.stompProjectile, 90, { slope: 127, startOffset: 150, startHeight: 10, endHeight: 10 }); // OBS
        return;
      case "stompImpact":
        for (const target of targets) {
          onPlayer(target, spots.stompImpact); // OBS: landing or taken by a glyph (solo 1: 380, 476)
          if (this.glyphActive("shadow", tick)) {
            this.absorb(context, "shadow", target);
            continue;
          }
          this.hear(context, sounds.bound);
          this.say(context, "Yama briefly binds you!");
          damages.push({ baseDamage: this.early.shadowStomp.damage, attackType: "typeless", source: "Shadow Stomp", noBlockAnimation: true, ...toPlayer(context, target) }); // OBS: solo 1, 476: no block (one sample)
          this.mine(target).rootedUntil = tick + this.early.shadowStomp.rootTicks;
          this.holdRun(target, tick + this.early.shadowStomp.runOffTicks);
          this.drainPrayer(context, this.early.shadowStomp.prayerDrain, target);
        }
        return;
      case "meteorMark": {
        this.say(context, "Yama conjures a fire-based attack at you.", glyphColor.fire);
        // WIKI: at his target; with two, a glyph the other takes covers him (Yama/Strategies, phase 2).
        const target = this.aggroTarget(context, boss) ?? player;
        const centre = [...target.position];
        context.spawnNpc(propActor({ id: meteorActorId, npcTypeId: npcTypeIds.meteor, size: 7, position: [centre[0] - 3, centre[1] - 3], tick }));
        this.visual(context, { graphics: [{ spotAnimId: spots.meteorFall, actorId: meteorActorId, delayCycles: 0 }] });
        // WIKI: the target cannot run until it lands.
        const slotTick = tick - meteor.markTicks;
        this.holdRun(target, slotTick + meteor.impactTicks);
        this.schedule(slotTick + meteor.impactTicks, { type: "meteorImpact", centre, ...(context.players ? { targetId: target.id } : {}) });
        this.schedule(slotTick + meteor.goneTicks, { type: "meteorGone" });
        return;
      }
      case "meteorImpact": {
        if (this.glyphActive("fire", tick)) return this.absorb(context, "fire");
        const target = effect.targetId === undefined ? player : context.world.actors.get(effect.targetId);
        if (!target?.alive) return;
        const distance = Math.max(Math.abs(target.position[0] - effect.centre[0]), Math.abs(target.position[1] - effect.centre[1]));
        const damage = meteorDamage(distance);
        if (damage !== 0) damages.push({ baseDamage: damage, attackType: "typeless", source: "Meteor Strike", ...toPlayer(context, target) }); // ponytail: no burn (WIKI: 8)
        return;
      }
      case "meteorGone":
        if (context.world.getNpc(meteorActorId)) context.despawnNpc(meteorActorId);
        return;
      case "flares":
        return this.spawnFlares(context);
      case "teleportJudge":
        return this.arriveAtJudge(context);
      case "shake":
        // inferred: with two, each in his own room.
        for (const target of targets) damages.push({ baseDamage: cavernShake.damage, attackType: "typeless", source: "Cavern", noBlockAnimation: true, ...toPlayer(context, target) }); // OBS: no block, 8 of 8 in the two solo kills
        return;
      case "judgeGone":
        for (const id of [judgeActorId, ...Object.keys(f.duo?.judgeActors ?? {}).filter((id) => id !== judgeActorId), ...this.allSpells().map((spell) => spell.id)]) if (context.world.getNpc(id)) context.despawnNpc(id);
        f.spells = [];
        f.fireballs = [];
        for (const host of Object.values(f.duo?.rooms ?? {})) Object.assign(host, { spells: [], fireballs: [] });
        if (f.duo) f.duo.judgeActors = {};
        // WIKI, OBS: he stands in the middle of the arena again.
        if (boss) {
          boss.position = [...yamaBasePosition];
          boss.previousPosition = [...yamaBasePosition];
        }
        return;
      case "return":
        return this.returnToArena(context);
    }
  }
  // One wave in phase 1, two in phase 2 (wavesPerPhase), each from one side, the sides in turn (shadowWaves.js):
  // the first from `first`, a tick after `tick`.
  setWaves(tick, first) {
    const lines = Array.from({ length: this.early.wavesPerPhase[this.full.phase.slice(0, 2)] }, (_, index) => (index % 2 === 0 ? first : first === "L" ? "R" : "L"));
    const deltas = lines.map((line, index) => index * waves.secondWaveTicks);
    this.state.run.waveConfig = { ...this.state.run.waveConfig, periodTicks: never, deltas, firstCycleDeltas: deltas, lines, startDelay: tick + 1, randomOffsets: false };
  }
  restoreRun(player) {
    const f = this.mine(player);
    if (f.runWasEnabled !== null && player) player.isRunEnabled = f.runWasEnabled;
    f.runWasEnabled = null;
    f.runOffUntil = 0;
  }
  restoreRunOfAll(context) {
    for (const player of context.players ?? [context.world.getPlayer()]) this.restoreRun(player);
  }

  // --- Glyphs ----------------------------------------------------------------
  // A lit glyph is taken by standing on its centre, and lit again 96 ticks later while the phase lasts.
  stepGlyphs(context, damages) {
    const f = this.full;
    const tick = context.tick;
    const boss = context.world.getNpc(yamaActorId);
    for (const element of ["shadow", "fire"])
      if (f.protection[element] === tick) {
        this.say(context, `The Glyph of ${glyphName[element]} fades away.`, warningColor, "spam");
        this.hear(context, sounds.glyphEnds);
      }
    for (const glyph of f.glyphs) {
      if (glyph.state === "fade" && tick > glyph.changedTick) Object.assign(glyph, { state: "dark", changedTick: tick });
      if (glyph.state === "dark" && glyph.relightTick !== null && tick >= glyph.relightTick) Object.assign(glyph, { state: "lit", changedTick: tick, relightTick: null });
      // WIKI (Yama/Strategies): with two, "only one player needs to stand on the glyphs for both to be protected".
      const centre = [glyph.tile[0] + 1, glyph.tile[1] + 1];
      const player = context.players ? livingPlayers(context).find((each) => sameTile(each.position, centre)) : context.world.getPlayer();
      if (glyph.state !== "lit" || !player?.alive || !boss || !sameTile(player.position, centre)) continue;
      Object.assign(glyph, { state: "fade", changedTick: tick, relightTick: tick + this.early.glyphRelightTicks });
      f.protection[glyph.element] = tick + glyphProtectionTicks;
      this.say(context, `You absorb a Glyph of ${glyphName[glyph.element]}.`, glyphColor[glyph.element], "spam");
      const distance = getDistanceToFootprint(player.position[0], player.position[1], boss.position[0], boss.position[1], yamaSize);
      if (glyph.element === "fire") damages.push({ baseDamage: glyphFireDamage(distance), attackType: "typeless", source: "Glyph of Fire", ...toPlayer(context, player) });
      else this.drainPrayer(context, glyphShadowDrain(distance), player);
      this.visual(context, { graphics: [{ spotAnimId: glyph.element === "fire" ? spots.glyphFire : spots.glyphShadow, actorId: player.id, delayCycles: 0 }], sounds: sounds.glyphTaken });
    }
  }

  // A drain of his prayer points. The engine switches prayers off only when its own drain empties them
  // (drainPrayerPoints): one that empties them here switches them off too, as Phosani's yawn does (specials.js).
  drainPrayer(context, amount, player = context.world.getPlayer()) {
    const points = player.prayerState.points;
    const left = Math.max(0, points - amount);
    player.prayerState = { ...player.prayerState, points: left };
    if (points > 0 && left === 0) context.deactivateAllPrayers?.(...(context.players ? [player.id] : []));
  }

  // --- Fire streaks ------------------------------------------------------------
  lightStreaks(tick) {
    const f = this.full;
    const rows = [];
    for (let y = streaks.rows[0]; y <= streaks.rows[1]; y++) {
      let minX = null;
      let maxX = null;
      for (let x = 14; x <= 50; x++) {
        if (!isArenaTileWalkable(x, y)) continue;
        minX ??= x;
        maxX = x;
      }
      if (minX !== null && maxX > minX) rows.push({ y, minX, maxX });
    }
    // A seeded draw of `count` rows.
    const draw = (count) => {
      const left = [...rows];
      const drawn = [];
      while (drawn.length < count && left.length > 0) drawn.push(left.splice(Math.floor(f.random() * left.length), 1)[0]);
      return drawn;
    };
    // One streak a row, from a side drawn for it.
    const [least, most] = this.early.streakCount[f.phase.slice(0, 2)];
    for (const row of draw(least + Math.floor(f.random() * (most - least + 1)))) {
      const west = f.random() < 0.5;
      f.streaks.push({ startTick: tick, y: row.y, from: west ? row.minX : row.maxX, to: west ? row.maxX : row.minX });
    }
  }
  stepStreaks(context, damages) {
    const f = this.full;
    const tick = context.tick;
    const graphics = [];
    const players = context.players ? livingPlayers(context) : [{ position: context.playerPos }];
    const hit = new Set();
    f.streaks = f.streaks.filter((streak) => {
      const tiles = streakTiles(streak, tick);
      // OBS: the graphic of a tile, half a tick after the one before it; the first step's single tile a tick in (streaks).
      const firstStep = tick - streak.startTick === streaks.warningTicks;
      tiles.forEach((position, index) => graphics.push({ spotAnimId: spots.streak, position, delayCycles: firstStep ? 30 : 15 * (index + 1) }));
      for (const player of players) if (!isStreakWarning(streak, tick) && tiles.some((tile) => sameTile(tile, player.position))) hit.add(player);
      return tiles.length > 0;
    });
    const moving = f.streaks.some((streak) => !isStreakWarning(streak, tick));
    this.visual(context, { graphics, sounds: moving ? sounds.streak : undefined });
    // OBS: a Glyph of Fire takes it (duo 191, 1591).
    if (hit.size > 0 && f.phase.endsWith("-end")) return; // nothing happens to a player who sinks out of the arena
    for (const player of hit) {
      const target = player.id === undefined ? undefined : player;
      if (this.glyphActive("fire", tick)) this.absorb(context, "fire", target);
      else if (tick >= this.mine(target).rootedUntil) {
        damages.push({ baseDamage: this.early.streakHit.damage, attackType: "typeless", source: "Fire streak", ...(target ? toPlayer(context, target) : {}) });
        this.mine(target).rootedUntil = tick + this.early.streakHit.rootTicks;
      }
    }
  }

  // --- Void flares -------------------------------------------------------------
  // One of shadow and one of fire; a glyph of its element takes a flare's blast.
  spawnFlares(context) {
    const f = this.full;
    const tick = context.tick;
    // One tile of each pair (earlyFlares), and which element gets which drawn too.
    const tiles = earlyFlares.tilePairs.map((pair) => {
      const open = pair.filter((tile) => (context.players ? !livingPlayers(context).some((player) => sameTile(tile, player.position)) : !sameTile(tile, context.playerPos)));
      return open[Math.floor(f.random() * open.length)];
    });
    if (f.random() < 0.5) tiles.reverse();
    for (const variant of ["shadow", "fire"]) {
      const position = tiles.shift();
      const event = this.voidFlareCoordinator.spawnFlareAt(this.state.voidFlares, context, { position: [...position], hp: earlyFlares.hp, variant });
      context.tickEvents.emit(event);
      const flare = context.world.getNpc(event.flareId);
      // It goes off `chargeTicks` after it appears and its blast lands a tick later (voidFlares.js); the timer
      // over it ends `despawnTimerLeadTicks` before `despawnTick`, the blast.
      const explodeTick = tick + earlyFlares.chargeTicks;
      flare.despawnTick = explodeTick;
      flare.despawnTimerLeadTicks = earlyFlares.timerLeadTicks;
      voidFlareNpcDefinition.getState(flare).explodeTick = explodeTick;
    }
  }
  stepFlares(context, damages) {
    const f = this.full;
    const tick = context.tick;
    const players = livingPlayers(context);
    if (players.length === 0) return;
    const exploding = [];
    for (const npc of context.world.getNpcs()) {
      const state = voidFlareNpcDefinition.getState(npc);
      if (state && npc.alive && state.lifecycle === "charging" && tick >= state.explodeTick) exploding.push(state.variant);
    }
    const definitionContext = this.buildNpcDefinitionContext(context);
    for (const npc of context.world.getNpcs()) damages.push(...this.npcDefinitions.resolveLocalEffects(npc, definitionContext));
    // The flares' definition leaves its blasts here on the blast tick, in the order they went off: a glyph
    // takes one now, one that lands hits a tick later (earlyFlares).
    this.state.voidFlares.pendingImpacts.splice(0).forEach((impact, index) => {
      const variant = exploding[index] ?? "shadow";
      for (const player of players) this.visual(context, { graphics: [{ spotAnimId: variant === "fire" ? spots.flareHitFire : spots.flareHitShadow, actorId: player.id, delayCycles: 30 }] });
      if (this.glyphActive(variant, tick)) for (const player of players) this.absorb(context, variant, player);
      else f.flareImpacts.push(impact);
    });
    // A blast hits every player; it heals him once (inferred).
    f.flareImpacts = f.flareImpacts.filter((impact) => {
      if (impact.impactTick > tick) return true;
      for (const player of players) damages.push({ baseDamage: impact.damage, attackType: "typeless", source: "VoidFlare", ...toPlayer(context, player) });
      healNpc(context.world.getNpc(yamaActorId), getExplosionHeal(impact.damage), context.tickEvents);
      return false;
    });
  }

  // --- To the Judge and back -------------------------------------------------
  beginTransition(boss, context) {
    const f = this.full;
    const tick = context.tick;
    f.phase = `${f.phase}-end`;
    f.queue = [];
    f.windup = null;
    // What he had begun is dropped, the streaks and waves on their way stay.
    f.pending = f.pending.filter((effect) => effect.type === "streaks" || effect.type === "waves" || effect.type === "meteorGone");
    this.restoreRunOfAll(context);
    for (const glyph of f.glyphs) glyph.relightTick = null;
    boss.untargetable = true;
    // WIKI: the flares go without a blast.
    for (const npc of context.world.getNpcs()) if (voidFlareNpcDefinition.isActor(npc)) destroyVoidFlare(npc, { tick, tickEvents: context.tickEvents });
    this.visual(context, {
      animations: [{ actorId: yamaActorId, clipId: "begone", delayCycles: 0 }],
      graphics: [{ spotAnimId: spots.yamaBegone, actorId: yamaActorId, delayCycles: 0 }, ...this.playerIds(context).map((actorId) => ({ spotAnimId: spots.playerBegone, actorId, delayCycles: 0 }))],
      sounds: sounds.begone,
    });
    this.overhead(context, yamaActorId, ["Begone", "Enough.", "You bore me."][Math.floor(f.random() * 3)]); // OBS: one of the three
    this.schedule(tick + glyphFadeTicks, { type: "glyphsFade" });
    this.schedule(tick + glyphFadeTicks, { type: "playerAnimation", seqId: playerSeqs.sink });
    this.schedule(tick + transitionTeleportTicks, { type: "teleportJudge" });
  }
  arriveAtJudge(context) {
    const f = this.full;
    const tick = context.tick;
    f.phase = f.phase === "p1-end" ? "judge1" : "judge2";
    f.pending = [];
    f.streaks = [];
    f.flareImpacts = [];
    for (const player of context.players ?? [undefined]) this.mine(player).rootedUntil = 0;
    this.restoreRunOfAll(context);
    this.state.run.waveConfig = { ...this.state.run.waveConfig, startDelay: never };
    if (context.world.getNpc(meteorActorId)) context.despawnNpc(meteorActorId);
    // Each player to his own room (duoRoomOffsetX); a dead one stays where he fell.
    const rooms = this.judgeRooms(context).filter((room) => !context.players || room.player?.alive);
    for (const room of rooms) context.teleportPlayer([judgeArrivalTile[0] + room.offset, judgeArrivalTile[1]], north, ...this.idArgument(context, room.player));
    f.judgeRiseUntil = tick + judgeRiseTicks;
    this.animateAll(context, playerSeqs.rise, tick);
    this.visual(context, { graphics: this.playerIds(context).map((actorId) => ({ spotAnimId: spots.playerTeleport, actorId, delayCycles: 0, height: 638 })), sounds: sounds.teleport }); // OBS: the height
    for (const room of rooms) {
      const actor = propActor({
        id: room.actorId, npcTypeId: npcTypeIds.judge, size: 3, position: [judgeTile[0] + room.offset, judgeTile[1]], tick, hp: 400, // TABLE; WIKI: 400
        extra: {
          untargetable: false, blocksNpcMovement: true, passThruNpcs: false, overheadPrayers: ["range", "melee"],
          // WIKI: "Attacks made on the judge always land as both successful and maximum hits."
          formulaStats: { ...getMonsterFormulaStats(npcTypeIds.judge), alwaysMaximumPlayerHit: true, alwaysAccuratePlayerHit: true },
        },
      });
      context.spawnNpc(actor);
      room.host.judge = { nextAttackTick: tick + this.early.judgeTiming.firstAttackTicks, attacks: 0, magicProtection: false };
      if (context.players) this.duo().judgeActors[room.actorId] = actor;
    }
  }
  // The Judge's rooms, one a player: slot 0's (and a solo run's) is the solo fight's, its Judge, spells and fireballs
  // on this.full; another player's is the same room 50 tiles east (duoRoomOffsetX), its own in this.full.duo.rooms,
  // with streams of its own for the Judge's lanes and fireball tiles.
  judgeRooms(context) {
    const f = this.full;
    const first = { player: context.players ? context.world.actors.get("player") : context.world.getPlayer(), host: f, actorId: judgeActorId, offset: 0, lanes: f.random, tiles: f.random };
    if (!context.players) return [first];
    return [
      first,
      ...context.players
        .filter((player) => player.id !== "player")
        .map((player) => ({
          player,
          host: (this.duo().rooms[player.id] ??= { actorId: this.judgeIdOf(player), judge: null, spells: [], fireballs: [] }),
          actorId: this.judgeIdOf(player),
          offset: this.roomOffset(player),
          lanes: this.duoStream("lanes", player, f.random),
          tiles: this.duoStream("judgeTiles", player, f.random),
        })),
    ];
  }
  roomOffset(player) {
    return !player || player.id === "player" ? 0 : duoRoomOffsetX * slotOf(player.id);
  }
  judgeIdOf(player) {
    return !player || player.id === "player" ? judgeActorId : `${judgeActorId}:${slotOf(player.id)}`;
  }
  isJudge(actorId) {
    return actorId === judgeActorId || (typeof actorId === "string" && actorId.startsWith(`${judgeActorId}:`));
  }
  // Where a Judge's state is: slot 0's on this.full, another's in his room.
  judgeHost(actorId) {
    return actorId === judgeActorId ? this.full : Object.values(this.full.duo?.rooms ?? {}).find((host) => host.actorId === actorId);
  }
  allSpells() {
    return [...this.full.spells, ...Object.values(this.full.duo?.rooms ?? {}).flatMap((host) => host.spells)];
  }
  // Phase 3's bursts with two players: each has his own (WIKI, Yama/Strategies: "Each crash is individual to the
  // player themselves"; the owner's account: seen by him and dealt to him alone), centred on him (OBS: 42 of the
  // 43 bursts the recording's client saw were on its own player's tile), with his side's angles
  // (fireballAnglesByDuoSide: slot 0 "player1", slot 1 "player2"). Alone, the fight's own.
  fireballSlots(context) {
    if (!context.players) return super.fireballSlots(context);
    return livingPlayers(context).map((player) => ({ owner: player, fireballs: this.fireballStateOf(context, player) }));
  }
  fireballStateOf(context, player) {
    if (!context.players || !player) return this.state.fireballs;
    if (player.id === "player") {
      this.state.fireballs.side ??= "player1";
      return this.state.fireballs;
    }
    return (this.duo().fireballs[player.id] ??= { ...createFireballState(this.state.fireballs.seed), side: `player${slotOf(player.id) + 1}` });
  }
  fireballStateList() {
    return [this.state.fireballs, ...Object.values(this.full?.duo?.fireballs ?? {})];
  }
  // With two players, every player's bursts, each marked with whose it is (the scene draws its own player's).
  buildFireballVisuals(request) {
    const visuals = super.buildFireballVisuals(request);
    const others = Object.entries(this.full?.duo?.fireballs ?? {});
    if (!this.full?.duo) return visuals;
    const options = { tick: request.tick, defeated: this.state.lifecycle.defeated, mechanics: request.mechanics };
    const fireballStates = [
      ...visuals.fireballStates.map((state) => ({ ...state, ownerId: "player" })),
      ...others.flatMap(([ownerId, fireballs]) => this.fireballRuntime.buildVisuals(fireballs, options).fireballStates.map((state) => ({ ...state, ownerId }))),
    ];
    return { fireballState: fireballStates[0] ?? visuals.fireballState, fireballStates };
  }
  // The player's id last, for the engine's hooks, with two players; nothing in a solo run.
  idArgument(context, player) {
    return context.players && player ? [player.id] : [];
  }
  // OBS (three visits added up): the two Judges of a duo have one pool of hitpoints, 400 between them (212 + 188,
  // 224 + 176, 224 + 176): a hit on one takes as much from the other.
  shareJudgeDamage(target, damage) {
    const actors = this.full.duo?.judgeActors;
    if (!actors) return;
    const dealt = Math.min(damage, target.vitals.hp);
    for (const actor of Object.values(actors)) {
      if (actor === target || !actor.alive) continue;
      actor.vitals.hp = Math.max(0, actor.vitals.hp - dealt);
      if (actor.vitals.hp === 0) actor.untargetable = true;
    }
  }
  stepJudge(context, damages) {
    // inferred: the cavern shakes on the attacks of one Judge, for both rooms (it hits each player, runEffect "shake").
    let shakes = true;
    for (const room of this.judgeRooms(context)) {
      if (!room.host.judge || !room.player?.alive) continue;
      this.stepJudgeRoom(context, damages, room, shakes);
      shakes = false;
    }
  }
  stepJudgeRoom(context, damages, room, shakes) {
    const f = this.full;
    const host = room.host;
    const judge = host.judge;
    const tick = context.tick;
    const player = room.player;
    // The spells walk south in their turns (moveNpc). Here, before anyone moves, the tiles are those the last tick
    // ended on: one that ended on the player's tile, or passed him, burns him now and walks on (fireSpells).
    host.spells = host.spells.filter((spell) => {
      if (tick - spell.spawnTick >= fireSpells.lifeTicks) {
        context.despawnNpc(spell.id);
        return false;
      }
      const actor = context.world.getNpc(spell.id);
      const met = sameTile(player.position, actor.position) || (sameTile(player.position, actor.previousPosition) && sameTile(player.previousPosition, actor.position)); // inferred: passing him
      // inferred: once a spell, and no prayer answers it (the recording's players prayed none).
      if (met && !spell.spent) {
        spell.spent = true;
        damages.push({ baseDamage: fireSpells.damage, attackType: "typeless", source: "Fire spell", ...toPlayer(context, player) });
        this.visual(context, { graphics: [{ spotAnimId: spots.fireSpellHit, actorId: player.id, delayCycles: 0 }] });
      }
      return true;
    });
    host.fireballs = host.fireballs.filter((fireball) => {
      if (fireball.landTick > tick) return true;
      if (sameTile(player.position, fireball.tile)) damages.push({ baseDamage: this.early.judgeFireball.damage, attackType: "typeless", source: "Judge of Yama", ...toPlayer(context, player) }); // ponytail: one under the Judge does not hurt him (WIKI: 13 to 18)
      return false;
    });
    const actor = context.world.getNpc(room.actorId);
    if (actor?.alive) faceActorToward(actor, player); // OBS: he turns to the player every tick (29 and 36 facings, solo 1 and 2)
    if (!actor?.alive || tick < judge.nextAttackTick) return;
    judge.attacks += 1;
    const animations = [{ actorId: room.actorId, clipId: "attack", delayCycles: 0 }];
    // The player's tile is still the one the last tick ended on (judgeTiming, judgeFireball).
    if (judge.attacks > this.early.judgeTiming.spellAttacks && player.position[1] >= judgeFireball.fromY) {
      const tiles = this.judgeFireballTiles(player.position, room);
      for (const tile of tiles) host.fireballs.push({ tile, landTick: tick + judgeFireball.flightTicks });
      const source = [judgeFireball.source[0] + room.offset, judgeFireball.source[1]];
      this.visual(context, {
        animations,
        graphics: tiles.flatMap((tile) => [{ spotAnimId: spots.judgeFireballMark, position: tile, delayCycles: 30 }, { spotAnimId: spots.judgeFireballLanding, position: tile, delayCycles: 120 }]), // OBS
        projectiles: tiles.map((tile) => ({ spotAnimId: spots.judgeFireball, sourcePosition: source, target: { kind: "tile", position: tile }, startDelayCycles: 0, endDelayCycles: 120, slope: 30, startOffset: 128, startHeight: 345, endHeight: 0 })), // OBS
        sounds: sounds.judgeFireball,
      });
      judge.nextAttackTick = tick + this.early.judgeTiming.fireballGapTicks;
    } else {
      const lanes = new Set(Array.from({ length: this.early.judgeTiming.lanesPerAttack }, () => fireSpells.lanes[Math.floor(room.lanes() * fireSpells.lanes.length)]));
      for (const x of lanes) {
        const id = `yama-fire-spell-${f.spellCount++}`;
        context.spawnNpc(propActor({ id, npcTypeId: npcTypeIds.fireSpell, size: 1, position: [x + room.offset, fireSpells.startY], tick })); // ponytail: cannot be put out with a water spell
        host.spells.push({ id, spawnTick: tick });
      }
      this.visual(context, { animations });
      judge.nextAttackTick = tick + this.early.judgeTiming.spellGapTicks;
    }
    if (shakes && cavernShake.attacks.includes(judge.attacks)) {
      this.schedule(tick + cavernShake.delayTicks, { type: "shake" });
      this.hear(context, sounds.cavernShake);
    }
  }
  // The tiles of one fireball attack: the player's, then under a contract (judgeFireball.perAttack) one drawn
  // within 2 tiles of it on his platform, not his own (OBS, FB); on the last stone, his tile again. `room`: the
  // room's offset and stream (judgeRooms); none, slot 0's.
  judgeFireballTiles(position, room = { offset: 0, tiles: this.full.random }) {
    const onPlatform = (tile) => inRect([tile[0] - room.offset, tile[1]], judgePlatform);
    const tiles = [[...position]];
    while (tiles.length < this.early.judgeFireball.perAttack) {
      if (!onPlatform(position)) {
        tiles.push([...position]);
        continue;
      }
      const tile = [position[0] + Math.floor(room.tiles() * 5) - 2, position[1] + Math.floor(room.tiles() * 5) - 2];
      if (onPlatform(tile) && !tiles.some((other) => sameTile(other, tile))) tiles.push(tile);
    }
    return tiles;
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    const f = this.full;
    if (defeat.npcId === yamaActorId && !this.state.lifecycle.defeated) {
      super.onNpcDefeated(defeat, context, completionOwnership);
      // After his death only the throne's effects run (resolveHazards), until the run is won (yamaDeath). The
      // scene's corpse goes by `decisiveTick` (rendering.js, deathRetentionTicks), not by this.
      const outcome = this.state.lifecycle.outcome;
      if (outcome.phase === "resolving") outcome.completionTick = defeat.tick + yamaDeath.completionTicks;
      f.pending = [];
      f.flamesLit = false; // OBS: the flames go out on his death (solo 1, 729)
      this.hear(context, sounds.yamaDies);
      this.schedule(defeat.tick + yamaDeath.throneTicks, { type: "throneBack" });
      this.schedule(defeat.tick + yamaDeath.lineTicks, { type: "defeatLine" });
      return;
    }
    if (!this.isJudge(defeat.npcId)) return super.onNpcDefeated(defeat, context, completionOwnership);
    if (!f.phase.startsWith("judge") || f.phase.endsWith("-end")) return;
    // The pool is empty (shareJudgeDamage): the other room's Judge goes too (inferred: at once; neither player sees
    // the other's room).
    for (const id of Object.keys(f.duo?.judgeActors ?? {})) if (id !== defeat.npcId && context.world.getNpc(id)) context.despawnNpc(id);
    f.phase = `${f.phase}-end`;
    f.pending = [];
    this.hear(context, sounds.judgeDies);
    // OBS (solo 1, 549): the player's sink shows 3274 90 cycles after the death (its 10243 is in judgeDies).
    this.visual(context, { graphics: this.playerIds(context).map((actorId) => ({ spotAnimId: spots.playerBegone, actorId, delayCycles: 90 })) });
    this.schedule(defeat.tick + judgeDeath.goneTicks, { type: "judgeGone" });
    this.schedule(defeat.tick + judgeDeath.sinkTicks, { type: "playerAnimation", seqId: playerSeqs.sink });
    this.schedule(defeat.tick + judgeDeath.returnTicks, { type: "return" });
  }
  // The throne NPC says it, later (the "defeatLine" effect).
  emitDefeatLine() {}
  returnToArena(context) {
    const f = this.full;
    const tick = context.tick;
    const boss = context.world.getNpc(yamaActorId);
    const second = f.phase === "judge2-end";
    f.judge = null;
    for (const host of Object.values(f.duo?.rooms ?? {})) host.judge = null;
    boss.untargetable = false;
    // OBS: each lands on a tile of his own (returnTiles), slot 0's drawn first.
    for (const room of this.judgeRooms(context)) {
      if (context.players && !room.player?.alive) continue;
      const random = room.offset === 0 ? f.random : this.duoStream("returnTile", room.player, f.random);
      context.teleportPlayer(returnTiles[Math.floor(random() * returnTiles.length)], north, ...this.idArgument(context, room.player));
    }
    this.animateAll(context, playerSeqs.rise, tick);
    this.visual(context, { graphics: this.playerIds(context).map((actorId) => ({ spotAnimId: spots.playerTeleport, actorId, delayCycles: 0, height: 638 })), sounds: sounds.teleport });
    this.pickAggro(context, boss);
    if (second) return this.startPhase3(boss, tick);
    this.schedule(tick + judgeDeath.glyphTicks - judgeDeath.returnTicks, { type: "glyphsLight" });
    this.beginPhase("p2", tick + judgeDeath.firstSlotTicks - judgeDeath.returnTicks);
  }
  // Phase 3 is YamaEncounter's, with its clocks set to now: his first beat, a
  // burst of fireballs, is 15 ticks after the Judge's death (judgeDeath), and
  // the waves keep their place after it (inferred).
  startPhase3(boss, tick) {
    const f = this.full;
    f.phase = "p3";
    f.pending = [];
    // OBS (both solo kills, J the Judge's death: first burst's markers J+17, first auto J+22): the clock a tick
    // before his first action, as autos launch the tick after their beat; the snap of that first burst is
    // shown at J+15, a tick after its beat (processPostTick).
    this.setUpPhase3(tick + judgeDeath.firstSlotTicks - judgeDeath.returnTicks - 1);
    this.setUpPhase3Boss(boss);
  }
  // Phase 3's clocks from its first beat: the beats, the waves (they keep their place after it), the flares' blast.
  setUpPhase3(beatStartTick) {
    this.resolvedConfig.attackPattern.beatStartTick = beatStartTick;
    this.flareHealsOnImpact = false; // no glyphs now: a blast heals him as it goes off
    this.state.run.waveConfig = {
      ...this.resolvedConfig.waves, seed: mixSeed(this.state.run.encounterSeed, 1463899717),
      startDelay: beatStartTick - this.p3BeatStartTick + this.resolvedConfig.waves.startDelay,
    };
    // Phase 3's blast: a range alone, or a contract's { atZeroHp, perRemainingHp } (contracts.js).
    const p3 = this.p3FlareExplosion;
    Object.assign(this.flareExplosion, Array.isArray(p3) ? { atZeroHp: [...p3], perRemainingHp: 0 } : structuredClone(p3));
  }
  // Him in phase 3: its stats, and its attacks from the first (a run that takes over: `autos` made, one winding up).
  setUpPhase3Boss(boss, { autos = 0, windup = null } = {}) {
    boss.formulaStats = { ...this.yamaStats("Phase 3"), demonbaneVulnerability: 1.2 };
    const state = getYamaState(boss);
    Object.assign(state, {
      attackPolicy: createYamaAttackPolicyState(state.openingStyle, this.resolvedConfig.attackPattern),
      queuedAttack: null, windup: windup && { ...windup }, latestAttackKind: null, latestAttackTick: null, alternatingAttackCount: autos, didPlanMelee: false,
    });
  }

  // --- The player's feet -------------------------------------------------------
  // Held by a streak or a stomp; on the Judge's side, from stone to stone.
  moveDisplacedPlayer(player, targetTile, place) {
    const f = this.full;
    const mine = this.mine(player);
    const hold = () => {
      player.previousPosition = [...player.position];
      player.movementPath = [];
      player.isMoving = false;
      player.isRunning = false;
      return false;
    };
    // The tile clicked before the challenge is not walked to while the interface still hands it in; another is.
    if (!mine.staleTile || !targetTile || !sameTile(targetTile, mine.staleTile)) mine.staleTile = null;
    else if (!player.attackTarget) return hold();
    mine.lastTargetTile = targetTile ? [...targetTile] : null;
    if (f.phase !== "p3" && f.tick < mine.rootedUntil) return hold();
    // His room is his slot's (duoRoomOffsetX); the stones and platforms below are those of slot 0's.
    const offset = this.roomOffset(player);
    const local = (tile) => [tile[0] - offset, tile[1]];
    const judgeSide = (x) => (offset === 0 ? x < 14 : x >= offset && x - offset < 14);
    const onJudgeSide = judgeSide(player.position[0]);
    // A tile clicked on the other side (the interface keeps the last click over a teleport) is not walked to.
    const target = player.attackTarget === this.judgeIdOf(player) ? [judgeTile[0] + offset, judgeTile[1]] : targetTile;
    if (!target || judgeSide(target[0]) !== onJudgeSide) return player.attackTarget ? undefined : hold();
    if (!onJudgeSide) return undefined;
    if (f.tick < f.judgeRiseUntil) return hold();
    // A clicked stone in reach: he jumps onto it (stoneJump). Otherwise he walks on his own platform, or off the
    // first or last stone onto the one beside it (landOf); the lava, a stone out of reach, or the Judge from the
    // stones keep him where he is (he still attacks what is in range).
    const stone = player.attackTarget ? null : stoneJump(local(player.position), local(target));
    if (!stone) return landOf(local(player.position)) !== null && landOf(local(player.position)) === landOf(local(target)) ? undefined : hold();
    const next = [stone[0] + offset, stone[1]];
    const [dx, dy] = [next[0] - player.position[0], next[1] - player.position[1]];
    // OBS (solo 1, ticks 274-279): he turns to the stone he jumps to (o 1024, then towards 919 for [7, 31] to
    // [6, 34]): the angle of the jump, 0 south, 512 west, 1024 north.
    place(next, Math.round((Math.atan2(-dx, -dy) * 1024) / Math.PI) & 2047);
    // The scene restarts 12196 on every jump (presentation.js plays it once for each tick) and draws the jump as a
    // forced move (getSnapshot, forcedMoveCycles).
    mine.playerAnimation = { seqId: playerSeqs.jump, tick: f.tick };
    return true;
  }
  processPostTick(context, mechanics) {
    // With two players, the tick each one is first dead after (the scene draws his death from it, a replay's frame
    // as the live one). ponytail: one killed by this tick's own post-tick damage is counted a tick late.
    if (context.players) for (const player of context.players) if (!player.alive) (this.duo().deaths ??= {})[player.id] ??= context.tick;
    if (this.full.phase === "p3") {
      // OBS (3 of 3): from his second cycle on, beat 3 is an attack and a burst ("overlay", beatClock.js); beats 0
      // and 7 stay bursts alone.
      const pattern = this.resolvedConfig.attackPattern;
      if (context.tick === pattern.beatStartTick + pattern.beatsPerCycle * pattern.beatIntervalTicks)
        pattern.snapFireballBeats = this.p3SnapFireballBeats.filter((beat) => beat !== 3);
      const result = super.processPostTick(context, mechanics);
      // A snap burst began (a fireball beat without an auto): his 12144 without a spot, shown a tick after the
      // beat as his autos are (startPhase3), with its sound.
      const boss = context.world.getNpc(yamaActorId);
      const state = boss && getYamaState(boss);
      if (state?.latestAttackKind === "fireball" && state.latestAttackTick === context.tick) {
        Object.assign(state, { latestAttackKind: null, latestAttackTick: null });
        this.full.snapTick = context.tick + 1;
      } else if (state && this.full.snapTick === context.tick && state.latestAttackKind === null) {
        Object.assign(state, { latestAttackKind: "fireball", latestAttackTick: context.tick });
        this.hear(context, sounds.snap);
      }
      return result;
    }
    if (mechanics.waves && !this.state.lifecycle.defeated) this.emitWaveActivated(context);
    for (const player of context.players ?? [undefined]) {
      const animation = this.mine(player).playerAnimation;
      if (animation?.seqId === playerSeqs.jump && animation.tick === context.tick) this.hear(context, sounds.jump);
    }
    return [];
  }
  // The waves' event (YamaEncounter), with the number of waves that have a tile within `waveSoundTiles` of the
  // player: the presentation plays a wave sound for each (OBS: none from 6 tiles on). In every phase.
  emitWaveActivated(context) {
    const [x, y] = context.playerPos;
    const r = waveSoundTiles;
    const nearWaves = new Set(getYamaWaveTiles(context.tick, x - r, x + r, y - r, y + r, this.state.run.waveConfig).map((tile) => tile.waveIndex)).size;
    super.emitWaveActivated({ ...context, tickEvents: { emit: (event) => context.tickEvents.emit({ ...event, nearWaves }) } });
  }
  getSnapshot(request) {
    const snapshot = super.getSnapshot(request);
    const f = this.full;
    return {
      ...snapshot,
      state: {
        ...snapshot.state,
        phase: f.phase,
        glyphs: f.glyphs.map((glyph) => ({ ...glyph })),
        glyphProtection: { ...f.protection },
        playerAnimation: f.playerAnimation,
        // With two players, every other one's (the scene draws slot 0's from playerAnimation).
        ...(f.duo ? { otherPlayerAnimations: Object.fromEntries(Object.entries(f.duo.players).map(([id, mine]) => [id, mine.playerAnimation])) } : {}),
        // With two players, the others as the scene draws them (presentation.js): where each stands and walks,
        // his look; every player, the scene leaves out its own (presentation.js).
        ...(request.world?.getPlayers().length > 1
          ? {
              otherPlayers: request.world
                .getPlayers()
                .map((player) => ({ id: player.id, alive: player.alive, position: [...player.position], movementPath: player.movementPath.map((tile) => [...tile]), isRunning: player.isRunning, facing: player.facing, equipment: { ...player.equipment }, hp: player.vitals.hp, maxHp: player.vitals.maxHp, activePrayer: player.activePrayer, ...(player.alive ? {} : { deathTick: f.duo?.deaths?.[player.id] ?? f.tick }) })),
            }
          : {}),
        // OBS (solo 1, ticks 274-279, cycles 29320-29469): the drawn model covers a jump of 2 or 3 tiles in the 30
        // client cycles of the jump's tick, in the stand pose under 12196. Read by the scene's path follower
        // (rendering.js, PlayerVisualTracker); null on every other tick.
        forcedMoveCycles: f.playerAnimation?.seqId === playerSeqs.jump && f.playerAnimation.tick === f.tick ? jumpMove.cycles : null,
        forcedMoveSteps: jumpMoveSteps, // the cycles the drawn place changes on (jumpMove)
        flamesLit: f.flamesLit,
        // The flares of shadow, which the scene draws blue (presentation.js); the others are the cache's red.
        shadowFlareIds: request.world ? request.world.getNpcs().filter((npc) => voidFlareNpcDefinition.getState(npc)?.variant === "shadow").map((npc) => npc.id) : [],
      },
    };
  }
  // The ids of the players a graphic is put on: "player" alone in a solo run.
  playerIds(context) {
    return context.players ? context.players.map((player) => player.id) : ["player"];
  }
  getAutoMarkers() {
    const labels = { p1: "Phase 1", judge1: "Judge of Yama", p2: "Phase 2", judge2: "Judge of Yama (second)", p3: "Phase 3" };
    const label = labels[this.full.phase];
    return label ? [{ id: this.full.phase, label }] : [];
  }
}

// The kind of the whole fight under a contract: "yama_full_forfeit_breath" and so on.
export const yamaFullKindOf = (contract) => (contract.contractId === null ? yamaFullKind : `${yamaFullKind}_${contract.contractId}`);
// A contract's own numbers before phase 3; the others have contractEarlyFight.
const contractEarlyFights = { forfeit_breath: forfeitBreathEarlyFight };
export function buildYamaFullControls(contract = noContract) {
  const baseControls = buildYamaControls(contract);
  return {
    ...baseControls,
    defaultMechanicsConfig: { ...baseControls.defaultMechanicsConfig, yamaSpecials: true, fireStreaks: true },
    mechanicsToggles: [
      ...baseControls.mechanicsToggles.filter(({ key }) => key !== "yamaStartGlyphs"),
      { key: "yamaSpecials", label: "Specials (Phases 1-2)" },
      { key: "fireStreaks", label: "Fire Streaks" },
    ],
    // Phase 3's debug actions are commands of the kind "yama_p3".
    debugActions: [{ command: challengeCommand, label: "Challenge Yama" }],
  };
}
export const yamaFullControls = buildYamaFullControls();
