// A run that takes over a recorded Vardorvis fight (client/engine/recordingTakeover.js, encounters/vardorvis/
// takeover.js) plays on from the recording's moment: his hitpoints and tile, his next slot, the axes in flight
// and the next set, the bleed of a cut, the heads' gazes and the cracks still to erupt, the darts and the
// strangle. The recording is written by test/vardorvis-recording.mjs (tools/check-recording-takeover.mjs checks a
// takeover against real recordings, which are never committed). Needs no cache.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeVardorvisFight, id } = await import("./vardorvis-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const fight = (options) => {
  const written = writeVardorvisFight(options);
  return { ...written, recording: parseRecording(written.text) };
};
const { recording, meAt, npcs } = fight();
const tilesOf = (t, npcId) => npcs.filter((npc) => npc.id === npcId && npc.from <= t && t < npc.gone).map((npc) => npc.tileAt(t).join(",")).sort();

// Takes over at T and plays `count` ticks with the player walking where the recording has them, unhurt.
function playOn(T, count) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const played = [];
  for (let n = 1; n <= count; n++) {
    engine.advanceTick(meAt(T + n));
    played[T + n] = {
      clips: engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations.map((a) => a.actorId.replace(/-\d+$/, "") + " " + a.clipId)),
      damage: engine.damageHistory.filter((hit) => hit.tick === n).map((hit) => hit.source),
      axes: [...engine.worldState.actors.values()].filter((actor) => actor.id.startsWith("vardorvis-axe-")).map((actor) => actor.position.join(",")).sort(),
    };
  }
  return { taken, engine, played };
}
const takeoverAt = (T) => takeOverRecording(recording, T).config.encounterConfig.options.takeover;

{
  // Which version: the one whose hitpoints his health bar follows. Before the first hit on him, the one asked for.
  assert.equal(takeOverRecording(recording, 21).kind, "vardorvis_awakened");
  const postQuest = fight({ maxHp: 700 }).recording;
  assert.equal(takeOverRecording(postQuest, 21).kind, "vardorvis");
  assert.equal(takeOverRecording(recording, 5).kind, "vardorvis");
  assert.equal(takeOverRecording(recording, 5, { kind: "vardorvis_awakened" }).kind, "vardorvis_awakened");
}

{
  // On 21: his hitpoints (damage less heals), his tile; his last slash on 19, the next on 24; the set of 17 thrown on
  // 20, its axes one step on; the next set on 25.
  const { config, notes } = takeOverRecording(recording, 21);
  const { takeover } = config.encounterConfig.options;
  assert.deepEqual([takeover.boss.position, takeover.boss.hp], [[37, 29], 1400 - 51]);
  assert.deepEqual([takeover.boss.nextActionTick, takeover.nextAxesTick, takeover.fightStart, takeover.barrierTick], [24 - 21, 25 - 21, 8 - 21, 9 - 21]);
  assert.deepEqual(takeover.axes.map(({ position, step, cut }) => [position.join(","), step, cut]).sort(), tilesOf(21, id.axe).map((tile) => [tile, 1, false]));
  assert.deepEqual(notes, ["rune-pouch-quiver-blowpipe", "timers"]);
  // The player as they were.
  assert.deepEqual(config.startPosition, [39, 29]);
  const { carriedPlayer } = config;
  assert.deepEqual([carriedPlayer.hp, carriedPlayer.prayerState.points, carriedPlayer.specialAttack.energy, carriedPlayer.runEnergy.energy], [90, 80, 50, 7000]);
  assert.deepEqual([carriedPlayer.activePrayer, carriedPlayer.offensivePrayer], ["ProtectMelee", "Piety"]);
  assert.deepEqual([carriedPlayer.stats.attack.current, carriedPlayer.stats.attack.max, carriedPlayer.stats.agility.current], [118, 99, 89]);
  assert.deepEqual([config.equipment.weapon, config.equipment.ring, config.combatSupplies.equippedAmmo, config.combatSupplies.spellbook], [29607, 28316, { id: 22947, quantity: 50 }, "arceuus"]);
  assert.deepEqual(config.inventory.slice(0, 3), [{ id: 13441 }, null, { id: 3024 }]);
}

