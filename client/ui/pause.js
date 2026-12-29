// The player's pause: the launcher's Pause button (assets/Grid.js) stops the
// fight's clock, so that gear, inventory and prayers can be set up without the
// boss hitting, and Resume starts it again where it stood.
//
// The application's tick loop asks `isPlayerPaused` (assets/Grid.js, beside
// the sandbox's `isPaused`); the engine itself never does, so a replay
// rebuild or the determinism harness ticks as always. While the fight is
// paused no tick happens at all, so nothing here reaches a replay or the
// determinism digests. What the player clicks meanwhile is queued as it is
// between two ticks, and lands on the first tick after Resume.
//
// With other players (the lobby, a duo run) the clock is not the player's
// own: there the pause does nothing and the button is not shown.
//
// Every change is announced as the window event "player-pause".
import { lobbyLink } from "/net/lobbyLink.js";
import { duoActive } from "/net/duoLink.js";

export const PLAYER_PAUSE_EVENT = "player-pause";

const pauseState = { paused: false };

/** False with other players, whose clock this one cannot stop. */
export const canPlayerPause = () => !lobbyLink.active && !duoActive();
export const isPlayerPaused = () => pauseState.paused && canPlayerPause();

export function setPlayerPaused(paused) {
  paused = paused === true;
  if (pauseState.paused === paused) return;
  pauseState.paused = paused;
  globalThis.dispatchEvent?.(new Event(PLAYER_PAUSE_EVENT));
}
export const togglePlayerPause = () => setPlayerPaused(!pauseState.paused);
