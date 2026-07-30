import { Vector3 } from 'three';
import { clamp, damp, scaleLevelToDistance } from '../lib/math.js';
import { ListenerBag } from './listener-bag.js';

const MIN_SCALE = 0.01;
const MAX_SCALE = 1000;
const WHEEL_SPEED = 0.0019;
const MIN_DISTANCE = 16;
const MAX_DISTANCE = 7600;
const DISTANCE_EXPONENT = 0.42;

export function createCameraState() {
  return {
    yaw: 0.34,
    desiredYaw: 0.34,
    pitch: 0.12,
    desiredPitch: 0.12,
    scaleLevel: 42,
    targetScaleLevel: 42,
    target: { x: 0, y: 0, z: 0 },
    desiredTarget: { x: 0, y: 0, z: 0 }
  };
}

export function reduceWheelZoom(state, deltaY) {
  return {
    ...state,
    targetScaleLevel: clamp(
      state.targetScaleLevel * Math.exp((Number(deltaY) || 0) * WHEEL_SPEED),
      MIN_SCALE,
      MAX_SCALE
    )
  };
}

export class CameraController {
  #camera; #canvas; #config; #listeners = new ListenerBag(); #state = createCameraState();
  #target = new Vector3(); #desiredTarget = new Vector3(); #forward = new Vector3(); #right = new Vector3(); #move = new Vector3();
  #activePointers = new Map(); #keys = new Set(); #attached = false; #disposed = false;
  #dragging = false; #dragPointerId = null; #dragStartX = 0; #dragStartY = 0; #lastX = 0; #lastY = 0;
  #pinchStartDistance = 0; #pinchStartScale = 42; #suppressClick = false;
  #revision = 0;

  constructor({ camera, canvas, config = {} }) {
    this.#camera = camera;
    this.#canvas = canvas;
    this.#config = config;
    this.#applyCamera();
  }

