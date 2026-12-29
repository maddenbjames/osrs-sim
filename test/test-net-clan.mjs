// client/net/clanStore.js on a real session (netSession.js) over a scripted
// WebSocket and fake timers: the members, the lines, the refusals, and what
// a dropped or stopped session leaves of them. Also that the lobby's chat
// store leaves a clan line's refusal to the clan, and the site's session as
// lobbyLink.js runs it: one socket, the lobby joined and left on it.
import assert from "node:assert/strict";

import { createNetSession } from "../client/net/netSession.js";
import { createChatStore } from "../client/net/chatStore.js";
import { createLobbyPresence } from "../client/net/index.js";
import { createLobbyLink } from "../client/net/lobbyLink.js";
import { CLAN_SYSTEM_TEXTS, createClanStore } from "../client/net/clanStore.js";
import { createClock, createFakeFetch, createFakeWebSocket, fixtureBody } from "./net-fakes.mjs";

const WELCOME = fixtureBody("valid", "welcome");
const CLAN = fixtureBody("valid", "clan-joined");

function setup() {
  const clock = createClock();
  const ws = createFakeWebSocket();
  const http = createFakeFetch();
  const session = createNetSession({ url: "wss://openscim.test/api/ws", WebSocketImpl: ws.FakeWebSocket, fetchImpl: http.fetch, now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, random: () => 0.5, lobby: false });
  const store = createClanStore({ now: clock.now });
  const chat = createChatStore({ now: clock.now, storage: null });
  session.onRoomEvent(chat.handle);
  const connect = async (welcome = WELCOME) => {
    if (["idle", "stopped"].includes(session.getSnapshot().state)) session.start();
    await clock.settle();
    const socket = ws.last();
    socket.open();
    socket.receive(welcome);
    socket.receive(CLAN);
    return socket;
  };
  return { clock, ws, session, store, chat, connect };
}

