// A fight with Yama, the whole of it, written as the Outside plugin records one (Encounter Recorder's format 6), with
// the timings of the encounter (encounters/yama/fullFightData.js and takeover.js have them): for
// test-yama-takeover.mjs. Written here because recordings are game data, never committed. The recording's player is
// the second of a duo, as the public recordings' is: his room of the Judge is 50 tiles east.
//
//   the throne     challenged on 10: the throne's sequence on 11, Yama there on 13, the empty throne on 15
//   phase 1        his majority fire: the glyphs lit on 18; a slot every 8 from 21: a ranged attack, his fire special
//                  (29), three magic, the flares (61, there on 63, off on 89), three magic, his shadow special (93),
//                  three ranged, his fire special (125), "Begone" on 133. The waves set on 45 (their lines sent on
//                  51), streaks on 84. The player takes a Glyph of Fire on 40; set alight on 36. His hitpoints at the
//                  mark (1666) from 123: hits of 100 on 30, 50, 70, 90, 110, 120, 121, 122, 123
//   the Judge      on 139, the player on [57, 29]; his attacks on 140, 144, 148 (spells), 152 (a fireball), 157
//                  (spells, the cavern's shake on 159); dead on 165, gone on 170; the player back on 174 ([31, 38])
//   phase 2        glyphs on 177, slots from 180: a ranged attack, his fire special (188: the meteor on 190 on the
//                  player, gone 198), three magic, his shadow special (220: the stomp's bind on 225), three ranged,
//                  "Begone" on 252; hits of 100 on 200, 205, 210, 215, 220, 225, 230, 240 (under 34 % from 240)
//   the Judge      again on 258 (a fireball his 4th attack, on 271), dead on 280, the player back on 289
//   phase 3        his first beat on 294: a burst (its fireballs from 297, 300, 303), his attacks a tick after the
//                  beats 1 and 2, 4 to 6 (magic first), a burst on beat 3 (from 318) and on beat 7 (from 346), two
//                  flares a tick after beat 8 (351); the recording ends on 360
import { duoRoomOffsetX } from "../client/encounters/yama/fullFightData.js";

const world = ([x, y]) => ({ x: x + 23 * 64, y: y + 157 * 64, p: 0 });
export const lastTick = 360;
export const ids = { yama: 14176, throne: 124, emptyThrone: 14157, judge: 14180, spell: 13507, meteor: 14182, flare: 14179 };
export const yamaAt = [29, 28];
export const majority = "fire";
const yama = { k: "npc", i: 900, id: ids.yama };
const throne = { k: "npc", i: 901, id: ids.throne };
const judges = [{ k: "npc", i: 902, id: ids.judge }, { k: "npc", i: 903, id: ids.judge }];
export const visits = [{ begone: 133, spawn: 139, death: 165, back: 174 }, { begone: 252, spawn: 258, death: 280, back: 289 }];
export const p1Slots = [
  [21, "auto", "range"], [29, "special", "fire"], [37, "auto", "magic"], [45, "auto", "magic"], [53, "auto", "magic"], [61, "flares"],
  [69, "auto", "magic"], [77, "auto", "magic"], [85, "auto", "magic"], [93, "special", "shadow"], [101, "auto", "range"], [109, "auto", "range"],
  [117, "auto", "range"], [125, "special", "fire"],
];
export const p2Slots = [
  [180, "auto", "range"], [188, "special", "fire"], [196, "auto", "magic"], [204, "auto", "magic"], [212, "auto", "magic"],
  [220, "special", "shadow"], [228, "auto", "range"], [236, "auto", "range"], [244, "auto", "range"],
];
export const beatStart = 294;
export const bossHits = [30, 50, 70, 90, 110, 120, 121, 122, 123, 200, 205, 210, 215, 220, 225, 230, 240].map((t) => [t, 100]);
export const flares = [{ i: 910, spawn: 63, tile: [26, 25], shadow: true }, { i: 911, spawn: 63, tile: [38, 33], shadow: false }];
export const p3Flares = [{ i: 912, spawn: 351, tile: [23, 33] }, { i: 913, spawn: 351, tile: [35, 25] }];
export const meteorSw = [28, 35];
// Where the player stands: in the arena, in his room of the Judge (50 tiles east) on its platform, back.
export function meAt(t) {
  const room = (tile) => [tile[0] + duoRoomOffsetX, tile[1]];
  if (t < 139) return t < 40 ? [31, 38] : t === 40 ? [26, 37] : [27, 36];
  if (t < 174) return room(t < 143 ? [7, 29] : [7, 47]);
  if (t < 258) return [31, 38];
  if (t < 289) return room(t < 262 ? [7, 29] : [7, 47]);
  return t < 300 ? [30, 38] : [32, 37];
}
// p3's bursts: their fireballs' starts and angles (the second player's: vertical, diagonal-alt, horizontal).
export const bursts = [
  { beat: 294, angles: ["vertical", "diagonal-alt", "horizontal"] },
  { beat: 315, angles: ["horizontal", "diagonal-alt", "vertical"] },
  { beat: 343, angles: ["vertical", "diagonal-alt", "horizontal"] },
];
const sideOf = { vertical: [0, 3], horizontal: [3, 0], "diagonal-alt": [2, 2], diagonal: [2, -2] };
const spotsOf = { range: 3243, magic: 3246 };
const specialSpot = { p1: { fire: 3253, shadow: 3256 }, p2: { fire: 3270, shadow: 3259 } };

