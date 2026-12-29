// The Archive Guardian (client/encounters/archive-guardian/). It hovers with its
// south-west tile at 29,29 (5 x 5); the player comes in at 31,25, south of it,
// with four batteries in the corners (south-west 18,24, north-west 18,37,
// north-east 43,37, south-east 43,24). The snapshot tells what a player
// watches for: its phase ("dormant", "waking", "flying", "grounded"), enrage,
// its shield and hitpoints, the mushrooms and their stage, the vines, the
// beam's landing. Each script decides from it and the tick alone.
import { attack, protect, setBossHp, item } from "./common.mjs";

const KIND = "archive_guardian";
const BOSS = "archive-guardian";
const SW_BATTERY = "archive-battery-sw";

const state = (api) => api.engine.getEncounterSnapshot().state;
const near = (a, b, distance) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) <= distance;

// One of the wiki's flying weapons, the Twisted bow (its boost by the target's Magic at its full
// against a Magic of 250 and more), with the Masori set and the Serpentine helm.
const twistedBow = {
  equipment: {
    weapon: item.twistedBow, head: 12931, body: item.masoriBody, legs: item.masoriChaps, hands: item.zaryteVambraces,
    boots: 31097, amulet: 33639, cape: 28951, ring: item.venatorRing,
  },
  supplies: { equippedAmmo: { id: item.dragonArrow } },
  inventory: [item.rangingPotion], // drunk before it starts (autoPrepot)
};

export const scenarios = [
  {
    // From range to its first grounding and back up: Protect from Missiles, the
    // south-west battery first (its blast takes 40% of the shield), then the
    // Guardian's shield with the Twisted bow. Grounded, the vines grow beside him;
    // he stays, and they swipe him. It rises with its Defence lower and its Magic
    // higher. He never steps off a mushroom: they burst on him, the helm keeping
    // their poison off. Infinite health.
    name: "archive-guardian/first-grounding",
    kind: KIND,
    seed: 3,
    ticks: 420,
    mechanics: { infiniteHealth: true, autoPrepot: true },
    ...twistedBow,
    script(tick, api) {
      if (tick === 1) protect(api, "ProtectRange");
      const { phase } = state(api);
      if (phase === "dormant" || phase === "waking") return;
      const battery = api.npcs().find((npc) => npc.id === SW_BATTERY && npc.alive);
      const target = battery ? SW_BATTERY : BOSS;
      if (api.player().attackTarget !== target) attack(api, target);
    },
  },
  {
    // To its death, the long parts cut short with the boss hitpoints control:
    // its shield to 1, so that the next arrow grounds it; grounded, its hitpoints
    // to 380, so that the next arrows enrage it and it rises at once; its shield
    // to 1 again, and it falls, enraged, to stay down, sowing mushrooms and firing
    // the Hyper Beam until it dies. Protect from Magic for the beam.
    name: "archive-guardian/enraged-kill",
    kind: KIND,
    seed: 4,
    ticks: 420,
    mechanics: { infiniteHealth: true, autoPrepot: true },
    ...twistedBow,
    script(tick, api) {
      const { phase, enraged, health } = state(api);
      if (phase === "dormant" || phase === "waking") return;
      if (enraged && api.player().activePrayer !== "ProtectMagic") protect(api, "ProtectMagic");
      else if (!enraged && api.player().activePrayer !== "ProtectRange") protect(api, "ProtectRange");
      const guardian = api.npcs().find((npc) => npc.id === BOSS);
      if (phase === "flying" && guardian.vitals.hp > 1) setBossHp(api, 1);
      else if (phase === "grounded" && !enraged && health > 380) setBossHp(api, 380);
      if (api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // Melee while it flies: every attack is refused with the game's message and
    // his target dropped (he clicks it again each tick), its shield whole; nothing
    // reaches it but its own rocks on the player.
    name: "archive-guardian/melee-cannot-reach",
    kind: KIND,
    seed: 5,
    ticks: 60,
    mechanics: { infiniteHealth: true },
    equipment: { weapon: item.scytheOfVitur },
    script(tick, api) {
      if (tick > 7 && api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // No helm, no prayer, standing still in front of it: its rocks unprotected,
    // the mushrooms sown beside him burst, and their poison takes hold.
    name: "archive-guardian/mushrooms-unprotected",
    kind: KIND,
    seed: 8,
    ticks: 90,
    mechanics: { infiniteHealth: true },
    equipment: { weapon: 34681 },
    supplies: { equippedAmmo: { id: 34696 } },
    script(tick, api) {
      const ripe = state(api).mushrooms.find((mushroom) => mushroom.stage === "ripe");
      if (ripe && !near(ripe.tile, api.player().position, 1)) {
        if (api.player().attackTarget !== null) attack(api, null);
        api.moveTo(...ripe.tile);
      }
    },
  },
  // A fresh fight: dormant, touched, flying.
  {
    name: "archive-guardian/start",
    kind: KIND,
    seed: 1,
    ticks: 12,
    script() {},
  },
];
