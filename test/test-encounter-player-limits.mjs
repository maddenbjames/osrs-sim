import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

// The registry reads its encounters through Vite's glob import, which Node gets through the harness's hooks.
installHooks();
globalThis.self ??= globalThis;
const { registeredEncounterDefinitions, getDefinitionKinds, getEncounterPlayerLimits } = await import("../client/encounters/registry.js");
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");

// Every encounter today is solo: no definition declares players, and every kind answers 1 to 1. The test fixture
// (test/fixtures/training-ground/), which the hooks register, holds two.
for (const definition of registeredEncounterDefinitions.filter(({ kind }) => kind !== "training_ground" && kind !== "yama_full")) {
  assert.equal(definition.players, undefined, definition.kind + " declares no players");
  for (const kind of getDefinitionKinds(definition)) assert.deepEqual(getEncounterPlayerLimits(kind), { min: 1, max: 1 }, kind);
}
assert.deepEqual(getEncounterPlayerLimits("no-such-kind"), { min: 1, max: 1 }, "an unknown kind is solo");
// Yama's whole fight holds two; its contracts, variant kinds of it, one.
assert.deepEqual(getEncounterPlayerLimits("yama_full"), { min: 1, max: 2 });
assert.deepEqual(getEncounterPlayerLimits("yama_full_forfeit_breath"), { min: 1, max: 1 });

// A run config naming more players than its encounter holds is refused before the encounter is made.
const config = (players) => ({ encounterConfig: { kind: "yama_p3", mechanics: {} }, ...(players ? { players } : {}) });
assert.throws(() => buildSimulationEngine(config([{}, {}])), /holds 1 player\(s\), not 2/);
assert.throws(() => buildSimulationEngine(config([])), /not 0/);
console.log("encounter player limits ok");
