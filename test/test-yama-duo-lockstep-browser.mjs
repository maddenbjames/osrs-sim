// Yama duo over the wire, two pages and a fake server: each page signed in,
// on /yama-full/, its /api/ws answered by this test, which plays the server
// (party_state, ls_start to both, each page's ls_cmd relayed in an ls_tick
// every 600 ms). The host takes "Host party" on the throne, the other "Join" and
// the host's name; both send their loadouts and the run starts on both. Then:
// each draws the other, the second page's state is its own player's, a prayer
// and a walk of the second page reach the first page's engine, and both
// engines hash alike, tick for tick (the hashes they send, and at the end).
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";
import { fixtureBody } from "./net-fakes.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);
const welcome = fixtureBody("valid", "welcome");
const pong = fixtureBody("valid", "pong");
const RUN_TICKS = 260;

// The server: who is who, the commands of the open tick, the hashes each member sent.
const server = { pages: [], members: [], ready: new Map(), open: [], tick: 0, hashes: new Map(), timer: null, hold: false };
const toPage = (index, msg) => server.pages[index].evaluate((m) => window.apiWs?.reply(m), msg);
const toAll = (msg) => Promise.all(server.pages.map((page, index) => toPage(index, msg)));
const partyState = () => ({ t: "party_state", encounter: "yama_full", host: 0, members: server.members.map(({ slot, name }) => ({ slot, name })) });
async function fromPage(index, name, msg) {
  if (msg.t === "hello") return toPage(index, welcome);
  if (msg.t === "ping") return toPage(index, { ...pong, ts: msg.ts });
  if (msg.t === "party_travel") {
    server.members = [{ slot: 0, name, page: index }];
    return toPage(index, partyState());
  }
  if (msg.t === "party_join") {
    assert.equal(msg.name, server.members[0]?.name, "joins the host by his name");
    server.members.push({ slot: 1, name, page: index });
    return toAll(partyState());
  }
  const member = server.members.find((each) => each.page === index);
  if (msg.t === "ls_ready" && member) {
    server.ready.set(member.slot, msg);
    if (server.ready.size < 2 || server.hold) return;
    return startRun();
  }
  if (msg.t === "ls_cmd" && member) {
    if (msg.c.type === "walk") (server.walks ??= []).push({ slot: member.slot, at: Date.now(), tick: server.tick });
    server.open.push({ slot: member.slot, c: msg.c });
    (server.commands ??= []).push([member.slot, server.tick, msg.c]);
  }
  if (msg.t === "ls_hash" && member) (server.hashes.get(msg.n) ?? server.hashes.set(msg.n, new Map()).get(msg.n)).set(member.slot, msg.h);
  if (msg.t === "party_leave") (server.left ??= []).push(index);
  // Public chat in a party: to every member, the sender included, as the server's chat message.
  if (msg.t === "chat" && member) {
    (server.chats ??= []).push([member.slot, msg.text]);
    await Promise.all(server.members.map((each) => toPage(each.page, { t: "chat", id: 100 + member.slot, name: member.name, text: msg.text, tick: server.tick })));
  }
}
// Both ready: the run starts on both pages and ticks every 600 ms.
async function startRun({ tick = true } = {}) {
  {
    const players = [...server.ready].map(([slot, ready]) => ({ slot, loadout: ready.loadout }));
    const seeds = server.ready.get(0).seeds;
    for (const each of server.members) await toPage(each.page, { t: "ls_start", encounter: "yama_full", seed: 4242, seeds, slot: each.slot, players, tick_ms: 600 });
    if (tick) startTicking();
  }
}
// Both players' hitpoints in a page's run ({ id: hp }), set alike on both pages between two ticks so the engines stay
// alike.
const setHitpoints = (page, hp) =>
  page.evaluate((hp) => {
    const run = window.engines.at(-1);
    for (const [id, value] of Object.entries(hp))
      for (const into of [run.worldState.actors.get(id).vitals, run.worldState.actors.get(id).stats.hitpoints])
        Object.assign(into, "maxHp" in into ? { hp: value, maxHp: value } : { current: value, max: value });
  }, hp);
