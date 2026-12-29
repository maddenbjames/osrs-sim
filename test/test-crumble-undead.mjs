// Crumble Undead only on the undead (client/engine/playerAttack/launch.js), on the determinism harness's
// scenarios: engine/spells-standard casts it on Yama, who is not undead (tools/determinism/scenarios/engine.mjs),
// and vorkath's scenarios on the Zombified Spawn, who is (their digests).
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/engine.mjs";

await loadEnvironment();

const REFUSAL = "This spell only affects skeletons, zombies, ghosts and shades.";
const ticks = [];
await runScenario({ ...scenarios.find((scenario) => scenario.name === "engine/spells-standard"), ticks: 20 }, {
  onTick(tick, engine) {
    const events = engine.getLastTickEvents();
    ticks[tick] = {
      messages: events.filter((event) => event.type === "game_message").map((event) => event.segments.map((segment) => segment.text).join("")),
      casts: events.filter((event) => event.type === "spell_cast" || event.type === "projectile" || event.type === "inferno_visual").length,
      target: engine.player().attackTarget ?? null,
      hits: engine.damageHistory.filter((hit) => hit.tick === tick && hit.targetId !== "player").length,
    };
  },
});
const refused = ticks.map((tick, index) => (tick?.messages.includes(REFUSAL) ? index : -1)).filter((index) => index >= 0);
// The tour casts it third, on tick 13 (six ticks apart from tick 1); the game says so once and lets go of the target.
assert.deepEqual(refused, [13], JSON.stringify(refused));
assert.equal(ticks[13].target, null, "the target let go");
// Nothing of it lands: the hit splats after it are Fire Bolt's (tick 7) only, until Water Blast (tick 19).
for (let tick = 14; tick < 19; tick++) assert.equal(ticks[tick].hits, 0, "no hit on tick " + tick);

console.log("ok: Crumble Undead refused on a target that is not undead");
