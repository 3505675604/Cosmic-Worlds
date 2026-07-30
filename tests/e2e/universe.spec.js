import { expect, test } from '@playwright/test';

const isPreviewProject = (testInfo) =>
  testInfo.project.name === 'production-preview';
const developmentFailures = new WeakMap();

function collectPageFailures(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedResponses = [];
  const requestFailures = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) {
      failedResponses.push({ url: response.url(), status: response.status() });
    }
  });
  page.on('requestfailed', (request) => {
    requestFailures.push({
      url: request.url(),
      error: request.failure()?.errorText || 'request failed'
    });
  });
  return { consoleErrors, pageErrors, failedResponses, requestFailures };
}

async function openReadyUniverse(page) {
  await page.goto('/?deterministic=1');
  await page.waitForFunction(
    () => window.__UNIVERSE_READY__ === true,
    undefined,
    { timeout: 90_000 }
  );
}

async function installRafOwnershipProbe(page) {
  await page.addInitScript(() => {
    const nativeRequest = window.requestAnimationFrame.bind(window);
    const nativeCancel = window.cancelAnimationFrame.bind(window);
    const pending = new Set();
    window.__TEST_PENDING_RAF__ = () => pending.size;
    window.requestAnimationFrame = (callback) => {
      let id;
      id = nativeRequest((now) => {
        pending.delete(id);
        callback(now);
      });
      pending.add(id);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      pending.delete(id);
      nativeCancel(id);
    };
  });
}

