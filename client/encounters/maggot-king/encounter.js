// The Maggot King (https://oldschool.runescape.wiki/w/Maggot_King), in his
// lair on Vampyrium, after The Blood Moon Rises.
//
// He keeps behind a row of bones north of the player's floor (15 x 4 tiles)
// and fights in rotations, each ended by a screech:
// - far (y 39), spits: ranged first, then magic and ranged in turn, one
//   style a rotation. A spit hits up to 46, all of it stopped by the right
//   protection prayer, and splashes bile on the player's tile and two beside
//   it: poisonous from a ranged one, sticky from a magic one (floor.js);
// - near, on the bones (y 37), once below two thirds of his hitpoints: head
//   slams every 4 ticks (a tick later for each step he takes to the player's
//   column first) on a 3 x 4 in front of him, up to 55 (35 through
//   Protect from Melee), each with three biles. Far and near take turns from
//   then on; below a fifth he stays near for good.
// A rotation is 4 to 8 attacks, 5 the likeliest. A screech: a protection prayer up on its
// fourth and fifth ticks is hurt, his Defence is halved meanwhile, and ten
// piles of carrion are thrown onto the floor, each breaking into fragments,
// which stay as carrion; from 85% of his hitpoints, larvae too (larvae.js).
//
// Fire spells burn him and lower his Magic defence; he is weak to fire far
// away, hardly near. A melee hit as a slam lands is a punish: it costs the
// weapon no time and does half as much again, and a crush one rarely misses.
//
// Sources: OBS is 15 kills (kill counts 686 to 700) of one player's Outside
// recordings, 80 screeches, 152 slams, 324 spits and 86 larvae among them;
// WIKI the Maggot King and its Strategies page; CACHE and tsps RSPSApp/tsps
// docs/maggot-king.md, which read the cache and the wiki. Numbers no source
// gives are marked inferred. His hitpoints at a screech are those after the
// hits of its tick (OBS: a larva at 1255 after a tick that began at 1294, none
// at 1290).
//
// ponytail: not yet: sounds of the encounter's own (those of the sequences'
// frames play). His fire weakness is the engine's (playerAttack/plan.js), with
// the table's weakness of each of his three sets of stats on his formulaStats.
import { getMonsterElementalWeakness, getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { applyBurnStack } from "../../engine/specialAttacks.js";
import { getRangedDefenceType, getWeaponFormulaStyle } from "../../engine/weapons.js";
import { getActiveSpell } from "../../data/weaponCategories.js";
import { combatSpells } from "../../data/combatSpells.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, getProjectileSourcePosition } from "../shared/npcHelpers.js";
import { emitInfernoNpcAttack, emitInfernoVisual } from "../inferno/events.js";
import {
  npcTypeIds, seqIds, spotAnims, locIds, floor, bossSize, farY, nearY, farX, nearX, bossStart, playerStart,
  onFloor, centreX,
} from "./ids.js";
import { Floor } from "./floor.js";
import { Larvae, larvaDefinition, flightTicks as larvaFlightTicks } from "./larvae.js";
import { maggotKingKindOf, readMaggotKingTakeover } from "./takeover.js";
import { maggotKingLoadouts } from "./loadouts.js";
import { maggotKingCombatAchievements } from "./combatAchievements.js";

export const maggotKingKind = "maggot_king";
// CACHE: region 11645, the square the lair's instance copies (OBS).
export const maggotKingMapSquare = { x: 45, y: 125 };
export const bossActorId = "maggot-king";

const firstAttackTick = 4; // OBS: his first spit 3 to 5 ticks into the first four recordings
const firstSpeed = 6; // OBS 15 kills: before the first screech (67 gaps of 67)
const distantSpeed = 5; // OBS 15 kills, WIKI: a tick faster after it (198 of 198)
const slamSpeed = 4; // OBS 15 kills (117 of 117)
// A rotation is 4 to 8 attacks (WIKI, tsps), and not each as often. OBS (44
// kills of December 2026, Encounter Recorder recordings of ja's, phas3r_im's
// and uim_evelyn's): the 169 complete far rotations were of 4 (34), 5 (68), 6
// (44), 7 (21) and 8 attacks (2), much the same for each of the three players;
// the chances are those shares. (The 15 kills before had none of 8 in 80.) A
// near rotation is drawn the same: inferred, since a slam he has no one to
// land on is not seen (97 near rotations: 3 to 7 slams, in 16 to 38 ticks).
const rotationShares = [[4, 34], [5, 68], [6, 44], [7, 21], [8, 2]];
const rotationTotal = rotationShares.reduce((sum, [, share]) => sum + share, 0);
// OBS 15 kills: from a screech to the next rotation's first attack, 13 ticks
// while his hitpoints are high, 11 below: 13 after every screech at 1053 and
// up (29 of 29, all far), 11 after those at 1042 and below (2 far, 47 near or
// leaving it; once 12). inferred: the line at 1050 (70%).
const afterScreech = { high: 13, low: 11 };
const slowScreechHp = 1050;
// His hitpoints at a screech, OBS 15 kills: a larva at 1274 and below, none
// at 1290 and up (WIKI: about 1250); near at 983 and below, far at 1017 and up
// (WIKI: about 980); near for good at 303 and below, back far at 350 and up
// (WIKI: about 305). Below the line of the fill (larvae.js), four larvae.
const larvaHp = 1275;
const meleeHp = 1000;
const finalHp = 305;
// OBS 15 kills: the fill at 296 and below (7 screeches), one larva at 303 and 305; WIKI: about 299.
const fillHp = 299;
const spitMaxHit = 46; // WIKI
const spitTicks = 2; // OBS 15 kills: the hit lands 2 ticks after the spit (324 of 324; the projectile flies from 45 to 60 cycles)
// WIKI (Maggot King/Strategies): the ranged spit "will also poison the player
// starting at 8 damage": 40 on the engine's scale (ceil(40 / 5) = 8). OBS (a
// player's own fights, 2026-11-26): it poisons through Protect from Missiles
// too, unless the player is immune; the engine poisons on an accurate hit. The
// 15 recorded kills cannot show it: every player was immune.
const spitPoison = 40;
const bileTicks = 3; // OBS 15 kills: the bile lies 3 ticks after the spit lands (324 of 324; its drops fall 90 cycles)
// His Defence is halved (TABLE "Roaring") from 3 to 8 ticks into a screech
// (inferred: the time the player's protection prayer was down in the first 23).
const roarWindow = [3, 8];
// OBS 15 kills: a protection prayer up hurts 3 and 4 ticks into a screech,
// not 2 (up then in 7 screeches, never hurt) nor 5 to 9 (kill 692, up from 4
// to 9, hurt once); hurt at 4 in both screeches it was up then (kills 692,
// 694). WIKI: 15 to 25, "up to three times". OBS: 2 and 18, the prayer kept
// up, the points drained by half the damage (9 of 18).
const screechHurts = [3, 4];
const screechDamage = [2, 25];
const screechSource = "Screech";
const throwTick = 3; // OBS 15 kills: shadows, piles thrown (79 screeches), larvae launched (86 of 86), the roar's graphic
const pileTicks = 4; // OBS 15 kills: projectile 3796 flies 120 cycles; a pile hits 7 ticks into the screech (3 of 3)
const fragmentTicks = 2; // OBS 15 kills: projectile 3797 flies 60 cycles; a fragment hits 9 ticks into the screech (32 of 32), carrion lies from then (79 of 79)
const pileMaxHit = 25; // WIKI; OBS 15 kills: 10, 11 and 20, without a protection prayer
// OBS 15 kills: 3 to 6, all 32 fragments that hit (WIKI: up to 10), with
// Protect from Missiles or Magic up too (3 of them).
const fragmentDamage = [3, 6];
// OBS: five piles to each half of the floor, as the server lists them: the
// east's x 31 to 38, the west's 24 to 32 (79 screeches of 15 kills).
const halves = [[31, 38], [24, 32]];
const pilesPerHalf = 5;
// OBS 15 kills: a pile breaks into 4 fragments on the floor's tiles around
// it that no fragment of an earlier pile has taken, fewer where fewer are
// left (778 of 786 piles); never off the floor, never two on a tile (2919 fragments).
const fragmentsPerPile = 4;
const slamMaxHit = 55; // WIKI
const slamPrayed = 0.64; // WIKI: 35 of 55 through Protect from Melee
const slamTicks = 2; // OBS 15 kills: graphic 2953 on the twelve tiles and the biles land 2 ticks after the slam (152 of 152)
const slamBiles = 3; // OBS 15 kills (152 of 152), WIKI
const drainsRestored = 9; // WIKI: drained Defence is restored after a screech (inferred: as it ends)
const deathTicks = 8; // OBS 15 kills: the corpse 8 ticks after the killing hit (his death sequence 1 after it, 13 of 15)
const farReach = 4; // OBS 15 kills: far, he walks till the player is within 4 columns of his middle (2295 of 2295 ticks)
const burnDefence = 20; // WIKI: his Magic defence per stack of burn
const burnPulses = 5; // WIKI: 5 burn damage a fire spell
// WIKI: the first hitsplat of a punish. OBS 15 kills, Dharok's greataxe on
// crush: the largest punish 1.50 times the largest other hit, the mean 1.53
// times, each scaled by the hitpoints the player was missing.
const punishBonus = 1.5;
// WIKI: a crush punish rolls against an 85% lower defence roll. OBS 15 kills:
// 7 of 148 crush punishes missed, 29 of 97 other crush hits; that miss rate
// gives a punish 4.4% to miss.
const crushPunishDefence = 0.15;
// The fire spells that burn him: WIKI (Elemental weakness), the standard spellbook's strikes to surges of fire.
const fireSpells = new Map(combatSpells.filter((spell) => spell.element === "fire" && spell.spellbook === "standard").map((spell) => [spell.name, spell]));
const fireSpell = (name) => fireSpells.get(name) ?? null;

// TABLE: his three sets of stats. Far: Magic defence +150, 80% weak to fire;
// near: +400, 5%; roaring (screeching): Defence 100.
const versions = Object.fromEntries(
  ["Far", "Nearby", "Roaring"].map((version) => [
    version,
    { ...getMonsterFormulaStats(npcTypeIds.king, version), elementalWeakness: getMonsterElementalWeakness(npcTypeIds.king, version) },
  ]),
);

const bossDefinition = defineNpc({
  id: "maggot-king",
  move: ({ actor, context, config }) => config.moveBoss(actor, context),
  tick: ({ actor, context, config }) => config.bossTurn(actor, context),
});

const clamp = (value, { min, max }) => Math.max(min, Math.min(max, value));
const onTile = (spotAnimId, position, delayCycles = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height: 0, delayCycles, onGround: true });
const tileProjectile = (spotAnimId, from, to, startDelayCycles, endDelayCycles, startHeight, endHeight, slope) => ({
  spotAnimId, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target: { kind: "tile", position: [...to] },
  startDelayCycles, endDelayCycles, slope, startOffset: 0, startHeight, endHeight,
});
// A run that takes over a recorded fight (takeover.js, restore): the larvae it starts with beside him, for
// createNpcs, and their flight, drawn again on its first tick. Kept off the encounter, out of its state: a run
// that takes nothing over is as it was.
const restoredActorsOf = new WeakMap();
const restoredVisualsOf = new WeakMap();
// The slam's twelve tiles, in front of his middle (headSlam).
const slamTilesOf = ([x]) => {
  const middle = x + (bossSize >> 1);
  const tiles = [];
  for (let tx = middle - 1; tx <= middle + 1; tx++) for (let y = floor.minY; y <= floor.maxY; y++) if (onFloor([tx, y])) tiles.push([tx, y]);
  return tiles;
};
const neighbours = ([x, y]) => [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([dx, dy]) => [x + dx, y + dy]);
const protectionPrayers = new Set(["ProtectMagic", "ProtectRange", "ProtectMelee"]);

