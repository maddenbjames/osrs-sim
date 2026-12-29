// Yama's whole fight (YamaFullEncounter.js) read back from a game recording (engine/gameRecording.js) at one of its
// ticks, for a run that takes it over there (engine/recordingTakeover.js): what the encounter needs to play on as the
// game stood. YamaFullEncounter.restore puts it back.
//
// Every tick here is the run's: the recording's tick T is the run's tick 0, so a tick t of the recording is t - T.
// Tiles are the map square's (toLocal), an NPC's its south-west one. The second player's room of the Judge (50 tiles
// east, duoRoomOffsetX) is the first's here: the run is the recording's player alone.
//
// What the recording shows and is read back (OBS: Outside's recordings, revision 243, 35 duo kills):
//   where the fight is  the throne's sequence (a tick after the challenge), his arrival, "Begone" and its like, each
//                   Judge's arrival and death, the players' return to the arena (the first of the two sets the next
//                   phase's clock), his death
//   his slots       in phases 1 and 2, a slot every 8 ticks from the first; what each was (his melee, a magic or
//                   ranged attack by its spot, a special by its sequence and spot, the flares' snap) tells where his
//                   plan is (fullFightData.js, createSlotPlan), and the encounter plays the plan on from there. A
//                   magic or ranged attack still to land, a special under way, the flares to come
//   the glyphs      each one's object: lit, taken, dark; when it is lit again; the immunity of the one taken last
//                   ("You absorb", or "You gain" when the other player took it)
//   the hazards     each streak by its fires (its row, its edge, its way); the waves by their lines; the flares, the
//                   meteor; the burn of a fire special that landed; the hold of a stomp or a streak
//   the Judge       where he stands, his hitpoints (his health bar: a duo's two Judges share 400), his prayers by his
//                   head icon, his attacks so far and the last one's kind; his spells, by tile; his fireballs in the
//                   air; the cavern's shake to come
//   phase 3         his clock (his first beat, from his first act after the return), the magic and ranged attacks so
//                   far (they alternate), one still to land, the fireballs of the bursts under way (where and how
//                   each falls), the flares
//   his hitpoints   the hitsplats on him; before the recording began, from his health bar
//
// A run never begins on a tick that decides what the recording does not show yet: on one of phase 3's beats, or as a
// flare goes off, it begins on the tick before; from "Begone" until the Judge, on the tick before "Begone". Where the
// slot that comes next is a flare's or a special's is drawn as the encounter draws it, unless the recording has told.
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";
import { getWeaponCategoryDefinition } from "../../data/weaponCategories.js";
import { voidFlareSpawnTiles, getYamaAttackKind } from "./constants.js";
import { defaultYamaAttackPattern } from "./contracts.js";
import {
  npcTypeIds, glyphSpots, slotTicks, autoWindupTicks, earlyFight, meteor, earlyFlares, waves, judgeTiming, cavernShake,
  judgeDeath, transitionTeleportTicks, lineToArrivalTicks, arrivalToEmptyThroneTicks, arrivalToGlyphsTicks,
  glyphProtectionTicks, glyphRelightTicks, p1Burn, shadowStomp, streakHit, yamaClips, throneClips, spots,
  duoRoomOffsetX, judgeRiseTicks, phaseEndHp, judgeFireball,
} from "./fullFightData.js";

// What the recording names that the encounter does not (OBS, the recordings above; CACHE where said).
export const yamaRecording = {
  ids: { yama: 14176, flare: 14179, ...npcTypeIds },
  seqs: {
    melee: 12146, // OBS: his melee; the scene's "secondary" clip (rendering.js)
    auto: 12144, // OBS: a magic or ranged attack (with its spot), the flares' snap and phase 3's (without)
    ...yamaClips,
    death: 12161,
    throneChallenge: throneClips.challenge,
    judgeAttack: 69, // OBS: every attack of the Judge's, spells or fireball
    judgeDeath: 9042,
    flareDeath: 12134, // CACHE (voidFlares.js)
    flareBlast: 12136,
  },
  // OBS: his spot as he casts: 3246 his magic (fire), 3243 his ranged (shadow) (spotAnimIds.js, VFX_NPC_YAMA_MAGIC_*)
  autoSpots: { 3246: "magic", 3243: "range" },
  specialSpots: { [spots.p1FireCast]: "fire", [spots.p1ShadowCast]: "shadow", [spots.stompCast]: "shadow", [spots.meteorCast]: "fire" },
  // OBS: the objects on a glyph's centre: lit (56335 shadow, 56336 fire), taken (56338, 56339) for a tick, dark 56337
  glyphObjects: { 56335: ["lit", "shadow"], 56336: ["lit", "fire"], 56338: ["taken", "shadow"], 56339: ["taken", "fire"], 56337: ["dark", null] },
  gfx: { streak: spots.streak, waveR: 3265, waveL: 3266, fireball: 3262 }, // OBS: 3262 each fireball's three tiles as it starts
  judgeFireball: spots.judgeFireball, // the projectile
  teleport: spots.playerTeleport,
  judgeHeadMagic: 6, // OBS: the Judge's head icon (sprite 440): 7 ranged and melee, 6 ranged and magic
  // OBS: a flare of shadow is the one drawn with other models (17003, 17006, 17009); phase 3's are all of shadow
  shadowFlareModels: 17003,
  messages: {
    absorb: /You (?:absorb|gain) a Glyph of (Fire|Shadow)/,
    alight: "You have been set alight!",
    binds: "Yama briefly binds you!",
    seared: "You've been seared to the ground!",
    atYou: "Yama conjures a fire-based attack at you.",
    contract: /The Contract of (.+?) burns up/,
  },
  cyclesPerTick: 30,
};

