// The Granite maul's Quick Smash (client/engine/playerAttack/launch.js, isInstantAttackSpecialReady), on the
// determinism harness's engine/melee-weapons (tools/determinism/scenarios/engine.mjs) with the maul: WIKI (Granite
// maul), 60%, "deals an instant attack", and "does not give the player any attack cooldown".
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/engine.mjs";
import { attack, boss } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const base = scenarios.find((scenario) => scenario.name === "engine/melee-weapons");

async function attacksWith(weaponId, specialTick, { energy: startEnergy, energyCostMultiplier } = {}) {
  const attacks = [];
  let energy;
  await runScenario({
    ...base,
    ticks: 24,
    mechanics: { ...base.mechanics, infiniteSpecialAttack: false },
    equipment: { ...base.equipment, weapon: weaponId, shield: undefined },
    inventory: [],
    script(tick, api) {
      if (tick === 1) attack(api, boss(api).id);
      if (tick === specialTick) api.act({ type: "specialAttackToggle" });
    },
  }, {
    onTick(tick, engine) {
      if (tick === 1 && energyCostMultiplier !== undefined) {
        const rules = engine.encounterRules ?? {};
        engine.encounterRules = { ...rules, specialAttacks: { ...rules.specialAttacks, energyCostMultiplier } };
      }
      if (tick === 1 && startEnergy !== undefined) engine.player().specialAttack = { ...engine.player().specialAttack, energy: startEnergy };
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "attack_started" && event.sourceId === engine.player().id) attacks.push([tick, event.usingSpecialAttack === true]);
      }
      energy = engine.player().specialAttack.energy;
    },
  });
  return { attacks, energy };
}

// Without the special: the maul's own beat.
const plain = await attacksWith(4153, -1);
const beat = plain.attacks[1][0] - plain.attacks[0][0];
assert.ok(beat >= 5, JSON.stringify(plain.attacks));
// The special switched on between two attacks: it is made at once, cooling down, and the next attack keeps its tick.
const smash = await attacksWith(4153, plain.attacks[0][0] + 2);
const special = smash.attacks.find(([, usingSpecial]) => usingSpecial);
assert.ok(special, JSON.stringify(smash.attacks));
assert.ok(special[0] > plain.attacks[0][0] && special[0] < plain.attacks[1][0], "between two attacks: " + JSON.stringify(smash.attacks));
assert.deepEqual(smash.attacks.filter(([, usingSpecial]) => !usingSpecial).map(([tick]) => tick).slice(0, 3), plain.attacks.map(([tick]) => tick).slice(0, 3), "the timer kept");
assert.equal(smash.energy, 40, "60% of the energy");

// An encounter that halves special costs (a rule of the test's own, as Liquid adrenaline in the Tombs of Amascut): the
// ornate handle's maul at 25% can pay its 50% halved, and Quick Smash is still made at once, between two attacks.
const halved = await attacksWith(24225, plain.attacks[0][0] + 2, { energy: 25, energyCostMultiplier: 0.5 });
const halvedSpecial = halved.attacks.find(([, usingSpecial]) => usingSpecial);
assert.ok(halvedSpecial, JSON.stringify(halved.attacks));
assert.ok(halvedSpecial[0] < plain.attacks[1][0], "at once at half cost: " + JSON.stringify(halved.attacks));
assert.equal(halved.energy, 0, "25% spent");

console.log("ok: Quick Smash");