{
  // From 18: the tendrils of 17 throw on 20 and their axes sweep as the game's did, gone on 25; he slashes on 19
  // and 24; the next set rises on 25.
  const { played } = playOn(18, 8);
  for (let t = 20; t <= 24; t++) assert.deepEqual(played[t].axes, tilesOf(t, id.axe), "the axes on " + t);
  assert.deepEqual(played[25].axes, []);
  assert.deepEqual([19, 24].map((t) => played[t].clips.includes("vardorvis attack")), [true, true]);
  assert.equal(played.findIndex((tick) => tick?.clips.includes("vardorvis-tendril rise")), 25);
}

{
  // The head of 61 gazes on 64; taken over on 62, it does.
  const { taken, played } = playOn(62, 3);
  assert.deepEqual(taken.config.encounterConfig.options.takeover.heads, [{ position: [40, 27], impacts: [{ style: "range", impactTick: 2 }] }]);
  assert.ok(played[64].damage.includes("Vardorvis' head"));
  // A pair is two heads of one projectile each.
  assert.deepEqual(takeoverAt(101).heads.map(({ impacts }) => impacts.map(({ style, impactTick }) => style + " " + impactTick)), [["magic 2"], ["range 3"]]);
}

{
  // The cut of 100 bleeds on 106, 111 and 116, and on 105 for the run on 103. Taken over on 104, the rest is due
  // there, and lands until the next set's axes could cut anew (thrown on 108).
  const { taken, engine, played } = playOn(104, 3);
  const { takeover } = taken.config.encounterConfig.options;
  assert.deepEqual(takeover.bleed, { end: 116 - 104, due: [105, 106, 111, 116].map((t) => t - 104) });
  assert.deepEqual([...engine.encounter.bleed.due], [111 - 104, 116 - 104]);
  assert.deepEqual(played.flatMap((tick, t) => (tick?.damage.includes("Vardorvis' bleed") ? [t] : [])), [105, 106]);
  assert.deepEqual(takeoverAt(101).axes.filter(({ cut }) => cut).map(({ position }) => position.join(",")), ["39,26"]);
}

{
  // The darts of 119 and 120: taken over on the first, the second is due on the next tick; its cracks (one under
  // the player) erupt on 122, and he slashes the tick after the last dart.
  const takeover = takeoverAt(119);
  assert.deepEqual([takeover.darts.left, takeover.darts.index, takeover.darts.tick, takeover.boss.nextActionTick], [1, 1, 1, 1]);
  assert.deepEqual(takeover.cracks, [{ tick: 3, tiles: [[39, 29], [38, 28]] }]);
  assert.equal(takeover.lastDartTick, 0);
  const { played } = playOn(120, 2);
  assert.ok(played[122].damage.includes("Vardorvis' spikes"));
}

{
  // The set due on 121 came as the strangle of 126; he lets go on 131, slashes and raises the next set 3 ticks later.
  assert.deepEqual([takeoverAt(122).strangleDue, takeoverAt(122).nextAxesTick, takeoverAt(122).lastSetWasStrangle], [true, null, true]);
  const after = takeoverAt(132);
  assert.deepEqual([after.boss.nextActionTick, after.nextAxesTick, after.strangles, after.strangleDue], [2, 2, 1, false]);
  // Not taken over while he holds the player, nor once he is dead.
  assert.throws(() => takeOverRecording(recording, 128), { reason: "held" });
  assert.throws(() => takeOverRecording(recording, 152), { reason: "boss-dead" });
}

{
  // The run's set-up keeps the moment (the replay's bootstrap), and a restart starts there again.
  const { engine } = playOn(62, 3);
  assert.deepEqual(engine.getEngineRunConfig().bootstrap.encounterConfig, { takeover: takeoverAt(62) });
  engine.reset();
  assert.equal(engine.worldState.getNpc("vardorvis").vitals.hp, takeoverAt(62).boss.hp);
  assert.deepEqual(engine.player().position, meAt(62));
  assert.deepEqual([...engine.worldState.actors.keys()].filter((key) => key.startsWith("vardorvis-head")).length, 1);
}

