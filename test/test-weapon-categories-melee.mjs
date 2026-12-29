// The polestaves, the Hallowed flail and the Infernal tecpatl: the equipment list names their categories (Polestaff,
// Flail, Multi-Melee), which had no definition, so they fought with the unarmed styles (punch and kick). WIKI (each
// category's weapons): their combat options, all melee.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { getWeaponCategory, getWeaponCategoryDefinition } = await import("../client/data/weaponCategories.js");
const { getWeaponFormulaStyle } = await import("../client/engine/weapons.js");

const styles = (id) => getWeaponCategoryDefinition(id).styles.map((style) => [style.name, style.attackType, style.combatStyle]);
const formulas = (id) => getWeaponCategoryDefinition(id).styles.map((_, index) => getWeaponFormulaStyle(id, index));

test("a polestaff bashes, pounds and blocks with crush, and has no spell", () => {
  for (const id of [6760, 12373, 13141, 20251, 26948]) { // Guthix mjolnir, Dragon cane, Western banner 1, Arceuus banner, Pharaoh's sceptre
    assert.equal(getWeaponCategory(id), "polestaff");
    assert.deepEqual(styles(id), [["Bash", "Crush", "Accurate"], ["Pound", "Crush", "Aggressive"], ["Block", "Crush", "Defensive"]]);
    assert.deepEqual(formulas(id), ["melee_crush", "melee_crush", "melee_crush"]);
  }
});

test("the Hallowed flail chops, slashes and blocks with slash", () => {
  assert.equal(getWeaponCategory(33718), "flail");
  assert.deepEqual(styles(33718), [["Chop", "Slash", "Accurate"], ["Slash", "Slash", "Aggressive"], ["Block", "Slash", "Defensive"]]);
  assert.deepEqual(formulas(33718), ["melee_slash", "melee_slash", "melee_slash"]);
});

test("the Infernal tecpatl pokes with stab, slashes, pounds with crush and blocks with slash", () => {
  assert.equal(getWeaponCategory(33243), "multi_melee");
  assert.deepEqual(styles(33243), [["Poke", "Stab", "Accurate"], ["Slash", "Slash", "Aggressive"], ["Pound", "Crush", "Aggressive"], ["Block", "Slash", "Defensive"]]);
  assert.deepEqual(formulas(33243), ["melee_stab", "melee_slash", "melee_crush", "melee_slash"]);
});
