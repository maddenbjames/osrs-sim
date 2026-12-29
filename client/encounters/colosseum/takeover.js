// Taking over a recording of a run of the Fortis Colosseum (engine/recordingTakeover.js): the run as the
// recording had it at a tick, from the start of the wave being fought. Read from the recording's own lines:
//
//   the waves       OBS: the game's line "Wave: N" (red) comes on the tick the wave's monsters appear, and
//                   "Wave N completed!" on the tick it is completed (constants.js has both)
//   the monsters    the NPCs that appear on the tick of "Wave: N", each on its south-west tile; those that
//                   appear later in the wave are its reinforcements
//   the modifiers   OBS: the level of each modifier the client is told of is a varbit of varp 4128 (RuneLite's
//                   COLOSSEUM_MODIFIER_<NAME>_STACKS_CLIENT); five have none (Red Flag, Totemic, The Bees!,
//                   Dynamic Duo, Quartet). Their choice is told by the Glory it is worth (varp 4135,
//                   COLOSSEUM_LAST_MODIFIER_GLORY), set as Minimus's interface (865) closes on a choice
//   a choice        OBS, all 162 closes of the interface in 20 recorded runs: a close is a choice exactly when
//                   the tick it closes on also sets a modifier's varbit, the Glory or varp 4134
//                   (COLOSSEUM_WAVE_DAMAGE_TAKEN); the wave appears 5 ticks after it
//
// The game's dice are not in a recording, so a run begins where nothing has been drawn yet:
//   - in a wave (its monsters out): at the tick before they appeared, with them on their recorded tiles,
//     and its reinforcements on theirs when the recording reached them;
//   - between a choice and the wave: where it is, the monsters placed by the simulator when the wave comes;
//   - after a wave, before the choice (and before the first): where it is, Minimus offering what the
//     simulator draws.
// ColosseumEncounter.restore puts the run so. `rules` is ColosseumEncounter.js's takeoverRules (its numbers and
// their sources are there).
import { RecordingError } from "../../engine/gameRecording.js";

const tagsOf = /@[a-z_]+@|<\/?col[^>]*>/gi;
const plain = (text) => String(text ?? "").replace(tagsOf, "").trim();

/** The kind a recording is a run of: the Colosseum's when its lines say a wave began, or it was recorded there. */
export function colosseumKindOf(observation, asked, rules) {
  const { header, events } = observation;
  const named = [header?.area, header?.label].some((name) => /fortis colosseum/i.test(String(name ?? "")));
  const waves = events.some((line) => line.e === "chat" && rules.waveLine.test(plain(line.text)));
  return named || waves ? rules.kind : null;
}

// What the recording says of the run up to `tick`: { waves: [{ wave, placeTick, completeTick }], choices: [tick],
// varbit: (id, tick) -> value, varp: (id, tick) -> value, spawns: [{ t, id, tile }], sandAt: (tick) -> [tile] }.
function readRun(recording, tick, rules) {
  const waves = [];
  const closes = [];
  const varTicks = new Map(); // tick -> whether a choice's var was set on it
  const varbitLines = new Map();
  const varpLines = new Map();
  const spawns = [];
  const sandLines = [];
  for (const line of recording.lines) {
    if (line.t > tick) break;
    if (line.e === "chat") {
      const text = plain(line.text);
      const placed = rules.waveLine.exec(text);
      const completed = rules.waveCompletedLine.exec(text);
      if (completed) {
        const wave = waves.find((entry) => entry.wave === Number(completed[1]) && entry.completeTick === null);
        if (wave) wave.completeTick = line.t;
      } else if (placed) {
        waves.push({ wave: Number(placed[1]), placeTick: line.t, completeTick: null });
      }
    } else if (line.e === "var") {
      if (line.varbit >= 0) (varbitLines.get(line.varbit) ?? varbitLines.set(line.varbit, []).get(line.varbit)).push([line.t, line.value]);
      else (varpLines.get(line.varp) ?? varpLines.set(line.varp, []).get(line.varp)).push([line.t, line.value]);
      const marksChoice = rules.modifierVarbits[line.varbit] !== undefined || (line.varbit < 0 && rules.choiceVarps.includes(line.varp));
      if (marksChoice && !line.init) varTicks.set(line.t, true);
    } else if (line.e === "widget_close" && line.group === rules.choiceInterface) {
      closes.push(line.t);
    } else if (line.e === "npc_spawn" && line.who?.id !== undefined && line.tile) {
      spawns.push({ t: line.t, id: line.who.id, tile: line.tile });
    } else if ((line.e === "obj" || line.e === "obj_gone") && line.id === rules.moltenSandLocId) {
      sandLines.push(line);
    }
  }
  const valueAt = (lines, at) => {
    let value = 0;
    for (const [t, v] of lines ?? []) {
      if (t > at) break;
      value = v;
    }
    return value;
  };
  return {
    waves,
    choices: closes.filter((t) => varTicks.get(t)),
    varbit: (id, at) => valueAt(varbitLines.get(id), at),
    varp: (id, at) => valueAt(varpLines.get(id), at),
    spawns,
    sandAt: (at) => {
      const sand = new Map();
      for (const line of sandLines) {
        if (line.t > at) break;
        if (line.e === "obj") sand.set(`${line.x},${line.y}`, { x: line.x, y: line.y });
        else sand.delete(`${line.x},${line.y}`);
      }
      return [...sand.values()];
    },
  };
}

