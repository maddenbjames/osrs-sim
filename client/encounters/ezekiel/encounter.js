// Ezekiel (https://oldschool.runescape.wiki/w/Ezekiel), a boss of The Fractured
// Archive raid ("TFA"): the second room of the solo raid's layout. Solo: the
// wiki's team scale 1, 3,000 hitpoints.
//
// He walks after the player and, on a beat the recordings show to the tick:
// - two cleaves, five ticks apart: a melee sweep of the 16 tiles round him but
//   the 3 behind (up to 77; Protect from Melee lets little through). With the
//   player not beside him, a magic attack instead;
// - then his special: the Star Explosion, the tiles within four steps of him,
//   twice, 3 and 5 ticks on (20 to 35, Protect from Melee or not), and three or four Animated Swords at the
//   room's edges. Each flies across the room 14 ticks after it comes, along its
//   lane three tiles wide: up to 55 and a bleed to a player in it (70 once
//   charged), +5% special energy to one who stepped out of it as it flew. A sword
//   whose lane he stands wholly in strikes him ("Agh!"): its damage, more the more the
//   player charged it (wind spells most), and he is stunned for 8 ticks. No
//   sword of four on him, and he heals and grows stronger; none of a row of three, and he cleaves on;
// - at 35% of his hitpoints his last phase: he goes to a side of the middle,
//   swords fall round the middle 3 x 3 and hold the player there, and every 11
//   ticks he calls three bolts of lightning, a tick apart; the two swords of
//   the V under him that are struck show where each lands, and the one that is
//   not, where it does not.
//
// Sources: WIKI Ezekiel, Animated_Sword, Transcript:Ezekiel and The_Fractured_Archive/Strategies
// (read 2026-11-28). OBS (REC): four recordings of the game, raids of The Fractured Archive
// on 2026-11-27 by groups of 4 to 7 (none solo), each with a kill of Ezekiel:
// outside.wiki/vaerric/fight/4s6ZkBsFJJ86HEwjhtL6lw (read tick by tick) and outside.wiki/
// sendtherapy/fight/ZpDI5RpfPGUVdqCxF8WUng, EjrQqf4kX6DKr-twvD2a9w and nWRWLSQJjIUNmfMTl-R2CQ
// (their timings, tiles and hits counted across all four). His script ran the same in all
// four, to the tick. OBS (REC2): four more, read for what the first four could not settle:
// outside.wiki/vaerric/fight/6V1pT3z-dWB-HjUrDE8knA and a third of vaerric's of 2026-11-27 (kept
// as fight.jsonl, its id not kept), kills by three; vaerric/fight/SzJnqGtvPOfu5ngsx48nZQ, a raid
// of four that fell to him (20 specials in those three); and sendtherapy/fight/
// ajJJnsqeCxpOj-7OS8o8zQ of 2026-11-25, a kill by four. OBS (REC3): six more kills of 2026-12-01: vaerric/fight/
// V-MGWgKUgkx1wl4eBFz4MQ, 0_pia19dWs-B_H2VtTAigQ and WUMKrx8FIkr9F32bTFm04A by two (his hitpoints 3,000 in each, the
// table's one and two), SwUF-qROjEIRdFDG-Hvsjg and _0zWUZEWxAsWhzxqBU9Obg by three, and sendtherapy/fight/
// AuxPIu6dckhkFoiftM_aFA by four. Where they and the wiki differ, they win and the line says so. He is
// not in the monster table: his stats are the wiki's infobox (and the cache's levels).
// Numbers no source gives are marked inferred.
//
// Seen in REC2 only: his magic attack (once: in REC the tank was always beside him; its damage still the wiki's),
// and his heal when no sword strikes him (in REC one did, 17 times of 17).
// Left out: the wiki's lower damage to him in his last phase (OBS (REC, 4 of 4): the recorder's hits on him
// as high in it as before it, at most 51 to 56 against 52 to 61), and
// "attacking him mid-strike deals the player one instance of damage" (not seen).
//
// His 25% earth weakness is the engine's elemental weakness (#199). The swords' air weakness stays the encounter's
// own rule (wind spells always their max and 125% more), which the engine's has no form for.
import { createSeededRandom } from "../../engine/random.js";
import { CollisionFlag } from "../../engine/collision.js";
import { setArenaConfig, getArenaDefaultWalkable } from "../../engine/arena.js";
import { getActiveSpell } from "../../data/weaponCategories.js";
import { combatSpells, getSpellDefinition } from "../../data/combatSpells.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, faceActorToward } from "../shared/npcHelpers.js";
import { getNpcPursuitMoves } from "../shared/npcMovement.js";
import { emitInfernoNpcAttack, emitInfernoVisual } from "../inferno/events.js";
import {
  npcTypeIds, spotAnims, fallenSwordDrops, lightningSwords, mapSquare, bossSize, swordSize, bossStart, playerStart,
  roomLow, roomHigh, platform, middle, lastPhasePlaces, swordFours, swordRows, swordRowShare, within, edgeDistance, centreOf,
} from "./ids.js";
import { ezekielLoadouts } from "./loadouts.js";

export const ezekielKind = "ezekiel";
export const ezekielMapSquare = mapSquare;
export const bossActorId = "ezekiel";
// A setup option for practice: the fight starts at his last phase (his hitpoints just under 35%).
export const startAtLastPhaseKey = "ezekielStartAtLastPhase";
// Debug actions for practice: his special now (in the first phase, while no swords are out), and the next burst of
// lightning now (in the last, once the V stands).
export const specialNowCommand = { encounter: ezekielKind, type: "ezekiel-special-now" };
export const lightningNowCommand = { encounter: ezekielKind, type: "ezekiel-lightning-now" };

