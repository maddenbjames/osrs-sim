// Ocellus's void bombs: Void Rifts, Siphons and Augmenters, on his island in his third phase and Rifts in his fourth.
//
// WIKI (The Fractured Archive/Strategies, Ocellus; the Void Rift, Siphon and Augmenter pages): bombs of 44 hitpoints
// that do not attack; "each quadrant will release a different type of void bomb, and the order in which they appear is
// random"; one not destroyed "in 30 ticks" explodes, its damage "based on remaining HP". Killed:
//   Rift:      "the player will always deal a max hit" to it, with any style; it resets the killer's attack cooldown.
//   Siphon:    "can be max hit by ranged"; it heals Ocellus while it stands (below); killed, the killer heals 22.
//   Augmenter: max hit by magic; killed, the killer's Attack and Strength to 118 and Magic and Ranged to 112 (from 99).
// In his fourth phase "one additional void rift will spawn at the beginning of each ranged cycle, up to a maximum of
// five".
//
// OBS (REC: 73 bombs in 6 raids, every one killed): each quadrant one type, all three once, in an order that differs by
// raid; in his first quadrant a wave 84 ticks after he appears there (5 of 5), in the others 3 and 51 ticks after
// (12 of 12) and again near 108 (99 to 131), then about every 48. Two a wave in one raid of four and those of five or
// more; one with two or three, and in a second raid of four (inferred: one alone). In his fourth phase on the last tick
// of each 60-tick cycle, two, then three, then four, then five, with any team. Each on his island, 2 to 5 tiles from
// him. OBS (REC, five more raids on 2026-12-01, two of them duos: encounter.js): 60 more bombs, the same waves.
//
// Inferred: where on his island (any free tile 2 to 5 from him), the later waves' ticks, one a wave alone, the
// explosion's damage (its hitpoints left, typeless, on the player), the Augmenter's boost as the potions' (5 + 15% of
// the level for Attack and Strength, 4 + 10% for Magic and Ranged: 118 and 112 from 99), and a bomb gone with its
// quadrant.
//
import { defineNpc } from "../shared/npcDefinitions.js";
import { healNpc, buildActorVisualTarget } from "../shared/npcHelpers.js";
import { voidBombs, voidVine, siphonShot, bossSize, isFloor } from "./ids.js";
import { islandOf } from "./voidGeometry.js";
import { attackKindOf } from "./censers.js";

export const bombDefinition = defineNpc({ id: "ocellus-bomb", move: false });
export const isBombId = (id) => typeof id === "string" && id.startsWith("ocellus-bomb-");

const bombHitpoints = 44; // WIKI
const explodeTicks = 30; // WIKI
const deathAnimTicks = 1; // OBS (REC)
const goneTicks = 3; // OBS (REC)
const spawnSoundTicks = 1; // OBS (REC)
const firstQuadrantWaves = [84]; // OBS (REC, 5 of 5)
const laterQuadrantWaves = [3, 51, 108]; // OBS (REC: 12 of 12, 12 of 12, 99 to 131)
const waveEvery = 48; // OBS (REC: 147, 160, 179, 213): about every 48 after
const reach = [2, 5]; // OBS (REC): tiles from his footprint
// OBS (REC, 166 bombs in 11 raids): 2 tiles from his footprint 19 times, 3 72, 4 37, 5 36 (6 twice); and 3 tiles or
// more from every player (164 of 166, 3 the commonest).
const reachWeights = { 2: 19, 3: 72, 4: 37, 5: 36 };
const clearOfPlayer = 3;
const riftWaves = { first: 2, most: 5 }; // OBS (REC, 6 of 6: 2, 3, 4; AuxPIu's: 2, 3, 4, 5, 5); WIKI: up to five
const siphonHealOnKill = 22; // WIKI (Void Siphon)
const siphonInterceptHeal = 6; // WIKI (Void Siphon)
const maxHitKinds = { rift: ["melee", "ranged", "magic"], siphon: ["ranged"], augmenter: ["magic"] }; // WIKI

