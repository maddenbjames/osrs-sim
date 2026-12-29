// Checks a takeover (client/engine/recordingTakeover.js) against real game recordings: at every tick of each
// recording it takes the fight over, plays on with the player walking where the recording has them, unhurt, and
// compares what the run does next with what the game did. Recordings are the Outside plugin's or Encounter
// Recorder's .jsonl.gz files (format 6); they are game data and never committed, so this runs on your own.
//
//   node tools/check-recording-takeover.mjs [--verbose] <recording.jsonl.gz> ...
//
// For Vardorvis, per tick taken over, the first of each within 12 ticks:
//   slot    his next slash, strangle or dart
//   set     the next axe set's tendrils (not counted where either the game or the run had a strangle instead)
//   bleed   the bleed's hits within 5 ticks
//   spikes  the spikes within 5 ticks of the cracks under way, on a player standing where the game's stood
//   heads   the heads' gazes within 5 ticks
// A difference is not always the takeover's: where the game does what the simulator does not model, every tick
// before it differs (his slot after darts, an axe set due on his slot). Refusals are counted by reason.
//
// For the Fortis Colosseum, every 10th tick (--every=N for another step), played on for up to 70 ticks:
//   wave     a wave taken over from its start: its monsters on the game's tiles, on the tick before the game's
//   placed   between a choice and its wave: the wave placed on the game's tick
//   minimus  after a wave: Minimus there on the game's tick, with an offer for the game's next wave
//   reinforcements  a wave's reinforcements on the game's tick and tiles, where the recording had them
//
// For the Maggot King, every 10th tick too (--every=N), played on for up to 20 ticks:
//   turn     his first turn in the run (a spit, a slam or a screech) on the game's tick
//   kind     its kind the game's (the rotation's style, or a slam), where both are attacks: whether the rotation
//            ends is drawn where it may
//   bile     the bile of a spit that had landed, on the floor on the game's tick (but where the player stood)
// The game's turn comes later than the run's where he walks before a slam (the simulator slams on time).
//
// For Araxxor, every 10th tick too (--every=N), played on for up to 20 ticks:
//   attack   his first attack in the run on the game's tick
//   kind     its kind the game's: his special, his cleave, his melee or his magic and ranged (which of the two is
//            the player's defence's, as the run has the player)
//   hatch    the next egg hatching on the game's tick
//   araxyte  each araxyte's first attack in the run no sooner than the game's (it may walk longer in the run)
//
// For the Leviathan, every 10th tick too (--every=N), played on for up to 20 ticks:
//   turn     its first orb or bite in the run on the game's tick (not counted where a stun, a special or the enrage
//            comes first in the game), and an orb's flight the game's
//   roar     the next rocks of a roar (or an enraged wave) on the game's tick, where no stun comes first
//   strike   each of the lightning's strikes in the run on the game's sector
//   pathfinder, tornado  each one's tile in the run the game's, tick by tick
//
// For Yama, every 10th tick too (--every=N), played on for up to 20 ticks (the recording's player in the first room
// of the Judge, as the run has him):
//   act      in phases 1 and 2, his first slot in the run on the game's tick and of its kind (an attack of its style
//            or a melee on either side: whether he melees is where the players stand; a special, the flares,
//            "Begone"); where the plan's flares may yet come either side of a shadow special the run draws, and may
//            differ. The run's player does not attack: "Begone" comes only where his hitpoints were past the mark
//   phase    the next change of phase that no hit decides (the Judge after "Begone", the return after his death, and
//            "Begone" after a slot past the mark) on the game's tick
//   judge    the Judge's next attack on the game's tick
//   attack   in phase 3, his first magic or ranged attack on the game's tick and of its style (not counted where the
//            game's is a melee)
//   flare    each flare going off on the game's tick
//
// For the Mad Angel, every 10th tick too (--every=N), played on for up to 20 ticks, where her fight has begun (not
// counted past her death or a waking again in a trip):
//   turn     her first turn in the run on the game's tick: a swing, a special, the enrage
//   kind     its kind: a swing, a special or the enrage; the special by name only where one is left in her round (a
//            fresh round's first is a coin toss). Where only one of them enrages, counted only with no hit on her
//            in the game before it (the run's player does not attack)
//   cleave   the cleaves still to come of a sweep under way, on the game's ticks
//   way      each one's way, where the game's sequence shows her facing (whether it goes across is the sim's coin toss)
//   landing  the ball in flight bouncing or exploding as the game's did, on its tick
//   strike   a smite's strikes still to come on the game's ticks (its impact graphic on the player the tick before)
//
// For the Archive Guardian, every 10th tick too (--every=N), played on for up to 20 ticks, where its fight has begun
// (the run's player alone: a raid's others are not in it, and the run's does not attack):
//   turn     its first turn in the run (rocks, a slam, mushrooms, a Hyper Beam) on the game's tick, where the game's
//            Guardian did not land or rise first; enraged, its kind too (mushrooms and the beam in turn). Not counted
//            where the run's Guardian chased its lone player first and the game's did not (refused
//            turn-after-run-chase): its target was another raider, nearer it
//   fly      its flight after its waking on the game's tick
//   land     a fall under way ending on the game's tick
//   rise     its rise from the ground on the game's tick (not where it rose enraged: the game's waits for a vine's
//            tick, the simulator's rises at once)
//   vine     the ticks the vines grow on, the game's (one a player) and the run's, to its rise
//   beam     a Hyper Beam on its way hitting the player on the game's tick, where it hit the recording's player
//
// For Zulrah, every 10th tick too (--every=N), played on for up to 20 ticks, where its fight has begun (not past its
// death):
//   act      its first action in the run (a shot, venom, an egg, a slam or its dive) on the game's tick, and of the
//            game's kind (the simulator's list of a phase may differ from the game's: takeover.js)
//   emerge   its next surfacing on the game's tick, where its dive comes next or is under way; and in the game's form
//            and place (place) where the rotation was known
//   cloud    each cloud in the air landing on the game's tick and tile
//   hatch    each egg in the air hatching on the game's tick and tile
//   shot     each shot in the air hitting the player on the game's tick
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { installHooks } from "./determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, healHitsplatType } = await import("../client/engine/gameRecording.js");
const { takeOverRecording, localTileOf } = await import("../client/engine/recordingTakeover.js");
const { encounterRegistry } = await import("../client/encounters/registry.js");
const { maggotKingTakeoverRules } = await import("../client/encounters/maggot-king/encounter.js");
const { readMaggotKingFight } = await import("../client/encounters/maggot-king/takeover.js");
const { araxxorTakeoverRules } = await import("../client/encounters/araxxor/encounter.js");
const { readAraxxorFight } = await import("../client/encounters/araxxor/takeover.js");
const { leviathanTakeoverRules } = await import("../client/encounters/leviathan/encounter.js");
const { readLeviathanFight } = await import("../client/encounters/leviathan/takeover.js");
const { lightningSectors } = await import("../client/encounters/leviathan/geometry.js");
const { readYamaFight, yamaRecording } = await import("../client/encounters/yama/takeover.js");
const { duoRoomOffsetX } = await import("../client/encounters/yama/fullFightData.js");
const { madAngelTakeoverRules } = await import("../client/encounters/mad-angel/encounter.js");
const { readMadAngelFight } = await import("../client/encounters/mad-angel/takeover.js");
const { archiveGuardianTakeoverRules } = await import("../client/encounters/archive-guardian/encounter.js");
const { readArchiveGuardianFight } = await import("../client/encounters/archive-guardian/takeover.js");
const { zulrahTakeoverRules } = await import("../client/encounters/zulrah/encounter.js");
const { readZulrahFight } = await import("../client/encounters/zulrah/takeover.js");