const R = yamaRecording;
const key = ([x, y]) => x + "," + y;
const isNpc = (who, id) => who?.k === "npc" && who.id === id;
const lostOf = (hits, t) => hits.reduce((sum, [tick, amount, type]) => (tick <= t ? sum + (type === healHitsplatType ? -amount : amount) : sum), 0);
// The game's health bar: 1 + (width - 1) * hitpoints / most, rounded down (OBS: Araxxor's araxytes, 479 of 479).
const barOf = (hp, maxHp, width) => (hp <= 0 ? 0 : 1 + Math.floor(((width - 1) * hp) / maxHp));
// The middle of the hitpoints a bar allows.
const hpOfBar = ([shown, width], maxHp) => (shown >= width ? maxHp : shown <= 0 ? 0 : Math.round(((shown - 0.5) * maxHp) / (width - 1)));
const elementOf = (text) => (/fire/i.test(text) ? "fire" : "shadow");
const pattern = defaultYamaAttackPattern;
const maxHp = 2500; // YamaEncounter.js, resolveEncounterConfig: the boss's maxHp
const p3Flares = { chargeTicks: 25, hp: 71 }; // the same: phase 3's flares (OBS: off 25 ticks after they come, 3 of 3)
// The slot that sees his hitpoints under 67 % of them (phase 1) or 34 % (phase 2) is an ordinary one; he says "Begone" on
// the next (OBS: 53 transitions in the public kills; 4 went on from 1668 to 1674 and 3 from 835 to 838, none from 1678
// or 850). The encounter's marks are two thirds and a third (phaseEndHp): a run plays on by them.
const pastMarkSeen = (hp, phase) => hp * 100 < maxHp * (phase === "p1" ? 67 : 34);

/** Whether a recording is a fight of Yama's: his name in it, or he is in it. */
export function isYamaRecording(observation) {
  const named = [observation.header?.area, observation.header?.label].some((name) => /yama/i.test(String(name ?? "")));
  return named || Object.values(observation.npcHistory).some((history) => history.id === R.ids.yama);
}

// The second room of the Judge is the first's (the run is one player's).
const intoFirstRoom = (tile) => (tile && tile[0] >= duoRoomOffsetX ? [tile[0] - duoRoomOffsetX, tile[1]] : tile);

// What the recording says of the fight up to `upTo`, in one pass over its lines (tools/check-recording-takeover.mjs
// reads the game's turns with it too).
export function readYamaFight(recording, upTo, toLocal) {
  const ticksTo = (line, cycle) => Math.round((cycle - line.c) / R.cyclesPerTick);
  const tileOf = (where) => (where ? toLocal(where.tile ?? { x: where.x, y: where.y }) : null);
  const fight = {
    contract: null,
    yamaIndex: null,
    seenFrom: null, // the first tick he was in sight (his arrival, or the recording's start)
    arrival: null,
    throneSeq: null,
    death: null,
    anims: new Map(), // tick -> his sequences that tick
    spots: new Map(), // tick -> his spots that tick
    says: [],
    begones: [],
    judges: [], // { index, spawn, death, attacks: [[t, kind]] }
    teleports: [], // [t, who, tile]: the spot of a teleport on a player (to the Judge, or back)
    glyphs: new Map(), // centre -> [[t, state, element]]
    absorbed: [], // [t, element]
    alight: [],
    binds: [],
    seared: [],
    targetedMe: [],
    streakFires: [], // [t, x, y]
    waveLines: [], // [sent, line]
    fireballTiles: new Map(), // tick -> [[tile, delay]]
    flares: new Map(), // index -> { spawn, tile, gone, shadow, dead, lost }
    meteors: [], // { spawn, tile, gone }
    spells: new Map(), // index -> { spawn, gone }
    judgeFireballs: [], // { t, tile, lands }
    bossHits: [],
    judgeHits: [],
    meOnYama: [], // ticks the player targets him
    ticks: new Map(), // tick -> { me, yama: { tile, bar, facing }, judge: { tile, bar, head }, flares: Map, spells: Map, players }
  };
  const push = (map, t, value) => (map.get(t) ?? map.set(t, []).get(t)).push(value);
  for (const line of recording.lines) {
    if (line.t > upTo) break;
    const t = line.t;
    const who = line.who;
    switch (line.e) {
      case "npc_spawn":
        if (isNpc(who, R.ids.yama)) {
          fight.yamaIndex = who.i;
          fight.seenFrom ??= t;
          if (!line.init) fight.arrival = t;
        } else if (isNpc(who, R.ids.judge)) fight.judges.push({ index: who.i, spawn: t, death: null, attacks: [] });
        else if (isNpc(who, R.ids.fireSpell)) fight.spells.set(who.i, { spawn: t, gone: null });
        else if (isNpc(who, R.ids.meteor)) fight.meteors.push({ index: who.i, spawn: t, tile: tileOf(line), gone: null });
        else if (isNpc(who, R.ids.flare)) {
          fight.flares.set(who.i, { spawn: t, tile: tileOf(line), gone: null, dead: false, lost: 0, shadow: (line.overrides?.models ?? []).includes(R.shadowFlareModels) });
        }
        break;
      case "npc_gone":
        if (isNpc(who, R.ids.fireSpell) && fight.spells.has(who.i)) fight.spells.get(who.i).gone = t;
        else if (isNpc(who, R.ids.flare) && fight.flares.has(who.i)) Object.assign(fight.flares.get(who.i), { gone: t, dead: !!line.dead || fight.flares.get(who.i).dead });
        else if (isNpc(who, R.ids.meteor)) {
          const found = fight.meteors.find((m) => m.index === who.i && m.gone === null);
          if (found) found.gone = t;
        }
        break;
      case "anim":
        if (isNpc(who, R.ids.yama) && who.i === fight.yamaIndex) push(fight.anims, t, line.a);
        else if (isNpc(who, R.ids.judge)) {
          const judge = fight.judges.find((j) => j.index === who.i);
          if (judge && line.a === R.seqs.judgeAttack) judge.attacks.push([t, "spells"]);
          if (judge && line.a === R.seqs.judgeDeath) judge.death ??= t;
        } else if (isNpc(who, R.ids.throneYama) && line.a === R.seqs.throneChallenge) fight.throneSeq ??= t;
        else if (isNpc(who, R.ids.flare) && fight.flares.has(who.i) && line.a === R.seqs.flareDeath) fight.flares.get(who.i).dead = true;
        break;
      case "spot":
        if (isNpc(who, R.ids.yama) && who.i === fight.yamaIndex) for (const spot of line.spot ?? []) push(fight.spots, t, spot.id);
        else if ((who?.k === "me" || who?.k === "player") && (line.spot ?? []).some((spot) => spot.id === R.teleport)) fight.teleports.push([t, who.k]);
        break;
      case "say":
        if (isNpc(who, R.ids.yama)) fight.says.push([t, line.text]);
        break;
      case "death":
        if (isNpc(who, R.ids.yama) && who.i === fight.yamaIndex) fight.death ??= t;
        break;
      case "obj": {
        const state = R.glyphObjects[line.id];
        if (state) push(fight.glyphs, key(tileOf(line)), [t, ...state]);
        break;
      }
      case "chat": {
        const text = (line.text ?? "").replace(/@[a-z_]+@/g, "");
        const absorbed = R.messages.absorb.exec(text);
        if (absorbed) fight.absorbed.push([t, elementOf(absorbed[1])]);
        else if (text === R.messages.alight) fight.alight.push(t);
        else if (text === R.messages.binds) fight.binds.push(t);
        else if (text === R.messages.seared) fight.seared.push(t);
        else if (text === R.messages.atYou) fight.targetedMe.push(t);
        const contract = R.messages.contract.exec(text);
        if (contract) fight.contract = contract[1];
        break;
      }
      case "gfx":
        if (line.id === R.gfx.streak) {
          const [x, y] = tileOf(line);
          fight.streakFires.push([t, x, y]);
        } else if (line.id === R.gfx.waveL || line.id === R.gfx.waveR) {
          if (fight.waveLines.at(-1)?.[0] !== t) fight.waveLines.push([t, line.id === R.gfx.waveL ? "L" : "R"]);
        } else if (line.id === R.gfx.fireball) push(fight.fireballTiles, t, [tileOf(line), ticksTo(line, line.start) > 0 ? 1 : 0]);
        break;
      case "proj":
        if (line.id === R.judgeFireball && line.target) {
          fight.judgeFireballs.push({ t, tile: intoFirstRoom(toLocal(line.target)), lands: t + ticksTo(line, line.endCycle) });
          const judge = fight.judges.at(-1);
          const last = judge?.attacks.at(-1);
          if (last?.[0] === t) last[1] = "fireball";
        }
        break;
      case "hit":
        if (isNpc(who, R.ids.yama) && who.i === fight.yamaIndex) fight.bossHits.push([t, line.amount, line.type]);
        else if (isNpc(who, R.ids.flare) && fight.flares.has(who.i)) fight.flares.get(who.i).lost += line.type === healHitsplatType ? 0 : line.amount;
        break;
      case "target":
        if (who?.k === "me" && isNpc(line.at, R.ids.yama)) fight.meOnYama.push(t);
        break;
      case "tick": {
        const state = { me: tileOf(line.me), yama: null, judge: null, flares: new Map(), spells: new Map(), players: [] };
        for (const npc of line.npcs ?? []) {
          const id = npc.who?.id;
          if (id === R.ids.yama && npc.who.i === fight.yamaIndex) state.yama = { tile: tileOf(npc), bar: npc.hp ?? null, facing: npc.o ?? 0 };
          else if (id === R.ids.judge) state.judge = { index: npc.who.i, tile: intoFirstRoom(tileOf(npc)), bar: npc.hp ?? null, head: npc.head?.[0]?.[1] ?? null };
          else if (id === R.ids.flare) state.flares.set(npc.who.i, { tile: tileOf(npc), bar: npc.hp ?? null });
          else if (id === R.ids.fireSpell) state.spells.set(npc.who.i, intoFirstRoom(tileOf(npc)));
        }
        fight.ticks.set(t, state);
        break;
      }
    }
  }
  for (const [t, anims] of fight.anims) if (anims.includes(yamaClips.begone)) fight.begones.push(t);
  return fight;
}

