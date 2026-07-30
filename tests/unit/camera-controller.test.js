import { describe, expect, it, vi } from 'vitest';
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Object3D,
  PerspectiveCamera,
  Points,
  PointsMaterial
} from 'three';
import {
  CameraController,
  createCameraState,
  reduceWheelZoom
} from '../../src/interaction/camera-controller.js';
import { scaleLevelToDistance } from '../../src/lib/math.js';

function eventTarget() {
  const listeners = new Map();
  return {
    addEventListener: vi.fn((type, listener) => {
      const bucket = listeners.get(type) || new Set();
      bucket.add(listener);
      listeners.set(type, bucket);
    }),
    removeEventListener: vi.fn((type, listener) => listeners.get(type)?.delete(listener)),
    setPointerCapture: vi.fn(),
    releasePointerCapture: vi.fn(),
    dispatch(type, event) {
      for (const listener of [...(listeners.get(type) || [])]) listener(event);
    }
  };
}

describe('camera state reducers', () => {
  it('starts from the exact hero camera state', () => {
    expect(createCameraState()).toMatchObject({ yaw: 0.34, pitch: 0.12, targetScaleLevel: 42 });
  });

  it('clamps continuous wheel zoom without mutating the previous state', () => {
    const initial = createCameraState();
    const zoomedIn = reduceWheelZoom(initial, -100000);
    const zoomedOut = reduceWheelZoom(initial, 100000);

    expect(initial.targetScaleLevel).toBe(42);
    expect(zoomedIn.targetScaleLevel).toBeGreaterThanOrEqual(0.01);
    expect(zoomedOut.targetScaleLevel).toBeLessThanOrEqual(1000);
    expect(zoomedIn).not.toBe(initial);
  });
});

