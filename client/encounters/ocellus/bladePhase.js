// Ocellus's second phase: the Blade (encounter.js starts it 7 ticks after his
// shield breaks). He floats in the centre, out of reach; the Blade hangs there
// with him, and every hit on it is stored. The borders between the quadrants
// fill with portals, and every 5 ticks the open ones fire straight across the
// player's quadrant, each over a lane two tiles wide, all but one lane of each
// border: where the two closed lanes cross is safe. A player in a lane who stands
// still as it passes is hit. In each of three turns the gaps come in one of three
// fixed patterns; then purple pools, and an orange portal that takes the player to
// the next quadrant, clockwise, before the old one is swept by every lane. As the
// orange portal opens, half the damage stored in the Blade reaches Ocellus. After
// the third turn: "This... is enough...", the Blade is gone, and his third form
// comes (voidPhase.js).
//
// Sources: OBS (REC): the six recordings of encounter.js, whose second phases
// follow one script to the tick (116 ticks, every one); WIKI (The Fractured
// Archive/Strategies, Ocellus: Phase 2). Numbers no source gives are marked
// inferred.
//
// The purple pools hurt a player still on one 3 ticks on (encounter.js, poolsCome).
//
// Inferred: the borders block walking from the Blade's arrival until it goes.
// Orange portals take the player across them. The entrance behind the vines
// and the borders themselves are outside the four playable quadrants.
import { setArenaConfig, getArenaDefaultWalkable } from "../../engine/arena.js";
import { defineNpc } from "../shared/npcDefinitions.js";
import { bladeLocs, npcTypeIds, spotAnims, centre, isFloor } from "./ids.js";

export const bladeActorId = "ocellus-blade";
export const bladeDefinition = defineNpc({ id: "ocellus-blade", move: false });

const middle = [centre[0] + 1, centre[1] + 1]; // the room's middle tile, 31,41
const remainderHitpoints = 5250; // WIKI: phases 2 to 4, team size 1 (OBS (REC): the team sizes' 7,610 to 16,430 are the table's)
const bladeHitpoints = 1000; // CACHE
// OBS (REC, 6 of 6): the script, in ticks from his second form.
const script = {
  portalsPlaced: 2,
  bladeComes: 7, // "Your time... comes...", the Blade, the portals open (14830)
  portalsClose: 2, // OBS (REC, 6 of 6): from "This... is enough...", the portals closing (ids.js, portalClose)
  // Three turns. A turn's five sets, its pools, its orange portal (open 6 ticks), the Blade's stored damage reaching him
  // as it opens, and the sweep of the old quadrant once it shuts.
  turns: [
    { sets: [15, 20, 25, 30, 35], pools: 34, portal: 39, discharge: 41, sweep: 46 },
    { sets: [52, 57, 62, 67, 72], pools: 71, portal: 76, discharge: 78, sweep: 83 },
    { sets: [89, 94, 99, 104, 109], enough: 108, discharge: 109 },
  ],
  telegraphTicks: 4, // OBS (REC): the open portals charge 4 ticks before they fire
  sweepTelegraphTicks: 9, // OBS (REC): every portal of the old quadrant charges 9 ticks before its sweep
  portalOpenTicks: 7, // OBS (REC): 4271, then 4272 for 6 ticks, then 4273
  bladeGone: 110,
  thirdForm: 116,
};
// WIKI: "(25% when Ocellus reaches 90% health)". OBS (REC): no raid of the 11 brought him that low in this phase (the
// most, 8% of a team of five's hitpoints), so the recordings neither show it nor rule it out.
const lowShare = 0.25;
const lowShareBelow = 0.9;
const dischargeShare = 0.5; // WIKI: "50% of the damage stored in the Blade"; OBS (REC, 18 of 18): about half
const laneDamage = [20, 25]; // WIKI: max hit 25 (Portal); OBS (REC, 15 hits): 20 to 25
const poolsPerTurn = 13; // OBS (REC, 2 of 2)
// OBS (REC, 18 turns in 6 raids): the closed lane of each border in a turn's five sets, by its place from the middle
// outward [the vertical border's, the horizontal border's]: three patterns, the turns taking them in this order from
// any one of them.
export const gapPatterns = [
  [[2, 2], [2, 3], [1, 4], [2, 2], [2, 4]],
  [[1, 0], [1, 3], [1, 5], [3, 3], [2, 2]],
  [[1, 1], [3, 1], [1, 3], [1, 1], [2, 2]],
];
const lanesPerBorder = 6; // OBS (REC)
// OBS (REC): clockwise, as the teams went: south-west, north-west, north-east, south-east.
const clockwiseOrder = ["southWest", "northWest", "northEast", "southEast"];
const sides = { southWest: [-1, -1], northWest: [-1, 1], northEast: [1, 1], southEast: [1, -1] };
// OBS (REC, 11 orange portals): 5 to 9 tiles from the middle across, 4 to 6 along.
const portalReach = { across: [5, 9], along: [4, 6] };
const landingReach = 2; // OBS (REC): see travel()
const portalBeside = 16 / 26; // OBS (REC): see openPortal()