{
  const { clock, ws, session, store, chat, connect } = setup();
  const empty = store.getSnapshot();
  assert.deepEqual(empty, { name: null, you: null, members: [], lines: [], available: false, stopReason: null });
  assert.equal(store.getSnapshot(), empty, "the same object until it changes");
  assert.ok(Object.isFrozen(empty) && Object.isFrozen(empty.members));
  assert.deepEqual(store.sendClanChat("hi"), { ok: false, reason: "not_joined" }, "no session");
  assert.equal(store.getSnapshot().lines.at(-1).text, "You are not in a clan.");

  const detach = store.attach(session);
  let changes = 0;
  const off = store.subscribe(() => changes++);
  const socket = await connect();
  const joined = store.getSnapshot();
  assert.equal(joined.name, "OpenScim");
  assert.equal(joined.you, 12);
  assert.equal(joined.available, true, "in the clan, chat on");
  assert.ok(changes > 0);
  assert.equal(store.getSnapshot(), joined);
  // Sorted by name, then id; ourselves included.
  assert.deepEqual(joined.members, CLAN.members);
  socket.receive({ t: "clan_member_join", member: { id: 2, name: "Aaron" } });
  socket.receive({ t: "clan_member_join", member: { id: 1, name: "Aaron" } });
  assert.deepEqual(store.getSnapshot().members.map((member) => member.id), [1, 2, 12, 7, 31]);
  socket.receive({ t: "clan_member_leave", id: 2 });
  socket.receive({ t: "clan_member_leave", id: 99 });
  assert.deepEqual(store.getSnapshot().members.map((member) => member.id), [1, 12, 7, 31]);
  // A fresh clan_joined replaces the list.
  socket.receive({ ...CLAN, members: [{ id: 12, name: "Guest-Lumby" }] });
  assert.deepEqual(store.getSnapshot().members, [{ id: 12, name: "Guest-Lumby" }]);

  // A line: ours by the clan's member id, effects parsed, the text kept as it came.
  const sent = store.sendClanChat("red:wave:anyone for inferno");
  assert.equal(sent.ok, true);
  assert.deepEqual(socket.messages.at(-1), { t: "clan_chat", rid: sent.rid, text: "red:wave:Anyone for inferno" });
  socket.receive({ t: "clan_chat", id: 12, name: "Guest-Lumby", text: sent.text, tick: 5 });
  socket.receive({ t: "clan_chat", id: 7, name: "<col=ff0000>Bob", text: "<img=1>", tick: 6 });
  const [mine, theirs] = store.getSnapshot().lines.filter((line) => line.kind === "clan");
  assert.equal(mine.kind, "clan");
  assert.equal(mine.mine, true);
  assert.deepEqual(mine.display, { colour: "red", effect: "wave", text: "Anyone for inferno" });
  assert.equal(mine.at, clock.now());
  assert.equal(theirs.mine, false);
  assert.equal(theirs.name, "<col=ff0000>Bob");
  assert.equal(theirs.text, "<img=1>");
  assert.ok(Object.isFrozen(mine));
  assert.equal(chat.getSnapshot().lines.length, 0, "not the lobby's chat");

  // Refusals: ours before sending, the server's after; an empty line says nothing.
  assert.equal(store.sendClanChat("again").reason, "rate_limited");
  assert.deepEqual(store.getSnapshot().lines.at(-1), { seq: store.getSnapshot().lines.at(-1).seq, kind: "system", reason: "rate_limited", text: CLAN_SYSTEM_TEXTS.rate_limited, at: clock.now() });
  const count = store.getSnapshot().lines.length;
  assert.equal(store.sendClanChat("   ").reason, "empty");
  assert.equal(store.getSnapshot().lines.length, count);
  await clock.advance(4000);
  const refused = store.sendClanChat("muted line");
  socket.receive({ t: "chat_rejected", rid: refused.rid, reason: "muted" });
  assert.equal(store.getSnapshot().lines.at(-1).text, "You are muted and cannot talk.");
  assert.equal(chat.getSnapshot().lines.length, 0, "the lobby's chat store leaves it to the clan");
  // A public refusal is not the clan's.
  socket.receive({ t: "chat_rejected", reason: "not_joined" });
  assert.equal(store.getSnapshot().lines.at(-1).reason, "muted");
  assert.equal(chat.getSnapshot().lines.at(-1).text, "You are not in a lobby.");
  // Chat off: not available.
  socket.receive({ t: "notice", kind: "chat_off" });
  assert.equal(store.getSnapshot().available, false);
  socket.receive({ t: "notice", kind: "chat_on" });
  assert.equal(store.getSnapshot().available, true);

  // The cap: the last 100 clan lines.
  for (let i = 0; i < 120; i++) socket.receive({ t: "clan_chat", id: 7, name: "Bob", text: `line ${i}`, tick: i });
  const clanLines = store.getSnapshot().lines.filter((line) => line.kind === "clan");
  assert.equal(clanLines.length, 100);
  assert.equal(clanLines[0].text, "line 20");

  // Dropped: the members stay while it reconnects, but it is not available.
  socket.serverClose(1006);
  assert.equal(store.getSnapshot().available, false);
  assert.equal(store.getSnapshot().members.length, 1);
  await clock.advance(25_000); // past the room's grace: room_lost, the clan stays
  assert.equal(store.getSnapshot().members.length, 1);
  for (const other of ws.sockets.slice(1)) other.serverClose(1006);
  await clock.advance(30_000);
  await connect();
  assert.equal(store.getSnapshot().available, true);
  assert.equal(store.getSnapshot().members.length, 3, "the new clan_joined");
  assert.equal(store.getSnapshot().lines.length > 0, true, "the same user: the lines stay");

  // 4009: stopped for good; the members go, the lines stay, the reason is told.
  ws.last().serverClose(4009, "replaced");
  const replaced = store.getSnapshot();
  assert.equal(replaced.stopReason, "replaced");
  assert.equal(replaced.available, false);
  assert.deepEqual(replaced.members, []);
  assert.equal(replaced.name, null);
  assert.ok(replaced.lines.length > 0);
  assert.equal(clock.pending(), 0);

  // Another user's welcome clears the lines.
  await connect({ ...WELCOME, you: { id: 99, name: "Guest-Other" } });
  assert.equal(store.getSnapshot().stopReason, null);
  assert.deepEqual(store.getSnapshot().lines, []);

  // Detached: empty, and the session's events no longer reach it.
  detach();
  assert.deepEqual(store.getSnapshot(), empty);
  ws.last().receive({ t: "clan_chat", id: 7, name: "Bob", text: "late", tick: 1 });
  assert.deepEqual(store.getSnapshot().lines, []);
  off();
  session.stop();
  assert.equal(clock.pending(), 0);
}

