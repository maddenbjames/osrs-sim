// The encounter picker's boss pictures (client/ui/portraits.js, #312): one the
// browser stored on an earlier visit is shown without drawing it; one it lacks
// is drawn and stored; one that fails is neither stored nor kept; and storage
// that fails falls back to drawing, as in a private window.
import assert from "node:assert/strict";
import { drawPortrait } from "../client/ui/portraits.js";

// What the drawing needs outside a browser: a canvas to read the picture from.
globalThis.document = { createElement: () => ({ toDataURL: () => "data:image/png;base64,drawn" }) };

const views = [];
const tools = (pictures, fails = false) => ({
  createView: ({ config }) => {
    if (fails) throw new Error("no model");
    views.push(config);
    return { draw() {}, dispose() {} };
  },
  npcModelLoader: {},
  animationSystem: {},
  pictures,
});
const store = (entries = {}) => {
  const puts = [];
  return {
    puts,
    get: async (key) => entries[key] ?? null,
    put: async (key, url) => void puts.push([key, url]),
  };
};
const keyOf = (portrait) => JSON.stringify(portrait) + "@192";

// A picture stored on an earlier visit: shown as it was, no view made.
{
  const portrait = { npcTypeId: 1, framing: {} };
  const pictures = store({ [keyOf(portrait)]: "data:image/png;base64,stored" });
  assert.equal(await drawPortrait(tools(pictures), portrait), "data:image/png;base64,stored");
  assert.deepEqual(views, [], "a stored picture is not drawn again");
  assert.deepEqual(pictures.puts, []);
}

// One the store lacks: drawn once, then stored under its key.
{
  const portrait = { npcTypeId: 2, framing: {} };
  const pictures = store();
  assert.equal(await drawPortrait(tools(pictures), portrait), "data:image/png;base64,drawn");
  assert.deepEqual(views, [portrait]);
  assert.deepEqual(pictures.puts, [[keyOf(portrait), "data:image/png;base64,drawn"]]);
  // Asked for again in the same page: the picture kept in memory, no second view.
  assert.equal(await drawPortrait(tools(pictures), portrait), "data:image/png;base64,drawn");
  assert.equal(views.length, 1);
}

// Storage that fails both ways (a private window): the picture is drawn and shown.
{
  const portrait = { npcTypeId: 3, framing: {} };
  const broken = { get: () => Promise.reject(new Error("blocked")), put: () => Promise.reject(new Error("blocked")) };
  assert.equal(await drawPortrait(tools(broken), portrait), "data:image/png;base64,drawn");
}

// A picture that cannot be drawn: nothing stored, and asked for again it is tried again.
{
  const portrait = { npcTypeId: 4, framing: {} };
  const pictures = store();
  assert.equal(await drawPortrait(tools(pictures, true), portrait), null);
  assert.deepEqual(pictures.puts, []);
  assert.equal(await drawPortrait(tools(pictures), portrait), "data:image/png;base64,drawn");
  assert.deepEqual(pictures.puts, [[keyOf(portrait), "data:image/png;base64,drawn"]]);
}

// Without a store (the tools as they were): drawn, as before.
{
  const portrait = { npcTypeId: 5, framing: {} };
  assert.equal(await drawPortrait(tools(undefined), portrait), "data:image/png;base64,drawn");
}
