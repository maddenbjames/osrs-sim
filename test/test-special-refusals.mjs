// Specials that cannot be used here. The spears' Shove on a target of more than one tile (WIKI: Dragon spear):
// "That creature is too large to knock back!", the special put down and no energy used; the attack goes on as a
// normal one (inferred).
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, runScenario } from "../tools/determinism/harness.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
const quiet = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false, infiniteHealth: true };

async function shoveYama(weapon) {
  const messages = [];
  let specials = 0, attacks = 0, energy, active;
  await runScenario({
    name: "shove", kind: "yama_p3", seed: 5, ticks: 20, mechanics: quiet, equipment: { weapon },
    script(tick, api) {
      if (tick === 1) api.act({ type: "attackTarget", targetId: api.npcs().find((npc) => npc.role === "boss").id });
      if (tick === 10) api.act({ type: "specialAttackToggle" });
    },
  }, {
    onTick(tick, engine) {
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "game_message") messages.push(event.segments.map((segment) => segment.text).join(""));
        if (event.type === "attack_started" && event.sourceId === "player" && tick > 10) (event.usingSpecialAttack ? specials++ : attacks++);
      }
      energy = engine.player().specialAttack.energy;
      active = engine.player().isSpecialAttackActive;
    },
  });
  return { messages, specials, attacks, energy, active };
}

test("Shove on Yama, a large target, is refused with the game's line and costs nothing", { skip }, async () => {
  for (const weapon of [1249, 11824, 11889]) { // Dragon spear, Zamorakian spear, Zamorakian hasta
    const result = await shoveYama(weapon);
    assert.deepEqual(result.messages, ["That creature is too large to knock back!"], `weapon ${weapon}`);
    assert.equal(result.specials, 0);
    assert.ok(result.attacks > 0, "the attacks go on");
    assert.equal(result.energy, 100);
    assert.equal(result.active, false);
  }
});

// The Bounty Hunter weapons (WIKI: each item's (bh) page): their specials "cannot be used for PvM", so the special
// bar is not armed and every attack is a normal one.
test("the Bounty Hunter weapons' special bar is not armed", { skip }, async () => {
  for (const weapon of [22613, 22622, 22610, 22634, 22636]) {
    let armed = false, specials = 0, attacks = 0, energy;
    await runScenario({
      name: "bh", kind: "yama_p3", seed: 5, ticks: 20, mechanics: quiet, equipment: { weapon },
      script(tick, api) {
        if (tick === 1) api.act({ type: "attackTarget", targetId: api.npcs().find((npc) => npc.role === "boss").id });
        if (tick === 10) api.act({ type: "specialAttackToggle" });
      },
    }, {
      onTick(tick, engine) {
        armed ||= engine.player().isSpecialAttackActive;
        for (const event of engine.getLastTickEvents()) {
          if (event.type === "attack_started" && event.sourceId === "player") (event.usingSpecialAttack ? specials++ : attacks++);
        }
        energy = engine.player().specialAttack.energy;
      },
    });
    assert.deepEqual([armed, specials, energy], [false, 0, 100], `weapon ${weapon}`);
    assert.ok(attacks > 0);
  }
});
