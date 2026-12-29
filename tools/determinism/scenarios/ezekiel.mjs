// Ezekiel (client/encounters/ezekiel/). He stands in the middle of the floor,
// his south-west tile at 30,30 (3 x 3); the player comes in at 34,31, east of
// him, on a floor 27 to 35 square whose middle 3 x 3 (30 to 32, under him at the
// start) holds the player in the last phase. The
// snapshot tells what a player watches for: his phase ("waiting", "fighting",
// "last", "dead"), his next attack, the star's tiles, the swords and the tick
// each flies, the lightning's strikes and their tiles. Each script decides from
// it and the tick alone.
import { attack, castOn, protect, setBossHp, item } from "./common.mjs";

const KIND = "ezekiel";
const BOSS = "ezekiel";

const state = (api) => api.engine.getEncounterSnapshot().state;
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const inLane = (lane, tile) => tile[lane.axis] >= lane.low && tile[lane.axis] <= lane.high;

// The wiki's first weapon, the Obligator, with the Inquisitor's set.
const obligator = {
  equipment: {
    weapon: 34715, head: 24419, body: 24420, legs: 24421, hands: item.ferociousGloves,
    boots: 31097, amulet: item.amuletOfRancour, cape: item.infernalCape, ring: item.ultorRing,
  },
  inventory: [item.divineSuperCombat], // drunk before it starts (autoPrepot)
};

// A hazard of tick H finds the player where the tick before ended, and what he does now ends with the next tick.
// So he plans four ticks ahead: a tile for the end of each, at most two steps (a run) from the last, each clear of
// what lands the tick after it (a lane whose sword then flies, the star's tiles as it strikes); fewest steps first.
// A row of three is dodged so: he waits in the last lane to fly, then steps into one that has flown. While anything
// lands within those ticks he holds (no attack, which would walk him back). null when nothing is coming.
const floor = (tile) => tile[0] >= 27 && tile[0] <= 35 && tile[1] >= 27 && tile[1] <= 35;
const lookAhead = 4;
const dodge = (api) => {
  const { star, swords } = state(api);
  const tick = api.engine.worldState.tick;
  const player = api.player().position;
  const soon = (at) => at > tick && at <= tick + lookAhead + 1;
  if (!swords.some((sword) => soon(sword.fliesAt)) && !(star && star.hitsAt.some(soon))) return null;
  const ezekiel = api.npcs().find((npc) => npc.id === BOSS);
  const under = ([x, y]) => x >= ezekiel.position[0] && x < ezekiel.position[0] + 3 && y >= ezekiel.position[1] && y < ezekiel.position[1] + 3;
  const struckAt = (tile, at) =>
    swords.some((sword) => sword.fliesAt === at && inLane(sword.lane, tile)) || Boolean(star && star.hitsAt.includes(at) && star.tiles.some((t) => same(t, tile)));
  // The tiles he may stand on as tick `end` ends: on the floor, not under him, not struck at end + 1.
  const standable = (tile, end) => floor(tile) && !under(tile) && !struckAt(tile, end + 1);
  // Fewest steps from `tile` (where tick `end` - 1 ended) through to the end of the look-ahead; Infinity if none.
  const memo = new Map();
  const cost = (tile, end) => {
    if (end > tick + lookAhead) return 0;
    const memoKey = tile.join() + "@" + end;
    if (memo.has(memoKey)) return memo.get(memoKey);
    let best = Infinity;
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
      const next = [tile[0] + dx, tile[1] + dy];
      if (!standable(next, end)) continue;
      best = Math.min(best, Math.max(Math.abs(dx), Math.abs(dy)) + cost(next, end + 1));
    }
    memo.set(memoKey, best);
    return best;
  };
  let choice = null;
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
    const next = [player[0] + dx, player[1] + dy];
    if (!standable(next, tick + 1)) continue;
    const total = Math.max(Math.abs(dx), Math.abs(dy)) + cost(next, tick + 2);
    if (!choice || total < choice.total) choice = { tile: next, total };
  }
  return choice?.tile ?? player;
};

