// The site's session in the application: signed in (/api/auth/me and
// /api/meta answered here) with a scripted WebSocket.
//
// 1. On a fight's page, not the lobby: one socket, hello then clan_join, and
//    no join.
// 2. Into the lobby (the browser's Back to "/"): join on the same socket.
// 3. Out of it to a fight again: leave, and the socket stays open for the clan.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";
import { fixtureBody } from "./net-fakes.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  await page.route("**/api/auth/me", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { id: 1, name: "Tester" } }) }));
  await page.route("**/api/meta", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ features: { realtime: true } }) }));
  await page.addInitScript(
    ({ welcome, clanJoined }) => {
      const Real = window.WebSocket;
      window.apiWsFrames = [];
      window.apiWsCount = 0;
      window.WebSocket = class extends EventTarget {
        constructor(url, protocols) {
          if (!String(url).includes("/api/ws")) return new Real(url, protocols);
          super();
          this.url = String(url);
          this.readyState = 0;
          window.apiWsCount++;
          window.apiWs = this;
          setTimeout(() => {
            this.readyState = 1;
            this.onopen?.({});
          }, 10);
        }
        reply(msg) {
          setTimeout(() => this.onmessage?.({ data: JSON.stringify(msg) }), 5);
        }
        send(text) {
          const msg = JSON.parse(text);
          window.apiWsFrames.push(msg);
          if (msg.t === "hello") this.reply(welcome);
          if (msg.t === "clan_join") this.reply(clanJoined);
          if (msg.t === "join") this.reply({ t: "joined", rid: msg.rid, room: { id: "lobby-1", kind: "lobby", instance: 1 }, members: [] });
        }
        close() {
          this.readyState = 3;
          window.apiWsClosed = true;
        }
      };
      window.WebSocket.OPEN = 1;
    },
    { welcome: fixtureBody("valid", "welcome"), clanJoined: fixtureBody("valid", "clan-joined") },
  );
  const types = () => page.evaluate(() => window.apiWsFrames.map((msg) => msg.t).filter((t) => t !== "ping"));
  const navigate = (path) =>
    page.evaluate((path) => {
      history.pushState(null, "", path);
      dispatchEvent(new PopStateEvent("popstate"));
    }, path);

  // --- 1. a fight's page: the clan, not the lobby ----------------------------------------
  await page.goto(origin + "/vardorvis/");
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 120000 });
  await page.waitForFunction(() => window.apiWsFrames.some((msg) => msg.t === "clan_join"), null, { timeout: 30000 });
  // Long enough for a join to have gone, were one to go.
  await page.waitForTimeout(1500);
  assert.deepEqual(await types(), ["hello", "clan_join"]);
  assert.equal(await page.evaluate(() => window.apiWsCount), 1);

  // --- 2. the lobby: join, on the same socket -----------------------------------------------
  await navigate("/");
  await page.waitForFunction(() => window.apiWsFrames.some((msg) => msg.t === "join"), null, { timeout: 120000 });
  await page.waitForFunction(async () => (await import("/net/lobbyLink.js")).lobbyLink.presence?.session.getSnapshot().state === "joined", null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => window.apiWsCount), 1, "the same socket");

  // --- 3. a fight again: leave; the socket stays ------------------------------------------
  await navigate("/vardorvis/");
  await page.waitForFunction(() => window.apiWsFrames.some((msg) => msg.t === "leave"), null, { timeout: 120000 });
  const state = await page.evaluate(async () => (await import("/net/lobbyLink.js")).lobbyLink.presence.session.getSnapshot());
  assert.equal(state.state, "open");
  assert.equal(state.inClan, true);
  assert.equal(await page.evaluate(() => window.apiWsClosed === true), false, "the socket stays open");
  assert.equal(await page.evaluate(() => window.apiWsCount), 1);
  const sent = await types();
  assert.equal(sent.filter((t) => t === "clan_join").length, 1);
  assert.equal(sent.at(-1), "leave");
  assert.deepEqual(errors, []);
  await page.close();
} finally {
  await browser.close();
}
console.log("ok");
