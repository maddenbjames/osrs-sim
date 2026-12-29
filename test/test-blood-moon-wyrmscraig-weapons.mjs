// The crimson kisten, Blisterwood stakes and Hallowfell (WIKI: each item's page), and the ham joint: the parts the
// determinism scenarios do not pin down on their own.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { scenarios as engineScenarios } from "../tools/determinism/scenarios/engine.mjs";

const { objTypeLoader } = await loadEnvironment();
const { getItemEquipmentStats } = await import("../client/engine/equipmentStats.js");
const { getWeaponCategory } = await import("../client/data/weaponCategories.js");
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");
const { getSuccessfulRollsOutcomes } = await import("../client/engine/playerAttack/plan.js");
const { getHallowfellCleaveTiles } = await import("../client/engine/playerAttack/launch.js");
const { computeFormulaStages } = await import("../client/engine/playerAttack/formula.js");
const { getSpecialAttackDefinition } = await import("../client/data/specialAttackDefinitions.js");

const KISTEN = 33631;
const STAKE = 33716;
const HALLOWFELL = 34027;
const HAM_JOINT = 23360;

test("the cache gives each weapon the wiki's bonuses, speed and range", () => {
  const stats = (id) => getItemEquipmentStats(id, objTypeLoader);
  assert.deepEqual(
    [stats(KISTEN).attackCrush, stats(KISTEN).meleeStrength, stats(KISTEN).attackSpeed, getWeaponCategory(KISTEN)],
    [80, 56, 4, "spiked"],
  );
  assert.deepEqual(
    [stats(STAKE).attackRanged, stats(STAKE).rangedStrength, stats(STAKE).attackSpeed, stats(STAKE).attackRange, getWeaponCategory(STAKE)],
    [16, 14, 3, 6, "thrown"],
  );
  assert.deepEqual(
    [stats(HALLOWFELL).attackSlash, stats(HALLOWFELL).attackCrush, stats(HALLOWFELL).meleeStrength, stats(HALLOWFELL).prayer, stats(HALLOWFELL).attackSpeed],
    [117, 25, 110, 4, 6],
  );
  assert.equal(getWeaponCategory(HALLOWFELL), "2h_sword");
  assert.deepEqual([stats(HAM_JOINT).attackSpeed, getWeaponCategory(HAM_JOINT)], [3, "blunt"]);
});

test("Brutal Swing: 50%, against crush, four rolls in one hit", () => {
  const definition = getSpecialAttackDefinition(KISTEN);
  assert.equal(definition.energyCost, 50);
  assert.equal(definition.defenceStyle, "melee_crush");
  const profile = selectPlayerAttackProfile({ weaponId: KISTEN, isSpecialAttack: true, formulaStyle: "melee_crush", targetAttributes: [] });
  assert.equal(profile.hit.damage.kind, "bySuccessfulRolls");
  assert.equal(profile.hit.damage.rolls, 4);
  // No special on an ordinary swing.
  assert.equal(selectPlayerAttackProfile({ weaponId: KISTEN, formulaStyle: "melee_crush", targetAttributes: [] }).hit.damage.kind, "uniformToMaxHit");
});

test("Brutal Swing deals 70-110% of the max hit for one success, 20% more on both ends for each further one", () => {
  const { damage } = selectPlayerAttackProfile({ weaponId: KISTEN, isSpecialAttack: true, formulaStyle: "melee_crush", targetAttributes: [] }).hit;
  const range = (outcomes) => [Math.min(...outcomes.map((o) => o.damage)), Math.max(...outcomes.map((o) => o.damage))];
  const total = (outcomes) => outcomes.reduce((sum, o) => sum + o.weight, 0);
  // A roll that succeeds half the time: any of four succeeds 15 times in 16.
  const half = getSuccessfulRollsOutcomes(0.5, damage, 50);
  assert.equal(half.anyChance, 15 / 16);
  assert.ok(Math.abs(total(half.outcomes) - 1) < 1e-9);
  assert.deepEqual(range(half.outcomes), [35, 85]); // 70% of 50 to 170%
  // Exactly one success of four, given any: 4/16 of the 15/16.
  const oneSuccess = half.outcomes.filter((o) => o.damage < 45).reduce((sum, o) => sum + o.weight, 0);
  assert.ok(Math.abs(oneSuccess - (4 / 15) * (10 / 21)) < 1e-9); // 35-44 of the band 35-55
  // Sure to hit: as if all four succeeded, 130-170%.
  const sure = getSuccessfulRollsOutcomes(1, damage, 50);
  assert.equal(sure.anyChance, 1);
  assert.deepEqual(range(sure.outcomes), [65, 85]);
  // Rounded down: a max hit of 47 gives 32-51 for one success.
  assert.deepEqual(range(getSuccessfulRollsOutcomes(1e-9, damage, 47).outcomes.filter((o) => o.weight > 0.5 / 20)), [32, 51]);
});

test("Blisterwood stakes have 25% more accuracy and damage against a vampyre of any tier, and nothing more elsewhere", () => {
  const stages = (weaponId, targetAttributes) =>
    computeFormulaStages({ weaponId, targetAttributes, resources: { kind: "none" }, demonbaneVulnerability: 1 });
  for (const tier of ["vampyre1", "vampyre2", "vampyre3"]) {
    assert.deepEqual(stages(STAKE, [tier]).attackRollStages, [{ numerator: 125, denominator: 100 }], tier);
    assert.deepEqual(stages(STAKE, [tier]).maxHitStages, [{ numerator: 125, denominator: 100 }], tier);
  }
  assert.deepEqual(stages(STAKE, ["demon"]).attackRollStages, []);
  assert.deepEqual(stages(STAKE, []).maxHitStages, []);
  assert.deepEqual(stages(22804 /* Dragon knife */, ["vampyre1"]).maxHitStages, []);
});

test("Hallowfell cleaves the three tiles in front and the two beside, turned to the target", () => {
  const tiles = (target) => getHallowfellCleaveTiles({ position: [10, 10] }, target).map((tile) => tile.join(","));
  // North, a 1x1 target.
  assert.deepEqual(tiles({ position: [10, 11], size: 1 }).sort(), ["11,10", "11,11", "10,11", "9,10", "9,11"].sort());
  // East.
  assert.deepEqual(tiles({ position: [11, 10], size: 1 }).sort(), ["11,9", "11,10", "11,11", "10,9", "10,11"].sort());
  // A 3x3 to the south whose nearest tile is straight below.
  assert.deepEqual(tiles({ position: [9, 7], size: 3 }).sort(), ["9,9", "10,9", "11,9", "9,10", "11,10"].sort());
});

test("each Hallowfell swing hits at most two others, each once (the half max hit: maximumHitScale, as the venator bow)", async () => {
  const scenario = engineScenarios.find((s) => s.name === "engine/hallowfell-cleave");
  const swings = new Map();
  await runScenario(scenario, {
    onTick(tick, engine) {
      for (const event of engine.getLastTickEvents() ?? []) {
        if (event.type === "hit_applied" && /^inferno_nibbler/.test(event.targetId)) {
          const list = swings.get(tick) ?? [];
          list.push(event);
          swings.set(tick, list);
        }
      }
    },
  });
  const sizes = [...swings.values()].map((hits) => hits.length);
  assert.ok(sizes.some((size) => size === 3), "some swing hits three nibblers: " + sizes);
  for (const hits of swings.values()) {
    assert.ok(hits.length <= 3);
    assert.equal(new Set(hits.map((hit) => hit.targetId)).size, hits.length, "no nibbler is hit twice by one swing");
  }
});
