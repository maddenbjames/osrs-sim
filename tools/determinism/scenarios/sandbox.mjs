// The sandbox (client/encounters/sandbox/): its two modes, and each example
// scenario for a few ticks, so that a change of an example, of the catalog
// or of an arena shows here.
import { attack, nearestNpc, rangedGear } from "./common.mjs";

// The player shoots the nearest NPC accepted whenever he has no target.
const shootNearest = (accept) => (tick, api) => {
  if (api.player().attackTarget) return;
  const npc = nearestNpc(api, accept);
  if (npc) attack(api, npc.id);
};
const allies = new Set(["jaguar-west", "jaguar-east", "minotaur"]);

const versus = {
  format: "openscim-sandbox",
  version: 1,
  meta: { name: "Harness: versus" },
  arena: "yama",
  mode: "versus",
  npcs: [
    { id: "nib-1", npc: "inferno.nibbler", position: [29, 30] },
    { id: "nib-2", npc: "inferno.nibbler", position: [33, 30] },
    { id: "bat", npc: "inferno.bat", position: [31, 27], hp: 30, maxHit: 5 },
    { id: "shaman", npc: "colosseum.shaman", position: [25, 33], hp: 40, levels: { magic: 50 } },
  ],
};

// The scenarios of three former examples (sandbox/examples.js had them until
// every arena got two of its own), kept here as they were.
const wall = (x, y, length, dx, dy) => Array.from({ length }, (_, index) => [x + index * dx, y + index * dy]);
const harnessScenario = (name, arena, mode, npcs, options = {}, obstacles = []) => ({
  format: "openscim-sandbox", version: 1, meta: { name }, arena, mode, options, npcs: npcs.map(([id, npc, x, y, team]) => ({ id, npc, position: [x, y], ...(team ? { team } : {}) })), ...(obstacles.length ? { obstacles } : {}),
});
const infernoVsColosseum = harnessScenario("Inferno vs Colosseum", "colosseum", "ffa", [
  ["meleer", "inferno.meleer", 20, 40, "1"], ["ranger", "inferno.ranger", 19, 30, "1"], ["mager", "inferno.mager", 21, 22, "1"], ["blob", "inferno.blob", 26, 46, "1"],
  ["jaguar", "colosseum.jaguar", 42, 40, "2"], ["javelin", "colosseum.javelin", 43, 30, "2"], ["manticore", "colosseum.manticore", 40, 22, "2"], ["minotaur", "colosseum.minotaur", 38, 46, "2"],
], { ffaIncludesPlayer: false });
const bodyguards = harnessScenario("Bodyguards", "inferno", "ffa", [
  ["jaguar-west", "colosseum.jaguar", 26, 30, "player"], ["jaguar-east", "colosseum.jaguar", 33, 30, "player"], ["minotaur", "colosseum.minotaur", 29, 27, "player"],
  ["jad", "inferno.jad", 28, 41, "1"], ["meleer", "inferno.meleer", 19, 40, "1"], ["ranger", "inferno.ranger", 39, 40, "1"], ["mager", "inferno.mager", 20, 20, "1"], ["blob", "inferno.blob", 39, 20, "1"],
]);
const boulderMaze = harnessScenario("Boulder Maze", "colosseum", "versus", [
  ["manticore-north", "colosseum.manticore", 38, 44], ["manticore-south", "colosseum.manticore", 37, 23], ["javelin-north", "colosseum.javelin", 44, 40],
  ["javelin-south", "colosseum.javelin", 44, 28], ["shaman-north", "colosseum.shaman", 32, 47], ["shaman-south", "colosseum.shaman", 32, 21],
], { playerStart: [21, 34] }, [...wall(28, 29, 4, 0, 1), ...wall(28, 37, 4, 0, 1), ...wall(33, 33, 5, 0, 1), ...wall(38, 31, 3, 1, 0), ...wall(38, 38, 3, 1, 0)]);

