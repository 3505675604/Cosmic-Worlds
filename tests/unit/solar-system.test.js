import { describe, expect, it, vi } from 'vitest';
import {
  AdditiveBlending,
  Group,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector3
} from 'three';
import {
  bodyVisualRadius,
  requiredTextureKeys
} from '../../src/celestial/create-body.js';
import { EARTH_MOON, SOLAR_BODIES } from '../../src/data/bodies.js';
import { scaleLevelToDistance } from '../../src/lib/math.js';
import { createSolarSystem } from '../../src/space/create-solar-system.js';

const HERO_SHOT = Object.freeze({
  targetBody: 'planet:earth',
  yaw: 0.34,
  pitch: 0.12,
  scaleLevel: 42,
  keyLightDirection: [-0.34, 0.36, 0.87],
  earthScreenCoverage: 0.46,
  backgroundRotation: [0.08, -0.32, 0]
});
const FIXED_DATE = new Date('2026-07-29T00:00:00Z');

function createTextures() {
  const keys = new Set([
    ...SOLAR_BODIES.flatMap(requiredTextureKeys),
    ...requiredTextureKeys(EARTH_MOON)
  ]);
  return new Map([...keys].map((key) => [key, new Texture()]));
}

function createCamera() {
  const camera = new PerspectiveCamera(62, 16 / 9, 0.01, 16000);
  const distance = scaleLevelToDistance(HERO_SHOT.scaleLevel);
  const cp = Math.cos(HERO_SHOT.pitch);
  camera.position.set(
    Math.sin(HERO_SHOT.yaw) * cp * distance,
    Math.sin(HERO_SHOT.pitch) * distance,
    Math.cos(HERO_SHOT.yaw) * cp * distance
  );
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  return camera;
}

function createFixture(overrides = {}) {
  const scene = new Scene();
  const textures = createTextures();
  const hoverRegistry = {
    register: vi.fn(),
    index: vi.fn()
  };
  const system = createSolarSystem({
    scene,
    textures,
    hoverRegistry,
    maxAnisotropy: 8,
    quality: { maxAnisotropy: 16 },
    heroShot: HERO_SHOT,
    camera: createCamera(),
    ...overrides
  });
  return { scene, textures, hoverRegistry, system };
}