// WIKI: team size 1 (and 2); CACHE: 3000. The wiki's table checked: OBS (REC) the damage dealt to him in each raid, all of it,
// comes to 5,610 in both raids of four (the table's four), and 8,130 and 9,390 in those of six and seven (1,260 a player more, as from three to four).
const hitpoints = 3000;
// WIKI: "At 35% health" (Strategies also says 33%). OBS (REC, 4 of 4, by the damage dealt to him, all of it): 35%; in 4s6ZkB it
// began with 33.8% left.
const lastPhaseBelow = 0.35;
// OBS (REC, REC2 and REC3, 13 kills): it begins 2, 4, 2, 3, 6, 6, 2, 1, 1, 2, 2, 4 and 4 ticks after the hit that took
// him below it, not on his beat. Here: seen a tick after that hit (the hazards of a tick come before its hits), and 0 to
// 5 ticks more: 1 to 6.
const lastPhaseWait = [0, 5];
const startTick = 1; // inferred: the fight starts as its countdown ends
const greetingTicks = 2; // OBS (REC, 4 of 4): his line 2 ticks after the start
const firstCleaveTicks = 6; // OBS (REC, 4 of 4): his first cleave 6 ticks after the start
const attackSpeed = 5; // WIKI, OBS (REC): every 5 ticks
const cleavesBeforeSpecial = 2; // WIKI: the swords "after having performed two melee attacks"; OBS (REC, 18 of 18)
const afterSpecialTicks = 7; // OBS (REC, 18 of 18): his next cleave 7 ticks after the special
const specialTicks = 5; // OBS (REC): the special's animation, 5 ticks (he does not walk in it)
// OBS (REC, 16 of 16): the stun's end (14693) 8 ticks after "Agh!", the charged swords' (three raids charged them) as
// the others'; the wiki's "stun him for longer" is not seen.
const stunTicks = 8;
const afterStunTicks = 12; // OBS (REC, 16 of 16): his next cleave 12 ticks after "Agh!"
const cleaveMax = 77; // WIKI: his max hit (inferred to be the cleave's, his strongest seen)
// OBS (REC, 74 splats on the player he targets, each praying Protect from Melee): 0 to 9, every 0 a blue one. Checked
// against the model in each tank's own gear (from the recordings), with Piety or Zeal and a boosted Defence as they had:
// the two Elder maul tanks (55 splats), 37% and 53% zeros and means 2.7 and 1.5, against the model's 28% and 50%, 3.4
// and 2.3, within its spread. The recorder (19 splats in Torva, with the Obligator) took no more than 4: unexplained
// (no item of theirs cuts damage, and he hit the others of that raid as hard as in the rest).
const cleavePrayerLeaves = 9 / cleaveMax;
const magicMax = 77; // inferred: WIKI "a powerful magic attack that targets all players", his max hit; never seen
const magicImpactTicks = 2; // OBS (REC2, 1 of 1): its splats 2 ticks after it
const magicHitCycles = 30; // OBS (REC2, 4 of 4): 4168 on each player 30 cycles after it
// OBS (REC, 74 cleaves): the 16 tiles round him, clockwise from the middle of his north side; the 3 safe are those
// opposite his facing, the middle one round(facing / 128) steps on from there (facing south, the middle three north).
const ring = [[1, 3], [2, 3], [3, 3], [3, 2], [3, 1], [3, 0], [3, -1], [2, -1], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1], [-1, 2], [-1, 3], [0, 3]];
const starReach = 4; // OBS (REC, 18 stars): the tiles 4 steps or fewer (|dx| + |dy|) from his middle, his own not
const starHitTicks = [3, 5]; // OBS (REC, 7 hits): twice, 3 and 5 ticks on (WIKI: "two ticks apart")
// OBS (REC, REC2 and REC3, 29 hits, none a miss): 20 to 34 on the 28 praying Protect from Melee, 21 on the one not:
// the prayer does not cut it. Its least the recorded 20 (WIKI: 25, which 10 hits of 20 to 24 are under), its most the
// wiki's 35 (the most recorded, 34). Not 25 to 35 less a fifth through the prayer (20 to 28): 8 hits of 30 to 34 are over.
const starDamage = [20, 35];
const starCycles = [36, 66, 96]; // OBS (REC): its three graphics, cycles after the cast (on the tiles 3 from his middle)
// OBS (REC, 527 tiles in 18 stars): each tile's graphics 34, 36 and 38 cycles on at 2, 3 and 4 tiles (Chebyshev) from his
// middle: 2 cycles later each tile out.
const starRingCycles = (distance) => (distance - 3) * 2;
const cleaveCycles = [5, 7]; // OBS (REC, 962 tiles in 74 cleaves): each tile's graphic 5, 6 or 7 cycles on, as many of each
const swordFlightTicks = 14; // WIKI, OBS (REC, 64 swords): each flies 14 ticks after it comes (a row of three: the first)
const swordGoneTicks = 2; // OBS (REC): gone 2 ticks after it flew
// OBS (REC, REC2 and REC3, 19 hits on players, charged swords' among them): 28 to 55, none under 28 and none over
// the wiki's 55 (Strategies: "up to 55"): the roll is the recorded range, about half to full.
const swordDamage = [28, 55];
// WIKI: charged, up to 70 (Animated Sword, the cap of 11 November 2026); OBS: none over 55 seen. inferred: half to
// full, as the uncharged.
const chargedSwordDamage = [35, 70];
// WIKI: "a bleed of 2". OBS (REC, REC2 and REC3, 16 bleeds seen to their end): splats of 2 at 6, 11 and 16 ticks after
// the hit in all 16; at 3 in 10 of them; at the other ticks from 2 to 15, 22 splats in 16 x 11 chances, an eighth each,
// no two bleeds alike. inferred: each its own draw, at those rates (3 at five eighths, the rest at one eighth).
const bleedTicks = [6, 11, 16];
const bleedMaybe = [[3, 5 / 8], ...[2, 4, 5, 7, 8, 9, 10, 12, 13, 14, 15].map((ticks) => [ticks, 1 / 8])];
const bleedDamage = 2;
// OBS (REC, REC2 and REC3, the recorders' own dodges below full energy): 5% for each, a sword's (30 of 30) and a bolt's
// (some 200), and for each of two dodges in one set of swords (2 of 2, two of a row a tick apart: 10 to 15 to 20%, and
// 25 to 30 to 35%), where the wiki's Strategies has "this will only apply once per configuration".
const dodgeEnergy = 5; // WIKI: 5% special energy (from 3%, 11 November 2026)
// The dodge. OBS (REC, 75 dodges in 4 raids): each on the tick a sword flew or a bolt struck, with a tile clicked that
// tick: the player is on it that tick (73 of 75; the 2 others clicked 4 tiles off and stopped 3 toward it, as the
// model's path, 75 of 75), takes no hit and gets the special energy; a player who stood through a burst took all three
// bolts and got none. 14706 for a dodge of 1 tile, 14705 for 2 or 3 (393 of 393, every player of the four raids). Each
// turns him (the angle he turns to that tick): 14705 toward where he goes, a roll, 14706 away from it, a backstep (393
// of 393). A sword's: from its lane as the tick before ended (39 of 39; 8 who walked into a lane as it flew were not
// hit, 27 who moved off one to another were given none). A bolt's: wherever he stood, landing off its tiles (the 318
// off its tiles, and 36 from a tile it spared to another, +5% too), and a bolt finds him where he ends the tick: 7 of
// 7 who walked from a tile it spared onto one it struck were hit (none dodging: the tile struck), 2 who walked off one
// it struck with Ezekiel clicked were not (lightning). inferred: no dodge onto a tile the attack strikes, nor with
// Ezekiel clicked (those 2).
const dodgeReach = 3;
const dodgeSeqs = { step: 14706, leap: 14705 };
// The cycles the dodge's move takes. OBS (REC): the client's own place of the player, first logged 25 cycles after a
// dodge began (as 14706 ends) and later, is always on the tile landed on: within 25 cycles (42 of 42) for a backstep,
// 29 for a roll. Faster than that a choice: half a tick, as snappy as the game's videos look.
const dodgeCycles = 15;
const swordHitpoints = 120; // CACHE, WIKI (raised by half, 11 November 2026)
// OBS (REC, REC2 and REC3, 53 strikes): one splat on him a tick after the swords flew, whatever their number: 12 to 15
// from one uncharged sword through him (15 strikes), 24 to 32 from a pair in his lane (18), 51 from four; with what
// the players charged them by added (77 = one and a wind spell's 62, 89 = a pair and 62, 132 = one and 120, 150 = a
// pair and 120). Each sword through him 12 to 16, and what it took; all of a tick's in one hit.
const swordStrike = [12, 16];
const windMultiplier = 2.25; // WIKI: wind spells "125% more" on the swords, and always their max hit
const healShare = 0.1; // WIKI "heals a significant amount"; OBS (REC2, 3 of 3): 561 of a raid of four's 5,610
// OBS (REC2, 3 of 3): after the last sword of a set of four flew by him, his line and 14688 2 ticks on, held 3; the
// heal 4 ticks on; his next cleave 7 on.
const strengthenSayTicks = 2;
const strengthenHoldTicks = 3;
const strengthenHealTicks = 4;
const afterStrengthenTicks = 7;
const strengthenLevels = [10, 40]; // WIKI: "roughly 10-40 levels"
const strengthenCap = 2; // WIKI: 200% of the level he started with
const defenceCap = 1.5; // WIKI: 150% for his Defence
// WIKI (Ezekiel, Mechanics): "an extremely high magic resistance that reduces roughly 85% of incoming damage". Not in the
// recordings: no player there cast at him (the recorder's own hits are all melee).
const magicTaken = 0.15;
// WIKI (Ezekiel, Mechanics, read 2026-12-01): "Earth spells are guaranteed to hit if the player has at least +75 magic
// accuracy, despite Ezekiel's high magic level and magic defence". The wiki gives his resistance no nearer than
// "roughly 85%" (its Magic resistance page, a flat stat, does not list him), and no recorded player cast at him.
const earthSureMagicAttack = 75;
const defenceFloor = 120; // WIKI: hotfix of 21 October 2026, 60% of his Defence
const lastPhaseMoveTicks = 0; // OBS (REC, 4 of 4): he goes to his side at once
const enrageTicks = 3; // OBS (REC, 4 of 4): his enrage 3 ticks after
const blockTicks = 5; // OBS (REC, 4 of 4): the middle's blockers 5 ticks after
const fallenSwordTicks = 6; // OBS (REC, 4 of 4): the seven swords drop 6 ticks after
const veeTicks = 8; // OBS (REC, 4 of 4): the V under him 8 ticks after
const firstBurstTicks = 12; // OBS (REC, 4 of 4): the first lightning 12 ticks after
const burstEvery = 11; // OBS (REC, 32 bursts): every 11 ticks
const strikeTicks = 4; // OBS (REC): the first bolt 4 ticks after its swords are lit, the others a tick apart each
// A bolt's damage, by the bolt, first to last. OBS (REC, REC2 and REC3, 125 bolts on a player in 13 kills): through
// Protect from Magic 9 to 14, 6 to 14 and 2 to 12 (97; one 24 besides, a player not praying it as it landed); without
// it 16 to 23, 10 to 23 and 5 to 19 (38). WIKI: the prayer "slightly reduces the damage". Rolls of 15 to 24, 10 to 24
// and 4 to 20, of which the prayer leaves three fifths (rounded down), give both: 9 to 14, 6 to 14 and 2 to 12.
const strikeDamage = [[15, 24], [10, 24], [4, 20]];
const lightningPrayerLeaves = 0.6;
const deathTicks = 10; // OBS (REC, 4 of 4): the room is done 10 ticks after his death
const swordsGoneAfterDeath = 1; // OBS (REC, 4 of 4)