// Two NPCs per host arena, on tiles of its floor away from the boss.
const hostedArenas = [
  { arena: "sol_heredit", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [28, 30] }, { id: "archer", npc: "warband.archer", position: [37, 30] }] },
  { arena: "yama", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [26, 33] }, { id: "bat", npc: "inferno.bat", position: [35, 33] }] },
  { arena: "zebak", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [27, 36] }, { id: "shaman", npc: "colosseum.shaman", position: [33, 36] }] },
  { arena: "vardorvis", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [36, 22] }, { id: "jaguar", npc: "colosseum.jaguar", position: [44, 22] }] },
  { arena: "doom", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [26, 26] }, { id: "seer", npc: "warband.seer", position: [36, 26] }] },
  { arena: "doom_deep", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [26, 27] }, { id: "seer", npc: "warband.seer", position: [36, 27] }] },
  { arena: "duke", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [27, 38] }, { id: "jaguar", npc: "colosseum.jaguar", position: [35, 38] }] },
  { arena: "leviathan", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [25, 30] }, { id: "bat", npc: "inferno.bat", position: [41, 30] }] },
  { arena: "araxxor", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [56, 20] }, { id: "jaguar", npc: "colosseum.jaguar", position: [58, 26] }] },
  { arena: "maggot_king", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [27, 34] }, { id: "bat", npc: "inferno.bat", position: [35, 34] }] },
  { arena: "corrupted_hunllef", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [52, 52] }, { id: "jaguar", npc: "colosseum.jaguar", position: [59, 52] }] },
  { arena: "alchemical_hydra", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [13, 18] }, { id: "jaguar", npc: "colosseum.jaguar", position: [15, 22] }] },
  { arena: "phosanis_nightmare", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [27, 26] }, { id: "jaguar", npc: "colosseum.jaguar", position: [31, 26] }] },
  { arena: "scurrius", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [33, 12] }, { id: "jaguar", npc: "colosseum.jaguar", position: [37, 16] }] },
  { arena: "general_graardor", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [53, 45] }, { id: "jaguar", npc: "colosseum.jaguar", position: [55, 52] }] },
  { arena: "mad_angel", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [34, 37] }, { id: "jaguar", npc: "colosseum.jaguar", position: [38, 42] }] },
  { arena: "vorkath", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [30, 28] }, { id: "jaguar", npc: "colosseum.jaguar", position: [37, 27] }] },
  { arena: "zulrah", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [23, 61] }, { id: "archer", npc: "warband.archer", position: [32, 61] }] },
  { arena: "archive_guardian", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [27, 20] }, { id: "jaguar", npc: "colosseum.jaguar", position: [35, 20] }] },
  { arena: "ezekiel", npcs: [{ id: "nib", npc: "inferno.nibbler", position: [28, 28] }, { id: "jaguar", npc: "colosseum.jaguar", position: [33, 34] }] },
];
// The arenas whose floor is not the map's as it is (arenas.js: Duke's ice,
// the Leviathan's bridge, the Corrupted Hunllef's room, the open arena), without their boss:
// a free-for-all over a boulder.
const ownFloorArenas = [
  { arena: "duke", obstacles: [[31, 44]], npcs: [{ id: "jaguar", npc: "colosseum.jaguar", position: [28, 42] }, { id: "minotaur", npc: "colosseum.minotaur", position: [33, 48] }] },
  { arena: "leviathan", obstacles: [[24, 36]], npcs: [{ id: "jaguar", npc: "colosseum.jaguar", position: [24, 41] }, { id: "minotaur", npc: "colosseum.minotaur", position: [39, 34] }] },
  { arena: "corrupted_hunllef", obstacles: [[55, 55]], npcs: [{ id: "jaguar", npc: "colosseum.jaguar", position: [52, 52] }, { id: "minotaur", npc: "colosseum.minotaur", position: [58, 58] }] },
  { arena: "open", obstacles: [[31, 31]], npcs: [{ id: "jaguar", npc: "colosseum.jaguar", position: [24, 24] }, { id: "minotaur", npc: "colosseum.minotaur", position: [38, 38] }] },
];