test.describe('flagship development integration', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(isPreviewProject(testInfo), 'covered by dedicated production smoke');
    developmentFailures.set(page, collectPageFailures(page));
    await openReadyUniverse(page);
  });

  test('exposes 240-frame runtime metrics from successful renderer frames', async ({
    page
  }) => {
    await page.waitForFunction(
      () => window.__UNIVERSE_DEBUG__.snapshot().frameSamples.length === 240,
      undefined,
      { timeout: 90_000 }
    );
    const metrics = await page.evaluate(() => {
      const snapshot = window.__UNIVERSE_DEBUG__.snapshot();
      return {
        frameSamples: snapshot.frameSamples,
        medianFrameMs: snapshot.medianFrameMs,
        p95FrameMs: snapshot.p95FrameMs,
        drawCalls: snapshot.drawCalls,
        textures: snapshot.textures,
        geometries: snapshot.geometries,
        renderer: snapshot.renderer
      };
    });

    expect(metrics.frameSamples).toHaveLength(240);
    expect(metrics.frameSamples.every(
      (sample) => Number.isFinite(sample) && sample >= 0
    )).toBe(true);
    expect(metrics.medianFrameMs).toBeGreaterThan(0);
    expect(metrics.p95FrameMs).toBeGreaterThanOrEqual(metrics.medianFrameMs);
    expect(metrics.drawCalls).toBeGreaterThan(0);
    expect(metrics.textures).toBeGreaterThan(0);
    expect(metrics.geometries).toBeGreaterThan(0);
    expect(metrics.renderer.render.calls).toBe(metrics.drawCalls);
    expect(metrics.renderer.memory.textures).toBe(metrics.textures);
    expect(metrics.renderer.memory.geometries).toBe(metrics.geometries);
  });

  test('focuses and resets the same graph 30 times without resource growth', async ({
    page
  }) => {
    const failures = developmentFailures.get(page);
    const result = await page.evaluate(async () => {
      const nextFrame = () => new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      );
      const cycle = async () => {
        const matches = window.searchUniverse('Earth', true);
        if (!matches.some(({ id }) => id === 'planet:earth')) {
          throw new Error('Earth was not found through the public search path.');
        }
        await nextFrame();
        const focused = window.__UNIVERSE_DEBUG__.snapshot();
        window.__UNIVERSE_DEBUG__.resetView();
        await nextFrame();
        const reset = window.__UNIVERSE_DEBUG__.snapshot();
        return { focused, reset };
      };

      await cycle();
      const warm = window.__UNIVERSE_DEBUG__.snapshot();
      const cycles = [];
      for (let index = 0; index < 30; index += 1) cycles.push(await cycle());
      const runtimeResources = (snapshot) => ({
        textures: snapshot.textures,
        geometries: snapshot.geometries,
        listenerCount: snapshot.listenerCount,
        activeLoops: snapshot.activeLoops
      });
      return {
        warm,
        final: window.__UNIVERSE_DEBUG__.snapshot(),
        cycles: cycles.map(({ focused, reset }) => ({
          focusedId: focused.selectedId,
          resetId: reset.selectedId,
          resetSource: reset.selectedSource,
          resetHoveredId: reset.hoveredId,
          resetSearchMatchedIds: reset.searchMatchedIds,
          resetActiveKeys: reset.activeKeys,
          resetYaw: reset.camera.yaw,
          resetPitch: reset.camera.pitch,
          resetScaleLevel: reset.camera.scaleLevel,
          resetTarget: reset.camera.target,
          focusedResources: runtimeResources(focused),
          resetResources: runtimeResources(reset)
        }))
      };
    });

    expect(result.cycles).toHaveLength(30);
    const warmResources = {
      textures: result.warm.textures,
      geometries: result.warm.geometries,
      listenerCount: result.warm.listenerCount,
      activeLoops: 1
    };
    for (const cycle of result.cycles) {
      expect(cycle).toMatchObject({
        focusedId: 'planet:earth',
        resetId: '',
        resetSource: '',
        resetHoveredId: '',
        resetSearchMatchedIds: [],
        resetActiveKeys: [],
        resetYaw: 0.34,
        resetPitch: 0.12,
        resetScaleLevel: 42,
        resetTarget: { x: 0, y: 0, z: 0 }
      });
      expect(cycle.focusedResources).toEqual(warmResources);
      expect(cycle.resetResources).toEqual(warmResources);
    }
    expect(result.final.textures).toBe(result.warm.textures);
    expect(result.final.geometries).toBe(result.warm.geometries);
    expect(result.final.listenerCount).toBe(result.warm.listenerCount);
    expect(result.final.activeLoops).toBe(1);
    expect(result.warm.activeLoops).toBe(1);
    expect(failures).toEqual({
      consoleErrors: [],
      pageErrors: [],
      failedResponses: [],
      requestFailures: []
    });
  });

  test('boots every flagship system with semantic catalog counts', async ({ page }) => {
    const runtime = await page.evaluate(() => {
      const canvas = document.querySelector('#universeCanvas');
      const gl = canvas.getContext('webgl2');
      const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        snapshot: window.__UNIVERSE_DEBUG__.snapshot(),
        legacyDebugType: typeof window.__universeDebug,
        finalDebugType: typeof window.__UNIVERSE_DEBUG__,
        snapshotsEqual: JSON.stringify(window.__universeDebug.snapshot())
          === JSON.stringify(window.__UNIVERSE_DEBUG__.snapshot()),
        legacyMethods: ['snapshot', 'pinch', 'moveWithKeys', 'hoverAndClickSearch']
          .every((method) => typeof window.__universeDebug[method] === 'function'),
        renderer: rendererInfo
          ? gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)
          : gl.getParameter(gl.RENDERER)
      };
    });

    expect(runtime.snapshot).toMatchObject({
      ready: true,
      namedStars: 62,
      indexedObjects: 2510,
      starTiers: ['far', 'mid', 'near'],
      hasPostPipeline: true,
      assetFailures: []
    });
    expect(runtime.legacyDebugType).toBe('object');
    expect(runtime.finalDebugType).toBe('object');
    expect(runtime.snapshotsEqual).toBe(true);
    expect(runtime.legacyMethods).toBe(true);
    expect(runtime.renderer).toContain('D3D11');
    expect(runtime.renderer).not.toContain('SwiftShader');
    expect(runtime.snapshot.listenerCount).toBeGreaterThan(0);
    expect(runtime.snapshot.activeLoops).toBe(1);
  });

  test('routes focused search through the single synchronous selection action', async ({ page }) => {
    const result = await page.evaluate(() => {
      const matches = window.searchUniverse('NGC 1840', true);
      return {
        count: matches.length,
        selected: window.__UNIVERSE_DEBUG__.snapshot().selectedId,
        source: window.__UNIVERSE_DEBUG__.snapshot().selectedSource
      };
    });

    expect(result).toEqual({
      count: 1,
      selected: 'ngc:1840',
      source: 'search'
    });
  });

  test('handles drag, wheel, and hover without page, console, or response errors', async ({ page }) => {
    const failures = developmentFailures.get(page);
    await page.reload();
    await page.waitForFunction(
      () => window.__UNIVERSE_READY__ === true,
      undefined,
      { timeout: 90_000 }
    );
    const canvas = page.locator('#universeCanvas');
    expect(await page.evaluate(() => {
      const hit = document.elementFromPoint(720, 450);
      return hit?.id || hit?.closest?.('[id]')?.id || '';
    })).toBe('universeCanvas');
    const beforeInteraction = await page.evaluate(
      () => window.__UNIVERSE_DEBUG__.snapshot()
    );
    const interactionMs = {};
    let started = Date.now();
    await canvas.hover({ position: { x: 700, y: 420 } });
    interactionMs.hover = Date.now() - started;
    started = Date.now();
    await page.mouse.down();
    await page.mouse.move(850, 510, { steps: 12 });
    await page.mouse.up();
    interactionMs.drag = Date.now() - started;
    started = Date.now();
    await page.mouse.wheel(0, -800);
    interactionMs.wheel = Date.now() - started;
    await page.evaluate(() => window.__universeDebug.pinch(320, 520));
    await page.waitForTimeout(800);
    const afterInteraction = await page.evaluate(
      () => window.__UNIVERSE_DEBUG__.snapshot()
    );

    for (const duration of Object.values(interactionMs)) {
      expect(duration).toBeLessThan(5_000);
    }
    expect(afterInteraction.desiredYaw).not.toBe(beforeInteraction.desiredYaw);
    expect(afterInteraction.targetScaleLevel)
      .not.toBe(beforeInteraction.targetScaleLevel);
    expect(failures).toEqual({
      consoleErrors: [],
      pageErrors: [],
      failedResponses: [],
      requestFailures: []
    });
  });

  test('derives active keys, hover, and the selected record from live controllers', async ({
    page
  }) => {
    const state = await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        bubbles: true,
        key: 'w',
        code: 'KeyW'
      }));
      const activeKeys = window.__universeDebug.snapshot().activeKeys;
      window.dispatchEvent(new KeyboardEvent('keyup', {
        bubbles: true,
        key: 'w',
        code: 'KeyW'
      }));
      const clicked = window.__universeDebug.hoverAndClickSearch('Sirius');
      document.querySelector('#universeCanvas').dispatchEvent(
        new PointerEvent('pointerleave', { bubbles: true })
      );
      const afterLeave = window.__universeDebug.snapshot();
      return {
        activeKeys,
        afterKeyUp: afterLeave.activeKeys,
        clickedHoveredId: clicked.hoveredId,
        clickedSelectedId: clicked.selectedId,
        afterLeaveHoveredId: afterLeave.hoveredId,
        afterLeaveSelectedId: afterLeave.selectedId,
        source: afterLeave.selectedSource
      };
    });

    expect(state).toEqual({
      activeKeys: ['KeyW'],
      afterKeyUp: [],
      clickedHoveredId: 'star:sirius',
      clickedSelectedId: 'star:sirius',
      afterLeaveHoveredId: '',
      afterLeaveSelectedId: 'star:sirius',
      source: 'debug'
    });
  });

  test('restarts the same graph without multiplying listeners or RAF ownership', async ({ page }) => {
    const counts = await page.evaluate(async () => {
      const before = {
        listeners: window.__UNIVERSE_DEBUG__.listenerCount(),
        loops: window.__UNIVERSE_DEBUG__.activeLoopCount(),
        frames: window.__UNIVERSE_DEBUG__.snapshot().frames
      };
      await window.__UNIVERSE_DEBUG__.restart();
      await new Promise((resolve) => requestAnimationFrame(() =>
        requestAnimationFrame(resolve)
      ));
      const after = {
        listeners: window.__UNIVERSE_DEBUG__.listenerCount(),
        loops: window.__UNIVERSE_DEBUG__.activeLoopCount(),
        frames: window.__UNIVERSE_DEBUG__.snapshot().frames
      };
      return { before, after };
    });

    expect(counts.after.listeners).toBe(counts.before.listeners);
    expect(counts.before.loops).toBe(1);
    expect(counts.after.loops).toBe(1);
    expect(counts.after.frames).toBeGreaterThan(counts.before.frames);
  });
});