const verbose = process.argv.includes("--verbose");
const every = Number(process.argv.find((arg) => arg.startsWith("--every="))?.slice(8) ?? 10);
const files = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
if (!files.length) {
  console.error("usage: node tools/check-recording-takeover.mjs [--verbose] <recording.jsonl.gz> ...");
  process.exit(2);
}
const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const window = 12, shortWindow = 5;
const ids = { boss: 12223, tendril: 12225 };
const anims = { slash: 10340, dart: 10341, strangleStart: 10342 };
const totals = {};
const count = (name, same, detail) => {
  totals[name] ??= { same: 0, all: 0, differ: [] };
  totals[name].all++;
  if (same) totals[name].same++;
  else totals[name].differ.push(detail);
};
const refused = {};

for (const file of files) {
  const text = file.endsWith(".gz") ? gunzipSync(readFileSync(file)).toString("utf8") : readFileSync(file, "utf8");
  const recording = parseRecording(text);
  const name = file.split(/[\\/]/).at(-1);
  const lines = recording.lines;
  const ticks = new Map(lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const bossAnims = lines.filter((line) => line.e === "anim" && line.who?.id === ids.boss).map((line) => [line.t, line.a]);
  const sets = [...new Set(lines.filter((line) => line.e === "npc_spawn" && line.who?.id === ids.tendril).map((line) => line.t))];
  const meHits = lines.filter((line) => line.e === "hit" && line.who?.k === "me");
  const colosseum = lines.some((line) => line.e === "chat" && /Wave: \d+$/.test(String(line.text)));
  const maggotKing = lines.some((line) => line.e === "npc_spawn" && line.who?.id === maggotKingTakeoverRules.ids.king);
  const araxxor = lines.some((line) => line.e === "npc_spawn" && line.who?.id === araxxorTakeoverRules.ids.boss);
  const leviathan = lines.some((line) => line.e === "npc_spawn" && line.who?.id === leviathanTakeoverRules.ids.boss);
  const yama = lines.some((line) => (line.e === "npc_spawn" || line.e === "anim") && [yamaRecording.ids.yama, yamaRecording.ids.throneYama].includes(line.who?.id));
  const madAngel = lines.some((line) => madAngelTakeoverRules.ids.forms.includes(line.who?.id));
  const archiveGuardian = lines.some((line) => archiveGuardianTakeoverRules.ids.forms.includes(line.who?.id));
  const zulrah = lines.some((line) => zulrahTakeoverRules.ids.forms.includes(line.who?.id));
  for (let T = recording.firstTick; T <= recording.lastTick - window; T += colosseum || maggotKing || araxxor || leviathan || yama || madAngel || archiveGuardian || zulrah ? every : 1) {
    let taken;
    try {
      taken = takeOverRecording(recording, T);
    } catch (error) {
      refused[error.reason ?? error.message] = (refused[error.reason ?? error.message] ?? 0) + 1;
      continue;
    }
    if (taken.kind === "colosseum") {
      checkColosseum(recording, T, taken, name);
      continue;
    }
    if (taken.kind === "maggot_king") {
      checkMaggotKing(recording, T, taken, name);
      continue;
    }
    if (taken.kind === "araxxor") {
      checkAraxxor(recording, T, taken, name);
      continue;
    }
    if (taken.kind in leviathanTakeoverRules.kinds) {
      checkLeviathan(recording, T, taken, name);
      continue;
    }
    if (taken.kind === "yama_full") {
      checkYama(recording, T, taken, name);
      continue;
    }
    if (taken.kind === madAngelTakeoverRules.kind) {
      checkMadAngel(recording, T, taken, name);
      continue;
    }
    if (taken.kind === archiveGuardianTakeoverRules.kind) {
      checkArchiveGuardian(recording, T, taken, name);
      continue;
    }
    if (taken.kind === zulrahTakeoverRules.kind) {
      checkZulrah(recording, T, taken, name);
      continue;
    }
    const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
    const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
    const takeover = taken.config.encounterConfig.options.takeover;
    const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
    const run = { slot: null, set: null, strangle: false, bleed: [], spikes: [], heads: [] };
    for (let n = 1; n <= window; n++) {
      engine.advanceTick(meAt(T + n) ?? engine.player().position);
      const clips = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations.map((a) => a.actorId + " " + a.clipId));
      if (run.slot === null && clips.some((clip) => ["vardorvis attack", "vardorvis strangleStart", "vardorvis dash"].includes(clip))) run.slot = T + n;
      if (run.set === null && clips.some((clip) => clip.endsWith(" rise"))) run.set = T + n;
      if (engine.encounter.strangleDue || engine.encounter.held) run.strangle = true;
      if (n <= shortWindow)
        for (const hit of engine.damageHistory.filter((hit) => hit.tick === n)) {
          if (hit.source === "Vardorvis' bleed") run.bleed.push(T + n);
          if (hit.source === "Vardorvis' spikes") run.spikes.push(T + n);
          if (hit.source === "Vardorvis' head") run.heads.push(T + n);
        }
    }
    const within = (t) => (t !== null && t !== undefined && t <= T + window ? t : null);
    const at = `${name} ${T}`;
    if (takeover.fightStart !== null) {
      const slot = within(bossAnims.find(([t, a]) => t > T && Object.values(anims).includes(a))?.[0]);
      count("slot", slot === run.slot, `${at}: game ${slot}, run ${run.slot}`);
      const strangled = bossAnims.some(([t, a]) => t > T && t <= T + window && a === anims.strangleStart) || run.strangle;
      const set = within(sets.find((t) => t > T));
      if (!strangled) count("set", set === run.set, `${at}: game ${set}, run ${run.set}`);
    }
    const game = (type) => meHits.filter((hit) => hit.t > T && hit.t <= T + shortWindow && hit.type === type).map((hit) => hit.t);
    if (takeover.bleed) count("bleed", String(game(67)) === String(run.bleed), `${at}: game ${game(67)}, run ${run.bleed}`);
    if (takeover.cracks.length) {
      const due = takeover.cracks.filter((crack) => crack.tick <= shortWindow && crack.tiles.some((tile) => String(tile) === String(meAt(T + crack.tick - 1)))).map((crack) => T + crack.tick);
      count("spikes", String(due) === String(run.spikes), `${at}: due ${due}, run ${run.spikes}`);
    }
    if (takeover.heads.length) {
      const due = takeover.heads.flatMap((head) => head.impacts.map((impact) => T + impact.impactTick)).filter((t) => t <= T + shortWindow).sort((a, b) => a - b);
      count("heads", String(due) === String([...run.heads].sort((a, b) => a - b)), `${at}: due ${due}, run ${run.heads}`);
    }
  }
}
// The Colosseum taken over at T: what the run places, and when, against what the game did.
function checkColosseum(recording, T, taken, name) {
  const { lines } = recording;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant("colosseum").mapSquare);
  const ticks = new Map(lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const plain = (text) => String(text ?? "").replace(/@[a-z_]+@/g, "").trim();
  const placements = lines.filter((line) => line.e === "chat" && /^Wave: \d+$/.test(plain(line.text))).map((line) => ({ wave: Number(plain(line.text).slice(6)), t: line.t }));
  const monsterIds = new Set([12810, 12811, 12812, 12814, 12815, 12816, 12817, 12818, 12819]);
  const spawnsAt = (t) => lines.filter((line) => line.e === "npc_spawn" && line.t === t && monsterIds.has(line.who?.id)).map((line) => toLocal(line.tile).join(",")).sort();
  const minimusAt = lines.filter((line) => line.e === "npc_spawn" && line.who?.id === 12808).map((line) => line.t);
  const takeover = taken.config.encounterConfig.options.takeover;
  const start = taken.tick;
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const placedIds = new Set();
  const placed = [];
  let minimus = null;
  for (let n = 1; n <= 70 && start + n <= recording.lastTick; n++) {
    engine.advanceTick(toLocal(ticks.get(start + n)?.me?.tile) ?? engine.player().position);
    const fresh = [...engine.worldState.actors.values()].filter((actor) => /^colosseum_(?!bees|solarflare|totem|minimus)/.test(actor.id) && !placedIds.has(actor.id));
    for (const actor of fresh) placedIds.add(actor.id);
    if (fresh.length) placed.push({ t: start + n, tiles: fresh.map((actor) => actor.position.join(",")).sort() });
    if (minimus === null && engine.worldState.getNpc?.("colosseum_minimus")) minimus = start + n;
  }
  const at = `${name} ${T}`;
  const next = placements.find((placement) => placement.t > start);
  if (takeover.spawns) {
    const game = spawnsAt(start + 1);
    count("wave", String(placed[0]?.t) === String(start + 1) && String(placed[0]?.tiles) === String(game), `${at}: game ${start + 1} ${game}, run ${placed[0]?.t} ${placed[0]?.tiles}`);
    if (takeover.reinforcements) {
      const later = lines.find((line) => line.e === "npc_spawn" && line.t > start + 1 && monsterIds.has(line.who?.id))?.t;
      if (later !== undefined && later - start <= 70) count("reinforcements", String(placed[1]?.t) === String(later) && String(placed[1]?.tiles) === String(spawnsAt(later)), `${at}: game ${later} ${spawnsAt(later)}, run ${placed[1]?.t} ${placed[1]?.tiles}`);
    }
  } else if (takeover.phase === "countdown") {
    count("placed", next !== undefined && placed[0]?.t === next.t, `${at}: game ${next?.t}, run ${placed[0]?.t}`);
  } else if (takeover.phase === "intermission") {
    const due = minimusAt.find((t) => t > T);
    const already = minimusAt.some((t) => t <= T && t > (placements.filter((placement) => placement.t <= T).at(-1)?.t ?? -1));
    // where the player left at the chest there is no next wave to hold the offer to: only Minimus is counted
    count("minimus", (already ? minimus === start + 1 : minimus === due) && (next === undefined || engine.encounter.offer?.wave === next.wave), `${at}: game ${already ? "there" : due}, run ${minimus}, offer for ${engine.encounter.offer?.wave} (game's wave ${next?.wave})`);
  }
}

