// Verac's set, Defiler (WIKI: Verac the Defiled's equipment): the guaranteed hit "includes monsters that make use
// of protection prayers". The Corrupted Hunllef stands for one: once it prays against melee, as it does after six
// melee hits at the latest, an attack in the set still hurts it a quarter of the time, and no other melee attack does.
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, meleeGear } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const set = { head: 4753, weapon: 4755, body: 4757, legs: 4759 };
async function fight(equipment) {
  const hurt = [];
  let before;
  let attacks = 0;
  await runScenario(
    { name: "verac-prayer", kind: "corrupted_hunllef", seed: 3, ticks: 500, inventory: [], equipment, script: (tick, api) => tick % 20 === 1 && attack(api, "corrupted-hunllef") },
    {
      onTick(tick, engine) {
        const player = engine.player();
        player.vitals.hp = player.vitals.maxHp;
        player.stats.hitpoints.current = player.vitals.maxHp;
        const hunllef = engine.worldState.getNpcs().find((npc) => npc.id === "corrupted-hunllef");
        if (!hunllef) return;
        const events = engine.getLastTickEvents();
        if (tick > 150) attacks += events.filter((event) => event.type === "hitsplat_spawned" && event.targetId === hunllef.id).length;
        if (tick > 150 && before !== undefined && hunllef.vitals.hp < before) hurt.push(before - hunllef.vitals.hp);
        before = hunllef.vitals.hp;
      },
    },
  );
  return { hurt, attacks };
}
const worn = { ...meleeGear.equipment, ...set, shield: undefined };
const verac = await fight(worn);
assert.ok(verac.attacks >= 40, `${verac.attacks} attacks on the praying Hunllef`);
assert.ok(verac.hurt.length >= 4 && verac.hurt.length <= verac.attacks / 2, `${verac.hurt.length} of ${verac.attacks} went through`);
assert.ok(verac.hurt.every((damage) => damage >= 1));
const three = await fight({ ...worn, head: meleeGear.equipment.head });
assert.ok(three.attacks >= 40, `${three.attacks} attacks without the helm`);
assert.deepEqual(three.hurt, [], "three pieces: the prayer stops every melee hit");
console.log("ok");
