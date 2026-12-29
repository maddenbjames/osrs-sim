// Lockstep: every client of a multi-player run builds the same engine from
// one run config and then plays the same commands on the same ticks, so the
// engines stay the same without the server running the game (docs, the
// plan's lockstep). This module is the client's half: a tick's commands, in
// the order the server put them, applied to an engine and the tick run; and
// a hash of the state, which the clients compare to find a desync.
//
//   const runner = createCommandRunner(engine);
//   runner.tick(commands)     the commands of one tick, then the tick
//   stateHash(engine)         a number; two engines that agree give the same
//
// A command is plain data, as it comes over the network:
//   { playerId, type: "walk", tile: [x, y] }      where he walks to
//   { playerId, type: "action", action }          a replay action (injectAction)
// The server says whose a command is (playerId), not the sender. A command
// that is not one of these, of a player the run does not hold, or an action
// the run refuses, is dropped: every client drops the same ones.

// Practice tools: not in a fight with others.
const refusedActions = new Set(["setBossHp", "applyBossHpPreset"]);
const actionTypes = new Set([
  "protectionPrayer", "offensivePrayer", "independentPrayer", "equipFromInventory", "equipAmmoFromInventory",
  "unequipAmmo", "itemAction", "unequip", "specialAttackToggle", "runToggle", "quickPrayerToggle",
  "castMarkOfDarkness", "castDeathCharge", "castVengeance", "castThrall", "castSpellbookSwap", "ctrlClick", "swapInventory",
  "attackTarget", "manualCast", "equipmentSlotClick", "attackStyleChange", "selectedSpellChange", "dropItem",
  "pickupGroundItem", "encounterCommand",
]);
const isTile = (tile) => Array.isArray(tile) && tile.length === 2 && tile.every((value) => Number.isSafeInteger(value) && value >= 0 && value < 4096);

export function isValidCommand(engine, command) {
  if (command === null || typeof command !== "object") return false;
  if (engine.worldState.actors.get(command.playerId)?.kind !== "player") return false;
  if (command.type === "walk") return isTile(command.tile);
  if (command.type === "action") {
    const type = command.action?.type;
    return actionTypes.has(type) && !refusedActions.has(type);
  }
  return false;
}

export function createCommandRunner(engine) {
  // Slot 0 walks to advanceTick's tile; the others to their setWalkTarget.
  let slot0Target = null;
  return {
    tick(commands) {
      for (const command of Array.isArray(commands) ? commands : []) {
        if (!isValidCommand(engine, command)) continue;
        if (command.type === "walk") {
          if (command.playerId === "player") slot0Target = [...command.tile];
          else engine.setWalkTarget(command.tile, command.playerId);
        } else {
          engine.injectAction(command.action, command.playerId === "player" ? undefined : command.playerId);
        }
      }
      engine.advanceTick(slot0Target ?? engine.getState().playerPosition);
      // As the application does: a click is dropped while the input is locked.
      if (engine.isLastTickInputLocked()) slot0Target = null;
    },
  };
}

// FNV-1a over the state the players see and every player's own: equal for
// two engines that agree. ponytail: JSON of getState() and of each player's
// vitals and place, 32 bits; the harness's canonical walk (a SHA-256 of the
// whole engine) when a desync must be found to the field.
export function stateHash(engine) {
  const players = engine.worldState.getPlayers().map((player) => [player.id, player.alive, player.position, player.vitals, player.prayerState.points, player.activePrayer, player.attackTarget]);
  const text = JSON.stringify([engine.currentTick, engine.getState(), players]);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}
