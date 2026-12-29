// The Mad Angel's fight read back from a game recording (engine/gameRecording.js) at one of its ticks, for a run
// that takes it over there (engine/recordingTakeover.js): what the encounter needs to play on as the game stood.
// encounter.js restores it (MadAngelEncounter.restore) and hands this module its numbers and her geometry (`rules`),
// so that this one imports nothing of it.
//
// Every tick here is the run's: the tick the run begins at is its tick 0, so a tick t of the recording is t - at.
// Tiles are the map square's (toLocal).
//
// What the recording shows and is read back (OBS, the lines of an Outside recording):
//   her waking      her waking form (16307) and its sequence (3321), her fighting form (16305) three ticks on (five
//                   when she wakes again from her remains, in a trip)
//   her turns       her swings (4589), her throws of the ball (14443), her sweeps (the draw of each side, calm or
//                   enraged), her smites (4590, enraged 8543), her "...!" and her death
//   the ball        each throw's projectile (4015) from her to its tile, landing as its end cycle says; bounced back
//                   to her (the same projectile, to her) or exploding over the nave (graphic 4016)
//   the cleaves     the dust on the tiles each one sweeps (graphic 2184; the game does not send a sequence again
//                   when it repeats, so a cleave can show by its dust alone) and her sequence of each: across to
//                   her other side, or not
//   her hitpoints   the hitsplats on her since she woke, checked against her health bar
//   the player      where he stood each tick, Protect from Magic on or not, and his attacks on her
//
// The game's dice are not in a recording, and a hit in flight cannot be carried as the server had it, so a run that
// takes over while one is under way begins on the tick before it: her swing until it lands (2 ticks), a ball bounced
// back to her until it hits her (2 ticks). She swings again; the player stands on the ball's tile as it lands again.
// The rest is carried as it is: her next turn and the specials left of her round (the two not yet used drawn again
// in an order of the simulator's), a sweep with its side, its way and its cleaves still to come (each one's crossing
// drawn again), a ball in flight to its tile and the throws left, a smite's strikes still to come, the enrage, a
// perfect prayer's maximum hit and a dodge's sure hit not yet spent.
//
// Not carried: the player's attacks in flight on her, a drain on her stats.
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";

// OBS 9 public fights (outside.wiki, 12/05/2026): she is up 3 ticks after waking from sleep (6 of 6) but 5 after waking
// again from her remains in a trip (3 of 3); her first swing the tick after, either way.
const awakeFromRemainsTicks = 5;
// OBS 9 public fights: after an enraged blast her next turn (a special) comes 3 ticks after the ball's last landing, 2
// after the blast is over (7 of 7, each bounced three times: her swings' beat too); the simulator has it a tick later
// (encounter.js, nextTurnAfterSpecialTicks). A run that takes over after one has ended takes the game's.
const enragedBlastNextTicks = 2;

const isAngel = (who, rules) => who?.k === "npc" && rules.ids.forms.includes(who.id);
const magicOn = (prayers) => (prayers ?? []).includes("PROTECT_FROM_MAGIC");

/** The kind a recording is a fight of: the Mad Angel's when it was recorded in her nave, or she is in it. */
export function madAngelKindOf(observation, asked, rules) {
  const named = [observation.header?.area, observation.header?.label].some((name) => /mad angel/i.test(String(name ?? "")));
  const seen = Object.values(observation.npcHistory).some((history) => rules.ids.forms.includes(history.id));
  return named || seen ? rules.kind : null;
}