function startTicking() {
  server.timer = setInterval(() => {
    if (server.tick >= RUN_TICKS) return clearInterval(server.timer);
    const c = server.open.splice(0);
    toAll({ t: "ls_tick", n: ++server.tick, c }).catch(() => {});
  }, 600);
}

async function openPage(index, name) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  const page = await context.newPage();
  server.pages[index] = page; // before the page loads: its hello comes then
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack ?? String(error)));
  await page.route("**/api/auth/me", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { id: index + 1, name } }) }));
  await page.route("**/api/meta", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ features: { realtime: true } }) }));
  await page.exposeFunction("toServer", (msg) => fromPage(index, name, msg));
  await page.addInitScript(() => {
    const Real = window.WebSocket;
    window.WebSocket = class extends EventTarget {
      constructor(url, protocols) {
        if (!String(url).includes("/api/ws")) return new Real(url, protocols);
        super();
        window.apiWs = this;
        this.readyState = 0;
        setTimeout(() => {
          this.readyState = 1;
          this.onopen?.({});
        }, 10);
      }
      reply(msg) {
        setTimeout(() => this.onmessage?.({ data: JSON.stringify(msg) }), 0);
      }
      send(text) {
        (window.sentFrames ??= []).push(JSON.parse(text).t);
        window.toServer(JSON.parse(text));
      }
      close() {
        this.readyState = 3;
      }
    };
    window.WebSocket.OPEN = 1;
  });
  // Every engine of the fight: the application's first, then the run's.
  await page.route("**/engine/SimulationEngine.js*", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const marker = "this.encounter = options.encounter;";
    assert.ok(body.includes(marker));
    await route.fulfill({ response, body: body.replace(marker, marker + "if (options.encounter.kind === 'yama_full') (window.engines ??= []).push(this);") });
  });
  await page.goto(origin + "/yama-full/");
  await page.waitForFunction(() => window.engines?.length > 0, null, { timeout: 60000 * LOAD });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 * LOAD });
  return { page, errors };
}


