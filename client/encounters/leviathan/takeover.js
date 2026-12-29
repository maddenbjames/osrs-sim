// The Leviathan's fight read back from a game recording (engine/gameRecording.js) at one of its ticks, for a run that
// takes it over there (engine/recordingTakeover.js): what the encounter needs to play on as the game stood.
// encounter.js restores it (LeviathanEncounter.restore) and hands this module its numbers (`rules`), so that this one
// imports nothing of it.
//
// Every tick here is the run's: the recording's tick T is the run's tick 0, so a tick t of the recording is t - T.
// Tiles are the map square's (toLocal), an NPC's its south-west one.
//
// What the recording shows and is read back (OBS, the lines of an Outside recording), and what of it is counted as
// the encounter counts it (encounter.js):
//   its turns       each orb a projectile at the player, its style by its id, the tick it lands by its end cycle;
//                   each bite its sequence. The volley they are of, and how many of it so far, are counted from the
//                   fight's start as the encounter counts them (its volleys, the roar after each, the stun and the
//                   special that start it again), and checked against each orb's flight and the ticks between them
//   its roars       the rocks that fall where the player stands (a roar's, the enrage's, an enraged wave's), each one
//                   still falling with its tile and the way it lands; the loose rocks still falling; the rocks that
//                   lie (the game's object 47590, each turned as it lies)
//   the stun        its message, where the player stood, what was dealt since; its end: a hit on its weak spot or a
//                   special's message (broken), or an orb (run out)
//   the specials    their messages, which and when; the lightning's last strike (the tiles it lit) and where the
//                   player stood for the next; the smoke's rocks in the air; the lightning's orbs in the air. The next
//                   one is the other of the last; before any, the one its first roar's two rocks tell
//   the enrage      the tick its hitpoints came to its enrage (awakened, the tick after), checked against its message
//                   3 ticks later; its waves of rocks since; the pathfinder: where it came, where it stands
//   the tornado     where it stands, and the last time it reached the player
//   its hitpoints   the hitsplats on it, checked against its health bar; what it had lost before the recording began,
//                   from its bar
//   which version   the one whose hitpoints its health bar follows; before it is hurt, the one asked for
//
// Nothing under way is lost: what is in the air lands as it would have (an orb's hit rolled as it lands, the server's
// roll being in no recording), and a special goes on from where it is. The run begins on the tick handed over.
// Not carried: the shelter of a smoke already blown (it is only drawn), a rock's push of the player on that very tick.
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";

const key = ([x, y]) => x + "," + y;
const isNpc = (who, id) => who?.k === "npc" && who.id === id;
const otherSpecial = (kind) => (kind === "lightning" ? "smoke" : "lightning");
const inArea = ([x, y], area) => x >= area.minX && x <= area.maxX && y >= area.minY && y <= area.maxY;

function bossHistory(observation, rules) {
  const entries = Object.entries(observation.npcHistory).filter(([, history]) => history.id === rules.ids.boss);
  return entries.length ? { index: Number(entries.at(-1)[0]), history: entries.at(-1)[1] } : null;
}
const lostOf = (hits, t) => hits.reduce((sum, [tick, amount, type]) => (tick <= t ? sum + (type === healHitsplatType ? -amount : amount) : sum), 0);
// The game's health bar: 1 + (width - 1) * hitpoints / most, rounded down (OBS: Araxxor's araxytes, 479 of 479).
const barOf = (hp, maxHp, width) => (hp <= 0 ? 0 : 1 + Math.floor(((width - 1) * hp) / maxHp));

/**
 * The version a recording is a fight of, and what says so: { kind, by: "bar" | "asked" | "default" }; null when the
 * Leviathan is neither in it nor its name. The bar: the version whose hitpoints its health bar follows, over the last
 * ticks observed.
 */
