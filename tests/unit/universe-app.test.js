import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FLAGSHIP_QUALITY } from '../../src/config/quality.js';
import {
  createUniverseApp,
  focusDistanceForSelection,
  HERO_SHOT,
  postFocusMode
} from '../../src/core/universe-app.js';
import { scaleLevelToDistance } from '../../src/lib/math.js';

const createRenderer = vi.hoisted(() => vi.fn());
const appConstruction = vi.hoisted(() => ({
  listenerConstructCount: 0,
  failListenerOn: 0,
  failRenderLoop: false
}));

it('keeps the hero key light camera-facing enough to reveal surface detail', () => {
  const cameraToTarget = {
    x: Math.sin(HERO_SHOT.yaw) * Math.cos(HERO_SHOT.pitch),
    y: Math.sin(HERO_SHOT.pitch),
    z: Math.cos(HERO_SHOT.yaw) * Math.cos(HERO_SHOT.pitch)
  };
  const key = HERO_SHOT.keyLightDirection;
  const keyLength = Math.hypot(...key);
  const alignment = (
    cameraToTarget.x * key[0]
    + cameraToTarget.y * key[1]
    + cameraToTarget.z * key[2]
  ) / keyLength;

  expect(alignment).toBeGreaterThanOrEqual(0.72);
  expect(alignment).toBeLessThanOrEqual(0.82);
});

it('focuses selected celestial surfaces and falls back to point centers', () => {
  const targetScaleLevel = 42;
  const centerDistance = scaleLevelToDistance(targetScaleLevel);
  const celestial = { object: { userData: { visualRadius: 128 } } };
  const point = { object: { userData: {} } };

  expect(focusDistanceForSelection(celestial, targetScaleLevel))
    .toBeCloseTo(centerDistance - 128, 12);
  expect(focusDistanceForSelection(point, targetScaleLevel))
    .toBeCloseTo(centerDistance, 12);
  expect(focusDistanceForSelection({
    object: { userData: { visualRadius: centerDistance * 2 } }
  }, targetScaleLevel)).toBe(1);
});

it('uses hero depth only at the exact reset pose and disables it in free flight', () => {
  const heroState = {
    desiredYaw: HERO_SHOT.yaw,
    desiredPitch: HERO_SHOT.pitch,
    targetScaleLevel: HERO_SHOT.scaleLevel,
    desiredTarget: { x: 0, y: 0, z: 0 }
  };

  expect(postFocusMode(null, heroState)).toBe('hero');
  expect(postFocusMode({ object: {} }, heroState)).toBe('focused');
  expect(postFocusMode(null, {
    ...heroState,
    desiredYaw: heroState.desiredYaw + 0.01
  })).toBe('free');
});

vi.mock('../../src/core/create-renderer.js', () => ({ createRenderer }));
vi.mock('../../src/interaction/listener-bag.js', () => ({
  ListenerBag: class ListenerBag {
    constructor() {
      appConstruction.listenerConstructCount += 1;
      if (
        appConstruction.failListenerOn === appConstruction.listenerConstructCount
      ) {
        throw new Error('listener bag exploded');
      }
      this.entries = [];
    }

    get size() {
      return this.entries.length;
    }

    add(target, type, listener, options) {
      target?.addEventListener?.(type, listener, options);
      const entry = { target, type, listener, options };
      this.entries.push(entry);
      return () => {
        const index = this.entries.indexOf(entry);
        if (index >= 0) this.entries.splice(index, 1);
        target?.removeEventListener?.(type, listener, options);
      };
    }

    dispose() {
      for (const { target, type, listener, options } of this.entries.splice(0)) {
        target?.removeEventListener?.(type, listener, options);
      }
    }
  }
}));
vi.mock('../../src/core/render-loop.js', () => ({
  FrameMetrics: class FrameMetrics {
    markDiscontinuity() {}
    recordSuccessfulFrame() {}
    reset() {}
    snapshot() {
      return {
        frameSamples: [],
        medianFrameMs: 0,
        p95FrameMs: 0,
        drawCalls: 0,
        textures: 0,
        geometries: 0
      };
    }
  },
  RenderLoop: class RenderLoop {
    constructor() {
      if (appConstruction.failRenderLoop) {
        throw new Error('render loop exploded');
      }
      this.pendingFrameCount = 0;
      this.running = false;
    }

    start() { this.running = true; }
    stop() { this.running = false; }
  }
}));
vi.mock('../../src/space/create-solar-system.js', () => ({
  createSolarSystem: vi.fn(() => ({
    hero: { distance: 2018.7254453550374 },
    update: vi.fn(),
    dispose: vi.fn()
  }))
}));
vi.mock('../../src/space/create-deep-space.js', async () => {
  const { Group } = await vi.importActual('three');
  return {
    createDeepSpace: vi.fn(() => ({
      group: new Group(),
      setDepthContext: vi.fn(),
      resize: vi.fn(),
      update: vi.fn(),
      dispose: vi.fn()
    }))
  };
});
vi.mock('../../src/post/create-post-pipeline.js', () => ({
  createPostPipeline: vi.fn(() => ({
    setFocusMode: vi.fn(),
    resize: vi.fn(),
    render: vi.fn(),
    dispose: vi.fn()
  }))
}));

const OVERLAY_METHODS = [
  'setLoadingProgress',
  'completeLoading',
  'showError',
  'showHover',
  'hideHover',
  'setProbeState',
  'toggleUi',
  'bindSearch'
];