const greetings = ["Your defence of this place ends with me.", "To stand against good is to be evil, regardless of reason.", "You choose to stand against me? Fall then."]; // WIKI (Transcript), OBS (REC)
const specialLines = ["Divine consequence!", "Divine judgement!", "Your evil plots end at me!"]; // WIKI (Transcript), OBS (REC)

const baseLevels = { attack: 250, strength: 150, defence: 200, ranged: 80, magic: 200 }; // WIKI, CACHE
const bossStats = () => ({
  burnImmunity: null,
  freezeResistance: 0, // WIKI
  poisonResistance: 100, // WIKI: immune to poison and venom
  attributes: [],
  // WIKI: weak to earth, 25%: a standard spellbook earth spell hits him for a quarter more, and likelier (the engine's
  // elemental weakness, playerAttack/plan.js). His magic resistance below still takes 85% of what lands.
  elementalWeakness: { element: "earth", percent: 25 },
  levels: { ...baseLevels },
  offensive: { atk: 280, ranged: 0, magic: 250, str: 80, rangedStr: 0, magicStr: 30 }, // WIKI
  defensive: { stab: 150, slash: 90, crush: 35, rangedLight: 445, rangedStandard: 370, rangedHeavy: 320, magic: 200 }, // WIKI
});
// WIKI (Animated Sword), CACHE: its levels. Its ranged defence is not legible on the wiki: inferred, as its others.
const swordStats = () => ({
  burnImmunity: null,
  freezeResistance: 100,
  poisonResistance: 100,
  attributes: ["flying"],
  levels: { attack: 1, strength: 1, defence: 115, ranged: 1, magic: 90 },
  offensive: { atk: 0, ranged: 0, magic: 0, str: 0, rangedStr: 0, magicStr: 0 },
  defensive: { stab: 100, slash: 100, crush: 100, rangedLight: 100, rangedStandard: 100, rangedHeavy: 100, magic: 100 },
});

const bossDefinition = defineNpc({
  id: "ezekiel",
  move: ({ actor, context, config }) => (config.mayWalk(context) ? getNpcPursuitMoves(actor, context) : []),
  tick: ({ actor, context, config }) => config.bossTurn(actor, context),
});
const swordDefinition = defineNpc({ id: "ezekiel-sword", move: false });

const animations = { idle: null, walk: null, run: null, attack: null, death: null };
const playerSpell = (player) => {
  if (!player) return null;
  if (player.manualCastSpell) return getSpellDefinition(player.manualCastSpell) ?? null;
  return getActiveSpell({ weaponId: player.equipment?.weapon, selectedStyleIndex: player.selectedAttackStyleIndex, selectedSpell: player.combatSupplies?.selectedSpell, spellbook: player.combatSupplies?.spellbook });
};
// The spell table's element (getSpellDefinition gives none).
const isWindSpell = (name) => combatSpells.some((spell) => spell.name === name && spell.element === "air");
const castsWind = (player) => isWindSpell(playerSpell(player)?.name);
// A standard spellbook earth spell (his weakness's: playerAttack/plan.js counts no other book's).
const castsEarth = (player) => {
  const name = playerSpell(player)?.name;
  return combatSpells.some((spell) => spell.name === name && spell.element === "earth" && spell.spellbook === "standard");
};
const isSword = (actor) => actor?.archetypeId === "ezekiel-animated-sword";
const onActor = (spotAnimId, actor, delayCycles = 0, height = 0) => ({ spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles });
const onTile = (spotAnimId, position, delayCycles = 0, height = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height, delayCycles, onGround: true });
const key = (tile) => tile.join();
const inMiddle = ([x, y]) => x >= middle.low && x <= middle.high && y >= middle.low && y <= middle.high;
// A sword's lane: it flies along x from the west or east edge, else along y; three tiles wide.
const laneOf = ([x, y]) => (x === roomLow || x === roomHigh ? { axis: 1, low: y, high: y + swordSize - 1, to: [roomLow + roomHigh - x, y] } : { axis: 0, low: x, high: x + swordSize - 1, to: [x, roomLow + roomHigh - y] });
const inLane = (lane, tile) => tile[lane.axis] >= lane.low && tile[lane.axis] <= lane.high;
// A sword strikes him only with all of him in its lane, his 3 x 3 on its 3: OBS (REC and REC2, 41 sets of 41), he
// was stunned when one flew so, on the tick it flew, and not otherwise; in 5 a lane over a part of him (a row or two
// of his 3) flew by him unfelt.
const footprintInLane = (lane, position) => position[lane.axis] === lane.low;