// The Maggot King taken over at T: his first turn in the run, and the bile under way, against what the game did.
function checkMaggotKing(recording, T, taken, name) {
  const rules = maggotKingTakeoverRules;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const fight = readMaggotKingFight(recording, recording.lastTick, rules, toLocal);
  const takeover = taken.config.encounterConfig.options.takeover;
  const start = taken.tick;
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const turns = ["range", "magic", "slam", "screech"];
  let first = null;
  const floorAt = new Map();
  for (let n = 1; n <= 20 && start + n <= recording.lastTick; n++) {
    engine.advanceTick(meAt(start + n) ?? engine.player().position);
    const clips = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations)
      .filter((animation) => animation.actorId === "maggot-king" && turns.includes(animation.clipId));
    if (first === null && clips.length) first = { t: start + n, turn: clips[0].clipId };
    floorAt.set(start + n, engine.getEncounterSnapshot().state);
  }
  const at = `${name} ${T}`;
  const game = fight.turns.find((turn) => turn.t > start && turn.turn !== "death");
  if (game && game.t <= start + 20) {
    count("turn", first?.t === game.t, `${at}: game ${game.t} ${game.turn}, run ${first?.t} ${first?.turn}`);
    if (first && game.turn !== "screech" && first.turn !== "screech") count("kind", first.turn === game.turn, `${at}: game ${game.turn}, run ${first.turn}`);
  }
  for (const bile of takeover.biles) {
    const t = start + bile.landsAt;
    const lying = floorAt.get(t)?.[bile.kind === "poison" ? "poisonBile" : "stickyBile"];
    if (!lying) continue;
    const stood = [meAt(t - 1), meAt(t)].filter(Boolean).map(String);
    count("bile", bile.tiles.every((tile) => stood.includes(String(tile)) || lying.some((other) => String(other) === String(tile))), `${at}: ${bile.kind} on ${bile.tiles.join(" ")} at ${t}`);
  }
}

