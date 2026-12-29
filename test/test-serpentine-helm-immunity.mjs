// The Serpentine helm (WIKI: Serpentine helm): "When charged and equipped, the helmet grants immunity to venom and
// poison. Equipping it does not cure existing venom or poison effects." Its Tanzanite and Magma recolours are the
// same helm; the uncharged one gives nothing.
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { rangedGear } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();

const VENOM = 1_000_000;
// A player standing in Zulrah's shrine with every attack of hers left on: what the poison value came to, and what
// the engine does with a poison and a venom handed to it.
async function stand(head, during) {
  let worst = 0;
  await runScenario(
    {
      name: "serpentine",
      kind: "zulrah",
      seed: 101,
      ticks: 60,
      mechanics: { infiniteHealth: true, zulrahRotation: "1", zulrahSnakelings: true, zulrahToxicClouds: true },
      ...rangedGear,
      equipment: { ...rangedGear.equipment, head },
      inventory: [],
      script() {},
    },
    {
      onTick(tick, engine) {
        during?.(tick, engine);
        worst = Math.max(worst, engine.player().poisonState.poisonVarp);
      },
    },
  );
  return worst;
}

// Poison, then venom, handed to the engine on the second tick, before any attack of Zulrah's has landed.
async function handed(head) {
  const seen = {};
  await stand(head, (tick, engine) => {
    if (tick !== 2) return;
    engine.applyPoisonToPlayer(6);
    seen.poison = engine.player().poisonState.poisonVarp;
    engine.applyPoisonToPlayer(VENOM);
    seen.venom = engine.player().poisonState.poisonVarp;
  });
  return seen;
}
// Taken in another helm, and in the uncharged one.
assert.deepEqual(await handed(rangedGear.equipment.head), { poison: 6, venom: VENOM });
assert.deepEqual(await handed(12929), { poison: 6, venom: VENOM }, "the uncharged helm gives nothing");
// Kept off by the charged helm, whatever its colour, and through the whole of a stay in the shrine.
for (const helm of [12931, 13197, 13199]) {
  assert.deepEqual(await handed(helm), { poison: 0, venom: 0 }, `helm ${helm}`);
  assert.equal(await stand(helm), 0, `no poison or venom in the shrine in helm ${helm}`);
}

// The helm does not cure: a player poisoned before it stays so.
await stand(12931, (tick, engine) => {
  if (tick !== 2) return;
  const player = engine.player();
  player.poisonState = { ...player.poisonState, poisonVarp: 6, poisonTickCounter: 30, startedTick: 1 };
  engine.applyPoisonToPlayer(VENOM);
  assert.equal(engine.player().poisonState.poisonVarp, 6, "the poison stays, and venom does not take its place");
});
console.log("ok");
