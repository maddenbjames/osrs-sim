// The Lunar spellbook's grid: the whole book in level order (WIKI: Lunar spellbook, 46 spells), offered in the setup
// picker like the other books, Vengeance cast from it, and four icons a spell in the asset manifest.
import assert from "node:assert/strict";
import fs from "node:fs";

const grid = fs.readFileSync(new URL("../client/assets/Grid.js", import.meta.url), "utf8");
const start = grid.indexOf("var LUNAR_GRID = [");
const block = grid.slice(start, grid.indexOf("];", start));
const spells = [...block.matchAll(/IPe\("([a-z_0-9]+)", "([^"]+)", "([a-z]+)", (\d+|getRequiredMagicLevel\("[A-Za-z ]+"\))/g)].map(([, icon, label, category, level]) => ({
  icon,
  label,
  category,
  level: level.startsWith("get") ? { "Vengeance": 94, "Spellbook Swap": 96 }[label] : Number(level),
}));
assert.equal(spells.length, 46, "the whole book");
assert.match(grid, /iconDir: FPe\(\) \+ "\/lunar_spell",\s*grid: LUNAR_GRID,\s*available: true,/);

// In level order, as the other books' grids.
assert.deepEqual(spells.map((spell) => spell.level), [...spells.map((spell) => spell.level)].sort((a, b) => a - b));

// Vengeance: combat, supported (its runes and level from the engine), and its click casts it.
const vengeance = spells.find((spell) => spell.label === "Vengeance");
assert.deepEqual(vengeance, { icon: "vengeance", label: "Vengeance", category: "combat", level: 94 });
assert.match(block, /IPe\("vengeance", "Vengeance", "combat", getRequiredMagicLevel\("Vengeance"\), getSpellRuneTypes\("Vengeance"\), true\)/);
assert.match(grid, /"Vengeance" === fS\.label\) \{\s*vengeanceCastRef\.current\?\.\(\);/);
assert.match(grid, /handleVengeanceCast: \(\) => \{[\s\S]{0,200}injectAction\(\{ type: "castVengeance" \}\)/);

// Greyed on its cooldown (WIKI: "the spell icon will be greyed out if the spell is on cooldown"): the tab's rune context
// carries the engine's cooldown, and the check that lights an icon (and lets a click cast) refuses while it runs.
assert.match(grid, /vengeanceCooldownTicks: simulationState\.combatTimers\?\.vengeanceCooldownTicks \?\? 0,/);
assert.match(grid, /function OPe\(ez, eA\) \{\s*\/\/[^\n]*\n\s*if \(ez\.label === "Vengeance" && eA\?\.vengeanceCooldownTicks > 0\) \{\s*return false;/);

// Spellbook Swap: supported likewise, with its menu of the three books (client/engine/spellbookSwap.js).
assert.deepEqual(spells.find((spell) => spell.label === "Spellbook Swap"), { icon: "spellbook_swap", label: "Spellbook Swap", category: "utility", level: 96 });
assert.match(block, /IPe\("spellbook_swap", "Spellbook Swap", "utility", getRequiredMagicLevel\("Spellbook Swap"\), getSpellRuneTypes\("Spellbook Swap"\), true\)/);
assert.match(grid, /handleSpellbookSwapCast: \(spellbook\) => \{[\s\S]{0,200}injectAction\(\{ type: "castSpellbookSwap", spellbook \}\)/);

// Four icons each, from the manifest (npm run assets fetches them).
const manifest = new Set(JSON.parse(fs.readFileSync(new URL("../tools/assets/manifest.json", import.meta.url), "utf8")).files.map((file) => file.path));
for (const { icon } of spells) {
  for (const suffix of ["", "_resized", "_disabled", "_disabled_resized"]) {
    const path = `assets/ui/packs/pack-vanilla/spells/lunar_spell/${icon}${suffix}.png`;
    assert.ok(manifest.has(path), path);
  }
}
console.log(`Lunar spellbook grid: ${spells.length} spells in level order, Vengeance cast from it, each with its four icons.`);
