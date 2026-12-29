// The Whisperer's rules as the wiki and RSPSApp's recordings have them (client/encounters/whisperer/), asserted on the
// determinism harness's scenarios (tools/determinism/scenarios/whisperer.mjs). Their digests say that nothing changed;
// this says what it is.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/whisperer.mjs";
import { seedLayout, sounds } from "../client/encounters/whisperer/data.js";
import { chargeBarRatio } from "../client/engine/npcState.js";
import { isArenaTileWalkable } from "../client/engine/arena.js";
import { hasLineOfSight } from "../client/engine/attackRange.js";

const BOSS = "whisperer";
const spots = { ranged: 2444, magic: 2445, bind: 2467, screechWater: 2451 };

// Each tick: her type, place and hitpoints, the player's tile and inventory, the snapshot, the shots she fired, the
// tentacles standing, the hits on the player, the messages; the bar over her as [what is left, of how many], the
// sounds her audio layer is handed, the souls standing, the tiles of a screech's wave, the columns' bars.
// What Protect from Melee leaves of a melee of this damage, in a version (the encounter's own rule).
let encounter = null; // the last run's
async function versionsHit(version, damage) {
  const { versions } = await import("../client/encounters/whisperer/encounter.js");
  return Object.getPrototypeOf(encounter).meleeHit.call({ version: versions[version] }, damage, { position: [0, 0] }).prayerReduction;
}
async function ticksOf(name) {
  const ticks = [];
  await runScenario(scenarios.find((scenario) => scenario.name === "whisperer/" + name), {
    onTick(tick, engine) {
      encounter = engine.encounter;
      const events = engine.getLastTickEvents();
      const visuals = events.filter((event) => event.type === "inferno_visual");
      const boss = engine.worldState.getNpc(BOSS);
      ticks[tick] = {
        type: boss?.npcTypeId, boss: boss && [...boss.position], hp: boss?.vitals.hp, maxHp: boss?.vitals.maxHp,
        player: [...engine.player().position], inventory: engine.player().inventory.map((item) => item?.id ?? null),
        state: structuredClone(engine.getEncounterSnapshot().state),
        projectiles: visuals.flatMap((event) => event.projectiles),
        shots: visuals.flatMap((event) => event.projectiles).filter((p) => p.spotAnimId === spots.ranged || p.spotAnimId === spots.magic).map((p) => (p.spotAnimId === spots.magic ? "magic" : "ranged")),
        binds: visuals.flatMap((event) => event.projectiles).filter((p) => p.spotAnimId === spots.bind).map((p) => p.endDelayCycles),
        tentacles: [...engine.worldState.actors.values()].filter((actor) => actor.id.startsWith("whisperer-tentacle-")).map((actor) => [actor.position[0] + 1, actor.position[1] + 1]),
        // Her own hits are typeless, as their kind says: a tentacle's 20, a screech's 45.
        hits: events.filter((event) => event.type === "hit_applied" && event.targetId === "player").map((event) => ({ kind: event.attackKind, damage: event.damage })),
        messages: events.filter((event) => event.type === "game_message").map((event) => event.segments.map((segment) => segment.text).join("")),
        heals: events.filter((event) => event.type === "hitsplat_spawned" && event.targetId === BOSS && event.hitsplatType === "heal").map((event) => event.amount),
        bar: boss?.chargeBar ? [Math.round(chargeBarRatio(boss.chargeBar, tick) * (boss.chargeBar.toTick - boss.chargeBar.fromTick)), boss.chargeBar.toTick - boss.chargeBar.fromTick] : null,
        drain: boss?.chargeBar?.drain, span: boss?.chargeBar ? [boss.chargeBar.fromTick, boss.chargeBar.toTick] : null,
        sounds: visuals.flatMap((event) => event.whispererSounds ?? []).map((sound) => [sound.id, sound.delayCycles]),
        souls: [...engine.worldState.actors.values()].filter((actor) => actor.id.startsWith("whisperer-soul-") && actor.alive).length,
        wave: visuals.flatMap((event) => event.graphics).filter((graphic) => graphic.spotAnimId === spots.screechWater).map((graphic) => graphic.target.position),
        // Each column of the fight's state that still stands or is shown, and whether its four tiles are closed.
        columnTiles: (engine.getEncounterSnapshot().state.special?.columns ?? []).map(({ at: [x, y] }) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].map(([tx, ty]) => isArenaTileWalkable(tx, ty))),
        columnSplats: events.filter((event) => event.type === "hitsplat_spawned" && event.targetId.startsWith("whisperer-column-")).length,
        columnBars: [...engine.worldState.actors.values()].filter((actor) => actor.id.startsWith("whisperer-column-")).map((actor) => actor.noHealthBar !== true),
        // The souls that can be attacked, and whether a cast of this spell on her is sure to hit (her rule).
        soulsOpen: [...engine.worldState.actors.values()].filter((actor) => actor.id.startsWith("whisperer-soul-") && actor.alive && !actor.untargetable).length,
        sure: boss ? ["Ice Barrage", "Fire Surge"].map((spell) => engine.encounter.getEngineRules().playerAlwaysAccurate({ player: { manualCastSpell: spell } }, { target: boss })) : null,
        // Undead Grasp, with and without Mark of Darkness, and Skeletal Grasp with it.
        grasps: boss ? [["Undead Grasp", 10], ["Undead Grasp", 0], ["Skeletal Grasp", 10]].map(([spell, mark]) => engine.encounter.getEngineRules().playerAlwaysAccurate({ player: { manualCastSpell: spell, combatTimers: { markOfDarknessActiveTicks: mark } } }, { target: boss })) : null,
        clips: visuals.flatMap((event) => event.animations).filter((animation) => animation.actorId === BOSS).map((animation) => animation.clipId),
        graphics: visuals.flatMap((event) => event.graphics).map((graphic) => graphic.spotAnimId),
        lashes: visuals.flatMap((event) => event.animations).filter((animation) => animation.clipId === "attack" && animation.actorId.startsWith("whisperer-tentacle-")).map((animation) => animation.delayCycles),
        lashHolds: visuals.flatMap((event) => event.animations).filter((animation) => animation.clipId === "attack" && animation.actorId.startsWith("whisperer-tentacle-")).map((animation) => animation.durationCycles ?? null),
        specialsDone: engine.getEncounterSnapshot().state.specialsDone,
      };
    },
  });
  return ticks;
}
const when = (ticks, test) => ticks.flatMap((tick, n) => (tick && test(tick, n) ? [n] : []));
const gaps = (list) => list.slice(1).map((value, n) => value - list[n]);