describe('flagship solar-system composition', () => {
  it('keeps a restrained fill light so the day surface remains readable', () => {
    const { system } = createFixture();
    const ambient = system.group.getObjectByName('solar-ambient-light');

    expect(ambient.intensity).toBeGreaterThanOrEqual(0.35);
    expect(ambient.intensity).toBeLessThanOrEqual(0.5);
    system.dispose();
  });

  it('creates and registers every catalog body, Moon, Sun, and both rings exactly once', () => {
    const { system, hoverRegistry } = createFixture();
    const pickableIds = system.hoverObjects.map((object) => object.userData.id);

    expect(system.group.parent).not.toBeNull();
    expect(system.hoverObjects).toHaveLength(14);
    expect(new Set(pickableIds)).toEqual(new Set([
      'star:sun',
      ...SOLAR_BODIES.map(({ id }) => id),
      EARTH_MOON.id
    ]));
    expect(
      system.hoverObjects.filter((object) => object.userData.isRing)
        .map((object) => object.userData.id)
    ).toEqual(['planet:saturn', 'planet:uranus']);
    expect(hoverRegistry.register).toHaveBeenCalledTimes(14);
    expect(new Set(hoverRegistry.register.mock.calls.map(([object]) => object)).size)
      .toBe(14);
    expect(hoverRegistry.index).toHaveBeenCalledTimes(1);
    expect(hoverRegistry.index.mock.calls[0][0].userData.id).toBe('planet:earth');

    system.dispose();
  });

  it('derives the one-time Earth presentation scale from the approved perspective coverage', () => {
    const { system } = createFixture();
    const earthRoot = system.group.getObjectByName('planet:earth');
    const presentationRoot = system.group.getObjectByName(
      'earth-moon:presentation-root'
    );
    const earthScaleRoot = system.group.getObjectByName(
      'planet:earth:hero-scale'
    );
    const earthLayers = [];
    earthRoot.traverse((object) => {
      if (object.userData.id === 'planet:earth') earthLayers.push(object);
    });
    const earthSurface = system.hoverObjects.find(
      (object) => object.name === 'planet:earth:surface'
    );
    const moonRoot = system.group.getObjectByName('moon:luna');

    expect(system.hero.distance).toBeCloseTo(2018.7254453550374, 10);
    expect(system.hero.earthBaseVisualRadius).toBeCloseTo(11.359467111434594, 12);
    expect(system.hero.scale).toBeCloseTo(49.11915321978366, 10);
    expect(system.hero.effectiveRadius).toBeCloseTo(557.9674055416491, 10);
    expect(system.hero.surfaceFocusDistance).toBeCloseTo(
      system.hero.distance - system.hero.effectiveRadius,
      12
    );
    expect(earthRoot.scale.toArray()).toEqual([
      1,
      1,
      1
    ]);
    expect(earthScaleRoot.scale.toArray()).toEqual([
      system.hero.scale,
      system.hero.scale,
      system.hero.scale
    ]);
    expect(earthRoot.parent).toBe(earthScaleRoot);
    expect(earthScaleRoot.parent).toBe(presentationRoot);
    expect(earthRoot.userData.baseScaleVector.toArray())
      .toEqual(earthScaleRoot.scale.toArray());
    expect(earthSurface.userData.baseScaleVector.toArray())
      .toEqual(earthScaleRoot.scale.toArray());
    for (const layer of earthLayers) {
      expect(layer.userData.visualRadius).toBeCloseTo(system.hero.effectiveRadius, 10);
    }
    expect(moonRoot.scale.toArray()).toEqual([1, 1, 1]);
    expect(earthRoot.getObjectByName('moon:luna')).toBeUndefined();
    expect(presentationRoot.getObjectByName('moon:luna')).toBe(moonRoot);

    system.dispose();
  });

  it('keeps the Moon on a real local inclined orbit inside the Earth presentation root', () => {
    const { system } = createFixture();
    const presentationRoot = system.group.getObjectByName(
      'earth-moon:presentation-root'
    );
    const earthOrbitPivot = system.group.getObjectByName(
      'planet:earth:orbit-pivot'
    );
    const heroOffset = system.group.getObjectByName('moon:luna:hero-offset');
    const orbitPlane = system.group.getObjectByName('moon:luna:orbit-plane');
    const moonPivot = system.group.getObjectByName('moon:luna:orbit-pivot');
    const earthRoot = system.group.getObjectByName('planet:earth');
    const moonRoot = system.group.getObjectByName('moon:luna');
    const firstOffset = heroOffset.position.clone();

    expect(presentationRoot.parent).toBe(earthOrbitPivot);
    expect(heroOffset.parent).toBe(presentationRoot);
    expect(orbitPlane.parent).toBe(heroOffset);
    expect(moonPivot.parent).toBe(orbitPlane);
    expect(moonRoot.parent).toBe(moonPivot);
    expect(moonRoot.position.length()).toBeCloseTo(EARTH_MOON.orbitRadius, 12);
    expect(orbitPlane.rotation.z).toBeCloseTo(
      EARTH_MOON.orbitTiltDeg * Math.PI / 180,
      12
    );
    for (const component of moonRoot.getWorldScale(new Vector3()).toArray()) {
      expect(component).toBeCloseTo(1, 12);
    }
    expect(
      moonRoot.getWorldPosition(new Vector3()).distanceTo(
        system.hero.placements[EARTH_MOON.id]
      )
    ).toBeLessThan(1e-8);

    system.update(1 / 60, 12_500, FIXED_DATE);
    const firstPresentationPosition = presentationRoot.getWorldPosition(new Vector3());
    const firstRelativeMoon = moonRoot.getWorldPosition(new Vector3())
      .sub(earthRoot.getWorldPosition(new Vector3()));
    system.update(1 / 60, 13_500, new Date('2026-08-29T00:00:00Z'));
    const laterPresentationPosition = presentationRoot.getWorldPosition(new Vector3());
    const laterRelativeMoon = moonRoot.getWorldPosition(new Vector3())
      .sub(earthRoot.getWorldPosition(new Vector3()));

    expect(firstPresentationPosition.distanceTo(laterPresentationPosition))
      .toBeGreaterThan(0);
    expect(firstRelativeMoon.distanceTo(laterRelativeMoon))
      .toBeLessThanOrEqual(EARTH_MOON.orbitRadius * 2 + 1e-8);
    expect(heroOffset.position.toArray()).toEqual(firstOffset.toArray());
    expect(moonRoot.position.length()).toBeCloseTo(EARTH_MOON.orbitRadius, 12);

    system.dispose();
  });

  it('uses camera right/up/forward offsets for the four supporting hero bodies', () => {
    const { system } = createFixture();
    const camera = createCamera();
    const forward = camera.getWorldDirection(new Vector3()).normalize();
    const right = new Vector3().crossVectors(forward, camera.up).normalize();
    const up = new Vector3().crossVectors(right, forward).normalize();
    const target = system.hero.target.clone();
    const component = (id, axis) =>
      system.hero.placements[id].clone().sub(target).dot(axis);

    expect(component('planet:jupiter', right)).toBeLessThan(0);
    expect(component('planet:jupiter', up)).toBeGreaterThan(0);
    expect(component('planet:jupiter', forward)).toBeGreaterThan(0);
    expect(component('planet:mars', right)).toBeGreaterThan(0);
    expect(component('planet:mars', up)).toBeGreaterThan(0);
    expect(component('moon:luna', right)).toBeLessThan(0);
    expect(component('moon:luna', up)).toBeLessThan(0);
    expect(component('moon:luna', forward)).toBeLessThan(0);
    expect(component('planet:ceres', right)).toBeGreaterThan(0);
    expect(component('planet:ceres', up)).toBeLessThan(0);
    expect(component('planet:ceres', forward)).toBeGreaterThan(0);

    system.dispose();
  });

  it('uses presentation-only scale roots for supporting planets without moving their centers', () => {
    const { system } = createFixture();
    const expectedScales = {
      'planet:jupiter': 9,
      'planet:mars': 12,
      'planet:ceres': 10
    };

    for (const [id, scale] of Object.entries(expectedScales)) {
      const definition = SOLAR_BODIES.find((body) => body.id === id);
      const scaleRoot = system.group.getObjectByName(`${id}:presentation-scale`);
      const bodyRoot = system.group.getObjectByName(id);
      const bodyWorld = bodyRoot.getWorldPosition(new Vector3());
      const worldScale = bodyRoot.getWorldScale(new Vector3());

      expect(scaleRoot).not.toBeNull();
      expect(bodyRoot.parent).toBe(scaleRoot);
      expect(scaleRoot.scale.toArray()).toEqual([scale, scale, scale]);
      expect(bodyWorld.distanceTo(system.hero.placements[id])).toBeLessThan(1e-8);
      for (const componentValue of worldScale.toArray()) {
        expect(componentValue).toBeCloseTo(scale, 12);
      }
      expect(bodyRoot.userData.visualRadius).toBeCloseTo(
        bodyVisualRadius(definition.radiusKm) * scale,
        10
      );
    }

    const moon = system.group.getObjectByName('moon:luna');
    for (const componentValue of moon.getWorldScale(new Vector3()).toArray()) {
      expect(componentValue).toBeCloseTo(1, 12);
    }
    system.dispose();
  });

  it('keeps hero orbit guides barely perceptible behind the composition', () => {
    const { system } = createFixture();
    const guides = [];
    system.group.traverse((object) => {
      if (object.name.includes('orbit-guide')) guides.push(object);
    });

    expect(guides.length).toBeGreaterThanOrEqual(SOLAR_BODIES.length + 1);
    for (const guide of guides) {
      expect(guide.material.transparent).toBe(true);
      expect(guide.material.depthWrite).toBe(false);
      expect(guide.material.opacity).toBeGreaterThan(0);
      expect(guide.material.opacity).toBeLessThanOrEqual(0.008);
    }
    system.dispose();
  });

  it('renders the Sun with an animated granular surface and additive radial corona', () => {
    const { system } = createFixture();
    const sun = system.group.getObjectByName('star:sun');
    const surface = sun.getObjectByName('star:sun:surface');
    const corona = sun.getObjectByName('star:sun:corona');

    expect(surface.material.isShaderMaterial).toBe(true);
    expect(surface.geometry.type).toBe('CircleGeometry');
    expect(surface.material.uniforms.uTime.value).toBe(0);
    expect(surface.material.uniforms.uRotation.value).toBe(0);
    expect(corona?.isSprite).toBe(true);
    expect(corona.material.blending).toBe(AdditiveBlending);
    expect(corona.material.depthTest).toBe(true);
    expect(corona.material.depthWrite).toBe(false);
    expect(corona.material.map?.isDataTexture).toBe(true);
    expect(corona.scale.x).toBeGreaterThan(64);

    system.update(1 / 60, 12_500, FIXED_DATE);
    expect(surface.material.uniforms.uTime.value).toBeCloseTo(12.5, 12);
    expect(surface.material.uniforms.uRotation.value).not.toBe(0);
    system.dispose();
  });

  it('places a distance-calibrated live Sun light along the approved key direction', () => {
    const { system } = createFixture();
    const sunRoot = system.group.getObjectByName('star:sun');
    const sunLight = sunRoot.getObjectByName('sun-key-light');
    const ambient = system.group.getObjectByName('solar-ambient-light');
    const earthWorld = system.hero.placements['planet:earth'];
    const expected = new Vector3(...HERO_SHOT.keyLightDirection).normalize();
    const actual = sunRoot.position.clone().sub(earthWorld).normalize();
    const cameraFacing = createCamera().position
      .sub(earthWorld)
      .normalize();
    const distance = sunRoot.position.distanceTo(earthWorld);
    const deliveredIntensity = sunLight.intensity / Math.pow(
      distance,
      sunLight.decay
    );

    expect(actual.x).toBeCloseTo(expected.x, 12);
    expect(actual.y).toBeCloseTo(expected.y, 12);
    expect(actual.z).toBeCloseTo(expected.z, 12);
    expect(actual.dot(cameraFacing)).toBeGreaterThanOrEqual(0.72);
    expect(actual.dot(cameraFacing)).toBeLessThanOrEqual(0.82);
    expect(sunLight?.isPointLight).toBe(true);
    expect(deliveredIntensity).toBeGreaterThan(ambient.intensity * 4);
    expect(sunLight.userData.referenceDistance).toBeCloseTo(distance, 12);
    expect(sunLight.userData.targetIntensity).toBeCloseTo(
      deliveredIntensity,
      12
    );

    system.dispose();
  });

  it('updates real orbit pivots without mutating frozen catalog definitions', () => {
    const before = JSON.stringify({ bodies: SOLAR_BODIES, moon: EARTH_MOON });
    const { system } = createFixture();
    const earthPivot = system.group.getObjectByName('planet:earth:orbit-pivot');
    const moonPivot = system.group.getObjectByName('moon:luna:orbit-pivot');

    system.update(1 / 60, 12_500, FIXED_DATE);
    const firstEarthAngle = earthPivot.rotation.y;
    const firstMoonAngle = moonPivot.rotation.y;
    system.update(1 / 60, 13_500, new Date('2026-07-30T00:00:00Z'));

    expect(earthPivot.rotation.y).not.toBe(firstEarthAngle);
    expect(moonPivot.rotation.y).not.toBe(firstMoonAngle);
    expect(JSON.stringify({ bodies: SOLAR_BODIES, moon: EARTH_MOON })).toBe(before);
    expect(Object.isFrozen(SOLAR_BODIES)).toBe(true);
    expect(Object.isFrozen(EARTH_MOON)).toBe(true);

    system.dispose();
  });

  it('disposes generated resources once, detaches, and preserves shared manifest textures', () => {
    const { scene, textures, system } = createFixture();
    const sharedTexture = textures.get('earthDay');
    const sharedDispose = vi.spyOn(sharedTexture, 'dispose');
    const sun = system.group.getObjectByName('star:sun:surface');
    const corona = system.group.getObjectByName('star:sun:corona');
    const geometryDispose = vi.spyOn(sun.geometry, 'dispose');
    const materialDispose = vi.spyOn(sun.material, 'dispose');
    const coronaMaterialDispose = vi.spyOn(corona.material, 'dispose');
    const coronaTextureDispose = vi.spyOn(corona.material.map, 'dispose');

    system.dispose();
    system.dispose();

    expect(system.group.parent).toBeNull();
    expect(scene.children).not.toContain(system.group);
    expect(geometryDispose).toHaveBeenCalledTimes(1);
    expect(materialDispose).toHaveBeenCalledTimes(1);
    expect(coronaMaterialDispose).toHaveBeenCalledTimes(1);
    expect(coronaTextureDispose).toHaveBeenCalledTimes(1);
    expect(sharedDispose).not.toHaveBeenCalled();
    expect(system.hoverObjects).toHaveLength(0);
  });

  it('unwinds transactionally when a later catalog body cannot be created', () => {
    const scene = new Group();
    const textures = createTextures();
    textures.delete('neptuneAlbedo');

    expect(() => createSolarSystem({
      scene,
      textures,
      hoverRegistry: { register: vi.fn(), index: vi.fn() },
      maxAnisotropy: 1,
      quality: { maxAnisotropy: 1 },
      heroShot: HERO_SHOT,
      camera: createCamera()
    })).toThrow('neptuneAlbedo');
    expect(scene.children).toHaveLength(0);
  });
});
