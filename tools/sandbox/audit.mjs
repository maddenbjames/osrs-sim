// The sandbox's audit: what of the encounters has not reached the sandbox
// yet, and whether each arena's boss fights as it should there. The
// checklist it serves is docs/SANDBOX-INTEGRATION.md.
//
//   node tools/sandbox/audit.mjs                 everything, a table per part
//   node tools/sandbox/audit.mjs --arena vorkath one arena's probes only
//   node tools/sandbox/audit.mjs --no-probes     the lists only (a second)
//   node tools/sandbox/audit.mjs --json          the same, as JSON
//   node tools/sandbox/audit.mjs --layout --arena vorkath
//                                                the arena's map, to place monsters:
//                                                "." walkable, "P" the player's start,
//                                                "B" the host's boss, "n" its other NPCs
//
// The lists:
//   - encounters (client/encounters/<dir>/encounter.js) without a sandbox.js,
//     and those whose boss is the host of no arena (arenas.js, hostKind);
//   - NPCs the encounters draw that the catalog neither holds nor excludes
//     (discover.mjs, as test/test-sandbox-catalog.mjs);
//   - arenas without an example of each mode (examples.js).
// The probes, for each arena with a host (bossMechanics on), headless with
// the harness's module hooks (tools/determinism/harness.mjs, loadEnvironment):
//   start     the player starts on a walkable tile under no one, with and without the boss
//   vsPlayer  "versus", the player shooting the boss: the boss hurts the player
//   hitsMon   "ffa", the boss's team against two monsters, the player left out: it hurts them
//   monHit    the monsters hurt the boss (its hitsplats of damage)
//   healers   the arena's hostHealers: while one lives, the monsters are on it ("-" for none, "?" none came)
//   won       the monsters' team, strong, beats the boss within the ticks given (nothing froze)
// The process exits 1 when a list is not empty or a probe fails, so a
// script or a skill can run it as a check.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { loadEnvironment } from "../determinism/harness.mjs";
import { findUncataloguedNpcs } from "./discover.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const only = args.includes("--arena") ? args[args.indexOf("--arena") + 1] : null;
const wantProbes = !args.includes("--no-probes");
const asJson = args.includes("--json");

const { engineModule, objTypeLoader, prepareArena } = await loadEnvironment();
const { sandboxArenas, sandboxVariantKind } = await import("../../client/encounters/sandbox/arenas.js");
const { sandboxNpcCatalog, sandboxCatalogExclusions } = await import("../../client/encounters/sandbox/catalog.js");
const { sandboxExamples } = await import("../../client/encounters/sandbox/examples.js");
const { encounterDirectories, getDefinitionKinds } = await import("../../client/encounters/registry.js");
const { presentationBuilders } = await import("../../client/encounters/presentations.js");
const { monsterByNpcTypeId } = await import("../../client/data/monsters.js");
const { isArenaTileWalkable } = await import("../../client/engine/arena.js");

// --- the lists --------------------------------------------------------------
// Encounters that are not fights of their own: the lobby, the sandbox itself.
const notFights = new Set(["lobby", "sandbox"]);
const hostKinds = new Set(sandboxArenas.map((arena) => arena.hostKind).filter(Boolean));
const directories = [...new Set(encounterDirectories)].filter((dir) => !notFights.has(dir) && existsSync(join(root, "client", "encounters", dir, "encounter.js")));
const encounters = [];
for (const dir of directories) {
  const module = await import(`../../client/encounters/${dir}/encounter.js`);
  const definitions = module.definitions ?? (module.definition ? [module.definition] : []);
  const kinds = definitions.flatMap((definition) => getDefinitionKinds(definition));
  encounters.push({
    dir,
    sandboxJs: existsSync(join(root, "client", "encounters", dir, "sandbox.js")),
    hostOf: sandboxArenas.filter((arena) => kinds.includes(arena.hostKind)).map((arena) => arena.id),
    kinds,
  });
}
// An encounter with no arena of its own may share another's room (the Colosseum's is Sol Heredit's, the Inferno's has no boss
// of its own to host): these are named, with why, so that the list shows only what is new.
const noArenaReasons = {
  colosseum: "its waves are the sandbox's monsters; the arena is Sol Heredit's floor (colosseum, sol_heredit)",
  inferno: "an arena without its pillars (inferno); its fight is set-piece waves, no host",
};
const withoutSandboxJs = encounters.filter((encounter) => !encounter.sandboxJs).map((encounter) => encounter.dir);
const withoutArena = encounters.filter((encounter) => encounter.hostOf.length === 0 && !noArenaReasons[encounter.dir]).map((encounter) => encounter.dir);

