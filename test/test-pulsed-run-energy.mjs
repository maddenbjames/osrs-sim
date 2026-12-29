// A pulsed consumable effect (client/engine/consumables.js, an effect that repeats on a timer) keeps what it does
// to run energy, as drinking does: SimulationEngine copies the player's run energy back after the pulse.
// On the fixture encounter (test/fixtures/training-ground/), through the harness.
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";

await loadEnvironment();

let checked = false;
await runScenario(
  { name: "pulsed-run-energy", kind: "training_ground", seed: 3, ticks: 3 },
  {
    onTick(tick, engine) {
      if (tick !== 2) return;
      const player = engine.player();
      player.runEnergy = { ...player.runEnergy, energy: 1000 };
      engine.applyPulsedConsumableEffects([{ op: "restore_run", amount: 2500 }], engine.worldState.tick);
      assert.equal(player.runEnergy.energy, 3500, "the pulse's run energy is kept");
      checked = true;
    },
  },
);
assert.ok(checked);
console.log("ok: pulsed run energy");
