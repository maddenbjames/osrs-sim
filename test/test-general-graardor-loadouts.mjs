// General Graardor's setups (client/encounters/general-graardor/loadouts.js): the first item of each slot of the
// wiki's Solo Ranged, Magic and Melee tables with each tab's inventory (WIKI: General_Graardor/Strategies). Each
// is 28 filled slots, every item is one the client knows, and each setup attacks him from the Altar-Door start.
// Plain Node with the harness's module hooks and the trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { engineModule, objTypeLoader, prepareArena } = await loadEnvironment();
const { generalGraardorDefinition } = await import("../client/encounters/general-graardor/encounter.js");
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const loadouts = generalGraardorDefinition.descriptor.loadouts;

assert.deepEqual(Object.entries(loadouts).map(([key, { name }]) => [key, name]), [
  ["ranged", "Ranged (Bow of Faerdhinen)"],
  ["magic", "Magic (Tumeken's shadow)"],
  ["melee", "Melee (Osmumten's fang)"],
]);
for (const [key, { equipment, inventory, supplies }] of Object.entries(loadouts)) {
  assert.equal(inventory.length, 28, `${key}: 28 slots`);
  assert.ok(!inventory.includes(null), `${key}: every slot is filled`);
  assert.equal(supplies.spellbook, "ancient", `${key}: Blood Barrage from the pouch`);
  for (const id of [...Object.values(equipment), ...inventory]) {
    assert.ok(objTypeLoader.load(id)?.name, `${key}: item ${id} is in the cache`);
  }
}
// WIKI: the first item of each slot. The bow and the shadow are two-handed: no shield.
assert.deepEqual(loadouts.ranged.equipment, { head: 23971, cape: 28951, amulet: 33639, weapon: 25865, body: 23975, legs: 23979, hands: 26235, boots: 31097, ring: 20657 });
assert.deepEqual(loadouts.magic.equipment, { head: 21018, cape: 21795, amulet: 12002, weapon: 27275, body: 21021, legs: 21024, hands: 31106, boots: 31097, ring: 28313 });
assert.deepEqual(loadouts.melee.equipment, { head: 26382, cape: 21295, amulet: 24780, weapon: 26219, body: 26384, shield: 34719, legs: 26386, hands: 7462, boots: 31097, ring: 25975 });

await prepareArena("general_graardor");
for (const [key, { equipment, inventory, supplies }] of Object.entries(loadouts)) {
  const engine = buildSimulationEngine({
    encounterConfig: {
      kind: "general_graardor",
      mechanics: { graardorStartMode: "altar_door", graardorSpawnMinions: false, infiniteHealth: true },
    },
    objTypeLoader,
    equipment: { ...equipment },
    inventory: inventory.map((id) => ({ id })),
    combatSupplies: { ...engineModule.createEmptyCombatSupplies(), ...structuredClone(supplies) },
    enableIntro: false,
    combatSeed: 13,
    startPosition: [54, 54], // Adjacent to the north side of Graardor's 4x4 spawn.
  }, { encounterSeed: 13 });
  engine.injectAction({ type: "attackTarget", targetId: "general_graardor" });
  let attacked = false;
  for (let tick = 0; tick < 12 && !attacked; tick++) {
    engine.advanceTick([...engine.player().position]);
    attacked = engine.getLastTickEvents().some((event) => event.type === "attack_started" && event.targetId === "general_graardor");
  }
  assert.ok(attacked, `${key}: no attack on Graardor`);
}
console.log("General Graardor's setups: the wiki's solo ranged, magic and melee gear with their inventories; each attacks him");
process.exit(0);
