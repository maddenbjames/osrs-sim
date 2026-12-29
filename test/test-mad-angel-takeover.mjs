// Taking over a recorded fight with the Mad Angel (encounters/mad-angel/takeover.js, MadAngelEncounter.restore), on a
// made-up recording of one (mad-angel-recording.mjs): what is read back at each moment, and her playing on from there.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeMadAngelFight, meAt, angelStart, ballTiles } = await import("./mad-angel-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const recording = parseRecording(writeMadAngelFight().text);
function playOn(T, count = 0) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const angel = () => engine.worldState.actors.get("mad-angel");
  const events = [];
  for (let n = 1; n <= count; n++) {
    engine.advanceTick(taken.config.startPosition);
    events.push(engine.getLastTickEvents());
  }
  return { taken, takeover: taken.config.encounterConfig.options.takeover, engine, encounter: engine.encounter, angel, events };
}
const clipsOf = (tickEvents) => tickEvents.filter((event) => event.type === "inferno_visual").flatMap((event) => (event.animations ?? []).map((a) => a.clipId));

{
  // Waking, 2: she wakes on 0 and is up on 3; her first swing on 4.
  const { taken, takeover, encounter, engine, events } = playOn(2, 2);
  assert.equal(taken.kind, "mad_angel");
  assert.deepEqual([takeover.phase, takeover.wakeAt, takeover.awakeAt, takeover.nextAt, takeover.round], ["waking", -2, 1, 2, []]);
  assert.deepEqual(engine.player().position, meAt(2));
  assert.equal(encounter.phase, "fighting");
  assert.deepEqual(clipsOf(events[1]), ["melee"]);
}

{
  // A swing in flight (4, landing on 6): from 3, the swing taken again on the run's first tick.
  const { taken, takeover } = playOn(5);
  assert.equal(taken.tick, 3);
  assert.ok(taken.notes.includes("attack-restarted"));
  assert.deepEqual([takeover.phase, takeover.nextAt, takeover.standards], ["fighting", 1, 0]);
  // Three swings taken (4, 10, 16): her special next, on 22.
  const at20 = playOn(20);
  assert.deepEqual([at20.takeover.standards, at20.takeover.nextAt, at20.takeover.special], [3, 2, null]);
}

{
  // In the sweep drawn on 22: one cleave taken (28, across to her left); facing west, the next on 34, then 40 and 46.
  const { takeover, encounter, angel, events } = playOn(30, 4);
  assert.deepEqual(takeover.special, { name: "sweep", startedAt: -8, endsAt: 17, side: "left", facing: "W", cleaves: 4, every: 6, done: 1 });
  assert.deepEqual([takeover.round.sort(), takeover.lastSpecial, takeover.nextAt], [["blast", "smite"], "sweep", 17]);
  assert.equal(angel().lockedFacing, 512); // west
  assert.ok(encounter.special.swept.length > 0); // the cleave of 34 has fallen
  assert.ok(clipsOf(events[3]).some((clip) => clip.startsWith("sweep_left_")));
  // 41: three cleaves taken, the last (40) seen by its dust alone: still on her left; her reset on 46, over on 47.
  const at41 = playOn(41, 6);
  assert.deepEqual([at41.takeover.special.done, at41.takeover.special.side], [3, "left"]);
  assert.deepEqual(clipsOf(at41.events[4]), ["sweep_left_reset"]);
  assert.equal(at41.encounter.special, null);
}

{
  // The blast thrown on 70: the ball in flight to its first tile, landing on 76; the player not on it (south-west of
  // her) when the run lands it, so it explodes.
  const { takeover, encounter, events } = playOn(73, 4);
  assert.deepEqual(takeover.special, { name: "blast", startedAt: -3, endsAt: null, flight: 5, throwsLeft: 3, ball: { tile: ballTiles[0], landsAt: 3 } });
  assert.deepEqual([takeover.boss.hp, takeover.round, takeover.nextAt], [550, ["smite"], 3]);
  const drawn = events[0].filter((event) => event.type === "inferno_visual").flatMap((event) => event.projectiles ?? []);
  assert.deepEqual(drawn.map((projectile) => [projectile.target.position, projectile.endDelayCycles]), [[ballTiles[0], 60]]);
  assert.equal(encounter.special, null); // exploded on 3, over on 4
  // 77: the ball bounced back on 76, its hit on her still to land, and her swing of 76: from 75, the player on its tile.
  const bounced = playOn(77, 2);
  assert.equal(bounced.taken.tick, 75);
  assert.ok(bounced.taken.notes.includes("bounce-restarted"));
  assert.deepEqual(bounced.takeover.special.ball, { tile: ballTiles[0], landsAt: 1 });
  assert.equal(bounced.encounter.special.throwsLeft, 2);
  assert.ok(bounced.encounter.special.ball); // thrown again on 2
  // 79: thrown again to its second tile (landing on 82), one throw fewer; her hit by the first bounce counted.
  const again = playOn(79);
  assert.deepEqual([again.takeover.special.throwsLeft, again.takeover.special.ball, again.takeover.boss.hp], [2, { tile: ballTiles[1], landsAt: 3 }, 530]);
  // 85: it exploded on 82, the blast over on 83; her swings during it not counted.
  const after = playOn(85);
  assert.deepEqual([after.takeover.special, after.takeover.standards, after.takeover.nextAt], [null, 0, 3]);
}

{
  // The smite of 106, its strike on 112 to come; the player attacked her on 103 and 107.
  const { takeover, encounter } = playOn(109, 5);
  assert.deepEqual(takeover.special, { name: "smite", startedAt: -3, endsAt: 4, strikes: [3] });
  assert.deepEqual([takeover.round, takeover.maxHitEarned], [[], false]);
  assert.deepEqual([encounter.special, encounter.nextAt], [null, 9]);
  // 114: struck on 112 with Protect from Magic switched on that tick: a maximum hit earned, not spent.
  const struck = playOn(114);
  assert.deepEqual([struck.takeover.maxHitEarned, struck.takeover.magicPrayedTwoTicksAgo, struck.takeover.nextAt], [true, true, 4]);
  assert.equal(struck.encounter.maxHitEarned, true);
}

{
  // "...!" on 118 at 320: enraged, her next special on 122, a fresh round not beginning with the smite.
  const { takeover, encounter } = playOn(120, 2);
  assert.deepEqual([takeover.enraged, takeover.nextAt, takeover.round, takeover.boss.hp], [true, 2, [], 320]);
  assert.ok(encounter.special && encounter.special.name !== "smite");
  // In her enraged sweep (122, to her left): a cleave every 4 ticks, six of them, facing east.
  const swept = playOn(128);
  assert.deepEqual(swept.takeover.special, { name: "sweep", startedAt: -6, endsAt: 19, side: "left", facing: "E", cleaves: 6, every: 4, done: 1 });
  assert.equal(swept.angel().lockedFacing, 1536);
  assert.deepEqual(swept.angel().position, angelStart);
}

{
  // Dead on 140: refused.
  assert.throws(() => takeOverRecording(recording, 140), (error) => error instanceof RecordingError && error.reason === "boss-dead");
}

console.log("Mad Angel takeover: ok");