// A malformed event in the middle must not disappear. A final interrupted write is recoverable.
const text = writeVardorvisFight().text;
const [header, ...body] = text.split("\n");
for (const bad of ["{", "null", "{}", JSON.stringify({ t: Number.MAX_SAFE_INTEGER, e: "tick" })]) {
  assert.throws(() => parseRecording([header, bad, ...body].join("\n")),
    (err) => err.reason === "invalid-line" && err.details.line === 2);
}
assert.equal(parseRecording(text + '\n{"t":').lastTick, recording.lastTick);
assert.throws(() => parseRecording(text + "\n{\n"), { reason: "invalid-line" });
assert.throws(() => parseRecording([JSON.stringify({ ...JSON.parse(header), format: 7 }), ...body].join("\n")), { reason: "unsupported-format" });
assert.equal(playOn(132, 0).engine.encounter.axeSetsSinceStrangle, 0);
assert.equal(playOn(132, 2).engine.encounter.axeSetsSinceStrangle, 1);

// Exercise the listener without opening a browser, including an opener navigated to a different origin.
const { listenForRecordingTakeover } = await import("../client/replay/recordingTakeover.js");
const replies = [];
const opener = { postMessage: (message) => replies.push(message) };
const origin = "https://sim.example";
let listener, entered = 0;
globalThis.window = { location: { origin, search: "?takeover=opener" }, opener,
  addEventListener: (_, fn) => { listener = fn; }, removeEventListener: () => { listener = null; } };
const stop = listenForRecordingTakeover({ enterEncounter: () => entered++, notify() {} });
const data = { type: "openscim:takeover", version: 1, recording: text, tick: 62 };
listener({ source: {}, origin, data });
for (const other of ["null", "https://outside.wiki.example", "https://unrelated.example"]) listener({ source: opener, origin: other, data });
assert.equal(replies.length, 1);
for (const invalid of [{ version: 2 }, { tick: "62" }, { tick: -1 }, { kind: [] }, { recording: {} }]) {
  listener({ source: opener, origin, data: { ...data, ...invalid } });
  assert.equal(replies.at(-1).reason, "invalid-message");
}
assert.equal(entered, 0);
listener({ source: opener, origin: "https://outside.wiki", data });
assert.equal(entered, 1);
stop();
delete globalThis.window;

// A late start stays practice after a serialized replay or a restart.
const { rebuildEngineAtReplayFrame } = await import("../client/engine/replay.js");
const { createCombatAchievementsTracker } = await import("../client/combatAchievements/tracker.js");
const { createCombatAchievementsStore } = await import("../client/combatAchievements/store.js");
{
  const { engine } = playOn(132, 0);
  const tracker = createCombatAchievementsTracker({ store: createCombatAchievementsStore({ getItem: () => null, setItem() {} }) });
  const config = JSON.parse(JSON.stringify(engine.getEngineRunConfig()));
  const frames = [{ input: null, actions: [], events: [], state: {} }];
  for (let t = 133; t <= 135; t++) {
    const input = meAt(t);
    engine.advanceTick(input);
    frames.push({ input, actions: [], events: engine.getLastTickEvents(), state: engine.getState() });
    tracker.observe(engine, engine.getLastTickEvents());
    assert.ok(tracker.currentRun().assisted.has("started part-way"));
  }
  const rebuilt = rebuildEngineAtReplayFrame(config, frames, 3, objTypeLoader);
  assert.ok(rebuilt);
  assert.deepEqual(rebuilt.getEncounterSnapshot(), engine.getEncounterSnapshot());
  assert.deepEqual(rebuilt.player().position, engine.player().position);
  rebuilt.clearReplayTakeoverWork();
  for (const run of [rebuilt, engine]) {
    run.reset();
    run.advanceTick(meAt(133));
    tracker.observe(run, run.getLastTickEvents());
    assert.ok(tracker.currentRun().assisted.has("started part-way"));
    assert.equal(tracker.currentRun().before, undefined);
  }
}

console.log("Vardorvis taken over from a recording plays on from its moment");
