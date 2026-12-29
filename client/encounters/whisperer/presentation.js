// What draws the Whisperer: the default scene, with what it has to load (data.js names each id). The scene draws her
// in the form the fight says (the Odd Figure until she has risen, her binding form), draws again an NPC whose type
// the fight changes (the columns and souls of the Shadow Realm), gives her, her tentacles and the columns the models
// the Shadow Realm shows them with, places the seeds of her Corrupted Seeds and the tentacles across the way in as
// the cache's objects, and keeps the sanity bar and the Shadow Realm's darkness (sanity.js) in step with the fight.
// Her audio layer plays the sounds that are in no animation.
import { buildScene } from "../shared/buildScene.js";
import { bossActorId, bossSite, bossSize, ids, mapSquare, seqs, sounds, spots, whispererKind } from "./encounter.js";
import { models, seedLocs, wayIn, wayInLocs } from "./data.js";
import { syncSanity } from "./sanity.js";

const bossClips = {
  spawn: seqs.spawn, melee: seqs.melee, ranged: seqs.ranged, rangedAlt: seqs.rangedAlt, magic: seqs.magic, magicAlt: seqs.magicAlt,
  teleport: seqs.teleport, appear: seqs.appear, screech: seqs.screech, screechHold: seqs.screechHold, screechBlast: seqs.screechBlast,
  bind: seqs.bind, souls: seqs.souls, soulChant: seqs.soulChant, soulResolve: seqs.soulResolve,
};
const boss = (npcTypeId) => ({ npcTypeId, idleSeqId: seqs.idle, walkSeqId: seqs.walk, deathSeqId: seqs.death, bossDeathAnimationEnabled: true, attackClips: bossClips });
const column = (npcTypeId) => ({ npcTypeId, idleSeqId: seqs.columnIdle, walkSeqId: seqs.columnIdle, attackClips: { rise: seqs.columnSpawn } });
// The Shadow Realm's looks (data.js, models): the game changes the models of the NPC; here each look is a type of the
// scene's own, which no NPC of the cache has, made from the NPC's (as Araxxor's enraged body is).
const look = (npcTypeId) => 1_000_000 + npcTypeId; // her and her tentacles as the Shadow Realm shows them
const columnLook = (modelId) => 2_000_000 + modelId; // a column with this model
const looks = new Map([
  [look(ids.boss), { of: ids.boss, modelIds: (own) => [models.bossShadowFirst, ...own.slice(1)] }],
  [look(ids.melee), { of: ids.melee, modelIds: (own) => [models.bossShadowFirst, ...own.slice(1)] }],
  [look(ids.tentacle), { of: ids.tentacle, modelIds: () => [...models.tentacleShadow] }],
  ...models.columnShadow.map(([, modelId]) => [columnLook(modelId), { of: ids.columnShadow, modelIds: () => [modelId] }]),
  ...models.columnPlain.map((modelId) => [columnLook(modelId), { of: ids.column, modelIds: () => [modelId] }]),
]);
// `npcModelLoader` with those types.
function withLooks(npcModelLoader) {
  return Object.create(npcModelLoader, {
    loadNpcType: {
      value(npcTypeId) {
        const made = looks.get(npcTypeId);
        if (!made) return npcModelLoader.loadNpcType(npcTypeId);
        const type = npcModelLoader.loadNpcType(made.of);
        return type && Object.assign(Object.create(Object.getPrototypeOf(type)), type, { modelIds: made.modelIds(type.modelIds) });
      },
    },
  });
}
// The type a column is drawn as. In the Shadow Realm its model tells its hitpoints (60 and more, 40, less); outside
// it is one of three that tell nothing (inferred: which of them a column is, here by its place in the row).
function columnType(column, shadow) {
  if (shadow) return columnLook((models.columnShadow.find(([hp]) => column.hp >= hp) ?? models.columnShadow.at(-1))[1]);
  return columnLook(models.columnPlain[column.index % models.columnPlain.length]);
}
const tentacle = (npcTypeId) => ({ npcTypeId, idleSeqId: seqs.tentacleIdle, walkSeqId: seqs.tentacleIdle, deathSeqId: seqs.tentacleDeath,
  attackClips: { spawn: seqs.tentacleSpawn, attack: seqs.tentacleAttack } });
