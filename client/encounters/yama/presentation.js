// What draws Yama's whole fight (kind "yama_full"). The scene is the one of
// phase 3, which is in client/assets/rendering.js: every presentation is
// handed `presentationOf(kind)` to reach it (as the sandbox does for its
// hosts). Its render config is phase 3's with the NPCs, the clips and the
// spot animations of the earlier phases added, and the glyphs as scene
// objects. Phase 3 itself has no presentation here: rendering.js holds it.
import { yamaNpcTypeId } from "./constants.js";
import { yamaActorId } from "./YamaEncounter.js";
import { yamaFullKind, npcTypeIds, throneActorId, yamaClips, throneClips, spots, entranceFlames, yamaFullAudio, localPlayer } from "./fullFightData.js";

// CACHE: 12153 is the throne's own sequence, 4675 and 11456 those of the
// Judge and of a fire spell. OBS: the Judge attacks with 69 and dies with
// 9042; the meteor's NPC plays 12118 from its spawn on and keeps it (solo 1,
// ticks 345 and 409). The empty throne goes on with the challenge's sequence
// (YamaFullEncounter, "emptyThrone").
const preloadNpcTypes = [
  { npcTypeId: npcTypeIds.throneYama, idleSeqId: 12153, attackClips: throneClips },
  { npcTypeId: npcTypeIds.throne, idleSeqId: 12153, attackClips: { challenge: throneClips.challenge } },
  { npcTypeId: npcTypeIds.judge, idleSeqId: 4675, attackClips: { attack: 69 }, deathSeqId: 9042 },
  { npcTypeId: npcTypeIds.fireSpell, idleSeqId: 11456, walkSeqId: 11456 }, // OBS: its walk is its pose too (fireSpells)
  { npcTypeId: npcTypeIds.meteor, idleSeqId: 12118 },
];
// OBS: a flare of shadow is the flare's NPC with these models in place of its own (the cache's are the red, fire
// flare's). It is drawn as a type of its own, made here from the flare's (as Araxxor's enraged body is,
// araxxor/presentation.js). In phase 3 both flares are of shadow.
const flareType = 14179;
const shadowFlareType = 1_000_000 + flareType;
const shadowFlareModels = [17003, 17006, 17009];
function withShadowFlare(npcModelLoader) {
  return Object.create(npcModelLoader, {
    loadNpcType: {
      value(npcTypeId) {
        if (npcTypeId !== shadowFlareType) return npcModelLoader.loadNpcType(npcTypeId);
        const type = npcModelLoader.loadNpcType(flareType);
        return type && Object.assign(Object.create(Object.getPrototypeOf(type)), type, { modelIds: [...shadowFlareModels] });
      },
    },
  });
}
// A sequence of the encounter's on the player (a jump, the teleports), once for the tick it names: loaded and played
// as the scene plays the intro of phase 3 (rendering.js, the compositor's player animation system and controller).
let playedOnPlayer = null;
function playOnPlayer(compositor, animation) {
  if (!animation || playedOnPlayer === animation.tick + ":" + animation.seqId) return;
  const system = compositor?.playerAnimationSystem;
  const seqType = system?.loadSeqType(animation.seqId);
  if (!seqType || !compositor.playerAnimController) return;
  playedOnPlayer = animation.tick + ":" + animation.seqId;
  // A skeletal sequence is not one the player's controller plays: then nothing is shown.
  const sequence = seqType.isSkeletalSeq() ? null : system.createSequenceFromSeqType(seqType);
  if (sequence) compositor.playerAnimController.triggerAttackWithSequence(sequence);
}
const glyphLocs = { shadow: { lit: 56335, fade: 56338 }, fire: { lit: 56336, fade: 56339 } }; // OBS

// The glyphs that are lit, and for a tick those going dark, from the
// encounter's snapshot, and the entrance flames while they burn. A spec is
// phase 3's start glyph (rendering.js, the scene object controller of its
// render config) with another object.
function glyphController(hostController) {
  const template = hostController?.activeSpecs?.range?.[0];
  return {
    consumeEvents() {},
    update({ state }) {
      const glyphs = state.encounter?.state?.glyphs;
      if (!template || !glyphs) return [];
      const flames = state.encounter.state.flamesLit
        ? entranceFlames.tiles.map(([localX, localY, rotation]) => {
            const id = `yama-flames-${localX}-${localY}`;
            return { ...template, id, meshId: id, classification: "sceneMesh", style: {}, data: { ...template.data, locId: entranceFlames.locId, rotation, localX, localY } };
          })
        : [];
      return flames.concat(glyphs.filter((glyph) => glyph.state !== "dark").map((glyph) => {
        const locId = glyphLocs[glyph.element][glyph.state];
        const id = `yama-glyph-${locId}-${glyph.tile[0]}-${glyph.tile[1]}`;
        return {
          ...template, id, meshId: id, style: { ...template.style, opacity: 1 },
          data: { ...template.data, locId, localX: glyph.tile[0], localY: glyph.tile[1], ...(glyph.state === "fade" ? { animationStartTick: glyph.changedTick } : {}) },
        };
      }));
    },
  };
}

