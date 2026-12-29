// Guthan's set, Infestation (WIKI: Guthan the Infested's equipment): "Successful attacks have a 25% chance of
// healing the wielder an amount of Hitpoints equal to the damage dealt", and with the amulet of the damned the
// player may "heal 10 above their base Hitpoints level".
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, boss, meleeGear } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const { rollGuthanHeal, wearsGuthanSet, getGuthanOverheal } = await import("../client/engine/barrowsSets.js");

const set = { head: 4724, weapon: 4726, body: 4728, legs: 4730 };
const wearer = (hp, equipment = set) => ({ equipment, vitals: { hp, maxHp: 99 } });
const never = () => assert.fail("no roll is drawn for a hit that cannot heal");

// Switch gear after launch. Infestation uses the launch setup and only the damage that reached the target.
const { CombatSystem } = await import("../client/engine/CombatSystem.js");
function impact(hp, flatArmour, roll) {
  const player = { ...wearer(50, {}), kind: "player", id: "player", alive: true, stats: { hitpoints: { current: 50 } } };
  const npc = { kind: "npc", id: "npc", position: [1, 1], alive: true, vitals: { hp, maxHp: hp }, formulaStats: { defensive: { flatArmour } } };
  const combat = new CombatSystem();
  combat.random = roll;
  combat.applyHit({ tick: 1, actors: new Map([[player.id, player], [npc.id, npc]]), pendingHits: [] }, player, npc, {
    rolledDamage: 20, accuracySucceeded: true, style: "melee", equipmentHitEffects: { guthanOverheal: getGuthanOverheal(set) },
  }, { events: { emit() {}, setCurrentTick() {} } });
  assert.equal(player.stats.hitpoints.current, player.vitals.hp);
  return player.vitals.hp - 50;
}
assert.equal(impact(1, 0, () => 0), 1, "overkill heals only the last hitpoint");
assert.equal(impact(50, 20, never), 0, "fully absorbed hits cannot heal");
assert.equal(impact(50, 8, () => 0), 12, "armour reduces healing");

assert.ok(wearsGuthanSet(set));
assert.ok(wearsGuthanSet({ head: 4907, weapon: 4910, body: 4918, legs: 4923 }), "degraded pieces count");
for (const slot of Object.keys(set)) assert.ok(!wearsGuthanSet({ ...set, [slot]: undefined }), `not without the ${slot}`);

// A quarter of landed melee hits heal the damage dealt, up to the Hitpoints level.
assert.equal(rollGuthanHeal(wearer(50), "melee", 20, () => 0.2499), 70);
assert.equal(rollGuthanHeal(wearer(50), "melee", 20, () => 0.25), null);
assert.equal(rollGuthanHeal(wearer(90), "melee", 20, () => 0), 99);
assert.equal(rollGuthanHeal(wearer(50), "melee", 0, never), null, "a hit of nothing");
assert.equal(rollGuthanHeal(wearer(50), "range", 20, never), null, "melee only");
assert.equal(rollGuthanHeal(wearer(50, { ...set, legs: 4087 }), "melee", 20, never), null, "the full set only");
// With the amulet of the damned: 10 over the level. A player over that already loses nothing.
assert.equal(rollGuthanHeal(wearer(95, { ...set, amulet: 12851 }), "melee", 20, () => 0), 109);
assert.equal(rollGuthanHeal(wearer(95, { ...set, amulet: 12853 }), "melee", 9, () => 0), 104);
assert.equal(rollGuthanHeal(wearer(115, { ...set, amulet: 12851 }), "melee", 20, () => 0), 115);
assert.equal(rollGuthanHeal(wearer(105), "melee", 20, () => 0), 105);

// In a fight, held at 1 Hitpoint before each tick: every heal is the damage of a hit made that tick, and about a
// quarter of the hits heal. Yama stands as a training dummy.
const dummy = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
async function fight(equipment) {
  const heals = [];
  let hits = 0;
  let before;
  let pending = [];
  await runScenario(
    { name: "guthan", kind: "yama_p3", seed: 19, ticks: 600, mechanics: dummy, inventory: [], equipment, script: (tick, api) => tick % 50 === 1 && boss(api) && attack(api, boss(api).id) },
    {
      onTick(tick, engine) {
        const player = engine.player();
        const yama = engine.worldState.getNpcs().find((npc) => npc.vitals);
        // Only while Yama stands: the fight's end is not a heal.
        if (!yama || yama.vitals.hp <= 0 || engine.getEncounterOutcome().phase !== "active") return;
        // Not the first tick's fall from full Hitpoints, nor the 1 that Hitpoints restore by themselves.
        if (tick > 1 && player.vitals.hp > 2) heals.push(player.vitals.hp - 1);
        player.vitals.hp = 1;
        player.stats.hitpoints.current = 1;
        if (before !== undefined && yama.vitals.hp < before) {
          hits++;
          pending.push(before - yama.vitals.hp);
        }
        before = yama.vitals.hp;
      },
    },
  );
  return { heals, hits, dealt: pending };
}
const worn = { ...meleeGear.equipment, ...set, shield: undefined };
const guthan = await fight(worn);
assert.ok(guthan.hits >= 20, `${guthan.hits} hits landed`);
assert.ok(guthan.heals.length >= 2 && guthan.heals.length <= guthan.hits / 2, `${guthan.heals.length} heals of ${guthan.hits} hits`);
for (const heal of guthan.heals) assert.ok(guthan.dealt.includes(heal), `a heal of ${heal} is the damage of a hit`);
const three = await fight({ ...worn, head: meleeGear.equipment.head });
assert.equal(three.heals.length, 0, "three pieces heal nothing");
console.log("ok");