// Waits until fn (run in the page) is true; on a timeout says what it waited for, and where the server is.
// Each page plays one run tick a frame: under npm test's load (16 at a time) frames come slowly, and a wait that
// counts ticks takes longer in real time. A wait, here or Playwright's, is given three times its timeout; it ends as
// soon as it holds.
const LOAD = 3;
async function until(page, what, fn, arg, timeout = 30000) {
  const end = Date.now() + timeout * LOAD;
  while (Date.now() < end) {
    if (await page.evaluate(fn, arg)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const sent = await Promise.all(server.pages.map((each) => each.evaluate(() => window.sentFrames ?? [])));
  throw new Error(`timed out: ${what}; sent ${JSON.stringify(sent)}; server ${JSON.stringify({ members: server.members.map(({ slot, name }) => [slot, name]), ready: [...server.ready.keys()], tick: server.tick, commands: server.commands })}`);
}

const option = (page, name) =>
  page.evaluate(async (name) => {
    const options = (await import("/net/duoLink.js")).duoNpcOptions("yama-throne");
    const found = options.find((each) => each.option === name);
    if (!found) return options.map((each) => each.option);
    found.onClick();
    return true;
  }, name);
const runEngine = (page) => page.evaluate(() => (window.engines.length > 1 ? true : false));

try {
  const a = await openPage(0, "Alice");
  const b = await openPage(1, "Bob");
  // The party's options are on the throne once the session is up.
  await until(a.page, "the host's options", async () => (await import("/net/duoLink.js")).duoNpcOptions("yama-throne").length === 2);
  assert.equal(await option(a.page, "Host party"), true);
  // Hosting, the throne offers to disband the party, and Join no more.
  await until(a.page, "the host's Disband party", async () => (await import("/net/duoLink.js")).duoNpcOptions("yama-throne").map((each) => each.option).join() === "Disband party");
  server.hold = true; // the run waits, so the member's options can be seen first
  await until(b.page, "the mate's options", async () => (await import("/net/duoLink.js")).duoNpcOptions("yama-throne").length === 2);
  // Join from the throne's own right-click menu: the game's "Enter name:" over the whole chatbox, the lines
  // hidden; Escape answers nothing, then a name typed and Enter joins.
  const joinFromMenu = async () => {
    await b.page.mouse.click(690, 690, { button: "right" });
    await b.page.locator('[role="dialog"]').getByText("Join", { exact: true }).click({ force: true }); // the menu takes the click at that point
    await b.page.locator(".chatbox__prompt").waitFor({ timeout: 10000 * LOAD });
  };
  await joinFromMenu();
  assert.equal(await b.page.locator(".chatbox__prompt-label").textContent(), "Enter name:");
  assert.equal(await b.page.locator(".chatbox__lines").evaluate((el) => getComputedStyle(el).visibility), "hidden", "the lines give way to the prompt");
  await b.page.keyboard.press("Escape");
  await b.page.locator(".chatbox__prompt").waitFor({ state: "detached", timeout: 5000 * LOAD });
  assert.equal(await b.page.locator(".chatbox__lines").evaluate((el) => getComputedStyle(el).visibility), "visible", "and come back");
  await joinFromMenu();
  await b.page.keyboard.type("Alice");
  assert.equal(await b.page.locator(".chatbox__prompt-text").textContent(), "Alice*");
  await b.page.keyboard.press("Enter");
  await b.page.locator(".chatbox__prompt").waitFor({ state: "detached", timeout: 5000 * LOAD });
  // In the party, the member's throne offers to leave it.
  await until(b.page, "the member's Leave party", async () => (await import("/net/duoLink.js")).duoNpcOptions("yama-throne").map((each) => each.option).join() === "Leave party");
  for (const end = Date.now() + 30000 * LOAD; server.ready.size < 2; await new Promise((resolve) => setTimeout(resolve, 100)))
    if (Date.now() > end) throw new Error("timed out: both ready");
  server.hold = false;
  await startRun({ tick: false });

  // Both loadouts sent, the run starts on both pages.
  for (const { page } of [a, b]) await until(page, "the run's engine", () => window.engines.length > 1);
  // Yama kills both in about 50 to 70 ticks (30 to 45 s), and the steps below take longer than that under load: both
  // live until B's death below, which is the test's. A run whose players are all dead plays no more ticks.
  for (const { page } of [a, b]) await setHitpoints(page, { player: 990, "player:1": 990 });
  startTicking();
  assert.ok(await runEngine(a.page));
  // The second page's state, the one its interface shows, is its own player's.
  const views = await Promise.all(
    [a, b].map(({ page }) => page.evaluate(async () => (await import("/net/duoLink.js")).duoEngine(window.engines[0]).getState().localPlayerId)),
  );
  assert.deepEqual(views, ["player", "player:1"]);
  // Each draws the other (a drawn player's id is his slot plus one).
  await until(a.page, "the mate drawn on the host's page", async () => (await import("/net/remotePlayers.js")).presentedRemotePlayers().some((e) => e.id === 2 && e.rig && e.screenCenter));
  await until(b.page, "the host drawn on the mate's page", async () => (await import("/net/remotePlayers.js")).presentedRemotePlayers().some((e) => e.id === 1 && e.rig && e.screenCenter));

  // A prayer on the second page reaches the first page's engine.
  await b.page.evaluate(async () => (await import("/net/duoLink.js")).duoEngine(window.engines[0]).queueProtectionPrayer("ProtectMelee"));
  await until(a.page, "the mate's prayer on the host's page", () => window.engines.at(-1).worldState.actors.get("player:1").activePrayer === "ProtectMelee");
  // A click on the second page walks its player, on the first page too: on the floor a few tiles from the host
  // (both start on the same tile).
  const before = await a.page.evaluate(() => [...window.engines.at(-1).worldState.actors.get("player:1").position]);
  const at = await b.page.evaluate(async () => (await import("/net/remotePlayers.js")).presentedRemotePlayers().find((e) => e.id === 1).screenCenter);
  // As the game's ticks: the page logs when each ls_tick comes, and every frame the tick it shows and where
  // its own player stands.
  await b.page.evaluate(() => {
    window.arrivals = new Map();
    window.frames = [];
    const reply = window.apiWs.reply.bind(window.apiWs);
    window.apiWs.reply = (m) => {
      if (m.t === "ls_tick") window.arrivals.set(m.n, performance.now());
      return reply(m);
    };
    const run = window.engines.at(-1);
    const loop = () => {
      const me = run.worldState.actors.get("player:1");
      window.frames.push([performance.now(), run.currentTick, me.position.join(","), me.isMoving]);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  await b.page.waitForTimeout(1300);
  const clickAt = Date.now();
  await b.page.mouse.click(at.x + 120, at.y + 60);
  await until(a.page, "the mate's walk on the host's page", (from) => {
    const position = window.engines.at(-1).worldState.actors.get("player:1").position;
    return position[0] !== from[0] || position[1] !== from[1];
  }, before);
  await until(b.page, "the mate's arrival", () => !window.engines.at(-1).worldState.actors.get("player:1").isMoving && window.frames.at(-1)[3] === false, undefined, 20000);
  await b.page.waitForTimeout(700);
  // The click is at the server at once; the tick after carries it; it plays the frame it comes, one a frame.
  const walk = server.walks.find((each) => each.slot === 1 && each.at >= clickAt);
  const timing = await b.page.evaluate((from) => {
    const frames = window.frames;
    const shownAt = (tick) => frames.find(([, shown]) => shown >= tick)?.[0];
    let twoInAFrame = 0;
    for (let i = 1; i < frames.length; i++) if (frames[i][1] - frames[i - 1][1] > 1) twoInAFrame++;
    const lags = [...window.arrivals].filter(([n]) => frames[0][1] < n && n <= frames.at(-1)[1]).map(([n, came]) => shownAt(n) - came);
    const moved = frames.find(([, , position]) => position !== from.join(","));
    const arrived = frames.find(([, tick, position, moving], i) => i > 0 && moving === false && frames[i - 1][3] === true);
    return { twoInAFrame, worstLag: Math.max(...lags), ticks: lags.length, movedTick: moved?.[1], movedLag: moved ? moved[0] - window.arrivals.get(moved[1]) : null, arrivedTick: arrived?.[1], arrivedLag: arrived ? arrived[0] - window.arrivals.get(arrived[1]) : null, steps: new Set(frames.map(([, , position]) => position)).size - 1 };
  }, before);
  const clickToServer = walk.at - clickAt;
  const carried = walk.tick + 1;
  console.log("TIMING", JSON.stringify({ clickToServer, carriedByTick: carried, ...timing }));
  // DUO_TIMING=<file> keeps the numbers (the runner shows a passing test's output not).
  if (process.env.DUO_TIMING) (await import("node:fs")).writeFileSync(process.env.DUO_TIMING, JSON.stringify({ clickToServer, carriedByTick: carried, ...timing }, null, 1));
  assert.ok(clickToServer <= 150, `the click reaches the server at once (${clickToServer} ms)`);
  assert.equal(timing.movedTick, carried, "the first step is on the tick that carries the walk, no sooner (no prediction), no later");
  assert.equal(timing.twoInAFrame, 0, "never two ticks in one frame");
  assert.ok(timing.worstLag <= 100, `each tick shown the frame it comes (worst ${timing.worstLag} ms over ${timing.ticks})`);
  assert.ok(timing.movedLag <= 100 && timing.arrivedLag <= 100, `first step ${timing.movedLag} ms, arrival ${timing.arrivedLag} ms after their ticks`);

  // A walk of 5 tiles: he gets there, and the tick he arrives on is shown the frame it comes, as each step's. The
  // walk is put in the server's next tick as page B's click is (the frame sends the application's own target).
  const from5 = await b.page.evaluate(() => [...window.engines.at(-1).worldState.actors.get("player:1").position]);
  const to5 = [from5[0] <= 31 ? from5[0] + 5 : from5[0] - 5, from5[1]];
  server.open.push({ slot: 1, c: { type: "walk", tile: to5 } });
  const walk5 = await b.page.evaluate(async (to) => {
    const run = window.engines.at(-1);
    const me = run.worldState.actors.get("player:1");
    const startTick = run.currentTick;
    const end = performance.now() + 10000;
    while (performance.now() < end && !(me.position[0] === to[0] && me.position[1] === to[1] && !me.isMoving)) await new Promise((resolve) => requestAnimationFrame(resolve));
    const arrivedShownAt = performance.now();
    const arrivedTick = run.currentTick;
    return { to, there: me.position[0] === to[0] && me.position[1] === to[1], ticks: arrivedTick - startTick, arrivedTick, arrivalLag: arrivedShownAt - window.arrivals.get(arrivedTick) };
  }, to5);
  walk5.from = from5;
  console.log("WALK5", JSON.stringify(walk5));
  if (process.env.DUO_TIMING) (await import("node:fs")).appendFileSync(process.env.DUO_TIMING, "\n" + JSON.stringify({ walk5 }));
  assert.ok(walk5.there, `walked 5 tiles: ${walk5.from} to ${walk5.to}`);
  assert.ok(walk5.ticks <= 6, `in ${walk5.ticks} ticks`);
  assert.ok(walk5.arrivalLag <= 100, `the arrival shown ${walk5.arrivalLag} ms after its tick came`);
  // Yama's auto hits both (OBS): page A challenges him; on each page, an auto at both players, its hitsplat drawn on
  // the other player's rig too. DUO_SHOTS=<directory> keeps the two pages as the auto lands.
  for (const { page } of [a, b])
    await page.evaluate(() => {
      const run = window.engines.at(-1);
      window.autos = [];
      const advance = run.advanceTick.bind(run);
      run.advanceTick = (...args) => {
        const result = advance(...args);
        for (const event of run.getLastTickEvents()) if (event.type === "attack_started" && event.sourceId === "yama") window.autos.push([run.currentTick, event.targetId]);
        return result;
      };
    });
  await a.page.evaluate(async () => (await import("/net/duoLink.js")).duoEngine(window.engines[0]).queueEncounterCommand({ encounter: "yama_full", type: "challenge" }));
  for (const { page } of [a, b])
    await until(page, "an auto at both", () => {
      const byTick = new Map();
      for (const [tick, target] of window.autos) byTick.set(tick, [...(byTick.get(tick) ?? []), target]);
      return [...byTick.values()].some((targets) => targets.includes("player") && targets.includes("player:1"));
    }, undefined, 40000);
  for (const [{ page }, other] of [[a, 2], [b, 1]])
    await until(page, "a hitsplat on the other player", async (id) => {
      const him = (await import("/net/remotePlayers.js")).presentedRemotePlayers().find((e) => e.id === id)?.screenCenter;
      return him && [...document.querySelectorAll("[data-hitsplats] > div")].some((el) => {
        const box = el.getBoundingClientRect();
        return Math.abs(box.x + box.width / 2 - him.x) < 60 && Math.abs(box.y + box.height / 2 - him.y) < 80;
      });
    }, other, 10000);
  if (process.env.DUO_SHOTS) for (const [{ page }, name] of [[a, "a"], [b, "b"]]) await page.screenshot({ path: `${process.env.DUO_SHOTS}/auto-${name}.png` });
  // Both attack him at once, each through his own page's menu (a right click on Yama, "Attack"): on both pages each
  // player starts an attack every cycle of his weapon, on the same ticks, as the engine has them.
  const attackYama = async (page) => {
    for (let y = 140; y <= 560; y += 35)
      for (let x = 360; x <= 920; x += 40) {
        await page.mouse.click(x, y, { button: "right" });
        // The menu is built on a frame after the click (the pick is the renderer's): wait for it before reading it.
        const menu = page.locator('[role="dialog"]');
        if (!(await menu.waitFor({ timeout: 2000 * LOAD }).then(() => true, () => false))) continue;
        const found = await page.evaluate(() => {
          const el = [...document.querySelectorAll("*")].find((each) => each.children.length === 0 && each.textContent.trim() === "Attack" && each.parentElement?.textContent.includes("Yama"));
          const box = el?.getBoundingClientRect();
          return box ? [box.x + box.width / 2, box.y + box.height / 2] : null;
        });
        if (found) {
          await page.mouse.click(found[0], found[1]);
          return [x, y];
        }
        // A menu shuts when the pointer leaves it (not on Escape); open, it would take the next right click.
        await page.mouse.move(5, 300);
        await menu.waitFor({ state: "detached", timeout: 2000 * LOAD });
      }
    return null;
  };
  for (const { page } of [a, b])
    await page.evaluate(() => {
      const run = window.engines.at(-1);
      window.attacks = [];
      const advance = run.advanceTick.bind(run);
      run.advanceTick = (...args) => {
        const result = advance(...args);
        for (const event of run.getLastTickEvents()) if (event.type === "attack_started" && event.sourceId?.startsWith("player")) window.attacks.push([run.currentTick, event.sourceId]);
        return result;
      };
    });
  const [atA, atB] = [await attackYama(a.page), await attackYama(b.page)];
  assert.ok(atA && atB, `Yama found under the pointer on both pages: ${atA} ${atB}`);
  for (const { page } of [a, b])
    await until(page, "both players attacking", () => {
      const by = (id) => window.attacks.filter(([, source]) => source === id).map(([tick]) => tick);
      return by("player").length >= 4 && by("player:1").length >= 4;
    }, undefined, 40000);
  const attacksOn = await Promise.all([a, b].map(({ page }) => page.evaluate(() => window.attacks)));
  console.log("ATTACKS", JSON.stringify(attacksOn));
  if (process.env.DUO_ATTACKS) (await import("node:fs")).writeFileSync(process.env.DUO_ATTACKS, JSON.stringify(attacksOn));
  const ticksOf = (list, id) => list.filter(([, source]) => source === id).map(([tick]) => tick);
  for (const id of ["player", "player:1"]) {
    const [onA, onB] = attacksOn.map((list) => ticksOf(list, id));
    const shared = Math.min(onA.length, onB.length);
    assert.deepEqual(onA.slice(0, shared), onB.slice(0, shared), `${id}'s attacks on the same ticks on both pages`);
    const gaps = onA.slice(1).map((tick, index) => tick - onA[index]);
    assert.ok(gaps.every((gap) => gap === gaps[0]), `${id} attacks every cycle of his weapon: ${onA}`);
  }
  // B attacks Yama (the stand-in's queueAttackTarget, as the application's attack click): A's page plays B's attack
  // sequence on B's rig and his block when Yama's autos hit him; DUO_SHOTS keeps a pair as B attacks.
  await a.page.evaluate(() => {
    window.bSequences = new Set();
    const loop = async () => {
      const entry = (await import("/net/remotePlayers.js")).presentedRemotePlayers().find((e) => e.id === 2);
      const sequence = entry?.rig?.controller?.primarySequence;
      if (sequence) window.bSequences.add(sequence.id ?? sequence.seqId ?? JSON.stringify(sequence.frameIds?.slice(0, 2)));
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  const bAttacksFrom = await a.page.evaluate(() => {
    // B's own attacks in A's run.
    const run = window.engines.at(-1);
    window.bAttacks = 0;
    const advance = run.advanceTick.bind(run);
    run.advanceTick = (...args) => {
      const result = advance(...args);
      window.bAttacks += run.getLastTickEvents().filter((event) => event.type === "attack_started" && event.sourceId === "player:1").length;
      return result;
    };
    return window.autos.length;
  });
  await b.page.evaluate(async () => (await import("/net/duoLink.js")).duoEngine(window.engines[0]).queueAttackTarget("yama"));
  await until(a.page, "B's attacks on A's page", (from) => window.autos.length >= from && window.bAttacks > 0 && window.bSequences.size >= 2, bAttacksFrom, 30000);
  if (process.env.DUO_SHOTS) for (const [{ page }, name] of [[a, "a"], [b, "b"]]) await page.screenshot({ path: `${process.env.DUO_SHOTS}/attack-${name}.png` });
  const bSeen = await a.page.evaluate(() => [...window.bSequences]);
  assert.ok(bSeen.length >= 2, `B's attack and block sequences played on his rig on A's page: ${JSON.stringify(bSeen)}`);
  // Public chat in the party: A types a line in the chatbox; it reaches the server, B's chatbox shows it, and B's
  // scene has it above A (drawn as the lobby's, by his name).
  await a.page.keyboard.type("hello bob");
  await a.page.keyboard.press("Enter");
  await until(b.page, "A's line in B's chatbox", () => [...document.querySelectorAll(".chatbox__lines")].some((el) => el.textContent.includes("Alice:Hello bob")), undefined, 10000); // the game's capital
  assert.deepEqual(server.chats, [[0, "Hello bob"]]); // capitalised as the game does, before it is sent
  assert.ok(await b.page.evaluate(async () => {
    const url = performance.getEntriesByType("resource").map((e) => e.name).find((name) => name.includes("/net/lobbyChat.js")) ?? "/net/lobbyChat.js";
    return (await import(url)).lobbyChatOverheadTextByName("Alice") !== null;
  }), "A's line above A on B's page");
  // DUO_PERF=<file>: the frames of the run on page B, those that played a tick apart, and what a tick costs.
  if (process.env.DUO_PERF) {
    const perf = await b.page.evaluate(async () => {
      const { stateHash } = await import("/engine/commands.js");
      const duo = await import("/net/duoLink.js");
      const run = window.engines.at(-1);
      const out = { frames: [], tick: [], getStateOf: [], getStateOfPerFrame: [], hash: [] };
      const timed = (name, bucket) => {
        const original = run[name].bind(run);
        run[name] = (...args) => {
          const start = performance.now();
          try {
            return original(...args);
          } finally {
            out[bucket].push(performance.now() - start);
            calls++;
          }
        };
      };
      let calls = 0;
      timed("advanceTick", "tick");
      const getStateOf = run.getStateOf.bind(run);
      let stateCalls = 0;
      run.getStateOf = (...args) => {
        const start = performance.now();
        stateCalls++;
        try {
          return getStateOf(...args);
        } finally {
          out.getStateOf.push(performance.now() - start);
        }
      };
      for (let i = 0; i < 20; i++) {
        const start = performance.now();
        stateHash(run);
        out.hash.push(performance.now() - start);
      }
      await new Promise((resolve) => {
        let last = null;
        let shownTick = run.currentTick;
        const end = performance.now() + 8000;
        const loop = (now) => {
          if (last !== null) out.frames.push([now - last, run.currentTick !== shownTick]);
          out.getStateOfPerFrame.push(stateCalls);
          stateCalls = 0;
          shownTick = run.currentTick;
          last = now;
          if (now < end) requestAnimationFrame(loop);
          else resolve();
        };
        requestAnimationFrame(loop);
      });
      return out;
    });
    const stats = (values) => {
      const sorted = [...values].sort((x, y) => x - y);
      const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? null;
      return { n: values.length, mean: values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length), p50: at(0.5), p95: at(0.95), max: sorted.at(-1) ?? null };
    };
    const tickFrames = perf.frames.filter(([, ticked]) => ticked).map(([ms]) => ms);
    const otherFrames = perf.frames.filter(([, ticked]) => !ticked).map(([ms]) => ms);
    const report = {
      runTickFrames: stats(tickFrames),
      runOtherFrames: stats(otherFrames),
      runTickCost: stats(perf.tick),
      getStateOf: stats(perf.getStateOf),
      getStateOfCallsPerFrame: stats(perf.getStateOfPerFrame),
      stateHash: stats(perf.hash),
    };
    // A solo yama_full page for comparison: its frames at its own ticks.
    const soloContext = await browser.newContext({ viewport: { width: 1280, height: 850 } });
    const solo = await soloContext.newPage();
    await solo.route("**/engine/SimulationEngine.js*", async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      const marker = "this.encounter = options.encounter;";
      await route.fulfill({ response, body: body.replace(marker, marker + "if (options.encounter.kind === 'yama_full') (window.engines ??= []).push(this);") });
    });
    await solo.goto(origin + "/yama-full/");
    await solo.locator(".loading-screen").waitFor({ state: "hidden", timeout: 120000 * LOAD });
    await solo.waitForTimeout(2000);
    const soloFrames = await solo.evaluate(() => new Promise((resolve) => {
      const engine = window.engines.at(-1);
      const frames = [];
      let last = null;
      let shown = engine.currentTick;
      const end = performance.now() + 8000;
      const loop = (now) => {
        if (last !== null) frames.push([now - last, engine.currentTick !== shown]);
        shown = engine.currentTick;
        last = now;
        if (now < end) requestAnimationFrame(loop);
        else resolve(frames);
      };
      requestAnimationFrame(loop);
    }));
    report.soloTickFrames = stats(soloFrames.filter(([, ticked]) => ticked).map(([ms]) => ms));
    report.soloOtherFrames = stats(soloFrames.filter(([, ticked]) => !ticked).map(([ms]) => ms));
    await soloContext.close();
    (await import("node:fs")).writeFileSync(process.env.DUO_PERF, JSON.stringify(report, null, 1));
  }
  // B dies (the same blow on both pages, between two ticks); A fights on. B's page: its death screen, then Restart
  // fight leaves the party for a solo fight. A's page: B's death sequence on his rig, then he is gone; Yama on A.
  clearInterval(server.timer);
  for (const { page } of [a, b]) await until(page, "both at the server's tick", (n) => window.engines.at(-1).currentTick === n, server.tick);
  // A lives through the 20 ticks after; B's 99 hitpoints, under the blow.
  for (const { page } of [a, b]) await setHitpoints(page, { player: 990, "player:1": 99 });
  for (const { page } of [a, b])
    await page.evaluate(() => {
      const run = window.engines.at(-1);
      run.applyEnvironmentalDamage({ baseDamage: 500, attackType: "typeless", source: "Test", targetPlayerId: "player:1" }, run.currentTick);
    });
  const diedAt = server.tick;
  startTicking();
  await b.page.locator('[aria-label="Death Screen"]').waitFor({ timeout: 10000 * LOAD });
  await until(a.page, "B's death sequence on A's page", async () => (await import("/net/remotePlayers.js")).presentedRemotePlayers().some((e) => e.id === 2 && e.deathSeqId === 836));
  await until(a.page, "B gone from A's page", async () => !(await import("/net/remotePlayers.js")).presentedRemotePlayers().some((e) => e.id === 2), undefined, 10000);
  assert.equal(await a.page.evaluate(() => window.engines.at(-1).worldState.getNpc("yama")?.combat.targetId), "player", "Yama is after A");
  await until(a.page, "A fights on for 20 ticks", (n) => window.engines.at(-1).currentTick >= n && window.engines.at(-1).worldState.actors.get("player").alive, diedAt + 20, 30000);
  // B's own: the death screen's Restart fight leaves the party, and B's fight is a solo one.
  await b.page.locator('[aria-label="Death Screen"]').getByText("Restart fight", { exact: true }).click();
  await until(b.page, "the solo fight back", async () => !(await import("/net/duoLink.js")).duoActive());
  assert.deepEqual(server.left, [1], "party_leave sent");
  assert.equal(await b.page.evaluate(async () => (await import("/net/duoLink.js")).duoEngine(window.engines[0]).getState().localPlayerId), undefined, "the solo engine's state");
  // Every hash both pages sent for a tick, while both played the run, alike.
  clearInterval(server.timer);
  assert.ok(server.hashes.size >= 2, "hashes were sent");
  for (const [n, sent] of server.hashes) if (sent.size === 2) assert.equal(sent.get(0), sent.get(1), `the hashes of tick ${n}`);
  assert.deepEqual([...a.errors, ...b.errors], []);
  console.log("yama duo lockstep browser ok");
} finally {
  clearInterval(server.timer);
  await browser.close();
}
