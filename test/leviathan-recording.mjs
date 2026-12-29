// A post-quest fight with the Leviathan written as the Outside plugin records one (Encounter Recorder's format 6), with
// the timings of the encounter (encounters/leviathan/encounter.js and takeover.js have them): for
// test-leviathan-takeover.mjs. Written here because recordings are game data, never committed.
//
//   it surfaces  on 2; orbs from 6: the first volley every 3 ticks to 21, its roar on 24 (a rock on the player and the
//                two east and west that tell the lightning; two loose ones), the second every 2 from 29 to 43 (roar
//                45), the third from 50 to 64 (roar 66), the fourth from 71
//   the stun     a shadow spell on 74 from the west; 10 dealt from the front on 78; its back hit on 82 from the east
//   lightning    from 82: its start 85, strikes 89 to 123 after the player (east of it, then north from 100), two of
//                its orbs thrown on 92; the next orbs on 130 and 132, the second volley
//   the enrage   the hit on 134 takes it to 170: its roar and rocks, the pathfinder marked in the north-west and there
//                on 137, walking from 140; orbs every 2 from 139, rocks again on 142; the recording ends on 150
//   its hits     100 on 20, 200 on 40, 150 on 60, 10 on 78, 120 on 82, 50 on 100, 100 on 134
// Each rock that falls on the player puts them a tile south-west.
import { lightningSectors, sectorOf, turnSector } from "../client/encounters/leviathan/geometry.js";

export const ids = { boss: 12214, pathfinder: 12220 };
const world = ([x, y]) => ({ x: x + 32 * 64, y: y + 99 * 64, p: 0 });
export const lastTick = 150;
export const bossAt = [30, 33];
export function meAt(t) {
  if (t <= 30) return [43, 33];
  if (t <= 51) return [42, 32];
  if (t <= 69) return [41, 31];
  if (t <= 80) return [24, 36];
  if (t <= 99) return [42, 36];
  if (t <= 129) return [33, 45];
  if (t <= 140) return [40, 44];
  if (t <= 148) return [39, 43];
  return [38, 42];
}
const volleyOrbs = [[6, 9, 12, 15, 18, 21], [29, 31, 33, 35, 37, 39, 41, 43], [50, 52, 54, 56, 58, 60, 62, 64], [71, 72, 73], [130, 132]];
const flights = [5, 5, 4, 3, 5];
export const orbs = volleyOrbs.flatMap((ticks, volley) => ticks.map((t, n) => ({ t, flight: flights[volley], style: volley === 2 && n % 3 === 2 ? "melee" : n % 2 ? "range" : "magic" })))
  .concat([139, 141, 143, 145, 147, 149].map((t, n) => ({ t, flight: 5, style: n % 2 ? "range" : "magic" })));
const orbIds = { magic: 2489, range: 2487, melee: 2488 };
// The rocks that fall and stay: [tick, tile, rotation]; they lie 7 ticks later.
export const rocks = [[24, [43, 33], 1], [24, [25, 36], 0], [24, [41, 36], 2], [45, [42, 32], 3], [66, [41, 31], 0], [134, [40, 44], 1], [142, [39, 43], 2]];
export const debris = [[24, [30, 28], 20], [24, [40, 30], 80]]; // [tick, tile, delay in cycles]
export const sideOrbs = [[92, [27, 32], 4], [92, [30, 42], 6]]; // [tick, tile, flight]
export const bossHits = { 20: 100, 40: 200, 60: 150, 78: 10, 82: 120, 100: 50, 134: 100 };
const pathfinderSw = (t) => (t < 140 ? [26, 41] : [26 + Math.min(t - 139, 12), 41]);
// The lightning's sectors, struck as the encounter strikes them (the first beside the player as it starts, then after
// where they stood two ticks before).
export const strikes = new Map();
{
  let sector = (sectorOf(meAt(84)) + 1) % 20;
  for (let t = 89; t <= 123; t++) {
    if (t > 89) sector = turnSector(sector, sectorOf(meAt(t - 2)));
    strikes.set(t, sector);
  }
}