export function writeYamaFight() {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Yama", area: "Yama", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const events = new Map();
  const spells = []; // { i, spawn, x, gone }: walking south a tile a tick from 2 ticks in, gone after 29 or with the Judge
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  const say = (t, text, type = "GAMEMESSAGE") => at(t, "chat", { type, text });
  const anim = (t, who, a) => at(t, "anim", { who, a });
  const spot = (t, who, id) => at(t, "spot", { who, spot: [{ id, h: 0, start: t * 30, f: 0 }] });
  const centre = ([x, y]) => [x + 1, y + 1];
  const glyphTiles = { majority: [[25, 36], [35, 36], [30, 24]], minority: [[23, 29], [37, 29]] };
  const light = (t) => {
    for (const tile of glyphTiles.majority) at(t, "obj", { id: 56336, ...world(centre(tile)), kind: "game" });
    for (const tile of glyphTiles.minority) at(t, "obj", { id: 56335, ...world(centre(tile)), kind: "game" });
  };
  const dark = (t) => {
    for (const tile of [...glyphTiles.majority, ...glyphTiles.minority]) at(t, "obj", { id: 56337, ...world(centre(tile)), kind: "game" });
  };
  at(0, "npc_spawn", { who: throne, ...world([31, 44]), tile: world([31, 44]), o: 0, a: -1, init: true });
  at(10, "say", { who: throne, text: "Let us see what you can do." });
  anim(11, throne, 12154);
  at(13, "npc_spawn", { who: yama, ...world([31, 30]), tile: world(yamaAt), o: 0, a: 12156, init: false });
  anim(13, yama, 12156);
  light(18);
  const slots = (list, phase) => {
    for (const [t, kind, what] of list) {
      if (kind === "auto") {
        anim(t, yama, 12144);
        spot(t, yama, spotsOf[what]);
      } else if (kind === "flares") anim(t, yama, 12144);
      else {
        anim(t, yama, phase === "p1" ? 12145 : 12148);
        spot(t, yama, specialSpot[phase][what]);
      }
    }
  };
  slots(p1Slots, "p1");
  slots(p2Slots, "p2");
  // Phase 1's hazards, his glyph and burn.
  for (let n = 0; n < 6; n++) at(51, "gfx", { id: 3266, start: (65 + n) * 30, z: 0, ...world([14 + n * 2, 40 - n]) });
  for (let t = 84; t <= 100; t++) {
    const step = t - 84;
    const xs = step < 3 ? [17] : step === 3 ? [18] : [17 + 2 * (step - 3), 18 + 2 * (step - 3)];
    for (const x of xs) if (x <= 45) at(t, "gfx", { id: 3267, start: t * 30 + 15, z: 0, ...world([x, 30]) });
  }
  say(36, "@red@You have been set alight!");
  at(40, "obj", { id: 56339, ...world([26, 37]), kind: "game" });
  at(41, "obj", { id: 56337, ...world([26, 37]), kind: "game" });
  say(40, "@mes_hl_ora@You absorb a Glyph of Fire.", "SPAM");
  for (const flare of flares)
    at(flare.spawn, "npc_spawn", { who: { k: "npc", i: flare.i, id: ids.flare }, ...world(centre(flare.tile)), tile: world(flare.tile), o: 0, a: 12135, init: false, ...(flare.shadow ? { overrides: { models: [17003, 17006, 17009] } } : {}) });
  at(70, "hit", { who: { k: "npc", i: 910, id: ids.flare }, type: 16, amount: 40 });
  for (const flare of flares) at(flare.spawn + 26, "anim", { who: { k: "npc", i: flare.i, id: ids.flare }, a: 12136 });
  for (const flare of flares) at(flare.spawn + 28, "npc_gone", { who: { k: "npc", i: flare.i, id: ids.flare } });
  // The visits.
  visits.forEach((visit, n) => {
    anim(visit.begone, yama, 12147);
    at(visit.begone, "say", { who: yama, text: "Begone" });
    dark(visit.begone + 2);
    const judge = judges[n];
    at(visit.spawn, "npc_spawn", { who: judge, ...world([57, 51]), tile: world([56, 50]), o: 0, a: -1, head: [[440, 7]], init: false });
    spot(visit.spawn, { k: "me" }, 3275);
    const attacks = n === 0 ? [140, 144, 148, 152, 157, 161] : [259, 263, 267, 271, 276];
    for (const t of attacks) {
      anim(t, judge, 69);
      if (t === 152 || t === 271) at(t, "proj", { id: 2855, from: judge, start: world([57, 51]), target: world(meAt(t)), startCycle: t * 30, endCycle: t * 30 + 120, startHeight: 345, endHeight: 0, slope: 30, startPos: 128 });
      else
        [5, 7].forEach((lane, k) => {
          const i = 1000 + t * 2 + k;
          spells.push({ i, spawn: t, x: lane + 50, gone: Math.min(t + 29, visit.death + 5) });
          at(t, "npc_spawn", { who: { k: "npc", i, id: ids.spell }, ...world([lane + 50, 49]), tile: world([lane + 50, 49]), o: 0, a: -1, init: false });
        });
    }
    anim(visit.death, judge, 9042);
    at(visit.death + 5, "npc_gone", { who: judge });
    spot(visit.back, { k: "me" }, 3275);
    if (n === 0) light(visit.back + 3);
  });
  for (const spell of spells) at(spell.gone, "npc_gone", { who: { k: "npc", i: spell.i, id: ids.spell } });
  say(159, "The cavern shakes!");
  // Phase 2's meteor and stomp.
  at(190, "npc_spawn", { who: { k: "npc", i: 920, id: ids.meteor }, ...world([31, 38]), tile: world(meteorSw), o: 0, a: 12118, init: false });
  say(190, "Yama conjures a fire-based attack at you.");
  at(198, "npc_gone", { who: { k: "npc", i: 920, id: ids.meteor } });
  say(225, "Yama briefly binds you!");
  // Phase 3: his attacks, the bursts, the flares.
  [1, 2, 4, 5, 6, 8].forEach((beat, n) => {
    const t = beatStart + beat * 7 + 1;
    anim(t, yama, 12144);
    spot(t, yama, n % 2 === 0 ? 3246 : 3243);
  });
  // Each burst is a snap of his (12144 without a spot, a tick after its beat): beats 0, 3 and 7 of his first cycle.
  for (const burst of bursts) anim(burst.beat + 1, yama, 12144);
  for (const burst of bursts)
    burst.angles.forEach((angle, k) => {
      const t = burst.beat + 3 + 3 * k;
      const c = meAt(t - 1);
      const [dx, dy] = sideOf[angle];
      at(t, "gfx", { id: 3262, start: t * 30, z: 0, ...world(c) });
      for (const s of [1, -1]) at(t, "gfx", { id: 3262, start: t * 30 + 90, z: 0, ...world([c[0] + s * dx, c[1] + s * dy]) });
    });
  for (const flare of p3Flares)
    at(flare.spawn, "npc_spawn", { who: { k: "npc", i: flare.i, id: ids.flare }, ...world(centre(flare.tile)), tile: world(flare.tile), o: 0, a: 12135, init: false, overrides: { models: [17003, 17006, 17009] } });
  for (const [t, amount] of bossHits) at(t, "hit", { who: yama, type: 16, amount });
  at(25, "target", { who: { k: "me" }, at: yama });

  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [20997, 1]] });
  line(0, "items", { which: "inv", items: [[3024, 1]] });
  const judgeHp = (t, n) => {
    const visit = visits[n];
    if (t < visit.spawn || t >= visit.death + 5) return null;
    const left = t >= visit.death ? 0 : Math.max(1, 400 - Math.floor((400 * (t - visit.spawn)) / (visit.death - visit.spawn)));
    return left === 0 ? [0, 70] : [1 + Math.floor((69 * left) / 400), 70];
  };
  for (let t = 0; t <= lastTick; t++) {
    for (const [e, fields] of events.get(t) ?? []) line(t, e, fields);
    const lost = bossHits.reduce((sum, [tick, amount]) => (tick <= t ? sum + amount : sum), 0);
    const inRoom = (t >= 139 && t < 174) || (t >= 258 && t < 289);
    const npcs = [];
    npcs.push({ who: { ...throne, id: t >= 15 ? ids.emptyThrone : ids.throne }, ...world([31, 44]), tile: world([31, 44]), o: 0, a: -1 });
    if (t >= 13 && !inRoom) npcs.push({ who: yama, ...world([31, 30]), tile: world(yamaAt), o: 1024, a: -1, hp: [1 + Math.floor((119 * (2500 - lost)) / 2500), 120] });
    visits.forEach((visit, n) => {
      const hp = judgeHp(t, n);
      if (hp && inRoom) npcs.push({ who: judges[n], ...world([57, 51]), tile: world([56, 50]), o: 0, a: -1, hp, head: [[440, 7]] });
    });
    for (const flare of flares) if (t >= flare.spawn && t < flare.spawn + 28) npcs.push({ who: { k: "npc", i: flare.i, id: ids.flare }, ...world(centre(flare.tile)), tile: world(flare.tile), o: 0, a: -1, hp: [30, 30] });
    for (const flare of p3Flares) if (t >= flare.spawn) npcs.push({ who: { k: "npc", i: flare.i, id: ids.flare }, ...world(centre(flare.tile)), tile: world(flare.tile), o: 0, a: -1, hp: [30, 30] });
    for (const spell of spells) if (t >= spell.spawn && t < spell.gone) npcs.push({ who: { k: "npc", i: spell.i, id: ids.spell }, ...world([spell.x, 49 - Math.max(0, t - spell.spawn - 1)]), tile: world([spell.x, 49 - Math.max(0, t - spell.spawn - 1)]), o: 0, a: -1 });
    if (t >= 190 && t < 198) npcs.push({ who: { k: "npc", i: 920, id: ids.meteor }, ...world([31, 38]), tile: world(meteorSw), o: 0, a: -1 });
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(meAt(t)), tile: world(meAt(t)), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: [] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs,
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
