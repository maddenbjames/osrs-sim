// Blood Moon armour's Bloodrager (WIKI: Blood Moon armour): with the whole set and the dual macuahuitl, a successful
// hit has a 33% chance of the next attack coming a tick sooner; "a value 0-99 inclusive is rolled, and the set effect
// triggers if the result is 32 or below. If both hits are successful, it rolls twice and takes the lower".
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, boss, meleeGear } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const { getBloodragerAttackSpeed, wearsBloodMoonSet } = await import("../client/engine/bloodMoonSet.js");

const set = { head: 29028, body: 29022, legs: 29025, weapon: 28997 };
const wearer = (equipment = set) => ({ equipment });
const rolls = (...values) => {
  const left = [...values];
  return () => {
    assert.ok(left.length > 0, "no more rolls are drawn");
    return left.shift();
  };
};

assert.ok(wearsBloodMoonSet(set));
assert.ok(wearsBloodMoonSet({ head: 29073, body: 29067, legs: 29070, weapon: 29850 }), "broken pieces count");
for (const slot of Object.keys(set)) assert.ok(!wearsBloodMoonSet({ ...set, [slot]: undefined }), `not without the ${slot}`);

// One hit landed: one roll, 32 or below.
assert.equal(getBloodragerAttackSpeed(wearer(), "melee_slash", 4, 1, rolls(0.3299)), 3);
assert.equal(getBloodragerAttackSpeed(wearer(), "melee_slash", 4, 1, rolls(0.33)), 4);
// Both landed: the lower of two.
assert.equal(getBloodragerAttackSpeed(wearer(), "melee_slash", 4, 2, rolls(0.9, 0.1)), 3);
assert.equal(getBloodragerAttackSpeed(wearer(), "melee_slash", 4, 2, rolls(0.1, 0.9)), 3);
assert.equal(getBloodragerAttackSpeed(wearer(), "melee_slash", 4, 2, rolls(0.5, 0.33)), 4);
// A miss, another style or a piece short: the weapon's own speed, and no roll.
assert.equal(getBloodragerAttackSpeed(wearer(), "melee_slash", 4, 0, rolls()), 4);
assert.equal(getBloodragerAttackSpeed(wearer(), "ranged", 4, 2, rolls()), 4);
assert.equal(getBloodragerAttackSpeed(wearer({ ...set, head: 10828 }), "melee_slash", 4, 2, rolls()), 4);

// In a fight: the ticks between one attack and the next. Yama stands as a training dummy.
const dummy = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
async function delays(equipment, protectedTarget = false) {
  const found = [];
  let last;
  await runScenario(
    { name: "blood-moon", kind: "yama_p3", seed: 23, ticks: 400, mechanics: dummy, inventory: [], equipment, script: (tick, api) => tick % 40 === 1 && boss(api) && attack(api, boss(api).id) },
    {
      onTick(tick, engine) {
        if (tick === 1 && protectedTarget) {
          engine.encounterRules = { ...engine.encounterRules, isPlayerAttackProtected: () => true };
        }
        const next = engine.combatSystem.getNextAttackTick(engine.player().id);
        if (next !== undefined && next !== last) {
          if (last !== undefined) found.push(next - last);
          last = next;
        }
      },
    },
  );
  return found;
}
const worn = { ...meleeGear.equipment, ...set, shield: undefined };
const inSet = await delays(worn);
assert.ok(inSet.length >= 60, `${inSet.length} attacks`);
assert.deepEqual([...new Set(inSet)].sort(), [3, 4], "attacks come 3 or 4 ticks apart");
const sooner = inSet.filter((delay) => delay === 3).length / inSet.length;
assert.ok(sooner > 0.02 && sooner < 0.5, `${(100 * sooner).toFixed(1)}% of attacks came a tick sooner`);
const partSet = await delays({ ...worn, head: meleeGear.equipment.head });
assert.deepEqual([...new Set(partSet)], [4], "without the helm every attack is 4 ticks after the last");
const protectedDelays = await delays(worn, true);
assert.ok(protectedDelays.length >= 60);
assert.deepEqual([...new Set(protectedDelays)], [4], "a protected target gives no Bloodrager speedup");
console.log("ok");
