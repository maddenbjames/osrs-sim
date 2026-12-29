// Corrupted Gauntlet practice room with player weapons, Hunllef attacks,
// floor hazards, and tornadoes.
import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { createOccupancyStepCheck } from "../../engine/occupancy.js";
import { canFootprintStepInArena } from "../shared/npcMovement.js";
import { floorPatterns, floorPhase, floorWarningTicks } from "./floorPatterns.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, faceActorToward } from "../shared/npcHelpers.js";
import { emitInfernoVisual } from "../inferno/events.js";
import { isCorrectProtectionPrayer } from "../../engine/damage.js";
import { Prayer } from "../../engine/prayerTables.js";
import { corruptedHunllefLoadouts } from "./loadouts.js";
import { corruptedHunllefCombatAchievements } from "./combatAchievements.js";

export const kind = "corrupted_hunllef";
export const bossId = "corrupted-hunllef";
export const npcTypeId = 9036; // CACHE: Corrupted Hunllef ranged form
export const protectionForms = { melee: 9035, range: 9036, magic: 9037 }; // CACHE
const protectionStyles = ["melee", "range", "magic"];
export const mapSquare = { x: 30, y: 88 }; // CACHE: template chunks (246,710) and (247,711)
// CACHE: chunk (246,710) begins at tile (48,48) of map square (30,88).
// tsps controller: combat floor begins two tiles into the 16 x 16 room.
export const arena = { minX: 50, maxX: 61, minY: 50, maxY: 61 };
export const bossStart = [56, 57]; // supplied arena-local (6,7), 5 x 5 footprint
// OBS: before the player comes in, Hunllef wanders the room, so a kill starts with it on any tile
// its footprint fits (south-west corner 0 to 7 each way); never on the player (inferred).
// Drawn from its own generator, so that setting up the run again gives the same tile.
export function rollBossStart(seed, playerTile) {
  const random = createSeededRandom((seed ^ 0x5eed) >>> 0);
  const covers = ([x, y]) => playerTile && playerTile[0] >= x && playerTile[0] < x + 5 && playerTile[1] >= y && playerTile[1] < y + 5;
  const tiles = Array.from({ length: 64 }, (_, i) => [arena.minX + i % 8, arena.minY + Math.floor(i / 8)]).filter(tile => !covers(tile));
  return tiles[Math.floor(random() * tiles.length)];
}
export const playerStart = [55, 52]; // user-specified practice spawn on a final-phase-safe tile
const readyTicks = 4; // inferred simulator grace after the countdown: 2.4 seconds to prepare
const firstPatternTick = readyTicks + 7; // OBS: 2 of 2 kills, seven ticks after the player steps onto the floor
const floorDamage = [10, 20]; // inferred from Near-Reality-derived tsps controller; WIKI confirms damage every orange tick
const bossAttackRange = 6; // Overridden original value of 5 inferred from Near-Reality-derived tsps controller that caused the boss to jump 2 tiles.
const pursuitStepTicks = 2; // inferred: separate visible tile steps during staged boss movement
const attackInterval = 5; // WIKI: one attack every five ticks
const firstAttackTick = readyTicks + 3; // OBS: 2 of 2 kills, three ticks after the player steps onto the floor
const attacksPerStyle = 4; // WIKI: standard, prayer-disable, and tornado attacks count
// OBS: 18 of 18 summons came 10 to 14 attacks after the last (the first counted from before the
// first attack), never as the fourth of a style; inferred: uniform in that range.
const tornadoAttackGap = [10, 14];
const tornadoLifetime = 20; // WIKI
const tornadoSummonDelay = 3; // OBS: 18 of 18 summons, the tornadoes appear three ticks after the summon animation
const tornadoCounts = [2, 3, 4]; // WIKI: corrupted tiers by HP thirds
// OBS: 58 of 58 tornadoes rose in a 4 x 4 corner of the floor, each of a summon in a corner of its own.
const tornadoCorners = [[0, 0], [8, 0], [0, 8], [8, 8]];
// One tornado step, from its tile toward the tile the player stood on at the end
// of the last tick (moveNpc runs before the player steps). OBS: 1141 of 1141
// recorded steps of two kills: one tile along the straight line to that tile,
// rounding the offset of the shorter axis; an offset of exactly half a tile rounds
// down when the step goes east or south, up when it goes west or north. No step
// on the player's tile.
export function tornadoStep(from, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  if (!dx && !dy) return null;
  const alongX = Math.abs(dx) >= Math.abs(dy);
  const [major, minor] = alongX ? [dx, dy] : [dy, dx];
  const twice = 2 * Math.abs(minor), span = Math.abs(major);
  const roundsDown = alongX ? dx > 0 : dy < 0;
  const lean = twice > span ? Math.sign(minor) : twice < span ? 0
    : roundsDown ? Math.min(0, Math.sign(minor)) : Math.max(0, Math.sign(minor));
  return alongX ? [from[0] + Math.sign(dx), from[1] + lean] : [from[0] + lean, from[1] + Math.sign(dy)];
}
const unprayedMaxHits = [68, 55, 45, 35]; // WIKI
const prayedDamageRatios = [0.24, 0.24, 0.23, 0.23]; // inferred: WIKI prayed maxima are 16/13/10/8
const tornadoDamage = [[15, 30], [15, 25], [10, 20], [7, 15]]; // WIKI
const disableChance = 0.2; // OBS: 23 of 103 Magic attacks, in any slot, twice in one cycle in 2 of 26
const projectileIds = { range: 1712, magic: 1708, disable: 1714 }; // CACHE
// OBS: 210 of 210 projectiles leave 19 cycles after the animation, 214 to 124 high, slope 18,
// and land 30 + 5 cycles a tile from Hunllef's footprint later; the hit comes on the tick
// in which they land: one tick within two tiles, else two.
const projectileFlight = (distance) => 49 + 5 * distance;
const projectileVisual = { startDelayCycles: 19, slope: 18, startOffset: 0, startHeight: 214, endHeight: 124 };
const impactIds = { magic: 1710, disable: 1716, tornado: 1718 }; // CACHE
const tornadoNpcTypeId = 9039; // CACHE
// The sounds the game's server sends (audio.js plays them): ids, delays in client cycles and
// ranges are OBS from the two recorded kills, each every time what it goes with happened.
// Without a position, heard as loud anywhere.
export const hunllefSoundIds = {
  range: [4161, 1965], // 107 of 107: sote_hunleff_attack2, 2 cycles in; zygo_spore_cast_and_fire, 6
  magic: [4154, 222, 223], // 80 of 80: sote_hunleff_magic, 2; windwave_cast_and_fire, 6; windwave_hit as it lands
  disable: [4154, 134, 135], // 23 of 23: the same, earthwave_cast_and_fire, 6; earthwave_hit as it lands
  tornado: [4180, 3752, 975], // 18 of 18: sote_hunleff_ranged; dragonslayer_dragonstomp3, 60; poh_sphere_powerup, 65
  growl: { magic: 6997, range: 6996 }, // 29 and 28: two ticks before the fourth attack, by the style that follows
  change: 6994, // 56 of 56 switches, sent twice
  floor: 1315, // 183 of 183: a pattern's warning and its burn, range 16 from the middle of the floor
  prayer: { range: 2677, magic: 2675, melee: 2676 }, // 33 of 33 swaps, range 16 from its middle; melee inferred
  tornadoHit: 4114, // 2 of 2: range 16, from the tile
  hurt: 4166, // 165 of 165 hitsplats on it
  death: 4167, // 2 of 2: the tick after the kill
};
const growlLead = 3; // OBS: 57 of 57 growls, three ticks after the third attack of a style
const floorMiddle = [arena.minX + 6, arena.minY + 6]; // OBS: the floor sound's tile
const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
const armourTier = player => {
  const ids = [player.equipment.head, player.equipment.body, player.equipment.legs];
  for (let tier = 3; tier >= 1; tier--) {
    const offset = tier - 1;
    if (ids[0] === 23840 + offset && ids[1] === 23843 + offset && ids[2] === 23846 + offset) return tier;
  }
  return 0; // TABLE: only a full matching corrupted armour set receives this tier
};
const rollBetween = (random, [min, max]) => min + Math.floor(random() * (max - min + 1));
export const startPhaseKey = "corruptedHunllefStartPhase";
export const randomStartKey = "corruptedHunllefRandomStart";
export const prayerTileMarkersKey = "corruptedHunllefPrayerTileOutline";
export const tornadoTileMarkerColorKey = "corruptedHunllefTornadoTileMarkerColor";
export const prayerTileMarkerColorKeys = { range: "corruptedHunllefRangeTileColor", magic: "corruptedHunllefMagicTileColor", melee: "corruptedHunllefMeleeTileColor" };
const hpAtPhase = (maxHp, phase) => phase === 1 ? Math.floor(maxHp * 2 / 3)
  : phase === 2 ? Math.floor(maxHp / 3) : maxHp; // inferred: first HP at or below each tsps phase threshold