test.describe('flagship development failure states', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(isPreviewProject(testInfo), 'development failure injection only');
    await installRafOwnershipProbe(page);
  });

  test('shows the exact failed critical asset and leaves no live universe', async ({
    page
  }) => {
    await page.route('**/earth_day_4k.webp', (route) => route.abort('failed'));
    await page.goto('/');
    const loading = page.locator('#loadingScreen');
    await expect(loading).toBeVisible();
    await expect(loading).toContainText('资源加载失败');
    await expect(loading).toContainText('earthDay');
    await expect(loading).toContainText('earth_day_4k.webp');
    expect(await page.evaluate(() => ({
      ready: window.__UNIVERSE_READY__,
      debug: typeof window.__UNIVERSE_DEBUG__,
      pendingRaf: window.__TEST_PENDING_RAF__()
    }))).toEqual({
      ready: false,
      debug: 'undefined',
      pendingRaf: 0
    });
  });

  test('shows the WebGL2 requirement and never starts a black RAF loop', async ({
    page
  }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function getContext(type, options) {
        if (type === 'webgl2') return null;
        return original.call(this, type, options);
      };
    });
    await page.goto('/');
    const loading = page.locator('#loadingScreen');
    await expect(loading).toBeVisible();
    await expect(loading).toContainText(
      '此体验需要支持 WebGL2 的独立显卡与现代浏览器。'
    );
    expect(await page.evaluate(() => ({
      ready: window.__UNIVERSE_READY__,
      debug: typeof window.__UNIVERSE_DEBUG__,
      pendingRaf: window.__TEST_PENDING_RAF__()
    }))).toEqual({
      ready: false,
      debug: 'undefined',
      pendingRaf: 0
    });
  });
});

