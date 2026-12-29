// TzTok-Jad of the Fight Caves and his Yt-HurKot: their NPC definitions. The
// encounter (encounter.js) registers them with itself as `config`.
//
// The shape is the Inferno's Jad (client/encounters/inferno/jad.js), copied
// rather than imported (docs/ADDING-AN-ENCOUNTER.md, section 1): the windup,
// the release three ticks after the animation that the prayer is judged on,
// the fireball's three projectiles, and the melee when he is beside the
// player. The Fight Caves' numbers and his healers' rules are what differ.
//
// Sources, as in ids.js: OBS (Roe, jad.md N) is the measured spec of Roe's
// osrs-boss-simulator (docs/bosses/jad.md, section N; MIT, Copyright (c) 2026
// Roe), from event-world recordings: its timings and rules are kept, its
// damage and accuracy are not (boosted players). WIKI is the OSRS wiki's
// TzTok-Jad, Yt-HurKot and TzHaar Fight Cave pages; TABLE client/data/monsters.js.
import { canNpcActAtTick, isActorAlive, isNpcAlive, canNpcBeHealed } from "../../engine/npcState.js";
import { isFootprintInAttackRange } from "../../engine/attackRange.js";
import { getContextDecisions } from "../../engine/decisions.js";
import { getDistanceFromNpcCentre, isNpcInAttackRange, rollNpcAttack } from "../shared/npcAttack.js";
import { getNpcPursuitMoves } from "../shared/npcMovement.js";
import { defineNpc } from "../shared/npcDefinitions.js";
import { buildActorVisualTarget, getProjectileSourcePosition, scheduleNextActionTick, faceActorToward, healNpc } from "../shared/npcHelpers.js";
import { emitInfernoVisual, emitZukAttack } from "../inferno/events.js";
import { spotAnims } from "./ids.js";

// --- numbers -------------------------------------------------------------------------------------------------------
export const firstAttackTicks = 4; // OBS (Roe, jad.md 3.3): spawn + 4 (7 of 8 Jads)
const attackSpeed = 8; // OBS (Roe, jad.md 3.2): 95 of 97 gaps; TABLE: 8
const meleeSpeed = 4; // OBS (Roe, jad.md 3.2): 4 after a melee; WIKI: "every 4 ticks"
const windupTicks = 3; // OBS (Roe, jad.md 2, 4): the fireball leaves, and the rocks fall, 3 ticks after the animation
const rangeHitAfterRelease = 2; // OBS (Roe, jad.md 3.1): the ranged hit lands 5 ticks after the animation
export const attackRange = 15; // WIKI: "up to 15 tiles"; OBS (Roe, jad.md 5): seen at 1 to 9 in the cave
const maxHits = { melee: 97, range: 97, magic: 95 }; // WIKI (TzTok-Jad); OBS (Roe, jad.md 5): the recordings stay under them
export const healerHpThreshold = 150; // OBS (Roe, jad.md 6.1): a hit landing while he is below 150 (8 of 8; strict)
export const healerCount = 4; // OBS (Roe, jad.md 6.1); WIKI
const healEvery = 4; // OBS (Roe, jad.md 6.3): heal animation every 4 ticks (576 of 578 gaps)
const healAmount = 5; // WIKI (Yt-HurKot, Mod Ash): +5 per healer; OBS (Roe, jad.md 6.3): the healers' heal splats are 5
const healerGiveUpTicks = 4; // OBS (Roe, jad.md 6.3): 4 ticks out of the player's reach, back to Jad
const healerMaxHit = 14; // WIKI (Yt-HurKot): crush, up to 14 in the Fight Caves
const healSpotHeight = 256; // OBS (Roe, data.ts): 1468 of 1516 heal graphics 256 high
const recentAttackTicks = 4; // inferred: his block animation does not cut an attack animation short

// OBS (Roe, jad.md 2): the fireball's three projectiles, by their first and last cycle after the release, plus 8 a tile.
const fireball = [
  { spotAnimId: spotAnims.magicTravel, start: 2, end: 2 },
  { spotAnimId: spotAnims.magicFollow, start: 6, end: 6 },
  { spotAnimId: spotAnims.magicEnd, start: 10, end: 12 },
];

