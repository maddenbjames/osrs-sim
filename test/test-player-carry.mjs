// A player carried from one fight into the next (client/engine/playerCarry.js), asserted on the determinism
// harness's scenario engine/carried-player (tools/determinism/scenarios/engine.mjs): the next fight starts with
// the player as the last one ended, its timers moved to the new fight's ticks, and its replay keeps the carry.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/engine.mjs";

await loadEnvironment();
const { capturePlayerCarry, applyPlayerCarry } = await import("../client/engine/playerCarry.js");

{
  // Taken at tick 500: every field that holds a tick is kept relative to it; the rest as it is.
  const player = {
    vitals: { hp: 40, maxHp: 99 },
    stats: { hitpoints: { current: 40, max: 99 }, strength: { current: 110, max: 99 } },
    prayerState: { points: 30, maxPoints: 70, drainCounter: 4, activePrayers: ["ProtectMagic"], prayerActivationTicks: { ProtectMagic: 480 } },
    activePrayer: "ProtectMagic", offensivePrayer: null, independentPrayers: [], quickPrayersActive: false,
    poisonState: { poisonVarp: 6, poisonTickCounter: 12, startedTick: 450 },
    specialAttack: { energy: 50, regenTickCounter: 7, lightbearerEquipped: false }, isSpecialAttackActive: false,
    combatTimers: { statBoostDecayTick: 510, statRecoveryTick: 520, hpRegenTick: 503, vengeanceCooldownTicks: 12, vengeanceActive: false },
    runEnergy: { energy: 4000 }, isRunEnabled: true,
    cooldownTracks: { food: 498, potion: 502, combo_food: 498 },
    activeEffects: [{ type: "stamina", startedTick: 490, ticksRemaining: 100 }],
    selectedAttackStyleIndex: 2, inventory: [{ id: 385 }, null], equipment: { weapon: 4151 }, combatSupplies: { spellbook: "standard" },
  };
  const carry = capturePlayerCarry(player, 500);
  assert.equal(carry.hp, 40);
  assert.deepEqual(carry.prayerState.prayerActivationTicks, { ProtectMagic: -20 });
  assert.equal(carry.poisonState.startedTick, -50);
  assert.deepEqual([carry.combatTimers.statBoostDecayTick, carry.combatTimers.statRecoveryTick, carry.combatTimers.hpRegenTick], [10, 20, 3]);
  assert.equal(carry.combatTimers.vengeanceCooldownTicks, 12, "a count of ticks is not a tick");
  assert.deepEqual(carry.cooldownTracks, { food: -2, potion: 2, combo_food: -2 });
  assert.equal(carry.activeEffects[0].startedTick, -10);
  assert.equal(carry.activeEffects[0].ticksRemaining, 100);
  assert.deepEqual(carry.inventory, [{ id: 385 }, null]);
  player.inventory[0].id = 1;
  assert.equal(carry.inventory[0].id, 385, "a copy");

  // Put on a fresh player at tick 0 of the next fight: the ticks are again relative to it.
  const fresh = { vitals: { hp: 99, maxHp: 99 } };
  applyPlayerCarry(fresh, carry, 0);
  assert.deepEqual(fresh.vitals, { hp: 40, maxHp: 99 });
  assert.equal(fresh.combatTimers.hpRegenTick, 3);
  assert.equal(fresh.cooldownTracks.potion, 2);
  assert.equal(fresh.prayerState.points, 30);
  assert.equal(fresh.activePrayer, "ProtectMagic");
  assert.equal(fresh.stats.strength.current, 110);
  assert.equal(fresh.inventory, undefined, "items are the engine's loadout to set");
  // And at any tick: the same distance from it.
  const later = {};
  applyPlayerCarry(later, carry, 1000);
  assert.equal(later.combatTimers.hpRegenTick, 1003);
  // Hitpoints never above the maximum.
  const low = {};
  applyPlayerCarry(low, { ...carry, hp: 120 }, 0);
  assert.equal(low.vitals.hp, 99);
}

{
  // The scenario: the fight starts as the carry has it, goes on from there, and its replay starts the same.
  const scenario = scenarios.find((each) => each.name === "engine/carried-player");
  const ticks = [];
  let recording;
  await runScenario(scenario, {
    onTick(tick, engine) {
      const player = engine.player();
      ticks[tick] = {
        hp: player.vitals.hp,
        strength: player.stats.strength.current,
        prayer: player.prayerState.points,
        protect: player.activePrayer,
        vengeance: player.combatTimers.vengeanceCooldownTicks,
        special: player.specialAttack.energy,
        potion: player.inventory.find((ref) => ref?.id === 12695 || ref?.id === 12697),
        events: engine.getLastTickEvents(),
      };
      if (tick === 0) recording = engine.getEngineRunConfig();
    },
  });
  assert.deepEqual(
    { hp: ticks[0].hp, strength: ticks[0].strength, prayer: ticks[0].prayer, protect: ticks[0].protect, vengeance: ticks[0].vengeance, special: ticks[0].special },
    { hp: 60, strength: 118, prayer: 25, protect: "ProtectMelee", vengeance: 30, special: 45 },
  );
  // Auto pre-pot is on, but the carried player drank before: the super combat potion is still a (4), the boost the carry's.
  assert.equal(ticks[0].potion?.id, 12695);
  // Its timers run on from where they were: Vengeance's cooldown counts down; hitpoints come back on tick 5
  // (its hpRegenTick); the boost, due at 12, decays as the engine decays any, the tick after (13).
  assert.equal(ticks[1].vengeance, 29);
  assert.equal(ticks[4].hp, 60);
  assert.equal(ticks[5].hp, 61);
  assert.equal(ticks[12].strength, 118);
  assert.equal(ticks[13].strength, 117);
  // The rebound it carried waits for the first of Yama's hits, as if cast in the fight before.
  const rebound = ticks.findIndex((tick) => tick?.events.some((event) => event.type === "overhead_text" && event.overheadText === "Taste vengeance!"));
  assert.ok(rebound > 0, "the carried Vengeance rebounds");
  // The replay's bootstrap keeps the carry, and the pre-pot is not taken again.
  assert.equal(recording.bootstrap.carriedPlayer.hp, 60);
  assert.equal(recording.bootstrap.carriedPlayer.combatTimers.vengeanceCooldownTicks, 30);
  assert.equal(recording.bootstrap.prepotApplied, true);
}

{
  // An engine without a carry has no such field: its fights, and their digests, are as they were.
  let fields;
  await runScenario(scenarios.find((each) => each.name === "engine/vengeance"), {
    onTick(tick, engine) {
      if (tick === 0) fields = { own: Object.hasOwn(engine, "carriedPlayer"), bootstrap: "carriedPlayer" in engine.getEngineRunConfig().bootstrap };
    },
  });
  assert.deepEqual(fields, { own: false, bootstrap: false });
}

console.log("player carry ok");
