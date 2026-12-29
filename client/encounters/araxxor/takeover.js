// Araxxor's fight read back from a game recording (engine/gameRecording.js) at one of its ticks, for a run that
// takes it over there (engine/recordingTakeover.js): what the encounter needs to play on as the game stood.
// encounter.js restores it (AraxxorEncounter.restore) and hands this module its numbers (`rules`), so that this one
// imports nothing of it.
//
// Every tick here is the run's: the tick the run begins at is its tick 0, so a tick t of the recording is t - at.
// Tiles are the map square's (toLocal).
//
// What the recording shows and is read back (OBS, the lines of an Outside recording):
//   his attacks     his sequences (encounter.js's seqs): melee, magic, ranged, the three specials, the cleave; his
//                   enrage; his death
//   his hitpoints   the hitsplats on him (his own cut too), checked against his health bar
//   his clock       when he came up (his spawn's sequence; before the recording began, the first hatch less 21
//                   ticks, or his first attack less 6), his attacks since his last special (those before the
//                   recording began counted one every 6 ticks), when the next egg hatches
//   the eggs        the nine as they came up (their colours give the order and his special), each one's state, and
//                   the damage on those still whole
//   the araxytes    each one alive: its tile, hitpoints, when it hatched, when it next attacks
//   the acid        the pools (the game's object 54148), as they lie at the tick
//
// The game's dice are not in a recording, and what is in flight cannot be carried as the server had it, so a run
// that takes over while something is under way begins on the tick before it: his magic or ranged until it lands,
// his cleave until his cut, a special until its acid has all come (the drip, the spray, the ball until its blobs
// land), a Ruptura from the tick before its fuse until it is gone, an Acidic's death until its acid lies, his
// enrage until his body has changed. He takes it again; the araxyte does what the simulator has it do.
//
// Not carried: the drains on his Defence, the Aranea boots' cooldowns, a drip's pool owed from the last one.
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";

const key = ([x, y]) => x + "," + y;
const isNpc = (who, id) => who?.k === "npc" && who.id === id;

/** The kind a recording is a fight of: Araxxor's when it was recorded in his lair, or he is in it. */
export function araxxorKindOf(observation, asked, rules) {
  const named = [observation.header?.area, observation.header?.label].some((name) => /araxxor/i.test(String(name ?? "")));
  const seen = Object.values(observation.npcHistory).some((history) => history.id === rules.ids.boss);
  return named || seen ? rules.kind : null;
}