// The attacks. The prayer is the one up on the release (`prayerCheckAt: "launch"`, rolled on that tick): OBS (Roe,
// jad.md 4) the prayer at the end of the release tick decides, for magic and ranged alike, and none later counts.
const plans = {
  magic: {
    formulaStyle: "magic",
    damageType: "magic",
    attackKind: "magic_fire",
    impactDelayTicks: 0,
    // OBS (Roe, jad.md 3.1): it lands floor((2 + 8d) / 30) ticks after the release, d from his centre tile.
    projectile: { delay: 2, lengthAdjustment: 0, stepMultiplier: 8, progress: 32 },
    maxHit: maxHits.magic,
  },
  range: {
    formulaStyle: "ranged",
    damageType: "range",
    attackKind: "range_arrow",
    impactDelayTicks: rangeHitAfterRelease,
    maxHit: maxHits.range,
  },
  // OBS (Roe, jad.md 3.1): the melee lands on the tick of its animation. Its style: the Inferno Jad's (inferred).
  melee: {
    formulaStyle: "melee_stab",
    damageType: "melee",
    attackKind: "melee_stab",
    impactDelayTicks: 0,
    maxHit: maxHits.melee,
  },
};

// --- helpers ---------------------------------------------------------------------------------------------------------
const isPlayerId = (context, id) => context.world.getPlayers().some((player) => player.id === id);
const inMeleeReach = (actor, target) =>
  isFootprintInAttackRange(
    { southWest: actor.position, width: actor.size, height: actor.size },
    { southWest: target.position, width: target.size, height: target.size },
    { attackRange: 1, checkCollision: true },
  );
// Tiles between two footprints, edge to edge, diagonals counting 1 (0 when they overlap).
export function edgeDistance(a, b) {
  const gap = (lowA, sizeA, lowB, sizeB) => Math.max(0, lowB - (lowA + sizeA - 1), lowA - (lowB + sizeB - 1));
  return Math.max(gap(a.position[0], a.size, b.position[0], b.size), gap(a.position[1], a.size, b.position[1], b.size));
}
const animate = (context, actorId, clipId, graphics = []) =>
  emitInfernoVisual(context.tickEvents, { animations: clipId ? [{ actorId, clipId, delayCycles: 0 }] : [], projectiles: [], graphics });
const onActor = (spotAnimId, actor, height, delayCycles = 0) => ({ spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles });
function resolveTarget(actor, world) {
  const target = actor.combat.targetId === null ? null : world.actors.get(actor.combat.targetId);
  if (target && isActorAlive(target)) return target;
  const player = world.getPlayer();
  if (!player?.alive) return null;
  actor.combat.targetId = player.id;
  return player;
}

// --- TzTok-Jad -------------------------------------------------------------------------------------------------------
// config: { spawnHealers(jad, context), healersEnabled() }
export const jadDefinition = defineNpc({
  id: "fight-caves-jad",
  // OBS (Roe, jad.md 7): he does not step while he can attack; where he cannot, the rule is unmeasured, and he walks
  // as the engine's NPCs walk (inferred). Not while an attack is wound up.
  move: ({ actor, context }) => (actor.state.pendingAttack ? [] : getNpcPursuitMoves(actor, context)),
  onDamageResolved: ({ actor, damage, context, config }) => {
    if (!isPlayerId(context, damage.sourceId) || damage.effectiveDamage < 0) return;
    // OBS (Roe, jad.md 6.1): the healers come on a hit (a 0 too) that lands while he is already below 150: the hit
    // after the one that took him under, not that one. WIKI's "falls below 150" is the hit that crossed it.
    if (!actor.state.healersSpawned && damage.hpBefore < healerHpThreshold && damage.hpAfter > 0 && config.healersEnabled()) {
      actor.state.healersSpawned = true;
      actor.state.healersSpawnedTick = context.tick;
      config.spawnHealers(actor, context);
    }
    if (damage.hpAfter > 0 && !(actor.combat.lastAttackTick !== null && context.tick < actor.combat.lastAttackTick + recentAttackTicks)) {
      animate(context, actor.id, "defend");
    }
  },
  onDeathStarted: ({ actor }) => {
    actor.state.pendingAttack = null;
  },
  tick: ({ actor, context }) => {
    const idle = { environmentalDamages: [] };
    if (!canNpcActAtTick(actor, context.tick)) return idle;
    // WIKI (TzTok-Jad, Yt-HurKot): healed back to full, the next hit under 150 brings the healers again. OBS (Roe,
    // jad.md 6.1): never recorded.
    if (actor.state.healersSpawned && actor.vitals.hp >= actor.vitals.maxHp) actor.state.healersSpawned = false;
    const pending = actor.state.pendingAttack;
    if (pending && context.tick >= pending.releaseTick) {
      actor.state.pendingAttack = null;
      return release(actor, pending, context);
    }
    if (pending || context.tick < actor.combat.nextActionTick) return idle;
    const target = resolveTarget(actor, context.world);
    if (!target || !isNpcInAttackRange(actor, target, attackRange)) return idle;
    const style = chooseStyle(actor, target, context);
    faceActorToward(actor, target);
    actor.combat.attackStyle = style;
    actor.combat.lastAttackTick = context.tick;
    actor.combat.attackSpeed = style === "melee" ? meleeSpeed : attackSpeed;
    scheduleNextActionTick(actor.combat, context.tick, actor.combat.attackSpeed);
    animate(context, actor.id, style);
    if (style !== "melee") {
      actor.state.pendingAttack = { style, targetId: target.id, releaseTick: context.tick + windupTicks };
      emitZukAttack(context, {
        attack: `fight_caves_jad_${style}_windup`,
        sourceId: actor.id,
        targetId: target.id,
        sourcePosition: actor.position,
        targetPosition: target.position,
        launchTick: context.tick,
        impactTick: context.tick + windupTicks,
      });
      return idle;
    }
    return { environmentalDamages: [], npcAttacks: [roll(actor, target, "melee", context)] };
  },
});

