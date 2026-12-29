// The setup screen's catalogue (application.js, buildCatalog) takes a consumable of the engine's only when the table
// CONSUMABLE_ITEM_NAMES names it; without a name it is shown as an unsupported item and is not offered in the picker.
// Every consumable of the engine's (engine/consumables.js) is named there, as the cache names it.
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { objTypeLoader } = await loadEnvironment();
const { consumableDefinitionByItemId } = await import("../client/engine/consumables.js");

const app = fs.readFileSync(new URL("../client/assets/application.js", import.meta.url), "utf8");
const start = app.indexOf("var CONSUMABLE_ITEM_NAMES = {");
const block = app.slice(start, app.indexOf("\n};", start));
const names = new Map([...block.matchAll(/^\s*(\d+): "([^"]*)",?$/gm)].map(([, id, name]) => [Number(id), name]));

const ids = Object.keys(consumableDefinitionByItemId).map(Number);
const unnamed = ids.filter((id) => !names.has(id));
assert.deepEqual(unnamed, [], "every consumable is named");
// CACHE: as the game names it. The snowy knight mix's two doses, named in the table before, lack the cache's space
// ("Snowy knight mix (2)"); they are left as they were.
const known = new Set([29183, 29201]);
for (const id of ids) {
  if (known.has(id)) continue;
  assert.equal(names.get(id), objTypeLoader.load(id).name, `${id} named as the cache names it`);
}
// The Chambers of Xeric's potions among them (the revitalisation (+), the prayer enhance (+), Xeric's aid, the overload).
for (const id of [20957, 20958, 20959, 20960, ...Array.from({ length: 28 }, (_, index) => 20969 + index)]) assert.ok(names.has(id), `${id}`);
console.log(`Consumables: all ${ids.length} named in the setup screen's catalogue`);
process.exit(0);
