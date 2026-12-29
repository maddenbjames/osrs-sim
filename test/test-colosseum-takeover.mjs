// A run that takes over a recorded run of the Fortis Colosseum (client/engine/recordingTakeover.js, encounters/
// colosseum/takeover.js) begins where nothing has been drawn yet: a wave being fought from the tick before its
// monsters appeared, on their recorded tiles, with its reinforcements on theirs; the countdown after a choice; or
// Minimus to come with his offer. The modifiers are the run's, the varbits' and the Glory's. The recording is
// written by test/colosseum-recording.mjs. Needs no cache.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeColosseumRun } = await import("./colosseum-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const { text, meAt, hpAt } = writeColosseumRun();
const recording = parseRecording(text);
const monsters = (engine) =>
  [...engine.worldState.actors.values()]
    .filter((actor) => actor.id.startsWith("colosseum_"))
    .map((actor) => actor.id.replace(/^colosseum_/, "").replace(/_\d+$/, "") + " " + actor.position.join(","))
    .sort();
function playOn(T, count) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const seen = [];
  for (let n = 1; n <= count; n++) {
    engine.advanceTick(taken.config.startPosition);
    seen[n] = { phase: engine.encounter.phase, monsters: monsters(engine) };
  }
  return { taken, engine, seen };
}

{
  // In wave 1 (its monsters out on 23): the wave from 22, the tick before; the player as he was then; the warband
  // and the shaman on their recorded tiles one tick on; Blasphemy chosen on 18.
  const { taken, engine, seen } = playOn(50, 1);
  assert.equal(taken.kind, "colosseum");
  assert.equal(taken.tick, 22);
  assert.deepEqual([taken.config.startPosition, taken.config.carriedPlayer.hp], [meAt(22), hpAt(22)]);
  assert.deepEqual(engine.encounter.getDefaultPlayerStart(), meAt(22));
  assert.ok(taken.notes.includes("wave-restarted"));
  assert.deepEqual(engine.encounter.modifiers, { blasphemy: 1 });
  assert.deepEqual(seen[1], { phase: "active", monsters: ["archer 28,37", "berserker 29,38", "seer 30,37", "shaman 40,35"] });
  // The warband takes its turns first, berserker, archer, seer; then the monsters.
  assert.deepEqual(
    taken.config.encounterConfig.options.takeover.spawns.map((spawn) => spawn.kind),
    ["berserker", "archer", "seer", "shaman"],
  );
}

{
  // Between the choice on 18 and the wave on 23: the countdown goes on from 21, and the simulator places the wave
  // (nothing was drawn yet) on 23.
  const { taken, engine, seen } = playOn(21, 2);
  assert.equal(taken.tick, 21);
  assert.deepEqual(engine.encounter.modifiers, { blasphemy: 1 });
  assert.equal(seen[1].phase, "countdown");
  assert.equal(seen[2].phase, "active");
  assert.equal(seen[2].monsters.length, 4);
}

{
  // After wave 1 (completed on 71), before the choice: Minimus comes on 74 with an offer, the split of wave 1 kept.
  const { taken, engine, seen } = playOn(72, 2);
  assert.ok(taken.notes.includes("offer-drawn"));
  assert.deepEqual([seen[1].phase, seen[1].monsters], ["intermission", []]);
  assert.deepEqual(seen[2].monsters, ["minimus 24,37"]);
  assert.equal(engine.encounter.offer.wave, 2);
  assert.deepEqual(engine.encounter.splits, [{ wave: 1, ticks: 48 }]);
  // Before the first wave: in the lobby, Minimus greeting.
  const lobby = playOn(10, 1);
  assert.deepEqual([lobby.engine.encounter.phase, lobby.engine.encounter.wave], ["lobby", 1]);
}

{
  // The choice on 77 set no varbit and is worth 150 Glory: The Bees! or Dynamic Duo. Before wave 2 is out, a
  // guess (The Bees!); once it is, its swarm tells.
  const before = takeOverRecording(recording, 79);
  assert.deepEqual(before.config.encounterConfig.options.takeover.modifiers, { blasphemy: 1, bees: 1 });
  assert.ok(before.notes.includes("modifier-guessed"));
  const { taken, engine, seen } = playOn(160, 67);
  assert.equal(taken.tick, 81);
  assert.ok(!taken.notes.includes("modifier-guessed"));
  assert.deepEqual(engine.encounter.modifiers, { blasphemy: 1, bees: 1 });
  // The swarm is the simulator's; the monsters are the recording's. The jaguar came 66 ticks after the wave, on
  // its recorded tile.
  assert.deepEqual(seen[1].monsters.filter((monster) => !monster.startsWith("bees")), ["archer 30,35", "berserker 31,36", "javelin 32,27", "seer 32,35", "shaman 19,32"]);
  assert.equal(seen[1].monsters.filter((monster) => monster.startsWith("bees")).length, 1);
  assert.deepEqual(seen[67].monsters.filter((monster) => monster.startsWith("jaguar")), ["jaguar 32,48"]);
  // A practice restart of the wave keeps what the run had before the choice, for Minimus to offer again.
  assert.deepEqual(engine.encounter.modifiersAtWaveStart, { blasphemy: 1 });
}

{
  // Wave 3: Myopia chosen on 230; the molten sand that still stood on 234 (31,41; 30,40 was gone on 150).
  const { taken, engine } = playOn(238, 1);
  assert.equal(taken.tick, 234);
  assert.deepEqual(engine.encounter.modifiers, { blasphemy: 1, bees: 1, myopia: 1 });
  assert.deepEqual(engine.encounter.effects.getSandTiles(), [[31, 41]]);
  assert.deepEqual(engine.encounter.splits, [{ wave: 1, ticks: 48 }, { wave: 2, ticks: 136 }]);
  // The run kept for a replay begins the same way; a practice restart (its seeds carry modifiers) does not.
  const encounter = engine.encounter;
  encounter.reset({ encounterSeed: 7 });
  encounter.configureRunStart(engine.mechanicsConfig);
  assert.deepEqual([encounter.phase, encounter.wave, encounter.placeTick], ["countdown", 3, 1]);
  encounter.reset({ encounterSeed: 9, modifiers: { blasphemy: 1, bees: 1 } });
  encounter.configureRunStart({ ...engine.mechanicsConfig, colosseumStartWave: "3" });
  assert.deepEqual([encounter.phase, encounter.wave], ["lobby", 3]);
  assert.equal(engine.getEngineRunConfig().bootstrap.encounterConfig.takeover.wave, 3);
}

{
  // Sol Heredit's fight, after wave 11, is not taken over yet.
  const lines = [
    { t: 0, e: "header", format: 6, area: "Fortis Colosseum" },
    { t: 10, e: "chat", type: "GAMEMESSAGE", text: "@mes_hl_red@Wave: 11" },
    { t: 40, e: "chat", type: "GAMEMESSAGE", text: "Wave 11 completed! Wave duration: @mes_hl_red@0:18.00" },
  ];
  const tickLines = recording.lines.filter((line) => line.e === "tick" || line.e === "stat" || line.e === "items").filter((line) => line.t <= 50);
  const sol = parseRecording([...lines, ...tickLines].sort((a, b) => a.t - b.t).map((line) => JSON.stringify(line)).join("\n"));
  assert.throws(() => takeOverRecording(sol, 45), (error) => error instanceof RecordingError && error.reason === "sol-heredit");
}

console.log("colosseum takeover: ok");
