// TzTok-Jad's two setups (fight-caves-jad/loadouts.js, the wiki's Fight Cave
// strategy guide): each item is one the client has, in the slot it goes to;
// each weapon has a weapon category; the arrows suit the bow; each inventory
// item is one the client can use. The first is Max, the twisted bow.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, loadEnvironment } from "../tools/determinism/harness.mjs";
import { fightCavesJadLoadouts } from "../client/encounters/fight-caves-jad/loadouts.js";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;

test("TzTok-Jad's setups: real items, in their slots", { skip }, async () => {
  // The harness's environment first: the client's modules reach a stylesheet.
  await loadEnvironment();
  const { getEquipmentDefinition } = await import("../client/data/equipment.js");
  const { getWeaponCategory } = await import("../client/data/weaponCategories.js");
  const { weaponRequiresAmmo, isAmmoCompatibleWithWeapon } = await import("../client/engine/ammunition.js");
  const { getConsumableDefinition } = await import("../client/engine/consumables.js");

  const keys = Object.keys(fightCavesJadLoadouts);
  assert.deepEqual(keys, ["max", "mid"]);
  const slotOf = { head: ["head"], cape: ["cape"], amulet: ["neck"], weapon: ["weapon", "2h"], body: ["body"], shield: ["shield"], legs: ["legs"], hands: ["hands"], boots: ["feet"], ring: ["ring"] };
  for (const key of keys) {
    const { equipment, inventory, supplies } = fightCavesJadLoadouts[key];
    for (const [slot, itemId] of Object.entries(equipment)) {
      const definition = getEquipmentDefinition(itemId);
      assert.ok(definition, `${key}: ${slot} ${itemId} is not in the equipment list`);
      assert.ok(slotOf[slot]?.includes(definition.slot), `${key}: ${definition.name} is ${definition.slot}, not ${slot}`);
    }
    const weapon = getEquipmentDefinition(equipment.weapon);
    assert.ok(getWeaponCategory(equipment.weapon), `${key}: ${weapon.name} has no weapon category`);
    if (weapon.slot === "2h") assert.equal(equipment.shield, undefined, `${key}: a shield with a two-handed weapon`);
    const ammo = supplies.equippedAmmo?.id;
    if (weaponRequiresAmmo(equipment.weapon)) assert.ok(ammo && isAmmoCompatibleWithWeapon(equipment.weapon, ammo), `${key}: ${weapon.name} cannot fire ${ammo}`);
    else if (ammo !== undefined) assert.equal(getEquipmentDefinition(ammo)?.slot, "ammo", `${key}: ammo ${ammo}`);
    assert.equal(inventory.length, 28, `${key}: ${inventory.length} items`);
    for (const itemId of inventory) assert.ok(getConsumableDefinition(itemId), `${key}: inventory item ${itemId} is not usable`);
  }
  assert.equal(fightCavesJadLoadouts.max.equipment.weapon, 20997); // the guide's "strongest weapon against TzTok-Jad"
});