export function leviathanKindFrom(observation, asked, rules) {
  const boss = bossHistory(observation, rules);
  const named = [observation.header?.area, observation.header?.label].some((name) => /leviathan/i.test(String(name ?? "")));
  if (!boss && !named) return null;
  const score = Object.fromEntries(Object.keys(rules.kinds).map((kind) => [kind, 0]));
  for (const { t, npcs } of boss ? observation.trail : []) {
    const bar = npcs.find((npc) => npc.index === boss.index)?.healthBar;
    const lost = lostOf(boss.history.hits, t);
    if (!(bar?.[1] > 1) || lost <= 0) continue;
    for (const [kind, version] of Object.entries(rules.kinds)) if (Math.abs(barOf(version.maxHp - lost, version.maxHp, bar[1]) - bar[0]) <= 1) score[kind]++;
  }
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  if (ranked[0][1] > ranked[1][1]) return { kind: ranked[0][0], by: "bar" };
  if (asked && asked in rules.kinds) return { kind: asked, by: "asked" };
  return { kind: rules.defaultKind, by: "default" };
}
export const leviathanKindOf = (observation, asked, rules) => leviathanKindFrom(observation, asked, rules)?.kind ?? null;

// What the recording says of the fight up to `tick`, in one pass over its lines. The Leviathan of another NPC index
// is another fight (the player left and came back): what came before it is dropped, but for the rocks that lie.
// (tools/check-recording-takeover.mjs reads the game's turns with it too.)
export function readLeviathanFight(recording, tick, rules, toLocal) {
  const orbStyles = new Map(Object.entries(rules.spots.orb).map(([style, id]) => [id, style]));
  const fallingRotation = new Map(rules.spots.falling.map((id, rotation) => [id, rotation]));
  const debrisTicks = new Map(rules.debrisFalls.map(({ ticks, delay }) => [delay, ticks]));
  const ticksTo = (line, cycle) => Math.round((cycle - line.c) / rules.cyclesPerTick);
  const tileOf = (where) => toLocal(where?.tile ?? (where ? { x: where.x, y: where.y } : null));
  const ticks = new Map(); // tick -> { me, meHp, boss: { tile, bar, facing }, pathfinder, tornado }
  const rubble = []; // [tick, tile, rotation, present]
  let fight;
  let bossIndex = null;
  const reset = (t) => {
    fight = {
      start: t, up: false, spawnTick: null, death: null, bossHits: [],
      orbs: [], // { t (null: sent before the recording began), style, lands }
      bites: [], roarSeqs: [], // [tick, seq]
      rocks: [], debris: [], thrown: [], sideOrbs: [], // { t, tile, lands, rotation }
      strikes: new Map(), marks: new Map(), // tick -> [tile]
      stuns: [], weakSpots: [], specials: [], // [tick, kind]
      enrageSaid: null, pathfinderSpawn: undefined, tornadoSpawn: undefined, tornadoHits: [], // a spawn: its tick, null before the recording
    };
  };
  const begin = (index, t) => {
    if (bossIndex === index) return;
    if (bossIndex !== null) reset(t);
    bossIndex = index;
  };
  reset(recording.firstTick);
  for (const line of recording.lines) {
    if (line.t > tick) break;
    const t = line.t;
    const who = line.who;
    if (isNpc(who, rules.ids.boss)) begin(who.i, t);
    switch (line.e) {
      case "npc_spawn":
        if (isNpc(who, rules.ids.boss)) {
          if (line.init) fight.up = true;
          else fight.spawnTick ??= t;
        } else if (isNpc(who, rules.ids.pathfinder)) fight.pathfinderSpawn ??= line.init ? null : t;
        else if (isNpc(who, rules.ids.tornado)) fight.tornadoSpawn ??= line.init ? null : t;
        break;
      case "anim":
        if (!isNpc(who, rules.ids.boss)) break;
        if (line.a === rules.seqs.spawn) fight.spawnTick ??= t;
        else if (line.a === rules.seqs.death) fight.death ??= t;
        else if (line.a === rules.seqs.bite) fight.bites.push(t);
        else if (line.a === rules.seqs.roar || line.a === rules.seqs.orbEnd) fight.roarSeqs.push([t, line.a]);
        break;
      case "death":
        if (isNpc(who, rules.ids.boss)) fight.death ??= t;
        break;
      case "proj": {
        const style = orbStyles.get(line.id);
        const lands = t + ticksTo(line, line.endCycle);
        if (style && line.to?.k === "me") fight.orbs.push({ t: line.init ? null : t, style, lands });
        else if (line.id === rules.spots.boulder) fight.thrown.push({ t, tile: tileOf(line.target), lands });
        else if (line.id === rules.spots.sideOrb) fight.sideOrbs.push({ t, tile: tileOf(line.target), lands });
        break;
      }
      case "gfx": {
        const tile = tileOf(line);
        const tileList = (map) => (map.get(t) ?? map.set(t, []).get(t));
        if (fallingRotation.has(line.id)) fight.rocks.push({ t, tile, lands: t + rules.rockTicks, rotation: fallingRotation.get(line.id) });
        else if (rules.spots.debris.includes(line.id)) fight.debris.push({ t, tile, lands: t + (debrisTicks.get(line.start - line.c) ?? rules.rockTicks) });
        else if (line.id === rules.spots.lightningGround) tileList(fight.strikes).push(tile);
        else if (line.id === rules.spots.pathfinderMark) tileList(fight.marks).push(tile);
        break;
      }
      case "spot":
        if (who?.k === "me" && line.spot?.some((spot) => spot.id === rules.spots.tornadoHit)) fight.tornadoHits.push(t);
        break;
      case "chat": {
        if (line.type !== "GAMEMESSAGE") break;
        const text = String(line.text ?? "");
        if (text.includes(rules.messages.stunned)) fight.stuns.push(t);
        else if (text.includes(rules.messages.weakSpot)) fight.weakSpots.push(t);
        else if (text.includes(rules.messages.lightning)) fight.specials.push([t, "lightning"]);
        else if (text.includes(rules.messages.smoke)) fight.specials.push([t, "smoke"]);
        else if (text.includes(rules.messages.enraged)) fight.enrageSaid ??= t;
        break;
      }
      case "hit":
        if (isNpc(who, rules.ids.boss)) fight.bossHits.push([t, line.amount, line.type]);
        break;
      case "obj":
      case "obj_gone":
        if (line.id === rules.ids.rubble) rubble.push([t, tileOf(line), Math.round((line.orient ?? 0) / 512) % 4, line.e === "obj"]);
        break;
      case "tick": {
        const state = { me: tileOf(line.me), meHp: line.me?.hpNow ?? null, boss: null, pathfinder: null, tornado: null };
        for (const npc of line.npcs ?? []) {
          if (isNpc(npc.who, rules.ids.boss)) {
            begin(npc.who.i, t);
            state.boss = { tile: tileOf(npc), bar: npc.hp ?? null, facing: npc.o ?? null };
          } else if (isNpc(npc.who, rules.ids.pathfinder)) state.pathfinder = tileOf(npc);
          else if (isNpc(npc.who, rules.ids.tornado)) state.tornado = tileOf(npc);
        }
        ticks.set(t, state);
        break;
      }
    }
  }
  fight.orbs = fight.orbs.filter((orb) => orb.t === null || orb.t >= fight.start);
  return { ...fight, bossIndex, ticks, rubble };
}

