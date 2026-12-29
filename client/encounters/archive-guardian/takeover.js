// The Archive Guardian's fight read back from a game recording (engine/gameRecording.js) at one of its ticks, for a
// run that takes it over there (engine/recordingTakeover.js): what the encounter needs to play on as the game stood.
// encounter.js restores it (ArchiveGuardianEncounter.restore) and hands this module its numbers (`rules`), so that
// this one imports nothing of it.
//
// Every tick here is the run's: the tick the run begins at is its tick 0, so a tick t of the recording is t - at.
// Tiles are the map square's (toLocal).
//
// What the recording shows and is read back (OBS, the lines of an Outside recording of The Fractured Archive):
//   its forms       dormant (16657), flying (16659), grounded (16660), defeated (16658): its waking (14755), its
//                   flight 5 ticks on, each landing and each rise (14748)
//   its turns       its rocks (14751), slams (14752), mushrooms (14753), Hyper Beams (14754) and chases (14750)
//   its bars        its health bar is its shield while it flies (empty from the hit that breaks it, as it falls) and
//                   its hitpoints on the ground
//   the batteries   the four Inert Guardians (16661, then 16662; destroyed 16663), their bars and deaths
//   the vines       each vine (16664) as it grows and goes
//   the mushrooms   the map objects of each (62578 growing, 62579 ripe, 62580 bursting) on its tile
//   the player      where he stood each tick, and the other players in the chamber
//
// The game's dice are not in a recording, and a hit in flight cannot be carried as the server had it, so a run that
// takes over while its rocks or its slam are on their way begins on the tick before it threw them. The rest is
// carried as it is: its form, its shield and hitpoints, its clock (its next turn, its attacks since its mushrooms,
// a fall under way, its time on the ground, the vines' clock), its enrage and the turn that comes next of it, a
// Hyper Beam on its way, the vines and mushrooms out, the batteries with what is left of them and a destroyed one's
// blast still to come, and its Defence and Magic as each rise left them.
//
// A raid's Guardian has the hitpoints of its team (WIKI): a duo's are the solo figures the simulator has (OBS, its
// header in encounter.js); a bigger team's are scaled to them by its first shield (healthAt, below), and its
// batteries by what their bars show.
//
// Not carried: the player's attacks in flight on it, a burst's poison and the run it took, the other players.
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";

const isOf = (who, forms) => who?.k === "npc" && forms.includes(who.id);
const sameTile = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];

/** The kind a recording is a fight of: the Guardian's when the player is in its chamber, or it is in sight. */
export function archiveGuardianKindOf(observation, asked, rules) {
  const tile = observation.me?.tile;
  const inChamber = Boolean(tile) && Math.floor(tile.x / 64) === rules.mapSquare.x && Math.floor(tile.y / 64) === rules.mapSquare.y;
  const seen = (observation.npcs ?? []).some((npc) => rules.ids.forms.includes(npc.id));
  return inChamber || seen ? rules.kind : null;
}