const soul = (npcTypeId) => ({ npcTypeId, idleSeqId: seqs.soulIdle, walkSeqId: seqs.soulIdle, deathSeqId: seqs.soulFade, attackClips: { spawn: seqs.soulSpawn, fade: seqs.soulFade, chant: seqs.soulChantSay } });

const renderConfig = {
  terrainMapSquare: mapSquare,
  // The cathedral's walls stand on levels 0 and 1 (CACHE).
  locRender: { bounds: null, levels: [0, 1] },
  primaryNpc: { actorId: bossActorId, npcTypeId: ids.boss, basePosition: bossSite, size: bossSize, deathSeqId: seqs.death },
  preloadNpcTypes: [
    { npcTypeId: ids.figure, idleSeqId: seqs.figureIdle, walkSeqId: seqs.figureIdle, attackClips: { spawn: seqs.spawn } },
    boss(ids.boss),
    boss(ids.melee),
    boss(look(ids.boss)),
    boss(look(ids.melee)),
    tentacle(ids.tentacle),
    tentacle(look(ids.tentacle)),
    column(ids.column),
    column(ids.columnShadow),
    ...[...models.columnShadow.map(([, modelId]) => modelId), ...models.columnPlain].map((modelId) => column(columnLook(modelId))),
    soul(ids.soul),
    soul(ids.soulShadow),
  ],
  spotAnimIds: [...new Set(Object.values(spots).flat())],
  // The seeds: in the Shadow Realm a light and a dark one, outside one look for both (data.js).
  createSceneObjectController: () => ({
    consumeEvents() {},
    update({ state }) {
      const fight = state.encounter?.state;
      // Shape 10: these locs name their models without shapes, which the cache draws only as that one.
      const loc = (name, locId, [x, y], rotation) => {
        const id = `whisperer-${name}-${x}-${y}-${locId}`;
        return {
          id, meshId: id, materialId: "osrs-npc", modelMatrix: identity, lifecycle: { kind: "sync" }, classification: "sceneMesh",
          data: { kind: "loc", locId, modelType: 10, rotation, localX: x, localY: y, level: 0, seqId: -1 },
        };
      };
      const seeds = fight?.special?.kind === "seeds" ? fight.special.seeds : [];
      // The tentacles across the way in, from the moment she is disturbed.
      const wayInLoc = !fight || fight.phase === "asleep" ? null : fight.phase === "dead" ? wayInLocs.dead : fight.shadow ? wayInLocs.shadow : wayInLocs.fight;
      return [
        ...seeds.map(({ at, light }) => loc("seed", fight.shadow ? (light ? seedLocs.light : seedLocs.dark) : seedLocs.real, at, 0)),
        ...(wayInLoc ? wayIn.map(({ at, rotation }) => loc("way-in", wayInLoc, at, rotation)) : []),
      ];
    },
  }),
};
// A sequence of the fight's on the player (encounter.js: the reach and the fling), once for the tick it names (as
// Ezekiel's dodge, ezekiel/presentation.js).
function playOnPlayer(compositor, animation) {
  if (!animation || compositor.playedOnPlayer === animation.tick + ":" + animation.seqId) return;
  const system = compositor.playerAnimationSystem;
  const seqType = system?.loadSeqType(animation.seqId);
  if (!seqType || !compositor.playerAnimController) return;
  compositor.playedOnPlayer = animation.tick + ":" + animation.seqId;
  const sequence = seqType.isSkeletalSeq() ? null : system.createSequenceFromSeqType(seqType);
  if (sequence) compositor.playerAnimController.triggerAttackWithSequence(sequence);
}
const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

