// WIKI (Dark Demonbane): the demonbane spells "can only be cast on demonic creatures". The Kodai wand on the Arceuus
// book autocasts Dark Demonbane: with its runes it is cast on Yama, a demon, and refused on Vardorvis, who is not.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, runScenario } from "../tools/determinism/harness.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
const KODAI = 21006, SOUL = 566, FIRE = 554;

async function castOnBoss(kind, mechanics) {
  const messages = [];
  let casts = 0;
  let target;
  await runScenario({
    name: "demonbane", kind, seed: 3, ticks: 10, mechanics: { ...mechanics, infiniteHealth: true },
    equipment: { weapon: KODAI }, inventory: [SOUL, FIRE],
    script(tick, api) {
      if (tick === 1) api.act({ type: "attackTarget", targetId: api.npcs().find((npc) => npc.role === "boss").id });
    },
  }, {
    onTick(tick, engine) {
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "game_message") messages.push(event.segments.map((segment) => segment.text).join(""));
        if (event.type === "attack_started" && event.sourceId === "player" && event.spellId === "Dark Demonbane") casts++;
      }
      target = engine.player().attackTarget;
    },
  });
  return { messages, casts, target };
}

test("Dark Demonbane is cast on a demon", { skip }, async () => {
  const { messages, casts } = await castOnBoss("yama_p3", { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false });
  assert.ok(casts > 0);
  assert.deepEqual(messages, []);
});

test("Dark Demonbane is refused on a monster that is not a demon, and the game says so", { skip }, async () => {
  const { messages, casts, target } = await castOnBoss("vardorvis", {});
  assert.equal(casts, 0);
  assert.deepEqual(messages, ["This spell can only be cast on demons."]);
  assert.equal(target, null);
});