// --- Where the fight is --------------------------------------------------------
// His acts (a slot's or a beat's: a melee, a magic or ranged attack, a snap, a special).
const actsAt = (fight, t) => (fight.anims.get(t) ?? []).some((a) => a === R.seqs.melee || a === R.seqs.auto || a === yamaClips.p1special || a === yamaClips.p2special);
function firstActAfter(fight, t, until) {
  for (let tick = t + 1; tick <= until; tick++) if (actsAt(fight, tick)) return tick;
  return null;
}
// The Judge's visits up to T, numbered (1, 2): "Begone" before each (6 ticks), his death, the return of the first of
// the players to come back. A recording begun after the first visit numbers from his hitpoints at its "Begone".
function visitsOf(fight, T) {
  const visits = fight.judges
    .filter((judge) => judge.spawn <= T)
    .map((judge) => {
      const back = judge.death === null ? null : fight.teleports.map(([t]) => t).filter((t) => t > judge.death && t <= T).sort((a, b) => a - b)[0] ?? null;
      const begone = fight.begones.find((b) => b <= judge.spawn && b >= judge.spawn - transitionTeleportTicks - 1) ?? judge.spawn - transitionTeleportTicks;
      return { ...judge, begone, back };
    });
  const marks = phaseEndHp(maxHp);
  const firstIsSecond = visits.length > 0 && fight.arrival === null && bossHpAt(fight, visits[0].begone) <= Math.round((marks.p1 + marks.p2) / 2);
  visits.forEach((visit, i) => (visit.no = i + 1 + (firstIsSecond ? 1 : 0)));
  return { visits, firstIsSecond };
}
// Phase 3's clock: the players' return after the second Judge, and his first beat. A beat is told by his first act
// after the return (a tick after its beat: an attack, or the snap of a burst) or the first fireball (3 ticks after its
// beat), whichever is first; his first beat is the one of its clock nearest the encounter's (5 ticks after the
// return, startPhase3). Before either, the encounter's.
function phase3Clock(fight, T) {
  const visit = visitsOf(fight, T).visits.find((v) => v.no === 2 && v.back !== null);
  if (!visit) return null;
  return { visit, back: visit.back, ...phase3BeatStart(fight, visit.back, T) };
}
function phase3BeatStart(fight, back, T) {
  const expected = back + judgeDeath.firstSlotTicks - judgeDeath.returnTicks - 1;
  const act = firstActAfter(fight, back, T);
  const fireball = [...fight.fireballTiles.keys()].filter((t) => t > back && t <= T).sort((a, b) => a - b)[0];
  const beats = [act === null ? null : act - 1, fireball === undefined ? null : fireball - 3].filter((beat) => beat !== null);
  if (beats.length === 0) return { beatStart: expected, seen: false };
  const beat = Math.min(...beats);
  return { beatStart: beat - pattern.beatIntervalTicks * Math.round((beat - expected) / pattern.beatIntervalTicks), seen: true };
}

