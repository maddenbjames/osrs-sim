// The Arceuus and Lunar self casts as the recordings and the wiki have them (client/engine/thralls.js and the
// spellMessages of client/engine/SimulationEngine.js), on the determinism harness's scenarios
// (tools/determinism/scenarios/engine.mjs): a thrall's timing and lines, Death Charge's, Mark of Darkness's and
// Vengeance's.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/engine.mjs";

await loadEnvironment();

async function ticksOf(name, change = {}) {
  const ticks = [];
  await runScenario({ ...scenarios.find((scenario) => scenario.name === name), ...change }, {
    onTick(tick, engine) {
      const events = engine.getLastTickEvents();
      ticks[tick] = {
        thrall: engine.player().thrall ? { id: engine.player().thrall.id, spell: engine.player().thrall.spellName } : null,
        thrallAttacks: events.filter((event) => event.type === "inferno_visual" && event.animations?.some((animation) => String(animation.actorId).startsWith("thrall_"))).length,
        selfCasts: events.filter((event) => event.type === "spell_self_cast").map((event) => event.animationId),
        messages: events.filter((event) => event.type === "game_message").map((event) => event.segments.map((segment) => segment.text).join("")),
        hits: engine.damageHistory.filter((hit) => hit.tick === tick && hit.targetId !== "player").length,
      };
    },
  });
  return ticks;
}
const ticksWith = (ticks, test) => ticks.map((tick, index) => (tick && test(tick) ? index : -1)).filter((index) => index >= 0);

{
  // engine/thralls: a ghost cast on tick 1 alone, left to run its time (the scenario's later casts changed to none).
  const ticks = await ticksOf("engine/thralls", { script: (tick, api) => tick === 1 && api.act({ type: "castThrall", spell: "Resurrect Greater Ghost" }), ticks: 115 });
  const cast = ticksWith(ticks, (tick) => tick.selfCasts.includes(8973))[0];
  // OBS: it rises on the cast's tick; "You resurrect a greater ghostly thrall." 5 ticks after; 102 ticks at Magic 99.
  assert.ok(ticks[cast].thrall, "risen on the cast's tick");
  assert.deepEqual(ticksWith(ticks, (tick) => tick.messages.includes("You resurrect a greater ghostly thrall.")), [cast + 5]);
  assert.ok(ticks[cast + 101].thrall);
  assert.equal(ticks[cast + 102].thrall, null);
  // OBS: its line the tick after it has gone.
  assert.deepEqual(ticks[cast + 102].messages, []);
  assert.deepEqual(ticks[cast + 103].messages, ["Your greater ghostly thrall returns to the grave."]);
}

{
  // The first attack (OBS): a ghost's 8 ticks after it rises, a skeleton's 4; the player attacks Yama from tick 1.
  for (const [spell, first] of [["Resurrect Greater Ghost", 8], ["Resurrect Greater Skeleton", 4]]) {
    const ticks = await ticksOf("engine/thralls", {
      ticks: 30,
      script: (tick, api) => {
        if (tick === 1) api.act({ type: "castThrall", spell });
        if (tick === 1) api.act({ type: "attackTarget", targetId: api.npcs().find((npc) => npc.role === "boss").id });
      },
    });
    const cast = ticksWith(ticks, (tick) => tick.selfCasts.includes(8973))[0];
    const attacks = ticksWith(ticks, (tick) => tick.thrallAttacks > 0);
    assert.deepEqual(attacks.slice(0, 3), [cast + first, cast + first + 4, cast + first + 8], spell + " " + JSON.stringify(attacks));
  }
}

{
  // engine/spells-arceuus: Death Charge on tick 44 and refused on tick 50 (cooldown); Mark of Darkness on tick 40.
  const ticks = await ticksOf("engine/spells-arceuus");
  assert.deepEqual(ticks[40].messages, ["You have placed a Mark of Darkness upon yourself."]);
  assert.deepEqual(ticks[44].messages.filter((text) => text.includes("foe")), ["Upon the death of your next two foes, some of your special attack energy will be restored."], "upgraded, by default");
  assert.deepEqual(ticksWith(ticks, (tick) => tick.messages.some((text) => text.includes("foe"))), [44], "none for the refused cast");
  // OBS: "Your Death Charge has faded away." 100 ticks after the cast, the dummy not killed.
  const faded = ticksWith(ticks, (tick) => tick.messages.includes("Your Death Charge has faded away."));
  assert.ok(faded.length === 0 || faded[0] === 144, JSON.stringify(faded));
}

{
  // Mark of Darkness at Magic 59 lasts 177 ticks (WIKI: 3 per level): the warning 10 ticks before its end, then its end.
  const ticks = await ticksOf("engine/mark-of-darkness-cooldown", {
    ticks: 190,
    stats: {
      attack: { current: 99, max: 99 }, strength: { current: 99, max: 99 }, defence: { current: 99, max: 99 }, ranged: { current: 99, max: 99 },
      magic: { current: 59, max: 59 }, prayer: { current: 70, max: 70 }, hitpoints: { current: 99, max: 99 }, agility: { current: 99, max: 99 },
    },
    script: (tick, api) => tick === 2 && api.act({ type: "castMarkOfDarkness" }),
  });
  const cast = ticksWith(ticks, (tick) => tick.messages.includes("You have placed a Mark of Darkness upon yourself."))[0];
  const ending = ticksWith(ticks, (tick) => tick.messages.includes("Your Mark of Darkness is about to run out."));
  const ended = ticksWith(ticks, (tick) => tick.messages.includes("Your Mark of Darkness has faded away."));
  assert.equal(ended.length, 1, JSON.stringify({ cast, ending, ended }));
  assert.deepEqual(ending, [ended[0] - 10]);
}

{
  // engine/vengeance: the cast on tick 2, on its cooldown, is refused with the game's line (OBS).
  const ticks = await ticksOf("engine/vengeance");
  assert.deepEqual(ticks[2].messages, ["You can only cast vengeance spells every 30 seconds."]);
  assert.deepEqual(ticks[1].messages, []);
}
console.log("ok");
