import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/fixture.mjs";
import { createCommandRunner, isValidCommand, stateHash } from "../client/engine/commands.js";

// Lockstep's client half (client/engine/commands.js). Engines built from one run config (the replay's rebuild at
// its first frame, as each client builds its own) and fed the same commands stay the same tick for tick; the
// commands play the run the harness plays with the same inputs; a command one client alone applies shows as a
// different hash.
const twoPlayers = scenarios.find(({ name }) => name === "fixture/two-players");
// fixture/two-players' inputs as the server would bundle them, one list a tick.
const bundle = (tick) => [
  ...(tick === 1
    ? [
        { playerId: "player", type: "action", action: { type: "attackTarget", targetId: "sparring-partner" } },
        { playerId: "player:1", type: "action", action: { type: "attackTarget", targetId: "sparring-partner" } },
      ]
    : []),
  ...(tick === 3 ? [{ playerId: "player:1", type: "action", action: { type: "protectionPrayer", prayer: "ProtectMelee" } }] : []),
  ...(tick === 8 ? [{ playerId: "player:1", type: "walk", tile: [34, 34] }] : []),
];

let checked = false;
await runScenario(twoPlayers, {
  onRecorded({ engine: live, rebuild }) {
    const [a, b, c] = [rebuild(0), rebuild(0), rebuild(0)];
    assert.equal(stateHash(a), stateHash(b), "built alike from the run config");
    const [runA, runB, runC] = [a, b, c].map(createCommandRunner);
    for (let tick = 1; tick <= twoPlayers.ticks; tick++) {
      runA.tick(bundle(tick));
      runB.tick(bundle(tick));
      runC.tick(tick === 5 ? [...bundle(tick), { playerId: "player", type: "action", action: { type: "protectionPrayer", prayer: "ProtectMagic" } }] : bundle(tick));
      assert.equal(stateHash(a), stateHash(b), `the same on tick ${tick}`);
      if (tick >= 5) assert.notEqual(stateHash(a), stateHash(c), `a command only one applied shows on tick ${tick}`);
    }
    assert.equal(stateHash(a), stateHash(live), "the commands play the harness's own run");
    assert.equal(a.getEncounterOutcome().phase, "victory");

    // The self casts a player sends, Spellbook Swap among them (review of #246), are kept.
    for (const action of [{ type: "castVengeance" }, { type: "castThrall", spell: "Resurrect Greater Ghost" }, { type: "castSpellbookSwap", spellbook: "arceuus" }]) {
      assert.equal(isValidCommand(a, { playerId: "player", type: "action", action }), true, action.type);
    }
    // What a client must drop, all of them alike.
    assert.equal(isValidCommand(a, { playerId: "player:7", type: "walk", tile: [1, 1] }), false, "a player the run does not hold");
    assert.equal(isValidCommand(a, { playerId: "player", type: "walk", tile: [1.5, 1] }), false, "not a tile");
    assert.equal(isValidCommand(a, { playerId: "player", type: "action", action: { type: "setBossHp", hp: 1 } }), false, "a practice tool");
    assert.equal(isValidCommand(a, { playerId: "player", type: "action", action: { type: "nope" } }), false, "not an action");
    assert.equal(isValidCommand(a, { playerId: "sparring-partner", type: "walk", tile: [1, 1] }), false, "not a player");
    checked = true;
  },
});
assert.ok(checked);
console.log("lockstep commands ok");
