// The site's clan chat as this tab shows it: the clan's name, its members
// online and its chat lines. Fed by the session's events (netSession.js,
// clan_joined and the messages after it); read by the UI through
// subscribeClan/getClanSnapshot (useSyncExternalStore).
//
//   clan.attach(session)    follow this session; returns detach, which also
//                           empties the store
//   subscribeClan(fn)       fn() after every change; returns unsubscribe
//   getClanSnapshot()       frozen, the same object until something changes:
//     name        the clan's name from clan_joined, or null
//     you         our own member id in the clan, or null
//     members     [{ id, name }] online, sorted by name, then id; ourselves
//                 included
//     lines       ClanLine | SystemLine, oldest first
//     available   in the clan with chat on: the input line is ours
//     stopReason  the session's stopReason ("replaced", "session_ended", ...)
//                 or null
//   sendClanChat(raw)       a line as typed, without the "//" the UI strips:
//                           { ok: true, ... } as session.sendClanChat answers,
//                           else { ok: false, reason }. A refusal other than
//                           "empty" adds a SystemLine.
//
// ClanLine (frozen): { seq, kind: "clan", id, name, text, display, tick, at,
//   mine }. name and text are the server's, untrusted plain text, shown as
//   received: never through a markup or game tag parser. display is
//   parseChatEffects(text).
// SystemLine (frozen): { seq, kind: "system", reason, text, at }.
//
// A fresh clan_joined replaces the members. A dropped connection keeps them
// while the session reconnects; a stopped session has none. A welcome for
// another user clears the lines.
import { parseChatEffects } from "./chatText.js";
import { censorChat } from "./chatFilter.js";
import { CHAT_LOG_MAX, CHAT_SYSTEM_TEXTS } from "./chatStore.js";

// Ours, not the game's: the lines shown for a refusal of a clan line. Plain text.
export const CLAN_SYSTEM_TEXTS = Object.freeze({
  too_long: CHAT_SYSTEM_TEXTS.too_long,
  empty: CHAT_SYSTEM_TEXTS.empty,
  rate_limited: CHAT_SYSTEM_TEXTS.rate_limited,
  chat_off: "Chat is switched off.",
  not_joined: "You are not in a clan.",
  muted: CHAT_SYSTEM_TEXTS.muted,
  not_sent: CHAT_SYSTEM_TEXTS.not_sent,
});

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id - b.id);

export function createClanStore({ now = Date.now } = {}) {
  let session = null;
  let name = null, you = null;
  let members = new Map(); // id -> { id, name }
  let lines = [];
  let seq = 0;
  let ownUser = null; // the welcome's you.id
  let snapshot = null;
  const listeners = new Set();

  const publish = () => {
    snapshot = null;
    for (const listener of [...listeners]) listener();
  };
  // OBS (the game's client): it keeps the last 100 messages of each type, and
  // shows them in the order they came (chatStore.js CHAT_LOG_MAX). Here a type is a line's kind.
  const push = (line) => {
    lines.push(line);
    if (lines.filter((other) => other.kind === line.kind).length > CHAT_LOG_MAX) lines.splice(lines.findIndex((other) => other.kind === line.kind), 1);
    publish();
  };
  const system = (reason) => {
    const text = CLAN_SYSTEM_TEXTS[reason];
    if (text) push(Object.freeze({ seq: ++seq, kind: "system", reason, text, at: now() }));
  };
  const forgetClan = () => {
    if (name === null && you === null && !members.size) return;
    name = you = null;
    members = new Map();
    publish();
  };

  const apply = {
    welcome(msg) {
      if (ownUser !== null && ownUser !== msg.you.id && lines.length) {
        lines = [];
        publish();
      }
      ownUser = msg.you.id;
    },
    clan_joined(msg) {
      name = msg.name;
      you = msg.you;
      members = new Map(msg.members.map((member) => [member.id, Object.freeze({ ...member })]));
      publish();
    },
    clan_member_join(msg) {
      members.set(msg.member.id, Object.freeze({ ...msg.member }));
      publish();
    },
    clan_member_leave(msg) {
      if (members.delete(msg.id)) publish();
    },
    clan_chat(msg) {
      push(
        Object.freeze({
          seq: ++seq,
          kind: "clan",
          id: msg.id,
          name: msg.name,
          // The word filter (chatFilter.js) before anything shows it.
          text: censorChat(msg.text),
          display: Object.freeze(parseChatEffects(censorChat(msg.text))),
          tick: msg.tick,
          at: now(),
          mine: msg.id === you,
        }),
      );
    },
  };

  const onEvent = (event) => {
    if (event?.type !== "message") return; // room_lost is the lobby's: the clan stays
    if (event.clan && event.msg?.t === "chat_rejected") return system(event.msg.reason);
    apply[event.msg?.t]?.(event.msg);
  };
  let last = null; // the session snapshot last seen
  const onSession = () => {
    const next = session?.getSnapshot?.() ?? null;
    if (next === last) return;
    const changed = !last || next?.inClan !== last.inClan || next?.chatEnabled !== last.chatEnabled || next?.stopReason !== last.stopReason;
    last = next;
    if (next?.state === "stopped") forgetClan();
    if (changed) publish();
  };

  let detachLast = null;
  return {
    attach(next) {
      detachLast?.();
      session = next;
      const offEvents = session.onRoomEvent(onEvent);
      const offSession = session.subscribe(onSession);
      onSession();
      const detach = () => {
        if (session !== next) return;
        offEvents();
        offSession();
        session = last = detachLast = null;
        name = you = ownUser = null;
        members = new Map();
        lines = [];
        publish();
      };
      detachLast = detach;
      return detach;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot() {
      if (snapshot) return snapshot;
      const state = session?.getSnapshot?.() ?? null;
      snapshot = Object.freeze({
        name,
        you,
        members: Object.freeze([...members.values()].sort(byName)),
        lines: Object.freeze([...lines]),
        available: state?.inClan === true && state.chatEnabled === true,
        stopReason: state?.stopReason ?? null,
      });
      return snapshot;
    },
    sendClanChat(raw) {
      let result;
      try {
        result = session ? session.sendClanChat(raw) : { ok: false, reason: "not_joined" };
      } catch {
        result = { ok: false, reason: "not_sent" };
      }
      if (!result?.ok && result?.reason !== "empty") system(result?.reason ?? "not_sent");
      return result;
    },
  };
}

export const clan = createClanStore();
export const subscribeClan = (fn) => clan.subscribe(fn);
export const getClanSnapshot = () => clan.getSnapshot();
export const sendClanChat = (raw) => clan.sendClanChat(raw);
