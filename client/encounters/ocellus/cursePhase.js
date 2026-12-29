// Ocellus's fourth phase (voidPhase.js starts it as "End..." comes, on the last
// quadrant): Ancient Curses, to his death. He stands where he is, and every 60
// ticks the same cycle, the same to the tick in all six raids:
// - He floats and the ground under him and beside him goes to void; Deflect
//   Melee (a melee hit on him is turned back on the player). Soul Siphon: half
//   the player's hitpoints go into a Soul Fragment on the far side of him; six
//   void chains crash, 2 ticks apart, on the tile the player stood on, hitting if
//   he stays. Walking onto the fragment gives the hitpoints back; left there, it
//   heals Ocellus as the chains end.
// - He lands, Soul Split, and a Void Blast of one of the three styles: prayed
//   against, 5 to 10; else 40 to 60, and it heals him.
// - Everything but the ring round him goes to void; Deflect Ranged. Another
//   Soul Siphon (the fragment at the corner opposite the player's), six chains,
//   and a second Void Blast. Then the cycle again.
//
// Sources: OBS (REC): the six recordings of encounter.js (their phases 4: 156 to
// 234 ticks), read tick by tick for 4s6ZkB; WIKI (The Fractured Archive/
// Strategies, Ocellus: Phase 4). Numbers no source gives are marked inferred.
//
// The Void Rifts that come at each cycle's end are bombs.js's.

import { healNpc } from "../shared/npcHelpers.js";
import { Prayer } from "../../engine/prayerTables.js";
import { setNpcDefenceDrain } from "../../engine/npcState.js";
import { setArenaConfig, getArenaDefaultWalkable } from "../../engine/arena.js";
import { curseSpots, isFloor, bossSize, sameTile, edgeDistance } from "./ids.js";
import { islands, islandOf } from "./voidGeometry.js";

// OBS (REC, 6 of 6), ticks from "End...": the first cycle starts 3 ticks in, and each is 60 ticks.
const firstCycle = 3;
const cycleTicks = 60;
// OBS (REC), ticks into a cycle.
const at = {
  float: 0, // 14863; Deflect Melee; the ground under and beside him void
  hover: 2, // 14864
  siphon: [3, 34], // "Ocellus manipulates your lifeforce!"; its hit a tick later
  chains: [6, 37], // the chain shown over the player; the first crash 3 ticks later
  land: 21, // 14865; the ground under him back
  blast: [24, 52], // 14844 with the style's spot animation; the hit 5 ticks later
  meleeRing: [31, 53], // Deflect Ranged, and everything but the ring round him void (OBS (REC): the players' tiles)
  siphonCast: 34, // 14855
  release: 50, // 14856
  rifts: 59, // OBS (REC, 6 of 6): Void Rifts (bombs.js)
};
// OBS (REC, 2 raids, every cycle; his head icon, sprite 440): Deflect Melee (frame 15) from 0 to 24, Soul Split (11)
// from 25 to 29, none at 30, Deflect Ranged (16) from 31 to 52, Soul Split from 53 to 58, none at 59.
const deflectMelee = [0, 25]; // OBS (REC: his overhead, 15 of 15 cycles)
const deflectRanged = [31, 53];
const soulSplit = [[25, 30], [53, 59]];
const siphonHitTicks = 1;
const chainCrashes = 6; // WIKI, OBS (REC)
const chainFirstTicks = 3;
const chainEveryTicks = 2;
const chainDamage = [14, 16]; // WIKI: "~15"; OBS (REC: 2 hits): 15 and 16
// WIKI: a chain dodge shortens the current attack cooldown. The exact window
// and reduction are inferred from https://pay.bald.gg/blog/osrs-raids-4-fractured-archive-guide
// (one tile on the crash, three ticks). The engine never banks or stacks a speedup.
const dodgeDistance = 1;
const dodgeSpeedup = 3;
const blastHitTicks = 5;
const fragmentSteps = 7; // OBS (REC): see farSide()
const fragmentTicks = 19; // OBS (REC, 30 fragments): taken 6 to 19 ticks after the siphon's hit; WIKI: after the sixth chain it heals him
const blastPrayed = [5, 10]; // WIKI; OBS (REC, 7 hits): 5 to 6; the raids of 2026-12-01 (encounter.js), 23 more: 5 to 10
const blastDamage = [40, 60]; // WIKI; OBS (REC: 4 unprayed hits): 42 to 47
// OBS (REC): the blast's style by his spot animation as he charges it, each of the three about as often (12, 9, 13 of 34).
const blastStyles = [
  { style: "melee", prayer: Prayer.ProtectMelee, spot: curseSpots.blastMelee },
  { style: "magic", prayer: Prayer.ProtectMagic, spot: curseSpots.blastMagic },
  { style: "range", prayer: Prayer.ProtectRange, spot: curseSpots.blastRanged },
];
export const remainderAtStart = 0.25; // WIKI: the last quadrant's

