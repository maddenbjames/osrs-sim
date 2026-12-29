// Spellbook Swap, of the Lunar spellbook: another book for one spell.
//
// WIKI (Spellbook Swap, read 2026-11-28): level 96; 3 astral, 2 cosmic and 1 law rune (spells.js); the caster
// chooses the Standard, Ancient or Arceuus book and "has two minutes to cast one spell from the selected
// spellbook", going back to Lunar "once they cast one spell from their selected spellbook or if two minutes have
// passed". It also says the cast "will prevent interaction for 4 ticks"; the recordings say otherwise in combat
// (below), and they win.
//
// OBS (REC): sendtherapy's three raids of The Fractured Archive on outside.wiki (ZpDI5RpfPGUVdqCxF8WUng,
// EjrQqf4kX6DKr-twvD2a9w and nWRWLSQJjIUNmfMTl-R2CQ), 18 casts of the swap from Lunar to Arceuus:
// - The cast is the player's animation 6299 with spot animation 1062. 3 ticks later, every time, the book changes
//   and the runes are taken, with "You have 2 minutes before your spellbook changes back!".
// - A spell of the new book (a resurrection, Death Charge) puts the book back to Lunar on the tick it is cast.
// - Left to run out: "You have 1 minute before your spellbook changes back!" and "If you want to use a spell from
//   the current spellbook, do so before then." 100 ticks after the change, and "You ran out of time and your
//   spellbook has changed back." 200 ticks after it. A death in between did not end it.
// - The cast does not hold up the player's attacks: in the 4 casts made between two attacks of a 5-tick weapon,
//   the next attack came on its usual tick (2 before the cast, 3 after; 1 before, 4 after).
//
// The swap lives on the player (`player.spellbookSwap`) only while one is under way, so a fight without one holds
// the state it held before.
import { getSpellDefinition } from "../data/combatSpells.js";

export const SPELLBOOK_SWAP_SPELL = "Spellbook Swap";
export const spellbookSwapCast = { animationId: 6299, spotAnimId: 1062 }; // OBS
/** The books the swap can go to (WIKI). */
export const spellbookSwapTargets = ["standard", "ancient", "arceuus"];
const changeDelayTicks = 3; // OBS: 18 of 18 casts
const warningTicks = 100; // OBS: the "1 minute" lines, 100 ticks after the change
const swapTicks = 200; // WIKI: "two minutes"; OBS: changed back 200 ticks after the change

const message = (text) => ({ type: "game_message", kind: "game", segments: [{ text }] });

/** Whether `spellbook` can be swapped to, from the player's book now: Lunar, with no swap under way. */
export function canStartSpellbookSwap(player, spellbook) {
  return player.combatSupplies.spellbook === "lunar" && !player.spellbookSwap && spellbookSwapTargets.includes(spellbook);
}

/** Starts a swap to `spellbook`, cast on `castTick` (the tick its animation shows). */
export function startSpellbookSwap(player, spellbook, castTick) {
  player.spellbookSwap = { spellbook, changesTick: castTick + changeDelayTicks };
}

/** The player's book as `spellbook`; an autocast spell of another book is dropped. */
function setSpellbook(player, spellbook) {
  const selectedSpell = player.combatSupplies.selectedSpell;
  const keepsSpell = selectedSpell == null || getSpellDefinition(selectedSpell)?.spellbook === spellbook;
  player.combatSupplies = { ...player.combatSupplies, spellbook, ...(keepsSpell ? {} : { selectedSpell: null }) };
}

/** The swap's turn at `tick`: the book changes, the warning is given, or time runs out. Returns its events. */
export function tickSpellbookSwap(player, tick) {
  const swap = player.spellbookSwap;
  if (!swap) return [];
  if (tick === swap.changesTick) {
    setSpellbook(player, swap.spellbook);
    return [message("You have 2 minutes before your spellbook changes back!")];
  }
  if (tick < swap.changesTick) return [];
  const since = tick - swap.changesTick;
  if (since === warningTicks) {
    return [message("You have 1 minute before your spellbook changes back!"), message("If you want to use a spell from the current spellbook, do so before then.")];
  }
  if (since >= swapTicks) {
    endSpellbookSwap(player);
    return [message("You ran out of time and your spellbook has changed back.")];
  }
  return [];
}

/** A spell of `spellbook` was cast: the one spell of a swap to it, which puts the book back to Lunar. */
export function noteSpellCastForSwap(player, spellbook) {
  const swap = player.spellbookSwap;
  if (swap && player.combatSupplies.spellbook === swap.spellbook && spellbook === swap.spellbook) endSpellbookSwap(player);
}

function endSpellbookSwap(player) {
  delete player.spellbookSwap;
  setSpellbook(player, "lunar");
}