// What the recording says of the fight up to `tick`, in one pass over its lines. A Guardian of another NPC index is a
// fight of its own (OBS: a recording of several raids): what came before it is dropped.
// (tools/check-recording-takeover.mjs reads the game's turns with it too.)
export function readArchiveGuardianFight(recording, tick, rules, toLocal) {
  const { ids, seqs, mushroomLocs } = rules;
  const turnOfSeq = { [seqs.rocks]: "rocks", [seqs.slam]: "slam", [seqs.mushrooms]: "mushrooms", [seqs.hyperBeam]: "beam", [seqs.chase]: "chase" };
  const batteryForms = [ids.batteryInactive, ids.battery, ids.batteryDestroyed];
  let fight;
  const reset = (t, index) => {
    fight = {
      index,
      fightStart: t,
      wake: null,
      fly: null,
      turns: [], // { t, turn: "rocks" | "slam" | "mushrooms" | "beam" | "chase" }
      lands: [], // its form grounded from flying (a fall's end, or a shield broken while enraged)
      rises: [], // its form flying again from grounded
      dead: null,
      hits: [], // [tick, amount, type]
      ticks: new Map(), // tick -> { me, boss, bossId, bar }
      batteries: new Map(), // NPC index -> { tile, bars: [[tick, bar]], died, wrecked }
      vines: new Map(), // NPC index -> { tile, born, gone }
      mushrooms: [], // { tile, born, ripe, burst, gone }
      team: new Set(), // the other players' indices, seen with it
    };
  };
  reset(recording.firstTick, null);
  const tileOf = (line) => toLocal({ x: line.x, y: line.y });
  const battery = (who, line) => {
    if (!fight.batteries.has(who.i)) fight.batteries.set(who.i, { tile: line?.x !== undefined ? tileOf(line) : null, bars: [], died: null, wrecked: null });
    return fight.batteries.get(who.i);
  };
  const mushroomOn = (tile) => fight.mushrooms.findLast((each) => sameTile(each.tile, tile));
  for (const line of recording.lines) {
    if (line.t > tick) break;
    const boss = isOf(line.who, ids.forms) ? line.who : null;
    if (boss && fight.index !== null && boss.i !== fight.index) reset(line.t, boss.i);
    if (boss) fight.index = boss.i;
    switch (line.e) {
      case "anim":
        if (!boss) break;
        if (line.a === seqs.wake) fight.wake ??= line.t;
        else if (turnOfSeq[line.a]) fight.turns.push({ t: line.t, turn: turnOfSeq[line.a] });
        break;
      case "npc_changed":
        if (boss) {
          if (line.who.id === ids.flying && line.from === ids.dormant) fight.fly ??= line.t;
          else if (line.who.id === ids.grounded && line.from === ids.flying) fight.lands.push(line.t);
          else if (line.who.id === ids.flying && line.from === ids.grounded) fight.rises.push(line.t);
        } else if (isOf(line.who, batteryForms) && line.who.id === ids.batteryDestroyed) battery(line.who).wrecked ??= line.t;
        break;
      case "npc_spawn":
        // OBS: a scene's reload sends every NPC in sight again: a vine is born once.
        if (isOf(line.who, [ids.vine])) {
          if (!fight.vines.has(line.who.i)) fight.vines.set(line.who.i, { tile: tileOf(line.tile ?? line), born: line.t, gone: null });
        } else if (isOf(line.who, batteryForms)) battery(line.who, line.tile ?? line);
        break;
      case "npc_gone":
        if (isOf(line.who, [ids.vine]) && fight.vines.has(line.who.i)) fight.vines.get(line.who.i).gone ??= line.t;
        break;
      case "death":
        if (boss) fight.dead ??= line.t;
        else if (isOf(line.who, batteryForms)) battery(line.who).died ??= line.t;
        break;
      case "hit":
        if (boss) fight.hits.push([line.t, line.amount, line.type]);
        break;
      case "obj": {
        if (![mushroomLocs.growing, mushroomLocs.ripe, mushroomLocs.bursting].includes(line.id)) break;
        const tile = tileOf(line);
        const mushroom = mushroomOn(tile);
        // OBS: each change of a mushroom is its object gone and the next one there, on the same tick; a scene's reload
        // sends every object again.
        if (line.id === mushroomLocs.growing) {
          if (!mushroom || (mushroom.gone !== null && mushroom.gone !== line.t)) fight.mushrooms.push({ tile, born: line.t, ripe: null, burst: null, gone: null });
        }
        else if (mushroom && (mushroom.gone === null || mushroom.gone === line.t)) {
          mushroom.gone = null;
          if (line.id === mushroomLocs.ripe) mushroom.ripe ??= line.t;
          else mushroom.burst ??= line.t;
        } else if (!mushroom || mushroom.gone !== null) {
          // One out before the recording began: its stage is what is known of it.
          fight.mushrooms.push({ tile, born: line.t - (line.id === mushroomLocs.ripe ? rules.mushroomRipeTicks : 0), ripe: line.id === mushroomLocs.ripe ? line.t : null, burst: line.id === mushroomLocs.bursting ? line.t : null, gone: null });
        }
        break;
      }
      case "obj_gone":
        if ([mushroomLocs.growing, mushroomLocs.ripe, mushroomLocs.bursting].includes(line.id)) {
          const mushroom = mushroomOn(tileOf(line));
          if (mushroom && mushroom.gone === null) mushroom.gone = line.t;
        }
        break;
      case "tick": {
        const state = { me: line.me?.tile ? toLocal(line.me.tile) : null, boss: null, bossId: null, bar: null };
        for (const npc of line.npcs ?? []) {
          if (isOf(npc.who, ids.forms)) {
            if (fight.index !== null && npc.who.i !== fight.index) reset(line.t, npc.who.i);
            fight.index = npc.who.i;
            state.boss = toLocal(npc.tile);
            state.bossId = npc.who.id;
            state.bar = npc.hp ?? null;
          } else if (isOf(npc.who, batteryForms)) {
            const record = battery(npc.who, npc.tile);
            record.tile ??= toLocal(npc.tile);
            if (npc.hp) record.bars.push([line.t, npc.hp]);
          }
        }
        if (state.boss) for (const player of line.players ?? []) fight.team.add(player.who?.i);
        fight.ticks.set(line.t, state);
        break;
      }
    }
  }
  return fight;
}

