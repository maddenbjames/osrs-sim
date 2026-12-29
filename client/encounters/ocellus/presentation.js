// What draws Ocellus: the default scene on his room's plane 1, his forms with
// their sequences, and the spot animations of his attacks, cracks and slam. The
// ids are the game cache's and the recordings' (ids.js).
import { buildScene } from "../shared/buildScene.js";
import { ocellusKind, ocellusMapSquare, bossActorId } from "./encounter.js";
import { npcTypeIds, seqIds, spotAnims, crackGraphics, slamRing, bossStart, bossSize, plane, portalLocs, voidSeqs, voidWalk, voidSpots, voidLocs, curseSeqs, curseSpots, floorSlabs, floorLocIds, bladeLocs, vineLocs, cornerLocs, cornerLocIds, islandMarks, sceneSpotAnimIds, voidBombs, voidVine } from "./ids.js";
import { allBorderPortals } from "./bladePhase.js";
import { ocellusAudio } from "./audio.js";

// The height of a plane's terrain under a point (its tile corners' heights, [x][y], blended), as the scene finds
// its own (as Phosani's Nightmare's presentation does).
const heightAt = (heights, x, y) => {
  const tx = Math.max(0, Math.min(63, Math.floor(x)));
  const ty = Math.max(0, Math.min(63, Math.floor(y)));
  const fx = Math.max(0, Math.min(1, x - tx));
  const fy = Math.max(0, Math.min(1, y - ty));
  const at = (dx, dy) => heights[tx + dx]?.[ty + dy] ?? 0;
  const south = at(0, 0) + (at(1, 0) - at(0, 0)) * fx;
  const north = at(0, 1) + (at(1, 1) - at(0, 1)) * fx;
  return south + (north - south) * fy;
};