class StandInScene {}
const presentations = presentationBuilders.map((build) => build(StandInScene, () => 0, { presentationOf: () => undefined }));
const { missing } = findUncataloguedNpcs({
  presentations,
  catalogIds: new Set(sandboxNpcCatalog.map((entry) => entry.npcTypeId)),
  exclusions: sandboxCatalogExclusions,
  monsterOf: (npcTypeId) => monsterByNpcTypeId.get(npcTypeId),
  skipKinds: (kind) => kind.startsWith("sandbox") || kind === "training_ground",
});

const examplesOf = (arenaId, mode) => sandboxExamples.filter(({ scenario }) => scenario.arena === arenaId && scenario.mode === mode);
const withoutExamples = sandboxArenas
  .map((arena) => ({ arena: arena.id, missing: ["versus", "ffa"].filter((mode) => examplesOf(arena.id, mode).length === 0) }))
  .filter((entry) => entry.missing.length > 0);
const examplesWithoutBoss = sandboxArenas
  .filter((arena) => arena.hostKind)
  .flatMap((arena) => sandboxExamples.filter(({ scenario }) => scenario.arena === arena.id && !scenario.options?.bossMechanics).map(({ key }) => `${arena.id}: ${key}`));

// --- the probes -------------------------------------------------------------
// The encounter draws its own seed from Math.random (as the harness says): a
// seeded one, the same for every run.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// The harness's ranged set (tools/determinism/scenarios/common.mjs): a twisted bow and dragon arrows.
const bow = { weapon: 20997, head: 27235, body: 27238, legs: 27241, hands: 26235, boots: 13237, amulet: 19547, cape: 22109, ring: 28310 };

function build(arena, scenario, { armed = false } = {}) {
  Math.random = seededRandom(17);
  return engineModule.createSimulationEngine({
    encounterConfig: { kind: sandboxVariantKind(arena.id), mechanics: { infiniteHealth: true }, options: { scenario: { arena: arena.id, meta: { name: "Audit" }, ...scenario } } },
    objTypeLoader, combatSeed: 9,
    inventory: engineModule.createEmptyInventory(),
    equipment: armed ? bow : {},
    combatSupplies: { ...engineModule.createEmptyCombatSupplies(), ...(armed ? { equippedAmmo: { id: 11212, quantity: 5000 } } : {}) },
    attackStylePerCategory: {},
  });
}
const covers = (npc, [x, y]) => x >= npc.position[0] && x < npc.position[0] + npc.size && y >= npc.position[1] && y < npc.position[1] + npc.size;
const gapTo = (npc, [x, y], size) => {
  const dx = Math.max(0, npc.position[0] - (x + size - 1), x - (npc.position[0] + npc.size - 1));
  const dy = Math.max(0, npc.position[1] - (y + size - 1), y - (npc.position[1] + npc.size - 1));
  return Math.max(dx, dy);
};
// Free tiles for monsters of `size`, `gap` tiles from the boss: walkable, under nobody, off the player's tile.
function spotsNear(engine, boss, size, [least, most], count) {
  const taken = [...engine.worldState.getNpcs().filter((npc) => npc.alive)];
  const player = engine.getState().playerPosition;
  const spots = [];
  for (let gap = least; gap <= most && spots.length < count; gap++) {
    for (let x = boss.position[0] - gap - size; x <= boss.position[0] + boss.size + gap && spots.length < count; x++) {
      for (let y = boss.position[1] - gap - size; y <= boss.position[1] + boss.size + gap && spots.length < count; y++) {
        if (gapTo(boss, [x, y], size) !== gap) continue;
        const tiles = [];
        for (let dx = 0; dx < size; dx++) for (let dy = 0; dy < size; dy++) tiles.push([x + dx, y + dy]);
        if (!tiles.every(([tx, ty]) => isArenaTileWalkable(tx, ty))) continue;
        if (tiles.some((tile) => taken.some((npc) => covers(npc, tile)) || (tile[0] === player[0] && tile[1] === player[1]))) continue;
        if (spots.some((spot) => gapTo({ position: spot, size }, [x, y], size) < 1)) continue;
        spots.push([x, y]);
      }
    }
  }
  return spots;
}
const hostBossOf = (engine) => engine.encounter.hostBoss?.(engine.worldState) ?? engine.worldState.getNpcs().find((npc) => npc.role === "boss");

function probeStart(arena) {
  const problems = [];
  for (const bossMechanics of [false, true]) {
    const engine = build(arena, { mode: "versus", options: { bossMechanics }, npcs: [] });
    const at = engine.getState().playerPosition;
    if (!isArenaTileWalkable(at[0], at[1])) problems.push(`${bossMechanics ? "boss" : "no boss"}: ${at} not walkable`);
    if (engine.worldState.getNpcs().some((npc) => npc.alive && covers(npc, at))) problems.push(`${bossMechanics ? "boss" : "no boss"}: ${at} under an NPC`);
  }
  return problems;
}

