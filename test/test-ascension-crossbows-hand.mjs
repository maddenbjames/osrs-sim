// The Ascension crossbows' hands as the recordings have them (client/engine/playerAttack/launch.js): the right
// first, then the other hand each shot, and the right again after a pause of 9 ticks or more. On the determinism
// harness's engine/ascension-crossbows (tools/determinism/scenarios/engine.mjs), with a script of its own.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/engine.mjs";
import { attack, boss } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();

const LEFT = 15114, RIGHT = 15116;
const shots = [];
await runScenario({
  ...scenarios.find((scenario) => scenario.name === "engine/ascension-crossbows"),
  ticks: 50,
  // Shots 2 ticks apart (the scenario's rapid style): three, a pause long enough to start again on the right
  // (stopped on 6, attacking again on 22), four more, a pause of 5 ticks (stopped on 29, again on 33: the other
  // hand goes on), and three more.
  script(tick, api) {
    if (tick === 1 || tick === 22 || tick === 33) attack(api, boss(api).id);
    if (tick === 6 || tick === 29 || tick === 39) attack(api, null);
  },
}, {
  onTick(tick, engine) {
    for (const event of engine.getLastTickEvents()) {
      if (event.type === "attack_started" && event.sourceId === "player") shots.push([tick, event.attackAnimationId]);
    }
  },
});
const hands = shots.map(([, animation]) => animation);
assert.ok(shots.length >= 8, JSON.stringify(shots));
assert.deepEqual(hands.slice(0, 3), [RIGHT, LEFT, RIGHT], "the right first, then in turn: " + JSON.stringify(shots));
const afterPause = shots.findIndex(([tick], index) => index > 0 && tick - shots[index - 1][0] >= 9);
assert.ok(afterPause > 0, JSON.stringify(shots));
assert.equal(hands[afterPause], RIGHT, "the right again after a long pause: " + JSON.stringify(shots));
assert.equal(hands[afterPause - 1], RIGHT, "even when the last was the right: " + JSON.stringify(shots));
const shortPause = shots.findIndex(([tick], index) => index > afterPause && tick - shots[index - 1][0] > 3 && tick - shots[index - 1][0] < 9);
assert.ok(shortPause > 0, JSON.stringify(shots));
assert.notEqual(hands[shortPause], hands[shortPause - 1], "the other hand after a short pause: " + JSON.stringify(shots));

console.log("ok: Ascension crossbows", JSON.stringify(shots));