test.describe('production-preview smoke', () => {
  test('serves copied assets same-origin and reaches first-frame readiness', async ({
    page
  }, testInfo) => {
    test.skip(!isPreviewProject(testInfo), 'dedicated production-preview project');
    const failures = collectPageFailures(page);
    await openReadyUniverse(page);
    const checked = await page.evaluate(async () => {
      const paths = [
        '/assets/source-manifest.json',
        '/assets/space/milkyway_2020_8k.webp',
        '/assets/textures/earth/earth_day_4k.webp'
      ];
      return Promise.all(paths.map(async (path) => {
        const response = await fetch(path);
        return {
          path,
          url: response.url,
          status: response.status,
          ok: response.ok
        };
      }));
    });
    const publicDebug = await page.evaluate(() => {
      const gl = document.querySelector('#universeCanvas').getContext('webgl2');
      const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        legacyType: typeof window.__universeDebug,
        finalType: typeof window.__UNIVERSE_DEBUG__,
        legacyMethods: ['snapshot', 'pinch', 'moveWithKeys', 'hoverAndClickSearch']
          .every((method) => typeof window.__universeDebug?.[method] === 'function'),
        snapshotsEqual: JSON.stringify(window.__universeDebug?.snapshot())
          === JSON.stringify(window.__UNIVERSE_DEBUG__?.snapshot()),
        renderer: rendererInfo
          ? gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)
          : gl.getParameter(gl.RENDERER)
      };
    });

    expect(checked.map(({ path, status, ok }) => ({ path, status, ok }))).toEqual([
      { path: '/assets/source-manifest.json', status: 200, ok: true },
      { path: '/assets/space/milkyway_2020_8k.webp', status: 200, ok: true },
      { path: '/assets/textures/earth/earth_day_4k.webp', status: 200, ok: true }
    ]);
    for (const result of checked) {
      expect(new URL(result.url).origin).toBe('http://127.0.0.1:4174');
    }
    expect(await page.evaluate(() => window.__UNIVERSE_READY__)).toBe(true);
    expect(publicDebug).toMatchObject({
      legacyType: 'object',
      finalType: 'object',
      legacyMethods: true,
      snapshotsEqual: true
    });
    expect(publicDebug.renderer).toContain('D3D11');
    expect(publicDebug.renderer).not.toContain('SwiftShader');
    expect(failures).toEqual({
      consoleErrors: [],
      pageErrors: [],
      failedResponses: [],
      requestFailures: []
    });
  });
});
