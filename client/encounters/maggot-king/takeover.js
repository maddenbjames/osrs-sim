// The Maggot King's fight read back from a game recording (engine/gameRecording.js) at one of its ticks, for a
// run that takes it over there (engine/recordingTakeover.js): what the encounter needs to play on as the game
// stood. encounter.js restores it (MaggotKingEncounter.restore) and hands this module its numbers (`rules`), so
// that this one imports nothing of it.
//
// Every tick here is the run's: the tick the run begins at is its tick 0, so a tick t of the recording is t - at.
// Tiles are the map square's (toLocal).
//
// What the recording shows and is read back (OBS, the lines of an Outside recording):
//   his turns       his spits (sequences 13933 and 13934, and the splat 2 ticks later, graphic 3999 on its three
//                   tiles), his head slams (13925; the game does not send the sequence again for a slam that
//                   follows one, so also the impact 2 ticks later, graphic 2953, or the debris on its twelve tiles
//                   as it begins, graphic 3998), his screeches (13922) and his death (13936)
//   his hitpoints   the hitsplats on him, damage less heals (the larvae's), checked against his health bar
//   the rotation    the turns since his last screech: near or far, the style of the far ones, how many so far
//   the floor       the bile and carrion as the game's objects (33423, 33424, 33425), as they lie at the tick
//   the larvae      each one alive: its tile, its hitpoints, its side, when it lands and the row it is going to
//                   (once it has turned along one; else drawn from the rows it can still reach)
//
// The game's dice are not in a recording, and a hit or a screech in flight cannot be carried as the server had
// it, so a run that takes over while he attacks begins on the tick before that turn, which he takes again: his
// spit or slam until it has landed (2 ticks), his screech until its carrion lies (9 ticks). How many turns his
// rotation has left is drawn again (as he draws it: 4 to 8 in all), knowing how many he has taken. The bile of a
// spit that has landed and not yet fallen falls on its recorded tiles.
//
// Not carried: the burn of fire spells on him, a drain on his stats, the punish of a slam landing at the tick.
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";

const key = ([x, y]) => x + "," + y;
const isKing = (who, rules) => who?.k === "npc" && who.id === rules.ids.king;
const isLarva = (who, rules) => who?.k === "npc" && who.id === rules.ids.larva;

/** The kind a recording is a fight of: the Maggot King's when it was recorded in his lair, or he is in it. */
export function maggotKingKindOf(observation, asked, rules) {
  const named = [observation.header?.area, observation.header?.label].some((name) => /maggot king/i.test(String(name ?? "")));
  const seen = Object.values(observation.npcHistory).some((history) => history.id === rules.ids.king);
  return named || seen ? rules.kind : null;
}