const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
// His second phase's border portals, as the game's map objects (shape 10, each arm turned its own way): idle, or
// open while they charge (from the encounter's snapshot). OBS (REC): each is 2 tiles along its border, over its lane,
// the recording giving its middle (the lane's upper tile): the scene places it by its south-west tile, a tile back
// along the border.
const portal = ({ tile: [x, y], rotation }, open, closing = null) => ({
  id: `ocellus-portal-${x}-${y}`,
  meshId: `ocellus-portal-${x}-${y}-${closing !== null ? "closing" : open ? "open" : "idle"}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "sceneMesh",
  data: { kind: "loc", locId: open ? portalLocs.open : portalLocs.idle, modelType: 10, rotation, localX: rotation % 2 ? x : x - 1, localY: rotation % 2 ? y - 1 : y, level: plane, ...(closing !== null ? { seqId: seqIds.portalClose, animationStartTick: closing } : { seqId: -1 }) },
});
// His third phase's objects (voidPhase.js): the rocks across the arms, falling as their quadrant goes; the arms
// falling and fallen; each destroyed quadrant's ruin. A big object stands at the tile the recording gives, its middle:
// the scene places it by its south-west tile.
const voidLoc = (key, { locId, tile: [x, y], size: [w, l] = [1, 1], seqId = -1, rotation = 0, menu }, modelType, startTick) => ({
  id: `ocellus-${key}-${x}-${y}`,
  meshId: `ocellus-${key}-${locId}-${x}-${y}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "sceneMesh",
  data: { kind: "loc", locId, modelType, rotation, localX: x - (w >> 1), localY: y - (l >> 1), level: plane, seqId, ...(seqId >= 0 && startTick !== undefined ? { animationStartTick: startTick } : {}), ...(menu ? { menu } : {}) },
});
// A quadrant's floor slab, where the map has it (by its south-west tile).
const slab = ({ locId, at: [x, y], rotation }, key) => ({
  id: `ocellus-slab-${key}-${locId}`,
  meshId: `ocellus-slab-${key}-${locId}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "sceneMesh",
  data: { kind: "loc", locId, modelType: 10, rotation, localX: x, localY: y, level: plane, seqId: -1 },
});
const voidObjects = (v) => [
  // The quadrants' floor, the map's taken away (OcellusScene): every slab but those of a destroyed quadrant.
  ...Object.entries(floorSlabs).flatMap(([quadrant, slabs]) => (v.ruins.includes(quadrant) ? [] : slabs.map((each) => slab(each, quadrant)))),
  // The pair at each standing quadrant's corner, the map's taken away (ids.js, cornerLocs).
  ...Object.entries(cornerLocs).flatMap(([quadrant, pair]) => (v.ruins.includes(quadrant) ? [] : pair.map(({ locId, tile, rotation, shape }) => voidLoc(`corner-${locId}`, { locId, tile, rotation }, shape)))),
  // The island's marks (voidPhase.js, marks()), each animation from the tick it started.
  ...(v.marks ? islandMarks.tiles[v.marks.island].map(({ tile, rotation }, i) => {
    const { locIds, seqId } = islandMarks[v.marks.stage];
    return voidLoc(`mark-${v.marks.stage}`, { locId: locIds[i], tile, rotation, seqId }, 10, v.marks.startTick);
  }) : []),
  // OBS (REC: objdefs 62686 to 62690): each rock "Gap", its one option "Jump" (a click on its tile: voidPhase.js), in
  // the game's menus (data.menu: Grid.js picks such an object, once its menus know of them).
  ...v.rocks.map((rock) => voidLoc(`rock-${rock.fallingAt ?? "up"}`, { locId: rock.locId, tile: rock.tile, seqId: rock.fallingAt === null ? -1 : voidLocs.rockFalling[rock.index], menu: rock.fallingAt === null ? { name: "Gap", actions: ["Jump"] } : undefined }, 22, rock.fallingAt ?? undefined)),
  ...(v.armsSettled ? voidLocs.armsFallen : voidLocs.armsFalling).map((arm) => voidLoc(v.armsSettled ? "arm" : "arm-falling", arm, 10, v.splitAt)),
  ...v.ruins.flatMap((quadrant) => voidLocs.ruins[quadrant].map((ruin) => voidLoc("ruin", { ...ruin, seqId: voidLocs.ruinSeqId }, 10, v.destroyedAt[quadrant]))),
  // The Void Spin's debris and Insolence's cracks (ground objects, shape 22), a crack fading the tick before it goes.
  ...v.ground.map((piece) => {
    const fading = piece.kind === "crack" && v.now >= piece.until - 1;
    const tile = { locId: piece.locId, tile: piece.tile, seqId: fading ? voidLocs.crackFade : -1, rotation: piece.rotation };
    return voidLoc(`${piece.kind}-${piece.from}${fading ? "-fading" : ""}`, tile, 22, fading ? piece.until - 1 : undefined);
  }),
];
// His fourth phase's void under him (OBS (REC): 26209 on his footprint's tiles) is not drawn: its model is the same
// starfield, which the scene would draw white, and he stands over those tiles.
// CACHE: his graphics' models with the void's starfield texture (215) on their faces: his fourth phase's void (62686,
// 4367 to 4372), Untether's void under him (62702, 4319) and his mark (62703, 4321), the Void Blasts' (62698, 4325 to
// 4330), and 62371 (4307), 62763 (4305) and 62672 (4276).
const voidModels = new Set([62686, 62702, 62703, 62698, 62371, 62763, 62672]);
const voidTexture = 215;
// The void's faces: the rim's hue and saturation (CACHE: 51158) near black (lightness 3 of 127), as the recordings' void
// looks (black, starred); a colour of 0 is drawn as nothing.
const voidColour = (51158 & ~127) | 3;
// His void graphics are a starfield texture (215) with a purple rim. The scene draws graphics untextured, a textured
// face taking its light level for its colour (near white); here those models' starfield faces are made plain faces of
// near black, so the void shows dark with its rim, without the stars,
// over the floor it takes. (OcellusScene calls this as the graphics' loader is bound, before any is built.)
function darkenVoid(loader) {
  const models = loader?.modelLoader;
  if (!models || models.ocellusDark) return;
  models.ocellusDark = true;
  const getModel = models.getModel.bind(models);
  const darkened = new WeakSet();
  models.getModel = (id, ...more) => {
    const model = getModel(id, ...more);
    if (!voidModels.has(id) || !model || darkened.has(model)) return model;
    darkened.add(model);
    for (let face = 0; face < model.faceCount; face++) {
      if (model.faceTextures?.[face] !== voidTexture) continue;
      model.faceTextures[face] = -1;
      if (model.faceRenderTypes) model.faceRenderTypes[face] = 0;
      model.faceColors[face] = voidColour;
    }
    return model;
  };
}
// The room's sword on the middle tile while the Blade is out (bladePhase.js, ids.js bladeLocs): the map's is hidden
// from the Blade's coming (OcellusScene), and this one drawn in its place, its animation from the tick it started.
const sword = ({ locId, seqId, startTick }) => ({
  id: `ocellus-sword-${locId}`,
  meshId: `ocellus-sword-${locId}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "sceneMesh",
  data: { kind: "loc", locId, modelType: 10, rotation: 0, localX: 31, localY: 41, level: plane, seqId, animationStartTick: startTick },
});
// The corridor's vines once the fight has started (encounter.js, vines()): closing, then closed, in the map's place
// (OcellusScene hides it), each animation from the tick it started.
const vines = ({ locId, seqId, startTick }) => voidLoc("vines", { locId, tile: vineLocs.tile, size: vineLocs.size, seqId }, 22, startTick);
// The four censers in the room's corners (censers.js), shape 10 as the game places them: ready, with its option, or
// used (14835) and spent.
const censerObjects = (list = []) => list.map(({ tile, locId, seqId, startTick, menu }) => voidLoc("censer", { locId, tile, seqId, menu: menu ?? undefined }, 10, startTick ?? undefined));
const borderPortals = () => ({
  consumeEvents() {},
  update({ state }) {
    const encounter = state.encounter?.state;
    const censers = censerObjects(encounter?.censers);
    if (encounter?.void?.split) return [...voidObjects(encounter.void), ...censers];
    const corridor = [...(encounter?.vines ? [vines(encounter.vines)] : []), ...censers];
    const blade = encounter?.blade;
    if (!blade?.portalsPlaced) return corridor;
    const charging = new Set(blade.charging.map((tile) => tile.join()));
    const closing = blade.portalsClosing ?? null;
    return [...corridor, ...allBorderPortals.map((each) => portal(each, charging.has(each.tile.join()), closing)), ...(blade.sword ? [sword(blade.sword)] : [])];
  },
});
// A sequence of the encounter's on the player (a jump from rock to rock), once for the tick it names (as Yama's
// presentation plays his: the compositor's player animation system and controller).
let playedOnPlayer = null;
let playedAt = null;
// Once, as its tick is drawn; a frame that comes more than 2 ticks late leaves it (the jump is over). A fight begun
// again, or a replay rewound, plays its jumps again: the tick has gone back.
function playOnPlayer(compositor, animation, now) {
  if (now !== undefined && playedAt !== null && now < playedAt) playedOnPlayer = null;
  if (now !== undefined) playedAt = now;
  if (!animation || playedOnPlayer === animation.tick + ":" + animation.seqId) return;
  if (now !== undefined && now - animation.tick > 2) return void (playedOnPlayer = animation.tick + ":" + animation.seqId);
  const system = compositor?.playerAnimationSystem;
  const seqType = system?.loadSeqType(animation.seqId);
  if (!seqType || !compositor.playerAnimController) return;
  playedOnPlayer = animation.tick + ":" + animation.seqId;
  const sequence = seqType.isSkeletalSeq() ? null : system.createSequenceFromSeqType(seqType);
  if (sequence) compositor.playerAnimController.triggerAttackWithSequence(sequence);
}

