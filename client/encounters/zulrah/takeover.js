// Zulrah's fight read back from a game recording (engine/gameRecording.js) at one of its ticks, for a run that takes
// it over there (engine/recordingTakeover.js): what the encounter needs to play on as the game stood. encounter.js
// restores it (ZulrahEncounter.restore) and hands this module its numbers (`rules`), so that this one imports nothing
// of it.
//
// Every tick here is the run's: the recording's tick T is the run's tick 0, so a tick t of the recording is t - T.
// Tiles are the map square's (toLocal).
//
// What the recording shows and is read back (OBS, the lines of an Outside recording of Zulrah's shrine):
//   its phases      its rise (5071) and each surfacing (5073), its form then (2042, 2043, 2044) and where it came up
//                   (where it is drawn: the middle of its 5 tiles), each dive (5072)
//   its actions     each shot a projectile at the player (ranged 1044, magic 1046), each spit of venom its two clouds
//                   on their way (1045), each egg (1047), each slam its sequence (5806, 5807) and where the player
//                   stood the tick before (the encounter's turn sees the player before he steps)
//   the clouds      each cloud (the game's object 11700) as it lands and goes
//   the snakelings  each one (2045, 2046) as it hatches, where it stands, its attacks (1741) and its death
//   its hitpoints   the hitsplats on it, and its health bar
//
// Which rotation it is: the phases since its rise (form and place) that each of the simulator's rotations has in
// that order; before they tell them apart, the run draws one of those that fit, as a fight from its start draws its
// rotation. Where the recording began with it up, every place in a rotation the phases seen could have begun at.
//
// Nothing under way is lost: a shot in the air lands on its tick (its hit rolled by the run as the shot is carried,
// the prayer against it the player's then), clouds and eggs in the air land where and when they were going to, and a
// slam winding up comes down on the tile it was aimed at, its next action after it on the game's tick (below). The
// rest is carried as it is: the phase, the actions of it done (the simulator's list of the phase plays on without
// them, in its own order), its next action, its hitpoints, the clouds on the ground and the snakelings out.
//
// The game's timing where the simulator's differs (OBS 13 kills in 10 public recordings, outside.wiki, 12/05/2026),
// for what the recording has under way; from its next phase on the run is the simulator's:
//   - the first spit of venom 11 ticks after it rises (8 of 8), whether the player attacks it or not (the simulator:
//     9, or at once when attacked);
//   - its first action 3 ticks after it surfaces (46 of 49; the simulator: 4);
//   - after a spit (venom or an egg), its next 4 ticks later where that is not another spit (a shot, a slam or its
//     dive: 35 of 35; 3 before another spit, as the simulator has it every time);
//   - after a slam, 7 ticks to its next (5807) or 8 (5806), a tick more where it dives or spits next (17 of 17; the
//     simulator: 8 to another slam, 7 to its dive).
//
// Not carried: a stun from a slam (none hit these players), a snakeling's attack in the air, what it regains between
// hitsplats beyond what its bar shows (OBS: about a hitpoint every 6 ticks once hurt; the simulator's does not).
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";

const isOf = (who, ids) => who?.k === "npc" && ids.includes(who.id);
const sameTile = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
const isSpit = (kind) => kind === "venom" || kind === "snakeling";

/** The kind a recording is a fight of: Zulrah's when the player is in its shrine, or it has been in sight. */
export function zulrahKindOf(observation, asked, rules) {
  const tile = observation.me?.tile;
  const inShrine = Boolean(tile) && rules.squares.some(({ x, y }) => Math.floor(tile.x / 64) === x && Math.floor(tile.y / 64) === y);
  const seen = Object.values(observation.npcHistory ?? {}).some((history) => rules.ids.forms.includes(history.id));
  return inShrine || seen ? rules.kind : null;
}