function createOverlays() {
  return {
    ...Object.fromEntries(OVERLAY_METHODS.map((method) => [method, vi.fn()])),
    assertReady: vi.fn(),
    dispose: vi.fn(),
    listenerCount: 0
  };
}

function createWindow(fetchImpl = vi.fn()) {
  return {
    fetch: fetchImpl,
    location: { search: '' },
    devicePixelRatio: 1,
    innerWidth: 800,
    innerHeight: 450,
    requestAnimationFrame: vi.fn(() => 91),
    cancelAnimationFrame: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    KeyboardEvent: class KeyboardEvent {
      constructor(type, init) {
        Object.assign(this, init, { type });
      }
    }
  };
}

function createCanvas(windowLike) {
  return {
    id: 'universeCanvas',
    ownerDocument: { defaultView: windowLike },
    clientWidth: 800,
    clientHeight: 450,
    getContext: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  };
}

function validQuality() {
  return {
    ...FLAGSHIP_QUALITY,
    sphereSegments: [...FLAGSHIP_QUALITY.sphereSegments],
    bloom: { ...FLAGSHIP_QUALITY.bloom },
    depthOfField: { ...FLAGSHIP_QUALITY.depthOfField },
    particles: { ...FLAGSHIP_QUALITY.particles }
  };
}

function rendererBundle() {
  return {
    renderer: {
      info: {
        autoReset: true,
        memory: {},
        render: {}
      },
      setClearColor: vi.fn(),
      dispose: vi.fn()
    },
    capabilities: { maxAnisotropy: 8 }
  };
}

describe('UniverseApp preflight and failure attribution', () => {
  beforeEach(() => {
    createRenderer.mockReset();
    createRenderer.mockReturnValue(rendererBundle());
    appConstruction.listenerConstructCount = 0;
    appConstruction.failListenerOn = 0;
    appConstruction.failRenderLoop = false;
  });

  it('validates required DOM and every nested quality value before GPU allocation', async () => {
    const windowLike = createWindow();
    const canvas = createCanvas(windowLike);
    const missingDom = createOverlays();
    missingDom.assertReady.mockImplementation(() => {
      throw new TypeError('Missing required universe DOM nodes: hoverPlace');
    });

    await expect(createUniverseApp({
      canvas,
      overlays: missingDom,
      quality: validQuality()
    })).rejects.toThrow('Missing required universe DOM nodes: hoverPlace');
    expect(createRenderer).not.toHaveBeenCalled();

    for (const [field, value] of [
      ['threshold', Number.NaN],
      ['threshold', 0],
      ['strength', 0.7],
      ['radius', 0.751]
    ]) {
      const invalidQuality = validQuality();
      invalidQuality.bloom[field] = value;
      await expect(createUniverseApp({
        canvas,
        overlays: createOverlays(),
        quality: invalidQuality
      })).rejects.toThrow(`quality.bloom.${field}`);
    }
    expect(createRenderer).not.toHaveBeenCalled();
  });

  it.each([
    {
      label: 'fetch',
      expectedPhase: 'sourceManifest.fetch',
      fetchImpl: vi.fn(async () => {
        throw new Error('network offline');
      }),
      expectedCause: 'network offline'
    },
    {
      label: 'parse',
      expectedPhase: 'sourceManifest.parse',
      fetchImpl: vi.fn(async () => ({
        ok: true,
        json: async () => {
          throw new SyntaxError('invalid JSON');
        }
      })),
      expectedCause: 'invalid JSON'
    }
  ])('attributes source-manifest $label failures exactly once', async ({
    expectedPhase,
    fetchImpl,
    expectedCause
  }) => {
    const windowLike = createWindow(fetchImpl);
    const overlays = createOverlays();
    let thrown;

    try {
      await createUniverseApp({
        canvas: createCanvas(windowLike),
        overlays,
        quality: validQuality()
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown.assetFailures).toEqual([{
      phase: expectedPhase,
      key: 'sourceManifest',
      path: 'assets/source-manifest.json',
      cause: expectedCause,
      error: expectedCause
    }]);
    expect(overlays.showError).toHaveBeenCalledTimes(1);
    expect(overlays.showError).toHaveBeenCalledWith(
      expect.stringContaining(
        `${expectedPhase}: sourceManifest: assets/source-manifest.json`
      )
    );
  });

  it.each([
    {
      label: 'listener container',
      fail() {
        appConstruction.failListenerOn = 3;
      },
      expected: {
        phase: 'listeners.create',
        key: 'appListeners',
        path: 'ListenerBag',
        cause: 'listener bag exploded',
        error: 'listener bag exploded'
      }
    },
    {
      label: 'render loop',
      fail() {
        appConstruction.failRenderLoop = true;
      },
      expected: {
        phase: 'renderLoop.create',
        key: 'renderLoop',
        path: 'RenderLoop',
        cause: 'render loop exploded',
        error: 'render loop exploded'
      }
    }
  ])('attributes $label construction failures to their exact module', async ({
    fail,
    expected
  }) => {
    const windowLike = createWindow(vi.fn(async () => ({
      ok: true,
      json: async () => ({})
    })));
    const overlays = createOverlays();
    fail();
    let thrown;

    try {
      await createUniverseApp({
        canvas: createCanvas(windowLike),
        overlays,
        quality: validQuality()
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown.assetFailures).toEqual([expected]);
    expect(overlays.showError).toHaveBeenCalledTimes(1);
    expect(overlays.showError).toHaveBeenCalledWith(
      expect.stringContaining(
        `${expected.phase}: ${expected.key}: ${expected.path}`
      )
    );
  });
});
