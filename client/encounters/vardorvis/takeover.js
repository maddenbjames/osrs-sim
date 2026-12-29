// Vardorvis's fight read back from a game recording (engine/gameRecording.js)
// at one of its ticks, for a run that takes it over there (engine/
// recordingTakeover.js): what the encounter needs to play on as the game
// stood. encounter.js restores it (VardorvisEncounter.restore) and hands
// this module its numbers (`rules`), so that this one imports nothing of it.
//
// Every tick here is the run's: the recording's tick T is the run's tick 0,
// so a tick t of the recording is t - T. Tiles are the map square's (toLocal).
//
// What the recording shows and is read back: where he stands, his hitpoints
// (the hitsplats on him, damage less heals, checked against his health bar),
// when his next slot comes (his last slash, strangle or dart), the fight's
// clock (the first hit on him), the axe sets (the tendrils still rising, the
// axes in flight and whether each has cut the player), the bleed of the last
// cut, the heads' projectiles in flight, the cracks still to erupt, the darts
// (the last set of them, and one still under way), the strangles so far and
// whether an axe set came due as a strangle not yet begun. Which version the
// fight is: the one whose hitpoints his health bar follows.
//
// What it cannot know: what the server had decided and not yet shown (whether
// a head rides on his next slot: rolled again here, as he rolls it), and a hit
// in flight at T that the game has not drawn (his slash of tick T lands on T + 1:
// not carried, see notes). The run is refused while he holds the player in a
// strangle, once he is dead, or with him out of sight.
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";

const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const onFootprint = ([px, py], [x, y], size) => px >= x && px < x + size && py >= y && py < y + size;
const key = ([x, y]) => x + "," + y;

/** The boss's record in the recording: his NPC index's history, the last one if he appeared more than once. */
function bossOf(observation, rules) {
  const entries = Object.entries(observation.npcHistory).filter(([, history]) => history.id === rules.ids.boss);
  if (!entries.length) return null;
  const [index, history] = entries.at(-1);
  return { index: Number(index), history, now: observation.npcs.find((npc) => npc.index === Number(index)) ?? null };
}

// His hitpoints lost by the end of tick t: the hitsplats on him, damage less heals.
const lostBy = (history, t) => history.hits.reduce((sum, [tick, amount, type]) => (tick <= t ? sum + (type === healHitsplatType ? -amount : amount) : sum), 0);

/**
 * The kind the recording is a fight of: the version whose hitpoints his health bar follows (each tick's bar against
 * what the hitsplats took off by then), else `asked`, else the post-quest one. Null: not a Vardorvis fight.
 */
export function vardorvisKindOf(observation, asked, rules) {
  const boss = bossOf(observation, rules);
  if (!boss) return null;
  const score = Object.fromEntries(Object.keys(rules.kinds).map((kind) => [kind, 0]));
  for (const { t, npcs } of observation.trail) {
    const bar = npcs.find((npc) => npc.index === boss.index)?.healthBar;
    const lost = lostBy(boss.history, t);
    if (!bar || lost <= 0) continue;
    const [ratio, scale] = bar;
    for (const [kind, version] of Object.entries(rules.kinds)) {
      const expected = Math.ceil(((version.maxHp - lost) / version.maxHp) * scale);
      if (Math.abs(expected - ratio) <= 1) score[kind]++;
    }
  }
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  if (ranked[0][1] > ranked[1][1]) return ranked[0][0];
  return asked && asked in rules.kinds ? asked : rules.defaultKind;
}

