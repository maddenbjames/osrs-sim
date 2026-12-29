// The plugin WASD Camera (client/plugins/wasdCamera.js) without a page: its
// options, which keys unlock the chat, what a key stands for while the chat is
// locked, and the listener that passes a camera key on as its arrow.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
// Node has no KeyboardEvent: one with the fields the plugin reads.
globalThis.KeyboardEvent ??= class extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const field of ["key", "code", "repeat", "shiftKey", "ctrlKey", "altKey", "metaKey", "isComposing"]) this[field] = init[field] ?? (field === "key" || field === "code" ? "" : false);
  }
};
const { wasdCameraStore, wasdCameraOptions, unlocksChat, remappedKey, isChatLocked, setChatTyping, listenForWasdCamera, LOCKED_CHAT_TEXT, LOCKED_CHAT_COLOR } =
  await import("../client/plugins/wasdCamera.js");

const key = (key, more = {}) => ({ key, code: more.code ?? "Key" + key.toUpperCase(), shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...more });
const defaults = wasdCameraStore.defaults;

// Its options and defaults (Key Remapping's camera ones): off; WASD for the camera; nothing else.
assert.equal(wasdCameraStore.getState().enabled, false);
assert.deepEqual(wasdCameraOptions.map((option) => option.key), ["cameraRemap", "up", "down", "left", "right"]);
assert.deepEqual([defaults.up, defaults.down, defaults.left, defaults.right], ["W", "S", "A", "D"]);
assert.equal(defaults.cameraRemap, true);
assert.equal(LOCKED_CHAT_TEXT, "Press Enter to Chat...");
assert.equal(LOCKED_CHAT_COLOR, "#ffffff");

// Enter, "/" and ":" start typing; nothing else does, nor Enter with a modifier.
assert.equal(unlocksChat(key("Enter")), true);
assert.equal(unlocksChat(key("/")), true);
assert.equal(unlocksChat(key(":", { shiftKey: true })), true);
assert.equal(unlocksChat(key("w")), false);
assert.equal(unlocksChat(key("Enter", { shiftKey: true })), false);
assert.equal(unlocksChat(key("Enter", { ctrlKey: true })), false);

// Locked: WASD are the arrows; nothing while typing, with the option off, or for any other key.
assert.deepEqual(remappedKey(key("w"), defaults, true), { key: "ArrowUp", code: "ArrowUp" });
assert.deepEqual(remappedKey(key("a"), defaults, true), { key: "ArrowLeft", code: "ArrowLeft" });
assert.deepEqual(remappedKey(key("d"), defaults, true), { key: "ArrowRight", code: "ArrowRight" });
assert.equal(remappedKey(key("w"), defaults, false), null, "typing");
assert.equal(remappedKey(key("w"), { ...defaults, cameraRemap: false }, true), null);
assert.equal(remappedKey(key("1"), defaults, true), null, "no F-keys");
assert.equal(remappedKey(key("Escape"), defaults, true), null);
assert.equal(remappedKey(key("w", { ctrlKey: true }), defaults, true), null, "Ctrl+W is not W");
assert.deepEqual(remappedKey(key("i"), { ...defaults, up: "I" }, true), { key: "ArrowUp", code: "ArrowUp" }, "a key of the player's own");

// The camera's keys set in the Settings: a camera key stands for the key that turns the camera that way now.
const letters = { orbitTiltUp: "w", orbitTiltDown: "s", orbitRotateLeft: "a", orbitRotateRight: "d" }; // the camera's first defaults, kept by some
assert.deepEqual(remappedKey(key("a"), defaults, true, { orbitRotateLeft: "q" }), { key: "q", code: "q" });
assert.deepEqual(remappedKey(key("w"), defaults, true, { orbitRotateLeft: "q" }), { key: "ArrowUp", code: "ArrowUp" }, "a turn with no key of its own listed: its arrow");
assert.deepEqual(remappedKey(key("d"), defaults, true, { orbitRotateRight: "" }), { key: "ArrowRight", code: "ArrowRight" }, "a turn with its key cleared: its arrow");
assert.deepEqual(remappedKey(key("i"), { ...defaults, up: "I" }, true, letters), { key: "w", code: "w" }, "a key of the player's own, to the camera's own");
// The key the camera already turns by is not remapped: it goes on as itself.
for (const letter of ["w", "a", "s", "d"]) assert.equal(remappedKey(key(letter), defaults, true, letters), null, letter);
assert.equal(remappedKey(key("A", { shiftKey: false }), defaults, true, letters), null, "whatever its case");
assert.equal(remappedKey(key("a"), defaults, false, { orbitRotateLeft: "q" }), null, "typing");

