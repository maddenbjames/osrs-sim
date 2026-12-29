// The elemental spells' max hits by Magic level (WIKI: Wind Strike to Fire Surge, each infobox's "damage"), Chaos
// gauntlets on the bolts (WIKI: Chaos gauntlets, +3), and a spell of another book refused (WIKI: Spellbook), in
// client/engine/playerAttack/plan.js and client/engine/attackResources.js.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { getStandardSpellMaxHit } = await import("../client/engine/playerAttack/plan.js");
const { resolveAttackResources } = await import("../client/engine/attackResources.js");
const { combatSpells } = await import("../client/data/combatSpells.js");

const spell = (name) => combatSpells.find((candidate) => candidate.name === name);
const maxAt = (name, level, hands) => getStandardSpellMaxHit(spell(name), level, hands);

// Each infobox lists the max hits from the spell's own level up.
const wiki = {
  "Wind Strike": [[1, 2], [5, 4], [9, 6], [13, 8]],
  "Water Strike": [[5, 4], [9, 6], [13, 8]],
  "Earth Strike": [[9, 6], [13, 8]],
  "Fire Strike": [[13, 8]],
  "Wind Bolt": [[17, 9], [23, 10], [29, 11], [35, 12]],
  "Water Bolt": [[23, 10], [29, 11], [35, 12]],
  "Earth Bolt": [[29, 11], [35, 12]],
  "Wind Blast": [[41, 13], [47, 14], [53, 15], [59, 16]],
  "Water Blast": [[47, 14], [53, 15], [59, 16]],
  "Earth Blast": [[53, 15], [59, 16]],
  "Wind Wave": [[62, 17], [65, 18], [70, 19], [75, 20]],
  "Water Wave": [[65, 18], [70, 19], [75, 20]],
  "Earth Wave": [[70, 19], [75, 20]],
  "Wind Surge": [[81, 21], [85, 22], [90, 23], [95, 24]],
  "Water Surge": [[85, 22], [90, 23], [95, 24]],
  "Earth Surge": [[90, 23], [95, 24]],
  "Fire Surge": [[95, 24]],
};
for (const [name, steps] of Object.entries(wiki)) {
  for (const [level, max] of steps) {
    assert.equal(maxAt(name, level), max, `${name} at ${level}`);
  }
  assert.equal(maxAt(name, 99), steps.at(-1)[1], `${name} at 99`);
}
// One below a step is the step before: Wind Surge at 84 is 21, at 89 is 22.
assert.equal(maxAt("Wind Surge", 84), 21);
assert.equal(maxAt("Wind Surge", 89), 22);
// Not elemental: unchanged.
assert.equal(maxAt("Iban Blast", 50), 25);
assert.equal(maxAt("Saradomin Strike", 60), 20);
// Chaos gauntlets (777): bolts only.
assert.equal(maxAt("Fire Bolt", 99, 777), 15);
assert.equal(maxAt("Wind Bolt", 17, 777), 12);
assert.equal(maxAt("Fire Blast", 99, 777), 16);

// A spell of another book: refused; of the player's book: cast.
const setup = (spellbook, manualCastSpell) => ({
  weaponId: 21006, equipment: { weapon: 21006 }, inventory: [{ id: 556, quantity: 100 }, { id: 558, quantity: 100 }], formulaStyle: "magic",
  supplies: { spellbook, runePouch: null }, magicLevel: 99, manualCastSpell, activeSpell: null,
});
assert.equal(resolveAttackResources(setup("ancient", "Wind Strike")).kind, "unavailable");
assert.equal(resolveAttackResources(setup("standard", "Wind Strike")).kind, "spell");
console.log("ok");
