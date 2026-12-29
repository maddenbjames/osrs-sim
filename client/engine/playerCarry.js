// A player carried from one fight into the next: where an encounter's outcome
// names a `next` fight with `carryPlayer` (application.js), the next fight
// starts with the player as the last one ended (hitpoints, boosted stats,
// prayer points and prayers, poison, special attack, timers, run energy,
// effects, inventory, equipment and supplies), not as the setup gives it.
// The Doom of Mokhaiotl's delves do (encounters/doom-of-mokhaiotl).
//
// The engine counts ticks from 0 in each fight, so the fields that hold a tick
// (when a timer is due, when a cooldown ends, when something started) are kept
// relative to the tick the player was taken at, and placed again relative to
// the tick the next fight starts at. A carry is plain data: the replay's
// bootstrap keeps it (SimulationEngine.getEngineRunConfig), so a replay of the
// next fight starts the same.

/** The fields of combatTimers that hold a tick (playerState.js, createCombatTimers). */
const timerTicks = ["statBoostDecayTick", "statRecoveryTick", "hpRegenTick"];

const shift = (value, by) => (typeof value === "number" && Number.isFinite(value) ? value + by : value);
const shiftValues = (record, by) => Object.fromEntries(Object.entries(record ?? {}).map(([key, value]) => [key, shift(value, by)]));

// The ticks of a player's state moved by `by`; everything else as it is (copies).
function shiftPlayerTicks(state, by) {
  return {
    ...state,
    prayerState: { ...state.prayerState, prayerActivationTicks: shiftValues(state.prayerState.prayerActivationTicks, by) },
    poisonState: { ...state.poisonState, startedTick: shift(state.poisonState.startedTick, by) },
    combatTimers: { ...state.combatTimers, ...Object.fromEntries(timerTicks.map((key) => [key, shift(state.combatTimers[key], by)])) },
    cooldownTracks: shiftValues(state.cooldownTracks, by),
    activeEffects: state.activeEffects.map((effect) => ({ ...effect, startedTick: shift(effect.startedTick, by) })),
  };
}

/** The player to carry: `player` (the engine's actor) at `tick`, its ticks relative to it. */
export function capturePlayerCarry(player, tick) {
  return structuredClone(
    shiftPlayerTicks(
      {
        hp: player.vitals.hp,
        stats: player.stats,
        prayerState: player.prayerState,
        activePrayer: player.activePrayer,
        offensivePrayer: player.offensivePrayer,
        independentPrayers: player.independentPrayers,
        quickPrayersActive: player.quickPrayersActive,
        poisonState: player.poisonState,
        specialAttack: player.specialAttack,
        isSpecialAttackActive: player.isSpecialAttackActive,
        combatTimers: player.combatTimers,
        runEnergy: player.runEnergy,
        isRunEnabled: player.isRunEnabled,
        cooldownTracks: player.cooldownTracks,
        activeEffects: player.activeEffects,
        selectedAttackStyleIndex: player.selectedAttackStyleIndex,
        inventory: player.inventory,
        equipment: player.equipment,
        combatSupplies: player.combatSupplies,
      },
      -tick,
    ),
  );
}

/**
 * Puts a carry on `player` (a fresh actor of the next fight) at `tick`. Its
 * inventory, equipment and supplies are the engine's to set (they are its
 * loadout); the rest is the player's own. Its hitpoints are at most its
 * maximum.
 */
export function applyPlayerCarry(player, carry, tick) {
  const state = shiftPlayerTicks(structuredClone(carry), tick);
  player.stats = state.stats;
  player.vitals = { hp: Math.min(state.hp, state.stats.hitpoints.max), maxHp: state.stats.hitpoints.max };
  player.prayerState = state.prayerState;
  player.activePrayer = state.activePrayer;
  player.offensivePrayer = state.offensivePrayer;
  player.independentPrayers = state.independentPrayers;
  player.quickPrayersActive = state.quickPrayersActive;
  player.poisonState = state.poisonState;
  player.specialAttack = state.specialAttack;
  player.isSpecialAttackActive = state.isSpecialAttackActive;
  player.combatTimers = state.combatTimers;
  player.runEnergy = state.runEnergy;
  player.isRunEnabled = state.isRunEnabled;
  player.cooldownTracks = state.cooldownTracks;
  player.activeEffects = state.activeEffects;
  player.selectedAttackStyleIndex = state.selectedAttackStyleIndex;
}