// Araxxor taken over at T: his first attack and the next hatch in the run, and the araxytes' first attacks,
// against what the game did.
function checkAraxxor(recording, T, taken, name) {
  const rules = araxxorTakeoverRules;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const fight = readAraxxorFight(recording, recording.lastTick, rules, toLocal);
  const takeover = taken.config.encounterConfig.options.takeover;
  const start = taken.tick;
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const kindOf = (turn) => (rules.specials.includes(turn) ? "special" : turn === "magic" || turn === "ranged" || turn === "range" ? "distant" : turn === "attack" ? "melee" : turn);
  const clips = new Set(["attack", "magic", "ranged", "range", "cleave", ...rules.specials]);
  let first = null, hatch = null;
  const araxyteFirst = new Map();
  const last = Math.min(recording.lastTick, fight.death ?? Infinity);
  for (let n = 1; n <= 20 && start + n <= last; n++) {
    engine.advanceTick(meAt(start + n) ?? engine.player().position);
    for (const { actorId, clipId } of engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations)) {
      if (actorId === "araxxor" && clips.has(clipId) && first === null) first = { t: start + n, kind: kindOf(clipId) };
      if (actorId.startsWith("araxyte-") && clipId === "hatch" && hatch === null) hatch = start + n;
      if (actorId.startsWith("araxyte-") && clipId === "attack" && !araxyteFirst.has(actorId)) araxyteFirst.set(actorId, start + n);
    }
  }
  const at = `${name} ${T}`;
  const game = fight.turns.find((turn) => turn.t > start && turn.t <= last);
  if (game && game.t <= start + 20 && (fight.enrage === null || start >= fight.enrage || game.t < fight.enrage)) {
    count("attack", first?.t === game.t, `${at}: game ${game.t} ${game.turn}, run ${first?.t} ${first?.kind}`);
    if (first) count("kind", first.kind === kindOf(game.turn), `${at}: game ${game.turn}, run ${first.kind}`);
  }
  const hatched = fight.hatches.find((t) => t > start);
  if (hatched !== undefined && hatched <= Math.min(start + 20, last - 1)) count("hatch", hatch === hatched, `${at}: game ${hatched}, run ${hatch}`);
  for (const araxyte of takeover.araxytes) {
    if (araxyte.type === "ruptura") continue;
    const real = [...fight.araxytes.values()].find((other) => other.index === araxyte.index && other.hatchTick === start + araxyte.hatchTick);
    const gameFirst = real?.attacks.find((t) => t > start);
    const runFirst = araxyteFirst.get("araxyte-" + araxyte.index);
    if (gameFirst !== undefined && gameFirst <= start + 20 && runFirst !== undefined) count("araxyte", runFirst >= gameFirst, `${at}: ${araxyte.type} game ${gameFirst}, run ${runFirst}`);
  }
}