// --- Phases 1 and 2 ---------------------------------------------------------------
const slotKindOf = (fight, t) => {
  const anims = fight.anims.get(t) ?? [];
  const spotsThen = fight.spots.get(t) ?? [];
  if (anims.includes(yamaClips.p1special) || anims.includes(yamaClips.p2special)) {
    const element = spotsThen.map((id) => R.specialSpots[id]).find(Boolean) ?? null;
    return { kind: "special", element };
  }
  if (anims.includes(R.seqs.melee)) return { kind: "auto", melee: true };
  if (anims.includes(R.seqs.auto)) {
    const style = spotsThen.map((id) => R.autoSpots[id]).find(Boolean) ?? null;
    return style ? { kind: "auto", style } : { kind: "flares" };
  }
  if (anims.includes(yamaClips.begone)) return { kind: "begone" };
  return { kind: "unseen" };
};

// The plan's blocks as the encounter makes them (fullFightData.js, createSlotPlan and nextSlotBlock), for one draw of
// when the flares come; the kinds of its first `count` slots.
function planKinds(majority, flareBefore, count) {
  const styleOf = (element) => (element === "shadow" ? "range" : "magic");
  const other = (element) => (element === "shadow" ? "fire" : "shadow");
  const kinds = [{ kind: "auto", style: styleOf(other(majority)) }];
  let element = majority;
  let shadowSpecials = 0;
  let flaresDone = false;
  while (kinds.length < count) {
    if (element === "shadow" && !flaresDone && shadowSpecials + 1 === flareBefore) {
      flaresDone = true;
      kinds.push({ kind: "flares" }, ...Array.from({ length: earlyFight.blockAutos }, () => ({ kind: "auto", style: "magic" })));
      continue;
    }
    if (element === "shadow") shadowSpecials += 1;
    kinds.push({ kind: "special", element }, ...Array.from({ length: earlyFight.blockAutos }, () => ({ kind: "auto", style: styleOf(element) })));
    element = other(element);
  }
  return kinds.slice(0, count);
}
// Whether what was seen fits a plan's slots: a special where the plan has one, of its element; the flares where it has
// them; an attack where it has one (a melee for any; magic or ranged of its style).
const fits = (seen, planned) =>
  seen.kind === "unseen" ||
  (seen.kind === planned.kind && (seen.kind !== "special" || seen.element === null || seen.element === planned.element) && (seen.kind !== "auto" || seen.melee || !seen.style || seen.style === planned.style));

// One of the first two phases at T: its slots so far (seen), and what the plan has made of them: how many it had
// taken before the recording began (`before`, where it began in the phase), when its flares come (null: either).
function readSlots(fight, { first, majority, T, unknownStart }) {
  const seen = [];
  for (let s = first; s <= T; s += slotTicks) seen.push(slotKindOf(fight, s));
  // When the flares come: before the 1st or 2nd shadow special (shadow first: the 2nd or 3rd).
  const lowest = majority === "shadow" ? 2 : 1;
  const fittingAt = (before) => [lowest, lowest + 1].filter((flareBefore) => planKinds(majority, flareBefore, before + seen.length).slice(before).every((planned, i) => fits(seen[i], planned)));
  let before = 0;
  if (unknownStart) while (before < 40 && fittingAt(before).length === 0) before++;
  const fitting = fittingAt(before);
  return { seen, before: fitting.length ? before : 0, flareBefore: fitting.length === 1 ? fitting[0] : null, matches: fitting.length > 0 };
}

// The majority's element: the glyphs' colours where the recording has seen them lit (three of the majority's on its
// spots), else the first special's of a phase (the plan's first block is the majority's).
function majorityOf(fight, T) {
  for (const [centre, changes] of fight.glyphs) {
    const spot = glyphSpots.find(({ tile }) => key([tile[0] + 1, tile[1] + 1]) === centre);
    const lit = changes.find(([t, state]) => t <= T && state === "lit");
    if (spot && lit) return spot.majority ? lit[2] : lit[2] === "fire" ? "shadow" : "fire";
  }
  return null;
}

// Each glyph (glyphSpots' order) as the encounter keeps it: lit, taken a tick ago ("fade"), or dark; when one taken
// in this phase is lit again (96 ticks after; the encounter's beginTransition stops that).
function glyphsAt(fight, T, phaseStart) {
  return glyphSpots.map(({ tile }) => {
    const changes = (fight.glyphs.get(key([tile[0] + 1, tile[1] + 1])) ?? []).filter(([t]) => t <= T);
    const last = changes.at(-1);
    if (!last) return { state: "dark", changedTick: 0, relightTick: null };
    const taken = changes.filter(([t, state]) => state === "taken" && t >= phaseStart).at(-1);
    const relightTick = taken ? taken[0] + glyphRelightTicks - T : null;
    const [t, state] = last;
    if (state === "lit") return { state: "lit", changedTick: t - T, relightTick: null };
    return { state: state === "taken" ? "fade" : "dark", changedTick: t - T, relightTick };
  });
}