export const quadrantOf = ([x, y]) => (y < middle[1] ? (x < middle[0] ? "southWest" : "southEast") : x < middle[0] ? "northWest" : "northEast");

// OBS: six lanes two tiles wide on either side of the middle. Use the same
// footprint for walking, targeted pools, portal placement and landing.
const inside = ([x, y]) => x !== middle[0] && y !== middle[1] &&
  Math.abs(x - middle[0]) <= 2 * lanesPerBorder && Math.abs(y - middle[1]) <= 2 * lanesPerBorder && isFloor([x, y]);

// A border portal at place i from the middle, on the border beside a quadrant: OBS (REC) the vertical border's at
// x 31, y 40 down to 30 and 43 up to 53; the horizontal border's at y 41, x 30 down to 20 and 33 up to 43. Each fires
// the two rows (or columns) at and below (left of) it, OBS (REC: 32,30 fires along 29 to 30).
export function borderPortal(quadrant, border, i) {
  const [sx, sy] = sides[quadrant];
  if (border === "vertical") {
    const y = sy < 0 ? 40 - 2 * i : 43 + 2 * i;
    return { tile: [middle[0], y], lane: [y - 1, y], rotation: sy < 0 ? 1 : 3 };
  }
  const x = sx < 0 ? 30 - 2 * i : 33 + 2 * i;
  return { tile: [x, middle[1]], lane: [x - 1, x], rotation: sx < 0 ? 2 : 0 };
}
// Every border portal, for the scene (presentation.js): OBS (REC) the four arms, each its own way round.
export const allBorderPortals = [
  ...["southWest", "northWest"].flatMap((q) => Array.from({ length: lanesPerBorder }, (_, i) => borderPortal(q, "vertical", i))),
  ...["southWest", "southEast"].flatMap((q) => Array.from({ length: lanesPerBorder }, (_, i) => borderPortal(q, "horizontal", i))),
];

// The lanes a set fires on a quadrant: every place but the gap of each border (gap null: every one).
export function setLanes(quadrant, gap) {
  const lanes = [];
  for (const [b, border] of ["vertical", "horizontal"].entries()) {
    for (let i = 0; i < lanesPerBorder; i++) if (!gap || gap[b] !== i) lanes.push({ border, ...borderPortal(quadrant, border, i) });
  }
  return lanes;
}
// Whether a tile is in one of the lanes, on the quadrant's side of the borders. A border's own tiles count as in
// every set (inferred: in the game its portals stand there and nobody can).
export function inLanes(quadrant, lanes, [x, y]) {
  if (x === middle[0] || y === middle[1]) return true;
  if (quadrantOf([x, y]) !== quadrant) return false;
  return lanes.some(({ border, lane }) => lane.includes(border === "vertical" ? y : x));
}

