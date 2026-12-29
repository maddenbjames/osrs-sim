import assert from "node:assert/strict";
import { test } from "node:test";
import { runScenario } from "../tools/determinism/harness.mjs";

const paddlefish = 23874; // CACHE: Paddlefish
const corruptedPaddlefish = 25958; // CACHE: Corrupted paddlefish

function checkEating(name, startHp, items, expectedHealing) {
  return runScenario({
    name,
    kind: "corrupted_hunllef",
    seed: 71,
    ticks: 1,
    startHp,
    mechanics: { infiniteHealth: false },
    inventory: items,
    script(tick, api) {
      if (tick === 1) {
        items.forEach((_, inventoryIndex) => {
          api.act({ type: "itemAction", inventoryIndex, option: "default" });
        });
      }
    },
  }, {
    onTick(tick, engine) {
      if (tick !== 1) return;
      const player = engine.player();
      assert.equal(player.vitals.hp, Math.min(startHp + expectedHealing, player.vitals.maxHp));
      assert.deepEqual(player.inventory.slice(0, items.length), items.map(() => null));
    },
  });
}

test("Paddlefish heals 20 HP and leaves the inventory", () =>
  checkEating("paddlefish", 40, [paddlefish], 20));

test("Corrupted paddlefish heals 16 HP in the same tick as regular food", () =>
  checkEating("paddlefish-combo", 40, [paddlefish, corruptedPaddlefish], 36));

test("Eating Paddlefish caps healing at max HP", () =>
  checkEating("paddlefish-hp-cap", 95, [paddlefish], 20));
