// A run that takes over a recorded fight with the Leviathan (client/engine/recordingTakeover.js, encounters/leviathan/
// takeover.js) plays on as the recording had it: its volley and how far into it, its next orb, the orbs and rocks in
// the air, the roar to come, the rocks that lie, the stun, a lightning under way, the next special, the enrage and
// the pathfinder. The recording is written by test/leviathan-recording.mjs. Needs no cache.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { lightningSectors } = await import("../client/encounters/leviathan/geometry.js");
const { writeLeviathanFight, bossAt, meAt, strikes } = await import("./leviathan-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const recording = parseRecording(writeLeviathanFight().text);
const ownNotes = (taken) => taken.notes.filter((note) => !/rune-pouch|timers|attack-style/.test(note));
function playOn(T, count = 0) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const events = [];
  for (let n = 1; n <= count; n++) {
    engine.advanceTick(taken.config.startPosition);
    for (const event of engine.getLastTickEvents()) events.push({ tick: n, ...event });
  }
  const actor = (id) => engine.worldState.actors.get(id);
  return { taken, engine, encounter: engine.encounter, boss: () => actor("leviathan"), actor, events, takeover: taken.config.encounterConfig.options.takeover };
}
const graphicsOf = (events, id) => events.filter((e) => e.type === "inferno_visual").flatMap((e) => e.graphics.filter((g) => g.spotAnimId === id).map((g) => ({ tick: e.tick, tile: g.target.position })));
const clipsOf = (events, clip) => events.filter((e) => e.type === "inferno_visual").flatMap((e) => e.animations.filter((a) => a.clipId === clip && a.actorId === "leviathan").map(() => e.tick));
const orbTicks = (events) => events.filter((e) => e.type === "zuk_attack").map((e) => e.tick);

{
  // Not up yet: refused.
  assert.throws(() => takeOverRecording(recording, 1), (error) => error instanceof RecordingError && error.reason === "boss-not-seen");
}

{
  // 10: the first volley, two orbs sent (6 and 9), both in the air; the next on 12. Not yet hurt, so post-quest
  // as asked by no one, and so noted.
  const { taken, encounter, boss } = playOn(10);
  assert.equal(taken.kind, "leviathan");
  assert.deepEqual(ownNotes(taken), ["version-not-yet-shown", "next-special-guessed"]);
  assert.deepEqual(taken.config.startPosition, meAt(10));
  assert.deepEqual([encounter.surfaced, encounter.volley, encounter.orbs, encounter.nextAttackTick], [true, 0, 2, 2]);
  assert.deepEqual(encounter.inFlight, [{ style: "magic", lands: 1 }, { style: "range", lands: 4 }]);
  assert.deepEqual([boss().position, boss().vitals.hp, boss().combat.nextActionTick, boss().combat.lastAttackTick], [bossAt, 900, 2, -1]);
  // It plays on: orbs every 3 ticks from 2, the first volley's last on 11; both in the air land.
  const on = playOn(10, 12);
  assert.deepEqual(orbTicks(on.events), [2, 5, 8, 11]);
  assert.deepEqual(on.events.filter((e) => e.type === "hitsplat_spawned" && e.targetId === "player").map((e) => e.tick).slice(0, 2), [1, 4]);
}

{
  // 22: the volley's six orbs sent, its roar due on 24 and the next orb on 29.
  const { taken, encounter } = playOn(22);
  assert.deepEqual(ownNotes(taken), ["next-special-guessed"]);
  assert.deepEqual([encounter.volley, encounter.orbs, encounter.nextAttackTick, encounter.firstRoar], [0, 0, 7, true]);
  const on = playOn(22, 8);
  assert.deepEqual(clipsOf(on.events, "roar"), [2]);
  assert.equal(on.encounter.volley, 1);
  assert.deepEqual(orbTicks(on.events), [7]);
  assert.equal(on.encounter.firstRoar, false);
}