// OBS (Roe, jad.md 5): magic or ranged, 50/50 with no memory. Beside the player, melee as a third choice: the
// recordings show it there (FC melee 2, magic 1, ranged 1) but too few for its chance; a third, as the Inferno's Jad.
function chooseStyle(actor, target, context) {
  const key = { site: "fight_caves.jad.style", tick: context.tick, actorId: actor.id, targetId: target.id };
  const styles = inMeleeReach(actor, target) ? ["magic", "range", "melee"] : ["magic", "range"];
  return getContextDecisions(context).choose(key, styles.map((value) => ({ value, weight: 1 / styles.length })));
}

function roll(actor, target, style, context) {
  const npcAttack = rollNpcAttack({
    attacker: actor,
    target,
    random: context.random,
    labelled: { decisions: getContextDecisions(context), tick: context.tick },
    plan: { ...plans[style], prayerCheckAt: "launch", sourceDeathPolicy: "persist" },
  });
  if (!npcAttack) throw new TypeError(`Missing formula stats for ${actor.id}`);
  const impactTick = context.tick + npcAttack.impactDelayTicks;
  emitZukAttack(context, {
    attack: `fight_caves_jad_${style}`,
    sourceId: actor.id,
    targetId: target.id,
    sourcePosition: actor.position,
    targetPosition: target.position,
    launchTick: context.tick,
    impactTick,
  });
  return npcAttack;
}

// The release, three ticks after the animation: the prayer is judged and the hit rolled now (OBS (Roe, jad.md 4)).
function release(actor, pending, context) {
  const idle = { environmentalDamages: [] };
  const target = context.world.actors.get(pending.targetId);
  if (!target || !isActorAlive(target)) return idle;
  const npcAttack = roll(actor, target, pending.style, context);
  if (pending.style === "magic") {
    // OBS (Roe, jad.md 2): the launch graphic on him, 512 high; three projectiles from his centre tile, 512 to 124
    // high, slope 16, progress 32; the impact on the player as the first ends.
    const distance = getDistanceFromNpcCentre(actor, target);
    emitInfernoVisual(context.tickEvents, {
      animations: [],
      graphics: [onActor(spotAnims.magicLaunch, actor, 512), onActor(spotAnims.impact, target, 0, 2 + 8 * distance)],
      projectiles: fireball.map(({ spotAnimId, start, end }) => ({
        spotAnimId,
        sourcePosition: getProjectileSourcePosition(actor),
        target: buildActorVisualTarget(target),
        startDelayCycles: start,
        endDelayCycles: end + 8 * distance,
        slope: 16,
        startOffset: 32,
        startHeight: 512,
        endHeight: 124,
      })),
    });
  } else {
    // OBS (Roe, jad.md 2): no projectile; the rocks on the player's tile, 92 high, and the impact 60 cycles on.
    emitInfernoVisual(context.tickEvents, {
      animations: [],
      projectiles: [],
      graphics: [
        { spotAnimId: spotAnims.rockSmash, target: { kind: "tile", position: [...target.position] }, height: 92, delayCycles: 0 },
        onActor(spotAnims.impact, target, 0, 60),
      ],
    });
  }
  return { environmentalDamages: [], npcAttacks: [npcAttack] };
}

// --- Yt-HurKot -------------------------------------------------------------------------------------------------------
// OBS (Roe, jad.md 6.3): each walks a tile a tick straight at Jad and heals him from a tile touching him, every 4
// ticks. Hit by the player, it fights back (the engine's standard retaliation: its first swing 2 ticks after the
// hit) and never heals Jad while it does; its heal goes on to the most hurt Yt-HurKot touching it, itself included.
// Out of the player's reach 4 ticks after it reached him, it walks back to Jad.
// config: { jadOf(healer, world) }
const isFighting = (actor) => actor.combat.targetId !== null;
function stopFighting(actor) {
  actor.combat.targetId = null;
  if (actor.combat.retaliation) {
    actor.combat.retaliation.pending = [];
    actor.combat.retaliation.lastIncomingAttackTick = null;
  }
  actor.state.reachedTarget = false;
  actor.state.outOfReachTicks = 0;
}

