// The Mad Angel's combat achievements (client/encounters/mad-angel/combatAchievements.js): on her scripted fights
// (tools/determinism/scenarios/mad-angel.mjs), each tick read as the tracker reads it (runs.js, observeTick), and on
// made-up ticks.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/mad-angel.mjs";

await loadEnvironment(); // its module hooks resolve the client's web-root imports
const { getCombatAchievements } = await import("../client/combatAchievements/tracker.js");
const { newRun, observeTick } = await import("../client/combatAchievements/runs.js");
const { madAngelCombatAchievements: angel } = await import("../client/encounters/mad-angel/combatAchievements.js");

const achievements = getCombatAchievements("mad_angel");
const task = (name) => achievements.tasks.find((each) => each.name === name);

{
  // All nine of the wiki's tasks are hers, and all are judged: three by the shared judges, six by her own.
  assert.equal(achievements.tasks.length, 9);
  assert.ok(achievements.tasks.every((each) => each.tracked), "untracked: " + achievements.tasks.filter((each) => !each.tracked).map((each) => each.name));
  assert.equal(task("Mad Angel Adept").check({}, { kills: 25 }), true);
  assert.equal(task("Mad Angel Veteran").check({}, { kills: 49 }), false);
  assert.equal(task("This Is Madness").check({}, { streak: 15 }), true);
}

// A scripted fight, read tick by tick as the tracker reads it.
async function runOf(name) {
  const run = newRun("mad_angel", 0);
  await runScenario(scenarios.find((scenario) => scenario.name === "mad-angel/" + name), {
    onTick(tick, engine) {
      observeTick(run, engine, engine.getLastTickEvents(), achievements);
    },
  });
  return run;
}

{
  // Every ball bounced, every cleave stepped out of, every smite prayed on its tick, the Obligator: nothing of her
  // specials on the player; three of her enraged smites prayed perfectly with an attack after each; an enraged blast
  // juggled. The Obligator is a weapon, and the counter steps out of the cleaves rather than attacking between them.
  const run = await runOf("countered");
  assert.equal(run.ended, "kill");
  assert.equal(task("Perfect Mad Angel").check(run), true);
  assert.equal(task("Smite Fight").check(run), true);
  assert.equal(task("Juggling Act").check(run), true);
  assert.equal(task("Dancing Queen").check(run), false);
  assert.equal(task("The Pen Is Mightier").check(run), false);
}

{
  // Standing still behind Protect from Melee: her cleaves and the ball's explosions land, no smite is prayed and no
  // ball bounced.
  const run = await runOf("obligator-kill");
  assert.equal(run.ended, "kill");
  assert.ok((run.hits["Sweep"]?.damaged ?? 0) > 0 || (run.hits["Exploding light"]?.damaged ?? 0) > 0);
  assert.equal(task("Perfect Mad Angel").check(run), false);
  assert.ok(task("Perfect Mad Angel").failed(run));
  assert.equal(task("Smite Fight").check(run), false);
  assert.equal(task("Juggling Act").check(run), false);
}

// Made-up ticks: her snapshot's state and the tick's events.
const attackOnHer = { type: "attack_started", sourceId: "player", targetId: "mad-angel", style: "melee" };
const bounce = { type: "inferno_visual", graphics: [{ spotAnimId: 4017 }] };
const observe = (facts, state, events = []) => angel.observe(state, facts, { events });
const judged = (name, facts) => task(name).check({ ...newRun("mad_angel", 0), facts });

{
  // Dancing Queen: six attacks in a row, each with a dodge's reward, enraged; one without starts the count again.
  const dodges = (count, { enraged = true, breakAt = -1 } = {}) => {
    const facts = {};
    for (let n = 0; n < count; n++) {
      observe(facts, { enraged, sideDodged: n !== breakAt });
      observe(facts, { enraged, sideDodged: false }, [attackOnHer]);
    }
    return facts;
  };
  assert.equal(judged("Dancing Queen", dodges(6)), true);
  assert.equal(judged("Dancing Queen", dodges(5)), false);
  assert.equal(judged("Dancing Queen", dodges(6, { enraged: false })), false, "before her enrage");
  assert.equal(judged("Dancing Queen", dodges(9, { breakAt: 3 })), false, "five, one without, then five");
  assert.equal(judged("Dancing Queen", dodges(10, { breakAt: 3 })), true, "six after the one without");
}

{
  // Smite Fight: three in a row with a perfect prayer's reward.
  const facts = {};
  for (let n = 0; n < 3; n++) {
    observe(facts, { enraged: true, maxHitEarned: true });
    observe(facts, { enraged: true }, [attackOnHer]);
  }
  assert.equal(judged("Smite Fight", facts), true);
  const two = {};
  for (let n = 0; n < 2; n++) {
    observe(two, { enraged: true, maxHitEarned: true });
    observe(two, { enraged: true }, [attackOnHer]);
  }
  observe(two, { enraged: true }, [attackOnHer]);
  observe(two, { enraged: true, maxHitEarned: true });
  observe(two, { enraged: true }, [attackOnHer]);
  assert.equal(judged("Smite Fight", two), false, "two, one without, then one");
}

{
  // Juggling Act: an enraged blast's three bounces, an attack between the first and second and between the second and
  // third (one on a bounce's tick comes before it).
  const juggle = ({ enraged = true, skipGap = -1, attackOnBounce = false } = {}) => {
    const facts = {};
    const blast = { name: "blast", startedAt: 100 };
    observe(facts, { enraged, special: blast });
    for (let n = 0; n < 3; n++) {
      if (n > 0 && n !== skipGap && !attackOnBounce) observe(facts, { enraged, special: blast }, [attackOnHer]);
      observe(facts, { enraged, special: blast }, n > 0 && n !== skipGap && attackOnBounce ? [attackOnHer, bounce] : [bounce]);
    }
    return facts;
  };
  assert.equal(judged("Juggling Act", juggle()), true);
  assert.equal(judged("Juggling Act", juggle({ attackOnBounce: true })), true);
  assert.equal(judged("Juggling Act", juggle({ skipGap: 2 })), false);
  assert.equal(judged("Juggling Act", juggle({ enraged: false })), false, "a calm blast");
}

{
  // The Pen Is Mightier: no weapon worn at any tick.
  const run = newRun("mad_angel", 0);
  assert.equal(task("The Pen Is Mightier").check(run), true);
  run.weapons.add(34715);
  assert.equal(task("The Pen Is Mightier").check(run), false);

  // Mad Angel Speed-Runner: the first five kills of a visit within 10 minutes (1000 ticks).
  const speed = task("Mad Angel Speed-Runner");
  assert.equal(speed.check({}, { killTicks: [200, 200, 200, 200, 200] }), true);
  assert.equal(speed.check({}, { killTicks: [200, 200, 200, 200, 201] }), false);
  assert.equal(speed.check({}, { killTicks: [100, 100, 100, 100, 100, 100] }), false, "the first five only");
}

console.log("mad-angel combat achievements ok");
