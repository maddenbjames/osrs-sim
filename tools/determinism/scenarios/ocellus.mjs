// Ocellus (client/encounters/ocellus/), his four phases. He stands with his
// south-west tile at 30,37 (3 x 3); the player comes in at 31,33, south of him.
// The snapshot tells what a player watches for: his phase ("dormant",
// "waiting", "travel", "gather", "charge", "centre", "breaking", "broken",
// "blade", "void", "end"; the second's and third's own parts as blade and void), the
// quadrant he heads for, his shield, his prayer, and the cracks that have shown
// and not struck (their tiles, far end first, and the ticks to their strike).
// Each script decides from it and the tick alone.
import { attack, protect, setBossHp, item } from "./common.mjs";
import { sweepTiles, sweepDirection, islandOf, nextClick } from "../../../client/encounters/ocellus/voidGeometry.js";

const KIND = "ocellus";
const BOSS = "ocellus";

const state = (api) => api.engine.getEncounterSnapshot().state;

// One of the wiki's ranged weapons, the Twisted bow, with the Masori set.
const twistedBow = {
  equipment: {
    weapon: item.twistedBow, head: item.masoriMask, body: item.masoriBody, legs: item.masoriChaps, hands: item.zaryteVambraces,
    boots: 31097, amulet: 33639, cape: 28951, ring: item.venatorRing,
  },
  supplies: { equippedAmmo: { id: item.dragonArrow } },
  inventory: [item.rangingPotion], // drunk before it starts (autoPrepot)
};

const edge = (position, [x, y]) => Math.max(Math.max(position[0] - x, 0, x - (position[0] + 2)), Math.max(position[1] - y, 0, y - (position[1] + 2)));
// Where to block the next crack he can still reach (a crack strikes on where he stood as the tick before ended,
// so one due in less than 2 ticks is past moving for). A crack ends beside him and its tiles go out a tile at a
// time (far end first). The centre's second crack strikes with his slam, so it is blocked from its third tile
// out, beyond the slam's 2 tiles; every other from its near end (OBS (REC): the raiders' way), and 2 tiles out
// again before he slams.
const reachable = (cracks) => cracks.filter(({ inTicks }) => inTicks >= 2);
function blockingTile(crack) {
  const { tiles, withSlam } = crack;
  return withSlam ? tiles[tiles.length - 3] : tiles[tiles.length - 1];
}
// Block every crack as it comes, out of reach of the slam, shooting him between; Protect from Missiles or Magic
// by turns (his attacks are drawn at random).
function blocker(tick, api) {
  const snapshot = state(api);
  const { phase } = snapshot;
  const cracks = reachable(snapshot.cracks);
  // Nothing before he sets off, nor once he breaks (the fight is over).
  if (phase === "dormant" || phase === "waiting" || phase === "breaking" || phase === "broken") return;
  if (tick % 10 === 0) protect(api, tick % 20 === 0 ? "ProtectMagic" : "ProtectRange");
  const ocellus = api.npcs().find((npc) => npc.id === BOSS);
  const [px, py] = api.player().position;
  let goal = null;
  if (cracks.length > 0) goal = blockingTile(cracks[0]);
  else if ((phase === "gather" || phase === "centre") && edge(ocellus.position, [px, py]) <= 2) {
    // Out of his slam: straight away from his middle, to 3 tiles off his edge.
    const out = [Math.sign(px - ocellus.position[0] - 1), Math.sign(py - ocellus.position[1] - 1)];
    goal = [px, py];
    while (edge(ocellus.position, goal) < 3) goal = [goal[0] + out[0], goal[1] + out[1]];
  }
  if (goal) {
    if (px !== goal[0] || py !== goal[1]) {
      if (api.player().attackTarget !== null) attack(api, null);
      api.moveTo(goal[0], goal[1]);
    }
    return;
  }
  if (api.player().attackTarget !== BOSS) attack(api, BOSS);
}

// His second phase: in the lanes about to fire, step to the nearest tile of the quadrant they miss (where the two
// closed lanes cross, or any tile no lane covers); through the orange portal when it opens; the Blade otherwise.
const BLADE = "ocellus-blade";
const middle = [31, 41];
const quadrantOf = ([x, y]) => (y < middle[1] ? (x < middle[0] ? "southWest" : "southEast") : x < middle[0] ? "northWest" : "northEast");
const inLanes = ({ quadrant, lanes }, [x, y]) =>
  x === middle[0] || y === middle[1] || (quadrantOf([x, y]) === quadrant && lanes.some(({ border, lane }) => lane.includes(border === "vertical" ? y : x)));
