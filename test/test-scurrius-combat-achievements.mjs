// Scurrius's combat achievements (client/encounters/scurrius/combatAchievements.js): his own judges on made-up runs,
// and what his observer sees of real fights of the harness, in each lair. No browser.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/scurrius.mjs";

await loadEnvironment(); // its module hooks resolve the client's web-root imports
const { getCombatAchievements } = await import("../client/combatAchievements/tracker.js");
const { newRun } = await import("../client/combatAchievements/runs.js");
const { scurriusCombatAchievements } = await import("../client/encounters/scurrius/combatAchievements.js");

const BONE_SHORTBOW = 28794;
const TWISTED_BOW = 20997;

const achievements = getCombatAchievements("scurrius");
assert.deepEqual(achievements.tasks.map((task) => [task.name, task.tracked]), [
  ["Scurrius Novice", true],
  ["Sit Rat", true],
  ["Scurrius Champion", true],
  ["Perfect Scurrius", true],
  ["Efficient Pest Control", true],
]);

{
  // His judges on made-up runs.
  const task = (name) => achievements.tasks.find((t) => t.name === name);
  const fight = (facts = {}, hits = {}) => Object.assign(newRun("scurrius", 0), { ended: "kill", killTick: 50, lastTick: 50, hits, facts });
  const solo = { privateInstance: true };
  const lair = { privateInstance: false };

  assert.equal(task("Sit Rat").check(fight({ ...solo, finisher: BONE_SHORTBOW })), true);
  assert.equal(task("Sit Rat").check(fight({ ...solo, finisher: TWISTED_BOW })), false);
  assert.equal(task("Sit Rat").check(fight({ ...lair, finisher: BONE_SHORTBOW })), false, "the public lair is not a private instance");
  assert.ok(task("Sit Rat").failed(fight({ ...lair })));

  assert.equal(task("Perfect Scurrius").check(fight(solo)), true);
  assert.equal(task("Perfect Scurrius").check(fight({ ...solo, swipeDamage: true })), false);
  assert.equal(task("Perfect Scurrius").check(fight({ ...solo, unprayed: true })), false);
  assert.equal(task("Perfect Scurrius").check(fight(solo, { "Falling bricks": { count: 1, damage: 14, damaged: 1 } })), false);
  assert.equal(task("Perfect Scurrius").check(fight(solo, { "Giant rat": { count: 3, damage: 4, damaged: 2 } })), true, "his rats' bites are not his attacks");
  assert.equal(task("Perfect Scurrius").check(fight(lair)), false);

  assert.equal(task("Efficient Pest Control").check(fight({ pestControl: true })), true);
  assert.equal(task("Efficient Pest Control").check(fight({})), false);
}

{
  // His observer on made-up ticks: a hit of his of each kind, and rats dying.
  const engineAt = (tick, { history = [], rats = [], boss = { id: "scurrius", npcTypeId: 7222, alive: true } } = {}) => ({
    getState: () => ({ currentTick: tick }),
    worldState: { getNpcs: () => [boss, ...rats] },
    player: () => ({ equipment: { weapon: BONE_SHORTBOW } }),
    damageHistory: history,
  });
  const observe = (facts, engine) => scurriusCombatAchievements.observe({}, facts, { events: [], engine });
  const hit = (attackType, effectiveDamage, prayedCorrectly) => ({ targetId: "player", source: "Scurrius", attackType, effectiveDamage, prayedCorrectly });

  const swiped = {};
  observe(swiped, engineAt(1, { history: [hit("melee", 0, false)] }));
  assert.equal(swiped.swipeDamage, undefined, "a swipe that missed");
  observe(swiped, engineAt(2, { history: [hit("melee", 0, false), hit("melee", 9, false)] }));
  assert.equal(swiped.swipeDamage, true);

  const prayed = {};
  observe(prayed, engineAt(1, { history: [hit("magic", 0, true), hit("range", 0, true)] }));
  assert.equal(prayed.unprayed, undefined);
  observe(prayed, engineAt(2, { history: [hit("magic", 0, true), hit("range", 0, true), hit("range", 0, false)] }));
  assert.equal(prayed.unprayed, true, "a fur ball not prayed against, even a 0");

  const rat = (n, alive = true) => ({ id: "scurrius-rat-" + n, alive });
  const wave = [0, 1, 2, 3, 4, 5];
  const fast = {};
  observe(fast, engineAt(10, { rats: wave.map((n) => rat(n)) }));
  for (const n of wave) observe(fast, engineAt(11 + n, { rats: wave.map((m) => rat(m, m > n)) }));
  assert.equal(fast.privateInstance, true);
  assert.deepEqual(fast.ratDeaths, [11, 12, 13, 14, 15, 16]);
  assert.equal(fast.pestControl, true, "six rats in 5 ticks");
  const slow = {};
  observe(slow, engineAt(10, { rats: wave.map((n) => rat(n)) }));
  for (const n of wave) observe(slow, engineAt(11 + 2 * n, { rats: wave.map((m) => rat(m, m > n)) }));
  assert.equal(slow.pestControl, undefined, "six rats in 10 ticks");

  const dead = {};
  observe(dead, engineAt(50, { boss: { id: "scurrius", npcTypeId: 7221, alive: false } }));
  assert.equal(dead.privateInstance, false);
  assert.equal(dead.finisher, BONE_SHORTBOW);
}

// What his observer makes of a whole fight of the harness: the scenario's gear, seed and infinite health, shooting
// each of his rats once, the next a tick later as a player would (an arrow kills a rat as it lands, 2 to 3 ticks on),
// then him.
async function observed(name, mechanics = {}) {
  const scenario = scenarios.find((s) => s.name === name);
  const facts = {};
  const shot = new Set();
  const script = (tick, api) => {
    const target = api.npcs().find((npc) => npc.npcTypeId === 7223 && npc.alive && !shot.has(npc.id))?.id ?? "scurrius";
    if (api.player().attackTarget !== target) api.act({ type: "attackTarget", targetId: target });
  };
  const noteShots = (engine) => {
    for (const event of engine.getLastTickEvents()) if (event.type === "attack_started" && event.sourceId === "player") shot.add(event.targetId);
  };
  await runScenario({ ...scenario, script, name: `ca-${name}`, mechanics: { ...scenario.mechanics, ...mechanics } }, {
    onTick: (tick, engine) => {
      noteShots(engine);
      scurriusCombatAchievements.observe({}, facts, { events: engine.getLastTickEvents(), engine });
    },
  });
  return facts;
}

{
  // The rat bone shortbow, solo: a private instance, finished with a ratbane weapon, a wave down a rat a tick.
  const facts = await observed("scurrius/bone-shortbow-kill");
  assert.equal(facts.privateInstance, true);
  assert.equal(facts.finisher, BONE_SHORTBOW);
  assert.equal(facts.pestControl, true, `rats died on ticks ${facts.ratDeaths.join()}`);
}
{
  // The same in the public lair: not a private instance.
  const facts = await observed("scurrius/bone-shortbow-kill", { scurriusLair: "public" });
  assert.equal(facts.privateInstance, false);
}

console.log("scurrius combat achievements ok");