const withEarlyPhases = (renderConfig) => ({
  ...renderConfig,
  preloadNpcTypes: [
    ...(renderConfig.preloadNpcTypes ?? []).map((entry) => (entry.npcTypeId === yamaNpcTypeId ? { ...entry, attackClips: { ...entry.attackClips, ...yamaClips } } : entry)),
    ...preloadNpcTypes,
    ...(renderConfig.preloadNpcTypes ?? []).filter((entry) => entry.npcTypeId === flareType).map((entry) => ({ ...entry, npcTypeId: shadowFlareType })),
  ],
  spotAnimIds: [...new Set([...(renderConfig.spotAnimIds ?? []), ...Object.values(spots)])],
  createSceneObjectController: () => glyphController(renderConfig.createSceneObjectController?.()),
});

// Phase 3's bursts are each player's own (the owner's account): the scene draws this client's player's only.
// A solo run's have no ownerId and are all drawn.
const onlyLocalBursts = (encounter, local) => {
  const bursts = encounter?.visuals?.fireballStates;
  if (!bursts?.some((burst) => burst.ownerId !== undefined && burst.ownerId !== local)) return encounter;
  return { ...encounter, visuals: { ...encounter.visuals, fireballStates: bursts.filter((burst) => burst.ownerId === undefined || burst.ownerId === local) } };
};
const slotOf = (playerId) => (playerId === "player" ? 0 : Number(playerId.slice("player:".length)));
// The other players as SceneCompositor.drawRemotePlayers takes them (client/net/remotePlayers.js, which the
// simulation may not import): every one but the local player, a number from 1 for an id (slot + 1), a move once a tick, the look as the wire
// has it (the client's fields in snake_case) and the local player's (the engine has no other; inferred), the
// equipment by the engine's slots, which are the wire's.
const lookToWire = (look) => Object.fromEntries(Object.entries(look ?? {}).map(([field, value]) => [field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), value]));
// The names: the party's (state.partyNames, by drawn id; client/net/duoLink.js), else "Player <n>".
// inferred: the player's death sequence (836, the game's), and how long a dead player stays drawn for it.
const playerDeath = { seqId: 836, ticks: 4 };
// Whom the scene draws: the living others, and one who died for playerDeath.ticks from his deathTick (the
// snapshot's, so a replay's frame draws what the live one did, whichever way it is scrubbed).
const shownOthers = (others, local, tick) => others.filter((other) => other.id !== local && (other.alive || tick - (other.deathTick ?? tick) < playerDeath.ticks));
const otherPlayerRecords = (others, local, tick, compositor, names) =>
  shownOthers(others, local, tick)
    .map((other) => ({
      id: slotOf(other.id) + 1,
      name: names?.[slotOf(other.id) + 1] ?? `Player ${slotOf(other.id) + 1}`,
      tile: other.position,
      steps: other.movementPath,
      run: other.isRunning,
      facing: other.facing,
      lastTick: tick,
      appearance: lookToWire(compositor?.playerAppearance),
      equipment: other.equipment,
    }));

// What the scene draws over each other player as over the local one (SceneCompositor.drawRemotePlayers's
// extras): his hitsplats, under the id his events have (client/net/duoLink.js puts slot 0's on "player:0" on a
// client whose own player is another), his health bar and his overhead prayer.
const otherPlayerOverlays = (others, local, tick) =>
  new Map(
    shownOthers(others, local, tick).map((other) => [
      slotOf(other.id) + 1,
      { key: other.id === "player" ? "player:0" : other.id, tick, state: { activePrayer: other.activePrayer, playerHP: other.hp, maxHP: other.maxHp, currentTick: tick }, ...(other.alive ? {} : { deathSeqId: playerDeath.seqId }) },
    ]),
  );

