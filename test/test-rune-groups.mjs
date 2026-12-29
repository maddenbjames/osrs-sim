// Every rune the engine knows (client/engine/spells.js) is offered by the rune pouch's picker: its groups
// (application.js, RUNE_GROUPS) name each of them once. The astral rune was in the engine's table and the setup's
// inventory catalog, but not in the pouch's groups.
import assert from "node:assert/strict";
import fs from "node:fs";
import { RUNE_ITEM_IDS, COMBINATION_RUNE_ITEM_IDS } from "../client/engine/spells.js";

const app = fs.readFileSync(new URL("../client/assets/application.js", import.meta.url), "utf8");
const start = app.indexOf("var RUNE_GROUPS = [");
const block = app.slice(start, app.indexOf("\n];", start));
const named = [...block.matchAll(/(COMBINATION_RUNE_ITEM_IDS|RUNE_ITEM_IDS)\.([a-z]+)/g)].map(([, table, key]) => `${table}.${key}`);
const known = [...Object.keys(RUNE_ITEM_IDS).map((key) => `RUNE_ITEM_IDS.${key}`), ...Object.keys(COMBINATION_RUNE_ITEM_IDS).map((key) => `COMBINATION_RUNE_ITEM_IDS.${key}`)];
assert.deepEqual([...named].sort(), [...known].sort(), "each rune the engine knows, once");
assert.ok(named.includes("RUNE_ITEM_IDS.astral"));
console.log(`Rune pouch groups: all ${known.length} runes the engine knows.`);