// The streaks under way: each one's start (its fire on its row's edge), its row, its edge and its way.
function streaksAt(fight, T) {
  const streaks = [];
  const tileAt = (streak, t) => {
    const step = t - streak.startTick;
    if (step < 3) return [streak.from];
    if (step === 3) return [streak.from + streak.direction];
    return [streak.from + streak.direction * 2 * (step - 3), streak.from + streak.direction * (2 * (step - 3) + 1)];
  };
  for (const [t, x, y] of fight.streakFires) {
    if (t > T || t < T - 40) continue;
    const owner = streaks.find((streak) => streak.y === y && t - streak.startTick <= 40 && (tileAt(streak, t).includes(x) || (t - streak.startTick === 3 && Math.abs(x - streak.from) === 1)));
    if (owner) {
      if (t - owner.startTick === 3) owner.direction = Math.sign(x - owner.from);
      continue;
    }
    // inferred: a streak starts on its row's edge and crosses to the other (the arena's middle is x 31).
    streaks.push({ startTick: t, y, from: x, direction: x < 31 ? 1 : -1 });
  }
  return streaks.map((streak) => ({ startTick: streak.startTick - T, y: streak.y, from: streak.from, direction: streak.direction }));
}

// --- The takeover ------------------------------------------------------------------
/**
 * The run that takes over a recording of Yama's fight at the observation's tick (YamaFullEncounter.restore). Returns
 * { takeover, notes, at?, placePlayer }; throws RecordingError "boss-dead", "contract-not-supported",
 * "slots-not-yet-seen".
 */
export function readYamaTakeover(observation, { toLocal, recording }) {
  const asked = observation.tick;
  let T = asked;
  let fight = readYamaFight(recording, T, toLocal);
  if (fight.contract) throw new RecordingError("contract-not-supported", { contract: fight.contract });
  if (fight.death !== null) throw new RecordingError("boss-dead", { tick: T });
  // A tick that decides what the recording does not show yet: the run begins on the tick before.
  const before = backUp(fight, T);
  if (before !== T) {
    T = before;
    fight = readYamaFight(recording, T, toLocal);
  }
  const takeover = readAt(fight, T, observation);
  return { takeover: takeover.state, notes: takeover.notes, ...(T !== asked ? { at: T } : {}), placePlayer: intoFirstRoom };
}

// The tick a run taken over at T begins on: T, or the tick before (above).
function backUp(fight, T) {
  const { visits } = visitsOf(fight, T);
  const begone = fight.begones.filter((b) => b <= T).at(-1);
  // From "Begone" until the Judge stands there: the tick before "Begone", the slot that says it to come.
  if (begone !== undefined && !visits.some((visit) => visit.spawn > begone)) return begone - 1;
  const p3 = phase3Clock(fight, T);
  if (p3 && T >= p3.beatStart && (T - p3.beatStart) % pattern.beatIntervalTicks === 0) return T - 1;
  // A flare goes off: its blast is the server's roll.
  for (const flare of fight.flares.values()) {
    const charge = p3 && flare.spawn >= p3.back ? p3Flares.chargeTicks : earlyFlares.chargeTicks;
    if (!flare.dead && flare.spawn + charge === T) return T - 1;
  }
  return T;
}