const maxBossHp = getMonsterHitpoints(npcTypeId); // TABLE
const startPhases = [
  { value: "full", label: "Full health", phase: 0 },
  { value: "middle", label: "Phase 2", phase: 1 },
  { value: "low", label: "Phase 3", phase: 2 },
];

// The room's floor, which the sandbox's arena of this room takes too (sandbox/arenas.js).
export function hunllefFloorArena() {
  return { bounds: { ...arena, width: 12, height: 12 }, collisionMap: null,
    walkableTiles: new Set(Array.from({ length: 144 }, (_, i) => `${arena.minX + i % 12},${arena.minY + Math.floor(i / 12)}`)) }; // inferred walkable floor pending collision extraction
}

export class CorruptedHunllefEncounter {
  kind = kind;
  constructor() { this.reset(); }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = createSeededRandom(this.seed);
    this.outcome = { phase: "active" };
    this.protection = protectionStyles[Math.floor(this.random() * protectionStyles.length)]; // tsps controller: seeded initial protection
    this.offProtectionHits = 0;
    this.floor = new Map();
    this.nextPatternTick = firstPatternTick;
    this.lastPattern = null;
    this.startPhase = 0;
    this.bossStart = [...bossStart];
    this.nextPursuitTick = readyTicks;
    this.attackStyle = "range"; // WIKI: always opens with Ranged, independent of starting HP
    this.countedAttacks = 0;
    this.nextAttackTick = firstAttackTick;
    this.attacksMade = 0;
    this.tornadoDueAttack = this.rollTornadoGap(-1);
    this.pendingTornadoSummonTick = null;
    this.pendingSwitchTick = null;
    this.pendingGrowl = null;
    this.pendingPrayerDisables = [];
    this.pendingMagicImpacts = [];
    this.tornadoes = new Map();
    this.nextTornadoId = 0;
  }
  getSeeds() { return { encounterSeed: this.seed }; }
  getDefaultMechanicsConfig() { return { infiniteHealth: true, [startPhaseKey]: "full", [randomStartKey]: true, [prayerTileMarkersKey]: false,
    [tornadoTileMarkerColorKey]: "#ffffff", [prayerTileMarkerColorKeys.range]: "#00ff00",
    [prayerTileMarkerColorKeys.magic]: "#0000ff", [prayerTileMarkerColorKeys.melee]: "#ff0000" }; } // staging practice
  configureRunStart(mechanics, context) {
    this.startPhase = startPhases.find(({ value }) => value === mechanics[startPhaseKey])?.phase ?? 0;
    const player = context?.world?.getPlayer();
    this.bossStart = mechanics[randomStartKey] === false ? [...bossStart] : rollBossStart(this.seed, player?.position);
    const boss = context?.world?.getNpc(bossId);
    if (boss) { // the setup changed after the run was built: tick 0, before anything moved
      context.world.occupancy.remove(boss);
      boss.position = [...this.bossStart];
      boss.previousPosition = [...this.bossStart];
      boss.history.set(0, [...this.bossStart]);
      context.world.occupancy.add(boss);
    }
    if (player) {
      player.activePrayer = Prayer.ProtectRange; // inferred simulator convenience: Hunllef always opens Ranged
      player.prayerState.activePrayers = [Prayer.ProtectRange];
    }
  }
  getDefaultPlayerStart() { return [...playerStart]; }
  getIntroConfig() { return null; }
  getArenaConfig() { return hunllefFloorArena(); }
  createNpcs() {
    const hp = getMonsterHitpoints(npcTypeId); // TABLE
    return [{ id: bossId, kind: "npc", role: "boss", npcTypeId: protectionForms[this.protection], archetypeId: kind,
      size: 5, alive: true, position: [...this.bossStart], previousPosition: [...this.bossStart], facing: 0, history: new Map(),
      overheadPrayers: [this.protection],
      vitals: { hp: hpAtPhase(hp, this.startPhase), maxHp: hp }, formulaStats: structuredClone(getMonsterFormulaStats(npcTypeId)),
      combat: { attackSpeed: attackInterval, attackRange: bossAttackRange, attackStyle: "range", nextActionTick: 0,
        targetId: "player", lastAttackTick: null,
        animations: { idle: 8417, walk: 8416, run: 8416, attack: null, death: null } } }]; // CACHE sequences; boss idle for staging
  }
  moveNpc(npc, context) {
    if (this.tornadoes.has(npc.id)) {
      if (context.tick >= this.tornadoes.get(npc.id).expiresAt) return [];
      const player = context.world.getPlayer();
      if (!player?.alive) return [];
      const next = tornadoStep(npc.position, player.position); // OBS: walks through Hunllef and other tornadoes
      return next ? [{ npcId: npc.id, path: [next] }] : [];
    }
    if (npc.id !== bossId || !npc.alive) return [];
    if (context.tick < this.nextPursuitTick) return [];
    const player = context.world.getPlayer();
    if (!player?.alive) return [];
    const gap = (value, from) => Math.max(0, from - value, value - (from + npc.size - 1));
    const distance = Math.max(gap(player.position[0], npc.position[0]), gap(player.position[1], npc.position[1]));
    if (distance <= bossAttackRange) return [];
    // Near-Reality-derived: prefer diagonal pursuit, then either cardinal step.
    const dx = Math.sign(player.position[0] - (npc.position[0] + Math.floor(npc.size / 2)));
    const dy = Math.sign(player.position[1] - (npc.position[1] + Math.floor(npc.size / 2)));
    const free = createOccupancyStepCheck(context.world.occupancy);
    for (const [sx, sy] of [[dx, dy], [dx, 0], [0, dy]]) {
      if (!sx && !sy) continue;
      const next = [npc.position[0] + sx, npc.position[1] + sy];
      if (canFootprintStepInArena(npc.position, next, { width: npc.size, height: npc.size }) && free(npc.position, next, npc.size)) {
        this.nextPursuitTick = context.tick + pursuitStepTicks;
        return [{ npcId: npc.id, path: [next] }];
      }
    }
    return [];
  }
  getEngineRules() {
    return { isPlayerAttackProtected: (style, target) => target.id === bossId && style === this.protection,
      playerDamageOnNpc: (damage, { target, attack }) => {
      if (target.id !== bossId) return damage;
      const style = attack.style;
      if (!protectionStyles.includes(style)) return damage;
      if (attack.protectedByNpcPrayer) return 0; // inferred: launch-time verdict keeps damage and XP aligned
      return damage;
    } };
  }
  // OBS: 33 of 33 recorded swaps came on the tick the sixth attack of another style was
  // launched, before it landed; that attack is not protected. tsps: a miss counts too.
  onPlayerAttackStarted(attack, context) {
    const style = attack.attackType;
    if (attack.targetId !== bossId || !protectionStyles.includes(style) || style === this.protection) return;
    if (++this.offProtectionHits < 6) return;
    const boss = context.world.getNpc(bossId);
    if (!boss?.alive) return;
    this.protection = style;
    this.offProtectionHits = 0;
    boss.overheadPrayers = [style];
    boss.npcTypeId = protectionForms[style];
    this.sounds(context, [{ id: hunllefSoundIds.prayer[style], range: 16,
      position: [boss.position[0] + 2, boss.position[1] + 2] }]);
  }
  processNpcTick(npc, context) {
    const result = { environmentalDamages: [], npcAttacks: [] };
    if (npc.id !== bossId || !npc.alive || this.outcome.phase !== "active") return result;
    const player = context.world.getPlayer();
    if (!player?.alive || context.tick < this.nextAttackTick) return result;
    const gap = (value, from) => Math.max(0, from - value, value - (from + npc.size - 1));
    const distance = Math.max(gap(player.position[0], npc.position[0]), gap(player.position[1], npc.position[1]));
    if (distance > bossAttackRange) return result;
    this.nextAttackTick = context.tick + attackInterval;
    faceActorToward(npc, player);
    if (player.position[0] >= npc.position[0] && player.position[0] < npc.position[0] + npc.size &&
      player.position[1] >= npc.position[1] && player.position[1] < npc.position[1] + npc.size) {
      this.animate(context, "stomp");
      result.environmentalDamages.push({ source: "Corrupted Hunllef's stomp", attackType: "typeless",
        baseDamage: [0, 68], playerPosition: [...player.position] }); // WIKI: stomp max 68; no style count
      return result;
    }
    if (this.attacksMade >= this.tornadoDueAttack && this.countedAttacks < attacksPerStyle - 1 &&
      this.tornadoes.size === 0 && this.pendingTornadoSummonTick === null) {
      const [summon, stomp, powerUp] = hunllefSoundIds.tornado;
      this.animate(context, "tornado", [], [{ id: summon }, { id: stomp, delayCycles: 60 }, { id: powerUp, delayCycles: 65 }]);
      this.pendingTornadoSummonTick = context.tick + tornadoSummonDelay;
      this.tornadoDueAttack = this.rollTornadoGap(this.attacksMade);
    } else {
      const disable = this.attackStyle === "magic" && this.random() < disableChance;
      const flight = projectileFlight(distance);
      const tier = armourTier(player);
      const style = this.attackStyle;
      const attack = rollNpcAttack({ attacker: npc, target: player, random: this.random,
        plan: { formulaStyle: style === "range" ? "ranged" : "magic", damageType: style,
          attackKind: disable ? "hunllef_prayer_disable" : `hunllef_${style}`,
          maxHit: unprayedMaxHits[tier], impactDelayTicks: Math.floor(flight / 30), prayerCheckAt: "impact", sourceDeathPolicy: "persist" } });
      if (attack) {
        attack.prayerReduction = { type: "reduce", value: prayedDamageRatios[tier] }; // inferred: WIKI maxima after reduction
        result.npcAttacks.push(attack);
        if (disable) this.pendingPrayerDisables.push(context.tick + attack.impactDelayTicks);
        else if (style === "magic") this.pendingMagicImpacts.push(context.tick + attack.impactDelayTicks);
      }
      this.animate(context, "attack", [{ spotAnimId: projectileIds[disable ? "disable" : style],
        sourcePosition: [npc.position[0] + 2.5, npc.position[1] + 2.5],
        target: buildActorVisualTarget(player), endDelayCycles: flight, ...projectileVisual }],
      style === "range" ? [{ id: hunllefSoundIds.range[0], delayCycles: 2 }, { id: hunllefSoundIds.range[1], delayCycles: 6 }]
        : (([cast, spell, impact]) => [{ id: cast, delayCycles: 2 }, { id: spell, delayCycles: 6 }, { id: impact, delayCycles: flight }])(
          hunllefSoundIds[disable ? "disable" : "magic"]));
    }
    this.countedAttacks++;
    this.attacksMade++;
    if (this.countedAttacks === attacksPerStyle - 1) this.pendingGrowl = { tick: context.tick + growlLead,
      id: hunllefSoundIds.growl[this.attackStyle === "range" ? "magic" : "range"] };
    if (this.countedAttacks === attacksPerStyle) {
      this.countedAttacks = 0;
      this.pendingSwitchTick = context.tick + 2; // OBS: 56 of 56 switches, two ticks after the fourth attack
    }
    return result;
  }
  rollTornadoGap(lastTornadoAttack) {
    const [fewest, most] = tornadoAttackGap;
    return lastTornadoAttack + fewest + Math.floor(this.random() * (most - fewest + 1));
  }
  animate(context, clipId, projectiles = [], hunllefSounds = []) {
    emitInfernoVisual(context.tickEvents, { animations: [{ actorId: bossId, clipId, delayCycles: 0 }],
      projectiles, graphics: [], hunllefSounds });
  }
  // Sounds alone: [{ id, delayCycles?, range?, position? }] (audio.js).
  sounds(context, hunllefSounds) {
    emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [], graphics: [], hunllefSounds });
  }
  summonTornadoes(context, player) {
    const boss = context.world.getNpc(bossId);
    const count = tornadoCounts[floorPhase(boss.vitals.hp, boss.vitals.maxHp)];
    const corners = [...tornadoCorners];
    for (let i = corners.length - 1; i > 0; i--) { // seeded shuffle: each tornado its own corner
      const j = Math.floor(this.random() * (i + 1));
      [corners[i], corners[j]] = [corners[j], corners[i]];
    }
    for (const [cornerX, cornerY] of corners.slice(0, count)) {
      let position;
      do { position = [arena.minX + cornerX + Math.floor(this.random() * 4), arena.minY + cornerY + Math.floor(this.random() * 4)]; }
      while (sameTile(position, player.position)); // inferred from tsps: only the player's exact tile is excluded
      const id = `hunllef-tornado-${this.nextTornadoId++}`;
      context.spawnNpc({ id, kind: "npc", role: "hazard", npcTypeId: tornadoNpcTypeId, archetypeId: kind,
        size: 1, alive: true, untargetable: true, blocksNpcMovement: false,
        position, previousPosition: [...position], facing: 0, history: new Map(),
        vitals: { hp: 1, maxHp: 1 }, combat: { attackSpeed: 0, attackRange: 0,
          attackStyle: "typeless", nextActionTick: Infinity, targetId: null, lastAttackTick: null,
          animations: { idle: null, walk: null, run: null, attack: null, death: null } } });
      this.tornadoes.set(id, { expiresAt: context.tick + tornadoLifetime });
    }
  }
  resolveHazards(context) {
    const boss = context.world.getNpc(bossId);
    if (!boss?.alive || this.outcome.phase !== "active") {
      this.floor.clear();
      for (const id of this.tornadoes.keys()) context.despawnNpc(id);
      this.tornadoes.clear();
      this.pendingTornadoSummonTick = null;
      return [];
    }
    const tick = context.tick;
    if (this.pendingTornadoSummonTick !== null && tick >= this.pendingTornadoSummonTick) {
      this.pendingTornadoSummonTick = null;
      this.summonTornadoes(context, context.world.getPlayer());
    }
    if (this.pendingSwitchTick !== null && tick >= this.pendingSwitchTick) {
      this.attackStyle = this.attackStyle === "range" ? "magic" : "range";
      boss.combat.attackStyle = this.attackStyle;
      this.pendingSwitchTick = null;
      this.animate(context, this.attackStyle === "magic" ? "switchMagic" : "switchRange", [], // CACHE: distinct transition sequences
        [{ id: hunllefSoundIds.change }, { id: hunllefSoundIds.change }]);
    }
    if (this.pendingGrowl && tick >= this.pendingGrowl.tick) {
      this.sounds(context, [{ id: this.pendingGrowl.id }]);
      this.pendingGrowl = null;
    }
    const hazards = [];
    const player = context.world.getPlayer();
    for (const [id, tornado] of this.tornadoes) {
      const actor = context.world.getNpc(id);
      if (!actor || tick >= tornado.expiresAt) {
        if (actor) context.despawnNpc(id);
        this.tornadoes.delete(id);
      } else if (player?.alive && sameTile(actor.position, player.position)) {
        hazards.push({ source: "Corrupted Hunllef's tornado", attackType: "typeless",
          baseDamage: rollBetween(this.random, tornadoDamage[armourTier(player)]),
          playerPosition: [...player.position] }); // WIKI: same-tile damage every tick
        emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [],
          graphics: [{ spotAnimId: impactIds.tornado, target: buildActorVisualTarget(player), height: 0, delayCycles: 0 }],
          hunllefSounds: [{ id: hunllefSoundIds.tornadoHit, range: 16, position: [...player.position] }] });
      }
    }
    // OBS: the floor hits on the tick after the player ends a tick on a burning tile (4 of 4),
    // so the tile is read before the floor moves on.
    const [px, py] = context.playerPos;
    const tile = this.floor.get(`${px - arena.minX},${py - arena.minY}`);
    if (tile?.state === "damage") hazards.push({ source: "Corrupted Hunllef's floor", attackType: "typeless",
      baseDamage: floorDamage, playerPosition: [px, py] });
    if (this.advanceFloor(tick, floorPhase(boss.vitals.hp, boss.vitals.maxHp)))
      this.sounds(context, [{ id: hunllefSoundIds.floor, range: 16, position: [...floorMiddle] }]);
    return hazards;
  }
  // The floor's clock (floorPatterns.js): a warning, then a burn of twice the warning of the phase
  // the boss is in by then, then the next pattern on the tick the burn clears.
  // True when the floor changed this tick.
  advanceFloor(tick, phase) {
    const current = this.lastPattern;
    if (current && this.floor.size > 0) {
      if (tick === current.damageAt) for (const tile of this.floor.values()) tile.state = "damage";
      if (tick < current.damageAt || tick - current.damageAt < 2 * floorWarningTicks[phase]) return tick === current.damageAt;
      this.floor.clear();
    } else if (tick < this.nextPatternTick) return false;
    const pool = floorPatterns[phase].filter(({ patternId }) => patternId !== current?.patternId); // OBS: 0 repeats in 90 pairs
    const pattern = pool[Math.floor(this.random() * pool.length)]; // seeded, uniform pool choice
    const damageAt = tick + pattern.warningTicks + (current ? 0 : 1); // OBS: the first warns a tick longer
    this.lastPattern = { patternId: pattern.patternId, phase, startTick: tick, damageAt };
    for (const [x, y] of pattern.tiles) this.floor.set(`${x},${y}`, { x, y, state: "warning", damageAt });
    return true;
  }
  processPostTick(context) {
    if (this.outcome.phase === "active" && this.pendingMagicImpacts.some(tick => tick <= context.tick)) {
      this.pendingMagicImpacts = this.pendingMagicImpacts.filter(tick => tick > context.tick);
      emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [],
        graphics: [{ spotAnimId: impactIds.magic, target: buildActorVisualTarget(context.world.getPlayer()), height: 100, delayCycles: 0 }] });
    }
    if (this.outcome.phase === "active" && this.pendingPrayerDisables.some(tick => tick <= context.tick)) {
      this.pendingPrayerDisables = this.pendingPrayerDisables.filter(tick => tick > context.tick);
      context.deactivateAllPrayers?.();
      context.tickEvents.emit({ type: "game_message", kind: "game",
        segments: [{ text: "Your prayers have been disabled!" }] });
      const player = context.world.getPlayer();
      emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [],
        graphics: [{ spotAnimId: impactIds.disable, target: buildActorVisualTarget(player), height: 100, delayCycles: 0 }] });
    }
    if (this.outcome.phase === "resolving" && context.tick === this.outcome.decisiveTick + 1)
      this.sounds(context, [{ id: hunllefSoundIds.death }]);
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick)
      this.outcome = { ...this.outcome, phase: "victory" };
    return [];
  }
  onNpcDefeated(defeat, context, ownership) {
    if (defeat.npcId !== bossId || ownership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick,
      completionTick: defeat.tick + 4, primaryActorId: bossId, completionActorIds: [bossId] }; // inferred visual delay
  }
  getOutcome() { return this.outcome; }
  getSnapshot({ world } = {}) { const boss = world?.getNpc(bossId); return { kind, state: { bossAttacksPending: false,
    phase: boss ? floorPhase(boss.vitals.hp, boss.vitals.maxHp) : this.startPhase, protection: this.protection,
    attackStyle: this.attackStyle, countedAttacks: this.countedAttacks, nextAttackTick: this.nextAttackTick,
    attacksMade: this.attacksMade, tornadoDueAttack: this.tornadoDueAttack, pendingTornadoSummonTick: this.pendingTornadoSummonTick,
    tornadoes: [...this.tornadoes.keys()].map(id => world?.getNpc(id)).filter(Boolean).map(actor => ({ id: actor.id, position: [...actor.position] })),
    offProtectionHits: this.offProtectionHits, floor: [...this.floor.values()].map(({ x, y, state, damageAt }) =>
      ({ x: arena.minX + x, y: arena.minY + y, state, damageAt })),
    lastPattern: this.lastPattern, nextPatternTick: this.nextPatternTick }, visuals: {} }; }
  getNpcDamageSourceLabel() { return "Corrupted Hunllef"; }
}