class EzekielEncounter {
  kind = ezekielKind;
  runStartMechanicsKeys = [startAtLastPhaseKey];
  constructor() {
    this.definitions = new NpcDefinitionRegistry([bossDefinition, swordDefinition].map((definition) => definition.register(this)));
    this.arenaBase = null;
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = createSeededRandom(this.seed);
    // The graphics' and sounds' own draws (which delay, which bolt, which sound): from a generator of their own, so
    // that they leave the fight's rolls as they are.
    this.visualRandom = createSeededRandom(this.seed ^ 0x5eed);
    this.outcome = { phase: "active" };
    this.startRun();
  }
  startRun() {
    this.now = 0;
    this.tasks = [];
    this.pending = [];
    this.phase = "waiting"; // "waiting" | "fighting" | "last" | "dead"
    this.next = "cleave"; // "cleave" | "special" | "swords"
    this.cleavesLeft = cleavesBeforeSpecial;
    this.nextAt = Infinity;
    this.lastAttackAt = null;
    this.specialUntil = -1;
    this.stunnedUntil = -1;
    this.strengthenUntil = -1;
    this.star = null; // { tiles, hitsAt }
    this.swords = []; // { id, position, lane, comesAt, fliesAt, struck }
    this.swordCount = 0;
    this.swordSet = null; // { left, size, struck }
    this.bolt = null; // { tick, struck, damage }: a bolt not dodged, struck where the player ends the tick
    this.dodge = null; // { tick, to, seqId, facing }: the player's last dodge, where he lands and faces (moveDisplacedPlayer)
    this.playerAnimation = null; // { seqId, tick }: the last dodge's, which the scene plays on the player (presentation.js)
    this.place = null; // his side in the last phase
    this.lastPhaseAt = null; // the tick it begins, once he is below 35%
    this.blocked = new Set();
    this.vee = null; // { tip, left, right } actor ids
    this.fallen = [];
    this.burst = null; // { at, unstruck: [...] }
    this.burstSerial = 0; // a burst asked for now starts the beat again: the one before it is dropped
    this.enragedAt = null;
    this.swordSoundAt = null;
    this.swordHitAt = null; // the tick a sword last hit the player: one a tick
    this.struckAt = null; // the tick swords last struck him: one hit of them all
    this.updateArena();
  }
  randomInt([low, high]) {
    return low + Math.floor(this.random() * (high - low + 1));
  }
  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }
  later(ticks, task) {
    this.tasks.push({ tick: this.now + ticks, task });
  }
  boss(world) {
    return world.getNpc(bossActorId);
  }

  // --- what the engine always calls ---------------------------------------------
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { [startAtLastPhaseKey]: false };
  }
  getDefaultPlayerStart() {
    return [...playerStart];
  }
  getIntroConfig() {
    return null;
  }
  getArenaConfig() {
    return { bounds: null, collisionMap: null, walkableTiles: null };
  }
  configureRunStart(mechanics, context) {
    this.startAtLastPhase = mechanics?.[startAtLastPhaseKey] === true;
    this.random = createSeededRandom(this.seed);
    this.visualRandom = createSeededRandom(this.seed ^ 0x5eed);
    this.startRun();
    const boss = context?.world.actors.get(bossActorId);
    if (!boss) return;
    boss.position = [...bossStart];
    boss.previousPosition = [...bossStart];
  }
  createNpcs() {
    return [
      bossDefinition.createActor(
        {
          id: bossActorId, kind: "npc", role: "boss", npcTypeId: npcTypeIds.ezekiel, archetypeId: "ezekiel", size: bossSize, alive: true,
          position: [...bossStart], previousPosition: [...bossStart], facing: 0, history: new Map(),
          vitals: { hp: hitpoints, maxHp: hitpoints },
          formulaStats: bossStats(),
          combat: { attackSpeed, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: "player", lastAttackTick: null, animations: { ...animations } },
        },
        {},
      ),
    ];
  }

  // --- the middle's blockers (his last phase) -------------------------------------
  // The arena from the map, and the tiles the game's blockers (OBS (REC): object 26209, unseen) close.
  refineArenaConfig(arena) {
    this.arenaBase = arena;
    return this.arenaWithBlockers();
  }
  arenaWithBlockers() {
    const base = this.arenaBase;
    if (!base?.collisionMap || this.blocked.size === 0) return base;
    const blocked = this.blocked;
    const map = base.collisionMap;
    const getFlag = (x, y) => (blocked.has(x + "," + y) && map.getFlag(x, y) !== -1 ? map.getFlag(x, y) | CollisionFlag.OBJECT : map.getFlag(x, y));
    return {
      bounds: base.bounds,
      walkableTiles: base.walkableTiles ? new Set([...base.walkableTiles].filter((tile) => !blocked.has(tile))) : null,
      collisionMap: { sizeX: map.sizeX, sizeY: map.sizeY, getFlag, hasFlag: (x, y, mask) => { const flag = getFlag(x, y); return flag !== -1 && (flag & mask) !== 0; } },
    };
  }
  updateArena() {
    if (this.arenaBase) setArenaConfig(this.arenaWithBlockers(), getArenaDefaultWalkable());
  }

  // --- every tick ------------------------------------------------------------------
  resolveHazards(context) {
    this.now = context.tick;
    this.context = context;
    this.world = context.world;
    const boss = this.boss(context.world);
    if (this.phase === "waiting" && context.tick >= startTick && boss?.alive) this.begin(boss, context);
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    if (boss?.alive && this.phase === "fighting" && boss.vitals.hp < hitpoints * lastPhaseBelow) {
      this.lastPhaseAt ??= context.tick + this.randomInt(lastPhaseWait);
      if (context.tick >= this.lastPhaseAt) this.beginLastPhase(boss, context);
    } else if (this.phase === "fighting") this.lastPhaseAt = null; // healed above it again (his strength, or the hitpoints control)
    this.holdDefenceFloor(boss);
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  processPostTick(context) {
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    // A sword that flew this tick: drawn from the tile it left (flySword); the NPCs' turns reset it to where it is.
    for (const sword of this.swords) {
      const actor = context.world.getNpc(sword.id);
      if (!actor) continue;
      if (sword.flewAt === context.tick) actor.previousPosition = [...sword.flewFrom];
      // Its charge bar (WIKI: yellow, over the timer): OBS (REC, 18 charged swords) a bar 70 wide from the tick a wind
      // spell lands on it to its end, flown or not: 36 of 70 after one hit (62 of its 120), 70 after two. Here what it
      // took of its hitpoints, drawn by the renderer's second timer bar (the shield's), yellow (presentation.js).
      const charge = swordHitpoints - actor.vitals.hp;
      actor.shieldBar = charge > 0 ? { ratio: charge / swordHitpoints } : undefined;
    }
    // A bolt not dodged finds the player on the tile he ends the tick on (lightning).
    const bolt = this.bolt?.tick === context.tick ? this.bolt : null;
    this.bolt = null;
    const player = context.world.getPlayer();
    if (!bolt || this.phase !== "last" || !player?.alive || !bolt.struck(player.position)) return [];
    return [{ source: "Lightning", baseDamage: bolt.damage, attackType: "magic", prayerReduction: { type: "reduce", value: lightningPrayerLeaves }, playerPosition: [...player.position] }];
  }
  takeDueTask() {
    const index = this.tasks.findIndex((entry) => entry.tick <= this.now);
    return index < 0 ? null : this.tasks.splice(index, 1)[0];
  }
  hurt(source, baseDamage, { attackType = "typeless", prayerReduction } = {}) {
    const player = this.context.world.getPlayer();
    if (!player.alive) return;
    this.pending.push({ source, baseDamage, attackType, prayerReduction, playerPosition: [...player.position] });
  }
  visual(context, { animations: clips = [], graphics = [], projectiles = [] }) {
    emitInfernoVisual(context.tickEvents, { animations: clips.map(([actorId, clipId]) => ({ actorId, clipId, delayCycles: 0 })), projectiles, graphics });
  }
  say(context, actorId, text) {
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId }, overheadText: text, overheadCycle: 5 });
  }
  // Whether this tick's attack hits the player: on a tile it strikes (`strikes`), as the last tick ended, and not
  // dodging. `unsafe`: the tiles anything of this tick strikes, where no dodge lands.
  attackHits(context, strikes, unsafe = strikes) {
    if (this.dodge?.tick === context.tick) return strikes(this.dodge.to);
    const player = context.world.getPlayer();
    return Boolean(player?.alive) && strikes(player.position) && !this.tryDodge(context, player, unsafe);
  }
  tryDodge(context, player, unsafe) {
    const target = context.inputs?.targetTile;
    if (!target || player.attackTarget) return false;
    let tile = [...player.position];
    for (let step = 0; step < dodgeReach; step++) {
      const next = [tile[0] + Math.sign(target[0] - tile[0]), tile[1] + Math.sign(target[1] - tile[1])];
      if (key(next) === key(tile) || !this.isOpen(next)) break;
      tile = next;
    }
    if (key(tile) === key(player.position) || unsafe(tile)) return false;
    const distance = Math.max(Math.abs(tile[0] - player.position[0]), Math.abs(tile[1] - player.position[1]));
    const seqId = distance > 1 ? dodgeSeqs.leap : dodgeSeqs.step;
    // The angle of his move (0 south, 512 west, 1024 north, as the engine's facing), or of its opposite.
    const [dx, dy] = [tile[0] - player.position[0], tile[1] - player.position[1]];
    const toward = Math.round((Math.atan2(-dx, -dy) * 1024) / Math.PI) & 2047;
    const facing = seqId === dodgeSeqs.leap ? toward : (toward + 1024) & 2047;
    this.dodge = { tick: context.tick, to: tile, seqId, facing };
    this.playerAnimation = { seqId, tick: context.tick };
    this.giveEnergy(player);
    context.tickEvents.emit({ type: "ezekiel_dodge", seqId }); // its sounds (audio.js)
    return true;
  }
  isOpen(tile) {
    return this.arenaWithBlockers()?.walkableTiles?.has(key(tile)) ?? true;
  }
  // The dodge's landing, in the tick (OBS (REC): the player's tile changes by up to 3 in one tick, his run energy
  // as it was).
  moveDisplacedPlayer(player, targetTile, place) {
    if (this.dodge?.tick !== this.now) return undefined;
    place(this.dodge.to, this.dodge.facing);
    player.isRunning = false;
    return true;
  }
  giveEnergy(player) {
    if (!player?.specialAttack) return;
    player.specialAttack = { ...player.specialAttack, energy: Math.min(100, player.specialAttack.energy + dodgeEnergy) };
  }
  holdDefenceFloor(boss) {
    const levels = boss?.formulaStats?.levels;
    if (levels && levels.defence < defenceFloor) levels.defence = defenceFloor;
  }

  // --- the first phase -----------------------------------------------------------
  begin(boss, context) {
    this.phase = "fighting";
    // Practice: his hitpoints a point under 35%, and the last phase begins as after any hit below it, up to 5 ticks on
    // (resolveHazards).
    if (this.startAtLastPhase) boss.vitals = { ...boss.vitals, hp: Math.ceil(hitpoints * lastPhaseBelow) - 1 };
    this.nextAt = context.tick + firstCleaveTicks;
    this.later(greetingTicks, (ctx) => this.phase === "fighting" && this.say(ctx, bossActorId, this.pick(greetings)));
  }
  // He walks after the player but in his special, stunned, and in his last phase.
  mayWalk(context) {
    return this.phase === "fighting" && context.tick >= this.specialUntil && context.tick >= this.stunnedUntil && context.tick >= this.strengthenUntil;
  }
  bossTurn(boss, context) {
    this.now = context.tick;
    const none = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (this.phase !== "fighting" || !boss.alive || !player.alive || context.tick < this.nextAt) return none;
    this.lastAttackAt = context.tick;
    if (this.next === "special") {
      this.special(boss, player, context);
      this.next = "swords";
      this.cleavesLeft = cleavesBeforeSpecial;
      this.nextAt = context.tick + afterSpecialTicks;
      return none;
    }
    // A cleave, before the special or before the swords fly.
    this.cleavesLeft--;
    if (this.next === "cleave" && this.cleavesLeft === 0) this.next = "special";
    this.nextAt = this.next === "swords" && this.cleavesLeft === 0 ? Infinity : context.tick + attackSpeed;
    faceActorToward(boss, player);
    const attack = edgeDistance(boss.position, bossSize, player.position) === 1 ? this.cleave(boss, player, context) : this.magic(boss, player, context);
    return { environmentalDamages: [], npcAttacks: attack ? [attack] : [] };
  }
  // The tiles round him that his cleave strikes: all 16 but the 3 behind him.
  cleaveTiles(boss) {
    const middleSafe = Math.round(boss.facing / 128) % ring.length;
    const safe = new Set([-1, 0, 1].map((step) => (middleSafe + step + ring.length) % ring.length));
    return ring.filter((_, index) => !safe.has(index)).map(([dx, dy]) => [boss.position[0] + dx, boss.position[1] + dy]);
  }
  cleave(boss, player, context) {
    const tiles = this.cleaveTiles(boss);
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "cleave", kind: "ezekiel_cleave", impactDelayTicks: 0 });
    const delay = () => cleaveCycles[0] + Math.floor(this.visualRandom() * (cleaveCycles[1] - cleaveCycles[0] + 1));
    this.visual(context, { graphics: tiles.map((tile) => onTile(spotAnims.cleave, tile, delay())) });
    if (!tiles.some((tile) => tile[0] === player.position[0] && tile[1] === player.position[1])) return null;
    const attack = rollNpcAttack({
      attacker: boss, target: player,
      plan: { formulaStyle: "melee_slash", damageType: "melee", attackKind: "melee_slash", maxHit: cleaveMax, impactDelayTicks: 0, sourceDeathPolicy: "cancel-before-impact" },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for Ezekiel");
    return { ...attack, prayerReduction: { type: "reduce", value: cleavePrayerLeaves } };
  }
  // WIKI: "If he cannot cleave the tank, he uses a powerful magic attack". OBS (REC2, 1 of 1, SzJnqG, the tank under
  // him): 14686 and 4167 on him, no projectile, 4168 on each player 30 cycles on, the splats 2 ticks after (22 and 13 on
  // two praying Protect from Melee, 0 on two). inferred: its answer to Protect from Magic a monster's usual.
  magic(boss, player, context) {
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "magic", kind: "ezekiel_magic", impactDelayTicks: magicImpactTicks });
    this.visual(context, { graphics: [onActor(spotAnims.magic, boss), onActor(spotAnims.magicHit, player, magicHitCycles)] });
    const attack = rollNpcAttack({
      attacker: boss, target: player,
      plan: { formulaStyle: "magic", damageType: "magic", attackKind: "magic_fire", maxHit: magicMax, impactDelayTicks: magicImpactTicks, sourceDeathPolicy: "persist" },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for Ezekiel");
    return attack;
  }

  // --- the special: the Star Explosion and the swords --------------------------------
  special(boss, player, context) {
    faceActorToward(boss, player);
    this.specialUntil = context.tick + specialTicks;
    this.say(context, bossActorId, this.pick(specialLines));
    this.visual(context, { animations: [[bossActorId, "special"]], graphics: [onActor(spotAnims.special, boss)] });
    context.tickEvents.emit({ type: "ezekiel_special", tile: centreOf(boss.position) }); // its sounds (audio.js)
    const tiles = this.starTiles(boss);
    this.star = { tiles, hitsAt: starHitTicks.map((ticks) => context.tick + ticks) };
    const [cx, cy] = centreOf(boss.position);
    const ring = (tile) => starRingCycles(Math.max(Math.abs(tile[0] - cx), Math.abs(tile[1] - cy)));
    this.visual(context, { graphics: tiles.flatMap((tile) => spotAnims.star.map((spotAnimId, index) => onTile(spotAnimId, tile, starCycles[index] + ring(tile)))) });
    const taken = new Set(tiles.map(key));
    for (const ticks of starHitTicks) {
      this.later(ticks, (ctx) => {
        if (this.phase !== "fighting") return;
        if (taken.has(key(ctx.world.getPlayer().position))) this.hurt("Star Explosion", starDamage, { attackType: "melee", prayerReduction: { type: "bypass" } });
        if (ticks === starHitTicks.at(-1)) this.star = null;
      });
    }
    // OBS (REC and REC2, 44 sets): all of a set come the same tick. WIKI: four fly at once; three, one a tick after the
    // other. OBS (REC and REC2, 19 rows of three): 14, 15 and 16 ticks after they came, in the order of their row (ids.js).
    const configuration = this.pick(this.random() < swordRowShare ? swordRows : swordFours);
    this.swordSet = { left: configuration.length, size: configuration.length, struck: false };
    configuration.forEach((position, index) => this.summonSword(position, context, swordFlightTicks + (configuration.length === 3 ? index : 0)));
  }
  starTiles(boss) {
    const [cx, cy] = centreOf(boss.position);
    const tiles = [];
    for (let dx = -starReach; dx <= starReach; dx++) for (let dy = -starReach; dy <= starReach; dy++) {
      const tile = [cx + dx, cy + dy];
      if (Math.abs(dx) + Math.abs(dy) > starReach || within(boss.position, bossSize, tile)) continue;
      if (tile[0] < platform.low || tile[0] > platform.high || tile[1] < platform.low || tile[1] > platform.high) continue;
      tiles.push(tile);
    }
    return tiles;
  }
  summonSword(position, context, flightTicks) {
    const id = `ezekiel-sword-${++this.swordCount}`;
    context.spawnNpc(swordDefinition.createActor(
      {
        id, kind: "npc", role: "minion", npcTypeId: npcTypeIds.animatedSword, archetypeId: "ezekiel-animated-sword", size: swordSize, alive: true,
        position: [...position], previousPosition: [...position], facing: 0, history: new Map(), spawnTick: context.tick,
        vitals: { hp: swordHitpoints, maxHp: swordHitpoints }, formulaStats: swordStats(),
        combat: { attackSpeed: 4, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { ...animations } },
      },
      {},
    ));
    const sword = { id, position: [...position], lane: laneOf(position), comesAt: context.tick, fliesAt: context.tick + flightTicks };
    // Its timer: OBS (REC, 48 of 48 spawns) a bar 60 wide over each from the tick it comes, going to 0 (WIKI: "the timer
    // under the sword's yellow charge bar"; the charge bar, 70 wide, on a charged sword only); the game's videos: red,
    // emptying, and the sword flies a tick or so after it is empty. Here the renderer's timer bar, empty a tick before
    // it flies, drawn red and emptying (presentation.js).
    const actor = context.world.getNpc(id);
    if (actor) actor.chargeBar = { fromTick: sword.comesAt, toTick: sword.fliesAt - 1 };
    this.swords.push(sword);
    this.later(flightTicks, (ctx) => this.flySword(sword, ctx));
  }
  // It crosses the room in a tick (OBS (REC): its tile changes from one edge to the other), and is drawn there within
  // that tick: OBS (REC, 60 of 60 swords): the client's own position of it still at its edge on the tick it flies and
  // at the far edge on the next, never between. The scene draws it from its tile to the other over the tick (its
  // previous position, set again after the NPCs' turns: processPostTick), not over the 2 ticks of a crawl.
  flySword(sword, context) {
    const actor = context.world.getNpc(sword.id);
    if (!actor || this.phase !== "fighting") return;
    const charge = swordHitpoints - actor.vitals.hp;
    sword.flewFrom = [...actor.position];
    sword.flewAt = context.tick;
    actor.position = [...sword.lane.to];
    actor.untargetable = true;
    delete actor.chargeBar;
    // Its sound (audio.js): OBS (REC, 33 flights): one of four on his middle, once a tick however many fly.
    if (this.swordSoundAt !== context.tick) {
      this.swordSoundAt = context.tick;
      const ezekiel = this.boss(context.world);
      if (ezekiel) context.tickEvents.emit({ type: "ezekiel_sword", tile: centreOf(ezekiel.position), variant: Math.floor(this.visualRandom() * 4) });
    }
    // WIKI: special energy for one out of its path at the last tick: the dodge (attackHits).
    const flying = this.swords.filter((other) => other.fliesAt === context.tick);
    // One hit a tick, however many fly through the player: OBS (REC2, 5 of 5) one splat on a player in a lane two swords
    // shared (a pair, flying at each other), as on one in a lane of one (6 of 6).
    if (this.swordHitAt !== context.tick && this.attackHits(context, (tile) => inLane(sword.lane, tile), (tile) => flying.some((other) => inLane(other.lane, tile)))) {
      this.swordHitAt = context.tick;
      this.hurt("Animated Sword", charge > 0 ? chargedSwordDamage : swordDamage);
      const bleeds = [...bleedTicks, ...bleedMaybe.filter(([, chance]) => this.random() < chance).map(([ticks]) => ticks)];
      for (const ticks of bleeds) this.later(ticks, (ctx) => this.phase !== "dead" && this.hurt("Bleed", bleedDamage));
    }
    const boss = this.boss(context.world);
    if (boss?.alive && footprintInLane(sword.lane, boss.position)) this.strike(boss, actor, charge, context);
    this.later(swordGoneTicks, (ctx) => this.removeSword(sword, ctx));
    this.swordSet.left--;
    if (this.swordSet.left > 0 || this.swordSet.struck) return;
    if (this.swordSet.size === 3) this.carryOn(context);
    else this.strengthen(boss, context);
  }
  // A row of three that flew by him: no heal, and his cleaves go on on their beat, two before his special. OBS (REC2,
  // 1 row of 1, SzJnqG: "Agh!" from none of the three, no line, no heal; his cleaves 1 and 6 ticks after the last
  // flew, as 5 after the one before, and his special 5 after them).
  carryOn(context) {
    if (this.phase !== "fighting") return;
    this.next = "cleave";
    this.cleavesLeft = cleavesBeforeSpecial;
    this.nextAt = Math.max(context.tick + 1, (this.lastAttackAt ?? context.tick) + attackSpeed);
  }
  // A sword strikes him: he is stunned (OBS (REC): "Agh!" the tick it flies), and a tick on one hit of all that flew
  // through him that tick: each its 12 to 16 and its charge (swordStrike).
  strike(boss, actor, charge, context) {
    if (this.struckAt !== context.tick) {
      this.struckAt = context.tick;
      const through = this.swords.filter((sword) => sword.fliesAt === context.tick && footprintInLane(sword.lane, boss.position));
      const damage = through.reduce((sum, sword) => {
        const other = context.world.getNpc(sword.id);
        return sum + this.randomInt(swordStrike) + (sword.id === actor.id ? charge : other ? swordHitpoints - other.vitals.hp : 0);
      }, 0);
      context.queueNpcHit({ attackerId: actor.id, targetId: bossActorId, style: "typeless", attackKind: "typeless", rolledDamage: damage, accuracySucceeded: true, impactDelayTicks: 1, sourceDeathPolicy: "persist" });
    }
    if (this.swordSet.struck) return;
    this.swordSet.struck = true;
    this.say(context, bossActorId, "Agh!");
    context.tickEvents.emit({ type: "ezekiel_stunned", tile: centreOf(boss.position) }); // its sounds (audio.js)
    this.later(1, (ctx) => ctx.tickEvents.emit({ type: "ezekiel_struck", tile: centreOf(boss.position) }));
    this.visual(context, { animations: [[bossActorId, "stunned"]] });
    this.stunnedUntil = context.tick + stunTicks;
    this.later(stunTicks, (ctx) => this.phase === "fighting" && this.visual(ctx, { animations: [[bossActorId, "recover"]] }));
    this.next = "cleave";
    this.cleavesLeft = cleavesBeforeSpecial;
    this.nextAt = context.tick + afterStunTicks;
  }
  // WIKI: no sword struck him: "Saradomin, give me strength.", he heals and his levels (but Ranged) rise. OBS (REC2,
  // 3 sets of four of 3, SzJnqG): the line and 14688, held 3 ticks, 2 ticks after they flew; the heal's splat 2 after
  // that, 561, a tenth of his 5,610 in a raid of four; his next cleave 7 ticks after they flew, the one after 12, his
  // special 17. He stood through it (3 of 3). His levels as the wiki's (not seen).
  strengthen(boss, context) {
    if (!boss?.alive || this.phase !== "fighting") return;
    this.strengthenUntil = context.tick + strengthenSayTicks + strengthenHoldTicks;
    this.later(strengthenSayTicks, (ctx) => {
      if (this.phase !== "fighting") return;
      this.say(ctx, bossActorId, "Saradomin, give me strength.");
      this.visual(ctx, { animations: [[bossActorId, "strengthen"]] });
    });
    this.later(strengthenHealTicks, (ctx) => {
      const ezekiel = this.boss(ctx.world);
      if (this.phase !== "fighting" || !ezekiel?.alive) return;
      ezekiel.vitals = { ...ezekiel.vitals, hp: Math.min(ezekiel.vitals.maxHp, ezekiel.vitals.hp + Math.floor(hitpoints * healShare)) };
      const levels = ezekiel.formulaStats.levels;
      for (const skill of ["attack", "strength", "defence", "magic"]) {
        const cap = Math.floor(baseLevels[skill] * (skill === "defence" ? defenceCap : strengthenCap));
        levels[skill] = Math.min(cap, levels[skill] + this.randomInt(strengthenLevels));
      }
    });
    this.next = "cleave";
    this.cleavesLeft = cleavesBeforeSpecial;
    this.nextAt = context.tick + afterStrengthenTicks;
  }
  removeSword(sword, context) {
    this.swords = this.swords.filter((other) => other !== sword);
    if (context.world.getNpc(sword.id)) context.despawnNpc(sword.id);
  }

  // --- the last phase ----------------------------------------------------------------
  beginLastPhase(boss, context) {
    this.phase = "last"; // what is still due of the first (a bleed) runs on; the rest asks the phase
    this.star = null;
    for (const sword of [...this.swords]) this.removeSword(sword, context);
    this.nextAt = Infinity;
    // OBS (REC, REC2 and REC3, 13 of 13): to the side of the middle he is nearest, at once; of sides as near, the west
    // (3 of 3: twice from the middle, once from 28,28), the first here.
    const place = Object.values(lastPhasePlaces).reduce((best, candidate) => {
      const distance = Math.max(Math.abs(candidate.position[0] - boss.position[0]), Math.abs(candidate.position[1] - boss.position[1]));
      return !best || distance < best.distance ? { ...candidate, distance } : best;
    }, null);
    this.place = place;
    const from = [...boss.position];
    boss.previousPosition = [...place.position];
    boss.position = [...place.position];
    boss.crawlMovement = { from, to: [...place.position], startTick: context.tick + lastPhaseMoveTicks };
    boss.facing = place.facing;
    this.enragedAt = context.tick + enrageTicks;
    this.later(enrageTicks, (ctx) => {
      const ezekiel = this.boss(ctx.world);
      if (ezekiel?.alive) this.visual(ctx, { animations: [[bossActorId, "enrage"]], graphics: spotAnims.enrage.map((id) => onActor(id, ezekiel)) });
    });
    // OBS (REC, 4 of 4): he walks there (14684), in one tick.
    this.visual(context, { animations: [[bossActorId, "walkToSide"]] });
    this.later(blockTicks, (ctx) => this.closeMiddle(ctx));
    this.later(fallenSwordTicks, (ctx) => {
      this.bringIntoMiddle(ctx);
      this.dropSwords(ctx);
    });
    this.later(veeTicks, (ctx) => this.raiseVee(ctx));
    this.later(firstBurstTicks, (ctx) => this.lightning(ctx, this.burstSerial));
  }
  // The 9 x 9 but its middle 3 x 3 is closed.
  closeMiddle() {
    this.blocked = new Set();
    for (let x = platform.low; x <= platform.high; x++) for (let y = platform.low; y <= platform.high; y++) if (!inMiddle([x, y])) this.blocked.add(x + "," + y);
    this.updateArena();
  }
  // WIKI: "bringing all players into a 3x3 arena". OBS (REC, 2 players, 4s6ZkB): outside it as the swords dropped (at
  // 27,29 and 35,29), each was on its nearest tile (30,30 and 32,30) that tick.
  bringIntoMiddle(context) {
    const player = context.world.getPlayer();
    if (!inMiddle(player.position)) {
      const clamp = (value) => Math.min(middle.high, Math.max(middle.low, value));
      context.teleportPlayer([clamp(player.position[0]), clamp(player.position[1])]);
    }
  }
  dropSwords(context) {
    const blocks = [];
    for (const x of [27, 30, 33]) for (const y of [27, 30, 33]) {
      if ((x === 30 && y === 30) || (x === this.place.position[0] && y === this.place.position[1])) continue;
      blocks.push([x, y]);
    }
    this.fallen = blocks.map((position) => {
      // Its block in its id: the scene gives it the pose of its block (presentation.js).
      const id = `ezekiel-fallen-sword-${position[0]}-${position[1]}`;
      context.spawnNpc(swordDefinition.createActor(this.fixture(id, npcTypeIds.fallenSword, swordSize, position, context), {}));
      this.visual(context, { animations: [[id, "drop" + fallenSwordDrops[key(position)].drop]] });
      return id;
    });
  }
  // OBS (REC): the tip in front of his middle, toward the players; the others at his sides.
  orientation() {
    const facing = this.place.facing;
    const forward = facing === 1536 ? [1, 0] : facing === 512 ? [-1, 0] : facing === 1024 ? [0, 1] : [0, -1];
    const left = [-forward[1], forward[0]];
    return { forward, left };
  }
  raiseVee(context) {
    const [cx, cy] = centreOf(this.place.position);
    const { forward, left } = this.orientation();
    const tiles = { tip: [cx + forward[0], cy + forward[1]], left: [cx + left[0], cy + left[1]], right: [cx - left[0], cy - left[1]] };
    this.vee = {};
    for (const [part, tile] of Object.entries(tiles)) {
      const id = `ezekiel-lightning-sword-${part}`;
      context.spawnNpc(swordDefinition.createActor({ ...this.fixture(id, npcTypeIds.lightningSword, 1, tile, context), facing: this.place.facing }, {}));
      this.vee[part] = id;
      this.visual(context, { animations: [[id, "rise" + part]] });
    }
    context.tickEvents.emit({ type: "ezekiel_vee", tile: [cx, cy] }); // its sound (audio.js)
  }
  fixture(id, npcTypeId, size, position, context) {
    return {
      id, kind: "npc", role: "minion", npcTypeId, archetypeId: "ezekiel-fixture", size, alive: true, untargetable: true,
      position: [...position], previousPosition: [...position], facing: 0, history: new Map(), spawnTick: context.tick,
      vitals: { hp: 1, maxHp: 1 }, formulaStats: null,
      combat: { attackSpeed: 4, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { ...animations } },
    };
  }
  // The middle's tiles a bolt strikes, by the sword that is not struck. OBS (REC, 96 bolts in 32 bursts, from the west
  // and the south): with the tip unstruck, the two rows nearest him; with a side's, all but that side's two far tiles.
  struckTiles(unstruck) {
    const { forward, left } = this.orientation();
    const tiles = [];
    for (let depth = 0; depth < 3; depth++) for (let side = -1; side <= 1; side++) {
      if (unstruck === "tip" && depth === 2) continue;
      if (unstruck === "left" && side === 1 && depth > 0) continue;
      if (unstruck === "right" && side === -1 && depth > 0) continue;
      tiles.push({ depth, tile: [31 + forward[0] * (depth - 1) + left[0] * side, 31 + forward[1] * (depth - 1) + left[1] * side] });
    }
    return tiles;
  }
  // WIKI: each burst has each pattern once, and the tip's (the "middle") never last. OBS (REC, 32 bursts): so.
  lightning(context, serial) {
    const boss = this.boss(context.world);
    if (!boss?.alive || this.phase !== "last" || serial !== this.burstSerial) return;
    const orders = [["tip", "left", "right"], ["tip", "right", "left"], ["left", "tip", "right"], ["right", "tip", "left"]];
    const unstruck = this.pick(orders);
    this.burst = { at: context.tick, unstruck };
    const graphics = [];
    unstruck.forEach((spared, slot) => {
      for (const part of ["tip", "left", "right"]) {
        if (part === spared) continue;
        const sword = context.world.getNpc(this.vee[part]);
        if (sword) graphics.push(onActor(lightningSwords[part].struck, sword, slot * 30)); // OBS (REC): 30 cycles a bolt
      }
      // OBS (REC): the bolts' graphics, 124 cycles on for the row by him, 2 more for each row on.
      for (const { depth, tile } of this.struckTiles(spared)) graphics.push(onTile(spotAnims.lightning[Math.floor(this.visualRandom() * 2)], tile, 124 + slot * 30 + depth * 2));
    });
    this.visual(context, { graphics });
    context.tickEvents.emit({ type: "ezekiel_lightning", unstruck: [...unstruck], swords: Object.fromEntries(Object.entries(this.vee).map(([part, id]) => [part, [...(context.world.getNpc(id)?.position ?? [31, 31])]])), middle: [31, 31], boss: centreOf(boss.position) });
    unstruck.forEach((spared, slot) => {
      this.later(strikeTicks + slot, (ctx) => {
        // A burst asked for now (the debug action) drops the one before it: its bolts still due do not land.
        if (this.phase !== "last" || serial !== this.burstSerial) return;
        // WIKI: 5% special energy each, "when timed correctly": the dodge, from any tile, onto one it spares (OBS: the
        // dodge's note). Not dodged, it strikes where the player ends the tick (processPostTick).
        const struck = (tile) => this.struckTiles(spared).some((entry) => key(entry.tile) === key(tile));
        const player = ctx.world.getPlayer();
        if (this.dodge?.tick !== ctx.tick && player?.alive && this.tryDodge(ctx, player, struck)) return;
        if (this.dodge?.tick !== ctx.tick) this.bolt = { tick: ctx.tick, struck, damage: strikeDamage[slot] };
      });
    });
    this.later(burstEvery, (ctx) => this.lightning(ctx, serial));
  }

  // --- debug actions --------------------------------------------------------------------
  // Run at the start of the next tick; null when it does not apply now.
  executeCommand(command, context) {
    if (command?.encounter !== ezekielKind) return null;
    const boss = context.world.getNpc(bossActorId);
    if (!boss?.alive) return null;
    if (command.type === specialNowCommand.type) {
      if (this.phase !== "fighting" || this.swords.length > 0 || this.next === "swords") return null;
      this.next = "special";
      this.nextAt = context.tick;
      return { gameEvents: [] };
    }
    if (command.type === lightningNowCommand.type) {
      if (this.phase !== "last" || !this.vee) return null;
      const serial = ++this.burstSerial;
      this.tasks.push({ tick: context.tick, task: (ctx) => this.lightning(ctx, serial) });
      return { gameEvents: [] };
    }
    return null;
  }

  // --- the player's hits -------------------------------------------------------------
  getEngineRules() {
    const windOnSword = (context, attack) => attack?.style === "magic" && isSword(attack.target) && castsWind(context?.player);
    return {
      targetTile: true, // the tile the player clicked, as a hazard resolves: his dodge (attackHits)
      playerDamageOnNpc: (damage, { target, attack }) => {
        if (target?.id === bossActorId) return attack?.style === "magic" ? Math.floor(damage * magicTaken) : damage;
        if (!isSword(target)) return damage;
        // WIKI: wind spells "125% more" on a sword; it is not killed, only charged (inferred: it keeps a hitpoint).
        const wind = isWindSpell(attack?.spellId);
        const dealt = wind ? Math.floor(damage * windMultiplier) : damage;
        return Math.min(dealt, target.vitals.hp - 1);
      },
      // WIKI: wind spells always hit a sword; earth spells always hit him from +75 magic attack.
      playerAlwaysAccurate: (context, attack) =>
        windOnSword(context, attack) ||
        (attack?.style === "magic" && attack.target?.id === bossActorId && castsEarth(context?.player) && (context.player.equipmentStats?.attackMagic ?? 0) >= earthSureMagicAttack),
      playerMinimumHit: (maximum, context, attack) => (windOnSword(context, attack) ? maximum : 0), // WIKI: and for their max
    };
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    if (defeat.npcId !== bossActorId) return;
    this.phase = "dead";
    this.tasks = [];
    this.pending = [];
    this.star = null;
    this.burst = null;
    const boss = this.boss(context.world);
    for (const sword of [...this.swords]) this.removeSword(sword, context);
    this.say(context, bossActorId, "...Formidable."); // WIKI (Transcript), OBS (REC, 4 of 4)
    if (this.vee) for (const [part, id] of Object.entries(this.vee)) this.visual(context, { animations: [[id, "fall" + part]] });
    this.blocked = new Set();
    this.updateArena();
    // OBS (REC, 4 of 4): a sword stands where he stood; the others are gone a tick on.
    if (boss) context.spawnNpc(swordDefinition.createActor(this.fixture("ezekiel-sword", npcTypeIds.sword, swordSize, boss.position, context), {}));
    const fixtures = [...(this.fallen ?? []), ...Object.values(this.vee ?? {})];
    this.later(swordsGoneAfterDeath, (ctx) => { for (const id of fixtures) if (ctx.world.getNpc(id)) ctx.despawnNpc(id); });
    this.fallen = [];
    this.vee = null;
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + deathTicks, primaryActorId: bossActorId, completionActorIds: [bossActorId] };
  }
  getOutcome() {
    return this.outcome;
  }
  getAutoMarkers() {
    return this.phase === "last" ? [{ id: "last-phase", label: "last phase" }] : [];
  }
  // A script reads what is coming (tools/determinism/scenarios/ezekiel.mjs).
  getSnapshot() {
    return {
      kind: this.kind,
      state: {
        phase: this.phase,
        next: this.next,
        nextAttackAt: this.nextAt,
        stunnedUntil: this.stunnedUntil,
        star: this.star && { tiles: this.star.tiles.map((tile) => [...tile]), hitsAt: [...this.star.hitsAt] },
        swords: this.swords.map(({ id, position, lane, fliesAt }) => ({ id, position: [...position], lane: { ...lane, to: [...lane.to] }, fliesAt })),
        lightning: this.burst && this.phase === "last"
          ? { at: this.burst.at, strikes: this.burst.unstruck.map((spared, slot) => ({ at: this.burst.at + strikeTicks + slot, tiles: this.struckTiles(spared).map(({ tile }) => [...tile]) })) }
          : null,
        middleClosed: this.blocked.size > 0,
        playerAnimation: this.playerAnimation && { ...this.playerAnimation },
        // The dodge drawn as a forced move (as Yama's stone jumps): the scene's own movement of him (the camera's)
        // covers it in the tick, with no walk or run of his under the dodge's animation. OBS (REC, 75 of 75): his
        // drawn place is still where he was on the tick of the dodge and on the tile he clicked the next. Chosen
        // for how it reads: OBS (REC, 61 of 75) the recorder's pose that tick was his walk.
        forcedMoveCycles: this.dodge?.tick === this.now ? dodgeCycles : null,
        // The pose he holds (presentation.js): stunned, or from his enrage on; null, his stand.
        pose: this.phase === "last" && this.enragedAt !== null && this.now >= this.enragedAt ? "lastPhase" : this.phase === "fighting" && this.now < this.stunnedUntil ? "stunned" : null,
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel(npcId) {
    if (npcId === bossActorId) return "Ezekiel";
    return "Animated Sword";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
}

export const ezekielDefinition = {
  kind: ezekielKind,
  factory: () => new EzekielEncounter(),
  descriptor: {
    kind: ezekielKind,
    displayName: "Ezekiel",
    description: "The Fractured Archive's justiciar of Saradomin. Stand behind his cleave, turn his swords on him, and dodge his lightning in the last 3 x 3.",
    mapSquare: ezekielMapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "EZEKIEL DEFEATED", accent: "gold" },
    isWorkInProgress: true,
    loadouts: ezekielLoadouts,
    seo: {
      title: "Ezekiel Simulator",
      description: "Practice Ezekiel of The Fractured Archive in your browser: his cleave, the Star Explosion, the Animated Swords to turn on him, and the lightning of his last phase.",
      h1: "Ezekiel Boss Simulator",
      intro: "Ezekiel, a justiciar of Saradomin, is a boss of The Fractured Archive raid. Stand behind his cleave, step off his Star Explosion, line his Animated Swords up with him to stun him, and read the swords under him to dodge his lightning in the last 3 x 3.",
      keywords: ["Ezekiel", "The Fractured Archive", "OSRS raid", "Animated Sword", "Ezekiel simulator"],
      noindex: true,
    },
    // The middle 3 x 3 of his last phase, and the tile the recorded tank stood on for his first cleaves.
    tileMarkerPresets: [
      {
        id: "ezekiel_middle", name: "Last phase middle", description: "The 3 x 3 his last phase holds the player in; the far row from him is safe when the tip of the V is not struck",
        link: "https://oldschool.runescape.wiki/w/The_Fractured_Archive/Strategies",
        markers: [30, 31, 32].flatMap((x) => [30, 31, 32].map((y) => [x, y, "#9930C0FF"])),
      },
      {
        id: "ezekiel_tank", name: "Tank tile", description: "The middle of his south side as he stands at the start, where the recorded tank took his first cleaves (OBS: 33,31 under him at 32,32)",
        markers: [[31, 29, "#CCFFD030", "Tank"]],
      },
    ],
  },
  controls: {
    defaultMechanicsConfig: { [startAtLastPhaseKey]: false },
    // The boss hitpoints control's presets: his last phase begins below 35% (1,050).
    bossHpPresets: [
      { label: "Full", hp: hitpoints, hint: "His first phase: the cleave, the star and the swords." },
      { label: "Just above 35%", hp: 1060, hint: "A hit or two from his last phase." },
      { label: "Last phase (34%)", hp: 1049, hint: "He goes to the side of the middle, which closes; then the lightning." },
    ],
    mechanicsToggles: [{ key: startAtLastPhaseKey, label: "Start at his last phase", setup: true }],
    debugActions: [
      { command: specialNowCommand, label: "His special now" },
      { command: lightningNowCommand, label: "Lightning now" },
    ],
  },
};
export { ezekielDefinition as definition };
export const order = 87;
// His stats and hitpoints for the sandbox's entry of him (sandbox.js): he is not in the monster table.
export { bossStats as ezekielStats, hitpoints as ezekielHitpoints };
