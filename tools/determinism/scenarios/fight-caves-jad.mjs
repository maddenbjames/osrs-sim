// TzTok-Jad, wave 63 of the Fight Caves (client/encounters/fight-caves-jad/).
//
// Scripts keep no state of their own: what they do at a tick depends only on
// the tick and on what they read from the engine.
import { attack, meleeGear, protect, rangedGear } from "./common.mjs";

const KIND = "fight_caves_jad";
const JAD = "tztok-jad";

const jad = (api) => api.npcs().find((npc) => npc.id === JAD);
const healers = (api) => api.npcs().filter((npc) => npc.archetypeId === "fight_caves_jad_healer" && npc.death === undefined);
const encounter = (api) => api.engine.getEncounterSnapshot().state;
const protectionAgainst = { magic: "ProtectMagic", range: "ProtectRange", melee: "ProtectMelee" };
/** Turns a protection prayer on (the action is a toggle, so it is sent only on a change). */
function pray(api, prayer) {
  const active = api.player().activePrayer;
  if (prayer !== active) protect(api, prayer ?? active);
}
/** Against the attack he is winding up, as soon as it shows. */
function prayAgainstJad(api, otherwise = "ProtectMagic") {
  const pending = encounter(api).pendingAttack;
  pray(api, pending ? protectionAgainst[pending.style] : otherwise);
}
function attackOnce(api, npc) {
  if (npc && api.player().attackTarget !== npc.id) attack(api, npc.id);
}

export const scenarios = [
  {
    // A twisted bow from the centre spawn's south: every magic and ranged attack prayed against as it winds up, so
    // none hits. Under 150 his four healers come (the hit after the one that took him under) and walk in; the
    // player keeps shooting Jad, and four heals of 5 every 4 ticks out-heal the bow: back to full, his healers can
    // be called again by the next hit under 150 (all four still living, none comes).
    name: "fight-caves-jad/healers-heal",
    kind: KIND,
    seed: 63,
    ticks: 120,
    mechanics: { fightCavesJadSpawn: "centre" },
    ...rangedGear,
    script(tick, api) {
      if (tick === 1) attack(api, JAD);
      prayAgainstJad(api);
    },
  },
  {
    // The healers tagged off him: from the south-west spawn, once they come, the player shoots each healer once
    // (they turn on the player and stop healing Jad), then goes back to Jad. A tagged healer that has been out of
    // the player's reach for 4 ticks walks back to Jad.
    name: "fight-caves-jad/tag-healers",
    kind: KIND,
    seed: 7,
    ticks: 200,
    mechanics: { fightCavesJadSpawn: "southWest" },
    ...rangedGear,
    script(tick, api) {
      const untagged = healers(api).find((npc) => npc.combat.targetId === null);
      if (untagged) attackOnce(api, untagged);
      else attackOnce(api, jad(api));
      // The healers hit with melee: once they are on the player, his melee prayer between Jad's releases.
      const pending = encounter(api).pendingAttack;
      const healersOnPlayer = healers(api).some((npc) => npc.combat.targetId !== null);
      pray(api, pending ? protectionAgainst[pending.style] : healersOnPlayer ? "ProtectMelee" : "ProtectMagic");
    },
  },
  {
    // No prayer, no healers: his unprayed magic and ranged hits (up to 95 and 97) from the north-west spawn, and the
    // player's death.
    name: "fight-caves-jad/no-prayer",
    kind: KIND,
    seed: 3,
    ticks: 80,
    mechanics: { fightCavesJadSpawn: "northWest", fightCavesJadHealers: false },
    ...rangedGear,
    script(tick, api) {
      if (tick === 1) attack(api, JAD);
    },
  },
  {
    // Melee beside him from the south-east spawn: a third of his attacks are then melee, which land at once and come
    // again 4 ticks on. The prayer follows his windup, Protect from Melee between.
    name: "fight-caves-jad/melee",
    kind: KIND,
    seed: 11,
    ticks: 130,
    mechanics: { fightCavesJadSpawn: "southEast", fightCavesJadHealers: false },
    ...meleeGear,
    script(tick, api) {
      if (tick === 1) attack(api, JAD);
      prayAgainstJad(api, "ProtectMelee");
    },
  },
  {
    // The debug action calls the healers at once, at full hitpoints; the player kills them one by one.
    name: "fight-caves-jad/call-healers",
    kind: KIND,
    seed: 21,
    ticks: 120,
    mechanics: { fightCavesJadSpawn: "south" },
    ...rangedGear,
    script(tick, api) {
      if (tick === 2) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "spawn-healers" } });
      const [healer] = healers(api);
      if (tick > 3) attackOnce(api, healer ?? jad(api));
      prayAgainstJad(api, "ProtectMelee");
    },
  },
];
