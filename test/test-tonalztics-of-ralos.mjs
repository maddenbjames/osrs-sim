// Tonalztics of Ralos (WIKI: Tonalztics of Ralos; issue #370): a hit is up to three quarters of the maximum ranged
// hit, the charged glaive hits twice and the uncharged once; Division costs 50%, has half as much accuracy again and
// takes an eighth of the target's Magic level off its Defence for each hit that lands, damage or none. The visuals
// are as 46 Fractured Archive and Archive Guardian recordings show them.
import assert from "node:assert/strict";
import { loadEnvironment, loadScenarios, runScenario, scenarioFiles } from "../tools/determinism/harness.mjs";

const { rendering } = await loadEnvironment();
const { getSpecialAttackDefinition } = await import("../client/data/specialAttackDefinitions.js");
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");
const { applySpecialAttackEffects, isDamageIndependentSpecialEffect } = await import("../client/engine/specialAttacks.js");

const CHARGED = 28922;
const UNCHARGED = 28919;
const product = (stages) => (stages ?? []).reduce((total, { numerator, denominator }) => total * (numerator / denominator), 1);
const profile = (weaponId, isSpecialAttack) =>
  selectPlayerAttackProfile({ weaponId, formulaStyle: "ranged", isSpecialAttack, resources: { kind: "none" }, targetSize: 1, targetAttributes: [] });

{
  const thrown = profile(CHARGED, false);
  assert.equal(thrown.kind, "independentMultiHit");
  assert.equal(thrown.maximumFractions.length, 2, "two hits");
  assert.equal(product(thrown.maxHit.stages), 0.75);
  assert.equal(product(thrown.accuracy.attackRollStages), 1);
  const division = profile(CHARGED, true);
  assert.equal(division.maximumFractions.length, 2);
  assert.equal(product(division.maxHit.stages), 0.75);
  assert.equal(product(division.accuracy.attackRollStages), 1.5);
  const single = profile(UNCHARGED, false);
  assert.equal(single.kind, "singleHit");
  assert.equal(product(single.maxHit.stages), 0.75);
  assert.equal(product(profile(UNCHARGED, true).hit.accuracy.attackRollStages), 1.5);
}
{
  for (const weaponId of [CHARGED, UNCHARGED]) {
    const division = getSpecialAttackDefinition(weaponId);
    assert.equal(division.energyCost, 50);
    assert.deepEqual([division.animationId, division.graphicId], [10914, 2725]);
    assert.ok(division.postHitEffects.every(isDamageIndependentSpecialEffect), "a hit that lands for 0 drains too");
  }
  // An eighth of the Magic level, rounded down, for each hit; the level is the target's own.
  const target = { debuffs: { magicDrain: 40 }, formulaStats: { levels: { defence: 225, magic: 250 } } };
  const effects = getSpecialAttackDefinition(CHARGED).postHitEffects;
  applySpecialAttackEffects({}, target, 0, effects, 1, "on-hit");
  assert.equal(target.debuffs.defenceDrain, 31);
  applySpecialAttackEffects({}, target, 12, effects, 1, "on-hit");
  assert.equal(target.debuffs.defenceDrain, 62);
  // A Defence that may not go under a floor stops there.
  const floored = { defenceDrainFloor: 200, debuffs: {}, formulaStats: { levels: { defence: 225, magic: 250 } } };
  applySpecialAttackEffects({}, floored, 5, effects, 1, "on-hit");
  assert.equal(floored.debuffs.defenceDrain, 25);
}
{
  // The renderer's lines (rendering.js FD): the throw and Division, the uncharged glaive as the charged.
  const visual = (weaponId, special) => {
    const drawn = rendering.FD(weaponId, undefined, special);
    return [drawn.attackAnimation, drawn.castSpotanim, drawn.projectileId, drawn.projectileStartHeight, drawn.projectileEndHeight, drawn.projectileStartDelay, drawn.hitSpotanim, drawn.hitSpotanimHeight];
  };
  assert.deepEqual(visual(CHARGED, false), [10923, 2734, 2729, 120, 124, 24, 2732, 109]);
  assert.deepEqual(visual(CHARGED, true), [10914, 2725, 2727, 151, 124, 36, 2731, 109]);
  assert.deepEqual(visual(UNCHARGED, false), visual(CHARGED, false));
}
{
  // In a fight: two hits a throw from the charged glaive, 50% a Division, one hit from the uncharged.
  let scenario;
  for (const file of scenarioFiles()) scenario ??= (await loadScenarios(file)).find((entry) => entry.name === "engine/tonalztics-of-ralos");
  assert.ok(scenario, "the scenario");
  const throws = [];
  const drains = new Set();
  await runScenario(scenario, {
    onTick(tick, engine) {
      const events = engine.getLastTickEvents();
      for (const event of events) if (event.type === "attack_started" && event.sourceId === "player") throws.push({ tick, special: event.usingSpecialAttack, weaponId: event.weaponId, hits: 0 });
      const hits = events.filter((event) => event.type === "hit_applied").length;
      if (hits > 0) throws.find((thrown) => thrown.tick === tick - 2).hits += hits;
      const yama = [...engine.worldState.actors.values()].find((actor) => actor.kind === "npc");
      if (yama.debuffs?.defenceDrain) drains.add(yama.debuffs.defenceDrain);
    },
  });
  const landed = throws.filter((thrown) => thrown.tick <= 236);
  assert.ok(landed.some((thrown) => thrown.special) && landed.some((thrown) => !thrown.special && thrown.weaponId === CHARGED) && landed.some((thrown) => thrown.weaponId === UNCHARGED));
  for (const thrown of landed) assert.equal(thrown.hits, thrown.weaponId === CHARGED ? 2 : 1, JSON.stringify(thrown));
  for (let index = 1; index < landed.length; index++) assert.ok(landed[index].tick - landed[index - 1].tick >= 6, "7 ticks, 6 on Rapid");
  // Yama's Magic is 250: 31 for each hit that lands, as far as its Defence goes (this Yama's stops 80 under).
  // Both hits of the first Division to land did, in this seed.
  assert.deepEqual([...drains], [62, 80]);
}
console.log("ok: Tonalztics of Ralos, the throw, Division and its visuals");
process.exit(0);
