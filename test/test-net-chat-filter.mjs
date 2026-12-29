// The chat's word filter (client/net/chatFilter.js): filtered words become
// asterisks, one a character, whatever their case, look-alikes and repeats;
// harmless words that share letters with them are left alone; and the
// public and clan stores keep the masked text, so the chatbox and the text
// above the heads show it masked.
import assert from "node:assert/strict";
import { censorChat } from "../client/net/chatFilter.js";
import { createChatStore } from "../client/net/chatStore.js";
import { createClanStore } from "../client/net/clanStore.js";

// Masked: the word whole, its own length.
assert.equal(censorChat("what the fuck"), "what the ****");
assert.equal(censorChat("FUCKING hell"), "******* hell");
assert.equal(censorChat("fuuuck"), "******");
assert.equal(censorChat("$h1t happens"), "**** happens");
assert.equal(censorChat("that's bullshit!"), "that's *********");
assert.equal(censorChat("you ass"), "you ***");
assert.equal(censorChat("asses"), "*****");
assert.equal(censorChat("Retarded play"), "******** play");
assert.equal(censorChat("gz, fuck."), "gz, ****.");

// Left alone: words that start with or hold a filtered one's letters.
for (const text of ["class assist pass as", "dickens cocktail title", "night nigeria", "scrape grape", "cumulative", "spicy", "gg wp", "Hi all", ""])
  assert.equal(censorChat(text), text, text);

// The stores keep the masked text, and the effects prefix still works.
{
  const chat = createChatStore({ now: () => 1, storage: null });
  chat.handle({ type: "message", msg: { t: "chat", id: 9, name: "Other", text: "red:oh shit", tick: 1 } });
  const line = chat.getSnapshot().lines.at(-1);
  assert.match(line.display.text, /^oh \*\*\*\*$/i, JSON.stringify(line));
  assert.ok(!/shit/i.test(line.text), JSON.stringify(line));
  assert.equal(line.display.colour, "red");
}
{
  const clan = createClanStore({ now: () => 1 });
  const events = new Set();
  clan.attach({
    onRoomEvent: (fn) => (events.add(fn), () => events.delete(fn)),
    subscribe: () => () => {},
    getSnapshot: () => ({ state: "open", inClan: true, chatEnabled: true, stopReason: null }),
  });
  events.forEach((fn) => fn({ type: "message", msg: { t: "clan_chat", id: 3, name: "Ann", text: "fuck this boss", tick: 1 } }));
  const line = clan.getSnapshot().lines.at(-1);
  assert.equal(line.text, "**** this boss");
  assert.equal(line.display.text, "**** this boss");
}
