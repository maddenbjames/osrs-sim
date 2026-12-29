// Ocellus's third phase: its islands, the rocks across the arms, his sweep's band (voidPhase.js plays them out). Plain
// geometry, for the encounter, its tests and its scripts (tools/determinism/scenarios/ocellus.mjs).
import { isFloor, bossSize } from "./ids.js";

// OBS (REC: every tile the players stood on in their phases 3): the four islands; the arms between them (x 30 to
// 32, y 40 to 42) are void.
export const islands = {
  northEast: { minX: 33, maxX: 43, minY: 43, maxY: 52 },
  northWest: { minX: 19, maxX: 29, minY: 43, maxY: 52 },
  southWest: { minX: 19, maxX: 29, minY: 29, maxY: 39 },
  southEast: { minX: 33, maxX: 43, minY: 29, maxY: 39 },
};
export const inRect = ([x, y], r) => x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY;
export const islandOf = (tile) => (isFloor(tile) ? (Object.keys(islands).find((name) => inRect(tile, islands[name])) ?? null) : null);
// OBS (REC: 4 raids NE, NW, SW, SE; 1 NE, SE, SW, NW; 1 SE, NE, NW, SW): he goes where the team went, mostly
// counter-clockwise; this order picks his quadrant when the player is on none (inferred).
export const counterClockwise = ["northEast", "northWest", "southWest", "southEast"];

// OBS (REC: 34 jumps of the recorders, 12196 each): an arm's three rocks, from the end by one quadrant (`inner`, the
// room's middle) to the end by the other (`outer`). Each quadrant reaches one arm at its inner end and the next at its
// outer: from the north-east the team jumped onto 31,45 and off 31,51 onto 29,51, two tiles off the rock.
export const arms = {
  north: { rocks: [[31, 45], [31, 48], [31, 51]], inner: "northEast", outer: "northWest", locIds: [62688, 62686, 62690] },
  west: { rocks: [[27, 41], [24, 41], [21, 41]], inner: "northWest", outer: "southWest", locIds: [62687, 62686, 62689] },
  south: { rocks: [[31, 37], [31, 34], [31, 31]], inner: "southWest", outer: "southEast", locIds: [62690, 62686, 62688] },
  east: { rocks: [[35, 41], [38, 41], [41, 41]], inner: "southEast", outer: "northEast", locIds: [62689, 62686, 62687] },
};
const sideOf = { northEast: [1, 1], northWest: [-1, 1], southWest: [-1, -1], southEast: [1, -1] };
// Where a jump off a rock lands: two tiles off it, on the quadrant's side (OBS (REC), 12 of 12).
export const landing = (rock, quadrant) => {
  const [sx, sy] = sideOf[quadrant];
  return rock[0] === 31 ? [31 + 2 * sx, rock[1]] : [rock[0], 41 + 2 * sy];
};
// For a script or a test: the tile to click, from where the player stands, for his next jump toward the tile `to` on
// another island (voidPhase.js: one rock a click): the near end's rock, the next rock along, or `to` itself from the
// last rock (or once there).
export function nextClick(position, to) {
  const dest = islandOf(to);
  for (const arm of Object.values(arms)) {
    const i = arm.rocks.findIndex((rock) => rock[0] === position[0] && rock[1] === position[1]);
    if (i < 0) continue;
    const next = i + (arm.outer === dest ? 1 : -1);
    return next < 0 || next >= arm.rocks.length ? to : arm.rocks[next];
  }
  const island = islandOf(position);
  const arm = Object.values(arms).find((a) => (a.inner === island && a.outer === dest) || (a.outer === island && a.inner === dest));
  return !arm ? to : arm.inner === island ? arm.rocks[0] : arm.rocks[arm.rocks.length - 1];
}

