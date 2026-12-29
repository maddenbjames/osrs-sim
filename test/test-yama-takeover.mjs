// A run that takes over a recorded fight with Yama (client/engine/recordingTakeover.js, encounters/yama/takeover.js)
// plays on as the recording had it: the throne, his slots in phases 1 and 2 and where his plan is, the glyphs, the
// specials and flares under way, the streaks and waves, the meteor and the stomp's hold, each Judge and his spells
// and fireballs, the return, phase 3's clock, his attacks there and the bursts under way. The recording is written by
// test/yama-recording.mjs (its player the second of a duo: his room of the Judge is the first's in the run). Needs no
// cache.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeYamaFight, meAt, yamaAt } = await import("./yama-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const recording = parseRecording(writeYamaFight().text);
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
  return { taken, engine, encounter: engine.encounter, full: engine.encounter.full, boss: () => actor("yama"), actor, events, takeover: taken.config.encounterConfig.options.takeover };
}
const clipsOf = (events, clipId, actorId = "yama") => events.filter((e) => e.type === "colosseum_visual").flatMap((e) => e.animations.filter((a) => a.clipId === clipId && a.actorId === actorId).map(() => e.tick));
const autosOf = (events) => events.filter((e) => e.type === "attack_started" && e.sourceId === "yama").map((e) => [e.tick, e.style]);
const phases = (on, count) => {
  const seen = [];
  for (let n = 1; n <= count; n++) {
    on.engine.advanceTick(on.taken.config.startPosition);
    if (seen.at(-1)?.[1] !== on.encounter.full.phase) seen.push([n, on.encounter.full.phase]);
  }
  return seen;
};

{
  // On his throne: the run as a fight from its start. Challenged (10), he comes 3 ticks after the line.
  const throne = playOn(5);
  assert.equal(throne.taken.kind, "yama_full");
  assert.equal(throne.full.phase, "throne");
  assert.equal(throne.boss(), undefined);
  const rising = playOn(12, 3);
  assert.equal(rising.takeover.phase, "rising");
  assert.deepEqual(clipsOf(rising.events, "arrive"), [1]);
  assert.equal(rising.full.phase, "p1");
  assert.equal(rising.full.queue[0].tick, 9, "his first slot 8 ticks after he comes");
}

{
  // 30: phase 1, majority fire, two slots taken (his ranged attack, his fire special on 29, its projectile and impact
  // to come); the next slot on 37 is a magic attack. The player attacked him with a bow.
  const { taken, full, boss } = playOn(30);
  assert.deepEqual(ownNotes(taken), []);
  assert.deepEqual(taken.config.startPosition, meAt(30));
  assert.deepEqual([full.majority, full.phase, full.firstSlotTick, full.pastMark, full.lastPlayerStyle], ["fire", "p1", -9, false, "range"]);
  assert.deepEqual(full.queue[0], { tick: 7, kind: "auto", style: "magic" });
  assert.deepEqual(full.pending.map(({ tick, type }) => [tick, type]).filter(([, type]) => type.startsWith("p1")), [[2, "p1projectile"], [5, "p1impact"]]);
  assert.deepEqual(full.glyphs.map((glyph) => [glyph.element, glyph.state]), [["fire", "lit"], ["fire", "lit"], ["fire", "lit"], ["shadow", "lit"], ["shadow", "lit"]]);
  assert.deepEqual([boss().position, boss().vitals.hp], [yamaAt, 2400]);
  const on = playOn(30, 8);
  assert.deepEqual(autosOf(on.events), [[7, "magic"]]);
}

{
  // 64: the flares came on 63 (one of shadow, one of fire), off on 89; the plan's flares were before his first
  // shadow special; the waves set on 45 came from the west ("L", sent on 51). A Glyph of Fire taken on 40.
  const { full, actor, encounter } = playOn(64);
  assert.equal(full.plan.flaresDone, true);
  assert.deepEqual(full.queue.slice(0, 4).map(({ tick, kind, style, element }) => [tick, kind, style ?? element]), [[5, "auto", "magic"], [13, "auto", "magic"], [21, "auto", "magic"], [29, "special", "shadow"]]);
  assert.deepEqual(encounter.state.run.waveConfig.lines, ["L"]);
  assert.equal(encounter.state.run.waveConfig.startDelay, 45 - 64 + 1);
  assert.deepEqual([full.glyphs[0].state, full.glyphs[0].relightTick], ["dark", 40 + 96 - 64]);
  const flares = ["vf-0", "vf-1"].map(actor);
  assert.deepEqual(flares.map((flare) => [flare.position, flare.despawnTick, flare.vitals.hp]), [[[26, 25], 25, 140], [[38, 33], 25, 140]]);
}

{
  // 100: a streak along row 30 from its west edge since 84; the next slot 101.
  const { full } = playOn(100);
  assert.deepEqual(full.streaks.map(({ startTick, y, from }) => [startTick, y, from]), [[-16, 30, 17]]);
  assert.ok(full.streaks[0].to > 17, "it runs east");
  assert.equal(full.queue[0].tick, 1);
}

{
  // 134 is after "Begone" (133): the run begins on 132, the slot of "Begone" its first tick; the Judge 6 later.
  const on = playOn(134);
  assert.equal(on.taken.tick, 132);
  assert.equal(on.full.pastMark, true, "his hitpoints under the mark at the slot of 125");
  assert.deepEqual(phases(on, 8), [[1, "p1-end"], [7, "judge1"]]);
}

