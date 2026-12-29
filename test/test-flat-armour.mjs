// A monster's flat armour on the player's hits (client/engine/damage.js applyFlatArmour, from
// CombatSystem.applyHit). WIKI (/w/Flat_armour): taken off each successful melee and ranged hit, a
// hitsplat at a time, a negative value adding to it; a miss stays 0; magic, thralls, poison, burn and
// recoil are left alone. inferred: no hit goes below 0.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { CombatSystem } = await import("../client/engine/CombatSystem.js");
const { getMonsterFormulaStats } = await import("../client/engine/monsterStats.js");

// The player's hit on an NPC of this flat armour: what landed.
function land(flatArmour, attack) {
  const landed = [];
  const combatContext = {
    events: {
      setCurrentTick() {},
      emit(event) {
        if (event.type === "hit_applied") landed.push(event.damage);
      },
    },
  };
  const worldState = { tick: 10, actors: new Map(), pendingHits: [] };
  const player = { id: "player", kind: "player", alive: true, position: [10, 10], vitals: { hp: 99, maxHp: 99 }, equipment: {} };
  const npc = {
    id: "npc", kind: "npc", alive: true, position: [10, 11], size: 1, vitals: { hp: 500, maxHp: 500 },
    formulaStats: { levels: { defence: 1, magic: 1 }, defensive: { flatArmour } },
  };
  worldState.actors.set("player", player);
  worldState.actors.set("npc", npc);
  new CombatSystem().applyHit(worldState, player, npc, { impactDelayTicks: 0, ...attack }, combatContext);
  return landed[0];
}

test("negative flat armour adds to each successful melee and ranged hit", () => {
  assert.equal(land(-4, { style: "melee", rolledDamage: 10, accuracySucceeded: true }), 14);
  assert.equal(land(-4, { style: "range", rolledDamage: 10, accuracySucceeded: true }), 14);
  // Each hitsplat of a multi-hit weapon on its own: two splats of 3 are 7 and 7.
  assert.deepEqual([land(-4, { style: "range", rolledDamage: 3, accuracySucceeded: true }), land(-4, { style: "range", rolledDamage: 3, accuracySucceeded: true })], [7, 7]);
});

test("positive flat armour takes off it, down to 0 and no further", () => {
  assert.equal(land(3, { style: "melee", rolledDamage: 10, accuracySucceeded: true }), 7);
  assert.equal(land(3, { style: "melee", rolledDamage: 2, accuracySucceeded: true }), 0);
});

test("a miss, magic and a thrall's hit are left alone", () => {
  assert.equal(land(-4, { style: "melee", rolledDamage: 10, accuracySucceeded: false }), 0);
  assert.equal(land(-4, { style: "magic", rolledDamage: 10, accuracySucceeded: true }), 10);
  assert.equal(land(-4, { style: "melee", rolledDamage: 10, accuracySucceeded: true, ignoresFlatArmour: true }), 10);
  assert.equal(land(0, { style: "melee", rolledDamage: 10, accuracySucceeded: true }), 10);
});

test("the monster table's flat armour reaches the NPC's stats", () => {
  // TABLE, WIKI: a gargoyle's is -2.
  assert.equal(getMonsterFormulaStats(412).defensive.flatArmour, -2);
  assert.equal(getMonsterFormulaStats(1).defensive.flatArmour, undefined); // none: the stats are as they were
});

test("a queued hit keeps a thrall's exemption as it lands", () => {
  const landed = [];
  const combatContext = { events: { setCurrentTick() {}, emit(event) { if (event.type === "hit_applied") landed.push(event.damage); } } };
  const worldState = { tick: 10, actors: new Map(), pendingHits: [], nextHitSequence: 0 };
  const player = { id: "player", kind: "player", alive: true, position: [10, 10], vitals: { hp: 99, maxHp: 99 }, equipment: {} };
  const npc = { id: "npc", kind: "npc", alive: true, position: [10, 11], size: 1, vitals: { hp: 500, maxHp: 500 }, formulaStats: { levels: { defence: 1, magic: 1 }, defensive: { flatArmour: -4 } } };
  worldState.actors.set("player", player);
  worldState.actors.set("npc", npc);
  const combat = new CombatSystem();
  for (const ignoresFlatArmour of [true, false]) {
    combat.queuePendingHit(worldState, { sourceId: "player", targetId: "npc", style: "melee", attackKind: "melee_crush", launchTick: 10, impactTick: 10, rolledDamage: 5, accuracySucceeded: true, sourceDeathPolicy: "persist", ...(ignoresFlatArmour ? { ignoresFlatArmour } : {}) }, { source: player, target: npc });
    combat.resolvePendingHits(worldState, combatContext, "npc");
  }
  assert.deepEqual(landed, [5, 9]);
});