// The Leviathan taken over at T: its first turn in the run, its next rocks, the lightning's strikes, the pathfinder's
// and the tornado's tiles, against what the game did.
function checkLeviathan(recording, T, taken, name) {
  const rules = leviathanTakeoverRules;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const npcAt = (t, id) => toLocal(ticks.get(t)?.npcs?.find((npc) => npc.who?.id === id)?.tile);
  const fight = readLeviathanFight(recording, recording.lastTick, rules, toLocal);
  const lit = (tiles) => {
    const set = new Set(tiles.map(String));
    const shared = lightningSectors.map((sector) => sector.filter((tile) => set.has(String(tile))).length);
    return shared.indexOf(Math.max(...shared));
  };
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const run = { turn: null, roar: null, strikes: new Map() };
  const last = Math.min(recording.lastTick, fight.death ?? Infinity);
  const at = `${name} ${T}`;
  for (let n = 1; n <= 20 && T + n < last; n++) {
    engine.advanceTick(meAt(T + n) ?? engine.player().position);
    const events = engine.getLastTickEvents();
    const turn = events.find((event) => event.type === "zuk_attack" && event.sourceId === "leviathan");
    if (turn && run.turn === null) run.turn = { t: T + n, flight: turn.attack === "leviathan_bite" ? null : turn.impactTick - turn.launchTick };
    const graphics = events.filter((event) => event.type === "inferno_visual").flatMap((event) => event.graphics);
    if (run.roar === null && graphics.some((g) => rules.spots.falling.includes(g.spotAnimId))) run.roar = T + n;
    const struck = graphics.filter((g) => g.spotAnimId === rules.spots.lightningGround).map((g) => g.target.position);
    const gameStruck = fight.strikes.get(T + n);
    if (struck.length && gameStruck) count("strike", lit(struck) === lit(gameStruck), `${at}+${n}: game ${lit(gameStruck)}, run ${lit(struck)}`);
    for (const [label, id, actorId] of [["pathfinder", rules.ids.pathfinder, "abyssal-pathfinder"], ["tornado", rules.ids.tornado, "leviathan-tornado"]]) {
      const game = npcAt(T + n, id), mine = engine.worldState.actors.get(actorId)?.position;
      if (game && mine) count(label, String(game) === String(mine), `${at}+${n}: game ${game}, run ${mine}`);
    }
  }
  // What comes first in the game that the run does not do of itself: a stun, a special, the enrage.
  const enrage = fight.enrageSaid === null ? Infinity : fight.enrageSaid - rules.pathfinderTicks;
  const held = Math.min(fight.stuns.find((t) => t > T) ?? Infinity, fight.specials.find(([t]) => t > T)?.[0] ?? Infinity, enrage > T ? enrage - 1 : Infinity);
  const game = [...fight.orbs.filter((orb) => orb.t !== null && orb.t > T).map((orb) => ({ t: orb.t, flight: orb.lands - orb.t })), ...fight.bites.filter((t) => t > T).map((t) => ({ t, flight: null }))].sort((a, b) => a.t - b.t)[0];
  if (game && game.t <= Math.min(T + 20, last - 1) && game.t < held) {
    count("turn", run.turn?.t === game.t, `${at}: game ${game.t}, run ${run.turn?.t}`);
    if (run.turn?.t === game.t && game.flight !== null && run.turn.flight !== null) count("flight", run.turn.flight === game.flight, `${at}: game ${game.flight}, run ${run.turn.flight}`);
  }
  const rock = fight.rocks.find(({ t }) => t > T)?.t;
  if (rock !== undefined && rock <= Math.min(T + 20, last - 1) && rock < (fight.stuns.find((t) => t > T) ?? Infinity) && (rock < enrage || T >= enrage))
    count("roar", run.roar === rock, `${at}: game ${rock}, run ${run.roar}`);
}

// Yama taken over at T: his slots, the phases, the Judge's attacks, phase 3's attacks and the flares in the run,
// against what the game did.
function checkYama(recording, T, taken, name) {
  const R = yamaRecording;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const intoFirstRoom = (tile) => (tile && tile[0] >= duoRoomOffsetX ? [tile[0] - duoRoomOffsetX, tile[1]] : tile);
  const meAt = (t) => intoFirstRoom(toLocal(ticks.get(t)?.me?.tile));
  const fight = readYamaFight(recording, recording.lastTick, toLocal);
  const start = taken.tick;
  const last = Math.min(recording.lastTick, fight.death ?? Infinity);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const full = engine.encounter.full;
  const startPhase = full.phase;
  const pastMark = full.pastMark;
  const styleOf = (attackKind) => (attackKind === "melee_crush" ? "melee" : attackKind === "range_shadow" ? "range" : attackKind === "magic_fire" ? "magic" : null);
  const run = { acts: [], phase: null, judge: null, attack: null, blasts: [] };
  for (let n = 1; n <= 20 && start + n < last; n++) {
    const t = start + n;
    engine.advanceTick(meAt(t) ?? engine.player().position);
    const events = engine.getLastTickEvents();
    const state = engine.worldState.actors.get("yama")?.state;
    const kind = state?.latestAttackTick === n ? state.latestAttackKind : null;
    if (kind && full.phase !== "p3") run.acts.push(kind === "fireball" ? { t, kind: "flares" } : { t, kind: "auto", style: styleOf(kind) });
    if (kind && full.phase === "p3" && run.attack === null && (kind === "magic_fire" || kind === "range_shadow")) run.attack = { t, style: styleOf(kind) };
    for (const { actorId, clipId } of events.filter((event) => event.type === "colosseum_visual").flatMap((event) => event.animations)) {
      if (actorId === "yama" && ["p1special", "p2special", "begone"].includes(clipId)) run.acts.push({ t, kind: clipId === "begone" ? "begone" : "special" });
      if (actorId === "yama-judge" && clipId === "attack") run.judge ??= t;
    }
    for (const event of events) if (event.type === "voidflare_exploded") run.blasts.push(t);
    if (run.phase === null && full.phase !== startPhase) run.phase = { t, phase: full.phase };
  }
  const at = `${name} ${T}`;
  const kindAt = (t) => {
    const anims = fight.anims.get(t) ?? [];
    const spots = fight.spots.get(t) ?? [];
    if (anims.includes(R.seqs.p1special) || anims.includes(R.seqs.p2special)) return { kind: "special" };
    if (anims.includes(R.seqs.melee)) return { kind: "auto", style: "melee" };
    if (anims.includes(R.seqs.auto)) {
      const style = spots.map((id) => R.autoSpots[id]).find(Boolean);
      return style ? { kind: "auto", style } : { kind: "flares" };
    }
    if (anims.includes(R.seqs.begone)) return { kind: "begone" };
    return null;
  };
  const within = (t) => t !== undefined && t !== null && t > start && t <= Math.min(start + 20, last - 1);
  if (startPhase === "p1" || startPhase === "p2") {
    let game = null;
    for (let t = start + 1; within(t) && !game; t++) if (kindAt(t)) game = { t, ...kindAt(t) };
    const mine = run.acts.sort((a, b) => a.t - b.t)[0];
    if (game && (game.kind !== "begone" || pastMark))
      count("act", mine?.t === game.t && mine.kind === game.kind && (game.kind !== "auto" || game.style === "melee" || mine.style === "melee" || mine.style === game.style), `${at}: game ${game.t} ${game.kind} ${game.style ?? ""}, run ${mine?.t} ${mine?.kind} ${mine?.style ?? ""}`);
  }
  // The game's next change of phase: "Begone", a Judge, his death, the return; counted where no hit decides it.
  const back = (judge) => fight.teleports.map(([t]) => t).find((t) => judge.death !== null && t > judge.death);
  const changes = [...fight.begones.map((t) => [t, pastMark]), ...fight.judges.flatMap((judge) => [[judge.spawn, true], [judge.death, false], [back(judge), true]])].filter(([t]) => within(t)).sort((a, b) => a[0] - b[0]);
  if (changes.length && changes[0][1]) count("phase", run.phase?.t === changes[0][0], `${at}: game ${changes[0][0]}, run ${run.phase?.t} ${run.phase?.phase ?? ""}`);
  const judge = fight.judges.find((one) => one.spawn <= start && (one.death === null || one.death > start));
  const next = judge?.attacks.find(([t]) => t > start)?.[0];
  if (judge && within(next) && (judge.death === null || next < judge.death)) count("judge", run.judge === next, `${at}: game ${next}, run ${run.judge}`);
  if (startPhase === "p3") {
    let game = null;
    for (let t = start + 1; within(t) && !game; t++) if (kindAt(t)?.kind === "auto") game = { t, ...kindAt(t) };
    if (game && game.style !== "melee") count("attack", run.attack?.t === game.t && run.attack.style === game.style, `${at}: game ${game.t} ${game.style}, run ${run.attack?.t} ${run.attack?.style}`);
  }
  for (const flare of fight.flares.values()) {
    const blast = recording.lines.find((line) => line.e === "anim" && line.who?.id === R.ids.flare && line.a === R.seqs.flareBlast && line.t >= flare.spawn && line.t <= flare.spawn + 30 && fight.flares.get(line.who.i) === flare)?.t;
    if (flare.spawn <= start && within(blast)) count("flare", run.blasts.includes(blast), `${at}: game ${blast}, run ${run.blasts}`);
  }
}

