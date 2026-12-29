// Food: the cooked moonlight antelope's delayed heal "also cures poison or reduces venom to poison", and the locator orb's
// line on use (WIKI: Cooked moonlight antelope, Locator orb).
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, runScenario } from "../tools/determinism/harness.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
const quiet = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
const ANTELOPE = 29143, ORB = 22081, VENOM = 1000000;

async function eat(itemId, poisonVarp) {
  const poison = {}, messages = [];
  await runScenario({
    name: "food", kind: "yama_p3", seed: 3, ticks: 12, startHp: 50, mechanics: quiet, inventory: [itemId],
    script(tick, api) {
      if (tick === 1 && poisonVarp !== undefined) api.player().poisonState = { ...api.player().poisonState, poisonVarp };
      if (tick === 3) api.act({ type: "itemAction", inventoryIndex: 0, option: "default" });
    },
  }, {
    onTick(tick, engine) {
      poison[tick] = engine.player().poisonState.poisonVarp;
      for (const event of engine.getLastTickEvents()) if (event.type === "game_message") messages.push(event.segments.map((segment) => segment.text).join(""));
    },
  });
  return { poison, messages };
}

test("the antelope's delayed heal, 7 ticks after it is eaten, cures poison", { skip }, async () => {
  const { poison } = await eat(ANTELOPE, 6);
  assert.ok(poison[9] > 0, "still poisoned before the delayed heal");
  assert.equal(poison[10], 0);
});

test("and turns venom into poison", { skip }, async () => {
  const { poison } = await eat(ANTELOPE, VENOM + 2);
  assert.ok(poison[9] >= VENOM);
  assert.ok(poison[10] > 0 && poison[10] < VENOM, `poisonVarp ${poison[10]}`);
});

test("the locator orb says it hurts", { skip }, async () => {
  assert.deepEqual((await eat(ORB)).messages, ["The locator orb is unstable and hurts you as you use it."]);
});