function readAt(fight, T, observation) {
  const notes = [];
  const rel = (t) => (t === null || t === undefined ? null : t - T);
  const majority = majorityOf(fight, T);
  const base = {
    majority, // null until the glyphs are lit: the run's own
    boss: null,
    flamesLit: fight.throneSeq !== null && fight.throneSeq <= T,
    clockStartTick: null,
    pending: [],
    glyphs: glyphSpots.map(() => ({ state: "dark", changedTick: 0, relightTick: null })),
    protection: { shadow: 0, fire: 0 },
    rootedUntil: 0,
    runOffUntil: 0,
    side: null,
  };
  // Before he is there: the throne, or the challenge made (the throne's sequence a tick after it, he comes 3 after).
  if (fight.yamaIndex === null) {
    if (fight.throneSeq === null) return { state: { ...base, phase: "throne" }, notes };
    const line = fight.throneSeq - 1;
    return { state: { ...base, phase: "rising", pending: [{ tick: rel(line + lineToArrivalTicks), type: "arrive" }] }, notes };
  }
  if (majority === null) notes.push("glyphs-not-yet-seen");
  if (fight.arrival !== null) {
    const emptyThrone = fight.arrival + arrivalToEmptyThroneTicks;
    if (emptyThrone <= T) base.clockStartTick = rel(emptyThrone);
    else base.pending.push({ tick: rel(emptyThrone), type: "emptyThrone" });
  }
  const seen = lastYama(fight, T);
  if (!seen) throw new RecordingError("boss-not-seen", { tick: T });
  const hp = bossHp(fight, T, notes);
  const { visits, firstIsSecond } = visitsOf(fight, T);
  const visit = visits.at(-1) ?? null;
  const common = { ...base, boss: { position: [...seen.tile], hp, facing: seen.facing }, protection: protectionAt(fight, T), ...rootedAt(fight, T), side: sideOf(fight, visits) };
  // After the second Judge: phase 3. A visit, or what follows the Judge's death until the return.
  if (visit && visit.back !== null && visit.no === 2) return phase3At(fight, T, common, visit, notes);
  if (visit && visit.back === null) return judgeAt(fight, T, common, visit, notes);
  // Phase 1 (no visit yet) or 2 (after the first), from his arrival or the return. A recording begun with him there
  // and before any visit: phase 2 where it has his phase-2 special, else phase 1 (OBS: the 7 such, all in phase 1).
  const p2Seen = [...fight.anims.values()].some((anims) => anims.includes(yamaClips.p2special));
  const phase = visit || firstIsSecond || (fight.arrival === null && p2Seen) ? "p2" : "p1";
  const start = phase === "p1" ? fight.arrival : visit?.back ?? null;
  // His first slot: his first act after the phase began; before it, the encounter's (8 ticks after his arrival, 6
  // after the return). A recording begun in the phase: its first act seen, and as many slots before it as the plan
  // needs to fit what is seen (the fewest).
  let first = firstActAfter(fight, start ?? -1, T);
  if (first === null && start === null) throw new RecordingError("slots-not-yet-seen", { tick: T });
  first ??= phase === "p1" ? start + slotTicks : start + judgeDeath.firstSlotTicks - judgeDeath.returnTicks;
  const slots = readSlots(fight, { first, majority: majority ?? "fire", T, unknownStart: start === null });
  if (!slots.matches) notes.push("slots-differ-from-plan");
  if (slots.before > 0) notes.push("slots-before-recording-guessed");
  // The glyphs light 5 ticks after his arrival, 3 after the return.
  const lightTick = start === null ? null : phase === "p1" ? start + arrivalToGlyphsTicks : start + judgeDeath.glyphTicks - judgeDeath.returnTicks;
  const glyphs = glyphsAt(fight, T, start ?? 0);
  const pending = [...base.pending];
  if (lightTick !== null && lightTick > T) pending.push({ tick: rel(lightTick), type: "glyphsLight" });
  // The mark: the last slot taken saw his hitpoints at it or under (he goes on the next one).
  const lastSlot = slots.seen.length > 0 ? first + (slots.seen.length - 1) * slotTicks : null;
  const pastMark = lastSlot !== null && pastMarkSeen(bossHpAt(fight, lastSlot), phase);
  // What his slots began that is still to come.
  let windup = null;
  slots.seen.forEach((slot, i) => {
    const s = first + i * slotTicks;
    if (slot.kind === "auto" && slot.style && s + autoWindupTicks > T) windup = { style: slot.style, attackKind: getYamaAttackKind(slot.style), releaseTick: rel(s + autoWindupTicks) };
    if (slot.kind === "special") pending.push(...specialPending(fight, s, slot.element, phase, T));
    if (slot.kind === "flares" && s + earlyFlares.spawnTicks > T) pending.push({ tick: rel(s + earlyFlares.spawnTicks), type: "flares" });
  });
  // A burn: a hit every 4 ticks from "You have been set alight!", 5 in all.
  const burn = fight.alight.filter((t) => t >= T - p1Burn.intervalTicks * (p1Burn.hits - 1) && t <= T).at(-1);
  if (burn !== undefined) {
    const done = Math.floor((T - burn) / p1Burn.intervalTicks) + 1;
    if (done < p1Burn.hits) pending.push({ tick: rel(burn + done * p1Burn.intervalTicks), type: "burn", left: p1Burn.hits - done });
  }
  const meteorNow = fight.meteors.find((m) => m.spawn <= T && (m.gone === null || m.gone > T));
  return {
    state: {
      ...common,
      phase,
      glyphs,
      pending,
      slots: { first: rel(first - slots.before * slotTicks), taken: slots.before + slots.seen.length, flareBefore: slots.flareBefore, pastMark },
      windup,
      lastPlayerStyle: fight.meOnYama.some((t) => t >= (start ?? 0) && t <= T) ? weaponStyle(observation) : null,
      streaks: streaksAt(fight, T),
      // The waves' lines of this phase: when each was sent and its side (OBS: all of a wave's at once, 6 ticks after
      // the encounter sets them); the restore gives the encounter's last "waves" its first line.
      waves: fight.waveLines.filter(([sent]) => sent >= (start ?? 0) && sent <= T).map(([sent, line]) => [rel(sent), line]),
      flares: flaresAt(fight, T, start ?? 0, earlyFlares),
      meteor: meteorNow ? { position: [...meteorNow.tile] } : null,
    },
    notes,
  };
}

// The side of a duo the recording's player is (fireballBursts.js, fireballAnglesByDuoSide): phase 3's bursts by the
// angle of their middle fireball, or his room of the Judge (OBS: the second player's, 50 tiles east, saw "diagonal-alt"
// in every burst). Null where neither is seen yet: the run's own.
function sideOf(fight, visits) {
  for (const start of fight.fireballTiles.keys()) {
    const { angle } = fireballAt(fight, start);
    if (angle === "diagonal") return "player1";
    if (angle === "diagonal-alt") return "player2";
  }
  for (const visit of visits)
    for (let t = visit.spawn + 1; t <= (visit.death ?? visit.spawn + 30); t++) {
      const me = fight.ticks.get(t)?.me;
      if (me) return me[0] >= duoRoomOffsetX ? "player2" : "player1";
    }
  return null;
}

// Where he was last seen (out of sight from the Judge's room), as of T.
function lastYama(fight, T) {
  for (let t = T; t >= (fight.seenFrom ?? 0); t--) {
    const yama = fight.ticks.get(t)?.yama;
    if (yama) return yama;
  }
  return null;
}

// The flares there at T (not killed, not gone off), each as the encounter makes one: its tile, when it came and goes
// off, its hitpoints by the hitsplats on it (OBS: the bar over a flare is its timer, full through hits), its element.
function flaresAt(fight, T, since, numbers) {
  const rel = (t) => t - T;
  return [...fight.flares.values()]
    .filter((flare) => flare.spawn >= since && flare.spawn <= T && (flare.gone === null || flare.gone > T) && !flare.dead)
    .map((flare) => ({
      position: [...flare.tile],
      spawnTick: rel(flare.spawn),
      explodeTick: rel(flare.spawn + numbers.chargeTicks),
      hp: Math.max(1, numbers.hp - flare.lost),
      variant: flare.shadow ? "shadow" : "fire",
    }));
}

// The style of the player's attacks: his weapon's, in the style the recording has him in (as recordingTakeover.js
// reads the style: a weapon of three styles has its third on the fourth button).
function weaponStyle(observation) {
  const weapon = observation?.worn?.[3]?.[0];
  const styles = getWeaponCategoryDefinition(weapon > 0 ? weapon : undefined).styles;
  const value = observation?.ui?.style ?? 0;
  const index = styles.length === 3 && value === 3 ? 2 : value >= 0 && value < styles.length ? value : 0;
  const type = styles[index]?.attackType;
  return type === "Ranged" ? "range" : type === "Magic" ? "magic" : "melee";
}

