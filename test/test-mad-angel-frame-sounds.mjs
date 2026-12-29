// An NPC's frame sounds keyed by the frame's index in its sequence, not by the frame (client/assets/rendering.js,
// NpcAnimationController: Fw, frameIndexAt). The Mad Angel's enraged smite (CACHE: seq 8543, 92 frames) shows frames
// 19 to 40 again for its second and third strikes (its indices 47 to 63 and 72 to 84); looked up by the frame, the
// index went back to 19 at 47, and the frame sound tracker played her smite's sounds again from its start, the last of
// them after her last strike.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 740 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  await page.addInitScript(() => localStorage.setItem("osrs-yama-settings", JSON.stringify({ fightStartCountdown: false, pauseWhenUnfocused: false })));
  const marker = 'ce(NpcAnimationController, "TURN_RELEASE_TICKS", 10);';
  await page.route("**/rendering.js*", async (route) => {
    const response = await route.fetch({ maxRetries: 3 });
    const body = await response.text();
    assert.ok(body.includes(marker));
    await route.fulfill({ response, body: body.replace(marker, marker + "window.NpcAnimationController=NpcAnimationController;") });
  });
  await page.goto(process.env.TEST_ORIGIN + "/mad-angel/");
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 180000 });

  const frames = await page.evaluate(async () => {
    // Her animation set, from the scene's own controller of her as it poses her.
    const Controller = window.NpcAnimationController;
    const seen = new Set();
    const applyPose = Controller.prototype.applyPose;
    Controller.prototype.applyPose = function () {
      seen.add(this);
      return applyPose.call(this);
    };
    let set;
    for (let wait = 0; !set && wait < 200; wait++) {
      set = [...seen].find((controller) => controller.animationSet?.attackClips?.smite_enraged)?.animationSet;
      if (!set) await new Promise((resolve) => setTimeout(resolve, 50));
    }
    Controller.prototype.applyPose = applyPose;
    // A controller of her own, posing nothing, through the whole clip a client tick (20 ms) at a time.
    const controller = new Controller({ animationSet: set, modelAdapter: new Proxy({}, { get: () => () => {} }) });
    controller.triggerAttack({ clip: set.attackClips.smite_enraged });
    const indices = [];
    for (let tick = 0; tick < 440; tick++) {
      controller.update({ deltaMs: 20, speedMultiplier: 1, turn: { isTurning: false, turnDeltaSigned: 0 }, movement: { isMoving: false } });
      const pose = controller.Fw();
      if (pose?.seqId === 8543) indices.push(pose.currentFrameIndex);
    }
    return indices;
  });

  assert.ok(frames.length > 400, "the clip played: " + frames.length);
  frames.forEach((index, n) => assert.ok(n === 0 || index >= frames[n - 1], `went back from ${frames[n - 1]} to ${index}`));
  for (const index of [47, 63, 72, 84, 91]) assert.ok(frames.includes(index), "reached " + index);
  assert.deepEqual(errors, []);
  console.log("mad-angel frame sounds ok");
} finally {
  await browser.close();
}
