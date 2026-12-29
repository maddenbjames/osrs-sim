// The twin weapons (WIKI: Multi-hit weapons): Sulphur blades, Glacial temotli, Earthbound tecpatl, Infernal tecpatl
// and Torag's hammers hit twice an attack, each hit rolled on its own up to half the max hit, the odd point to the
// second. The Infernal tecpatl has 10% demonbane (WIKI: Infernal tecpatl).
import assert from "node:assert/strict";
import { loadEnvironment, loadScenarios, runScenario, scenarioFiles } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");

const TWINS = [29084, 29889, 30957, 33243, 4747, 4958, 4959, 4960, 4961];
const profile = (weaponId, extra = {}) =>
  selectPlayerAttackProfile({ weaponId, formulaStyle: "melee_slash", isSpecialAttack: false, targetSize: 1, targetAttributes: [], ...extra });
const product = (stages) => (stages ?? []).reduce((total, { numerator, denominator }) => total * (numerator / denominator), 1);

for (const weaponId of TWINS) {
  const twin = profile(weaponId);
  assert.equal(twin.kind, "independentMultiHit", String(weaponId));
  assert.deepEqual(twin.maximumFractions, [{ numerator: 1, denominator: 2 }, { numerator: 1, denominator: 2, rounding: "ceiling" }]);
  assert.equal(twin.accuracy.kind, "standard", "each hit has the attack's own roll");
}
// Torag's hammers broken, and a weapon that is no twin: one hit.
for (const weaponId of [4962, 4151, 4587]) assert.equal(profile(weaponId).kind, "singleHit", String(weaponId));
// A spell cast with a twin weapon in hand is the spell's one hit.
assert.equal(profile(29084, { formulaStyle: "magic", resources: { kind: "spell", spellId: "Fire Surge" } }).kind, "singleHit");
// The Infernal tecpatl against a demon: 10% more accuracy and damage; the others none.
{
  const demon = { targetAttributes: ["demon"], demonbaneVulnerability: 1 };
  assert.equal(product(profile(33243, demon).maxHit.stages), 1.1);
  assert.equal(product(profile(33243, demon).accuracy.attackRollStages), 1.1);
  assert.equal(product(profile(30957, demon).maxHit.stages), 1);
  assert.equal(product(profile(33243).maxHit.stages), 1);
}
{
  // In a fight: every attack is two hitsplats on one tick, and the two maxima are the max hit's halves.
  let scenario;
  for (const file of scenarioFiles()) scenario ??= (await loadScenarios(file)).find((entry) => entry.name === "engine/twin-weapons");
  assert.ok(scenario, "the scenario");
  const attacks = [];
  let previewChecked = 0;
  await runScenario(scenario, {
    onTick(tick, engine) {
      const events = engine.getLastTickEvents();
      for (const event of events) if (event.type === "attack_started" && event.sourceId === "player") attacks.push({ tick, weaponId: event.weaponId, hits: 0 });
      const hits = events.filter((event) => event.type === "hit_applied").length;
      if (hits > 0) {
        const attack = attacks.findLast((entry) => entry.tick <= tick && entry.hits === 0);
        assert.ok(attack, "a hit has its attack");
        attack.hits += hits;
      }
      const preview = engine.getAdjustedTheoreticalDps();
      if (preview && TWINS.includes(engine.player().equipment.weapon)) {
        assert.equal(preview.hits.length, 2);
        const [first, second] = preview.hits.map((hit) => hit.maximumRolledDamage);
        assert.ok(second === first || second === first + 1, `${first} and ${second}`);
        assert.equal(first, Math.floor((first + second) / 2));
        previewChecked++;
      }
    },
  });
  assert.ok(previewChecked > 50);
  const landed = attacks.filter((entry) => entry.tick < 118);
  assert.ok(new Set(landed.map((entry) => entry.weaponId)).size >= 5, "all five were swung");
  for (const entry of landed) assert.equal(entry.hits, 2, JSON.stringify(entry));
}
console.log("ok: twin weapons, two hits of half the max hit each");
process.exit(0);