export class VoidBombs {
  constructor(e) {
    this.e = e;
    this.reset();
  }
  reset() {
    this.order = null; // the type for each of his three quadrants, in turn
    this.random = null;
    this.count = 0;
    this.bombs = []; // { id, kind, island, at, explodesAt, dyingAt }
    this.wave = null; // { island, kind, at, n } the next wave in this quadrant
    this.riftWave = 0;
  }
  // A new fight: the quadrants' types and the bombs' tiles from draws of their own (the fight's others stay as they were).
  place(random) {
    this.random = random;
    const order = Object.keys(voidBombs);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    this.order = order;
  }

  // --- his third phase: a quadrant's waves (voidPhase.appear) --------------------------------------
  quadrantStarted(context, island, done) {
    if (done >= this.order.length) return (this.wave = null);
    const offsets = done === 0 ? firstQuadrantWaves : laterQuadrantWaves;
    this.wave = { island, kind: this.order[done], offsets, n: 0, from: context.tick, at: context.tick + offsets[0] };
  }
  nextWaveAt(wave) {
    const { offsets, n, from } = wave;
    return n < offsets.length ? from + offsets[n] : from + offsets[offsets.length - 1] + waveEvery * (n - offsets.length + 1);
  }
  // A quadrant destroyed: its bombs with it, and its waves end.
  islandGone(context, island) {
    if (this.wave?.island === island) this.wave = null;
    for (const bomb of this.bombs.filter((each) => each.island === island)) this.remove(context, bomb);
  }
  // --- his fourth phase: Rifts on each cycle's last tick (cursePhase) ---------------------------
  rifts(context) {
    const boss = this.e.boss(context.world);
    if (!boss?.alive) return;
    const n = Math.min(riftWaves.most, riftWaves.first + this.riftWave++);
    for (let i = 0; i < n; i++) this.spawn(context, "rift", islandOf(boss.position));
  }

