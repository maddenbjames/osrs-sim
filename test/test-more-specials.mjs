// Special attacks the sim-wide review of the wiki found missing: Weaken (Arclight, Darklight), Hammer Blow (Granite
// hammer), Sunder (Barrelchest anchor), Powershot (Magic longbow, Magic comp bow), Duality (Dragon knife), and the
// karambwan-poisoned Dragon spear's Shove.
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, boss, meleeGear, special as toggleSpecial } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const { getSpecialAttackDefinition } = await import("../client/data/specialAttackDefinitions.js");
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");
const { applySpecialAttackEffects } = await import("../client/engine/specialAttacks.js");

const product = (stages) => (stages ?? []).reduce((total, { numerator, denominator }) => total * (numerator / denominator), 1);
const profile = (weaponId, formulaStyle, extra) =>
  selectPlayerAttackProfile({ weaponId, formulaStyle, isSpecialAttack: true, resources: { kind: "none" }, targetSize: 1, targetAttributes: [], ...extra });
const npc = (levels, attributes = []) => ({ debuffs: {}, formulaStats: { levels, attributes } });

{
  // WIKI (Arclight, Darklight): 50%, against stab defence; Attack, Strength and Defence lose 5% of the level + 1,
  // 10% + 1 on a demon, and again by as much on a second hit.
  for (const id of [19675, 6746]) {
    const weaken = getSpecialAttackDefinition(id);
    assert.equal(weaken.energyCost, 50);
    assert.equal(weaken.defenceStyle, "melee_stab");
    assert.equal(profile(id, "melee_slash").kind, "singleHit");
    const demon = npc({ attack: 200, strength: 150, defence: 100 }, ["demon"]);
    applySpecialAttackEffects({}, demon, 10, weaken.postHitEffects, 1, "on-hit");
    assert.deepEqual(demon.debuffs, { attackDrain: 21, strengthDrain: 16, defenceDrain: 11 });
    applySpecialAttackEffects({}, demon, 10, weaken.postHitEffects, 2, "on-hit");
    assert.deepEqual(demon.debuffs, { attackDrain: 42, strengthDrain: 32, defenceDrain: 22 }, "of the base level, added");
    const other = npc({ attack: 200, strength: 150, defence: 100 });
    applySpecialAttackEffects({}, other, 10, weaken.postHitEffects, 1, "on-hit");
    assert.deepEqual(other.debuffs, { attackDrain: 11, strengthDrain: 8, defenceDrain: 6 });
  }
  // Emberlight's own share of a demon's levels is as it was: 15%.
  const demon = npc({ attack: 200, strength: 150, defence: 100 }, ["demon"]);
  applySpecialAttackEffects({}, demon, 10, getSpecialAttackDefinition(29589).postHitEffects, 1, "on-hit");
  assert.deepEqual(demon.debuffs, { attackDrain: 31, strengthDrain: 23, defenceDrain: 16 });
}
{
  // WIKI (Granite hammer): 60%, 50% more accuracy, 5 damage over the roll and on a miss.
  assert.equal(getSpecialAttackDefinition(21742).energyCost, 60);
  const blow = profile(21742, "melee_crush");
  assert.equal(blow.kind, "singleHit");
  assert.equal(product(blow.hit.accuracy.attackRollStages), 1.5);
  assert.deepEqual(blow.hit.proc, { kind: "bonusBolt", chancePercent: 100, bonus: 5 });
  // What it has against golems stays (WIKI: Granite hammer, 30% more accuracy and damage).
  const golem = profile(21742, "melee_crush", { targetAttributes: ["golem"] });
  assert.ok(product(golem.maxHit.stages) > 1 && product(golem.hit.accuracy.attackRollStages) > 1.5);
}
{
  // WIKI (Barrelchest anchor): 50%, doubled accuracy, 10% more max hit; a tenth of the damage rolled off Defence,
  // then Attack, Ranged and Magic as each is used up.
  const sunder = getSpecialAttackDefinition(10887);
  assert.equal(sunder.energyCost, 50);
  const hit = profile(10887, "melee_crush");
  assert.equal(product(hit.hit.accuracy.attackRollStages), 2);
  assert.equal(product(hit.maxHit.stages), 1.1);
  const target = npc({ attack: 50, strength: 50, defence: 5, ranged: 1, magic: 40 });
  applySpecialAttackEffects({}, target, 30, sunder.postHitEffects, 1, "on-hit", 47);
  assert.deepEqual(target.debuffs, { defenceDrain: 4 }, "a tenth of the 47 rolled, not of the 30 dealt");
  applySpecialAttackEffects({}, target, 60, sunder.postHitEffects, 2, "on-hit", 60);
  assert.deepEqual(target.debuffs, { defenceDrain: 4, attackDrain: 6 }, "Defence on 1: Attack next");
  applySpecialAttackEffects({}, target, 9, sunder.postHitEffects, 3, "on-hit", 9);
  assert.deepEqual(target.debuffs, { defenceDrain: 4, attackDrain: 6 }, "a tenth of 9 is nothing");
  target.debuffs.attackDrain = 49;
  applySpecialAttackEffects({}, target, 20, sunder.postHitEffects, 4, "on-hit", 20);
  assert.deepEqual(target.debuffs, { defenceDrain: 4, attackDrain: 49, magicDrain: 2 }, "Ranged is on 1 already: Magic");
}
{
  // WIKI (Magic longbow): 35%, guaranteed to hit, floor(0.5 + (Ranged + 10) x (ammunition's strength + 64) / 640).
  for (const id of [859, 10284]) {
    assert.equal(getSpecialAttackDefinition(id).energyCost, 35);
    const shot = profile(id, "ranged", { playerRangedLevel: 112, ammoRangedStrength: 55, resources: { kind: "ammo", ammoId: 9144 } });
    assert.equal(shot.kind, "singleHit");
    assert.equal(shot.hit.accuracy.kind, "guaranteed");
    assert.deepEqual(shot.maxHit, { kind: "fixed", maxHit: Math.floor(0.5 + (122 * 119) / 640) });
  }
}
{
  // WIKI (Dragon knife): 25%, two knives with their own rolls and no boost.
  for (const id of [22804, 22806, 22808, 22810]) {
    assert.equal(getSpecialAttackDefinition(id).energyCost, 25);
    const duality = profile(id, "ranged");
    assert.equal(duality.kind, "independentMultiHit");
    assert.equal(duality.maximumFractions.length, 2);
    assert.equal(product(duality.accuracy.attackRollStages), 1);
    assert.equal(duality.maxHit.kind, "base");
  }
}
// WIKI (Dragon spear): the karambwan-poisoned spear is a version of the same weapon.
assert.deepEqual(getSpecialAttackDefinition(3176), getSpecialAttackDefinition(1249));

