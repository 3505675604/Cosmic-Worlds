import { Raycaster, Vector2 } from 'three';
import { ListenerBag } from './listener-bag.js';
import { buildSearchText } from '../lib/search.js';

function recordFor(object, pointIndex = -1, metadata = null) {
  const info = metadata?.hoverInfo || object.userData?.hoverInfo || {};
  const id = metadata?.id || info.id || object.userData?.id || object.uuid;
  return {
    object,
    pointIndex,
    identity: `${object.uuid}:${pointIndex}`,
    id,
    info,
    searchText: metadata?.searchText || object.userData?.searchText || buildSearchText(info)
  };
}

export class PickingController {
  #camera; #cameraController; #getCameraRevision; #isInteracting; #canvas; #overlays; #focus; #clickGuard; #listeners = new ListenerBag();
  #targets = new Map(); #raycaster = new Raycaster(); #pointer = new Vector2(2, 2);
  #hovered = null; #selected = null; #attached = false; #disposed = false; #pointerDirty = false; #inside = false; #lastCameraRevision = -1;
  #pointerClient = { x: 0, y: 0 };

  constructor({
    camera,
    cameraController,
    getCameraRevision,
    isInteracting,
    canvas,
    overlays = {},
    focus,
    clickGuard
  } = {}) {
    this.#camera = camera;
    this.#cameraController = cameraController;
    this.#getCameraRevision = typeof getCameraRevision === 'function'
      ? getCameraRevision
      : () => this.#cameraController?.revision;
    this.#isInteracting = typeof isInteracting === 'function'
      ? isInteracting
      : () => Boolean(this.#cameraController?.isInteracting);
    this.#canvas = canvas;
    this.#overlays = overlays;
    this.#focus = focus;
    this.#clickGuard = clickGuard;
  }

  get hovered() { return this.#hovered; }
  get selected() { return this.#selected; }
  get targets() { return [...this.#targets.keys()]; }
  get listenerCount() { return this.#listeners.size; }
  markDirty() { if (!this.#disposed) this.#pointerDirty = true; }

  attach() {
    if (this.#attached || this.#disposed) return;
    this.#attached = true;
    this.#listeners.add(this.#canvas, 'pointermove', this.#onPointerMove);
    this.#listeners.add(this.#canvas, 'pointerdown', this.#onPointerMove);
    this.#listeners.add(this.#canvas, 'pointerleave', this.#onPointerLeave);
    this.#listeners.add(this.#canvas, 'click', this.#onClick);
  }

  register(object, metadata = {}) {
    if (this.#disposed || !object) return () => {};
    if (this.#targets.has(object)) return () => {};
    this.#targets.set(object, metadata);
    this.markDirty();
    return () => this.unregister(object);
  }

  unregister(object) {
    if (!this.#targets.delete(object)) return;
    this.markDirty();
    if (this.#hovered?.object === object) { this.#hovered = null; this.#overlays.hideHover?.(); }
    if (this.#selected?.object === object) this.#selected = null;
  }

  hover(objectOrResult, pointIndex = -1) {
    if (this.#disposed || !objectOrResult) return null;
    const result = objectOrResult.object
      ? objectOrResult
      : recordFor(objectOrResult, pointIndex, this.#targets.get(objectOrResult));
    this.#hovered = result;
    this.#overlays.showHover?.(result.info, {
      x: this.#pointerClient.x,
      y: this.#pointerClient.y
    });
    return result;
  }

  clearHover() {
    if (this.#disposed || !this.#hovered) return;
    this.#hovered = null;
    this.#overlays.hideHover?.();
  }

  select(objectOrResult, pointIndex = -1, source = 'pointer') {
    if (this.#disposed || !objectOrResult) return null;
    const result = objectOrResult.object
      ? objectOrResult
      : recordFor(objectOrResult, pointIndex, this.#targets.get(objectOrResult));
    this.#selected = result;
    this.#focus?.(result, source);
    return result;
  }

  clearSelection() {
    if (this.#disposed || !this.#selected) return null;
    const previous = this.#selected;
    this.#selected = null;
    return previous;
  }

  update() {
    const cameraRevision = this.#getCameraRevision?.();
    const cameraChanged = cameraRevision !== undefined
      && cameraRevision !== this.#lastCameraRevision;
    if (
      this.#disposed
      || (!this.#pointerDirty && !cameraChanged)
      || !this.#inside
      || this.#isInteracting?.()
    ) return this.#hovered;
    this.#pointerDirty = false;
    this.#lastCameraRevision = cameraRevision ?? this.#lastCameraRevision;
    this.#camera?.updateWorldMatrix?.(true, false); this.#camera?.updateMatrixWorld?.();
    this.#raycaster.setFromCamera(this.#pointer, this.#camera);
    let nearest = null;
    for (const [object, metadata] of this.#targets) {
      object.updateWorldMatrix?.(true, false);
      if (object.isPoints) this.#raycaster.params.Points.threshold = object.userData?.raycastThreshold ?? metadata.raycastThreshold ?? 1;
      const hit = this.#raycaster.intersectObject(object, false)[0];
      if (!hit || (nearest && hit.distance >= nearest.hit.distance)) continue;
      const pointIndex = Number.isInteger(hit.index) ? hit.index : Number.isInteger(hit.instanceId) ? hit.instanceId : -1;
      const item = object.userData?.namedParticles?.[pointIndex]
        || metadata.instanceMetadata?.[pointIndex]
        || metadata;
      nearest = { hit, result: recordFor(object, pointIndex, item) };
    }
    const next = nearest?.result || null;
    const hoverChanged = next?.identity !== this.#hovered?.identity;
    if (hoverChanged) {
      if (next) this.hover(next);
      else this.clearHover();
    }
    if (next && !hoverChanged) {
      this.#overlays.showHover?.(next.info, {
        x: this.#pointerClient.x,
        y: this.#pointerClient.y
      });
    }
    return this.#hovered;
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#listeners.dispose();
    this.#targets.clear();
    this.#hovered = null;
    this.#selected = null;
    this.#overlays.hideHover?.();
  }

  #onPointerMove = (event) => {
    const rect = this.#canvas.getBoundingClientRect();
    this.#inside = event.clientX >= rect.left && event.clientX <= rect.left + rect.width && event.clientY >= rect.top && event.clientY <= rect.top + rect.height;
    if (!this.#inside || rect.width <= 0 || rect.height <= 0) return;
    this.#pointerClient.x = event.clientX;
    this.#pointerClient.y = event.clientY;
    this.#pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.#pointerDirty = true;
  };
  #onPointerLeave = () => {
    this.#inside = false;
    this.#pointerDirty = false;
    this.clearHover();
  };
  #onClick = (event) => {
    if (Number.isFinite(event.clientX)) this.#onPointerMove(event);
    this.update();
    if (this.#clickGuard?.()) return;
    if (this.#hovered) this.select(this.#hovered, -1, 'pointer');
  };
}
