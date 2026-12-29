// A Vardorvis fight written as the Outside plugin and Encounter Recorder record one (format 6): an awakened fight
// whose timings are those of the recorded ones, for the takeover's tests (test-vardorvis-takeover.mjs, the
// browser's test-recording-takeover-handoff.mjs). Written here because recordings are game data, never committed.
// The encounter's NPCs, animations, map square, arena centre and axe steps (encounters/vardorvis/encounter.js: CACHE, OBS).
export const id = { boss: 12223, tendril: 12225, head: 12226, axe: 12227 };
const anim = { slash: 10340, dart: 10341, strangleStart: 10342, strangleHold: 10343, strangleEnd: 10344, death: 10346 };
const world = ([x, y]) => ({ x: x + 17 * 64, y: y + 53 * 64, p: 0 });
const dirOf = ([x, y]) => [Math.sign(41 - (x + 1)), Math.sign(26 - (y + 1))];
const axeTravel = [0, 2, 4, 6, 7];

// The fight, on the ritual site's tiles. He stands at 37,29 and the player beside him at 39,29, but where `me` says.
export function writeVardorvisFight({ maxHp = 1400 } = {}) {
  const lastTick = 160;
  const me = new Map([[99, [37, 31]], [100, [37, 31]], [101, [37, 31]], [102, [37, 31]]]);
  const meAt = (t) => me.get(t) ?? [39, 29];
  const bossHits = [[8, 50, 16], [10, 1, 6], [11, 2, 16], [50, 300, 16], [90, 200, 16], [148, 2000, 16]];
  const bossAnims = new Map();
  for (let t = 9; t <= 114; t += 5) bossAnims.set(t, anim.slash);
  for (const [t, a] of [[119, anim.dart], [120, anim.dart], [121, anim.slash], [126, anim.strangleStart], [128, anim.strangleHold], [131, anim.strangleEnd], [134, anim.slash], [139, anim.slash], [144, anim.slash], [150, anim.death]]) bossAnims.set(t, a);
  // The NPCs beside him: { index, id, from, gone, tileAt(t) }.
  const npcs = [{ index: 1, id: id.boss, from: 0, gone: lastTick + 1, tileAt: () => [37, 29] }];
  let index = 10;
  const sets = [];
  for (let t = 17; t <= 113; t += 8) sets.push([t, t === 97 ? [[35, 30], [40, 20], [45, 30]] : [[40, 30], [35, 25], [45, 25]]]);
  sets.push([134, [[40, 30], [35, 25], [45, 25]]]);
  for (const [rise, anchors] of sets)
    for (const anchor of anchors) {
      const dir = dirOf(anchor), start = [anchor[0] + dir[0] * 2, anchor[1] + dir[1] * 2];
      npcs.push({ index: index++, id: id.tendril, from: rise, gone: rise + 3, tileAt: () => anchor });
      npcs.push({ index: index++, id: id.axe, from: rise + 3, gone: rise + 8, tileAt: (t) => start.map((v, n) => v + dir[n] * axeTravel[t - rise - 3]) });
    }
  // Heads: one at 61 (ranged); a pair at 100 and 101 (magic, then ranged), each its own NPC.
  const heads = [[61, [40, 27], 2521], [100, [39, 24], 2520], [101, [39, 25], 2521]];
  for (const [t, tile] of heads) npcs.push({ index: index++, id: id.head, from: t, gone: t + 3, tileAt: () => tile });
  // Cracks: a dart's on 119 (two tiles, one under the player) and 120; erupting 3 ticks later.
  const cracks = [[119, [[39, 29], [38, 28]]], [120, [[40, 30]]]];
  // The bleed of the cut on 100 (the axe of 35,30 over the player at 37,31): 106, 111 and 116, and 105 for the run on 103.
  const bleeds = [105, 106, 111, 116];

  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Vardorvis", revision: 243, recorder: "outside", area: "Vardorvis" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const who = (npc) => ({ k: "npc", i: npc.index, id: npc.id });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: skill === "HITPOINTS" || skill === "PRAYER" ? level : level + 19 });
  line(0, "items", { which: "worn", items: [[30777, 1], [24133, 1], [24780, 1], [29607, 1], [30779, 1], [25818, 1], [-1, 0], [30781, 1], [-1, 0], [22981, 1], [31097, 1], [-1, 0], [28316, 1], [22947, 50]] });
  line(0, "items", { which: "inv", items: [[13441, 1], [-1, 0], [3024, 1]] });
  let lost = 0;
  for (let t = 0; t <= lastTick; t++) {
    for (const npc of npcs) {
      if (npc.from === t) line(t, "npc_spawn", { who: who(npc), ...world(npc.tileAt(t)), tile: world(npc.tileAt(t)), o: 0, a: -1 });
      if (npc.gone === t) line(t, "npc_gone", { who: who(npc), dead: false, ...world(npc.tileAt(t - 1)) });
    }
    if (bossAnims.has(t)) line(t, "anim", { who: who(npcs[0]), a: bossAnims.get(t), o: 0, ...world([37, 29]) });
    for (const [tick, tile, projectile] of heads)
      if (tick === t) line(t, "proj", { id: projectile, to: { k: "me" }, start: world(tile), target: world(meAt(t)), startCycle: t * 30 + 15, endCycle: t * 30 + 90 });
    for (const [tick, tiles] of cracks) if (tick === t) for (const tile of tiles) line(t, "gfx", { id: 2510, start: t * 30 + 3, z: 0, ...world(tile) });
    for (const [tick, amount, type] of bossHits) if (tick === t) {
      line(t, "hit", { who: who(npcs[0]), type, amount, mine: true, others: false });
      lost += type === 6 ? -amount : amount;
    }
    if (bleeds.includes(t)) line(t, "hit", { who: { k: "me" }, type: 67, amount: 5, mine: true, others: false });
    const hp = Math.max(0, maxHp - lost);
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(meAt(t)), tile: world(meAt(t)), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 80, prayMax: 99, run: 7000, spec: 500, prayers: t >= 5 ? ["PROTECT_FROM_MELEE", "PIETY"] : [] },
      ui: { tab: 3, spellbook: 3, quickPrayers: 0, style: 1, weaponType: 9, autoRetaliate: false, runOn: true },
      npcs: npcs.filter((npc) => npc.from <= t && t < npc.gone && !(npc.id === id.boss && hp === 0 && t > 150)).map((npc) => ({
        who: who(npc), ...world(npc.tileAt(t)), tile: world(npc.tileAt(t)), o: 0, a: -1, ...(npc.id === id.boss && lost > 0 ? { hp: [Math.ceil((hp / maxHp) * 100), 100] } : {}),
      })),
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n"), meAt, npcs };
}