// The cycle's tick, and which part it is in.
const cycleOf = (tick, started) => {
  const since = tick - started - firstCycle;
  return since < 0 ? null : since % cycleTicks;
};

export class CursePhase {
  constructor(encounter) {
    this.e = encounter;
    this.reset();
  }
  reset() {
    this.started = null;
    this.fragment = null; // { tile, amount, until }
    this.chain = null; // { tile, hitAt } the crash about to hit
    this.chainsLeft = 0;
    this.blast = null; // { style, prayer, hitAt }
    this.ring = null; // "inner" (the ring round him is void) | "outer" (all but it) | null
    this.ringAround = null; // his south-west tile, and his island, as the void came
    this.ringIsland = null;
  }
  get active() {
    return this.started !== null;
  }
  // OBS (REC, 6 of 6): "End..." (encounter.js), and the cycle 3 ticks later.
  start(context) {
    this.started = context.tick;
    const boss = this.e.boss(context.world);
    boss.untargetable = false;
    // WIKI: Defence 166 (to 150 at the least), ranged and magic defence +100.
    const stats = boss.formulaStats;
    stats.levels.defence = 166;
    setNpcDefenceDrain(boss, 0);
    stats.defensive = { ...stats.defensive, rangedLight: 100, rangedStandard: 100, rangedHeavy: 100, magic: 100 };
  }
  part(tick) {
    return this.active ? cycleOf(tick, this.started) : null;
  }
  // The engine's Deflect: "melee" or "range" while he has it up, else null.
  deflecting(tick) {
    const t = this.part(tick);
    if (t === null) return null;
    if (t >= deflectMelee[0] && t < deflectMelee[1]) return "melee";
    if (t >= deflectRanged[0] && t < deflectRanged[1]) return "range";
    return null;
  }

  // The curse drawn over him now (client/assets/rendering.js, npcOverheadsAndBars), or none.
  overhead(tick) {
    const deflect = this.deflecting(tick);
    if (deflect) return [deflect === "melee" ? "deflectMelee" : "deflectRange"];
    const t = this.part(tick);
    return t !== null && soulSplit.some(([from, to]) => t >= from && t < to) ? ["soulSplit"] : undefined;
  }

