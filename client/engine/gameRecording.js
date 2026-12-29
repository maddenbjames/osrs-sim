// A recording of the game itself, as two RuneLite plugins write it: Encounter
// Recorder (Mr Gnome's, on the Plugin Hub) and the Outside plugin, which
// carries that recorder (format 6, `"recorder": "outside"` in its header).
// One JSON object a line, each { t, c, e, ... }: the tick of the recording it
// belongs to (0 at its start), the client's cycle (30 a tick) and what it is.
// A tick's own lines come before its "tick" line, which is the state after
// that tick: the player (`me`), the interface (`ui`) and every NPC in sight
// (`npcs`). Positions are world tiles: `tile` is where the server has an actor
// (an NPC's south-west tile), x and y where the client draws it.
//
// observeRecording(recording, tick) is what a takeover needs from it
// (recordingTakeover.js): the state after `tick`, the player's stats and
// items as they stood, what each NPC has taken over the whole recording, and
// the lines of the ticks just before. No DOM: the file is read as text.

// RuneLite's HitsplatID.HEAL. OBS: Vardorvis's heals in 14 logged awakened
// fights; with them his hitpoints come to his health bar's.
export const healHitsplatType = 6;

// The lines a takeover reads back: what happened, not how it was drawn.
const eventKinds = new Set(["hit", "anim", "npc_spawn", "npc_gone", "npc_changed", "gfx", "proj", "spot", "death", "target", "var"]);

export class RecordingError extends Error {
  constructor(reason, details = {}) {
    super(`Recording: ${reason}`);
    this.name = "RecordingError";
    this.reason = reason;
    this.details = details;
  }
}

/** The lines of a recording (its text, unzipped), its header and the ticks it has a state for. */
export function parseRecording(text) {
  if (typeof text !== "string") throw new RecordingError("not-text");
  const lines = [];
  // Readers walk the timeline between events. Bound gaps by the size of the
  // input so a sparse timestamp cannot turn a small file into a long simulation.
  const rows = text.split("\n");
  for (const [index, raw] of rows.entries()) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    let line;
    try {
      line = JSON.parse(trimmed);
    } catch {
      // Only a final object without a newline can be a write interrupted by shutdown.
      if (index === rows.length - 1 && trimmed.startsWith("{") && !trimmed.endsWith("}")) break;
      throw new RecordingError("invalid-line", { line: index + 1 });
    }
    if (!Number.isSafeInteger(line?.t) || line.t < 0 || line.t > rows.length || typeof line.e !== "string" || !line.e)
      throw new RecordingError("invalid-line", { line: index + 1 });
    lines.push(line);
  }
  const header = lines[0]?.e === "header" ? lines[0] : null;
  if (!header) throw new RecordingError("not-a-recording");
  if (header.format !== 6) throw new RecordingError("unsupported-format");
  const ticks = [];
  for (const line of lines) if (line.e === "tick") ticks.push(line.t);
  if (ticks.length === 0) throw new RecordingError("no-ticks");
  return { header, lines, firstTick: ticks[0], lastTick: ticks.at(-1) };
}

const tileOf = (where) => (where?.tile ? { x: where.tile.x, y: where.tile.y, plane: where.tile.p } : where ? { x: where.x, y: where.y, plane: where.p } : null);
const refKey = (who) => (who?.k === "npc" ? String(who.i) : who?.k === "me" ? "me" : null);

/**
 * What a recording says at the end of `tick`:
 *   me, ui        the "tick" line's: tile, hpNow, prayNow, prayers, spec, run; style, spellbook, runOn
 *   npcs          each NPC in sight: { index, id, tile, drawn, orientation, animation, healthBar }
 *   stats         by the game's skill name: { level, boosted }, the last stat line of each
 *   worn, inventory  [id, quantity] per slot, the last items lines
 *   varps         varp -> value, the last var lines of whole varps
 *   npcHistory    by NPC index, over the whole recording up to `tick`: { id, spawnTick, spawnTile, goneTick,
 *                 hits: [[tick, amount, type]], anims: [[tick, animation]] } (an NPC in sight from the start has
 *                 the spawn of its "init" line, at tick 0)
 *   meHits        the hitsplats on the player: [[tick, amount, type]]
 *   trail         the last `historyTicks` ticks, each { t, me: tile, npcs: [{ index, id, tile, healthBar }] }
 *   events        the lines of those ticks (eventKinds)
 */
