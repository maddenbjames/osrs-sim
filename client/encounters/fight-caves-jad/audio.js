// TzTok-Jad's sounds that the server sends (none is in an animation's frames):
// rules keyed by the type of a tick event (docs/ADDING-AN-ENCOUNTER.md,
// section 5, `audio`). They answer his own attacks' kinds alone (jad.js), as
// every encounter's layer hears every event.
//
// OBS (Roe, jad.md 2): the magic animation's sound as it starts (49 of 49), the
// fireball's as it leaves (48 of 49), the rocks' as they fall on the player's
// tile (52 of 54), the melee's with it (3 of 3).
import { soundIds } from "./ids.js";

const toPlayer = (id) => ({ id, channel: "sfx" });
const attackSounds = {
  fight_caves_jad_magic_windup: toPlayer(soundIds.magicWindup),
  fight_caves_jad_magic: toPlayer(soundIds.magicRelease),
  fight_caves_jad_range: toPlayer(soundIds.rangeRelease),
  fight_caves_jad_melee: toPlayer(soundIds.melee),
};

export const fightCavesJadAudio = {
  layerName: "fight-caves-jad",
  rules: {
    zuk_attack: {
      preloadIds: Object.values(attackSounds).map(({ id }) => id),
      resolve: ({ attack }) => (Object.hasOwn(attackSounds, attack) ? { kind: "play", sound: [attackSounds[attack]] } : { kind: "pass" }),
    },
  },
};