// What the recording says of the fight up to `tick`, in one pass over its lines. Araxxor of another NPC index is
// another fight (the player left and came back): what came before it is dropped, but for the eggs, which come up
// with him (on the tick before he is seen, or the same one) and are read by their tiles.
// (tools/check-recording-takeover.mjs reads the game's turns with it too.)
export function readAraxxorFight(recording, tick, rules, toLocal) {
  const eggIds = new Map(Object.entries(rules.ids.eggs).map(([type, id]) => [id, type]));
  const araxyteIds = new Map(Object.entries(rules.ids.araxytes).map(([type, id]) => [id, type]));
  const eggIndexOf = (tile) => rules.eggTiles.findIndex((egg) => key(egg) === key(tile));
  const turnOfSeq = new Map(Object.entries(rules.turnOfSeq).map(([seq, turn]) => [Number(seq), turn]));
  const ticks = new Map(); // tick -> { me, boss: { tile, bar, facing }, npcs: Map(npc index -> { tile, facing }) }
  const eggs = new Map(); // egg index (its place in the order) -> { npc, type, spawnTick, hits: [[tick, amount]], goneTick, died }
  const eggOf = (who) => {
    for (const egg of eggs.values()) if (who?.k === "npc" && egg.npc === who.i) return egg;
    return null;
  };
  let fight;
  let bossIndex = null;
  const reset = (t) => {
    fight = {
      start: t, spawnTick: null, turns: [], enrage: null, death: null, bossHits: [],
      araxytes: new Map(), // npc index -> { index, type, hatchTick, hits: [[tick, amount]], attacks: [tick], explodeTick, deathTick, goneTick }
      balls: new Map(), // npc index -> { spawnTick, goneTick }
      pools: [], // [tick, tile, present]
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
        if (eggIds.has(who?.id)) {
          const index = eggIndexOf(toLocal(line.tile));
          if (index >= 0) eggs.set(index, { npc: who.i, type: eggIds.get(who.id), spawnTick: t, hits: [], goneTick: null, died: false });
        } else if (araxyteIds.has(who?.id)) {
          fight.araxytes.set(who.i, { index: eggIndexOf(toLocal(line.tile)), type: araxyteIds.get(who.id), hatchTick: t, hits: [], attacks: [], explodeTick: null, deathTick: null, goneTick: null });
        } else if (who?.id === rules.ids.ball) fight.balls.set(who.i, { spawnTick: t, goneTick: null });
        else if (isNpc(who, rules.ids.boss) && line.init) {
          // Up as the recording begins, and in an attack: it began on that tick (its first frame), else the tick
          // before (OBS: in his melee 9 or 10 frames in, his next attack 6 ticks after the tick before, 3 of 3).
          const turn = turnOfSeq.get(line.a);
          if (turn && turn !== "spawn" && turn !== "death" && turn !== "enrage") fight.turns.push({ t: line.af > 0 ? t - 1 : t, turn });
        }
        break;
      case "npc_gone": {
        const egg = eggOf(who);
        if (egg) {
          egg.goneTick ??= t;
          if (line.dead) egg.died = true;
        }
        for (const map of [fight.araxytes, fight.balls]) if (map.has(who?.i)) map.get(who.i).goneTick ??= t;
        break;
      }
      case "death":
        if (isNpc(who, rules.ids.boss)) fight.death ??= t;
        else if (eggOf(who)) eggOf(who).died = true;
        else if (fight.araxytes.has(who?.i)) fight.araxytes.get(who.i).deathTick ??= t;
        break;
      case "anim":
        if (isNpc(who, rules.ids.boss)) {
          const turn = turnOfSeq.get(line.a);
          if (turn === "spawn") fight.spawnTick = t;
          else if (turn === "enrage") fight.enrage ??= t;
          else if (turn === "death") fight.death ??= t;
          else if (turn) fight.turns.push({ t, turn });
        } else if (fight.araxytes.has(who?.i)) {
          const araxyte = fight.araxytes.get(who.i);
          if (line.a === rules.seqs.acidicAttack || line.a === rules.seqs.mirrorbackAttack) araxyte.attacks.push(t);
          // The Ruptura's blast; the Acidic's death.
          if (line.a === rules.seqs.explode) {
            if (araxyte.type === "ruptura") araxyte.explodeTick ??= t;
            else araxyte.deathTick ??= t;
          }
          if (line.a === rules.seqs.mirrorbackDeath) araxyte.deathTick ??= t;
        }
        break;
      case "hit":
        if (isNpc(who, rules.ids.boss)) fight.bossHits.push([t, line.amount, line.type]);
        else if (line.type !== healHitsplatType) {
          const npc = eggOf(who) ?? fight.araxytes.get(who?.i);
          if (npc && who?.k === "npc") npc.hits.push([t, line.amount]);
        }
        break;
      case "obj":
      case "obj_gone":
        if (line.id === rules.ids.pool) fight.pools.push([t, toLocal({ x: line.x, y: line.y }), line.e === "obj"]);
        break;
      case "tick": {
        const state = { me: line.me?.tile ? toLocal(line.me.tile) : null, boss: null, npcs: new Map() };
        for (const npc of line.npcs ?? []) {
          if (isNpc(npc.who, rules.ids.boss)) {
            begin(npc.who.i, t);
            state.boss = { tile: toLocal(npc.tile), bar: npc.hp ?? null, facing: npc.o ?? null };
          } else if (npc.who?.k === "npc") state.npcs.set(npc.who.i, { tile: toLocal(npc.tile), facing: npc.o ?? null });
        }
        ticks.set(t, state);
        break;
      }
    }
  }
  // One a tick: the attack an NPC is in as the recording begins has its line on that tick too.
  fight.turns = fight.turns.sort((a, b) => a.t - b.t).filter((turn, n, all) => n === 0 || all[n - 1].t !== turn.t);
  // The eggs of this fight: those that came up with him, or after the last fight's were gone.
  const fightEggs = new Map([...eggs].filter(([, egg]) => egg.goneTick === null || egg.goneTick >= fight.start));
  // The hatches: an araxyte come up on an egg's tile, or an egg gone whole (it had taken more than an araxyte has:
  // its turn is lost). A destroyed egg passes its turn on.
  const hatches = [...fight.araxytes.values()].map((araxyte) => araxyte.hatchTick);
  for (const [index, egg] of fightEggs) {
    if (egg.goneTick !== null && !egg.died && ![...fight.araxytes.values()].some((araxyte) => araxyte.index === index)) hatches.push(egg.goneTick);
  }
  hatches.sort((a, b) => a - b);
  return { ...fight, eggs: fightEggs, hatches, bossIndex, ticks };
}