export const corruptedHunllefDefinition = { kind, factory: () => new CorruptedHunllefEncounter(), descriptor: {
  kind, displayName: "Corrupted Hunllef", description: "Prepare in the Corrupted Gauntlet boss room.",
  // The texts of the page for search engines (client/seo/routes.js).
  seo: {
    title: "OSRS Corrupted Hunllef Simulator",
    description: "Practice the Corrupted Hunllef, the boss of the Corrupted Gauntlet, in your browser: his style and prayer switches, the tornadoes and the floor patterns.",
    h1: "Corrupted Hunllef Simulator",
    intro: "The Corrupted Hunllef is the boss of the Corrupted Gauntlet in OSRS. This sim puts you in his room with the gear you choose, and covers his switches of attack style and protection, the tornadoes and the patterns of the floor.",
    keywords: ["Corrupted Hunllef", "Corrupted Gauntlet simulator", "Hunllef simulator", "CG practice", "OSRS Gauntlet simulator"],
  },
  mapSquare, playerStart, collision: { mode: "custom" }, loadsMapLocs: true, isWorkInProgress: true,
  loadouts: corruptedHunllefLoadouts,
  // Its own judges of its combat achievements (client/combatAchievements/tracker.js).
  combatAchievements: corruptedHunllefCombatAchievements,
  victory: { title: "VICTORY", narrative: "CORRUPTED HUNLLEF DEFEATED", accent: "blood" },
}, controls: { defaultMechanicsConfig: { infiniteHealth: true, [startPhaseKey]: "full", [randomStartKey]: true, [prayerTileMarkersKey]: false,
    [tornadoTileMarkerColorKey]: "#ffffff", [prayerTileMarkerColorKeys.range]: "#00ff00",
    [prayerTileMarkerColorKeys.magic]: "#0000ff", [prayerTileMarkerColorKeys.melee]: "#ff0000" },
  mechanicsToggles: [
    { key: startPhaseKey, label: "Starting boss health", setup: true,
      choices: startPhases.map(({ value, label }) => ({ value, label })) },
    { key: randomStartKey, label: "Random boss starting tile", setup: true,
      info: "Hunllef starts anywhere in the room, as it does in the game. Off, it always starts in the north-east." },
    { key: prayerTileMarkersKey, label: "Outline tile by protection prayer", section: "Tile indicators", setup: true,
      info: "Draw a colored outline around Hunllef's true tile footprint according to its protection prayer." },
    { key: prayerTileMarkerColorKeys.magic, label: "Mage", type: "color", groupLabel: "Protect from", section: "Tile indicators", setup: true, dependsOn: prayerTileMarkersKey },
    { key: prayerTileMarkerColorKeys.melee, label: "Melee", type: "color", section: "Tile indicators", setup: true, dependsOn: prayerTileMarkersKey },
    { key: prayerTileMarkerColorKeys.range, label: "Range", type: "color", section: "Tile indicators", setup: true, dependsOn: prayerTileMarkersKey },
    { key: tornadoTileMarkerColorKey, label: "Tornado tile color", type: "color", section: "Tile indicators", setup: true },
  ],
  bossHpPresets: startPhases.map(({ label, phase }) => ({ label,
    hp: hpAtPhase(maxBossHp, phase), hint: phase === 0 ? "First floor pattern pool."
      : `Starts floor pattern pool ${phase + 1} on the next pattern.` })),
  debugActions: [] } };
// The current registry discovers each encounter directory automatically.
export { corruptedHunllefDefinition as definition };
export const order = 80;
