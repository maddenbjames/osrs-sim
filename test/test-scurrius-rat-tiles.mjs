// Scurrius' giant rats come each on floor of its own (rats.js, freeTile): no two 2x2 bodies of a wave share a tile,
// not only their south-west corners. On his lair of the determinism harness, no browser.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/scurrius.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
if (!skip) await loadEnvironment();
const { Rats } = skip ? {} : await import("../client/encounters/scurrius/rats.js");
const { floor, ratSize } = skip ? {} : await import("../client/encounters/scurrius/ids.js");
const { isArenaFootprintWalkable } = skip ? {} : await import("../client/encounters/shared/npcMovement.js");

const body = ([x, y]) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].map((tile) => tile.join());
const overlaps = (a, b) => body(a).some((tile) => body(b).includes(tile));

/** Runs `check` inside his fight, once its lair is the arena. */
async function inLair(check) {
  const scenario = scenarios.find(({ name }) => name === "scurrius/start");
  await runScenario({ ...scenario, name: "scurrius-rat-tiles", ticks: 2, script: (tick) => tick === 1 && check() });
}

test("a rat's tile is refused where its body would cover another rat's", { skip }, async () => {
  // The random draws that give a south-west corner: x then y, as freeTile maps them.
  const xDraw = (x) => (x - floor.minX + 0.5) / (floor.maxX - ratSize + 1 - floor.minX + 1);
  const yDraw = (y) => (y - floor.minY + 0.5) / (floor.maxY - ratSize + 1 - floor.minY + 1);
  const first = [30, 10];
  const overlapping = [31, 11]; // a corner of its own, a tile of the first rat's body
  const apart = [34, 10];
  let picked;
  await inLair(() => {
    for (const tile of [first, overlapping, apart]) assert.ok(isArenaFootprintWalkable(tile, ratSize), `${tile} is open floor`);
    const draws = [first, overlapping, apart].flatMap(([x, y]) => [xDraw(x), yDraw(y)]);
    const rats = new Rats({ random: () => draws.shift() ?? 0.999 });
    const taken = new Set();
    picked = [rats.freeTile(taken), rats.freeTile(taken)];
  });
  assert.deepEqual(picked, [first, apart]);
});

test("no two rats of a wave on one tile, in his fights of the harness", { skip }, async () => {
  const waves = [];
  for (const scenario of scenarios.filter(({ name }) => name === "scurrius/eating-rounds" || name === "scurrius/enraged-middle")) {
    await runScenario(scenario, {
      onTick: (tick, engine) => {
        const born = engine.worldState.getNpcs().filter((npc) => npc.archetypeId === "scurrius-rat" && npc.spawnTick === tick);
        if (born.length) waves.push(born.map((npc) => [...npc.position]));
      },
    });
  }
  assert.ok(waves.length > 0, "a wave came");
  for (const wave of waves) {
    for (let a = 0; a < wave.length; a++) for (let b = a + 1; b < wave.length; b++) assert.ok(!overlaps(wave[a], wave[b]), JSON.stringify(wave));
  }
});
