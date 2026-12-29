// A run of a multi-player fight over the session (protocol.js, "party and
// lockstep"): ls_start builds the engine every member builds alike, each
// ls_tick plays one server tick's commands on it, in order, and every 10
// ticks the state hash goes to the server to be compared. The server never
// runs the game; this client plays every member's commands, its own too, only
// as the server relays them. No DOM: the session and the engine's builder are
// handed in.
//
//   const run = createLockstepSession({ session, buildEngine });
//   run.engine              the run's engine once ls_start came, else null
//   run.localPlayerId       "player" for slot 0, "player:k" for slot k
//   run.sendCommand(c)      { type: "walk", tile } | { type: "action", action }:
//                           sent as ls_cmd; applied when its ls_tick comes
//   run.getSnapshot()       { state: "waiting" | "running" | "ended", tick,
//                             desynced, endReason }
//   run.stop()              stops listening
//   run.drain()             plays the ticks that came and are in order
//   run.playOne()           plays the next tick if it came: true when it did
//   run.hasTick()           whether the next tick has come and waits
//
// autoPlay() (true by default): play a tick as it comes; false, the ticks
// wait for drain() (the application's own tick, which draws each one; a
// hidden tab's ticks play as they come). onTicked(engine) after each tick
// played.
//
// buildEngine(runConfig) makes the engine of a run config as a replay's
// rebuild does (client/engine/replay.js; the config's other players are
// `players`). Its bootstrap and players are checked there
// (client/engine/bootstrap.js): the loadouts come from other members.
import { createCommandRunner, stateHash } from "../engine/commands.js";
import { hashInteger } from "../engine/random.js";
import { buildLsCmd, buildLsHash } from "./protocol.js";

export const HASH_EVERY_TICKS = 10;
// Ticks held while an earlier one has not come: more is a lost tick, and the
// run is out of step for good.
export const PENDING_TICKS_MAX = 600;
export const playerIdOfSlot = (slot) => (slot === 0 ? "player" : `player:${slot}`);

const runLoadout = (loadout) => ({
  startPosition: [...loadout.start],
  baseStats: loadout.base_stats,
  inventory: loadout.inventory,
  equipment: loadout.equipment,
  combatSupplies: loadout.combat_supplies,
  attackStylePerCategory: loadout.attack_style_per_category,
});

// The run config of an ls_start: the host (slot 0) is the bootstrap, the
// others its players; the encounter's seeds are the host's, the combat seed
// the server's. No intro, the encounter's own mechanics, no pre-pot.
export function runConfigOf(start) {
  const host = start.players.find((player) => player.slot === 0);
  const others = start.players.filter((player) => player.slot !== 0).sort((a, b) => a.slot - b.slot);
  return {
    completionOwnership: "encounter-owned",
    encounter: { kind: start.encounter, seeds: { ...start.seeds } },
    bootstrap: {
      version: 14,
      ...runLoadout(host.loadout),
      enableIntro: false,
      mechanicsConfig: {},
      prepotApplied: false,
      combatSeed: hashInteger(start.seed),
    },
    ...(others.length ? { players: others.map((player) => ({ id: playerIdOfSlot(player.slot), ...runLoadout(player.loadout) })) } : {}),
  };
}

export function createLockstepSession({ session, buildEngine, autoPlay = () => true, onTicked = () => {} }) {
  let engine = null, runner = null, slot = null;
  let next = 1;
  let pending = new Map();
  let snapshot = Object.freeze({ state: "waiting", tick: 0, desynced: false, endReason: null });
  const update = (patch) => (snapshot = Object.freeze({ ...snapshot, ...patch }));

  const start = (msg) => {
    // A new ls_start (one joined before the challenge) starts the run again.
    const built = buildEngine(runConfigOf(msg));
    if (!built) return update({ state: "ended", endReason: "unbuildable" });
    [engine, runner, slot, next, pending] = [built, createCommandRunner(built), msg.slot, 1, new Map()];
    update({ state: "running", tick: 0, desynced: false, endReason: null });
  };
  const play = (msg) => {
    if (snapshot.state !== "running" || msg.n < next) return;
    pending.set(msg.n, msg.c);
    if (pending.size > PENDING_TICKS_MAX) return update({ state: "ended", endReason: "lost_tick" });
    if (autoPlay()) drain();
  };
  const hasTick = () => snapshot.state === "running" && pending.has(next);
  const playOne = () => {
    if (!hasTick()) return false;
    const commands = pending.get(next).map(({ slot: from, c }) => ({ playerId: playerIdOfSlot(from), ...c }));
    pending.delete(next);
    runner.tick(commands);
    onTicked(engine);
    if (next % HASH_EVERY_TICKS === 0) session.sendGame(buildLsHash(next, stateHash(engine)));
    next++;
    update({ tick: next - 1 });
    return true;
  };
  const drain = () => {
    while (playOne());
  };
  const unsubscribe = session.onRoomEvent((event) => {
    if (event.type !== "message") return;
    const msg = event.msg;
    if (msg.t === "ls_start") start(msg);
    else if (msg.t === "ls_tick") play(msg);
    else if (msg.t === "ls_desync" && snapshot.state === "running") update({ desynced: true });
    else if (msg.t === "ls_end") update({ state: "ended", endReason: msg.reason });
  });

  return {
    get engine() {
      return engine;
    },
    get localPlayerId() {
      return slot === null ? null : playerIdOfSlot(slot);
    },
    sendCommand: (command) => snapshot.state === "running" && session.sendGame(buildLsCmd(command)),
    getSnapshot: () => snapshot,
    drain,
    playOne,
    hasTick,
    stop: unsubscribe,
  };
}