// The lock: the plugin on and not typing.
wasdCameraStore.setEnabled(true);
assert.equal(isChatLocked(), true);
setChatTyping(true);
assert.equal(isChatLocked(), false);
setChatTyping(false);
assert.equal(isChatLocked(), true);

// The listener: W goes on as ArrowUp, and no further itself; its release releases ArrowUp even once typing.
const page = new EventTarget();
const seen = [];
const stop = listenForWasdCamera(page);
page.addEventListener("keydown", (event) => seen.push("down " + event.key), true);
page.addEventListener("keyup", (event) => seen.push("up " + event.key), true);
page.dispatchEvent(new KeyboardEvent("keydown", { key: "w", code: "KeyW", cancelable: true }));
setChatTyping(true);
page.dispatchEvent(new KeyboardEvent("keyup", { key: "w", code: "KeyW" }));
page.dispatchEvent(new KeyboardEvent("keydown", { key: "w", code: "KeyW", cancelable: true }));
assert.deepEqual(seen, ["down ArrowUp", "up ArrowUp", "up w", "down w"]);
stop();
setChatTyping(false);

// The listener with the camera's keys set: A goes on as the key that turns left, read at each press; a key held
// while they change is released as what it was pressed as; and the camera's own key goes on untouched.
let cameraKeys = { orbitRotateLeft: "q", orbitRotateRight: "d" };
seen.length = 0;
const bound = new EventTarget(); // a page of its own: the plugin listens first on it, as in the application
const stopBound = listenForWasdCamera(bound, () => cameraKeys);
bound.addEventListener("keydown", (event) => seen.push("down " + event.key), true);
bound.addEventListener("keyup", (event) => seen.push("up " + event.key), true);
bound.dispatchEvent(new KeyboardEvent("keydown", { key: "a", code: "KeyA", cancelable: true }));
cameraKeys = { orbitRotateLeft: "ArrowLeft", orbitRotateRight: "d" };
bound.dispatchEvent(new KeyboardEvent("keyup", { key: "a", code: "KeyA" }));
bound.dispatchEvent(new KeyboardEvent("keydown", { key: "a", code: "KeyA", cancelable: true }));
bound.dispatchEvent(new KeyboardEvent("keyup", { key: "a", code: "KeyA" }));
const own = new KeyboardEvent("keydown", { key: "d", code: "KeyD", cancelable: true });
bound.dispatchEvent(own);
assert.deepEqual(seen, ["down q", "up q", "up a", "down ArrowLeft", "up ArrowLeft", "up a", "down d"]);
assert.equal(own.defaultPrevented, false, "the camera's own key is not taken");
stopBound();

// Standing aside (a keybind waiting for its new key): no key is remapped, and a key held from before is
// still released as what it was pressed as.
let aside = false;
seen.length = 0;
const asidePage = new EventTarget();
const stopAside = listenForWasdCamera(asidePage, () => null, () => aside);
asidePage.addEventListener("keydown", (event) => seen.push("down " + event.key), true);
asidePage.addEventListener("keyup", (event) => seen.push("up " + event.key), true);
asidePage.dispatchEvent(new KeyboardEvent("keydown", { key: "w", code: "KeyW", cancelable: true }));
aside = true;
const pressed = new KeyboardEvent("keydown", { key: "a", code: "KeyA", cancelable: true });
asidePage.dispatchEvent(pressed);
asidePage.dispatchEvent(new KeyboardEvent("keyup", { key: "a", code: "KeyA" }));
asidePage.dispatchEvent(new KeyboardEvent("keyup", { key: "w", code: "KeyW" }));
assert.deepEqual(seen, ["down ArrowUp", "down a", "up a", "up ArrowUp", "up w"]);
assert.equal(pressed.defaultPrevented, false);
stopAside();
wasdCameraStore.setEnabled(false);

console.log("wasd camera ok");
