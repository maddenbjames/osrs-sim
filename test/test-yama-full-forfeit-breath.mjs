// Yama's whole fight under the Contract of Forfeit Breath (YamaFullEncounter,
// fullFightData.js "Under a contract"): the scenarios yama-full/forfeit-breath
// and yama-full/forfeit-breath-drain, against what the five recorded kills show.
import assert from "node:assert/strict";
import { runScenario, loadScenarios } from "../tools/determinism/harness.mjs";

const scenarios = await loadScenarios("yama-full");
const named = (name) => scenarios.find((s) => s.name === name);

// Every hazard taken, run energy kept up.
const slots = { p1: [], p2: [] };
const streakStarts = { p1: new Set(), p2: new Set() };
const waveLines = { p1: new Set(), p2: new Set() };
const judgeGaps = [];
const fireballsPerLanding = new Map();
let lastJudgeAttack = null;
await runScenario(named("yama-full/forfeit-breath"), {
  onTick(tick, engine) {
    const f = engine.encounter.full;
    const phase = f.phase.slice(0, 2);
    for (const event of engine.getLastTickEvents())
      if (event.type === "attack_started" && event.sourceId === "yama" && slots[f.phase]) slots[f.phase].push(tick);
    if (streakStarts[phase]) for (const streak of f.streaks) streakStarts[phase].add(streak.startTick);
    const waves = engine.encounter.state.run.waveConfig;
    if (waveLines[phase] && waves.lines && waves.startDelay < 1e9) waveLines[phase].add(waves.lines.join(""));
    if (f.judge && f.judge.attacks > 0 && f.judge.lastSeen !== f.judge.attacks) {
      f.judge.lastSeen = f.judge.attacks;
      if (lastJudgeAttack !== null) judgeGaps.push(tick - lastJudgeAttack);
      lastJudgeAttack = tick;
    }
    if (!f.judge) lastJudgeAttack = null;
    for (const fireball of f.fireballs) fireballsPerLanding.set(fireball.landTick, new Set([...(fireballsPerLanding.get(fireball.landTick) ?? []), fireball.tile.join()]));
  },
});
// OBS: his slots 7 ticks apart in phases 1 and 2 (his autos, which are what attack_started shows here).
for (const phase of ["p1", "p2"]) {
  assert.ok(slots[phase].length > 3, `${phase}: ${slots[phase]}`);
  for (let i = 1; i < slots[phase].length; i++) assert.equal((slots[phase][i] - slots[phase][i - 1]) % 7, 0, `${phase}: ${slots[phase]}`);
}
// The streaks of a block: two batches 6 ticks apart in phase 1, three at +0, +6 and +9 in phase 2.
const batches = (starts) => {
  const ticks = [...starts].sort((a, b) => a - b);
  const groups = [];
  for (const tick of ticks) if (groups.length && tick - groups.at(-1)[0] <= 9) groups.at(-1).push(tick); else groups.push([tick]);
  return groups.map((group) => group.map((tick) => tick - group[0]));
};
assert.ok(batches(streakStarts.p1).length > 0);
for (const offsets of batches(streakStarts.p1)) assert.deepEqual(offsets, [0, 6]);
assert.ok(batches(streakStarts.p2).length > 0);
for (const offsets of batches(streakStarts.p2)) assert.deepEqual(offsets, [0, 6, 9]);
// Two waves in phase 1 and three in phase 2, the sides in turn.
for (const lines of waveLines.p1) assert.match(lines, /^(LR|RL)$/);
for (const lines of waveLines.p2) assert.match(lines, /^(LRL|RLR)$/);
assert.ok(waveLines.p1.size > 0 && waveLines.p2.size > 0);
// The Judge every 3 ticks, two fireballs an attack (one when the player stands on the last stone).
assert.ok(judgeGaps.length > 5 && judgeGaps.every((gap) => gap === 3), String(judgeGaps));
assert.ok([...fireballsPerLanding.values()].some((tiles) => tiles.size === 2));

// Run energy kept: it holds before the challenge's line, drains 50 a tick on top of regen after it (with 100 a
// hitpoint of damage), and the run fails as it reaches 0.
const energy = [];
let lineTick = null;
let engineAtEnd = null;
await runScenario(named("yama-full/forfeit-breath-drain"), {
  onTick(tick, engine) {
    energy[tick] = engine.runEnergy.energy;
    if (lineTick === null && engine.encounter.full.phase === "rising") lineTick = tick;
    engineAtEnd = engine;
  },
});
assert.ok(lineTick !== null);
assert.ok(energy[lineTick] > 9900, `energy ${energy.slice(0, lineTick + 1)}`); // only the walk to the throne
const resting = energy[lineTick + 2] - energy[lineTick + 1];
// The player's regen (+23 at agility 84 in the recordings, +24 at 99 here) less the contract's 50.
assert.ok(resting >= -27 && resting <= -26, `energy ${energy.slice(lineTick, lineTick + 4)}`);
assert.equal(engineAtEnd.failedCondition, "StaminaDepleted");
console.log("yama full fight, forfeit breath: ok");
process.exit(0);