export function writeLeviathanFight() {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "The Leviathan", area: "The Leviathan", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const boss = { k: "npc", i: 700, id: ids.boss };
  const pathfinder = { k: "npc", i: 701, id: ids.pathfinder };
  const events = new Map();
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  const say = (t, text) => at(t, "chat", { type: "GAMEMESSAGE", text });
  at(2, "npc_spawn", { who: boss, ...world([33, 36]), tile: world(bossAt), o: 0, a: 10291 });
  at(2, "anim", { who: boss, a: 10291 });
  for (const { t, flight, style } of orbs) {
    at(t, "proj", { id: orbIds[style], to: { k: "me" }, start: world([33, 36]), target: world(meAt(t)), startCycle: t * 30 + 30, endCycle: t * 30 + flight * 30, startHeight: 550, endHeight: 100, slope: 30, startPos: 124 });
    at(t, "anim", { who: boss, a: 10278 });
  }
  for (const t of [24, 45, 66, 82, 134]) at(t, "anim", { who: boss, a: 10282 });
  for (const [t, tile, rotation] of rocks) {
    at(t, "gfx", { id: 2477 + rotation, start: t * 30 + 50, z: -248, ...world(tile) });
    at(t + 7, "obj", { id: 47590, ...world(tile), kind: "game", orient: rotation * 512 });
  }
  for (const [t, tile, delay] of debris) at(t, "gfx", { id: 2475, start: t * 30 + delay, z: -248, ...world(tile) });
  say(74, "@mes_hl_gre@Your spell stuns the Leviathan!");
  at(75, "anim", { who: boss, a: 10294 });
  say(82, "@mes_hl_gre@You hit the Leviathan right in its weak spot!");
  say(82, "@mes_hl_pur@The Leviathan charges up a lightning attack...");
  at(85, "anim", { who: boss, a: 10285 });
  at(89, "anim", { who: boss, a: 10286 });
  for (const [t, sector] of strikes) for (const tile of lightningSectors[sector]) at(t, "gfx", { id: 2503, start: t * 30, z: 0, ...world(tile) });
  at(124, "anim", { who: boss, a: 10287 });
  for (const [t, tile, flight] of sideOrbs) at(t, "proj", { id: 2506, start: world([33, 36]), target: world(tile), startCycle: t * 30 + 20, endCycle: t * 30 + flight * 30, startHeight: 800, endHeight: 0, slope: 3, startPos: 200 });
  for (const [dx, dy] of [[0, 0], [0, 1], [0, -1], [-1, 0], [1, 0]]) at(134, "gfx", { id: 2298, start: 134 * 30, z: 0, ...world([27 + dx, 42 + dy]) });
  at(137, "npc_spawn", { who: pathfinder, ...world([27, 42]), tile: world([26, 41]), o: 0, a: 10296 });
  say(137, "@mes_hl_mag@The Leviathan focuses on you intensely...");
  for (const [tick, amount] of Object.entries(bossHits)) at(Number(tick), "hit", { who: boss, type: 16, amount });

  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [20997, 1]] });
  line(0, "items", { which: "inv", items: [[3024, 1]] });
  for (let t = 0; t <= lastTick; t++) {
    for (const [e, fields] of events.get(t) ?? []) line(t, e, fields);
    const lost = Object.entries(bossHits).reduce((sum, [tick, amount]) => (Number(tick) <= t ? sum + amount : sum), 0);
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(meAt(t)), tile: world(meAt(t)), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: [] },
      ui: { tab: 3, spellbook: 1, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: [
        ...(t >= 2 ? [{ who: boss, ...world([33, 36]), tile: world(bossAt), o: 512, a: -1, hp: [1 + Math.floor((29 * (900 - lost)) / 900), 30] }] : []),
        ...(t >= 137 ? [{ who: pathfinder, ...world([pathfinderSw(t)[0] + 1, 42]), tile: world(pathfinderSw(t)), o: 0, a: -1 }] : []),
      ],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
