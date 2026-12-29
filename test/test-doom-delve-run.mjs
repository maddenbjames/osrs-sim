// The Doom of Mokhaiotl's run of delves (client/encounters/doom-of-mokhaiotl/encounter.js, runKey), asserted on
// the determinism harness's scenarios doom/run-delves-5-to-8 and doom/run-delve-1-hands-over
// (tools/determinism/scenarios/doom-of-mokhaiotl.mjs): each kill leads into the next delve, the acid kept but at
// delve 6, delve 8's kill the run's victory; delve 1's hands the run over to the room below with the player.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/doom-of-mokhaiotl.mjs";

await loadEnvironment();

// Each tick of a scenario: the delve, the boss, the acid, the outcome and the game's messages.
async function ticksOf(name) {
  const ticks = [];
  await runScenario(scenarios.find((scenario) => scenario.name === name), {
    onTick(tick, engine) {
      const snapshot = engine.getEncounterSnapshot().state;
      const boss = engine.worldState.getNpc("doom");
      ticks[tick] = {
        delve: snapshot.delve,
        run: snapshot.run,
        boss: boss ? { hp: boss.vitals.hp, maxHp: boss.vitals.maxHp, alive: boss.alive } : null,
        acid: snapshot.acid.length,
        outcome: engine.encounter.getOutcome(),
        messages: engine.getLastTickEvents().filter((event) => event.type === "game_message").map((event) => event.segments.map((segment) => segment.text).join("")),
      };
    },
  });
  return ticks;
}

{
  const ticks = await ticksOf("doom/run-delves-5-to-8");
  assert.equal(ticks[0].run, true);
  // The delves in turn, each as the game names it, each boss with its delve's hitpoints (the wiki's infobox).
  const delveStarts = ticks.flatMap((tick, index) => (tick.messages.find((text) => text.startsWith("Delve level")) ? [[index, tick.messages.find((text) => text.startsWith("Delve level"))]] : []));
  assert.deepEqual(delveStarts.map(([, text]) => text), ["Delve level: 5", "Delve level: 6", "Delve level: 7", "Delve level: 8"]);
  const firstOf = (delve) => ticks.findIndex((tick) => tick.delve === delve);
  for (const [delve, hp] of [[6, 650], [7, 650], [8, 675]]) assert.deepEqual(ticks[firstOf(delve)].boss, { hp, maxHp: hp, alive: true }, `delve ${delve}`);
  // Each next delve starts as the last boss's despawn ends, 7 ticks after his death; the run stays active.
  for (const delve of [6, 7, 8]) {
    const start = firstOf(delve);
    assert.equal(ticks[start - 7].boss.alive, false, `delve ${delve - 1}'s kill, 7 ticks before`);
    assert.equal(ticks[start].outcome.phase, "active");
  }
  // WIKI: the acid carries over between delves, and delve 6 clears it.
  assert.ok(ticks[firstOf(6) - 1].acid > 0);
  assert.equal(ticks[firstOf(6)].acid, 0);
  assert.equal(ticks[firstOf(7)].acid, ticks[firstOf(7) - 1].acid);
  assert.equal(ticks[firstOf(8)].acid, ticks[firstOf(8) - 1].acid);
  // Delve 8's kill is the run's victory.
  assert.equal(ticks.at(-1).outcome.phase, "victory");
  assert.equal(ticks.at(-1).delve, 8);
}

{
  const ticks = await ticksOf("doom/run-delve-1-hands-over");
  // Delve 1's kill is no victory: 7 ticks on, the outcome hands the run to the room below at delve 2, the player carried.
  const death = ticks.findIndex((tick) => tick.boss && !tick.boss.alive);
  assert.ok(death > 0);
  assert.ok(ticks.every((tick) => tick.outcome.phase !== "victory" && tick.outcome.phase !== "resolving"));
  assert.equal(ticks[death + 6].outcome.next, undefined);
  assert.deepEqual(ticks[death + 7].outcome.next, { encounterKind: "doom_of_mokhaiotl_deep", carryPlayer: true, mechanics: { doomDelve: "2", doomRun: "on" } });
}

{
  // A fight of one delve is as it was: its kill is a victory, and its snapshot has no run.
  const ticks = await ticksOf("doom/delve-8-ranged");
  assert.equal(ticks[0].run, undefined);
  assert.equal(ticks.at(-1).outcome.phase, "victory");
}

{
  // A replay rebuild (and Take over) ends as the live run, a fight of one delve as a run: a rebuild captures the
  // encounter's runStartMechanicsKeys into its mechanics, and a key the live run's mechanics lack (doomRun in a fight
  // of one delve) must not come back as `doomRun: undefined`.
  for (const name of ["doom/delve-1-ranged", "doom/delve-5-burrow", "doom/run-delves-5-to-8", "doom/run-delve-1-hands-over"]) {
    const result = await runScenario(scenarios.find((scenario) => scenario.name === name));
    assert.equal(result.replayMatches, true, `${name}: ${JSON.stringify(result.replayDifference)}`);
  }
}

console.log("doom delve run ok");
