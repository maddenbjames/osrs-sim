// The Archive Guardian's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md,
// section 5, `audio`). The layers of all encounters hear every event: a rule
// answers `pass` to what is not its own.
//
// OBS (REC): the recording of encounter.js. Its other sounds come with its
// animations and its vines' (their frames' sounds, which the scene plays from
// the cache). Here are the two the game sends on a tile of their own: a
// mushroom's burst, and a vine's growing out of the floor.
//
// Nine of its frames' sounds (12729 and 12730 of its rocks, 12741 of its
// mushrooms, 12737 and 12739 of its waking, 12742 and 12743 of its chase, 12744
// and 12745 of its death) are Vorbis recordings in the cache, not synthesizer
// instructions; they are in its cache groups, and are heard once
// client/audio/soundEffects.js decodes Vorbis (realkadera/OpenScim#227).
const onTile = (id, range, delayCycles = 0) => (position) => ({ id, delayCycles, range, position: [...position], channel: "area" });

const burstSound = onTile(12175, 2, 12); // OBS (REC, 137 bursts): on its tile, range 2, 12 cycles after it bursts
const vineSound = onTile(12218, 4); // OBS (REC, 563 vines): on its tile, range 4, as it grows

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });

export const archiveGuardianAudio = {
  layerName: "archive_guardian",
  rules: {
    archive_guardian_burst: {
      preloadIds: [12175],
      resolve: (event) => play([burstSound(event.tile)]),
    },
    archive_guardian_vine: {
      preloadIds: [12218],
      resolve: (event) => play([vineSound(event.tile)]),
    },
  },
};