// The modifiers of the run at `at`: { id: level }. The five without a varbit are told by the Glory of a choice
// that set no modifier's varbit; The Bees! and Dynamic Duo are worth the same, so a swarm in a later wave tells
// them apart (none yet: `guessed`).
function modifiersAt(run, at, tick, rules) {
  const modifiers = {};
  for (const [varbit, id] of Object.entries(rules.modifierVarbits)) {
    const level = run.varbit(Number(varbit), at);
    if (level > 0) modifiers[id] = level;
  }
  let guessed = false;
  for (const choice of run.choices) {
    if (choice > at) break;
    const setLevel = Object.keys(rules.modifierVarbits).some((varbit) => run.varbit(Number(varbit), choice) !== run.varbit(Number(varbit), choice - 1));
    if (setLevel) continue;
    let id = rules.modifierOfGlory[run.varp(rules.gloryVarp, choice)];
    if (Array.isArray(id)) {
      const laterWave = run.waves.find((wave) => wave.placeTick > choice && wave.placeTick <= tick);
      const swarms = laterWave ? run.spawns.filter((spawn) => spawn.t === laterWave.placeTick && spawn.id === rules.beesNpcTypeId).length : 0;
      if (!laterWave) guessed = true;
      id = swarms > (modifiers[id[0]] ?? 0) ? id[0] : laterWave ? id[1] : id[0];
    }
    if (id) modifiers[id] = Math.min((modifiers[id] ?? 0) + 1, rules.maxLevels[id] ?? 1);
  }
  return { modifiers, guessed };
}

/**
 * The run of the Colosseum at `observation.tick`, as ColosseumEncounter.restore takes it:
 *   { takeover: { wave, phase, placeIn?, minimusIn?, spawns?, reinforcements?, modifiers, modifiersBeforeChoice,
 *     splits, sand }, notes, at? }
 * phase "countdown": the wave's monsters appear `placeIn` ticks after the first (on the recorded tiles when
 * `spawns`); "intermission": Minimus comes `minimusIn` ticks after it to offer a modifier for `wave`; "lobby": he
 * stands where he greets a run. `at` is the tick before the wave's monsters appeared, when it is restarted.
 */
export function readColosseumTakeover(observation, { toLocal, recording }, rules) {
  const tick = observation.tick;
  const run = readRun(recording, tick, rules);
  const notes = [];
  const fought = run.waves.at(-1);
  const inWave = fought && fought.completeTick === null;
  const done = run.waves.filter((wave) => wave.completeTick !== null);
  const splits = done.map((wave) => ({ wave: wave.wave, ticks: wave.completeTick - wave.placeTick }));
  const at = inWave ? fought.placeTick - 1 : tick;
  const wave = inWave ? fought.wave : (done.at(-1)?.wave ?? 0) + 1;
  if (wave > rules.lastWave) throw new RecordingError("sol-heredit", { tick, wave });
  const { modifiers, guessed } = modifiersAt(run, at, tick, rules);
  if (guessed) notes.push("modifier-guessed");
  const lastChoice = run.choices.filter((choice) => choice <= at && choice > (done.at(-1)?.completeTick ?? -1)).at(-1);
  const before = lastChoice === undefined ? modifiers : modifiersAt(run, lastChoice - 1, tick, rules).modifiers;
  // Molten sand still standing as the run begins is the permanent kind: the rest goes with its wave.
  const sand = run.sandAt(at).map((tile) => toLocal(tile));
  const takeover = { wave, modifiers, modifiersBeforeChoice: before, splits, sand };
  if (inWave) {
    const kindOf = (id) => rules.kindOfNpc[id];
    const placed = run.spawns.filter((spawn) => spawn.t === fought.placeTick && kindOf(spawn.id));
    const later = run.spawns.filter((spawn) => spawn.t > fought.placeTick && rules.monsterKinds.includes(kindOf(spawn.id)));
    const toSpawn = ({ id, tile }) => ({ kind: kindOf(id), position: toLocal(tile) });
    takeover.phase = "countdown";
    takeover.placeIn = 1;
    takeover.spawns = rules.orderSpawns(placed.map(toSpawn));
    if (later.length > 0) takeover.reinforcements = rules.orderSpawns(later.map(toSpawn));
    notes.push("wave-restarted");
    return { takeover, notes, at };
  }
  if (lastChoice !== undefined) {
    takeover.phase = "countdown";
    takeover.placeIn = Math.max(1, lastChoice + rules.waveStartDelayTicks - tick);
    return { takeover, notes };
  }
  takeover.phase = done.length === 0 ? "lobby" : "intermission";
  takeover.minimusIn = done.length === 0 ? 1 : Math.max(1, done.at(-1).completeTick + rules.intermissionDelayTicks - tick);
  notes.push("offer-drawn");
  return { takeover, notes };
}