// The fight played through to `upTo` as the encounter plays it, its turns and stuns and specials as the recording has
// them: the state the encounter keeps (encounter.js), and what the recording disagrees with it on (`notes`).
// `enrageTick`: the tick it is enraged, or null.
function playFight(fight, upTo, version, rules, enrageTick, notes) {
  const note = (text) => notes.includes(text) || notes.push(text);
  const volleys = rules.volleys;
  const s = {
    volley: version.firstVolley, orbs: 0, bites: 0, stuns: 0, nextAttackTick: null, lastAttackTick: null,
    roar: null, // { tick, late }: a volley's roar to come
    roars: [], // [tick, late, chip]: the roars that came (a volley's or the enrage's)
    stun: null, special: null, nextSpecial: null, firstRoar: true,
    enraged: false, nextEnrageRockTick: null, rockWaves: 0, lastOrbStyle: null,
  };
  const byTick = (list, pick = (x) => x) => {
    const map = new Map();
    for (const item of list) {
      const t = pick(item);
      if (t !== null) map.set(t, [...(map.get(t) ?? []), item]);
    }
    return map;
  };
  const orbsAt = byTick(fight.orbs, (orb) => orb.t);
  const bites = new Set(fight.bites);
  const stuns = new Set(fight.stuns);
  const weakSpots = new Set(fight.weakSpots);
  const specialsAt = new Map(fight.specials.map(([t, kind]) => [t, kind]));
  const rocksAt = new Set(fight.rocks.map(({ t }) => t));
  // The first roar's two rocks, beside the one on the player: the special they tell (encounter.js, tells).
  const toldBy = (t) => {
    const tiles = fight.rocks.filter((rock) => rock.t === t).map(({ tile }) => tile);
    for (const [kind, areas] of Object.entries(rules.tells)) if (areas.every((area) => tiles.some((tile) => inArea(tile, area)))) return kind;
    return null;
  };
  const roarNow = (t, late) => {
    s.roar = null;
    s.roars.push([t, late, true]);
    if (s.firstRoar) {
      s.firstRoar = false;
      s.nextSpecial ??= toldBy(t);
    }
  };
  // Orbs sent before the recording began are the first volley's (the recordings that begin with it up begin in it).
  const early = fight.orbs.filter((orb) => orb.t === null).sort((a, b) => a.lands - b.lands);
  for (const orb of early) {
    s.orbs++;
    s.lastAttackTick = orb.lands - volleys[s.volley].flight;
    s.lastOrbStyle = orb.style;
  }
  if (early.length) s.nextAttackTick = s.lastAttackTick + volleys[s.volley].interval;
  else if (fight.spawnTick !== null) s.nextAttackTick = fight.spawnTick + rules.firstAttackTicks;
  const from = Math.min(fight.start, fight.spawnTick ?? fight.start);
  let lastRoarTick = -Infinity;
  for (let t = from; t <= upTo; t++) {
    // The player's hits as they land: a stun, or one broken (the special begins this tick, below).
    let specialDue = null;
    if (stuns.has(t) && !s.enraged && !s.special) {
      s.stun = { since: t, until: t + version.stunTicks, dealt: 0 };
      s.roar = null;
    } else if (s.stun && t > s.stun.since) {
      s.stun.dealt += fight.bossHits.filter(([tick, , type]) => tick === t && type !== healHitsplatType).reduce((sum, [, amount]) => sum + amount, 0);
    }
    if (weakSpots.has(t) || specialsAt.has(t)) {
      if (s.stun) {
        s.stuns++;
        s.stun = null;
        s.volley = version.volleyAfterStun(s.stuns);
        s.orbs = 0;
        s.roar = null;
      }
      specialDue = specialsAt.get(t) ?? s.nextSpecial ?? "lightning";
    }
    // What was queued: a volley's roar, the end of a special.
    if (s.special && t >= s.special.start + rules[s.special.kind].over) {
      s.nextAttackTick = s.special.start + rules[s.special.kind].over + rules[s.special.kind].rest;
      s.special = null;
    }
    const rocksSeen = rocksAt.has(t) && t !== enrageTick && !(s.enraged && t === s.nextEnrageRockTick);
    if (s.roar?.tick === t && !s.stun && !s.special && !s.enraged) {
      roarNow(t, s.roar.late);
      s.volley = Math.min(volleys.length - 1, s.volley + 1);
      lastRoarTick = t;
    } else if (rocksSeen && !s.enraged && t - lastRoarTick > 2) {
      // A roar it was not counted to: its volley ended here.
      note("volley-count-differs");
      roarNow(t, false);
      s.volley = Math.min(volleys.length - 1, s.volley + 1);
      s.orbs = 0;
      lastRoarTick = t;
    }
    // Its turn.
    if (t === enrageTick) {
      s.enraged = true;
      s.stun = null;
      s.orbs = 0;
      s.roar = null;
      if (s.special && (s.special.kind !== "smoke" || t <= s.special.start + version.enrageDelay)) s.special = null;
      roarNow(t, false);
      s.nextEnrageRockTick = t + version.enrageRockTicks(s.rockWaves++);
      s.nextAttackTick = t + version.enrageFirstAttackTicks;
    } else if (s.enraged && t >= s.nextEnrageRockTick) {
      s.nextEnrageRockTick = t + version.enrageRockTicks(s.rockWaves++);
    }
    if (specialDue && !s.enraged) {
      s.special = { kind: specialDue, start: t };
      s.nextSpecial = otherSpecial(specialDue);
      s.roar = null;
    }
    if (s.stun && t >= s.stun.until) {
      s.stun = null;
      s.nextAttackTick = t;
    }
    const orb = orbsAt.get(t)?.[0];
    if (orb && (s.stun || s.special)) {
      note("attack-while-held");
      s.stun = null;
      s.special = null;
    }
    if (orb) {
      const flight = orb.lands - t;
      const volley = s.enraged ? version.enraged : volleys[s.volley];
      if (!s.enraged && flight !== volley.flight) {
        // Not the volley it was counted to be: the one of this flight (and these ticks between orbs), the nearest on.
        const gap = s.orbs > 0 && s.lastAttackTick !== null ? t - s.lastAttackTick : null;
        const fits = volleys.map((v, n) => (v.flight === flight && (gap === null || v.interval === gap) ? n : -1)).filter((n) => n >= 0);
        if (fits.length) {
          s.volley = fits.find((n) => n >= s.volley) ?? fits[0];
          note("volley-count-differs");
        }
      }
      s.lastAttackTick = t;
      s.lastOrbStyle = orb.style;
      const now = s.enraged ? version.enraged : volleys[s.volley];
      s.nextAttackTick = t + now.interval;
      if (s.enraged) {
        if (now.interval === 1) s.orbs++;
      } else if (++s.orbs >= now.orbs) {
        s.orbs = 0;
        s.nextAttackTick += rules.pauses[s.volley];
        s.roar = { tick: t + now.interval, late: now.interval === 1 };
      }
    } else if (bites.has(t)) {
      if (!s.enraged) s.bites++;
      s.lastAttackTick = t;
      s.nextAttackTick = t + rules.biteRest;
    }
  }
  return s;
}

