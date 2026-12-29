// The Arceuus grasp spells' binds (WIKI: Ghostly Grasp, Skeletal Grasp, Undead Grasp, Grasp spells), rolled in
// client/engine/playerAttack/launch.js and landed by client/engine/specialAttacks.js, with their 2 ticks of
// immunity after (client/engine/npcState.js).
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { rollSpellSecondaryEffects } = await import("../client/engine/playerAttack/launch.js");
const { applyOnHitSpecialEffects } = await import("../client/engine/specialAttacks.js");
const { isNpcBindImmuneAtTick } = await import("../client/engine/npcState.js");

const player = (markOfDarknessActiveTicks = 0) => ({ equipment: {}, combatTimers: { markOfDarknessActiveTicks } });
const roll = (spell, value, mark) => rollSpellSecondaryEffects(spell, () => value, player(mark));

// The chance: 10%, 25%, 50%; a roll just under binds, at it does not.
for (const [spell, chance, ticks] of [["Ghostly Grasp", 10, 2], ["Skeletal Grasp", 25, 3], ["Undead Grasp", 50, 4]]) {
  assert.deepEqual(roll(spell, chance / 100 - 0.001), [{ effect: "freeze", durationTicks: ticks, immunityTicks: 2 }], spell);
  assert.equal(roll(spell, chance / 100), undefined, spell);
  // Mark of Darkness doubles it.
  assert.deepEqual(roll(spell, (2 * chance) / 100 - 0.001, 50), [{ effect: "freeze", durationTicks: ticks, immunityTicks: 2 }], spell + " marked");
  assert.equal(roll(spell, Math.min(1, (2 * chance) / 100), 50), undefined);
}

// Landed on tick 10 for 4 ticks: bound 11 to 15, immune to another bind 2 ticks after (an ice freeze's is 5).
const npc = { alive: true, debuffs: {}, formulaStats: {} };
applyOnHitSpecialEffects({ id: "player" }, npc, 10, [{ effect: "freeze", durationTicks: 4, immunityTicks: 2 }], 10);
assert.deepEqual([npc.debuffs.boundFromTick, npc.debuffs.boundUntilTick], [11, 15]);
assert.equal(isNpcBindImmuneAtTick(npc, 16), true);
assert.equal(isNpcBindImmuneAtTick(npc, 17), false);
// An ice freeze after it keeps its own 5.
applyOnHitSpecialEffects({ id: "player" }, npc, 10, [{ effect: "freeze", durationTicks: 8 }], 20);
assert.equal(npc.debuffs.bindImmunityTicks, undefined);
assert.equal(isNpcBindImmuneAtTick(npc, 29 + 4), true);
assert.equal(isNpcBindImmuneAtTick(npc, 29 + 5), false);
console.log("ok");
