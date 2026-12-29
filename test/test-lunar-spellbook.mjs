// The Spellbook tab of a fight on the Lunar spellbook lists the whole book, and Vengeance clicked there is cast
// (client/engine/vengeance.js): the engine's timers show it waiting for the next hit, and a second click on its
// cooldown does nothing. Spellbook Swap clicked opens its menu of three books; Arceuus chosen, the book changes
// (client/engine/spellbookSwap.js) and the tab lists the Arceuus spells, Lunar again once a resurrection is cast.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  // Every icon the tab asks for is in the pack.
  const missing = [];
  page.on("response", (response) => {
    if (response.status() === 404 && response.url().includes("lunar_spell")) missing.push(response.url());
  });
  await page.route("**/engine/SimulationEngine.js*", async (route) => {
    const response = await route.fetch();
    const marker = "this.encounter = options.encounter;";
    const body = await response.text();
    assert.ok(body.includes(marker));
    await route.fulfill({ response, body: body.replace(marker, marker + "window.engine=this;") });
  });
  await page.goto(process.env.TEST_ORIGIN + "/zebak/");
  await page.waitForFunction(() => window.engine?.objTypeLoader && engine.worldState.actors.has("zebak"));
  // The Lunar book, Magic 99, and Vengeance's runes (astral, earth, death).
  await page.evaluate(() => {
    const player = engine.player();
    player.combatSupplies.spellbook = "lunar";
    player.stats.magic = { current: 99, max: 99 };
    player.inventory[20] = { id: 9075, quantity: 1000 };
    player.inventory[21] = { id: 557, quantity: 1000 };
    player.inventory[22] = { id: 560, quantity: 1000 };
    player.inventory[23] = { id: 564, quantity: 1000 };
    player.inventory[24] = { id: 563, quantity: 1000 };
    player.inventory[25] = { id: 554, quantity: 1000 };
    player.inventory[26] = { id: 565, quantity: 1000 };
    player.inventory[27] = { id: 25818, quantity: 1 }; // Book of the Dead
    window.casts = 0;
    const emit = engine.tickEvents.emit.bind(engine.tickEvents);
    engine.tickEvents.emit = (event) => {
      if (event.type === "vengeance_cast") casts++;
      return emit(event);
    };
  });
  await page.waitForTimeout(1500);
  await page.locator('[aria-label="Spellbook (F6)"]').click();
  await page.waitForSelector('button[data-spell="vengeance"]');
  const spells = await page.evaluate(() => [...document.querySelectorAll("button[data-spell]")].map((button) => button.dataset.spell));
  assert.equal(spells.length, 46);
  for (const spell of ["home_teleport", "vengeance", "vengeance_other", "heal_group", "spellbook_swap"]) assert.ok(spells.includes(spell), spell);

  await page.locator('button[data-spell="vengeance"]').click();
  await page.waitForFunction(() => engine.player().combatTimers.vengeanceActive === true, null, { timeout: 10000 });
  const cooldown = await page.evaluate(() => engine.player().combatTimers.vengeanceCooldownTicks);
  assert.ok(cooldown > 40 && cooldown <= 50, `cooldown ${cooldown}`);
  // A second click on its cooldown is refused (the tab greys its icon then: test-lunar-spellbook-grid.mjs).
  await page.locator('button[data-spell="vengeance"]').click();
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(() => casts), 1);
  // Spellbook Swap: a left click opens the menu of books.
  const swap = page.locator('button[data-spell="spellbook_swap"]');
  await swap.click();
  const menuItems = page.locator('[role="menuitem"]');
  await menuItems.first().waitFor();
  const entries = await menuItems.evaluateAll((els) => els.map((el) => el.textContent));
  assert.deepEqual(entries, ["StandardSpellbook Swap", "AncientSpellbook Swap", "ArceuusSpellbook Swap", "Cancel"]);
  const arceuus = await menuItems.nth(2).boundingBox();
  await page.mouse.click(arceuus.x + arceuus.width / 2, arceuus.y + arceuus.height / 2);
  await page.waitForFunction(() => engine.player().combatSupplies.spellbook === "arceuus", null, { timeout: 10000 });
  await page.waitForSelector('button[data-spell="ressurect_greater_ghost"]');
  await page.locator('button[data-spell="ressurect_greater_ghost"]').click();
  await page.waitForFunction(() => engine.player().combatSupplies.spellbook === "lunar" && engine.player().thrall, null, { timeout: 10000 });
  await page.waitForSelector('button[data-spell="vengeance"]');
  // A right click gives the same menu: Ancient, and the tab lists the Ancient Magicks.
  await page.locator('button[data-spell="spellbook_swap"]').click({ button: "right" });
  await menuItems.first().waitFor();
  const ancient = await menuItems.nth(1).boundingBox();
  await page.mouse.click(ancient.x + ancient.width / 2, ancient.y + ancient.height / 2);
  await page.waitForFunction(() => engine.player().combatSupplies.spellbook === "ancient", null, { timeout: 10000 });
  await page.waitForSelector('button[data-spell="ice_barrage"]');
  assert.deepEqual(missing, []);
} finally {
  await browser.close();
}
