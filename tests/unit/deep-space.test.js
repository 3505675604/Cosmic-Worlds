import { describe, expect, it, vi } from 'vitest';
import {
  BackSide,
  RepeatWrapping,
  Texture,
  Vector3
} from 'three';
import { DEEP_SPACE_ANCHORS } from '../../src/data/bodies.js';
import { VIRGO_CLUSTER_MEMBERS } from '../../src/data/catalog.js';
import {
  buildDustDescriptors
} from '../../src/particles/create-dust-field.js';
import {
  buildNebulaLayers
} from '../../src/particles/create-nebula-field.js';
import {
  dustVertexShader
} from '../../src/shaders/dust.glsl.js';
import {
  nebulaVertexShader
} from '../../src/shaders/nebula.glsl.js';
import { createDeepSpace } from '../../src/space/create-deep-space.js';

const TEST_QUALITY = Object.freeze({
  maxPixelRatio: 2,
  maxAnisotropy: 16,
  particles: Object.freeze({
    far: 3,
    mid: 2,
    near: 1,
    dust: 24
  })
});

function createTestSystem(overrides = {}) {
  const milkyWay = new Texture();
  const hoverRegistry = { register: vi.fn(() => vi.fn()) };
  const cameraPosition = new Vector3(12, -7, 31);
  const system = createDeepSpace({
    textures: { milkyWay },
    quality: TEST_QUALITY,
    hoverRegistry,
    maxAnisotropy: 8,
    cameraProvider: () => ({ position: cameraPosition }),
    ...overrides
  });
  return { system, milkyWay, hoverRegistry, cameraPosition };
}

describe('deep-space descriptor generation', () => {
  it('creates non-repeating depth layers with stable seeds', () => {
    const dust = buildDustDescriptors({ count: 900, seed: 77 });
    const nebulae = buildNebulaLayers({ count: 28, seed: 91 });

    expect(new Set(dust.map((item) => item.seed)).size).toBe(900);
    expect(
      new Set(
        nebulae.map((item) => `${item.depth}:${item.rotation.toFixed(5)}`)
      ).size
    ).toBe(28);
    expect(Math.min(...nebulae.map((item) => item.depth))).toBeLessThan(-2000);
    expect(Math.max(...nebulae.map((item) => item.depth))).toBeGreaterThan(2000);
  });

  it('builds the production dust and nebula descriptors deterministically', () => {
    const dustA = buildDustDescriptors({ count: 9000, seed: 0x5eed });
    const dustB = buildDustDescriptors({ count: 9000, seed: 0x5eed });
    const dustChanged = buildDustDescriptors({ count: 9000, seed: 0x5eee });
    const nebulaA = buildNebulaLayers({ count: 28, seed: 0xbeef });
    const nebulaB = buildNebulaLayers({ count: 28, seed: 0xbeef });
    const nebulaChanged = buildNebulaLayers({ count: 28, seed: 0xbef0 });

    expect(JSON.stringify(dustA)).toBe(JSON.stringify(dustB));
    expect(JSON.stringify(dustA)).not.toBe(JSON.stringify(dustChanged));
    expect(JSON.stringify(nebulaA)).toBe(JSON.stringify(nebulaB));
    expect(JSON.stringify(nebulaA)).not.toBe(JSON.stringify(nebulaChanged));
  });

  it('keeps finite dust varied, bounded, and outside the hero focus cavity', () => {
    const dust = buildDustDescriptors({ count: 9000, seed: 77 });
    const inHeroCavity = dust.filter(({ position: [x, y, z] }) =>
      Math.hypot(x, y) < 420 && z > -1500 && z < 1200
    );

    for (const descriptor of dust) {
      expect(descriptor.position).toHaveLength(3);
      expect(descriptor.position.every(Number.isFinite)).toBe(true);
      expect(descriptor.position.every((value) => Math.abs(value) <= 5200)).toBe(true);
      expect(descriptor.seed).toBeGreaterThanOrEqual(0);
      expect(descriptor.seed).toBeLessThan(1);
      expect(descriptor.size).toBeGreaterThanOrEqual(0.7);
      expect(descriptor.size).toBeLessThanOrEqual(7);
      expect(descriptor.rotation).toBeGreaterThanOrEqual(0);
      expect(descriptor.rotation).toBeLessThan(Math.PI * 2);
      expect(descriptor.opacity).toBeGreaterThanOrEqual(0.012);
      expect(descriptor.opacity).toBeLessThanOrEqual(0.14);
      expect(descriptor.tint).toHaveLength(3);
      expect(descriptor.tint.every((value) => value >= 0 && value <= 1)).toBe(true);
      expect(descriptor.depthBias).toBeGreaterThanOrEqual(-1);
      expect(descriptor.depthBias).toBeLessThanOrEqual(1);
      expect(descriptor.g).toBe(0.58);
    }

    expect(inHeroCavity).toHaveLength(0);
    expect(new Set(dust.map(({ size }) => size)).size).toBeGreaterThan(8900);
    expect(new Set(dust.map(({ rotation }) => rotation)).size).toBeGreaterThan(8900);
    expect(new Set(dust.map(({ opacity }) => opacity)).size).toBeGreaterThan(8900);
  });

  it('keeps nebulae sparse, cold-biased, and non-repeating', () => {
    const layers = buildNebulaLayers({ count: 28, seed: 91 });
    const opacities = layers.map(({ opacity }) => opacity).sort((a, b) => a - b);
    const medianOpacity = (opacities[13] + opacities[14]) / 2;

    for (const layer of layers) {
      expect(layer.position).toHaveLength(3);
      expect(layer.position.every(Number.isFinite)).toBe(true);
      expect(layer.scale).toHaveLength(2);
      expect(layer.scale.every((value) => Number.isFinite(value) && value > 0)).toBe(true);
      expect(Number.isFinite(layer.depth)).toBe(true);
      expect(layer.rotation).toBeGreaterThanOrEqual(-Math.PI);
      expect(layer.rotation).toBeLessThanOrEqual(Math.PI);
      expect(layer.distortion).toBeGreaterThanOrEqual(0.18);
      expect(layer.distortion).toBeLessThanOrEqual(1);
      expect(layer.opacity).toBeGreaterThanOrEqual(0.025);
      expect(layer.opacity).toBeLessThanOrEqual(0.15);
      expect(layer.palette).toHaveLength(3);
      expect(layer.palette.every((value) => value >= 0 && value <= 1)).toBe(true);
    }

    expect(medianOpacity).toBeLessThan(0.12);
    expect(layers.filter(({ warm }) => warm)).toHaveLength(5);
    expect(
      new Set(
        layers.map(({ depth, scale, rotation, distortion }) =>
          `${depth}:${scale.join(':')}:${rotation}:${distortion}`
        )
      ).size
    ).toBe(28);
  });

  it('freezes every nested deep-space anchor scale', () => {
    for (const anchor of DEEP_SPACE_ANCHORS.filter(({ scale }) => scale)) {
      expect(Object.isFrozen(anchor.scale)).toBe(true);
      expect(() => {
        anchor.scale[0] = -1;
      }).toThrow(TypeError);
    }
  });
});

