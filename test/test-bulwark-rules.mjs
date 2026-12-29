// Dinh's bulwark (WIKI: Dinh's bulwark): in Block "incoming damage is reduced by 20% (except in PvP)", from 8 ticks
// after the bulwark is wielded; from Block to Pummel "a 8-tick (4.8 seconds) delay when trying to attack"; in Pummel
// the strength bonus is raised by max(0, (Stab + Slash + Crush + Ranged defence - 800) / 12 - 38).
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
await loadEnvironment();
const { getPummelStrengthBonus } = await import("../client/engine/bulwark.js");
const BULWARK = 21015, WHIP = 4151;
const quiet = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false, infiniteHealth: true };
const boss = (api) => api.npcs().find((npc) => npc.role === "boss");

// 50 damage from Yama to the player on each of `ticks`, as applyDamage takes it: what the player loses.
async function damageTaken({ equipment, inventory = [], style, ticks, script }) {
  const taken = {};
  await runScenario({ name: "bulwark", kind: "yama_p3", seed: 5, ticks: Math.max(...ticks) + 1, mechanics: quiet, equipment, inventory, attackStyles: { bulwark: style }, script }, {
    onTick(tick, engine) {
      if (!ticks.includes(tick)) return;
      const player = engine.player();
      const yama = engine.worldState.getNpcs().find((npc) => npc.role === "boss");
      const before = player.vitals.hp;
      engine.combatSystem.applyDamage(yama, player, 50, "typeless", tick, {});
      taken[tick] = before - player.vitals.hp;
      player.vitals.hp = before;
    },
  });
  return taken;
}

test("in Block an NPC's hit is 20% lower; in Pummel it isn't", { skip }, async () => {
  assert.deepEqual(await damageTaken({ equipment: { weapon: BULWARK }, style: 1, ticks: [3] }), { 3: 40 });
  assert.deepEqual(await damageTaken({ equipment: { weapon: BULWARK }, style: 0, ticks: [3] }), { 3: 50 });
});

test("the 20% comes 8 ticks after the bulwark is wielded", { skip }, async () => {
  const taken = await damageTaken({
    equipment: { weapon: WHIP }, inventory: [BULWARK], style: 1, ticks: [6, 11, 12],
    script(tick, api) {
      if (tick === 4) api.act({ type: "equipFromInventory", inventoryIndex: 0, itemId: BULWARK, slot: "weapon" });
    },
  });
  // Wielded on tick 4: no cut on ticks 6 and 11, the cut from tick 12.
  assert.deepEqual(taken, { 6: 50, 11: 50, 12: 40 });
});

test("from Block to Pummel the next attack waits 8 ticks", { skip }, async () => {
  const attackTicks = [];
  await runScenario({
    name: "bulwark-pummel", kind: "yama_p3", seed: 5, ticks: 30, mechanics: quiet, equipment: { weapon: BULWARK }, attackStyles: { bulwark: 1 },
    script(tick, api) {
      if (tick === 1) api.act({ type: "attackTarget", targetId: boss(api).id });
      if (tick === 10) api.act({ type: "attackStyleChange", index: 0 });
    },
  }, {
    onTick(tick, engine) {
      for (const event of engine.getLastTickEvents()) if (event.type === "attack_started" && event.sourceId === "player") attackTicks.push(tick);
    },
  });
  assert.ok(attackTicks.length > 0);
  // Pummel from tick 10: the first attack on tick 18.
  assert.equal(attackTicks[0], 10 + 8);
});

test("Pummel's strength bonus from the four defences", () => {
  const stats = (sum) => ({ defenceStab: sum, defenceSlash: 0, defenceCrush: 0, defenceRanged: 0 });
  assert.equal(getPummelStrengthBonus(BULWARK, 0, stats(1256)), 0); // "While average defence is under 314": none
  assert.equal(getPummelStrengthBonus(BULWARK, 0, stats(1400)), 12); // (1400 - 800) / 12 - 38
  assert.equal(getPummelStrengthBonus(BULWARK, 1, stats(1400)), 0); // not in Block
  assert.equal(getPummelStrengthBonus(WHIP, 0, stats(1400)), 0);
});

test("the wait holds when another weapon is wielded", { skip }, async () => {
  const attackTicks = [];
  await runScenario({
    name: "bulwark-swap", kind: "yama_p3", seed: 5, ticks: 30, mechanics: quiet, equipment: { weapon: BULWARK }, inventory: [WHIP], attackStyles: { bulwark: 1 },
    script(tick, api) {
      if (tick === 1) api.act({ type: "attackTarget", targetId: boss(api).id });
      if (tick === 10) api.act({ type: "attackStyleChange", index: 0 });
      if (tick === 11) api.act({ type: "equipFromInventory", inventoryIndex: 0, itemId: WHIP, slot: "weapon" });
      if (tick === 12) api.act({ type: "attackTarget", targetId: boss(api).id });
    },
  }, {
    onTick(tick, engine) {
      for (const event of engine.getLastTickEvents()) if (event.type === "attack_started" && event.sourceId === "player") attackTicks.push(tick);
    },
  });
  assert.ok(attackTicks.length > 0);
  assert.ok(attackTicks[0] >= 18, `first attack on tick ${attackTicks[0]}`);
});
