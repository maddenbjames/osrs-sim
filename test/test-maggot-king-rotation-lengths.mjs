// How many attacks a rotation of the Maggot King's has (rotationShares, client/encounters/maggot-king/encounter.js).
// OBS (169 far rotations of 44 recorded kills): 4 to 8, in the shares 34, 68, 44, 21 and 2.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/maggot-king.mjs";

let checked = false;
await runScenario(scenarios.find((scenario) => scenario.name === "maggot-king/larvae"), {
  onTick(tick, engine) {
    if (checked) return;
    checked = true;
    const encounter = engine.encounter, random = encounter.random;
    const lengthAt = (roll) => {
      encounter.random = () => roll;
      return encounter.rotationLength();
    };
    // The lines between the lengths, as shares of 169: 34, 102, 146 and 167.
    assert.deepEqual([0, 33.9, 34.1, 101.9, 102.1, 145.9, 146.1, 166.9, 167.1, 168.99].map((share) => lengthAt(share / 169)), [4, 4, 5, 5, 6, 6, 7, 7, 8, 8]);
    // Evenly spread rolls: 5 the likeliest, 8 the rarest.
    const counts = {};
    for (let n = 0; n < 1690; n++) counts[lengthAt((n + 0.5) / 1690)] = (counts[lengthAt((n + 0.5) / 1690)] ?? 0) + 1;
    assert.deepEqual(counts, { 4: 340, 5: 680, 6: 440, 7: 210, 8: 20 });
    encounter.random = random;
  },
});
assert.ok(checked);
console.log("The Maggot King's rotations are as long as recorded");
