// Yama with two players (kind "yama_full"): the second player, "player:1", fights beside the first, has his own Judge
// 50 tiles east of the first's, and his own phase-3 bursts (client/encounters/yama/YamaFullEncounter.js, "Two
// players").
import { attack, boss, command, equip, item, magicGear } from "./common.mjs";

const second = "player:1";
const challenge = (api) => command(api, { encounter: "yama_full", type: "challenge" });
const phase = (api) => api.engine.getEncounterSnapshot().state.phase;
// The inputs of one player: the first's are the api's own, the second's carry his id.
const as = (api, playerId) =>
  playerId === undefined
    ? api
    : { ...api, act: (action) => api.act(action, playerId), moveTo: (x, y) => api.moveTo(x, y, playerId), player: () => api.player(playerId) };
function target(api, npc) {
  if (!npc || npc.untargetable || api.player().attackTarget === npc.id) return;
  attack(api, npc.id);
}
function wield(api, itemId) {
  const slot = api.player().inventory.findIndex((held) => held?.id === itemId);
  if (slot >= 0) equip(api, slot, "weapon");
}
// His Judge's side, as yama-full.mjs crosses it: the stones up to him, his platform, then the Judge; the second
// player's room is the first's 50 tiles east.
const stones = [[7, 31], [6, 34], [7, 37], [7, 40], [6, 43], [7, 46]];
function judgeVisit(api, offset, judgeId) {
  const y = api.player().position[1];
  const stone = stones.find((tile) => tile[1] > y);
  if (stone) return api.moveTo(stone[0] + offset, stone[1]);
  if (y < 47) return api.moveTo(7 + offset, 48);
  const judge = api.npcs().find((npc) => npc.id === judgeId);
  if (!judge?.alive) return;
  wield(api, judge.overheadPrayers?.includes("magic") ? item.osmumtensFang : item.tumekensShadow);
  target(api, judge);
}
// One player's turn: his Judge while there is one, Yama otherwise.
function fight(api, offset, judgeId) {
  if (phase(api).startsWith("judge")) return judgeVisit(api, offset, judgeId);
  wield(api, item.tumekensShadow);
  target(api, boss(api));
}

const mage = { ...magicGear, inventory: [item.osmumtensFang, item.superRestore, item.superRestore, item.anglerfish, item.anglerfish] };

export const scenarios = [
  // Challenged on tick 1, both players fight him through phase 1, each crosses to his own Judge, phase 2, the
  // second Judges and into phase 3, every hazard taken: infinite health carries them.
  {
    name: "yama-full-duo/both-through",
    kind: "yama_full",
    seed: 7,
    ticks: 450,
    mechanics: { infiniteHealth: true },
    ...mage,
    players: [{ id: second, start: [29, 36], ...mage }],
    script(tick, api) {
      if (tick === 1) challenge(api);
      if (tick < 3) return;
      fight(api, 0, "yama-judge");
      fight(as(api, second), 50, "yama-judge:1");
    },
  },
];
