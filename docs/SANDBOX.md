# Sandbox

A fight of the player's own: an arena of another encounter, monsters of the
other encounters placed on it, optionally the arena's own boss with all its
mechanics, and one of two modes. Code: `client/encounters/sandbox/`.

Ways in: "Sandbox" in the encounter picker and the quick search (one entry;
the arena is chosen in the sandbox's editor, not in the menus), and the
gateway in the lobby, a dais ringed with coloured beams on the spoke between
Yama and his neighbour. None opens a setup window: each enters the arena of
the player's scenario with the editor open at its **start screen**
(`menuImport.js`, `sandboxEntryKind`, called by `handleConfigureEncounter`
and the picker's Enter in `assets/application.js`). Routes: `/sandbox/` and
`/sandbox/<arena>` (e.g. `/sandbox/inferno`).

## Using it

The editor is the one place to build and play a scenario. The top bar, on
the right beside the minimap, holds **Start encounter** and the **Sandbox
editor** button, which opens a panel: a start screen and three steps.

- **Start**: the one box that loads a scenario (a share code, a link, a
  scenario's JSON pasted, or a file), then where to go on: the scenario you
  have, a new one in this arena, or the examples.

1. **Arena**: the scenario's name, author and description; the arena (another
   arena is another route, which the application enters without loading the
   page; the editor reopens at step 2); the mode, and the examples of
   that mode, this arena's first; the library; the scenarios saved in this browser.
2. **Monsters**: a map of the arena's walkable tiles on the left, the tools
   on the right (one column on a narrow screen). Drag a monster from the list
   (which a filter narrows by name or fight) onto its starting tile, drag it
   on the map to move it, click it to edit its hitpoints, max hit, attack
   speed, levels and team beside the map, duplicate it or remove it (also from
   its row in the placed list). The blue **P** is the player's starting tile;
   drag it the same way. A footprint must stand on walkable tiles and on no
   one else. In a free-for-all each monster shows its team's number in a
   corner; a right click gives it the next team (none, 1 to 4, then **A**, the
   player's side). **Boulders** (obstacles) are dragged from the same list,
   one tile each, and a right click takes one away.
   The map zooms with the wheel, at the pointer (or with −, + and Fit above
   it); dragging a free tile, or the middle button, pans it. A tooltip says
   what is under the pointer and what can be done with it. Quicker edits:
   **Alt+drag** copies a monster or a boulder, **Shift+click** on a free tile
   places another like the selected monster, **Ctrl+D** duplicates the
   selected one, **Del** removes it, **Esc** leaves it, and **+**, **−** and
   **0** zoom.
3. **Gear & share**: the scenario's gear ("Choose gear…" opens the
   application's setup window for the arena, with the presets of every
   fight; "Use my current gear" keeps what you wear in the scenario; "Remove
   gear"), save in this browser, export a `.json` file, copy a share code or
   a link.

When a run is won, the victory screen has a **Sandbox editor** button
(`assets/application.js`, for an encounter whose snapshot has `sandbox`): the
panel opens over it, in front of everything until it is closed.

A scenario with gear puts it on when it is applied, loaded from the setup
window or opened by link: the application sets the sandbox's loadout and,
in the render that holds it, enters the arena with it.

The editor reaches the application through `bridge.js`: one
`sandbox-request` window event (heard in `assets/application.js`) whose
listener takes each request at once and settles a promise when it is done
(the setup window open, the loadout read, the loadout set and the arena
entered, an arena entered). Nothing waits a guessed time.

**Apply & restart**, the editor's one primary action, restarts the run with
the scenario (the application's own restart; when the boss was switched on
or off, the application enters the arena again, because the scene is chosen
as a visit starts). Every change is kept at once as the
active scenario (localStorage), so a reload keeps it; the fight on screen
only changes on a restart. The scene follows the scenario of the run, not
the editor's: the encounter notes it as it resets (`visit.js`), and should a
run start that wants the other scene (a replay or a restart with the boss
set the other way), the page reloads into it.

Every run waits: nothing moves until **Start encounter** at the top of the
screen, which then becomes **Pause** / **Resume**. The application's tick
loop asks the encounter (`isPaused`, a seam in `assets/Grid.js`); the engine
never does, so replays, rebuilds and the determinism harness are untouched.

After Start the sandbox counts down itself (`options.countdownTicks`, 3 by
default; a scenario's JSON may set 0 to 10, the editor does not show it): the run ticks, so the player can walk, pray,
switch gear and drop things, while the scenario's monsters neither move nor
act and nobody can be attacked (`targetableFromTick`) until the count ends;
the number shows in the middle of the screen. The encounter tells the
application with `ownsCountdown()`, and the application's own start-of-fight
countdown, which would hold every tick, is left out (`assets/Grid.js`). With
the arena's boss the application's countdown holds the run as before, since
the boss's own clock starts at once.

## Obstacles

`obstacles` in a scenario are boulders, one tile each, at most 60
(`obstacles.js`). Each is drawn as Zebak's boulder (NPC 11737, whose model
the cache list now holds: `tools/assets/cache-groups.json`), never acts,
cannot be attacked, and its tile is flagged in the arena's collision as the
Inferno's pillars are (an object that also stops projectiles), through
`refineArenaConfig`, on the host's arena too. The player walks around them;
a monster whose straight walk a boulder blocks stands still behind it (the
player's safespot, as in the monsters' own fights); ranged and magic
attacks need a line past them.

## The arena's boss

Step 1 has "Fight this arena's boss with all its mechanics" in the arenas
that have one (`hostKind` in `arenas.js`): Sol Heredit's arena, Yama's room,
Zebak's room, Vardorvis' clearing, both rooms of the Doom of Mokhaiotl,
Duke Sucellus' asylum, the Leviathan's Scar, Araxxor's lair, the Maggot
King's lair, the Corrupted Hunllef's room, the Alchemical Hydra's chamber,
Phosani's dream, Scurrius' lair, Bandos' Stronghold (General Graardor and
his sergeants; its floor is plane 2 of its square, `floorLevel`), the Mad
Angel's nave, Vorkath's crater, Zulrah's shrine, the Archive Guardian's
chamber and Ezekiel's hall (the Leviathan's bridge, the Hunllef's floor and the
dream's plane 3 are the arena's own, `arenaConfig`, and Duke's ice is added
to the map's, `refineArena`, with or without the boss).
The scenario's `options.bossMechanics` then makes the arena's own encounter
the sandbox's host (`encounter.js`): it is made by its own factory and runs
inside the sandbox with everything it has (attacks, phases, hazards, adds,
its engine rules, its debug actions and boss hitpoint controls in the
Practice panel), and its scene is the one the fight has
(`presentationOf(kind)`, a seam in `assets/rendering.js`, reaches the scenes
that live in the bundle). The scenario's monsters fight beside it. The run is won when the host's
fight is won and the scenario's monsters are beaten.

In "ffa" the host's NPCs are one team: their own ("boss"), or the one
`options.bossTeam` names (step 1, "Boss team"; `player` to fight for the
player, who then cannot attack it). The boss shows on step 2's map where its fight puts it
(the snapshot's `sandbox.bosses`), dashed: it cannot be moved, and a right
click gives it the next team. With the boss on and no tile of the
scenario's own, the blue **P** is where the host puts the player (the
snapshot's `sandbox.hostStart`), which may not be the arena's start (the
Leviathan's, Yama's drawn at random). The boss fights the nearest enemy, a
monster or the player, with its own mechanics: each of the host's hooks that
acts is handed a world whose player is that enemy (`hostContext`), seen with
a player's fields in neutral and as the tile of its body nearest the boss
(`playerView`), and the host's NPCs that aimed at the player aim at it
(`aimHost`); its attacks are rolled with the
enemy's own stats, and what would land on the player's tile lands on it as a
hit of the boss (`strikeFocus`). With no enemy left it rests. Duke Sucellus
and Vardorvis, who wait for the player in their fights, start at once
(`wakeBoss`). The host's boss is its NPC of the role "boss" even while it
cannot be attacked (the Nightmare in her blast),
so that its fight goes on meanwhile (`hostBoss`). Three more of an arena's
fields make its fight one the monsters can win (`arenas.js`):
`hostHealers`, the host's NPCs that heal its boss (the Maggot King's
larvae, the Doom's larvae, Yama's void flares, the Nightmare's parasites),
which every enemy of the boss goes for first (below);
`hostRulesForMonsters`, a monster's hit on the host's NPCs taken by the
host's own rule for the player's hits as it lands (`deferToHost`,
`landHostHits`: the Nightmare's shield and totems, the Hydra's shield); and
`hostObjectives`, what the fight must be won through while the boss cannot
be hurt (the Nightmare's totems not yet charged), which the monsters go for
(`nearestObjective`). A host's attack on a monster that prays against its
style (the Corrupted Hunllef) does nothing, as the monsters' own do
(`prayedAgainst`). The host's boss is then one of the teams for the victory, and
the host may not take away the scenario's own NPCs (the Doom clears his room
as he dies). "Two Suns" is the real Sol
Heredit and a second one of the sandbox's.

One host per arena, where its fight puts it: a boss's mechanics are written
for its own room and its own actor ids, so a second copy of a boss, or a
boss in another arena, is the sandbox's plain version (below). The host's
intro is left out (the sandbox's Start replaces it).

## Modes

- **versus** ("All against you"): every NPC attacks the player. Won when all are dead.
- **ffa** ("Free for all"): every NPC attacks its nearest enemy: the NPCs of
  other teams (an NPC without a team is a team of its own) and, unless
  "Monsters may attack the player" is off, the player. NPCs of the team
  `player` fight on the player's side. An NPC that is hit turns on its
  attacker if that is an enemy. Before all of that, an NPC goes for the
  nearest enemy that heals one of its enemies, as soon as one comes, and
  stays on it while it heals (`selectTarget`, `healerOf`): Jad's and Zuk's
  healers while they heal, the Maggot King's larvae while he lives, and the
  host's healers (above); the host's boss does the same. Won when the player's side is the last
  standing; with the player left out, when one team of NPCs is left. The top
  bar names the winner: the snapshot's `sandbox.winner`, which every
  snapshot of the sandbox carries, a host's included.

NPC-on-NPC attacks are the engine's own (the Inferno's nibblers hit its
pillars the same way): `rollNpcAttack` rolls them with the monster table's
stats of both sides, and the hits land through the combat system as any
other.

## Limitations

- Every monster placed from the catalog has one behaviour (`brawler.js`):
  walk to the target, attack with
  whichever of its attacks reaches, wait its attack speed. A boss's full
  mechanics are those of the arena's host only (above). What the monsters do
  besides, from their own fights (`inferno/sandbox.js` and the rest name the
  numbers): below half his hitpoints JalTok-Jad calls five healers
  (`summons`), who walk to him and heal him 10 every 4 ticks until something
  hits them (`supports`); his melee comes every 4 ticks. TzKal-Zuk calls Jad
  (with three healers) below 40 % and his four healers below 20 %, who heal
  him 15 to 24 from where they stand and throw sparks at whoever hits them.
  The healers of its enemies are what a monster goes for first (Modes,
  above). Its walk is the straight one of its own fight; where the room
  (a wall, a tree, a pillar of the map) or other monsters block it, it
  follows the route search round them until its target is in reach
  (`walkTo`, `routeAround`), so that no monster that walks is held by the
  arena; a boulder of the scenario's in its way still holds it. The blob attacks with a style the player's prayer does not cover
  (`readsPrayer`) and splits into its three children as it dies
  (`splitsInto`); the mager, one attack in ten, brings back a dead monster
  of its side at half its hitpoints (`revives`); the meleer digs when it has
  not attacked for 20 ticks and comes up beside its target (`digs`);
  Vardorvis heals half of what his hits deal (`healsFromDamage`), with a
  heal hitsplat. A boss from the
  catalog keeps its look and the shape of its attacks: JalTok-Jad winds up
  for three ticks and throws his three-part magic or his ranged boulder (the
  style to pray against shows in the animation, but he picks it at random),
  TzKal-Zuk does not move, the Doom throws his orbs, the jaguar claws three
  times at once (each hit with its hitsplat: `hits` in `catalog.js`). The
  Colosseum's monsters do what they do in its waves (`colosseum/sandbox.js`
  holds their numbers, from `colosseum/*.js`): the manticore chooses the
  order of its orbs once, charges for 10 ticks with the charge animation 6
  ticks before it throws and the three orbs appearing over it 5, 4 and 3
  ticks before, at 300, 400 and 500 high and in the order it will throw
  them, then throws one a tick, each drawing its impact on a target that
  does not pray against it (`chargedVolley`); every fifth attack of the
  javelin colossus is a javelin thrown high that comes down on the tile its
  target stood on 6 ticks later, 0 to 40 that no prayer stops
  (`everyNth` and a `special`); out of reach of its target the minotaur
  heals one of its side below 75 % within 7 tiles in sight, to full
  (`heal`). Their modifiers (Mantimayhem, Red Flag) and the manticores
  copying each other's order are their fight's only. Sol Heredit's
  regular attack is his own fight's (`solGroundAttack` in
  `sol-heredit/sandbox.js`, a `special` that `brawler.js` starts and
  `encounter.js` lands and draws, with `buildGroundAttackArea`): a spear or
  a shield at even odds, the first a spear, the variant alternating; the
  tiles from where he and his target stand three ticks after the telegraph,
  the stomp going out from his centre, the larger of two rolls of 0 to 44
  that no prayer stops, 7 or 6 ticks between attacks. His triple attack,
  grapple and phases, Yama's fireballs or Vardorvis' axes come only with
  the host.
- The bosses of the newer fights are in the catalog too, with what of
  theirs does not need their room (each encounter's `sandbox.js` names the
  numbers and what is left out):
  - The Leviathan, Duke Sucellus and Zebak never move (`immobile`), wherever
    they are placed. The Leviathan throws its orbs (magic, ranged, and
    every third one melee) and bites beside it. Duke slams beside him and
    casts, faster once enraged. Zebak bites and spits, and enrages below a
    quarter (`enrage`: faster, NPC 11732). His tail comes along as a second
    body that plays his clips (`companion`, `bodies.js`).
  - Araxxor walks, bites, shoots and casts, and enrages below a quarter.
    Every 42 ticks an araxyte comes beside him, nine in all, in the order
    acidic, mirrorback, ruptura (`spawnsEvery`). The Mirrorback throws back
    half of a melee hit (`recoils`). The Ruptura walks up and blows up two
    ticks later: 64 to an NPC beside it, 80 under it, less further away
    (`explodes`).
  - The Maggot King spits ranged and magic from afar and slams beside him.
    Every sixth attack is a screech (`screech`): it hurts a player who prays
    against a style, and below 85 % of his hitpoints a larva comes. A larva
    leeches its target, one more each attack while the target stays put
    (up to 10), and the King heals as much (`leech`).
  - The Corrupted Hunllef walks and keeps to one style for four attacks,
    then switches with its cue (`rotation`). It prays against one style,
    its form showing which: hits of that style, the player's or a
    monster's, do nothing, and six of another make it pray against that one
    (`protects`). Every 56 ticks it calls 2 to 4 tornadoes by the third of
    its hitpoints. They chase its target for 20 ticks and hurt 15 to 30 a
    tick to whoever of its enemies they stand on (`tornadoes`,
    `bodies.js`). The floor's tiles are its room's only.
  - The Alchemical Hydra walks, attacks from 10 tiles, three of a style then
    the other with its heads' sway (`rotation`), and takes its next form
    below three quarters, half and a quarter of its hitpoints (`forms`:
    electric, flame, enraged, each with its max hits; the enraged one every
    4 ticks, switching every attack).
  - Phosani's Nightmare walks, casts and shoots from afar and claws beside
    her, every 6 ticks, and takes her next form as her hitpoints fall a
    third at a time (`forms`).
  - Scurrius bites, casts and shoots; his giant rats bite. His food piles,
    rubble and calls are his lair's.
  - General Graardor punches and, from beside his target only, throws his
    shockwave; Strongstack fights in melee, Steelwill casts and Grimspike
    shoots across 16 tiles. The stronghold's doors and altar are his room's.
  - The Mad Angel walks and swings; every fourth attack is her smite, from
    afar too (`everyNth`; she walks to the reach of her swing, not of the
    smite: `getApproachRange`). Her blast, sweeps and enrage are her nave's.
  - Vorkath never moves (`immobile`); she bites beside her and shoots and
    casts from afar. Her zombified spawn walks up and explodes beside its
    target (`explodes`). Her breaths of dragonfire, fireball, acid and icy
    breath read the player's shield, potion and prayer: her crater's only.
  - Zulrah never moves; five attacks a form, then she dives into the next
    (`rotation` with `npcTypeIds`): green, ranged; red, the tail slam from
    where she stands; blue, magic. Her snakelings come by the clock
    (`spawnsEvery`). Her spots, rotations, clouds and venom are her shrine's.
  - The Archive Guardian flies after its target, throws rocks and slams;
    enraged below a third it fires its Hyper Beam every other attack
    (`enragedOnly`). Its shield, fall, vines, mushrooms and batteries are its
    chamber's. Ezekiel walks, cleaves and casts, faster in his last phase;
    his swords, Star Explosion and lightning are his hall's. Neither is in
    the monster table: their entries carry their fights' stats
    (`formulaStats`, `hitpoints`).
  A monster's form change is drawn as the new NPC in every scene of the
  sandbox (`redrawingForms`, `presentation.js`). The Maggot King's screech
  hurts a monster with an overhead prayer (the Hunllef) as it hurts a
  praying player.
  What is left out is what needs the room: the Leviathan's rocks, lightning
  and smoke, Duke's gaze and gas, Zebak's roar, waves and acid, Araxxor's
  eggs and acid, the Maggot King's bile and carrion, the Hunllef's floor,
  the Hydra's vents, poison, lightning and fire, and the Nightmare's shield,
  totems, specials and sleepwalkers. `docs/SANDBOX-BOSSES.md` lists every
  boss's mechanics and where each is available.
- In a free-for-all a host boss's mechanics are aimed at one enemy at a
  time; its specials that strike the whole room (Sol's, Yama's) strike only
  that one.
- The catalog is the monsters whose models and sequences the trimmed cache
  already holds and whose stats are in the monster table
  (`client/data/monsters.js`). Its bosses: Sol Heredit, Yama, Vardorvis, the
  Doom of Mokhaiotl, JalTok-Jad, TzKal-Zuk, the Leviathan, Duke Sucellus,
  Zebak, Araxxor, the Maggot King, the Corrupted Hunllef, the Alchemical
  Hydra, Phosani's Nightmare, Scurrius, General Graardor (and his three
  sergeants), the Mad Angel, Vorkath (and her zombified spawn), Zulrah (and
  her snakelings), the Archive Guardian and Ezekiel. The Doom's
  larvae are left out (not in the table). A monster's numbers that are not the table's
  are named with their source in its encounter's `sandbox.js`; several are
  "inferred".
