// A spot animation with a skeletal sequence reports the frame it is on, so that its sequence's frame sounds are heard
// (client/assets/rendering.js, SpotAnimRenderer.getFrameStates). It reported frame 0 for as long as it played: the
// index was looked up among the baked frames, and a skeletal one has none (its SkeletalSpotAnimPoser poses it), so a
// sound on any later frame was never played.
//
// Tried on a skeletal spot animation main draws, the Archive Guardian's 4206 (CACHE: its sequence 14766, skeletal):
// given a sound on a frame of its own and played as the scene would play it, it reports the frame its poser poses.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 740 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  const marker = "const scene = new Scene();";
  await page.route("**/encounters/shared/buildScene.js*", async (route) => {
    const response = await route.fetch({ maxRetries: 3 });
    const body = await response.text();
    assert.ok(body.includes(marker));
    await route.fulfill({ response, body: body.replace(marker, marker + "window.scene ??= scene;") });
  });
  await page.goto(process.env.TEST_ORIGIN + "/archive-guardian/");
  await page.waitForFunction(() => window.scene, null, { timeout: 180000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 180000 });
  await page.waitForFunction(() => window.scene.spotAnimRenderer.skeletalPosers.has(4206), null, { timeout: 60000 });

  const seen = await page.evaluate(() => {
    const renderer = window.scene.spotAnimRenderer;
    const id = 4206;
    const poser = renderer.skeletalPosers.get(id);
    const { seqType, frameLengths } = renderer.entry(id);
    const sounds = seqType.frameSounds;
    // A sound on its last frame but one, for this check alone.
    seqType.frameSounds = new Map([[seqType.skeletalStart + poser.durationClientTicks - 2, [{ id: 1 }]]]);
    const frameOf = (frameProgress) => {
      renderer.activeInstances.set("skeletal-frame-sounds-test", { spotAnimId: id, frameProgress, hasRenderCenter: false, transform: { kind: "static", value: { position: [0, 0, 0] } } });
      const state = renderer.getFrameStates().find((each) => each.actorId === "spotanim:skeletal-frame-sounds-test");
      renderer.activeInstances.delete("skeletal-frame-sounds-test");
      return state ? [state.seqId, state.currentFrame, poser.frameAt(frameProgress)] : null;
    };
    const frames = [0, 0.25, 0.5, 0.75, 1].map(frameOf);
    seqType.frameSounds = sounds;
    return { frames, duration: poser.durationClientTicks, lengths: frameLengths.length, start: seqType.skeletalStart, seqId: seqType.id, skeletal: seqType.isSkeletalSeq() };
  });

  assert.equal(seen.skeletal, true);
  assert.ok(seen.duration > 4 && seen.lengths === seen.duration, JSON.stringify(seen));
  // The frame its poser poses, through the whole of it: it moves on, and ends on its last.
  for (const [seqId, reported, posed] of seen.frames) assert.deepEqual([seqId, reported], [seen.seqId, posed], JSON.stringify(seen.frames));
  const reported = seen.frames.map(([, frame]) => frame);
  assert.ok(reported.every((frame, i) => i === 0 || frame > reported[i - 1]), String(reported));
  assert.equal(reported[0], seen.start);
  assert.equal(reported.at(-1), seen.start + seen.duration - 1);
  assert.deepEqual(errors, []);
  console.log("skeletal spot animation frame sounds ok");
} finally {
  await browser.close();
}