// What the rest of the food does, as checked against the wiki (Food/Fast foods, Anglerfish, Cooked karambwan,
// Paddlefish, Corrupted paddlefish): kept here so it stays so.
const ANGLER = 13441, KARAMBWAN = 3144, BREW = 6685, PADDLEFISH = 23874, CORRUPTED = 25958;
async function hpAfter(inventory, slots, startHp) {
  let hp;
  await runScenario({ name: "food-combo", kind: "yama_p3", seed: 3, ticks: 4, startHp, mechanics: quiet, inventory,
    script(tick, api) { if (tick === 3) for (const slot of slots) api.act({ type: "itemAction", inventoryIndex: slot, option: "default" }); } },
    { onTick(tick, engine) { if (tick === 3) hp = engine.player().vitals.hp; } });
  return hp;
}
test("the anglerfish heals 22 at 99 Hitpoints and overheals to 121 at most", { skip }, async () => {
  assert.equal(await hpAfter([ANGLER], [0], 20), 42);
  assert.equal(await hpAfter([ANGLER], [0], 99), 121);
  assert.equal(await hpAfter([ANGLER], [0], 110), 121);
});
// WIKI (Food/All food): what a plain food heals. Every one of the engine's table, as the engine has it and through a
// fight for some; never over the player's Hitpoints level.
test("each plain food heals what its table says, in one bite, and is gone", { skip }, async () => {
  const { loadEnvironment } = await import("../tools/determinism/harness.mjs");
  await loadEnvironment();
  const { consumableDefinitionByItemId } = await import("../client/engine/consumables.js");
  const wiki = { 385: 20, 391: 22, 397: 21, 379: 12, 373: 14, 365: 13, 361: 10, 329: 9, 333: 7, 7946: 16, 11936: 22, 7060: 22, 315: 3, 2309: 5 };
  for (const [id, heal] of Object.entries(wiki)) {
    assert.deepEqual(consumableDefinitionByItemId[id], { track: "food", delayTicks: 3, consume: { type: "remove" }, effects: [{ op: "heal", amount: heal }] }, id);
  }
  assert.equal(await hpAfter([385], [0], 20), 40);
  assert.equal(await hpAfter([391], [0], 90), 99);
  assert.equal(await hpAfter([7060, 3144], [0, 1], 20), 60);
});
test("stew leaves its bowl; a halibut goes with other food; a yellowfin restores run energy; a t-bone steak boosts Strength by 2", { skip }, async () => {
  const STEW = 2003, BOWL = 1923, HALIBUT = 32336, YELLOWFIN = 32328, STEAK = 33109, SHARK = 385;
  let player;
  const eat = async (inventory, slots, before = () => {}) => {
    await runScenario({ name: "food-more", kind: "yama_p3", seed: 3, ticks: 4, startHp: 20, mechanics: quiet, inventory,
      script(tick, api) { if (tick === 1) before(api.player()); if (tick === 3) for (const slot of slots) api.act({ type: "itemAction", inventoryIndex: slot, option: "default" }); } },
      { onTick(tick, engine) { if (tick === 3) player = engine.player(); } });
    return player;
  };
  assert.deepEqual([(await eat([STEW], [0])).vitals.hp, player.inventory[0]?.id], [31, BOWL]);
  assert.equal((await eat([SHARK, HALIBUT], [0, 1])).vitals.hp, 60);
  assert.equal((await eat([HALIBUT, SHARK], [0, 1])).vitals.hp, 40, "combo food first blocks the food, as a karambwan");
  const run = await eat([YELLOWFIN], [0], (p) => { p.runEnergy = { ...p.runEnergy, energy: 1000 }; });
  const rested = (await eat([SHARK], [0], (p) => { p.runEnergy = { ...p.runEnergy, energy: 1000 }; })).runEnergy.energy;
  assert.deepEqual([run.vitals.hp, run.runEnergy.energy - rested], [39, 2000], "20% of 10000, over what a shark leaves");
  assert.deepEqual([(await eat([STEAK], [0])).vitals.hp, player.stats.strength.current], [29, 101]);
});
test("a hunter meat heals at once and again 7 ticks on, as the moonlight antelope", { skip }, async () => {
  const hp = {};
  await runScenario({ name: "food-meat", kind: "yama_p3", seed: 3, ticks: 12, startHp: 20, mechanics: quiet, inventory: [29140],
    script(tick, api) { if (tick === 3) api.act({ type: "itemAction", inventoryIndex: 0, option: "default" }); } },
    { onTick(tick, engine) { hp[tick] = engine.player().vitals.hp; } });
  assert.deepEqual([hp[3], hp[9], hp[10]], [32, 32, 41]);
});
// WIKI (Monkfish): heals 16, never over the player's Hitpoints level; ordinary food, so a karambwan goes with it.
test("the monkfish heals 16, to 99 at most, and a karambwan after it on the tick", { skip }, async () => {
  const MONKFISH = 7946;
  assert.equal(await hpAfter([MONKFISH], [0], 20), 36);
  assert.equal(await hpAfter([MONKFISH], [0], 90), 99);
  assert.equal(await hpAfter([MONKFISH, KARAMBWAN], [0, 1], 20), 54);
  assert.equal(await hpAfter([MONKFISH, ANGLER], [0, 1], 20), 36);
});
test("food, a brew and a karambwan on one tick; a karambwan first blocks the food", { skip }, async () => {
  assert.equal(await hpAfter([ANGLER, BREW, KARAMBWAN], [0, 1, 2], 20), 20 + 22 + 16 + 18);
  assert.equal(await hpAfter([KARAMBWAN, ANGLER], [0, 1], 20), 38);
  assert.equal(await hpAfter([PADDLEFISH, CORRUPTED], [0, 1], 20), 56);
});
test("eating adds to a running attack timer: 3 for food, 2 for a karambwan, none for a potion or a ready weapon", { skip }, async () => {
  const nextAttack = async (slots, eatTick) => {
    let next;
    await runScenario({ name: "food-delay", kind: "yama_p3", seed: 3, ticks: eatTick + 1, startHp: 20, mechanics: quiet, equipment: { weapon: 4151 }, inventory: [ANGLER, KARAMBWAN, BREW],
      script(tick, api) {
        if (tick === 1) api.act({ type: "attackTarget", targetId: api.npcs().find((npc) => npc.role === "boss").id });
        if (tick === eatTick) for (const slot of slots) api.act({ type: "itemAction", inventoryIndex: slot, option: "default" });
      } },
      { onTick(tick, engine) { if (tick === eatTick) next = engine.combatSystem.getNextAttackTick(engine.player().id); } });
    return next;
  };
  // The whip attacks on tick 2, so its next attack is due on tick 6.
  assert.deepEqual([await nextAttack([0], 3), await nextAttack([1], 3), await nextAttack([0, 1], 3), await nextAttack([2], 3), await nextAttack([0], 6)], [9, 8, 11, 6, 6]);
});
// Food eaten in bites (WIKI: each item's page for the heals and what is left, Food/Fast foods for the waits). Every
// tick from 3 on the first item still held is eaten; what the player has after each tick.
async function eatEachTick(inventory, ticks, before = () => {}) {
  const seen = {};
  await runScenario({ name: "food-bites", kind: "yama_p3", seed: 3, ticks, startHp: 20, mechanics: quiet, inventory,
    script(tick, api) {
      if (tick === 1) before(api.player());
      const slot = api.player().inventory.findIndex((item) => item !== null && item.id !== 2313 && item.id !== 1935);
      if (tick >= 3 && slot !== -1) api.act({ type: "itemAction", inventoryIndex: slot, option: "default" });
    } },
    { onTick(tick, engine) { const player = engine.player(); seen[tick] = { hp: player.vitals.hp, items: player.inventory.slice(0, inventory.length).map((item) => item?.id ?? null), ranged: player.stats.ranged.current, attack: player.stats.attack.current, run: player.runEnergy.energy }; } });
  return seen;
}
const hps = (seen, from, to) => Array.from({ length: to - from + 1 }, (_, index) => seen[from + index].hp);
test("a cake is three bites of 4, 3 ticks apart; a chocolate cake's are 5", { skip }, async () => {
  const cake = await eatEachTick([1891], 10);
  assert.deepEqual(hps(cake, 3, 9), [24, 24, 24, 28, 28, 28, 32]);
  assert.deepEqual([cake[3].items, cake[6].items, cake[9].items], [[1893], [1895], [null]]);
  const chocolate = await eatEachTick([1897], 10);
  assert.deepEqual([chocolate[3], chocolate[6], chocolate[9]].map((at) => [at.hp, at.items[0]]), [[25, 1899], [30, 1901], [35, null]]);
});
test("a pizza's first half waits 1 tick and its second 2; the four heal 7, 8, 9 and 11 a bite", { skip }, async () => {
  const anchovy = await eatEachTick([2297, 2297], 8);
  assert.deepEqual(hps(anchovy, 3, 7), [29, 38, 38, 47, 56]);
  assert.deepEqual([anchovy[3].items, anchovy[4].items, anchovy[7].items], [[2299, 2297], [null, 2297], [null, null]]);
  for (const [whole, half, heal] of [[2289, 2291, 7], [2293, 2295, 8], [2301, 2303, 11]]) {
    const pizza = await eatEachTick([whole], 5);
    assert.deepEqual([pizza[3].hp, pizza[3].items[0], pizza[4].hp, pizza[4].items[0]], [20 + heal, half, 20 + 2 * heal, null], String(whole));
  }
});
test("the apple pie waits as a pizza and leaves its dish; a members' pie waits 1 tick after either half", { skip }, async () => {
  const apple = await eatEachTick([2323, 2323], 8);
  assert.deepEqual(hps(apple, 3, 7), [27, 34, 34, 41, 48]);
  assert.deepEqual(apple[7].items, [2313, 2313]);
  const wild = await eatEachTick([7208, 7208], 7);
  assert.deepEqual(hps(wild, 3, 6), [31, 42, 53, 64]);
  assert.deepEqual([wild[3].items, wild[6].items, wild[3].ranged], [[7210, 7208], [2313, 2313], 103]);
  for (const [whole, half, heal] of [[2325, 2333, 5], [2327, 2331, 6], [7178, 7180, 6], [7188, 7190, 6], [19662, 19659, 7], [21690, 21687, 8], [7198, 7200, 8], [22795, 22792, 10], [7218, 7220, 11]]) {
    const pie = await eatEachTick([whole], 5);
    assert.deepEqual([pie[3].hp, pie[3].items[0], pie[4].hp, pie[4].items[0]], [20 + heal, half, 20 + 2 * heal, 2313], String(whole));
  }
});
test("a summer pie's bite restores 10% run energy; wine heals 11, takes 2 Attack and leaves its jug", { skip }, async () => {
  const tired = (player) => { player.runEnergy = { ...player.runEnergy, energy: 1000 }; };
  const summer = await eatEachTick([7218], 5, tired), garden = await eatEachTick([7178], 5, tired);
  assert.deepEqual([summer[3].run - garden[3].run, summer[4].run - garden[4].run], [1000, 2000]);
  const wine = await eatEachTick([1993], 4);
  assert.deepEqual([wine[3].hp, wine[3].attack, wine[3].items[0]], [31, 97, 1935]);
});
test("the dashing kebbit heals 13, and 7 ticks on 10 more with 10% run energy", { skip }, async () => {
  const tired = (player) => { player.runEnergy = { ...player.runEnergy, energy: 1000 }; };
  const kebbit = await eatEachTick([29134], 12, tired), antelope = await eatEachTick([29140], 12, tired);
  assert.deepEqual([kebbit[3].hp, kebbit[9].hp, kebbit[10].hp], [33, 33, 43]);
  assert.deepEqual([kebbit[9].run - antelope[9].run, kebbit[10].run - antelope[10].run], [0, 1000]);
});
