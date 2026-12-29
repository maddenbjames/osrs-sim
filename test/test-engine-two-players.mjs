import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/fixture.mjs";

// A run with two players (fixture/two-players): the second walks, prays and hits as the first does, and the run is
// the same every time it is played.
const scenario = scenarios.find(({ name }) => name === "fixture/two-players");
const seen = { positions: new Set(), prayers: new Set(), hitsBySecond: 0, hitsByFirst: 0, orders: new Set() };
const run = await runScenario(scenario, {
  onTick(tick, engine) {
    const second = engine.worldState.actors.get("player:1");
    seen.positions.add(second.position.join(","));
    if (second.activePrayer) seen.prayers.add(second.activePrayer);
    seen.orders.add(engine.pidOrder?.join(" "));
  },
  onRecorded({ engine }) {
    // The encounter's hooks act on the player they are given: damage, a teleport, a prayer, the context's players.
    const first = engine.worldState.actors.get("player"), second = engine.worldState.actors.get("player:1");
    const [firstHp, secondHp] = [first.vitals.hp, second.vitals.hp];
    engine.applyEnvironmentalDamage({ baseDamage: 5, attackType: "typeless", source: "Test", targetPlayerId: "player:1" }, engine.currentTick);
    assert.equal(second.vitals.hp, secondHp - 5, "damage for player:1 lands on him");
    assert.equal(first.vitals.hp, firstHp, "and not on slot 0");
    const context = engine.buildTickContext(engine.currentTick, first.position, {}, new Map(), (prayer) => engine.setProtectionPrayer(prayer));
    assert.deepEqual(context.players.map(({ id }) => id), ["player", "player:1"], "the context has both players, slot 0 first");
    context.teleportPlayer([30, 33], 0, "player:1");
    assert.deepEqual(second.position, [30, 33], "a teleport for player:1 moves him");
    assert.notDeepEqual(first.position, [30, 33], "and not slot 0");
    // Each player's own view of the state: his place and his hitpoints, and who he is.
    const view = engine.getStateOf("player:1");
    assert.equal(view.localPlayerId, "player:1");
    assert.deepEqual(view.playerPosition, second.position, "player:1's view is his place");
    assert.equal(view.playerHP, second.vitals.hp, "and his hitpoints");
    assert.deepEqual(engine.getState().playerPosition, first.position, "getState() is still slot 0's");
    context.setProtectionPrayer(null, "player:1");
    assert.equal(second.activePrayer, null, "a prayer for player:1 is his");
    const history = (id) => engine.withPlayer(id, () => engine.getDamageHistory());
    const onPartner = (id) => history(id).filter((hit) => hit.source === "PlayerAttack" && hit.targetId === "sparring-partner").length;
    seen.hitsBySecond = onPartner("player:1");
    seen.hitsByFirst = onPartner("player");
  },
});
assert.equal(run.outcome, "victory", "the two of them kill the partner");
assert.ok(seen.positions.size > 2, "the second player walks: " + [...seen.positions].join(" "));
assert.ok(seen.positions.has("34,34"), "and goes where he was sent");
assert.deepEqual([...seen.prayers], ["ProtectMelee"], "the second player prays");
assert.ok(seen.hitsBySecond > 0, "the second player's attacks land: " + seen.hitsBySecond);
assert.ok(seen.hitsByFirst > 0, "and so do the first's: " + seen.hitsByFirst);
assert.ok([...seen.orders].every((order) => order === "player player:1" || order === "player:1 player"), "both are in the order");

// Played again, the run is the same tick for tick.
const again = await runScenario(scenario);
assert.deepEqual(again.digests, run.digests, "a two-player run is deterministic");
console.log("two players ok");
