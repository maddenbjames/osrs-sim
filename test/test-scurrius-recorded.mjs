// Scurrius as the four Encounter Recorder kills (rev 243, 2026-11-26) have him, where they differ from tsps's rsprox
// captures, and two rules of the live game: a miss does not kill a giant rat, and his rats alive do not stop his
// heals. One long run of the harness a seed: he eats round after round (his hitpoints set back to 79% between
// rounds), the player never attacks or steps off the rubble. No browser.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { protect, setBossHp } from "../tools/determinism/scenarios/common.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
if (!skip) await loadEnvironment();

const seen = { rounds: [], gaps: [], heals: [], bricks: [], flights: [], impacts: [], rules: null, ratHit: undefined, ratMiss: undefined, ratHp: undefined };
async function eatForAges(seed) {
  let round = null;
  let lastAttack = null;
  let hp = null;
  await runScenario(
    {
      name: "scurrius-recorded",
      kind: "scurrius",
      seed,
      ticks: 3000,
      mechanics: { infiniteHealth: true, infinitePrayer: true },
      script(tick, api) {
        if (tick === 1) protect(api, "ProtectMagic");
        const { phase } = api.engine.getEncounterSnapshot().state;
        if (tick === 1 || (phase === "between" && api.npcs().find((npc) => npc.id === "scurrius").vitals.hp > 395)) setBossHp(api, 395);
      },
    },
    {
      onTick(tick, engine) {
        const { state } = engine.getEncounterSnapshot();
        const boss = engine.worldState.getNpcs().find((npc) => npc.id === "scurrius");
        const ratsAlive = engine.worldState.getNpcs().some((npc) => npc.archetypeId === "scurrius-rat" && npc.alive);
        const events = engine.getLastTickEvents();
        if (state.phase === "feeding" && round === null) {
          round = { pile: state.pile, lastStomp: false };
          lastAttack = null;
        }
        if (round && state.phase === "feeding" && hp !== null && boss.vitals.hp > hp) seen.heals.push({ amount: boss.vitals.hp - hp, ratsAlive });
        // Each turn at the pile sets his next one: the gap is how far off it is.
        if (round && state.phase === "feeding" && state.nextAttackAt !== lastAttack) {
          if (lastAttack !== null) seen.gaps.push(state.nextAttackAt - tick);
          lastAttack = state.nextAttackAt;
        }
        for (const event of events) {
          if (event.type === "inferno_visual") {
            for (const projectile of event.projectiles ?? []) seen.flights.push([projectile.startHeight, projectile.endHeight]);
            if (event.scurriusLanding) for (const graphic of event.graphics) seen.impacts.push(graphic.height);
          }
        }
        if (round && state.phase === "rising") {
          // The turn after his last heal: a stomp of its own, or none.
          round.lastStomp = events.some((event) => event.type === "inferno_visual" && event.animations.some(({ clipId }) => clipId === "feedingStomp"));
          seen.rounds.push(round);
          round = null;
        }
        hp = boss.vitals.hp;
        seen.rules ??= engine.encounter.getEngineRules();
        const rat = engine.worldState.getNpcs().find((npc) => npc.archetypeId === "scurrius-rat" && npc.alive);
        if (rat && seen.ratHit === undefined) {
          // What the encounter makes of a hit of 3 and of a miss on one, as the combat system asks at impact.
          seen.ratHit = seen.rules.playerDamageOnNpc(3, { target: rat, attack: { accuracySucceeded: true } });
          seen.ratMiss = seen.rules.playerDamageOnNpc(0, { target: rat, attack: { accuracySucceeded: false } });
          seen.ratHp = rat.vitals.hp;
        }
        if (tick === 2999) seen.bricks.push(...engine.damageHistory.filter((hit) => hit.source === "Falling bricks").map((hit) => hit.baseDamage));
      },
    },
  );
}