describe('deep-space system', () => {
  it('leaves ShaderMaterial built-in position and uv declarations to Three.js', () => {
    for (const shader of [dustVertexShader, nebulaVertexShader]) {
      expect(shader).not.toMatch(/\bin\s+vec3\s+position\s*;/);
      expect(shader).not.toMatch(/\bin\s+vec2\s+uv\s*;/);
      expect(shader).toContain('position.xy');
      expect(shader).toContain('vUv = uv;');
    }
  });

  it('assembles subsystems in the required depth order and configures the backdrop', () => {
    const { system, milkyWay } = createTestSystem();

    expect(system.group.children.map(({ name }) => name)).toEqual([
      'deep-space-background',
      'star-field',
      'deep-space-finite',
      'dust-field'
    ]);
    expect(system.group.children.map(({ renderOrder }) => renderOrder)).toEqual([
      -100,
      -50,
      0,
      50
    ]);

    const background = system.group.getObjectByName('deep-space-background');
    expect(background.material.side).toBe(BackSide);
    expect(background.material.depthWrite).toBe(false);
    expect(background.material.fog).toBe(false);
    expect(background.scale.toArray().every((value) => value > 0)).toBe(true);
    expect(background.rotation.toArray()).toEqual([0.08, -0.32, 0, 'XYZ']);
    expect(milkyWay.wrapS).toBe(RepeatWrapping);
    expect(milkyWay.repeat.x).toBe(1);
    expect(milkyWay.anisotropy).toBe(8);
  });

  it('uses owned alpha-shaped maps for every representative sprite family', () => {
    const { system } = createTestSystem();
    const representatives = [
      system.group.getObjectByName('anchor:orion-nebula'),
      system.group.getObjectByName('anchor:andromeda-galaxy'),
      system.group.getObjectByName('virgo:m87'),
      system.group.getObjectByName('distant-galaxy:0'),
      system.group.getObjectByName('layer:sirius')
    ];

    for (const sprite of representatives) {
      expect(sprite?.isSprite).toBe(true);
      const map = sprite.material.map;
      expect(map?.isDataTexture).toBe(true);
      expect(map.userData.generatedMarker).toBe(true);
      const { data, width, height } = map.image;
      const alphas = [];
      for (let offset = 3; offset < data.length; offset += 4) {
        alphas.push(data[offset]);
      }
      expect(Math.min(...alphas)).toBe(0);
      expect(Math.max(...alphas)).toBeGreaterThan(0);
      expect(data[3]).toBe(0);
      expect(data[(width - 1) * 4 + 3]).toBe(0);
      expect(data[((height - 1) * width) * 4 + 3]).toBe(0);
      expect(data[(width * height - 1) * 4 + 3]).toBe(0);
      const centerOffset = (
        (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4 + 3
      );
      expect(data[centerOffset]).toBeGreaterThan(0);
    }
  });

  it('keeps cosmic web imperceptible and phantom guides hidden until toggled', () => {
    const { system } = createTestSystem();
    const cosmicWeb = system.group.getObjectByName('cosmic-web');
    const phantomGuides = system.group.getObjectByName('phantom-depth-guides');

    expect(cosmicWeb.material.opacity).toBeLessThanOrEqual(0.015);
    expect(cosmicWeb.visible).toBe(false);
    expect(phantomGuides.visible).toBe(false);
    expect(phantomGuides.userData.task11Toggleable).toBe(true);
  });

  it('adds deterministic localized hero accents without lifting the full background', () => {
    const { system } = createTestSystem();
    const accents = system.group.getObjectByName('hero-deep-space-accents');

    expect(accents?.isGroup).toBe(true);
    expect(accents.children).toHaveLength(3);
    expect(accents.children.every((marker) => (
      marker.isSprite
      && marker.userData.heroAccent === true
      && marker.material.transparent === true
      && marker.material.depthWrite === false
    ))).toBe(true);
    expect(accents.getObjectByName('hero-accent:blue-stellar-knot'))
      .toBeDefined();
  });

  it('retains stable anchor and Virgo hover/search metadata', () => {
    const { system, hoverRegistry } = createTestSystem();
    const expectedIds = [
      ...DEEP_SPACE_ANCHORS.map(({ id }) => id),
      ...VIRGO_CLUSTER_MEMBERS.map(({ id }) => id)
    ];
    const metadataById = new Map(
      system.hoverObjects.map((object) => [object.userData.id, object.userData])
    );

    for (const id of expectedIds) {
      const metadata = metadataById.get(id);
      expect(metadata).toBeDefined();
      expect(metadata.hoverInfo.id).toBe(id);
      expect(metadata.searchText.length).toBeGreaterThan(0);
      expect(Number.isFinite(metadata.baseOpacity)).toBe(true);
      expect(metadata.baseScaleVector?.isVector3).toBe(true);
      expect(metadata.distanceLy == null || Number.isFinite(metadata.distanceLy)).toBe(true);
    }
    expect(hoverRegistry.register).toHaveBeenCalledTimes(system.hoverObjects.length);
    for (const [object, metadata] of hoverRegistry.register.mock.calls) {
      expect(object.userData).toBe(metadata);
    }
  });

  it('does not leak internal layer IDs into public-name search text', () => {
    const { system } = createTestSystem();
    const nearbySirius = system.group.getObjectByName('layer:sirius');

    expect(nearbySirius.userData.id).toBe('layer:sirius');
    expect(nearbySirius.userData.searchText).not.toContain('sirius');

    system.dispose();
  });

  it('exposes Task 7 named star points with aligned per-point metadata', () => {
    const { system, hoverRegistry } = createTestSystem();
    const namedPoints = system.group.getObjectByName('star-field-named');

    expect(system.hoverObjects).toContain(namedPoints);
    expect(namedPoints.userData.namedParticles).toHaveLength(2572);
    expect(
      namedPoints.userData.namedParticles.every(
        (particle, pointIndex) =>
          particle.pointIndex === pointIndex
          && particle.id === particle.hoverInfo.id
          && particle.searchText.length > 0
      )
    ).toBe(true);
    expect(hoverRegistry.register).toHaveBeenCalledWith(
      namedPoints,
      namedPoints.userData
    );
  });

  it('updates absolute time, backdrop position, size, and optional depth uniforms', () => {
    const { system, cameraPosition } = createTestSystem();
    const background = system.group.getObjectByName('deep-space-background');
    const dust = system.group.getObjectByName('dust-field');
    const nebulae = system.group.getObjectByName('nebula-field');
    const depthTexture = new Texture();

    system.update(1 / 60, 2500);
    expect(background.position.toArray()).toEqual(cameraPosition.toArray());
    expect(dust.material.uniforms.uTime.value).toBe(2.5);
    expect(nebulae.material.uniforms.uTime.value).toBe(2.5);

    system.resize(640, 360, 1.5);
    for (const material of [dust.material, nebulae.material]) {
      expect(material.uniforms.uDepthResolution.value.toArray()).toEqual([960, 540]);
    }

    system.setDepthContext({
      texture: depthTexture,
      cameraNear: 0.2,
      cameraFar: 12000
    });
    for (const material of [dust.material, nebulae.material]) {
      expect(material.depthTest).toBe(true);
      expect(material.uniforms.uHasDepth.value).toBe(true);
      expect(material.uniforms.uSceneDepth.value).toBe(depthTexture);
      expect(material.uniforms.uCameraNear.value).toBe(0.2);
      expect(material.uniforms.uCameraFar.value).toBe(12000);
    }

    system.setDepthContext(null);
    for (const material of [dust.material, nebulae.material]) {
      expect(material.depthTest).toBe(true);
      expect(material.uniforms.uHasDepth.value).toBe(false);
      expect(material.uniforms.uSceneDepth.value).toBeNull();
    }
  });

  it('disposes generated resources and registrations once without disposing injected textures', () => {
    const { system, milkyWay, hoverRegistry } = createTestSystem();
    const depthTexture = new Texture();
    system.setDepthContext({
      texture: depthTexture,
      cameraNear: 0.1,
      cameraFar: 10000
    });
    const dust = system.group.getObjectByName('dust-field');
    const geometryDispose = vi.spyOn(dust.geometry, 'dispose');
    const materialDispose = vi.spyOn(dust.material, 'dispose');
    const milkyWayDispose = vi.spyOn(milkyWay, 'dispose');
    const depthDispose = vi.spyOn(depthTexture, 'dispose');
    const generatedMaps = new Set();
    system.group.traverse((object) => {
      const map = object.material?.map;
      if (map?.userData.generatedMarker) generatedMaps.add(map);
    });
    expect(generatedMaps.size).toBeGreaterThan(3);
    const generatedMapDisposals = [...generatedMaps].map((map) =>
      vi.spyOn(map, 'dispose'));

    system.dispose();
    system.dispose();

    expect(geometryDispose).toHaveBeenCalledTimes(1);
    expect(materialDispose).toHaveBeenCalledTimes(1);
    expect(milkyWayDispose).not.toHaveBeenCalled();
    expect(depthDispose).not.toHaveBeenCalled();
    expect(
      generatedMapDisposals.every((spy) => spy.mock.calls.length === 1)
    ).toBe(true);
    expect(system.group.children).toHaveLength(0);
    expect(system.hoverObjects).toHaveLength(0);
    for (const cleanup of hoverRegistry.register.mock.results.map(({ value }) => value)) {
      expect(cleanup).toHaveBeenCalledTimes(1);
    }
  });

  it('unwinds registrations in reverse order on construction failure', () => {
    const milkyWay = new Texture();
    const milkyWayDispose = vi.spyOn(milkyWay, 'dispose');
    const cleanupCalls = [];
    let rejectedMaterialDispose;
    const hoverRegistry = {
      register: vi.fn((object) => {
        if (hoverRegistry.register.mock.calls.length === 6) {
          rejectedMaterialDispose = vi.spyOn(object.material, 'dispose');
          throw new Error('registry rejected anchor');
        }
        const callIndex = hoverRegistry.register.mock.calls.length;
        return vi.fn(() => cleanupCalls.push(callIndex));
      })
    };

    expect(() => createDeepSpace({
      textures: { milkyWay },
      quality: TEST_QUALITY,
      hoverRegistry,
      maxAnisotropy: 8,
      cameraProvider: () => ({ position: new Vector3() })
    })).toThrow('registry rejected anchor');

    expect(cleanupCalls).toEqual([5, 4, 3, 2, 1]);
    expect(rejectedMaterialDispose).toHaveBeenCalledTimes(1);
    expect(milkyWayDispose).not.toHaveBeenCalled();
  });
});