// What the recording says of the fight up to `tick`, in one pass over its lines. A King of another NPC index is
// another fight (OBS: a player who left and came back found him whole again, a new NPC): what came before it is
// dropped, and the fight starts as he is first seen. (tools/check-recording-takeover.mjs reads the game's turns
// with it too.)
export function readMaggotKingFight(recording, tick, rules, toLocal) {
  let turns, splats, impacts, debris, kingHits, floorLines, larvae, meAttacks;
  const ticks = new Map(); // tick -> { me: tile, meTarget, king: tile, kingBar, larvae: Map(index -> tile) }
  let kingIndex = null;
  let fightStart = recording.firstTick;
  let lastTick = null;
  const reset = () => {
    turns = new Map(); // tick -> "range" | "magic" | "slam" | "screech" | "death"
    splats = new Map(); // tick -> [tile]: a spit landing
    impacts = new Map(); // tick -> [tile]: a slam landing
    debris = new Map(); // tick -> number of tiles
    kingHits = []; // [tick, amount, type]
    floorLines = []; // [tick, tile, kind | null, the kind of the object]
    larvae = new Map(); // index -> { spawnTick, spawnTile, deathTick, goneTick, hits }
    meAttacks = []; // the ticks the player began an animation (a swing, a cast, a shot)
  };
  const begin = (index, t) => {
    if (kingIndex === index) return;
    if (kingIndex !== null) {
      fightStart = t;
      reset();
    }
    kingIndex = index;
  };
  reset();
  const kinds = new Map([[rules.locs.poison, "poison"], [rules.locs.sticky, "sticky"], [rules.locs.carrion, "carrion"]]);
  const tileOf = (line) => toLocal({ x: line.x, y: line.y });
  for (const line of recording.lines) {
    if (line.t > tick) break;
    const king = isKing(line.who, rules) ? line.who : isKing(line.from, rules) ? line.from : null;
    if (king) begin(king.i, line.t);
    switch (line.e) {
      case "npc_spawn":
        if (isLarva(line.who, rules)) larvae.set(line.who.i, { spawnTick: line.t, spawnTile: toLocal(line.tile), deathTick: null, goneTick: null, hits: 0 });
        break;
      case "npc_gone":
        if (larvae.has(line.who?.i)) larvae.get(line.who.i).goneTick = line.t;
        break;
      case "death":
        if (larvae.has(line.who?.i)) larvae.get(line.who.i).deathTick ??= line.t;
        else if (isKing(line.who, rules)) turns.set(line.t, "death");
        break;
      case "anim":
        if (isKing(line.who, rules)) {
          const turn = rules.turnOfSeq[line.a];
          if (turn) turns.set(line.t, turn);
        } else if (line.who?.k === "me" && line.a !== -1) meAttacks.push(line.t);
        break;
      case "proj":
        // His spit flies from him: its projectile says the style, should the sequence's line be missing.
        // (A slam's biles fly from him too, at tiles: only a projectile at the player is a spit.)
        if (isKing(line.from, rules) && line.to?.k === "me" && rules.styleOfProjectile[line.id] && !turns.has(line.t)) turns.set(line.t, rules.styleOfProjectile[line.id]);
        break;
      case "gfx": {
        const at = line.id === rules.spots.splat ? splats : line.id === rules.spots.slamImpact ? impacts : null;
        if (at) (at.get(line.t) ?? at.set(line.t, []).get(line.t)).push(tileOf(line));
        if (line.id === rules.spots.debris) debris.set(line.t, (debris.get(line.t) ?? 0) + 1);
        break;
      }
      case "hit":
        if (isKing(line.who, rules)) kingHits.push([line.t, line.amount, line.type]);
        else if (larvae.has(line.who?.i) && line.type !== healHitsplatType) larvae.get(line.who.i).hits += line.amount;
        break;
      case "obj":
      case "obj_gone":
        if (kinds.has(line.id)) floorLines.push([line.t, tileOf(line), line.e === "obj" ? kinds.get(line.id) : null, kinds.get(line.id)]);
        break;
      case "tick": {
        const state = { me: line.me?.tile ? toLocal(line.me.tile) : null, meTarget: line.me?.int ?? null, king: null, kingBar: null, larvae: new Map() };
        for (const npc of line.npcs ?? []) {
          if (isKing(npc.who, rules)) {
            begin(npc.who.i, line.t);
            state.king = toLocal(npc.tile);
            state.kingBar = npc.hp ?? null;
          } else if (isLarva(npc.who, rules)) state.larvae.set(npc.who.i, toLocal(npc.tile));
        }
        ticks.set(line.t, state);
        lastTick = line.t;
        break;
      }
    }
  }
  // A spit whose sequence's line is missing: its splat, 2 ticks on. A slam: its impact 2 ticks on, or the debris on
  // its twelve tiles as it begins (a screech's fragments throw debris too, 7 ticks into it: not a slam).
  for (const t of splats.keys()) if (!turns.has(t - rules.spitTicks)) turns.set(t - rules.spitTicks, "spit");
  for (const t of impacts.keys()) if (!turns.has(t - rules.slamTicks)) turns.set(t - rules.slamTicks, "slam");
  const screeches = [...turns].filter(([, turn]) => turn === "screech").map(([t]) => t);
  for (const [t, count] of debris) {
    if (count >= rules.slamTiles && !turns.has(t) && !screeches.some((s) => t >= s && t <= s + rules.screechTicks)) turns.set(t, "slam");
  }
  // A spit read from its splat alone takes the style of the spits around it in its rotation.
  const ordered = [...turns].sort((a, b) => a[0] - b[0]).map(([t, turn]) => ({ t, turn }));
  for (let i = 0; i < ordered.length; i++) {
    if (ordered[i].turn !== "spit") continue;
    const near = [...ordered.slice(0, i).reverse(), ...ordered.slice(i + 1)].find(({ turn }) => turn === "range" || turn === "magic" || turn === "screech");
    ordered[i].turn = near && near.turn !== "screech" ? near.turn : "range";
  }
  return { turns: ordered, splats, impacts, kingHits, floorLines, larvae, ticks, meAttacks, kingIndex, fightStart, lastTick };
}

