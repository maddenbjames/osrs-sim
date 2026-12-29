// Pictures of bosses for the encounter picker, drawn from the game cache as
// they are needed: an encounter's presentation names the NPC and how to frame
// it (`portrait: { npcTypeId, framing }`), and no picture is kept in the
// repository.
//
// A browser allows a page only a handful of WebGL contexts, and the bundle's
// portrait view (`createView`, rendering.js) takes one for each canvas. So a
// picture is drawn once, alone, read back as an image and its view let go;
// the next waits for it. The images are kept for as long as the page lives,
// and in the browser's storage with the cache they were drawn from (`pictures`
// below), so a later visit shows them without drawing them again (#312).
// What a picture is drawn on: the dark of the frame the picker gives it (#0a0805).
const portraitBackground = { r: 10 / 255, g: 8 / 255, b: 5 / 255, a: 1 };
const drawn = new Map();
let last = Promise.resolve();

// Drawing one takes the page's main thread for a moment (a WebGL context, its
// shaders, the model, the read back), long enough to stall a scroll. So while
// the picker's list is being scrolled the next picture waits, and it is drawn
// once the list has been still for `quietMs`.
const quietMs = 300;
let heldUntil = 0;
export function holdPortraits() {
  heldUntil = performance.now() + quietMs;
}

const idle = (work) => {
  const run = () => {
    const wait = heldUntil - performance.now();
    if (wait > 0) setTimeout(() => idle(work), wait);
    else work();
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 1500 });
  else setTimeout(run, 0);
};

// The picture of a portrait as the URL of an image, or null when it cannot be
// drawn (its model is not in the cache, or the page has lost its graphics).
//   createView({ canvas, width, height, dpr, background, config,
//                npcModelLoader, animationSystem }) -> { draw(ms), dispose() }
//   pictures, optional: the browser's store of pictures drawn before,
//     get(key) -> Promise<url | null>, put(key, url) -> Promise. Either may
//     fail (no storage in a private window, the cache not stored yet), and the
//     picture is then drawn, or kept for this page only.
export function drawPortrait({ createView, npcModelLoader, animationSystem, pictures }, portrait, size = 192) {
  const key = JSON.stringify(portrait) + "@" + size;
  if (!drawn.has(key)) {
    const stored = pictures ? pictures.get(key).catch(() => null) : Promise.resolve(null);
    const picture = stored.then((url) => url ?? draw());
    drawn.set(key, picture);
    // A picture that failed is tried again the next time it is asked for.
    picture.then((url) => url === null && drawn.get(key) === picture && drawn.delete(key));
  }
  return drawn.get(key);

  function draw() {
    const picture = (last = last.then(
      () =>
        new Promise((resolve) =>
          idle(() => {
            const canvas = document.createElement("canvas");
            let view;
            try {
              view = createView({ canvas, width: size, height: size, dpr: 1, background: portraitBackground, config: portrait, npcModelLoader, animationSystem });
              view.draw(0);
              // Read in the task that drew it: the browser may clear the
              // drawing afterwards.
              resolve(canvas.toDataURL("image/png"));
            } catch {
              resolve(null);
            } finally {
              view?.dispose();
            }
          }),
        ),
    ));
    // A picture that failed is not stored, so it is drawn again next time.
    return picture.then((url) => {
      if (url !== null && pictures) pictures.put(key, url).catch(() => {});
      return url;
    });
  }
}
