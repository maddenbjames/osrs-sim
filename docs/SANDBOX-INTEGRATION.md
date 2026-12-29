# Bringing new encounters into the sandbox

A checklist for the round that follows new fights on main: each boss, its
NPCs and its room reach the sandbox (`docs/SANDBOX.md`), its mechanics work
against the player and against monsters, and its room gets its examples.
`docs/SANDBOX-BOSSES.md` is the list it keeps up to date.

## 0. See what is missing

    node tools/sandbox/audit.mjs --no-probes     # the lists, in seconds
    node tools/sandbox/audit.mjs                 # and every host's probes, a few minutes
    node tools/sandbox/audit.mjs --arena <id>    # one arena's probes

It lists the encounters without a `sandbox.js`, those whose boss hosts no
arena, the NPCs the encounters draw that the catalog neither holds nor
excludes, the arenas without an example of each mode, and the examples of a
host's arena that leave its boss out. Then a table, one row per arena:

| column | what it checks |
|---|---|
| start | the player starts on a walkable tile under no one, with and without the boss |
| vsPlayer | "versus", the player shooting the boss: the boss hurts him |
| hitsMon | "ffa", the boss's team against a minotaur and an archer, the player left out: it hurts them |
| monHit | they hurt the boss |
| healers | the arena's `hostHealers`: of the ticks one lived (from its second), those the monsters were on it |
| won | a strong team of monsters beats the boss within 3,000 ticks: nothing froze |

It exits 1 while anything is listed or a probe fails.

## 1. Bring main in

    git fetch origin
    git branch backup/<branch>-<date> <branch>
    git rebase origin/main

- `client/encounters/sandbox/catalog.js`: main's new encounters add
  exclusions ("fought in its own room"); where this round gives them entries,
  the exclusion goes. A conflict there is a union: keep both sides' lines,
  then drop an exclusion whose NPC the catalog now holds (the audit's
  first lines and `test/test-sandbox-catalog.mjs` say so).
- Digests under `test/determinism-digests/sandbox/`: take either side, they
  are recorded again at the end.
- New cache groups on main (`tools/assets/cache-groups/`): `npm run assets`.
- In a worktree of its own, copy the ignored assets from the main checkout
  (`git ls-files --others --ignored --exclude-standard`) and `npm ci`, then
  `npm run assets`.

## 2. For each new encounter

1. **Catalog**: `client/encounters/<encounter>/sandbox.js` exports
   `<name>SandboxEntries` (the format at the top of `sandbox/catalog.js`),
   gathered in `sandbox/catalog.js`. Every number names its source. What
   needs the room (floors, vents, piles, breaths that read the player's gear)
   is left out and named at the top of the file. An entry per NPC that
   fights (a boss's adds too); a form another entry turns into, an NPC that
   never fights, or one only its room makes sense of goes in
   `sandboxCatalogExclusions`, with its reason.
   - An immobile boss: `immobile: true`. An attack every Nth: `everyNth`
     (the monster walks to the reach of its other attacks).
   - One that explodes beside its target: `explodes` (the Ruptura's, Vorkath's spawn).
2. **Arena**: an entry in `sandbox/arenas.js`, from the encounter's own
   descriptor: `mapSquare`, `mapSquareOffsets?`, `floorLevel?` (a room on
   another plane: Bandos' Stronghold), `playerStart`, `collision`,
   `locRender`, `camera` (its presentation's `defaultCamera`), and
   `hostKind` (the encounter kind whose boss is hosted). Where the fight
   needs them:
   - `hostHealers`: the definition ids of the host's NPCs that heal its boss
     (not adds that only fight);
   - `hostRulesForMonsters`: its rule for the player's hits applies to the
     monsters' (a shield, a totem's charge);
   - `hostObjectives(host, world)`: what must be attacked while the boss
     cannot be (the Nightmare's totems);
   - `refineArena` / `arenaConfig`: a floor that is not the map's.
   `engine/encounterKinds.js` lists the arena's kind by itself.
3. **Gear**: the encounter's descriptor `loadouts` reach the sandbox's
   presets by themselves (`EQUIPMENT_PRESETS.sandbox` in
   `assets/application.js` takes every registered kind's). Check the preset
   is listed under "Choose gear" in the editor's step 3.
4. **Harness**: the arena in `hostedArenas`
   (`tools/determinism/scenarios/sandbox.mjs`), two NPCs on free tiles near
   the boss (`sandbox/host/<arena>` and `sandbox/host-ffa/<arena>`).
5. **Tests** (`test/test-sandbox-mechanics.mjs`): the arena's tile for the
   jaguar of "every host's boss in a free-for-all"; the boss's own
   mechanics in both modes (the block "the newer hosts" shows how: hurts the
   player in versus, hurts and is hurt by monsters, beaten by strong ones);
   what is special to it (healers targeted first, an objective, a form).
6. **Examples** (`sandbox/examples.js`): one "versus" and one "ffa" in the
   new arena, round its boss (`boss()` options where it has a host), on
   tiles the layout shows walkable (below). `test/test-sandbox-examples.mjs`
   places them.
7. **Docs**: a row in `docs/SANDBOX-BOSSES.md`, the arena and catalog lists
   in `docs/SANDBOX.md`.

## 3. Find free tiles

A footprint's south-west tile is its position. To see an arena's walkable
tiles, its host's NPCs and the player's start, as the run builds them:

    node tools/sandbox/audit.mjs --layout --arena <id>

("." walkable, "P" the player, "B" the boss, "n" its other NPCs), or place with the editor's map (`/sandbox/<arena>`, step 2) and export the
JSON.

## 4. Verify

    node tools/sandbox/audit.mjs                                # every row "yes"
    node tools/determinism/harness.mjs --update --only sandbox/ # only the sandbox's digests
    node tools/determinism/harness.mjs                          # every scenario "ok"
    node tools/check-import-graph.mjs
    node tools/check-test-markers.mjs
    npm run build
    npm test

A scenario outside `sandbox/` that turns "DIFFERENT" is a bug. Then in the
browser (`npm run dev`, or the "dev" launch configuration): each new arena's
examples (`/sandbox/<arena>`, step 1), Start encounter, the boss and the
monsters fight.

## Multiplayer

The sandbox is single player. The server's party and lockstep (protocol 1,
`client/net/protocol.js`) are wired for Yama duo only (`client/net/duoLink.js`):
a scenario does not fit the seeds `ls_ready` carries (16 short values), and the
sandbox's modes and most hosts see one player. The options are laid out in
the pull request that brought this file; until one is chosen, a new arena
only needs its player start right (the audit's "start").