const bossClips = {
  travel: seqIds.travel,
  arrive: seqIds.arrive,
  gather: seqIds.gather,
  slam: seqIds.slam,
  charge: seqIds.charge,
  teleport: seqIds.teleport,
  release: seqIds.release,
  break: seqIds.breakShield,
  phase2Start: seqIds.phase2Start,
  enough: seqIds.enough,
  phase3Start: seqIds.phase3Start,
  ...voidSeqs,
  ...curseSeqs,
};

const renderConfig = {
  terrainMapSquare: ocellusMapSquare,
  // OBS (REC): the room's floor and walls are on plane 1, and the levels round it: every plane is drawn, each at its
  // own height.
  locRender: { bounds: null, levels: [0, 1, 2, 3] },
  primaryNpc: { actorId: bossActorId, npcTypeId: npcTypeIds.phase1, basePosition: bossStart, size: bossSize },
  spotAnimIds: sceneSpotAnimIds,
  createSceneObjectController: borderPortals,
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.dormant, idleSeqId: seqIds.idle, walkSeqId: seqIds.move, attackClips: bossClips },
    { npcTypeId: npcTypeIds.phase1, idleSeqId: seqIds.idle, walkSeqId: seqIds.move, attackClips: bossClips },
    { npcTypeId: npcTypeIds.phase2, idleSeqId: seqIds.phase2Idle, attackClips: bossClips },
    { npcTypeId: npcTypeIds.phase3, idleSeqId: seqIds.phase3Idle, walkSeqId: voidWalk, attackClips: bossClips },
    { npcTypeId: npcTypeIds.blade, idleSeqId: -1 },
    { npcTypeId: voidVine.npcTypeId, idleSeqId: -1 },
    // His void bombs (bombs.js): each its stance, its coming and its death.
    ...Object.values(voidBombs).map(({ npcTypeId, stand, spawn, death }) => ({ npcTypeId, idleSeqId: stand, attackClips: { spawn, death } })),
  ],
};

