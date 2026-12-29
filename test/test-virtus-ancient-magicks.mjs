// Virtus robes (WIKI: Virtus robes): "When using combat spells from Ancient Magicks, an additional 3% magic damage
// is given per piece", over the 2% a piece the robes give every spell.
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, boss, item, magicGear } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();

const dummy = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false };
const virtus = { head: 26241, body: 26243, legs: 26245 };
// The damage preview of a spell in a setup, and the magic damage the worn items give by themselves.
async function preview(equipment, spellbook, selectedSpell) {
  let result;
  await runScenario(
    {
      name: "virtus", kind: "yama_p3", seed: 5, ticks: 4, mechanics: dummy,
      inventory: [565, 560, 555, 566, 554, 556, 21880], // blood, death, water, soul, fire, air and wrath runes
      equipment: { ...magicGear.equipment, weapon: item.kodaiWand, ...equipment },
      supplies: { spellbook, selectedSpell },
      script: (tick, api) => tick === 1 && attack(api, boss(api).id),
    },
    {
      onTick(tick, engine) {
        if (tick !== 3) return;
        const worn = Object.values(engine.player().equipment).filter((id) => id !== undefined);
        result = { ...engine.getAdjustedTheoreticalDps(), magicDamage: worn.reduce((total, id) => total + (engine.lookupItemStats(id)?.magicDamage ?? 0), 0) };
      },
    },
  );
  return result;
}
// The max hit of a spell of base `base` with `percent` magic damage: the base and a thousandth of it per tenth of a percent.
const withDamage = (base, percent) => Math.floor((base * (1000 + Math.round(percent * 10))) / 1000);

const barrage = 30; // WIKI: Ice Barrage
const trident = 31; // WIKI: Trident of the swamp, Magic / 3 - 2 at 99
for (const pieces of [[], ["head"], ["head", "body"], ["head", "body", "legs"]]) {
  const worn = Object.fromEntries(pieces.map((slot) => [slot, virtus[slot]]));
  const ancient = await preview(worn, "ancient", "Ice Barrage");
  assert.equal(ancient.style, "magic");
  assert.equal(ancient.baseMaxHit, withDamage(barrage, ancient.magicDamage + 3 * pieces.length), `Ice Barrage in ${pieces.length} pieces`);
  // Magic that is not of the Ancient Magicks has the robes' own bonus and no more: a trident's built-in spell.
  const powered = await preview({ ...worn, weapon: 12899 /* Trident of the swamp */ }, "ancient", "Ice Barrage");
  assert.equal(powered.style, "magic");
  assert.equal(powered.baseMaxHit, withDamage(trident, powered.magicDamage), `the trident in ${pieces.length} pieces`);
}
// The second copies of the top and the bottom count as well.
const copies = await preview({ head: 26241, body: 33196, legs: 33198 }, "ancient", "Ice Barrage");
assert.equal(copies.baseMaxHit, withDamage(barrage, copies.magicDamage + 9));
// The full set makes a difference a player sees: more than the same spell without the bonus.
const full = await preview(virtus, "ancient", "Ice Barrage");
assert.ok(full.baseMaxHit > withDamage(barrage, full.magicDamage), `${full.baseMaxHit} with the set's bonus`);
console.log("ok");
