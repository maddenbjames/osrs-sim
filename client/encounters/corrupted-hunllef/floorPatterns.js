// The floor's patterns by the boss's health phase, arena-local tiles (0 to 11).
// OBS: two recorded kills, 93 patterns: 15 in the first phase, 25 in the
// second, 53 in the third. The shapes are the Near-Reality-derived ones of
// ../tsps Hunllef.Gauntlet.js, sorted into the pools in which they were seen.
const square = (size, x, y) => Array.from({ length: size * size }, (_, i) => [x + i % size, y + Math.floor(i / size)]);
const rectangle = (width, height, x, y) => Array.from({ length: width * height }, (_, i) => [x + i % width, y + Math.floor(i / width)]);

// OBS: the six by six squares only; no strip in 15 patterns. The south-west corner was not
// seen, inferred from the other three.
const easy = [
  square(6, 0, 0), square(6, 6, 0), square(6, 0, 6), square(6, 6, 6),
  square(6, 2, 2), square(6, 4, 2), square(6, 2, 4), square(6, 4, 4),
];
// OBS: the four squares off the walls, the strips and the double strips; no corner square in
// 25 patterns. The west strip was not seen, inferred from the other three.
const medium = [
  square(6, 2, 2), square(6, 4, 2), square(6, 2, 4), square(6, 4, 4),
  rectangle(4, 12, 0, 0), rectangle(4, 12, 8, 0), rectangle(12, 4, 0, 0), rectangle(12, 4, 0, 8),
  [...rectangle(4, 12, 0, 0), ...rectangle(4, 12, 8, 0)],
  [...rectangle(12, 4, 0, 0), ...rectangle(12, 4, 0, 8)],
];
// OBS: all five, each 8 to 12 times in 53 patterns; the middle square was not in tsps.
const hard = [
  [...square(3, 0, 0), ...square(3, 9, 0), ...square(3, 0, 9), ...square(3, 9, 9), ...square(4, 4, 4)],
  [...rectangle(2, 12, 0, 0), ...rectangle(2, 12, 10, 0), ...rectangle(8, 2, 2, 0), ...rectangle(8, 2, 2, 10)],
  [...square(4, 1, 1), ...square(4, 7, 1), ...square(4, 1, 7), ...square(4, 7, 7)],
  [...square(4, 0, 0), ...square(4, 8, 0), ...square(4, 0, 8), ...square(4, 8, 8)],
  square(6, 3, 3),
];

// OBS: the warning lasts 7, 5 and 3 ticks by the phase in which the pattern
// starts; the floor then burns until twice the warning of the phase it is in by
// then has passed, and the next pattern starts on the tick it clears (all 93
// patterns, the four phase changes among them). The first pattern of a kill
// warns one tick longer (2 of 2).
export const floorWarningTicks = [7, 5, 3];
export const floorPatterns = [easy, medium, hard].map((pool, phase) => pool.map((tiles, index) => ({
  phase,
  patternId: `${["easy", "medium", "hard"][phase]}-${String(index + 1).padStart(2, "0")}`,
  tiles,
  warningTicks: floorWarningTicks[phase],
})));

export const floorPhase = (hp, maxHp) => hp / maxHp > 2 / 3 ? 0 : hp / maxHp > 1 / 3 ? 1 : 2; // tsps controller
