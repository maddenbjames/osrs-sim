// Vengeance (client/engine/vengeance.js) as the wiki has it, asserted on the determinism harness's scenario
// engine/vengeance (tools/determinism/scenarios/engine.mjs). Its digest says that nothing changed; this says what it is.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/engine.mjs";

await loadEnvironment();
const { vengeanceRebound, activateVengeance } = await import("../client/engine/vengeance.js");

{
  // WIKI: 75%, rounded down, at least 1: 80 gives 60, 81 still 60, 1 gives 1.
  assert.equal(vengeanceRebound(80), 60);
  assert.equal(vengeanceRebound(81), 60);
  assert.equal(vengeanceRebound(1), 1);
  // Cast: active, 50 ticks of cooldown; not again while they run.
  assert.deepEqual(activateVengeance({ vengeanceActive: false, vengeanceCooldownTicks: 0 }), { vengeanceActive: true, vengeanceCooldownTicks: 50 });
  assert.equal(activateVengeance({ vengeanceActive: false, vengeanceCooldownTicks: 1 }), null);
}

// Runs the scenario (with `change`); each tick's casts, timers, overheads and damage.
async function ticksOf(change = {}) {
  const ticks = [];
  await runScenario({ ...scenarios.find((scenario) => scenario.name === "engine/vengeance"), ...change }, {
    onTick(tick, engine) {
      const events = engine.getLastTickEvents();
      const timers = engine.player().combatTimers;
      ticks[tick] = {
        cast: events.some((event) => event.type === "vengeance_cast"),
        xp: events.filter((event) => event.type === "xp_drop").flatMap((event) => event.skills),
        selfCast: events.filter((event) => event.type === "spell_self_cast").map(({ animationId, spotAnimId, soundId }) => ({ animationId, spotAnimId, soundId })),
        active: timers.vengeanceActive,
        cooldown: timers.vengeanceCooldownTicks,
        overheads: events.filter((event) => event.type === "overhead_text" && event.anchor.actorId === "player").map((event) => event.overheadText),
        damage: engine.damageHistory.filter((hit) => hit.tick === tick).map(({ source, targetId, effectiveDamage }) => ({ source, targetId, effectiveDamage })),
      };
    },
  });
  return ticks;
}

{
  const ticks = await ticksOf();
  // Cast on tick 1; the cast on tick 2 is refused, its cooldown running.
  assert.equal(ticks[1].cast, true);
  assert.equal(ticks[1].active, true);
  assert.equal(ticks[2].cast, false);
  // Its animation, graphic and sound (CACHE, WIKI, OBS), as the other self casts play them; none for the refused cast.
  assert.deepEqual(ticks[1].selfCast, [{ animationId: 8316, spotAnimId: 726, soundId: 2907 }]);
  assert.deepEqual(ticks[2].selfCast, []);
  // Its 112 Magic experience (WIKI), as a drop; none for the refused cast.
  assert.deepEqual(ticks[1].xp, [{ skill: "magic", amount: 112 }]);
  assert.deepEqual(ticks[2].xp, []);
  // The first hit of Yama's that deals damage uses it up: 75% of it back, beside the ring of recoil's 10% + 1.
  const first = ticks.findIndex((tick) => tick?.damage.some((hit) => hit.targetId === "player" && hit.effectiveDamage > 0));
  const taken = ticks[first].damage.find((hit) => hit.targetId === "player").effectiveDamage;
  const back = ticks[first].damage.filter((hit) => hit.targetId !== "player").map((hit) => hit.effectiveDamage).sort((a, b) => a - b);
  assert.deepEqual(back, [Math.floor(taken / 10) + 1, Math.floor(taken * 0.75)].sort((a, b) => a - b), `tick ${first}: ${taken} taken`);
  assert.deepEqual(ticks[first].overheads, ["Taste vengeance!"]);
  assert.equal(ticks[first].active, false);
  // Used up: the next hit rebounds only the ring's.
  const next = ticks.findIndex((tick, index) => index > first && tick?.damage.some((hit) => hit.targetId === "player" && hit.effectiveDamage > 0));
  // (the rebounds are recorded as the player's, as the ring's always were, beside the player's own hit of that tick)
  const takenNext = ticks[next].damage.find((hit) => hit.targetId === "player").effectiveDamage;
  const backNext = ticks[next].damage.filter((hit) => hit.targetId !== "player").map((hit) => hit.effectiveDamage);
  assert.ok(backNext.includes(Math.floor(takenNext / 10) + 1), "the ring's");
  assert.ok(!backNext.includes(Math.floor(takenNext * 0.75)), `no rebound of ${takenNext}: ${backNext}`);
  assert.deepEqual(ticks[next].overheads, []);
  // The cooldown, set as the cast acts on tick 1 and counted down from that tick's end, has run out by tick 50's
  // end: a cast goes again from tick 51, 50 ticks on. The cast on tick 60 goes.
  assert.equal(ticks[1].cooldown, 49);
  assert.equal(ticks[49].cooldown, 1);
  assert.equal(ticks[50].cooldown, 0);
  assert.equal(ticks[60].cast, true);
  assert.ok(ticks.slice(61).some((tick) => tick.overheads.includes("Taste vengeance!")), "the second cast rebounds too");
}

{
  // Not on another book, nor without its runes or level (WIKI: level 94, 4 astral, 10 earth, 2 death).
  const casts = async (change) => (await ticksOf(change)).filter((tick) => tick?.cast).length;
  assert.equal(await casts({ supplies: { spellbook: "standard" } }), 0);
  assert.equal(await casts({ inventory: [557, 560] }), 0, "no astral rune");
  const scenario = scenarios.find((each) => each.name === "engine/vengeance");
  assert.equal(await casts({ stats: { ...scenario.stats, magic: { current: 93, max: 93 } } }), 0);
}

{
  // Vorkath is immune to recoil (WIKI: Category:Monsters immune to recoil): her hits land, neither the ring of recoil
  // nor Vengeance sends anything back, and Vengeance stays up. Without her mark in the monster table, both do.
  const { monsterByNpcTypeId } = await import("../client/data/monsters.js");
  const scenario = scenarios.find((each) => each.name === "engine/vengeance-immune");
  const run = async () => {
    let last;
    const overheads = [];
    await runScenario(scenario, {
      onTick(tick, engine) {
        last = engine;
        for (const event of engine.getLastTickEvents()) if (event.type === "overhead_text" && event.anchor.actorId === "player") overheads.push(event.overheadText);
      },
    });
    return { taken: last.damageHistory.filter((hit) => hit.targetId === "player" && hit.effectiveDamage > 0).length, back: last.damageHistory.filter((hit) => hit.targetId === "vorkath").length, active: last.player().combatTimers.vengeanceActive, overheads };
  };
  const immune = await run();
  assert.ok(immune.taken > 0, "her hits land");
  assert.equal(immune.back, 0, "nothing goes back to her");
  assert.equal(immune.active, true, "Vengeance waits on");
  assert.deepEqual(immune.overheads, []);
  const vorkath = [...monsterByNpcTypeId.values()].filter((monster) => monster.name === "Vorkath");
  assert.ok(vorkath.length > 0 && vorkath.every((monster) => monster.immunities.recoil === true));
  for (const monster of vorkath) monster.immunities.recoil = false;
  const unmarked = await run();
  for (const monster of vorkath) monster.immunities.recoil = true;
  assert.ok(unmarked.back > 1, "the ring's and Vengeance's rebounds without the mark");
  assert.equal(unmarked.active, false);
  assert.deepEqual(unmarked.overheads, ["Taste vengeance!"]);
}