// What the recording says of the fight up to `tick`, in one pass over its lines. Each waking is a fight of its own
// (OBS: in a trip she wakes again from her remains, 16308 to 16307, the same NPC), as is an Angel of another NPC
// index: what came before it is dropped. (tools/check-recording-takeover.mjs reads the game's turns with it too.)
export function readMadAngelFight(recording, tick, rules, toLocal) {
  let turns, throws, landings, cleaves, hits, meAttacks, wake, wokeFrom, awake, dead;
  const ticks = new Map(); // tick -> { me, prayers, boss, bossId, bar, target }
  let index = null;
  let fightStart = recording.firstTick;
  let lastTick = null;
  const reset = (t) => {
    turns = []; // { t, turn: "swing" | "blast" | "sweep" | "smite" | "enrage" | "death", side?, enraged? }
    throws = []; // { t, tile, landsAt }: each ball thrown to a tile, as its projectile leaves her
    landings = new Map(); // tick -> "bounce" | "explosion"
    cleaves = new Map(); // tick -> { seq: "cleave" | "across" | "reset" | null, facing: angle | null }
    hits = []; // [tick, amount, type]
    meAttacks = []; // the ticks the player began an animation on her
    wake = null;
    wokeFrom = null;
    awake = null;
    dead = null;
    fightStart = t;
  };
  reset(recording.firstTick);
  const turnAt = (t, turn, fields = {}) => {
    if (!turns.some((each) => each.t === t && each.turn === turn)) turns.push({ t, turn, ...fields });
  };
  const tileOf = (line) => toLocal({ x: line.x, y: line.y });
  const landingOf = (line) => line.t + Math.round((line.endCycle - line.c) / 30);
  for (const line of recording.lines) {
    if (line.t > tick) break;
    const angel = isAngel(line.who, rules) ? line.who : isAngel(line.from, rules) ? line.from : isAngel(line.to, rules) ? line.to : null;
    if (angel && index !== null && angel.i !== index) reset(line.t);
    if (angel) index = angel.i;
    switch (line.e) {
      case "npc_changed":
        // Her waking form from asleep or from her remains: a fight begins. Her fighting form: she is awake.
        if (angel && line.who.id === rules.ids.waking && line.from !== rules.ids.waking) {
          reset(line.t);
          wake = line.t;
          wokeFrom = line.from;
        } else if (angel && line.who.id === rules.ids.angel && line.from === rules.ids.waking) awake = line.t;
        break;
      case "death":
        if (angel) dead ??= line.t;
        break;
      case "say":
        if (angel && line.text === rules.enrageText) turnAt(line.t, "enrage");
        break;
      case "anim": {
        if (line.who?.k === "me") {
          if (line.a !== -1 && !rules.notAttacks.includes(line.a)) meAttacks.push(line.t);
          break;
        }
        if (!angel || line.a === -1) break;
        if (line.a === rules.seqs.wake && wake === null) wake = line.t;
        const sweep = rules.sweepOfSeq[line.a];
        if (line.a === rules.seqs.melee) turnAt(line.t, "swing");
        else if (line.a === rules.seqs.blast) turnAt(line.t, "blast");
        else if (line.a === rules.seqs.smite || line.a === rules.seqs.smiteEnraged) turnAt(line.t, "smite", { enraged: line.a === rules.seqs.smiteEnraged });
        else if (line.a === rules.seqs.death) dead ??= line.t;
        else if (sweep?.step === "draw") turnAt(line.t, "sweep", { side: sweep.side, enraged: sweep.enraged });
        else if (sweep) cleaves.set(line.t, { seq: sweep.step, facing: line.o ?? null });
        break;
      }
      case "proj":
        if (line.id !== rules.spots.ball) break;
        if (isAngel(line.from, rules)) throws.push({ t: line.t, tile: toLocal(line.target), landsAt: landingOf(line) });
        else if (isAngel(line.to, rules)) landings.set(line.t, "bounce");
        break;
      case "gfx":
        if (line.id === rules.spots.explosion && !landings.has(line.t)) landings.set(line.t, "explosion");
        else if (line.id === rules.spots.cleave && !cleaves.has(line.t)) cleaves.set(line.t, { seq: null, facing: null });
        break;
      case "hit":
        if (angel) hits.push([line.t, line.amount, line.type]);
        break;
      case "tick": {
        const state = { me: line.me?.tile ? toLocal(line.me.tile) : null, prayers: line.me?.prayers ?? [], target: line.me?.int ?? null, boss: null, bossId: null, bar: null };
        for (const npc of line.npcs ?? []) {
          if (!isAngel(npc.who, rules)) continue;
          if (index !== null && npc.who.i !== index) reset(line.t);
          index = npc.who.i;
          state.boss = toLocal(npc.tile);
          state.bossId = npc.who.id;
          state.bar = npc.hp ?? null;
        }
        ticks.set(line.t, state);
        lastTick = line.t;
        break;
      }
    }
  }
  turns.sort((a, b) => a.t - b.t);
  return { turns, throws, landings, cleaves, hits, meAttacks, wake, wokeFrom, awake, dead, index, fightStart, ticks, lastTick };
}

