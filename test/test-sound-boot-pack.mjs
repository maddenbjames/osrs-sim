// A sound effect asked for while the game runs on a boot pack (CacheManager.bootFromPack), before the whole cache has
// followed: soundEffectResponse answers 503, which the audio engine asks again after, not 404, which it keeps as a
// failure for the life of the page. An effect the whole cache has no reason to bring is still 404. Neither waits for
// the whole cache: the loading screen waits on the sound preload.
import assert from "node:assert/strict";
import { soundEffectResponse } from "../client/audio/soundEffects.js";

// A cache manager as far as soundEffectResponse reads one: loaded, its index 4 empty, the whole cache not yet in.
const bootPackCache = (awaits) => ({
  subscribe(callback) {
    callback({ state: "LOADED" });
    return () => {};
  },
  cacheSystem: { getIndex: () => ({ getFile: () => null }) },
  hydration: new Promise(() => {}), // never settles: nothing may wait for it
  awaitsWholeCache: (index, group) => awaits && index === 4 && group === 2911,
});

// An effect the boot pack left out: "not yet", at once.
assert.equal((await soundEffectResponse(bootPackCache(true), 2911)).status, 503);
// An effect the whole cache would not bring either: not found.
assert.equal((await soundEffectResponse(bootPackCache(false), 2911)).status, 404);
