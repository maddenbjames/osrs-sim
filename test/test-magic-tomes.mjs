// The tomes and the Twinflame staff on the standard book's spells (WIKI: Tome of Fire, Tome of Water, Tome of
// Earth, Twinflame staff), in client/engine/playerAttack/formula.js and client/engine/weapons.js.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { computeFormulaStages } = await import("../client/engine/playerAttack/formula.js");
const { computePlayerCombatParams } = await import("../client/engine/weapons.js");

const stages = (spellId, { shieldId, weaponId } = {}) => {
  const { attackRollStages, maxHitStages } = computeFormulaStages({ weaponId, shieldId, resources: { kind: "spell", spellId }, targetAttributes: [] });
  return { accuracy: attackRollStages.map((stage) => stage.numerator), damage: maxHitStages.map((stage) => stage.numerator) };
};

// Each tome: its element's standard spells only.
assert.deepEqual(stages("Fire Surge", { shieldId: 20714 }), { accuracy: [], damage: [110] });
assert.deepEqual(stages("Water Surge", { shieldId: 25574 }), { accuracy: [120], damage: [110] });
assert.deepEqual(stages("Earth Wave", { shieldId: 30064 }), { accuracy: [], damage: [110] });
assert.deepEqual(stages("Water Surge", { shieldId: 20714 }), { accuracy: [], damage: [] }, "the tome of fire on a water spell");
assert.deepEqual(stages("Ice Barrage", { shieldId: 25574 }), { accuracy: [], damage: [] }, "the ice spells are not water spells");
assert.deepEqual(stages("Saradomin Strike", { shieldId: 20714 }), { accuracy: [], damage: [] });
// The Twinflame staff: every standard spell, with a tome on top.
assert.deepEqual(stages("Wind Bolt", { weaponId: 30634 }), { accuracy: [110], damage: [110] });
assert.deepEqual(stages("Fire Wave", { weaponId: 30634, shieldId: 20714 }), { accuracy: [110], damage: [110, 110] });
assert.deepEqual(stages("Ice Barrage", { weaponId: 30634 }), { accuracy: [], damage: [] });

// Its casts take 6 ticks.
const player = (weapon) => ({
  equipment: { weapon }, equipmentStats: { attackSpeed: 5, attackRange: 1 }, selectedAttackStyleIndex: 3, combatSupplies: { selectedSpell: "Fire Wave", spellbook: "standard" },
});
assert.equal(computePlayerCombatParams(player(30634)).attackSpeed, 6);
assert.equal(computePlayerCombatParams(player(21006)).attackSpeed, 5);
console.log("ok");