// The sounds of the fight that are in no animation (data.js, sounds): the game's server sends each, so here they
// are a rule, keyed by the type of a tick event (docs/ADDING-AN-ENCOUNTER.md, section 5, `audio`). The layers of all
// encounters hear every event: the rule answers `pass` to what is not its own. encounter.js attaches them to its
// visual events as `whispererSounds`, each { id, delayCycles } and, for a sound on a tile, { position, range }.
const audio = {
  layerName: "whisperer",
  rules: {
    inferno_visual: {
      preloadIds: [...new Set(Object.values(sounds).flatMap((sound) => (Array.isArray(sound) ? sound.map(([id]) => id) : [sound.id])))],
      resolve({ whispererSounds }) {
        if (!whispererSounds?.length) return { kind: "pass" };
        return { kind: "play", sound: whispererSounds.map((sound) => ({ ...sound, channel: sound.position ? "area" : "sfx" })) };
      },
    },
  },
};

export const whispererPresentation = (BaseScene) => ({
  kind: whispererKind,
  renderConfig,
  sceneBuilder(context) {
    class WhispererScene extends BaseScene {
      build(input, ...rest) {
        const queue = super.build(input, ...rest);
        const fight = input.simulationState?.encounter?.state;
        syncSanity(fight && fight.phase !== "asleep" && fight.phase !== "dead" ? { sanity: fight.sanity, shadow: fight.shadow } : null);
        return queue;
      }
      // The overlay is the page's, not the scene's: it goes when the scene does.
      dispose(...rest) {
        syncSanity(null);
        return super.dispose?.(...rest);
      }
      loadNpcType(npcTypeId, npcModelLoader, ...rest) {
        return super.loadNpcType(npcTypeId, withLooks(npcModelLoader), ...rest);
      }
      syncNpcInstances(npcs, hidden, state, ...rest) {
        // Her actor is 12204 throughout; she is drawn as the form the fight says (encounter.js), and in the Shadow
        // Realm she, her tentacles and the columns as it shows them.
        const fight = state?.encounter?.state;
        playOnPlayer(this, fight?.playerAnimation);
        const shadow = fight?.shadow === true;
        const form = fight?.form;
        const formType = form === "figure" ? ids.figure : shadow ? look(form === "binding" ? ids.melee : ids.boss) : form === "binding" ? ids.melee : ids.boss;
        // A column a screech has spent keeps the look it had for the tick it still stands.
        const columns = new Map([...(fight?.special?.columns ?? []), ...(fight?.special?.spentColumns ?? [])].map((column) => ["whisperer-column-" + column.index, column]));
        const drawnNpcs = npcs.map((npc) => {
          const type = npc.id === bossActorId ? formType
            : npc.npcTypeId === ids.tentacle && shadow ? look(ids.tentacle)
            : columns.has(npc.id) ? columnType(columns.get(npc.id), shadow)
            : npc.npcTypeId;
          return type !== npc.npcTypeId && this.isNpcTypeLoaded(type) ? { ...npc, npcTypeId: type } : npc;
        });
        // A drawn NPC keeps the type it was made with: when that changes, it is made again (as Duke Sucellus's).
        for (const npc of drawnNpcs) {
          const id = this.getNpcRenderInstanceId(npc.id);
          const drawn = this.npcInstanceManager.instanceRegistry.get(id);
          if (drawn && drawn.npcTypeId !== npc.npcTypeId && this.isNpcTypeLoaded(npc.npcTypeId)) this.npcInstanceManager.removeInstance(id);
        }
        return super.syncNpcInstances(drawnNpcs, hidden, state, ...rest);
      }
    }
    return buildScene(WhispererScene, renderConfig, context);
  },
  audio,
  // She is south of the player as they arrive: from the north, looking south.
  defaultCamera: { yaw: 180, pitch: -45, zoom: 300 },
  presentation: {
    title: "The Whisperer",
    tagline: "Desert Treasure II",
    setupContext: "The Lassar Undercity",
    blurb: "Pray against her volleys and step off her tentacles' lines. Take the Blackstone fragment into the Shadow Realm for her seeds, her screech and her souls, and mind your sanity.",
    wikiUrl: "https://oldschool.runescape.wiki/w/The_Whisperer/Strategies",
    portrait: { npcTypeId: ids.boss, framing: { yaw: -20, pitch: -10, focusHeight: 0.55, span: 0.8 } },
  },
});
// How presentations.js finds it.
export { whispererPresentation as presentation };