// The Mad Angel taken over at T: her first turn, the cleaves of a sweep under way, the ball in flight and a smite's
// strikes in the run, against what the game did.
function checkMadAngel(recording, T, taken, name) {
  const rules = madAngelTakeoverRules;
  const takeover = taken.config.encounterConfig.options.takeover;
  if (!takeover.begun) return;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const start = taken.tick;
  const fight = readMadAngelFight(recording, Math.min(recording.lastTick, start + 20), rules, toLocal);
  if (fight.wake !== null && fight.wake > start) return; // she woke again (a trip): another fight
  const last = Math.min(recording.lastTick, start + 20, fight.dead ?? Infinity);
  const angleOf = { S: 0, W: 512, N: 1024, E: 1536 }; // encounter.js facingAngles
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const run = { turns: [], cleaves: new Map(), landings: new Map(), strikes: [] };
  let facing = engine.encounter.special?.facing ?? null;
  for (let n = 1; start + n <= last; n++) {
    const t = start + n;
    engine.advanceTick(meAt(t) ?? engine.player().position);
    for (const event of engine.getLastTickEvents()) {
      if (event.type === "overhead_text" && event.overheadText === rules.enrageText) run.turns.push({ t, turn: "enrage" });
      if (event.type !== "inferno_visual") continue;
      for (const { actorId, clipId } of event.animations ?? []) {
        if (actorId !== "mad-angel" || !clipId) continue;
        const turn = clipId === "melee" ? "swing" : clipId === "blast" ? "blast" : clipId.startsWith("smite") ? "smite" : clipId.endsWith("_draw") ? "sweep" : null;
        if (turn) run.turns.push({ t, turn });
        const step = /^sweep_.+_(cleave|across|reset)$/.exec(clipId)?.[1];
        if (step) run.cleaves.set(t, { facing });
      }
      if (event.graphics?.some((graphic) => graphic.spotAnimId === rules.spots.explosion)) run.landings.set(t, "explosion");
      if (event.projectiles?.some((projectile) => projectile.spotAnimId === rules.spots.ball && projectile.target?.kind === "actor")) run.landings.set(t, "bounce");
      if (event.graphics?.some((graphic) => graphic.spotAnimId === rules.spots.smiteImpact)) run.strikes.push(t + 1);
    }
    facing = engine.encounter.special?.facing ?? null;
  }
  const at = `${name} ${T}`;
  const specialOf = (turn) => (["blast", "sweep", "smite"].includes(turn) ? "special" : turn);
  const game = fight.turns.find((turn) => turn.t > start && turn.t <= last);
  const mine = run.turns[0];
  if (game) {
    count("turn", mine?.t === game.t, `${at}: game ${game.t} ${game.turn}, run ${mine?.t} ${mine?.turn}`);
    const unhurt = !fight.hits.some(([t, , type]) => t > start && t <= game.t && type !== healHitsplatType);
    if (mine && ((game.turn === "enrage") === (mine.turn === "enrage") || unhurt)) {
      const byName = specialOf(game.turn) === "special" && takeover.round.length === 1;
      count("kind", byName ? mine.turn === game.turn : specialOf(mine.turn) === specialOf(game.turn), `${at}: game ${game.turn}, run ${mine.turn}`);
    }
  }
  if (takeover.special?.name === "sweep") {
    // The cleaves of the sweep under way: up to her next sweep's draw, in the game and in the run.
    const until = (turns) => turns.find((turn) => turn.t > start && turn.turn === "sweep")?.t ?? Infinity;
    const gameCleaves = [...fight.cleaves.keys()].filter((t) => t > start && t <= last && t < until(fight.turns)).sort((a, b) => a - b);
    const runCleaves = [...run.cleaves.keys()].filter((t) => t < until(run.turns));
    count("cleave", String(gameCleaves) === String(runCleaves), `${at}: game ${gameCleaves}, run ${runCleaves}`);
    for (const t of gameCleaves.filter((t) => run.cleaves.has(t))) {
      const o = fight.cleaves.get(t).facing;
      const way = run.cleaves.get(t).facing;
      if (o !== null) count("way", angleOf[way] === o, `${at}: ${t} game ${o}, run ${way}`);
    }
  }
  if (takeover.special?.name === "blast" && takeover.special.ball) {
    const lands = start + takeover.special.ball.landsAt;
    if (lands <= last) count("landing", run.landings.get(lands) === fight.landings.get(lands), `${at}: ${lands} game ${fight.landings.get(lands)}, run ${run.landings.get(lands)}`);
  }
  if (takeover.special?.name === "smite") {
    const impacts = recording.lines.filter((line) => line.e === "spot" && line.who?.k === "me" && line.spot?.some((spot) => spot.id === rules.spots.smiteImpact)).map((line) => line.t + 1);
    // From the tick after the first the run can show (an impact shown on the tick taken over is not drawn again) to her
    // last strike.
    const inWindow = (t) => t > start + 1 && t <= Math.min(last, start + Math.max(...takeover.special.strikes));
    const gameStrikes = impacts.filter(inWindow);
    if (gameStrikes.length) count("strike", String(gameStrikes) === String(run.strikes.filter(inWindow)), `${at}: game ${gameStrikes}, run ${run.strikes}`);
  }
}