export const presentation = (BaseScene, packHsl, { presentationOf } = {}) => {
  const host = () => presentationOf?.("yama_p3");
  let renderConfig = null;
  const ownRenderConfig = () => (renderConfig ??= withEarlyPhases(host()?.renderConfig ?? {}));
  return {
    kind: yamaFullKind,
    // Read by the application as a visit starts.
    get renderConfig() {
      return ownRenderConfig();
    },
    sceneBuilder(context) {
      const scene = host().sceneBuilder(context);
      scene.setEncounterRenderConfig?.(ownRenderConfig());
      // Phase 3's scene has its primary NPC from the first frame. Here he is
      // on his throne until he is challenged: no Yama in the arena before.
      // With two players the other is drawn as the lobby draws its players (SceneCompositor.drawRemotePlayers),
      // with a loader of his own, as LobbySceneBuilder.loadPlayer makes it.
      const loadPlayer = scene.loadPlayer.bind(scene);
      scene.loadPlayer = (loader, ...rest) => {
        if (scene.compositor && loader?.objTypeLoader) scene.compositor.remotePlayerLoader = new loader.constructor(loader.objTypeLoader, loader.identKitLoader, loader.modelLoader);
        return loadPlayer(loader, ...rest);
      };
      const build = scene.build.bind(scene);
      // The ids of the others whose rig was last drawn dying: his rig keeps the death's pose, so it is made again
      // when he is drawn alive (a replay scrubbed back) or the run is over (the next run, or its replay, reuses
      // the id).
      const drawnDying = new Set();
      const dropRigs = () => {
        scene.compositor?.remotePlayers?.clear();
        drawnDying.clear();
      };
      scene.build = (input, ...rest) => {
        const state = input.simulationState;
        if (!state.npcs.some((npc) => npc.id === yamaActorId)) scene.compositor?.npcInstanceManager?.removeInstance("primary-npc");
        const local = state.localPlayerId ?? "player";
        localPlayer.id = local;
        const encounterState = state.encounter?.state;
        playOnPlayer(scene.compositor, local === "player" ? encounterState?.playerAnimation : encounterState?.otherPlayerAnimations?.[local]);
        const shadowFlares = state.encounter?.state?.shadowFlareIds ?? [];
        const npcs = shadowFlares.length === 0 ? state.npcs : state.npcs.map((npc) => (shadowFlares.includes(npc.id) ? { ...npc, npcTypeId: shadowFlareType } : npc));
        const encounter = onlyLocalBursts(state.encounter, local);
        const drawn = npcs === state.npcs && encounter === state.encounter ? input : { ...input, simulationState: { ...state, npcs, encounter } };
        const queue = build(drawn, ...rest);
        const others = state.encounter?.state?.otherPlayers;
        if (!others && drawnDying.size > 0) dropRigs();
        if (others) {
          if (others.some((other) => other.alive && drawnDying.has(other.id))) dropRigs();
          for (const other of shownOthers(others, local, state.currentTick)) if (!other.alive) drawnDying.add(other.id);
          const remotes = scene.compositor?.drawRemotePlayers?.(queue, drawn, rest[0], { list: () => otherPlayerRecords(others, local, state.currentTick, scene.compositor, state.partyNames) }, otherPlayerOverlays(others, local, state.currentTick));
          // The party's public chat above the heads, ours and theirs (by name: a rig's id is his slot's).
          scene.compositor?.drawLobbyChat?.(queue, drawn, rest[0], remotes ?? [], { byName: true });
        }
        return queue;
      };
      // The other players under the pointer, for the menu's "Walk here <name>" and "Follow <name>" (Grid.js asks
      // the scene builder, as the lobby's has it).
      scene.getRemotePlayerHitTestData = () => scene.compositor?.remotePlayers?.hitTestData() ?? [];
      // The throne is one NPC whose type changes (YamaFullEncounter): a drawn NPC keeps the type it was made
      // with, so it is made again (as araxxor/presentation.js does). OBS: its sequence (12154) goes on across the
      // change for about 9 ticks: the new one takes up the old one's from the frame it was on.
      const compositor = scene.compositor;
      const syncNpcInstances = compositor.syncNpcInstances.bind(compositor);
      compositor.syncNpcInstances = (npcs, ...rest) => {
        const manager = compositor.npcInstanceManager;
        const throne = npcs.find((npc) => npc.id === throneActorId);
        const drawnId = throne && compositor.getNpcRenderInstanceId(throneActorId);
        const drawnType = drawnId && manager.instanceRegistry.get(drawnId)?.npcTypeId;
        if (drawnType === undefined || drawnType === throne.npcTypeId || !compositor.isNpcTypeLoaded(throne.npcTypeId)) return syncNpcInstances(npcs, ...rest);
        const track = manager.instanceRegistry.get(drawnId).animController?.primaryTrack;
        manager.removeInstance(drawnId);
        const result = syncNpcInstances(npcs, ...rest);
        const controller = manager.instanceRegistry.get(compositor.getNpcRenderInstanceId(throneActorId))?.animController;
        const clips = Object.values(manager.typeRegistry.get(throne.npcTypeId)?.animationSet?.attackClips ?? {});
        const clip = track?.state === "attack" && clips.find((candidate) => candidate.seqId === track.clip.seqId);
        if (controller && clip) controller.restorePrimaryAt({ clip, duration: track.durationClientTicks, elapsedTicks: track.elapsedTicks, delayClientTicks: track.delayClientTicks });
        return result;
      };
      const loadNpcType = scene.loadNpcType.bind(scene);
      scene.loadNpcType = (npcTypeId, npcModelLoader, ...rest) => loadNpcType(npcTypeId, withShadowFlare(npcModelLoader), ...rest);
      return scene;
    },
    get defaultCamera() {
      return host()?.defaultCamera;
    },
    audio: yamaFullAudio,
    presentation: {
      title: "Yama",
      // Phase 3's pictures (its presentation in rendering.js): it is the same Yama.
      heroArt: "/assets/encounters/yama.png",
      thumb: "/assets/encounters/yama-head.png",
      thumbFit: "contain",
      tagline: "The whole fight",
      setupContext: "Yama",
      blurb: "Challenge Yama on his throne and fight him from the start: glyphs, fire streaks, shadow waves, void flares and his Judge, then the third phase.",
      wikiUrl: "https://oldschool.runescape.wiki/w/Yama/Strategies",
    },
  };
};
