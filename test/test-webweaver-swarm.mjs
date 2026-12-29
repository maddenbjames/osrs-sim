// WIKI: Webweaver bow, Swarm. Four hits at up to 40% of max hit, rounded up.
import assert from "node:assert/strict";
import { loadEnvironment, loadScenarios, runScenario } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");
const bow = 27655; // CACHE: charged Webweaver bow
const profile = selectPlayerAttackProfile({ weaponId: bow, formulaStyle: "range", isSpecialAttack: true, targetSize: 1, targetAttributes: [] });
assert.deepEqual(profile.maximumFractions, Array(4).fill({ numerator: 2, denominator: 5, rounding: "ceiling" }));
const tour = (await loadScenarios("engine")).find(({ name }) => name === "engine/ranged-weapons");
let seen = false;
await runScenario(tour, {
  onTick(tick, engine) {
    const swarm = engine.getLastTickEvents().some(event =>
      event.type === "attack_started" && event.weaponId === bow && event.usingSpecialAttack);
    if (!swarm) return;
    const hits = engine.worldState.pendingHits.filter(hit => hit.sourceId === "player" && hit.launchTick === tick);
    assert.equal(hits.length, 4);
    assert.ok(hits.every(hit => hit.usingSpecialAttack && hit.impactTick === hits[0].impactTick));
    seen = true;
  },
});
assert.ok(seen, "the ranged tour launched Swarm");
