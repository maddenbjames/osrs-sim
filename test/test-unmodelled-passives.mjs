// Three passive effects the engine did not have: the Colossal blade's max hit by the target's size (WIKI: Colossal
// blade), the Brimstone ring's chance to cut a tenth off the target's magic defence roll (WIKI: Brimstone ring), and
// the Hunter's spear's damage from Strength and the melee strength bonus (WIKI: Hunter's spear).
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, boss, item, magicGear, meleeGear, rangedGear } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");

const { planPlayerAttack, summarizePrimaryHitAccuracy } = await import("../client/engine/playerAttack/planPlayerAttack.js");
const dummy = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
// The damage preview of a setup, attacking Yama as a training dummy, and the engine's own stats of the worn items.
async function preview(setup, inspect) {
  let result;
  await runScenario(
    { name: "passives", kind: "yama_p3", seed: 5, ticks: 4, mechanics: dummy, inventory: [], ...setup, script: (tick, api) => tick === 1 && attack(api, boss(api).id) },
    {
      onTick(tick, engine) {
        if (tick !== 3) return;
        inspect?.(engine);
        const worn = Object.values(engine.player().equipment).filter((id) => id !== undefined);
        result = { ...engine.getAdjustedTheoreticalDps(), meleeStrength: worn.reduce((total, id) => total + (engine.lookupItemStats(id)?.meleeStrength ?? 0), 0) };
      },
    },
  );
  return result;
}
const chance = (attackRoll, defenceRoll) => (attackRoll > defenceRoll ? 1 - (defenceRoll + 2) / ((attackRoll + 1) * 2) : attackRoll / ((defenceRoll + 1) * 2));
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-12, `${message}: ${actual} against ${expected}`);

// The Colossal blade: twice the size, at most 10, on a blow only.
{
  const blade = (extra) => selectPlayerAttackProfile({ weaponId: 27021, formulaStyle: "melee_slash", isSpecialAttack: false, targetAttributes: [], ...extra });
  assert.equal(blade({ targetSize: 1 }).maxHitFlatBonus, 2);
  assert.equal(blade({ targetSize: 3 }).maxHitFlatBonus, 6);
  assert.equal(blade({ targetSize: 5 }).maxHitFlatBonus, 10);
  assert.equal(blade({ targetSize: 8 }).maxHitFlatBonus, 10);
  assert.equal(blade({}).maxHitFlatBonus, 2, "a target without a size is one tile");
  assert.equal(blade({ targetSize: 5, formulaStyle: "magic", resources: { kind: "spell", spellId: "Fire Surge" } }).maxHitFlatBonus, undefined);
  assert.equal(selectPlayerAttackProfile({ weaponId: 7158, formulaStyle: "melee_slash", targetSize: 5, targetAttributes: [] }).maxHitFlatBonus, undefined, "a Dragon 2h sword has none");
  // Yama is five tiles a side: 10 over what the formula gives.
  const swung = await preview({ equipment: { ...meleeGear.equipment, weapon: 27021, shield: undefined } });
  assert.equal(swung.maximumRolledDamagePerAttack, swung.baseMaxHit + 10);
}

// The Brimstone ring: a quarter of magic attacks roll against nine tenths of the defence roll.
{
  const plain = await preview({ equipment: { ...magicGear.equipment, ring: item.lightbearer } });
  // Compare identical targets so only the intended target's ring bonus can change the odds.
  const chances = [];
  const ringed = await preview({ equipment: { ...magicGear.equipment, ring: 22975 } }, (engine) => {
    const player = engine.player();
    const target = engine.worldState.getNpc(engine.getAttackTarget());
    for (const isPrimaryTarget of [true, false]) {
      const plan = planPlayerAttack({
        player, target, isPrimaryTarget, formulaStyle: "magic",
        resources: { kind: "none" },
        attackSpeedTicks: 5, // WIKI: Tumeken's shadow
        delivery: { style: "magic", attackKind: "magic", impactDelayTicks: 0 },
        application: { outgoingDamageMultiplier: 1, specialAttackDamageMultiplier: 1 },
        manualCast: false, isSpecialAttack: false,
      }, false, false);
      chances.push(summarizePrimaryHitAccuracy(plan, { hits: [] }).chance);
    }
  });
  near(chances[0], ringed.accuracy, "primary target gets the passive");
  near(chances[1], chance(ringed.baseAttackRoll, ringed.baseDefenceRoll), "secondary keeps full defence");
  near(plain.accuracy, chance(plain.baseAttackRoll, plain.baseDefenceRoll), "without the ring");
  // The ring's own +6 Magic attack is in the roll it reports.
  assert.ok(ringed.baseAttackRoll > plain.baseAttackRoll);
  assert.equal(ringed.baseDefenceRoll, plain.baseDefenceRoll);
  near(
    ringed.accuracy,
    0.75 * chance(ringed.baseAttackRoll, ringed.baseDefenceRoll) + 0.25 * chance(ringed.baseAttackRoll, Math.floor((ringed.baseDefenceRoll * 9) / 10)),
    "with the ring",
  );
  // A blow or a shot with the ring on is as it was.
  const melee = await preview({ equipment: { ...meleeGear.equipment, weapon: 4151 /* Abyssal whip */, ring: 22975 } });
  near(melee.accuracy, chance(melee.baseAttackRoll, melee.baseDefenceRoll), "melee with the ring");
}

// The Hunter's spear: Strength 99 on Rapid is an effective 107, with the worn melee strength bonus.
{
  const expected = (meleeStrength) => Math.floor(0.5 + (107 * (meleeStrength + 64)) / 640);
  const anguish = await preview({ equipment: { ...rangedGear.equipment, weapon: 29305 }, supplies: {} });
  const torture = await preview({ equipment: { ...rangedGear.equipment, weapon: 29305, amulet: 19553 /* Amulet of torture */ }, supplies: {} });
  assert.equal(anguish.style, "ranged");
  assert.equal(anguish.baseMaxHit, expected(anguish.meleeStrength));
  assert.equal(torture.baseMaxHit, expected(torture.meleeStrength));
  assert.ok(torture.meleeStrength > anguish.meleeStrength && torture.baseMaxHit > anguish.baseMaxHit, "melee strength, not ranged, raises it");
}
console.log("ok: Colossal blade, Brimstone ring and Hunter's spear");
process.exit(0);