export const healerDefinition = defineNpc({
  id: "fight-caves-jad-healer",
  move: ({ actor, context, config }) => {
    if (!canNpcActAtTick(actor, context.tick)) return [];
    const player = context.world.getPlayer();
    if (isFighting(actor) && (!player?.alive || actor.state.outOfReachTicks >= healerGiveUpTicks)) stopFighting(actor);
    if (isFighting(actor)) return getNpcPursuitMoves(actor, context);
    const jad = config.jadOf(actor, context.world);
    if (!jad || !isNpcAlive(jad) || edgeDistance(actor, jad) === 1) return [];
    return getNpcPursuitMoves(actor, context, jad);
  },
  onDamageResolved: ({ actor, damage, context }) => {
    if (damage.hpAfter > 0 && damage.effectiveDamage >= 0 && isPlayerId(context, damage.sourceId)) animate(context, actor.id, "defend");
  },
  tick: ({ actor, context, config }) => {
    const idle = { environmentalDamages: [] };
    if (!canNpcActAtTick(actor, context.tick) || !isNpcAlive(actor)) return idle;
    const jad = config.jadOf(actor, context.world);
    if (!isFighting(actor)) {
      if (!jad || !isNpcAlive(jad)) return idle;
      faceActorToward(actor, jad);
      // OBS (Roe, jad.md 6.3): only from a tile touching him (14 of 14), the tick it arrives too. His heals show the
      // graphic alone: no hitsplat.
      if (context.tick >= actor.state.nextHealTick && edgeDistance(actor, jad) === 1) {
        actor.state.nextHealTick = context.tick + healEvery;
        const healed = Math.min(healAmount, jad.vitals.maxHp - jad.vitals.hp);
        if (healed > 0) jad.vitals = { ...jad.vitals, hp: jad.vitals.hp + healed };
        config.onHeal(healed);
        animate(context, actor.id, "heal", [onActor(spotAnims.heal, jad, healSpotHeight)]);
      }
      return idle;
    }
    const player = context.world.actors.get(actor.combat.targetId);
    let attacked = false;
    let npcAttacks;
    if (player?.alive && inMeleeReach(actor, player)) {
      actor.state.reachedTarget = true;
      actor.state.outOfReachTicks = 0;
      if (context.tick >= actor.combat.nextActionTick) {
        faceActorToward(actor, player);
        const npcAttack = rollNpcAttack({
          attacker: actor,
          target: player,
          random: context.random,
          labelled: { decisions: getContextDecisions(context), tick: context.tick },
          plan: { formulaStyle: "melee_crush", damageType: "melee", attackKind: "melee_crush", impactDelayTicks: 0, maxHit: healerMaxHit, sourceDeathPolicy: "cancel-before-impact" },
        });
        if (!npcAttack) throw new TypeError(`Missing formula stats for ${actor.id}`);
        animate(context, actor.id, "attack");
        emitZukAttack(context, {
          attack: "fight_caves_jad_healer_melee",
          sourceId: actor.id,
          targetId: player.id,
          sourcePosition: actor.position,
          targetPosition: player.position,
          launchTick: context.tick,
          impactTick: context.tick,
        });
        actor.combat.lastAttackTick = context.tick;
        scheduleNextActionTick(actor.combat, context.tick, healEvery);
        npcAttacks = [npcAttack];
        attacked = true;
      }
    } else if (actor.state.reachedTarget) {
      actor.state.outOfReachTicks += 1;
    }
    // Its heal cycle goes on while it fights, on the most hurt Yt-HurKot touching it (itself included), with a splat.
    if (context.tick >= actor.state.nextHealTick) {
      const hurt = context.world
        .getNpcs()
        .filter((npc) => healerDefinition.getState(npc) && canNpcBeHealed(npc) && npc.vitals.hp < npc.vitals.maxHp && edgeDistance(actor, npc) <= 1)
        .sort((a, b) => b.vitals.maxHp - b.vitals.hp - (a.vitals.maxHp - a.vitals.hp))[0];
      if (hurt) {
        actor.state.nextHealTick = context.tick + healEvery;
        healNpc(hurt, healAmount, context.tickEvents);
        animate(context, actor.id, attacked ? null : "heal", [onActor(spotAnims.heal, hurt, healSpotHeight)]);
      }
    }
    return npcAttacks ? { environmentalDamages: [], npcAttacks } : idle;
  },
});