function bladeFighter(api) {
  const { blade } = state(api);
  const [px, py] = api.player().position;
  const goTo = ([x, y]) => {
    if (api.player().attackTarget !== null) attack(api, null);
    if (px !== x || py !== y) api.moveTo(x, y);
  };
  if (blade.orangePortal) return goTo(blade.orangePortal);
  if (blade.nextLanes && inLanes(blade.nextLanes, [px, py])) {
    let best = null;
    for (let x = 20; x <= 42; x++) for (let y = 30; y <= 52; y++) {
      if (quadrantOf([x, y]) !== quadrantOf([px, py]) || inLanes(blade.nextLanes, [x, y])) continue;
      const d = Math.max(Math.abs(x - px), Math.abs(y - py));
      if (Math.abs(x - middle[0]) > 11 || Math.abs(y - middle[1]) > 11) continue;
      if (!best || d < best.d) best = { tile: [x, y], d };
    }
    if (best) return goTo(best.tile);
  }
  if (api.npcs().some((npc) => npc.id === BLADE && npc.alive) && api.player().attackTarget !== BLADE) attack(api, BLADE);
}

// His third phase: Protect from Magic (his void shots) unless beside him, then Protect from Melee; out of his sweep's
// band on his swing's tick (it is aimed where the player stood the tick before); across the arm to the next quadrant
// counter-clockwise as he charges; shooting him otherwise.
const nextIsland = { northEast: [27, 50], northWest: [21, 36], southWest: [35, 32], southEast: [40, 47] };
const around = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
function voidFighter(tick, api) {
  const v = state(api).void;
  const player = api.player();
  const [px, py] = player.position;
  const ocellus = api.npcs().find((npc) => npc.id === BOSS);
  if (!v.split || !ocellus) return;
  if (v.obliterating) {
    const to = nextIsland[v.obliterating.quadrant];
    if (player.attackTarget !== null) attack(api, null);
    // One rock a click (voidPhase.js).
    if (to) api.moveTo(...nextClick([px, py], to));
    return;
  }
  if (v.quadrant === null) return;
  // Void Spin: the overhead down the tick before each explosion (5, 8, 11 ticks in, one a quadrant destroyed), up on it
  // (a click acts on the next tick); Untether: Protect from Magic, under him from 20 ticks in, out as the ground erupts.
  const t = v.specialTick;
  const explosions = [5, 8, 11].slice(0, v.destroyed.length + 1);
  if (v.special === "spin" && explosions.includes(t + 2)) {
    if (player.activePrayer) protect(api, player.activePrayer);
    return;
  }
  const prayer = v.special === "untether" ? "ProtectMagic" : edge(ocellus.position, [px, py]) <= 1 || v.special === "spin" ? "ProtectMelee" : "ProtectMagic";
  if (player.activePrayer !== prayer) protect(api, prayer);
  if (v.special === "untether" && t >= 20 && t < 30) {
    const [bx, by] = ocellus.position;
    const to = t < 28 ? [bx + 1, by + 1] : [bx + 1, by - 1];
    if (player.attackTarget !== null) attack(api, null);
    if (px !== to[0] || py !== to[1]) api.moveTo(to[0], to[1]);
    return;
  }
  if (v.next?.action === "sweep" && v.next.inTicks === 1) {
    const band = sweepTiles(ocellus.position, sweepDirection(ocellus.position, [px, py]), v.quadrant).flat();
    const inBand = ([x, y]) => band.some((tile) => tile[0] === x && tile[1] === y);
    if (inBand([px, py])) {
      const out = around.map(([dx, dy]) => [px + dx, py + dy]).find((tile) => islandOf(tile) === v.quadrant && !inBand(tile) && edge(ocellus.position, tile) > 0);
      if (out) {
        attack(api, null);
        api.moveTo(out[0], out[1]);
        return;
      }
    }
  }
  if (player.attackTarget !== BOSS) attack(api, BOSS);
}

// His fourth phase: the blast's prayer as it charges; a step every tick while the chains fall (between two tiles); to the
// fragment once it shows; shooting him while his Deflect is not Ranged.
function curseFighter(tick, api) {
  const { curse } = state(api);
  if (!curse.active) return;
  const player = api.player();
  const [px, py] = player.position;
  const pray = curse.blast ? { melee: "ProtectMelee", magic: "ProtectMagic", range: "ProtectRange" }[curse.blast.style] : "ProtectMagic";
  if (player.activePrayer !== pray) protect(api, pray);
  const goTo = ([x, y]) => {
    if (player.attackTarget !== null) attack(api, null);
    if (px !== x || py !== y) api.moveTo(x, y);
  };
  if (curse.fragment) return goTo(curse.fragment.tile);
  if (curse.chainsLeft > 0 || curse.chain) {
    const ocellus = api.npcs().find((npc) => npc.id === BOSS);
    const step = around.map(([dx, dy]) => [px + dx, py + dy]).find((tile) => {
      const d = edge(ocellus.position, tile);
      return d > 0 && (curse.ring === "inner" ? d > 1 : curse.ring === "outer" ? d <= 1 : true) && islandOf(tile) !== null;
    });
    if (step) return goTo(step);
  }
  if (curse.deflect === "range") {
    if (player.attackTarget !== null) attack(api, null);
    return;
  }
  if (player.attackTarget !== BOSS) attack(api, BOSS);
}