/** The encounter's options.takeover for the run that takes over at the observed tick, and the tick it begins at; see the header. */
export function readAraxxorTakeover(observation, { toLocal, recording }, rules) {
  const T = observation.tick;
  const fight = readAraxxorFight(recording, T, rules, toLocal);
  const notes = [];
  const lostBy = (t) => fight.bossHits.reduce((sum, [tick, amount, type]) => (tick <= t ? sum + (type === healHitsplatType ? -amount : amount) : sum), 0);
  // What he had lost before the recording began: nothing, unless his health bar says otherwise (a recording begun
  // in the middle of the fight); then the middle of what every bar of his since allows. The game's bar is
  // 1 + (width - 1) * hitpoints / most, rounded down (OBS: the araxytes', 479 of 479).
  let before = 0;
  let [least, most] = [0, Infinity];
  for (const [t, { boss }] of fight.ticks) {
    const [shown, width] = boss?.bar ?? [];
    if (t < fight.start || t > T || !(width > 1) || !(shown > 0)) continue;
    const low = shown >= width ? rules.maxHp : Math.ceil(((shown - 1) * rules.maxHp) / (width - 1));
    const high = shown >= width ? rules.maxHp : Math.ceil((shown * rules.maxHp) / (width - 1)) - 1;
    least = Math.max(least, rules.maxHp - lostBy(t) - high);
    most = Math.min(most, rules.maxHp - lostBy(t) - low);
  }
  if (least > 0 && least <= most) {
    before = Math.round((least + most) / 2);
    notes.push("boss-hitpoints-from-bar");
  }
  if (fight.death !== null || rules.maxHp - before - lostBy(T) <= 0) throw new RecordingError("boss-dead", { tick: T });
  if (fight.bossIndex === null || !fight.ticks.get(T)?.boss) throw new RecordingError("boss-not-seen", { tick: T });
  // The order the eggs hatch in: the three colours repeat (WIKI), so an egg gone before the recording began is of
  // the colour of the others in its place in the three.
  const typeAt = (index) => fight.eggs.get(index)?.type ?? [...fight.eggs].find(([other]) => other % 3 === index % 3)?.[1].type ?? null;
  const pattern = rules.eggTiles.map((_, index) => typeAt(index));
  if (pattern.includes(null)) throw new RecordingError("eggs-not-seen", { tick: T });
  const eggsWhole = fight.eggs.size === rules.eggTiles.length;

  // When he came up: his spawn's sequence; else, with every egg there as the recording began, his first hatch
  // less 21 ticks or his first attack less 6 (OBS: 14 recordings that began with him up, both so in each).
  // Otherwise his clock is guessed: before any attack, as the recordings that began with him up and still had it,
  // his first attack the tick after (OBS: 10 of 10).
  let spawnTick = fight.spawnTick;
  if (spawnTick === null) {
    if (eggsWhole && fight.hatches.length) spawnTick = fight.hatches[0] - rules.firstHatchTicks;
    else if (eggsWhole && fight.turns.length) spawnTick = fight.turns[0].t - rules.firstAttackTicks;
    else {
      spawnTick = (fight.turns[0]?.t ?? T + 1) - rules.firstAttackTicks;
      notes.push("boss-clock-guessed");
    }
  }

  // The tick the run begins at: before anything still under way. Each one may send it back further, until none does.
  const under = []; // [from, until, note]: a run that would begin in [from, until) begins at from - 1
  for (const { t, turn } of fight.turns) {
    const lasts = { magic: rules.distantHitTicks, ranged: rules.distantHitTicks, cleave: rules.cleaveTicks, drip: rules.dripTicks, spray: rules.sprayTicks, ball: rules.ballLandTicks }[turn];
    if (lasts) under.push([t, t + lasts, "attack-restarted"]);
  }
  for (const ball of fight.balls.values()) under.push([ball.spawnTick, (ball.goneTick ?? Infinity) + rules.ballGoneBlobTicks, "attack-restarted"]);
  for (const araxyte of fight.araxytes.values()) {
    if (araxyte.explodeTick !== null) under.push([araxyte.explodeTick - rules.rupturaFuseTicks, araxyte.explodeTick + rules.rupturaGoneTicks, "fuse-restarted"]);
    if (araxyte.type === "acidic" && araxyte.deathTick !== null) under.push([araxyte.deathTick, araxyte.deathTick + rules.acidicBurstTicks, "burst-restarted"]);
  }
  if (fight.enrage !== null) under.push([fight.enrage, fight.enrage + rules.enrageBodyTicks, "enrage-restarted"]);
  let at = T;
  for (let moved = true; moved; ) {
    moved = false;
    for (const [from, until, note] of under) {
      if (at >= from && at < until) {
        at = from - 1;
        moved = true;
        if (!notes.includes(note)) notes.push(note);
      }
    }
  }
  if (at < fight.start || !fight.ticks.get(at)?.boss) throw new RecordingError("boss-not-seen", { tick: at });
  const rel = (t) => (t === null || t === undefined ? null : t - at);
  const taken = (hits) => hits.reduce((sum, [t, amount]) => (t <= at ? sum + amount : sum), 0);
  const state = fight.ticks.get(at);
  const hp = rules.maxHp - before - lostBy(at);
  const bar = state.boss.bar;
  if (bar && Math.abs(1 + Math.floor(((bar[1] - 1) * hp) / rules.maxHp) - bar[0]) > 1) notes.push("boss-hitpoints-differ-from-bar");

  // His clock.
  const enraged = fight.enrage !== null && fight.enrage <= at;
  const turns = fight.turns.filter(({ t }) => t <= at);
  const calm = turns.filter(({ t }) => fight.enrage === null || t < fight.enrage);
  const lastSpecial = [...calm].reverse().find(({ turn }) => rules.specials.includes(turn)) ?? null;
  // His attacks before the recording began: one every 6 ticks from 6 after he came up (inferred: in his reach all along).
  const unseen = fight.spawnTick === null && calm.length ? Math.max(0, Math.floor((calm[0].t - (spawnTick + rules.firstAttackTicks)) / rules.attackTicks)) : 0;
  const sinceSpecial = lastSpecial ? calm.filter(({ t }) => t > lastSpecial.t).length : calm.length + unseen;
  const lastTurn = turns.at(-1) ?? null;
  // On it or past it, he attacks the first tick the player is in his reach.
  let nextAttackTick;
  if (enraged && (!lastTurn || lastTurn.t < fight.enrage)) nextAttackTick = fight.enrage + rules.enrageFirstAttackTicks;
  else if (lastTurn) nextAttackTick = lastTurn.t + (enraged ? rules.enragedAttackTicks : rules.attackTicks);
  else nextAttackTick = spawnTick + rules.firstAttackTicks;
  // The next hatch: 21 ticks after he came up, then every 42, every 38 after one that hatched with him enraged.
  const hatched = fight.hatches.filter((t) => t <= at);
  const lastHatch = hatched.at(-1) ?? null;
  const nextHatchTick = lastHatch === null ? spawnTick + rules.firstHatchTicks : lastHatch + (fight.enrage !== null && fight.enrage < lastHatch ? rules.enragedHatchTicks : rules.hatchTicks);

  // The eggs, in the order they hatch, and the araxytes alive.
  const araxytes = [];
  const eggs = pattern.map((type, index) => {
    const egg = fight.eggs.get(index);
    if (!egg) return { index, type, state: "hatched", damage: 0 }; // gone before the recording began
    if ([...fight.araxytes.values()].some((araxyte) => araxyte.index === index && araxyte.hatchTick <= at)) return { index, type, state: "hatched", damage: 0 };
    if (egg.goneTick !== null && egg.goneTick <= at) return { index, type, state: egg.died ? "destroyed" : "spoiled", damage: 0 };
    return { index, type, state: "egg", damage: taken(egg.hits) };
  });
  for (const [npcIndex, araxyte] of fight.araxytes) {
    if (araxyte.hatchTick > at || araxyte.index < 0) continue;
    const ended = [araxyte.deathTick, araxyte.goneTick, araxyte.explodeTick].some((t) => t !== null && t <= at);
    const seen = state.npcs.get(npcIndex);
    if (ended || !seen) continue;
    // Its hitpoints: an araxyte's, less what its egg had taken (WIKI), less the hits on it.
    const hp = rules.araxyteHp - taken(fight.eggs.get(araxyte.index)?.hits ?? []) - taken(araxyte.hits);
    if (hp <= 0) continue;
    const lastAttack = araxyte.attacks.filter((t) => t <= at).at(-1) ?? null;
    const first = araxyte.type === "acidic" ? rules.acidicFirstTicks : rules.araxyteWakeTicks;
    araxytes.push({
      index: araxyte.index, type: araxyte.type, position: seen.tile, facing: seen.facing, hp, hatchTick: rel(araxyte.hatchTick),
      nextActionTick: rel(lastAttack === null ? araxyte.hatchTick + first : lastAttack + rules.attackTicks), lastAttackTick: rel(lastAttack),
    });
  }

  // The acid as it lies.
  const pools = new Map();
  for (const [t, tile, present] of fight.pools) {
    if (t > at) break;
    if (present) pools.set(key(tile), tile);
    else pools.delete(key(tile));
  }

  return {
    at,
    notes,
    takeover: {
      boss: { position: state.boss.tile, hp, facing: state.boss.facing, lastAttackTick: rel(lastTurn?.t) },
      spawned: spawnTick <= at,
      spawnTick: rel(spawnTick),
      attacks: calm.length + unseen,
      sinceSpecial,
      nextAttackTick: rel(nextAttackTick),
      nextHatchTick: rel(nextHatchTick),
      enraged,
      enragedBody: enraged && at >= fight.enrage + rules.enrageBodyTicks,
      pattern,
      eggs,
      araxytes,
      pools: [...pools.values()],
      playerTrail: [fight.ticks.get(at - 1)?.me ?? state.me, state.me],
    },
  };
}
