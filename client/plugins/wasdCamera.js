// The plugin WASD Camera: the chat is locked until Enter is pressed, and while
// it is locked W A S D turn the camera (they stand for the arrow keys).
// Rebuilt from the chat lock and camera keys of RuneLite's Key Remapping
// (github.com/runelite/runelite, runelite-client/.../keyremapping, BSD
// 2-Clause), from its options, their defaults and what it does; no code of
// it is here. PLUGIN below is that.
//
// PLUGIN:
//   - Locked, the chatbox's input line reads "Press Enter to Chat..." after
//     the name, and no key types. Enter, "/" or ":" starts typing; ours: the
//     "/" or ":" is the line's first character, as the game takes it (Grid.js,
//     LobbyChatInput).
//   - Typing, Enter (the line sent) or Escape (the line cleared) locks it
//     again, as does Backspace with nothing typed. Ours: so does leaving the
//     input (a click elsewhere), as the page's input is where the typing is.
//   - Locked, a camera key stands for its arrow ("Remap camera", W A S D by
//     default). A key pressed in another field (a search, a setting) is never
//     remapped. Ours: where the Settings give the camera other keys than the
//     arrows, it stands for the key that turns the camera that way; and
//     no key is remapped while a keybind waits for its new key.
// Not here: Key Remapping's F-key, Escape, Space and Control keys. The
// Settings menu sets the side panels' keys and the camera's own; this plugin
// is the chat lock and WASD over the arrows.
import { createPluginStore } from "./pluginStore.js";
import { describeHotkey } from "./attackRanges.js";

const camera = "Camera remapping";
// PLUGIN: its options, in its order, with its defaults and descriptions.
export const wasdCameraOptions = [
  { key: "cameraRemap", label: "Remap camera", section: camera, type: "boolean", default: true, info: "Configures whether the camera movement uses remapped keys" },
  { key: "up", label: "Camera up key", section: camera, type: "hotkey", default: "W", info: "The key which will replace up." },
  { key: "down", label: "Camera down key", section: camera, type: "hotkey", default: "S", info: "The key which will replace down." },
  { key: "left", label: "Camera left key", section: camera, type: "hotkey", default: "A", info: "The key which will replace left." },
  { key: "right", label: "Camera right key", section: camera, type: "hotkey", default: "D", info: "The key which will replace right." },
];
export const wasdCameraStore = createPluginStore("wasdCamera", wasdCameraOptions);

export const LOCKED_CHAT_TEXT = "Press Enter to Chat...";
// Ours: the locked line is white, whatever the chatbox draws typing in.
export const LOCKED_CHAT_COLOR = "#ffffff";

// Whether the player is typing (the chatbox's input has the keys): Grid.js says so.
let typing = false;
const listeners = new Set();
export function setChatTyping(next) {
  if (typing === next) return;
  typing = next;
  for (const listener of listeners) listener();
}
export function subscribeChatLock(listener) {
  listeners.add(listener);
  const unsubscribe = wasdCameraStore.subscribe(listener);
  return () => {
    listeners.delete(listener);
    unsubscribe();
  };
}
/** Whether the chat is locked: the plugin on and the player not typing. */
export const isChatLocked = () => wasdCameraStore.getState().enabled && !typing;

/** PLUGIN: the keys that start typing when the chat is locked. */
export function unlocksChat(event) {
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  return (event.key === "Enter" && !event.shiftKey) || event.key === "/" || event.key === ":";
}

const arrows = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
// Ours: the camera's keys can be set (Settings, Keybinds), so a camera key stands for whatever key turns the camera
// that way now, which is its arrow only until the player sets another. These are the Settings' names for the four.
const cameraActions = { up: "orbitTiltUp", down: "orbitTiltDown", left: "orbitRotateLeft", right: "orbitRotateRight" };

/**
 * The key a key down stands for while the chat is locked, as { key, code },
 * or null: typing, "Remap camera" off, not a camera key, or the very key the
 * camera already turns by (it goes on as itself). `settings` are the store's;
 * `cameraKeys` are the camera's keys as the Settings keep them ({
 * orbitTiltUp: "ArrowUp", ... }), the arrows where there are none or one is
 * not set.
 */
export function remappedKey(event, settings, locked, cameraKeys = null) {
  if (!locked || !settings.cameraRemap) return null;
  const pressed = describeHotkey(event);
  if (pressed === "") return null;
  for (const [direction, arrow] of Object.entries(arrows)) {
    if (settings[direction] !== pressed) continue;
    const bound = cameraKeys?.[cameraActions[direction]];
    const key = typeof bound === "string" && bound !== "" ? bound : arrow;
    return key.toLowerCase() === String(event.key).toLowerCase() ? null : { key, code: key };
  }
  return null;
}

const editable = (target) =>
  typeof HTMLElement !== "undefined" && target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/**
 * Listens on `target` (the window), first of its capture listeners: a camera
 * key goes on as the key the camera turns by (a key event of that key, on the
 * same element), and itself no further; its release releases that key,
 * whatever the lock or the camera's keys are by then. `cameraKeys` gives the
 * camera's keys now (remappedKey). While `standsAside()` says so (a keybind
 * waiting for the key to set it to), no key is remapped, so the key set is the
 * key pressed; one already held is still released as what it was pressed as. Returns what stops the listening.
 */
export function listenForWasdCamera(target = globalThis.window, cameraKeys = () => null, standsAside = () => false) {
  if (!target) return () => {};
  const ours = new WeakSet();
  const held = new Map(); // the code of a key held down: the { key, code } it stands for
  const send = (event, type, { key, code }) => {
    const remapped = new KeyboardEvent(type, {
      key, code, bubbles: true, cancelable: true, repeat: event.repeat,
      shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, altKey: event.altKey, metaKey: event.metaKey,
    });
    ours.add(remapped);
    (event.target ?? target).dispatchEvent(remapped);
  };
  const down = (event) => {
    if (ours.has(event) || event.isComposing || editable(event.target)) return;
    const mapped = held.get(event.code) ?? (standsAside() ? null : remappedKey(event, wasdCameraStore.getState().settings, isChatLocked(), cameraKeys()));
    if (!mapped) return;
    held.set(event.code, mapped);
    event.preventDefault();
    event.stopImmediatePropagation();
    send(event, "keydown", mapped);
  };
  const up = (event) => {
    if (ours.has(event)) return;
    const mapped = held.get(event.code);
    if (!mapped) return;
    held.delete(event.code);
    // The release itself goes on too: a listener that saw the press sees it end.
    send(event, "keyup", mapped);
  };
  const release = () => held.clear();
  target.addEventListener("keydown", down, true);
  target.addEventListener("keyup", up, true);
  target.addEventListener("blur", release);
  return () => {
    target.removeEventListener("keydown", down, true);
    target.removeEventListener("keyup", up, true);
    target.removeEventListener("blur", release);
  };
}
