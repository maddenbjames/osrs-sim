// The salamanders (WIKI: Salamander, Black salamander, Tecu salamander): Scorch, Flare and Blaze at 5, 4 and 5 ticks,
// each on the salamander's own tar, which every style needs; Blaze's max hit is the salamander's own.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
await loadEnvironment();
const { getWeaponCategory } = await import("../client/data/weaponCategories.js");
const { getSalamanderBlazeMaxHit, getWeaponFormulaStyle } = await import("../client/engine/weapons.js");

const BLACK_SALAMANDER = 10148, HARRALANDER_TAR = 10145, GUAM_TAR = 10142, TECU_SALAMANDER = 28834;
const quiet = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false, infiniteHealth: true };

async function fight({ style, tar = HARRALANDER_TAR, selectedSpell }) {
  const attacks = [];
  await runScenario({
    name: "salamander", kind: "yama_p3", seed: 7, ticks: 24, mechanics: quiet,
    equipment: { weapon: BLACK_SALAMANDER },
    supplies: { ...(tar === null ? {} : { equippedAmmo: { id: tar, quantity: 100 } }), ...(selectedSpell ? { selectedSpell } : {}) },
    attackStyles: { salamander: style },
    script(tick, api) {
      if (tick === 1) api.act({ type: "attackTarget", targetId: api.npcs().find((npc) => npc.role === "boss").id });
    },
  }, {
    onTick(tick, engine) {
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "attack_started" && event.sourceId === "player") attacks.push({ tick, style: event.style, spellId: event.spellId, ammoId: event.ammoId });
      }
    },
  });
  return attacks;
}
const gaps = (attacks) => attacks.slice(1).map((attack, index) => attack.tick - attacks[index].tick);

test("every salamander has the Salamander styles: Scorch slashes, Flare is ranged, Blaze is magic", () => {
  for (const id of [10149, 10146, 10147, BLACK_SALAMANDER, TECU_SALAMANDER]) assert.equal(getWeaponCategory(id), "salamander");
  assert.deepEqual([0, 1, 2].map((index) => getWeaponFormulaStyle(BLACK_SALAMANDER, index)), ["melee_slash", "ranged", "magic"]);
});

test("Blaze's max hit is the wiki's", () => {
  // WIKI (Black salamander): 17 at 70 Magic, 30 at 125; (Tecu salamander): 21 at 80, 33 at 125.
  assert.deepEqual([70, 125].map((level) => getSalamanderBlazeMaxHit(BLACK_SALAMANDER, level)), [17, 30]);
  assert.deepEqual([80, 125].map((level) => getSalamanderBlazeMaxHit(TECU_SALAMANDER, level)), [21, 33]);
});

test("Scorch, Flare and Blaze attack every 5, 4 and 5 ticks on the salamander's tar", { skip }, async () => {
  for (const [style, speed, kind] of [[0, 5, "melee"], [1, 4, "range"], [2, 5, "magic"]]) {
    const attacks = await fight({ style });
    assert.ok(attacks.length >= 3, `style ${style}: ${attacks.length} attacks`);
    assert.ok(gaps(attacks).every((gap) => gap === speed), `style ${style}: gaps ${gaps(attacks)}`);
    assert.ok(attacks.every((attack) => attack.style === kind && attack.ammoId === HARRALANDER_TAR && attack.spellId === undefined), JSON.stringify(attacks[0]));
  }
});

test("Blaze is no spell: a selected autocast spell is not cast", { skip }, async () => {
  const attacks = await fight({ style: 2, selectedSpell: "Fire Surge" });
  assert.ok(attacks.length >= 3 && attacks.every((attack) => attack.spellId === undefined));
});

test("without its own tar a salamander does not attack", { skip }, async () => {
  assert.deepEqual(await fight({ style: 0, tar: null }), []);
  assert.deepEqual(await fight({ style: 1, tar: GUAM_TAR }), []);
});
