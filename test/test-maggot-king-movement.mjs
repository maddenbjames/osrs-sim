// The Maggot King's movement in his melee phase as the recorded kills and the wiki have it,
// asserted on the determinism harness's scenarios
// (tools/determinism/scenarios/maggot-king.mjs). Their digests say that
// nothing changed; this says what it is.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/maggot-king.mjs";

// Each tick: his tile, the player's, the phase, the slam coming down and the slams that hit.
async function ticksOf(name) {
  const ticks = [];
  await runScenario(scenarios.find((scenario) => scenario.name === "maggot-king/" + name), {
    onTick(tick, engine) {
      const { state } = engine.getEncounterSnapshot();
      ticks[tick] = {
        boss: [...engine.worldState.getNpc("maggot-king").position], player: [...engine.player().position], phase: state.phase, slam: state.slam?.landsAt ?? null,
        slammed: engine.damageHistory.some((hit) => hit.tick === tick && hit.source === "Head slam"),
      };
    },
  });
  return ticks;
}
const middle = (tick) => tick.boss[0] + 2;
// The ticks his slams land on, in the first near rotation.
const landings = (ticks) => [...new Set(ticks.flatMap((tick) => (tick?.phase === "melee" && tick.slam !== null ? [tick.slam] : [])))].filter((n) => ticks[n]?.phase === "melee");

{
  // A player who steps two columns out of the first slam and then stands: on the tick the next slam is due he
  // steps one tile toward the player's column and slams the tick after, 5 ticks from the first (OBS 68 kills). The
  // player is then a column off his middle, so he stands and the slams come 4 ticks apart, each hitting.
  const ticks = await ticksOf("near-afk");
  const [first, second, ...rest] = landings(ticks);
  assert.ok(rest.length >= 3, "slams after the second: " + rest.length);
  assert.equal(Math.abs(middle(ticks[first]) - ticks[first].player[0]), 2);
  assert.equal(second - first, 5);
  assert.equal(Math.abs(ticks[second].boss[0] - ticks[first].boss[0]), 1, "one step");
  for (let n = first; n <= first + 1; n++) assert.deepEqual(ticks[n].boss, ticks[first].boss, "he stands after a slam, on tick " + n);
  let last = second;
  for (const n of rest.filter((n) => n - second < 30)) {
    assert.equal(n - last, 4, "4 ticks to the slam landing on tick " + n);
    assert.deepEqual(ticks[n].boss, ticks[second].boss, "he stands on tick " + n);
    assert.equal(Math.abs(middle(ticks[n]) - ticks[n].player[0]), 1);
    assert.ok(ticks[n].slammed, "the slam on tick " + n + " hits the player");
    last = n;
  }
}
{
  // A player who goes back to two columns off his middle after each slam, hitting him: each slam comes 5 ticks
  // after the last, a step of his before it (WIKI: the punish's timing "drags the boss"), till he is at the end of
  // his reach, where he slams every 4 ticks from where he is (inferred).
  const ticks = await ticksOf("near-punish");
  const all = landings(ticks);
  const gaps = all.slice(1).map((n, i) => [n - all[i], Math.abs(ticks[n].boss[0] - ticks[all[i]].boss[0])]);
  assert.ok(gaps.filter(([gap, steps]) => gap === 5 && steps === 1).length >= 3, JSON.stringify(gaps));
  assert.ok(gaps.every(([gap, steps]) => (gap === 5 && steps === 1) || (gap === 4 && steps === 0)), JSON.stringify(gaps));
  assert.deepEqual(gaps.at(-1), [4, 0]);
}

// Inferred first slam rule: two columns away at the start of the due tick,
// he spends that tick stepping even though the move puts him within reach.
await runScenario({ ...scenarios.find(({ name }) => name === "maggot-king/near-afk"), ticks: 1 }, {
  onTick(tick, engine) {
    const fight = engine.encounter;
    const boss = engine.worldState.getNpc("maggot-king");
    const player = engine.player();
    boss.position = [28, 37]; // near row (ids.js)
    player.position = [32, 36];
    Object.assign(fight, { phase: "melee", movement: "near", nextAt: tick, attacksLeft: 4,
      playerWas: [...player.position], stepChecked: null, slam: null });
    const context = { tick, world: engine.worldState, tickEvents: { emit() {} } };
    const [move] = fight.moveBoss(boss, context);
    assert.deepEqual(move.path, [[29, 37]]);
    boss.position = move.path[0];
    fight.bossTurn(boss, context);
    assert.equal(fight.slam, null, "the first step delays the first slam");
    assert.equal(fight.attacksLeft, 4);
    fight.bossTurn(boss, { ...context, tick: tick + 1 });
    assert.ok(fight.slam);
    assert.equal(fight.attacksLeft, 3);
  },
});