/** The encounter's options.takeover for the run that takes over at the observed tick, and the tick it begins at; see the header. */
export function readArchiveGuardianTakeover(observation, { toLocal, recording }, rules) {
  const T = observation.tick;
  const fight = readArchiveGuardianFight(recording, T, rules, toLocal);
  const notes = [];
  if (fight.dead !== null) throw new RecordingError("boss-dead", { tick: T });
  if (fight.index === null || !fight.ticks.get(T)?.boss) throw new RecordingError("boss-not-seen", { tick: T });

  // The tick the run begins at: before its rocks or its slam still on their way. Each may send it back further.
  const under = [];
  for (const { t, turn } of fight.turns) {
    if (turn === "rocks") under.push([t, t + rules.rockImpactTicks]);
    if (turn === "slam") under.push([t, t + rules.slamImpactTicks]);
  }
  let at = T;
  for (let open = under.filter(([from, until]) => at >= from && at < until); open.length; open = under.filter(([from, until]) => at >= from && at < until)) {
    if (!notes.includes("attack-restarted")) notes.push("attack-restarted");
    at = Math.min(...open.map(([from]) => from)) - 1;
  }
  const state = fight.ticks.get(at);
  if (at < fight.fightStart || !state?.boss) throw new RecordingError("boss-not-seen", { tick: at });
  const rel = (t) => (t === null || t === undefined ? null : t - at);
  const upTo = (t) => t !== null && t !== undefined && t <= at;

  const boss = { position: state.boss, hp: null };
  const begun = upTo(fight.wake) || upTo(fight.fly) || state.bossId !== rules.ids.dormant;
  if (!begun) {
    notes.push("fight-not-begun");
    return { at, notes, takeover: { begun: false, boss } };
  }
  if (fight.wake === null && fight.fly === null) notes.push("fight-begun-before-recording");
  const team = fight.team.size + 1;
  if (team > 2) notes.push("hitpoints-scaled-to-solo");

  const rises = fight.rises.filter(upTo);
  const lands = fight.lands.filter(upTo);
  const lastRise = rises.at(-1) ?? null;
  const lastLand = lands.at(-1) ?? null;
  const upAt = (t) => Math.max(fight.fly ?? -Infinity, fight.rises.filter((rise) => rise <= t).at(-1) ?? -Infinity, fight.fightStart);
  const up = upAt(at);

  // Its shield and hitpoints, in the solo figures. The hitsplats on it while it flies are its shield's, on the ground
  // its hitpoints' (OBS: those as it falls are 0). A team's shield is the hitsplats of its first flight, to the one
  // that broke it (OBS: the breaking hit shows what was left): a duo's is the solo 550, and a bigger team's scales
  // to it. Till then a bigger team's are what the bars show (OBS: a bar of width w shows 1 + (w - 1) x its share,
  // rounded down), the bar on the ground taken only once it shows its hitpoints (OBS: empty, from the shield, for
  // the first few ticks after it lands).
  // Enraged, the hit that breaks its shield may come on the tick it changes form (OBS: on the hit's tick or the next,
  // with no fall): that tick's hits are the shield's.
  const formAt = (t) => fight.ticks.get(t)?.bossId;
  const brokenEnraged = new Set(fight.lands.filter((land) => formAt(land - 1) === rules.ids.flying && fight.ticks.get(land - 1)?.bar?.[0] > 0));
  const sideAt = (t) => (formAt(t) === rules.ids.flying || brokenEnraged.has(t) ? rules.ids.flying : formAt(t));
  const lost = (from, to, form) =>
    fight.hits.filter(([t]) => t > from && t <= to && sideAt(t) === form).reduce((sum, [, amount, type]) => sum + (type === healHitsplatType ? -amount : amount), 0);
  const firstLand = fight.lands[0];
  const teamShield = fight.fly !== null && firstLand !== undefined && firstLand <= at ? lost(fight.fly - 1, firstLand - 1, rules.ids.flying) : null;
  const scale = teamShield ? rules.shieldHitpoints / teamShield : team <= 2 && fight.fly !== null ? 1 : null;
  const fromBar = (bar, max) => (!bar ? max : bar[0] <= 0 ? 0 : bar[0] >= bar[1] ? max : Math.round((max * (bar[0] - 0.5)) / (bar[1] - 1)));
  const healthAt = (t) => {
    if (scale !== null) return Math.max(1, rules.groundedHitpoints - Math.round(scale * lost(fight.fightStart - 1, t, rules.ids.grounded)));
    const last = [...fight.ticks].filter(([tick, each]) => tick <= t && each.bossId === rules.ids.grounded && each.bar?.[0] > 0).at(-1);
    return last ? fromBar(last[1].bar, rules.groundedHitpoints) : rules.groundedHitpoints;
  };
  const shieldAt = (t) => {
    if (scale !== null) return Math.max(0, rules.shieldHitpoints - Math.round(scale * lost(upAt(t) - 1, t, rules.ids.flying)));
    return fromBar(fight.ticks.get(t)?.bar, rules.shieldHitpoints);
  };
  // Enraged: it rose before its time on the ground was out or under a third of its hitpoints, or a Hyper Beam has
  // been seen.
  const enragedRise = rises.find((rise) => {
    const land = lands.filter((each) => each < rise).at(-1);
    return land !== undefined && (rise < land + rules.groundedTicks || healthAt(rise - 1) < rules.groundedHitpoints * rules.enrageBelow);
  }) ?? null;
  const beams = fight.turns.filter(({ t, turn }) => upTo(t) && turn === "beam");
  const enraged = enragedRise !== null || beams.length > 0;

  // Its form now: flying with its shield gone is a fall under way (enraged, it is down at once).
  let phase = state.bossId === rules.ids.grounded ? "grounded" : state.bossId === rules.ids.dormant ? "waking" : "flying";
  let fallsAt = null;
  const broken = (t) => formAt(t) === rules.ids.flying && t > up && (scale !== null ? shieldAt(t) === 0 : fight.ticks.get(t)?.bar?.[0] === 0);
  if (phase === "flying" && broken(at)) {
    if (enraged) phase = "grounded";
    else {
      phase = "falling";
      let broke = at;
      while (broken(broke - 1)) broke--;
      fallsAt = broke + rules.fallTicks;
    }
  }
  const health = healthAt(at);
  const shield = phase === "flying" ? shieldAt(at) : phase === "waking" ? rules.shieldHitpoints : 0;
  boss.hp = phase === "flying" || phase === "waking" ? shield : health;

  // Its clock.
  let nextAt = Infinity;
  let enragedNext = "mushrooms";
  const turnsSince = (from) => fight.turns.filter(({ t }) => upTo(t) && t > from);
  const sinceUp = turnsSince(up).filter(({ turn }) => turn !== "chase");
  if (phase === "waking") nextAt = fight.wake + rules.wakeTicks + rules.firstAttackTicks;
  else if (enraged && (phase === "flying" || phase === "grounded")) {
    const from = enragedRise ?? fight.fightStart;
    const last = turnsSince(from).filter(({ turn }) => turn === "mushrooms" || turn === "beam").at(-1);
    if (last?.turn === "mushrooms") [nextAt, enragedNext] = [last.t + rules.enragedMushroomToBeam, "beam"];
    else if (last?.turn === "beam") [nextAt, enragedNext] = [last.t + rules.enragedBeamToMushroom, "mushrooms"];
    else nextAt = from + rules.afterRiseTicks;
  } else if (phase === "flying") {
    const last = sinceUp.at(-1);
    if (last) nextAt = last.t + rules.attackSpeed;
    else if (lastRise !== null && lastRise === up) nextAt = lastRise + rules.afterRiseTicks;
    else if (fight.fly !== null && fight.fly === up) nextAt = fight.fly + rules.firstAttackTicks;
    else {
      nextAt = at + 1;
      notes.push("turn-not-seen");
    }
    const chase = turnsSince(last?.t ?? up).filter(({ turn }) => turn === "chase").at(-1);
    if (chase) nextAt = Math.max(nextAt, chase.t + rules.chaseAttackDelay);
  }
  if (nextAt !== Infinity && nextAt <= at) {
    notes.push("turn-late");
    nextAt = at + 1;
  }
  const lastMushrooms = sinceUp.filter(({ turn }) => turn === "mushrooms").at(-1);
  const attacksSinceMushrooms = sinceUp.filter(({ t, turn }) => (turn === "rocks" || turn === "slam") && t > (lastMushrooms?.t ?? -Infinity)).length;

  // Its time on the ground, and the vines' clock.
  let landedAt = null, riseAt = null, nextVineAt = null;
  if (phase === "grounded" && !enraged && lastLand !== null) {
    landedAt = lastLand;
    riseAt = lastLand + rules.groundedTicks;
    const first = lastLand + rules.vineFirstTicks;
    nextVineAt = first + rules.vineEveryTicks * Math.max(0, Math.ceil((at + 1 - first) / rules.vineEveryTicks));
  }
  const vines = [...fight.vines.values()]
    .filter(({ born, gone }) => born <= at && (gone === null || gone > at))
    .map(({ tile, born }) => ({ tile, bornAt: rel(born) }));
  const mushrooms = fight.mushrooms
    .filter(({ born, gone }) => born <= at && (gone === null || gone > at))
    .map(({ tile, born, burst }) => ({ tile, bornAt: rel(born), burstAt: upTo(burst) ? rel(burst) : null }));
  const beam = beams.at(-1);
  const flying = beam && beam.t + rules.beamImpactTicks > at ? { firedAt: rel(beam.t), landsAt: rel(beam.t + rules.beamImpactTicks) } : null;

  // The batteries, by their corner: what is left of each, or when it was destroyed.
  const batteries = rules.batteries.map(({ id, position }) => {
    const record = [...fight.batteries.values()].find((each) => sameTile(each.tile, position));
    if (record && upTo(record.died)) return { id, destroyedAt: rel(record.died) };
    const bar = record?.bars.filter(([t]) => t <= at).at(-1)?.[1];
    return { id, hp: Math.max(1, fromBar(bar, rules.batteryHitpoints)) };
  });

  // Its Defence and Magic as each rise left them (WIKI, encounter.js rise).
  let defence = rules.baseDefence, magic = rules.baseMagic;
  for (const rise of rises) {
    const taken = rules.groundedHitpoints - healthAt(rise - 1);
    defence = Math.max(rules.defenceFloor, Math.min(defence, Math.floor(rules.baseDefence - (rules.defenceLostPerHit * taken) / rules.groundedHitpoints)));
    magic = Math.floor(rules.baseMagic + (rules.magicGainedPerHit * taken) / rules.groundedHitpoints);
  }

  const me = state.me;
  const underIt = Boolean(me) && me[0] >= boss.position[0] && me[0] < boss.position[0] + rules.bossSize && me[1] >= boss.position[1] && me[1] < boss.position[1] + rules.bossSize;
  return {
    at,
    notes,
    takeover: {
      begun: true,
      boss,
      phase,
      fliesAt: phase === "waking" ? rel(fight.wake + rules.wakeTicks) : null,
      fallsAt: rel(fallsAt),
      enraged,
      enragedNext,
      shield,
      health,
      nextAt: nextAt === Infinity ? null : rel(nextAt),
      attacksSinceMushrooms,
      mushroomsDrawn: phase === "flying" && !enraged && sinceUp.length > 0,
      sownSinceUp: Boolean(lastMushrooms),
      risen: rises.length > 0,
      underLastTick: underIt,
      lastPlayerTile: me,
      landedAt: rel(landedAt),
      riseAt: rel(riseAt),
      nextVineAt: rel(nextVineAt),
      vines,
      mushrooms,
      beam: flying,
      batteries,
      stats: { defence, magic },
    },
  };
}