// The spell of the player's next attack, a cast or the autocast; null for none.
function playerSpellName(player) {
  if (!player) return null;
  if (player.manualCastSpell) return typeof player.manualCastSpell === "string" ? player.manualCastSpell : (player.manualCastSpell.name ?? null);
  const spell = getActiveSpell({
    weaponId: player.equipment?.weapon, selectedStyleIndex: player.selectedAttackStyleIndex,
    selectedSpell: player.combatSupplies?.selectedSpell, spellbook: player.combatSupplies?.spellbook ?? "arceuus",
  });
  return spell?.name ?? null;
}
// The style of the player's next attack: "magic", "ranged" or "melee_<type>".
function playerFormulaStyle(player) {
  if (!player) return "";
  return playerSpellName(player) ? "magic" : getWeaponFormulaStyle(player.equipment?.weapon, player.selectedAttackStyleIndex);
}

class MaggotKingEncounter {
  kind = maggotKingKind;
  constructor(takeover = null) {
    // The recorded moment the run takes over (takeover.js), from its options: fixed for the run, not state.
    if (takeover) Object.defineProperty(this, "takeover", { value: takeover });
    this.floor = new Floor(this);
    this.larvae = new Larvae(this);
    this.definitions = new NpcDefinitionRegistry([bossDefinition, larvaDefinition].map((definition) => definition.register(this)));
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
    this.phase = "distant"; // "distant" | "melee" | "dead"
    this.style = "range"; // of the distant rotations: ranged first (WIKI, OBS)
    this.speed = firstSpeed;
    this.attacksLeft = this.rotationLength();
    this.nextAt = firstAttackTick;
    this.final = false;
    this.filled = false;
    this.movement = "far"; // "far" | "near" | "hold" | "ascend"
    this.screechAt = null;
    this.slam = null; // { tiles, landsAt }
    this.incoming = []; // what will land where: { kind: "bile" | "slam" | "pile" | "fragment", tiles, landsAt }
    this.punish = null;
    this.lastTargetId = null;
    this.playerWas = null; // the player's tile as the tick began
    this.stepChecked = null; // { tick, step, wanted }: slamStep's answer for a tick
    this.begun = false; // he has had his first turn (an attack or a screech)
    this.wentFar = true; // a far rotation has been fought: the next far one takes the other style
    this.floor.reset();
    this.larvae.reset();
  }
  // The fight as a recording had it at the tick the run takes over (takeover.js says what each field is). Every
  // run start begins there again.
  restore(takeover) {
    this.begun = takeover.begun;
    this.phase = takeover.phase;
    this.style = takeover.style;
    this.wentFar = true;
    this.speed = takeover.speed;
    this.final = takeover.final;
    this.filled = takeover.filled;
    this.movement = takeover.movement;
    this.screechAt = takeover.screechAt;
    this.slam = takeover.slam && { tiles: takeover.slam.tiles.map((tile) => [...tile]), landsAt: takeover.slam.landsAt };
    this.lastHitAt = takeover.lastHitAt;
    this.nextAt = takeover.nextAt;
    // The turns his rotation has left, drawn again as he draws them, knowing how many he has taken.
    const [min, max] = takeover.rotationLeft;
    const done = takeover.turnsTaken;
    this.attacksLeft = min === max ? min : this.rotationLength(done + min) - done;
    for (const { tile, kind } of takeover.floor) this.floor.place(tile, kind);
    for (const { tiles, kind, landsAt } of takeover.biles) {
      this.expect("bile", tiles, landsAt);
      this.later(landsAt, () => tiles.forEach((tile) => this.floor.place(tile, kind)));
    }
    this.larvae.nextSide = takeover.nextSide;
    const larvae = this.larvae.restore(takeover.larvae);
    restoredActorsOf.set(this, larvae);
    const flying = larvae.filter((larva) => larva.state.landsAt > 0);
    restoredVisualsOf.set(this, { animations: flying.map((larva) => ({ actorId: larva.id, clipId: "flight", delayCycles: 0 })), projectiles: [], graphics: [] });
  }
  // The rotation he opens with. In the game he opens far, at full hitpoints.
  // Hitpoints set before his first turn (the practice panel's "Boss health",
  // during the countdown) open the run in the phase they call for, as after
  // a screech at them (inferred: no recording starts below full): near below
  // meleeHp, near for good below finalHp, the first far rotation ranged.
  openAt(hp) {
    if (this.begun) return;
    const near = hp <= meleeHp;
    this.phase = near ? "melee" : "distant";
    this.movement = near ? "near" : "far";
    this.final = hp <= finalHp;
    this.wentFar = !near;
  }
  // How many attacks the next rotation has (rotationShares).
  rotationLength(minimum = 0) {
    // Condition the recorded distribution on the attacks already observed.
    const eligible = minimum ? rotationShares.filter(([length]) => length >= minimum) : rotationShares;
    const total = minimum ? eligible.reduce((sum, [, share]) => sum + share, 0) : rotationTotal;
    let roll = this.random() * total;
    for (const [attacks, share] of eligible) if ((roll -= share) < 0) return attacks;
    return rotationShares.at(-1)[0];
  }
  randomInt(low, high) {
    return low + Math.floor(this.random() * (high - low + 1));
  }
  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }
  later(ticks, task) {
    this.tasks.push({ tick: this.now + ticks, task });
  }
  expect(kind, tiles, landsAt) {
    this.incoming.push({ kind, tiles: tiles.map((tile) => [...tile]), landsAt });
  }
  boss(world) {
    return world.getNpc(bossActorId);
  }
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
    const start = this.takeover?.boss.position ?? bossStart;
    boss.position = [...start];
    boss.previousPosition = [...start];
    boss.formulaStats = structuredClone(versions.Far);
    if (!this.takeover) this.openAt(boss.vitals.hp); // a setting changed during the countdown keeps the hitpoints set before it
  }
  // The practice panel set his hitpoints (SimulationEngine.setBossHp).
  syncBossHp(hp) {
    this.openAt(hp);
  }
  createNpcs() {
    const hp = getMonsterHitpoints(npcTypeIds.king); // TABLE: 1500
    const boss = bossDefinition.createActor(
      {
        id: bossActorId, kind: "npc", role: "boss", npcTypeId: npcTypeIds.king, archetypeId: "maggot_king", size: bossSize, alive: true,
        // OBS: he faces south all fight, and walks sideways (his walk's left and right).
        position: [...bossStart], previousPosition: [...bossStart], facing: 0, lockedFacing: 0, history: new Map(),
        vitals: { hp, maxHp: hp },
        formulaStats: structuredClone(versions.Far),
        combat: {
          attackSpeed: firstSpeed, attackRange: 64, attackStyle: "range", nextActionTick: Infinity, targetId: "player", lastAttackTick: null,
          animations: { idle: null, walk: null, run: null, attack: null, death: null },
        },
      },
      {},
    );
    if (!this.takeover) return [boss];
    // A run that takes over: him as the recording had him, and the larvae beside him (restore).
    const { position, hp: hpNow } = this.takeover.boss;
    Object.assign(boss, { position: [...position], previousPosition: [...position] });
    boss.vitals.hp = hpNow;
    return [boss, ...(restoredActorsOf.get(this) ?? [])];
  }

  // --- every tick ----------------------------------------------------------
  // Before the NPCs: what is due, his stats for the tick, the leeches and the screech.
  resolveHazards(context) {
    this.now = context.tick;
    this.world = context.world;
    // A run that takes over draws again, on its first tick, the larvae already in the air (restore).
    if (restoredVisualsOf.has(this) && context.tick === 1) emitInfernoVisual(context.tickEvents, restoredVisualsOf.get(this));
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    this.incoming = this.incoming.filter((entry) => entry.landsAt > this.now);
    const boss = this.boss(context.world);
    if (boss?.alive) this.updateStats(boss, context.world.getPlayer());
    const damages = [...this.larvae.leech(context), ...this.drainPending()];
    const player = context.world.getPlayer();
    if (boss?.alive && player.alive && this.screeching(screechHurts) && protectionPrayers.has(player.activePrayer)) {
      damages.push({ baseDamage: screechDamage, attackType: "typeless", source: screechSource, playerPosition: [...player.position] });
      // OBS: the message as it hurts (2 of 2).
      context.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: "The Maggot King's screech disrupts your concentration!" }] });
    }
    return damages;
  }
  // After the player has moved: bile underfoot, and who stands under a larva.
  processPostTick(context) {
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    const player = context.world.getPlayer();
    this.playerWas = [...player.position];
    const damages = player.alive && this.phase !== "dead" ? this.floor.step(player, context) : [];
    this.larvae.watch(context);
    return damages;
  }
  takeDueTask() {
    const index = this.tasks.findIndex((entry) => entry.tick <= this.now);
    return index < 0 ? null : this.tasks.splice(index, 1)[0];
  }
  drainPending() {
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  screeching(window = roarWindow, tick = this.now) {
    return this.screechAt !== null && tick >= this.screechAt + window[0] && tick <= this.screechAt + window[1];
  }
  // Which of his three sets of stats, with his burn's Magic defence off it.
  version(boss) {
    if (this.screeching()) return "Roaring";
    return boss.position[1] === nearY ? "Nearby" : "Far";
  }
  updateStats(boss, player) {
    const version = this.version(boss);
    const stats = structuredClone(versions[version]);
    stats.defensive.magic = Math.max(0, stats.defensive.magic - burnDefence * (boss.burnStacks?.length ?? 0)); // inferred: never below 0
    // The crush punish's lower defence roll, as a lower crush bonus for the tick the slam lands.
    if (this.isSlamTick(this.now) && playerFormulaStyle(player) === "melee_crush") stats.defensive.crush = Math.floor((stats.defensive.crush + 64) * crushPunishDefence) - 64;
    boss.formulaStats = stats;
  }

  // --- his movement --------------------------------------------------------
  // Far, he keeps the player within 4 columns of his middle (OBS); near, he
  // walks his middle over the player's column, until his first slam; after
  // a near rotation's screech he keeps to the player's column 2 ticks more,
  // then goes back up (OBS). A tile a tick, diagonally where he can.
  moveBoss(boss, context) {
    if (!boss.alive) return [];
    const player = context.world.getPlayer();
    // Between slams he stands. On the tick a slam is due he slams if the player
    // is within a column of his middle, and otherwise steps a tile toward the
    // player's column and tries again the tick after (slamStep).
    // Check the first due slam before the approach step changes the distance.
    if (this.movement === "near" && boss.position[1] === nearY && context.tick >= this.nextAt) this.slamStep(boss, context);
    if (this.movement === "hold") {
      if (!this.slamStep(boss, context)) return [];
      const [x, y] = boss.position;
      return [{ npcId: boss.id, path: [[x + Math.sign(this.stepChecked.wanted - x), y]] }];
    }
    const [x, y] = boss.position;
    let target;
    if (this.movement === "near") target = [clamp(player.position[0] - (bossSize >> 1), nearX), nearY];
    else if (this.movement === "ascend") target = [clamp(x, farX), farY];
    else {
      const middle = x + (bossSize >> 1);
      let wanted = x;
      if (player.position[0] > middle + farReach) wanted = player.position[0] - farReach - (bossSize >> 1);
      else if (player.position[0] < middle - farReach) wanted = player.position[0] + farReach - (bossSize >> 1);
      target = [clamp(wanted, farX), farY];
    }
    if (this.movement === "ascend" && y === farY) this.movement = "far";
    const step = [x + Math.sign(target[0] - x), y + Math.sign(target[1] - y)];
    if (step[0] === x && step[1] === y) return [];
    return [{ npcId: boss.id, path: [step] }];
  }

  // Whether, on this tick, he steps toward the player's column in place of the
  // slam that is due. OBS 68 kills (2026-12-10): he never moved in the 3 ticks
  // after a slam; the next came 4 ticks on with the player within a column of
  // his middle the tick before (300 of 300), and with the player 2 columns
  // off he stepped a tile on that tick and slammed the tick after (222 of
  // 237; the rest stepped again). The player's tile is the one he stood on as
  // the tick began. Inferred: the same before a rotation's first slam, and at
  // the end of his reach he slams where he is.
  slamStep(boss, context) {
    if (this.stepChecked?.tick === context.tick) return this.stepChecked.step;
    const [x, y] = boss.position;
    const seen = this.playerWas ?? context.world.getPlayer().position;
    const wanted = clamp(seen[0] - (bossSize >> 1), nearX);
    const due = this.phase === "melee" && this.attacksLeft > 0 && y === nearY && context.tick >= this.nextAt;
    const step = due && wanted !== x && Math.abs(seen[0] - centreX(boss)) > 1;
    this.stepChecked = { tick: context.tick, step, wanted };
    return step;
  }

  // --- his turn ------------------------------------------------------------
  bossTurn(boss, context) {
    this.now = context.tick;
    const result = { environmentalDamages: [], npcAttacks: [] };
    const player = context.world.getPlayer();
    if (!boss.alive || !player.alive || this.phase === "dead" || context.tick < this.nextAt) return result;
    this.begun = true;
    if (this.attacksLeft <= 0) {
      this.screech(boss, context);
      return result;
    }
    if (this.slamStep(boss, context)) return result;
    this.attacksLeft--;
    if (this.phase === "melee") {
      this.headSlam(boss, context);
      this.nextAt = context.tick + slamSpeed;
      return result;
    }
    result.npcAttacks.push(this.spit(boss, player, context));
    this.nextAt = context.tick + this.speed;
    return result;
  }
  animate(context, clipId, graphics = [], projectiles = []) {
    emitInfernoVisual(context.tickEvents, { animations: clipId ? [{ actorId: bossActorId, clipId, delayCycles: 0 }] : [], projectiles, graphics });
  }

  // A spit at the player's tile: it hits 2 ticks later (prayer as it lands),
  // and its drops fall on that tile and two around it, bile 3 ticks after.
  spit(boss, player, context) {
    const style = this.style;
    const attack = rollNpcAttack({
      attacker: boss,
      target: player,
      plan: {
        formulaStyle: style === "range" ? "ranged" : "magic", damageType: style, attackKind: style === "range" ? "range_arrow" : "magic_fire",
        maxHit: spitMaxHit, impactDelayTicks: spitTicks, prayerCheckAt: "impact", sourceDeathPolicy: "persist",
      },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for the Maggot King");
    const spotAnimId = style === "range" ? spotAnims.rangedSpit : spotAnims.magicSpit;
    // OBS: the spit flies from 45 to 60 cycles, from 260 to 100 high, slope 5, starting 370 out of his middle.
    const projectile = {
      spotAnimId, sourcePosition: getProjectileSourcePosition(boss), target: buildActorVisualTarget(player),
      startDelayCycles: 45, endDelayCycles: 60, slope: 5, startOffset: 370, startHeight: 260, endHeight: 100,
    };
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: style, kind: "maggot_king_" + style, impactDelayTicks: spitTicks, projectiles: [projectile] });
    boss.facing = boss.lockedFacing ?? 0; // the helper turns him to the player
    const tile = [...player.position];
    this.later(spitTicks, (ctx) => this.splash(ctx, tile, style === "range" ? "poison" : "sticky", spotAnimId));
    return style === "range" ? { ...attack, applyPoison: spitPoison } : attack;
  }
  // OBS: the tile and two of its eight neighbours on the floor, at random.
  splash(context, tile, bile, spotAnimId) {
    const around = neighbours(tile).filter(onFloor);
    const tiles = [tile];
    while (tiles.length < 3 && around.length) tiles.push(around.splice(Math.floor(this.random() * around.length), 1)[0]);
    // OBS: graphic 3999 on each, and drops falling onto them (the spit's own projectile, 100 high to the floor in 90 cycles, slope 50).
    this.animate(context, null, tiles.map((t) => onTile(spotAnims.splat, t)), tiles.map((t) => tileProjectile(spotAnimId, tile, t, 0, 90, 100, 0, 50)));
    this.expect("bile", tiles, this.now + bileTicks);
    this.later(bileTicks, () => tiles.forEach((t) => this.floor.place(t, bile)));
  }

  // The 3 x 4 in front of his middle: debris shows on it at once, it lands 2
  // ticks later with three biles of one kind (OBS 15 kills: 152 slams).
  headSlam(boss, context) {
    if (this.movement === "near") this.movement = "hold";
    const middle = centreX(boss);
    const tiles = [];
    for (let x = middle - 1; x <= middle + 1; x++) for (let y = floor.minY; y <= floor.maxY; y++) if (onFloor([x, y])) tiles.push([x, y]);
    const landsAt = context.tick + slamTicks;
    this.slam = { tiles, landsAt };
    const biles = [...tiles];
    const chosen = [];
    while (chosen.length < slamBiles && biles.length) chosen.push(biles.splice(Math.floor(this.random() * biles.length), 1)[0]);
    // OBS 15 kills: the three of a slam are of one kind (152 of 152), poisonous
    // or sticky as it falls (83 and 69).
    const kind = this.random() < 0.5 ? "poison" : "sticky";
    const kinds = chosen.map(() => kind);
    // OBS: the biles fly from him, 50 high to the floor in 60 cycles, slope 10.
    const source = [middle, boss.position[1] + (bossSize >> 1)];
    const projectiles = chosen.map((tile, i) => tileProjectile(kinds[i] === "poison" ? spotAnims.rangedSpit : spotAnims.magicSpit, source, tile, 0, 60, 50, 0, 10));
    this.animate(context, "slam", tiles.map((tile) => onTile(spotAnims.debris, tile)), projectiles);
    this.expect("slam", tiles, landsAt);
    this.expect("bile", chosen, landsAt);
    this.later(slamTicks, (ctx) => {
      const player = ctx.world.getPlayer();
      this.animate(ctx, null, tiles.map((tile) => onTile(spotAnims.slamImpact, tile)));
      chosen.forEach((tile, i) => this.floor.place(tile, kinds[i]));
      if (player.alive && tiles.some(([x, y]) => x === player.position[0] && y === player.position[1])) {
        this.pending.push({ baseDamage: [0, slamMaxHit], attackType: "melee", source: "Head slam", prayerReduction: { type: "reduce", value: slamPrayed }, playerPosition: [...player.position] });
      }
    });
  }

  // --- the screech ----------------------------------------------------------
  screech(boss, context) {
    const tick = context.tick;
    const hp = boss.vitals.hp;
    const wasMelee = this.phase === "melee";
    let next = "distant";
    // inferred: once below a fifth he stays near, whatever larvae heal him (WIKI: he "stops retreating").
    if (this.final || hp <= finalHp) {
      next = "melee";
      this.final = true;
    } else if (hp <= meleeHp && !wasMelee) next = "melee";
    // The fill comes once, at the first screech below its line.
    const fill = !this.filled && hp <= fillHp;
    if (fill) this.filled = true;
    // OBS 15 kills: the far rotations take turns, ranged first, then magic and ranged, whatever near ones come between (59 of 59).
    if (next === "distant") {
      if (this.wentFar) this.style = this.style === "range" ? "magic" : "range";
      this.wentFar = true;
    }
    this.screechAt = tick;
    this.phase = next;
    this.speed = next === "melee" ? slamSpeed : distantSpeed;
    this.attacksLeft = this.rotationLength();
    this.nextAt = tick + (hp >= slowScreechHp ? afterScreech.high : afterScreech.low);
    this.slam = null;
    // Near, he goes on following the player's column until he moves off.
    if (wasMelee) this.movement = "near";
    this.animate(context, "screech", [{ spotAnimId: spotAnims.screech, target: buildActorVisualTarget(boss), height: 0, delayCycles: 0 }]);
    const larva = !fill && hp <= larvaHp;
    this.later(throwTick, (ctx) => {
      this.movement = next === "melee" ? "near" : wasMelee ? "ascend" : "far";
      const king = this.boss(ctx.world);
      if (!king?.alive) return;
      this.animate(ctx, null, [{ spotAnimId: spotAnims.roar, target: buildActorVisualTarget(king), height: 0, delayCycles: 0 }]);
      this.throwCarrion(ctx);
      if (fill) this.larvae.fill(ctx);
      else if (larva) this.larvae.launchOne(ctx);
    });
    this.later(drainsRestored, (ctx) => {
      const king = this.boss(ctx.world);
      if (king?.debuffs) king.debuffs = { ...king.debuffs, attackDrain: 0, strengthDrain: 0, magicDrain: 0, defenceDrain: 0 };
    });
  }
  // Ten piles, five to a half: a shadow on each as it is thrown from the
  // north; 4 ticks later it lands (up to 25 on its tile) and breaks into
  // fragments, which land 2 ticks after that (3 to 6 each) as carrion.
  throwCarrion(context) {
    const taken = new Set();
    const piles = [];
    for (const [from, to] of halves) {
      for (let n = 0; n < pilesPerHalf; n++) {
        let tile;
        do tile = [this.randomInt(from, to), this.randomInt(floor.minY, floor.maxY)];
        while (taken.has(tile.join()));
        taken.add(tile.join());
        piles.push(tile);
      }
    }
    // OBS: thrown from a tile of the dark north, beside the pile's column, y 39 to 45.
    const projectiles = piles.map((tile) => tileProjectile(spotAnims.carrion, [tile[0] + this.randomInt(-1, 1), this.randomInt(39, 45)], tile, 0, pileTicks * 30, 0, 0, 35));
    this.animate(context, null, piles.map((tile) => onTile(spotAnims.shadow, tile)), projectiles);
    this.expect("pile", piles, context.tick + pileTicks);
    this.later(pileTicks, (ctx) => this.pilesLand(ctx, piles));
  }
  pilesLand(context, piles) {
    const player = context.world.getPlayer();
    if (player.alive && piles.some(([x, y]) => x === player.position[0] && y === player.position[1])) {
      this.pending.push({ baseDamage: [0, pileMaxHit], attackType: "typeless", source: "Carrion", playerPosition: [...player.position] });
    }
    const fragments = [];
    const projectiles = [];
    const taken = new Set();
    for (const pile of piles) {
      const around = neighbours(pile).filter((tile) => onFloor(tile) && !taken.has(tile.join()));
      for (let n = 0; n < fragmentsPerPile && around.length; n++) {
        const tile = around.splice(Math.floor(this.random() * around.length), 1)[0];
        taken.add(tile.join());
        fragments.push(tile);
        projectiles.push(tileProjectile(spotAnims.fragment, pile, tile, 0, fragmentTicks * 30, 0, 0, 35));
      }
    }
    this.animate(context, null, fragments.map((tile) => onTile(spotAnims.debris, tile)), projectiles);
    this.expect("fragment", fragments, context.tick + fragmentTicks);
    this.later(fragmentTicks, (ctx) => {
      const you = ctx.world.getPlayer();
      for (const tile of fragments) {
        this.floor.place(tile, "carrion");
        if (you.alive && tile[0] === you.position[0] && tile[1] === you.position[1]) {
          this.pending.push({ baseDamage: fragmentDamage, attackType: "typeless", source: "Carrion fragment", playerPosition: [...you.position] });
        }
      }
    });
  }

  // --- the player's hits ----------------------------------------------------
  getEngineRules() {
    return {
      playerDamageOnNpc: (damage, { target, attack }) => this.playerDamage(damage, target, attack),
      playerAttackOnCooldown: (target, tick) => this.attackOnCooldown(target, tick),
      playerAttackKeepsReady: (target, tick) => this.isPunish(target, tick),
      playerAlwaysAccurate: (context, attack) => this.alwaysAccurate(context, attack),
      // OBS: the screech drains prayer by half its damage (kill 694: 9 of 18).
      onPlayerDamageTaken: (hit) => (hit.source === screechSource ? { prayerPointsDelta: -Math.floor(hit.effectiveDamage / 2) } : undefined),
    };
  }
  // OBS: a punish is on the tick a slam lands, 2 after it starts (a greataxe's
  // costless hits fell on the impacts, all five kills). WIKI: "slams down".
  isSlamTick(tick) {
    return this.slam !== null && this.slam.landsAt === tick;
  }
  slamComing() {
    return this.slam !== null && this.slam.landsAt > this.now;
  }
  // A larva in the air shot with standard ranged (a bow: WIKI, "standard
  // ranged"; OBS: the player switched to a bow for them) dies at once. It may
  // be shot while the weapon cools down, unless it was what was attacked last,
  // and the shot starts the weapon's delay again from its tick: larvae can be
  // shot a tick apart, and the King waits out the delay of the last one.
  // WIKI (Strategies): the shot "will incur its normal attack cooldown and
  // will completely overwrite the cooldown of the previous attack". OBS, a
  // second player's 5 kills, 17 larvae shot in the air with a bow of
  // Faerdhinen on rapid (4 ticks), two of them while it cooled down (a tick
  // after a shot at the King; a tick after another larva of a fill): the next
  // attack on the King came 4 or more ticks after the larva (17 of 17), 4
  // after the second of the fill's two. (The larva's own page says the hit
  // costs no delay: the recordings say otherwise.) A punish costs a melee
  // weapon no time.
  shootsLarva(target, tick, style, weaponId) {
    return this.larvae.isLarva(target) && this.larvae.flying(target, tick) && style === "ranged" && getRangedDefenceType(weaponId) === "standard";
  }
  attackOnCooldown(target, tick) {
    const player = this.world?.getPlayer();
    const style = playerFormulaStyle(player);
    if (target.id !== this.lastTargetId && this.shootsLarva(target, tick, style, player?.equipment?.weapon)) return { keepCooldown: false };
    if (this.isPunish(target, tick)) return { keepCooldown: true };
    return undefined;
  }
  // OBS: it costs a weapon that is ready nothing either: 6 of 47 punishes with
  // a 7-tick greataxe, which swung again 2 ticks later in 5 of them.
  isPunish(target, tick) {
    return target.id === bossActorId && this.isSlamTick(tick) && playerFormulaStyle(this.world?.getPlayer()).startsWith("melee");
  }
  // A standard ranged hit on a larva in the air never misses (WIKI: it dies of
  // it). A crush punish can miss (updateStats); the wiki's unnamed boost to
  // the other styles is not modelled (OBS: 3 slash punishes, too few).
  alwaysAccurate(context, attack) {
    if (this.larvae.isLarva(attack.target)) return this.shootsLarva(attack.target, context.tick, playerFormulaStyle(context.player), context.player?.equipment?.weapon);
    return false;
  }
  onPlayerAttackStarted(attack) {
    this.lastTargetId = attack.targetId;
    if (attack.targetId === bossActorId && this.isSlamTick(attack.tick) && attack.attackKind?.startsWith("melee")) this.punish = { tick: attack.tick };
  }
  playerDamage(damage, target, attack) {
    if (attack.hitsplatType === "burn" || attack.hitsplatType === "poison") return damage;
    if (this.larvae.isLarva(target)) return attack.style === "range" && this.shootsLarva(target, this.now, "ranged", attack.weaponId) ? target.vitals.hp : damage;
    if (target.id !== bossActorId) return damage;
    let result = damage;
    if (this.punish && attack.attackKind?.startsWith("melee")) {
      this.punish = null;
      result = Math.floor(result * punishBonus);
    }
    const spell = fireSpell(attack.spellId);
    if (spell && attack.accuracySucceeded) {
      applyBurnStack({ target, sourceId: "player", origin: "maggot-king-fire", severity: "normal", pulses: burnPulses, tick: this.now });
    }
    return result;
  }

  onNpcDefeated(defeat, context, completionOwnership) {
    if (defeat.npcId !== bossActorId) return;
    this.tasks = [];
    this.pending = [];
    this.phase = "dead";
    this.slam = null;
    this.incoming = [];
    const boss = context.world.getNpc(bossActorId);
    if (boss) emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [], graphics: [{ spotAnimId: spotAnims.death, target: buildActorVisualTarget(boss), height: 0, delayCycles: 0 }] });
    this.larvae.dieWithHim(context);
    // OBS: the floor is cleared the tick after.
    this.later(1, () => this.floor.reset());
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + deathTicks, primaryActorId: bossActorId, completionActorIds: [bossActorId] };
  }
  getOutcome() {
    return this.outcome;
  }
  // The scene draws the floor from this (presentation.js); a script reads
  // what is coming (tools/determinism/scenarios/maggot-king.mjs).
  getSnapshot() {
    return {
      kind: this.kind,
      state: {
        phase: this.phase,
        style: this.style,
        final: this.final,
        screeching: this.screeching(),
        screechAt: this.screechAt,
        nextAttackAt: this.nextAt,
        attacksLeft: this.attacksLeft,
        slam: this.slam && this.slam.landsAt > this.now ? { tiles: this.slam.tiles, landsAt: this.slam.landsAt } : null,
        incoming: this.incoming,
        ...this.floor.snapshot(),
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel(npcId) {
    return npcId === bossActorId ? "Maggot King" : "Ur-maggot larvae";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
}

// How a run takes over a recorded fight (takeover.js): his numbers, handed to it.
export const maggotKingTakeoverRules = {
  kind: maggotKingKind,
  ids: npcTypeIds,
  turnOfSeq: { [seqIds.ranged]: "range", [seqIds.magic]: "magic", [seqIds.slam]: "slam", [seqIds.screech]: "screech", [seqIds.death]: "death" },
  styleOfProjectile: { [spotAnims.rangedSpit]: "range", [spotAnims.magicSpit]: "magic" },
  spots: spotAnims,
  locs: { poison: locIds.poisonBile, sticky: locIds.stickyBile, carrion: locIds.carrion },
  floor, onFloor, farY, slamTilesOf,
  slamTiles: slamTilesOf(bossStart).length,
  westOf: (floor.minX + floor.maxX) >> 1, // a larva comes up at x 26 to 28 (west) or 36 to 38 (east): larvae.js
  maxHp: getMonsterHitpoints(npcTypeIds.king),
  larvaHp: getMonsterHitpoints(npcTypeIds.larva),
  finalHp, fillHp, meleeHp, slowScreechHp, afterScreech, rotation: [rotationShares[0][0], rotationShares.at(-1)[0]],
  firstSpeed, distantSpeed, slamSpeed, firstAttackTick,
  spitTicks, bileTicks, slamTicks,
  // A screech is under way until its carrion lies and his drained stats come back.
  screechTicks: Math.max(throwTick + pileTicks + fragmentTicks, drainsRestored),
  larvaFlightTicks,
};

export const maggotKingDefinition = {
  kind: maggotKingKind,
  factory: (options) => new MaggotKingEncounter(options?.takeover),
  descriptor: {
    kind: maggotKingKind,
    displayName: "Maggot King",
    description: "Vampyrium. Ranged and magic spits around screeches, bile and carrion on the floor, larvae that eat it, and head slams once he comes close.",
    // The texts of the page for search engines (client/seo/routes.js).
    seo: {
      title: "OSRS Maggot King Simulator",
      description: "Practice the Maggot King in your browser: his ranged and magic spits and screeches, the bile and carrion on the floor, the larvae and his head slams.",
      h1: "Maggot King Simulator",
      intro: "The Maggot King is a boss in OSRS, found in Vampyrium. This sim covers his ranged and magic spits around the screeches, the bile and carrion on the floor, the larvae that eat it, and the head slams once he comes close.",
      keywords: ["OSRS Maggot King", "Maggot King simulator", "Maggot King practice", "Vampyrium boss"],
    },
    mapSquare: maggotKingMapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "THE MAGGOT KING DEFEATED", accent: "blood" },
    isWorkInProgress: true,
    loadouts: maggotKingLoadouts,
    // Its own judges of its combat achievements (client/combatAchievements/tracker.js).
    combatAchievements: maggotKingCombatAchievements,
  },
  controls: { defaultMechanicsConfig: {}, mechanicsToggles: [], debugActions: [] },
  // Taking over a recording of a fight of his (engine/recordingTakeover.js, takeover.js).
  recordingTakeover: {
    kindOf: (observation, asked) => maggotKingKindOf(observation, asked, maggotKingTakeoverRules),
    read: (observation, { toLocal, recording }) => readMaggotKingTakeover(observation, { toLocal, recording }, maggotKingTakeoverRules),
  },
};
// How the registry finds it (encounters/registry.js), and where it stands in the encounter picker: after the Doom.
export { maggotKingDefinition as definition };
export const order = 25;
