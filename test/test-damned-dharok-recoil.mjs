// Dharok's set with the Amulet of the Damned (WIKI: Dharok the Wretched's equipment): "a 25% chance per hit of
// recoiling 15% of the damage taken", rounded down, beside the ring of recoil's and Vengeance's.
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { meleeGear } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const { rollDharokRecoil } = await import("../client/engine/barrowsSets.js");

const set = { head: 4716, weapon: 4718, body: 4720, legs: 4722 };
const wearer = (equipment) => ({ equipment });
const never = () => assert.fail("no roll is drawn without the set and the amulet");
assert.equal(rollDharokRecoil(wearer({ ...set, amulet: 12851 }), 40, () => 0.2499), 6);
assert.equal(rollDharokRecoil(wearer({ ...set, amulet: 12853 }), 47, () => 0), 7, "rounded down; the used amulet counts");
assert.equal(rollDharokRecoil(wearer({ ...set, amulet: 12851 }), 40, () => 0.25), 0, "three quarters of hits send nothing");
assert.equal(rollDharokRecoil(wearer({ ...set, amulet: 12851 }), 6, () => 0), 0, "15% of 6 rounds down to nothing");
assert.equal(rollDharokRecoil(wearer({ ...set, amulet: 12851 }), 0, never), 0);
assert.equal(rollDharokRecoil(wearer(set), 40, never), 0, "not without the amulet");
assert.equal(rollDharokRecoil(wearer({ ...set, head: 10828, amulet: 12851 }), 40, never), 0, "not with three pieces");
assert.equal(rollDharokRecoil(wearer({ head: 4880, weapon: 4886, body: 4892, legs: 4898, amulet: 12851 }), 40, () => 0), 6, "degraded pieces count");

// In a fight: Yama's hits on a player who does nothing. What comes back on the tick of a hit is 15% of it, and it
// comes back for about a quarter of them.
async function fight(equipment) {
  const taken = [];
  await runScenario(
    { name: "dharok-recoil", kind: "yama_p3", seed: 23, ticks: 400, inventory: [], equipment, script: () => {} },
    {
      onTick(tick, engine) {
        const player = engine.player();
        const hits = engine.damageHistory.filter((hit) => hit.tick === tick);
        for (const hit of hits.filter((hit) => hit.targetId === "player" && hit.effectiveDamage > 0)) {
          taken.push({ damage: hit.effectiveDamage, back: hits.filter((other) => other.targetId !== "player").map((other) => other.effectiveDamage) });
        }
        // Kept alive, and at full Hitpoints.
        player.vitals.hp = player.vitals.maxHp;
        player.stats.hitpoints.current = player.vitals.maxHp;
      },
    },
  );
  return taken;
}
const worn = { ...meleeGear.equipment, ...set, shield: undefined, ring: undefined };
const damned = await fight({ ...worn, amulet: 12851 });
const large = damned.filter((hit) => hit.damage >= 7);
assert.ok(large.length >= 20, `${large.length} hits of 7 or more taken`);
const recoiled = large.filter((hit) => hit.back.length > 0);
assert.ok(recoiled.length >= 2 && recoiled.length <= large.length / 2, `${recoiled.length} of ${large.length} hits sent damage back`);
for (const hit of recoiled) {
  assert.ok(hit.back.every((back) => damned.some((other) => Math.floor((other.damage * 15) / 100) === back)), `what came back for ${hit.damage}: ${hit.back}`);
}
const plain = await fight(worn);
assert.ok(plain.length >= 20 && plain.every((hit) => hit.back.length === 0), "nothing comes back without the amulet");
console.log("ok");