// What the recording says of the fight up to `tick`, in one pass over its lines. Zulrah of another NPC index is a
// fight of its own (OBS: a recording of several kills), as is a new instance after its death: what came before it is
// dropped. (tools/check-recording-takeover.mjs reads the game's actions with it too.)
export function readZulrahFight(recording, tick, rules, toLocal) {
  const { ids, seqs, spots } = rules;
  let fight;
  const reset = (t, index) => {
    fight = {
      index,
      start: t,
      rise: null, // the tick it rose; null where the recording began with it up
      form: null,
      phases: [], // { t, form, spot, clip: "initialRise" | "emerge" | null (up before the recording), dive, acts }
      hits: [], // [tick, amount, type]
      bars: [], // [tick, [shown, width]], each change
      dead: null,
      shots: [], // { t (null: sent before the recording began), magic, lands }
      cloudsFlying: [], // { t, tile, lands }: the tile is the cloud's (the middle of its 3 by 3)
      eggs: [], // { t, tile, lands }
      clouds: [], // { tile, born (null: there as the recording began), gone }
      snakelings: new Map(), // NPC index -> { id, born, gone, died, tile, attacks: [ticks], hits: [[tick, amount]] }
    };
  };
  reset(recording.firstTick, null);
  const me = new Map(); // tick -> the player's tile, over the whole recording
  const local = (point) => toLocal({ x: point.x, y: point.y });
  // Where it came up, by the place nearest where it is drawn.
  const spotOf = (line) => {
    const [x, y] = local(line);
    let best = null;
    for (const [name, [cx, cy]] of Object.entries(rules.drawnSpots)) {
      const distance = Math.max(Math.abs(x - cx), Math.abs(y - cy));
      if (!best || distance < best.distance) best = { name, distance };
    }
    return best.name;
  };
  const phase = () => fight.phases.at(-1);
  const act = (t, kind, extra = {}) => {
    const current = phase();
    if (current && !current.acts.some((each) => each.t === t && each.kind === kind)) current.acts.push({ t, kind, ...extra });
  };
  let initShot = null; // the tick of a recording's first line, where it was shooting as the recording began
  const landsOf = (line) => line.t + Math.round((line.endCycle - line.c) / 30);
  for (const line of recording.lines) {
    if (line.t > tick) break;
    const t = line.t;
    const who = line.who;
    const boss = isOf(who, ids.forms);
    switch (line.e) {
      case "scene":
        // A new instance after its death: the next kill.
        if (fight.dead !== null) reset(t, null);
        break;
      case "npc_spawn":
        if (boss) {
          // OBS: a scene's reload sends every NPC in sight again: the same index is the same fight.
          if (who.i === fight.index) break;
          reset(t, who.i);
          fight.form = who.id;
          const rose = line.a === seqs.rise;
          if (rose) fight.rise = t;
          fight.phases.push({ t, form: who.id, spot: spotOf(line), clip: rose ? "initialRise" : line.a === seqs.emerge ? "emerge" : null, dive: line.a === seqs.dive ? t : null, acts: [] });
          if (line.init && line.a === seqs.shoot) initShot = t;
          else if (line.init && seqs.slams.includes(line.a)) act(t - 1, "melee", { seq: line.a, target: me.get(t) ?? null });
        } else if (isOf(who, ids.snakelings)) {
          const known = fight.snakelings.get(who.i);
          if (!known || known.gone !== null) {
            fight.snakelings.set(who.i, { id: who.id, born: line.init ? null : t, gone: null, died: null, tile: local(line), attacks: [], hits: [] });
          }
        }
        break;
      case "npc_changed":
        if (boss && who.i === fight.index) fight.form = who.id;
        break;
      case "anim":
        if (boss && who.i === fight.index) {
          if (line.a === seqs.emerge) fight.phases.push({ t, form: fight.form, spot: spotOf(line), clip: "emerge", dive: null, acts: [] });
          else if (line.a === seqs.dive) {
            if (phase()) phase().dive ??= t;
          } else if (seqs.slams.includes(line.a)) act(t, "melee", { seq: line.a, target: me.get(t - 1) ?? null });
        } else if (isOf(who, ids.snakelings) && line.a === seqs.snakelingAttack) fight.snakelings.get(who.i)?.attacks.push(t);
        break;
      case "proj": {
        const from = line.init ? null : t;
        // A shot of the recording's first tick, in the air from before it: the action it was.
        const kindAt = (kind) => (from !== null ? act(t, kind) : initShot === t ? act(t - 1, kind) : null);
        if (line.id === spots.ranged || line.id === spots.magic) {
          fight.shots.push({ t: from, magic: line.id === spots.magic, lands: landsOf(line) });
          kindAt("attack");
        } else if (line.id === spots.cloud) {
          const [x, y] = local(line.target);
          fight.cloudsFlying.push({ t: from, tile: [x + 1, y + 1], lands: landsOf(line) });
          kindAt("venom");
        } else if (line.id === spots.egg) {
          fight.eggs.push({ t: from, tile: local(line.target), lands: landsOf(line) });
          kindAt("snakeling");
        }
        break;
      }
      case "obj":
        if (line.id === rules.cloudLoc) {
          const tile = local(line);
          if (!fight.clouds.some((cloud) => sameTile(cloud.tile, tile) && cloud.gone === null)) fight.clouds.push({ tile, born: line.init ? null : t, gone: null });
        }
        break;
      case "obj_gone":
        if (line.id === rules.cloudLoc) {
          const cloud = fight.clouds.find((each) => sameTile(each.tile, local(line)) && each.gone === null);
          if (cloud) cloud.gone = t;
        }
        break;
      case "npc_gone":
        if (isOf(who, ids.snakelings)) {
          const snakeling = fight.snakelings.get(who.i);
          if (snakeling) snakeling.gone ??= t;
        }
        break;
      case "death":
        if (boss && who.i === fight.index) fight.dead ??= t;
        else if (isOf(who, ids.snakelings)) {
          const snakeling = fight.snakelings.get(who.i);
          if (snakeling) snakeling.died ??= t;
        }
        break;
      case "hit":
        if (boss && who.i === fight.index) fight.hits.push([t, line.amount, line.type]);
        else if (isOf(who, ids.snakelings)) fight.snakelings.get(who.i)?.hits.push([t, line.type === healHitsplatType ? -line.amount : line.amount]);
        break;
      case "tick":
        if (line.me?.tile) me.set(t, toLocal(line.me.tile));
        for (const npc of line.npcs ?? []) {
          if (isOf(npc.who, ids.forms) && npc.who.i === fight.index && npc.hp) {
            const last = fight.bars.at(-1)?.[1];
            if (!last || last[0] !== npc.hp[0] || last[1] !== npc.hp[1]) fight.bars.push([t, npc.hp]);
          } else if (isOf(npc.who, ids.snakelings)) {
            const snakeling = fight.snakelings.get(npc.who.i);
            if (snakeling && Number.isFinite(npc.x)) snakeling.tile = local(npc);
          }
        }
        break;
    }
  }
  fight.me = me;
  return fight;
}

