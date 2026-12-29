// A fight with Zulrah written as the Outside plugin records one (Encounter Recorder's format 6), solo, rotation 3,
// with the timings of the recorded kills (encounters/zulrah/takeover.js has them): for test-zulrah-takeover.mjs.
// Written here because recordings are game data, never committed.
//
//   3    it rises in the middle (5071); venom on 14, 17, 20 and 23 (each two clouds, landing 3 and 4 ticks on, gone
//        30 ticks after they land); its dive on 27
//   30   up in the east, green: shots on 33, 36, 39, 42, 45 (ranged, landing 3 ticks on), eggs on 48 and 51 (a
//        melee snakeling hatching on 52, a magic one on 55); its dive on 55
//   58   up in the middle, red: venom on 61, an egg on 64, venom on 67, an egg on 70, venom on 73, an egg on 76; its
//        slams on 80 (5806, the player behind the east pillar the tick before) and 88 (5807); its dive on 96
//   99   up in the west, blue: shots on 102 (magic), 105 (magic), 108 (ranged), 111, 114 (magic); its dive on 117
//   120  up in the south, green: a shot on 123; it dies on 125
// The player hits it from 18 on; it regains a hitpoint every 6 ticks from the first (its bar shows it when hit).
// The first snakeling is killed on 57, the eggs of the red phase's on 85, 90 and 95, the magic one of 55 on 100.
export const ids = { serpentine: 2042, magma: 2043, tanzanite: 2044, melee: 2045, magic: 2046 };
const world = ([x, y]) => ({ x: x + 35 * 64, y: y + 47 * 64, p: 0 });
const lastTick = 130;
export const spots = { CENTER: [26, 65], EAST: [36, 63], WEST: [16, 63], SOUTH: [26, 54] }; // as the game has them
const drawn = ([x, y]) => [x + 2, y + 2];

// Its phases: [surfacing tick, form, place, dive tick].
export const phases = [
  [3, ids.serpentine, "CENTER", 27],
  [30, ids.serpentine, "EAST", 55],
  [58, ids.magma, "CENTER", 96],
  [99, ids.tanzanite, "WEST", 117],
  [120, ids.serpentine, "SOUTH", null],
];
export const rise = 3;
export const death = 125;
// Its actions: tick -> [kind, detail].
export const venom = {
  14: [[29, 61], [32, 61]], 17: [[26, 61], [23, 62]], 20: [[33, 64], [33, 67]], 23: [[23, 68], [23, 65]],
  61: [[33, 70], [33, 67]], 67: [[32, 61], [29, 61]], 73: [[23, 65], [23, 62]],
};
export const eggs = { 48: [[32, 64], ids.melee], 51: [[31, 61], ids.magic], 64: [[33, 64], ids.magic], 70: [[26, 61], ids.melee], 76: [[23, 68], ids.magic] };
export const shots = { 33: false, 36: false, 39: false, 42: false, 45: false, 102: true, 105: true, 108: false, 111: true, 114: true, 123: false };
export const slams = { 80: 5806, 88: 5807 };
const snakelingKills = { 52: 57, 55: 100, 68: 85, 74: 90, 80: 95 }; // hatched -> killed

// The player: at the east tip to 59, behind the east pillar to 98, south-west of the middle after.
export const meAt = (t) => (t < 60 ? [32, 70] : t < 99 ? [32, 64] : [28, 61]);
// What hits it, and its hitpoints as the game has them (a hitpoint back every 6 ticks from its first hit).
const hits = { 18: 30, 21: 25, 36: 40, 42: 35, 45: 20, 63: 20, 72: 30, 84: 25, 103: 40, 109: 45, 115: 38, 121: 50 };
const regained = (t) => (t >= 18 ? Math.floor((t - 18) / 6) : 0);
export const hpAt = (t) => Math.min(500, 500 - Object.entries(hits).reduce((sum, [tick, amount]) => (Number(tick) <= t ? sum + amount : sum), 0) + regained(t));
hits[death] = hpAt(death - 1) + 0;

