// Spellbook Swap (client/engine/spellbookSwap.js) as the wiki and the recordings have it, asserted on the
// determinism harness's scenario engine/spellbook-swap (tools/determinism/scenarios/engine.mjs).
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/engine.mjs";
import { attack, boss } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();

const ticks = [];
await runScenario(scenarios.find((scenario) => scenario.name === "engine/spellbook-swap"), {
  onTick(tick, engine) {
    const events = engine.getLastTickEvents();
    ticks[tick] = {
      book: engine.player().combatSupplies.spellbook,
      selfCasts: events.filter((event) => event.type === "spell_self_cast").map((event) => event.animationId),
      attacks: events.filter((event) => event.type === "attack_started" && event.sourceId === "player").map((event) => event.spellId ?? "none"),
      messages: events.filter((event) => event.type === "game_message").map((event) => event.segments.map((segment) => segment.text).join("")),
      swap: engine.player().spellbookSwap,
    };
  },
});
const bookAt = (tick) => ticks[tick].book;
const firstTick = (test, from = 0) => ticks.findIndex((tick, index) => index >= from && tick && test(tick));

// The cast: its animation (OBS: 6299), then the book changes 3 ticks after, with the message.
const cast = firstTick((tick) => tick.selfCasts.includes(6299));
assert.ok(cast > 0);
assert.equal(bookAt(cast), "lunar");
assert.equal(bookAt(cast + 2), "lunar");
assert.equal(bookAt(cast + 3), "arceuus");
assert.deepEqual(ticks[cast + 3].messages, ["You have 2 minutes before your spellbook changes back!"]);

// A resurrection, a spell of the new book, puts it back on the tick of its cast.
const thrall = firstTick((tick) => tick.selfCasts.includes(8973));
assert.ok(thrall > cast + 3);
assert.equal(bookAt(thrall), "lunar");
assert.equal(ticks[thrall].swap, undefined);

// To Ancient: the Ice Barrage cast at Yama is the one spell, back to Lunar as it is cast; no other attack on that book.
const toAncient = firstTick((tick) => tick.selfCasts.includes(6299), thrall);
assert.equal(bookAt(toAncient + 3), "ancient");
const barrage = firstTick((tick) => tick.attacks.includes("Ice Barrage"));
assert.ok(barrage > toAncient + 3, `barrage on ${barrage}`);
assert.equal(bookAt(barrage), "lunar");
assert.equal(bookAt(barrage - 1), "ancient");
assert.equal(firstTick((tick) => tick.attacks.includes("Ice Barrage"), barrage + 1), -1, "one cast only");

// To the standard book, left to run out; the second cast while it is under way does nothing.
const toStandard = firstTick((tick) => tick.selfCasts.includes(6299), barrage);
assert.equal(firstTick((tick) => tick.selfCasts.includes(6299), toStandard + 1), -1, "the second swap is refused");
const changed = toStandard + 3;
assert.equal(bookAt(changed), "standard");
assert.deepEqual(ticks[changed + 100].messages, ["You have 1 minute before your spellbook changes back!", "If you want to use a spell from the current spellbook, do so before then."]);
assert.equal(bookAt(changed + 199), "standard");
assert.equal(bookAt(changed + 200), "lunar");
assert.deepEqual(ticks[changed + 200].messages, ["You ran out of time and your spellbook has changed back."]);
assert.equal(ticks[changed + 200].swap, undefined);
console.log("ok");

// The cast leaves the player's attacks as they are (OBS; the wiki's "prevent interaction for 4 ticks" is not what
// the recordings show): Tumeken's shadow attacks every 5 ticks, on 1, 6 and 11, the swap cast on 8 between them.
{
  const base = scenarios.find((scenario) => scenario.name === "engine/spellbook-swap");
  const attackTicks = [];
  let swapTick = null;
  await runScenario(
    {
      ...base,
      ticks: 30,
      equipment: { ...base.equipment, weapon: 27275 /* Tumeken's shadow */ },
      script(tick, api) {
        if (tick === 1) attack(api, boss(api).id);
        if (tick === 8) api.act({ type: "castSpellbookSwap", spellbook: "arceuus" });
      },
    },
    {
      onTick(tick, engine) {
        const events = engine.getLastTickEvents();
        if (events.some((event) => event.type === "attack_started" && event.sourceId === "player")) attackTicks.push(tick);
        if (events.some((event) => event.type === "spell_self_cast" && event.animationId === 6299)) swapTick = tick;
      },
    },
  );
  assert.ok(swapTick !== null);
  const before = attackTicks.filter((tick) => tick < swapTick);
  const after = attackTicks.filter((tick) => tick >= swapTick);
  assert.ok(before.length >= 1, JSON.stringify(attackTicks));
  assert.equal(after[0], before.at(-1) + 5, `attacks ${JSON.stringify(attackTicks)}, swap on ${swapTick}`);
}
console.log("ok: no hold");
