// The keris and every keris partisan against kalphites and scabarites (WIKI: Keris, Keris partisan, Keris partisan
// of amascut): 33% more damage (15% for the partisan of amascut), a 1 in 51 chance of triple damage, and 33% more
// accuracy for the partisan of breaching. Only the partisan of the sun had them.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { selectPlayerAttackProfile, isKerisWeapon } = await import("../client/engine/playerAttack/profiles.js");

const profile = (weaponId, targetAttributes, extra = {}) =>
  selectPlayerAttackProfile({ weaponId, formulaStyle: "melee_stab", isSpecialAttack: false, targetAttributes, ...extra });
const ratio = (percent) => ({ numerator: percent, denominator: 100 });
// The stages a weapon's bonus adds to those of the same weapon against a target of no kind. A profile with no stage
// of a kind leaves the list out.
const maxHitStages = (found) => found.maxHit.stages ?? [];
const attackRollStages = (found) => found.hit.accuracy.attackRollStages ?? [];
const added = (weaponId, attributes, extra) => {
  const plain = profile(weaponId, [], extra);
  const against = profile(weaponId, attributes, extra);
  return {
    maxHit: maxHitStages(against).slice(maxHitStages(plain).length),
    accuracy: attackRollStages(against).slice(attackRollStages(plain).length),
    proc: against.hit.proc,
  };
};

const keris = [10581, 10582, 10583, 10584, 25979, 25981, 27287, 27291, 30891];
for (const weaponId of keris) {
  assert.ok(isKerisWeapon(weaponId));
  assert.equal(profile(weaponId, []).hit.proc, undefined, `${weaponId}: nothing against a target of no kind`);
  for (const kind of ["kalphite", "scabarite"]) {
    const bonus = added(weaponId, [kind]);
    assert.deepEqual(bonus.maxHit, [ratio(weaponId === 30891 ? 115 : 133)], `${weaponId} against a ${kind}: damage`);
    assert.deepEqual(bonus.accuracy, weaponId === 25981 ? [ratio(133)] : [], `${weaponId} against a ${kind}: accuracy`);
    assert.deepEqual(bonus.proc, { kind: "kerisCritical", chance: 1 / 51 }, `${weaponId} against a ${kind}: the critical hit`);
  }
  // A demon is neither.
  assert.deepEqual(added(weaponId, ["demon"]), { maxHit: [], accuracy: [], proc: undefined });
}
// The partisan of the sun inside the Tombs, against a target under a quarter of its Hitpoints: as before.
const low = { isTombsOfAmascut: true, targetCurrentHp: 10, targetMaxHp: 100 };
assert.deepEqual(attackRollStages(profile(27291, [], low)).slice(attackRollStages(profile(27291, [])).length), [ratio(125)]);
assert.deepEqual(attackRollStages(profile(25979, [], low)), attackRollStages(profile(25979, [])), "the sun's alone");
// Another spear has none of it.
assert.ok(!isKerisWeapon(11889));
assert.equal(profile(11889 /* Zamorakian hasta */, ["kalphite"]).hit.proc, undefined);
console.log("ok");
