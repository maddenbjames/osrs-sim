// A fight with the Maggot King written as the Outside plugin records one (Encounter Recorder's format 6), with the
// timings of the recorded fights (encounters/maggot-king/encounter.js and takeover.js have them): for
// test-maggot-king-takeover.mjs. Written here because recordings are game data, never committed.
//
//   ranged    spits on 4, 10, 16 and 22, each splatting on 30,34 to 32,34 2 ticks on, its poisonous bile 3 after
//             that; he is hit for 100 on 12 and 150 on 20
//   screech   on 28 at 1250: a larva comes up on 27,43 on 31 (west), comes down to row 34 by 40, crawls east
//             from 41 and is killed on 50; carrion lies on 26,35 and 34,35 from 37
//   magic     spits on 41, 46, 51 and 56, splatting on row 36 from x 24, 27, 30 and 33 (sticky bile); hit for 300
//             on 50
//   screech   on 61 at 950: he goes down to the bones (y 37 by 65); a larva comes up on 37,43 on 64 (east) and
//             comes down to row 35
//   slams     on 72 (its sequence) and 76 (the same sequence again: not sent), the debris on their twelve tiles as
//             each begins, the impact 2 ticks on, three sticky biles with it; the recording ends on 80
// The player stands on 31,33 (on 32,33 from 70), attacking him on every 4th tick.
export const ids = { king: 15742, larva: 15743, poison: 33423, sticky: 33424, carrion: 33425 };
const world = ([x, y]) => ({ x: x + 45 * 64, y: y + 125 * 64, p: 0 });
const lastTick = 80;

export const meAt = (t) => (t >= 70 ? [32, 33] : [31, 33]);
// Where he stands: far on 29,39, down to the bones after the second screech's throw.
export const kingAt = (t) => (t >= 65 ? [29, 37] : t === 64 ? [29, 38] : [29, 39]);
// The first larva: up on 27,43 on 31, a tile a tick down to row 34 (40), then east from 41.
export const larvaAt = (t) => (t >= 40 ? [27 + Math.max(0, t - 40), 34] : [27, 43 - (t - 31)]);
export const splatTiles = (s, style) => {
  const [x, y] = style === "range" ? [30, 34] : [24 + ((s - 41) / 5) * 3, 36];
  return [[x, y], [x + 1, y], [x + 2, y]];
};
export const slamTiles = (t) => {
  const middle = kingAt(t)[0] + 2;
  const tiles = [];
  for (let x = middle - 1; x <= middle + 1; x++) for (let y = 33; y <= 36; y++) tiles.push([x, y]);
  return tiles;
};

export function writeMaggotKingFight() {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Maggot King", area: "Maggot King", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const king = { k: "npc", i: 500, id: ids.king };
  const larvae = [
    { who: { k: "npc", i: 600, id: ids.larva }, from: 31, until: 52, at: larvaAt },
    { who: { k: "npc", i: 601, id: ids.larva }, from: 64, until: lastTick + 1, at: (t) => [37, Math.max(35, 43 - (t - 64))] },
  ];
  const spits = { 4: "range", 10: "range", 16: "range", 22: "range", 41: "magic", 46: "magic", 51: "magic", 56: "magic" };
  const hits = { 12: 100, 20: 150, 50: 300 };
  const events = new Map();
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  for (const [tick, style] of Object.entries(spits)) {
    const s = Number(tick);
    const tiles = splatTiles(s, style);
    at(s, "anim", { who: king, a: style === "range" ? 13933 : 13934 });
    at(s, "proj", { from: king, to: { k: "me" }, id: style === "range" ? 1792 : 3445, start: world(kingAt(s)), target: world(meAt(s)) });
    at(s + 3, "anim", { who: king, a: -1 });
    for (const tile of tiles) at(s + 2, "gfx", { id: 3999, ...world(tile) });
    for (const tile of tiles) at(s + 5, "obj", { id: style === "range" ? ids.poison : ids.sticky, ...world(tile), kind: "game" });
  }
  for (const s of [28, 61]) {
    at(s, "anim", { who: king, a: 13922 });
    at(s + 6, "anim", { who: king, a: -1 });
  }
  for (const tile of [[26, 35], [34, 35]]) at(37, "obj", { id: ids.carrion, ...world(tile), kind: "game" });
  for (const s of [72, 76]) {
    if (s === 72) at(s, "anim", { who: king, a: 13925 });
    for (const tile of slamTiles(s)) at(s, "gfx", { id: 3998, ...world(tile) });
    for (const tile of slamTiles(s)) at(s + 2, "gfx", { id: 2953, ...world(tile) });
    for (const tile of slamTiles(s).slice(0, 3)) at(s + 2, "obj", { id: ids.sticky, ...world(tile), kind: "game" });
  }
  for (const [tick, amount] of Object.entries(hits)) at(Number(tick), "hit", { who: king, type: 16, amount });
  at(50, "hit", { who: larvae[0].who, type: 16, amount: 30 });
  at(50, "death", { who: larvae[0].who });
  at(52, "npc_gone", { who: larvae[0].who, dead: true });
  for (let t = 4; t <= lastTick; t += 4) at(t, "anim", { who: { k: "me" }, a: 426 });

  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [20997, 1]] });
  line(0, "items", { which: "inv", items: [[3024, 1]] });
  line(0, "npc_spawn", { who: king, ...world(kingAt(0)), tile: world(kingAt(0)), o: 0, a: -1, init: true });
  for (let t = 0; t <= lastTick; t++) {
    for (const larva of larvae) if (larva.from === t) line(t, "npc_spawn", { who: larva.who, ...world(larva.at(t)), tile: world(larva.at(t)), o: 0, a: 13914 });
    for (const [e, fields] of events.get(t) ?? []) line(t, e, fields);
    const lost = Object.entries(hits).reduce((sum, [tick, amount]) => (Number(tick) <= t ? sum + amount : sum), 0);
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(meAt(t)), tile: world(meAt(t)), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: [], int: king },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: [
        { who: king, ...world(kingAt(t)), tile: world(kingAt(t)), o: 0, a: -1, hp: [Math.ceil(((1500 - lost) / 1500) * 120), 120] },
        ...larvae.filter((larva) => larva.from <= t && t < larva.until).map((larva) => ({ who: larva.who, ...world(larva.at(t)), tile: world(larva.at(t)), o: 0, a: -1 })),
      ],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
