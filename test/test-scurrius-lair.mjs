// Scurrius' two lairs, the set-up's "Lair": solo by default (7222, 500 hitpoints), or public (7221, 1,500 hitpoints).
// Fights of the harness, no browser; how the public one goes is its scenario's digest (scurrius/public-twisted-bow-kill).
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/scurrius.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
// The harness's environment (its loader hooks) before the encounter: its imports need them.
if (!skip) await loadEnvironment();
const { definition, lairKey } = skip ? {} : await import("../client/encounters/scurrius/encounter.js");

test("the set-up offers the lair, solo by default", { skip }, () => {
  assert.equal(definition.controls.defaultMechanicsConfig[lairKey], "solo");
  assert.equal(definition.factory().getDefaultMechanicsConfig()[lairKey], "solo");
  const toggle = definition.controls.mechanicsToggles.find(({ key }) => key === lairKey);
  assert.ok(toggle?.setup, "a set-up choice");
  assert.deepEqual(toggle.choices.map(({ value }) => value), ["solo", "public"]);
});

// The boss as a run of the lair starts him (no lair given: the default).
async function bossOf(lair) {
  const base = scenarios.find(({ name }) => name === "scurrius/start");
  let boss = null;
  await runScenario(
    { ...base, name: `lair-${lair ?? "default"}`, mechanics: lair ? { [lairKey]: lair } : {} },
    {
      onTick: (tick, engine) => {
        const npc = engine.worldState.getNpcs().find(({ id }) => id === "scurrius");
        boss ??= { npcTypeId: npc.npcTypeId, hp: npc.vitals.hp, maxHp: npc.vitals.maxHp };
      },
    },
  );
  return boss;
}

test("solo by default: 7222, 500 hitpoints", { skip }, async () => {
  assert.deepEqual(await bossOf(undefined), { npcTypeId: 7222, hp: 500, maxHp: 500 });
  assert.deepEqual(await bossOf("solo"), { npcTypeId: 7222, hp: 500, maxHp: 500 });
});

test("public: 7221, 1,500 hitpoints", { skip }, async () => {
  assert.deepEqual(await bossOf("public"), { npcTypeId: 7221, hp: 1500, maxHp: 1500 });
});
