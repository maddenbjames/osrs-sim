// Dinh's bulwark (WIKI): "While the 'Block' attack style is chosen, players lose the ability to attack"; Pummel is
// the style it attacks with.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, runScenario } from "../tools/determinism/harness.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
const quiet = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false, infiniteHealth: true };

async function attacksWith(weapon, style) {
  let attacks = 0, target;
  await runScenario({
    name: "bulwark", kind: "yama_p3", seed: 5, ticks: 20, mechanics: quiet, equipment: { weapon }, attackStyles: { bulwark: style },
    script(tick, api) {
      if (tick === 1) api.act({ type: "attackTarget", targetId: api.npcs().find((npc) => npc.role === "boss").id });
    },
  }, {
    onTick(tick, engine) {
      for (const event of engine.getLastTickEvents()) if (event.type === "attack_started" && event.sourceId === "player") attacks++;
      target = engine.player().attackTarget;
    },
  });
  return { attacks, target };
}

test("in Block the bulwark makes no attack, and the target is kept", { skip }, async () => {
  for (const weapon of [21015, 28682]) { // Dinh's bulwark, Dinh's blazing bulwark
    const { attacks, target } = await attacksWith(weapon, 1);
    assert.equal(attacks, 0, `weapon ${weapon}`);
    assert.notEqual(target, null);
  }
});

test("in Pummel it attacks", { skip }, async () => {
  assert.ok((await attacksWith(21015, 0)).attacks > 0);
});