{
  // Disturbed from her north side: flung 3 tiles north; the Odd Figure for 4 ticks; her first shots 8, 9 and 10 ticks
  // after (RSPSApp), each landing 3 ticks after it is fired; then a volley every 10 ticks (WIKI), all of one style
  // before her first special, and four tentacles 5 ticks after each.
  const ticks = await ticksOf("standing");
  const disturbed = when(ticks, (tick) => tick.state.phase === "waking")[0];
  assert.ok(disturbed > 0, "she is disturbed");
  assert.deepEqual([0, 1, 2, 3].map((n) => ticks[disturbed + n].player[1]), [38, 38, 38, 38], "flung 3 tiles north of her north side (35), at once (OBS)");
  assert.ok([0, 1, 2, 3].every((n) => ticks[disturbed + n].player[0] === 32));
  // RSPSApp (1703): the player reaches down beside her the tick before (827), and is flung with its own sequence
  // (9799) as she rises. OBS: three tiles at once, drawn as one move over two ticks.
  assert.deepEqual(ticks[disturbed - 1].player, [32, 35]);
  assert.deepEqual([ticks[disturbed - 1].state.phase, ticks[disturbed - 1].state.playerAnimation], ["asleep", { seqId: 827, tick: disturbed - 1 }]);
  assert.deepEqual(ticks[disturbed - 2].state.playerAnimation, null);
  assert.deepEqual(ticks[disturbed].state.playerAnimation, { seqId: 9799, tick: disturbed });
  assert.deepEqual([0, 1, 2, 3].map((n) => ticks[disturbed + n].state.forcedMoveCycles), [60, null, null, null]);
  assert.equal(ticks[disturbed + 3].state.form, "figure", "the Odd Figure for 4 ticks");
  assert.equal(ticks[disturbed + 4].state.form, "boss");
  const shots = when(ticks, (tick) => tick.shots.length);
  assert.deepEqual(shots.slice(0, 3), [disturbed + 8, disturbed + 9, disturbed + 10]);
  assert.ok(gaps(shots.filter((_, n) => n % 3 === 0)).every((gap) => gap === 10), "a volley every 10 ticks");
  for (let n = 0; n + 2 < shots.length; n += 3) {
    const volley = [ticks[shots[n]].shots[0], ticks[shots[n + 1]].shots[0], ticks[shots[n + 2]].shots[0]];
    assert.equal(new Set(volley).size, 1, `before a special a volley is of one style (${volley})`);
  }
  // Tentacles: rise 5 ticks after the volley, at the four corners 4 tiles from the player (an X); hit 3 ticks after
  // they rise, once a wave, for 20; gone a tick later.
  const risen = when(ticks, (tick, n) => tick.tentacles.length && !ticks[n - 1].tentacles.length);
  assert.equal(risen[0], shots[0] - 1 + 5);
  const [px, py] = ticks[risen[0]].player;
  assert.deepEqual(ticks[risen[0]].tentacles.map(String).sort(), [[px - 4, py - 4], [px + 4, py - 4], [px - 4, py + 4], [px + 4, py + 4]].map(String).sort());
  // (While the player has sanity: standing in every wave, they lose it all, and insanity hurts them too.)
  for (const tick of risen.filter((n) => ticks[n + 4] && ticks[n + 3].state.sanity > 0)) {
    assert.deepEqual(ticks[tick + 3].hits.filter((hit) => hit.kind === "typeless").map((hit) => hit.damage), [20], "the wave hits once, for 20");
    assert.equal(ticks[tick + 4].tentacles.length, 0);
  }
  // WIKI: 20 sanity a hit, and 1 back every 4 ticks outside the Shadow Realm (which may fall on the same tick).
  assert.ok([-20, -19].includes(ticks[risen[0] + 3].state.sanity - ticks[risen[0] + 2].state.sanity));
  // The sounds of no animation (RSPSApp, 3281): as she is disturbed; a shot's impact, as it lands (90 cycles); one
  // for a wave of tentacles as it rises, four as it lashes, and one on each tentacle's tile a tick later.
  // WIKI: with no sanity left the player is not long for the world: none comes back by itself, though the normal
  // realm gives it back until then, and the hits come every 2 ticks, twice as hard each time.
  const mad = when(ticks, (tick) => tick.messages.includes("The darkness of the Shadow Realm begins to consume your mind!"));
  assert.equal(mad.length, 1);
  assert.ok(ticks.slice(mad[0]).every((tick) => tick.state.sanity === 0 && !tick.state.shadow));
  [5, 10, 20, 40, 80, 160, 160].forEach((damage, index) => assert.ok(ticks[mad[0] + 1 + 2 * index].hits.some((hit) => hit.damage === damage), `${damage} on ${mad[0] + 1 + 2 * index}`));
  assert.deepEqual(ticks[disturbed].sounds, sounds.disturb);
  const impacts = new Set([sounds.rangedImpact[0][0], sounds.magicImpact[0][0]]);
  for (const n of shots.slice(0, 3)) assert.deepEqual(ticks[n].sounds.filter(([id]) => impacts.has(id)).map(([, delay]) => delay), [90]);
  assert.deepEqual(ticks[risen[0]].sounds.filter(([id]) => id === sounds.tentacleSpawn[0][0]).length, 1);
  assert.deepEqual(ticks[risen[0] + 1].sounds, sounds.tentacleAttack);
  assert.deepEqual(ticks[risen[0] + 2].sounds, Array(4).fill([sounds.tentaclePath.id, sounds.tentaclePath.delayCycles]));
}