export function observeRecording(recording, tick, { historyTicks = 120 } = {}) {
  if (!Number.isInteger(tick) || tick < recording.firstTick || tick > recording.lastTick) {
    throw new RecordingError("tick-out-of-range", { tick, firstTick: recording.firstTick, lastTick: recording.lastTick });
  }
  const from = tick - historyTicks;
  let state = null;
  const stats = Object.create(null), containers = Object.create(null), varps = {}, npcHistory = Object.create(null), meHits = [], trail = [], events = [];
  const npcOf = (who) => (npcHistory[refKey(who)] ??= { id: who.id, spawnTick: null, spawnTile: null, goneTick: null, hits: [], anims: [] });
  for (const line of recording.lines) {
    if (line.t > tick) break;
    switch (line.e) {
      case "tick":
        if (line.t === tick) state = line;
        if (line.t > from) {
          trail.push({ t: line.t, me: tileOf(line.me), npcs: (line.npcs ?? []).map((npc) => ({ index: npc.who?.i, id: npc.who?.id, tile: tileOf(npc), healthBar: npc.hp ?? null })) });
        }
        break;
      case "stat":
        stats[line.skill] = { level: line.level, boosted: line.boosted };
        break;
      case "items":
        containers[line.which] = line.items;
        break;
      case "var":
        if (line.varbit === -1 && Number.isInteger(line.varp)) varps[line.varp] = line.value;
        break;
      case "npc_spawn":
        if (line.who?.k === "npc") {
          // An index can be used again by the next NPC: a spawn starts its record over.
          npcHistory[refKey(line.who)] = { id: line.who.id, spawnTick: line.t, spawnTile: tileOf(line), goneTick: null, hits: [], anims: [] };
        }
        break;
      case "npc_changed":
        if (line.who?.k === "npc") npcOf(line.who).id = line.who.id;
        break;
      case "npc_gone":
        if (line.who?.k === "npc") npcOf(line.who).goneTick = line.t;
        break;
      case "anim":
        if (line.who?.k === "npc") npcOf(line.who).anims.push([line.t, line.a]);
        break;
      case "hit":
        if (line.who?.k === "npc") npcOf(line.who).hits.push([line.t, line.amount, line.type]);
        else if (line.who?.k === "me") meHits.push([line.t, line.amount, line.type]);
        break;
    }
    if (line.t > from && eventKinds.has(line.e) && line.e !== "var") events.push(line);
  }
  if (!state?.me) throw new RecordingError("no-state-at-tick", { tick });
  return {
    tick,
    cycle: state.c,
    header: { format: recording.header.format, recorder: recording.header.recorder ?? "encounter-recorder", area: recording.header.area ?? null, label: recording.header.label ?? null, revision: recording.header.revision ?? null },
    me: { ...state.me, tile: tileOf(state.me) },
    ui: state.ui ?? {},
    npcs: (state.npcs ?? []).map((npc) => ({
      index: npc.who?.i, id: npc.who?.id, tile: tileOf(npc), drawn: { x: npc.x, y: npc.y },
      orientation: npc.o, animation: npc.a, healthBar: npc.hp ?? null, interacting: npc.int ?? null,
    })),
    stats,
    worn: containers.worn ?? [],
    inventory: containers.inv ?? [],
    varps,
    npcHistory,
    meHits,
    trail,
    events,
  };
}

/** An NPC's hitpoints lost over the recording up to the observed tick: damage less heals. */
export function netDamageTaken(history) {
  let net = 0;
  for (const [, amount, type] of history?.hits ?? []) net += type === healHitsplatType ? -amount : amount;
  return net;
}