// A special's effects still to come, from its slot s (YamaFullEncounter.takeTurn and runEffect).
function specialPending(fight, s, element, phase, T) {
  const out = [];
  const rel = (t) => t - T;
  const later = (tick, effect) => tick > T && out.push({ tick: rel(tick), ...effect });
  if (phase === "p1") {
    later(s + earlyFight.p1Special.projectileTicks, { type: "p1projectile", element });
    later(s + earlyFight.p1Special.impactTicks, { type: "p1impact", element });
  } else if (element === "shadow") {
    later(s + shadowStomp.projectileTicks, { type: "stompProjectile" });
    later(s + shadowStomp.impactTicks, { type: "stompImpact" });
  } else if (s + meteor.markTicks > T) {
    later(s + meteor.markTicks, { type: "meteorMark" });
  } else {
    const struck = fight.meteors.find((m) => m.spawn === s + meteor.markTicks);
    if (struck) {
      later(s + meteor.impactTicks, { type: "meteorImpact", centre: [struck.tile[0] + 3, struck.tile[1] + 3] });
      later(s + meteor.goneTicks, { type: "meteorGone" });
    }
  }
  return out;
}

// What holds the player: a stomp's bind (2 ticks, and no running for 6), a streak's (3 ticks); a meteor at him (no
// running until it lands).
function rootedAt(fight, T) {
  let rootedUntil = 0;
  let runOffUntil = 0;
  for (const t of fight.binds) if (t <= T) {
    rootedUntil = Math.max(rootedUntil, t + shadowStomp.rootTicks - T);
    runOffUntil = Math.max(runOffUntil, t + shadowStomp.runOffTicks - T);
  }
  for (const t of fight.seared) if (t <= T) rootedUntil = Math.max(rootedUntil, t + streakHit.rootTicks - T);
  for (const t of fight.targetedMe) if (t <= T) {
    const meteorNow = fight.meteors.find((m) => m.spawn === t);
    if (meteorNow) runOffUntil = Math.max(runOffUntil, t - meteor.markTicks + meteor.impactTicks - T);
  }
  return { rootedUntil: Math.max(0, rootedUntil), runOffUntil: Math.max(0, runOffUntil) };
}

// The immunity of the glyph taken last of each element: 10 ticks from its taking.
function protectionAt(fight, T) {
  const protection = { shadow: 0, fire: 0 };
  for (const [t, element] of fight.absorbed) if (t <= T) protection[element] = Math.max(protection[element], t + glyphProtectionTicks - T);
  return protection;
}

// His hitpoints: the hitsplats on him; before the recording began (it began with him in sight), from his health bar.
function bossHp(fight, T, notes) {
  const before = lostBefore(fight);
  if (before > 0) notes.push("boss-hitpoints-from-bar");
  const hp = maxHp - before - lostOf(fight.bossHits, T);
  if (hp <= 0) throw new RecordingError("boss-dead", { tick: T });
  const bar = fight.ticks.get(T)?.yama?.bar;
  if (bar?.[1] > 1 && Math.abs(barOf(hp, maxHp, bar[1]) - bar[0]) > 1) notes.push("boss-hitpoints-differ-from-bar");
  return hp;
}
function lostBefore(fight) {
  if (fight.arrival !== null) return 0;
  let [least, most] = [0, Infinity];
  for (const [t, { yama }] of fight.ticks) {
    const [shown, width] = yama?.bar ?? [];
    if (!(width > 1) || !(shown > 0)) continue;
    const low = shown >= width ? maxHp : Math.ceil(((shown - 1) * maxHp) / (width - 1));
    const high = shown >= width ? maxHp : Math.ceil((shown * maxHp) / (width - 1)) - 1;
    least = Math.max(least, maxHp - lostOf(fight.bossHits, t) - high);
    most = Math.min(most, maxHp - lostOf(fight.bossHits, t) - low);
  }
  return least > 0 && least <= most ? Math.round((least + most) / 2) : 0;
}
function bossHpAt(fight, t) {
  return maxHp - lostBefore(fight) - lostOf(fight.bossHits, t);
}

// --- The Judge ------------------------------------------------------------------------
// A visit at T: the Judge, his spells and fireballs, his clock; or, after his death, what is left until the return.
function judgeAt(fight, T, common, visit, notes) {
  const rel = (t) => t - T;
  const phase = visit.no === 1 ? "judge1" : "judge2";
  const state = fight.ticks.get(T);
  const spells = [...fight.spells.entries()]
    .filter(([, spell]) => spell.spawn >= visit.spawn && spell.spawn <= T && (spell.gone === null || spell.gone > T))
    .map(([index, spell]) => {
      const now = state?.spells.get(index) ?? null;
      const was = fight.ticks.get(T - 1)?.spells.get(index) ?? now;
      return now && { position: [...now], previousPosition: [...(was ?? now)], spawnTick: rel(spell.spawn) };
    })
    .filter(Boolean);
  const glyphs = common.glyphs.map((glyph) => ({ ...glyph, state: "dark", relightTick: null }));
  const boss = { ...common.boss, untargetable: true };
  if (visit.death !== null && visit.death <= T) {
    // His death: gone 5 ticks after, the players sink after 6 and are back after 9 (judgeDeath).
    const pending = [];
    const later = (tick, effect) => tick > T && pending.push({ tick: rel(tick), ...effect });
    later(visit.death + judgeDeath.goneTicks, { type: "judgeGone" });
    later(visit.death + judgeDeath.sinkTicks, { type: "playerAnimation", seqId: 12149 });
    later(visit.death + judgeDeath.returnTicks, { type: "return" });
    return { state: { ...common, boss, glyphs, phase: `${phase}-end`, pending, judge: null, spells: visit.death + judgeDeath.goneTicks > T ? spells : [], judgeFireballs: [] }, notes };
  }
  const judgeNow = state?.judge;
  if (!judgeNow) throw new RecordingError("judge-not-seen", { tick: T });
  const attacks = visit.attacks.filter(([t]) => t <= T);
  const last = attacks.at(-1);
  const gap = last?.[1] === "fireball" ? judgeTiming.fireballGapTicks : judgeTiming.spellGapTicks;
  const nextAttackTick = last ? last[0] + gap : visit.spawn + judgeTiming.firstAttackTicks;
  // The shake on his 5th and 10th attacks, 2 ticks after (cavernShake).
  const pending = [];
  attacks.forEach(([t], i) => {
    if (cavernShake.attacks.includes(i + 1) && t + cavernShake.delayTicks > T) pending.push({ tick: rel(t + cavernShake.delayTicks), type: "shake" });
  });
  const hp = judgeNow.bar?.[1] > 1 ? Math.max(1, hpOfBar(judgeNow.bar, 400)) : 400; // TABLE, WIKI: 400
  return {
    state: {
      ...common,
      boss,
      glyphs,
      phase,
      pending,
      judge: {
        position: [...judgeNow.tile],
        hp,
        nextAttackTick: rel(nextAttackTick),
        attacks: attacks.length,
        magicProtection: judgeNow.head === R.judgeHeadMagic,
        riseUntil: rel(visit.spawn + judgeRiseTicks),
      },
      spells,
      judgeFireballs: fight.judgeFireballs.filter(({ t, lands }) => t >= visit.spawn && t <= T && lands > T).map(({ tile, lands }) => ({ tile: [...tile], landTick: rel(lands) })),
    },
    notes,
  };
}

