// The Judge of Yama's choice of attack (judgeTiming, fullFightData.js). OBS (84 visits in 43 recorded duo kills): his
// first two attacks send spells; from the third on he throws a fireball when the player stood on the last stone or the
// platform (row 46 or further) at the end of the tick before, and sends spells again when not.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/yama-full.mjs";
import { judgeFireball, judgeTiming } from "../client/encounters/yama/fullFightData.js";

const attacks = []; // { number, there, fireball }
for (const name of ["yama-full/specials-land", "yama-full/waits-on-the-stones"]) {
  let row = null;
  let seen = 0;
  await runScenario(scenarios.find((scenario) => scenario.name === name), {
    onTick(tick, engine) {
      const full = engine.encounter.full;
      if (!full.judge) seen = 0;
      else if (full.judge.attacks > seen) {
        seen = full.judge.attacks;
        const fireball = full.fireballs.some((thrown) => thrown.landTick === tick + judgeFireball.flightTicks);
        attacks.push({ name, tick, number: seen, there: row >= judgeFireball.fromY, fireball });
      }
      row = engine.player().position[1];
    },
  });
}

assert.equal(judgeTiming.spellAttacks, 2);
for (const attack of attacks) assert.equal(attack.fireball, attack.number > 2 && attack.there, JSON.stringify(attack));
assert.ok(attacks.some((attack) => attack.number === 3 && attack.fireball), "a third attack that is a fireball: " + JSON.stringify(attacks.filter((attack) => attack.number === 3)));
assert.ok(attacks.some((attack) => attack.number >= 3 && !attack.fireball), "spells from the third attack on, with the player short of the last stone");
