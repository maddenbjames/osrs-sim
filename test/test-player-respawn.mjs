// The engine's rule playerRespawn (client/engine/SimulationEngine.js, respawnPlayer): an encounter that answers it
// with { position } has a player who would die stand up there instead, as a raid respawns him (a new life: run
// energy full, no potion's boost held, nothing coming at him), and the run goes on;
// without the rule, or with an answer of nothing, he dies as before. Run on the fixture encounter (its sparring
// partner's hard hits on a player of 1 hitpoint), the rule given to it by the test.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";

const back = [31, 30]; // where the test's rule sends him
// The fixture fight: the partner walks in and hits for up to 20; the player has 1 hitpoint.
const fight = (rule, onTick) =>
  runScenario(
    {
      kind: "training_ground", seed: 7, ticks: 40, startHp: 1, mechanics: { trainingGroundHardHits: true },
      equipment: { weapon: 26219 }, // Osmumten's fang
      script(tick, api) {
        if (tick === 1 && rule) api.engine.encounterRules = { ...api.engine.encounterRules, playerRespawn: rule };
        if (tick === 1) api.moveTo(31, 36); // a tile clicked before the death: he does not walk back to it after
        if (tick === 2) {
          // What a respawn undoes: a drained Attack, a boosted Strength held by a potion, poison, run energy spent and a prayer on.
          const player = api.engine.player();
          player.stats = { ...player.stats, attack: { ...player.stats.attack, current: 70 }, strength: { ...player.stats.strength, current: 118 } };
          player.poisonState = { ...player.poisonState, poisonVarp: 6 };
          player.runEnergy = { ...player.runEnergy, energy: 1200 };
          player.combatTimers = { ...player.combatTimers, statDecayLocks: { strength: { source: "test", ticksRemaining: 500 } } };
          player.prayerState = { ...player.prayerState, points: 30 };
          player.stats = { ...player.stats, prayer: { ...player.stats.prayer, current: 30 } };
          api.act({ type: "protectionPrayer", prayer: "ProtectMagic" });
        }
      },
    },
    { onTick },
  );

// Without the rule he dies, and the run with him.
{
  const result = await fight(null, () => {});
  assert.equal(result.outcome.phase ?? result.outcome, "dead", JSON.stringify(result.outcome));
}
// An answer of nothing: as without the rule.
{
  let asked = 0;
  const result = await fight(() => {
    asked++;
    return null;
  }, () => {});
  assert.ok(asked >= 1, "the rule is asked");
  assert.equal(result.outcome.phase ?? result.outcome, "dead");
}
// An answer with a tile: he stands up there, whole, and the fight goes on.
{
  let respawn = null;
  let after = null;
  const result = await fight(() => ({ position: [...back] }), (tick, engine) => {
    if (respawn && after === null) after = [...engine.player().position];
    const event = engine.getLastTickEvents().find((each) => each.type === "player_respawned");
    if (respawn || !event) return;
    const player = engine.player();
    respawn = {
      position: event.position, alive: player.alive, hp: player.vitals.hp, prayer: player.prayerState.points,
      attack: player.stats.attack.current, strength: player.stats.strength.current, poison: player.poisonState.poisonVarp, protection: player.activePrayer ?? null,
      run: player.runEnergy.energy > 9900, locks: Object.keys(player.combatTimers.statDecayLocks ?? {}).length,
    };
  });
  assert.deepEqual(respawn, { position: back, alive: true, hp: 99, prayer: 99, attack: 99, strength: 99, poison: 0, protection: null, run: true, locks: 0 }); // run: full, less the step he runs on
  assert.notEqual(result.outcome.phase ?? result.outcome, "dead", "the run goes on");
  assert.deepEqual(after, back, "he stays where he stood up: the tile clicked before his death is dropped");
}
console.log("playerRespawn: without it, or answered with nothing, the player dies; answered with a tile, he stands up there whole and the run goes on");
process.exit(0);
