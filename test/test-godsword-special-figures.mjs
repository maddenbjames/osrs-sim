// The godsword specials' accuracy and their max hit's two rounded stages, and the Abyssal tentacle's accuracy
// (client/engine/playerAttack/profiles.js).
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");

const special = (weaponId) =>
  selectPlayerAttackProfile({ weaponId, formulaStyle: "melee_slash", isSpecialAttack: true, targetAttributes: [], targetSize: 1 });
const stages = (weaponId) => special(weaponId).maxHit.stages ?? [];
// A max hit through the stages, each rounded down (plan.js, applyRatioStages).
const through = (maxHit, list) => list.reduce((amount, { numerator, denominator }) => Math.floor((amount * numerator) / denominator), maxHit);
const attackRoll = (weaponId) => special(weaponId).hit.accuracy.attackRollStages;
const DOUBLE = [{ numerator: 2, denominator: 1 }];

// WIKI (Godsword): "doubling effective accuracy" for all four.
for (const godsword of [11802, 20368, 11804, 20370, 11806, 20372, 11808, 20374]) assert.deepEqual(attackRoll(godsword), DOUBLE, String(godsword));

// WIKI (Armadyl godsword): 1.1 rounded down, then 1.25. One multiplication by 1.375 gives 67 from 49.
for (const armadyl of [11802, 20368]) {
  assert.equal(through(49, stages(armadyl)), 66);
  assert.equal(through(45, stages(armadyl)), 61);
  assert.equal(through(42, stages(armadyl)), 57);
}
// WIKI (Bandos godsword): 1.1 rounded down, then 1.1 again. One multiplication by 1.21 gives 54 from 45.
for (const bandos of [11804, 20370]) {
  assert.equal(through(45, stages(bandos)), 53);
  assert.equal(through(49, stages(bandos)), 58);
  assert.equal(through(50, stages(bandos)), 60);
}
// The Saradomin and Zamorak godswords: the tenth alone.
for (const godsword of [11806, 20372, 11808, 20374]) assert.equal(through(45, stages(godsword)), 49);

// WIKI (Special attacks): the Abyssal tentacle's Binding Tentacle has the whip's 25% more accuracy, and no more damage.
for (const tentacle of [12006, 26484]) {
  assert.deepEqual(attackRoll(tentacle), [{ numerator: 5, denominator: 4 }], String(tentacle));
  assert.deepEqual(attackRoll(tentacle), attackRoll(4151));
  assert.equal(special(tentacle).maxHit.kind, "base");
}

console.log("ok: godsword and tentacle special figures");
