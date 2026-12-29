// What the application's bundles call for a fight of two (Yama duo): the
// party's options on Yama's throne, and the run of the party, shown in the
// application in place of its own engine while it lasts. Each call is a
// no-op outside that.
//
//   duoAttach({ engineRef, setState, kind, liveTick })
//                          Grid.js, the simulation hook, as the fight changes:
//                          its engine ref, its state setter, the fight's kind
//                          and the live tick ({ engine } of its tick loop).
//                          Returns detach.
//   duoEngine(engine)      Grid.js, every render: the engine the application
//                          drives; the run's while one is shown, else its own
//   duoNpcOptions(actorId) Grid.js, an NPC's menu: { option, onClick } to add
//
// Host party hosts a party, Join (the game's "Enter name:" in the chatbox) joins another
// player's (WIKI, Yama/Strategies: the partner uses "Join" and enters his
// partner's name). A run is one kill: when the party is two, each member
// sends his loadout (ls_ready; the host's with the encounter's seeds) and the
// server starts the run (ls_start, lockstep.js, which alone says who is
// which slot); after it (ls_end) the two ready again for the next kill. A
// host alone does not ready: his run would be solo, and nobody can join one
// while it lasts. Joining is between kills. While it
// runs, the application drives a stand-in of the run's engine
// (createUiEngine): what it reads is the local player's, what it would do is
// sent as a command, and its tick plays the ticks the server sent.
import { lobbyLink, setFollowOverride } from "./lobbyLink.js";
import { createFollow } from "./follow.js";
import { addNotice, setPartyChat, startChatPrompt } from "./lobbyChat.js";
import { createLockstepSession } from "./lockstep.js";
import { buildLsReady, buildPartyJoin, buildPartyLeave, buildPartyTravel } from "./protocol.js";
import { rebuildEngineAtReplayFrame } from "../engine/replay.js";
import { getRegisteredArenaConfig } from "../engine/arena.js";

export const DUO_KIND = "yama_full";
const THRONE_ID = "yama-throne";

// The engine's input methods and the replay action each is (SimulationEngine.injectAction).
const toAction = {
  queueProtectionPrayer: (prayer) => ({ type: "protectionPrayer", prayer }),
  queueOffensivePrayer: (prayer) => ({ type: "offensivePrayer", prayer }),
  queueIndependentPrayer: (prayer) => ({ type: "independentPrayer", prayer }),
  queueEquipFromInventory: (inventoryIndex, itemId, slot) => ({ type: "equipFromInventory", inventoryIndex, itemId, slot }),
  queueEquipAmmoFromInventory: (inventoryIndex, itemId) => ({ type: "equipAmmoFromInventory", inventoryIndex, itemId }),
  queueUnequipAmmo: () => ({ type: "unequipAmmo" }),
  queueUseItem: (inventoryIndex, option = "default") => ({ type: "itemAction", inventoryIndex, option }),
  queueUnequip: (slot) => ({ type: "unequip", slot }),
  queueSpecialAttackToggle: () => ({ type: "specialAttackToggle" }),
  queueRunToggle: () => ({ type: "runToggle" }),
  queueQuickPrayerToggle: (selections) => ({ type: "quickPrayerToggle", selections }),
  castMarkOfDarkness: () => ({ type: "castMarkOfDarkness" }),
  castDeathCharge: () => ({ type: "castDeathCharge" }),
  castVengeance: () => ({ type: "castVengeance" }),
  castThrall: (spell) => ({ type: "castThrall", spell }),
  castSpellbookSwap: (spellbook) => ({ type: "castSpellbookSwap", spellbook }),
  setCtrlClickOverride: (ctrlKey) => ({ type: "ctrlClick", ctrlKey }),
  swapInventorySlots: (from, to) => ({ type: "swapInventory", from, to }),
  queueAttackTarget: (targetId, spellName = null) => (spellName ? { type: "manualCast", targetId, spellName } : { type: "attackTarget", targetId }),
  queueEquipmentSlotClick: (slot) => ({ type: "equipmentSlotClick", slot }),
  setAttackStyleIndex: (index) => ({ type: "attackStyleChange", index }),
  setSelectedSpell: (spellName) => ({ type: "selectedSpellChange", spellName }),
  queueDropItem: (inventoryIndex) => ({ type: "dropItem", inventoryIndex }),
  queuePickupGroundItem: (groundItemId) => ({ type: "pickupGroundItem", groundItemId }),
  queueEncounterCommand: (command) => ({ type: "encounterCommand", command }),
  injectAction: (action) => action,
};
// What a run of others refuses: the practice tools and every change of the run's set-up. Nothing happens.
const refused = new Set([
  "setBossHp", "applyBossHpPreset", "reset", "setMechanicsConfig", "setEquipment", "setInventory", "setStats",
  "setCombatSupplies", "setAttackStylePerCategory", "applyPrepot", "completeIntro", "executeEncounterCommand",
  "setTutorialPaused", "prepareStartPosition", "finalizeStartPosition", "setCompletionOwnership", "setObjTypeLoader",
]);
const idKeys = new Set(["actorId", "targetId", "sourceId"]);
// The scene draws "player" as its own model: the local player's events are put on it, slot 0's on nobody's.
const asLocal = (value, localId) => {
  if (Array.isArray(value)) return value.map((each) => asLocal(each, localId));
  if (value === null || typeof value !== "object") return value;
  const out = {};
  for (const [key, each] of Object.entries(value)) {
    out[key] = idKeys.has(key) && each === localId ? "player" : idKeys.has(key) && each === "player" ? "player:0" : asLocal(each, localId);
  }
  return out;
};

