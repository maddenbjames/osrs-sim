// The lobby's public chat as the bundles show it: the chatbox's input line
// and lines (Grid.js Chatbox) and the text above the speakers' heads (the
// lobby scene, rendering.js). One source, the presence of lobbyLink.js while
// it is active; nothing without one, and the chatbox is then as before.
//
//   setLobbyChatSource(presence | null)    lobbyLink.js: { session, chat } (index.js)
//   getLobbyChatSource()
//   subscribeLobbyChat(fn), getLobbyChatSnapshot()
//                                          the chatbox, through useSyncExternalStore:
//     available  signed in, in the lobby, the server's chat on: the input line is ours
//     name       our own name (the welcome's), the input line's "<name>: "
//     maxChars   the welcome's chat_max_chars
//     draft      what is typed and not sent yet; kept while the line is away
//     lines      the chatbox entries, oldest first, in the shape of the
//                chatbox's own (Grid.js ChatLogProjection): { key, kind,
//                speaker?, segments: [{ text }] }; the keys start with "net:",
//                the clan's with "clan:" ({ kind: "clan", channel, speaker }),
//                our notices outside the lobby with "notice:"
//   setLobbyChatDraft(text)                at most maxChars characters are kept
//   sendLobbyChat()                        Enter: the draft through session.sendChat;
//                                          a refusal of ours becomes a game line
//   chatKeyStartsTyping(event, keybinds)   whether a key pressed outside the
//                                          input line goes to it (a character no
//                                          keybind uses)
//   lobbyChatOverheadText(id, now?)        the text above player id (null: our own)
//                                          as the overlay draws it, or null
//   createChatboxMerge(now?)               the chatbox's lines and ours, in time order
//   setClanChatFilter(mode)                the Clan stone: "on" or "off" (snapshot.clanFilter)
//   startChatPrompt(label, onSubmit)       the game's chatbox prompt ("Enter name"): the input line
//                                          reads "<label>: <typed>*" and Enter hands the text to
//                                          onSubmit, not to the chat; an empty Enter cancels
//   cancelChatPrompt()                     Escape: the prompt goes, nothing is sent
//   setPartyChat({ chat, send, name } | null) duoLink.js, in a party of a fight: outside the lobby the
//                                          public chat is the party's (its lines and Enter's line)
//   lobbyChatOverheadTextByName(name, now?) the text above the party member of that name
//
// The clan's chat (clanStore.js) is in the chatbox on every page, the
// lobby's or not: its lines merged in by time ({ kind: "clan", channel }),
// its refusals as game lines, and a line typed with "//" in front sent to
// it. Outside the lobby the input line is the clan's: our member name, and
// available while the clan's chat is on.
//
// Names and texts are the server's, untrusted plain text: they go into
// segments as text, which the chatbox renders as React text and the
// overlay as textContent, never as markup.
import { chatLength } from "./chatText.js";
import { overheadChatText } from "./chatEffects.js";
import { CHAT_LOG_MAX } from "./chatStore.js";
import { getClanSnapshot, sendClanChat, subscribeClan } from "./clanStore.js";
import { censorChat } from "./chatFilter.js";

let source = null;
// The chat store of the last lobby left: its lines stay in the chatbox on the
// other pages, so leaving the lobby does not clear the history.
let heldChat = null;
let unsubscribe = [];
let draft = "";
let snapshot = null;
let chatPrompt = null; // { label, onSubmit } while the chatbox asks for a text
let partyChat = null; // { chat, send(text) } while in a party of a fight (duoLink.js)
let partyUnsubscribe = null;
export function setPartyChat(next) {
  partyUnsubscribe?.();
  partyChat = next ?? null;
  partyUnsubscribe = partyChat?.chat?.subscribe?.(notify) ?? null;
  notify();
}
// The chat store outside the lobby: the party's in a fight of several, else the lobby's kept.
const outsideChat = () => partyChat?.chat ?? heldChat;
let promptView = null; // { base, value }: the snapshot under the prompt, the same object while nothing changes
// The chatbox draws it over its whole lines area (Grid.js ChatPromptView, from snapshot.prompt); the input line
// keeps its field for the keys.
const PROMPT_MAX_CHARS = 24;
const listeners = new Set();
// Entries by line object: the same line gives the same entry, so the
// chatbox's memoised lines are not drawn again.
let entries = new WeakMap();

