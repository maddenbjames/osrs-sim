// Ocellus's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md,
// section 5, `audio`). The layers of all encounters hear every event: a rule
// answers `pass` to what is not its own.
//
// OBS (REC): the recording of encounter.js. His other sounds come with his
// animations (their frames' sounds, which the scene plays from the cache: his
// gathering's 12499 and 12501, his slam's 12503, 12509 and 12510, his charge's,
// teleport's, release's and breaking's). Here are those the game sends of its
// own: his two attacks' (to the player), a crack's telegraph (to the player) and
// its strike (on the tile beside him where it ends), the room's middle before each
// of the Blade's discharges, the Void Spin's rubble on its tiles, and each
// censer's (to the player).
//
// Nine of his animations' sounds are Vorbis recordings in the cache: his
// breaking's second (12819), his second form's coming (14837: 12825), "This...
// is enough..." (14878: 12814) and its graphic on the room's middle (4280: 12832),
// his charge before he destroys a quadrant (12837, OBS (REC): every 2 ticks
// of it), and four of his fourth phase's (12812, 12813, 12815, 12826). They are
// in his cache groups, and client/audio/vorbis.js decodes them.
const toPlayer = (id, delayCycles = 0) => ({ id, delayCycles, channel: "sfx" });
const onTile = (id, range, delayCycles = 0) => (position) => ({ id, delayCycles, range, position: [...position], channel: "area" });

// OBS (REC, 246 strikes and 192 telegraphs in 6 raids): each sound is one of two, about half each, with no pattern
// in the crack's direction or turn; inferred: chosen by the crack's tile and tick, which keeps the fight's own
// random draws as they are.
const either = ([a, b], { tile: [x, y], tick }) => ((x + y + tick) % 2 === 0 ? a : b);
const strikeSounds = [12512, 12513]; // OBS (REC): range 20, by him
const telegraphSounds = [12514, 12515]; // OBS (REC): to the player
// OBS (REC, 6 of 6): on the room's middle the tick before each of the Blade's discharges, 4428 (range 15) and a tick
// later 444 (range 10).
const dischargeSounds = [4428, 444];
// OBS (REC, 6 raids): on each tile the Void Spin's rubble falls on, with its graphic (range 1).
const rubbleSound = 12619;
// OBS (REC, 20 uses in 6 raids, each with its message): to the player a tick after a censer's use.
const censerSounds = { bandos: 2538, armadyl: 2401, ancient: 9315, saradomin: 166 };
// OBS (REC, 73 void bombs): on a bomb's tile a tick after it comes, and with its death (range 7; bombs.js).
const bombSounds = { spawn: 12643, death: 12640 };

// His death's graphic 4274 (CACHE: its sequence 14939, a skeletal one, which the scene does not play, so its frames'
// sounds are sent here): each sound's frame, a cycle a frame. OBS (REC, 3 raids): heard 7, 8, 10 and 11 ticks into
// his death (range 31, by him).
const deathSounds = [[201, 12815], [213, 12492], [225, 12491], [233, 12495], [283, 12494], [297, 12493], [315, 12812], [325, 12813]];

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });

export const ocellusAudio = {
  layerName: "ocellus",
  rules: {
    // OBS (REC): the orange attack, 12519 and 12520 30 cycles later; the blue, 12516 and 12518 30 later.
    ocellus_magic: {
      preloadIds: [12519, 12520],
      resolve: () => play([toPlayer(12519), toPlayer(12520, 30)]),
    },
    ocellus_ranged: {
      preloadIds: [12516, 12518],
      resolve: () => play([toPlayer(12516), toPlayer(12518, 30)]),
    },
    // OBS (REC): as the telegraph shows (60 cycles on in a quadrant).
    ocellus_crack_telegraph: {
      preloadIds: telegraphSounds,
      resolve: (event) => play([toPlayer(either(telegraphSounds, event), event.delayCycles)]),
    },
    ocellus_crack: {
      preloadIds: strikeSounds,
      resolve: (event) => play([onTile(either(strikeSounds, event), 20)(event.tile)]),
    },
    ocellus_blade_discharge: {
      preloadIds: dischargeSounds,
      resolve: (event) => play([onTile(dischargeSounds[0], 15)(event.tile), onTile(dischargeSounds[1], 10, 30)(event.tile)]),
    },
    ocellus_rubble: {
      preloadIds: [rubbleSound],
      resolve: (event) => play([onTile(rubbleSound, 1)(event.tile)]),
    },
    ocellus_bomb: {
      preloadIds: Object.values(bombSounds),
      resolve: (event) => play(bombSounds[event.sound] === undefined ? [] : [onTile(bombSounds[event.sound], 7)(event.tile)]),
    },
    ocellus_death: {
      preloadIds: deathSounds.map(([, id]) => id),
      resolve: (event) => play(deathSounds.map(([frame, id]) => onTile(id, 31, frame)(event.tile))),
    },
    ocellus_censer: {
      preloadIds: Object.values(censerSounds),
      resolve: (event) => play(censerSounds[event.god] === undefined ? [] : [toPlayer(censerSounds[event.god])]),
    },
  },
};