// Attaching another session detaches the first.
{
  const one = setup(), two = setup();
  one.store.attach(one.session);
  one.store.attach(two.session);
  await two.connect();
  assert.equal(one.store.getSnapshot().name, "OpenScim");
  await one.connect();
  one.ws.last().receive({ t: "clan_chat", id: 7, name: "Bob", text: "from one", tick: 1 });
  assert.deepEqual(one.store.getSnapshot().lines, []);
  one.session.stop();
  two.session.stop();
}

// The site's session through lobbyLink: the clan outside the lobby, the lobby on the same socket.
function linkSetup(attachClan) {
  const clock = createClock();
  const ws = createFakeWebSocket();
  const http = createFakeFetch();
  const link = createLobbyLink({
    createPresence: (options) => createLobbyPresence({ ...options, url: "wss://openscim.test/api/ws", WebSocketImpl: ws.FakeWebSocket, fetchImpl: http.fetch, now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, random: () => 0.5, storage: null }),
    setSource: () => {},
    getSource: () => null,
    setChatSource: () => {},
    getChatSource: () => null,
    attachClan,
  });
  return { clock, ws, link };
}
const here = { playerPosition: [31, 25], playerMovementPath: [], playerFacingAngle: 0, playerEquipment: {} };
{
  const store = createClanStore();
  const { clock, ws, link } = linkSetup((session) => store.attach(session));
  const welcomeAndClan = (socket) => {
    socket.open();
    socket.receive(WELCOME);
    socket.receive(CLAN);
  };
  link.setSiteActive(true);
  link.setSiteActive(true);
  await clock.settle();
  assert.equal(ws.sockets.length, 1);
  const socket = ws.last();
  welcomeAndClan(socket);
  assert.deepEqual(socket.types(), ["hello", "clan_join"], "not the lobby: no join");
  assert.equal(store.getSnapshot().name, "OpenScim");
  // Into the lobby: join after the next lobby tick, on the same socket.
  link.setActive(true);
  link.afterTick("lobby", here, here, null, 3);
  assert.equal(socket.types().at(-1), "join");
  socket.receive({ t: "joined", rid: socket.messages.at(-1).rid, room: { id: "lobby-1", kind: "lobby", instance: 1 }, members: [] });
  assert.equal(link.presence.session.getSnapshot().state, "joined");
  // Out of it: leave; the socket and the clan stay.
  link.setActive(false);
  assert.equal(socket.types().at(-1), "leave");
  assert.equal(socket.closedWith, null);
  assert.equal(link.presence.session.getSnapshot().state, "open");
  assert.equal(store.getSnapshot().available, true);
  // A newer tab took over: stopped for good, also on entering the lobby again.
  link.setActive(true);
  socket.serverClose(4009, "replaced");
  assert.equal(link.finalStop, "replaced");
  assert.equal(store.getSnapshot().stopReason, "replaced");
  link.afterTick("lobby", here, here, null, 3);
  await clock.advance(60 * 60_000);
  assert.equal(ws.sockets.length, 1, "4009 is never retried by itself");
  // "Connect here": a new socket, the clan, and the lobby again (it is shown).
  link.resume();
  assert.equal(link.finalStop, null);
  await clock.settle();
  assert.equal(ws.sockets.length, 2);
  welcomeAndClan(ws.last());
  link.afterTick("lobby", here, here, null, 3);
  assert.deepEqual(ws.last().types(), ["hello", "clan_join", "appearance", "presence", "join"], "the look as the tick set it, the tile, join");
  // Signed out: the socket closes and the clan is emptied.
  link.setActive(false);
  link.setSiteActive(false);
  assert.equal(ws.last().closedWith?.code, 1000);
  assert.equal(store.getSnapshot().name, null);
  assert.equal(clock.pending(), 0);
}
{
  // Without the site's session, leaving the lobby closes the socket, as before.
  const { clock, ws, link } = linkSetup(() => assert.fail("no clan without the site's session"));
  link.setActive(true);
  link.afterTick("lobby", here, here, null, 3);
  await clock.settle();
  ws.last().open();
  ws.last().receive(WELCOME);
  assert.deepEqual(ws.last().types(), ["hello", "clan_join", "appearance", "presence", "join"]);
  link.setActive(false);
  assert.equal(link.presence.session.getSnapshot().state, "stopped");
  assert.equal(clock.pending(), 0);
}

console.log("ok");