export function writeZulrahFight() {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Zul-Andra", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const events = new Map();
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  const formAt = (t) => phases.filter(([from]) => from <= t).at(-1)?.[1] ?? ids.serpentine;
  const boss = (t) => ({ k: "npc", i: 700, id: formAt(t) });
  const spotAt = (t) => spots[phases.filter(([from]) => from <= t).at(-1)?.[2] ?? "CENTER"];
  const anim = (t, a) => {
    at(t, "anim", { who: boss(t), a, o: 0, ...world(drawn(spotAt(t))) });
  };
  const proj = (t, id, target, flight) => at(t, "proj", { id, to: id === 1044 || id === 1046 ? { k: "me" } : undefined, target: world(target), startCycle: t * 30, endCycle: (t + flight) * 30 });
  at(rise, "npc_spawn", { who: boss(rise), ...world(drawn(spots.CENTER)), tile: world(spots.CENTER), o: 0, a: 5071 });
  for (const [from, form] of phases.slice(1)) {
    if (form !== formAt(from - 1)) at(from, "npc_changed", { who: boss(from), from: formAt(from - 1) });
    anim(from, 5073);
  }
  for (const [, , , dive] of phases) if (dive !== null) anim(dive, 5072);
  for (const [t, pair] of Object.entries(venom)) {
    anim(Number(t), 5069);
    pair.forEach(([x, y], n) => {
      proj(Number(t), 1045, [x - 1, y - 1], 3 + n);
      at(Number(t) + 3 + n, "obj", { id: 11700, ...world([x, y]), kind: "game" });
      at(Number(t) + 33 + n, "obj_gone", { id: 11700, ...world([x, y]) });
    });
  }
  let snakeling = 800;
  for (const [t, [tile, id]] of Object.entries(eggs)) {
    anim(Number(t), 5069);
    proj(Number(t), 1047, tile, 4);
    const hatch = Number(t) + 4;
    const who = { k: "npc", i: snakeling++, id };
    at(hatch, "npc_spawn", { who, ...world(tile), tile: world(tile), o: 0, a: 2413 });
    for (let a = hatch + 3; a < snakelingKills[hatch]; a += 3) at(a, "anim", { who, a: 1741 });
    at(snakelingKills[hatch], "hit", { who, type: 16, amount: 1 });
    at(snakelingKills[hatch], "death", { who });
    at(snakelingKills[hatch] + 3, "npc_gone", { who, dead: true, ...world(tile) });
  }
  for (const [t, magic] of Object.entries(shots)) {
    anim(Number(t), 5069);
    proj(Number(t), magic ? 1046 : 1044, meAt(Number(t)), 3);
    at(Number(t) + 3, "hit", { who: { k: "me" }, type: 12, amount: 0 });
  }
  for (const [t, a] of Object.entries(slams)) anim(Number(t), a);
  for (const [t, amount] of Object.entries(hits)) at(Number(t), "hit", { who: boss(Number(t)), type: 16, amount });
  at(death, "death", { who: boss(death) });
  anim(death + 1, 5804);
  at(death + 6, "npc_gone", { who: boss(death + 6), dead: true });

  line(0, "scene", { baseX: 0, baseY: 0, plane: 0, instance: true, regions: [9007, 9008] });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [12926, 1]] });
  line(0, "items", { which: "inv", items: [[385, 1]] });
  // Its bar: the hitpoints it had as it was last hit (none before its first hit).
  const barOf = (t) => {
    const hit = Object.keys(hits).map(Number).filter((tick) => tick <= t).at(-1);
    return hit === undefined ? null : [1 + Math.floor((119 * Math.max(0, hpAt(hit))) / 500), 120];
  };
  const alive = new Map(); // NPC index -> { who, tile }
  for (let t = 0; t <= lastTick; t++) {
    // The lines' order within a tick: the encounter's events, then the tick (encounters' readers take both).
    for (const [e, fields] of events.get(t) ?? []) {
      line(t, e, fields);
      if (e === "npc_spawn" && fields.who.id >= ids.melee) alive.set(fields.who.i, { who: fields.who, tile: [fields.x - 35 * 64, fields.y - 47 * 64] });
      if (e === "npc_gone") alive.delete(fields.who.i);
    }
    const bar = barOf(t);
    const up = t >= rise && t < death + 6;
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(meAt(t)), tile: world(meAt(t)), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: [t >= 99 ? "PROTECT_FROM_MAGIC" : "PROTECT_FROM_MISSILES"] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: [
        ...(up ? [{ who: boss(t), ...world(drawn(spotAt(t))), tile: world(spotAt(t)), o: 0, a: -1, ...(bar ? { hp: bar } : {}) }] : []),
        ...[...alive.values()].map(({ who, tile }) => ({ who, ...world(tile), tile: world(tile), o: 0, a: -1 })),
      ],
      players: [],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
