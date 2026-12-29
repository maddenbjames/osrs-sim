// What the game says when it refuses something the player asked for, where before this the player was told nothing:
// a bow with no ammunition or the wrong kind, a staff's autocast without its runes, a two-handed weapon over a shield with a full
// inventory, and the Saturated heart while it recharges.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, runScenario } from "../tools/determinism/harness.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
const quiet = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false, infiniteHealth: true };

async function run({ equipment, inventory, supplies, mechanics = quiet, script }) {
  const messages = [];
  let attacks = 0;
  let target;
  await runScenario({ name: "refusal", kind: "yama_p3", seed: 5, ticks: 8, mechanics, equipment, inventory, supplies, script }, {
    onTick(tick, engine) {
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "game_message") messages.push(event.segments.map((segment) => segment.text).join(""));
        if (event.type === "attack_started" && event.sourceId === "player") attacks++;
      }
      target = engine.player().attackTarget;
    },
  });
  return { messages, attacks, target };
}
const attackYama = (tick, api) => {
  if (tick === 1) api.act({ type: "attackTarget", targetId: api.npcs().find((npc) => npc.role === "boss").id });
};

test("a bow with no ammunition says so once and gives the attack up", { skip }, async () => {
  const { messages, attacks, target } = await run({ equipment: { weapon: 20997 }, script: attackYama });
  assert.deepEqual(messages, ["There is no ammo left in your quiver."]);
  assert.equal(attacks, 0);
  assert.equal(target, null);
});

test("ammunition the weapon can't fire names the weapon, as in the recordings", { skip }, async () => {
  // Rune bolts in a Twisted bow, Rune arrows in an Armadyl crossbow.
  const bow = await run({ equipment: { weapon: 20997 }, supplies: { equippedAmmo: { id: 9144, quantity: 100 } }, script: attackYama });
  assert.deepEqual(bow.messages, ["You can't use that ammo with your bow."]);
  assert.equal(bow.attacks, 0);
  const crossbow = await run({ equipment: { weapon: 11785 }, supplies: { equippedAmmo: { id: 892, quantity: 100 } }, script: attackYama });
  assert.deepEqual(crossbow.messages, ["You can't use that ammo with your crossbow."]);
  assert.equal(crossbow.attacks, 0);
});

test("an autocast without its runes says so once and gives the attack up", { skip }, async () => {
  // The Kodai wand on the Arceuus book autocasts Dark Demonbane, which needs fire and soul runes.
  const { messages, attacks, target } = await run({ equipment: { weapon: 21006 }, script: attackYama });
  assert.deepEqual(messages, ["You do not have enough runes to cast this spell."]);
  assert.equal(attacks, 0);
  assert.equal(target, null);
});

test("with the runes the same autocast is cast and nothing is said", { skip }, async () => {
  const { messages, attacks } = await run({ equipment: { weapon: 21006 }, inventory: [566, 554], script: attackYama });
  assert.deepEqual(messages, []);
  assert.ok(attacks > 0);
});

test("a two-handed weapon over a weapon and a shield with a full inventory is refused, and the game says why", { skip }, async () => {
  const { messages } = await run({
    equipment: { weapon: 26219, shield: 22322 },
    inventory: [22325, ...Array(27).fill(385)],
    script(tick, api) {
      if (tick === 2) api.act({ type: "equipFromInventory", inventoryIndex: 0, itemId: 22325, slot: "weapon" });
    },
  });
  assert.deepEqual(messages, ["You don't have enough free inventory space to do that."]);
});

test("the refused swap is said once, by the op done: asking what the ops would do says nothing", { skip }, async () => {
  // The projection of the ops (projectSpecialAttackActive) is asked by getState() and by the interface as it draws.
  const messages = [];
  const swap = { type: "equip", inventoryIndex: 0, itemId: 22325, slot: "weapon" };
  await runScenario(
    {
      name: "refusal-projection", kind: "yama_p3", seed: 5, ticks: 8, mechanics: quiet,
      equipment: { weapon: 26219, shield: 22322 },
      inventory: [22325, ...Array(27).fill(385)],
      script(tick, api) {
        if (tick === 4) api.act({ type: "equipFromInventory", inventoryIndex: 0, itemId: 22325, slot: "weapon" });
      },
    },
    {
      onTick(tick, engine) {
        // Each tick: the state three times, and the projection of a swap never submitted three times.
        for (let asked = 0; asked < 3; asked++) {
          engine.getState();
          engine.projectSpecialAttackActive([swap]);
        }
        for (const event of engine.getLastTickEvents()) {
          if (event.type === "game_message") messages.push({ tick, text: event.segments.map((segment) => segment.text).join("") });
        }
      },
    },
  );
  assert.equal(messages.length, 1, JSON.stringify(messages));
  assert.equal(messages[0].text, "You don't have enough free inventory space to do that.");
});

test("the Saturated heart while it recharges says how long is left", { skip }, async () => {
  // Auto prepot uses the heart as the fight starts, so it is recharging from tick 0.
  const { messages } = await run({
    inventory: [27641],
    mechanics: { ...quiet, autoPrepot: true },
    script(tick, api) {
      if (tick === 2) api.act({ type: "itemAction", inventoryIndex: 0, option: "default" });
    },
  });
  assert.deepEqual(messages, ["The heart is still drained of its power. Judging by how it feels, it will be ready in around 5 minutes."]);
});
