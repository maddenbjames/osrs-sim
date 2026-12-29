// Yama's own judges of his combat achievements, in his whole fight (the "yama_full" descriptor's
// `combatAchievements`, client/combatAchievements/tracker.js). His 11 tasks are the wiki's
// (client/combatAchievements/tasks.js); the kill counts and the three of an average time are judged by the shared
// judges, six here. All 11 are tracked.
// - Contractually Unbound (WIKI, its page: "any one of the following contracts"): a kill of the whole fight under a
//   contract, a kind of "yama_full_<contract>" (YamaFullEncounter.js, yamaFullKindOf); the contracts of phase 3 alone
//   are a part of the fight (bosses.js);
// - Shadow dancer (WIKI, its page): no damage from his ranged attacks off prayer, from his shadow specials of phases 1
//   and 2 ("Yama's shadow", "Shadow Stomp", as YamaFullEncounter.js names them), from the shadow waves ("Waves") or
//   from the shadow crash ("Fireball", fireballs.js); and never more than one tile from a crash's fireball as it lands
//   (its `fireball_impact`). inferred: each fireball of a crash is a centre, and the distance is the longer side;
// - Fire fighter (WIKI, its page): no damage from his magic off prayer, his fire specials ("Yama's fire", its "Burn",
//   "Meteor Strike"), the fire streaks ("Fire streak") or the Judge's fire spells and bombs ("Fire spell", "Judge of
//   Yama"); and every void flare that died died to a special attack: the player's last attack started on it was one
//   ("void flares can be attacked normally, but must be killed with a special attack"). inferred: a glyph of fire's
//   cost is not a hit by fire, as the wiki's list leaves it out;
// - Back so soon? (WIKI, its page): no attack on the Judge with a style he prays against (his overheads the tick
//   before, as YamaFullEncounter.js changes them as the attack starts), no damage from his fire spells and bombs, and
//   no more than one hit that dealt damage in each visit to him (the phases "judge1" and "judge2", and their ends);
// - Contract Choreographer: the three, and no other avoidable damage. inferred: the chamber's shaking ("Cavern", WIKI:
//   "outside of the player's control"), a glyph of fire's cost and a poison's or venom's hits are not avoidable; a
//   void flare's explosion is;
// - No toppings, no drinks, thanks (WIKI, its page): nothing eaten or drunk but plain pizza ("Any healing sources not
//   named plain pizza will fail"), which the client has none of; and no healing of more than a hitpoint on a tick
//   (natural regeneration's 1) without food, for a weapon's or an amulet's heal; from the challenge on, as he sits
//   on his throne before it. inferred: the heal's measure.
import { unless } from "../../combatAchievements/judges.js";

// The Judge's id and the void flares' archetype, as fullFightData.js and voidFlares.js give them; not imported, as
// encounter.js imports this.
const judgeActorId = "yama-judge";
const voidFlareArchetype = "voidflare";
const contractKindPrefix = "yama_full_"; // yamaFullKindOf: the whole fight's kind, and its contract's id

const shadowSources = ["Yama's shadow", "Shadow Stomp", "Waves", "Fireball"];
const fireSources = ["Yama's fire", "Burn", "Meteor Strike", "Fire streak", "Fire spell", "Judge of Yama"];
const judgeSources = ["Fire spell", "Judge of Yama"];
const unavoidable = ["Cavern", "Glyph of Fire", "Poison", "Venom"];
const consumedTracks = new Set(["food", "combo_food", "potion"]);

const damaged = (run, sources) => sources.some((source) => (run.hits[source]?.damaged ?? 0) > 0);
const unprayedBy = (run, type) => run.hits.YamaAttack?.unprayedDamagedBy?.[type] ?? 0;
const shadowHit = (run) => damaged(run, shadowSources) || unprayedBy(run, "ranged") + unprayedBy(run, "range") > 0 || Boolean(run.facts.farFromCrash);
const fireHit = (run) => damaged(run, fireSources) || unprayedBy(run, "magic") > 0 || Boolean(run.facts.flareNotSpecial);
const judgeMissed = (run) => damaged(run, judgeSources) || Boolean(run.facts.judgeWrongStyle) || Boolean(run.facts.exileHitTwice);
const otherAvoidable = (run) =>
  Object.entries(run.hits).some(([source, seen]) =>
    source === "YamaAttack" ? seen.unprayedDamaged > 0 : !unavoidable.includes(source) && seen.damaged > 0,
  );