{
  // The whole fight: her three specials at 720, 495 and 270 in one of two orders (WIKI), each met in the Shadow
  // Realm while the fragment glows; a bind after each; the enrage at 0, and the kill.
  const ticks = await ticksOf("kill");
  const starts = when(ticks, (tick, n) => tick.state.special && !ticks[n - 1].state.special);
  const kinds = starts.map((n) => ticks[n].state.special.kind);
  assert.ok(["seeds,screech,souls", "screech,souls,seeds"].includes(String(kinds)), String(kinds));
  starts.forEach((n, index) => assert.ok(ticks[n].hp <= [720, 495, 270][index], `special ${index + 1} at ${ticks[n].hp}`));
  for (const n of starts) {
    const { kind } = ticks[n].state.special;
    // RSPSApp (3281): the fragment pulses 6 ticks after the teleport for the seeds, 5 for the screech, 3 for the souls.
    const pulse = when(ticks, (tick, m) => m > n && tick.state.special?.switchAllowed)[0];
    assert.equal(pulse - n, { seeds: 6, screech: 5, souls: 3 }[kind], kind);
    assert.ok(ticks[pulse].inventory.includes(28356), "the fragment glows");
    assert.ok(ticks[n].inventory.includes(28357), "and not before");
    assert.ok(ticks[pulse].messages.includes("Your blackstone fragment pulses with dark energy..."));
  }
  // The scene draws no event with a number that is not whole and not negative: each projectile's are.
  for (const tick of ticks) for (const projectile of tick?.projectiles ?? [])
    for (const field of ["spotAnimId", "startDelayCycles", "endDelayCycles", "slope", "startOffset", "startHeight", "endHeight"])
      assert.ok(Number.isInteger(projectile[field]) && projectile[field] >= 0, `${field} of ${JSON.stringify(projectile)}`);
  // The seeds: one of the four layouts, all their light seeds stomped.
  const seeds = starts.find((n) => ticks[n].state.special.kind === "seeds");
  const seedsOut = when(ticks, (tick, m) => m > seeds && tick.state.special?.active)[0];
  assert.ok([0, 1, 2, 3].map((pattern) => seedLayout(pattern).length).includes(ticks[seedsOut].state.special.seeds.length));
  assert.ok(when(ticks, (tick) => tick.messages.some((text) => text.startsWith("You manage to deter all of the shadow leeches"))).length === 1);
  // A seed goes under the tile the player ends a tick on, one at most a tick; a seed run over stays.
  let ranOver = 0;
  for (let m = seedsOut + 1; ticks[m].state.special?.seeds?.length; m++) {
    const at = (tick) => tick.state.special.seeds.map((seed) => String(seed.at));
    const gone = at(ticks[m - 1]).filter((tile) => !at(ticks[m]).includes(tile));
    assert.deepEqual(gone, gone.length ? [String(ticks[m].player)] : [], "the seed gone on " + m);
    const [from, to] = [ticks[m - 1].player, ticks[m].player];
    if (Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])) === 2 && at(ticks[m]).includes(String([from[0] + Math.sign(to[0] - from[0]), from[1] + Math.sign(to[1] - from[1])]))) ranOver++;
  }
  assert.ok(ranOver > 0, "a seed run over in the scenario");
  // The screech: eight columns, one of 60 beside one of 40, the rest 20 or 40; three blasts 6 ticks apart, each
  // taking 20 from every column; the player behind a column each time takes none.
  const screech = starts.find((n) => ticks[n].state.special.kind === "screech");
  const columns = ticks[screech + 5].state.special.columns.map((column) => column.hp);
  assert.equal(columns.length, 8);
  assert.equal(columns.filter((hp) => hp === 60).length, 1);
  assert.equal(columns[(columns.indexOf(60) + 1) % 8], 40);
  assert.ok(columns.every((hp) => [20, 40, 60].includes(hp)) && columns.filter((hp) => hp === 40).length <= 3);
  const screechEnd = when(ticks, (tick, m) => m > screech && !tick.state.special)[0];
  // A column's four tiles are closed to the player while it stands, and open again once it is gone.
  const columnTicks = when(ticks, (tick) => tick.columnTiles.length);
  assert.ok(columnTicks.length > 15 && columnTicks.every((n) => ticks[n].columnTiles.flat().every((open) => open === false)), "the columns' tiles are closed");
  const [cx, cy] = ticks[screech + 5].state.special.columns[0].at;
  assert.ok(ticks[screechEnd + 1].columnTiles.length === 0);
  await runScenario(scenarios.find((scenario) => scenario.name === "whisperer/kill"), { onTick(tick) {
    // catsnarter, from play: no line of sight across a column that stands.
    if (tick === screech + 6) assert.equal(hasLineOfSight(cx, cy - 1, cx, cy + 2), false, "no line of sight across a column");
    if (tick === screechEnd + 1) assert.ok(isArenaTileWalkable(cx, cy) && hasLineOfSight(cx, cy - 1, cx, cy + 2), "open once the columns are gone");
  } });
  // OBS: once a special is done a wave of tentacles stays 5 ticks, not 4; and one that has risen stays its ticks
  // through the start of the next special (part 3: risen on 60, the souls on 63, gone on 65).
  const waves = when(ticks, (tick, n) => n > 0 && tick.tentacles.length && !ticks[n - 1].tentacles.length && ticks[n + 5]?.state.phase === "fight" && tick.state.phase === "fight");
  const late = waves.filter((n) => ticks[n].state.specialsDone >= 1);
  assert.ok(late.length >= 3 && waves.length > late.length, "waves before and after the first special");
  for (const n of waves) {
    const stays = ticks[n].state.specialsDone >= 1 ? 5 : 4;
    assert.deepEqual([ticks[n + stays - 1].tentacles.length > 0, ticks[n + stays].tentacles.length], [true, 0], "the wave of " + n + " stays " + stays);
    // Its lash (60 cycles, from 30 cycles into the next tick) ends as it goes: held on its last frame for the tick more.
    assert.deepEqual([...new Set(ticks[n + 1].lashHolds)], [stays === 5 ? 90 : null], "the lash of " + n);
  }
  assert.ok(starts.some((n) => ticks[n].tentacles.length > 0), "tentacles stand as a special starts");
  assert.equal(ticks.slice(screech, screechEnd + 1).flatMap((tick) => tick.hits).filter((hit) => hit.kind === "typeless" && hit.damage === 45).length, 0, "hidden from all three");
  // RSPSApp (3281): the bar over her counts the 11 ticks to the first blast, from the tick after the fragment
  // pulses, and is gone with that blast. Each blast is heard, and crosses the water but for the columns standing
  // and the cover behind each.
  const blasts = when(ticks, (tick, m) => m > screech && m <= screechEnd && tick.sounds.some(([id]) => id === sounds.screechBlast[0][0]));
  assert.deepEqual(blasts.map((m) => m - screech), [17, 23, 29]);
  assert.deepEqual(ticks[screech + 6].bar, [11, 11]);
  // The bar is the engine's charge bar told to empty, the same from tick to tick.
  assert.equal(ticks[screech + 6].drain, true);
  assert.deepEqual(ticks[screech + 6].span, ticks[screech + 10].span);
  assert.deepEqual(ticks[blasts[0] - 1].bar, [1, 11]);
  assert.equal(ticks[blasts[0]].bar, null);
  for (const m of blasts) {
    const standing = ticks[m - 1].state.special.columns;
    assert.ok(ticks[m].wave.length > 300, "a wave of " + ticks[m].wave.length + " tiles");
    assert.ok(ticks[m].wave.every(([x, y]) => !standing.some(({ at }) => x >= at[0] && x < at[0] + 2 && y >= at[1] && y < at[1] + 4)));
    // The blast's 20 on each standing column, 2 ticks later: shown in the Shadow Realm, where the player is.
    assert.ok(ticks[m + 2].state.shadow);
    assert.equal(ticks[m + 2].columnSplats, standing.length);
    // RSPSApp: a column the blast spends stands a tick more, as it looked, and is gone on the next.
    const spent = ticks[m + 2].state.special.spentColumns;
    assert.deepEqual(spent, standing.filter((column) => !ticks[m + 2].state.special.columns.some(({ index }) => index === column.index)).map(({ index, hp }) => ({ index, hp })));
    assert.ok(spent.length > 0 && ticks[m + 2].columnBars.length === standing.length, "the spent columns still stand on " + (m + 2));
    if (ticks[m + 3].state.special) assert.deepEqual([ticks[m + 3].state.special.spentColumns, ticks[m + 3].columnBars.length], [[], standing.length - spent.length]);
  }
  // WIKI: a column's hitpoints bar shows in the Shadow Realm alone.
  for (let m = screech + 5; m < screechEnd; m++) assert.ok(ticks[m].columnBars.every((shown) => shown === ticks[m].state.shadow), "the columns' bars on " + m);
  // The seeds' bar: their 40 ticks, from the tick after the pulse.
  assert.deepEqual(ticks[seedsOut + 1].bar, [39, 40]);
  // The souls: twelve, in sets of 2, 3, 3 and 4; not all killed, so she heals 100 and the player takes 50 (WIKI).
  const souls = starts.find((n) => ticks[n].state.special.kind === "souls");
  const soulsEnd = when(ticks, (tick, m) => m > souls && !tick.state.special)[0];
  assert.ok(ticks[soulsEnd].heals.includes(100), "she heals 100 from the chant");
  assert.equal(ticks[souls + 4].souls, 12);
  // A soul can be attacked from the Shadow Realm alone: so neither the player nor their thrall reaches one from outside.
  for (let m = souls + 4; m < soulsEnd; m++) assert.equal(ticks[m].soulsOpen, ticks[m].state.shadow ? ticks[m].souls : 0, "the souls open on " + m);
  assert.ok(ticks.slice(souls + 4, soulsEnd).some((tick) => tick.state.shadow) && ticks.slice(souls + 4, soulsEnd).some((tick) => !tick.state.shadow && tick.souls));
  // RSPSApp (3281): the bar from the tick after they appear, of 17; 3 ticks after the chant its result, and a
  // whisper of the sets left, in this order.
  assert.deepEqual(ticks[souls + 5].bar, [16, 17]);
  assert.deepEqual(ticks[soulsEnd + 3].messages, ["You fail to disrupt the Whisperer's chant.", "Strange Whisper: Sanitas Mors Vita Oratio."]);
  // A bind after each special that leaves her above the next one's threshold: its projectile arrives after 170 to
  // 200 cycles by how far the player is (RSPSApp), and holds them on the tick it lands.
  const binds = when(ticks, (tick) => tick.binds.length);
  assert.ok(binds.length >= 2);
  for (const n of binds) {
    const cycles = ticks[n].binds[0];
    assert.ok([170, 180, 200].includes(cycles), String(cycles));
    const lands = n + Math.ceil(cycles / 30);
    assert.ok(ticks[lands].messages.includes("The Whisperer binds you in place!"), `the bind cast on ${n} lands on ${lands}`);
    assert.equal(ticks[n].state.form, "binding", "her binding form");
    // RSPSApp: her first step after the player 5 ticks after the cast, a tile a tick.
    assert.deepEqual(ticks[n + 4].boss, ticks[n].boss);
    assert.equal(Math.max(...ticks[n + 5].boss.map((value, axis) => Math.abs(value - ticks[n].boss[axis]))), 1, "her first step on " + (n + 5));
  }
  // OBS: the bind 4 ticks after the seeds end.
  const seedsEnd = when(ticks, (tick) => tick.messages.some((text) => text.startsWith("You manage to deter all of the shadow leeches")))[0];
  assert.ok(binds.includes(seedsEnd + 4), `a bind 4 ticks after the seeds end on ${seedsEnd}: ${binds}`);
  // A seed stomped in the Shadow Realm has its graphic of that realm (RSPSApp); the other is OBS's, outside it.
  const stomps = when(ticks, (tick) => tick.graphics.includes(2463) || tick.graphics.includes(2460));
  assert.ok(stomps.length >= 8 && stomps.every((n) => ticks[n].graphics.includes(ticks[n].state.shadow ? 2463 : 2460)));
  // OBS: her volleys 10 ticks apart until her second special is done, and 8 from then.
  const firstShots = when(ticks, (tick, n) => tick.shots.length && tick.state.phase === "fight" && !ticks[n - 1].shots.length && !ticks[n - 2].shots.length);
  const paces = firstShots.slice(1).map((n, index) => [ticks[firstShots[index]].specialsDone, ticks[n].specialsDone, n - firstShots[index]]).filter(([before, after]) => before === after);
  assert.ok(paces.filter(([done, , gap]) => done < 2 && gap === 10).length >= 3 && paces.filter(([done, , gap]) => done >= 2 && gap === 8).length >= 3, JSON.stringify(paces));
  assert.ok(paces.every(([done, , gap]) => gap <= (done < 2 ? 10 : 8)), JSON.stringify(paces));
  // WIKI: once the bind has hit the player, an ice spell is sure to freeze her; another spell, and an ice spell at
  // another time, are rolled as ever.
  const held = when(ticks, (tick, n) => n < tick.state.playerBoundUntil);
  assert.ok(held.length >= 8);
  ticks.forEach((tick, n) => tick?.sure && assert.deepEqual(tick.sure, [held.includes(n), false], "sure to hit on " + n));
  // WIKI: on the Arceuus book Undead Grasp under Mark of Darkness is sure too, and no other grasp.
  ticks.forEach((tick, n) => tick?.grasps && assert.deepEqual(tick.grasps, [held.includes(n), false, false], "a grasp on " + n));
  // WIKI: the "+" comes after her second special; until then every wave is an X.
  const diagonal = (n) => ticks[n].tentacles.every(([x, y]) => [ticks[n].player, ticks[n - 1].player].some(([px, py]) => Math.abs(x - px) === 4 && Math.abs(y - py) === 4));
  const risen = when(ticks, (tick, n) => tick.tentacles.length && !ticks[n - 1].tentacles.length);
  const early = risen.filter((n) => ticks[n].specialsDone < 2 && ticks[n].state.phase === "fight");
  assert.ok(early.length >= 5 && early.every(diagonal), "an X before the second special");
  assert.ok(risen.some((n) => ticks[n].specialsDone >= 2 && ticks[n].state.phase === "fight" && !diagonal(n)), "a + after it");
  // A tentacle's lash starts half a tick after its tick (the tick after it rises), and so ends as it goes.
  assert.ok(ticks.flatMap((tick) => tick?.lashes ?? []).length > 20 && ticks.every((tick) => (tick?.lashes ?? []).every((delay) => delay === 30)));
  // The enrage: at 0 she heals to 140, pulls the player into the Shadow Realm 4 ticks later (OBS), and fires
  // a shot every 2 ticks until she dies.
  const enraged = when(ticks, (tick) => tick.state.phase === "enraged")[0];
  assert.deepEqual([ticks[enraged].hp, ticks[enraged].maxHp, ticks[enraged].heals], [140, 140, [140]]);
  const pulled = when(ticks, (tick, m) => m > enraged && tick.state.shadow)[0];
  assert.equal(pulled - enraged, 4);
  assert.ok(ticks[pulled].messages.includes("The Whisperer pulls you into the Shadow Realm..."));
  const enragedShots = when(ticks, (tick, m) => m > enraged && tick.shots.length && tick.state.phase === "enraged");
  assert.equal(enragedShots[0] - enraged, 7);
  assert.ok(gaps(enragedShots).every((gap) => gap === 2), String(gaps(enragedShots)));
  const dead = when(ticks, (tick) => tick.state.phase === "dead")[0];
  assert.ok(dead && ticks[dead].state.sanity === 100 && !ticks[dead].state.shadow, "sanity back as she dies, and out of the Shadow Realm");
  // WIKI: a shot still in the air as she dies does no damage. (She had fired within the 3 ticks a shot flies.)
  assert.ok(enragedShots.some((n) => n > dead - 3), "a shot in the air as she dies");
  assert.deepEqual(ticks.slice(dead + 1).flatMap((tick) => tick?.hits ?? []), []);
}

