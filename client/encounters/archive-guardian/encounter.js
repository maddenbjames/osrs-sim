// The Archive Guardian (https://oldschool.runescape.wiki/w/Archive_Guardian),
// the first boss of The Fractured Archive raid ("TFA"), in its chamber. Solo:
// the wiki's team scale 1, a shield of 550 and 1,100 hitpoints.
//
// Touched, it wakes, and five ticks later it flies:
// - Flying, its shield takes the damage. Every 5 ticks it throws rocks at the
//   player (up to 50; Protect from Missiles lets a fifth through), or, when he
//   stood under it the tick before, most often slams instead (up to 50 a tick on
//   to a player under it then, 27 through Protect from Melee: the tank who steps
//   out at once takes nothing), or, every few attacks, sows two
//   mushrooms that burst when the player comes beside them (10 and poison to a
//   player still beside it, and 12 ticks without run; nothing to one who ran two tiles
//   off; the Serpentine helm spares him both). Melee cannot reach
//   it but a halberd's; Ancient Magicks miss it, and the Eye of Ayak's special drains nothing. A player 5 tiles off its edge or out of its sight, and it
//   flies to him in a tick.
// - The hit that breaks its shield shows what was left of it, and it falls: 3
//   ticks on which every hit on it is 0 and it starts no attack, then it lands,
//   up to 30 to a player beside it. Grounded, its
//   hitpoints take the damage, it does not attack, and vines grow beside the
//   player, one every 3 ticks, each swiping its 3 x 3 three times. 35 ticks
//   later it flies again with its shield whole, its Defence lower and its Magic
//   higher by the damage it took.
// - Below a third of its hitpoints it is enraged: it rises at once, then sows
//   mushrooms and fires its Hyper Beam in turn until it dies (96, a third less
//   through Protect from Magic, a third less again when its line, through the
//   player, crosses a wall of the room's east or west side; it goes on through the
//   walls to the first Inert Guardian on its line, and destroys it). A shield broken while enraged leaves it on the
//   ground, beaming, to its death.
// - Four batteries (Inert Guardians) stand in the corners: destroyed while it
//   flies, a blast 4 ticks later takes 40% of its shield; while it is grounded,
//   15% of its hitpoints. The south-west and north-east are in melee's reach, the
//   north-west in ranged and magic's only, the south-east in none: only the
//   Hyper Beam's line destroys it. Their flat armour of -4 adds to each melee and
//   ranged hit on them.
// - A standard fire spell hits it harder and likelier: its weakness is 80%.
//
// Sources: WIKI Archive_Guardian, Inert_Guardian and The_Fractured_Archive/Strategies
// (read 2026-11-28). OBS (REC): ten recordings of the game, raids of The Fractured
// Archive on 2026-11-27 by groups of 3 to 7 (none solo), each with a kill of the
// Guardian: outside.wiki/vaerric/fight/ JifG6Bs1xiWcVmrCQTT9JA (read tick by tick:
// the ids, tiles, vines, mushrooms and batteries), SDNGDuLB0ZpM8JXoBZexoQ,
// qHgUGNhR7ZfjmWYq_5XCqg, SzJnqGtvPOfu5ngsx48nZQ, 6V1pT3z-dWB-HjUrDE8knA,
// 4s6ZkBsFJJ86HEwjhtL6lw, bp4f8KmYqjsRgGBgkwxa3Q, and outside.wiki/sendtherapy/fight/
// ZpDI5RpfPGUVdqCxF8WUng, EjrQqf4kX6DKr-twvD2a9w, nWRWLSQJjIUNmfMTl-R2CQ (their
// timings, counted across all ten). Ten more kills of 2026-11-21 to 2026-12-01, four of them duos'
// (outside.wiki/vaerric/fight/ 0_pia19dWs-B_H2VtTAigQ, V-MGWgKUgkx1wl4eBFz4MQ, WUMKrx8FIkr9F32bTFm04A,
// SwUF-qROjEIRdFDG-Hvsjg, _0zWUZEWxAsWhzxqBU9Obg, mu3IfS8hvqeurLYhAueSbg; sendtherapy AuxPIu6dckhkFoiftM_aFA,
// ajJJnsqeCxpOj-7OS8o8zQ; sburb UV0R_qgP1joM_F9P72cpAw, two kills): "20 kills" below is all of them. The duos
// have the wiki's solo figures: a shield of 550 (12 flights of 12), 1,100 hitpoints (one kill, its hits summed)
// and batteries of 150 (16 of 16). Where they and the wiki differ, they win and
// the line says so. The boss and its batteries are not
// in the monster table: their stats are the wiki's infoboxes. Numbers no source
// gives are marked inferred.
//
// Left out: the wiki's sweep of small rocks "from behind" with each rock throw, up
// to 25 to players within 5 tiles. OBS (REC, 120 throws in 9 raids): no player
// that no rock went to was hit by it, 12 of them behind it within 5 tiles and 93
// beside it.
import { createSeededRandom } from "../../engine/random.js";
import { getActiveSpell, getWeaponCategory } from "../../data/weaponCategories.js";
import { getSpellDefinition } from "../../data/combatSpells.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, faceActorToward } from "../shared/npcHelpers.js";
import { isArenaFootprintWalkable } from "../shared/npcMovement.js";
import { hasLineOfSight } from "../../engine/attackRange.js";
import { getWeaponFormulaStyle } from "../../engine/weapons.js";
import { emitInfernoNpcAttack, emitInfernoVisual } from "../inferno/events.js";
import {
  npcTypeIds, seqIds, spotAnims, mushroomLocs, mapSquare, bossSize, batterySize, bossStart, playerStart, batteries, beamWalls,
  sameTile, within, edgeDistance, chebyshev, centreOf,
} from "./ids.js";
import { archiveGuardianLoadouts } from "./loadouts.js";
import { archiveGuardianKindOf, readArchiveGuardianTakeover } from "./takeover.js";

export const archiveGuardianKind = "archive_guardian";
export const archiveGuardianMapSquare = mapSquare;
export const bossActorId = "archive-guardian";

