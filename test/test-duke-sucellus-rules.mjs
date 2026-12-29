// Duke Sucellus' rules from recordings (client/encounters/duke-sucellus/encounter.js): when the gas hurts, and the
// awakened bile and Orb of Darkness as Roe's osrs-boss-simulator measured them (docs/bosses/duke.md 4.3, 6 and 7).
// Fights of the harness, no browser.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, runScenario } from "../tools/determinism/harness.mjs";
import { attack, meleeGear, protect, setBossHp } from "../tools/determinism/scenarios/common.mjs";

const BOSS = "duke-sucellus";
const ORB = "duke-orb";
const AWAKENED = "duke_sucellus_awakened";
const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;

// Runs a fight; after each tick: the player's tile and stats, the orb's tile, the encounter's state, and the tick's
// messages and graphics. The hits on the player are the engine's damage history.
async function fight({ kind = AWAKENED, ticks, seed = 1, script }) {
  const at = new Map();
  let engineOf;
  await runScenario(
    { name: "duke-sucellus-rules", kind, seed, ticks, mechanics: { infiniteHealth: true, infiniteStamina: true }, ...meleeGear, script },
    {
      onTick(tick, engine) {
        engineOf = engine;
        const player = engine.player();
        const events = engine.getLastTickEvents();
        at.set(tick, {
          player: [...player.position], attack: player.stats.attack.current, prayer: player.prayerState.points,
          orb: engine.worldState.getNpc(ORB)?.position.slice() ?? null,
          state: structuredClone(engine.getEncounterSnapshot().state),
          messages: events.filter((event) => event.type === "game_message").map((event) => event.segments.map(({ text }) => text).join("")),
          graphics: events.filter((event) => event.type === "inferno_visual").flatMap((event) => event.graphics.map(({ spotAnimId, target }) => ({ spotAnimId, tile: target.position }))),
          projectiles: events.filter((event) => event.type === "inferno_visual").flatMap((event) => event.projectiles.map(({ spotAnimId }) => spotAnimId)),
        });
      },
    },
  );
  const hits = (source) => engineOf.damageHistory.filter((hit) => hit.source === source);
  return { at, hits, engine: engineOf };
}
const place = (api, tile) => {
  api.engine.player().position = [...tile];
  api.moveTo(...tile);
};

test("the gas hurts on its puffs, every 2 ticks from 2 after it rises (OBS (Roe's): 2, 4 ... 14)", { skip }, async () => {
  // Post-quest, above half his hitpoints: one spit, at the vent nearest the player, who stays in it.
  const run = await fight({
    kind: "duke_sucellus",
    ticks: 160,
    script(tick, api) {
      if (tick === 1) attack(api, BOSS);
      if (tick === 8) attack(api, null);
      if (tick >= 8) place(api, [31, 46]);
    },
  });
  const clouds = new Map();
  for (const { state } of run.at.values()) for (const cloud of state.gas) clouds.set(cloud.riseTick, cloud);
  assert.ok(clouds.size >= 1, "no gas");
  for (const [rise, cloud] of clouds) {
    assert.deepEqual(cloud.vent, [31, 46]);
    const ages = run.hits("Duke Sucellus' gas").map((hit) => hit.tick - rise).filter((age) => age >= 0 && age < cloud.endTick - rise);
    assert.deepEqual(ages, [2, 4, 6, 8, 10, 12, 14], `the gas that rose at ${rise}`);
  }
});

test("awakened: the bile after four spits below 65%, its pools and what they do", { skip }, async () => {
  let paced = 0;
  const run = await fight({
    ticks: 200,
    script(tick, api) {
      if (tick === 1) setBossHp(api, 1000);
      if (tick === 1) protect(api, "ProtectMagic");
      if (tick === 1) attack(api, BOSS);
      if (tick === 8) attack(api, null);
      if (tick >= 8 && tick % 6 === 2) api.moveTo(...(paced++ % 2 === 0 ? [29, 38] : [34, 38]));
    },
  });
  const ticks = [...run.at.keys()];
  const spat = ticks.filter((tick) => run.at.get(tick).messages.some((text) => text.startsWith("Duke Sucellus covers you in bile.")));
  assert.ok(spat.length >= 1, "no bile in 200 ticks");
  for (const tick of spat) {
    assert.ok(run.at.get(tick).projectiles.includes(1354), "its projectile");
    // 3 ticks after the last of four spits (3, 2 and 2 apart).
    const spits = ticks.filter((t) => t < tick && run.at.get(t).projectiles.includes(2436)).slice(-4);
    assert.deepEqual(spits.map((t) => t - tick), [-10, -7, -5, -3]);
    // Pools from the tick after to the eighth, on every tile the player ended a tick on or ran through; gone at the ninth.
    assert.ok(run.at.get(tick + 1).state.pools.some((pool) => String(pool) === String(run.at.get(tick).player)));
    assert.ok(run.at.get(tick + 8).state.pools.length >= 1);
    assert.deepEqual(run.at.get(tick + 9).state.pools, []);
    for (let t = tick + 1; t <= tick + 8; t++) {
      const pools = new Set(run.at.get(t).state.pools.map(String));
      assert.ok(pools.has(String(run.at.get(t - 1).player)), `tick ${t}: no pool where the player stood`);
    }
    // A pool hurts the player who ended the tick before on it, 8 to 12, as poison.
    const hurt = run.hits("Duke Sucellus' bile").filter((hit) => hit.tick > tick && hit.tick <= tick + 9);
    for (let t = tick + 2; t <= tick + 9; t++) {
      const pools = new Set(run.at.get(t - 1).state.pools.map(String));
      assert.equal(hurt.some((hit) => hit.tick === t), pools.has(String(run.at.get(t - 1).player)), `tick ${t}`);
    }
    assert.ok(hurt.length > 0 && hurt.every((hit) => hit.effectiveDamage >= 8 && hit.effectiveDamage <= 12), hurt.map((hit) => hit.effectiveDamage).join());
  }
  // Never above 65%, nor post-quest.
  for (const [kind, hp] of [[AWAKENED, 1200], ["duke_sucellus", 200]]) {
    const none = await fight({ kind, ticks: 200, script: (tick, api) => { if (tick === 1) { setBossHp(api, hp); attack(api, BOSS); } if (tick === 8) { attack(api, null); api.moveTo(31, 40); } } });
    assert.ok([...none.at.values()].every(({ messages }) => !messages.some((text) => text.includes("covers you in bile"))), `${kind} at ${hp}`);
  }
});