{
  // 141: the Judge since 139, the player moved from his room 50 tiles east to the first's; two spells of his first
  // attack (140), the next attack on 144.
  const { taken, full, actor, boss } = playOn(141);
  assert.deepEqual(taken.config.startPosition, [7, 29]);
  assert.deepEqual([full.phase, full.judge.nextAttackTick, full.judge.attacks, full.judgeRiseUntil], ["judge1", 3, 1, 1]);
  assert.deepEqual(actor("yama-judge").position, [6, 50]);
  assert.deepEqual(full.spells.map((spell) => actor(spell.id).position), [[5, 49], [7, 49]]);
  assert.equal(boss().untargetable, true);
  // 153: his fireball (152) lands on 156; his 5th attack on 157 shakes the cavern 2 later.
  const later = playOn(153, 7);
  assert.deepEqual(later.takeover.judgeFireballs, [{ tile: [7, 47], landTick: 3 }]);
  assert.ok(later.events.some((e) => e.type === "colosseum_visual" && e.tick === 4 && e.animations.some((a) => a.actorId === "yama-judge")), "his next attack on 157");
}

{
  // 167: the Judge dead (165): gone on 170, the player back on 174; phase 2's first slot 6 after.
  const on = playOn(167);
  assert.equal(on.full.phase, "judge1-end");
  assert.deepEqual(on.full.pending.map(({ tick, type }) => [tick, type]), [[3, "judgeGone"], [4, "playerAnimation"], [7, "return"]]);
  assert.deepEqual(phases(on, 8), [[1, "judge1-end"], [7, "p2"]]);
  assert.equal(on.full.queue[0].tick, 13);
}

{
  // 192: phase 2; the meteor on the player since 190, its impact on 194 and gone on 198; no running until it lands.
  // The plan's waves of its second block (220) set on 204.
  const { full, actor } = playOn(192);
  assert.equal(full.phase, "p2");
  assert.deepEqual(actor("yama-meteor").position, [28, 35]);
  assert.deepEqual(full.pending.map(({ tick, type }) => [tick, type]), [[12, "waves"], [2, "meteorImpact"], [6, "meteorGone"]]);
  assert.equal(full.runOffUntil, 2);
  // 226: bound by the stomp (225) a tick more, no running until 231; the flares were not before his first shadow
  // special, so they are before the next.
  const bound = playOn(226);
  assert.deepEqual([bound.full.rootedUntil, bound.full.runOffUntil, bound.full.plan.flareBeforeShadowSpecial], [1, 5, 2]);
}

{
  // 299: phase 3 since the return (289): his first beat on 294 (the snap of a burst on 295, its first fireball on
  // 297); the burst's fireballs in the air or to come, their angles the second player's; his first attack (magic) a
  // tick after the beat of 301.
  const { taken, encounter } = playOn(299);
  assert.deepEqual(ownNotes(taken), []);
  assert.equal(encounter.resolvedConfig.attackPattern.beatStartTick, -5);
  assert.equal(encounter.state.fireballs.side, "player2");
  assert.deepEqual([...encounter.state.fireballs.manual.values()].map(({ startTick, angle }) => [startTick, angle]), [[-2, "vertical"], [1, "diagonal-alt"], [4, "horizontal"]]);
  const on = playOn(299, 10);
  assert.deepEqual(autosOf(on.events), [[3, "magic"], [10, "range"]]);
  assert.deepEqual(on.events.filter((e) => e.type === "fireball_spawned").map((e) => [e.tick, e.targetPosition]), [[4, meAt(299)]], "the third where the run's player stood the tick before");
  // 352: six attacks so far, the 6th (ranged, 351) to land on 354; the two flares of beat 8 (351) there, the next
  // flare's tile after theirs.
  const late = playOn(352);
  const state = late.boss().state;
  assert.deepEqual([state.alternatingAttackCount, state.windup?.style, state.windup?.releaseTick], [6, "range", 2]);
  assert.deepEqual(["vf-0", "vf-1"].map((id) => late.actor(id).position), [[23, 33], [35, 25]]);
  assert.equal(late.encounter.state.voidFlares.spawnIndex, 3);
}

{
  // Refused: a recording of his death, and one under a contract.
  const lines = writeYamaFight().text.split("\n");
  lines.push(JSON.stringify({ t: 361, c: 361 * 30, e: "death", who: { k: "npc", i: 900, id: 14176 } }), JSON.stringify({ t: 361, c: 361 * 30, e: "tick", me: JSON.parse(lines.at(-1)).me, ui: JSON.parse(lines.at(-1)).ui, npcs: [] }));
  const dead = parseRecording(lines.join("\n"));
  assert.throws(() => takeOverRecording(dead, 361), (error) => error instanceof RecordingError && error.reason === "boss-dead");
  const burns = JSON.stringify({ t: 10, c: 300, e: "chat", type: "GAMEMESSAGE", text: "The Contract of Forfeit Breath burns up and Yama breathes a contented sigh..." });
  const contract = parseRecording(lines.slice(0, -2).flatMap((line) => (line.includes('"t":10,"c":300,"e":"say"') ? [burns, line] : [line])).join("\n"));
  assert.throws(() => takeOverRecording(contract, 30), (error) => error instanceof RecordingError && error.reason === "contract-not-supported");
}

console.log("Yama takeover: ok");