const shieldHitpoints = 550; // WIKI: Flying, team size 1; OBS (REC, 12 flights of duos): 550
const groundedHitpoints = 1100; // WIKI: Grounded, team size 1; OBS (REC, a duo's kill, its hits summed): 1,100
const enrageBelow = 0.33; // WIKI: "Enrage begins when true HP reaches 33%"
const wakeTicks = 5; // OBS (REC, 10 of 10)
const wakeTick = 1; // inferred: it is touched as the fight-start countdown ends
const firstAttackTicks = 4; // OBS (REC, 10 of 10): its first attack 4 ticks after it flies
const attackSpeed = 5; // WIKI, OBS (REC): every 5 ticks
const afterRiseTicks = 5; // OBS (REC, 20 of 20): its first attack 5 ticks after it rises
// WIKI: "every 3-5 regular attacks". OBS (REC, 10 kills): the first after 4 to 6, and
// the count starts again as it rises: then after 2 to 6.
const firstMushroomsAfter = [4, 6];
const mushroomEvery = [2, 6];
const rockMax = 50; // WIKI: "up to 50+ damage"
const rockPrayerLeaves = 0.2; // WIKI: Protect from Missiles reduces it to 20%; OBS (REC, 10 kills): at most 10 through it, about 160 throws
const rockImpactTicks = 4; // OBS (REC, 12 of 12): the hit 4 ticks after the throw
const rockFlight = { start: 48, end: 116, startHeight: 0, endHeight: 0, slope: 127 }; // OBS (REC, 21 of 21), cycles
const slamMax = 50; // inferred: WIKI "heavy damage"; OBS (REC): 34 slams, one hit, of 47, through Protect from Missiles (no melee prayer), on a player who came under it a tick after the slam began (outside.wiki/vaerric/fight/SDNGDuLB0ZpM8JXoBZexoQ)
const slamProtectedMax = 27; // inferred: WIKI gives no figure; Protect from Melee takes it down as it does the vines' (20 to "around 11"): 50 x 11 / 20
const slamImpactTicks = 1; // OBS (REC, 1 of 1): the hit a tick after it slams
// WIKI: a target under it the tick before its attack goads it into the slam "a majority of the time"; OBS (REC,
// the recorder as its target, his tiles exact): under it the tick before, 5 slams, 4 throws (and 2 mushroom casts)
// in 11 turns; beside it, never a slam.
const slamChance = 5 / 9;
const chaseDistance = 5; // OBS (REC, 1 chase): it flew when its target was 5 tiles off its edge, not at 4 (WIKI: "within ~5 tiles")
const chaseAttackDelay = 2; // OBS (REC, 2 chases): its next attack 2 and 3 ticks after it flew
// OBS (REC, 20 kills): its form changes 3 ticks after the hit that breaks its shield (40 of 40 falls); every hit
// on it in between is 0 (25 hits) and it starts no attack (0 in 40). Enraged, it changes on the hit's tick or the
// next (20 of 20): no fall.
const fallTicks = 3;
const landMax = 30; // WIKI: "players adjacent when it falls take up to 30"
const groundedTicks = 35; // OBS (REC, 10 of 10 first groundings) (WIKI: 34)
const vineFirstTicks = 5; // OBS (REC, 2 of 2): the first vines 5 ticks after it lands (WIKI: 6)
const vineEveryTicks = 3; // WIKI, OBS (REC)
const vineLastBeforeRise = 6; // OBS (REC): the last vines 6 ticks before it rises
const vineSwipes = [3, 6, 9]; // OBS (REC, 16 vines): it swipes 3, 6 and 9 ticks after it grows
const vineDespawnTicks = 12; // OBS (REC, 16 of 16): it sinks 12 ticks after it grows
const vineGoneTicks = 13; // OBS (REC, 16 of 16): gone a tick after that
// WIKI: "up to 20 damage", "around 11 with Protect from Melee". OBS (REC, every player's splat on a swipe tick with
// no rock or burst due): 10 (44 times) and 11 (23) through the prayer, 17 to 19 (6) without: near a fixed hit, not
// a roll up from 0.
const vineDamage = [17, 20];
const vineProtectedDamage = [10, 11];
const mushroomsPerCast = 2; // WIKI: one beside the player, one up to 3 tiles away; OBS (REC): 2 a player, 45 casts
// OBS (REC, 45 casts, each player's two in the log's order, from the recorder's tile the tick before the cast): the
// first beside him (35), the second 3 tiles off (26); the rest are his moving, blocked tiles and his teammates'.
const mushroomRings = [[1, 1], [3, 3]];
const mushroomRipeTicks = 3; // OBS (REC, 30 of 30)
const mushroomBurstHitTicks = 1; // OBS (REC, 4 of 4): the hit a tick after it bursts
const mushroomGoneTicks = 2; // OBS (REC, 7 of 7)
const mushroomNearDamage = 10; // WIKI: within 1 tile
// const mushroomFarDamage = [3, 4]; // WIKI: within 2 tiles, to the others near it (not modelled: solo there are none)
const mushroomPoison = 50; // WIKI: "poisoned starting at 10" (the engine's poison hits ceil(severity / 5))
// WIKI: those beside it as it bursts "have their run disabled for several seconds"; the Serpentine helm lets them run
// again at once. OBS (REC): run went off as the burst hit a recorder without the helm, and came back on by
// itself 12 ticks later (3 of 3); recorders with the helm never lost it (3 recordings).
const runLockTicks = 12;
const serpentineHelms = new Set([12929, 12931, 13197, 13199, 23073, 25784, 25881]); // CACHE: serpentine, magma, tanzanite and their kin
const beamImpactTicks = 10; // OBS (REC, 10 kills): the hit 10 ticks after the beam starts
// OBS (REC, 10 kills): shared by those standing together, 64 in all through Protect from
// Magic (32 and 32) and 42 through it and a wall (14 x 3, 6 x 7): 96, less a third for each
// (WIKI infobox: "99+").
const beamDamage = 96;
const beamPrayerShare = 2 / 3; // WIKI: Protect from Magic takes a third off; OBS (REC): 14 each, through it and a wall
const beamWallShare = 2 / 3; // WIKI: a wall a third, after the prayer (beamLine)
const enragedMushroomToBeam = 5; // OBS (REC, 10 kills, every time)
const enragedBeamToMushroom = 15; // OBS (REC, 10 kills, every time)
const batteryHitpoints = 150; // WIKI: Inert Guardian. OBS (REC, 36 batteries): 210, 275, 400 and 460 for 3, 4, 6 and 7 players, about 150 + 62 a player past two, which fits it
const batteryShieldShare = 0.4; // WIKI: 40% of its maximum shield; OBS (REC, duos): 220 (12 of 12)
// OBS (REC, 20 kills): the blast is a hitsplat on the boss 4 ticks after the battery's death (about 80 blasts; 3
// ticks for about 27), cut to what is left of the shield.
const batteryBlastTicks = 4;
const batteryHealthShare = 0.15; // WIKI: 15% of its maximum health, the cap of the enraged overflow too; OBS (REC, duos): 165 (2 of 2)
const batteryWreckTicks = 3; // OBS (REC, 3 of 4): destroyed, its form changes 2 to 3 ticks on
const deathTicks = 7; // OBS (REC, 10 of 10): its last form 7 ticks after its death
const baseDefence = 260; // WIKI
const defenceFloor = 156; // WIKI: hotfix of 21 October 2026, 60% of its Defence
const baseMagic = 250; // WIKI
const defenceLostPerHit = 130; // WIKI: Defence = 260 - 130 * damage / grounded_base_hp
const magicGainedPerHit = 125; // WIKI: Magic = 250 + 125 * damage / grounded_base_hp

// WIKI (Archive Guardian infobox): its levels and bonuses. Magic defence +130 in
// the air, +50 grounded (changelog of 11 November 2026).
const bossStats = (grounded) => ({
  burnImmunity: null,
  freezeResistance: 100,
  poisonResistance: 100,
  attributes: [],
  levels: { attack: 250, strength: 240, defence: baseDefence, ranged: 280, magic: baseMagic },
  offensive: { atk: 0, ranged: 350, magic: 350, str: 0, rangedStr: 55, magicStr: 55 },
  defensive: { stab: 120, slash: 110, crush: 20, rangedLight: 55, rangedStandard: 120, rangedHeavy: 50, magic: grounded ? 50 : 130 },
  elementalWeakness: { element: "fire", percent: 80 }, // WIKI: weak to fire, 80% (applied by playerAttack/plan.js)
});
// WIKI (Inert Guardian infobox).
const batteryStats = () => ({
  burnImmunity: null,
  freezeResistance: 100,
  poisonResistance: 100,
  attributes: [],
  levels: { attack: 1, strength: 1, defence: 50, ranged: 1, magic: 50 },
  offensive: { atk: 0, ranged: 0, magic: 0, str: 0, rangedStr: 0, magicStr: 0 },
  defensive: { stab: 0, slash: 20, crush: -20, rangedLight: 0, rangedStandard: 20, rangedHeavy: -20, magic: -20, flatArmour: -4 }, // WIKI: flat armour -4 (applied by damage.js)
});

