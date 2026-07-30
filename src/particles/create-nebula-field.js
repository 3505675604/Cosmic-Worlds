import {
  AdditiveBlending,
  Float32BufferAttribute,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector2
} from 'three';
import { mulberry32 } from '../lib/math.js';
import {
  nebulaFragmentShader,
  nebulaVertexShader
} from '../shaders/nebula.glsl.js';

const COLD_PALETTES = Object.freeze([
  Object.freeze([0.28, 0.56, 0.94]),
  Object.freeze([0.42, 0.38, 0.92]),
  Object.freeze([0.24, 0.74, 0.88])
]);
const WARM_PALETTES = Object.freeze([
  Object.freeze([0.94, 0.48, 0.31]),
  Object.freeze([0.92, 0.62, 0.34])
]);

function validateDescriptorOptions({ count, seed }) {
  if (!Number.isInteger(count) || count < 0) {
    throw new TypeError('count must be a non-negative integer.');
  }
  if (!Number.isFinite(seed)) {
    throw new TypeError('seed must be finite.');
  }
}

export function buildNebulaLayers({ count, seed }) {
  validateDescriptorOptions({ count, seed });
  const random = mulberry32(seed);
  const layers = new Array(count);
  const warmCount = count === 0 ? 0 : Math.max(1, Math.round(count * 0.18));

  for (let index = 0; index < count; index += 1) {
    const t = count <= 1 ? 0.5 : index / (count - 1);
    const slot = count === 0 ? 0 : (index * 11 + 3) % count;
    const warm = slot < warmCount;
    const paletteOptions = warm ? WARM_PALETTES : COLD_PALETTES;
    const palette = paletteOptions[index % paletteOptions.length];
    const depth = -3600 + t * 7200 + (random() - 0.5) * 72;
    const angle = random() * Math.PI * 2;
    const radius = 520 + random() * 3600;

    layers[index] = {
      id: `nebula:${index}`,
      position: [
        Math.cos(angle) * radius,
        (random() * 2 - 1) * 1450,
        depth
      ],
      depth,
      scale: [
        560 + random() * 1780,
        300 + random() * 1040
      ],
      rotation: random() * Math.PI * 2 - Math.PI,
      distortion: 0.18 + random() * 0.82,
      opacity: 0.025 + random() * (warm ? 0.125 : 0.095),
      seed: count === 0 ? 0 : (index + random()) / count,
      palette: [
        Math.min(1, palette[0] * (0.92 + random() * 0.08)),
        Math.min(1, palette[1] * (0.92 + random() * 0.08)),
        Math.min(1, palette[2] * (0.92 + random() * 0.08))
      ],
      warm
    };
  }

  return layers;
}

function createGeometry(layers) {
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

  const positions = new Float32Array(layers.length * 3);
  const scales = new Float32Array(layers.length * 2);
  const rotations = new Float32Array(layers.length);
  const opacities = new Float32Array(layers.length);
  const seeds = new Float32Array(layers.length);
  const distortions = new Float32Array(layers.length);
  const palettes = new Float32Array(layers.length * 3);

  layers.forEach((layer, index) => {
    positions.set(layer.position, index * 3);
    scales.set(layer.scale, index * 2);
    palettes.set(layer.palette, index * 3);
    rotations[index] = layer.rotation;
    opacities[index] = layer.opacity;
    seeds[index] = layer.seed;
    distortions[index] = layer.distortion;
  });

  geometry.setAttribute('aWorldPosition', new InstancedBufferAttribute(positions, 3));
  geometry.setAttribute('aScale', new InstancedBufferAttribute(scales, 2));
  geometry.setAttribute('aRotation', new InstancedBufferAttribute(rotations, 1));
  geometry.setAttribute('aOpacity', new InstancedBufferAttribute(opacities, 1));
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));
  geometry.setAttribute('aDistortion', new InstancedBufferAttribute(distortions, 1));
  geometry.setAttribute('aPalette', new InstancedBufferAttribute(palettes, 3));
  geometry.instanceCount = layers.length;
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
      uCameraFar: { value: 10000 }
    },
    vertexShader: nebulaVertexShader,
    fragmentShader: nebulaFragmentShader,
    glslVersion: GLSL3,
    transparent: true,
    premultipliedAlpha: true,
    blending: AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: true
  });
}

export function createNebulaField({ count, seed }) {
  const layers = buildNebulaLayers({ count, seed });
  const geometry = createGeometry(layers);
  const material = createMaterial();
  const mesh = new Mesh(geometry, material);
  mesh.name = 'nebula-field';
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.userData.instanceCount = layers.length;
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
    layers,
    update,
    resize,
    setDepthContext,
    dispose
  };
}