- What an attack looks like is announced as an "inferno_visual" event
  (the default scene) and a "colosseum_visual" one (Sol Heredit's and
  Yama's scenes, which the hosts draw with; Yama's plays them, with their
  projectiles and graphics, since a seam in `assets/rendering.js`). Both
  scenes also load the spot animations of the sandbox's render config.
- The open arena (`open`, `openArena.js`) is 50 x 50 tiles of one floor
  inside a wall, and nothing else: the middle of map square 25,96, which is
  one textured floor at one height with no map object at all, and the Tombs
  of Amascut's sandstone wall (loc 44999) drawn around it by the scene
  (`sceneObjects`). Its square and the three around it that exist are in
  `tools/assets/cache-groups/sandbox.json`; the scene loads the squares
  around an arena for its terrain.
- Arenas: the lobby is left out (its floor and walls are drawn by its own
  scene in `rendering.js`). The Inferno's has no pillars.
- Yama from the catalog shows the effect on his target but no projectile
  (his own are drawn by his scene from his fight's events).
- Single player. The site's lobby presence ends as the player leaves the
  lobby (`client/net/lobbyLink.js`), and the sandbox's scenes draw no other
  players. The server's party and lockstep (`client/net/protocol.js`) serve
  Yama duo only for now: a scenario does not fit the seeds of `ls_ready`,
  and the modes and most hosts see one player
  (`docs/SANDBOX-INTEGRATION.md`, Multiplayer).
- The share code goes in the address (`#sbx=`); there is no server. A
  scenario of 40 monsters makes a code of about 800 characters.

## New encounters' monsters

Each encounter keeps its monsters' catalog entries in its own
`client/encounters/<encounter>/sandbox.js` (the Inferno, the Colosseum, Sol
Heredit, Vardorvis, the Doom, Yama, the Leviathan, Duke Sucellus, Zebak in
`tombs-of-amascut/`, Araxxor, the Maggot King, the Corrupted Hunllef, the Alchemical Hydra, Phosani's Nightmare, Scurrius, General Graardor, the Mad Angel, Vorkath, Zulrah, the Archive Guardian, Ezekiel), beside the ids, sequences and
projectiles they copy; `catalog.js` gathers them.

`test/test-sandbox-catalog.mjs` (part of `npm test`) keeps the catalog in
step with the encounters. It reads the render config of every presentation
and fails for each NPC an encounter draws that has stats in the monster
table and an attack clip, and that the catalog neither holds nor excludes
(`sandboxCatalogExclusions` in `catalog.js`, each with its reason); the
message lists every NPC found and where it stands
(`tools/sandbox/discover.mjs`). So a new encounter's monsters reach the
sandbox with the pull request that adds them: an entry in its
`sandbox.js`, or a reason to leave one out (a form another entry turns
into, a boss asleep). The same test fights every entry: it
must have stats, its clips, be loaded by the scene with every spot
animation its attacks use, and attack the player within 40 ticks.

The determinism harness has a scenario per entry (`sandbox/catalog/<id>`):
a new one needs its digests recorded
(`node tools/determinism/harness.mjs --update --only sandbox/catalog/`).

## Format

`scenario.js` holds the format, version 1, with its full description at the
top. In short:

```json
{
  "format": "openscim-sandbox",
  "version": 1,
  "meta": { "name": "Two Suns", "author": "OpenScim", "description": "..." },
  "arena": "sol_heredit",
  "mode": "versus",
  "options": { "playerStart": null, "ffaIncludesPlayer": true, "bossMechanics": true, "countdownTicks": 3 },
  "obstacles": [[30, 33], [31, 33], [32, 33]],
  "gear": {
    "name": "Max melee",
    "equipment": { "weapon": 26219, "shield": 22322, "head": 26382 },
    "inventory": [{ "id": 13652 }, { "id": 6685 }, null],
    "supplies": {}
  },
  "npcs": [
    { "id": "sol-west", "npc": "sol_heredit", "position": [27, 36] },
    { "id": "sol-east", "npc": "sol_heredit", "position": [34, 36], "hp": 750, "team": "red" }
  ]
}
```

`normalizeScenario` checks every value and is where a later version would
read an older one. Arena ids are in `arenas.js`, NPC ids in `catalog.js`;
neither may be renamed once shared. `gear.supplies` keeps only what the
application reads of a loadout's supplies (ammunition, quiver, rune pouch,
blowpipe, spell, spellbook), parsed as `engine/supplies.js` parses them. A
scenario NPC whose id is a host NPC's is renamed (`yama-2`), not left out.

A share code is `OSB1.` and the deflated JSON (pako, `deflateRaw`) in
base64url. The largest scenario is about 13 KB of JSON and 1,200 characters
of code; a code over 16K characters is refused before it is decoded, and its
JSON is not inflated past 64 KB, so that a crafted code cannot exhaust the
tab. The import box goes by the first character: `{` is JSON, `OSB` a code,
anything else is searched for a `#sbx=` link.

Opening a `#sbx=` link shows what it holds (name, author, arena, monsters)
and asks before it replaces the player's scenario, and again before its gear
replaces their loadout and restarts the run. The code leaves the address in
every case, and one that cannot be read says why. Saved scenarios this
client cannot read (from a newer version, or naming a renamed catalog id)
are not listed but are kept as they were.

Sharing through a server later needs no change of the format: store the JSON
or the code, and open `/sandbox/<arena>#sbx=<code>`.

## Determinism and replays

The scenario is part of the encounter's seeds (`getSeeds()` returns
`{ encounterSeed, scenario }`): a replay and a restart with the same seeds
play the scenario they were recorded with, whatever the editor holds later.
The editor's scenario is read only when a run starts without seeds. Target
choice is deterministic (last attacker, current target, nearest); the one
random choice, between attacks that reach, draws from the encounter's
seeded generator.