// "versus": the player shoots the boss whenever he has no target; does the boss hurt him?
function probeVersus(arena, ticks) {
  const engine = build(arena, { mode: "versus", options: { bossMechanics: true }, npcs: [] }, { armed: true });
  let hurt = 0;
  for (let tick = 0; tick < ticks && engine.encounter.getOutcome().phase === "active"; tick++) {
    const boss = hostBossOf(engine);
    if (boss && !engine.getState().playerAttackTarget && !boss.untargetable) engine.queueAttackTarget(boss.id);
    engine.advanceTick(engine.getState().playerPosition);
    for (const event of engine.getLastTickEvents()) if (event.type === "hitsplat_spawned" && event.targetId === "player" && event.amount > 0) hurt++;
  }
  return { hurt };
}

// "ffa": the boss's team (1) against two monsters (2), the player left out.
function probeFfa(arena, ticks, { strong }) {
  const probe = build(arena, { mode: "ffa", options: { bossMechanics: true, ffaIncludesPlayer: false, bossTeam: "1" }, npcs: [] });
  const boss = hostBossOf(probe);
  if (!boss) return { error: "no boss" };
  const levels = strong ? { attack: 600, strength: 600, ranged: 600, magic: 600, defence: 400 } : undefined;
  // A minotaur (3 x 3) beside it, an archer (1 x 1) further off.
  const melee = spotsNear(probe, boss, 3, [1, 3], 2);
  const far = spotsNear(probe, boss, 1, [3, 7], 2);
  const npcs = [
    ...melee.slice(0, 1).map((position, n) => ({ id: `brute-${n}`, npc: "colosseum.minotaur", position })),
    ...far.slice(0, 1).map((position, n) => ({ id: `archer-${n}`, npc: "warband.archer", position })),
    ...(strong ? [...melee.slice(1, 2).map((position) => ({ id: "brute-2", npc: "colosseum.minotaur", position })), ...far.slice(1, 2).map((position) => ({ id: "archer-2", npc: "warband.archer", position }))] : []),
  ].map((npc) => ({ ...npc, team: "2", hp: strong ? 99000 : 3000, ...(levels ? { levels } : {}) }));
  if (npcs.length === 0) return { error: "no free tile near the boss" };
  const engine = build(arena, { mode: "ffa", options: { bossMechanics: true, ffaIncludesPlayer: false, bossTeam: "1" }, npcs });
  const own = new Set(npcs.map((npc) => npc.id));
  let hitsMonsters = 0;
  let monstersHit = 0;
  let healerTicks = 0;
  let onHealer = 0;
  let untargetableTicks = 0;
  let seenHealers = new Set();
  for (let tick = 0; tick < ticks && engine.encounter.getOutcome().phase === "active"; tick++) {
    engine.advanceTick(engine.getState().playerPosition);
    const bossNow = hostBossOf(engine);
    if (bossNow?.untargetable) untargetableTicks++;
    for (const event of engine.getLastTickEvents()) {
      if (event.type !== "hitsplat_spawned" || !(event.amount > 0) || event.hitsplatType === "heal") continue;
      if (own.has(event.targetId)) hitsMonsters++;
      else if (bossNow && event.targetId === bossNow.id) monstersHit++;
    }
    if (arena.hostHealers?.length) {
      // A healer counts from its second tick (a monster turns to it on its own turn), and one on a healer that
      // died this tick is still on it.
      const healers = engine.worldState.getNpcs().filter((npc) => npc.alive && !npc.untargetable && arena.hostHealers.includes(npc.definition?.id));
      const settled = healers.filter((npc) => seenHealers.has(npc.id));
      if (settled.length) {
        healerTicks++;
        const ids = new Set([...healers.map((npc) => npc.id), ...seenHealers]);
        if (npcs.some((npc) => ids.has(engine.worldState.getNpc(npc.id)?.combat?.targetId))) onHealer++;
      }
      seenHealers = new Set(healers.map((npc) => npc.id));
    }
  }
  return { hitsMonsters, monstersHit, healerTicks, onHealer, untargetableTicks, winner: engine.encounter.winner, outcome: engine.encounter.getOutcome().phase };
}

if (args.includes("--layout")) {
  for (const arena of sandboxArenas.filter((each) => !only || each.id === only)) {
    await prepareArena(sandboxVariantKind(arena.id));
    const engine = build(arena, { mode: "versus", options: { bossMechanics: Boolean(arena.hostKind) }, npcs: [] });
    const npcs = engine.worldState.getNpcs().filter((npc) => npc.alive);
    const [px, py] = engine.getState().playerPosition;
    const tiles = [];
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (isArenaTileWalkable(x, y)) tiles.push([x, y]);
    const xs = tiles.map(([x]) => x);
    const ys = tiles.map(([, y]) => y);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    console.log(`${arena.id}: the player at ${px},${py}; ${npcs.map((npc) => `${npc.id} at ${npc.position} (${npc.size}x${npc.size})`).join(", ") || "no NPCs"}; x ${minX}-${maxX}, y ${minY}-${maxY}`);
    for (let y = maxY; y >= minY; y--) {
      let row = "";
      for (let x = minX; x <= maxX; x++) {
        const on = npcs.find((npc) => covers(npc, [x, y]));
        row += x === px && y === py ? "P" : on ? (on.role === "boss" ? "B" : "n") : isArenaTileWalkable(x, y) ? "." : " ";
      }
      console.log(`${String(y).padStart(2)} ${row}`);
    }
    console.log(`   (the first column is x = ${minX})
`);
  }
  process.exit(0);
}