{
  // Awakened: five shots a volley, two of one style and three of the other before her second special (WIKI).
  const ticks = await ticksOf("awakened-volleys");
  const shots = when(ticks, (tick) => tick.shots.length).slice(0, 5).map((n) => ticks[n].shots[0]);
  assert.equal(shots.length, 5);
  assert.deepEqual([...new Set(shots)].map((style) => shots.filter((s) => s === style).length).sort(), [2, 3]);
  assert.equal(shots[0], shots[1]);
}

{
  // Awakened, her first three specials (the scenario takes her hitpoints to each).
  const ticks = await ticksOf("awakened-specials");
  // WIKI: the X is seven tentacles, the corners and sides but one, four tiles from the player; one under her does
  // not rise. 30 and 30 sanity a hit, and none comes back.
  const risen = when(ticks, (tick, n) => tick.tentacles.length && !ticks[n - 1].tentacles.length);
  const around = ([px, py]) => [-4, 0, 4].flatMap((dx) => [-4, 0, 4].map((dy) => [px + dx, py + dy])).filter(([x, y]) => x !== px || y !== py).map(String);
  for (const n of risen.slice(0, 4)) {
    assert.ok([6, 7].includes(ticks[n].tentacles.length), ticks[n].tentacles.length + " tentacles");
    // Around the tile the player was on as they rose: this tick's, or the one before for a player who moved since.
    assert.ok([ticks[n].player, ticks[n - 1].player].some((from) => ticks[n].tentacles.every((tile) => around(from).includes(String(tile)))));
  }
  assert.ok(risen.slice(0, 4).some((n) => ticks[n].tentacles.length === 7));
  assert.equal(ticks[risen[0] + 3].state.sanity - ticks[risen[0] + 2].state.sanity, -30);
  // WIKI (Sanity): with none left, hurt every 2 ticks: 5, then twice as much each time, to the 160 that kills.
  const mad = when(ticks, (tick) => tick.messages.includes("The darkness of the Shadow Realm begins to consume your mind!"))[0];
  [5, 10, 20, 40, 80, 160, 160].forEach((damage, index) => {
    assert.ok(ticks[mad + 1 + 2 * index].hits.some((hit) => hit.damage === damage), `${damage} on ${mad + 1 + 2 * index}: ${JSON.stringify(ticks[mad + 1 + 2 * index].hits)}`);
  });
  const starts = when(ticks, (tick, n) => tick.state.special && !ticks[n - 1].state.special);
  assert.equal(starts.length, 3);
  const of = (kind) => starts.find((n) => ticks[n].state.special.kind === kind);
  // WIKI: the seeds' 26 ticks, on her bar.
  assert.deepEqual(ticks[of("seeds") + 7].bar, [25, 26]);
  // WIKI: five screeches.
  const screechEnd = when(ticks, (tick, m) => m > of("screech") && !tick.state.special)[0];
  assert.equal(when(ticks, (tick, m) => m > of("screech") && m <= screechEnd && tick.sounds.some(([id]) => id === sounds.screechBlast[0][0])).length, 5);
  // WIKI: sixteen souls, and 35 ticks; with any soul left the chant lands whole, she healing 100 and the player
  // taking 75 (WIKI, her infobox).
  const souls = of("souls");
  const soulsEnd = when(ticks, (tick, m) => m > souls && !tick.state.special)[0];
  assert.equal(ticks[souls + 4].souls, 16);
  assert.deepEqual(ticks[souls + 5].bar, [33, 34]);
  assert.ok(ticks[soulsEnd - 1].souls > 0 && ticks[soulsEnd - 1].souls < 16, "some souls killed, not all");
  assert.ok(ticks[soulsEnd].heals.includes(100) && ticks[soulsEnd].hits.some((hit) => hit.damage === 75));
  assert.ok(ticks[soulsEnd + 3].messages.includes("You fail to disrupt the Whisperer's chant."));
  // RSPSApp (3285, 3299): her first step 3 ticks after the bind's cast; WIKI: 2 ticks run, then walked.
  const binds = when(ticks, (tick) => tick.binds.length);
  assert.ok(binds.length >= 2);
  const moved = (from, to) => Math.max(...ticks[to].boss.map((value, axis) => Math.abs(value - ticks[from].boss[axis])));
  for (const n of binds) assert.equal(moved(n, n + 2), 0);
  // RSPSApp: a bind in flight lands though she has reached the player and meleed first, as she does here (the
  // first: cast, a melee 3 ticks later, and the bind after it).
  for (const n of binds) {
    const lands = n + Math.ceil(ticks[n].binds[0] / 30);
    assert.ok(ticks[lands].messages.includes("The Whisperer binds you in place!"), `the bind cast on ${n} lands on ${lands}`);
    // WIKI: the bind "lasts for ~8 seconds": 13 ticks from its cast.
    assert.equal(ticks[lands].state.playerBoundUntil, n + 13);
  }
  // WIKI: awakened, 50 to 72 and 37 to 52 through prayer; post-quest a share of it.
  assert.deepEqual(await Promise.all([50, 61, 72].map((damage) => versionsHit("awakened", damage))), [{ type: "cap", value: 37 }, { type: "cap", value: 45 }, { type: "cap", value: 52 }]);
  assert.deepEqual(await versionsHit("postQuest", 42), { type: "reduce", value: 0.67 });
  assert.ok(binds.some((n) => ticks.slice(n, n + Math.ceil(ticks[n].binds[0] / 30)).some((tick) => tick.sounds.some(([id]) => id === sounds.melee[0][0]))), "a melee before a bind lands");
  // (One bind finds the player under her, and she only steps off them.)
  const far = binds.find((n) => moved(n, n + 6) >= 6);
  assert.ok(far, "a chase of 6 tiles");
  assert.deepEqual([moved(far + 2, far + 3), moved(far + 3, far + 4), moved(far + 4, far + 5), moved(far + 5, far + 6)], [2, 2, 1, 1]);
}