export const scenarios = [
  {
    // From the practice start at his fourth phase, on the last quadrant: his Soul Siphons and their fragments, the void
    // chains, the Void Blasts and his Deflects, until he dies.
    name: "ocellus/curses",
    kind: KIND,
    seed: 7,
    ticks: 260,
    mechanics: { infiniteHealth: true, autoPrepot: true, ocellusStartPhase: "curses" },
    ...twistedBow,
    script: (tick, api) => curseFighter(tick, api),
  },
  {
    // As the Blade's, on into his third phase in the quadrant where the second phase left the player:
    // his void shots, sweeps and specials; his hitpoints set under each threshold in turn, and the player jumps the arm
    // to the next quadrant as he charges; three quadrants destroyed, "End...", and his fourth phase.
    name: "ocellus/void",
    kind: KIND,
    seed: 6,
    ticks: 400,
    mechanics: { infiniteHealth: true, autoPrepot: true },
    ...twistedBow,
    script(tick, api) {
      const { phase, shield, blade } = state(api);
      if (phase === "curses") return curseFighter(tick, api);
      if (phase === "void") {
        const v = state(api).void;
        const ocellus = api.npcs().find((npc) => npc.id === BOSS);
        const thresholds = [3900, 2600, 1300];
        if (v.quadrant !== null && !v.obliterating && v.thresholdsPassed < 3 && ocellus.vitals.hp > thresholds[v.thresholdsPassed] && tick % 50 === 0) setBossHp(api, thresholds[v.thresholdsPassed]);
        return voidFighter(tick, api);
      }
      if (blade.active) return bladeFighter(api);
      if (phase !== "travel" && phase !== "gather" && phase !== "charge" && phase !== "centre") return;
      if (shield > 1) setBossHp(api, 1);
      if (api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // His shield to 1 at once with the boss hitpoints control, an arrow, and he breaks in the centre. His second
    // phase: the player steps out of each set's lanes into its gap, shoots the Blade between, and goes through
    // each orange portal; half the Blade's stored damage reaches him as each opens. It ends as his third form comes.
    name: "ocellus/blade",
    kind: KIND,
    seed: 6,
    ticks: 170,
    mechanics: { infiniteHealth: true, autoPrepot: true },
    ...twistedBow,
    script(tick, api) {
      const { phase, shield, blade } = state(api);
      if (blade.active) return bladeFighter(api);
      if (phase !== "travel" && phase !== "gather" && phase !== "charge" && phase !== "centre") return;
      if (shield > 1) setBossHp(api, 1);
      if (api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // His first quadrant: he travels with Protect from Melee, throwing his attacks; the player follows him
    // there, stands on each crack as it strikes (3 to 5 each; the first strikes before he has come from the
    // door, and heals him), steps out of the slam, and shoots him between.
    name: "ocellus/quadrant-blocked",
    kind: KIND,
    seed: 3,
    ticks: 70,
    mechanics: { infiniteHealth: true, autoPrepot: true },
    ...twistedBow,
    script: blocker,
  },
  {
    // His shield at a third gone with the boss hitpoints control: at his first turn he charges and teleports to
    // the centre. Four rounds of two cracks, each blocked; "Death... awaits...", one blow. His shield to 1, and
    // the next arrow breaks it: he breaks in the centre, and his second phase begins.
    name: "ocellus/centre-release",
    kind: KIND,
    seed: 4,
    ticks: 120,
    mechanics: { infiniteHealth: true, autoPrepot: true },
    ...twistedBow,
    script(tick, api) {
      if (tick === 2) setBossHp(api, 1600);
      // Ready by his south-west corner, where the first crack of the centre ends.
      if (tick === 1) api.moveTo(29, 38);
      const { centresDone, release } = state(api);
      if (release && centresDone === 1 && api.npcs().find((npc) => npc.id === BOSS).vitals.hp > 1) setBossHp(api, 1);
      blocker(tick, api);
    },
  },
  {
    // He stands still at the door, unprayed: his attacks land; every crack goes unblocked and heals him;
    // sent to the centre, he releases "Embrace... annihilation...", eight blows. Infinite health.
    name: "ocellus/unblocked",
    kind: KIND,
    seed: 5,
    ticks: 100,
    mechanics: { infiniteHealth: true },
    ...twistedBow,
    script(tick, api) {
      if (tick === 2) setBossHp(api, 1600);
    },
  },
  // A fresh fight: dormant, his line, setting off.
  {
    name: "ocellus/start",
    kind: KIND,
    seed: 1,
    ticks: 12,
    script() {},
  },
];