// The tiles of his sweep from his south-west tile, the way he faces (one of eight), out to the island's edge, ring by
// ring: OBS (REC, 131 sweeps) three tiles a ring, from beside his side, or his corner and the two beside it.
export function sweepTiles(position, [dx, dy], island) {
  const [x, y] = position;
  const rings = [];
  for (let s = 1; s < 16; s++) {
    let ring;
    if (dx !== 0 && dy !== 0) {
      const corner = [dx > 0 ? x + bossSize - 1 : x, dy > 0 ? y + bossSize - 1 : y];
      const tip = [corner[0] + s * dx, corner[1] + s * dy];
      ring = [tip, [tip[0] - dx, tip[1]], [tip[0], tip[1] - dy]];
    } else if (dx !== 0) {
      const column = dx > 0 ? x + bossSize - 1 + s : x - s;
      ring = [0, 1, 2].map((k) => [column, y + k]);
    } else {
      const row = dy > 0 ? y + bossSize - 1 + s : y - s;
      ring = [0, 1, 2].map((k) => [x + k, row]);
    }
    const kept = ring.filter((tile) => islandOf(tile) === island);
    if (!kept.length) break;
    rings.push(kept);
  }
  return rings;
}
// The way of eight nearest to the player from his middle (OBS (REC): his sweep goes the way he faces, rounded).
export function sweepDirection(position, target) {
  const vx = target[0] - (position[0] + 1);
  const vy = target[1] - (position[1] + 1);
  if (vx === 0 && vy === 0) return [0, -1];
  const octant = Math.round(Math.atan2(vy, vx) / (Math.PI / 4));
  const angle = (octant * Math.PI) / 4;
  return [Math.round(Math.cos(angle)), Math.round(Math.sin(angle))];
}
// Beside his footprint, not diagonally (inferred: the game's melee rule).
export const meleeReach = (position, [x, y]) => {
  const [bx, by] = position;
  const inX = x >= bx && x < bx + bossSize;
  const inY = y >= by && y < by + bossSize;
  return (inX && (y === by - 1 || y === by + bossSize)) || (inY && (x === bx - 1 || x === bx + bossSize));
};
// A cut corner can leave either diagonal of his footprint over the void.
export function footprintIn([x, y], island) {
  const bounds = islands[island];
  for (let i = x; i < x + bossSize; i++) {
    for (let j = y; j < y + bossSize; j++) {
      if (!inRect([i, j], bounds) || !isFloor([i, j])) return false;
    }
  }
  return true;
}
export const covers = ([bx, by], [x, y]) => x >= bx && x < bx + bossSize && y >= by && y < by + bossSize;
export const orientation = ([dx, dy]) => (Math.round(Math.atan2(-dx, -dy) * (2048 / (Math.PI * 2))) + 2048) % 2048;

// Insolence's band from his middle toward the player, out to the island's edge, ring by ring (the rings his edge
// distance): OBS (REC, 40 swings in 6 raids) every tile within 0.9 of the line from his middle through the player, ahead
// of him: three tiles, then two, then three, and so on.
export function insolenceTiles(position, target, island) {
  const cx = position[0] + 1;
  const cy = position[1] + 1;
  let [vx, vy] = [target[0] - cx, target[1] - cy];
  if (vx === 0 && vy === 0) vy = -1;
  const length = Math.hypot(vx, vy);
  const rings = [];
  for (let k = 1; k < 16; k++) {
    const ring = [];
    for (let x = position[0] - k; x <= position[0] + bossSize - 1 + k; x++) {
      for (let y = position[1] - k; y <= position[1] + bossSize - 1 + k; y++) {
        const edge = Math.max(Math.max(position[0] - x, 0, x - (position[0] + bossSize - 1)), Math.max(position[1] - y, 0, y - (position[1] + bossSize - 1)));
        if (edge !== k) continue;
        const [dx, dy] = [x - cx, y - cy];
        if (dx * vx + dy * vy <= 0) continue;
        if (Math.abs(dx * vy - dy * vx) / length > 0.9) continue;
        if (islandOf([x, y]) === island) ring.push([x, y]);
      }
    }
    if (!ring.length) break;
    rings.push(ring);
  }
  return rings;
}