const bossDefinition = defineNpc({ id: "archive-guardian", move: false, tick: ({ actor, context, config }) => config.bossTurn(actor, context) });
const batteryDefinition = defineNpc({ id: "archive-guardian-battery", move: false });
const vineDefinition = defineNpc({ id: "archive-guardian-vine", move: false });

const animations = { idle: null, walk: null, run: null, attack: null, death: null };
// The spell the player casts: one chosen from the spellbook, or the one his staff autocasts; none for a weapon's
// own attack.
const playerSpell = (player) => {
  if (!player) return null;
  if (player.manualCastSpell) return getSpellDefinition(player.manualCastSpell) ?? null;
  return getActiveSpell({ weaponId: player.equipment?.weapon, selectedStyleIndex: player.selectedAttackStyleIndex, selectedSpell: player.combatSupplies?.selectedSpell, spellbook: player.combatSupplies?.spellbook });
};
const castsAncientMagicks = (player) => playerSpell(player)?.spellbook === "ancient";
// His next attack is a melee one, and not a halberd's, which reaches it in the air (WIKI).
const meleeBelow = (player) =>
  !playerSpell(player) && getWeaponFormulaStyle(player.equipment?.weapon, player.selectedAttackStyleIndex).startsWith("melee") && getWeaponCategory(player.equipment?.weapon) !== "polearm";
// WIKI: "immune to the defence lowering effect of the Eye of Ayak": its special lowers the Magic it defends with
// by the damage (the engine's drain_magic). The hook sees the hit before its effects are applied, so the drain
// is taken out of this hit; the damage stays.
const eyeOfAyak = 31113;
const spareTheEyesDrain = (attack) => {
  if (attack?.weaponId !== eyeOfAyak || !attack.postHitEffects?.length) return;
  attack.postHitEffects = attack.postHitEffects.filter((effect) => effect.effect !== "drain_magic");
};
const footprintsOverlap = (a, aSize, b, bSize) => a[0] < b[0] + bSize && b[0] < a[0] + aSize && a[1] < b[1] + bSize && b[1] < a[1] + aSize;
const onActor = (spotAnimId, actor, delayCycles = 0, height = 0) => ({ spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles });
const onTile = (spotAnimId, position, delayCycles = 0, height = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height, delayCycles, onGround: true });