export const scenarios = [
  {
    // The tank's first cycles: Protect from Melee, beside him, the Obligator, never moving: his cleaves through the
    // prayer, the star on him twice, the swords through his lanes; a sword stuns him only with all of him in its
    // lane. Infinite health.
    name: "ezekiel/tank-stands",
    kind: KIND,
    seed: 3,
    ticks: 160,
    mechanics: { infiniteHealth: true, autoPrepot: true },
    ...obligator,
    script(tick, api) {
      if (tick === 1) protect(api, "ProtectMelee");
      if (state(api).phase === "fighting" && api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // The same, stepping off the star and out of each lane as its sword is about to fly (a row of three too, lane
    // by lane), then back to him.
    name: "ezekiel/dodges",
    kind: KIND,
    seed: 5,
    ticks: 160,
    mechanics: { infiniteHealth: true, autoPrepot: true },
    ...obligator,
    script(tick, api) {
      if (tick === 1) protect(api, "ProtectMelee");
      if (state(api).phase !== "fighting") return;
      const away = dodge(api);
      if (away) {
        if (api.player().attackTarget !== null) attack(api, null);
        api.moveTo(...away);
        return;
      }
      if (api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // Wind Surge on each sword as it comes, with a staff of air: charged swords, that strike him harder and the
    // player in their lanes harder too.
    name: "ezekiel/charged-swords",
    kind: KIND,
    seed: 7,
    ticks: 120,
    mechanics: { infiniteHealth: true },
    equipment: { weapon: 1405 }, // Mystic air staff
    supplies: { runePouch: { kind: "standard", slots: [{ id: 21880 }, null, null] }, spellbook: "standard" },
    inventory: [12791],
    script(tick, api) {
      if (state(api).phase !== "fighting") return;
      const sword = state(api).swords.find((entry) => api.engine.worldState.actors.get(entry.id)?.vitals.hp === 120);
      if (sword && api.player().attackTarget !== sword.id) castOn(api, sword.id, "Wind Surge");
    },
  },
  {
    // To his death, cut short with the boss hitpoints control: at 1,100 the next hits take him below 35%: his last
    // phase; once its lightning has begun, 400. Held in the middle, the player stands where the next bolt does not strike, and
    // hits him between bolts. Protect from Magic.
    name: "ezekiel/last-phase",
    kind: KIND,
    seed: 4,
    ticks: 300,
    mechanics: { infiniteHealth: true, autoPrepot: true },
    ...obligator,
    script(tick, api) {
      const { phase, lightning } = state(api);
      const hp = api.npcs().find((npc) => npc.id === BOSS)?.vitals.hp ?? 0;
      if (phase === "fighting" && tick > 8 && hp > 1100) setBossHp(api, 1100);
      if (lightning && hp > 400) setBossHp(api, 400); // after the first burst, the rest cut short too
      if (phase === "last" && api.player().activePrayer !== "ProtectMagic") protect(api, "ProtectMagic");
      const now = api.engine.worldState.tick;
      const strike = lightning?.strikes.find((entry) => entry.at === now + 2);
      if (strike) {
        const safe = [];
        for (let x = 30; x <= 32; x++) for (let y = 30; y <= 32; y++) if (!strike.tiles.some((tile) => same(tile, [x, y]))) safe.push([x, y]);
        const here = api.player().position;
        if (!safe.some((tile) => same(tile, here))) {
          if (api.player().attackTarget !== null) attack(api, null);
          api.moveTo(...safe[0]);
          return;
        }
      }
      // Between bursts he hits him; while a bolt is to come, he holds.
      if (lightning?.strikes.some((entry) => entry.at > now && entry.at <= now + 4)) {
        if (api.player().attackTarget !== null) attack(api, null);
        return;
      }
      if (phase !== "dead" && api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  // The practice option: the fight starts at his last phase; the player stands where he is put and takes the bolts.
  {
    name: "ezekiel/practice-last-phase",
    kind: KIND,
    seed: 6,
    ticks: 50,
    mechanics: { infiniteHealth: true, ezekielStartAtLastPhase: true },
    ...obligator,
    script() {},
  },
  // A fresh fight: his greeting and his first cleave.
  {
    name: "ezekiel/start",
    kind: KIND,
    seed: 1,
    ticks: 12,
    script() {},
  },
];
