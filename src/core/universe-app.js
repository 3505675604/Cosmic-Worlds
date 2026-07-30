import {
  FogExp2,
  PerspectiveCamera,
  Scene,
  TextureLoader,
  Vector3
} from 'three';
import { FLAGSHIP_QUALITY } from '../config/quality.js';
import { CameraController } from '../interaction/camera-controller.js';
import { ListenerBag } from '../interaction/listener-bag.js';
import { PickingController } from '../interaction/picking-controller.js';
import { SearchController } from '../interaction/search-controller.js';
import { scaleLevelToDistance } from '../lib/math.js';
import { createPostPipeline } from '../post/create-post-pipeline.js';
import { createDeepSpace } from '../space/create-deep-space.js';
import { createSolarSystem } from '../space/create-solar-system.js';
import { AssetLoadError, AssetManager } from './asset-manager.js';
import { createRenderer } from './create-renderer.js';
import { FrameMetrics, RenderLoop } from './render-loop.js';

export const HERO_SHOT = Object.freeze({
  targetBody: 'planet:earth',
  yaw: 0.34,
  pitch: 0.12,
  scaleLevel: 42,
  keyLightDirection: Object.freeze([-0.34, 0.36, 0.87]),
  earthScreenCoverage: 0.46,
  backgroundRotation: Object.freeze([0.08, -0.32, 0])
});

const FIXED_DATE = new Date('2026-07-29T00:00:00Z');
const FIXED_PARTICLE_NOW = 12_500;
const MANIFEST_PATH = 'assets/source-manifest.json';

export function focusDistanceForSelection(selected, targetScaleLevel) {
  const centerDistance = scaleLevelToDistance(targetScaleLevel);
  const radius = Number(selected?.object?.userData?.visualRadius);
  return Math.max(
    1,
    centerDistance - (Number.isFinite(radius) && radius > 0 ? radius : 0)
  );
}

export function postFocusMode(selected, cameraState) {
  if (selected) return 'focused';
  const target = cameraState?.desiredTarget;
  const isHero = (
    Math.abs(cameraState?.desiredYaw - HERO_SHOT.yaw) < 1e-8
    && Math.abs(cameraState?.desiredPitch - HERO_SHOT.pitch) < 1e-8
    && Math.abs(cameraState?.targetScaleLevel - HERO_SHOT.scaleLevel) < 1e-8
    && Math.abs(target?.x ?? Infinity) < 1e-8
    && Math.abs(target?.y ?? Infinity) < 1e-8
    && Math.abs(target?.z ?? Infinity) < 1e-8
  );
  return isHero ? 'hero' : 'free';
}