  // --- every tick (encounter.resolveHazards) -------------------------------------------------------
  tick(context) {
    const wave = this.wave;
    if (wave && context.tick >= wave.at) {
      const v = this.e.void;
      if (v.quadrant === wave.island && !v.obliterating) this.spawn(context, wave.kind, wave.island);
      wave.n++;
      wave.at = this.nextWaveAt(wave);
    }
    for (const bomb of [...this.bombs]) {
      const npc = context.world.getNpc(bomb.id);
      if (!npc) {
        this.bombs = this.bombs.filter((each) => each !== bomb);
        continue;
      }
      if (bomb.dyingAt !== null) continue;
      const since = context.tick - bomb.at;
      if (bomb.kind === "siphon" && since >= siphonShot.first && (since - siphonShot.first) % siphonShot.every === 0) this.siphon(context, npc);
      if (context.tick >= bomb.explodesAt) this.explode(context, bomb, npc);
    }
  }
  spawn(context, kind, island) {
    const tile = this.tileFor(context, island);
    if (!tile) return;
    const type = voidBombs[kind];
    const id = `ocellus-bomb-${this.count++}`;
    this.spawnTarget(context, id, tile, type, bombHitpoints);
    this.bombs.push({ id, kind, island, at: context.tick, explodesAt: context.tick + explodeTicks, dyingAt: null });
    this.e.visual(context, { animations: [[id, "spawn"]] });
    this.e.later(spawnSoundTicks, (ctx) => ctx.world.getNpc(id) && ctx.tickEvents.emit({ type: "ocellus_bomb", sound: "spawn", tile: [...tile] }), true);
  }
  // The vine shares the stationary actor, but has no bomb timer, max hit or kill reward.
  spawnTarget(context, id, tile, type, hp) {
    context.spawnNpc(bombDefinition.createActor(
      {
        id, kind: "npc", role: "minion", npcTypeId: type.npcTypeId, archetypeId: type.name.toLowerCase().replace(/ /g, "-"), size: 1, alive: true,
        position: [...tile], previousPosition: [...tile], facing: 0, history: new Map(), spawnTick: context.tick,
        vitals: { hp, maxHp: hp },
        formulaStats: bombStats(type),
        blocksNpcMovement: false,
        combat: { attackSpeed: 4, attackRange: 0, attackStyle: "typeless", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { idle: null, walk: null, run: null, attack: null, death: null } },
      },
      {},
    ));
  }
  // A free tile on his island, 2 to 5 from his footprint (as often as recorded at each), 3 or more from the player
  // (nearer only when none is that far), not another bomb's.
  tileFor(context, island) {
    const boss = this.e.boss(context.world);
    if (!boss) return null;
    const [bx, by] = boss.position;
    const player = context.world.getPlayer().position;
    const taken = new Set(this.bombs.map(({ id }) => context.world.getNpc(id)?.position.join()).filter(Boolean));
    if (this.e.void.vine) taken.add(this.e.void.vine.tile.join());
    const near = {};
    const far = {};
    for (let x = bx - reach[1]; x < bx + bossSize + reach[1]; x++) {
      for (let y = by - reach[1]; y < by + bossSize + reach[1]; y++) {
        const away = Math.max(Math.max(bx - x, 0, x - (bx + bossSize - 1)), Math.max(by - y, 0, y - (by + bossSize - 1)));
        if (away < reach[0] || away > reach[1]) continue;
        const tile = [x, y];
        if (!isFloor(tile) || islandOf(tile) !== island || !this.e.void.standable(tile) || (this.e.curse.active && !this.e.curse.standable(tile))) continue;
        if (taken.has(tile.join()) || (tile[0] === player[0] && tile[1] === player[1])) continue;
        const clear = Math.max(Math.abs(tile[0] - player[0]), Math.abs(tile[1] - player[1])) >= clearOfPlayer;
        ((clear ? far : near)[away] ??= []).push(tile);
      }
    }
    const byReach = Object.keys(far).length > 0 ? far : near;
    const open = Object.keys(byReach);
    if (open.length === 0) return null;
    let roll = this.random() * open.reduce((sum, away) => sum + reachWeights[away], 0);
    const tiles = byReach[open.find((away) => (roll -= reachWeights[away]) < 0) ?? open[0]];
    return tiles[Math.floor(this.random() * tiles.length)];
  }
  siphon(context, npc) {
    const boss = this.e.boss(context.world);
    if (!boss?.alive) return;
    const player = context.world.getPlayer();
    const blocked = player.alive && intercepts(npc.position, boss.position, player.position);
    this.e.visual(context, {
      projectiles: [{ spotAnimId: siphonShot.spotAnimId, sourcePosition: [...npc.position], target: buildActorVisualTarget(blocked ? player : boss), startDelayCycles: 0, endDelayCycles: siphonShot.flight, slope: siphonShot.slope, startOffset: 0, startHeight: siphonShot.startHeight, endHeight: siphonShot.endHeight }],
    });
    if (blocked) return this.e.healPlayer(player, siphonInterceptHeal, context.tickEvents);
    healNpc(boss, siphonShot.heal[Math.floor(this.random() * siphonShot.heal.length)], context.tickEvents);
  }
  explode(context, bomb, npc) {
    const left = npc.vitals.hp;
    this.e.hurt(voidBombs[bomb.kind].name, [left, left]);
    this.remove(context, bomb);
  }
  sweep(context, tiles) {
    for (const bomb of this.bombs) {
      const npc = context.world.getNpc(bomb.id);
      if (bomb.dyingAt !== null || !npc?.alive) continue;
      if (!tiles.some(([x, y]) => x === npc.position[0] && y === npc.position[1])) continue;
      const damage = Math.min(npc.vitals.hp, this.e.randomInt([12, 18])); // WIKI: Ocellus's sweep
      npc.vitals = { ...npc.vitals, hp: npc.vitals.hp - damage };
      context.tickEvents.emit({ type: "hitsplat_spawned", targetId: bomb.id, amount: damage, hitsplatType: "damage" });
      // Inferred: only the player landing the killing blow earns the gift.
      if (npc.vitals.hp === 0) this.remove(context, bomb);
    }
  }
  remove(context, bomb) {
    this.bombs = this.bombs.filter((each) => each !== bomb);
    const npc = context.world.getNpc(bomb.id);
    if (!npc) return;
    npc.alive = false;
    this.e.visual(context, { animations: [[bomb.id, "death"]] });
    this.e.later(goneTicks - deathAnimTicks, (ctx) => ctx.world.getNpc(bomb.id) && ctx.despawnNpc(bomb.id), true);
  }
  // Killed by the player (encounter.onNpcDefeated): its death a tick later, gone 3 after, and its gift.
  defeated(context, npcId) {
    const bomb = this.bombs.find((each) => each.id === npcId);
    if (!bomb || bomb.dyingAt !== null) return;
    bomb.dyingAt = context.tick;
    const npc = context.world.getNpc(npcId);
    const tile = npc ? [...npc.position] : null;
    this.e.later(deathAnimTicks, (ctx) => {
      this.e.visual(ctx, { animations: [[npcId, "death"]] });
      if (tile) ctx.tickEvents.emit({ type: "ocellus_bomb", sound: "death", tile });
    }, true);
    this.e.later(goneTicks, (ctx) => {
      this.bombs = this.bombs.filter((each) => each !== bomb);
      if (ctx.world.getNpc(npcId)) ctx.despawnNpc(npcId);
    }, true);
    const player = context.world.getPlayer();
    if (!player.alive) return;
    // WIKI: reset the current cooldown. Nothing carries over to a later attack.
    if (bomb.kind === "rift") context.grantNextAttackSpeedup(player.id, context.getPlayerWeaponState().cooldown);
    if (bomb.kind === "siphon") this.e.healPlayer(player, siphonHealOnKill);
    if (bomb.kind === "augmenter") {
      const boost = (stat, flat, share) => {
        const s = player.stats[stat];
        if (s) s.current = Math.max(s.current, s.max + flat + Math.floor(s.max * share));
      };
      boost("attack", 5, 0.15);
      boost("strength", 5, 0.15);
      boost("magic", 4, 0.1);
      boost("ranged", 4, 0.1);
    }
  }
  // His death: every bomb with him (inferred).
  clear(context) {
    for (const bomb of [...this.bombs]) this.remove(context, bomb);
    this.wave = null;
  }

