// Taking over a recorded fight with the Archive Guardian (encounters/archive-guardian/takeover.js,
// ArchiveGuardianEncounter.restore), on a made-up recording of one (archive-guardian-recording.mjs): what is read back
// at each moment, and it playing on from there.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeArchiveGuardianFight, meAt, mushroomTiles } = await import("./archive-guardian-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const recording = parseRecording(writeArchiveGuardianFight().text);
function playOn(T, count = 0) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const guardian = () => engine.worldState.actors.get("archive-guardian");
  const events = [];
  for (let n = 1; n <= count; n++) {
    engine.advanceTick(taken.config.startPosition);
    events.push(engine.getLastTickEvents());
  }
  return { taken, takeover: taken.config.encounterConfig.options.takeover, engine, encounter: engine.encounter, guardian, events };
}
const clipsOf = (tickEvents) =>
  tickEvents.filter((event) => event.type === "inferno_visual").flatMap((event) => (event.animations ?? []).filter((a) => a.actorId === "archive-guardian").map((a) => a.clipId));
const firstClip = (events, clips) => {
  const n = events.findIndex((tickEvents) => clipsOf(tickEvents).some((clip) => clips.includes(clip)));
  return n < 0 ? null : n + 1;
};

{
  // Before it is touched: not begun, the run's own waking.
  const { taken, takeover } = playOn(10);
  assert.equal(taken.kind, "archive_guardian");
  assert.equal(takeover.begun, false);
  assert.ok(taken.notes.includes("fight-not-begun"));
}

{
  // Waking, 17: touched on 15, it flies on 20 and throws its rocks on 24.
  const { takeover, guardian, events, encounter } = playOn(17, 7);
  assert.deepEqual([takeover.phase, takeover.fliesAt, takeover.boss.hp], ["waking", 3, 550]);
  assert.equal(encounter.phase, "flying");
  assert.equal(guardian().npcTypeId, 16659);
  assert.equal(firstClip(events, ["rocks", "slam", "mushrooms"]), 7);
}

{
  // 26: its rocks of 24 still on their way: from 23, the tick before it threw them, which it throws again.
  const { taken, takeover, events } = playOn(26, 2);
  assert.equal(taken.tick, 23);
  assert.ok(taken.notes.includes("attack-restarted"));
  assert.deepEqual([takeover.phase, takeover.nextAt, takeover.shield, takeover.attacksSinceMushrooms], ["flying", 1, 550, 0]);
  assert.equal(firstClip(events, ["rocks", "slam", "mushrooms"]), 1);
}

{
  // 45: its mushrooms of 44 growing, ripe on 47 (the first, beside the player, bursting then); its next turn on 49
  // (rocks: not its mushrooms again so soon); its shield 320 (100 and 130 off).
  const { takeover, encounter, events } = playOn(45, 2);
  assert.deepEqual([takeover.shield, takeover.nextAt, takeover.sownSinceUp, takeover.attacksSinceMushrooms], [320, 4, true, 0]);
  assert.deepEqual(takeover.mushrooms, mushroomTiles.map((tile) => ({ tile, bornAt: -1, burstAt: null })));
  assert.deepEqual(encounter.getSnapshot().state.mushrooms.map(({ stage }) => stage), ["bursting", "ripe"]);
  const later = playOn(45, 4);
  assert.equal(firstClip(later.events, ["rocks", "slam", "mushrooms"]), 4);
  assert.deepEqual(clipsOf(later.events[3]), ["rocks"]);
  assert.equal(events.length, 2);
}

{
  // 51 (from 48, its rocks of 49 on their way): the south-west battery died on 46, its blast on 50 still to come.
  const { taken, takeover, engine, guardian } = playOn(51, 2);
  assert.equal(taken.tick, 48);
  assert.deepEqual(takeover.batteries[0], { id: "archive-battery-sw", destroyedAt: -2 });
  assert.ok(engine.worldState.actors.has("archive-battery-sw-rubble"));
  assert.equal(guardian().vitals.hp, 320 - 220);
}

{
  // 54: its shield broken on 53, falling: it lands on 56.
  const { takeover, encounter, guardian } = playOn(54, 2);
  assert.deepEqual([takeover.phase, takeover.fallsAt, takeover.health], ["falling", 2, 1100]);
  assert.equal(encounter.phase, "grounded");
  assert.equal(guardian().npcTypeId, 16660);
  assert.equal(encounter.riseAt, 2 + 35);
}

{
  // 62: on the ground since 56 at 900, a vine of 61 out; the next on 64, and it rises on 91.
  const { takeover, engine, encounter } = playOn(62, 29);
  assert.deepEqual([takeover.phase, takeover.health, takeover.landedAt, takeover.riseAt, takeover.nextVineAt], ["grounded", 900, -6, 29, 2]);
  assert.deepEqual(takeover.vines, [{ tile: [32, 25], bornAt: -1 }]);
  assert.equal(encounter.phase, "flying");
  assert.equal(encounter.vineCount, 1 + 8); // 64 to 85: its last vines 6 ticks before it rises
  assert.ok(!engine.worldState.actors.has("archive-guardian-vine-1")); // 61's, gone on 74
}

{
  // 95: risen on 91 at 650: its Defence and Magic by the 450 it took; its rocks on 96.
  const { takeover, guardian, events } = playOn(95, 1);
  assert.deepEqual([takeover.health, takeover.shield, takeover.risen, takeover.nextAt], [650, 550, true, 1]);
  assert.deepEqual(takeover.stats, { defence: 206, magic: 301 });
  assert.deepEqual([guardian().formulaStats.levels.defence, guardian().formulaStats.levels.magic], [206, 301]);
  assert.equal(firstClip(events, ["rocks", "slam", "mushrooms"]), 1);
}

{
  // 118: on the ground again at 350, under a third: the simulator's Guardian rises at once (the game's waited for a
  // vine's tick, 122).
  const { takeover, encounter } = playOn(118, 1);
  assert.deepEqual([takeover.phase, takeover.enraged, takeover.health], ["grounded", false, 350]);
  assert.deepEqual([encounter.phase, encounter.enraged], ["flying", true]);
}

{
  // 125: enraged since 122: its mushrooms on 127, its Hyper Beam on 132.
  const { takeover, events } = playOn(125, 7);
  assert.deepEqual([takeover.enraged, takeover.enragedNext, takeover.nextAt], [true, "mushrooms", 2]);
  assert.equal(firstClip(events, ["mushrooms"]), 2);
  assert.equal(firstClip(events, ["beam"]), 7);
}

{
  // 135: its Hyper Beam of 132 on its way, landing on 142; its mushrooms on 147.
  const { takeover, engine } = playOn(135, 7);
  assert.deepEqual([takeover.beam, takeover.enragedNext, takeover.nextAt], [{ firedAt: -3, landsAt: 7 }, "mushrooms", 12]);
  assert.ok(engine.damageHistory.some((hit) => hit.tick === 7 && hit.source === "Hyper Beam"), "the beam lands on 142");
}

{
  // 155: its shield broken while enraged on 154 (the hit on that tick the shield's): down, beaming, at 350.
  const { takeover, encounter } = playOn(155, 1);
  assert.deepEqual([takeover.phase, takeover.enraged, takeover.health], ["grounded", true, 350]);
  assert.deepEqual([encounter.phase, encounter.enraged], ["grounded", true]);
}

// Dead: refused.
assert.throws(() => takeOverRecording(recording, 165), (error) => error instanceof RecordingError && error.reason === "boss-dead");
assert.deepEqual(meAt(33), [31, 30]);

console.log("Archive Guardian takeover: ok");
