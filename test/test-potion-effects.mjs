// Potions, as checked against the wiki (Forgotten brew, Saradomin brew, Armadyl brew, Super restore, Prayer potion,
// Super combat potion, Divine super combat potion): the Forgotten brew restores Prayer "up to 5% over the player's
// base Prayer level", a divine potion refused at 10 Hitpoints says so, and the rest is kept here so it stays so.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, runScenario } from "../tools/determinism/harness.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
const quiet = { autoPrepot: false, yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
const FORGOTTEN_BREW = 27629, SARA_BREW = 6685, ARMADYL_BREW = 31650, SUPER_RESTORE = 3024, PRAYER_POTION = 2434,
  SUPER_COMBAT = 12695, DIVINE_SUPER_COMBAT = 23685, HOLY_WRENCH = 6714;

// Drinks the potions in the given slots on tick 3, after setting prayer points and stats on tick 1; returns the
// player's state on tick 3.
async function drink(inventory, slots, { points, startHp = 99, drained } = {}) {
  let after;
  await runScenario({
    name: "potion", kind: "yama_p3", seed: 3, ticks: 4, startHp, mechanics: quiet, inventory,
    script(tick, api) {
      const player = api.player();
      if (tick === 1 && points !== undefined) {
        player.prayerState = { ...player.prayerState, points };
        player.stats = { ...player.stats, prayer: { ...player.stats.prayer, current: points } };
      }
      if (tick === 1 && drained !== undefined) {
        const stats = { ...player.stats };
        for (const name of ["attack", "strength", "defence", "ranged", "magic"]) stats[name] = { ...stats[name], current: drained };
        player.stats = stats;
      }
      if (tick === 3) for (const slot of slots) api.act({ type: "itemAction", inventoryIndex: slot, option: "default" });
    },
  }, {
    onTick(tick, engine) {
      if (tick !== 3) return;
      const player = engine.player();
      const level = (name) => player.stats[name].current;
      after = { hp: player.vitals.hp, points: player.prayerState.points, attack: level("attack"), strength: level("strength"),
        defence: level("defence"), ranged: level("ranged"), magic: level("magic"), slot0: player.inventory[0]?.id,
        messages: engine.getLastTickEvents().filter((event) => event.type === "game_message").map((event) => event.segments.map((segment) => segment.text).join("")) };
    },
  });
  return after;
}

test("the forgotten brew restores 11 Prayer at 99, up to 103", { skip }, async () => {
  assert.equal((await drink([FORGOTTEN_BREW], [0], { points: 50 })).points, 61);
  assert.equal((await drink([FORGOTTEN_BREW], [0], { points: 90 })).points, 101);
  assert.equal((await drink([FORGOTTEN_BREW], [0], { points: 99 })).points, 103);
  assert.equal((await drink([FORGOTTEN_BREW], [0], { points: 103 })).points, 103);
});

test("its Magic boost and its drains: +10 Magic, -11 Attack, Strength and Defence at 99", { skip }, async () => {
  const after = await drink([FORGOTTEN_BREW], [0]);
  assert.deepEqual([after.magic, after.attack, after.strength, after.defence], [109, 88, 88, 88]);
});

test("other prayer restores still stop at the base level", { skip }, async () => {
  assert.equal((await drink([PRAYER_POTION], [0], { points: 90 })).points, 99);
  assert.equal((await drink([SUPER_RESTORE], [0], { points: 90 })).points, 99);
  assert.equal((await drink([PRAYER_POTION], [0], { points: 50 })).points, 50 + 31);
  assert.equal((await drink([PRAYER_POTION, HOLY_WRENCH], [0], { points: 50 })).points, 50 + 33);
  assert.equal((await drink([SUPER_RESTORE], [0], { points: 50 })).points, 50 + 32);
});

test("the Saradomin brew heals 16 over the base, +21 Defence, -11 Attack, Strength, Ranged and Magic at 99", { skip }, async () => {
  const after = await drink([SARA_BREW], [0]);
  assert.deepEqual([after.hp, after.defence, after.attack, after.strength, after.ranged, after.magic], [115, 120, 88, 88, 88, 88]);
});

test("the Armadyl brew heals 11 over the base, +13 Ranged, -11 Attack, Strength, Defence and Magic at 99", { skip }, async () => {
  const after = await drink([ARMADYL_BREW], [0]);
  assert.deepEqual([after.hp, after.ranged, after.attack, after.strength, after.defence, after.magic], [110, 112, 88, 88, 88, 88]);
});

test("a super restore brings drained stats up by 32 at 99", { skip }, async () => {
  const after = await drink([SUPER_RESTORE], [0], { drained: 50 });
  assert.deepEqual([after.attack, after.magic], [82, 82]);
});

test("the super combat potion: +19 Attack, Strength and Defence at 99; the divine one also hits for 10", { skip }, async () => {
  const plain = await drink([SUPER_COMBAT], [0]);
  assert.deepEqual([plain.attack, plain.strength, plain.defence, plain.hp], [118, 118, 118, 99]);
  const divine = await drink([DIVINE_SUPER_COMBAT], [0]);
  assert.deepEqual([divine.attack, divine.hp], [118, 89]);
  const refused = await drink([DIVINE_SUPER_COMBAT], [0], { startHp: 10 });
  assert.deepEqual([refused.attack, refused.hp, refused.slot0], [99, 10, DIVINE_SUPER_COMBAT], "needs more than 10 Hitpoints");
  assert.deepEqual(refused.messages, ["You need more than 10 hitpoints to survive the power of a divine potion."]);
  assert.deepEqual((await drink([DIVINE_SUPER_COMBAT], [0], { startHp: 11 })).messages, []);
});

// WIKI (Temporary skill boost, Divine potion): the potions that only boost combat stats, at level 99.
test("attack, strength, defence and combat potions boost 3 + 10%; the supers 5 + 15%; a magic potion 4", { skip }, async () => {
  const levels = async (id) => { const a = await drink([id], [0]); return [a.attack, a.strength, a.defence, a.ranged, a.magic, a.slot0]; };
  assert.deepEqual(await levels(2428), [111, 99, 99, 99, 99, 121]);
  assert.deepEqual(await levels(113), [99, 111, 99, 99, 99, 115]);
  assert.deepEqual(await levels(2432), [99, 99, 111, 99, 99, 133]);
  assert.deepEqual(await levels(9739), [111, 111, 99, 99, 99, 9741]);
  assert.deepEqual(await levels(2436), [118, 99, 99, 99, 99, 145]);
  assert.deepEqual(await levels(2440), [99, 118, 99, 99, 99, 157]);
  assert.deepEqual(await levels(2442), [99, 99, 118, 99, 99, 163]);
  assert.deepEqual(await levels(3040), [99, 99, 99, 99, 103, 3042]);
  assert.deepEqual(await levels(22449), [99, 99, 118, 99, 103, 22452]);
  assert.deepEqual((await levels(125)).slice(0, 5), [111, 99, 99, 99, 99], "the last dose");
});
test("the divine ones boost the same, take 10 Hitpoints and are refused at 10", { skip }, async () => {
  const after = async (id, options) => { const a = await drink([id], [0], options); return [a.hp, a.attack, a.strength, a.defence, a.ranged, a.magic]; };
  assert.deepEqual(await after(23697), [89, 118, 99, 99, 99, 99]);
  assert.deepEqual(await after(23709), [89, 99, 118, 99, 99, 99]);
  assert.deepEqual(await after(23721), [89, 99, 99, 118, 99, 99]);
  assert.deepEqual(await after(23745), [89, 99, 99, 99, 99, 103]);
  assert.deepEqual(await after(24635), [89, 99, 99, 118, 112, 99]);
  assert.deepEqual(await after(24623), [89, 99, 99, 118, 99, 103]);
  const refused = await drink([23697], [0], { startHp: 10 });
  assert.deepEqual([refused.hp, refused.attack, refused.slot0, refused.messages], [10, 99, 23697, ["You need more than 10 hitpoints to survive the power of a divine potion."]]);
});
test("the Chambers of Xeric's elder, twisted and kodai potions: 4 + 10%, 5 + 13% and 6 + 16%, their vial gone with the last dose", { skip }, async () => {
  const levels = async (id) => { const a = await drink([id], [0]); return [a.attack, a.strength, a.defence, a.ranged, a.magic]; };
  assert.deepEqual(await levels(20916), [112, 112, 112, 99, 99]);
  assert.deepEqual(await levels(20920), [116, 116, 116, 99, 99]);
  assert.deepEqual(await levels(20924), [120, 120, 120, 99, 99]);
  assert.deepEqual(await levels(20928), [99, 99, 99, 112, 99]);
  assert.deepEqual(await levels(20932), [99, 99, 99, 116, 99]);
  assert.deepEqual(await levels(20936), [99, 99, 99, 120, 99]);
  assert.deepEqual(await levels(20940), [99, 99, 99, 99, 112]);
  assert.deepEqual(await levels(20944), [99, 99, 99, 99, 116]);
  assert.deepEqual(await levels(20948), [99, 99, 99, 99, 120]);
  assert.equal((await drink([20921], [0])).slot0, undefined);
});
test("the ancient brew: +6 Magic, 11 Prayer up to 103, -11 Attack, Strength and Defence at 99", { skip }, async () => {
  const after = await drink([26340], [0], { points: 99 });
  assert.deepEqual([after.magic, after.points, after.attack, after.strength, after.defence, after.slot0], [105, 103, 88, 88, 88, 26342]);
  assert.equal((await drink([26340], [0], { points: 50 })).points, 61);
});
// The antipoisons, the energy potions, the restore potion and the Zamorak brew (WIKI: each potion's page).
async function drinkWith(itemId, before) {
  let after;
  await runScenario({ name: "potion-more", kind: "yama_p3", seed: 3, ticks: 4, startHp: 99, mechanics: quiet, inventory: [itemId],
    script(tick, api) { if (tick === 1) before(api.player()); if (tick === 3) api.act({ type: "itemAction", inventoryIndex: 0, option: "default" }); } },
    { onTick(tick, engine) { if (tick === 3) after = engine.player(); } });
  return after;
}
test("an antipoison cures poison and keeps it off 90 seconds, a superantipoison 6 minutes, an antidote+ 9; venom becomes poison", { skip }, async () => {
  const VENOM = 1000000;
  const poisoned = (poisonVarp) => (player) => { player.poisonState = { ...player.poisonState, poisonVarp }; };
  // The poison value below 0 counts the immunity in 18-second cycles (30 ticks).
  for (const [id, next, cycles] of [[2446, 175, 5], [2448, 181, 20], [5943, 5945, 30]]) {
    const cured = await drinkWith(id, poisoned(6));
    assert.deepEqual([cured.poisonState.poisonVarp, cured.inventory[0].id], [-cycles, next], String(id));
    const venom = (await drinkWith(id, poisoned(VENOM + 2))).poisonState.poisonVarp;
    assert.ok(venom > 0 && venom < VENOM, id + " on venom: " + venom);
  }
});
test("an energy potion restores 15% run energy and a super energy 20%", { skip }, async () => {
  const tired = (player) => { player.runEnergy = { ...player.runEnergy, energy: 1000 }; };
  const rested = (await drinkWith(2434, tired)).runEnergy.energy;
  assert.equal((await drinkWith(3008, tired)).runEnergy.energy - rested, 1500);
  assert.equal((await drinkWith(3016, tired)).runEnergy.energy - rested, 2000);
});
test("a restore potion gives back 10 + 30% of the level to the five combat stats, to the level at most, and no Prayer", { skip }, async () => {
  const low = await drink([2430], [0], { drained: 50, points: 50 });
  assert.deepEqual([low.attack, low.strength, low.defence, low.ranged, low.magic, low.points, low.slot0], [89, 89, 89, 89, 89, 50, 127]);
  const near = await drink([2430], [0], { drained: 95 });
  assert.deepEqual([near.attack, near.magic], [99, 99]);
  assert.equal((await drink([12695, 2430], [0, 1])).attack, 118, "a boost is left alone");
});
test("the Zamorak brew at 99: +21 Attack, +13 Strength, -11 Defence, 12% of the Hitpoints left, 9 Prayer", { skip }, async () => {
  const after = await drink([2450], [0], { points: 50 });
  assert.deepEqual([after.attack, after.strength, after.defence, after.hp, after.points, after.slot0], [120, 112, 88, 88, 59, 189]);
  assert.equal((await drink([2450], [0], { startHp: 9 })).hp, 8);
  assert.equal((await drink([2450], [0], { startHp: 1 })).hp, 1);
  assert.equal((await drink([2450], [0], { points: 95 })).points, 99);
});