/** The encounter's options.takeover for the run that takes over at the observed tick, and the tick it begins at; see the header. */
export function readMaggotKingTakeover(observation, { toLocal, recording }, rules) {
  const T = observation.tick;
  const fight = readMaggotKingFight(recording, T, rules, toLocal);
  const notes = [];
  const lostBy = (t) => fight.kingHits.reduce((sum, [tick, amount, type]) => (tick <= t ? sum + (type === healHitsplatType ? -amount : amount) : sum), 0);
  const hpAt = (t) => rules.maxHp - lostBy(t);
  if (fight.turns.some(({ turn }) => turn === "death") || hpAt(T) <= 0) throw new RecordingError("boss-dead", { tick: T });
  if (fight.kingIndex === null || !fight.ticks.get(T)?.king) throw new RecordingError("boss-not-seen", { tick: T });

  // The tick the run begins at: before a turn still under way.
  const last = fight.turns.at(-1) ?? null;
  let at = T;
  let restarted = null; // the turn he takes again: the screech, or an attack
  if (last && last.turn === "screech" && T < last.t + rules.screechTicks) {
    at = last.t - 1;
    restarted = "screech";
    notes.push("screech-restarted");
  } else if (last && last.turn !== "screech" && T < last.t + (last.turn === "slam" ? rules.slamTicks : rules.spitTicks)) {
    at = last.t - 1;
    restarted = "attack";
    notes.push("attack-restarted");
  }
  while (at > fight.fightStart && !fight.ticks.get(at)?.king) at--;
  if (!fight.ticks.get(at)?.king) throw new RecordingError("boss-not-seen", { tick: at });
  const rel = (t) => (t === null || t === undefined ? null : t - at);
  const state = fight.ticks.get(at);
  const turns = fight.turns.filter(({ t }) => t <= at);
  const hp = hpAt(at);
  const bar = state.kingBar;
  if (bar && Math.abs(Math.ceil((hp / rules.maxHp) * bar[1]) - bar[0]) > 1) notes.push("boss-hitpoints-differ-from-bar");

  // The screeches so far, each as he took it: near for good below a fifth, the fill once below its line.
  let final = false;
  let filled = false;
  let phase = "distant";
  let lastFar = null; // the style of the last far rotation
  let rotation = []; // the turns since the last screech
  let lastScreech = null;
  for (const { t, turn } of turns) {
    if (turn === "screech") {
      const hpThen = hpAt(t);
      const wasMelee = phase === "melee";
      if (final || hpThen <= rules.finalHp) final = true;
      if (!filled && hpThen <= rules.fillHp) filled = true;
      phase = final || (hpThen <= rules.meleeHp && !wasMelee) ? "melee" : "distant";
      lastScreech = t;
      rotation = [];
      continue;
    }
    rotation.push({ t, turn });
    // What he did says which it is, should a screech have gone otherwise than the rule.
    phase = turn === "slam" ? "melee" : "distant";
    if (turn !== "slam") lastFar = turn;
  }
  // Between a screech and his next turn (its carrion has landed): where he has gone says which comes, near or far
  // (OBS: he goes down to the bones or back up 3 ticks into it, a tile a tick).
  if (!rotation.length && lastScreech !== null) phase = state.king[1] < rules.farY ? "melee" : "distant";
  // The far rotations take turns, ranged first: the next far one takes the other style (encounter.js).
  let style = lastFar ?? "range";
  if (phase === "distant" && !rotation.length && lastScreech !== null && lastFar) style = lastFar === "range" ? "magic" : "range";
  const speed = phase === "melee" ? rules.slamSpeed : lastScreech === null ? rules.firstSpeed : rules.distantSpeed;
  // The turns his rotation has left, as few and as many as can be (he draws 4 to 8 in all as it begins): none when
  // the screech is what he takes again, at least the attack he takes again.
  const done = rotation.length;
  const [fewest, most] = rules.rotation;
  const rotationLeft = restarted === "screech" ? [0, 0] : restarted === "attack" ? [Math.max(1, fewest - done), Math.max(1, most - done)] : [Math.max(0, fewest - done), Math.max(0, most - done)];
  const lastTurn = rotation.at(-1) ?? null;
  let nextAt;
  if (lastTurn) nextAt = lastTurn.t + speed;
  else if (lastScreech !== null) nextAt = lastScreech + (hpAt(lastScreech) >= rules.slowScreechHp ? rules.afterScreech.high : rules.afterScreech.low);
  else nextAt = fight.fightStart + rules.firstAttackTick;
  if (nextAt <= at) {
    notes.push("turn-late");
    nextAt = at + 1;
  }

  // Where he goes: near, over the player's column, or holding still after a slam; far, or back up to it.
  const kingTile = state.king;
  const lastSlam = phase === "melee" ? [...rotation].reverse().find(({ turn }) => turn === "slam") ?? null : null;
  let movement;
  let slam = null;
  if (phase === "melee") {
    movement = "near";
    if (lastSlam) {
      const tiles = fight.impacts.get(lastSlam.t + rules.slamTicks) ?? rules.slamTilesOf(fight.ticks.get(lastSlam.t)?.king ?? kingTile);
      slam = { tiles, landsAt: rel(lastSlam.t + rules.slamTicks) };
      const then = fight.ticks.get(lastSlam.t)?.king;
      if (then && key(then) === key(kingTile)) movement = "hold";
    }
  } else movement = kingTile[1] >= rules.farY ? "far" : "ascend";
  const meAttack = [...fight.meAttacks].reverse().find((t) => t <= at && fight.ticks.get(t)?.meTarget?.i === fight.kingIndex);

  // The floor as it lies at the tick, and the bile of a spit that has landed and not yet fallen.
  const floorMap = new Map();
  for (const [t, tile, kind, was] of fight.floorLines) {
    if (t > at || !rules.onFloor(tile)) continue;
    if (kind) floorMap.set(key(tile), { tile, kind });
    else if (floorMap.get(key(tile))?.kind === was) floorMap.delete(key(tile));
  }
  const biles = [];
  for (const { t, turn } of turns) {
    if (turn !== "range" && turn !== "magic") continue;
    const landed = t + rules.spitTicks;
    const falls = landed + rules.bileTicks;
    if (landed > at || falls <= at) continue;
    const tiles = (fight.splats.get(landed) ?? []).filter(rules.onFloor);
    if (tiles.length) biles.push({ tiles, kind: turn === "range" ? "poison" : "sticky", landsAt: rel(falls) });
  }

  // The larvae alive at the tick.
  const larvae = [];
  const before = fight.ticks.get(at - 1);
  for (const [index, larva] of fight.larvae) {
    if (larva.spawnTick > at || (larva.deathTick !== null && larva.deathTick <= at) || (larva.goneTick !== null && larva.goneTick <= at)) continue;
    const position = state.larvae.get(index);
    if (!position) continue;
    const larvaHp = rules.larvaHp - larva.hits;
    if (larvaHp <= 0) continue;
    const previous = before?.larvae.get(index) ?? null;
    const descending = previous !== null && position[1] < previous[1];
    const onFloorRow = position[1] <= rules.floor.maxY;
    const row = !descending && onFloorRow && larva.spawnTick < at ? position[1] : null;
    const direction = !descending && previous && position[1] === previous[1] ? Math.sign(position[0] - previous[0]) : 0;
    const landsAt = larva.spawnTick + rules.larvaFlightTicks;
    // Under the player once it has landed: the leech grows each tick he stays (larvae.js).
    let tally = 0;
    for (let t = at; t >= landsAt; t--) {
      const there = fight.ticks.get(t);
      const tile = there?.larvae.get(index);
      if (!there?.me || !tile || key(there.me) !== key(tile)) break;
      tally++;
    }
    larvae.push({
      position, hp: larvaHp, side: larva.spawnTile[0] <= rules.westOf ? "west" : "east", landsAt: rel(landsAt),
      row, rowMax: Math.min(position[1], rules.floor.maxY), direction, tally, spawnTick: rel(larva.spawnTick),
    });
  }
  // The side of the next larva of a screech: west and east in turn, the first west, each larva of a fill taking its
  // turn too (OBS, 52 fights: west after an even number of larvae, east after an odd, 264 of 264; a fill of three
  // turns it, 2 of 2).
  const launched = [...fight.larvae.values()].filter((larva) => larva.spawnTick <= at).length;
  const nextSide = launched % 2 === 0 ? "west" : "east";

  return {
    at,
    notes,
    takeover: {
      boss: { position: kingTile, hp },
      begun: turns.length > 0,
      phase, style, speed, final, filled, movement,
      rotationLeft, turnsTaken: done,
      nextAt: rel(nextAt),
      screechAt: rel(lastScreech),
      slam,
      lastHitAt: meAttack === undefined ? null : rel(meAttack),
      floor: [...floorMap.values()],
      biles,
      larvae,
      nextSide,
    },
  };
}