const probes = [];
if (wantProbes) {
  for (const arena of sandboxArenas.filter((each) => each.hostKind && (!only || each.id === only))) {
    await prepareArena(sandboxVariantKind(arena.id));
    const row = { arena: arena.id, host: arena.hostKind };
    try {
      row.start = probeStart(arena);
      row.versus = probeVersus(arena, 200);
      row.ffa = probeFfa(arena, 300, { strong: false });
      row.win = probeFfa(arena, 3000, { strong: true });
    } catch (error) {
      row.error = String(error?.stack ?? error).split("\n").slice(0, 3).join(" | ");
    }
    probes.push(row);
  }
  // The arenas without a host: the player's start only.
  for (const arena of sandboxArenas.filter((each) => !each.hostKind && (!only || each.id === only))) {
    await prepareArena(sandboxVariantKind(arena.id));
    const engine = build(arena, { mode: "versus", npcs: [] });
    const at = engine.getState().playerPosition;
    probes.push({ arena: arena.id, host: null, start: isArenaTileWalkable(at[0], at[1]) ? [] : [`${at} not walkable`] });
  }
}
const mark = (ok) => (ok ? "yes" : "NO");
const verdicts = probes.map((row) => {
  if (row.error) return { ...row, failed: true };
  if (!row.host) return { ...row, cells: { start: mark(row.start.length === 0) }, failed: row.start.length > 0 };
  const healers = !row.ffa.healerTicks ? (row.ffa.error ? "?" : "-") : `${row.ffa.onHealer}/${row.ffa.healerTicks}`;
  const cells = {
    start: mark(row.start.length === 0),
    vsPlayer: mark(row.versus.hurt > 0),
    hitsMon: row.ffa.error ? row.ffa.error : mark(row.ffa.hitsMonsters > 0),
    // While healers keep coming the monsters may be on them the whole short run (Yama's flares): the strong run counts too.
    monHit: row.ffa.error ? "-" : mark(row.ffa.monstersHit > 0 || row.win.monstersHit > 0),
    healers,
    won: row.win.error ? "-" : row.win.winner === "2" ? "yes" : `NO (${row.win.outcome}, winner ${row.win.winner ?? "none"})`,
  };
  const failed = Object.values(cells).some((cell) => String(cell).startsWith("NO")) || (row.ffa.healerTicks > 0 && row.ffa.onHealer < row.ffa.healerTicks);
  return { ...row, cells, failed };
});

const report = { withoutSandboxJs, withoutArena, uncatalogued: missing, withoutExamples, examplesWithoutBoss, probes: verdicts };
if (asJson) {
  console.log(JSON.stringify(report, null, 1));
} else {
  const list = (title, items) => console.log(`${title}: ${items.length === 0 ? "none" : "\n  " + items.join("\n  ")}`);
  list("Encounters without a sandbox.js", withoutSandboxJs);
  list("Encounters whose boss hosts no arena", withoutArena);
  list("NPCs neither in the catalog nor excluded", missing.map(({ npcTypeId, kind }) => `${npcTypeId} (${kind})`));
  list("Arenas without an example of a mode", withoutExamples.map(({ arena, missing: modes }) => `${arena}: ${modes.join(", ")}`));
  list("Examples in a host's arena without its boss", examplesWithoutBoss);
  if (wantProbes) {
    const columns = ["start", "vsPlayer", "hitsMon", "monHit", "healers", "won"];
    const width = Math.max(...verdicts.map((row) => row.arena.length), 5);
    console.log(`\n${"arena".padEnd(width)}  ${columns.map((column) => column.padEnd(9)).join(" ")}`);
    for (const row of verdicts) {
      if (row.error) console.log(`${row.arena.padEnd(width)}  ERROR ${row.error}`);
      else console.log(`${row.arena.padEnd(width)}  ${columns.map((column) => String(row.cells[column] ?? "").padEnd(9)).join(" ")}`);
    }
  }
}
const failed = withoutSandboxJs.length + withoutArena.length + missing.length + withoutExamples.length + examplesWithoutBoss.length > 0 || verdicts.some((row) => row.failed);
process.exit(failed ? 1 : 0);