// The engine the application drives while a run is shown. `run`: { sendCommand, drain }; takeEvents(): the
// events of the ticks played since it was last asked.
// A drawn player's id (presentation.js) is his slot + 1: "player" is 1, "player:k" is k + 1.
const actorOfDrawnId = (id) => (id === 1 ? "player" : `player:${id - 1}`);
export function createUiEngine(engine, localId, run, takeEvents, names = () => ({})) {
  let shown = [];
  let lastWalk = null;
  let lastClick = null; // the tile the application last asked for: a new one is a click, which ends Follow
  const own = (fn) => engine.withPlayer(localId, fn);
  // Follow another player of the run (the menu's "Follow <name>"): the lobby's rules (follow.js), the leader
  // read off the run's engine, a walk command each tick. A new record each tick, as the lobby's store makes.
  let leaderRecord = null;
  const follow = createFollow({
    lookup: (id) => {
      const actor = engine.worldState.actors.get(actorOfDrawnId(id));
      if (!actor?.alive) return null;
      if (leaderRecord?.tick !== engine.currentTick || leaderRecord.id !== id)
        leaderRecord = { id, tick: engine.currentTick, record: { tile: [...actor.position], steps: actor.movementPath.map((step) => [...step]), fromTile: [...actor.previousPosition] } };
      return leaderRecord.record;
    },
  });
  // A walk goes as soon as it is asked for, a command for the server's next tick (no tick of our own waits).
  const sendWalk = (tile) => {
    if (!Array.isArray(tile) || (lastWalk && tile[0] === lastWalk[0] && tile[1] === lastWalk[1])) return;
    lastWalk = [tile[0], tile[1]];
    run.sendCommand({ type: "walk", tile: lastWalk });
  };
  // The application's walk target, read every frame (duoSendWalk): a new one is a click, which ends Follow.
  const clickTile = (tile) => {
    if (!Array.isArray(tile) || (lastClick && tile[0] === lastClick[0] && tile[1] === lastClick[1])) return;
    lastClick = [tile[0], tile[1]];
    if (follow.leaderId !== null) follow.cancel("walk");
    sendWalk(lastClick);
  };
  const ui = new Proxy(engine, {
    get(target, name) {
      if (name === "clickTile") return clickTile;
      if (name === "advanceTick")
        // Its tile is not a click: without one the application passes the player's own tile, which sent as a walk
        // would fight what moves him (a challenge's approach). Clicks go every frame (duoSendWalk).
        return () => {
          if (follow.leaderId !== null) {
            const self = engine.worldState.actors.get(localId);
            sendWalk(follow.tick({ self: self?.position, equipment: self?.equipment })?.tile);
          }
          // One tick of the run, the one that came (Grid.js ticks when duoTickDue says one waits).
          run.playOne();
          const events = takeEvents();
          shown = localId === "player" ? events : asLocal(events, localId);
        };
      if (name === "getLastTickEvents") return () => shown;
      // His own death is the application's, as in solo (its death screen, Restart fight), though the others fight
      // on: the run's failedCondition says "Death" only when every player is dead.
      if (name === "getState")
        return () => {
          const state = engine.getStateOf(localId);
          return { ...state, ...(state.isAlive ? {} : { failedCondition: state.failedCondition ?? "Death" }), partyNames: names() };
        };
      if (name === "followPlayer") return (id) => follow.start(id);
      if (Object.hasOwn(toAction, name))
        return (...args) => {
          run.sendCommand({ type: "action", action: toAction[name](...args) });
          return true;
        };
      if (refused.has(name)) return () => undefined;
      if (name === "planPracticeRestart") return () => null;
      const value = Reflect.get(target, name);
      return typeof value === "function" ? (...args) => own(() => value.apply(engine, args)) : value;
    },
  });
  return ui;
}

