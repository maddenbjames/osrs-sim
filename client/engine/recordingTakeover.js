// Taking over a recorded fight: the run that starts where a game recording
// (gameRecording.js) stands at one of its ticks, so that the player plays on
// from there in the simulator. The player is as the recording has them then
// (where they stand, hitpoints, boosted stats, prayer points and prayers,
// special attack, run energy, poison, attack style, spellbook, inventory and
// equipment); the encounter is as its own reader of recordings says
// (`recordingTakeover` on its definition, encounters/registry.js).
//
// The engine counts ticks from 0: the recording's tick T is the run's tick 0,
// and the next tick the game played is the run's first. What the server
// rolls from then on (hits, the boss's choices) is the simulator's own: its
// dice cannot be read back from a recording. What is not read back is named
// in `notes`, for the player to see.
//
// The run is plain data, as a fight's set-up is: its encounter options hold
// the encounter's state, so the replay's bootstrap keeps it and a replay of
// the run (or a restart of it) starts at the same moment.
import { findRecordingTakeover, encounterRegistry } from "../encounters/registry.js";
import { observeRecording, RecordingError } from "./gameRecording.js";
import { Prayer, prayerSlotByPrayer, createPrayerState } from "./prayerTables.js";
import {
  createCombatTimers,
  createPoisonState,
  createRunEnergy,
  createSpecialAttackState,
  createStatsFromLevels,
  maxRunEnergy,
} from "./playerState.js";
import { createEmptyCombatSupplies } from "./supplies.js";
import { getWeaponCategoryDefinition, getWeaponCategoryOrUnarmed } from "../data/weaponCategories.js";

// CACHE: the worn items' slots (inventory 94; RuneLite's EquipmentInventorySlot).
const wornSlots = { head: 0, cape: 1, amulet: 2, weapon: 3, body: 4, shield: 5, legs: 7, hands: 9, boots: 10, ring: 12 };
const ammoSlot = 13;
// The recorder's skill names (RuneLite's Skill) by the engine's stat name.
const skills = { attack: "ATTACK", strength: "STRENGTH", defence: "DEFENCE", ranged: "RANGED", magic: "MAGIC", prayer: "PRAYER", hitpoints: "HITPOINTS", agility: "AGILITY" };
// CACHE: the spellbook varbit (4070), 0 to 3; playerState.js's spellbookNames are in the same order.
const spellbooks = ["standard", "ancient", "lunar", "arceuus"];
// CACHE: the poison varp (102); the engine keeps its value as it is (poisonState.poisonVarp).
const poisonVarp = 102;

// RuneLite's Prayer names that are not the engine's in capitals.
const prayerNames = { PROTECT_FROM_MISSILES: Prayer.ProtectRange, PROTECT_FROM_MAGIC: Prayer.ProtectMagic, PROTECT_FROM_MELEE: Prayer.ProtectMelee };
const prayerOf = (name) => prayerNames[name] ?? Object.values(Prayer).find((prayer) => prayer.toUpperCase() === name.replaceAll("_", ""));

/** A world tile on the encounter's map square, as the encounter places things: [x, y] from its south-west corner. */
export function localTileOf(mapSquare) {
  return (tile) => (tile ? [tile.x - mapSquare.x * 64, tile.y - mapSquare.y * 64] : null);
}

const itemOf = ([id, quantity]) => (id > 0 ? (quantity > 1 ? { id, quantity } : { id }) : null);

// The attack style: the game's varp (43, CACHE) counts the buttons of the combat tab, and a weapon of three styles
// has its third on the fourth button (OBS; RuneLite's WeaponType leaves a gap there); the engine lists only the styles.
function styleIndexOf(weapon, value) {
  const styles = getWeaponCategoryDefinition(weapon).styles;
  if (styles.length === 3 && value === 3) return 2;
  return value >= 0 && value < styles.length ? value : null;
}

