// A monster's elemental weakness on the player's spells (client/engine/playerAttack/plan.js). WIKI (Elemental
// weakness, Maximum magic hit): a standard spellbook spell of the element adds floor(base max hit x weakness%) to
// the max hit, after the other magic damage sources, and 1% magic accuracy a point (inferred: the attack roll up by
// that share). Other spells, and monsters weak to another element, are left alone.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { buildPlayerAttackPlan, getElementalWeaknessPercent } = await import("../client/engine/playerAttack/plan.js");
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");
const { getMonsterElementalWeakness } = await import("../client/engine/monsterStats.js");

const noBonuses = {
  attackStab: 0, attackSlash: 0, attackCrush: 0, attackMagic: 0, attackRanged: 0,
  meleeStrength: 0, rangedStrength: 0, magicDamage: 0, prayer: 0,
};
const level = (current) => ({ current, max: current });
const player = {
  stats: { attack: level(99), strength: level(99), defence: level(99), ranged: level(99), magic: level(99), hitpoints: level(99), prayer: level(99) },
  equipment: {},
  equipmentStats: noBonuses,
  selectedAttackStyleIndex: 0,
};

// The plan of a cast of this spell on a monster of these stats.
function cast(spellId, formulaStats, npcTypeId = 0) {
  const resources = { kind: "spell", spellId };
  const target = { npcTypeId, size: 1, formulaStats, vitals: { hp: 100, maxHp: 100 } };
  const profile = selectPlayerAttackProfile({ formulaStyle: "magic", resources, targetAttributes: formulaStats.attributes ?? [] });
  return buildPlayerAttackPlan({
    player, target, formulaStyle: "magic", resources, profile, manualCast: true,
    attackSpeedTicks: 5, delivery: { kind: "instant" }, application: { kind: "single" },
  }).diagnostics;
}
const stats = (elementalWeakness) => ({
  attributes: [],
  levels: { attack: 1, strength: 1, defence: 1, ranged: 1, magic: 1 },
  offensive: { atk: 0, ranged: 0, magic: 0, str: 0, rangedStr: 0, magicStr: 0 },
  defensive: { stab: 0, slash: 0, crush: 0, rangedLight: 0, rangedStandard: 0, rangedHeavy: 0, magic: 0 },
  ...(elementalWeakness ? { elementalWeakness } : {}),
});

test("a spell of the element the monster is weak to hits harder and likelier", () => {
  const plain = cast("Fire Surge", stats());
  const weak = cast("Fire Surge", stats({ element: "fire", percent: 80 }));
  // Fire Surge's 24: floor(24 x 80%) = 19 more.
  assert.equal(plain.profileMaxHit, 24);
  assert.equal(weak.profileMaxHit, 24 + 19);
  assert.equal(weak.baseAttackRoll, plain.baseAttackRoll + Math.floor((plain.baseAttackRoll * 80) / 100));
  assert.equal(weak.baseDefenceRoll, plain.baseDefenceRoll);
});

test("another element, or a spell of another spellbook, is left alone", () => {
  const plain = cast("Water Surge", stats());
  assert.deepEqual(cast("Water Surge", stats({ element: "fire", percent: 80 })), plain);
  const barrage = cast("Ice Barrage", stats());
  assert.deepEqual(cast("Ice Barrage", stats({ element: "water", percent: 50 })), barrage);
});

test("the monster table's weakness counts unless the NPC's stats set their own", () => {
  // TABLE, WIKI: a molanisk (1) is 60% weak to earth; the Maggot King's far stats 80% to fire.
  assert.deepEqual(getMonsterElementalWeakness(1), { element: "earth", percent: 60 });
  assert.deepEqual(getMonsterElementalWeakness(15742, "Far"), { element: "fire", percent: 80 });
  assert.equal(cast("Earth Surge", stats(), 1).profileMaxHit, 24 + Math.floor((24 * 60) / 100));
  assert.equal(cast("Earth Surge", { ...stats(), elementalWeakness: null }, 1).profileMaxHit, 24);
});

test("a target whose formulaStats are null (the sandbox's obstacles) takes the table's weakness, without throwing", () => {
  const fireSurge = { kind: "spell", spellId: "Fire Surge" };
  assert.equal(getElementalWeaknessPercent(fireSurge, { npcTypeId: 0, formulaStats: null }), 0);
  // TABLE, WIKI: a molanisk (1) is 60% weak to earth.
  assert.equal(getElementalWeaknessPercent({ kind: "spell", spellId: "Earth Surge" }, { npcTypeId: 1, formulaStats: null }), 60);
});