// The hitpoints a health bar of `width` shows `shown` of: [lowest, highest] (bar = 1 + floor((width - 1) * hp / max)).
function barRange([shown, width], max) {
  if (shown <= 0) return [0, 0];
  if (shown >= width) return [max, max];
  return [Math.ceil(((shown - 1) * max) / (width - 1)), Math.ceil((shown * max) / (width - 1)) - 1];
}

// The rotations and places in them (the phase's index) that the phases seen fit, in order: each one's form and place.
function rotationsFitting(fight, rules) {
  const fits = [];
  for (const [key, phases] of Object.entries(rules.rotations)) {
    const rotation = Number(key);
    const next = (index) => (index + 1 >= phases.length ? 1 : index + 1); // the simulator's loop (encounter.js)
    const starts = fight.rise !== null ? [0] : phases.map((_, index) => index);
    for (const start of starts) {
      let index = start;
      const fit = fight.phases.every((seen, k) => {
        if (k > 0) index = next(index);
        return rules.formIds[phases[index].form] === seen.form && phases[index].spot === seen.spot;
      });
      if (fit && !fits.some((each) => each.rotation === rotation && each.phaseIndex === index)) fits.push({ rotation, phaseIndex: index });
    }
  }
  return fits;
}

/** The encounter's options.takeover for the run that takes over at the observed tick; see the header. */
export function readZulrahTakeover(observation, { toLocal, recording }, rules) {
  const T = observation.tick;
  const fight = readZulrahFight(recording, T, rules, toLocal);
  const notes = [];
  if (fight.index === null) {
    // In its shrine before it has risen: the run's fight from its start.
    notes.push("fight-not-begun");
    return { at: T, notes, takeover: { begun: false } };
  }
  if (fight.dead !== null) throw new RecordingError("boss-dead", { tick: T });
  const rel = (t) => (t === null || t === undefined ? null : t - T);
  const current = fight.phases.at(-1);
  if (current.clip === null) notes.push("phase-begun-before-recording");

  // Which rotation, and where in it: the candidates whose phase now is the same list of actions as the first's that
  // fits what it has done of it.
  const fits = rotationsFitting(fight, rules);
  if (!fits.length) throw new RecordingError("rotation-not-matched", { phases: fight.phases.map(({ form, spot }) => `${form} ${spot}`) });
  const done = { attack: 0, venom: 0, snakeling: 0, melee: 0 };
  for (const { kind } of current.acts) done[kind]++;
  const actionsOf = ({ rotation, phaseIndex }) => rules.actionsOf(rotation, phaseIndex);
  const holds = (actions) => Object.entries(done).every(([kind, n]) => actions.filter((each) => each === kind).length >= n);
  const first = fits.find((fit) => holds(actionsOf(fit))) ?? fits[0];
  const listOf = (fit) => actionsOf(fit).join(" ");
  const candidates = fits.filter((fit) => listOf(fit) === listOf(first));
  if (candidates.length < fits.length) notes.push("rotation-guessed");
  else if (new Set(candidates.map(({ rotation }) => rotation)).size > 1) notes.push("rotation-drawn");
  const actions = actionsOf(first);
  if (!holds(actions)) notes.push("phase-differs");
  const left = { ...done };
  const remaining = actions.filter((kind) => (left[kind] > 0 ? (left[kind]--, false) : true));
  const nextKind = remaining[0] ?? "dive";

  // Where it is in its phase, and its next action.
  const last = current.acts.at(-1) ?? null;
  let phaseState, stateUntil = null, nextAt = null, slam = null;
  let clip = { id: current.clip ?? "emerge", startedAt: rel(current.t) };
  if (current.dive !== null) {
    const surfacing = current.dive + rules.submergeTicks;
    phaseState = T < surfacing ? "submerging" : "submerged";
    stateUntil = T < surfacing ? surfacing : surfacing + rules.submergedTicks;
    clip = { id: "submerge", startedAt: rel(current.dive) };
  } else if (!last) {
    if (current.clip === "initialRise") nextAt = current.t + rules.firstSpitAfterRiseTicks;
    else if (current.clip === "emerge") nextAt = current.t + rules.firstActionAfterEmergeTicks;
    else notes.push("turn-not-seen");
    phaseState = current.clip && T < current.t + rules.clipTicks[current.clip] ? "emerging" : "recovering";
  } else if (last.kind === "melee" && T < last.t + rules.meleeWindupTicks) {
    phaseState = "attacking";
    // and its next action after it on the game's tick, as a slam already down has it (below)
    const after = last.t + rules.slamTicks[last.seq] + (nextKind === "melee" ? 0 : rules.slamToOtherTicks);
    slam = { target: last.target ?? fight.me.get(T) ?? null, landsAt: rel(last.t + rules.meleeWindupTicks), nextAt: rel(after) };
    nextAt = last.t + rules.meleeWindupTicks;
    clip = { id: rules.slamClips[last.seq], startedAt: rel(last.t) };
  } else {
    phaseState = "recovering";
    if (last.kind === "melee") nextAt = last.t + rules.slamTicks[last.seq] + (nextKind === "melee" ? 0 : rules.slamToOtherTicks);
    else if (last.kind === "attack") nextAt = last.t + rules.attackSpeed;
    else nextAt = last.t + (isSpit(nextKind) ? rules.spitSpeed : rules.spitToOtherTicks);
    clip = last.kind === "melee" ? { id: rules.slamClips[last.seq], startedAt: rel(last.t) } : { id: "shoot", startedAt: rel(last.t) };
  }
  if (phaseState === "recovering" || phaseState === "emerging") {
    if (nextAt === null || nextAt <= T) {
      if (nextAt !== null) notes.push("turn-late");
      nextAt = T + 1;
    }
  }
  if (slam && !slam.target) throw new RecordingError("slam-target-not-seen", { tick: T });
  const slamsDown = current.acts.filter(({ t, kind }) => kind === "melee" && t + rules.meleeWindupTicks <= T).length;

  // Its hitpoints: the hitsplats on it since its rise (or since its first bar, where the recording began with it up),
  // with what it regains, within what its last bar shows.
  const max = rules.hitpoints;
  const bars = fight.bars.filter(([t]) => t <= T);
  const lostIn = (from, to) => fight.hits.reduce((sum, [t, amount, type]) => (t > from && t <= to ? sum + (type === healHitsplatType ? -amount : amount) : sum), 0);
  let base = { t: fight.rise ?? fight.start, hp: max };
  if (fight.rise === null && bars.length) {
    const [low, high] = barRange(bars[0][1], max);
    base = { t: bars[0][0], hp: Math.round((low + high) / 2) };
  }
  const hurt = base.hp < max ? base.t : fight.hits.find(([t, amount, type]) => t > base.t && amount > 0 && type !== healHitsplatType)?.[0];
  const regained = hurt !== undefined && hurt <= T ? Math.floor((T - hurt) / rules.regenTicks) : 0;
  let hp = Math.min(max, base.hp - lostIn(base.t, T) + regained);
  if (bars.length) {
    const [b, bar] = bars.at(-1);
    const [low, high] = barRange(bar, max);
    const since = lostIn(b, T);
    hp = Math.max(low - since, Math.min(high - since + Math.ceil((T - b) / rules.regenTicks), hp));
  }
  hp = Math.max(1, Math.min(max, hp));

  // What is out and what is in the air.
  const out = (born, gone, died = null) => (born === null || born <= T) && (gone === null || gone > T) && (died === null || died > T);
  const clouds = fight.clouds
    .filter(({ born, gone }) => out(born, gone))
    .map(({ tile, born }) => {
      if (born === null && !notes.includes("cloud-age-guessed")) notes.push("cloud-age-guessed");
      return { tile, expiresAt: rel((born ?? recording.firstTick) + rules.cloudTicks) };
    });
  const cloudsFlying = fight.cloudsFlying.filter(({ lands }) => lands > T).map(({ tile, lands }) => ({ tile, landsAt: rel(lands) }));
  const eggsOfPhase = current.acts.filter(({ kind }) => kind === "snakeling").map(({ t }) => t);
  const eggs = fight.eggs
    .filter(({ lands }) => lands > T)
    .map(({ t, tile, lands }) => ({ tile, hatchAt: rel(lands), n: eggsOfPhase.includes(t) ? eggsOfPhase.indexOf(t) : null }));
  const shots = fight.shots.filter(({ lands }) => lands > T).map(({ magic, lands }) => ({ magic, landsAt: rel(lands) }));
  const snakelings = [...fight.snakelings.values()]
    .filter(({ born, gone, died }) => out(born, gone, died))
    .map(({ id, born, tile, attacks, hits }) => {
      const lastAttack = attacks.filter((t) => t <= T).at(-1);
      const next = lastAttack !== undefined ? lastAttack + rules.snakelingAttackSpeed : (born ?? T) + rules.snakelingFirstAttackTicks;
      return {
        type: id === rules.ids.snakelingMagic ? "magic" : "melee",
        tile,
        hp: Math.max(1, rules.snakelingHitpoints - hits.reduce((sum, [t, amount]) => (t <= T ? sum + amount : sum), 0)),
        bornAt: rel(born ?? T),
        nextAttackAt: rel(Math.max(next, T + 1)),
      };
    });

  return {
    at: T,
    notes,
    takeover: {
      begun: true,
      candidates,
      phaseState,
      stateUntil: rel(stateUntil),
      clip,
      done,
      attacksDone: done.attack + slamsDown,
      nextKind,
      nextAt: rel(nextAt),
      slam,
      hp,
      clouds,
      cloudsFlying,
      eggs,
      shots,
      snakelings,
    },
  };
}
