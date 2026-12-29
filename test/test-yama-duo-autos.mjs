import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

// Yama's magic and ranged autos hit both players of a duo (OBS): the scene draws each one's impact on the
// player it hits, the local player's where he stands and another's where he is drawn (remotePlayerTile).
const { rendering } = await loadEnvironment();
const { yamaAutoDescriptor, YamaAttackController } = rendering;
const auto = (targetId) => ({ type: "attack_started", sourceId: "yama", targetId, attackKind: "magic_fire", tick: 10 });

assert.equal(yamaAutoDescriptor(auto("player")).targetId, undefined, "the local player's, as before");
assert.equal(yamaAutoDescriptor(auto("player:1")).targetId, "player:1", "another player's");
assert.equal(yamaAutoDescriptor(auto("player:0")).targetId, "player:0", "slot 0's, on another player's client");
assert.equal(yamaAutoDescriptor(auto("sparring-partner")), undefined, "not a player: nothing");

const drawn = new Map();
const renderer = {
  isLoaded: () => true,
  getFrameLengths: () => [30, 30, 30],
  upsert: (spawn) => drawn.set(spawn.instanceId, spawn.transform.value.position),
  despawn: (id) => drawn.delete(id),
};
const controller = new YamaAttackController();
controller.setTerrainHeights(null);
controller.consumeEvents([auto("player"), auto("player:1")]);
const at = { "player:1": [33, 40] };
controller.update(renderer, null, 10 + 5 / 30, [30, 37], [31, 44, 0], 0, 0, (id) => at[id] ?? null);
assert.deepEqual(drawn.get("attack-player-impact")?.slice(0, 2), [30.5, 37.5], "on the local player");
assert.deepEqual(drawn.get("attack-player-impact-player:1")?.slice(0, 2), [33.5, 40.5], "and on the other, where he is drawn");
// Where the other player is not drawn, his impact goes.
controller.update(renderer, null, 10 + 6 / 30, [30, 37], [31, 44, 0], 0, 0, () => null);
assert.equal(drawn.has("attack-player-impact-player:1"), false);
console.log("yama duo autos ok");