const notify = () => {
  snapshot = null;
  for (const listener of [...listeners]) listener();
};
subscribeClan(notify);
// Our own game lines outside the lobby (the lobby's go to its chat store); duoLink.js adds the party's.
let notices = [];
let noticeSeq = 0;
export function addNotice(text) {
  notices = [...notices, Object.freeze({ key: `notice:${++noticeSeq}`, kind: "game", segments: Object.freeze([Object.freeze({ text })]), at: Date.now() })].slice(-CHAT_LOG_MAX);
  notify();
}
// Ours, not the game's: a public line typed outside the lobby.
export const PUBLIC_CHAT_LOBBY_ONLY = "Public chat works only in the lobby. Start a line with // to talk to your clan.";

export function lobbyChatOverheadTextByName(name, now = Date.now()) {
  const line = partyChat?.chat?.overheadForName?.(name, now);
  return line ? overheadChatText(line.display, now - line.at, now) : null;
}

export function setLobbyChatSource(next) {
  next = next ?? null;
  if (next === source) return;
  for (const off of unsubscribe) off();
  unsubscribe = [];
  heldChat = next ? null : (source?.chat ?? heldChat);
  source = next;
  entries = new WeakMap();
  const on = (target) => target?.subscribe?.(notify);
  unsubscribe = (source ? [on(source.session), on(source.chat)] : [on(heldChat)]).filter((off) => typeof off === "function");
  notify();
}
export const getLobbyChatSource = () => source;

