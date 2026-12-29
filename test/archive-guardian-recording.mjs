// A fight with the Archive Guardian written as the Outside plugin records one (Encounter Recorder's format 6), solo,
// with the timings of the recorded raids (encounters/archive-guardian/encounter.js and takeover.js have them): for
// test-archive-guardian-takeover.mjs. Written here because recordings are game data, never committed.
//
//   15   it is touched (its waking, 14755), and flies on 20 (16657 to 16659); the batteries come alive
//   24   rocks on 24 and 29, a slam on 34 (the player under it on 33), rocks on 39, its mushrooms on 44 (two, ripe on
//        47; the first bursts on 51 with the player beside it, gone on 53), rocks on 49
//   46   the south-west battery dies; its blast of 220 on the shield on 50
//   53   the hit that breaks its shield (100 of 100 left: 100 on 30, 130 on 40, the blast, this); it lands on 56
//   61   a vine every 3 ticks beside the player to 85, each gone 13 ticks on; hit for 200, 150 and 100 on the ground
//   91   it rises (35 ticks on the ground) at 650; rocks on 96, mushrooms on 101, rocks on 106
//   108  its shield broken (300 on 100, 250 on 108); it lands on 111; a vine on 116; hit for 300 on 115 (350 left,
//        under a third): no vine on 119, and it rises enraged on 122, a vine's tick
//   127  its mushrooms on 127, its Hyper Beam on 132 (the player hit on 142), mushrooms on 147, the beam on 152
//   154  its shield broken while enraged (300 on 150, 250 on 154): down at once, no fall
//   160  it dies (the last 350 on 157 and 160); its defeated form on 167
export const ids = { dormant: 16657, defeated: 16658, flying: 16659, grounded: 16660, batteryInactive: 16661, battery: 16662, vine: 16664 };
const world = ([x, y]) => ({ x: x + 64 * 64, y: y + 87 * 64, p: 0 });
const lastTick = 170;
export const bossStart = [29, 29];
export const batteryTiles = [[18, 24], [18, 37], [43, 37], [43, 24]];
export const mushroomTiles = [[32, 24], [34, 22]];

// The player: three tiles south of it; under it on 33; beside the first mushroom from 51 to 52; the vines beside him.
export const meAt = (t) => (t === 33 ? [31, 30] : t >= 51 && t <= 52 ? [31, 24] : [31, 25]);
// What hits it: on the shield while it flies, on its hitpoints on the ground (the blast of 220 on 50 among them).
const hits = { 30: 100, 40: 130, 50: 220, 53: 100, 60: 200, 70: 150, 80: 100, 100: 300, 108: 250, 115: 300, 150: 300, 154: 250, 157: 200, 160: 150 };
const formAt = (t) => (t >= 167 ? ids.defeated : t >= 154 ? ids.grounded : t >= 122 ? ids.flying : t >= 111 ? ids.grounded : t >= 91 ? ids.flying : t >= 56 ? ids.grounded : t >= 20 ? ids.flying : ids.dormant);
export const vineTicks = [61, 64, 67, 70, 73, 76, 79, 82, 85, 116];

