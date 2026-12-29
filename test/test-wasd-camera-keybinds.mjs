// WASD Camera in the page with the camera's keys set in the Settings (client/plugins/wasdCamera.js; the keybinds are
// rendering.js's, kept under "osrs-unified-keybinds"): a camera key turns the camera whatever key the Settings give
// that turn. Held, the compass turns with the camera.
//   1. the arrows (the default): A turns it.
//   2. a key of the player's own for the turn (Q): A turns it.
//   3. the camera's first defaults, kept (A, D, W, S themselves): A turns it.
//   4. the plugin off, with Q for the turn: A does not turn it.
//   5. the keybind screen: the plugin stands aside only while a keybind waits for its new key.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);
// What is drawn turned (the compass, with the camera), to see it change.
const rotations = () => [...document.querySelectorAll("*")].map((el) => el.style?.transform || "").filter((transform) => transform.includes("rotate(")).join("|");

try {
  const cases = [
    { name: "the arrows", plugin: true, camera: null, turns: true },
    { name: "Q for the turn left", plugin: true, camera: { orbitRotateLeft: "q" }, turns: true },
    { name: "the letters themselves", plugin: true, camera: { orbitRotateLeft: "a", orbitRotateRight: "d", orbitTiltUp: "w", orbitTiltDown: "s" }, turns: true },
    { name: "the plugin off, Q for the turn left", plugin: false, camera: { orbitRotateLeft: "q" }, turns: false },
  ];
  for (const { name, plugin, camera, turns } of cases) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 850 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.stack ?? String(error)));
    await page.addInitScript(
      ({ plugin, camera }) => {
        localStorage.setItem("osrs-yama-settings", JSON.stringify({ fightStartCountdown: false, pauseWhenUnfocused: false }));
        localStorage.setItem("openscim.plugin.wasdCamera", JSON.stringify({ enabled: plugin, settings: {} }));
        // Keys of the player's own choosing: not the first visit's, which are moved to the arrows once.
        localStorage.setItem("osrs-camera-arrow-keys", "true");
        if (camera) localStorage.setItem("osrs-unified-keybinds", JSON.stringify({ camera }));
      },
      { plugin, camera },
    );
    await page.goto(origin + "/yama/");
    await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 180000 });
    await page.waitForTimeout(500);
    if (camera) assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("osrs-unified-keybinds")).camera.orbitRotateLeft), camera.orbitRotateLeft, name + ": the key is kept");
    const before = await page.evaluate(rotations);
    assert.notEqual(before, "", name + ": a compass is drawn");
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(rotations), before, name + ": the camera is still before the key");
    await page.locator("canvas").first().click({ position: { x: 5, y: 300 } }).catch(() => {});
    await page.keyboard.down("a");
    const turned = await page
      .waitForFunction(([rotations, before]) => new Function("return (" + rotations + ")()")() !== before, [rotations.toString(), before], { timeout: turns ? 5000 : 1500 })
      .then(() => true)
      .catch(() => false);
    await page.keyboard.up("a");
    assert.equal(turned, turns, `${name}: holding A ${turns ? "turns" : "does not turn"} the camera`);
    assert.deepEqual(errors, [], name);
    await context.close();
  }

  // 5. The keybind screen, the plugin on. Open with nothing being set, A still turns the camera. A keybind waiting
  //    for its key, the plugin stands aside: the key set is the key pressed (A for the turn left, not the arrow A
  //    stood for). The screen shut, A, now the camera's own key, turns it.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 850 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.stack ?? String(error)));
    await page.addInitScript(() => {
      localStorage.setItem("osrs-yama-settings", JSON.stringify({ fightStartCountdown: false, pauseWhenUnfocused: false }));
      localStorage.setItem("openscim.plugin.wasdCamera", JSON.stringify({ enabled: true, settings: {} }));
    });
    await page.goto(origin + "/yama/");
    await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 180000 });
    await page.waitForTimeout(500);
    const turnLeft = () => page.evaluate(() => JSON.parse(localStorage.getItem("osrs-unified-keybinds")).camera.orbitRotateLeft);
    const holdingATurns = async (timeout) => {
      const before = await page.evaluate(rotations);
      await page.keyboard.down("a");
      const turned = await page
        .waitForFunction(([rotations, before]) => new Function("return (" + rotations + ")()")() !== before, [rotations.toString(), before], { timeout })
        .then(() => true)
        .catch(() => false);
      await page.keyboard.up("a");
      return turned;
    };
    assert.equal(await turnLeft(), "ArrowLeft");
    const panelTab = page.locator('button[aria-label="Keybinds (F11)"]').filter({ visible: true }).first();
    await panelTab.click();
    await page.getByText("Keybindings", { exact: true }).filter({ visible: true }).first().click();
    const screen = page.locator(".keybindings-content");
    await screen.waitFor();
    await screen.getByRole("tab", { name: "Camera" }).click();
    // The screen showing, nothing being set: the plugin is as ever.
    assert.equal(await holdingATurns(5000), true, "the keybind screen open, nothing being set: A turns the camera");
    const row = screen.getByRole("button", { name: "Rebind Camera: Rotate Left" });
    await row.click();
    await page.keyboard.press("a");
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("osrs-unified-keybinds")).camera.orbitRotateLeft !== "ArrowLeft", null, { timeout: 5000 }).catch(() => {});
    assert.equal((await turnLeft()).toLowerCase(), "a", "the key set is the key pressed");
    // The screen shut (the panel's inventory): A, now the camera's own key, turns it.
    await page.locator('button[data-tab="inventory"]').filter({ visible: true }).first().click();
    await screen.waitFor({ state: "detached" });
    assert.equal(await holdingATurns(5000), true, "the screen shut: A turns the camera");
    assert.deepEqual(errors, []);
    await context.close();
  }
} finally {
  await browser.close();
}