  // --- every tick (encounter.resolveHazards) ---------------------------------------
  tick(context) {
    const e = this.e;
    const t = this.part(context.tick);
    const boss = e.boss(context.world);
    const player = context.world.getPlayer();
    if (!boss?.alive || t === null) return;
    if (t === at.float) {
      e.visual(context, { animations: [["ocellus", "curseFloat"]] });
      this.setRing("inner", context);
    }
    this.voidGraphics(context, t, boss);
    if (t === at.hover) e.visual(context, { animations: [["ocellus", "curseHover"]] });
    if (t === at.land) {
      e.visual(context, { animations: [["ocellus", "curseLand"]] });
      this.setRing(null, context);
    }
    if (t === at.siphon[0] + 1) e.visual(context, { graphics: [e.onActor(curseSpots.firstSiphon, boss)] });
    if (t === at.siphonCast) e.visual(context, { animations: [["ocellus", "curseSiphon"]], graphics: [e.onActor(curseSpots.siphonCast, boss)] });
    if (t === at.release) e.visual(context, { animations: [["ocellus", "curseRelease"]] });
    for (const [i, start] of at.blast.entries()) if (t === start) this.chargeBlast(context, boss, i);
    if (t === at.meleeRing[0]) this.setRing("outer", context);
    if (t === at.meleeRing[1]) this.setRing(null, context);
    for (const [i, start] of at.siphon.entries()) if (t === start) this.siphon(context, boss, player, i === 1);
    if (t === at.rifts) e.bombs.rifts(context);
    for (const start of at.chains) {
      if (t === start && player.alive) {
        this.chainsLeft = chainCrashes;
        e.visual(context, { graphics: [e.onActor(curseSpots.chain, player)] });
      }
    }
    this.chains(context, t, player);
    this.fragmentTick(context, t, player, boss);
    if (this.blast && context.tick === this.blast.hitAt) this.blastHits(player);
  }
  // OBS (REC): the void's tiles, by where the players stood: under him and beside him as he floats; all but under and
  // beside him from his first blast to his second. A player on a tile turning to void is put on the nearest one left
  // (inferred: no recording shows one there).
  // Whether a tile is still floor, the void as it is now (OBS (REC): by where the players stood).
  allowed(tile) {
    if (!this.ring) return true;
    if (islandOf(tile) !== this.ringIsland) return false;
    const d = edgeDistance(this.ringAround, bossSize, tile);
    return this.ring === "inner" ? d > 1 : d <= 1;
  }
  // (encounter.refineArenaConfig: the engine takes it again as a replay is rebuilt.)
  refine(arena) {
    if (!this.ring) return arena;
    return { ...arena, walkableTiles: new Set([...arena.walkableTiles].filter((key) => this.allowed(key.split(",").map(Number)))) };
  }
  setRing(ring, context) {
    this.ring = ring;
    this.ringAround = [...this.e.boss(context.world).position];
    this.ringIsland = this.e.void.quadrant;
    const island = this.ringIsland;
    const allowed = (tile) => this.allowed(tile);
    setArenaConfig(this.e.refineArenaConfig(this.e.getArenaConfig()), getArenaDefaultWalkable());
    const player = context.world.getPlayer();
    if (!player.alive || allowed(player.position)) return;
    let best = null;
    const r = islands[island];
    for (let x = r.minX; x <= r.maxX; x++) for (let y = r.minY; y <= r.maxY; y++) {
      if (!isFloor([x, y]) || !allowed([x, y])) continue;
      const d = Math.max(Math.abs(x - player.position[0]), Math.abs(y - player.position[1]));
      if (!best || d < best.d) best = { tile: [x, y], d };
    }
    if (best) context.teleportPlayer(best.tile);
  }