export function writeArchiveGuardianFight() {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "The Fractured Archive", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const events = new Map();
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  const boss = (t) => ({ k: "npc", i: 900, id: formAt(t) });
  const battery = (n, id) => ({ k: "npc", i: 910 + n, id });
  at(15, "anim", { who: boss(15), a: 14755 });
  at(20, "npc_changed", { who: boss(20), from: ids.dormant });
  for (let n = 0; n < 4; n++) at(20, "npc_changed", { who: battery(n, ids.battery), from: ids.batteryInactive });
  const turns = { 24: 14751, 29: 14751, 34: 14752, 39: 14751, 44: 14753, 49: 14751, 96: 14751, 101: 14753, 106: 14751, 127: 14753, 132: 14754, 147: 14753, 152: 14754 };
  for (const [t, a] of Object.entries(turns)) {
    at(Number(t), "anim", { who: boss(Number(t)), a });
    at(Number(t) + 3, "anim", { who: boss(Number(t) + 3), a: -1 });
  }
  // The mushrooms: growing, ripe, the first bursting and gone.
  for (const tile of mushroomTiles) at(44, "obj", { id: 62578, ...world(tile), kind: "game", anim: 14756 });
  for (const tile of mushroomTiles) {
    at(47, "obj_gone", { id: 62578, ...world(tile) });
    at(47, "obj", { id: 62579, ...world(tile), kind: "game" });
  }
  at(51, "obj_gone", { id: 62579, ...world(mushroomTiles[0]) });
  at(51, "obj", { id: 62580, ...world(mushroomTiles[0]), kind: "game" });
  at(53, "obj_gone", { id: 62580, ...world(mushroomTiles[0]) });
  at(52, "hit", { who: { k: "me" }, type: 16, amount: 10 });
  // The south-west battery.
  at(46, "death", { who: battery(0, ids.battery) });
  at(46, "anim", { who: battery(0, ids.battery), a: 15025 });
  at(49, "npc_changed", { who: battery(0, 16663), from: ids.battery });
  // Its landings and rises.
  for (const t of [56, 111]) {
    at(t, "npc_changed", { who: boss(t), from: ids.flying });
    at(t, "anim", { who: boss(t), a: 14747 });
  }
  at(154, "npc_changed", { who: boss(154), from: ids.flying });
  for (const t of [91, 122]) {
    at(t, "npc_changed", { who: boss(t), from: ids.grounded });
    at(t, "anim", { who: boss(t), a: 14748 });
  }
  // The vines, one at a time beside the player (east of him), each gone 13 ticks on.
  vineTicks.forEach((t, n) => {
    at(t, "npc_spawn", { who: { k: "npc", i: 950 + n, id: ids.vine }, ...world([32, 25]), tile: world([32, 25]) });
    at(t + 13, "npc_gone", { who: { k: "npc", i: 950 + n, id: ids.vine } });
  });
  at(142, "hit", { who: { k: "me" }, type: 16, amount: 64 });
  for (const [t, amount] of Object.entries(hits)) at(Number(t), "hit", { who: boss(Number(t)), type: 16, amount });
  at(160, "death", { who: boss(160) });
  at(160, "anim", { who: boss(160), a: 14749 });
  at(167, "npc_changed", { who: boss(167), from: ids.grounded });

  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [4151, 1]] });
  line(0, "items", { which: "inv", items: [[385, 1]] });
  line(0, "npc_spawn", { who: boss(0), ...world(bossStart), tile: world(bossStart), o: 0, a: -1, init: true });
  batteryTiles.forEach((tile, n) => line(0, "npc_spawn", { who: battery(n, ids.batteryInactive), ...world(tile), tile: world(tile), o: 0, a: -1, init: true }));
  // Its bar: its shield while it flies (from 550 each time it goes up), its hitpoints on the ground (empty for the
  // ticks after it lands till it is hit there, as the game shows it).
  const ups = [20, 91, 122];
  const lostBetween = (from, to, form) => Object.entries(hits).reduce((sum, [tick, amount]) => (Number(tick) > from && Number(tick) <= to && formAt(Number(tick)) === form ? sum + amount : sum), 0);
  const barOf = (t) => {
    const form = formAt(t);
    if (form === ids.flying) {
      const up = ups.filter((each) => each <= t).at(-1);
      const left = Math.max(0, 550 - lostBetween(up - 1, t, ids.flying));
      return [left === 0 ? 0 : 1 + Math.floor((99 * left) / 550), 100];
    }
    if (form === ids.grounded) {
      const left = 1100 - lostBetween(0, t, ids.grounded);
      const hitSince = Object.keys(hits).some((tick) => Number(tick) <= t && Number(tick) > (t >= 154 ? 154 : t >= 111 ? 111 : 56));
      return hitSince ? [1 + Math.floor((99 * left) / 1100), 100] : [0, 100];
    }
    return null;
  };
  for (let t = 0; t <= lastTick; t++) {
    for (const [e, fields] of events.get(t) ?? []) line(t, e, fields);
    const bar = barOf(t);
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(meAt(t)), tile: world(meAt(t)), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: ["PROTECT_FROM_MISSILES"] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: [
        { who: boss(t), ...world(bossStart), tile: world(bossStart), o: 0, a: -1, ...(bar ? { hp: bar } : {}) },
        ...batteryTiles.map((tile, n) => ({ who: battery(n, t < 20 ? ids.batteryInactive : n === 0 && t >= 49 ? 16663 : ids.battery), ...world(tile), tile: world(tile), o: 0, a: -1 })),
      ],
      players: [],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
