// A run that takes over a recorded fight with Araxxor (client/engine/recordingTakeover.js, encounters/araxxor/
// takeover.js) plays on as the recording had it: where he stands, his hitpoints, his clock (his next attack, the
// attacks since his special, the next hatch), his enrage, the eggs and their order, the araxytes, the acid; while
// something is under way, from the tick before it. The recording is written by test/araxxor-recording.mjs. Needs no
// cache.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeAraxxorFight, bossAt, meAt, acidAt, eggTiles, pattern, pools } = await import("./araxxor-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const recording = parseRecording(writeAraxxorFight().text);
const ownNotes = (taken) => taken.notes.filter((note) => /restarted|boss-|eggs-/.test(note));
function playOn(T, count = 0) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const actor = (id) => engine.worldState.actors.get(id);
  const ids = () => [...engine.worldState.actors.keys()].filter((id) => id !== "player").sort();
  for (let n = 1; n <= count; n++) engine.advanceTick(taken.config.startPosition);
  return { taken, engine, encounter: engine.encounter, boss: () => actor("araxxor"), actor, ids, takeover: taken.config.encounterConfig.options.takeover };
}

{
  // 40: six attacks since he came up on 2, the seventh (his special, the acid ball for green) due on 44; the
  // Acidic of 23 off its egg, its next spit on 41; the next egg on 65.
  const { taken, encounter, boss, actor, ids } = playOn(40);
  assert.equal(taken.kind, "araxxor");
  assert.equal(taken.tick, 40);
  assert.deepEqual(ownNotes(taken), []);
  assert.deepEqual(taken.config.startPosition, meAt);
  assert.deepEqual(encounter.getDefaultPlayerStart(), meAt);
  assert.deepEqual([encounter.pattern, encounter.colour, encounter.special], [pattern, "green", "ball"]);
  assert.deepEqual([encounter.spawned, encounter.spawnTick, encounter.attacks, encounter.sinceSpecial], [true, -38, 6, 6]);
  assert.deepEqual([encounter.nextAttackTick, encounter.nextHatchTick, encounter.enraged], [4, 25, false]);
  assert.deepEqual(encounter.eggs.map((egg) => egg.state), ["hatched", ...Array(8).fill("egg")]);
  assert.deepEqual([boss().position, boss().vitals.hp, boss().facing, boss().combat.nextActionTick, boss().combat.lastAttackTick], [bossAt, 720, 1280, 4, -2]);
  assert.deepEqual(ids(), ["araxxor", "araxyte-0", ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => "araxxor-egg-" + n)].sort());
  const acidic = actor("araxyte-0");
  assert.deepEqual([acidic.npcTypeId, acidic.position, acidic.vitals.hp, acidic.combat.nextActionTick, acidic.combat.lastAttackTick], [13675, acidAt(40), 58, 1, -5]);
  assert.deepEqual(encounter.araxytes.get("araxyte-0"), { type: "acidic", hatchTick: -17, wakeTick: -12, fuse: null });
  // He plays on: the special on 4, his acid ball at the player 3 tiles off him, on the run's tick 6.
  const on = playOn(40, 6);
  assert.equal(on.encounter.sinceSpecial, 0);
  assert.equal(on.encounter.nextAttackTick, 4 + 6);
  assert.ok(on.encounter.ball, "the ball is out");
}

{
  // The ball thrown on 44 and rolling until it is gone on 50, its blobs landing until 52; the Acidic's death on 52
  // and its acid until 56: the run begins on 43, the tick before the throw.
  for (const T of [44, 45, 48, 52, 53, 56]) {
    const taken = takeOverRecording(recording, T);
    assert.equal(taken.tick, 43, `from ${T}`);
    assert.ok(ownNotes(taken).includes("attack-restarted"), `from ${T}`);
  }
  assert.ok(takeOverRecording(recording, 53).notes.includes("burst-restarted"));
  const { encounter, boss } = playOn(53);
  assert.deepEqual([encounter.sinceSpecial, encounter.nextAttackTick, boss().vitals.hp], [6, 1, 720]);
  assert.equal(takeOverRecording(recording, 57).tick, 57);
}

{
  // 58: the Acidic dead, the ball's acid lying; two attacks since the special.
  const { taken, encounter, ids } = playOn(58);
  assert.deepEqual(ownNotes(taken), []);
  assert.deepEqual([encounter.sinceSpecial, encounter.attacks, encounter.nextAttackTick, encounter.nextHatchTick], [2, 9, 4, 7]);
  assert.deepEqual([...encounter.pools.values()].sort(), [...pools].sort());
  assert.ok(!ids().includes("araxyte-0"));
}

{
  // 66: the Mirrorback hatched on 65, waking on 70; the Ruptura's egg hit for 10, the next egg on 107.
  const { encounter, actor, ids } = playOn(66);
  assert.deepEqual(encounter.eggs.map((egg) => egg.state), ["hatched", "hatched", ...Array(7).fill("egg")]);
  assert.equal(encounter.nextHatchTick, 107 - 66);
  const mirrorback = actor("araxyte-1");
  assert.deepEqual([mirrorback.npcTypeId, mirrorback.position, mirrorback.vitals.hp, mirrorback.combat.nextActionTick, mirrorback.deathPolicy], [13671, eggTiles[1], 58, 4, "queued"]);
  assert.deepEqual(encounter.araxytes.get("araxyte-1"), { type: "mirrorback", hatchTick: -1, wakeTick: 4, fuse: null });
  assert.equal(actor("araxxor-egg-2").vitals.hp, 65 - 10);
  assert.ok(!ids().includes("araxxor-egg-1"));
  // The egg's damage carries over to its araxyte: the Ruptura hatches on 107 with 48.
  const on = playOn(66, 41);
  assert.equal(on.actor("araxyte-2")?.vitals.hp, 58 - 10);
}

{
  // His enrage on 71, his body changed on 73: from 72 the run begins on 70, with him at 220, and enrages on its
  // first tick; from 74 he is enraged, his first cleave due on 76.
  const at72 = playOn(72);
  assert.equal(at72.taken.tick, 70);
  assert.deepEqual(ownNotes(at72.taken), ["enrage-restarted"]);
  assert.deepEqual([at72.encounter.enraged, at72.boss().vitals.hp], [false, 220]);
  const on = playOn(72, 1);
  assert.deepEqual([on.encounter.enraged, on.encounter.nextAttackTick], [true, 1 + 5]);
  const { encounter, boss } = playOn(74);
  assert.deepEqual([encounter.enraged, encounter.enragedBody, encounter.nextAttackTick, encounter.attacks], [true, true, 2, 11]);
  assert.deepEqual([boss().combat.attackSpeed, boss().combat.attackRange], [4, 2]);
  assert.equal(encounter.nextHatchTick, 107 - 74); // the egg after one hatched before the enrage: 42 ticks on
  // His cleave on 76, until his cut: from 77 the run begins on 75.
  assert.equal(takeOverRecording(recording, 77).tick, 75);
}

{
  // Before he comes up, there is nothing to take over; on 2, as he comes up, the clock starts there.
  assert.throws(() => takeOverRecording(recording, 1), (error) => error instanceof RecordingError && error.reason === "boss-not-seen");
  const { encounter } = playOn(2);
  assert.deepEqual([encounter.spawned, encounter.spawnTick, encounter.nextAttackTick, encounter.nextHatchTick], [true, 0, 6, 21]);
}

console.log("araxxor takeover: ok");