// The Archive Guardian taken over at T: its first turn, its flight, landing and rise, the vines and a Hyper Beam in
// the run, against what the game did.
function checkArchiveGuardian(recording, T, taken, name) {
  const rules = archiveGuardianTakeoverRules;
  const takeover = taken.config.encounterConfig.options.takeover;
  if (!takeover.begun) return;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const start = taken.tick;
  const index = readArchiveGuardianFight(recording, start, rules, toLocal).index;
  const fight = readArchiveGuardianFight(recording, Math.min(recording.lastTick, start + 20), rules, toLocal);
  if (fight.index !== index) return; // another raid's Guardian within the window
  const last = Math.min(recording.lastTick, start + 20, (fight.dead ?? Infinity) - 1);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const encounter = engine.encounter;
  const run = { turns: [], chases: [], fly: null, land: null, rise: null, vines: [], beam: null };
  for (let n = 1; start + n <= last; n++) {
    const t = start + n;
    const was = encounter.phase;
    engine.advanceTick(meAt(t) ?? engine.player().position);
    for (const clip of engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations ?? [])) {
      if (clip.actorId === "archive-guardian" && ["rocks", "slam", "mushrooms", "beam"].includes(clip.clipId)) run.turns.push({ t, turn: clip.clipId });
      if (clip.actorId === "archive-guardian" && clip.clipId === "chase") run.chases.push(t);
      if (clip.actorId.startsWith("archive-guardian-vine") && clip.clipId === "spawn") run.vines.push(t);
    }
    if (was === "waking" && encounter.phase === "flying") run.fly ??= t;
    if (was === "falling" && encounter.phase === "grounded") run.land ??= t;
    if (was === "grounded" && encounter.phase === "flying") run.rise ??= t;
    if (engine.damageHistory.some((hit) => hit.tick === n && hit.source === "Hyper Beam")) run.beam ??= t;
  }
  const at = `${name} ${T}`;
  const within = (t) => t !== undefined && t !== null && t > start && t <= last;
  const nextLand = fight.lands.find((t) => t > start);
  const nextRise = fight.rises.find((t) => t > start);
  const game = fight.turns.find(({ t, turn }) => t > start && turn !== "chase");
  // The run's player is alone: where its Guardian chased him and the game's did not (its target another raider, nearer
  // it), the chase puts its turn off (chaseAttackDelay), and the turn is not counted.
  const ranAfter = run.chases.some((t) => t <= (run.turns[0]?.t ?? Infinity)) && !fight.turns.some(({ t, turn }) => turn === "chase" && t > start && t < (game?.t ?? -Infinity));
  if (game && within(game.t) && !(nextLand < game.t) && !(nextRise < game.t) && ranAfter) refused["turn-after-run-chase"] = (refused["turn-after-run-chase"] ?? 0) + 1;
  else if (game && within(game.t) && !(nextLand < game.t) && !(nextRise < game.t)) {
    const mine = run.turns[0];
    count("turn", mine?.t === game.t, `${at}: game ${game.t} ${game.turn}, run ${mine?.t} ${mine?.turn}`);
    if (takeover.enraged && mine) count("kind", mine.turn === game.turn, `${at}: game ${game.turn}, run ${mine.turn}`);
  }
  if (takeover.phase === "waking" && within(fight.fly)) count("fly", run.fly === fight.fly, `${at}: game ${fight.fly}, run ${run.fly}`);
  if (takeover.phase === "falling" && within(nextLand)) count("land", run.land === nextLand, `${at}: game ${nextLand}, run ${run.land}`);
  if (takeover.phase === "grounded" && !takeover.enraged && within(nextRise)) {
    const landed = start + takeover.landedAt;
    const enragedRise = nextRise < landed + rules.groundedTicks;
    if (!enragedRise) count("rise", run.rise === nextRise, `${at}: game ${nextRise}, run ${run.rise}`);
    const end = enragedRise ? nextRise : Math.min(last, run.rise ?? Infinity);
    const gameVines = [...new Set([...fight.vines.values()].map(({ born }) => born).filter((t) => t > start && t <= end))].sort((a, b) => a - b);
    if (!enragedRise) count("vine", String(gameVines) === String(run.vines.filter((t) => t <= end)), `${at}: game ${gameVines}, run ${run.vines}`);
  }
  if (takeover.beam) {
    const lands = start + takeover.beam.landsAt;
    const hit = recording.lines.some((line) => line.e === "hit" && line.who?.k === "me" && line.t === lands);
    if (within(lands) && hit) count("beam", run.beam === lands, `${at}: game ${lands}, run ${run.beam}`);
  }
}