{
  // WIKI: without the Blackstone fragment she is not fought: the Odd Figure is not disturbed, and the player is told
  // once (RSPSApp's wording).
  const ticks = await ticksOf("no-fragment");
  assert.ok(ticks.every((tick) => tick.state.phase === "asleep"));
  assert.deepEqual(ticks.flatMap((tick) => tick.messages), ["It would not be wise to proceed without a way to traverse the Shadow Realm."]);
}

{
  // WIKI: a player under her is meleed as one beside her: two equal hits a tick apart, every 5 ticks, and no volley.
  const ticks = await ticksOf("under-her");
  const under = when(ticks, (tick) => String(tick.player) === "32,33" && String(tick.boss) === "31,32");
  assert.ok(under.length > 30);
  const melees = when(ticks, (tick, n) => n > under[0] && tick.sounds.some(([id]) => id === sounds.melee[0][0]));
  assert.ok(melees.length >= 6 && gaps(melees).every((gap) => gap === 5), String(melees));
  // WIKI: a player who comes into her melee in the middle of a volley is meleed at once, the rest of it dropped:
  // here after its first shot, the other two never fired.
  const volley = when(ticks, (tick) => tick.shots.length);
  const firstMelee = when(ticks, (tick) => tick.sounds.some(([id]) => id === sounds.melee[0][0]))[0];
  assert.deepEqual([volley.length, firstMelee - volley[0]], [1, 1]);
  for (const n of melees) assert.equal(ticks[n].hits[0].damage, ticks[n + 1].hits[0].damage);
  assert.equal(when(ticks, (tick, n) => n > melees[0] + 3 && tick.shots.length).length, 0, "no shot while the player is under her");
}