// The sandbox's modules reach vendor.js, which Node loads only through the
// harness's module hooks: the list is made once those are in.
export async function scenarios() {
  const { sandboxExamples } = await import("../../../client/encounters/sandbox/examples.js");
  const { sandboxVariantKind } = await import("../../../client/encounters/sandbox/arenas.js");
  const { sandboxNpcCatalog } = await import("../../../client/encounters/sandbox/catalog.js");
  return [
    {
      // Four NPCs walk up and attack; the player shoots them one by one and the run is won.
      name: "sandbox/versus-kill",
      kind: sandboxVariantKind("yama"),
      seed: 21,
      ticks: 90,
      options: { scenario: versus },
      ...rangedGear,
      script: shootNearest(),
    },
    {
      // Two teams, the player left out: they fight until one team is left.
      name: "sandbox/ffa-spectator",
      kind: sandboxVariantKind("colosseum"),
      seed: 5,
      ticks: 2500,
      options: { scenario: infernoVsColosseum },
    },
    {
      // Teams: two jaguars and a minotaur on the player's side against an Inferno wave; the player helps.
      name: "sandbox/ffa-allies",
      kind: sandboxVariantKind("inferno"),
      seed: 9,
      ticks: 2500,
      mechanics: { infiniteHealth: true },
      options: { scenario: bodyguards },
      ...rangedGear,
      script: shootNearest((npc) => !allies.has(npc.id)),
    },
    {
      // Walls of boulders: the monsters are stopped by them, and the player shoots past them.
      name: "sandbox/obstacles",
      kind: sandboxVariantKind("colosseum"),
      seed: 13,
      ticks: 300,
      mechanics: { infiniteHealth: true },
      options: { scenario: boulderMaze },
      ...rangedGear,
      script: shootNearest(),
    },
    // Each arena's boss as the host, with two of the sandbox's NPCs beside it;
    // the player shoots whatever is nearest.
    ...hostedArenas.map(({ arena, npcs }) => ({
      name: `sandbox/host/${arena}`,
      kind: sandboxVariantKind(arena),
      seed: 17,
      ticks: 80,
      mechanics: { infiniteHealth: true },
      options: { scenario: { arena, mode: "versus", meta: { name: "Harness: host" }, options: { bossMechanics: true }, npcs } },
      ...rangedGear,
      script: shootNearest(),
    })),
    // Each arena's boss in a free-for-all, on a team against the two NPCs,
    // with the player left out: it fights them with its own mechanics.
    ...hostedArenas.map(({ arena, npcs }) => ({
      name: `sandbox/host-ffa/${arena}`,
      kind: sandboxVariantKind(arena),
      seed: 19,
      ticks: 80,
      mechanics: { infiniteHealth: true },
      options: {
        scenario: {
          arena, mode: "ffa", meta: { name: "Harness: host in a free-for-all" },
          options: { bossMechanics: true, ffaIncludesPlayer: false, bossTeam: "1" },
          npcs: npcs.map((npc) => ({ ...npc, team: "2" })),
        },
      },
    })),
    ...ownFloorArenas.map(({ arena, obstacles, npcs }) => ({
      name: `sandbox/floor/${arena}`,
      kind: sandboxVariantKind(arena),
      seed: 23,
      ticks: 60,
      mechanics: { infiniteHealth: true },
      options: { scenario: { arena, mode: "ffa", meta: { name: "Harness: floor" }, obstacles, npcs } },
    })),
    // Each monster of the catalog (each encounter's sandbox.js),
    // alone against the player: a new one needs its digests recorded.
    ...sandboxNpcCatalog.map((entry) => ({
      name: `sandbox/catalog/${entry.id}`,
      kind: sandboxVariantKind("colosseum"),
      seed: 4,
      ticks: 24,
      mechanics: { infiniteHealth: true },
      options: { scenario: { arena: "colosseum", mode: "versus", meta: { name: "Harness: catalog" }, npcs: [{ id: "probe", npc: entry.id, position: [27, 35] }] } },
    })),
    // Each example loads and its NPCs set off.
    ...sandboxExamples.map(({ key, scenario }) => ({
      name: `sandbox/example/${key}`,
      kind: sandboxVariantKind(scenario.arena),
      seed: 3,
      ticks: 12,
      mechanics: { infiniteHealth: true },
      options: { scenario },
    })),
  ];
}
