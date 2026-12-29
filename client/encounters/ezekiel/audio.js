// Ezekiel's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md,
// section 5, `audio`). The layers of all encounters hear every event: a rule
// answers `pass` to what is not its own.
//
// OBS (REC): the recordings of encounter.js. His cleave's, his special's, his
// enrage's and his death's sounds come with their animations (their frames'
// sounds, which the scene plays from the cache). Here are those the game sends on
// a tile of their own: his special's call, the stun of a sword's strike, the V's
// coming, and the lightning, each sword's as it is lit and each bolt's.
const onTile = (id, range, delayCycles = 0) => (position) => ({ id, delayCycles, range, position: [...position], channel: "area" });

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });
const litSounds = { left: 12413, tip: 12417, right: 12423 }; // OBS (REC, 32 bursts): on each sword as it is lit
// OBS (REC, 75 dodges): the recorder's own, the frames' sounds of the dodge's animation (heard here, since the player's
// are not played from the cache): 14705's 11867, 11868 and 11869 1, 9 and 19 cycles on (47 of 47); 14706's 11870 1 on
// (28 of 28).
const dodgeSounds = { 14705: [[11867, 1], [11868, 9], [11869, 19]], 14706: [[11870, 1]] };

export const ezekielAudio = {
  layerName: "ezekiel",
  rules: {
    // OBS (REC, 18 of 18): on his middle, range 31: 12454, then 12441 90 and 150 cycles on.
    ezekiel_special: {
      preloadIds: [12454, 12441],
      resolve: (event) => play([onTile(12454, 31)(event.tile), onTile(12441, 31, 90)(event.tile), onTile(12441, 31, 150)(event.tile)]),
    },
    // OBS (REC, 17 of 17): as a sword strikes him, 7115 (range 10) and 12455 (range 20) on him.
    ezekiel_stunned: {
      preloadIds: [7115, 12455],
      resolve: (event) => play([onTile(7115, 10)(event.tile), onTile(12455, 20)(event.tile)]),
    },
    // OBS (REC, 33 flights): as swords fly, one of 12458 to 12461 (range 10) on his middle, once that tick.
    ezekiel_sword: {
      preloadIds: [12458, 12459, 12460, 12461],
      resolve: (event) => play([onTile(12458 + (event.variant ?? 2), 10)(event.tile)]),
    },
    // OBS (REC, 8 of 17 stuns): 12398 (range 10) on him a tick after "Agh!", as the sword's strike lands.
    ezekiel_struck: {
      preloadIds: [12398],
      resolve: (event) => play([onTile(12398, 10)(event.tile)]),
    },
    ezekiel_dodge: {
      preloadIds: [11867, 11868, 11869, 11870],
      resolve: (event) => play((dodgeSounds[event.seqId] ?? []).map(([id, delayCycles]) => ({ id, delayCycles, channel: "sfx" }))),
    },
    // OBS (REC, 4 of 4): 12400 three times (range 15) on his middle as the V comes.
    ezekiel_vee: {
      preloadIds: [12400],
      resolve: (event) => play([0, 1, 2].map(() => onTile(12400, 15)(event.tile))),
    },
    // OBS (REC, 32 bursts): each struck sword's sound, 30 cycles a bolt; 12407 on the middle 120, 150 and 180 cycles on
    // (the bolts); 12416 on him 225 on. Range 15.
    ezekiel_lightning: {
      preloadIds: [12413, 12417, 12423, 12407, 12416],
      resolve: (event) => {
        const sounds = [];
        event.unstruck.forEach((spared, slot) => {
          for (const part of ["tip", "left", "right"]) if (part !== spared) sounds.push(onTile(litSounds[part], 15, slot * 30)(event.swords[part]));
          sounds.push(onTile(12407, 15, 120 + slot * 30)(event.middle));
        });
        sounds.push(onTile(12416, 15, 225)(event.boss));
        return play(sounds);
      },
    },
  },
};