function finitePositive(value, path) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${path} must be a finite positive number.`);
  }
}

function finiteNonNegative(value, path) {
  if (!Number.isFinite(value) || value < 0) {
    throw new TypeError(`${path} must be a finite non-negative number.`);
  }
}

function validateOptions({ canvas, overlays, quality }) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new TypeError('createUniverseApp requires a canvas element.');
  }
  if (canvas.id !== 'universeCanvas') {
    throw new TypeError(
      'createUniverseApp requires canvas#universeCanvas.'
    );
  }
  for (const method of [
    'assertReady',
    'setLoadingProgress',
    'completeLoading',
    'showError',
    'showHover',
    'hideHover',
    'setProbeState',
    'toggleUi',
    'bindSearch'
  ]) {
    if (typeof overlays?.[method] !== 'function') {
      throw new TypeError(`createUniverseApp overlays.${method} must be a function.`);
    }
  }
  overlays.assertReady();
  if (!quality || typeof quality !== 'object') {
    throw new TypeError('createUniverseApp requires a complete quality profile.');
  }
  finitePositive(quality.maxPixelRatio, 'quality.maxPixelRatio');
  finitePositive(quality.maxAnisotropy, 'quality.maxAnisotropy');
  finitePositive(quality.toneMappingExposure, 'quality.toneMappingExposure');
  finitePositive(quality.renderScaleFloor, 'quality.renderScaleFloor');
  if (typeof quality.antialias !== 'boolean') {
    throw new TypeError('quality.antialias must be a boolean.');
  }
  if (typeof quality.powerPreference !== 'string' || !quality.powerPreference) {
    throw new TypeError('quality.powerPreference must be a non-empty string.');
  }
  if (
    !Array.isArray(quality.sphereSegments)
    || quality.sphereSegments.length !== 2
    || !quality.sphereSegments.every(
      (value) => Number.isInteger(value) && value > 0
    )
  ) {
    throw new TypeError(
      'quality.sphereSegments must contain two positive integers.'
    );
  }
  if (!quality.bloom || typeof quality.bloom !== 'object') {
    throw new TypeError('quality.bloom must be an object.');
  }
  finiteNonNegative(quality.bloom.threshold, 'quality.bloom.threshold');
  finiteNonNegative(quality.bloom.strength, 'quality.bloom.strength');
  finiteNonNegative(quality.bloom.radius, 'quality.bloom.radius');
  if (quality.bloom.threshold < 1) {
    throw new TypeError('quality.bloom.threshold must be at least 1.');
  }
  if (quality.bloom.strength >= 0.7) {
    throw new TypeError('quality.bloom.strength must be less than 0.7.');
  }
  if (quality.bloom.radius > 0.75) {
    throw new TypeError('quality.bloom.radius must be at most 0.75.');
  }
  if (!quality.depthOfField || typeof quality.depthOfField !== 'object') {
    throw new TypeError('quality.depthOfField must be an object.');
  }
  if (typeof quality.depthOfField.enabled !== 'boolean') {
    throw new TypeError('quality.depthOfField.enabled must be a boolean.');
  }
  finitePositive(quality.depthOfField.focus, 'quality.depthOfField.focus');
  finitePositive(quality.depthOfField.aperture, 'quality.depthOfField.aperture');
  finitePositive(quality.depthOfField.maxBlur, 'quality.depthOfField.maxBlur');
  if (!quality.particles || typeof quality.particles !== 'object') {
    throw new TypeError('quality.particles must be an object.');
  }
  for (const tier of ['far', 'mid', 'near', 'dust']) {
    if (
      !Number.isInteger(quality.particles[tier])
      || quality.particles[tier] < 0
    ) {
      throw new TypeError(
        `quality.particles.${tier} must be a non-negative integer.`
      );
    }
  }
}

function createHoverRegistry() {
  const pickEntries = new Map();
  const searchEntries = new Map();
  let disposed = false;

  function addSearch(object, metadata) {
    if (!searchEntries.has(object)) searchEntries.set(object, metadata);
  }

  return {
    register(object, metadata = object?.userData, options = {}) {
      if (disposed || !object) return () => {};
      if (!pickEntries.has(object)) pickEntries.set(object, metadata);
      if (options.searchable !== false) addSearch(object, metadata);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        pickEntries.delete(object);
        searchEntries.delete(object);
      };
    },
    index(object, metadata = object?.userData) {
      if (disposed || !object) return () => {};
      addSearch(object, metadata);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        searchEntries.delete(object);
      };
    },
    get pickEntries() {
      return [...pickEntries.entries()];
    },
    get searchTargets() {
      return [...searchEntries.keys()];
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      pickEntries.clear();
      searchEntries.clear();
    }
  };
}

function viewportFor(canvas, quality, windowLike) {
  const width = Math.max(
    1,
    Math.round(canvas.clientWidth || windowLike?.innerWidth || 1)
  );
  const height = Math.max(
    1,
    Math.round(canvas.clientHeight || windowLike?.innerHeight || 1)
  );
  const pixelRatio = Math.max(
    1,
    Math.min(windowLike?.devicePixelRatio || 1, quality.maxPixelRatio)
  );
  return { width, height, pixelRatio };
}

function disposeTextureMap(textures) {
  const unique = new Set(textures instanceof Map ? textures.values() : []);
  for (const texture of [...unique].reverse()) texture?.dispose?.();
  textures?.clear?.();
}

export class UniversePhaseError extends Error {
  constructor({ phase, key, path, cause }) {
    const causeMessage = cause instanceof Error ? cause.message : String(cause);
    super(`${phase}: ${key}: ${path} — ${causeMessage}`, { cause });
    this.name = 'UniversePhaseError';
    this.phase = phase;
    this.key = key;
    this.path = path;
  }
}

function phaseError(phase, key, path, cause) {
  return cause instanceof UniversePhaseError
    ? cause
    : new UniversePhaseError({ phase, key, path, cause });
}

function runPhase(phase, key, path, operation) {
  try {
    return operation();
  } catch (cause) {
    throw phaseError(phase, key, path, cause);
  }
}

async function runPhaseAsync(phase, key, path, operation) {
  try {
    return await operation();
  } catch (cause) {
    throw phaseError(phase, key, path, cause);
  }
}

function serializeFailure(
  error,
  fallback = { phase: 'initialization', key: 'initialization', path: '' }
) {
  const cause = error instanceof UniversePhaseError
    ? error.cause
    : error instanceof AssetLoadError
      ? error.cause
      : error;
  const causeMessage = cause instanceof Error ? cause.message : String(cause);
  return {
    phase: error?.phase || fallback.phase,
    key: error?.key || fallback.key,
    path: error?.path || fallback.path,
    cause: causeMessage,
    error: causeMessage
  };
}

function formatFailure(failure) {
  const prefix = failure.phase === 'assets.load'
    ? '资源加载失败 — '
    : '';
  return `${prefix}${failure.phase}: ${failure.key}: ${failure.path} — ${failure.cause}`;
}

function serializableRendererInfo(renderer) {
  const memory = renderer?.info?.memory || {};
  const render = renderer?.info?.render || {};
  return {
    memory: {
      geometries: Number(memory.geometries) || 0,
      textures: Number(memory.textures) || 0
    },
    render: {
      calls: Number(render.calls) || 0,
      triangles: Number(render.triangles) || 0,
      points: Number(render.points) || 0,
      lines: Number(render.lines) || 0
    }
  };
}

export async function createUniverseApp({
  canvas,
  overlays,
  quality = FLAGSHIP_QUALITY
}) {
  try {
    validateOptions({ canvas, overlays, quality });
  } catch (error) {
    overlays?.showError?.(
      formatFailure(serializeFailure(error, {
        phase: 'preflight',
        key: 'options',
        path: 'createUniverseApp'
      }))
    );
    throw error;
  }
  const windowLike = canvas.ownerDocument?.defaultView || globalThis.window;
  if (!windowLike) throw new TypeError('createUniverseApp requires a window.');
  windowLike.__UNIVERSE_READY__ = false;

  const cleanupLedger = [];
  const assetFailures = [];
  let graphReleased = false;
  let disposed = false;
  let ready = false;
  let frames = 0;
  let renderer;
  let scene;
  let camera;
  let textures = new Map();
  let hoverRegistry;
  let solarSystem;
  let deepSpace;
  let postPipeline;
  let cameraController;
  let pickingController;
  let searchController;
  let renderLoop;
  let appListeners;
  let selectedSource = '';
  const frameMetrics = new FrameMetrics();
  let app;

  const own = (cleanup) => {
    cleanupLedger.push(cleanup);
    return cleanup;
  };

  function releaseGraph() {
    if (graphReleased) return;
    graphReleased = true;
    for (const cleanup of cleanupLedger.splice(0).reverse()) {
      try {
        cleanup();
      } catch (error) {
        console.warn('Universe cleanup failed:', error);
      }
    }
  }

  function listenerCount() {
    return (appListeners?.size || 0)
      + (cameraController?.listenerCount || 0)
      + (pickingController?.listenerCount || 0)
      + (overlays.listenerCount || 0);
  }

  function activeLoopCount() {
    return renderLoop?.pendingFrameCount || 0;
  }

  function commitSelection(result, source) {
    if (disposed || graphReleased || !result?.object) return null;
    selectedSource = source;
    cameraController.focus(
      result.object,
      Number.isInteger(result.pointIndex) ? result.pointIndex : -1
    );
    pickingController?.markDirty();
    return result;
  }

  function search(query, focusFirst = false) {
    if (disposed || graphReleased) return [];
    return searchController.search(query, focusFirst);
  }

  function resize() {
    if (disposed || graphReleased) return;
    const { width, height, pixelRatio } = viewportFor(
      canvas,
      quality,
      windowLike
    );
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    postPipeline.resize(width, height, pixelRatio);
    deepSpace.resize(width, height, pixelRatio);
    pickingController?.markDirty();
  }

  function debugSnapshot() {
    const state = cameraController?.state || {};
    const hovered = pickingController?.hovered;
    const selected = pickingController?.selected;
    const position = camera?.position || new Vector3();
    const namedParticles = scene
      ?.getObjectByName('star-field-named')
      ?.userData?.namedParticles;
    const liveParticles = Array.isArray(namedParticles) ? namedParticles : [];
    const starTiers = (
      scene?.getObjectByName('star-field')?.children || []
    )
      .map((object) => object.userData?.tier)
      .filter((tier) => typeof tier === 'string');
    const searchMatchedIds = (hoverRegistry?.searchTargets || [])
      .filter((object) => object.userData?.searchMatch)
      .map((object) => object.userData?.id || object.uuid)
      .sort();
    return {
      ...frameMetrics.snapshot(),
      ready,
      namedStars: liveParticles.filter(({ id }) => id?.startsWith('star:')).length,
      indexedObjects: liveParticles.filter(
        ({ id }) => !id?.startsWith('star:')
      ).length,
      starTiers,
      hasPostPipeline: Boolean(postPipeline && !graphReleased),
      assetFailures: assetFailures.map((failure) => ({ ...failure })),
      camera: {
        position: { x: position.x, y: position.y, z: position.z },
        yaw: state.yaw ?? 0,
        pitch: state.pitch ?? 0,
        scaleLevel: state.scaleLevel ?? 0,
        targetScaleLevel: state.targetScaleLevel ?? 0,
        target: { ...(state.target || { x: 0, y: 0, z: 0 }) },
        desiredTarget: { ...(state.desiredTarget || { x: 0, y: 0, z: 0 }) }
      },
      desiredYaw: state.desiredYaw ?? 0,
      desiredPitch: state.desiredPitch ?? 0,
      scaleLevel: state.scaleLevel ?? 0,
      targetScaleLevel: state.targetScaleLevel ?? 0,
      target: { ...(state.target || { x: 0, y: 0, z: 0 }) },
      desiredTarget: { ...(state.desiredTarget || { x: 0, y: 0, z: 0 }) },
      hoveredId: hovered?.id || '',
      hoveredTitle: hovered?.info?.title || '',
      selectedId: selected?.id || '',
      selectedTitle: selected?.info?.title || '',
      selectedSource,
      searchMatchedIds,
      activeKeys: cameraController?.activeKeys || [],
      listenerCount: listenerCount(),
      activeLoops: activeLoopCount(),
      frames,
      renderer: serializableRendererInfo(renderer)
    };
  }

  function stop() {
    renderLoop?.stop();
  }

  function start() {
    if (disposed || graphReleased || assetFailures.length) return;
    if (!renderLoop.running) frameMetrics.markDiscontinuity();
    renderLoop.start();
  }

  function restart() {
    if (disposed || graphReleased || assetFailures.length) return;
    stop();
    start();
  }

  function resetView() {
    if (disposed || graphReleased) return debugSnapshot();
    pickingController.clearSelection();
    pickingController.clearHover();
    searchController.reset();
    selectedSource = '';
    cameraController.reset({
      yaw: HERO_SHOT.yaw,
      pitch: HERO_SHOT.pitch,
      scaleLevel: HERO_SHOT.scaleLevel,
      target: { x: 0, y: 0, z: 0 }
    });
    pickingController.markDirty();
    return debugSnapshot();
  }

  function resetFrameMetrics() {
    frameMetrics.reset();
    return debugSnapshot();
  }

  function uninstallGlobals() {
    if (windowLike.searchUniverse === search) delete windowLike.searchUniverse;
    if (windowLike.updateUniverseVisibility === updateUniverseVisibility) {
      delete windowLike.updateUniverseVisibility;
    }
    if (windowLike.__universeDebug === legacyDebug) delete windowLike.__universeDebug;
    if (windowLike.__UNIVERSE_DEBUG__ === finalDebug) {
      delete windowLike.__UNIVERSE_DEBUG__;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    ready = false;
    windowLike.__UNIVERSE_READY__ = false;
    stop();
    releaseGraph();
    uninstallGlobals();
  }

  const updateUniverseVisibility = () => debugSnapshot();
  const legacyDebug = {
    snapshot: debugSnapshot,
    pinch(startDistance, endDistance) {
      const safeStart = Math.max(1, Number(startDistance) || 1);
      const safeEnd = Math.max(1, Number(endDistance) || 1);
      const zoomRatio = Math.pow(safeStart / safeEnd, 1.08);
      const equivalentWheelDelta = Math.log(zoomRatio) / 0.0019;
      cameraController.zoomByWheel(equivalentWheelDelta);
      return debugSnapshot();
    },
    moveWithKeys(codes, delta) {
      const before = cameraController.state.desiredTarget;
      for (const code of codes) {
        windowLike.dispatchEvent(new windowLike.KeyboardEvent('keydown', {
          bubbles: true,
          key: code,
          code
        }));
      }
      cameraController.update(delta);
      for (const code of codes) {
        windowLike.dispatchEvent(new windowLike.KeyboardEvent('keyup', {
          bubbles: true,
          key: code,
          code
        }));
      }
      const after = cameraController.state.desiredTarget;
      const change = new Vector3(
        after.x - before.x,
        after.y - before.y,
        after.z - before.z
      );
      return {
        delta: { x: change.x, y: change.y, z: change.z },
        distance: change.length()
      };
    },
    hoverAndClickSearch(query) {
      const before = debugSnapshot();
      const match = search(query, false)[0];
      if (match) {
        pickingController.hover(match);
        pickingController.select(match, -1, 'debug');
      }
      return { before, ...debugSnapshot() };
    }
  };
  const finalDebug = {
    snapshot: debugSnapshot,
    restart,
    resetView,
    resetFrameMetrics,
    listenerCount,
    activeLoopCount
  };

  app = Object.freeze({
    start,
    stop,
    restart,
    search,
    resize,
    dispose,
    debugSnapshot
  });

  try {
    const initialViewport = viewportFor(canvas, quality, windowLike);
    const rendererBundle = runPhase(
      'renderer.create',
      'renderer',
      'canvas#universeCanvas',
      () => createRenderer(canvas, quality)
    );
    renderer = rendererBundle.renderer;
    own(() => renderer.dispose());
    runPhase(
      'renderer.configure',
      'renderer',
      'WebGLRenderer',
      () => {
        renderer.info.autoReset = false;
        renderer.setClearColor(0x050817, 1);
      }
    );

    scene = runPhase('scene.create', 'scene', 'Scene', () => {
      const nextScene = new Scene();
      nextScene.fog = new FogExp2(0x050817, 0.00012);
      return nextScene;
    });
    camera = runPhase(
      'camera.create',
      'camera',
      'PerspectiveCamera',
      () => new PerspectiveCamera(
        62,
        initialViewport.width / initialViewport.height,
        0.01,
        16000
      )
    );
    runPhase('camera.pose', HERO_SHOT.targetBody, 'HERO_SHOT', () => {
      const heroDistance = scaleLevelToDistance(HERO_SHOT.scaleLevel);
      const heroCosPitch = Math.cos(HERO_SHOT.pitch);
      camera.position.set(
        Math.sin(HERO_SHOT.yaw) * heroCosPitch * heroDistance,
        Math.sin(HERO_SHOT.pitch) * heroDistance,
        Math.cos(HERO_SHOT.yaw) * heroCosPitch * heroDistance
      );
      camera.lookAt(0, 0, 0);
      camera.updateWorldMatrix(true, false);
    });

    own(() => disposeTextureMap(textures));
    const manifestResponse = await runPhaseAsync(
      'sourceManifest.fetch',
      'sourceManifest',
      MANIFEST_PATH,
      async () => {
        const response = await windowLike.fetch(MANIFEST_PATH);
        if (!response?.ok) {
          throw new Error(`HTTP ${response?.status ?? 'no response'}`);
        }
        return response;
      }
    );
    const manifest = await runPhaseAsync(
      'sourceManifest.parse',
      'sourceManifest',
      MANIFEST_PATH,
      () => manifestResponse.json()
    );
    const assetManager = runPhase(
      'assets.manager',
      'assetManager',
      'AssetManager',
      () => new AssetManager({
        textureLoader: new TextureLoader(),
        onProgress: ({ loaded, total }) =>
          overlays.setLoadingProgress(total ? loaded / total : 1)
      })
    );
    try {
      textures = await assetManager.load(manifest);
    } catch (error) {
      if (error instanceof AssetLoadError) textures = error.loadedTextures;
      throw phaseError(
        'assets.load',
        error?.key || 'assets',
        error?.path || MANIFEST_PATH,
        error instanceof AssetLoadError ? error.cause : error
      );
    }

    hoverRegistry = runPhase(
      'registry.create',
      'hoverRegistry',
      'shared hover/search registry',
      createHoverRegistry
    );
    own(() => hoverRegistry.dispose());

    solarSystem = runPhase(
      'solarSystem.create',
      'solarSystem',
      'createSolarSystem',
      () => createSolarSystem({
        scene,
        textures,
        hoverRegistry,
        maxAnisotropy: rendererBundle.capabilities.maxAnisotropy,
        quality,
        heroShot: HERO_SHOT,
        camera
      })
    );
    own(() => solarSystem.dispose());

    deepSpace = runPhase(
      'deepSpace.create',
      'deepSpace',
      'createDeepSpace',
      () => createDeepSpace({
        textures,
        quality,
        hoverRegistry,
        maxAnisotropy: rendererBundle.capabilities.maxAnisotropy,
        cameraProvider: () => camera
      })
    );
    own(() => deepSpace.dispose());
    runPhase(
      'deepSpace.attach',
      'deepSpace',
      'scene/depthContext',
      () => {
        scene.add(deepSpace.group);
        deepSpace.group.getObjectByName('deep-space-background')
          ?.rotation.set(...HERO_SHOT.backgroundRotation);
        deepSpace.setDepthContext(null);
      }
    );

    postPipeline = runPhase(
      'postPipeline.create',
      'postPipeline',
      'createPostPipeline',
      () => createPostPipeline({
        renderer,
        scene,
        camera,
        quality,
        size: initialViewport
      })
    );
    own(() => postPipeline.dispose());

    cameraController = runPhase(
      'cameraController.create',
      'cameraController',
      'CameraController',
      () => new CameraController({
        camera,
        canvas,
        config: {
          eventTarget: windowLike,
          onToggleUi: () => overlays.toggleUi()
        }
      })
    );
    own(() => cameraController.dispose());

    pickingController = runPhase(
      'pickingController.create',
      'pickingController',
      'PickingController',
      () => new PickingController({
        camera,
        cameraController,
        canvas,
        overlays,
        focus: commitSelection,
        clickGuard: () => cameraController.consumeClickSuppression()
      })
    );
    own(() => pickingController.dispose());
    runPhase(
      'pickingController.register',
      'pickingController',
      'hoverRegistry.pickEntries',
      () => {
        for (const [object, metadata] of hoverRegistry.pickEntries) {
          pickingController.register(object, metadata);
        }
      }
    );

    searchController = runPhase(
      'searchController.create',
      'searchController',
      'SearchController',
      () => new SearchController({
        targets: hoverRegistry.searchTargets,
        focus: (result) => pickingController.select(result, -1, 'search')
      })
    );
    own(() => searchController.dispose());

    appListeners = runPhase(
      'listeners.create',
      'appListeners',
      'ListenerBag',
      () => new ListenerBag()
    );
    own(() => appListeners.dispose());
    runPhase('listeners.attach', 'appListeners', 'window/canvas', () => {
      appListeners.add(windowLike, 'resize', resize);
      appListeners.add(canvas, 'pointermove', (event) => {
        overlays.setProbeState({
          x: event.clientX,
          y: event.clientY,
          visible: true,
          hovering: Boolean(pickingController.hovered),
          dragging: cameraController.isInteracting,
          touching: event.pointerType === 'touch'
        });
      });
      appListeners.add(canvas, 'pointerleave', () =>
        overlays.setProbeState({
          visible: false,
          hovering: false,
          dragging: false
        })
      );
      appListeners.add(canvas, 'pointerdown', (event) =>
        overlays.setProbeState({
          x: event.clientX,
          y: event.clientY,
          visible: true,
          dragging: true,
          touching: event.pointerType === 'touch'
        })
      );
      for (const type of ['pointerup', 'pointercancel']) {
        appListeners.add(canvas, type, (event) =>
          overlays.setProbeState({
            x: event.clientX,
            y: event.clientY,
            visible: true,
            dragging: false,
            touching: false
          })
        );
      }
    });

    runPhase('controllers.attach', 'controllers', 'camera/picking', () => {
      cameraController.attach();
      pickingController.attach();
    });
    const unbindSearch = runPhase(
      'overlays.bindSearch',
      'searchInput',
      'overlays.bindSearch',
      () => overlays.bindSearch(search)
    );
    if (typeof unbindSearch === 'function') own(unbindSearch);
    own(() => overlays.dispose?.());

    const deterministic = new URLSearchParams(windowLike.location.search)
      .get('deterministic') === '1';
    let runtimeFailureHandled = false;
    const failRuntime = (error) => {
      if (runtimeFailureHandled || disposed) return;
      runtimeFailureHandled = true;
      const failure = serializeFailure(error, {
        phase: 'runtime',
        key: 'runtime',
        path: ''
      });
      assetFailures.push(failure);
      ready = false;
      windowLike.__UNIVERSE_READY__ = false;
      renderLoop.stop();
      overlays.showError(formatFailure(failure));
      releaseGraph();
    };
    const runRuntimePhase = (phase, key, path, operation) => {
      try {
        operation();
        return true;
      } catch (cause) {
        failRuntime(phaseError(phase, key, path, cause));
        return false;
      }
    };

    renderLoop = runPhase(
      'renderLoop.create',
      'renderLoop',
      'RenderLoop',
      () => new RenderLoop(
        (delta, now) => {
          if (!runRuntimePhase(
            'runtime.camera.update',
            'cameraController',
            'update',
            () => cameraController.update(delta)
          )) return;
          const date = deterministic ? FIXED_DATE : new Date();
          const particleNow = deterministic ? FIXED_PARTICLE_NOW : now;
          const sceneDelta = deterministic ? 0 : delta;
          if (!runRuntimePhase(
            'runtime.solarSystem.update',
            'solarSystem',
            'update',
            () => solarSystem.update(sceneDelta, particleNow, date)
          )) return;
          if (!runRuntimePhase(
            'runtime.deepSpace.update',
            'deepSpace',
            'update',
            () => deepSpace.update(sceneDelta, particleNow)
          )) return;
          if (!runRuntimePhase(
            'runtime.picking.update',
            'pickingController',
            'update',
            () => pickingController.update()
          )) return;
          const selected = pickingController.selected;
          const cameraState = cameraController.state;
          const mode = postFocusMode(selected, cameraState);
          runRuntimePhase(
            'runtime.postPipeline.focus',
            'postPipeline',
            'setFocusMode',
            () => postPipeline.setFocusMode(
              mode,
              selected
                ? focusDistanceForSelection(
                  selected,
                  cameraState.targetScaleLevel
                )
                : solarSystem.hero.surfaceFocusDistance
            )
          );
        },
        (now) => {
          if (!runRuntimePhase(
            'runtime.renderer.reset',
            'renderer',
            'info.reset',
            () => renderer.info.reset()
          )) return;
          if (!runRuntimePhase(
            'runtime.postPipeline.render',
            'postPipeline',
            'render',
            () => postPipeline.render()
          )) return;
          frames += 1;
          frameMetrics.recordSuccessfulFrame(now, renderer);
          if (!ready) {
            if (!runRuntimePhase(
              'runtime.overlays.completeLoading',
              'loadingScreen',
              'completeLoading',
              () => overlays.completeLoading()
            )) return;
            ready = true;
            windowLike.__UNIVERSE_READY__ = true;
          }
        },
        windowLike.requestAnimationFrame.bind(windowLike),
        windowLike.cancelAnimationFrame.bind(windowLike)
      )
    );

    runPhase('resize.initial', 'viewport', 'resize', resize);

    windowLike.searchUniverse = search;
    windowLike.updateUniverseVisibility = updateUniverseVisibility;
    windowLike.__universeDebug = legacyDebug;
    windowLike.__UNIVERSE_DEBUG__ = finalDebug;
    return app;
  } catch (error) {
    const failure = serializeFailure(error);
    assetFailures.push(failure);
    ready = false;
    windowLike.__UNIVERSE_READY__ = false;
    overlays.showError(formatFailure(failure));
    releaseGraph();
    error.assetFailures = assetFailures.map((item) => ({ ...item }));
    throw error;
  }
}