`tools/determinism/scenarios/sandbox.mjs` runs both modes, each host with
two of the sandbox's monsters, and each example.
`test/test-sandbox-scenario.mjs` checks the format, the codes and the
examples; `test/test-sandbox-examples.mjs` that each example, and each
scenario of the library, stands on walkable tiles, clear of the others, of
the host's NPCs and of the player. `test/test-sandbox-wiring.mjs` fails when
the engine calls a hook of an encounter that the sandbox neither implements
nor hands its host (`sandboxHostHooks` in `encounter.js`), and when
`engine/encounterKinds.js` does not list the arenas of `arenas.js`.

## The examples

Two for every arena, one against the player ("versus") and one free-for-all
("ffa"), each built round the arena's main boss and each with its gear (max
ranged, melee or magic): in an arena with a host, the host with all its
mechanics (`options.bossMechanics`); else the catalog's boss of that room
(Sol Heredit in the Colosseum, TzKal-Zuk in the Inferno, Phosani's
Nightmare in the open arena, Zebak in the nexus). The free-for-alls are
puzzles: the boss against monsters of other teams, often with allies of
the player's (they go for the boss's healers first) or rivals to turn on
each other. Step 1 shows those of the mode chosen, this arena's first.

One more, the challenge **Sol and Jad**: Sol Heredit's arena with only Sol
Heredit (the host) and one JalTok-Jad, in the Colosseum's best gear (its
"Max" preset, `EQUIPMENT_PRESETS.colosseum.max`, as the sandbox's presets
offer it).

