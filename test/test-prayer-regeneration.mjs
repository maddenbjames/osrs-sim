// The prayer regeneration potion. WIKI (Prayer regeneration potion): "Each dose
// restores one Prayer point every 12 ticks for 8 minutes, restoring 66 Prayer
// points in total." A dose drunk again starts the 8 minutes over; the state
// says the time left while it runs (the infobox), and nothing without it.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { getConsumableDefinition, applyConsumableEffects } = await import("../client/engine/consumables.js");
const { SimulationEngine } = await import("../client/engine/SimulationEngine.js");

const dose = getConsumableDefinition(30125);
assert.ok(dose, "Prayer regeneration potion(4) is a consumable");
for (const id of [30128, 30131, 30134]) assert.ok(getConsumableDefinition(id), `dose ${id}`);

// Drunk on tick 0: one 800-tick effect.
const base = { currentTick: 0, activeEffects: [], playerHP: 99, stats: { hitpoints: { current: 99, max: 99 }, prayer: { current: 0, max: 99 } } };
const drunk = applyConsumableEffects(dose.effects, base, {});
const effect = drunk.activeEffects.find((entry) => entry.type === "prayer_regeneration");
assert.equal(effect.tickDuration, 800, "8 minutes");

// The engine's tick: a point every 12 ticks from the 12th, 66 in all, then it ends.
const player = { alive: true, activeEffects: drunk.activeEffects, prayerState: { points: 0, maxPoints: 99 }, vitals: { hp: 99, maxHp: 99 } };
const engine = { player: () => player, syncVitalsToStats() {} };
const tickActiveEffects = SimulationEngine.prototype.tickActiveEffects;
const restoredAt = [];
for (let tick = 1; tick <= 820; tick++) {
  const before = player.prayerState.points;
  tickActiveEffects.call(engine, tick);
  if (player.prayerState.points > before) restoredAt.push(tick);
}
assert.equal(player.prayerState.points, 66, "66 points from one dose");
assert.equal(restoredAt[0], 12);
assert.ok(restoredAt.every((tick, i) => i === 0 || tick - restoredAt[i - 1] === 12), "every 12 ticks");
assert.equal(player.activeEffects.length, 0, "over after 8 minutes");

// Never above the maximum.
player.activeEffects = applyConsumableEffects(dose.effects, base, {}).activeEffects;
player.prayerState = { points: 99, maxPoints: 99 };
for (let tick = 1; tick <= 30; tick++) tickActiveEffects.call(engine, tick);
assert.equal(player.prayerState.points, 99);

// A second dose starts the 8 minutes over, not added to them.
const twice = applyConsumableEffects(dose.effects, { ...drunk, currentTick: 100 }, {});
assert.deepEqual(twice.activeEffects.filter((entry) => entry.type === "prayer_regeneration").map((entry) => entry.ticksRemaining), [800]);