// In a fight, Yama standing as a training dummy: the special is made, uses its energy, and hits as its profile says.
const dummy = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
// One special attack with `weapon`: the energy it used and what it took off Yama.
async function fight(weapon, seed) {
  const result = { used: 0, damage: 0, maxHit: 0 };
  let energy;
  let hp;
  await runScenario(
    {
      name: "more-specials", kind: "yama_p3", seed, ticks: 12, mechanics: dummy, inventory: [],
      equipment: { ...meleeGear.equipment, weapon, shield: undefined },
      script: (tick, api) => {
        if (tick === 1) toggleSpecial(api);
        if (tick === 1) attack(api, boss(api).id);
      },
    },
    {
      onTick(tick, engine) {
        if (tick === 1) result.maxHit = engine.getAdjustedTheoreticalDps().baseMaxHit;
        const now = engine.player().specialAttack.energy;
        const yama = engine.worldState.getNpcs().find((actor) => actor.vitals);
        if (energy !== undefined && now < energy && result.used === 0) {
          result.used = energy - now;
          result.usedOn = tick;
        }
        // The special's hit lands on the tick it is made or the next; the weapon's next attack is later than that.
        if (result.usedOn !== undefined && tick <= result.usedOn + 1) result.damage += hp - yama.vitals.hp;
        energy = now;
        hp = yama.vitals.hp;
      },
    },
  );
  return result;
}
{
  // Hammer Blow: 60% of the energy, and never under 5 damage, hit or miss.
  const blows = [];
  for (let seed = 1; seed <= 12; seed += 1) blows.push(await fight(21742, seed));
  for (const blow of blows) {
    assert.equal(blow.used, 60);
    assert.ok(blow.damage >= 5 && blow.damage <= blow.maxHit + 5, `a Hammer Blow of ${blow.damage} with a max hit of ${blow.maxHit}`);
  }
  assert.ok(blows.some((blow) => blow.damage > 5), "some land for more than the 5");
}
{
  // Sunder: 50% of the energy, up to 11/10 of the max hit.
  const sunders = [];
  for (let seed = 1; seed <= 20; seed += 1) sunders.push(await fight(10887, seed));
  for (const sunder of sunders) {
    assert.equal(sunder.used, 50);
    assert.ok(sunder.damage <= Math.floor((sunder.maxHit * 11) / 10));
  }
  assert.ok(sunders.some((sunder) => sunder.damage > 0));
}
console.log("ok");
