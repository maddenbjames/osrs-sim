// The sounds of the fight that are in no animation. The game's server sends
// each of them, so here they are rules, keyed by the type of a tick event
// (docs/ADDING-AN-ENCOUNTER.md, section 5, `audio`). The layers of all
// encounters hear every event: a rule answers `pass` to what is not its own.
//
// OBS: the ids, delays and ranges are in encounter.js (hunllefSoundIds), from
// the two recorded kills.
import { bossId, hunllefSoundIds } from "./encounter.js";

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });
// What the encounter attaches to its visual events: { id, delayCycles?, range?, position? },
// a sound on a tile when it has a position.
const sound = ({ id, delayCycles = 0, range, position }) =>
  position ? { id, delayCycles, range: range ?? 1, position: [...position], channel: "area" } : { id, delayCycles, channel: "sfx" };
const all = Object.values(hunllefSoundIds).flatMap((entry) => (typeof entry === "number" ? [entry] : Object.values(entry)));

export const corruptedHunllefAudio = {
  layerName: "corrupted_hunllef",
  rules: {
    inferno_visual: {
      preloadIds: [...new Set(all.filter((id) => id !== hunllefSoundIds.hurt))],
      resolve: ({ hunllefSounds }) => play((hunllefSounds ?? []).map(sound)),
    },
    hit_applied: {
      // OBS: 165 of 165 hitsplats on it; a splash of a spell makes none.
      preloadIds: [hunllefSoundIds.hurt],
      resolve: ({ targetId, attackKind, accurate }) => play(targetId === bossId
        && !(accurate === false && String(attackKind ?? "").startsWith("magic")) ? [{ id: hunllefSoundIds.hurt, delayCycles: 0, channel: "sfx" }] : []),
    },
  },
};
