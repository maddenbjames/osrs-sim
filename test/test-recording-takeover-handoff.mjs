// A page that opened the simulator at /?takeover=opener hands it a recorded fight up to a tick (replay/
// recordingTakeover.js), and the simulator starts that fight there: the opener is told it is ready, sends the
// recording, and is told the result; the fight's engine has the player and the boss as the recording had them.
// Only the page that opened it is listened to. Framed at /?takeover=parent, the framing page does the same. The recording is test/vardorvis-recording.mjs's.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";
import { writeVardorvisFight } from "./vardorvis-recording.mjs";

const origin = process.env.TEST_ORIGIN;
const { text, meAt } = writeVardorvisFight();
const upTo = (tick) => text.split("\n").filter((line) => JSON.parse(line).t <= tick).join("\n");
const browser = await chromium.launch(browserOptions);

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  const opener = await context.newPage();
  await opener.goto(origin + "/robots.txt"); // any page of the site's: the opener's origin needs no more
  const popup = context.waitForEvent("page");
  await opener.evaluate(
    ([url, recording]) => {
      window.messages = [];
      const sim = window.open(url, "sim");
      window.addEventListener("message", (event) => {
        window.messages.push(event.data);
        if (event.data?.type === "openscim:takeover-ready") sim.postMessage({ type: "openscim:takeover", version: 1, recording, tick: 62 }, "*");
      });
    },
    [origin + "/?takeover=opener", upTo(62)],
  );
  const sim = await popup;
  const errors = [];
  sim.on("pageerror", (error) => errors.push(error.stack));
  await sim.route("**/engine/SimulationEngine.js*", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const marker = "this.encounter = options.encounter;";
    assert.ok(body.includes(marker));
    await route.fulfill({ response, body: body.replace(marker, marker + "if (options.encounter.takeover) window.engine = this;") });
  });
  await opener.waitForFunction(() => window.messages.some((message) => message?.type === "openscim:takeover-result"), null, { timeout: 60000 });
  const result = (await opener.evaluate(() => window.messages)).find((message) => message.type === "openscim:takeover-result");
  assert.deepEqual(result, { type: "openscim:takeover-result", version: 1, ok: true, kind: "vardorvis_awakened", tick: 62, notes: ["rune-pouch-quiver-blowpipe", "timers"] });
  await sim.waitForFunction(() => window.engine, null, { timeout: 60000 });
  const state = await sim.evaluate(() => {
    const player = engine.player(), boss = engine.worldState.getNpc("vardorvis");
    return { kind: engine.encounter.kind, player: player.position, prayers: [player.activePrayer, player.offensivePrayer], boss: boss.position, hp: boss.vitals.hp, heads: [...engine.worldState.actors.keys()].filter((key) => key.startsWith("vardorvis-head")).length };
  });
  assert.deepEqual(state, { kind: "vardorvis_awakened", player: meAt(62), prayers: ["ProtectMelee", "Piety"], boss: [37, 29], hp: 1400 - 351, heads: 1 });
  await sim.waitForURL(/\/vardorvis\/awakened\/$/, { timeout: 60000 });

  // A message from any other page is not taken over.
  const before = await sim.evaluate(() => engine.encounter.takeover.boss.hp);
  await sim.evaluate((recording) => window.postMessage({ type: "openscim:takeover", version: 1, recording, tick: 21 }, "*"), upTo(21));
  await sim.waitForTimeout(500);
  assert.equal(await sim.evaluate(() => engine.encounter.takeover.boss.hp), before);
  assert.deepEqual(errors, []);

  // Framed at /?takeover=parent, the page that frames it hands it over the same way.
  const framing = await context.newPage();
  await framing.route("**/engine/SimulationEngine.js*", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    await route.fulfill({ response, body: body.replace("this.encounter = options.encounter;", "this.encounter = options.encounter;if (options.encounter.takeover) window.engine = this;") });
  });
  await framing.goto(origin + "/robots.txt");
  await framing.evaluate(
    ([url, recording]) => {
      window.messages = [];
      const frame = document.createElement("iframe");
      Object.assign(frame, { src: url, width: 1000, height: 700 });
      window.addEventListener("message", (event) => {
        window.messages.push(event.data);
        if (event.data?.type === "openscim:takeover-ready") frame.contentWindow.postMessage({ type: "openscim:takeover", version: 1, recording, tick: 21 }, "*");
      });
      document.body.append(frame);
    },
    [origin + "/?takeover=parent", upTo(21)],
  );
  await framing.waitForFunction(() => window.messages.some((message) => message?.type === "openscim:takeover-result"), null, { timeout: 60000 });
  const framed = framing.frames().find((frame) => frame !== framing.mainFrame());
  await framed.waitForFunction(() => window.engine, null, { timeout: 60000 });
  assert.equal(await framed.evaluate(() => engine.worldState.getNpc("vardorvis").vitals.hp), 1400 - 51);
  console.log("a recording handed over by the opener, or the framing page, was taken over at its tick");
} finally {
  await browser.close();
}
