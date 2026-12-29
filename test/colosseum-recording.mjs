// A run of the Fortis Colosseum written as the Outside plugin records one (Encounter Recorder's format 6), with the
// timings of the recorded runs (encounters/colosseum/takeover.js has them): for test-colosseum-takeover.mjs.
// Written here because recordings are game data, never committed.
//
//   wave 1   Blasphemy chosen on 18; "Wave: 1" on 23: the warband and a shaman; completed on 71
//   wave 2   Minimus's interface opened on 74, closed without a choice on 75, again on 76; a choice worth 150 Glory
//            with no varbit (The Bees!) on 77; "Wave: 2" on 82 with a swarm; a jaguar on 148; completed on 218
//   wave 3   Myopia chosen on 230; "Wave: 3" on 235; the recording ends on 240
//   molten sand stands from 100 to 150 on 30,40, and from 200 on 31,41
export const ids = { shaman: 12811, jaguar: 12810, javelin: 12817, archer: 12814, seer: 12815, berserker: 12816, minimus: 12808, bees: 12823, sand: 50746 };
const world = ([x, y]) => ({ x: x + 28 * 64, y: y + 48 * 64, p: 0 });

export function writeColosseumRun() {
  const lastTick = 240;
  // The player: on 24,36 but on 25,36 from 80 to 81 and on 26,37 from 233; his hitpoints fall a point a tick.
  const meAt = (t) => (t >= 233 ? [26, 37] : t >= 80 && t <= 81 ? [25, 36] : [24, 36]);
  const hpAt = (t) => 99 - Math.floor(t / 10);
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Fortis Colosseum", area: "Fortis Colosseum", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  let index = 100;
  const npcs = [];
  const spawn = (t, id, tile, gone) => npcs.push({ index: index++, id, from: t, gone, tile });
  // Wave 1: the shaman on spawn point 40,35; the archer on 28,37, the seer two east, the berserker one east and north.
  for (const [id, tile] of [[ids.shaman, [40, 35]], [ids.berserker, [29, 38]], [ids.archer, [28, 37]], [ids.seer, [30, 37]]]) spawn(23, id, tile, 68);
  spawn(74, ids.minimus, [24, 37], 77);
  // Wave 2: a javelin colossus on 32,27 and the shaman on 19,32; the warband on 30,35; a swarm; a jaguar on 32,48.
  for (const [id, tile] of [[ids.berserker, [31, 36]], [ids.archer, [30, 35]], [ids.seer, [32, 35]], [ids.javelin, [32, 27]], [ids.shaman, [19, 32]], [ids.bees, [26, 30]]]) spawn(82, id, tile, 215);
  spawn(148, ids.jaguar, [32, 48], 215);
  spawn(221, ids.minimus, [24, 37], 230);
  for (const [id, tile] of [[ids.berserker, [29, 34]], [ids.archer, [28, 33]], [ids.seer, [30, 33]], [ids.shaman, [44, 37]], [ids.javelin, [35, 31]], [ids.javelin, [19, 37]]]) spawn(235, id, tile, lastTick + 1);

  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [12926, 1]] });
  line(0, "items", { which: "inv", items: [[3024, 1]] });
  for (const varbit of [9790, 9792, 9795, 9796, 9797, 9798, 9799, 4588, 10681]) line(2, "var", { varp: 4128, varbit, value: 0, init: true });
  line(2, "var", { varp: 4135, varbit: -1, value: 0, init: true });
  const vars = { 18: [[4128, 9790, 1], [4135, -1, 100], [4134, -1, 0]], 77: [[4135, -1, 150], [4134, -1, 0]], 230: [[4128, 9795, 1], [4135, -1, 200]] };
  const chats = { 23: "@mes_hl_red@Wave: 1", 71: "Wave 1 completed! Wave duration: @mes_hl_red@0:28.80", 82: "@mes_hl_red@Wave: 2", 218: "Wave 2 completed! Wave duration: @mes_hl_red@1:21.60", 235: "@mes_hl_red@Wave: 3" };
  const interfaces = { 16: "widget_open", 18: "widget_close", 74: "widget_open", 75: "widget_close", 76: "widget_open", 77: "widget_close", 221: "widget_open", 230: "widget_close" };
  const objs = { 100: ["obj", [30, 40]], 150: ["obj_gone", [30, 40]], 200: ["obj", [31, 41]] };
  for (let t = 0; t <= lastTick; t++) {
    for (const npc of npcs) {
      const who = { k: "npc", i: npc.index, id: npc.id };
      if (npc.from === t) line(t, "npc_spawn", { who, ...world(npc.tile), tile: world(npc.tile), o: 0, a: -1 });
      if (npc.gone === t) line(t, "npc_gone", { who, dead: true, ...world(npc.tile) });
    }
    if (interfaces[t]) line(t, interfaces[t], { group: 865 });
    for (const [varp, varbit, value] of vars[t] ?? []) line(t, "var", { varp, varbit, value });
    if (chats[t]) line(t, "chat", { type: "GAMEMESSAGE", name: "", text: chats[t] });
    if (objs[t]) line(t, objs[t][0], { id: ids.sand, ...world(objs[t][1]), kind: "ground" });
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(meAt(t)), tile: world(meAt(t)), o: 0, a: -1, hpNow: hpAt(t), hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: t >= 20 ? ["PROTECT_FROM_MAGIC"] : [] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: npcs.filter((npc) => npc.from <= t && t < npc.gone).map((npc) => ({ who: { k: "npc", i: npc.index, id: npc.id }, ...world(npc.tile), tile: world(npc.tile), o: 0, a: -1 })),
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n"), meAt, hpAt };
}