export const yamaCombatAchievements = {
  observe(state, facts, { events, engine }) {
    const npcs = engine.worldState?.getNpcs?.() ?? [];
    const player = engine.player?.();
    const position = player?.position;
    for (const npc of npcs) if (npc.archetypeId === voidFlareArchetype) (facts.flares ??= {})[npc.id] ??= false;
    let ate = false;
    for (const event of events) {
      if (event.type === "attack_started" && event.sourceId === "player") {
        if (facts.flares && event.targetId in facts.flares) facts.flares[event.targetId] = Boolean(event.usingSpecialAttack);
        if (event.targetId === judgeActorId && (facts.judgePrayers ?? []).includes(event.style)) facts.judgeWrongStyle = true;
      }
      if (event.type === "actor_died" && facts.flares && event.actorId in facts.flares && !facts.flares[event.actorId]) facts.flareNotSpecial = true;
      if (event.type === "fireball_impact" && position && event.targetPosition) {
        const distance = Math.max(Math.abs(position[0] - event.targetPosition[0]), Math.abs(position[1] - event.targetPosition[1]));
        if (distance > 1) facts.farFromCrash = true;
      }
      // Before the challenge, while he sits on his throne, is not the fight (WIKI: "players can overheal ... as well
      // as pre-pot ... in advance without penalty").
      if (event.type === "item_consumed" && consumedTracks.has(event.track) && state.phase !== "throne") {
        ate = true;
        facts.consumed = true;
      }
    }
    const hp = player?.vitals?.hp;
    if (hp !== undefined && facts.hp !== undefined && hp - facts.hp > 1 && !ate && state.phase !== "throne") facts.healed = true;
    facts.hp = hp;
    // The Judge's overheads as they stand after this tick: the ones the player's next attack meets.
    const judge = npcs.find((npc) => npc.id === judgeActorId);
    facts.judgePrayers = (judge?.overheadPrayers ?? []).flatMap((prayer) => (prayer === "range" ? ["range", "ranged"] : [prayer]));
    // The hits that dealt damage in each visit to the Judge.
    const history = engine.damageHistory ?? [];
    const inExile = String(state.phase ?? "").startsWith("judge");
    if (!inExile) facts.exileHits = 0;
    if ((facts.historyIndex ?? 0) > history.length) facts.historyIndex = 0;
    for (facts.historyIndex ??= 0; facts.historyIndex < history.length; facts.historyIndex++) {
      const hit = history[facts.historyIndex];
      if (!inExile || hit.targetId !== "player" || !((hit.effectiveDamage ?? 0) > 0)) continue;
      facts.exileHits = (facts.exileHits ?? 0) + 1;
      if (facts.exileHits > 1) facts.exileHitTwice = true;
    }
  },
  judges: {
    "Shadow dancer": unless(shadowHit, "You were hit by a shadow, or stood too far from a shadow crash."),
    "Fire fighter": unless(fireHit, "You were hit by fire, or killed a void flare without a special attack."),
    "Back so soon?": unless(judgeMissed, "You attacked the Judge with the wrong style, or were hit more than once in exile."),
    "Contract Choreographer": unless(
      (run) => shadowHit(run) || fireHit(run) || judgeMissed(run) || otherAvoidable(run),
      "You took avoidable damage.",
    ),
    "Contractually Unbound": { check: (run) => String(run.variant ?? "").startsWith(contractKindPrefix) },
    "No toppings, no drinks, thanks": unless((run) => Boolean(run.facts.consumed || run.facts.healed), "You healed with something other than plain pizza, or drank a potion."),
  },
};