  // --- the player's hits (encounter.getEngineRules) ------------------------------------------------
  // A max hit on a bomb with the style it takes one from.
  maxHitOn(player, world) {
    const bomb = this.bombs.find((each) => each.id === player.attackTarget);
    return bomb !== undefined && maxHitKinds[bomb.kind].includes(attackKindOf(player)) && world.getNpc(bomb.id)?.alive === true;
  }
  snapshot(now) {
    return this.bombs.map(({ id, kind, island, at, explodesAt, dyingAt }) => ({ id, kind, island, age: now - at, explodesIn: explodesAt - now, dying: dyingAt !== null }));
  }
}

// Inferred: resolve at launch, tracing the shot one tile per step along
// its longer axis to the centre of Ocellus. Neither endpoint blocks it.
function intercepts([x, y], [bx, by], [px, py]) {
  const centre = (bossSize - 1) / 2;
  const dx = bx + centre - x;
  const dy = by + centre - y;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 1; i < steps; i++) {
    if (Math.round(x + dx * i / steps) === px && Math.round(y + dy * i / steps) === py) return true;
  }
  return false;
}

function bombStats(type) {
  return {
    // WIKI DPS calculator monster data, NPCs 16678 and 16680. The engine
    // applies the bonus to both accuracy and damage for standard earth spells.
    elementalWeakness: type === voidBombs.rift || type === voidBombs.augmenter ? { element: "earth", percent: 75 } : null,
    burnImmunity: null,
    freezeResistance: 100,
    poisonResistance: 0,
    attributes: [],
    // WIKI DPS calculator lists zeroes for the vine. Inferred until measured.
    levels: type === voidVine
      ? { attack: 0, strength: 0, defence: 0, ranged: 0, magic: 0 }
      : { attack: 1, strength: 1, defence: 175, ranged: 1, magic: 300 }, // WIKI
    offensive: { atk: 0, ranged: 0, magic: 0, str: 0, rangedStr: 0, magicStr: 0 },
    defensive: type === voidVine
      ? { stab: 0, slash: 0, crush: 0, rangedLight: 0, rangedStandard: 0, rangedHeavy: 0, magic: 0 }
      : { ...type.defensive }, // WIKI
  };
}
