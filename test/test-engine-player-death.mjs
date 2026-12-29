import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/fixture.mjs";

// One of two players dies: the run goes on with the other, whom the NPC that had the dead one as its target takes
// at once; it fails when the last one dies.
const twoPlayers = scenarios.find(({ name }) => name === "fixture/two-players");
let checked = false;
await runScenario({ ...twoPlayers, ticks: 4 }, {
  onRecorded({ engine }) {
    const lethal = (targetPlayerId) => engine.applyEnvironmentalDamage({ baseDamage: 500, attackType: "typeless", source: "Test", ...(targetPlayerId ? { targetPlayerId } : {}) }, engine.currentTick);
    const partner = engine.worldState.actors.get("sparring-partner");
    assert.equal(partner.combat.targetId, "player", "the partner starts on slot 0");

    lethal();
    assert.equal(engine.worldState.actors.get("player").alive, false, "slot 0 dies");
    assert.equal(engine.getFailedCondition(), null, "the run has not failed");
    assert.equal(engine.canAdvanceTick(), true, "and goes on");
    const tick = engine.currentTick;
    engine.advanceTick();
    assert.equal(engine.currentTick, tick + 1, "a tick passes with slot 0 dead");
    assert.equal(partner.combat.targetId, "player:1", "the partner takes the living player");
    assert.deepEqual(engine.worldState.actors.get("player").position, engine.worldState.actors.get("player").history.get(tick), "the dead player does not move");

    lethal("player:1");
    assert.equal(engine.getFailedCondition(), "Death", "the last death fails the run");
    assert.equal(engine.canAdvanceTick(), false, "and no tick passes");
    checked = true;
  },
});
assert.ok(checked);
console.log("player death ok");
