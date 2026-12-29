// A fight with the Mad Angel written as the Outside plugin records one (Encounter Recorder's format 6), with the
// timings of the recorded fights (encounters/mad-angel/encounter.js and takeover.js have them): for
// test-mad-angel-takeover.mjs. Written here because recordings are game data, never committed.
//
//   0    she wakes (16306 to 16307, her waking sequence), and is 16305 on 3
//   4    swings on 4, 10 and 16, each landing 2 ticks on
//   22   a sweep drawn to her right: across to her left on 28, a cleave on 34 and on 40 (the same sequence again: not
//        sent, the dust alone), her reset on 46; the player stands west of her, then south-west
//   52   swings on 52, 58 and 64
//   70   the blast: the ball to 44,38 landing on 76, bounced back (the player beside it from 69, on it from 75),
//        thrown again to 44,40 landing on 82 and exploding (the player not on it); swings on 76, 82 and 88 meanwhile
//   94   swings on 94 and 100
//   106  her smite (the round's third), the strike on 112: Protect from Magic switched on that tick
//   118  "...!" at 320 (hit for 205 on 60, 20 by the ball on 78 and 210 on 108, after her smite), an enraged sweep
//        drawn to her left on 122, a cleave every 4 ticks; she dies on 140
// The player attacks her on 103 and 107 (not after the strike).
export const ids = { angel: 16305, asleep: 16306, waking: 16307 };
const world = ([x, y]) => ({ x: x + 39 * 64, y: y + 34 * 64, p: 0 });
const lastTick = 141;
export const angelStart = [36, 39];

// The player: east of her, then west (from 21), south-west (from 31), running east under her from 66 to two tiles from
// the ball's first tile by 69, on it from 75 to 77, back east by 79 (a tile or two a tick, as a run can follow).
const walks = { 66: [36, 37], 67: [38, 37], 68: [40, 38], 78: [42, 39] };
export const meAt = (t) =>
  walks[t] ?? (t >= 79 ? [40, 40] : t >= 75 ? [44, 38] : t >= 69 ? [42, 38] : t >= 31 ? [34, 37] : t >= 21 ? [34, 40] : [40, 40]);
export const angelAt = () => angelStart;
export const ballTiles = [[44, 38], [44, 40]];
export const swings = [4, 10, 16, 52, 58, 64, 76, 82, 88, 94, 100];
const hits = { 60: 205, 108: 210 };

export function writeMadAngelFight() {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Mad Angel", area: "Mad Angel", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const angel = (id) => ({ k: "npc", i: 700, id });
  const events = new Map();
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  const idAt = (t) => (t >= 3 ? ids.angel : ids.waking);
  at(0, "npc_changed", { who: angel(ids.waking), from: ids.asleep });
  at(0, "anim", { who: angel(ids.waking), a: 3321 });
  at(3, "npc_changed", { who: angel(ids.angel), from: ids.waking });
  for (const s of swings) {
    at(s, "anim", { who: angel(ids.angel), a: 4589 });
    at(s + 4, "anim", { who: angel(ids.angel), a: -1 });
    at(s + 2, "hit", { who: { k: "me" }, type: 12, amount: 0 });
  }
  // The sweep: draw right (14429), across (14431), cleave left (14434), the same again (not sent), reset left (14436).
  at(22, "anim", { who: angel(ids.angel), a: 14429 });
  at(28, "anim", { who: angel(ids.angel), a: 14431, o: 512 });
  at(34, "anim", { who: angel(ids.angel), a: 14434, o: 512 });
  at(46, "anim", { who: angel(ids.angel), a: 14436, o: 512 });
  for (const c of [28, 34, 40, 46]) at(c, "gfx", { id: 2184, ...world([36, 38]) });
  // The blast.
  at(70, "anim", { who: angel(ids.angel), a: 14443 });
  const from = world([37, 40]);
  at(70, "proj", { id: 4015, from: angel(ids.angel), start: from, target: world(ballTiles[0]), startCycle: 71 * 30, endCycle: 76 * 30 });
  at(76, "proj", { id: 4015, to: angel(ids.angel), start: world(ballTiles[0]), target: from, startCycle: 76 * 30, endCycle: 77 * 30 });
  at(76, "proj", { id: 4015, from: angel(ids.angel), start: from, target: world(ballTiles[1]), startCycle: 77 * 30, endCycle: 82 * 30 });
  at(78, "hit", { who: angel(ids.angel), type: 16, amount: 20 });
  for (const tile of [[40, 40], [44, 40], [34, 37]]) at(82, "gfx", { id: 4016, ...world(tile) });
  // The smite, its strike prayed against on the tick.
  at(106, "anim", { who: angel(ids.angel), a: 4590 });
  at(111, "spot", { who: { k: "me" }, spot: [{ id: 4013 }] });
  at(112, "hit", { who: { k: "me" }, type: 12, amount: 0 });
  for (const t of [103, 107]) at(t, "anim", { who: { k: "me" }, a: 401 });
  // The enrage, and her enraged sweep: draw left (14440), cleaves every 4.
  at(118, "say", { who: angel(ids.angel), text: "...!" });
  at(122, "anim", { who: angel(ids.angel), a: 14440 });
  for (const c of [126, 130, 134, 138]) at(c, "gfx", { id: 2184, ...world([36, 38]) });
  at(126, "anim", { who: angel(ids.angel), a: 14441, o: 1536 });
  for (const [tick, amount] of Object.entries(hits)) at(Number(tick), "hit", { who: angel(ids.angel), type: 16, amount });
  at(140, "hit", { who: angel(ids.angel), type: 16, amount: 320 });
  at(140, "death", { who: angel(ids.angel) });
  at(141, "anim", { who: angel(ids.angel), a: 14448 });

  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [4151, 1]] });
  line(0, "items", { which: "inv", items: [[385, 1]] });
  line(0, "npc_spawn", { who: angel(ids.asleep), ...world(angelStart), tile: world(angelStart), o: 1536, a: -1, init: true });
  for (let t = 0; t <= lastTick; t++) {
    for (const [e, fields] of events.get(t) ?? []) line(t, e, fields);
    const lost = Object.entries(hits).reduce((sum, [tick, amount]) => (Number(tick) <= t ? sum + amount : sum), 0) + (t >= 78 ? 20 : 0) + (t >= 140 ? 320 : 0);
    const prayers = t >= 112 && t < 114 ? ["PROTECT_FROM_MAGIC"] : ["PROTECT_FROM_MELEE"];
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(meAt(t)), tile: world(meAt(t)), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers, int: angel(idAt(t)) },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: [{ who: angel(idAt(t)), ...world(angelStart), tile: world(angelStart), o: 0, a: -1, hp: [1 + Math.floor((119 * Math.max(0, 755 - lost)) / 755), 120] }],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
