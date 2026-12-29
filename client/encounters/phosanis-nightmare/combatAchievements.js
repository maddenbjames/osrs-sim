// Phosani's Nightmare's own judges of her combat achievements (her descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). Her 10 tasks are the wiki's (client/combatAchievements/tasks.js); the kill
// counts, the speed tasks and the five in a row are judged by the shared judges, four here.
// - Perfect Phosani's Nightmare (WIKI, its page: "only taking damage from husks, weakened parasites and power blasts
//   while also not getting slowed by spores or letting a sleepwalker reach her"): no damage but from a husk
//   ("Husk"), the power blast ("The Nightmare's blast") or a weakened parasite (its type, 9469, minions.js
//   `npcTypeIds.parasiteWeak`; its burst out of the player, a typeless "Parasite", told by the burst's message:
//   "fully grown" is not weakened); no spore infection (its message, specials.js: "spores have infected you" or
//   "reinfected you", the drowsiness that slows the player's attacks); and Dreamland Express's sleepwalker.
// - Dreamland Express: no sleepwalker reaching her in her desperation phase (WIKI: "and damaging the player"), the
//   hit minions.js names "Sleepwalker", which only a sleepwalker absorbed in the desperation phase deals;
// - I Would Simply React: her prayer disable not met (WIKI: "The prayer disabling mechanic only takes place in phase 3,
//   doing so prior to launching an incoming attack"): the player's protection prayer going off on a tick she starts an
//   attack in her third phase (encounter.js turns off, then, the one that would stop it). inferred: a protection the
//   player turns off himself on that very tick of her third phase counts as hers;
// - Crush Hour: every husk and parasite (their ids, minions.js: "nightmare-husk-", "nightmare-parasite-") hit once at
//   most, so each that died died of one hit; a thrall's hit counts too (WIKI: "if a thrall attacks").
import { hitsFrom, unless } from "../../combatAchievements/judges.js";

// Her actor's id, as encounter.js gives it; not imported, as encounter.js imports this.
const bossActorId = "phosanis-nightmare";
const lastPhase = 3; // WIKI: three phases; encounter.js `phases`, its snapshot's `phase`
const weakParasiteType = 9469; // minions.js, npcTypeIds.parasiteWeak
const allowed = (hit) => hit.source === "Husk" || hit.source === "The Nightmare's blast" || (hit.source === "Parasite" && (hit.sourceNpcTypeId === weakParasiteType || hit.sourceNpcTypeId === undefined));
const messageText = (event) => (event.segments ?? []).map((segment) => segment.text).join("");
const isMinion = (id) => /^nightmare-(husk|parasite)-/.test(id ?? "");

export const phosanisNightmareCombatAchievements = {
  observe(state, facts, { events, engine }) {
    const prayer = engine.player?.()?.activePrayer ?? null;
    const herAttack = events.some((event) => event.type === "zuk_attack" && event.sourceId === bossActorId);
    // WIKI: the disable is in phase 3 only, so a protection the player turns off on her attack before it is no fail.
    if (herAttack && state.phase === lastPhase && facts.prayer && !prayer) facts.prayerDisabled = true;
    facts.prayer = prayer;
    for (const event of events) {
      if (event.type !== "game_message") continue;
      const text = messageText(event);
      if (/spores have (re)?infected you/.test(text)) facts.drowsy = true;
      if (/bursts out of you, fully grown/.test(text)) facts.fullBurst = true;
    }
    const history = engine.damageHistory ?? [];
    if ((facts.historyIndex ?? 0) > history.length) facts.historyIndex = 0;
    for (facts.historyIndex ??= 0; facts.historyIndex < history.length; facts.historyIndex++) {
      const hit = history[facts.historyIndex];
      if (hit.targetId === "player" && (hit.effectiveDamage ?? 0) > 0 && !allowed(hit)) facts.avoidable = true;
    }
    for (const event of events) {
      if (event.type !== "hit_applied" || !isMinion(event.targetId)) continue;
      facts.minionHits ??= {};
      facts.minionHits[event.targetId] = (facts.minionHits[event.targetId] ?? 0) + 1;
      if (facts.minionHits[event.targetId] > 1) facts.crushMissed = true;
    }
  },
  judges: {
    "Dreamland Express": unless((run) => hitsFrom(run, "Sleepwalker") > 0, "A sleepwalker reached Phosani's Nightmare."),
    "I Would Simply React": unless((run) => Boolean(run.facts.prayerDisabled), "Your prayer was disabled."),
    "Perfect Phosani's Nightmare": unless(
      (run) => Boolean(run.facts.avoidable || run.facts.drowsy || run.facts.fullBurst) || hitsFrom(run, "Sleepwalker") > 0,
      "You took avoidable damage, were slowed by a spore, or a sleepwalker reached Phosani's Nightmare.",
    ),
    "Crush Hour": unless((run) => Boolean(run.facts.crushMissed), "A husk or parasite took more than one hit."),
  },
};
