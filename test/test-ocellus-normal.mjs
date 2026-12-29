// Two solo clears using player inputs only. No HP edits, phase presets or resupplies.
// The equipment is the replay harness's Twisted bow setup. The 28-slot inventory,
// dosing thresholds and route are an inferred test strategy, not a gear recommendation.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";
import { createSeededRandom } from "../client/engine/random.js";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { scenarios } = await import("../tools/determinism/scenarios/ocellus.mjs");
const { nextClick, islandOf } = await import("../client/encounters/ocellus/voidGeometry.js");
const { isFloor } = await import("../client/encounters/ocellus/ids.js");
await prepareArena("ocellus");
const setup = scenarios.find((scenario) => scenario.name === "ocellus/void");
// CACHE: potion IDs in order from four doses to one.
const ranging = [2444, 169, 171, 173];
const restore = [3024, 3026, 3028, 3030];
const brew = [6685, 6687, 6689, 6691];
// Inferred test loadout of ranging potions, super restores and Saradomin brews.
const inventory = [...Array(3).fill(ranging[0]), ...Array(11).fill(restore[0]), ...Array(14).fill(brew[0])];

const obligator = 34715; // CACHE: charged Obligator, the Max preset's melee switch

function start(seed, switchMelee) {
  // As in the harness, seed the encounter's initial draw as well as its combat rolls.
  const original = Math.random;
  try {
    Math.random = createSeededRandom(seed);
    return engineModule.createSimulationEngine({
      encounterConfig: { kind: "ocellus", mechanics: { infiniteHealth: false, autoPrepot: true } },
      objTypeLoader,
      combatSeed: seed,
      // Trade one brew for the switch, keeping the same 28-slot limit.
      inventory: (switchMelee ? inventory.with(-1, obligator) : inventory).map((id) => ({ id })),
      equipment: { ...setup.equipment },
      combatSupplies: { ...engineModule.createEmptyCombatSupplies(), ...structuredClone(setup.supplies) },
    });
  } finally {
    Math.random = original;
  }
}

// OBS: island exits, arena centre and chain timing from the Ocellus scenarios and cursePhase.js.
const exits = { northEast: [27, 50], northWest: [21, 36], southWest: [35, 32], southEast: [40, 47] };
const steps = [
  [0, 1],
  [1, 0],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
  [2, 0],
  [-2, 0],
  [0, 2],
  [0, -2],
];
const dodge = new Set([8, 10, 12, 14, 16, 18, 39, 41, 43, 45, 47, 49]);
const protections = { melee: "ProtectMelee", magic: "ProtectMagic", range: "ProtectRange" };
const distance = ([x, y], [a, b]) => Math.max(Math.abs(x - a), Math.abs(y - b));
const floor = Array.from({ length: 23 * 23 }, (_, i) => [20 + (i % 23), 30 + Math.floor(i / 23)]).filter(isFloor);