  get state() {
    return { ...this.#state, target: { ...this.#state.target }, desiredTarget: { ...this.#state.desiredTarget } };
  }
  get listenerCount() { return this.#listeners.size; }
  get revision() { return this.#revision; }
  get isInteracting() { return this.#dragging || this.#activePointers.size >= 2; }
  get activeKeys() { return [...this.#keys].sort(); }

  attach() {
    if (this.#attached || this.#disposed) return;
    this.#attached = true;
    this.#listeners.add(this.#canvas, 'pointerdown', this.#onPointerDown);
    this.#listeners.add(this.#canvas, 'pointermove', this.#onPointerMove);
    this.#listeners.add(this.#canvas, 'pointerup', this.#onPointerEnd);
    this.#listeners.add(this.#canvas, 'pointercancel', this.#onPointerEnd);
    this.#listeners.add(this.#canvas, 'wheel', this.#onWheel, { passive: false });
    const eventTarget = this.#config.eventTarget || globalThis.window;
    this.#listeners.add(eventTarget, 'keydown', this.#onKeyDown);
    this.#listeners.add(eventTarget, 'keyup', this.#onKeyUp);
  }

  update(deltaSeconds = 1 / 60) {
    if (this.#disposed) return;
    const delta = Math.max(0, Number(deltaSeconds) || 0);
    const beforeYaw = this.#state.yaw;
    const beforePitch = this.#state.pitch;
    const beforeScale = this.#state.scaleLevel;
    const beforeTargetX = this.#target.x;
    const beforeTargetY = this.#target.y;
    const beforeTargetZ = this.#target.z;
    const beforeDesiredX = this.#desiredTarget.x;
    const beforeDesiredY = this.#desiredTarget.y;
    const beforeDesiredZ = this.#desiredTarget.z;
    this.#state.yaw = damp(this.#state.yaw, this.#state.desiredYaw, 14, delta);
    this.#state.pitch = clamp(damp(this.#state.pitch, this.#state.desiredPitch, 14, delta), -1.08, 1.08);
    this.#state.scaleLevel = damp(this.#state.scaleLevel, this.#state.targetScaleLevel, 8, delta);
    this.#moveCamera(delta);
    this.#target.lerp(this.#desiredTarget, 1 - Math.exp(-5.8 * delta));
    this.#syncStateVectors();
    this.#applyCamera();
    if (
      beforeYaw !== this.#state.yaw
      || beforePitch !== this.#state.pitch
      || beforeScale !== this.#state.scaleLevel
      || beforeTargetX !== this.#target.x
      || beforeTargetY !== this.#target.y
      || beforeTargetZ !== this.#target.z
      || beforeDesiredX !== this.#desiredTarget.x
      || beforeDesiredY !== this.#desiredTarget.y
      || beforeDesiredZ !== this.#desiredTarget.z
    ) this.#revision += 1;
  }

  focus(object, pointIndex = -1) {
    if (this.#disposed || !object) return;
    const beforeTargetX = this.#desiredTarget.x;
    const beforeTargetY = this.#desiredTarget.y;
    const beforeTargetZ = this.#desiredTarget.z;
    const beforeScale = this.#state.targetScaleLevel;
    object.updateWorldMatrix?.(true, false);
    if (Number.isInteger(pointIndex) && pointIndex >= 0 && object.geometry?.getAttribute('position')) {
      this.#desiredTarget.fromBufferAttribute(object.geometry.getAttribute('position'), pointIndex);
      object.localToWorld(this.#desiredTarget);
    } else object.getWorldPosition(this.#desiredTarget);
    const radius = Number(object.userData?.visualRadius);
    if (Number.isFinite(radius) && radius > 0) {
      const fov = Number.isFinite(this.#camera?.fov) ? this.#camera.fov : 62;
      const focusDistance = radius / Math.tan((fov * Math.PI / 180) / 2);
      this.#state.targetScaleLevel = distanceToScaleLevel(focusDistance);
    } else {
      this.#state.targetScaleLevel = clamp(
        this.#state.targetScaleLevel * 0.18,
        MIN_SCALE,
        MAX_SCALE
      );
    }
    this.#syncStateVectors();
    if (
      beforeTargetX !== this.#desiredTarget.x
      || beforeTargetY !== this.#desiredTarget.y
      || beforeTargetZ !== this.#desiredTarget.z
      || beforeScale !== this.#state.targetScaleLevel
    ) this.#revision += 1;
  }

  reset({
    yaw = 0.34,
    pitch = 0.12,
    scaleLevel = 42,
    target = { x: 0, y: 0, z: 0 }
  } = {}) {
    if (this.#disposed) return;
    this.#state.yaw = yaw;
    this.#state.desiredYaw = yaw;
    this.#state.pitch = pitch;
    this.#state.desiredPitch = pitch;
    this.#state.scaleLevel = scaleLevel;
    this.#state.targetScaleLevel = scaleLevel;
    this.#target.set(target.x, target.y, target.z);
    this.#desiredTarget.copy(this.#target);
    this.#syncStateVectors();
    this.#applyCamera();
    this.#revision += 1;
  }

  zoomByWheel(deltaY) {
    if (this.#disposed) return this.#state.targetScaleLevel;
    const before = this.#state.targetScaleLevel;
    this.#state = reduceWheelZoom(this.#state, deltaY);
    if (before !== this.#state.targetScaleLevel) this.#revision += 1;
    return this.#state.targetScaleLevel;
  }

  resize(width, height) {
    if (this.#disposed || !this.#camera) return;
    const before = this.#camera.aspect;
    if (Number.isFinite(width) && Number.isFinite(height) && height > 0) this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
    if (before !== this.#camera.aspect) this.#revision += 1;
  }

  consumeClickSuppression() { const value = this.#suppressClick; this.#suppressClick = false; return value; }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#listeners.dispose();
    for (const id of new Set([...this.#activePointers.keys(), this.#dragPointerId])) {
      if (id != null) this.#canvas?.releasePointerCapture?.(id);
    }
    this.#activePointers.clear(); this.#keys.clear(); this.#dragging = false; this.#dragPointerId = null; this.#pinchStartDistance = 0; this.#pinchStartScale = 42; this.#suppressClick = false;
  }

  #onPointerDown = (event) => {
    if (this.#disposed) return;
    if (event.pointerType === 'touch') this.#activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (event.pointerType === 'touch' && this.#activePointers.size >= 2) {
      this.#pinchStartDistance = this.#pointerDistance(); this.#pinchStartScale = this.#state.targetScaleLevel;
      this.#dragging = false; this.#suppressClick = true;
    } else {
      this.#dragging = true; this.#dragPointerId = event.pointerId; this.#suppressClick = false;
      this.#dragStartX = this.#lastX = event.clientX; this.#dragStartY = this.#lastY = event.clientY;
    }
    this.#canvas?.setPointerCapture?.(event.pointerId);
  };

  #onPointerMove = (event) => {
    if (event.pointerType === 'touch') this.#activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.#activePointers.size >= 2) {
      const current = this.#pointerDistance();
      if (this.#pinchStartDistance > 0 && current > 0) {
        const before = this.#state.targetScaleLevel;
        this.#state.targetScaleLevel = clamp(this.#pinchStartScale * Math.pow(this.#pinchStartDistance / current, 1.08), MIN_SCALE, MAX_SCALE);
        if (before !== this.#state.targetScaleLevel) this.#revision += 1;
        this.#suppressClick = true;
      }
      return;
    }
    if (!this.#dragging || this.#dragPointerId !== event.pointerId) return;
    const threshold = event.pointerType === 'touch' ? 12 : 8;
    if (Math.abs(event.clientX - this.#dragStartX) + Math.abs(event.clientY - this.#dragStartY) > threshold) this.#suppressClick = true;
    const beforeYaw = this.#state.desiredYaw;
    const beforePitch = this.#state.desiredPitch;
    this.#state.desiredYaw -= (event.clientX - this.#lastX) * 0.0022;
    this.#state.desiredPitch = clamp(this.#state.desiredPitch + (event.clientY - this.#lastY) * 0.0017, -1.08, 1.08);
    if (
      beforeYaw !== this.#state.desiredYaw
      || beforePitch !== this.#state.desiredPitch
    ) this.#revision += 1;
    this.#lastX = event.clientX; this.#lastY = event.clientY;
  };

  #onPointerEnd = (event) => {
    this.#activePointers.delete(event.pointerId);
    if (this.#dragPointerId === event.pointerId) { this.#dragging = false; this.#dragPointerId = null; }
    if (this.#activePointers.size < 2) this.#pinchStartDistance = 0;
    this.#canvas?.releasePointerCapture?.(event.pointerId);
  };
  #onWheel = (event) => { event.preventDefault(); this.zoomByWheel(event.deltaY); };
  #onKeyDown = (event) => {
    if (event.key?.toLowerCase() === 'h') this.#config.onToggleUi?.();
    else if (!isTextInput(event.target)) this.#keys.add(event.code);
  };
  #onKeyUp = (event) => this.#keys.delete(event.code);
  #pointerDistance() { const [first, second] = this.#activePointers.values(); return first && second ? Math.hypot(first.x - second.x, first.y - second.y) : 0; }

  #moveCamera(delta) {
    if (this.#keys.size === 0 || !this.#camera) return;
    const normalized = clamp((scaleLevelToDistance(this.#state.targetScaleLevel) - 16) / (7600 - 16), 0, 1);
    let speed = delta * (18 + Math.pow(normalized, 0.78) * 902);
    if (this.#keys.has('ShiftLeft') || this.#keys.has('ShiftRight')) speed *= 2.25;
    if (this.#keys.has('AltLeft') || this.#keys.has('AltRight')) speed *= 0.34;
    this.#camera.getWorldDirection(this.#forward); this.#forward.y = 0; if (this.#forward.lengthSq() > 0) this.#forward.normalize();
    this.#right.crossVectors(this.#forward, this.#camera.up).normalize(); this.#move.set(0, 0, 0);
    if (this.#keys.has('KeyW')) this.#move.add(this.#forward); if (this.#keys.has('KeyS')) this.#move.sub(this.#forward);
    if (this.#keys.has('KeyA')) this.#move.sub(this.#right); if (this.#keys.has('KeyD')) this.#move.add(this.#right);
    if (this.#keys.has('Space')) this.#move.y += 1; if (this.#keys.has('ControlLeft') || this.#keys.has('ControlRight')) this.#move.y -= 1;
    if (this.#move.lengthSq() > 0) this.#desiredTarget.add(this.#move.normalize().multiplyScalar(speed));
  }
  #syncStateVectors() { this.#state.target = { x: this.#target.x, y: this.#target.y, z: this.#target.z }; this.#state.desiredTarget = { x: this.#desiredTarget.x, y: this.#desiredTarget.y, z: this.#desiredTarget.z }; }
  #applyCamera() {
    if (!this.#camera) return;
    const distance = scaleLevelToDistance(this.#state.scaleLevel); const cp = Math.cos(this.#state.pitch);
    this.#camera.position.set(this.#target.x + Math.sin(this.#state.yaw) * cp * distance, this.#target.y + Math.sin(this.#state.pitch) * distance, this.#target.z + Math.cos(this.#state.yaw) * cp * distance);
    this.#camera.lookAt(this.#target);
  }
}

function distanceToScaleLevel(distance) {
  const boundedDistance = clamp(distance, MIN_DISTANCE, MAX_DISTANCE);
  const normalizedDistance =
    (boundedDistance - MIN_DISTANCE) / (MAX_DISTANCE - MIN_DISTANCE);
  const normalizedScale = Math.pow(normalizedDistance, 1 / DISTANCE_EXPONENT);
  return clamp(
    MIN_SCALE + normalizedScale * (MAX_SCALE - MIN_SCALE),
    MIN_SCALE,
    MAX_SCALE
  );
}

function isTextInput(target) {
  const tagName = target?.tagName?.toLowerCase();
  return tagName === 'input' || tagName === 'textarea' || Boolean(target?.isContentEditable);
}
