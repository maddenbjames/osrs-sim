// The four censers in the corners of Ocellus's room (ids.js): one for each quadrant, each used once in the fight.
//
// WIKI: a player standing in a censer's quadrant can "Interact" with it, from anywhere in it, for a one-time effect
// for the team. OBS (REC, 21 uses in 6 raids): the nearest player always on its island, never within 3 tiles of it;
// on the use the censer plays 14835, and a tick later every player has its graphic, the message and its sound:
//   Bandosian, Armadylean: the next melee (ranged) attack within 10 ticks a successful max hit, at 4 ticks' speed
//                          where it is slower (WIKI);
//   Ancient:   50% special attack energy (WIKI; OBS (REC, 4 of 4): +500 to varp 300, at most 1000);
//   Saradomin: 40 hitpoints and 40 prayer points (WIKI; OBS (REC, 5 of 5): prayer +40, hitpoints up to the
//              player's level).
// Here the click is a click on its tile (as a scene object's option is): in its quadrant it is used at once and the
// player stops; from elsewhere he walks toward it and uses it as he comes into the quadrant (inferred: the game's
// interaction from a distance). The quadrants are the islands once the room is split, the room's quarters before
// (its middle row and column in none: inferred).
import { censers, censerCorners, censerSeqs, censerTicks, empowerTicks, empoweredAttackSpeed } from "./ids.js";
import { islandOf } from "./voidGeometry.js";
import { getWeaponFormulaStyle } from "../../engine/weapons.js";
import { getActiveSpell } from "../../data/weaponCategories.js";

const middle = [31, 41];
const gods = Object.keys(censers);
const cornerKey = Object.fromEntries(Object.entries(censerCorners).map(([quadrant, tile]) => [tile.join(), quadrant]));

// The kind of the player's attack as he stands now: "melee", "ranged" or "magic".
export function attackKindOf(player) {
  if (player.manualCastSpell) return "magic";
  const weaponId = player.equipment.weapon;
  const spell = getActiveSpell({ weaponId, selectedStyleIndex: player.selectedAttackStyleIndex, selectedSpell: player.combatSupplies?.selectedSpell, spellbook: player.combatSupplies?.spellbook });
  if (spell) return "magic";
  const style = getWeaponFormulaStyle(weaponId, player.selectedAttackStyleIndex);
  return style.startsWith("melee") ? "melee" : style === "ranged" ? "ranged" : "magic";
}

export class Censers {
  constructor(e) {
    this.e = e;
    this.reset();
  }
  reset() {
    this.corners = {}; // quadrant -> god
    this.usedAt = {}; // quadrant -> the tick it was used
    this.held = null; // the censer's tile the player stopped for, until he clicks elsewhere
    this.empowered = null; // { kind, until }
  }
  // Which censer stands in which corner, for a new fight.
  place(random) {
    const order = [...gods];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    this.corners = Object.fromEntries(Object.keys(censerCorners).map((quadrant, i) => [quadrant, order[i]]));
  }
  quadrantOf(tile) {
    if (this.e.void.split) {
      const island = islandOf(tile);
      return island && !this.e.void.destroyed.includes(island) ? island : null;
    }
    const [x, y] = tile;
    if (x === middle[0] || y === middle[1]) return null;
    return y < middle[1] ? (x < middle[0] ? "southWest" : "southEast") : x < middle[0] ? "northWest" : "northEast";
  }
  usable() {
    return this.e.phase !== "dormant" && !this.e.dead;
  }
  // The engine's step for the player (encounter.moveDisplacedPlayer): false when he stops for a censer, undefined to
  // leave his step to the engine (or the void's rocks).
  moveDisplacedPlayer(player, targetTile) {
    if (!targetTile || player.attackTarget) {
      this.held = null;
      return undefined;
    }
    const key = targetTile.join();
    if (this.held !== null && this.held !== key) this.held = null;
    if (this.held === key) return this.hold(player);
    const quadrant = cornerKey[key];
    if (!quadrant || !this.usable() || this.usedAt[quadrant] !== undefined) return undefined;
    if (this.quadrantOf(player.position) !== quadrant) return undefined;
    this.use(quadrant);
    this.held = key;
    return this.hold(player);
  }
  hold(player) {
    player.previousPosition = [...player.position];
    player.movementPath = [];
    player.isMoving = false;
    player.isRunning = false;
    return false;
  }
  use(quadrant) {
    const e = this.e;
    const god = censers[this.corners[quadrant]];
    this.usedAt[quadrant] = e.now;
    e.later(censerTicks.effects, (ctx) => {
      const player = ctx.world.getPlayer();
      if (!player.alive) return;
      ctx.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text: god.message, color: god.color }] });
      e.visual(ctx, { graphics: [e.onActor(god.spot, player)] });
      ctx.tickEvents.emit({ type: "ocellus_censer", god: this.corners[quadrant] });
      if (god.empowers) this.empowered = { kind: god.empowers, until: ctx.tick + empowerTicks };
      if (god.special) player.specialAttack.energy = Math.min(100, player.specialAttack.energy + god.special);
      if (god.hitpoints) e.healPlayer(player, god.hitpoints);
      if (god.prayer) player.prayerState.points = Math.min(player.prayerState.maxPoints, player.prayerState.points + god.prayer);
    }, true);
  }
  // The empowered attack (getEngineRules): its kind the player's, within its ticks.
  empowering(player, tick) {
    const on = this.empowered;
    return on !== null && tick <= on.until && attackKindOf(player) === on.kind;
  }
  attackSpeed(params, { player, tick }) {
    if (!this.empowering(player, tick) || params.attackSpeed <= empoweredAttackSpeed) return params;
    return { ...params, attackSpeed: empoweredAttackSpeed };
  }
  // Spent on the attack it makes a max hit.
  consumeMaxHit({ player, tick }) {
    if (!this.empowering(player, tick)) return false;
    this.empowered = null;
    return true;
  }
  // For the scene (presentation.js): each censer, ready (with its option) or used (14835 from its use, its spent
  // form from 3 ticks on).
  snapshot(now) {
    return Object.entries(this.corners).filter(([quadrant]) => !this.e.void.destroyed.includes(quadrant)).map(([quadrant, name]) => {
      const god = censers[name];
      const at = this.usedAt[quadrant];
      const tile = [...censerCorners[quadrant]];
      if (at === undefined) return { quadrant, god: name, tile, locId: god.locId, seqId: -1, startTick: null, menu: { name: god.name, actions: ["Interact"] } };
      const spent = now - at >= censerTicks.spent;
      return { quadrant, god: name, tile, locId: spent ? god.spentId : god.locId, seqId: censerSeqs.used, startTick: spent ? at + censerTicks.spent : at, menu: null };
    });
  }
}
