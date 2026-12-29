import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";
import { rangedGear, meleeGear } from "../tools/determinism/scenarios/common.mjs";
import { createNetSession } from "../client/net/netSession.js";
import { createLockstepSession, runConfigOf } from "../client/net/lockstep.js";
import { stateHash } from "../client/engine/commands.js";
import { createClock, createFakeFetch, createFakeWebSocket, fixtureBody } from "./net-fakes.mjs";

// A run of two members over the session (client/net/lockstep.js): both build the same engine from one ls_start,
// play the same ls_ticks (one of them getting them out of order) and stay the same tick for tick; the hash goes
// out every 10 ticks, alike from both; a command of a player the run does not hold is dropped by both; a
// command of ours goes out as ls_cmd; ls_desync and ls_end are taken.
const { engineModule, objTypeLoader, prepareArena } = await loadEnvironment();
await prepareArena("training_ground");
const frame0 = { input: null, actions: [], events: [], state: {} };
const buildEngine = (runConfig) => engineModule.rebuildEngineAtReplayFrame(runConfig, [frame0], 0, objTypeLoader);

// Two loadouts as members send them: a run config's fields of a player.
const loadoutOf = (gear, start) => {
  const { bootstrap } = engineModule
    .createSimulationEngine({ encounterConfig: { kind: "training_ground", mechanics: {} }, objTypeLoader, equipment: gear.equipment, inventory: [], combatSupplies: { ...engineModule.createEmptyCombatSupplies(), ...gear.supplies }, attackStylePerCategory: {}, startPosition: start, combatSeed: 1 })
    .getEngineRunConfig();
  return { start, base_stats: bootstrap.baseStats, inventory: bootstrap.inventory, equipment: bootstrap.equipment, combat_supplies: bootstrap.combatSupplies, attack_style_per_category: bootstrap.attackStylePerCategory };
};
const start = (slot) => ({ t: "ls_start", encounter: "training_ground", seed: 77, seeds: { encounterSeed: 5 }, slot, players: [{ slot: 0, loadout: loadoutOf(rangedGear, [31, 37]) }, { slot: 1, loadout: loadoutOf(meleeGear, [33, 37]) }], tick_ms: 600 });
assert.deepEqual(runConfigOf(start(1)).players.map(({ id, startPosition }) => [id, startPosition]), [["player:1", [33, 37]]]);

const member = async () => {
  const clock = createClock();
  const ws = createFakeWebSocket();
  const http = createFakeFetch();
  const session = createNetSession({ url: "wss://openscim.test/api/ws", WebSocketImpl: ws.FakeWebSocket, fetchImpl: http.fetch, now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, build: "dev", random: () => 0.5, lobby: false });
  const run = createLockstepSession({ session, buildEngine });
  assert.equal(run.sendCommand({ type: "walk", tile: [1, 1] }), false, "nothing to send before the run");
  session.start();
  await clock.settle();
  const socket = ws.last();
  socket.open();
  socket.receive(fixtureBody("valid", "welcome"));
  return { session, run, socket };
};
const [a, b] = [await member(), await member()];
a.socket.receive(start(0));
b.socket.receive(start(1));
assert.equal(a.run.localPlayerId, "player");
assert.equal(b.run.localPlayerId, "player:1");
assert.equal(stateHash(a.run.engine), stateHash(b.run.engine), "built alike");

// Ours goes out as ls_cmd, applied only when the server's tick brings it.
assert.equal(b.run.sendCommand({ type: "action", action: { type: "protectionPrayer", prayer: "ProtectMelee" } }), true);
assert.deepEqual(b.socket.messages.at(-1), { t: "ls_cmd", c: { type: "action", action: { type: "protectionPrayer", prayer: "ProtectMelee" } } });
assert.equal(b.run.engine.worldState.actors.get("player:1").activePrayer, null);

const commands = (n) => [
  ...(n === 1 ? [{ slot: 0, c: { type: "action", action: { type: "attackTarget", targetId: "sparring-partner" } } }, { slot: 1, c: { type: "action", action: { type: "attackTarget", targetId: "sparring-partner" } } }] : []),
  ...(n === 3 ? [{ slot: 1, c: { type: "action", action: { type: "protectionPrayer", prayer: "ProtectMelee" } } }] : []),
  ...(n === 6 ? [{ slot: 5, c: { type: "walk", tile: [1, 1] } }, { slot: 0, c: { type: "action", action: { type: "setBossHp", hp: 1 } } }] : []),
  ...(n === 8 ? [{ slot: 1, c: { type: "walk", tile: [34, 34] } }] : []),
];
const tick = (n) => ({ t: "ls_tick", n, c: commands(n) });
for (let n = 1; n <= 40; n += 2) {
  a.socket.receive(tick(n));
  a.socket.receive(tick(n + 1));
  // b gets each pair the other way round: n + 1 waits for n.
  b.socket.receive(tick(n + 1));
  assert.equal(b.run.getSnapshot().tick, n - 1, `tick ${n + 1} waits for ${n}`);
  b.socket.receive(tick(n));
  b.socket.receive(tick(n)); // a repeat is dropped
  assert.equal(a.run.getSnapshot().tick, n + 1);
  assert.equal(b.run.getSnapshot().tick, n + 1);
  assert.equal(stateHash(a.run.engine), stateHash(b.run.engine), `the same after tick ${n + 1}`);
}
assert.equal(b.run.engine.worldState.actors.get("player:1").activePrayer, "ProtectMelee", "the prayer, from the server's tick 3");
assert.equal(a.run.engine.getEncounterOutcome().phase, "victory", "the two of them won");
const hashes = (socket) => socket.messages.filter((msg) => msg.t === "ls_hash");
assert.deepEqual(hashes(a.socket).map((msg) => msg.n), [10, 20, 30, 40], "a hash every 10 ticks");
assert.deepEqual(hashes(a.socket), hashes(b.socket), "alike from both");

a.socket.receive({ t: "ls_desync", n: 40 });
assert.equal(a.run.getSnapshot().desynced, true);
assert.equal(b.run.getSnapshot().desynced, false);
b.socket.receive({ t: "ls_end", reason: "won" });
assert.deepEqual([b.run.getSnapshot().state, b.run.getSnapshot().endReason], ["ended", "won"]);
b.socket.receive(tick(41));
assert.equal(b.run.getSnapshot().tick, 40, "nothing is played after the end");
// A run whose engine cannot be built (a loadout the bootstrap refuses) ends.
a.socket.receive({ ...start(0), players: [{ slot: 0, loadout: { ...start(0).players[0].loadout, base_stats: {} } }] });
assert.equal(a.run.getSnapshot().state, "ended");
for (const { run, session } of [a, b]) {
  run.stop();
  session.stop();
}
console.log("net lockstep ok");
