// A fight with Araxxor written as the Outside plugin records one (Encounter Recorder's format 6), with the timings
// of the recorded fights (encounters/araxxor/encounter.js and takeover.js have them): for test-araxxor-takeover.mjs.
// Written here because recordings are game data, never committed.
//
//   the eggs   all nine as the recording begins, green (Acidic, Mirrorback, Ruptura, three times)
//   he comes   up on 2; attacks on 8, 14, 20 (magic), 26 (ranged), 32, 38, the acid ball on 44 (it lands on 46,
//              rolls and is gone on 50, its acid on 47 to 49), then 50, 56, 62, 68
//   hatches    the Acidic on 23 (it spits on 29, 35, 41 and 47, is killed on 52 and gone on 54), the Mirrorback
//              on 65
//   his hits   100 on 12, 200 on 30, 300 on 60, 200 on 70: enraged on 71 (his body on 73), the cleave on 76 and
//              the magic on 80; the third egg (a Ruptura's) is hit for 10 on 60; the recording ends on 84
// He stands on his own tiles all fight, the player 3 tiles east of him.
export const ids = { boss: 13668, eggs: { mirrorback: 13670, ruptura: 13672, acidic: 13674 }, araxytes: { mirrorback: 13671, ruptura: 13673, acidic: 13675 }, ball: 13676, pool: 54148 };
const world = ([x, y]) => ({ x: x + 56 * 64, y: y + 153 * 64, p: 0 });
const lastTick = 84;
export const eggTiles = [[59, 13], [53, 10], [46, 11], [41, 14], [36, 21], [37, 30], [45, 35], [53, 35], [60, 31]];
export const pattern = ["acidic", "mirrorback", "ruptura", "acidic", "mirrorback", "ruptura", "acidic", "mirrorback", "ruptura"];
export const bossAt = [47, 22];
export const meAt = [56, 25];
export const acidAt = (t) => (t >= 30 ? [57, 18] : [59, 13]); // the Acidic: off its egg to 8 tiles of the player
export const pools = [[54, 28], [55, 28], [56, 28]]; // the ball's, as it rolls (47 to 49)
export const turns = { 8: 11480, 14: 11480, 20: 11479, 26: 11493, 32: 11480, 38: 11480, 44: 11476, 50: 11480, 56: 11480, 62: 11480, 68: 11480, 76: 11487, 80: 11479 };
export const bossHits = { 12: 100, 30: 200, 60: 300, 70: 200 };

export function writeAraxxorFight() {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Araxxor", area: "Araxxor", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const boss = { k: "npc", i: 900, id: ids.boss };
  const eggs = pattern.map((type, index) => ({ k: "npc", i: 800 + index, id: ids.eggs[type] }));
  const acidic = { k: "npc", i: 950, id: ids.araxytes.acidic };
  const mirrorback = { k: "npc", i: 951, id: ids.araxytes.mirrorback };
  const ball = { k: "npc", i: 960, id: ids.ball };
  const events = new Map();
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  at(2, "npc_spawn", { who: boss, ...world(bossAt), tile: world(bossAt), o: 1280, a: 11482, init: false });
  at(2, "anim", { who: boss, a: 11482 });
  for (const [tick, seq] of Object.entries(turns)) {
    at(Number(tick), "anim", { who: boss, a: seq });
    at(Number(tick) + 2, "anim", { who: boss, a: -1 });
  }
  at(71, "anim", { who: boss, a: 11488 });
  at(73, "anim", { who: boss, a: 11489 });
  for (const [tick, amount] of Object.entries(bossHits)) at(Number(tick), "hit", { who: boss, type: 16, amount });
  // The hatches: the egg goes, its araxyte comes up on its tile.
  at(23, "npc_gone", { who: eggs[0], dead: false });
  at(23, "npc_spawn", { who: acidic, ...world(eggTiles[0]), tile: world(eggTiles[0]), o: 1024, a: 11503 });
  at(65, "npc_gone", { who: eggs[1], dead: false });
  at(65, "npc_spawn", { who: mirrorback, ...world(eggTiles[1]), tile: world(eggTiles[1]), o: 1024, a: 11503 });
  for (const s of [29, 35, 41, 47]) {
    at(s, "anim", { who: acidic, a: 11498 });
    at(s + 2, "anim", { who: acidic, a: -1 });
  }
  at(52, "hit", { who: acidic, type: 16, amount: 58 });
  at(52, "anim", { who: acidic, a: 11504 });
  at(54, "npc_gone", { who: acidic, dead: true });
  at(60, "hit", { who: eggs[2], type: 16, amount: 10 });
  // The ball.
  at(46, "npc_spawn", { who: ball, ...world([54, 26]), tile: world([54, 26]), o: 1536, a: 11491 });
  at(50, "npc_gone", { who: ball, dead: false });
  pools.forEach((tile, n) => at(47 + n, "obj", { id: ids.pool, ...world(tile), kind: "game" }));

  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [20997, 1]] });
  line(0, "items", { which: "inv", items: [[3024, 1]] });
  eggs.forEach((who, index) => line(0, "npc_spawn", { who, ...world(eggTiles[index]), tile: world(eggTiles[index]), o: 0, a: -1, pose: 11507, init: true }));
  const alive = (who, from, until) => (t) => (t >= from && t < until ? [who] : []);
  for (let t = 0; t <= lastTick; t++) {
    for (const [e, fields] of events.get(t) ?? []) line(t, e, fields);
    const lost = Object.entries(bossHits).reduce((sum, [tick, amount]) => (Number(tick) <= t ? sum + amount : sum), 0);
    const eggsLeft = eggs.filter((_, index) => !(index === 0 && t >= 23) && !(index === 1 && t >= 65));
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(meAt), tile: world(meAt), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: [], int: boss },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: [
        ...eggsLeft.map((who) => ({ who, ...world(eggTiles[who.i - 800]), tile: world(eggTiles[who.i - 800]), o: 0, a: -1 })),
        ...(t >= 2 ? [{ who: boss, ...world(bossAt), tile: world(bossAt), o: 1280, a: -1, hp: [1 + Math.floor((29 * (1020 - lost)) / 1020), 30] }] : []),
        ...alive(acidic, 23, 54)(t).map((who) => ({ who, ...world(acidAt(t)), tile: world(acidAt(t)), o: 0, a: -1 })),
        ...alive(mirrorback, 65, lastTick + 1)(t).map((who) => ({ who, ...world(eggTiles[1]), tile: world(eggTiles[1]), o: 0, a: -1 })),
        ...alive(ball, 46, 50)(t).map((who) => ({ who, ...world([54, 26]), tile: world([54, 26]), o: 0, a: -1 })),
      ],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
