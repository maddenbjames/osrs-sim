// An NPC's charge bar (the snapshot's chargeBar, { fromTick, toTick }) fills from one tick to the other: the Doom
// of Mokhaiotl's charges. With `drain: true`, which an encounter sets, it empties instead: a bar that counts
// something down (npcState.js, chargeBarRatio; rendering.js, npcOverheadsAndBars). Without the field nothing changes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { chargeBarRatio } from "../client/engine/npcState.js";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/fixture.mjs";

test("a charge bar fills from its first tick to its last", () => {
  const bar = { fromTick: 10, toTick: 20 };
  assert.deepEqual([5, 10, 15, 20, 25].map((tick) => chargeBarRatio(bar, tick)), [0, 0, 0.5, 1, 1]);
  assert.equal(chargeBarRatio({ fromTick: 10, toTick: 10 }, 10), 1);
});

test("with drain it empties over the same ticks", () => {
  const bar = { fromTick: 10, toTick: 20, drain: true };
  assert.deepEqual([5, 10, 15, 20, 25].map((tick) => chargeBarRatio(bar, tick)), [1, 1, 0.5, 0, 0]);
  assert.equal(chargeBarRatio({ fromTick: 10, toTick: 10, drain: true }, 10), 0);
  assert.equal(chargeBarRatio({ fromTick: 10, toTick: 20, drain: false }, 15), 0.5);
});

test("the snapshot carries the bar as its encounter set it", async () => {
  let seen = null;
  await runScenario(scenarios[0], {
    onTick(tick, engine) {
      const npc = [...engine.worldState.actors.values()].find((actor) => actor.kind === "npc");
      if (!npc || seen) return;
      if (!npc.chargeBar) npc.chargeBar = { fromTick: tick, toTick: tick + 11, drain: true };
      else seen = engine.getState().npcs.find(({ id }) => id === npc.id).chargeBar;
    },
  });
  assert.equal(seen?.drain, true);
  assert.equal(seen.toTick - seen.fromTick, 11);
});