/** The encounter's options.takeover for the run that takes over at the observed tick; see the header. */
export function readVardorvisTakeover(observation, { kind, toLocal }, rules) {
  const T = observation.tick;
  const at = (t) => (t === null || t === undefined ? null : t - T);
  const version = rules.kinds[kind];
  const notes = [];
  const boss = bossOf(observation, rules);
  if (boss?.history.anims.some(([t, a]) => t <= T && a === rules.seqs.death)) throw new RecordingError("boss-dead", { tick: T });
  if (!boss?.now) throw new RecordingError("boss-not-seen", { tick: T });
  const { history } = boss;

  const hp = version.maxHp - lostBy(history, T);
  if (hp <= 0) throw new RecordingError("boss-dead", { tick: T });
  const bar = boss.now.healthBar;
  if (bar && Math.abs(Math.ceil((hp / version.maxHp) * bar[1]) - bar[0]) > 1) notes.push("boss-hitpoints-differ-from-bar");

  const meAt = new Map(observation.trail.map(({ t, me }) => [t, me && toLocal(me)]));
  const tilesAt = new Map(observation.trail.map(({ t, npcs }) => [t, new Map(npcs.map((npc) => [npc.index, toLocal(npc.tile)]))]));
  const animsOf = (ids) => history.anims.filter(([t, a]) => t <= T && ids.includes(a)).map(([t]) => t);
  const fightStart = history.hits.find(([t]) => t <= T)?.[0] ?? null;
  const bossTile = toLocal(boss.now.tile);
  const result = {
    boss: { position: bossTile, hp, facing: boss.now.orientation ?? 0, nextActionTick: null, lastAttackTick: null },
    fightStart: at(fightStart),
    barrierTick: fightStart === null ? null : at(fightStart + 1),
    nextAxesTick: null,
    strangleDue: false,
    strangles: animsOf([rules.seqs.strangleStart]).length,
    lastSetWasStrangle: false,
    axeSetsSinceStrangle: rules.strangle.axeSetsBetween,
    tendrils: [],
    axes: [],
    heads: [],
    headRollTick: null,
    cracks: [],
    lastDartTick: null,
    darts: null,
    bleed: null,
  };
  if (fightStart === null) return { takeover: result, notes }; // not attacked yet: the fight starts as it always does

  // The strangle: the run is not begun while he holds the player.
  const strangleStarts = animsOf([rules.seqs.strangleStart]);
  const letGos = animsOf([rules.seqs.strangleEnd]);
  const lastStrangle = strangleStarts.at(-1) ?? null;
  const lastLetGo = letGos.at(-1) ?? null;
  if (lastStrangle !== null && (lastLetGo === null || lastLetGo < lastStrangle || T < lastLetGo)) throw new RecordingError("held", { tick: T });

  // His slots. A dart (a special one cracks the ground on its tick) is followed by a slash the tick after the last.
  const slots = animsOf([rules.seqs.melee, rules.seqs.strangleStart]);
  const darts = animsOf([rules.seqs.dash]);
  const crackTicks = new Set(observation.events.filter((e) => e.e === "gfx" && e.id === rules.spots.crackWarning).map((e) => e.t));
  const lastSlot = slots.at(-1) ?? null;
  const lastDart = darts.at(-1) ?? null;
  if (lastDart !== null && (lastSlot === null || lastDart > lastSlot)) {
    result.boss.nextActionTick = at(lastDart + 1);
    // A run of special darts, one a tick: the last one's first, and whether more are due after T.
    let first = lastDart;
    while (darts.includes(first - 1)) first--;
    if (crackTicks.has(first)) {
      const count = version.dartCount(version.maxHp - lostBy(history, first - 1)); // his hitpoints as the darts began
      const done = lastDart - first + 1;
      if (lastDart === T && done < count) {
        const me = meAt.get(T - 1) ?? meAt.get(T);
        const offset = [bossTile[0] - me[0], bossTile[1] - me[1]];
        const side = rules.dartSides.findIndex((tiles) => tiles.some((tile) => key(tile) === key(offset)));
        result.darts = { left: count - done, index: done, side: side < 0 ? null : rules.oppositeSide[side], tick: 1 };
      }
    }
  } else if (lastSlot !== null) {
    result.boss.nextActionTick = at(lastSlot + rules.attackTicks);
    result.boss.lastAttackTick = at(lastSlot);
    if (lastSlot === T) notes.push("slash-in-flight");
    // OBS (the strangle being his last slot): he slashes again 3 ticks after letting go.
    if (lastLetGo !== null && lastLetGo > lastSlot) result.boss.nextActionTick = Math.max(result.boss.nextActionTick, at(lastLetGo + rules.strangle.axesAfterTicks));
  } else {
    result.boss.nextActionTick = at(fightStart + rules.firstAttackTicks);
  }
  // The darts' cooldown counts from the first of the last run of special darts (a catch-up dart cracks nothing).
  const lastDartRun = [...darts].reverse().find((t) => !darts.includes(t - 1) && crackTicks.has(t));
  if (lastDartRun !== undefined) result.lastDartTick = at(lastDartRun);

  // The axe sets: each rises as a set of tendrils (their spawns on one tick).
  const tendrilSpawns = Object.entries(observation.npcHistory).filter(([, h]) => h.id === rules.ids.tendril && h.spawnTick !== null && h.spawnTick <= T);
  const setTicks = [...new Set(tendrilSpawns.map(([, h]) => h.spawnTick))].sort((a, b) => a - b);
  const lastSet = setTicks.at(-1) ?? null;
  const lostAt = (t) => lostBy(history, t);
  if (lastLetGo !== null && lastLetGo > (lastSet ?? -Infinity)) {
    result.nextAxesTick = lastLetGo + rules.strangle.axesAfterTicks;
  } else if (lastSet !== null) {
    const enraged = version.maxHp - lostAt(lastSet) <= version.enrageHp;
    result.nextAxesTick = lastSet + (enraged ? version.axeClock.enraged : version.axeClock.every);
  } else {
    result.nextAxesTick = fightStart + version.axeClock.first;
  }
  result.lastSetWasStrangle = lastStrangle !== null && lastStrangle > (lastSet ?? -Infinity);
  if (lastStrangle !== null) result.axeSetsSinceStrangle = setTicks.filter((t) => t > lastStrangle).length;
  if (result.nextAxesTick <= T) {
    if (hp < version.specialsHp && result.axeSetsSinceStrangle >= rules.strangle.axeSetsBetween) {
      // The set came due and nothing rose: it is a strangle, on his next slot.
      result.strangleDue = true;
      result.axeSetsSinceStrangle = 0;
      result.lastSetWasStrangle = true;
      result.nextAxesTick = null;
    } else {
      // The game's clock ran ahead of the simulator's.
      result.nextAxesTick = T + 1;
      notes.push("axe-clock");
    }
  }
  if (result.nextAxesTick !== null) result.nextAxesTick = at(result.nextAxesTick);

  // The tendrils still rising.
  for (const [, h] of tendrilSpawns) {
    if (h.goneTick !== null && h.goneTick <= T) continue;
    if (h.spawnTick + rules.throwTicks <= T) continue;
    const anchor = toLocal(h.spawnTile);
    result.tendrils.push({ position: anchor, dir: rules.dirOf(anchor), throwTick: at(h.spawnTick + rules.throwTicks) });
  }

  // The axes in flight: where each is, how far it has come (its steps), and whether it has cut the player.
  const axeAnchors = new Map(rules.tendrilAnchors.map((anchor) => {
    const dir = rules.dirOf(anchor);
    return [key([anchor[0] + dir[0] * 2, anchor[1] + dir[1] * 2]), { anchor, dir }];
  }));
  const travelled = rules.axeSteps.reduce((sums, step) => [...sums, sums.at(-1) + step], [0]);
  let lastCut = null;
  for (const [index, h] of Object.entries(observation.npcHistory)) {
    if (h.id !== rules.ids.axe || h.spawnTick === null || h.spawnTick > T) continue;
    const thrown = axeAnchors.get(key(toLocal(h.spawnTile)));
    if (!thrown) continue;
    const { anchor, dir } = thrown;
    // OBS: on its throw it cuts from the 3 x 3 one tile in; from the next tick where it was at the tick's start.
    let cutTick = null;
    const startMe = meAt.get(h.spawnTick - 1);
    if (startMe && onFootprint(startMe, [anchor[0] + dir[0], anchor[1] + dir[1]], 3)) cutTick = h.spawnTick;
    for (let t = h.spawnTick + 1; cutTick === null && t <= T && (h.goneTick === null || t < h.goneTick); t++) {
      const me = meAt.get(t - 1), axe = tilesAt.get(t - 1)?.get(Number(index));
      if (me && axe && onFootprint(me, axe, 3)) cutTick = t;
    }
    if (cutTick !== null) lastCut = Math.max(lastCut ?? -Infinity, cutTick);
    if (h.goneTick !== null && h.goneTick <= T) continue;
    const position = tilesAt.get(T)?.get(Number(index));
    if (!position) continue;
    // Its steps so far, from how far it has come; at the end of its sweep it goes on the next tick, as in the run.
    const step = travelled.indexOf(chebyshev(position, toLocal(h.spawnTile)));
    if (step < 0) continue;
    result.axes.push({ position, dir, step, cut: cutTick !== null });
  }

  // The bleed of the last cut, and every tick the player ran since bringing one more hit (encounter.js, bleed).
  if (lastCut !== null && lastCut + rules.bleed.hits.at(-1) > T) {
    const end = lastCut + rules.bleed.hits.at(-1);
    const due = new Set(rules.bleed.hits.map((n) => lastCut + n));
    for (let t = lastCut; t <= T; t++) {
      const before = meAt.get(t - 1), after = meAt.get(t);
      if (before && after && chebyshev(before, after) > 1 && t + rules.bleed.afterRun <= end) due.add(t + rules.bleed.afterRun);
    }
    result.bleed = { end: at(end), due: [...due].filter((t) => t > T).sort((a, b) => a - b).map(at) };
  }

  // The heads: each launches its projectile as it rises, which lands 3 ticks later. (OBS: a pair, a magic and a
  // ranged a tick apart, is two heads in the game, each with its own; the run's one head with two, encounter.js.)
  const projectiles = observation.events.filter((e) => e.e === "proj" && (e.id === rules.spots.headProjectile || e.id === rules.spots.headProjectileMagic));
  for (const [, h] of Object.entries(observation.npcHistory)) {
    if (h.id !== rules.ids.head || h.spawnTick === null || h.spawnTick > T) continue;
    const launched = projectiles.filter((e) => e.t === h.spawnTick && (!e.start || (e.start.x === h.spawnTile.x && e.start.y === h.spawnTile.y))).sort((a, b) => a.startCycle - b.startCycle);
    const styles = launched.length ? launched.map((e) => (e.id === rules.spots.headProjectileMagic ? "magic" : "range")) : ["range"];
    const impacts = styles.map((style, n) => ({ style, impactTick: h.spawnTick + rules.headFlightTicks + n })).filter((i) => i.impactTick > T);
    if (impacts.length) result.heads.push({ position: toLocal(h.spawnTile), impacts: impacts.map((i) => ({ style: i.style, impactTick: at(i.impactTick) })) });
  }
  // Whether a head rides on his next slot is the server's roll at the set; it is rolled again for the run, unless
  // the set's head has risen or his first slot 5 ticks after it has passed.
  if (lastSet !== null && !result.lastSetWasStrangle) {
    const due = lastSet + rules.headRideTicks;
    const headSince = Object.values(observation.npcHistory).some((h) => h.id === rules.ids.head && h.spawnTick !== null && h.spawnTick >= lastSet && h.spawnTick <= T);
    const slotSince = slots.some((t) => t >= due && t <= T);
    if (!headSince && !slotSince) result.headRollTick = at(due);
  }

  // The cracks still to erupt: each warning erupts 3 ticks after it shows (OBS).
  const cracks = new Map();
  for (const e of observation.events) {
    if (e.e !== "gfx" || e.id !== rules.spots.crackWarning || e.t + rules.eruptTicks <= T) continue;
    const tick = at(e.t + rules.eruptTicks);
    if (!cracks.has(tick)) cracks.set(tick, []);
    cracks.get(tick).push(toLocal({ x: e.x, y: e.y }));
  }
  result.cracks = [...cracks].map(([tick, tiles]) => ({ tick, tiles }));
  return { takeover: result, notes };
}