test("awakened: the Orb of Darkness from 32%, along the row and back, and what it does", { skip }, async () => {
  const run = await fight({
    seed: 2,
    ticks: 70,
    script(tick, api) {
      if (tick === 1) setBossHp(api, 540);
      if (tick === 1) protect(api, "ProtectMelee");
      if (tick >= 1 && api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  });
  const ticks = [...run.at.keys()];
  const warned = ticks.filter((tick) => run.at.get(tick).graphics.some(({ spotAnimId }) => spotAnimId === 382));
  const came = ticks.filter((tick) => run.at.get(tick).graphics.some(({ spotAnimId }) => spotAnimId === 379) && run.at.get(tick).orb && !run.at.get(tick - 1).orb);
  assert.ok(came.length >= 3, `${came.length} passes`);
  // The warning 3 ticks before; a pass every 12 ticks, from the east end first.
  assert.deepEqual(warned.slice(0, came.length), came.map((tick) => tick - 3));
  assert.deepEqual(came.slice(1).map((tick, n) => tick - came[n]), came.slice(1).map(() => 12));
  for (const [n, start] of came.entries()) {
    const from = n % 2 === 0 ? 36 : 26, way = n % 2 === 0 ? -1 : 1;
    // 2 ticks on its first tile, then a tile a tick; gone 11 ticks after it came.
    const path = [];
    for (let t = start; t < start + 11; t++) path.push(run.at.get(t).orb);
    assert.deepEqual(path, [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((step) => [from + way * step, 51]), `pass ${n}`);
  }
  // On the player on the row: one hit a pass, up to 27, and every stat down by 8.
  const hits = run.hits("Orb of Darkness");
  // The player stands on 31,51, the orb's sixth tile.
  assert.deepEqual(hits.map((hit) => hit.tick), came.filter((start) => start + 6 <= 70).map((start) => start + 6));
  assert.ok(hits.every((hit) => hit.effectiveDamage <= 27));
  const first = hits[0].tick;
  assert.equal(run.at.get(first - 1).attack - run.at.get(first).attack, 8);
  assert.ok(run.at.get(first - 1).prayer - run.at.get(first).prayer >= 8);
  // Not above 32%, nor post-quest.
  for (const [kind, hp] of [[AWAKENED, 560], ["duke_sucellus", 100]]) {
    const none = await fight({ kind, ticks: 40, script: (tick, api) => { if (tick === 1) { setBossHp(api, hp); attack(api, BOSS); } if (tick === 8) { attack(api, null); api.moveTo(31, 40); } } });
    assert.ok([...none.at.values()].every(({ orb }) => orb === null), `${kind} at ${hp}`);
  }
});

test("awakened bile follows both possible runs to the same endpoint", { skip }, async () => {
  await runScenario({ name: "duke-bile-path", kind: AWAKENED, seed: 1, ticks: 1, ...meleeGear }, {
    onTick(tick, engine) {
      const fight = engine.encounter;
      const player = engine.player();
      const start = [30, 30], end = [32, 31];
      for (const middle of [[31, 30], [31, 31]]) {
        fight.pools.clear();
        fight.trail = [];
        fight.bile = { landed: tick };
        const context = { tick, world: engine.worldState, playerPos: start };
        player.movementPath = [];
        fight.processPostTick(context);
        player.movementPath = [middle, end];
        fight.processPostTick({ ...context, playerPos: end });
        player.movementPath.length = 0;
        fight.stepPools({ tick: tick + 1 }, [], end, true);
        assert.deepEqual([...fight.pools.values()].sort(), [middle, end].sort());
      }
    },
  });
});
