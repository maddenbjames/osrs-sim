import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

// The engine the application drives while a run of two is shown (client/net/duoLink.js, createUiEngine): what it
// would do is sent as a command, what it reads is the local player's, its tick plays the server's ticks, and the
// events it shows put the local player on the scene's own model.
installHooks();
globalThis.self ??= globalThis;
const { createUiEngine } = await import("../client/net/duoLink.js");

let active = null;
const engine = {
  withPlayer(id, fn) {
    const before = active;
    active = id;
    try {
      return fn();
    } finally {
      active = before;
    }
  },
  getStateOf: (id) => ({ localPlayerId: id, isAlive: alive }),
  getEncounterKind: () => `read as ${active}`,
  setBossHp: () => assert.fail("a practice tool reaches the engine"),
  queueProtectionPrayer: () => assert.fail("an input reaches the engine"),
  currentTick: 7,
};
let alive = true;
const sent = [];
let drained = 0;
let events = [];
const ui = createUiEngine(engine, "player:1", { sendCommand: (command) => sent.push(command), playOne: () => drained++ }, () => events.splice(0));

assert.equal(ui.queueProtectionPrayer("ProtectMelee"), true);
assert.equal(ui.queueAttackTarget("yama"), true);
ui.queueAttackTarget("yama", "Fire Surge");
ui.queueEncounterCommand({ encounter: "yama_full", type: "challenge" });
assert.deepEqual(sent.splice(0), [
  { type: "action", action: { type: "protectionPrayer", prayer: "ProtectMelee" } },
  { type: "action", action: { type: "attackTarget", targetId: "yama" } },
  { type: "action", action: { type: "manualCast", targetId: "yama", spellName: "Fire Surge" } },
  { type: "action", action: { type: "encounterCommand", command: { encounter: "yama_full", type: "challenge" } } },
]);

assert.equal(ui.setBossHp(1), undefined, "a practice tool does nothing");
assert.equal(ui.planPracticeRestart({}), null);
assert.deepEqual(sent, []);

assert.deepEqual(ui.getState(), { localPlayerId: "player:1", isAlive: true, partyNames: {} }, "the state is the local player's, with the party's names");
alive = false;
assert.equal(ui.getState().failedCondition, "Death", "his own death is the application's death, though the run goes on");
alive = true;
assert.equal(ui.getEncounterKind(), "read as player:1", "a read is made as the local player");
assert.equal(ui.currentTick, 7, "a field is the engine's");

events = [{ type: "hitsplat_spawned", targetId: "player:1" }, { type: "visual", graphics: [{ actorId: "player" }] }];
ui.advanceTick([30, 37]);
ui.advanceTick([30, 37]);
assert.deepEqual(sent, [], "a tick's tile is no click: the application's own tile when none was clicked");
ui.clickTile([30, 37]);
assert.equal(drained, 2, "each tick plays one of the server's");
// The application's walk target, read every frame, goes the moment it changes, not at the tick.
ui.clickTile([31, 38]);
ui.clickTile([31, 38]);
assert.deepEqual(sent.splice(1), [{ type: "walk", tile: [31, 38] }], "a click is sent at once, once");
ui.advanceTick([31, 38]);
assert.equal(sent.length, 1, "and not again at the tick");
assert.deepEqual(ui.getLastTickEvents(), [], "the second tick had no events");
events = [{ type: "hitsplat_spawned", targetId: "player:1" }, { type: "visual", graphics: [{ actorId: "player" }] }];
ui.advanceTick([30, 37]);
assert.deepEqual(ui.getLastTickEvents(), [{ type: "hitsplat_spawned", targetId: "player" }, { type: "visual", graphics: [{ actorId: "player:0" }] }], "the local player's events are on the scene's own model");
console.log("duo link ok");
