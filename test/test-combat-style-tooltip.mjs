// Hovering an attack-style button in the Combat Options tab shows the game's tooltip for it: the stance, the attack
// type and the XP it trains, one bracketed line each, black on pale yellow (OBS: the Crimson kisten's Pummel shows
// "(Aggressive) (Crush) (Strength XP)").
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";
import { combatStyleTooltipLines } from "../client/util/combatStyleTooltip.js";

const CRIMSON_KISTEN = 33631;

test("each kind of style names its stance, type and XP", () => {
  const lines = (attackType, combatStyle) => combatStyleTooltipLines({ attackType, combatStyle }).join(" ");
  assert.equal(lines("Crush", "Aggressive"), "(Aggressive) (Crush) (Strength XP)");
  assert.equal(lines("Slash", "Accurate"), "(Accurate) (Slash) (Attack XP)");
  assert.equal(lines("Stab", "Defensive"), "(Defensive) (Stab) (Defence XP)");
  assert.equal(lines("Stab", "Controlled"), "(Controlled) (Stab) (Shared XP)");
  assert.equal(lines("Ranged", "Rapid"), "(Rapid) (Ranged XP)");
  assert.equal(lines("Ranged", "Longrange"), "(Longrange) (Ranged XP) (Defence XP)");
  assert.equal(lines("Magic", "Accurate"), "(Accurate) (Magic XP)");
  assert.equal(lines("Magic", "Longrange"), "(Longrange) (Magic XP) (Defence XP)");
  // The autocast buttons show a spell, and the unarmed placeholder nothing.
  assert.equal(lines("Magic", "Casting"), "");
  assert.equal(lines("None", "None"), "");
});

test("hovering the Crimson kisten's Pummel shows its tooltip next to the cursor", async () => {
  const browser = await chromium.launch(browserOptions);
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await page.route("**/engine/SimulationEngine.js*", async (route) => {
      const response = await route.fetch();
      const marker = "this.encounter = options.encounter;";
      const body = await response.text();
      assert.ok(body.includes(marker));
      await route.fulfill({ response, body: body.replace(marker, marker + "window.engine=this;") });
    });
    await page.goto(process.env.TEST_ORIGIN + "/zebak/");
    await page.waitForFunction(() => window.engine?.objTypeLoader && engine.worldState.actors.has("zebak"));
    await page.locator('[aria-label="Combat (F1)"]').click();
    // The fight puts on its own loadout as it starts: wield the kisten until the tab shows its styles.
    const pummel = page.locator("button", { has: page.locator('[aria-label="Pummel"]') });
    for (let tries = 0; !(await pummel.isVisible()); tries++) {
      assert.ok(tries < 20, "the combat tab never showed the kisten's styles");
      await page.evaluate((id) => {
        const player = engine.player();
        player.equipment.shield = undefined;
        player.equipment.weapon = id;
      }, CRIMSON_KISTEN);
      await page.waitForTimeout(500);
    }
    const box = await pummel.boundingBox();
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(at.x - 3, at.y - 3);
    await page.mouse.move(at.x, at.y);
    const tooltip = await page.waitForFunction(() =>
      [...document.querySelectorAll("div")].find((el) => getComputedStyle(el).backgroundColor === "rgb(255, 255, 160)" && el.textContent.includes("XP")),
    );
    const shown = await tooltip.evaluate((el) => ({
      lines: [...el.children].map((line) => line.textContent),
      color: getComputedStyle(el.querySelector("span")).color,
      rect: el.getBoundingClientRect().toJSON(),
    }));
    assert.deepEqual(shown.lines, ["(Aggressive)", "(Crush)", "(Strength XP)"]);
    assert.equal(shown.color, "rgb(0, 0, 0)");
    assert.ok(Math.abs(shown.rect.left - at.x) < 60 && Math.abs(shown.rect.top - at.y) < 60, JSON.stringify({ at, rect: shown.rect }));
    // Leaving the button takes it away.
    await page.mouse.move(at.x, at.y - 400);
    await page.waitForFunction(() => ![...document.querySelectorAll("div")].some((el) => getComputedStyle(el).backgroundColor === "rgb(255, 255, 160)" && el.textContent.includes("XP")));
  } finally {
    await browser.close();
  }
});
