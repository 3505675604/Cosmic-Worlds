import { describe, expect, it, vi } from 'vitest';
import * as renderLoopModule from '../../src/core/render-loop.js';
import { RenderLoop } from '../../src/core/render-loop.js';

describe('FrameMetrics', () => {
  it('defines empty median and p95 values without inventing a frame interval', () => {
    expect(renderLoopModule.FrameMetrics).toBeTypeOf('function');
    const metrics = new renderLoopModule.FrameMetrics();

    expect(metrics.snapshot()).toEqual({
      frameSamples: [],
      medianFrameMs: 0,
      p95FrameMs: 0,
      drawCalls: 0,
      textures: 0,
      geometries: 0
    });
  });

  it('uses real RAF timestamps for median and nearest-rank p95', () => {
    const metrics = new renderLoopModule.FrameMetrics();
    const renderer = {
      info: {
        render: { calls: 17 },
        memory: { textures: 12, geometries: 9 }
      }
    };

    for (const now of [100, 110, 130, 160, 200]) {
      metrics.recordSuccessfulFrame(now, renderer);
    }

    expect(metrics.snapshot()).toEqual({
      frameSamples: [10, 20, 30, 40],
      medianFrameMs: 25,
      p95FrameMs: 40,
      drawCalls: 17,
      textures: 12,
      geometries: 9
    });
  });

  it('keeps only the latest 240 intervals and resets timestamps and resources', () => {
    const metrics = new renderLoopModule.FrameMetrics();
    const renderer = {
      info: {
        render: { calls: 2 },
        memory: { textures: 3, geometries: 4 }
      }
    };

    for (let now = 0; now <= 250; now += 1) {
      metrics.recordSuccessfulFrame(now, renderer);
    }
    const full = metrics.snapshot();
    expect(full.frameSamples).toHaveLength(240);
    expect(full.frameSamples).toEqual(new Array(240).fill(1));

    metrics.reset();
    expect(metrics.snapshot()).toEqual({
      frameSamples: [],
      medianFrameMs: 0,
      p95FrameMs: 0,
      drawCalls: 0,
      textures: 0,
      geometries: 0
    });
    metrics.recordSuccessfulFrame(1_000, renderer);
    expect(metrics.snapshot().frameSamples).toEqual([]);
  });

  it('disconnects a stop/restart pause without discarding the rolling window', () => {
    const metrics = new renderLoopModule.FrameMetrics();
    const renderer = {
      info: {
        render: { calls: 2 },
        memory: { textures: 3, geometries: 4 }
      }
    };

    metrics.recordSuccessfulFrame(100, renderer);
    metrics.recordSuccessfulFrame(116, renderer);
    metrics.markDiscontinuity();
    metrics.recordSuccessfulFrame(10_000, renderer);
    metrics.recordSuccessfulFrame(10_017, renderer);

    expect(metrics.snapshot().frameSamples).toEqual([16, 17]);
  });
});

it('owns exactly one frame request and cancels it', () => {
  const requestFrame = vi.fn(() => 91);
  const cancelFrame = vi.fn();
  const loop = new RenderLoop(vi.fn(), vi.fn(), requestFrame, cancelFrame);
  loop.start();
  loop.start();
  expect(requestFrame).toHaveBeenCalledTimes(1);
  expect(loop.pendingFrameCount).toBe(1);
  loop.stop();
  expect(cancelFrame).toHaveBeenCalledWith(91);
  expect(loop.running).toBe(false);
  expect(loop.pendingFrameCount).toBe(0);
});

it('clamps elapsed time and updates before rendering every frame', () => {
  const callbacks = [];
  const update = vi.fn();
  const render = vi.fn();
  const loop = new RenderLoop(
    update,
    render,
    (callback) => {
      callbacks.push(callback);
      return callbacks.length;
    },
    vi.fn()
  );

  loop.start();
  callbacks[0](1000);
  callbacks[1](2000);

  expect(update).toHaveBeenNthCalledWith(1, 0, 1000);
  expect(update).toHaveBeenNthCalledWith(2, 0.05, 2000);
  expect(render).toHaveBeenNthCalledWith(1, 1000);
  expect(render).toHaveBeenNthCalledWith(2, 2000);
  expect(update.mock.invocationCallOrder[1]).toBeLessThan(render.mock.invocationCallOrder[1]);
});

it('keeps one pending frame when update restarts the loop', () => {
  const callbacks = [];
  const requestFrame = vi.fn((callback) => {
    callbacks.push(callback);
    return callbacks.length;
  });
  let loop;
  const update = vi.fn(() => {
    loop.stop();
    loop.start();
  });
  loop = new RenderLoop(update, vi.fn(), requestFrame, vi.fn());

  loop.start();
  callbacks[0](1000);

  expect(requestFrame).toHaveBeenCalledTimes(2);
  expect(callbacks).toHaveLength(2);
  expect(loop.pendingFrameCount).toBe(1);
});

it('does not render or schedule again when update stops after a handled failure', () => {
  const callbacks = [];
  let loop;
  const render = vi.fn();
  const requestFrame = vi.fn((callback) => {
    callbacks.push(callback);
    return callbacks.length;
  });
  loop = new RenderLoop(
    () => loop.stop(),
    render,
    requestFrame,
    vi.fn()
  );

  loop.start();
  callbacks[0](1000);

  expect(loop.running).toBe(false);
  expect(render).not.toHaveBeenCalled();
  expect(requestFrame).toHaveBeenCalledTimes(1);
});