  // --- Soul Siphon and its fragment -----------------------------------------------------
  // WIKI: half the player's hitpoints into a Soul Fragment, "usually at least six tiles" from the player. OBS (REC):
  // as he floats, 7 steps from the player (farSide); in the ring, the tile opposite the player's through his middle
  // (27 of 27 in 11 raids).
  siphon(context, boss, player, inRing) {
    const e = this.e;
    if (!player.alive) return;
    context.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: "Ocellus manipulates your lifeforce!" }] });
    const tile = this.standable(inRing ? this.mirrored(boss, player.position) : this.farSide(boss, player.position));
    e.visual(context, { graphics: [e.onActor(curseSpots.siphon, player), e.onTile(inRing ? curseSpots.fragmentRing : curseSpots.fragment, tile, 30)] });
    e.later(siphonHitTicks, (ctx) => {
      const target = ctx.world.getPlayer();
      if (!target.alive || !this.active) return;
      const amount = Math.floor(target.vitals.hp / 2);
      this.fragment = { tile, amount, until: ctx.tick + fragmentTicks };
      e.hurt("Soul Siphon", [amount, amount]);
    });
  }
  // A tile the player can walk onto as the void is now: the one given, else the nearest such (inferred: off the
  // island's edge no recording shows one).
  standable(tile) {
    const ok = ([x, y]) => islandOf([x, y]) === this.e.void.quadrant && isFloor([x, y]) && this.allowed([x, y]);
    if (ok(tile)) return tile;
    const r = islands[this.e.void.quadrant];
    let best = null;
    for (let x = r.minX; x <= r.maxX; x++) for (let y = r.minY; y <= r.maxY; y++) {
      if (!ok([x, y])) continue;
      const d = Math.max(Math.abs(x - tile[0]), Math.abs(y - tile[1]));
      if (!best || d < best.d) best = { tile: [x, y], d };
    }
    return best ? best.tile : tile;
  }
  mirrored(boss, [x, y]) {
    const [cx, cy] = [boss.position[0] + 1, boss.position[1] + 1];
    return [2 * cx - x, 2 * cy - y];
  }
  // As he floats: OBS (REC, 31 fragments of the recorders in 11 raids) 7 steps from the player, along the rows and
  // columns (25 of 31; the others nearer), 2 or 3 tiles off his edge (28 of 31). inferred: any such tile, as likely;
  // with none, the furthest within 7 steps.
  farSide(boss, from) {
    const island = this.e.void.quadrant;
    const r = islands[island];
    const steps = ([x, y]) => Math.abs(x - from[0]) + Math.abs(y - from[1]);
    const open = [];
    for (let x = r.minX; x <= r.maxX; x++) for (let y = r.minY; y <= r.maxY; y++) {
      const tile = [x, y];
      const off = edgeDistance(boss.position, bossSize, tile);
      if (islandOf(tile) === island && isFloor(tile) && off >= 2 && steps(tile) <= fragmentSteps) open.push({ tile, off, steps: steps(tile) });
    }
    if (open.length === 0) return this.mirrored(boss, from);
    const furthest = Math.max(...open.map((each) => each.steps));
    const far = open.filter((each) => each.steps === furthest);
    const near = far.filter((each) => each.off <= 3);
    const pool = near.length ? near : far;
    return pool[Math.floor(this.e.random() * pool.length)].tile;
  }
  // OBS (REC): walked onto, it gives back what it took (a heal splat the tick after he stands on it, 30 of 30).
  fragmentTick(context, t, player, boss) {
    const fragment = this.fragment;
    // The drain is queued until hazards finish. Even an early arrival must wait
    // until the next tick, or the pickup heals before the damage lands.
    if (!fragment || context.tick === fragment.until - fragmentTicks) return;
    if (player.alive && sameTile(player.position, fragment.tile)) {
      this.fragment = null;
      this.e.healPlayer(player, fragment.amount, context.tickEvents);
      this.e.visual(context, { graphics: [this.e.onTile(curseSpots.fragmentTaken, fragment.tile), this.e.onActor(curseSpots.fragmentBack, player)] });
      return;
    }
    if (context.tick >= fragment.until) {
      // WIKI: not retrieved by the end of the chains, he heals what it held.
      this.fragment = null;
      healNpc(boss, fragment.amount, context.tickEvents);
      return;
    }
    if ((context.tick - fragment.until) % 2 === 0) this.e.visual(context, { graphics: [this.e.onTile(curseSpots.fragmentShown, fragment.tile)] });
  }

  // --- the void chains ----------------------------------------------------------------------
  // WIKI: it spins over the player and crashes on the tile he stood on, every 2 ticks. OBS (REC): its graphic on the tile
  // he stood on as the tick began; a player still there a tick later is hit.
  chains(context, t, player) {
    if (this.chain && context.tick === this.chain.hitAt) {
      if (player.alive) {
        const [x, y] = this.chain.tile;
        const distance = Math.max(Math.abs(player.position[0] - x), Math.abs(player.position[1] - y));
        if (!distance) this.e.hurt("Void chain", chainDamage);
        else if (distance === dodgeDistance) context.grantNextAttackSpeedup(player.id, dodgeSpeedup);
      }
      this.chain = null;
    }
    if (this.chainsLeft <= 0) return;
    const first = at.chains.map((start) => start + chainFirstTicks).find((s) => t >= s && t < s + chainEveryTicks * chainCrashes);
    if (first === undefined || (t - first) % chainEveryTicks !== 0 || !player.alive) return;
    this.chainsLeft--;
    this.chain = { tile: [...player.position], hitAt: context.tick + 1 };
    this.e.visual(context, { graphics: [this.e.onTile(curseSpots.chainCrash, player.position)] });
  }

  // --- the Void Blast -----------------------------------------------------------------------
  chargeBlast(context, boss) {
    const kind = blastStyles[Math.floor(this.e.random() * blastStyles.length)];
    this.blast = { ...kind, hitAt: context.tick + blastHitTicks };
    this.e.visual(context, { animations: [["ocellus", "curseBlast"]], graphics: [this.e.onActor(kind.spot, boss)] });
  }
  // WIKI: prayed against, 5 to 10 and no heal; else 40 to 60, and it heals him (inferred: by what it dealt).
  blastHits(player) {
    if (!player.alive) {
      this.blast = null;
      return;
    }
    if (player.activePrayer === this.blast.prayer) {
      this.blast = null;
      this.e.hurt("Void Blast", blastPrayed);
      return;
    }
    const damage = blastDamage[0] + Math.floor(this.e.random() * (blastDamage[1] - blastDamage[0] + 1));
    this.e.hurt("Void Blast", [damage, damage]);
  }
  // An unprotected Blast stays pending until its damage resolves, after any
  // simultaneous Rift hits. Infinite health still simulates the hit.
  onPlayerDamageTaken(hit) {
    if (hit.source !== "Void Blast" || this.blast?.hitAt !== hit.tick) return;
    this.blast = null;
    const { world, tickEvents } = this.e.context;
    healNpc(this.e.boss(world), Math.min(hit.effectiveDamage, hit.hpBefore), tickEvents);
  }

  finish(context) {
    if (!this.active) return;
    this.reset();
    // Remove only the curse restriction. Destroyed islands must stay gone.
    this.e.void.updateArena();
    const boss = this.e.boss(context.world);
    if (boss) boss.overheadPrayers = undefined;
  }

  // --- his hitpoints --------------------------------------------------------------------------
  // WIKI: Deflect turns a hit of its style back on the player, all of it (inferred: none reaches him).
  playerDamage(damage, attack) {
    const deflect = this.deflecting(this.e.now);
    const style = attack?.style === "ranged" ? "range" : attack?.style;
    if (deflect && style === deflect) {
      if (damage > 0) this.e.hurt("Deflect", [damage, damage]);
      return 0;
    }
    return damage;
  }

  // OBS (REC, 6 of 6): the void's graphics on his middle tile: the ring beside him opens with his float, shows every 3
  // ticks and closes as he lands; the rest of the floor opens 3 ticks after his first blast hits, and closes as he
  // releases.
  voidGraphics(context, t, boss) {
    const middle = [boss.position[0] + 1, boss.position[1] + 1];
    const show = (id) => this.e.visual(context, { graphics: [this.e.onTile(id, middle)] });
    const [innerOpen, innerLoop, innerClose] = curseSpots.innerVoid;
    const [outerOpen, outerLoop, outerClose] = curseSpots.outerVoid;
    if (t === at.float) show(innerOpen);
    else if (t > at.float && t < at.land && (t - 1) % 3 === 0) show(innerLoop);
    else if (t === at.land) show(innerClose);
    else if (t === at.meleeRing[0]) show(outerOpen);
    else if (t > at.meleeRing[0] && t < at.release && (t - at.meleeRing[0] - 1) % 3 === 0) show(outerLoop);
    else if (t === at.release) show(outerClose);
  }
  // OBS (REC, 2 raids): his stance and walk ("moves") 14864 from his float until he lands.
  pose(now) {
    const t = this.part(now);
    return t !== null && t >= at.float && t < at.land ? "curseHover" : null;
  }
  snapshot() {
    const now = this.e.now;
    const t = this.part(now);
    return {
      active: this.active,
      cycleTick: t,
      deflect: this.deflecting(now),
      ring: this.ring,
      fragment: this.fragment ? { tile: [...this.fragment.tile], amount: this.fragment.amount, inTicks: this.fragment.until - now } : null,
      chain: this.chain ? { tile: [...this.chain.tile], inTicks: this.chain.hitAt - now } : null,
      chainsLeft: this.chainsLeft,
      blast: this.blast ? { style: this.blast.style, inTicks: this.blast.hitAt - now } : null,
    };
  }
}