// --- Phase 3 ---------------------------------------------------------------------------
function phase3At(fight, T, common, visit, notes) {
  const rel = (t) => t - T;
  const { beatStart, seen } = phase3BeatStart(fight, visit.back, T);
  // His magic and ranged attacks since (they alternate from his opening style), the last still to land.
  let autos = 0;
  let windup = null;
  for (let t = beatStart + 1; t <= T; t++) {
    const seen = slotKindOf(fight, t);
    if (seen.kind !== "auto" || !seen.style) continue;
    autos += 1;
    if (t + autoWindupTicks > T) windup = { style: seen.style, attackKind: getYamaAttackKind(seen.style), releaseTick: rel(t + autoWindupTicks) };
  }
  // The fireballs of the bursts under way: each burst's beat (one of fireballBeats, not cancelled by a melee on it),
  // its three fireballs 3, 6 and 9 ticks after it, each 5 ticks long (fireballBursts.js); the tiles of those that
  // started, the centre of the next one to start (where the player stood the tick before).
  const fireballs = [];
  const { beatIntervalTicks, beatsPerCycle, fireballBeats } = pattern;
  for (let b = beatStart; b < T; b += beatIntervalTicks) {
    const beatIndex = ((b - beatStart) / beatIntervalTicks) % beatsPerCycle;
    if (!fireballBeats.includes(beatIndex) || (fight.anims.get(b + 1) ?? []).includes(R.seqs.melee)) continue;
    // The burst's number as the encounter counts them (three a cycle): the sim's draw of its shape where none is seen.
    const burstIndex = Math.floor((b - beatStart) / (beatIntervalTicks * beatsPerCycle)) * fireballBeats.length + fireballBeats.indexOf(beatIndex);
    const burst = [3, 6, 9].map((offset) => b + offset).map((start) => ({ start, ...fireballAt(fight, start) }));
    // Its angles: the first's, a diagonal (by the duo side), the other straight one (fireballAnglesByDuoSide).
    const across = { vertical: "horizontal", horizontal: "vertical" };
    const orientation = burst[0].angle ?? across[burst[2].angle] ?? null;
    const diagonal = burst[1].angle ?? (common.side === "player2" ? "diagonal-alt" : "diagonal");
    burst.forEach((fireball, i) => {
      if (fireball.start + 4 <= T) return;
      const angle = fireball.angle ?? (orientation === null ? null : [orientation, diagonal, across[orientation]][i]);
      const centre = fireball.centre ?? (fireball.start - 1 <= T ? fight.ticks.get(fireball.start - 1)?.me ?? null : null);
      fireballs.push({ startTick: rel(fireball.start), angle, centre: centre && [...centre], burst: burstIndex, index: i });
    });
  }
  const flares = flaresAt(fight, T, visit.back, p3Flares).map((flare) => ({ ...flare, variant: "shadow" }));
  // The next flare's tile: the one after the last one's (VoidFlareCoordinator.pickSpawnTile).
  const lastFlare = [...fight.flares.values()].filter((flare) => flare.spawn >= visit.back && flare.spawn <= T).at(-1);
  const lastIndex = lastFlare ? voidFlareSpawnTiles.findIndex((tile) => key(tile) === key(lastFlare.tile)) : -1;
  return {
    state: {
      ...common,
      phase: "p3",
      glyphs: common.glyphs.map((glyph) => ({ ...glyph, state: "dark", relightTick: null })),
      pending: [],
      p3: {
        beatStartTick: rel(beatStart),
        autos,
        windup,
        fireballs,
        flares,
        spawnIndex: lastIndex === -1 ? null : (lastIndex + 1) % voidFlareSpawnTiles.length,
        flaresSpawned: [...fight.flares.values()].filter((flare) => flare.spawn >= visit.back && flare.spawn <= T).length,
      },
    },
    notes: seen ? notes : [...notes, "phase-3-clock-guessed"],
  };
}

// A fireball that started by T: its centre and angle, by its three tiles (OBS: 3262 on its centre and on the two
// ends of its line, 3 tiles away along it, or 2 and 2 on a diagonal; fireballGeometry.js).
function fireballAt(fight, start) {
  const tiles = fight.fireballTiles.get(start);
  if (!tiles?.length) return { angle: null, centre: null };
  const centre = tiles.find(([, delayed]) => !delayed)?.[0] ?? tiles[0][0];
  const side = tiles.find(([tile]) => key(tile) !== key(centre))?.[0];
  if (!side) return { angle: null, centre };
  const [dx, dy] = [side[0] - centre[0], side[1] - centre[1]];
  const angle = dy === 0 ? "horizontal" : dx === 0 ? "vertical" : Math.sign(dx) === Math.sign(dy) ? "diagonal-alt" : "diagonal";
  return { angle, centre };
}
