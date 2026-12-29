// A run that takes over a recorded fight with the Maggot King (client/engine/recordingTakeover.js, encounters/
// maggot-king/takeover.js) plays on as the recording had it: where he stands, his hitpoints, his rotation (near or
// far, the style, the turns taken), the bile and carrion on the floor, the larvae; while he attacks, from the tick
// before that turn. The recording is written by test/maggot-king-recording.mjs. Needs no cache.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeMaggotKingFight, meAt, kingAt, larvaAt, slamTiles, splatTiles } = await import("./maggot-king-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const recording = parseRecording(writeMaggotKingFight().text);
const sorted = (tiles) => tiles.map((tile) => tile.join()).sort();
function playOn(T, count = 0) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const king = () => engine.worldState.actors.get("maggot-king");
  const larvae = () => [...engine.worldState.actors.values()].filter((actor) => actor.id.startsWith("maggot-larva-") && actor.alive);
  for (let n = 1; n <= count; n++) engine.advanceTick(taken.config.startPosition);
  return { taken, engine, encounter: engine.encounter, king, larvae, floor: () => engine.encounter.floor.snapshot() };
}

{
  // In the magic rotation, 50: two spits taken (41, 46), the next due on 51; the bile of the spit of 46 (landed on 48)
  // falls on 51, on its splat's tiles; the poisonous bile and the carrion that lie; the larva crawling east on row 34.
  const { taken, encounter, king, larvae, floor } = playOn(50);
  assert.equal(taken.kind, "maggot_king");
  assert.equal(taken.tick, 50);
  assert.deepEqual(taken.config.startPosition, meAt(50));
  assert.deepEqual(encounter.getDefaultPlayerStart(), meAt(50));
  const takeover = taken.config.encounterConfig.options.takeover;
  assert.deepEqual([takeover.phase, takeover.style, takeover.rotationLeft, takeover.nextAt], ["distant", "magic", [2, 6], 1]);
  assert.deepEqual([king().position, king().vitals.hp], [kingAt(50), 950]); // hit for 300 on 50
  assert.deepEqual([encounter.phase, encounter.style, encounter.speed, encounter.movement, encounter.nextAt], ["distant", "magic", 5, "far", 1]);
  assert.ok(encounter.attacksLeft >= 2 && encounter.attacksLeft <= 6);
  assert.deepEqual(sorted(floor().carrion), ["26,35", "34,35"]);
  assert.deepEqual(sorted(floor().poisonBile), sorted(splatTiles(4, "range")));
  assert.deepEqual(sorted(floor().stickyBile), sorted(splatTiles(41, "magic")));
  assert.deepEqual(encounter.incoming, [{ kind: "bile", tiles: splatTiles(46, "magic"), landsAt: 1 }]);
  // The larva killed on 50 is not there; its row was known.
  assert.deepEqual(larvae(), []);
  const at45 = playOn(45);
  assert.deepEqual(at45.larvae().map((larva) => [larva.position, larva.state.row, larva.state.direction, larva.state.side]), [[larvaAt(45), 34, 1, "west"]]);
  assert.equal(at45.encounter.larvae.nextSide, "east");
}

{
  // He plays on: the spit of 51 comes on the run's first tick, magic; the sticky bile falls where it splat.
  const { encounter, engine, floor } = playOn(50, 1);
  assert.equal(engine.worldState.tick, 1);
  assert.deepEqual(sorted(floor().stickyBile), sorted([...splatTiles(41, "magic"), ...splatTiles(46, "magic")]));
  assert.equal(encounter.nextAt, 1 + 5);
}

{
  // In the screech of 28 (its carrion lies on 37): from 27, the screech next, the rotation over.
  const { taken, encounter } = playOn(30);
  assert.equal(taken.tick, 27);
  assert.ok(taken.notes.includes("screech-restarted"));
  assert.deepEqual([encounter.attacksLeft, encounter.nextAt, encounter.speed, encounter.style], [0, 1, 6, "range"]);
  // A spit just thrown (41, landing on 43): from 40, the spit taken again.
  const spit = playOn(42);
  assert.equal(spit.taken.tick, 40);
  assert.ok(spit.taken.notes.includes("attack-restarted"));
  assert.deepEqual([spit.encounter.nextAt, spit.encounter.style], [1, "magic"]);
  assert.ok(spit.encounter.attacksLeft >= 4);
  // The larva coming down on 38 (the screech over on 37): its row not known yet, one it can still reach; it lands on 39.
  const coming = playOn(38);
  const [larva] = coming.larvae();
  assert.deepEqual([coming.taken.tick, larva.position, larva.state.landsAt, larva.state.row >= 33 && larva.state.row <= 36], [38, larvaAt(38), 1, true]);
}

{
  // After the screech of 61 at 950, before his first slam: he has gone down to the bones, near; 11 ticks after the
  // screech (below 1050) the slam is due. The far rotations so far were ranged then magic: the next far one ranged.
  const { taken, encounter, king, larvae } = playOn(70);
  assert.deepEqual([encounter.phase, encounter.movement, encounter.nextAt, encounter.speed], ["melee", "near", 2, 4]);
  assert.deepEqual([king().vitals.hp, king().position], [950, kingAt(70)]);
  assert.ok(encounter.attacksLeft >= 4);
  assert.equal(encounter.style, "magic");
  // The second larva, still coming down (37 on 70): a row it can still reach.
  assert.deepEqual(larvae().map((l) => [l.position, l.state.side, l.state.landsAt, l.state.row <= 36]), [[[37, 37], "east", 2, true]]);
  assert.equal(encounter.larvae.nextSide, "west");
  // Nothing taken again, nothing late, his hitpoints those of his health bar.
  for (const note of ["screech-restarted", "attack-restarted", "turn-late", "boss-hitpoints-differ-from-bar"]) assert.ok(!taken.notes.includes(note), note);
}

{
  // The slam of 76 is told by its debris alone (its sequence is not sent again): from 75. The slam of 72 has landed;
  // he has not moved since it began: he holds.
  const { taken, encounter } = playOn(77);
  assert.equal(taken.tick, 75);
  assert.deepEqual([encounter.movement, encounter.slam], ["hold", { tiles: slamTiles(72), landsAt: -1 }]);
  assert.equal(encounter.lastHitAt, 72 - 75); // the player's last swing at him, on 72
  // At 79 (both slams landed): the next one due on 80.
  const after = playOn(79);
  assert.deepEqual([after.taken.tick, after.encounter.nextAt, after.encounter.slam.landsAt], [79, 1, -1]);
  assert.ok(after.encounter.attacksLeft >= 2);
}

{
  // Before his first turn: he spits on his fourth tick, as he does at the start.
  const { taken, encounter } = playOn(2);
  assert.deepEqual([taken.tick, encounter.begun, encounter.nextAt, encounter.phase, encounter.style], [2, false, 2, "distant", "range"]);
}

{
  // He plays on through his rotation: from 50 (hit to 950), the screech that ends it sends him down to the bones.
  const { encounter } = playOn(50, 40);
  assert.ok(encounter.screechAt > 0);
  assert.equal(encounter.phase, "melee");
  // A larva taken over in the air lands and crawls (38: it lands on 39).
  const { larvae } = playOn(38, 12);
  const [larva] = larvae();
  assert.ok(larva.position[1] <= 36 && larva.position[1] === larva.state.row);
}

{
  // A tick past the recording's end is refused.
  assert.throws(() => takeOverRecording(recording, 90), (error) => error instanceof RecordingError);
}

console.log("maggot king takeover: ok");