{
  // 24: the roar: its chip next tick, its three rocks (the player's and the two that tell the lightning) falling to
  // 31, two loose ones to 30 and 32; the second volley from 29.
  const { taken, encounter } = playOn(24);
  assert.deepEqual(ownNotes(taken), []);
  assert.deepEqual([encounter.volley, encounter.nextSpecial, encounter.firstRoar, encounter.nextAttackTick], [1, "lightning", false, 5]);
  assert.deepEqual(encounter.falling.map(({ tile, lands }) => [tile, lands]), [[[43, 33], 7], [[25, 36], 7], [[41, 36], 7], [[30, 28], 6], [[40, 30], 8]]);
  const on = playOn(24, 7);
  assert.ok(on.events.some((e) => e.type === "hitsplat_spawned" && e.targetId === "player" && e.tick === 1), "the chip");
  assert.deepEqual([...on.encounter.rubble.values()].sort(), [[25, 36, 0], [41, 36, 2], [43, 33, 1]]);
}

{
  // 76 and 80: stunned from the west on 74, until 88; 10 dealt from the front on 78. The rocks of three roars lie.
  const { encounter, boss } = playOn(76);
  assert.deepEqual(encounter.stun, { since: -2, until: 12, face: [-9, 0], dealt: 0 });
  assert.deepEqual([encounter.volley, encounter.orbs, encounter.stuns], [3, 3, 0]);
  assert.equal(boss().lockedFacing, boss().facing);
  assert.deepEqual([...encounter.rubble.keys()].sort(), ["25,36", "41,31", "41,36", "42,32", "43,33"]);
  assert.equal(playOn(80).encounter.stun.dealt, 10);
}

{
  // 95: the lightning since 82, its last strike's sector and where the player stood, two of its orbs in the air;
  // the next special the smoke. It strikes on to 123 and the second volley comes on 130.
  const { taken, encounter } = playOn(95);
  assert.deepEqual(ownNotes(taken), []);
  assert.deepEqual([encounter.special.kind, encounter.special.start, encounter.special.sector, encounter.special.seen], ["lightning", -13, strikes.get(95), meAt(94)]);
  assert.deepEqual([encounter.nextSpecial, encounter.stuns, encounter.volley, encounter.orbs], ["smoke", 1, 1, 0]);
  const on = playOn(95, 36);
  const struck = [...new Set(graphicsOf(on.events, 2503).map(({ tick }) => tick))];
  assert.deepEqual(struck, Array.from({ length: 28 }, (_, n) => n + 1));
  const first = graphicsOf(on.events, 2503).filter(({ tick }) => tick === 1).map(({ tile }) => String(tile)).sort();
  assert.deepEqual(first, lightningSectors[strikes.get(96)].map(String).sort(), "the strike after the last one recorded");
  // The two in the air land (with the orbs of its own strikes after them).
  const landed = graphicsOf(on.events, 2504).map(({ tick, tile }) => tick + ":" + tile);
  assert.deepEqual(landed.filter((orb) => /^[123]:/.test(orb)), ["1:27,32", "3:30,42"]);
  assert.deepEqual(clipsOf(on.events, "lightningEnd"), [29]);
  assert.deepEqual(orbTicks(on.events), [35]);
}

{
  // 135: enraged on 134 (its hitpoints to 170): the pathfinder due on 137 in the north-west, orbs from 139, the
  // next rocks on 142, the enrage's rock falling to 141.
  const { taken, encounter, boss } = playOn(135);
  assert.deepEqual(ownNotes(taken), []);
  assert.deepEqual([encounter.enraged, encounter.nextAttackTick, encounter.nextEnrageRockTick, encounter.rockWaves], [true, 4, 7, 1]);
  assert.equal(boss().vitals.hp, 170);
  const on = playOn(135, 5);
  assert.deepEqual(on.actor("abyssal-pathfinder")?.position, [27, 41], "come on 2, its first step on 5");
  assert.deepEqual(orbTicks(on.events), [4]);
  // 145: the pathfinder walking east along the north side.
  const later = playOn(145);
  assert.deepEqual(later.actor("abyssal-pathfinder").position, [32, 41]);
  assert.deepEqual(later.encounter.pathfinder, { walkTick: -5, destination: 1 });
  assert.deepEqual(playOn(145, 1).actor("abyssal-pathfinder").position, [33, 41]);
}

console.log("leviathan takeover: ok");