{
  // OBS (the kill of 3 December 2026), on its player's walk: beside her as a volley's first shot is fired, the
  // rest of it is a melee, twice the same hit a tick apart and no tentacles; her next volley begins on the first
  // tick she finds the player away, its first shot 2 ticks after they left (5 after the cut volley's).
  const ticks = await ticksOf("recorded");
  const woke = when(ticks, (tick) => tick.state.phase === "waking")[0];
  const shots = when(ticks, (tick) => tick.shots.length);
  const melees = when(ticks, (tick) => tick.sounds.some(([id]) => id === sounds.melee[0][0]));
  assert.deepEqual(shots.slice(0, 10).map((n) => n - woke), [8, 9, 10, 18, 19, 20, 28, 33, 34, 35]);
  assert.equal(melees[0] - woke, 29);
  assert.deepEqual([ticks[woke + 28].player, ticks[woke + 30].player, ticks[woke + 31].player].map(String), ["32,35", "32,35", "32,37"]);
  assert.deepEqual([ticks[woke + 29].hits.length, ticks[woke + 30].hits.length], [1, 1]);
  assert.equal(ticks[woke + 29].hits[0].damage, ticks[woke + 30].hits[0].damage);
  assert.ok(ticks[woke + 29].hits[0].damage >= 26 && ticks[woke + 29].hits[0].damage <= 42);
  assert.deepEqual(ticks.slice(woke + 29, woke + 37).map((tick) => tick.tentacles.length), Array(8).fill(0), "no tentacles after a volley cut short");
  assert.equal(ticks[woke + 37].tentacles.length, 4, "and four after the next");
  // OBS: a shot's projectile as the game sends it, and the shot's graphic on the player at its height.
  const shot = ticks[woke + 8].projectiles[0];
  assert.deepEqual([shot.startDelayCycles, shot.endDelayCycles, shot.slope, shot.startOffset, shot.startHeight, shot.endHeight], [30, 90, 254, 128, 350, 100]);
  // OBS: the bind 10 ticks after the last screech, 4 after she plays its sequence with nothing cast. From the cast
  // she stands 5 ticks, walks ten steps, is herself again on the 15th and fires on the 17th; no step more.
  const blasts = when(ticks, (tick) => tick.sounds.some(([id]) => id === sounds.screechBlast[0][0]));
  const cast = when(ticks, (tick) => tick.binds.length)[0];
  assert.equal(blasts.length, 3);
  assert.equal(cast - blasts[2], 10);
  assert.deepEqual(when(ticks, (tick, n) => n > blasts[2] && tick.clips.includes("bind")), [blasts[2] + 4, cast]);
  const [bind] = ticks[cast].projectiles;
  assert.deepEqual([bind.startDelayCycles, bind.endDelayCycles, bind.slope, bind.startOffset, bind.startHeight, bind.endHeight], [80, 170, 16, 150, 580, 0]);
  const steps = when(ticks, (tick, n) => n >= cast && String(tick.boss) !== String(ticks[n - 1].boss));
  assert.deepEqual(steps, Array.from({ length: 10 }, (_, n) => cast + 5 + n));
  assert.deepEqual([ticks[cast + 14].state.form, ticks[cast + 15].state.form], ["binding", "boss"]);
  assert.equal(when(ticks, (tick, n) => n > cast && tick.shots.length)[0], cast + 17);
  assert.equal(when(ticks, (tick, n) => n > cast && tick.sounds.some(([id]) => id === sounds.melee[0][0])).length, 0, "she does not reach a player 12 tiles off");
}