class ArchiveGuardianEncounter {
  kind = archiveGuardianKind;
  constructor(takeover = null) {
    // The recorded moment the run takes over (takeover.js), from its options: fixed for the run, not state.
    if (takeover) Object.defineProperty(this, "takeover", { value: takeover });
    this.definitions = new NpcDefinitionRegistry([bossDefinition, batteryDefinition, vineDefinition].map((definition) => definition.register(this)));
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
    this.pending = [];
    this.phase = "dormant"; // "dormant" | "waking" | "flying" | "falling" | "grounded" | "dead"
    this.enraged = false;
    this.underLastTick = false;
    this.lastPlayerTile = null;
    this.runLock = null; // { until, wasOn }
    this.shield = shieldHitpoints;
    this.health = groundedHitpoints;
    this.nextAt = Infinity;
    this.attacksSinceMushrooms = 0;
    this.mushroomsAfter = null; // drawn on its first turn
    this.risen = false;
    this.enragedNext = "mushrooms";
    this.landedAt = null;
    this.riseAt = null;
    this.nextVineAt = null;
    this.vineCount = 0;
    this.vines = []; // { id, tile, bornAt }
    this.mushrooms = []; // { tile, bornAt, burstAt }
    this.beam = null; // { firedAt, landsAt }
    this.batteriesLeft = new Set(batteries.map((battery) => battery.id));
  }
  // The fight as a recording had it at the tick the run takes over (takeover.js says what each field is): its tasks
  // under way scheduled again from their ticks. Every run start begins there again; createNpcs makes its actors so.
  restore(takeover) {
    if (!takeover.begun) return;
    Object.assign(this, {
      phase: takeover.phase, enraged: takeover.enraged, enragedNext: takeover.enragedNext, shield: takeover.shield, health: takeover.health,
      nextAt: takeover.nextAt ?? Infinity, attacksSinceMushrooms: takeover.attacksSinceMushrooms, risen: takeover.risen,
      underLastTick: takeover.underLastTick, lastPlayerTile: takeover.lastPlayerTile && [...takeover.lastPlayerTile],
      landedAt: takeover.landedAt, riseAt: takeover.riseAt, nextVineAt: takeover.nextVineAt,
    });
    // Its count to its next mushrooms: drawn again, as many attacks as it has made since at the least (the game's
    // count is not shown till it sows them).
    if (takeover.mushroomsDrawn) {
      const [low, high] = this.risen || takeover.sownSinceUp ? mushroomEvery : firstMushroomsAfter;
      const made = this.attacksSinceMushrooms;
      this.mushroomsAfter = this.randomInt([Math.max(low, made), Math.max(high, made)]);
    }
    this.vines = takeover.vines.map(({ tile, bornAt }, n) => ({ id: `archive-guardian-vine-${n + 1}`, tile: [...tile], bornAt }));
    this.vineCount = this.vines.length;
    this.mushrooms = takeover.mushrooms.map(({ tile, bornAt, burstAt }) => ({ tile: [...tile], bornAt, burstAt }));
    for (const mushroom of this.mushrooms) {
      if (mushroom.burstAt === null) continue;
      if (mushroom.burstAt + mushroomBurstHitTicks > 0) this.later(mushroom.burstAt + mushroomBurstHitTicks, (ctx) => this.burstHit(mushroom, ctx));
      this.later(Math.max(0, mushroom.burstAt + mushroomGoneTicks), () => this.clearMushroom(mushroom));
    }
    this.batteriesLeft = new Set(takeover.batteries.filter((battery) => battery.destroyedAt === undefined).map(({ id }) => id));
    for (const { destroyedAt } of takeover.batteries) {
      if (destroyedAt !== undefined && destroyedAt + batteryBlastTicks > 0) this.later(destroyedAt + batteryBlastTicks, (ctx) => this.blast(ctx));
    }
    if (takeover.phase === "waking") this.later(takeover.fliesAt, (ctx) => this.takeFlight(ctx));
    if (takeover.phase === "falling") this.later(takeover.fallsAt, (ctx) => this.fallLand(ctx));
    if (takeover.beam) {
      this.beam = { ...takeover.beam };
      this.later(takeover.beam.landsAt, (ctx) => this.landBeam(ctx));
    }
  }
  randomInt([low, high]) {
    return low + Math.floor(this.random() * (high - low + 1));
  }
  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }
  later(ticks, task) {
    this.tasks.push({ tick: this.now + ticks, task });
  }
  boss(world) {
    return world.getNpc(bossActorId);
  }

  // --- what the engine always calls ---------------------------------------------
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return {};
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
    const start = this.takeover?.begun ? this.takeover.boss.position : bossStart;
    boss.position = [...start];
    boss.previousPosition = [...start];
  }
  createNpcs() {
    const npcs = [
      bossDefinition.createActor(
        {
          id: bossActorId, kind: "npc", role: "boss", npcTypeId: npcTypeIds.dormant, archetypeId: "archive-guardian", size: bossSize, alive: true,
          untargetable: true, // until it flies
          position: [...bossStart], previousPosition: [...bossStart], facing: 0, history: new Map(),
          vitals: { hp: shieldHitpoints, maxHp: shieldHitpoints },
          formulaStats: bossStats(false),
          combat: { attackSpeed, attackRange: 15, attackStyle: "range", nextActionTick: Infinity, targetId: "player", lastAttackTick: null, animations: { ...animations } },
        },
        {},
      ),
      ...batteries.map((battery) =>
        batteryDefinition.createActor(
          {
            id: battery.id, kind: "npc", role: "minion", npcTypeId: npcTypeIds.batteryInactive, archetypeId: "archive-guardian-battery", size: batterySize, alive: true,
            untargetable: true, // until the fight starts; the south-east one for good
            position: [...battery.position], previousPosition: [...battery.position], facing: 0, history: new Map(),
            vitals: { hp: batteryHitpoints, maxHp: batteryHitpoints },
            formulaStats: batteryStats(),
            combat: { attackSpeed: 4, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { ...animations } },
          },
          {},
        ),
      ),
    ];
    if (this.takeover?.begun) this.restoreActors(npcs);
    return npcs;
  }
  // A run that takes over: the Guardian, the batteries and the vines as the recording had them (restore).
  restoreActors(npcs) {
    const takeover = this.takeover;
    const [boss] = npcs;
    const grounded = this.phase === "grounded";
    Object.assign(boss, {
      position: [...takeover.boss.position], previousPosition: [...takeover.boss.position],
      npcTypeId: this.phase === "waking" ? npcTypeIds.dormant : grounded ? npcTypeIds.grounded : npcTypeIds.flying,
      untargetable: this.phase === "waking",
      vitals: { hp: takeover.boss.hp, maxHp: this.phase === "flying" || this.phase === "waking" ? shieldHitpoints : groundedHitpoints },
      formulaStats: bossStats(grounded),
    });
    Object.assign(boss.formulaStats.levels, { defence: takeover.stats.defence, magic: takeover.stats.magic });
    if (this.phase !== "waking") {
      for (const actor of npcs.slice(1)) {
        const battery = batteries.find(({ id }) => id === actor.id);
        const carried = takeover.batteries.find(({ id }) => id === actor.id);
        if (carried.destroyedAt !== undefined) {
          // Destroyed: the rubble at once (the game's form changes 2 or 3 ticks after its death).
          Object.assign(actor, { id: battery.id + "-rubble", npcTypeId: npcTypeIds.batteryDestroyed, archetypeId: "archive-guardian-rubble", untargetable: true, vitals: { hp: 1, maxHp: 1 }, formulaStats: null });
          continue;
        }
        Object.assign(actor, { npcTypeId: npcTypeIds.battery, untargetable: battery.reach === "none", vitals: { hp: carried.hp, maxHp: Math.max(carried.hp, batteryHitpoints) } });
      }
    }
    for (const { id, tile, bornAt } of this.vines) npcs.push(this.vineActor(id, tile, bornAt));
  }

  // --- every tick ------------------------------------------------------------------
  resolveHazards(context) {
    this.now = context.tick;
    this.context = context;
    this.world = context.world;
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    const boss = this.boss(context.world);
    if (boss?.alive && this.phase !== "dead") {
      if (this.phase === "dormant" && context.tick >= wakeTick) this.wake(boss, context);
      this.checkEnrage(boss, context);
      if (this.phase === "grounded") this.tickGrounded(boss, context);
      this.tickMushrooms(context);
      this.tickVines(context);
      // OBS (REC): it keeps turning to its target while the Hyper Beam charges.
      if (this.beam) faceActorToward(boss, context.world.getPlayer());
      this.refuseMelee(boss, context);
      this.chase(boss, context.world.getPlayer(), context);
      this.holdDefenceFloor(boss);
      this.syncShieldBar(boss);
    }
    this.holdRunLock(context);
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  processPostTick(context) {
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    const boss = this.boss(context.world);
    this.syncShieldBar(boss);
    // Where the player stands as the tick ends: on its next turn, "under it the tick before".
    this.underLastTick = Boolean(boss?.alive && within(boss.position, bossSize, context.world.getPlayer().position));
    this.lastPlayerTile = [...context.world.getPlayer().position];
    return [];
  }
  // While it flies the boss bar shows its shield, in the shield's colour, and a shield bar stands over it
  // (OBS (screenshot of the game): the boss bar out of the shield's maximum, 1,030 for four, teal on dark;
  // grounded, its hitpoints in green on red). Its shield is its vitals while it flies (playerDamage).
  syncShieldBar(boss) {
    if (!boss) return;
    if (boss.alive && this.phase === "flying") boss.shieldBar = { ratio: boss.vitals.hp / shieldHitpoints, value: boss.vitals.hp, max: shieldHitpoints };
    else if (boss.alive && this.phase === "falling") boss.shieldBar = { ratio: 0, value: 0, max: shieldHitpoints };
    else delete boss.shieldBar;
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
  visual(context, { animations: clips = [], graphics = [], projectiles = [] }) {
    emitInfernoVisual(context.tickEvents, { animations: clips.map(([actorId, clipId]) => ({ actorId, clipId, delayCycles: 0 })), projectiles, graphics });
  }
  message(context, text) {
    context.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text }] });
  }

  // --- waking ------------------------------------------------------------------------
  // Touched: OBS (REC) its wake and graphic, and 5 ticks later it flies and the batteries come alive.
  wake(boss, context) {
    this.phase = "waking";
    this.visual(context, { animations: [[bossActorId, "wake"]], graphics: [onActor(spotAnims.wake, boss)] });
    this.later(wakeTicks, (ctx) => this.takeFlight(ctx));
  }
  takeFlight(context) {
    const guardian = this.boss(context.world);
    if (!guardian?.alive || this.phase !== "waking") return;
    this.phase = "flying";
    guardian.npcTypeId = npcTypeIds.flying;
    guardian.untargetable = false;
    this.nextAt = context.tick + firstAttackTicks;
    for (const battery of batteries) {
      const actor = context.world.getNpc(battery.id);
      if (!actor?.alive) continue;
      actor.npcTypeId = npcTypeIds.battery;
      actor.untargetable = battery.reach === "none";
    }
  }

  // --- its turn ----------------------------------------------------------------------
  bossTurn(boss, context) {
    this.now = context.tick;
    const none = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (!boss.alive || !player.alive || context.tick < this.nextAt) return none;
    if (this.phase !== "flying" && !(this.phase === "grounded" && this.enraged)) return none;
    if (this.enraged) return this.enragedTurn(boss, player, context);
    this.nextAt = context.tick + attackSpeed;
    if (this.mushroomsAfter === null) this.mushroomsAfter = this.randomInt(this.risen ? mushroomEvery : firstMushroomsAfter);
    if (this.attacksSinceMushrooms >= this.mushroomsAfter) {
      this.attacksSinceMushrooms = 0;
      this.mushroomsAfter = this.randomInt(mushroomEvery);
      this.sowMushrooms(boss, player, context);
      return none;
    }
    this.attacksSinceMushrooms++;
    if (this.underLastTick && this.random() < slamChance) {
      this.slam(boss, player, context);
      return none;
    }
    return { environmentalDamages: [], npcAttacks: [this.throwRocks(boss, player, context)] };
  }
  // OBS (REC): enraged, mushrooms, the beam 5 ticks later, mushrooms 15 after that.
  enragedTurn(boss, player, context) {
    if (this.enragedNext === "mushrooms") {
      this.sowMushrooms(boss, player, context);
      this.enragedNext = "beam";
      this.nextAt = context.tick + enragedMushroomToBeam;
    } else {
      this.fireBeam(boss, player, context);
      this.enragedNext = "mushrooms";
      this.nextAt = context.tick + enragedBeamToMushroom;
    }
    return { environmentalDamages: [] };
  }
  throwRocks(boss, player, context) {
    const attack = rollNpcAttack({
      attacker: boss, target: player,
      plan: { formulaStyle: "ranged", damageType: "range", attackKind: "range_arrow", maxHit: rockMax, impactDelayTicks: rockImpactTicks, sourceDeathPolicy: "persist" },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for the Archive Guardian");
    const from = centreOf(boss.position);
    const projectile = {
      spotAnimId: spotAnims.rockProjectile, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target: buildActorVisualTarget(player),
      startDelayCycles: rockFlight.start, endDelayCycles: rockFlight.end, slope: rockFlight.slope, startOffset: 0, startHeight: rockFlight.startHeight, endHeight: rockFlight.endHeight,
    };
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "rocks", kind: "archive_guardian_rocks", impactDelayTicks: rockImpactTicks, projectiles: [projectile] });
    this.visual(context, { graphics: [onActor(spotAnims.rocks, boss)] });
    return { ...attack, prayerReduction: { type: "reduce", value: rockPrayerLeaves } };
  }
  // It lands a tick on, on a player under it then. WIKI: the tank who steps out from under it at once
  // avoids it fully; OBS (REC): the recorder, out from under it as it slammed, unhit 5 times of 5, and
  // the one hit (47) on a player who came under it as it landed.
  slam(boss, player, context) {
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "slam", kind: "archive_guardian_slam", impactDelayTicks: slamImpactTicks });
    this.later(slamImpactTicks, (ctx) => {
      const guardian = this.boss(ctx.world);
      if (!guardian?.alive || this.phase !== "flying") return;
      const you = ctx.world.getPlayer();
      if (within(guardian.position, bossSize, you.position)) this.hurt("Slam", [0, you.activePrayer === "ProtectMelee" ? slamProtectedMax : slamMax]);
    });
  }

  // OBS (REC, 12 times in 9 kills of the ten): a player meleeing it as it rose had, at his next swing, "It's flying too high to hit
  // using melee." and no swing, and his target was gone the tick after. So: flying, a melee attack on it from beside
  // or under it (inferred: where his swing would be) is refused with the message, and his target dropped, by
  // blocking it for this tick (as the Alchemical Hydra's scene refuses one); a halberd reaches it.
  refuseMelee(boss, context) {
    if (this.phase !== "flying" && this.phase !== "falling") return; // inferred: as it falls, as while it flies
    const player = context.world.getPlayer();
    if (player.attackTarget !== bossActorId || !meleeBelow(player) || edgeDistance(boss.position, bossSize, player.position) > 1) return;
    this.message(context, "It's flying too high to hit using melee.");
    boss.attackBlockedUntilTick = context.tick + 1;
  }

  // --- the chase -----------------------------------------------------------------------
  // WIKI: a tank too far off or out of its line of sight, and it flies to a new place after him. OBS (REC, 1
  // clear chase): in one tick, with animation 14750, to stand with him beside its edge, about mid-edge.
  // inferred: the place is the nearest (fewest tiles to fly) with him beside it, its ground open, clear of the
  // batteries and in sight of him; of those, the one that has him most nearly mid-edge.
  chase(boss, player, context) {
    if (this.phase !== "flying") return; // OBS (REC): enraged too
    const far = edgeDistance(boss.position, bossSize, player.position) >= chaseDistance;
    const [cx, cy] = centreOf(boss.position);
    if (!far && hasLineOfSight(cx, cy, player.position[0], player.position[1])) return;
    const place = this.chasePlace(boss, player);
    if (!place) return;
    // In the world it is there at once (OBS (REC): its tile changes in one tick); the scene flies it there over its
    // chase animation's 2 ticks and more (crawlMovement, as Phosani's Nightmare slides along her lane), where a
    // move of one tick was drawn as a jump.
    const from = [...boss.position];
    boss.previousPosition = [...place];
    boss.position = place;
    boss.crawlMovement = { from, to: [...place], startTick: context.tick };
    faceActorToward(boss, player);
    this.visual(context, { animations: [[bossActorId, "chase"]] });
    this.nextAt = Math.max(this.nextAt, context.tick + chaseAttackDelay);
  }
  chasePlace(boss, player) {
    const [px, py] = player.position;
    let best = null;
    for (let x = px - bossSize; x <= px + 1; x++) {
      for (let y = py - bossSize; y <= py + 1; y++) {
        const place = [x, y];
        if (edgeDistance(place, bossSize, player.position) !== 1 || !isArenaFootprintWalkable(place, bossSize)) continue;
        if (batteries.some((battery) => footprintsOverlap(place, bossSize, battery.position, batterySize))) continue;
        const [cx, cy] = centreOf(place);
        if (!hasLineOfSight(cx, cy, px, py)) continue;
        const flight = chebyshev(boss.position, place);
        const offCentre = Math.min(Math.abs(cx - px), Math.abs(cy - py));
        if (!best || flight < best.flight || (flight === best.flight && offCentre < best.offCentre)) best = { place, flight, offCentre };
      }
    }
    return best?.place ?? null;
  }

  // --- mushrooms ---------------------------------------------------------------------
  sowMushrooms(boss, player, context) {
    faceActorToward(boss, player); // OBS (REC): it turns to its target as it sows them
    this.visual(context, { animations: [[bossActorId, "mushrooms"]], graphics: [onActor(spotAnims.mushrooms, boss)] });
    const taken = new Set(this.mushrooms.map(({ tile }) => tile.join()));
    const open = (tile) => !taken.has(tile.join()) && !within(boss.position, bossSize, tile) && isArenaFootprintWalkable(tile, 1);
    const around = this.lastPlayerTile ?? player.position; // where he stood the tick before
    const ring = (from, to) => {
      const tiles = [];
      for (let dx = -to; dx <= to; dx++) for (let dy = -to; dy <= to; dy++) {
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        const tile = [around[0] + dx, around[1] + dy];
        if (distance >= from && distance <= to && open(tile)) tiles.push(tile);
      }
      return tiles;
    };
    for (const [from, to] of mushroomRings.slice(0, mushroomsPerCast)) {
      const tiles = ring(from, to);
      if (!tiles.length) continue;
      const tile = this.pick(tiles);
      taken.add(tile.join());
      this.mushrooms.push({ tile, bornAt: context.tick, burstAt: null });
    }
  }
  // OBS (REC): a ripe mushroom bursts as the player comes beside it; one that nobody
  // comes near stays, ripe, to the end of the fight (WIKI: 5 ticks).
  tickMushrooms(context) {
    const player = context.world.getPlayer();
    for (const mushroom of this.mushrooms) {
      if (mushroom.burstAt !== null || context.tick - mushroom.bornAt < mushroomRipeTicks) continue;
      if (chebyshev(player.position, mushroom.tile) > 1) continue;
      mushroom.burstAt = context.tick;
      context.tickEvents.emit({ type: "archive_guardian_burst", tile: [...mushroom.tile] }); // its sound (audio.js)
      this.later(mushroomBurstHitTicks, (ctx) => this.burstHit(mushroom, ctx));
      this.later(mushroomGoneTicks, () => this.clearMushroom(mushroom));
    }
  }
  burstHit(mushroom, context) {
    const you = context.world.getPlayer();
    const distance = chebyshev(you.position, mushroom.tile);
    // WIKI: the player who popped it and ran two tiles off takes nothing; the 3 to 4 within two
    // tiles is for the others near it (mushroomFarDamage), and solo there are none.
    if (distance <= 1) {
      const poisoned = !serpentineHelms.has(you.equipment?.head);
      this.hurt("Mushroom", mushroomNearDamage, poisoned ? { applyPoison: mushroomPoison } : {});
      if (poisoned) this.lockRun(you, context);
    }
  }
  clearMushroom(mushroom) {
    this.mushrooms = this.mushrooms.filter((other) => other !== mushroom);
  }

  // Poisoned by a burst: run goes off, and stays off however he turns it on, until it comes back on by
  // itself (OBS (REC): back on 12 ticks after the hit). A second burst starts the time again.
  lockRun(player, context) {
    this.runLock = { until: context.tick + runLockTicks, wasOn: this.runLock?.wasOn ?? player.isRunEnabled };
    player.isRunEnabled = false;
  }
  holdRunLock(context) {
    if (!this.runLock) return;
    const player = context.world.getPlayer();
    if (context.tick < this.runLock.until) {
      player.isRunEnabled = false;
      return;
    }
    if (this.runLock.wasOn && player.alive) player.isRunEnabled = true;
    this.runLock = null;
  }

  // --- the shield and the ground ---------------------------------------------------------
  // A hit on the boss: while it flies, its shield; grounded, its hitpoints.
  playerDamage(damage, target) {
    if (target.id !== bossActorId) return damage;
    if (this.phase === "dormant" || this.phase === "waking" || this.phase === "dead") return 0;
    if (this.phase === "grounded") return damage;
    if (this.phase === "falling") return 0; // OBS (REC): every hit on it as it falls is 0
    if (damage < target.vitals.hp) return damage;
    // The shield breaks. OBS (REC, 60 flights of 60): the hit shows what was left of the shield, and none of it
    // reaches its hitpoints (WIKI: no overflow). Its vitals are its hitpoints from here, the hit still to come off.
    const left = target.vitals.hp;
    this.loseShield(target, this.context);
    target.vitals = { hp: this.health + left, maxHp: groundedHitpoints };
    return left;
  }
  // Its shield gone: enraged, it changes form at once and stays up; otherwise it falls for 3 ticks, then lands.
  loseShield(boss, context) {
    if (this.enraged) return this.breakShield(boss, context);
    this.shield = 0;
    this.phase = "falling";
    this.nextAt = Infinity;
    boss.vitals = { hp: this.health, maxHp: groundedHitpoints };
    this.later(fallTicks, (ctx) => this.fallLand(ctx));
  }
  fallLand(context) {
    const guardian = this.boss(context.world);
    if (guardian?.alive && this.phase === "falling") this.breakShield(guardian, context);
  }
  breakShield(boss, context) {
    this.shield = 0;
    this.phase = "grounded";
    boss.npcTypeId = npcTypeIds.grounded;
    boss.formulaStats.defensive.magic = bossStats(true).defensive.magic;
    boss.vitals = { hp: this.health, maxHp: groundedHitpoints };
    if (this.enraged) return; // OBS (REC): enraged, it changes form without falling, and stays down
    this.landedAt = this.now;
    this.riseAt = this.now + groundedTicks;
    this.nextVineAt = this.now + vineFirstTicks;
    this.nextAt = Infinity;
    if (!context) return;
    this.visual(context, { animations: [[bossActorId, "land"]], graphics: [onActor(spotAnims.land, boss), onTile(spotAnims.landDust, centreOf(boss.position), 0, -253)] });
    const player = context.world.getPlayer();
    if (edgeDistance(boss.position, bossSize, player.position) <= 1) this.hurt("Landing", [0, landMax]);
  }
  tickGrounded(boss, context) {
    this.health = boss.vitals.hp;
    if (this.enraged) return;
    if (context.tick >= this.riseAt) return this.rise(boss, context);
    if (context.tick >= this.nextVineAt && context.tick <= this.riseAt - vineLastBeforeRise) {
      this.nextVineAt = context.tick + vineEveryTicks;
      this.growVine(boss, context);
    }
  }
  rise(boss, context) {
    this.phase = "flying";
    this.health = boss.vitals.hp;
    this.shield = shieldHitpoints;
    this.riseAt = null;
    this.landedAt = null;
    this.nextVineAt = null;
    boss.npcTypeId = npcTypeIds.flying;
    boss.vitals = { hp: this.shield, maxHp: shieldHitpoints };
    // WIKI: its Defence and Magic by the damage taken, the lower Defence if a special drained it further.
    const taken = groundedHitpoints - this.health;
    const stats = boss.formulaStats;
    stats.levels.defence = Math.max(defenceFloor, Math.min(stats.levels.defence, Math.floor(baseDefence - (defenceLostPerHit * taken) / groundedHitpoints)));
    stats.levels.magic = Math.floor(baseMagic + (magicGainedPerHit * taken) / groundedHitpoints);
    stats.defensive.magic = bossStats(false).defensive.magic;
    this.nextAt = context.tick + afterRiseTicks;
    this.risen = true;
    this.attacksSinceMushrooms = 0;
    this.mushroomsAfter = null; // OBS (REC): the count starts again
    this.visual(context, { animations: [[bossActorId, "rise"]], graphics: [onActor(spotAnims.rise, boss)] });
  }
  checkEnrage(boss, context) {
    if (this.enraged) return;
    const health = this.phase === "grounded" ? boss.vitals.hp : this.health;
    if (health >= groundedHitpoints * enrageBelow) return;
    this.enraged = true;
    this.enragedNext = "mushrooms";
    // WIKI: reached while grounded, it leaves the ground at once.
    if (this.phase === "grounded") this.rise(boss, context);
  }
  holdDefenceFloor(boss) {
    const levels = boss.formulaStats?.levels;
    if (levels && levels.defence < defenceFloor) levels.defence = defenceFloor;
  }

  // --- vines -------------------------------------------------------------------------------
  // WIKI: on the side of the player away from the boss; any free tile beside him when that one is not.
  growVine(boss, context) {
    const player = context.world.getPlayer();
    const [cx, cy] = centreOf(boss.position);
    const away = [player.position[0] + Math.sign(player.position[0] - cx), player.position[1] + Math.sign(player.position[1] - cy)];
    const free = (tile) => !within(boss.position, bossSize, tile) && isArenaFootprintWalkable(tile, 1) && !this.vines.some((vine) => sameTile(vine.tile, tile));
    let tile = free(away) && !sameTile(away, player.position) ? away : null;
    if (!tile) {
      const beside = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const candidate = [player.position[0] + dx, player.position[1] + dy];
        if ((dx || dy) && free(candidate)) beside.push(candidate);
      }
      if (!beside.length) return;
      tile = this.pick(beside);
    }
    const id = `archive-guardian-vine-${++this.vineCount}`;
    context.spawnNpc(this.vineActor(id, tile, context.tick));
    // OBS (REC): it grows facing the player, and the boss beyond him (orientation 1024 south of it).
    const vine = context.world.getNpc(id);
    if (vine) faceActorToward(vine, player);
    this.vines.push({ id, tile, bornAt: context.tick });
    this.visual(context, { animations: [[id, "spawn"]], graphics: [onTile(spotAnims.vine, tile)] });
    context.tickEvents.emit({ type: "archive_guardian_vine", tile: [...tile] }); // its sound (audio.js)
  }
  vineActor(id, tile, spawnTick) {
    return vineDefinition.createActor(
      {
        id, kind: "npc", role: "minion", npcTypeId: npcTypeIds.vine, archetypeId: "archive-guardian-vine", size: 1, alive: true, untargetable: true,
        position: [...tile], previousPosition: [...tile], facing: 0, history: new Map(), spawnTick,
        vitals: { hp: 1, maxHp: 1 }, formulaStats: null,
        combat: { attackSpeed: vineEveryTicks, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { ...animations } },
      },
      {},
    );
  }
  tickVines(context) {
    const player = context.world.getPlayer();
    for (const vine of [...this.vines]) {
      const age = context.tick - vine.bornAt;
      if (vineSwipes.includes(age)) {
        this.visual(context, { animations: [[vine.id, "swipe"]] });
        // WIKI: its 3 x 3.
        if (chebyshev(player.position, vine.tile) <= 1) this.hurt("Vine", player.activePrayer === "ProtectMelee" ? vineProtectedDamage : vineDamage);
      }
      if (age === vineDespawnTicks) this.visual(context, { animations: [[vine.id, "despawn"]] });
      if (age >= vineGoneTicks) this.removeVine(vine, context);
    }
  }
  removeVine(vine, context) {
    this.vines = this.vines.filter((other) => other !== vine);
    if (context.world.getNpc(vine.id)) context.despawnNpc(vine.id);
  }

  // --- the Hyper Beam ------------------------------------------------------------------
  fireBeam(boss, player, context) {
    faceActorToward(boss, player); // OBS (REC): it faces its target as the beam starts
    this.message(context, "The Archive Guardian focuses intently on you!"); // WIKI: in a group it names the player
    this.visual(context, { animations: [[bossActorId, "beam"]], graphics: [onActor(spotAnims.hyperBeam, boss)] });
    this.beam = { firedAt: context.tick, landsAt: context.tick + beamImpactTicks };
    this.later(beamImpactTicks, (ctx) => this.landBeam(ctx));
  }
  landBeam(context) {
    this.beam = null;
    const guardian = this.boss(context.world);
    const you = context.world.getPlayer();
    if (!guardian?.alive || this.phase === "dead") return;
    const { battery, wall } = this.beamLine(guardian, you.position, context.world);
    // WIKI: Protect from Magic and a wall each take a third off, one after the other.
    const share = (you.activePrayer === "ProtectMagic" ? beamPrayerShare : 1) * (wall ? beamWallShare : 1);
    this.hurt("Hyper Beam", Math.floor(beamDamage * share));
    // WIKI: its line of fire, from the boss through the player, destroys a battery it reaches.
    if (battery) this.destroyBattery(battery, context, { byBeam: true });
  }
  // Its line of fire, from its centre through the player and on: the first Inert Guardian on it, and whether it
  // crossed a wall. WIKI: "standing behind a wall" takes a third off. OBS (REC, 17 of 20 beams): the beams cut by a
  // third were those whose line, past the players, ran into a wall of the room's east or west side (ids.js,
  // beamWalls), and every beam that destroyed an Inert Guardian was cut so: the low walls stand before them, and the
  // beam goes on through to them. It stops at the first (OBS (REC): one destroyed a beam, 18 of 18).
  beamLine(boss, target, world) {
    const [cx, cy] = centreOf(boss.position);
    const dx = target[0] - cx;
    const dy = target[1] - cy;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    if (steps === 0) return { battery: null, wall: false };
    let wall = false;
    for (let step = 1; step <= 64; step++) {
      const tile = [Math.round(cx + (dx * step) / steps), Math.round(cy + (dy * step) / steps)];
      if (tile[0] < 0 || tile[1] < 0 || tile[0] > 63 || tile[1] > 63) break;
      const battery = batteries.find((entry) => this.batteriesLeft.has(entry.id) && world.getNpc(entry.id)?.alive && within(entry.position, batterySize, tile));
      if (battery) return { battery, wall };
      if (beamWalls.has(tile.join())) wall = true;
    }
    return { battery: null, wall };
  }

  // --- the batteries ---------------------------------------------------------------------
  // Destroyed: its blast hurts the boss (WIKI), and a few ticks later rubble stands
  // where it stood (OBS (REC): its form changes; here the battery makes way for an
  // actor of that form, which nothing removes). Killed by the player, the default
  // scene plays its death; destroyed by the beam, it is played here.
  destroyBattery(battery, context, { byBeam = false } = {}) {
    if (!this.batteriesLeft.delete(battery.id)) return;
    const actor = context.world.getNpc(battery.id);
    if (actor && byBeam) {
      // OBS (REC, 18 of 18): one hitsplat of all its hitpoints left, as the beam reaches it.
      context.tickEvents.emit({ type: "hitsplat_spawned", targetId: battery.id, amount: actor.vitals.hp, hitsplatType: "damage" });
      actor.vitals = { ...actor.vitals, hp: 0 };
      actor.untargetable = true;
      this.visual(context, { animations: [[battery.id, "destroyed"]] });
    }
    this.later(batteryWreckTicks, (ctx) => {
      if (ctx.world.getNpc(battery.id)) ctx.despawnNpc(battery.id);
      ctx.spawnNpc(batteryDefinition.createActor(
        {
          id: battery.id + "-rubble", kind: "npc", role: "minion", npcTypeId: npcTypeIds.batteryDestroyed, archetypeId: "archive-guardian-rubble", size: batterySize, alive: true, untargetable: true,
          position: [...battery.position], previousPosition: [...battery.position], facing: 0, history: new Map(),
          vitals: { hp: 1, maxHp: 1 }, formulaStats: null,
          combat: { attackSpeed: 4, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { ...animations } },
        },
        {},
      ));
    });
    this.later(batteryBlastTicks, (ctx) => this.blast(ctx));
  }
  // A destroyed battery's blast reaches the boss: a hitsplat of what it takes. As it falls, nothing (inferred: as
  // every other hit on it then).
  blast(context) {
    const boss = this.boss(context.world);
    if (!boss?.alive || this.phase === "dead") return;
    const splat = (amount) => context.tickEvents.emit({ type: "hitsplat_spawned", targetId: bossActorId, amount, hitsplatType: "damage" });
    if (this.phase === "grounded") {
      const taken = Math.min(boss.vitals.hp - 1, Math.floor(groundedHitpoints * batteryHealthShare));
      boss.vitals = { ...boss.vitals, hp: boss.vitals.hp - taken };
      this.health = boss.vitals.hp;
      splat(taken);
      return;
    }
    if (this.phase !== "flying") return;
    const blast = Math.floor(shieldHitpoints * batteryShieldShare);
    if (boss.vitals.hp > blast) {
      boss.vitals = { ...boss.vitals, hp: boss.vitals.hp - blast };
      splat(blast);
      return;
    }
    // WIKI: enraged, what the shield cannot take reaches its hitpoints, at most 15% of them. OBS (REC, a duo): a
    // blast of 220 on 214 of shield showed 214, and 6 came off its hitpoints.
    splat(boss.vitals.hp);
    const overflow = this.enraged ? Math.min(blast - boss.vitals.hp, Math.floor(groundedHitpoints * batteryHealthShare)) : 0;
    this.health = Math.max(1, this.health - overflow);
    this.loseShield(boss, context);
  }

  // --- the player's hits -------------------------------------------------------------------
  getEngineRules() {
    return {
      playerDamageOnNpc: (damage, { target, attack }) => {
        if (target.id === bossActorId) spareTheEyesDrain(attack);
        return this.playerDamage(damage, target);
      },
      validateAttack: (attackKind, targetId, rules) => {
        // WIKI: "immune to Ancient Magicks": a spell of that book splashes on it (inferred: a miss, as the
        // engine gives a refused attack; the game's message for it is not known).
        if (attackKind.startsWith("magic")) return targetId === bossActorId && castsAncientMagicks(rules?.player) ? false : null;
        if (!attackKind.startsWith("melee")) return null;
        // WIKI: the north-west battery only in ranged and magic's reach.
        if (targetId === "archive-battery-nw") return false;
        // OBS (REC): "It's flying too high to hit using melee." WIKI: a halberd reaches it.
        if (targetId === bossActorId && (this.phase === "flying" || this.phase === "falling")) return getWeaponCategory(rules?.player?.equipment?.weapon) === "polearm" ? null : false;
        return null;
      },
    };
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    const battery = batteries.find((entry) => entry.id === defeat.npcId);
    if (battery) {
      this.destroyBattery(battery, context);
      return;
    }
    if (defeat.npcId !== bossActorId) return;
    this.phase = "dead";
    this.tasks = [];
    this.pending = [];
    this.beam = null;
    this.mushrooms = [];
    for (const vine of [...this.vines]) this.removeVine(vine, context);
    const boss = this.boss(context.world);
    if (boss) this.visual(context, { graphics: [onActor(spotAnims.death, boss, 0, 200)] });
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + deathTicks, primaryActorId: bossActorId, completionActorIds: [bossActorId, ...batteries.map(({ id }) => id)] };
  }
  // The boss hitpoints control (and setBossHp): what it sets is what the bar shows,
  // its shield while it flies, its hitpoints while it is grounded.
  syncBossHp(hp) {
    if (this.phase === "grounded") this.health = hp;
  }
  getOutcome() {
    return this.outcome;
  }
  // The replay's auto markers (client/replay/markers.js).
  getAutoMarkers() {
    if (this.enraged) return [{ id: "enrage", label: "enrage" }];
    return this.phase === "grounded" ? [{ id: "grounded", label: "grounded" }] : [];
  }
  // The scene draws the mushrooms from this (presentation.js); a script reads what is coming
  // (tools/determinism/scenarios/archive-guardian.mjs).
  getSnapshot() {
    return {
      kind: this.kind,
      state: {
        phase: this.phase,
        enraged: this.enraged,
        shield: this.phase === "flying" ? (this.world?.getNpc(bossActorId)?.vitals.hp ?? this.shield) : this.shield,
        health: this.health,
        nextAttackAt: this.nextAt,
        riseAt: this.riseAt,
        mushrooms: this.mushrooms.map(({ tile, bornAt, burstAt }) => ({
          tile: [...tile],
          stage: burstAt !== null ? "bursting" : this.now - bornAt >= mushroomRipeTicks ? "ripe" : "growing",
        })),
        vines: this.vines.map(({ tile, bornAt }) => ({ tile: [...tile], bornAt })),
        beamLandsAt: this.beam?.landsAt ?? null,
        batteries: batteries.filter(({ id }) => this.batteriesLeft.has(id)).map(({ id }) => id),
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel(npcId) {
    if (npcId === bossActorId) return "Archive Guardian";
    return npcId.startsWith("archive-battery") ? "Inert Guardian" : "Vine";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
}

// How a run takes over a recorded fight (takeover.js): its numbers, handed to it.
export const archiveGuardianTakeoverRules = {
  kind: archiveGuardianKind,
  mapSquare,
  ids: { ...npcTypeIds, forms: [npcTypeIds.dormant, npcTypeIds.flying, npcTypeIds.grounded, npcTypeIds.defeated] },
  seqs: seqIds,
  mushroomLocs,
  bossSize,
  batteries: batteries.map(({ id, position }) => ({ id, position })),
  shieldHitpoints, groundedHitpoints, batteryHitpoints, enrageBelow,
  wakeTicks, firstAttackTicks, attackSpeed, afterRiseTicks, chaseAttackDelay, fallTicks, groundedTicks,
  vineFirstTicks, vineEveryTicks, rockImpactTicks, slamImpactTicks, beamImpactTicks, mushroomRipeTicks,
  enragedMushroomToBeam, enragedBeamToMushroom, batteryBlastTicks,
  baseDefence, defenceFloor, baseMagic, defenceLostPerHit, magicGainedPerHit,
};

export const archiveGuardianDefinition = {
  kind: archiveGuardianKind,
  factory: (options) => new ArchiveGuardianEncounter(options?.takeover),
  descriptor: {
    kind: archiveGuardianKind,
    displayName: "Archive Guardian",
    description: "The Fractured Archive's first boss. Break its shield to ground it, dodge vines and mushrooms, destroy the batteries, and survive the Hyper Beam.",
    mapSquare: archiveGuardianMapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "ARCHIVE GUARDIAN DEFEATED", accent: "gold" },
    isWorkInProgress: true,
    loadouts: archiveGuardianLoadouts,
  },
  controls: { defaultMechanicsConfig: {}, mechanicsToggles: [], debugActions: [] },
  // Taking over a recording of a fight of its (engine/recordingTakeover.js, takeover.js).
  recordingTakeover: {
    kindOf: (observation, asked) => archiveGuardianKindOf(observation, asked, archiveGuardianTakeoverRules),
    read: (observation, { toLocal, recording }) => readArchiveGuardianTakeover(observation, { toLocal, recording }, archiveGuardianTakeoverRules),
  },
};
export { archiveGuardianDefinition as definition };
export const order = 86;
// Its stats and grounded hitpoints for the sandbox's entry of it (sandbox.js): it is not in the monster table.
export { bossStats as archiveGuardianStats, groundedHitpoints as archiveGuardianHitpoints };