/** The player of the recording at the observed tick, as the engine's set-up and carry hold one. */
export function playerFromObservation(observation, toLocal) {
  const notes = [];
  const { me, ui, worn } = observation;
  const equipment = {};
  for (const [slot, index] of Object.entries(wornSlots)) {
    const id = worn[index]?.[0];
    if (id > 0) equipment[slot] = id;
  }
  const ammo = worn[ammoSlot];
  const combatSupplies = {
    ...createEmptyCombatSupplies(),
    equippedAmmo: ammo?.[0] > 0 ? { id: ammo[0], quantity: ammo[1] } : null,
    spellbook: spellbooks[ui.spellbook] ?? createEmptyCombatSupplies().spellbook,
  };
  notes.push("rune-pouch-quiver-blowpipe");
  const inventory = Array.from({ length: 28 }, (_, slot) => (observation.inventory[slot] ? itemOf(observation.inventory[slot]) : null));

  const levels = {}, boosted = {};
  for (const [name, skill] of Object.entries(skills)) {
    const stat = observation.stats[skill];
    if (!stat) throw new RecordingError("no-stat", { skill });
    levels[name] = Math.min(99, Math.max(name === "hitpoints" ? 10 : 1, stat.level));
    boosted[name] = stat.boosted;
  }
  const stats = createStatsFromLevels(levels);
  // The tick line's hitpoints and prayer are the state after the tick (a stat line can come a tick late).
  boosted.hitpoints = me.hpNow;
  boosted.prayer = me.prayNow;
  const carriedStats = Object.fromEntries(Object.entries(stats).map(([name, stat]) => [name, { ...stat, current: Math.max(0, boosted[name]) }]));

  const prayers = (me.prayers ?? []).map(prayerOf).filter(Boolean);
  const unknownPrayers = (me.prayers ?? []).filter((name) => !prayerOf(name));
  if (unknownPrayers.length) notes.push("unknown-prayers");
  const bySlot = (slot) => prayers.filter((prayer) => prayerSlotByPrayer[prayer] === slot);
  const prayerState = { ...createPrayerState(), points: me.prayNow, maxPoints: levels.prayer, activePrayers: [...prayers], prayerActivationTicks: Object.fromEntries(prayers.map((prayer) => [prayer, 0])) };

  const weaponCategory = getWeaponCategoryOrUnarmed(equipment.weapon);
  const styleIndex = styleIndexOf(equipment.weapon, ui.style);
  if (styleIndex === null) notes.push("attack-style");
  const attackStylePerCategory = styleIndex === null ? {} : { [weaponCategory]: styleIndex };

  const carriedPlayer = {
    hp: me.hpNow,
    stats: carriedStats,
    prayerState,
    activePrayer: bySlot("protection")[0] ?? null,
    offensivePrayer: bySlot("offensive")[0] ?? null,
    independentPrayers: bySlot("independent"),
    quickPrayersActive: ui.quickPrayers === 1,
    poisonState: { ...createPoisonState(), poisonVarp: observation.varps[poisonVarp] ?? 0 },
    specialAttack: { ...createSpecialAttackState(), energy: Math.floor((me.spec ?? 1000) / 10) }, // OBS: the game counts 0 to 1000
    isSpecialAttackActive: false,
    combatTimers: createCombatTimers(),
    runEnergy: { ...createRunEnergy(), energy: Math.min(maxRunEnergy, Math.max(0, me.run ?? maxRunEnergy)) }, // OBS: 0 to 10000, as the engine
    isRunEnabled: ui.runOn !== false,
    cooldownTracks: { food: 0, potion: 0, combo_food: 0 },
    activeEffects: [],
    selectedAttackStyleIndex: styleIndex ?? 0,
    inventory,
    equipment,
    combatSupplies,
  };
  // What a recording does not show: the game's timers of boosts, regeneration and eating, and what was in flight.
  notes.push("timers");
  return { startPosition: toLocal(me.tile), stats, carriedPlayer, inventory, equipment, combatSupplies, attackStylePerCategory, notes };
}

/**
 * The run that takes over `recording` (parseRecording's) at `tick`:
 *   { kind, tick, config, notes, observation }
 * `tick` is where the run begins: `tick`, or the earlier one the encounter chose (the Colosseum restarts a wave),
 * where `observation` is of.
 * config is the engine's run config (createSimulationEngine) but for objTypeLoader and the seeds; `kind` may name
 * the encounter's kind where the recording leaves it open (a fight not yet started could be either version).
 * Throws RecordingError: "no-takeover" when no encounter reads this recording, or the encounter's own reason
 * ("boss-dead", "player-dead", "held", ...).
 */
export function takeOverRecording(recording, tick, { kind: askedKind } = {}) {
  const observation = observeRecording(recording, tick);
  if (observation.me.hpNow <= 0) throw new RecordingError("player-dead", { tick });
  const found = findRecordingTakeover(observation, askedKind);
  if (!found) throw new RecordingError("no-takeover", { area: observation.header.area, label: observation.header.label });
  const { kind, recordingTakeover } = found;
  const mapSquare = encounterRegistry.getDescriptorOfKindOrVariant(kind)?.mapSquare;
  if (!mapSquare) throw new RecordingError("no-map-square", { kind });
  const toLocal = localTileOf(mapSquare);
  // An encounter may begin earlier than the tick handed over (`at`: a wave from its start), the player as he was then.
  const read = recordingTakeover.read(observation, { kind, toLocal, recording, observeAt: (at) => observeRecording(recording, at) });
  const at = Number.isInteger(read.at) && read.at < tick ? read.at : tick;
  const playerObservation = at === tick ? observation : observeRecording(recording, at);
  if (playerObservation.me.hpNow <= 0) throw new RecordingError("player-dead", { tick: at });
  const player = playerFromObservation(playerObservation, toLocal);
  // An encounter may stand the player elsewhere (`placePlayer`: Yama's second room of a duo is the first's, the run
  // being one player's).
  const startPosition = read.placePlayer?.(player.startPosition) ?? player.startPosition;
  return {
    kind,
    tick: at,
    observation: playerObservation,
    notes: [...player.notes, ...(read.notes ?? [])],
    config: {
      // The player's tile goes with the encounter's state: a restart (the encounter's default start) begins there too.
      encounterConfig: { kind, options: { takeover: { ...read.takeover, playerStart: startPosition } }, mechanics: {} },
      enableIntro: false,
      startPosition,
      stats: player.stats,
      carriedPlayer: player.carriedPlayer,
      inventory: player.inventory,
      equipment: player.equipment,
      combatSupplies: player.combatSupplies,
      attackStylePerCategory: player.attackStylePerCategory,
    },
  };
}
