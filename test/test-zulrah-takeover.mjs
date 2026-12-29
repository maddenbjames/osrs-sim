// Taking over a recorded fight with Zulrah (encounters/zulrah/takeover.js, ZulrahEncounter.restore), on a made-up
// recording of one (zulrah-recording.mjs): what is read back at each moment, and it playing on from there.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeZulrahFight, hpAt, ids } = await import("./zulrah-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const recording = parseRecording(writeZulrahFight().text);
function playOn(T, count = 0) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const zulrah = () => engine.worldState.actors.get("zulrah");
  const events = [];
  for (let n = 1; n <= count; n++) {
    engine.advanceTick(taken.config.startPosition);
    events.push(engine.getLastTickEvents());
  }
  return { taken, takeover: taken.config.encounterConfig.options.takeover, engine, encounter: engine.encounter, zulrah, events };
}
const visuals = (tickEvents) => tickEvents.filter((event) => event.type === "inferno_visual");
const clipsOf = (tickEvents) => visuals(tickEvents).flatMap((event) => (event.animations ?? []).filter((a) => a.actorId === "zulrah").map((a) => a.clipId));
const firstClip = (events, clips) => {
  const n = events.findIndex((tickEvents) => clipsOf(tickEvents).some((clip) => clips.includes(clip)));
  return n < 0 ? null : n + 1;
};
const projectilesOf = (tickEvents) => visuals(tickEvents).flatMap((event) => (event.projectiles ?? []).map((p) => p.spotAnimId));
const zulrahHits = (engine, n) => engine.damageHistory.filter((hit) => hit.tick === n && hit.source === "Zulrah").length;

{
  // In its shrine before it rises: not begun, the run's own fight.
  const { taken, takeover } = playOn(2);
  assert.equal(taken.kind, "zulrah");
  assert.equal(takeover.begun, false);
  assert.ok(taken.notes.includes("fight-not-begun"));
}

{
  // 5, rising (on 3): every rotation still fits (the run draws one); it cannot be attacked yet; its first venom on 14,
  // 11 ticks after its rise.
  const { taken, takeover, zulrah, events } = playOn(5, 9);
  assert.deepEqual(takeover.candidates.map(({ rotation }) => rotation), [1, 2, 3, 4]);
  assert.ok(taken.notes.includes("rotation-drawn"));
  assert.deepEqual([takeover.phaseState, takeover.nextAt, takeover.hp], ["emerging", 9, 500]);
  assert.equal(firstClip(events, ["shoot"]), 9);
  assert.deepEqual(projectilesOf(events[8]), [1045, 1045]);
  assert.equal(zulrah().untargetable, false);
  assert.equal(playOn(5).zulrah().untargetable, true);
}

{
  // 19: two volleys of four spat (14, 17); the first's clouds down, the second's landing on 20 and 21; its next on 20.
  const { takeover, encounter, events } = playOn(19, 2);
  assert.deepEqual(takeover.done, { attack: 0, venom: 2, snakeling: 0, melee: 0 });
  assert.equal(takeover.nextAt, 1);
  assert.deepEqual(takeover.clouds, [{ tile: [29, 61], expiresAt: 28 }, { tile: [32, 61], expiresAt: 29 }]);
  assert.deepEqual(clipsOf(events[0]), ["shoot"]);
  assert.equal(encounter.activeClouds.length, 4);
  assert.equal(takeover.hp, hpAt(19));
}

{
  // 28: diving (on 27): it comes up on 30, in the next phase of the rotation the run drew.
  const { takeover, events, encounter } = playOn(28, 3);
  assert.deepEqual([takeover.phaseState, takeover.stateUntil], ["submerging", 1]);
  assert.equal(firstClip(events, ["emerge"]), 2);
  assert.equal(encounter.phaseIndex, 1);
}

{
  // 34: up in the east (30), green: rotation 3 only. Its first shot (33) lands on 36, the run's next on 36.
  const { takeover, engine, events, encounter } = playOn(34, 2);
  assert.deepEqual(takeover.candidates, [{ rotation: 3, phaseIndex: 1 }]);
  assert.deepEqual(takeover.shots, [{ magic: false, landsAt: 2 }]);
  assert.equal(zulrahHits(engine, 1), 0);
  assert.equal(zulrahHits(engine, 2), 1);
  assert.deepEqual(clipsOf(events[1]), ["shoot"]);
  assert.deepEqual(encounter.phaseActions.map(({ kind }) => kind), ["attack", "attack", "attack", "snakeling", "snakeling"]);
}

{
  // 50: its first egg (48) hatching on 52 as the phase's list has it (a melee snakeling); its second egg on 51.
  const { takeover, engine, events } = playOn(50, 2);
  assert.deepEqual(takeover.eggs, [{ tile: [32, 64], hatchAt: 2, n: 0 }]);
  assert.deepEqual(projectilesOf(events[0]), [1047]);
  const snakeling = engine.worldState.actors.get("snakeling_1");
  assert.deepEqual([snakeling.npcTypeId, snakeling.position], [ids.melee, [32, 64]]);
}

{
  // 53: the melee snakeling out (hatched 52), the second egg on its way; its dive on 55, 4 ticks after its egg.
  const { takeover, engine, events } = playOn(53, 3);
  assert.deepEqual(takeover.snakelings, [{ type: "melee", tile: [32, 64], hp: 1, bornAt: -1, nextAttackAt: 2 }]);
  assert.equal(firstClip(events, ["submerge"]), 2);
  assert.ok(engine.worldState.actors.has("snakeling_1"));
  assert.ok(engine.worldState.actors.has("snakeling_2"));
}

{
  // 82: red in the middle, its first slam (80) coming down on 85 where the player stood on 79, behind the east pillar:
  // unhurt. Its second on 88.
  const { takeover, encounter, engine, events } = playOn(82, 6);
  assert.deepEqual(takeover.slam, { target: [32, 64], landsAt: 3, nextAt: 6 });
  assert.equal(takeover.phaseState, "attacking");
  assert.equal(playOn(82, 3).encounter.pendingMeleeTarget, null);
  assert.equal(engine.damageHistory.filter((hit) => hit.source === "Zulrah (Melee)").length, 0);
  assert.equal(firstClip(events, ["meleeFocus", "meleeAttack"]), 6);
  assert.equal(encounter.meleeWindupEndTick, 11);
  assert.equal(engine.worldState.actors.size, 6); // the player, Zulrah and the four snakelings out
}

{
  // 94: both slams down (80, 88): its dive on 96, a tick more after a slam that is not followed by another.
  const { takeover, events } = playOn(94, 3);
  assert.deepEqual([takeover.nextKind, takeover.nextAt, takeover.attacksDone], ["dive", 2, 2]);
  assert.equal(firstClip(events, ["submerge"]), 2);
}

{
  // 104: blue in the west, its magic of 102 landing on 105.
  const { takeover, engine, events } = playOn(104, 1);
  assert.deepEqual(takeover.shots, [{ magic: true, landsAt: 1 }]);
  assert.equal(zulrahHits(engine, 1), 1);
  assert.deepEqual(clipsOf(events[0]), ["shoot"]);
}

// Dead (125): nothing to take over.
assert.throws(() => takeOverRecording(recording, 126), (error) => error instanceof RecordingError && error.reason === "boss-dead");

console.log("Zulrah takeover: ok");
