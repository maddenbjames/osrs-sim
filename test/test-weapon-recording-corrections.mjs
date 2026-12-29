// Weapons as 46 Fractured Archive and Archive Guardian recordings show them (issue #369): the Ascension crossbows'
// bolt, and the special attacks of the Saradomin godsword (or), the Soulreaper axe (o) and Dinh's bulwarks.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";
import { getSpecialAttackDefinition } from "../client/data/specialAttackDefinitions.js";

const { rendering } = await loadEnvironment(); // the client uses web-root imports resolved by the harness loader
const shot = (weaponId, ammoId) => {
  const visual = rendering.FD(weaponId, ammoId, false);
  return [visual?.projectileId, visual?.projectileStartHeight, visual?.projectileEndHeight, visual?.projectileSlope, visual?.projectileStartDelay];
};
// The Ascension bolt: 4439 from 167 to 146, 32 client cycles after the left hand's shot (4,935 of 4,935).
for (const boltId of [34684, 34690, 34696]) assert.deepEqual(shot(34681, boltId), [4439, 167, 146, 5, 32], String(boltId));
// The onyx bolts were not recorded: the cache's name for theirs stays.
assert.equal(shot(34681, 34702)[0], 4438);

const special = (weaponId) => {
  const definition = getSpecialAttackDefinition(weaponId);
  return [definition?.animationId, definition?.graphicId];
};
// A version draws its own animation or graphic and keeps the rest of its base item's special.
assert.deepEqual(special(11806), [7640, 1209]); // Saradomin godsword
assert.deepEqual(special(20372), [7641, 1209]); // Saradomin godsword (or): 6 of 6
assert.deepEqual(special(28338), [10173, 2430]); // Soulreaper axe: not recorded, as it was
assert.deepEqual(special(33335), [10173, 4008]); // Soulreaper axe (o): 41 graphics in 40 specials
assert.deepEqual(special(21015), [7511, 1336]); // Dinh's bulwark: 3 of 3
assert.deepEqual(special(28682), [7511, 2623]); // Dinh's blazing bulwark: 7 of 7
assert.equal(getSpecialAttackDefinition(20372).energyCost, 50);
assert.equal(getSpecialAttackDefinition(28682).shieldBash, true);
assert.deepEqual(special(28688), [10656, getSpecialAttackDefinition(12926).graphicId]); // Blazing blowpipe, as before
console.log("weapon recording corrections: ok");
process.exit(0);
