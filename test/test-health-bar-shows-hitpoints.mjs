// An NPC's hitpoints bar that is always shown (alwaysShowHealthBar) is full until a hit sets it: the renderer keeps
// a bar's fill per hit (rendering.js, shownHealthRatio), and without a hit it has none to keep. An encounter whose
// NPC stands hurt before anything hits it says so with healthBarShowsHitpoints, and the bar then shows its
// hitpoints (npcState.js, unhitHealthBarRatio). Without the field nothing changes: Yama's void flares, which spawn
// with 71 of 140, keep their full bar.
import assert from "node:assert/strict";
import { test } from "node:test";
import { healthBarRatio, unhitHealthBarRatio } from "../client/engine/npcState.js";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/fixture.mjs";

test("a bar's fill is in thirtieths, and empty only at no hitpoints", () => {
  assert.equal(healthBarRatio(60, 60), 1);
  assert.equal(healthBarRatio(40, 60), 20 / 30);
  assert.equal(healthBarRatio(20, 60), 10 / 30);
  assert.equal(healthBarRatio(1, 900), 1 / 30);
  assert.equal(healthBarRatio(0, 60), 0);
  assert.equal(healthBarRatio(5, 0), 1);
});

test("before any hit the bar is full, or the NPC's hitpoints where its encounter asks", () => {
  assert.equal(unhitHealthBarRatio({ hp: 71, maxHp: 140, alwaysShowHealthBar: true }), 1);
  assert.equal(unhitHealthBarRatio({ hp: 20, maxHp: 60, alwaysShowHealthBar: true, healthBarShowsHitpoints: true }), 10 / 30);
  assert.equal(unhitHealthBarRatio({ hp: 60, maxHp: 60, alwaysShowHealthBar: true, healthBarShowsHitpoints: true }), 1);
});

test("the snapshot carries the field only for an NPC that has it", async () => {
  const seen = [];
  await runScenario(scenarios[0], {
    onTick(tick, engine) {
      const npc = [...engine.worldState.actors.values()].find((actor) => actor.kind === "npc");
      if (!npc || seen.length === 2) return;
      seen.push(engine.getState().npcs.find(({ id }) => id === npc.id).healthBarShowsHitpoints);
      npc.healthBarShowsHitpoints = true;
    },
  });
  assert.deepEqual(seen, [undefined, true]);
});