describe('CameraController gestures', () => {
  it('suppresses exactly one click after a drag but preserves ordinary taps', () => {
    const canvas = eventTarget();
    const controller = new CameraController({
      camera: new PerspectiveCamera(), canvas, config: { eventTarget: eventTarget() }
    });
    controller.attach();
    controller.attach();

    canvas.dispatch('pointerdown', { pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10 });
    canvas.dispatch('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 30, clientY: 10 });
    canvas.dispatch('pointerup', { pointerId: 1, pointerType: 'mouse' });
    expect(controller.consumeClickSuppression()).toBe(true);
    expect(controller.consumeClickSuppression()).toBe(false);

    canvas.dispatch('pointerdown', { pointerId: 2, pointerType: 'mouse', clientX: 10, clientY: 10 });
    canvas.dispatch('pointerup', { pointerId: 2, pointerType: 'mouse' });
    expect(controller.consumeClickSuppression()).toBe(false);
    expect(canvas.addEventListener.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1);
  });

  it('suppresses the trailing click after a two-pointer pinch', () => {
    const canvas = eventTarget();
    const controller = new CameraController({
      camera: new PerspectiveCamera(), canvas, config: { eventTarget: eventTarget() }
    });
    controller.attach();

    canvas.dispatch('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 });
    canvas.dispatch('pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 100, clientY: 0 });
    canvas.dispatch('pointermove', { pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 0 });
    canvas.dispatch('pointerup', { pointerId: 2, pointerType: 'touch' });

    expect(controller.consumeClickSuppression()).toBe(true);
  });

  it('clears a cancelled gesture so the next ordinary tap is not swallowed', () => {
    const canvas = eventTarget();
    const controller = new CameraController({
      camera: new PerspectiveCamera(), canvas, config: { eventTarget: eventTarget() }
    });
    controller.attach();

    canvas.dispatch('pointerdown', { pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 0 });
    canvas.dispatch('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 30, clientY: 0 });
    canvas.dispatch('pointercancel', { pointerId: 1, pointerType: 'mouse' });
    canvas.dispatch('pointerdown', { pointerId: 2, pointerType: 'mouse', clientX: 4, clientY: 4 });
    canvas.dispatch('pointerup', { pointerId: 2, pointerType: 'mouse' });

    expect(controller.consumeClickSuppression()).toBe(false);
  });

  it('moves A left of camera-right and ignores movement keys while typing', () => {
    const canvas = eventTarget();
    const keyboard = eventTarget();
    const camera = new PerspectiveCamera();
    const controller = new CameraController({ camera, canvas, config: { eventTarget: keyboard } });
    controller.attach();
    const right = camera.getWorldDirection(camera.up.clone()).cross(camera.up).normalize();

    keyboard.dispatch('keydown', { key: 'a', code: 'KeyA', target: { tagName: 'DIV' } });
    expect(controller.activeKeys).toEqual(['KeyA']);
    controller.update(0.1);
    const moved = controller.state.desiredTarget;
    expect(moved.x * right.x + moved.z * right.z).toBeLessThan(0);

    keyboard.dispatch('keyup', { code: 'KeyA' });
    expect(controller.activeKeys).toEqual([]);
    keyboard.dispatch('keydown', { key: 'w', code: 'KeyW', target: { tagName: 'INPUT' } });
    expect(controller.activeKeys).toEqual([]);
    const before = controller.state.desiredTarget;
    controller.update(0.1);
    expect(controller.state.desiredTarget).toEqual(before);
  });

  it('increments revision only while controller or camera state actually changes', () => {
    const canvas = eventTarget();
    const controller = new CameraController({
      camera: new PerspectiveCamera(), canvas, config: { eventTarget: eventTarget() }
    });
    controller.attach();
    const initialRevision = controller.revision;

    controller.update(1 / 60);
    controller.update(1 / 60);
    expect(controller.revision).toBe(initialRevision);

    canvas.dispatch('pointerdown', { pointerId: 3, pointerType: 'mouse', clientX: 0, clientY: 0 });
    canvas.dispatch('pointermove', { pointerId: 3, pointerType: 'mouse', clientX: 20, clientY: 0 });
    canvas.dispatch('pointerup', { pointerId: 3, pointerType: 'mouse' });
    const afterInput = controller.revision;
    expect(afterInput).toBeGreaterThan(initialRevision);

    controller.update(1 / 60);
    expect(controller.revision).toBeGreaterThan(afterInput);
  });

  it('frames an explicit visual radius by FOV using the exact inverse distance mapping', () => {
    const camera = new PerspectiveCamera(60, 1, 0.1, 10000);
    const controller = new CameraController({
      camera, canvas: eventTarget(), config: { eventTarget: eventTarget() }
    });
    const parent = new Group();
    parent.position.set(120, -30, 8);
    const earth = new Object3D();
    earth.position.set(5, 7, -4);
    earth.userData.visualRadius = 100;
    parent.add(earth);

    controller.focus(earth);

    const expectedDistance = 100 / Math.tan(Math.PI / 6);
    expect(scaleLevelToDistance(controller.state.targetScaleLevel)).toBeCloseTo(expectedDistance, 8);
    expect(controller.state.desiredTarget).toEqual({ x: 125, y: -23, z: 4 });
    expect(controller.state.targetScaleLevel).toBeGreaterThan(0.01);
  });

  it('keeps the multiscale fallback for named Points without a visual radius', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([3, 4, 5], 3));
    const points = new Points(geometry, new PointsMaterial());
    const parent = new Group();
    parent.position.set(10, 20, 30);
    parent.add(points);
    const controller = new CameraController({
      camera: new PerspectiveCamera(), canvas: eventTarget(), config: { eventTarget: eventTarget() }
    });

    controller.focus(points, 0);

    expect(controller.state.targetScaleLevel).toBeCloseTo(42 * 0.18, 12);
    expect(controller.state.desiredTarget).toEqual({ x: 13, y: 24, z: 35 });
    expect(scaleLevelToDistance(controller.state.targetScaleLevel)).toBeGreaterThan(16);
    geometry.dispose();
    points.material.dispose();
  });

  it('restores the exact hero pose and target after focus and navigation', () => {
    const camera = new PerspectiveCamera();
    const controller = new CameraController({
      camera, canvas: eventTarget(), config: { eventTarget: eventTarget() }
    });
    const target = new Object3D();
    target.position.set(120, -40, 300);
    target.userData.visualRadius = 20;
    controller.focus(target);
    controller.update(1);

    controller.reset({
      yaw: 0.34,
      pitch: 0.12,
      scaleLevel: 42,
      target: { x: 0, y: 0, z: 0 }
    });

    expect(controller.state).toEqual({
      yaw: 0.34,
      desiredYaw: 0.34,
      pitch: 0.12,
      desiredPitch: 0.12,
      scaleLevel: 42,
      targetScaleLevel: 42,
      target: { x: 0, y: 0, z: 0 },
      desiredTarget: { x: 0, y: 0, z: 0 }
    });
    expect(camera.position.length()).toBeCloseTo(scaleLevelToDistance(42), 8);
  });

  it('reports listener and interaction lifecycle and makes disposal terminal', () => {
    const canvas = eventTarget();
    const keyboard = eventTarget();
    const camera = new PerspectiveCamera();
    const projection = vi.spyOn(camera, 'updateProjectionMatrix');
    const controller = new CameraController({
      camera, canvas, config: { eventTarget: keyboard }
    });
    controller.attach();
    controller.attach();
    expect(controller.listenerCount).toBe(7);

    canvas.dispatch('pointerdown', { pointerId: 9, pointerType: 'touch', clientX: 0, clientY: 0 });
    canvas.dispatch('pointerdown', { pointerId: 10, pointerType: 'touch', clientX: 100, clientY: 0 });
    canvas.dispatch('pointermove', { pointerId: 10, pointerType: 'touch', clientX: 130, clientY: 0 });
    expect(controller.isInteracting).toBe(true);
    const before = controller.state;
    const revision = controller.revision;

    controller.dispose();
    controller.dispose();
    controller.update(1);
    controller.focus(new Object3D());
    controller.zoomByWheel(100);
    controller.resize(300, 100);

    expect(controller.listenerCount).toBe(0);
    expect(controller.isInteracting).toBe(false);
    expect(controller.consumeClickSuppression()).toBe(false);
    expect(controller.state).toEqual(before);
    expect(controller.revision).toBe(revision);
    expect(projection).not.toHaveBeenCalled();
    expect(canvas.releasePointerCapture).toHaveBeenCalledWith(9);
    expect(canvas.releasePointerCapture).toHaveBeenCalledWith(10);
    expect(canvas.removeEventListener).toHaveBeenCalledTimes(5);
    expect(keyboard.removeEventListener).toHaveBeenCalledTimes(2);
  });
});