function playEncounter(seed, switchMelee) {
  const engine = start(seed, switchMelee);
  const attacks = new Set();
  engine.applyPrepot();
  const player = engine.player();
  const act = (action) => engine.injectAction(action);
  const attack = (targetId) => {
    if (player.attackTarget !== targetId) act({ type: "attackTarget", targetId });
  };
  const pray = (prayer) => {
    if (player.activePrayer !== prayer) act({ type: "protectionPrayer", prayer: prayer ?? player.activePrayer });
  };
  let lastSip = -4,
    magicUntil = 0,
    portals = 0;
  let protection = "ProtectMagic";
  act({ type: "offensivePrayer", prayer: "Rigour" });
  for (let tick = 0; tick < 4000 && player.alive; tick++) {
    const { phase, cracks, blade, void: v, curse, bombs } = engine.getEncounterSnapshot().state;
    const boss = engine.worldState.getNpc("ocellus");
    const here = player.position;
    const edge = (tile) => distance([boss.position[0] + 1, boss.position[1] + 1], tile) - 1;
    const bomb = bombs.find((target) => !target.dying);
    // The crack to stand on next, and the tile of it that blocks.
    const crack = cracks.find((c) => c.inTicks >= 2);
    const block = crack?.tiles.at(crack.withSlam ? -3 : -1);
    // Melee reach is the four sides of his footprint, not its corners.
    const beside = (tile) => edge(tile) === 1 && Math.min(Math.abs(tile[0] - boss.position[0] - 1), Math.abs(tile[1] - boss.position[1] - 1)) < 2;
    // WIKI: his melee protection drops during gathering: switch while beside him and on the crack to block, or with
    // none to block (a melee attack from elsewhere would walk off the crack). In the final ring switch while he
    // deflects ranged, keeping the bow for distant bombs.
    const melee = switchMelee && ((phase === "gather" && beside(here) && (!block || distance(here, block) === 0)) || (phase === "curses" && curse.deflect === "range" && !bomb));
    const itemId = melee ? obligator : setup.equipment.weapon;
    if (player.equipment.weapon !== itemId) {
      const inventoryIndex = player.inventory.findIndex((item) => item?.id === itemId);
      assert.ok(inventoryIndex >= 0, "missing weapon switch " + itemId);
      act({ type: "equipFromInventory", inventoryIndex, itemId, slot: "weapon" });
      act({ type: "offensivePrayer", prayer: melee ? "Piety" : "Rigour" });
    }
    let destination = here;
    const walk = (to) => {
      attack(null);
      destination = to;
    };
    for (const event of engine.getLastTickEvents()) {
      if (event.type === "ocellus_magic") protection = "ProtectMagic";
      if (event.type === "ocellus_ranged") protection = "ProtectRange";
      if (event.type === "ocellus_void_shot") magicUntil = tick + 2;
    }
    // Drink only through item actions. Delay brews until the soul fragment is recovered.
    const ranged = player.stats.ranged.current;
    if (tick - lastSip >= 3) {
      const low = player.vitals.hp < (phase === "curses" ? 64 : 52);
      const potion =
        low && !curse.fragment && ranged >= 75
          ? brew
          : player.prayerState.points < 28 || ranged < 89
            ? restore
            : ranged === 99
              ? ranging
              : null;
      const inventoryIndex = potion ? player.inventory.findIndex((item) => potion.includes(item?.id)) : -1;
      if (inventoryIndex >= 0) {
        act({ type: "itemAction", inventoryIndex, option: "default" });
        lastSip = tick;
      }
    }
    // Prioritize active bombs over Ocellus and hold shots going into Deflect Ranged.
    if (["waiting", "travel", "charge", "centre", "gather"].includes(phase)) {
      pray(protection);
      if (block && distance(here, block)) walk(block);
      else if (!block && ["gather", "centre"].includes(phase) && edge(here) <= 2) {
        const dx = Math.sign(here[0] - boss.position[0] - 1);
        const dy = Math.sign(here[1] - boss.position[1] - 1);
        walk([here[0] + 2 * dx, here[1] + 2 * (dy || (dx ? 0 : 1))]);
      } else attack("ocellus");
    } else if (phase === "blade") {
      pray(null);
      const safe = ([x, y]) =>
        x !== 31 && y !== 41 && !blade.nextLanes.lanes.some(({ border, lane }) => lane.includes(border === "vertical" ? y : x));
      if (blade.orangePortal) walk(blade.orangePortal);
      else if (blade.nextLanes && !safe(here)) {
        const gap = floor
          .filter(([x, y]) => (x - 31) * (here[0] - 31) > 0 && (y - 41) * (here[1] - 41) > 0 && safe([x, y]))
          .sort((a, b) => distance(here, a) - distance(here, b))[0];
        if (gap) walk(gap);
      } else if (engine.worldState.actors.has("ocellus-blade")) attack("ocellus-blade");
    } else if (phase === "void" && v.quadrant) {
      // Move onto the first rock, shoot across the gap and finish crossing during Obliteration.
      const onIsland = islandOf(here) === v.quadrant;
      if (onIsland) pray("ProtectMagic");
      if (v.obliterating) walk(nextClick(here, exits[v.obliterating.quadrant]));
      else if (v.vine) attack(v.vine.id);
      else if (onIsland) walk(nextClick(here, exits[v.quadrant]));
      else {
        pray(tick < magicUntil || v.special === "untether" ? "ProtectMagic" : null);
        attack(bomb?.id ?? "ocellus");
      }
    } else if (phase === "curses" && boss?.alive) {
      pray(curse.blast?.inTicks === 1 ? protections[curse.blast.style] : null);
      if (curse.fragment) walk(curse.fragment.tile);
      else if (dodge.has(curse.cycleTick)) {
        const step = steps
          .map(([x, y]) => [here[0] + x, here[1] + y])
          .find(
            (tile) =>
              islandOf(tile) === v.quadrant &&
              edge(tile) > 0 &&
              (curse.ring === "inner" ? edge(tile) > 1 : curse.ring === "outer" ? edge(tile) <= 1 : true),
          );
        if (step) walk(step);
      } else {
        const hold = curse.deflect === "range" || [29, 30].includes(curse.cycleTick);
        attack(bomb?.id ?? (hold && !melee ? null : "ocellus"));
      }
    }
    engine.advanceTick(destination);
    for (const event of engine.getLastTickEvents()) {
      if (event.type === "attack_started" && event.sourceId === player.id && event.targetId === "ocellus") {
        attacks.add(phase + ":" + event.style);
      }
    }
    if (phase === "blade" && blade.orangePortal && distance(here, player.position) > 2) portals++;
    if (engine.getEncounterOutcome().phase === "victory") break;
  }
  const state = engine.getEncounterSnapshot().state;
  return { engine, player, state, portals, attacks };
}

for (const switchMelee of [false, true]) {
  const { engine, player, state, portals, attacks } = playEncounter(4, switchMelee);
  const route = switchMelee ? "melee switches" : "ranged";
  assert.equal(engine.mechanicsConfig.infiniteHealth, false);
  assert.equal(engine.getEncounterOutcome().phase, "victory", route + " failed at tick " + engine.worldState.tick);
  assert.ok(player.alive && player.vitals.hp > 0);
  assert.equal(state.centresDone, 2);
  assert.equal(portals, 2);
  assert.equal(state.void.destroyed.length, 3);
  assert.equal(state.phase, "curses");
  assert.deepEqual(state.bombs, []);
  assert.ok(attacks.has("travel:range") && attacks.has("void:range") && attacks.has("curses:range"));
  assert.equal(attacks.has("gather:melee"), switchMelee);
  assert.equal(attacks.has("curses:melee"), switchMelee);
  console.log("Ocellus solo victory with normal health", route, engine.worldState.tick, "ticks,", player.vitals.hp, "HP remaining");
}