export const presentation = (BaseScene) => ({
  kind: ocellusKind,
  renderConfig,
  sceneBuilder(context) {
    class OcellusScene extends BaseScene {
      constructor(...args) {
        super(...args);
        // The graphics' loader is bound before any is built: the void's model is darkened as it comes (darkenVoid).
        const graphics = this.spotAnimRenderer;
        if (graphics?.bindLoader) {
          const bind = graphics.bindLoader.bind(graphics);
          graphics.bindLoader = (loader, ...more) => {
            darkenVoid(loader);
            return bind(loader, ...more);
          };
        }
      }
      // OBS (REC): the player, Ocellus and his graphics stand on plane 1.
      setTerrainHeightsAndBounds(map, bounds) {
        super.setTerrainHeightsAndBounds(map, bounds);
        const heights = map.tileHeights?.[plane];
        if (!heights) return;
        this.terrainHeights = heights;
        this.npcInstanceManager.setTerrainHeights(heights);
        this.spotAnimRenderer.setTerrainHeights(heights);
        // Projectiles fly from and to the surface the scene resolves, plane 0's unless told otherwise.
        this.resolveSurfaceHeight = (x, y) => heightAt(heights, x, y);
      }
      // The scene draws an NPC as the type it was first drawn as: as the fight starts (16673 to 16674) the old form
      // is taken away and drawn again as the new (as Phosani's Nightmare's scene does).
      syncNpcInstances(npcs, ...rest) {
        const { instanceRegistry, dyingInstances } = this.npcInstanceManager;
        for (const npc of npcs ?? []) {
          if (!npc.alive) continue;
          const id = this.getNpcRenderInstanceId(npc.id);
          const drawn = instanceRegistry.get(id) ?? dyingInstances?.get(id)?.instance;
          if (drawn && drawn.npcTypeId !== npc.npcTypeId && this.isNpcTypeLoaded(npc.npcTypeId)) this.npcInstanceManager.removeInstance(id);
        }
        return super.syncNpcInstances(npcs, ...rest);
      }
      build(input, ...rest) {
        const encounter = input?.simulationState?.encounter?.state;
        // (This scene is its own compositor: Yama's wraps one.)
        playOnPlayer(this, encounter?.playerAnimation, encounter?.void?.now);
        this.poseBoss(encounter?.bossPose ?? null);
        // The map's sword is swapped as the Blade comes (the encounter's drawn in its place until it goes, and none in
        // the phases after, a practice start included); the floor goes as the arms fall.
        const bladeGone = Boolean(encounter?.blade?.came) || encounter?.phase === "void" || encounter?.phase === "curses";
        this.hideLocs([...(encounter?.phase && encounter.phase !== "dormant" ? [vineLocs.map] : []), ...(bladeGone ? [bladeLocs.map] : []), ...(encounter?.void?.split ? [...floorLocIds, ...cornerLocIds] : [])]);
        return super.build(input, ...rest);
      }
      // OBS (REC): as he floats (Untether; his fourth phase) and holds his Obliteration, the game gives him another
      // stance and walk (its "moves": 14858, 14864, 14860). The drawn NPC has one idle and walk for its type, so while
      // the encounter names a pose they are the clip of that name (preloaded with his others, bossClips).
      poseBoss(name) {
        const controller = this.npcInstanceManager?.instanceRegistry?.get("primary-npc")?.animController;
        if (!controller) return;
        const own = (controller.ocellusOwnSet ??= controller.animationSet);
        const clip = name ? own.attackClips?.[name] : undefined;
        const pose = clip ? name : null;
        if (controller.ocellusPose === pose) return;
        controller.ocellusPose = pose;
        controller.animationSet = clip ? { ...own, idle: clip, walk: clip } : own;
      }
      // OBS (REC): the game takes map objects of the room away as the fight goes: the Blade's as the Blade comes, the
      // floor's as the arms fall (the slabs of each quadrant as it is destroyed). The loc renderer draws the map's all
      // fight, so it is told to hide them besides those it hides itself; the slabs still standing are drawn by the
      // encounter (voidObjects).
      hideLocs(ids) {
        const renderer = this.locRenderer;
        const key = ids.join();
        if (!renderer || this.hiddenLocsKey === key) return;
        this.hiddenLocsKey = key;
        if (!renderer.ocellusHide) {
          const setHidden = renderer.setHiddenLocIds.bind(renderer);
          let last = null;
          renderer.ocellusHide = { ids: [], key: "" };
          renderer.setHiddenLocIds = (given) => {
            const { ids: extra, key: extraKey } = renderer.ocellusHide;
            if (extra.length === 0) return setHidden(given);
            if (last?.from !== given || last.key !== extraKey) last = { from: given, key: extraKey, set: new Set([...(given ?? []), ...extra]) };
            return setHidden(last.set);
          };
        }
        renderer.ocellusHide.ids = ids;
        renderer.ocellusHide.key = key;
      }
    }
    return buildScene(OcellusScene, renderConfig, context);
  },
  audio: ocellusAudio,
  // inferred: the player comes in south of him; the camera looks north, over his shoulder.
  defaultCamera: { yaw: 0, pitch: -40, zoom: 380 },
  presentation: {
    title: "Ocellus",
    tagline: "The Fractured Archive",
    blurb: "The whole fight: the quadrants and their cracks, his slam and the centre's release; the Blade, its portals' lanes and the orange portals; the void, his sweeps, specials and the quadrants he destroys, rock to rock; and Ancient Curses, his Soul Siphon, void chains and Void Blasts.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Ocellus",
    portrait: { npcTypeId: npcTypeIds.phase1, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.8 } },
  },
});
