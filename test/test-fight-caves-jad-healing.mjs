// The snapshot counts all healing in the run, including healers that have despawned.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/fight-caves-jad.mjs";

const scenario = scenarios.find(({ name }) => name === "fight-caves-jad/healers-heal");
let fight;
await runScenario(scenario, { onRecorded: ({ engine }) => { fight = engine; } });
const total = () => fight.getEncounterSnapshot().state.jadHealed;
const healed = total();
assert.ok(healed > 0, "the healers restored hitpoints");
const healers = fight.encounter.healers(fight.worldState);
assert.ok(healers.length > 0);
for (const healer of healers) fight.despawnNpc(healer.id);
assert.equal(total(), healed, "despawning healers keeps the run total");
fight.reset();
assert.equal(total(), 0, "starting another fight clears the total");
