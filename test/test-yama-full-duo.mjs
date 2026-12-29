import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/yama-full-duo.mjs";

// Yama with two players (yama-full-duo/both-through): what is shared, what is each one's.
const scenario = scenarios.find(({ name }) => name === "yama-full-duo/both-through");
const ids = ["player", "player:1"];
const seen = { autoBoth: false, judges: null, returns: [], burstOwners: new Set(), angles: new Map(), phases: new Set(), dealt: {}, fireballHits: {} };
let lastPhase = null;
const run = await runScenario(scenario, {
  onTick(tick, engine) {
    const world = engine.worldState;
    const phase = engine.getEncounterSnapshot().state.phase;
    seen.phases.add(phase);
    // One auto lands on both: both took a hit of his on this tick.
    const history = (id) => engine.withPlayer(id, () => engine.getDamageHistory());
    if (ids.every((id) => history(id).some((hit) => hit.tick === tick && hit.source === "YamaAttack"))) seen.autoBoth = true;
    // Each in his own room with his own Judge, the two at the same hitpoints.
    const judges = [world.actors.get("yama-judge"), world.actors.get("yama-judge:1")];
    if (phase === "judge1" && judges.every((judge) => judge?.alive) && !seen.judges)
      seen.judges = { positions: judges.map((judge) => [...judge.position]), players: ids.map((id) => [...world.actors.get(id).position]) };
    if (phase === "judge1" && judges.every((judge) => judge?.alive)) assert.equal(judges[0].vitals.hp, judges[1].vitals.hp, `tick ${tick}: one pool of hitpoints`);
    // Back in the arena, each on a tile of the 3 x 3 around (31, 38).
    if (lastPhase === "judge1-end" && phase === "p2") seen.returns.push(...ids.map((id) => [...world.actors.get(id).position]));
    lastPhase = phase;
    // A burst hurts its own player alone: each tick, his fireball hits are those his own bursts dealt.
    const encounter = engine.encounter;
    for (const id of ids) {
      const state = id === "player" ? encounter.state.fireballs : encounter.full.duo?.fireballs[id];
      const dealt = state ? state.impactDealt.size + state.explosionDealt.size : 0;
      const taken = history(id).filter((hit) => hit.tick === tick && hit.source === "Fireball").length;
      if (dealt >= (seen.dealt[id] ?? 0)) assert.equal(taken, dealt - (seen.dealt[id] ?? 0), `tick ${tick}, ${id}: his fireball hits are his own bursts'`);
      seen.fireballHits[id] = (seen.fireballHits[id] ?? 0) + taken;
      seen.dealt[id] = dealt;
    }
    // Phase 3's bursts are each player's: marked with whose, his side's angles.
    for (const state of engine.getEncounterSnapshot().visuals.fireballStates) {
      seen.burstOwners.add(state.ownerId);
      (seen.angles.get(state.phaseIndex) ?? seen.angles.set(state.phaseIndex, new Map()).get(state.phaseIndex)).set(state.ownerId, state.angle);
    }
  },
});

assert.equal(run.outcome, "victory", "the two of them kill him");
assert.ok(["p1", "judge1", "p2", "judge2", "p3"].every((phase) => seen.phases.has(phase)), "through every phase");
assert.ok(seen.autoBoth, "one of his autos hits both");
assert.deepEqual(seen.judges.positions, [[6, 50], [56, 50]], "a Judge in each room, the second 50 tiles east");
assert.deepEqual(seen.judges.players, [[7, 29], [57, 29]], "each player in his own room");
assert.equal(seen.returns.length, 2);
for (const [x, y] of seen.returns) assert.ok(x >= 30 && x <= 32 && y >= 37 && y <= 39, `back on the 3 x 3: ${x},${y}`);
assert.deepEqual([...seen.burstOwners].sort(), ids, "both players have bursts");
assert.ok(ids.every((id) => seen.fireballHits[id] > 0), "and each is hit by his own: " + JSON.stringify(seen.fireballHits));
assert.ok([...seen.angles.values()].some((byOwner) => byOwner.size === 2 && byOwner.get("player") !== byOwner.get("player:1")), "with their own sides' angles");

// The first dies in phase 1: the fight goes on, and Yama takes the second at once.
let checked = false;
await runScenario({ ...scenario, name: "yama-full-duo/first-dies", mechanics: {}, ticks: 12 }, {
  onTick(tick, engine) {
    if (tick === 8) {
      engine.applyEnvironmentalDamage({ baseDamage: 500, attackType: "typeless", source: "Test" }, tick);
      assert.equal(engine.worldState.actors.get("player").alive, false);
      assert.equal(engine.worldState.actors.get("player:1").alive, true);
      assert.equal(engine.canAdvanceTick(), true, "the fight goes on");
    }
    if (tick === 9) {
      assert.equal(engine.currentTick, 9, "a tick passed after the death");
      assert.equal(engine.worldState.actors.get("yama").combat.targetId, "player:1", "Yama is after the living one");
      checked = true;
    }
  },
});
assert.ok(checked);
console.log("yama full duo ok");