let attached = null; // { engineRef, setState, kind, liveTick }
let run = null;
let shown = null; // { solo, ui } while the run's engine is the application's
let events = [];
let readySent = false;
let desyncTold = false;
let partySize = 0;
let partyNames = {}; // drawn id (slot + 1) -> the member's name, from party_state
let role = null; // null, "host" (Host party sent), "joining" (Join sent), "member" (a party_state after Join)
// The server's cap on a frame it takes (4096 bytes): a loadout over it is not sent.
const FRAME_MAX_BYTES = 4096;
const session = () => lobbyLink.presence?.session ?? null;
const hidden = () => globalThis.document?.visibilityState === "hidden";
const notice = (text) => addNotice(text);

const refusals = {
  not_found: "That player is not online.",
  not_in_encounter: "That player is not at Yama.",
  full: "That party is full.",
  in_fight: "That player is fighting Yama: join when the kill is over.",
  party_off: "Parties are switched off at the moment.",
};

const show = (engine) => {
  if (!attached) return;
  attached.engineRef.current = engine;
  if (attached.liveTick?.current) attached.liveTick.current.engine = engine;
  attached.setState(engine.getState());
};
const install = () => {
  if (!attached || !run?.engine) return;
  const solo = shown?.solo ?? attached.engineRef.current;
  events = [];
  shown = { solo, ui: createUiEngine(run.engine, run.localPlayerId, run, () => events.splice(0), () => partyNames) };
  setFollowOverride((id) => shown?.ui.followPlayer(id));
  show(shown.ui);
};
const uninstall = () => {
  if (!shown) return;
  const { solo } = shown;
  shown = null;
  setFollowOverride(null);
  show(solo);
};

// The loadout of this client's player as the run starts him: where he stands, his levels and his gear. The
// cache's item types and the arena must be there first (the start gate: an engine without them is another).
function sendReady() {
  const engine = shown?.solo ?? attached?.engineRef.current;
  if (!engine?.objTypeLoader || !getRegisteredArenaConfig(DUO_KIND)) return notice("Still loading: try again in a moment.");
  const { bootstrap, encounter } = engine.getEngineRunConfig();
  const loadout = {
    start: [...engine.getState().playerPosition],
    base_stats: bootstrap.baseStats,
    inventory: bootstrap.inventory,
    equipment: bootstrap.equipment,
    combat_supplies: bootstrap.combatSupplies,
    attack_style_per_category: bootstrap.attackStylePerCategory,
  };
  try {
    // The host's must carry the encounter's seeds; the server leaves the others'.
    const ready = buildLsReady(loadout, encounter.seeds);
    if (new TextEncoder().encode(JSON.stringify(ready)).length > FRAME_MAX_BYTES) return notice("Your set-up is too large to send to your partner.");
    session()?.sendGame(ready);
    readySent = true;
  } catch {
    notice("Your set-up cannot be sent to your partner.");
  }
}

function onMessage(event) {
  if (event.type !== "message") return;
  const msg = event.msg;
  if (msg.t === "party_state" && msg.encounter === DUO_KIND) {
    notice(`Your party: ${msg.members.map((member) => member.name).join(", ")}.`);
    partySize = msg.members.length;
    if (role === "joining") role = "member";
    partyNames = Object.fromEntries(msg.members.map((member) => [member.slot + 1, member.name]));
    if (partySize > 1 && !readySent && !shown) sendReady();
  } else if (msg.t === "party_refused") {
    if (role === "joining") {
      role = null;
      setPartyChat(null);
    }
    notice(refusals[msg.reason] ?? "You cannot join that party.");
  }
  else if (msg.t === "party_left") {
    notice("A player has left your party.");
    partySize = Math.max(1, partySize - 1);
    readySent = false;
  } else if (msg.t === "ls_start" && run?.engine) {
    desyncTold = false;
    readySent = true;
    install();
  } else if (msg.t === "ls_end") {
    uninstall();
    readySent = false;
    // "ready": a member readied again, which ends a run; his ls_start follows. Else the kill is over: the two
    // ready for the next one.
    if (msg.reason === "ready") return;
    notice("The fight with your party is over.");
    if (partySize > 1) sendReady();
  } else if (msg.t === "ls_desync" && !desyncTold) {
    desyncTold = true;
    notice("Your game is out of step with your partner's.");
  }
}

