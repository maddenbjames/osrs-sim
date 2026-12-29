// The Doom of Mokhaiotl's combat achievements (client/encounters/doom-of-mokhaiotl/combatAchievements.js), on
// made-up fights.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment(); // its module hooks resolve the client's web-root imports
const { createCombatAchievementsTracker, getCombatAchievements } = await import("../client/combatAchievements/tracker.js");
const { createCombatAchievementsStore } = await import("../client/combatAchievements/store.js");
const { newRun } = await import("../client/combatAchievements/runs.js");
const memoryStorage = () => {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) };
};

{
  // His delve levels, Doom Crawler and Mokhaiotl Drift.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((t) => t.name === name);
  const hit = (count, extra = {}) => ({ count, damage: 0, damaged: 0, unprayed: 0, unprayedDamaged: 0, ...extra });
  const fight = (hits = {}, more = {}) => Object.assign(newRun("x", 0), { ended: "kill", killTick: 50, lastTick: 50, hits }, more);
  const fails = (kind, name, run) => Boolean(task(kind, name).failed(run));
  assert.equal(task("doom_of_mokhaiotl", "Doom Adept").check(fight({}, { facts: { delve: 3 } })), true);
  assert.equal(task("doom_of_mokhaiotl", "Doom Veteran").check(fight({}, { facts: { delve: 7 } })), false);
  assert.equal(task("doom_of_mokhaiotl", "Doom Crawler").check(fight({}, { facts: { delve: 1 }, killTick: 49 })), true);
  assert.equal(task("doom_of_mokhaiotl", "Doom Crawler").check(fight({}, { facts: { delve: 1 }, killTick: 50 })), false, "50 ticks are 30 seconds");
  assert.equal(task("doom_of_mokhaiotl", "Mokhaiotl Drift").check(fight({}, { facts: { delve: 8, burrowEnded: true } })), false);
}

{
  // Exposed Doom and Mopping up.
  const task = (kind, name) => getCombatAchievements(kind).tasks.find((each) => each.name === name);
  const engine = ({ tick = 10, player = {}, npcs = [] } = {}) => ({
    getState: () => ({ currentTick: tick }), player: () => player, worldState: { getNpcs: () => npcs }, damageHistory: [],
  });

  const { doomOfMokhaiotlCombatAchievements: doom } = await import("../client/encounters/doom-of-mokhaiotl/combatAchievements.js");
  const punished = (state, attackKind = "melee_slash") => {
    const run = newRun("doom_of_mokhaiotl", 0);
    doom.observe(state, run.facts, { events: [], run, engine: engine({ tick: 20 }) });
    doom.observe({}, run.facts, { events: [{ type: "attack_started", sourceId: "player", targetId: "doom", attackKind }], run, engine: engine({ tick: 21 }) });
    return task("doom_of_mokhaiotl", "Exposed Doom").check(Object.assign(run, { killTick: 22 }));
  };
  assert.equal(punished({ charging: true, burrowed: false, shieldPoints: null }), true);
  assert.equal(punished({ charging: true, burrowed: false, shieldPoints: 300 }), false, "his demonic shield");
  assert.equal(punished({ charging: true, burrowed: false, shieldPoints: null }, "ranged"), false);
  assert.equal(punished({ charging: false }), false);

  const mopping = (pools) => {
    const run = newRun("doom_of_mokhaiotl", 0);
    const acid = Array.from({ length: pools }, (_, x) => [10 + x, 5]);
    for (let step = 0; step <= pools; step++) {
      const shield = step < pools ? [{ id: "doom-earthen-shield", position: [9 + step, 4] }] : [];
      doom.observe({ acid: acid.slice(step) }, run.facts, { events: [], run, engine: engine({ tick: step, npcs: shield }) });
    }
    return task("doom_of_mokhaiotl", "Mopping up").check(run);
  };
  assert.equal(mopping(8), true);
  assert.equal(mopping(7), false);
}