{
  // Her weakness (TABLE, WIKI): 60% to earth in both versions, on her own stats; a spell of another element gets
  // nothing more.
  const { getElementalWeaknessPercent } = await import("../client/engine/playerAttack/plan.js");
  for (const name of ["standing", "awakened-volleys"]) {
    let boss = null;
    await runScenario(scenarios.find((scenario) => scenario.name === "whisperer/" + name), {
      onTick(tick, engine) {
        boss ??= engine.worldState.getNpc(BOSS);
      },
    });
    assert.deepEqual(boss.formulaStats.elementalWeakness, { element: "earth", percent: 60 }, name);
    assert.equal(getElementalWeaknessPercent({ kind: "spell", spellId: "Earth Surge" }, boss), 60, name);
    assert.equal(getElementalWeaknessPercent({ kind: "spell", spellId: "Fire Surge" }, boss), 0, name);
    // WIKI: awakened she is immune to stat drains: her Defence has the engine's floor of a drain at its own level.
    assert.equal(boss.defenceDrainFloor, name === "standing" ? undefined : boss.formulaStats.levels.defence, name);
  }
  // And the drains of her other stats are gone a tick later; post-quest they stay.
  for (const name of ["standing", "awakened-volleys"]) {
    let left = null;
    await runScenario(scenarios.find((scenario) => scenario.name === "whisperer/" + name), {
      onTick(tick, engine) {
        const boss = engine.worldState.getNpc(BOSS);
        if (tick === 20) boss.debuffs = { ...boss.debuffs, attackDrain: 5, strengthDrain: 3, magicDrain: 7 };
        if (tick === 22) left = ["attackDrain", "strengthDrain", "magicDrain"].map((drain) => boss.debuffs[drain]);
      },
    });
    assert.deepEqual(left, name === "standing" ? [5, 3, 7] : [undefined, undefined, undefined], name);
  }
  // WIKI: awakened and enraged, "two or three tentacles every two attacks"; post-quest one a shot.
  const { versions } = await import("../client/encounters/whisperer/encounter.js");
  assert.deepEqual([0, 1, 2, 3].map((attack) => versions.postQuest.enrageTentacles(attack, () => 0)), [1, 1, 1, 1]);
  assert.deepEqual([0, 1, 2, 3].map((attack) => versions.awakened.enrageTentacles(attack, () => 0.2)), [2, 0, 2, 0]);
  assert.deepEqual([0, 1, 2, 3].map((attack) => versions.awakened.enrageTentacles(attack, () => 0.7)), [3, 0, 3, 0]);
}

console.log("Whisperer: volleys and tentacles, three specials in the Shadow Realm, binds, the enrage and the kill; awakened volleys of five, tentacles of seven, sixteen souls and the run of her chase; her bar, her sounds and her weakness to earth.");
