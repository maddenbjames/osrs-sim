// The rat bone weapons in Scurrius' fight: +10 to the max hit against him (a rat), and his giant rats attacked with
// no attack cooldown (his encounter's rules). The weapons themselves, their categories, the bonus and the refusal of
// anything but a rat, are test-rat-bone-weapons-engine.mjs's. Fights of the harness, no browser.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/scurrius.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
// The harness's environment: its loader hooks and the cache.
if (!skip) await loadEnvironment();

const BONE_MACE = 28792;
const BONE_SHORTBOW = 28794;

// The max hit the engine gives the player against its target, as the DPS overlay reads it.
const maxHitAgainst = (engine, targetId, attributes) => {
  const target = engine.worldState.getNpcs().find((npc) => npc.id === targetId);
  const kept = target.formulaStats.attributes;
  target.formulaStats.attributes = attributes;
  engine.player().attackTarget = targetId;
  const { maxHit } = engine.getAdjustedTheoreticalDps();
  target.formulaStats.attributes = kept;
  return maxHit;
};

test("in Scurrius' fight: +10 against him, and his rats a tick apart", { skip }, async () => {
  const scenario = scenarios.find(({ name }) => name === "scurrius/bone-shortbow-kill");
  const maxHits = {};
  const ratShots = [];
  await runScenario(
    {
      ...scenario,
      name: "rat-bone",
      script(tick, api) {
        if (tick === 2) {
          const engine = api.engine;
          maxHits.mace = (engine.player().equipment.weapon = BONE_MACE, [maxHitAgainst(engine, "scurrius", ["rat"]), maxHitAgainst(engine, "scurrius", [])]);
          engine.player().equipment.weapon = BONE_SHORTBOW;
          maxHits.bow = [maxHitAgainst(engine, "scurrius", ["rat"]), maxHitAgainst(engine, "scurrius", [])];
          engine.player().attackTarget = null;
        }
        scenario.script(tick, api);
      },
    },
    {
      onTick: (tick, engine) => {
        for (const event of engine.getLastTickEvents()) {
          if (event.type === "attack_started" && event.sourceId === "player" && event.targetId.startsWith("scurrius-rat")) ratShots.push(tick);
        }
      },
    },
  );
  // The flat 10 on top of whatever the rest of the formula gives.
  assert.equal(maxHits.mace[0] - maxHits.mace[1], 10, JSON.stringify(maxHits));
  assert.equal(maxHits.bow[0] - maxHits.bow[1], 10, JSON.stringify(maxHits));
  // A wave of six, each shot a tick after the last: the 3-tick bow keeps no cooldown on them.
  assert.ok(ratShots.length >= 6, ratShots.join());
  const gaps = ratShots.slice(1).map((tick, n) => tick - ratShots[n]);
  assert.ok(gaps.filter((gap) => gap === 1).length >= 5, `rat shots on ticks ${ratShots.join()}`);
});