{
  // The Doom's run of delves (client/encounters/doom-of-mokhaiotl/encounter.js, runKey): delve 1's fight hands the run to
  // the room below, and the tracker keeps the two as one run (runs.js, continueRun); the tasks of levels 1 to 8 read it all.
  const { newRun, continueRun, runsOf, runKillTicks } = await import("../client/combatAchievements/runs.js");
  const task = (name) => getCombatAchievements("doom_of_mokhaiotl").tasks.find((each) => each.name === name);
  const { doomOfMokhaiotlCombatAchievements: doom } = await import("../client/encounters/doom-of-mokhaiotl/combatAchievements.js");
  const engine = ({ tick = 1, equipment = { weapon: 4151, shield: 12954 }, prayer = 70 } = {}) => ({
    getState: () => ({ currentTick: tick }), player: () => ({ equipment, prayerState: { points: prayer } }), worldState: { getNpcs: () => [] },
  });
  // Delve 1's fight (300 ticks), then the room below from delve 2 to delve 8's kill.
  const whole = ({ second = {}, first = {}, secondTicks = 400 } = {}) => {
    const one = newRun("doom_of_mokhaiotl", 0);
    doom.observe({ delve: 1, run: true, acid: [] }, one.facts, { events: [], run: one, engine: engine(first) });
    one.lastTick = 300;
    const two = newRun("doom_of_mokhaiotl", 0);
    continueRun(two, one);
    for (const delve of [2, 5, 8]) doom.observe({ delve, run: true, acid: [] }, two.facts, { events: [], run: two, engine: engine(second) });
    return Object.assign(two, { killTick: secondTicks, lastTick: secondTicks, ended: "kill" });
  };
  const run = whole();
  assert.equal(runsOf(run).length, 2);
  assert.equal(runKillTicks(run), 700, "delve 1's 300 ticks and the room below's 400");
  for (const name of ["Grub Patrol", "Perfect Doom", "Mine's Better", "The Praying Mantis", "Duel of Mokhaiotl", "Darkness Is Your Ally?", "Doom Chaser", "Doom Racer"]) {
    assert.equal(task(name).check(run), true, name);
  }
  // The speed tasks: "less than" 10:00 and 7:15, from delve 1's start.
  assert.equal(task("Doom Racer").check(whole({ secondTicks: 425 })), false, "725 ticks are 7:15");
  assert.equal(task("Doom Chaser").check(whole({ secondTicks: 425 })), true);
  // What happened in delve 1's fight counts: no shield there fails Mine's Better.
  assert.equal(task("Mine's Better").check(whole({ first: { equipment: { weapon: 4151 } } })), false);
  // A two-handed weapon equipped is no failure of Duel; an attack with one is.
  assert.equal(task("Darkness Is Your Ally?").check(whole({ second: { equipment: { weapon: 21015 /* Bone claws */, shield: 12954 } } })), true);
  // Duel (WIKI: "only damaging the boss with one-handed melee attacks"): an attack fails it as its hit does damage, the
  // weapon the attack started with (the event's weaponId).
  const dueled = (attack, damage, { lands = 3, equipment } = {}) => {
    const duel = whole();
    const started = { type: "attack_started", sourceId: "player", targetId: "doom", impactDelayTicks: lands - 1, ...attack };
    doom.observe({ delve: 8, run: true, acid: [] }, duel.facts, { events: [started], run: duel, engine: engine({ tick: 1 }) });
    doom.observe({ delve: 8, run: true, acid: [] }, duel.facts, { events: [], run: duel, engine: engine({ tick: 2, equipment }) });
    const hit = { type: "hit_applied", targetId: "doom", damage, attackKind: attack.attackKind };
    doom.observe({ delve: 8, run: true, acid: [] }, duel.facts, { events: [hit], run: duel, engine: engine({ tick: lands, equipment }) });
    return task("Duel of Mokhaiotl").check(duel);
  };
  const ranged = { style: "range", attackKind: "range_arrow", weaponId: 20997 };
  const whip = { style: "melee", attackKind: "melee_slash", weaponId: 4151 };
  assert.equal(dueled(ranged, 12), false, "a ranged hit that damages him");
  assert.equal(dueled(ranged, 0), true, "a ranged attack that misses, or hits a 0");
  assert.equal(dueled({ style: "melee", attackKind: "melee_slash", weaponId: 21015 /* Dinh's bulwark, two-handed */ }, 30), false, "a two-handed melee hit");
  assert.equal(dueled(whip, 30), true, "a one-handed melee hit");
  assert.equal(dueled(whip, 30, { lands: 1, equipment: { weapon: 21015, shield: 12954 } }), true, "a whip's hit, the two-handed weapon equipped after it started");
  // A grub absorbed (a "Demonic larva" hit) fails Grub Patrol and Perfect Doom; any damage fails Perfect Doom.
  const grub = whole();
  runsOf(grub)[0].hits["Demonic larva"] = { count: 1, damage: 1, damaged: 1, unprayed: 0, unprayedDamaged: 0 };
  assert.equal(task("Grub Patrol").check(grub), false);
  assert.equal(task("Grub Patrol").failed(grub), "A grub was absorbed.");
  assert.equal(task("Perfect Doom").check(grub), false);
  // Prayer points that go up, by any means, fail The Praying Mantis.
  const mantis = whole();
  doom.observe({ delve: 8, run: true, acid: [] }, mantis.facts, { events: [], run: mantis, engine: engine({ prayer: 71 }) });
  assert.equal(task("The Praying Mantis").check(mantis), false);
  // A run that did not start at delve 1 is no run of levels 1 to 8.
  const deep = newRun("doom_of_mokhaiotl", 0);
  doom.observe({ delve: 2, run: true, acid: [] }, deep.facts, { events: [], run: deep, engine: engine() });
  doom.observe({ delve: 8, run: true, acid: [] }, deep.facts, { events: [], run: deep, engine: engine() });
  Object.assign(deep, { killTick: 100, ended: "kill" });
  assert.equal(task("Grub Patrol").check(deep), false);
  assert.equal(task("Grub Patrol").failed(deep), false);
  // A run's delve 8 is a new delve: his first burrow there is Mokhaiotl Drift's, not delve 5's.
  const drift = newRun("doom_of_mokhaiotl", 0);
  doom.observe({ delve: 5, run: true, burrowed: true, acid: [] }, drift.facts, { events: [], run: drift, engine: engine() });
  doom.observe({ delve: 5, run: true, burrowed: false, acid: [] }, drift.facts, { events: [], run: drift, engine: engine() });
  doom.observe({ delve: 8, run: true, burrowed: false, acid: [] }, drift.facts, { events: [], run: drift, engine: engine() });
  assert.equal(task("Mokhaiotl Drift").check(Object.assign(drift, { killTick: 50, ended: "kill" })), true);

  // The tracker: a new engine with a carried player, of the same boss, while the run is not over, goes on with it;
  // its aids too. A new engine without one starts afresh.
  const stubEngine = (kind, carried) => {
    let tick = 0;
    const stub = {
      getEncounterKind: () => kind, getState: () => ({ currentTick: tick, encounterOutcome: { phase: "active" } }), damageHistory: [],
      player: () => ({ alive: true, vitals: { hp: 99, maxHp: 99 }, equipment: {}, prayerState: { points: 70 }, position: [30, 30] }),
      getEncounterSnapshot: () => ({ state: { delve: kind === "doom_of_mokhaiotl" ? 1 : 2, run: true, acid: [] } }),
      getMechanicsConfig: () => ({}), mechanicsConfig: {}, worldState: { getNpcs: () => [] }, step: () => tick++,
    };
    if (carried) stub.carriedPlayer = { hp: 99 };
    return stub;
  };
  const tracker = createCombatAchievementsTracker({ store: createCombatAchievementsStore(memoryStorage()) });
  const delveOne = stubEngine("doom_of_mokhaiotl");
  for (let t = 0; t < 5; t++) (delveOne.step(), tracker.observe(delveOne, []));
  tracker.noteAid("boss hitpoints set");
  const first = tracker.currentRun();
  const below = stubEngine("doom_of_mokhaiotl_deep", true);
  below.step();
  tracker.observe(below, []);
  const second = tracker.currentRun();
  assert.notEqual(second, first);
  assert.equal(second.before.runs[0], first);
  assert.equal(second.before.ticks, 5, "delve 1 seen from its start (tick 0) to tick 5");
  assert.ok(second.assisted.has("boss hitpoints set"), "an aid before stops the run's kill counting");
  const fresh = stubEngine("doom_of_mokhaiotl_deep");
  fresh.step();
  tracker.observe(fresh, []);
  assert.equal(tracker.currentRun().before, undefined);

  // A recording starts a separate assisted run even when another delve was in progress.
  const recorded = stubEngine("doom_of_mokhaiotl_deep", true);
  recorded.encounterConfig = { takeover: { playerStart: [30, 30] } };
  recorded.step();
  tracker.observe(recorded, []);
  assert.equal(tracker.currentRun().before, undefined);
  assert.ok(tracker.currentRun().assisted.has("started part-way"));
  tracker.observe(recorded, []); // restart at the same local tick
  assert.ok(tracker.currentRun().assisted.has("started part-way"));
  const replay = stubEngine("doom_of_mokhaiotl_deep", true);
  replay.encounterConfig = structuredClone(recorded.encounterConfig);
  replay.step();
  tracker.observe(replay, []);
  assert.equal(tracker.currentRun().before, undefined);
  assert.ok(tracker.currentRun().assisted.has("started part-way"));

  // A carried run's kill: its time, kept and in the kills in a row, is the whole run's (runKillTicks), delve 1's
  // fight with the room below's, as Doom Chaser and Doom Racer read it.
  const store = createCombatAchievementsStore(memoryStorage());
  const timed = createCombatAchievementsTracker({ store });
  const upper = stubEngine("doom_of_mokhaiotl");
  for (let t = 0; t < 5; t++) (upper.step(), timed.observe(upper, []));
  const lower = stubEngine("doom_of_mokhaiotl_deep", true);
  let outcome = "active";
  lower.getEncounterOutcome = () => ({ phase: outcome });
  for (let t = 0; t < 8; t++) (lower.step(), timed.observe(lower, []));
  outcome = "resolving";
  lower.step();
  timed.observe(lower, []);
  const carried = timed.currentRun();
  assert.equal(carried.ended, "kill");
  assert.equal(runKillTicks(carried), 5 + 9);
  assert.deepEqual(store.recentKillsOf("doom_of_mokhaiotl"), [14], "kept as the whole run's time");
  assert.deepEqual(carried.progress.killTicks, [14], "and in the kills in a row");
}

console.log("doom-of-mokhaiotl combat achievements ok");