// Zulrah taken over at T: its actions, its surfacing, and what was in the air, against what the game did.
function checkZulrah(recording, T, taken, name) {
  const rules = zulrahTakeoverRules;
  const takeover = taken.config.encounterConfig.options.takeover;
  if (!takeover.begun) return;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const start = taken.tick;
  const index = readZulrahFight(recording, start, rules, toLocal).index;
  const fight = readZulrahFight(recording, Math.min(recording.lastTick, start + 20), rules, toLocal);
  if (fight.index !== index) return; // another kill within the window
  const last = Math.min(recording.lastTick, start + 20, (fight.dead ?? Infinity) - 1);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const encounter = engine.encounter;
  const kindOfShot = { [rules.spots.ranged]: "attack", [rules.spots.magic]: "attack", [rules.spots.cloud]: "venom", [rules.spots.egg]: "snakeling" };
  const run = { acts: [], emerge: null, clouds: new Map(), hatches: new Map(), shots: new Set() };
  const seen = new Set(engine.worldState.actors.keys());
  for (let n = 1; start + n <= last; n++) {
    const t = start + n;
    const before = new Set(encounter.activeClouds.map(({ x, y }) => x + "," + y));
    engine.advanceTick(meAt(t) ?? engine.player().position);
    // A shot's kind is its projectiles', sent apart from its sequence.
    const visuals = engine.getLastTickEvents().filter((each) => each.type === "inferno_visual");
    const shot = visuals.flatMap((event) => event.projectiles ?? []).map((p) => kindOfShot[p.spotAnimId]).find(Boolean) ?? "attack";
    for (const clip of visuals.flatMap((event) => event.animations ?? [])) {
      if (clip.actorId !== "zulrah") continue;
      if (clip.clipId === "shoot") run.acts.push({ t, kind: shot });
      else if (clip.clipId === "meleeFocus" || clip.clipId === "meleeAttack") run.acts.push({ t, kind: "melee" });
      else if (clip.clipId === "submerge") run.acts.push({ t, kind: "dive" });
      else if (clip.clipId === "emerge" && !run.emerge) run.emerge = { t, phase: encounter.getCurrentPhase() };
    }
    for (const { x, y } of encounter.activeClouds) if (!before.has(x + "," + y)) run.clouds.set(x + "," + y, t);
    for (const [id, actor] of engine.worldState.actors) {
      // the first on its tile: a later egg on the same tile is another snakeling
      if (!seen.has(id) && id.startsWith("snakeling") && !run.hatches.has(actor.position.join(","))) run.hatches.set(actor.position.join(","), t);
      seen.add(id);
    }
    if (engine.damageHistory.some((hit) => hit.tick === n && hit.source === "Zulrah")) run.shots.add(t);
  }
  const at = `${name} ${T}`;
  const within = (t) => t !== undefined && t !== null && t > start && t <= last;
  const phase = fight.phases.filter((each) => each.t <= start).at(-1);
  const game = [...(phase?.acts ?? []).filter(({ t }) => t > start), ...(phase?.dive > start ? [{ t: phase.dive, kind: "dive" }] : [])].sort((a, b) => a.t - b.t)[0];
  if (game && within(game.t)) {
    const mine = run.acts[0];
    count("act", mine?.t === game.t, `${at}: game ${game.t} ${game.kind}, run ${mine?.t} ${mine?.kind}`);
    if (mine) count("kind", mine.kind === game.kind, `${at}: game ${game.kind}, run ${mine.kind}`);
  }
  // Its surfacing where its dive is what comes next, or under way (after another action the run's timing is the
  // simulator's).
  const next = fight.phases.find((each) => each.t > start && each.clip === "emerge");
  if (next && within(next.t) && takeover.nextKind === "dive") {
    count("emerge", run.emerge?.t === next.t, `${at}: game ${next.t}, run ${run.emerge?.t}`);
    const known = takeover.candidates.length === 1 || new Set(takeover.candidates.map(({ rotation }) => rotation)).size === 1;
    const form = { serpentine: 2042, magma: 2043, tanzanite: 2044 }[run.emerge?.phase.form];
    if (known && run.emerge) count("place", form === next.form && run.emerge.phase.spot === next.spot, `${at}: game ${next.form} ${next.spot}, run ${form} ${run.emerge.phase.spot}`);
  }
  for (const { tile, landsAt } of takeover.cloudsFlying) {
    const lands = start + landsAt;
    if (within(lands)) count("cloud", run.clouds.get(tile.join(",")) === lands, `${at}: ${tile} game ${lands}, run ${run.clouds.get(tile.join(","))}`);
  }
  for (const { tile, hatchAt } of takeover.eggs) {
    const hatch = start + hatchAt;
    const gameHatch = [...fight.snakelings.values()].find(({ born, tile: at }) => born !== null && born >= hatch - 1 && String(at) === String(tile))?.born;
    if (within(hatch) && gameHatch !== undefined) count("hatch", run.hatches.get(tile.join(",")) === gameHatch, `${at}: ${tile} game ${gameHatch}, run ${run.hatches.get(tile.join(","))}`);
  }
  for (const { landsAt } of takeover.shots) {
    const lands = start + landsAt;
    const hit = recording.lines.some((line) => line.e === "hit" && line.who?.k === "me" && line.t === lands);
    if (within(lands) && hit) count("shot", run.shots.has(lands), `${at}: game ${lands}, run ${[...run.shots]}`);
  }
}

for (const [name, { same, all, differ }] of Object.entries(totals)) {
  console.log(`${name.padEnd(7)} ${same} of ${all} the same`);
  if (verbose) for (const line of differ) console.log("        " + line);
}
console.log("refused " + (Object.entries(refused).map(([reason, n]) => `${reason} ${n}`).join(", ") || "none"));
