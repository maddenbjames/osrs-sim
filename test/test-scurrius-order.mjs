// Scurrius has a place of his own in the encounter picker (registry.js sorts by `order`, equal ones by their
// directory's name): no other encounter's encounter.js exports the same order. Read as text, no browser.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";

const orderOf = (directory) => {
  const path = `client/encounters/${directory}/encounter.js`;
  if (!existsSync(path)) return undefined;
  return readFileSync(path, "utf8").match(/^export const order = (\d+);/m)?.[1];
};
const scurrius = orderOf("scurrius");
assert.ok(scurrius !== undefined, "Scurrius exports an order");
const sharing = readdirSync("client/encounters").filter((directory) => directory !== "scurrius" && orderOf(directory) === scurrius);
assert.deepEqual(sharing, [], `order ${scurrius} is also ${sharing.join(", ")}'s`);
console.log(`ok: Scurrius's order ${scurrius} is his own`);