/** The encounter's options.takeover for the run that takes over at the observed tick, and the tick it begins at; see the header. */
export function readMadAngelTakeover(observation, { toLocal, recording }, rules) {
  const T = observation.tick;
  const fight = readMadAngelFight(recording, T, rules, toLocal);
  const notes = [];
  if (fight.dead !== null) throw new RecordingError("boss-dead", { tick: T });
  if (fight.index === null || !fight.ticks.get(T)?.boss) throw new RecordingError("boss-not-seen", { tick: T });

  // The tick the run begins at: before a hit still in flight. Each one may send it back further, until none does.
  const under = [];
  for (const { t, turn } of fight.turns) if (turn === "swing") under.push([t, t + rules.meleeImpactTicks, "attack-restarted"]);
  for (const [t, landing] of fight.landings) if (landing === "bounce") under.push([t, t + rules.blast.bounceHitTicks, "bounce-restarted"]);
  let at = T;
  for (let open = under.filter(([from, until]) => at >= from && at < until); open.length; open = under.filter(([from, until]) => at >= from && at < until)) {
    for (const [, , note] of open) if (!notes.includes(note)) notes.push(note);
    at = Math.min(...open.map(([from]) => from)) - 1;
  }
  if (at < fight.fightStart || !fight.ticks.get(at)?.boss) throw new RecordingError("boss-not-seen", { tick: at });
  const rel = (t) => (t === null || t === undefined ? null : t - at);
  const state = fight.ticks.get(at);
  const hitsUntil = (t) => fight.hits.filter(([tick]) => tick <= t);
  const lost = hitsUntil(at).reduce((sum, [, amount, type]) => sum + (type === healHitsplatType ? -amount : amount), 0);
  const barHp = state.bar ? Math.round((state.bar[0] / state.bar[1]) * rules.maxHp) : null;

  // Not woken yet (asleep, or her remains of a kill before): the run starts the fight, as one not taken over does.
  if (fight.wake === null && state.bossId !== rules.ids.angel) {
    notes.push("fight-not-begun");
    return { at, notes, takeover: { begun: false, boss: { position: state.boss, hp: rules.maxHp } } };
  }
  // A recording begun with her awake: her hitpoints from her health bar, her turns from what it shows.
  let hp = rules.maxHp - lost;
  if (fight.wake === null) {
    notes.push("fight-begun-before-recording");
    if (barHp !== null) hp = Math.min(hp, barHp);
  }
  if (hp <= 0) throw new RecordingError("boss-dead", { tick: at });
  if (state.bar && Math.abs(1 + Math.floor(((state.bar[1] - 1) * hp) / rules.maxHp) - state.bar[0]) > 1) notes.push("boss-hitpoints-differ-from-bar");

  // Her turns so far, as the simulator takes them (encounter.js, bossTurn): the next one, her round, a special under way.
  // Up as the recording has it, or as she will be: her first swing the tick after.
  const awakeAt =
    fight.wake === null ? fight.fightStart
    : fight.awake !== null && fight.awake <= at ? fight.awake
    : fight.wake + (fight.wokeFrom === rules.ids.remains ? awakeFromRemainsTicks : rules.awakeAfterTicks);
  let nextAt = awakeAt + rules.firstAttackAfterTicks - rules.awakeAfterTicks;
  let standards = 0;
  let used = []; // the specials of her round so far
  let lastSpecial = null;
  let enraged = false;
  let special = null;
  const turnsAt = new Map();
  for (const turn of fight.turns) if (turn.t <= at) (turnsAt.get(turn.t) ?? turnsAt.set(turn.t, []).get(turn.t)).push(turn);
  const throwAt = (t) => {
    const thrown = fight.throws.find((each) => each.t === t);
    return thrown ? { tile: thrown.tile, landsAt: thrown.landsAt } : null;
  };
  const endSpecial = (t) => {
    const name = special.name;
    special = null;
    if (name !== "blast" || enraged) nextAt = Math.max(nextAt, t + (name === "blast" ? enragedBlastNextTicks : rules.nextTurnAfterSpecialTicks[name]));
  };
  for (let t = fight.fightStart; t <= at; t++) {
    // Her turn (the NPCs' step of the tick): a special over, then what she does.
    if (special && t >= special.endsAt) endSpecial(t);
    for (const turn of turnsAt.get(t) ?? []) {
      if (turn.turn === "swing") {
        nextAt = t + rules.attackSpeed;
        if (!special) standards++;
      } else if (turn.turn === "enrage") {
        enraged = true;
        nextAt = t + rules.enrageToSpecialTicks;
        used = [];
      } else if (turn.turn !== "death") {
        const name = turn.turn;
        if (used.length >= rules.specials.length) used = [];
        used.push(name);
        lastSpecial = name;
        standards = 0;
        if ((turn.enraged ?? enraged) !== enraged && !notes.includes("enrage-differs")) notes.push("enrage-differs");
        if (name === "blast") {
          // The ball's projectile is sent with her throw, to leave her the tick after (OBS).
          special = { name, startedAt: t, endsAt: Infinity, flight: enraged ? rules.blast.flightTicksEnraged : rules.blast.flightTicks, throwsLeft: rules.blast.throws, ball: throwAt(t) };
          nextAt = t + rules.attackSpeed;
        } else if (name === "sweep") {
          const cleaves = enraged ? rules.sweep.cleavesEnraged : rules.sweep.cleaves;
          const every = enraged ? rules.sweep.everyTicksEnraged : rules.sweep.everyTicks;
          special = { name, startedAt: t, endsAt: t + cleaves * every + 1, side: turn.side, every, cleaves, facing: facingFrom(fight, t, rules) };
          nextAt = special.endsAt;
        } else {
          const strikes = (enraged ? rules.smite.strikesEnraged : [rules.smite.strikeTicks]).map((after) => t + after);
          special = { name, startedAt: t, endsAt: strikes.at(-1) + 1, strikes };
          nextAt = special.endsAt;
        }
      }
    }
    // After the player's move: the ball lands (bounced back to her, one throw fewer, and thrown again; or exploded),
    // a cleave falls (across to her other side or not, and the way of the next one).
    if (special?.name === "blast" && special.ball?.landsAt === t) {
      const tile = special.ball.tile;
      const on = (tick) => fight.ticks.get(tick)?.me?.[0] === tile[0] && fight.ticks.get(tick)?.me?.[1] === tile[1];
      const landing = fight.landings.get(t) ?? (on(t - 1) || on(t) ? "bounce" : "explosion");
      special.ball = null;
      if (landing === "bounce") special.throwsLeft--;
      if (landing === "bounce" && special.throwsLeft > 0) special.ball = throwAt(t);
      else special.endsAt = t + 1;
    }
    if (special?.name === "sweep" && t > special.startedAt && (t - special.startedAt) % special.every === 0) {
      const n = (t - special.startedAt) / special.every;
      if (n < special.cleaves && fight.cleaves.get(t)?.seq === "across") special.side = special.side === "left" ? "right" : "left";
      special.facing = facingFrom(fight, t, rules);
    }
  }
  if (special?.name === "blast" && !special.ball && special.endsAt === Infinity) notes.push("ball-not-seen");

  // What the player has earned and not yet spent: a maximum hit for a perfect prayer against a strike, a sure hit for a
  // cleave dodged to her side. Spent by his next attack on her: for the strike, one begun on its own tick too (OBS 9
  // public fights: 8 of 8 attacks begun on a perfectly prayed strike's tick hit their maximum, or the kill; the
  // simulator judges the strike after the player's attack, so gives it to the attack after).
  const attackedSince = (t) => fight.meAttacks.some((tick) => tick > t && tick <= at && fight.ticks.get(tick)?.target?.i === fight.index);
  let maxHitEarned = false;
  let sideDodged = false;
  for (const turn of fight.turns) {
    if (turn.turn !== "smite" || turn.t > at) continue;
    for (const after of turn.enraged ? rules.smite.strikesEnraged : [rules.smite.strikeTicks]) {
      const strike = turn.t + after;
      if (strike > at) continue;
      if (magicOn(fight.ticks.get(strike)?.prayers) && !magicOn(fight.ticks.get(strike - 1)?.prayers) && !attackedSince(strike - 1)) maxHitEarned = true;
    }
  }
  for (const turn of fight.turns) {
    if (turn.turn !== "sweep" || turn.t > at) continue;
    const cleaves = turn.enraged ? rules.sweep.cleavesEnraged : rules.sweep.cleaves;
    const every = turn.enraged ? rules.sweep.everyTicksEnraged : rules.sweep.everyTicks;
    let side = turn.side;
    let facing = facingFrom(fight, turn.t, rules);
    for (let n = 1; n <= cleaves; n++) {
      const c = turn.t + n * every;
      if (c > at) break;
      const there = fight.ticks.get(c);
      const hurt = there?.me && there.boss && rules.sweptBy(there.boss, facing, side)(there.me) && !rules.isUnder(there.boss, there.me);
      if (there?.me && there.boss && !hurt && rules.isBeside(there.boss, there.me, facing) && !attackedSince(c)) sideDodged = true;
      if (n < cleaves && fight.cleaves.get(c)?.seq === "across") side = side === "left" ? "right" : "left";
      facing = facingFrom(fight, c, rules);
    }
  }

  const phase = at < awakeAt ? "waking" : "fighting";
  if (nextAt <= at && phase === "fighting" && !(special && special.name !== "blast")) notes.push("turn-late");
  // The specials left of her round; none when a round is to begin (at the start, after the enrage, after the third),
  // which she draws herself, not beginning with the special she used last.
  const round = used.length === 0 || used.length >= rules.specials.length ? [] : rules.specials.filter((name) => !used.includes(name));
  let carried = null;
  if (special) {
    carried = { name: special.name, startedAt: rel(special.startedAt), endsAt: Number.isFinite(special.endsAt) ? rel(special.endsAt) : null };
    if (special.name === "blast") Object.assign(carried, { flight: special.flight, throwsLeft: special.throwsLeft, ball: special.ball && { tile: special.ball.tile, landsAt: rel(special.ball.landsAt) } });
    if (special.name === "sweep") {
      const done = Math.min(special.cleaves, Math.floor((at - special.startedAt) / special.every));
      Object.assign(carried, { side: special.side, facing: special.facing, cleaves: special.cleaves, every: special.every, done });
    }
    if (special.name === "smite") carried.strikes = special.strikes.map(rel);
  }
  return {
    at,
    notes,
    takeover: {
      begun: true,
      boss: { position: state.boss, hp },
      phase,
      wakeAt: rel(fight.wake ?? fight.fightStart - rules.awakeAfterTicks),
      awakeAt: rel(awakeAt),
      nextAt: rel(nextAt),
      standards,
      round,
      lastSpecial,
      enraged,
      special: carried,
      magicPrayedLastTick: magicOn(state.prayers),
      magicPrayedTwoTicksAgo: magicOn(fight.ticks.get(at - 1)?.prayers),
      maxHitEarned,
      sideDodged,
    },
  };
}

// The way she faces for a cleave decided on tick t (her draw, or the cleave before it): to the player as the tick
// began (where he stood at the end of the tick before), from her middle (encounter.js, quadrantOf).
function facingFrom(fight, t, rules) {
  const there = fight.ticks.get(t);
  const before = fight.ticks.get(t - 1);
  const me = before?.me ?? there?.me;
  return there?.boss && me ? rules.quadrantOf(there.boss, me) : "S";
}