`test/test-sandbox-scenario.mjs` holds the rules (two per arena, the host in
every example of a host's arena, the challenge as said);
`test/test-sandbox-examples.mjs` places each on its arena; the harness runs
each for a few ticks (`sandbox/example/<key>`). The harness's own sandbox
scenarios (`ffa-spectator`, `ffa-allies`, `obstacles`) are written in
`tools/determinism/scenarios/sandbox.mjs`, no longer examples.

## The library

`client/encounters/sandbox/scenarios/` holds scenarios that players submit
by pull request: one JSON file each, as the editor's "Export .json" writes
it, under a short name of its own, listed in that directory's `index.js`.
The editor offers them as the Library, next to the examples.
`test/test-sandbox-examples.mjs` checks that every file is listed and reads,
and places each as it places the examples. Share codes stay for casual
sharing; the library is reviewed, permanent and one click away.

## Files

| File | Contents |
|---|---|
| `arenas.js` | the arenas: map square, collision, start tile, camera; the variant kind of each |
| `openArena.js` | the open arena: its 50 x 50 floor and its wall |
| `catalog.js` | the monsters, gathered from each encounter's `sandbox.js`, and the exclusions |
| `scenario.js` | the format: `normalizeScenario`, JSON, share codes |
| `examples.js` | the examples, two per arena and Sol and Jad, and their gear |
| `obstacles.js` | the boulders: their NPC, their collision |
| `brawler.js` | the NPC definition every sandbox NPC has |
| `bodies.js` | what a monster brings along: a second body (Zebak's tail) and the Corrupted Hunllef's tornadoes |
| `encounter.js` | `SandboxEncounter`, the modes, the definition with its variants |
| `activeScenario.js` | the scenario the next run starts with (localStorage, `#sbx=` links) |
| `storage.js` | the saved scenarios (localStorage) |
| `presentation.js` | one presentation per arena; brings the editor in step every frame |
| `editor.js` | the editor panel, Start / Pause and the run's result |
| `bridge.js` | the editor's requests to the application, as promises |
| `scenarios/` | the library: one JSON scenario per file, and its `index.js` |
| `clock.js` | whether the run may tick: waiting for Start, running, paused |
| `visit.js` | whether a visit fights the host (and draws its scene) |
| `gateway.js` | the gateway in the lobby (`client/lobby/gateways.js` lists it) |

What needed `client/assets/`, each a few lines: the tick loop asks
`encounter.isPaused()` (`Grid.js`); `routeVariants` (variants with a route
and presets that the menus do not list) and the sandbox's presets, every
fight's, the way in from the menus and the gateway (`sandboxEntryKind`),
the victory screen's Sandbox editor button, and the `sandbox-request`
listener of `bridge.js` (`application.js`);
`presentationOf(kind)` handed to the presentations written in modules, and
Yama's scene playing other NPCs' "colosseum_visual" animations, projectiles
and graphics, cleared on a replay jump, a despawn and when the scene goes
(`rendering.js`).
