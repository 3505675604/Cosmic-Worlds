import {
  AdditiveBlending,
  Float32BufferAttribute,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3
} from 'three';
import { mulberry32 } from '../lib/math.js';
import {
  dustFragmentShader,
  dustVertexShader
} from '../shaders/dust.glsl.js';

const TWO_PI = Math.PI * 2;
const FOCUS_CAVITY_RADIUS = 420;
const FOCUS_CAVITY_NEAR = -1500;
const FOCUS_CAVITY_FAR = 1200;
const FORWARD_SCATTERING_G = 0.58;

function validateDescriptorOptions({ count, seed }) {
  if (!Number.isInteger(count) || count < 0) {
    throw new TypeError('count must be a non-negative integer.');
  }
  if (!Number.isFinite(seed)) {
    throw new TypeError('seed must be finite.');
  }
}

export function buildDustDescriptors({ count, seed }) {
  validateDescriptorOptions({ count, seed });
  const random = mulberry32(seed);
  const descriptors = new Array(count);

  for (let index = 0; index < count; index += 1) {
    const z = -4600 + random() * 9200;
    const inFocusDepth = z > FOCUS_CAVITY_NEAR && z < FOCUS_CAVITY_FAR;
    const radialMinimum = inFocusDepth ? FOCUS_CAVITY_RADIUS : 110;
    const radial = Math.sqrt(
      radialMinimum ** 2
      + random() * (5000 ** 2 - radialMinimum ** 2)
    );
    const angle = random() * TWO_PI;
    const coolBias = random();

    descriptors[index] = {
      position: [
        Math.cos(angle) * radial,
        Math.sin(angle) * radial,
        z
      ],
      seed: count === 0 ? 0 : (index + random()) / count,
      size: 0.7 + random() * 6.3,
      rotation: random() * TWO_PI,
      opacity: 0.012 + random() * 0.128,
      tint: [
        0.62 + coolBias * 0.28,
        0.72 + coolBias * 0.22,
        0.84 + random() * 0.16
      ],
      depthBias: random() * 2 - 1,
      g: FORWARD_SCATTERING_G
    };
  }

  return descriptors;
}

function createGeometry(descriptors) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([
      -0.5, -0.5, 0,
      0.5, -0.5, 0,
      0.5, 0.5, 0,
      -0.5, 0.5, 0
    ], 3)
  );
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute([
      0, 0,
      1, 0,
      1, 1,
      0, 1
    ], 2)
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);

  const positions = new Float32Array(descriptors.length * 3);
  const seeds = new Float32Array(descriptors.length);
  const sizes = new Float32Array(descriptors.length);
  const rotations = new Float32Array(descriptors.length);
  const opacities = new Float32Array(descriptors.length);
  const tints = new Float32Array(descriptors.length * 3);
  const depthBiases = new Float32Array(descriptors.length);

  descriptors.forEach((descriptor, index) => {
    positions.set(descriptor.position, index * 3);
    tints.set(descriptor.tint, index * 3);
    seeds[index] = descriptor.seed;
    sizes[index] = descriptor.size;
    rotations[index] = descriptor.rotation;
    opacities[index] = descriptor.opacity;
    depthBiases[index] = descriptor.depthBias;
  });

  geometry.setAttribute('aWorldPosition', new InstancedBufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));
  geometry.setAttribute('aSize', new InstancedBufferAttribute(sizes, 1));
  geometry.setAttribute('aRotation', new InstancedBufferAttribute(rotations, 1));
  geometry.setAttribute('aOpacity', new InstancedBufferAttribute(opacities, 1));
  geometry.setAttribute('aTint', new InstancedBufferAttribute(tints, 3));
  geometry.setAttribute('aDepthBias', new InstancedBufferAttribute(depthBiases, 1));
  geometry.instanceCount = descriptors.length;
  return geometry;
}

function createMaterial() {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHasDepth: { value: false },
      uSceneDepth: { value: null },
      uDepthResolution: { value: new Vector2(1, 1) },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 10000 },
      uLightDirection: { value: new Vector3(-0.34, 0.36, 0.87).normalize() }
    },
    vertexShader: dustVertexShader,
    fragmentShader: dustFragmentShader,
    glslVersion: GLSL3,
    transparent: true,
    premultipliedAlpha: true,
    blending: AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: true
  });
}

export function createDustField({ count, seed }) {
  const descriptors = buildDustDescriptors({ count, seed });
  const geometry = createGeometry(descriptors);
  const material = createMaterial();
  const mesh = new Mesh(geometry, material);
  mesh.name = 'dust-field';
  mesh.frustumCulled = false;
  mesh.renderOrder = 50;
  mesh.userData.instanceCount = descriptors.length;
  mesh.userData.forwardScatteringG = FORWARD_SCATTERING_G;
  let disposed = false;

  function update(_delta, now) {
    if (disposed) return;
    material.uniforms.uTime.value = (Number.isFinite(now) ? now : 0) * 0.001;
  }

  function resize(width, height, pixelRatio) {
    if (disposed) return;
    const safeWidth = Number.isFinite(width) && width > 0 ? width : 1;
    const safeHeight = Number.isFinite(height) && height > 0 ? height : 1;
    const safePixelRatio = Number.isFinite(pixelRatio) && pixelRatio > 0
      ? pixelRatio
      : 1;
    material.uniforms.uDepthResolution.value.set(
      safeWidth * safePixelRatio,
      safeHeight * safePixelRatio
    );
  }

  function setDepthContext(context) {
    if (disposed) return;
    const enabled = Boolean(context?.texture);
    material.uniforms.uHasDepth.value = enabled;
    material.uniforms.uSceneDepth.value = enabled ? context.texture : null;
    if (enabled) {
      material.uniforms.uCameraNear.value = context.cameraNear;
      material.uniforms.uCameraFar.value = context.cameraFar;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    mesh.parent?.remove(mesh);
    geometry.dispose();
    material.dispose();
  }

  return {
    mesh,
    descriptors,
    update,
    resize,
    setDepthContext,
    dispose
  };
}
