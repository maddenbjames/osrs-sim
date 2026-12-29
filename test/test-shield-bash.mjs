// Dinh's bulwark's Shield Bash (WIKI: Dinh's bulwark): 50% energy, from the Pummel style only; in multicombat the
// target is hit twice and up to nine other enemies within five tiles once; a successful first hit drains the highest
// offensive stats by 5% (Attack and Strength together), the second hit drains nothing.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, runScenario } from "../tools/determinism/harness.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
const quietYama = { yamaMageRange: false, yamaMelee: false, waves: false, fireballs: false, voidFlares: false, infiniteHealth: true };

async function bash({ kind = "yama_p3", style = 0, seed = 3, mechanics = quietYama }) {
  const hits = [];
  let specials = 0, energy, boss;
  await runScenario({
    name: "shield-bash", kind, seed, ticks: 20, mechanics, equipment: { weapon: 21015 }, attackStyles: { bulwark: style },
    script(tick, api) {
      if (tick === 1) api.act({ type: "attackTarget", targetId: api.npcs().find((npc) => npc.role === "boss").id });
      if (tick === 10) api.act({ type: "specialAttackToggle" });
    },
  }, {
    onTick(tick, engine) {
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "attack_started" && event.sourceId === "player" && event.usingSpecialAttack) specials++;
        if (event.type === "hit_applied" && event.targetId !== engine.player().id && specials > 0 && hits.every((hit) => hit.tick === tick)) hits.push({ tick, target: event.targetId, damage: event.damage, accurate: event.accurate });
      }
      energy = engine.player().specialAttack.energy;
      boss = engine.worldState.getNpcs().find((npc) => npc.role === "boss");
    },
  });
  return { hits, specials, energy, debuffs: { ...boss.debuffs } };
}

test("Shield Bash hits Yama twice for 50% energy, and a successful first hit drains Attack and Strength by 5%", { skip }, async () => {
  const { hits, specials, energy, debuffs } = await bash({ seed: 3 });
  assert.equal(specials, 1);
  assert.equal(energy, 50);
  assert.deepEqual(hits.map((hit) => hit.target), ["yama", "yama"]);
  assert.ok(hits[0].accurate);
  // Yama's Attack 320 and Strength 350: 5% of each, floored.
  assert.equal(debuffs.attackDrain, 16);
  assert.equal(debuffs.strengthDrain, 17);
});

test("the second hit drains nothing", { skip }, async () => {
  const { hits, debuffs } = await bash({ seed: 4 });
  assert.deepEqual(hits.map((hit) => hit.accurate), [false, true]);
  assert.equal(debuffs.attackDrain ?? 0, 0);
  assert.equal(debuffs.strengthDrain ?? 0, 0);
});

test("in multicombat it hits the nearby bodyguards once each", { skip }, async () => {
  const { hits } = await bash({ kind: "general_graardor", seed: 3, mechanics: { infiniteHealth: true } });
  const counts = Object.fromEntries([...new Set(hits.map((hit) => hit.target))].map((id) => [id, hits.filter((hit) => hit.target === id).length]));
  assert.equal(counts.general_graardor, 2);
  const others = Object.entries(counts).filter(([id]) => id !== "general_graardor");
  assert.ok(others.length >= 1 && others.every(([, count]) => count === 1), JSON.stringify(counts));
});

test("from the Block style there is no Shield Bash", { skip }, async () => {
  const { specials, energy } = await bash({ style: 1 });
  assert.equal(specials, 0);
  assert.equal(energy, 100);
});
