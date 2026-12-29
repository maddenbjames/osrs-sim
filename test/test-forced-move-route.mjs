// A forced move (an encounter's `forcedMoveCycles`: Ezekiel's dodge, Yama's stone jumps) starts where the player is
// drawn, the walk still to be drawn dropped (PlayerVisualTracker, client/assets/rendering.js). Queued behind that walk,
// it waited while an animation that blocks walking played (Ezekiel's roll, 14705, priority 0): the player stood
// through the roll and was then drawn on the tile at once. Plain Node with the harness's module hooks.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { rendering } = await loadEnvironment();
const { PlayerVisualTracker } = rendering;
const tiles = (tracker) => [tracker.worldXFloat / 128, tracker.worldYFloat / 128];

// A tile's walk not yet drawn to its end, then a forced move of 15 cycles (300 ms) under an animation that blocks
// walking and running: on the forced move's tile after its 15 cycles, and on the way half through them.
{
  const tracker = new PlayerVisualTracker(10, 10);
  tracker.enqueueTickMovement(1, [[11, 10]], false);
  tracker.advance(200, 1);
  const [from] = tiles(tracker);
  assert.ok(from > 10 && from < 11, String(from));
  tracker.setPrimaryAnimBlocking(true, true);
  tracker.enqueueTickMovement(2, [[13, 10]], false, 15);
  tracker.advance(150, 1);
  const [half] = tiles(tracker);
  assert.ok(half > from + 0.5 && half < 13, String(half));
  tracker.advance(150, 1);
  assert.deepEqual(tiles(tracker), [13, 10]);
  assert.equal(tracker.pathLength, 0);
}
// With no walk left, as before: from the tile, in its cycles.
{
  const tracker = new PlayerVisualTracker(10, 10);
  tracker.setPrimaryAnimBlocking(true, true);
  tracker.enqueueTickMovement(1, [[12, 10]], false, 15);
  tracker.advance(150, 1);
  assert.deepEqual(tiles(tracker), [11, 10]);
  tracker.advance(150, 1);
  assert.deepEqual(tiles(tracker), [12, 10]);
}
// A walk with no forced move is kept, and an animation that blocks walking still holds it.
{
  const tracker = new PlayerVisualTracker(10, 10);
  tracker.enqueueTickMovement(1, [[11, 10]], false);
  tracker.advance(200, 1);
  tracker.enqueueTickMovement(2, [[12, 10]], false);
  assert.equal(tracker.pathLength, 2);
  tracker.setPrimaryAnimBlocking(true, true);
  const [held] = tiles(tracker);
  tracker.advance(300, 1);
  assert.deepEqual(tiles(tracker), [held, 10]);
}

console.log("forced move route: ok");