function ensureRun() {
  const current = session();
  if (run || !current) return run;
  run = createLockstepSession({
    session: current,
    buildEngine: (runConfig) => {
      const loader = (shown?.solo ?? attached?.engineRef.current)?.objTypeLoader;
      if (!loader) return null;
      return rebuildEngineAtReplayFrame(runConfig, [{ input: null, actions: [], events: [], state: {} }], 0, loader);
    },
    // A hidden tab's ticks play as they come, and are not shown.
    autoPlay: hidden,
    onTicked: (engine) => {
      if (hidden()) events = [];
      else events.push(...engine.getLastTickEvents());
    },
  });
  current.onRoomEvent(onMessage);
  return run;
}

// In a party the public chat is the party's (lobbyChat.js): its lines are the presence's chat store's.
const joinPartyChat = () =>
  setPartyChat({ chat: lobbyLink.presence?.chat ?? null, name: session()?.getSnapshot?.().you?.name ?? null, send: (text) => session()?.sendPartyChat(text) ?? { ok: false, reason: "not_sent" } });
function travel() {
  if (!ensureRun()) return;
  session().sendGame(buildPartyTravel(DUO_KIND));
  joinPartyChat();
  role = "host";
  notice("You are the host: another player joins you by your name.");
}
// The game's "Enter name:" in the chatbox (lobbyChat.js startChatPrompt).
function join() {
  startChatPrompt("Enter name", (name) => {
    if (!ensureRun()) return;
    try {
      session().sendGame(buildPartyJoin(name));
      joinPartyChat();
      role = "joining";
    } catch {
      notice("That is not a name.");
    }
  });
}
// Disband party (the host) and Leave party (a member): the party_leave of duoLeave, said in the chat.
function leaveParty() {
  const was = role;
  duoLeave();
  notice(was === "host" ? "You have disbanded your party." : "You have left the party.");
}

// The application restarts the fight (Grid.js, "Restart fight"): a run of others is left, the party too, and the
// restart is the solo fight's, on the application's own engine.
export function duoLeave() {
  if (!shown && partySize === 0 && role === null) return;
  role = null;
  setPartyChat(null);
  try {
    session()?.sendGame(buildPartyLeave());
  } catch {}
  partySize = 0;
  partyNames = {};
  readySent = false;
  uninstall();
}
export function duoAttach(next) {
  attached = next;
  if (next.kind === DUO_KIND) ensureRun();
  return () => {
    if (attached !== next) return;
    uninstall();
    attached = null;
  };
}
// A run of others is on: the game goes on unfocused or hidden (Grid.js, as in the lobby with others).
export const duoActive = () => shown !== null;
// The application's tick (Grid.js): in a run of others it is the server's, not its own clock: true when a
// tick of the run has come and waits (one is played a frame), null when no run is shown.
export const duoTickDue = () => (shown ? run.hasTick() : null);
// The application's walk target, every frame: sent the moment it changes.
export const duoSendWalk = (tile) => shown?.ui.clickTile(tile);
export const duoEngine = (engine) => (shown && shown.solo === engine ? shown.ui : engine);
export function duoNpcOptions(actorId) {
  if (actorId !== THRONE_ID || attached?.kind !== DUO_KIND || !session() || shown) return [];
  if (attached.engineRef.current?.getEncounterSnapshot?.()?.state?.phase !== "throne") return [];
  // inferred: a member's "Leave party" in place of Join, as the host's "Disband party" in place of Host party.
  if (role === "host") return [{ option: "Disband party", onClick: leaveParty }];
  if (role === "member") return [{ option: "Leave party", onClick: leaveParty }];
  return [
    { option: "Host party", onClick: travel },
    { option: "Join", onClick: join },
  ];
}
