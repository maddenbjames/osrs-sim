// Settings, Simulation, Tick Length (assets/application.js; the setting is Grid.js's speedMultiplier): a slider for
// the length of a game tick beside the 0.5x, 1x and 2x buttons, which are the same setting. A length between the
// buttons' is kept over a reload, the game then ticks at that length, and the reset puts 600 ms back.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 850 } })).newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack ?? String(error)));
  await page.addInitScript(() => {
    if (!localStorage.getItem("osrs-yama-settings")) localStorage.setItem("osrs-yama-settings", JSON.stringify({ fightStartCountdown: false, pauseWhenUnfocused: false }));
  });
  await page.route("**/engine/SimulationEngine.js*", async (route) => {
    const response = await route.fetch();
    const marker = "this.encounter = options.encounter;";
    const body = await response.text();
    assert.ok(body.includes(marker));
    await route.fulfill({ response, body: body.replace(marker, marker + "window.engine=this;") });
  });
  const open = async () => {
    await page.goto(process.env.TEST_ORIGIN + "/yama/");
    await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 180000 });
    await page.evaluate(() => engine.setMechanicsConfig({ ...engine.getMechanicsConfig(), infiniteHealth: true }));
  };
  const slider = page.getByRole("slider", { name: "Length of a game tick in milliseconds" });
  // The Settings drawer is in the page while shut, off the screen's edge: open is its slider on the screen.
  const onScreen = () => slider.evaluate((input) => input.getBoundingClientRect().left >= 0).catch(() => false);
  const openSettings = async () => {
    const entry = page.locator("button.controls-toggle-open").filter({ hasText: /^Settings$/, visible: true }).first();
    for (let tries = 0; tries < 5 && !(await onScreen()); tries++) {
      if (!(await entry.isVisible())) await page.getByRole("button", { name: "Menu", exact: true }).filter({ visible: true }).first().click();
      await entry.click({ timeout: 2000 }).catch(() => {});
      await page.waitForFunction((input) => input.getBoundingClientRect().left >= 0, await slider.elementHandle(), { timeout: 2000 }).catch(() => {});
    }
    assert.ok(await onScreen(), "the Settings drawer is open");
    // Its Simulation section, unfolded (a folded section is inert).
    const folded = () => slider.evaluate((input) => Boolean(input.closest("[inert]")));
    if (await folded()) await page.getByRole("button", { name: "Simulation" }).filter({ visible: true }).first().click();
    await page.waitForFunction((input) => !input.closest("[inert]"), await slider.elementHandle(), { timeout: 5000 });
  };
  // Moves the slider, and waits for the page to draw the new length.
  const setLength = async (ms) => {
    await slider.evaluate((input, ms) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, String(ms));
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, ms);
    await page.locator(".slider-label", { hasText: "Tick Length" }).locator(".slider-label-value").filter({ hasText: new RegExp("^" + ms + " ms$") }).waitFor({ timeout: 5000 });
  };
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem("osrs-yama-settings")).speedMultiplier);
  const activeButton = () => page.locator(".speed-buttons .control-button.active").allInnerTexts();
  // The game's ticks over a stretch of the clock.
  const ticksIn = async (ms) => {
    const from = await page.evaluate(() => engine.currentTick);
    await page.waitForTimeout(ms);
    return (await page.evaluate(() => engine.currentTick)) - from;
  };

  await open();
  await openSettings();
  // As it starts: the game's own tick, the 1x button's.
  assert.equal(await slider.inputValue(), "600");
  assert.deepEqual([await slider.getAttribute("min"), await slider.getAttribute("max")], ["300", "2400"]);
  assert.deepEqual(await activeButton(), ["1x"]);

  // The slider and the buttons are one setting.
  await setLength(1200);
  assert.equal(await kept(), 0.5);
  assert.deepEqual(await activeButton(), ["0.5x"]);
  await page.locator(".speed-buttons .control-button", { hasText: "2x" }).click();
  await page.locator(".slider-label", { hasText: "Tick Length" }).locator(".slider-label-value").filter({ hasText: /^300 ms$/ }).waitFor({ timeout: 5000 });
  assert.equal(await slider.inputValue(), "300");

  // A length of its own: no button's, shown in milliseconds, and the game ticks at it.
  await setLength(1800);
  assert.deepEqual(await activeButton(), []);
  assert.equal(await page.locator(".slider-label", { hasText: "Tick Length" }).locator(".slider-label-value").innerText(), "1800 ms");
  assert.ok(Math.abs((await kept()) - 600 / 1800) < 1e-9);
  await page.keyboard.press("Escape");
  const slow = await ticksIn(5400); // 3 ticks of 1800 ms
  assert.ok(slow >= 2 && slow <= 4, `${slow} ticks in 5.4 s at 1800 ms a tick`);

  // Kept over a reload.
  await open();
  await openSettings();
  assert.equal(await slider.inputValue(), "1800");
  await setLength(300);
  await page.keyboard.press("Escape");
  const fast = await ticksIn(3000); // 10 ticks of 300 ms
  assert.ok(fast >= 8 && fast <= 12, `${fast} ticks in 3 s at 300 ms a tick`);

  // The reset beside the name puts the game's tick back.
  await openSettings();
  await page.getByRole("button", { name: "Reset tick length to 600 milliseconds" }).click();
  await page.locator(".slider-label", { hasText: "Tick Length" }).locator(".slider-label-value").filter({ hasText: /^600 ms$/ }).waitFor({ timeout: 5000 });
  assert.equal(await slider.inputValue(), "600");
  assert.equal(await kept(), 1);

  // A speed kept from outside the slider's range is not taken.
  await page.evaluate(() => localStorage.setItem("osrs-yama-settings", JSON.stringify({ ...JSON.parse(localStorage.getItem("osrs-yama-settings")), speedMultiplier: 40 })));
  await open();
  await openSettings();
  assert.equal(await slider.inputValue(), "600");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