export class BladePhase {
  constructor(encounter) {
    this.e = encounter;
    this.reset();
  }
  reset() {
    this.started = null;
    this.cameAt = null; // the tick the Blade came (and the room's sword was swapped: presentation.js)
    this.enoughAt = null; // the tick of "This... is enough..." (and the sword gone)
    this.stored = 0;
    this.patternStart = 0;
    delete this.next; // Drop any queued set on restart, preserving the initial replay state.
    this.charging = []; // the border portals charging, as tiles
    this.pending = []; // sets fired, waiting to see who stood still: { quadrant, lanes, checkAt, tile }
    this.orangePortal = null; // { tile, quadrant, openedAt, closesAt }
    this.turnQuadrant = null;
    this.spentClick = null; // the tile of the orange portal he went through, while he still holds it as his destination
  }
  get active() {
    return this.started !== null;
  }
  refine(base) {
    if (this.cameAt === null || this.e.now >= this.started + script.bladeGone) return base;
    const walkableTiles = new Set([...base.walkableTiles].filter((key) => inside(key.split(",").map(Number))));
    return { ...base, walkableTiles };
  }
  updateArena() {
    setArenaConfig(this.e.refineArenaConfig(this.e.getArenaConfig()), getArenaDefaultWalkable());
  }
  // Inferred: when the portals open under a player (including the practice
  // start), move to the nearest floor tile on their side of both borders.
  clearBorders(context) {
    const position = context.world.getPlayer().position;
    if (inside(position)) return;
    const quadrant = quadrantOf(position);
    let best = Infinity;
    let landing = null;
    for (const key of this.e.getArenaConfig().walkableTiles) {
      const tile = key.split(",").map(Number);
      if (!inside(tile) || quadrantOf(tile) !== quadrant) continue;
      const distance = (tile[0] - position[0]) ** 2 + (tile[1] - position[1]) ** 2;
      if (distance < best) {
        best = distance;
        landing = tile;
      }
    }
    if (landing) context.teleportPlayer(landing);
  }
  // OBS (REC): his second form, 16675, 7 ticks after he breaks.
  start(context) {
    const e = this.e;
    const boss = e.boss(context.world);
    this.started = context.tick;
    this.patternStart = Math.floor(e.random() * gapPatterns.length); // OBS (REC): A 1, B 3, C 2 of 6 to start
    boss.npcTypeId = npcTypeIds.phase2;
    boss.untargetable = true; // CACHE: no "Attack" in this form
    boss.vitals = { hp: remainderHitpoints, maxHp: remainderHitpoints };
    e.visual(context, { animations: [["ocellus", "phase2Start"]], graphics: [{ ...e.onActor(spotAnims.broken, boss) }] });
    const at = (tick, task) => e.later(tick, task);
    at(script.bladeComes, (ctx) => this.bladeComes(ctx));
    script.turns.forEach((turn, k) => {
      turn.sets.forEach((set, n) => {
        at(set - script.telegraphTicks, (ctx) => this.telegraph(ctx, k, n));
        at(set, (ctx) => this.fire(ctx));
      });
      if (turn.pools !== undefined) at(turn.pools, (ctx) => this.pools(ctx));
      if (turn.portal !== undefined) at(turn.portal, (ctx) => this.openPortal(ctx));
      at(turn.discharge - 1, (ctx) => this.dischargeComing(ctx, turn.portal !== undefined));
      at(turn.discharge, (ctx) => this.discharge(ctx));
      if (turn.sweep !== undefined) {
        at(turn.sweep - script.sweepTelegraphTicks, (ctx) => this.telegraphSweep(ctx));
        at(turn.sweep, (ctx) => this.fire(ctx));
      }
      if (turn.enough !== undefined) at(turn.enough, (ctx) => this.enough(ctx));
    });
    at(script.bladeGone, (ctx) => {
      this.updateArena();
      if (ctx.world.getNpc(bladeActorId)) ctx.despawnNpc(bladeActorId);
    });
    at(script.thirdForm, (ctx) => e.endPhaseTwo(ctx));
  }
  bladeComes(context) {
    const e = this.e;
    this.cameAt = context.tick;
    this.updateArena();
    this.clearBorders(context);
    e.say(context, e.boss(context.world), "Your time... comes..."); // OBS (REC, 6 of 6)
    context.spawnNpc(bladeDefinition.createActor(
      {
        id: bladeActorId, kind: "npc", role: "minion", npcTypeId: npcTypeIds.blade, archetypeId: "the-blade" /* its name over its hitpoints: CACHE "The Blade" */, size: 3, alive: true,
        position: [...centre], previousPosition: [...centre], facing: 0, history: new Map(), spawnTick: context.tick,
        vitals: { hp: bladeHitpoints, maxHp: bladeHitpoints },
        formulaStats: bladeStats(),
        combat: { attackSpeed: 4, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { idle: null, walk: null, run: null, attack: null, death: null } },
      },
      {},
    ));
    context.tickEvents.emit({ type: "ocellus_portals_open" });
  }
  // The quadrant a set is for: the player's as its portals start to charge (inferred: the game's is the team's).
  telegraph(context, turn, n) {
    const quadrant = quadrantOf(context.world.getPlayer().position);
    const gap = gapPatterns[(this.patternStart + turn) % gapPatterns.length][n];
    this.turnQuadrant = quadrant;
    this.next = { quadrant, lanes: setLanes(quadrant, gap) };
    this.charging = this.next.lanes.map(({ tile }) => tile);
  }
  telegraphSweep() {
    const quadrant = this.turnQuadrant;
    this.next = { quadrant, lanes: setLanes(quadrant, null) };
    this.charging = this.next.lanes.map(({ tile }) => tile);
  }
  // OBS (REC): each open portal fires across to the far wall, 6 cycles a tile (54 for 10 tiles, 84 for 15), from a
  // tile into the quadrant (an unseen NPC there, 16669) at the lane's upper row (or column) to the far wall's tile at
  // its lower: across the lane's middle.
  fire(context) {
    const set = this.next;
    this.next = null;
    this.charging = [];
    if (!set) return;
    const [sx, sy] = sides[set.quadrant];
    const projectiles = set.lanes.map(({ border, tile, lane }) => {
      const along = border === "vertical" ? [sx, 0] : [0, sy];
      let end = [border === "vertical" ? tile[0] : lane[0], border === "vertical" ? lane[0] : tile[1]];
      while (isFloor([end[0] + along[0], end[1] + along[1]])) end = [end[0] + along[0], end[1] + along[1]];
      const length = Math.max(Math.abs(end[0] - tile[0]), Math.abs(end[1] - tile[1]));
      return { spotAnimId: spotAnims.laneProjectile, sourcePosition: border === "vertical" ? [tile[0] + sx + 0.5, tile[1] + 0.5] : [tile[0] + 0.5, tile[1] + sy + 0.5], target: { kind: "tile", position: end }, startDelayCycles: 0, endDelayCycles: 6 * length, slope: 127, startOffset: 0, startHeight: 100, endHeight: 100 };
    });
    this.e.visual(context, { projectiles });
    context.tickEvents.emit({ type: "ocellus_portal_set" });
    this.pending.push({ ...set, checkAt: context.tick + 1, tile: null });
  }
  // OBS (REC, 6 raids): of the players in a lane as a set fired, those who moved the tick after were hit 4 times in
  // 106, those who stood still 10 times in 18; outside the lanes, once in 335. Here: in a lane as the set has fired,
  // and on the same tile a tick later, he is hit (inferred: the game's rule is not known).
  tick(context) {
    const player = context.world.getPlayer();
    const blade = context.world.getNpc(bladeActorId);
    if (blade?.alive) blade.vitals = { ...blade.vitals, hp: blade.vitals.maxHp }; // its hits are stored, not lost
    for (const set of [...this.pending]) {
      if (context.tick < set.checkAt) continue;
      if (set.tile === null) {
        set.tile = inLanes(set.quadrant, set.lanes, player.position) ? [...player.position] : false;
        set.checkAt = context.tick + 1;
        if (set.tile) continue;
      } else if (set.tile && player.position[0] === set.tile[0] && player.position[1] === set.tile[1]) {
        this.e.hurt("Portal", laneDamage);
      }
      this.pending = this.pending.filter((other) => other !== set);
    }
    const portal = this.orangePortal;
    if (portal) {
      if (context.tick >= portal.closesAt) {
        this.e.visual(context, { graphics: [this.e.onTile(spotAnims.orangePortalClose, portal.tile)] });
        this.orangePortal = null;
      } else if (player.alive && player.position[0] === portal.tile[0] && player.position[1] === portal.tile[1]) {
        this.travel(context, portal);
      } else if (context.tick > portal.openedAt) {
        this.e.visual(context, { graphics: [this.e.onTile(spotAnims.orangePortal, portal.tile)] });
      }
    }
  }
  // OBS (REC): 13 pools across the quadrant; one where each player stands (22 bursts in 11 raids: a pool on the
  // tile of 55 of the 82 players then, where 13 tiles in a quadrant's 100 would be on 11).
  pools(context) {
    const quadrant = this.turnQuadrant;
    const player = context.world.getPlayer();
    const tiles = [];
    for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) if (inside([x, y]) && quadrantOf([x, y]) === quadrant) tiles.push([x, y]);
    const chosen = [];
    const under = player.alive ? tiles.findIndex(([x, y]) => x === player.position[0] && y === player.position[1]) : -1;
    if (under >= 0) chosen.push(tiles.splice(under, 1)[0]);
    for (let i = chosen.length; i < poolsPerTurn && tiles.length; i++) chosen.push(tiles.splice(Math.floor(this.e.random() * tiles.length), 1)[0]);
    this.e.visual(context, { graphics: chosen.map((tile) => this.e.onTile(spotAnims.pool, tile)) });
    this.e.poolsCome(chosen);
  }
  // OBS (REC, 26 orange portals in 11 raids): in the quadrant, 5 to 9 tiles across from the middle and 4 to 6 along
  // (23 of 26); beside a player, a tile off, in 16, and never on one's tile. inferred: beside the player as often,
  // else anywhere in that reach.
  openPortal(context) {
    const quadrant = this.turnQuadrant;
    const [sx, sy] = sides[quadrant];
    const player = context.world.getPlayer();
    let tile = null;
    if (player.alive && quadrantOf(player.position) === quadrant && this.e.random() < portalBeside) {
      const beside = [];
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
        const near = [player.position[0] + ox, player.position[1] + oy];
        if ((ox || oy) && inside(near) && quadrantOf(near) === quadrant) beside.push(near);
      }
      if (beside.length) tile = beside[Math.floor(this.e.random() * beside.length)];
    }
    for (let tries = 0; tries < 20 && !tile; tries++) {
      const candidate = [middle[0] + sx * this.e.randomInt(portalReach.across), middle[1] + sy * this.e.randomInt(portalReach.along)];
      if (inside(candidate) && !(candidate[0] === player.position[0] && candidate[1] === player.position[1])) tile = candidate;
    }
    tile ??= [middle[0] + sx * 6, middle[1] + sy * 5];
    this.orangePortal = { tile, quadrant, openedAt: context.tick, closesAt: context.tick + script.portalOpenTicks };
    this.e.visual(context, { graphics: [this.e.onTile(spotAnims.orangePortalOpen, tile)] });
  }
  // Through the orange portal to the next quadrant clockwise. OBS (REC, 10 crossings of the recorders in 5 raids): he
  // lands within 2 tiles of where the portal's tile comes turned a quarter round the middle (22,37 to 28,51 and 28,52,
  // turned 27,50; 24,47 to 38,47, turned 37,48; 32,37 to 25,38, turned 27,40), in the new quadrant and off its borders.
  // inferred: any such tile, as likely.
  travel(context, portal) {
    const [dx, dy] = [portal.tile[0] - middle[0], portal.tile[1] - middle[1]];
    const turned = [middle[0] + dy, middle[1] - dx];
    const next = clockwiseOrder[(clockwiseOrder.indexOf(portal.quadrant) + 1) % clockwiseOrder.length];
    const canLand = (tile) => inside(tile) && quadrantOf(tile) === next;
    let near = [];
    for (let reach = landingReach; near.length === 0 && reach < 12; reach++) {
      for (let ox = -reach; ox <= reach; ox++) for (let oy = -reach; oy <= reach; oy++) if (canLand([turned[0] + ox, turned[1] + oy])) near.push([turned[0] + ox, turned[1] + oy]);
    }
    const landing = near.length ? near[Math.floor(this.e.random() * near.length)] : turned;
    this.orangePortal = null;
    // The click that took him onto the portal's tile is spent: he does not walk back to it (moveDisplacedPlayer).
    this.spentClick = portal.tile.join();
    context.teleportPlayer(landing);
    this.e.visual(context, { graphics: [this.e.onTile(spotAnims.orangePortalClose, portal.tile)] });
  }
  // The engine's step for the player (encounter.moveDisplacedPlayer): false while the destination he holds is still
  // the tile of the portal he went through (the application keeps a click's tile until another), undefined otherwise.
  moveDisplacedPlayer(player, targetTile) {
    if (this.spentClick === null) return undefined;
    if (!targetTile || player.attackTarget || targetTile.join() !== this.spentClick) {
      this.spentClick = null;
      return undefined;
    }
    player.previousPosition = [...player.position];
    player.movementPath = [];
    player.isMoving = false;
    player.isRunning = false;
    return false;
  }
  // WIKI: half the damage stored in the Blade, to him. OBS (REC): with his spot animation, a tick before.
  // OBS (REC, 6 of 6, to the tick): the tick before each discharge, the room's middle sounds (audio.js) and, the first
  // two times (as an orange portal opens; the third is on "This... is enough..."), 4305 on him.
  dischargeComing(context, withGraphic) {
    const boss = this.e.boss(context.world);
    if (!boss?.alive) return;
    if (withGraphic) this.e.visual(context, { graphics: [this.e.onActor(spotAnims.bladeDischarge, boss)] });
    context.tickEvents.emit({ type: "ocellus_blade_discharge", tile: [...middle], tick: context.tick });
  }
  discharge(context) {
    const boss = this.e.boss(context.world);
    if (!boss?.alive) return;
    const share = boss.vitals.hp <= Math.floor(boss.vitals.maxHp * lowShareBelow) ? lowShare : dischargeShare;
    const damage = Math.floor(this.stored * share);
    this.stored = 0;
    if (damage <= 0) return;
    boss.vitals = { ...boss.vitals, hp: Math.max(1, boss.vitals.hp - damage) };
    context.tickEvents.emit({ type: "hitsplat_spawned", targetId: boss.id, amount: damage, hitsplatType: "damage" });
  }
  enough(context) {
    const e = this.e;
    const boss = e.boss(context.world);
    this.enoughAt = context.tick;
    e.say(context, boss, "This... is enough..."); // OBS (REC, 6 of 6)
    e.later(1, (ctx) => e.visual(ctx, { graphics: [e.onTile(spotAnims.enoughAfter, middle)] }));
    e.visual(context, {
      animations: [["ocellus", "enough"]],
      graphics: [...spotAnims.enough.map((id, i) => e.onActor(id, boss, 0, i === 1 ? 0 : 150)), e.onTile(spotAnims.enoughMiddle, middle)],
    });
  }
  // A hit on the Blade is stored (WIKI); it does not die.
  playerDamage(damage, target) {
    this.stored += damage;
    if (damage >= target.vitals.hp) target.vitals = { ...target.vitals, hp: damage + 1 };
    return damage;
  }
  // The room's sword as the fight has it now (ids.js, bladeLocs): from the Blade's coming to "This... is enough...",
  // and the tick its animation started.
  sword(now) {
    if (this.cameAt === null || this.enoughAt !== null) return null;
    const { came, rising } = bladeLocs;
    const risen = now - this.cameAt >= rising.after;
    const { locId, seqId } = risen ? rising : came;
    return { locId, seqId, startTick: risen ? this.cameAt + rising.after : this.cameAt };
  }
  snapshot() {
    return {
      active: this.active,
      came: this.cameAt !== null,
      sword: this.sword(this.e.now),
      stored: this.stored,
      portalsPlaced: this.active && this.e.now >= this.started + script.portalsPlaced,
      portalsClosing: this.enoughAt !== null && this.e.now >= this.enoughAt + script.portalsClose ? this.enoughAt + script.portalsClose : null,
      charging: this.charging.map((tile) => [...tile]),
      orangePortal: this.orangePortal ? [...this.orangePortal.tile] : null,
      quadrant: this.turnQuadrant,
      // The lanes about to fire: their quadrant, and the safe tiles' rows and columns (the gaps).
      nextLanes: this.next ? { quadrant: this.next.quadrant, lanes: this.next.lanes.map(({ border, lane }) => ({ border, lane: [...lane] })) } : null,
    };
  }
}

// CACHE (The Blade, 16676): Attack 1, Defence 250, Strength 1, Ranged 1, Magic 220. WIKI (Ocellus infobox, phase 2:
// "weak to crush and heavy ranged"): its bonuses (inferred: the infobox's phase 2 column is the Blade's).
function bladeStats() {
  return {
    burnImmunity: null,
    freezeResistance: 100,
    poisonResistance: 100,
    attributes: [],
    levels: { attack: 1, strength: 1, defence: 250, ranged: 1, magic: 220 },
    offensive: { atk: 0, ranged: 0, magic: 0, str: 0, rangedStr: 0, magicStr: 0 },
    defensive: { stab: 150, slash: 120, crush: 10, rangedLight: 100, rangedStandard: 110, rangedHeavy: 80, magic: 100 },
  };
}
