// The rat bone weapons in the engine (WIKI: Bone mace, Bone shortbow, Bone staff): their categories and arrows, +10
// to the max hit against rats, and no attack on anything but a rat, the Bone staff included ("cannot be used" against
// other monsters, "including manual cast spells"). Other weapons are not touched. Yama of the harness stands in for a
// target: as he is, and with the "rat" attribute put on him. No browser.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, boss, castOn, item, magicGear, meleeGear, rangedGear } from "../tools/determinism/scenarios/common.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
// The harness's environment (its loader hooks, the cache) before the client's modules, which reach a stylesheet.
if (!skip) await loadEnvironment();
const client = skip
  ? {}
  : {
      ...(await import("../client/engine/playerAttack/profiles.js")),
      ...(await import("../client/data/weaponCategories.js")),
      ...(await import("../client/engine/ammunition.js")),
    };

const BONE_MACE = 28792;
const BONE_SHORTBOW = 28794;
const BONE_STAFF = 28796;
const AMETHYST_ARROW = 21326;
const REFUSAL = "You can only use this weapon against rats.";
const dummy = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };

test("the bone weapons' categories, arrows and +10 against rats", { skip }, () => {
  const { getWeaponCategory, weaponRequiresAmmo, isAmmoCompatibleWithWeapon, selectPlayerAttackProfile } = client;
  assert.equal(getWeaponCategory(BONE_MACE), "spiked");
  assert.equal(getWeaponCategory(BONE_SHORTBOW), "bow");
  assert.equal(getWeaponCategory(BONE_STAFF), "powered_staff");
  assert.ok(weaponRequiresAmmo(BONE_SHORTBOW));
  assert.ok(isAmmoCompatibleWithWeapon(BONE_SHORTBOW, AMETHYST_ARROW));
  assert.ok(!isAmmoCompatibleWithWeapon(BONE_SHORTBOW, item.dragonArrow)); // WIKI: up to amethyst

  const profile = (weaponId, formulaStyle, targetAttributes) => selectPlayerAttackProfile({ weaponId, formulaStyle, targetAttributes });
  for (const [weaponId, style] of [[BONE_MACE, "melee_crush"], [BONE_SHORTBOW, "ranged"], [BONE_STAFF, "magic"]]) {
    assert.equal(profile(weaponId, style, ["rat"]).maxHitFlatBonus, 10, String(weaponId));
    assert.equal(profile(weaponId, style, ["rat", "undead"]).maxHitFlatBonus, 10, String(weaponId));
    assert.equal(profile(weaponId, style, []).maxHitFlatBonus, undefined, String(weaponId));
  }
  assert.equal(profile(4151 /* Abyssal whip */, "melee_slash", ["rat"]).maxHitFlatBonus, undefined);
});

/** Yama attacked with `weapon` (or a manual cast on him), as he is or as a rat: the player's attacks and chat lines. */
async function fightYama({ gear, weapon, supplies, rat, cast }) {
  let attacks = 0;
  const messages = [];
  await runScenario(
    {
      name: "rat-bone-engine",
      kind: "yama_p3",
      seed: 3,
      ticks: 40,
      mechanics: { ...dummy, infiniteHealth: true, infinitePrayer: true },
      equipment: { ...gear.equipment, weapon },
      supplies: supplies ?? gear.supplies,
      script(tick, api) {
        if (tick === 1 && rat) boss(api).formulaStats.attributes = [...(boss(api).formulaStats.attributes ?? []), "rat"];
        if (tick === 2) (cast ? castOn(api, boss(api).id, cast) : attack(api, boss(api).id));
      },
    },
    {
      onTick: (tick, engine) => {
        for (const event of engine.getLastTickEvents()) {
          if (event.type === "attack_started" && event.sourceId === "player") attacks++;
          if (event.type === "game_message") messages.push(event.segments.map(({ text }) => text).join(""));
        }
      },
    },
  );
  return { attacks, refused: messages.filter((message) => message === REFUSAL).length };
}

const arrows = { equippedAmmo: { id: AMETHYST_ARROW } };
const runes = { spellbook: "standard", runePouch: { kind: "divine", slots: [{ id: 554 }, { id: 556 }, { id: 21880 }, { id: 560 }] } };
const weapons = [
  ["Bone mace", meleeGear, BONE_MACE],
  ["Bone shortbow", rangedGear, BONE_SHORTBOW, arrows],
  ["Bone staff", magicGear, BONE_STAFF],
];

for (const [name, gear, weapon, supplies] of weapons) {
  test(`${name}: refused on a target that is not a rat, once, with the game's words`, { skip }, async () => {
    assert.deepEqual(await fightYama({ gear, weapon, supplies }), { attacks: 0, refused: 1 });
  });
  test(`${name}: attacks a rat`, { skip }, async () => {
    const { attacks, refused } = await fightYama({ gear, weapon, supplies, rat: true });
    assert.equal(refused, 0);
    assert.ok(attacks > 0, `${attacks} attacks`);
  });
}

test("Bone staff: a manual cast on a target that is not a rat is refused too", { skip }, async () => {
  assert.deepEqual(await fightYama({ gear: magicGear, weapon: BONE_STAFF, supplies: runes, cast: "Fire Surge" }), { attacks: 0, refused: 1 });
});

test("other weapons are not touched: a whip and a twisted bow attack a target that is not a rat", { skip }, async () => {
  for (const [gear, weapon] of [[meleeGear, 4151], [rangedGear, item.twistedBow], [magicGear, item.tumekensShadow]]) {
    const { attacks, refused } = await fightYama({ gear, weapon });
    assert.equal(refused, 0, String(weapon));
    assert.ok(attacks > 0, `${weapon}: ${attacks} attacks`);
  }
});