export function subscribeLobbyChat(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const EMPTY = Object.freeze({ available: false, name: null, maxChars: 0, draft: "", lines: Object.freeze([]), filter: "on", tab: "all" });

// The stone whose lines the chatbox shows, left to right as the game has them.
// OBS (the game's client): one list of messages in the order they came; a tab
// shows those of its types. Here: "game" every line that is not a player's,
// "public" the public lines, "clan" the clan's, "all" every line; the
// others have no lines yet.
export const CHAT_VIEW_TABS = Object.freeze(["all", "game", "public", "private", "channel", "clan", "trade"]);
let tab = "all";
export function setLobbyChatTab(next) {
  if (!CHAT_VIEW_TABS.includes(next)) return false;
  if (next !== tab) {
    tab = next;
    notify();
  }
  return true;
}
// The merged lines of the chatbox (the fight's and ours) that a tab shows.
export function chatboxTabLines(lines, view) {
  if (view === "all" || !CHAT_VIEW_TABS.includes(view)) return lines;
  if (view === "game") return lines.filter((entry) => entry.kind !== "public" && entry.kind !== "clan");
  if (view === "public" || view === "clan") return lines.filter((entry) => entry.kind === view);
  return [];
}
// "Clear history" on the Public stone.
export const clearLobbyChatHistory = (kind = "public") => source?.chat?.clearHistory?.(kind) === true;

function entryOf(line, channel) {
  let entry = entries.get(line);
  if (!entry) {
    const segments = Object.freeze([Object.freeze({ text: line.kind === "system" || line.kind === "game" ? line.text : line.display.text })]);
    if (line.kind === "clan") entry = Object.freeze({ key: `clan:${line.seq}`, kind: "clan", channel, speaker: censorChat(line.name), segments, at: line.at });
    else if (channel !== undefined) entry = Object.freeze({ key: `clan:${line.seq}`, kind: "game", segments, at: line.at });
    else if (line.kind === "public") entry = Object.freeze({ key: `net:${line.seq}`, kind: "public", speaker: censorChat(line.name), segments, at: line.at });
    else entry = Object.freeze({ key: `net:${line.seq}`, kind: "game", segments, at: line.at });
    entries.set(line, entry);
  }
  return entry;
}

// Lists each oldest first, merged by when their lines came.
function byTime(...lists) {
  lists = lists.filter((list) => list.length);
  if (lists.length < 2) return lists[0] ?? [];
  return lists.flat().sort((a, b) => a.at - b.at); // stable: equal times keep their list's order
}

export function startChatPrompt(label, onSubmit) {
  chatPrompt = { label, onSubmit };
  draft = "";
  notify();
}
export function cancelChatPrompt() {
  if (!chatPrompt) return false;
  chatPrompt = null;
  draft = "";
  notify();
  return true;
}
export function getLobbyChatSnapshot() {
  const base = getChatSnapshot();
  if (!chatPrompt) return base;
  // Keyed by the draft too: outside the lobby with nothing to show the base is the one EMPTY, without the draft.
  if (promptView?.base !== base || promptView.draft !== draft)
    promptView = { base, draft, value: Object.freeze({ ...base, available: true, name: chatPrompt.label, maxChars: PROMPT_MAX_CHARS, draft, prompt: Object.freeze({ label: chatPrompt.label, draft }) }) };
  return promptView.value;
}
function getChatSnapshot() {
  if (snapshot) return snapshot;
  const clan = getClanSnapshot();
  // The Clan stone set to "off": the clan's lines (its refusals included) are not shown.
  const clanLines = clanFilter === "off" ? [] : clan.lines.map((line) => entryOf(line, clan.name ?? ""));
  if (!source) {
    const name = clan.members.find((member) => member.id === clan.you)?.name ?? partyChat?.name ?? null;
    const heldLines = (outsideChat()?.getSnapshot?.().lines ?? []).map((line) => entryOf(line));
    if (name === null && !clanLines.length && !notices.length && !heldLines.length)
      return (snapshot = tab === "all" && clanFilter === "on" ? EMPTY : Object.freeze({ ...EMPTY, tab, clanFilter }));
    return (snapshot = Object.freeze({ ...EMPTY, available: name !== null && (clan.available || partyChat !== null), name, draft, lines: Object.freeze(byTime(heldLines, clanLines, notices)), tab, clanFilter }));
  }
  const session = source.session?.getSnapshot?.() ?? null;
  const lines = source.chat?.getSnapshot?.().lines ?? [];
  const available = !!session && session.chatEnabled === true && !!session.you && session.state !== "stopped";
  snapshot = Object.freeze({
    available,
    name: session?.you?.name ?? null,
    maxChars: session?.limits?.chat_max_chars ?? 0,
    draft,
    lines: Object.freeze(byTime(lines.map((line) => entryOf(line)), clanLines)),
    // The Public stone's mode: "on" | "friends" | "off" | "hide".
    filter: source.chat?.getSnapshot?.().filter ?? "on",
    tab,
    clanFilter,
  });
  return snapshot;
}

// The Clan stone: "on" shows the clan's lines, "off" shows none of them;
// a line can still be sent to the clan. Its right-click menu, as the Public
// stone's (inferred: the Public menu's wording, to confirm by OBS). The mode
// is kept in this browser under CLAN_FILTER_STORAGE_KEY.
export const CLAN_CHAT_MODES = Object.freeze([
  Object.freeze({ mode: "on", entry: "Show all", label: "On", colour: "#0dc10d" }),
  Object.freeze({ mode: "off", entry: "Show none", label: "Off", colour: "#ff0000" }),
]);
export const CLAN_FILTER_STORAGE_KEY = "openscim.chat.clan";
let clanFilter = (() => {
  try {
    return globalThis.localStorage?.getItem(CLAN_FILTER_STORAGE_KEY) === "off" ? "off" : "on";
  } catch {
    return "on";
  }
})();
export function setClanChatFilter(mode) {
  if (!CLAN_CHAT_MODES.some((entry) => entry.mode === mode)) return false;
  if (mode !== clanFilter) {
    clanFilter = mode;
    try {
      globalThis.localStorage?.setItem(CLAN_FILTER_STORAGE_KEY, mode);
    } catch {
      // Private window or blocked storage: the mode lasts this page load.
    }
    entries = new WeakMap();
    notify();
  }
  return true;
}

// The Public stone: its modes in the order of the game's menu, each with the
// menu's entry, the stone's label and the label's colour. WIKI (Chat
// Interface, Public): the entries. inferred: the labels' colours, but "On",
// which is the chatbox's own green.
export const PUBLIC_CHAT_MODES = Object.freeze([
  Object.freeze({ mode: "on", entry: "Show standard", label: "On", colour: "#0dc10d" }),
  Object.freeze({ mode: "friends", entry: "Show friends", label: "Friends", colour: "#ffff00" }),
  Object.freeze({ mode: "off", entry: "Show none", label: "Off", colour: "#ff0000" }),
  Object.freeze({ mode: "hide", entry: "Hide", label: "Hide", colour: "#00ffff" }),
]);
export const setLobbyChatFilter = (mode) => source?.chat?.setFilter?.(mode) === true;

// The first maxChars characters (Unicode scalar values, as the server
// counts); the game takes no more than that on the input line.
export function clampDraft(text, maxChars) {
  if (typeof text !== "string") return "";
  if (!(maxChars > 0) || chatLength(text) <= maxChars) return text;
  return [...text].slice(0, maxChars).join("");
}

export function setLobbyChatDraft(text) {
  const next = clampDraft(text, getLobbyChatSnapshot().maxChars);
  if (next === draft) return;
  draft = next;
  notify();
}

// { ok, reason?, text? } as session.sendChat answers. An empty line is not
// sent and says nothing (the game ignores Enter on an empty input line);
// any other refusal shows as a game line of the chatbox. The draft is
// cleared once sent and kept when refused, to be sent again.
// WIKI (Clan chat): a line that starts with "//" goes to the clan; it is
// sent without them, through sendClanChat, which shows its own refusals.
// The maintainer's (2026-11-28): "/gc " does the same as "//".
// WIKI (Chat Interface; to confirm by OBS): with the Clan stone selected,
// every line typed goes to the clan, prefix or not.
// Outside the lobby any other line stays typed, with a game line of ours.
const CLAN_PREFIX = /^(?:\/\/|\/gc(?:\s+|$))/i;
export function sendLobbyChat() {
  if (chatPrompt) {
    const { onSubmit } = chatPrompt;
    const text = draft.trim();
    cancelChatPrompt();
    if (text) onSubmit(text);
    return { ok: text !== "" };
  }
  if (!getLobbyChatSnapshot().available) return { ok: false, reason: "chat_off" };
  if (draft.trim() === "") return { ok: false, reason: "empty" };
  const prefix = CLAN_PREFIX.exec(draft)?.[0];
  if (prefix !== undefined || tab === "clan") {
    const result = sendClanChat(draft.slice(prefix?.length ?? 0));
    if (result?.ok) setLobbyChatDraft("");
    return result;
  }
  if (!source && partyChat) {
    let result;
    try {
      result = partyChat.send(draft);
    } catch {
      result = { ok: false, reason: "not_sent" };
    }
    if (result?.ok) setLobbyChatDraft("");
    else if (result?.reason !== "empty") partyChat.chat?.addSystemLine?.(result?.reason ?? "not_sent");
    return result;
  }
  if (!source) {
    addNotice(PUBLIC_CHAT_LOBBY_ONLY);
    return { ok: false, reason: "not_in_lobby" };
  }
  let result;
  try {
    result = source.session.sendChat(draft);
  } catch {
    result = { ok: false, reason: "not_sent" };
  }
  if (result?.ok) setLobbyChatDraft("");
  else if (result?.reason !== "empty") source.chat?.addSystemLine?.(result?.reason ?? "not_sent");
  return result;
}

// Whether a key pressed with focus outside any field types into the input
// line: one printable character, no Ctrl, Alt or Meta. Space never starts a
// line. As in the game, where every letter typed goes to the chat: a letter a
// keybind also uses (W, A, S, D of the camera, a plugin's X) types too while
// the lobby's chat is there (the maintainer's, 2026-11-27; it kept its
// binding before, and the first letter of a line was lost). The same on every
// page where the chat is there, a fight's included (the maintainer's,
// 2026-11-28): a letter a fight's keybind uses types instead.
export function chatKeyStartsTyping(event) {
  if (!event || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return false;
  const key = event.key;
  return typeof key === "string" && [...key].length === 1 && !/\s/u.test(key) && !/\p{C}/u.test(key);
}

// The text above player id (null: our own) now, as the overlay's
// overheadTexts take it ({ text, textColor, segments?, transform?,
// clipPath? }), or null: none, past its time, or filtered out.
export function lobbyChatOverheadText(id, now = Date.now()) {
  const chat = source?.chat ?? partyChat?.chat;
  if (!chat) return null;
  const own = id === null;
  if (own) id = source ? (source.session?.getSnapshot?.().you?.id ?? null) : (chat.ownId ?? null);
  if (id === null || id === undefined) return null;
  const line = chat.overheadFor(id, now);
  if (!line) return null;
  return overheadChatText(line.display, now - line.at, now);
}

// The chatbox shows two kinds of lines: the fight's game messages, which
// follow its replay (Grid.js ChatLogProjection), and ours, which follow the
// clock. A game line is placed by when it was first shown, ours by when it
// came; a game line and one of ours at the same moment, the game line first.
// The merge returns the game lines themselves when there are none of ours.
export function createChatboxMerge(now = Date.now) {
  const seen = new Map();
  let lastGame = null, lastNet = null, last = null;
  return (game, net) => {
    if (!net || net.length === 0) return game;
    if (game === lastGame && net === lastNet) return last;
    const t = now();
    const keys = new Set();
    for (const entry of game) {
      keys.add(entry.key);
      if (!seen.has(entry.key)) seen.set(entry.key, t);
    }
    for (const key of seen.keys()) if (!keys.has(key)) seen.delete(key);
    const out = [];
    let i = 0, j = 0;
    while (i < game.length || j < net.length) {
      if (j >= net.length || (i < game.length && seen.get(game[i].key) <= net[j].at)) out.push(game[i++]);
      else out.push(net[j++]);
    }
    [lastGame, lastNet, last] = [game, net, out];
    return out;
  };
}