/** The encounter's options.takeover for the run that takes over at the observed tick; see the header. */
export function readLeviathanTakeover(observation, { kind, toLocal, recording }, rules) {
  const T = observation.tick;
  const version = rules.kinds[kind];
  const notes = [];
  const fight = readLeviathanFight(recording, T, rules, toLocal);
  if (leviathanKindFrom(observation, kind, rules)?.by !== "bar") notes.push("version-not-yet-shown");
  const state = fight.ticks.get(T);
  if (fight.death !== null) throw new RecordingError("boss-dead", { tick: T });
  if (fight.bossIndex === null || !state?.boss) throw new RecordingError("boss-not-seen", { tick: T });
  const lostBy = (t) => lostOf(fight.bossHits, t);
  // What it had lost before the recording began: nothing, unless its health bar says otherwise (a recording begun in
  // the middle of the fight); then the middle of what every bar of its since allows.
  let before = 0;
  let [least, most] = [0, Infinity];
  for (const [t, { boss }] of fight.ticks) {
    const [shown, width] = boss?.bar ?? [];
    if (t < fight.start || !(width > 1) || !(shown > 0)) continue;
    const low = shown >= width ? version.maxHp : Math.ceil(((shown - 1) * version.maxHp) / (width - 1));
    const high = shown >= width ? version.maxHp : Math.ceil((shown * version.maxHp) / (width - 1)) - 1;
    least = Math.max(least, version.maxHp - lostBy(t) - high);
    most = Math.min(most, version.maxHp - lostBy(t) - low);
  }
  if (least > 0 && least <= most) {
    before = Math.round((least + most) / 2);
    notes.push("boss-hitpoints-from-bar");
  }
  const hpAt = (t) => version.maxHp - before - lostBy(t);
  const hp = hpAt(T);
  if (hp <= 0) throw new RecordingError("boss-dead", { tick: T });
  const bar = state.boss.bar;
  if (bar?.[1] > 1 && Math.abs(barOf(hp, version.maxHp, bar[1]) - bar[0]) > 1) notes.push("boss-hitpoints-differ-from-bar");

  // The enrage: the tick its rocks fall, on the hit that brings its hitpoints to it or the tick after (OBS: post-
  // quest on it 10 times of 17 and after it 7, its roar on the hit's tick in each; awakened after it, 5 of 5, as
  // encounter.js has it); its message 3 ticks after (the pathfinder's) says when, where the recording has it. Not
  // come by the tick taken over, the encounter enrages it on its first turn (awakened, the tick after: enrageTick).
  let enrageTick = null;
  const crossing = [...fight.ticks.keys()].find((t) => t >= fight.start && t <= T && hpAt(t) <= version.enrageHp) ?? null;
  if (fight.enrageSaid !== null) enrageTick = fight.enrageSaid - rules.pathfinderTicks;
  else if (crossing !== null) enrageTick = fight.rocks.find(({ t }) => t >= crossing + version.enrageDelay && t <= crossing + 1)?.t ?? null;
  const s = playFight(fight, T, version, rules, enrageTick, notes);
  const rel = (t) => (t === null || t === undefined ? null : t - T);
  const meAt = (t) => fight.ticks.get(t)?.me ?? null;

  // The special under way: when it began; the lightning's last strike and where the player stood for the next.
  let special = null;
  if (s.special) {
    special = { kind: s.special.kind, start: rel(s.special.start) };
    if (s.special.kind === "lightning") {
      const strikes = [...fight.strikes.keys()].filter((t) => t >= s.special.start && t <= T);
      const last = strikes.at(-1) ?? null;
      special.lastStrike = last === null ? null : fight.strikes.get(last).map((tile) => [...tile]);
      special.seen = last === null ? null : meAt(last - 1);
      // Before its first strike: where the player stood as its start began (it strikes the sector beside it).
      special.aim = meAt(s.special.start + rules.lightning.start - 1);
    }
  }
  if (s.special === null && s.nextSpecial === null) notes.push("next-special-guessed");

  // The stun: where the player stood (its back is the other half), what was dealt since.
  let stun = null;
  if (s.stun) {
    const at = meAt(s.stun.since) ?? state.me;
    stun = { since: rel(s.stun.since), until: rel(s.stun.until), face: [at[0] - rules.centre[0], at[1] - rules.centre[1]], dealt: s.stun.dealt };
  }

  // What is still in the air, or due.
  const pending = (list) => list.filter(({ lands }) => lands > T).map(({ tile, lands, rotation, style }) => ({ ...(tile ? { tile: [...tile] } : {}), lands: rel(lands), ...(rotation !== undefined ? { rotation } : {}), ...(style ? { style } : {}) }));
  const lastRoar = s.roars.at(-1) ?? null;
  const roarSeqAt = (t, seq) => fight.roarSeqs.some(([tick, a]) => tick === t && a === seq);
  const due = {
    orbs: pending(fight.orbs),
    bite: fight.bites.at(-1) === T,
    chip: lastRoar?.[0] === T,
    // a roar to come; the roar's own sequence a tick after its rocks (after a one-tick volley, and the awakened enrage)
    roar: s.roar && { tick: rel(s.roar.tick), late: s.roar.late },
    roarSeq: lastRoar?.[0] === T && (lastRoar[1] || (T === enrageTick && version.enrageDelay > 0)) && !roarSeqAt(T, rules.seqs.roar),
    stunnedSeq: s.stun?.since === T,
    rocks: pending(fight.rocks),
    debris: pending(fight.debris),
    thrown: pending(fight.thrown),
    sideOrbs: pending(fight.sideOrbs),
  };

  // The rocks that lie.
  const lying = new Map();
  for (const [t, tile, rotation, present] of fight.rubble) {
    if (t > T) break;
    if (present) lying.set(key(tile), [tile[0], tile[1], rotation]);
    else lying.delete(key(tile));
  }

  // The pathfinder: to come (its corner the middle of the plus marked where it will come), or where it stands and the
  // corner it heads for, clockwise (encounter.js, pathfinderStep).
  let pathfinder = null;
  if (enrageTick !== null) {
    const spawnTick = fight.pathfinderSpawn === undefined ? enrageTick + rules.pathfinderTicks : fight.pathfinderSpawn;
    const marks = fight.marks.get(enrageTick) ?? [];
    const marked = rules.pathfinderCorners.findIndex(([x, y]) => [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]].every(([dx, dy]) => marks.some((tile) => tile[0] === x + dx && tile[1] === y + dy)));
    if (spawnTick !== null && spawnTick > T) pathfinder = { spawnTick: rel(spawnTick), corner: marked >= 0 ? marked : null };
    else if (state.pathfinder) {
      const middle = [state.pathfinder[0] + 1, state.pathfinder[1] + 1];
      const corners = rules.pathfinderCorners;
      const on = corners.findIndex((corner) => key(corner) === key(middle));
      const [nw, ne, se] = corners;
      const destination = on >= 0 ? (on + 1) % corners.length : middle[1] === nw[1] ? 1 : middle[0] === ne[0] ? 2 : middle[1] === se[1] ? 3 : 0;
      pathfinder = { position: [...state.pathfinder], destination, walkTick: spawnTick === null ? rel(fight.start) : rel(spawnTick + rules.pathfinderWalkTicks) };
    } else notes.push("pathfinder-not-seen");
  }

  // The tornado (awakened): where it stands, and when it moves on (encounter.js, moveTornado).
  let tornado = null;
  if (state.tornado) {
    const hit = fight.tornadoHits.at(-1) ?? null;
    const spawn = fight.tornadoSpawn ?? fight.start;
    tornado = { position: [...state.tornado], holdUntil: rel(Math.max(spawn + 1, hit === null ? -Infinity : hit + rules.tornadoHold)) };
  }

  return {
    notes,
    takeover: {
      boss: { position: state.boss.tile, hp, facing: state.boss.facing, lastAttackTick: rel(s.lastAttackTick) },
      surfaced: true,
      volley: s.volley,
      orbs: s.orbs,
      bites: s.bites,
      stuns: s.stuns,
      nextAttackTick: rel(s.nextAttackTick ?? T + 1),
      firstRoar: s.firstRoar,
      nextSpecial: s.nextSpecial,
      enraged: s.enraged,
      enrageTick: enrageTick === null && hp <= version.enrageHp ? 1 : null, // due, not yet come (awakened waits a tick)
      nextEnrageRockTick: rel(s.nextEnrageRockTick),
      rockWaves: s.rockWaves,
      stun,
      special,
      due,
      rubble: [...lying.values()],
      pathfinder,
      tornado,
    },
  };
}
