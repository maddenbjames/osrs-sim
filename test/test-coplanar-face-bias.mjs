// Two faces of one model in one plane, one over the other, are painted by the game in its order (a higher priority
// last; of one priority, the later face last), so the later one shows. In the depth test the two tie and flicker as
// the camera moves: the Great Olm's sockets and claws did (the play-test of 2026-12-01). The renderer gives the face
// painted later a step of face bias (a depth offset) nearer for each face it lies over. The Alchemical Hydra's floor
// tile (loc 32171) is a light star (faces 0-15, priority 5) on a dark square (faces 16-17, priority 4) and a border:
// the star's faces, and only they, are drawn nearer.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  for (const [path, probes] of [
    ["**/encounters/shared/buildScene.js*", [["const scene = new Scene();", "(window.scenes ||= []).push(scene);"]]],
    ["**/assets/rendering.js*", [["var coplanarFaceBiasByIndices = new WeakMap();", "window.coplanarFaceBias = (model) => coplanarFaceBias(model);"]]],
  ]) {
    await page.route(path, async (route) => {
      const response = await route.fetch();
      let body = await response.text();
      for (const [marker, probe] of probes) {
        assert.ok(body.includes(marker), marker);
        body = body.replace(marker, marker + probe);
      }
      await route.fulfill({ response, body });
    });
  }

  await page.goto(origin + "/alchemical-hydra/");
  await page.waitForFunction(() => window.scenes?.some((scene) => scene.locRenderer.isLoaded()), null, { timeout: 90000 });

  const steps = await page.evaluate(() => {
    const scene = window.scenes.find((candidate) => candidate.locRenderer.isLoaded());
    const { loader } = scene.locRenderer.recipe;
    const bias = window.coplanarFaceBias(loader.Yh(loader.loadLocType(32171), 22, 0));
    return bias && Array.from(bias, (step) => Math.abs(step / 0.25));
  });
  assert.deepEqual(steps, [...new Array(16).fill(1), ...new Array(18).fill(0)]);
  assert.deepEqual(errors, []);
  console.log("coplanar face bias ok");
} finally {
  await browser.close();
}
