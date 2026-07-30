import { describe, expect, it, vi } from 'vitest';
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  SphereGeometry,
  Vector3
} from 'three';
import { CameraController } from '../../src/interaction/camera-controller.js';
import { PickingController } from '../../src/interaction/picking-controller.js';

function canvasTarget() {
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
    getBoundingClientRect: () => ({ left: 100, top: 50, width: 200, height: 100 }),
    dispatch(type, event) {
      for (const listener of [...(listeners.get(type) || [])]) listener(event);
    }
  };
}

function keyboardTarget() {
  return {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  };
}

function hitMesh(id = 'planet:test', distance = 1) {
  const mesh = new Mesh(new SphereGeometry(1), new MeshBasicMaterial());
  mesh.userData = { id, hoverInfo: { id, title: id } };
  mesh.raycast = vi.fn((_raycaster, hits) => {
    hits.push({ distance, object: mesh, point: new Vector3() });
  });
  return mesh;
}

describe('PickingController', () => {
  it('uses canvas-offset NDC and click/search share the selected identity path', () => {
    const canvas = canvasTarget();
    const camera = new PerspectiveCamera(60, 2, 0.1, 100);
    camera.position.z = 5;
    camera.lookAt(0, 0, 0);
    const mesh = new Mesh(new SphereGeometry(1), new MeshBasicMaterial({ side: DoubleSide }));
    mesh.userData = { id: 'planet:test', hoverInfo: { id: 'planet:test', title: 'Test' } };
    const focus = vi.fn();
    const overlays = { showHover: vi.fn() };
    const controller = new PickingController({ camera, canvas, overlays, focus });
    controller.register(mesh);
    controller.attach();

    canvas.dispatch('pointermove', { clientX: 200, clientY: 100 });
    controller.update();
    canvas.dispatch('click', {});

    expect(controller.hovered).toMatchObject({ id: 'planet:test' });
    expect(controller.selected).toMatchObject({ id: 'planet:test' });
    expect(focus).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'planet:test' }),
      'pointer'
    );
    expect(overlays.showHover).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'planet:test' }),
      { x: 200, y: 100 }
    );

    canvas.dispatch('pointermove', { clientX: 205, clientY: 100 });
    controller.update();
    expect(overlays.showHover).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'planet:test' }),
      { x: 205, y: 100 }
    );
  });

  it('deduplicates registration and clears selected records on unsubscribe', () => {
    const canvas = canvasTarget();
    const camera = new PerspectiveCamera();
    const mesh = new Mesh(new SphereGeometry(1), new MeshBasicMaterial());
    mesh.userData = { id: 'planet:test', hoverInfo: { id: 'planet:test', title: 'Test' } };
    const controller = new PickingController({ camera, canvas, overlays: {} });
    const unsubscribe = controller.register(mesh);
    controller.register(mesh);
    controller.select(mesh);

    unsubscribe();

    expect(controller.targets).toEqual([]);
    expect(controller.selected).toBeNull();
  });

  it('owns programmatic hover and selection for search/debug entry points', () => {
    const canvas = canvasTarget();
    const mesh = hitMesh('star:sirius');
    const overlays = { showHover: vi.fn(), hideHover: vi.fn() };
    const focus = vi.fn();
    const controller = new PickingController({
      camera: new PerspectiveCamera(),
      canvas,
      overlays,
      focus
    });
    controller.register(mesh);

    const hovered = controller.hover(mesh);
    const selected = controller.select(hovered, -1, 'search');

    expect(controller.hovered).toBe(hovered);
    expect(controller.selected).toBe(selected);
    expect(focus).toHaveBeenCalledWith(selected, 'search');
    controller.clearHover();
    expect(controller.hovered).toBeNull();
    expect(overlays.hideHover).toHaveBeenCalledTimes(1);
  });

  it('clears the authoritative selected record without changing hover', () => {
    const canvas = canvasTarget();
    const mesh = hitMesh('planet:earth');
    const controller = new PickingController({
      camera: new PerspectiveCamera(),
      canvas,
      overlays: {},
      focus: vi.fn()
    });
    controller.register(mesh);
    const hovered = controller.hover(mesh);
    controller.select(hovered, -1, 'search');

    expect(controller.clearSelection()).toBe(hovered);
    expect(controller.selected).toBeNull();
    expect(controller.hovered).toBe(hovered);
    expect(controller.clearSelection()).toBeNull();
  });

  it('uses real camera-controller revision without treating the THREE camera as a controller', () => {
    const canvas = canvasTarget();
    const camera = new PerspectiveCamera(60, 2, 0.1, 10000);
    const cameraController = new CameraController({
      camera, canvas, config: { eventTarget: keyboardTarget() }
    });
    const mesh = new Mesh(
      new SphereGeometry(200),
      new MeshBasicMaterial({ side: DoubleSide })
    );
    const raycast = vi.spyOn(mesh, 'raycast');
    const picking = new PickingController({
      camera, cameraController, canvas, overlays: {}
    });
    picking.register(mesh);
    picking.attach();

    canvas.dispatch('pointermove', { clientX: 200, clientY: 100, pointerType: 'mouse' });
    picking.update();
    const firstRaycasts = raycast.mock.calls.length;
    picking.update();
    expect(raycast).toHaveBeenCalledTimes(firstRaycasts);

    cameraController.zoomByWheel(-300);
    cameraController.update(1 / 60);
    picking.update();
    expect(raycast.mock.calls.length).toBeGreaterThan(firstRaycasts);
  });

  it('does zero raycasts during drag or pinch and resumes after each gesture ends', () => {
    const canvas = canvasTarget();
    const camera = new PerspectiveCamera(60, 2, 0.1, 10000);
    const cameraController = new CameraController({
      camera, canvas, config: { eventTarget: keyboardTarget() }
    });
    cameraController.attach();
    const mesh = hitMesh();
    const picking = new PickingController({
      camera, cameraController, canvas, overlays: {}
    });
    picking.register(mesh);
    picking.attach();

    canvas.dispatch('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 100 });
    canvas.dispatch('pointerdown', { pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 100 });
    picking.update();
    expect(mesh.raycast).not.toHaveBeenCalled();
    canvas.dispatch('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 100 });
    picking.update();
    expect(mesh.raycast).toHaveBeenCalledTimes(1);

    mesh.raycast.mockClear();
    canvas.dispatch('pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 160, clientY: 100 });
    canvas.dispatch('pointerdown', { pointerId: 3, pointerType: 'touch', clientX: 240, clientY: 100 });
    canvas.dispatch('pointermove', { pointerId: 3, pointerType: 'touch', clientX: 250, clientY: 100 });
    picking.update();
    expect(mesh.raycast).not.toHaveBeenCalled();
    canvas.dispatch('pointerup', { pointerId: 3, pointerType: 'touch', clientX: 250, clientY: 100 });
    picking.update();
    expect(mesh.raycast).toHaveBeenCalledTimes(1);
  });

  it('updates a parented camera world matrix before raycasting', () => {
    const canvas = canvasTarget();
    const parent = new Group();
    parent.position.set(5, 0, 0);
    const camera = new PerspectiveCamera(60, 2, 0.1, 100);
    parent.add(camera);
    camera.position.set(-5, 0, 5);
    camera.lookAt(-5, 0, 0);
    const updateWorldMatrix = vi.spyOn(camera, 'updateWorldMatrix');
    const mesh = hitMesh();
    const controller = new PickingController({ camera, canvas, overlays: {} });
    controller.register(mesh);
    controller.attach();

    canvas.dispatch('pointermove', { clientX: 200, clientY: 100 });
    controller.update();

    expect(updateWorldMatrix).toHaveBeenCalledWith(true, false);
    expect(camera.matrixWorld.elements[12]).toBeCloseTo(0, 12);
  });

  it('applies each Points threshold independently and reads InstancedMesh metadata', () => {
    const canvas = canvasTarget();
    const camera = new PerspectiveCamera();
    const thresholds = [];
    const pointsA = new Points(
      new BufferGeometry().setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3)),
      new PointsMaterial()
    );
    pointsA.userData.raycastThreshold = 2;
    pointsA.raycast = (raycaster, hits) => {
      thresholds.push(raycaster.params.Points.threshold);
      hits.push({ distance: 3, index: 0, object: pointsA, point: new Vector3() });
    };
    const pointsB = new Points(
      new BufferGeometry().setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3)),
      new PointsMaterial()
    );
    pointsB.raycast = (raycaster, hits) => {
      thresholds.push(raycaster.params.Points.threshold);
      hits.push({ distance: 2, index: 0, object: pointsB, point: new Vector3() });
    };
    const instances = new InstancedMesh(new SphereGeometry(1), new MeshBasicMaterial(), 2);
    instances.raycast = (_raycaster, hits) => {
      hits.push({ distance: 1, instanceId: 1, object: instances, point: new Vector3() });
    };
    const controller = new PickingController({ camera, canvas, overlays: {} });
    controller.register(pointsA);
    controller.register(pointsB, { raycastThreshold: 9 });
    controller.register(instances, {
      instanceMetadata: [
        { id: 'instance:0', hoverInfo: { id: 'instance:0', title: 'zero' } },
        { id: 'instance:1', hoverInfo: { id: 'instance:1', title: 'one' } }
      ]
    });
    controller.attach();

    canvas.dispatch('pointermove', { clientX: 200, clientY: 100 });
    controller.update();

    expect(thresholds).toEqual([2, 9]);
    expect(controller.hovered).toMatchObject({ id: 'instance:1', pointIndex: 1 });
  });

  it('clears a removed hovered target and fully detaches exactly once', () => {
    const canvas = canvasTarget();
    const overlays = { hideHover: vi.fn() };
    const mesh = hitMesh();
    const controller = new PickingController({
      camera: new PerspectiveCamera(), canvas, overlays
    });
    const unregister = controller.register(mesh);
    controller.attach();
    controller.attach();
    expect(controller.listenerCount).toBe(4);
    canvas.dispatch('pointermove', { clientX: 200, clientY: 100 });
    controller.update();
    expect(controller.hovered).not.toBeNull();

    unregister();
    expect(controller.hovered).toBeNull();
    expect(overlays.hideHover).toHaveBeenCalled();

    controller.dispose();
    controller.dispose();
    expect(controller.listenerCount).toBe(0);
    expect(canvas.removeEventListener).toHaveBeenCalledTimes(4);
    expect(controller.targets).toEqual([]);
  });

  it('supports explicit dirty marking and keeps every mutator terminal after disposal', () => {
    const canvas = canvasTarget();
    const mesh = hitMesh();
    const replacement = hitMesh('replacement');
    const focus = vi.fn();
    const controller = new PickingController({
      camera: new PerspectiveCamera(), canvas, overlays: {}, focus
    });
    controller.register(mesh);
    controller.attach();
    canvas.dispatch('pointermove', { clientX: 200, clientY: 100 });
    controller.update();
    mesh.raycast.mockClear();

    controller.markDirty();
    controller.update();
    expect(mesh.raycast).toHaveBeenCalledTimes(1);

    controller.dispose();
    controller.register(replacement);
    controller.select(replacement);
    controller.markDirty();
    controller.attach();
    controller.update();
    expect(controller.targets).toEqual([]);
    expect(controller.selected).toBeNull();
    expect(focus).not.toHaveBeenCalled();
    expect(replacement.raycast).not.toHaveBeenCalled();
    expect(controller.listenerCount).toBe(0);
  });

  it('re-picks at a static pointer when targets are registered or unregistered', () => {
    const canvas = canvasTarget();
    const farther = hitMesh('farther', 2);
    const nearer = hitMesh('nearer', 1);
    const controller = new PickingController({
      camera: new PerspectiveCamera(), canvas, overlays: {}
    });
    controller.register(farther);
    controller.attach();
    canvas.dispatch('pointermove', { clientX: 200, clientY: 100 });
    controller.update();
    expect(controller.hovered.id).toBe('farther');

    const removeNearer = controller.register(nearer);
    controller.update();
    expect(controller.hovered.id).toBe('nearer');

    removeNearer();
    controller.update();
    expect(controller.hovered.id).toBe('farther');
  });
});
