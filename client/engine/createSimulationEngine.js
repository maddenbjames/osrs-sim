import { encounterRegistry, getEncounterPlayerLimits } from "../encounters/registry.js";
import { SimulationEngine } from "./SimulationEngine.js";
// A run config may name its players (`players`, one entry per player); one
// without names one player. A count outside the encounter's limits is
// refused before anything is built.
function assertPlayerCount(kind, players) {
  const count = players?.length ?? 1;
  const { min, max } = getEncounterPlayerLimits(kind);
  if (count < min || count > max) {
    throw new RangeError(`Encounter '${kind}' holds ${min === max ? min : `${min} to ${max}`} player(s), not ${count}`);
  }
}
function buildSimulationEngine(engineConfig, encounterSeeds, replayTakeoverWork) {
  const {
    kind: kind,
    options: options,
    mechanics: mechanics,
  } = engineConfig.encounterConfig;
  assertPlayerCount(kind, engineConfig.players);
  const encounter = encounterRegistry.create(kind, options);
  if (encounterSeeds !== undefined) {
    encounter.reset(encounterSeeds);
  }
  const engine = new SimulationEngine({
    replayTakeoverWork: replayTakeoverWork,
    encounter: encounter,
    objTypeLoader: engineConfig.objTypeLoader ?? undefined,
    enableIntro: engineConfig.enableIntro,
    stats: engineConfig.stats,
    mechanics: {
      ...mechanics,
    },
    ...(undefined === engineConfig.startHp
      ? {}
      : {
          startHp: engineConfig.startHp,
        }),
    ...(undefined === engineConfig.carriedPlayer ? {} : { carriedPlayer: engineConfig.carriedPlayer }),
    ...(options === undefined
      ? {}
      : {
          encounterConfig: options,
        }),
    ...(undefined === engineConfig.startPosition
      ? {}
      : {
          startPos: [...engineConfig.startPosition],
        }),
    ...(undefined === engineConfig.combatSeed
      ? {}
      : {
          combatSeed: engineConfig.combatSeed,
        }),
  });
  engine.setAttackStylePerCategory(engineConfig.attackStylePerCategory);
  engine.setMechanicsConfig(mechanics);
  engine.setInventory(engineConfig.inventory);
  engine.setEquipment(engineConfig.equipment);
  engine.setCombatSupplies(engineConfig.combatSupplies);
  // The run's other players: `players` lists them all, slot 0 (this config's own loadout) first.
  for (const other of engineConfig.players?.slice(1) ?? []) engine.addPlayer(other);
  return engine;
}
function createSimulationEngine(engineConfig) {
  return buildSimulationEngine(engineConfig);
}
export { buildSimulationEngine, createSimulationEngine };