let ran = false;
async function runAll() {
  if (ran) return;
  ran = true;
  for (const seed of [1, 2, 3]) await eatForAges(seed);
}

test("his turns at a pile 5 to 7 ticks apart, as recorded (not only 6 or 7)", { skip }, async () => {
  await runAll();
  const counts = Object.groupBy(seen.gaps, (gap) => gap);
  assert.deepEqual(Object.keys(counts).map(Number).sort(), [5, 6, 7], JSON.stringify(Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, v.length]))));
});

test("back to the same pile about a round in three, a stomp of its own about every other round", { skip }, async () => {
  await runAll();
  const pairs = seen.rounds.slice(1).map((round, n) => [seen.rounds[n], round]);
  const same = pairs.filter(([a, b]) => a.pile === b.pile).length / pairs.length;
  const stomps = seen.rounds.filter((round) => round.lastStomp).length / seen.rounds.length;
  assert.ok(seen.rounds.length >= 30, `${seen.rounds.length} rounds`);
  assert.ok(same > 0.15 && same < 0.5, `same pile in ${same.toFixed(2)} (recorded 1 in 3)`);
  assert.ok(stomps > 0.35 && stomps < 0.65, `a last stomp in ${stomps.toFixed(2)} (recorded 3 in 6)`);
});

test("heals of 5 or 10, about half of them 10, his rats alive or not", { skip }, async () => {
  await runAll();
  assert.ok(seen.heals.every(({ amount }) => amount === 5 || amount === 10), JSON.stringify(seen.heals.map(({ amount }) => amount)));
  const tens = seen.heals.filter(({ amount }) => amount === 10).length / seen.heals.length;
  assert.ok(tens > 0.4 && tens < 0.65, `10 in ${tens.toFixed(2)} of heals (recorded 12 of 22)`);
  assert.ok(seen.heals.some(({ amount, ratsAlive }) => ratsAlive && amount === 10), "a heal of 10 with his rats alive");
});

test("falling bricks hit 12 to 22, below 15 too", { skip }, async () => {
  await runAll();
  // The player never steps off: every stomp's brick on its tile lands.
  assert.ok(seen.bricks.length >= 50, `${seen.bricks.length} bricks`);
  assert.ok(seen.bricks.every((damage) => damage >= 12 && damage <= 22), JSON.stringify(seen.bricks));
  assert.ok(seen.bricks.some((damage) => damage < 15), JSON.stringify(seen.bricks));
});

test("his bolts and fur balls fly 200 to 100 high, their impacts 100 high on the player", { skip }, async () => {
  await runAll();
  assert.ok(seen.flights.length > 0);
  assert.deepEqual([...new Set(seen.flights.map(String))], ["200,100"]);
  assert.ok(seen.impacts.length > 0);
  assert.deepEqual([...new Set(seen.impacts)], [100]);
});

test("a giant rat dies to a hit, not to a miss, and the player's accuracy on one is the formula's", { skip }, async () => {
  await runAll();
  assert.equal(seen.rules.playerAlwaysAccurate, undefined);
  assert.equal(seen.ratHp, 15);
  assert.equal(seen.ratHit, 15, "a hit kills");
  assert.equal(seen.ratMiss, 0, "a miss does not");
});

test("what the run saw", { skip }, async () => {
  await runAll();
  const share = (list, keep) => (list.filter(keep).length / list.length).toFixed(2);
  const pairs = seen.rounds.slice(1).map((round, n) => [seen.rounds[n], round]);
  console.log(
    `${seen.rounds.length} rounds: same pile ${share(pairs, ([a, b]) => a.pile === b.pile)}, a last stomp ${share(seen.rounds, (round) => round.lastStomp)};`,
    `${seen.heals.length} heals, 10 in ${share(seen.heals, ({ amount }) => amount === 10)}; ${seen.bricks.length} bricks, ${Math.min(...seen.bricks)} to ${Math.max(...seen.bricks)}`,
  );
});
