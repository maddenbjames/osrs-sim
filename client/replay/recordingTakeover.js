// Taking over a game recording from another page (engine/recordingTakeover.js): a viewer of a recorded fight
// (outside.wiki's fight replay, for one) opens the simulator at /?takeover=opener (or frames it at
// /?takeover=parent), and hands it the recording up to the tick to take over at. The simulator starts that fight
// there, with the player and the encounter as the recording had them, and the player plays on. Nothing is sent
// anywhere: the recording comes by postMessage from the page that opened (or framed) this one, and only from it.
//
//   simulator -> page     { type: "openscim:takeover-ready", version: 1 }       once it can start a fight
//   page -> simulator     { type: "openscim:takeover", version: 1, recording, tick, kind? }
//                           recording: the JSON lines of the recording (unzipped), at least to `tick`
//                           kind: the encounter's kind, where the recording leaves it open
//   simulator -> page     { type: "openscim:takeover-result", version: 1, ok, kind?, tick?, notes?, reason? }
//                           tick: where the run begins, `tick` or before it (the Colosseum restarts a wave)
// A framing page may send another recording at any time, to take over again.
//
// The application calls listenForRecordingTakeover once its profile is ready (assets/application.js).
import { parseRecording, RecordingError } from "../engine/gameRecording.js";
import { takeOverRecording } from "../engine/recordingTakeover.js";

export const takeoverParam = "takeover";
const version = 1;
const maxRecordingLength = 32 * 1024 * 1024; // characters: a long raid's recording is a few

// What a player is told of a refusal (RecordingError's reasons) and of what a run does not carry (notes).
const reasons = {
  "no-takeover": "The simulator can't take over this fight yet.",
  "held": "He is holding you in a strangle on that tick: take over a tick before or after it.",
  "boss-dead": "The boss is already dead on that tick.",
  "player-dead": "You are dead on that tick.",
  "boss-not-seen": "The boss isn't in sight on that tick.",
  "tick-out-of-range": "The recording doesn't reach that tick.",
  "not-a-recording": "That isn't a fight recording.",
  "no-ticks": "That recording has no ticks.",
};
const notes = {
  "rune-pouch-quiver-blowpipe": "your rune pouch, quiver and blowpipe aren't carried",
  "timers": "boost, regeneration and eating timers start fresh",
  "slash-in-flight": "his slash of that tick isn't carried",
  "axe-clock": "the next axe set comes a tick later than the game's clock",
  "boss-hitpoints-differ-from-bar": "his hitpoints are read from the hitsplats and differ a little from his health bar",
  "attack-style": "your attack style isn't known, so the weapon's first is used",
  "unknown-prayers": "a prayer the simulator doesn't know is off",
};

/** Takes the fight over: `enterEncounter(kind, loadout, runOptions)` is the application's. Answers the result message. */
export function takeOverRecordingText(text, tick, { kind, enterEncounter }) {
  try {
    if (typeof text !== "string" || text.length > maxRecordingLength) throw new RecordingError("not-a-recording");
    const taken = takeOverRecording(parseRecording(text), tick, kind ? { kind } : {});
    const { config } = taken;
    enterEncounter(
      taken.kind,
      { equipment: config.equipment, inventory: config.inventory, supplies: config.combatSupplies },
      { carriedPlayer: config.carriedPlayer, encounterOptions: config.encounterConfig.options },
    );
    return { ok: true, kind: taken.kind, tick: taken.tick, notes: taken.notes };
  } catch (error) {
    if (error instanceof RecordingError && error.reason === "invalid-line")
      return { ok: false, reason: error.reason, message: "Invalid recording line " + error.details.line };
    return { ok: false, reason: error instanceof RecordingError ? error.reason : "error", message: "Invalid recording" };
  }
}

/**
 * With ?takeover=opener and a page that opened this one (or ?takeover=parent in a frame): tells that page the
 * simulator is ready, and takes over the recording it sends. `notify({ tone, message })` shows a notice. Answers
 * a function that stops listening.
 */
export function listenForRecordingTakeover({ enterEncounter, notify }) {
  const mode = new URLSearchParams(window.location.search).get(takeoverParam);
  const page = mode === "opener" ? window.opener : mode === "parent" && window.parent !== window ? window.parent : null;
  if (!page) return () => {};
  const onMessage = (event) => {
    if (event.source !== page || event.data?.type !== "openscim:takeover") return;
    // Only the simulator and the Outside viewer can drive a run. Recheck after navigation.
    if (event.origin === "null" || (event.origin !== window.location.origin && event.origin !== "https://outside.wiki")) return;
    const { recording, tick, kind } = event.data;
    if (event.data.version !== version || typeof recording !== "string" || recording.length > maxRecordingLength ||
        !Number.isSafeInteger(tick) || tick < 0 || (kind !== undefined && (typeof kind !== "string" || !kind.trim()))) {
      page.postMessage({ type: "openscim:takeover-result", version, ok: false, reason: "invalid-message" }, event.origin);
      return;
    }
    const result = takeOverRecordingText(recording, tick, { kind, enterEncounter });
    const shown = result.ok
      ? { tone: "success", message: "Taken over at tick " + result.tick + (result.notes.length ? ": " + result.notes.map((note) => notes[note] ?? note).join("; ") : "") + "." }
      : { tone: "error", message: reasons[result.reason] ?? "The recording couldn't be taken over (" + result.message + ")." };
    notify(shown);
    event.source.postMessage({ type: "openscim:takeover-result", version, ...result }, event.origin);
  };
  window.addEventListener("message", onMessage);
  page.postMessage({ type: "openscim:takeover-ready", version }, "*");
  return () => window.removeEventListener("message", onMessage);
}
