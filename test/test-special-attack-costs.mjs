// Special attack energy as the wiki gives it (client/data/specialAttackDefinitions.js), the entries that were keyed
// to armour or to a weapon with no special, and the weapon copies that share their weapon's special
// (client/data/itemVariants.js).
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { getSpecialAttackDefinition, hasSpecialAttack } = await import("../client/data/specialAttackDefinitions.js");
const { getBaseItemId } = await import("../client/data/itemVariants.js");

// What launch.js spends: the entry's energyCost, or 50.
const cost = (itemId) => getSpecialAttackDefinition(itemId)?.energyCost ?? 50;

// WIKI (Special attacks, and each weapon's page).
for (const [itemId, energy] of [
  [1215, 25], [5698, 25], // Dragon dagger, Puncture
  [13265, 25], [13271, 25], // Abyssal dagger, Abyssal Puncture
  [4153, 60], [12848, 60], // Granite maul, Quick Smash
  [1377, 100], // Dragon battleaxe, Rampage
  [11061, 100], // Ancient mace, Favour of the War God
  [12809, 65], // Saradomin's blessed sword
  [22613, 25], // Vesta's longsword, Feint
  [22622, 35], // Statius's warhammer, Smash
  [22516, 35], // Dawnbringer, Pulsate
]) {
  assert.equal(cost(itemId), energy, String(itemId));
}
assert.equal(getSpecialAttackDefinition(22622).defenceStyle, "melee_crush", "Statius's warhammer smashes");

// No special: Vesta's and Statius's armour, and Verac's flail (WIKI: Verac's flail).
for (const itemId of [22616, 22619, 22625, 22631, 4755, 4982]) assert.equal(hasSpecialAttack(itemId), false, String(itemId));

// The (cr) and Last Man Standing copies are their weapon (WIKI: Special:Lookup of each id).
for (const [copyId, baseId] of [[28019, 1215], [28037, 1377], [28053, 21902], [20405, 4151], [20593, 11802], [33174, 26219], [33184, 29594]]) {
  assert.equal(getBaseItemId(copyId), baseId, String(copyId));
  assert.equal(hasSpecialAttack(copyId), hasSpecialAttack(baseId), String(copyId));
}

console.log("ok: special attack costs and copies");
