import { describe, expect, it, vi } from 'vitest';
import {
  AdditiveBlending,
  Group,
  LinearFilter,
  Object3D,
  RepeatWrapping,
  Texture,
  Vector3
} from 'three';
import {
  buildRingDensityData,
  createCelestialBody,
  requiredTextureKeys
} from '../../src/celestial/create-body.js';
import {
  createEarth,
  earthSurfaceAngleAt,
  oceanRoughnessAt
} from '../../src/celestial/create-earth.js';
import { orbitAngleAt, spinAngleAt } from '../../src/celestial/orbits.js';
import { EARTH_MOON, SOLAR_BODIES } from '../../src/data/bodies.js';
import { auToSceneRadius } from '../../src/lib/math.js';
import { atmosphereVertexShader } from '../../src/shaders/atmosphere.glsl.js';
import { cloudsFragmentShader } from '../../src/shaders/clouds.glsl.js';
import { nightLightsFragmentShader } from '../../src/shaders/night-lights.glsl.js';

const byId = (id) => SOLAR_BODIES.find((body) => body.id === id);

function textureSet(keys) {
  return new Map(keys.map((key) => [key, new Texture()]));
}

describe('celestial texture contracts', () => {
  it('requires exactly the five Earth hero maps in loading order', () => {
    expect(requiredTextureKeys(byId('planet:earth'))).toEqual([
      'earthDay',
      'earthNight',
      'earthNormal',
      'earthOceanMask',
      'earthCloudAlpha'
    ]);
  });

  it('maps generic albedo keys and the Moon without a textureKey', () => {
    expect(requiredTextureKeys(byId('planet:mars'))).toEqual(['marsAlbedo']);
    expect(requiredTextureKeys(EARTH_MOON)).toEqual(['moonAlbedo']);
  });
});

describe('atmosphere shader contract', () => {
  it('orients the rendered BackSide normal through Three FLIP_SIDED', () => {
    expect(atmosphereVertexShader).toMatch(
      /#ifdef FLIP_SIDED[\s\S]*worldNormal\s*=\s*-worldNormal;[\s\S]*#endif/
    );
    expect(atmosphereVertexShader).toContain('vWorldNormal = normalize(worldNormal);');
  });
});

describe('real-time orbit and spin math', () => {
  const j2000 = new Date('2000-01-01T12:00:00Z');

  it('uses deterministic J2000 orbit phase and a documented zero spin phase', () => {
    const earth = byId('planet:earth');
    expect(orbitAngleAt(j2000, earth)).toBeCloseTo(
      earth.meanLongitudeDeg * Math.PI / 180,
      12
    );
    expect(spinAngleAt(j2000, earth)).toBe(0);
    expect(orbitAngleAt(j2000, EARTH_MOON)).toBeCloseTo(
      EARTH_MOON.startDeg * Math.PI / 180,
      12
    );
  });

  it('keeps Venus retrograde and advances Earth orbit', () => {
    const earlier = new Date('2026-07-29T00:00:00Z');
    const later = new Date('2026-07-30T00:00:00Z');
    expect(spinAngleAt(later, byId('planet:venus')))
      .toBeLessThan(spinAngleAt(earlier, byId('planet:venus')));
    expect(orbitAngleAt(later, byId('planet:earth')))
      .toBeGreaterThan(orbitAngleAt(earlier, byId('planet:earth')));
  });

  it('rejects invalid dates and non-finite cycle periods', () => {
    expect(() => orbitAngleAt(new Date('invalid'), byId('planet:earth')))
      .toThrow(/valid Date/);
    expect(() => orbitAngleAt(j2000, { ...byId('planet:earth'), periodDays: Infinity }))
      .toThrow(/periodDays/);
    expect(() => spinAngleAt(j2000, { ...byId('planet:earth'), rotationDays: NaN }))
      .toThrow(/rotationDays/);
  });
});

describe('generic PBR body contract', () => {
  it('retains stable interaction metadata and the visual radius on pickable surfaces', () => {
    const definition = byId('planet:mars');
    const textures = textureSet(requiredTextureKeys(definition));
    const handle = createCelestialBody({ definition, textures, anisotropy: 8 });

    expect(handle.group.position.toArray()).toEqual([0, 0, 0]);
    expect(handle.group.userData).toMatchObject({
      id: definition.id,
      name: definition.name,
      type: definition.type,
      detail: '公转 1.9 年 · 自转 1.03 天 · 轴倾角 25.2°',
      orbitRadius: auToSceneRadius(definition.orbitAu),
      visualRadius: expect.any(Number)
    });
    expect(handle.surface.userData).toMatchObject({
      id: definition.id,
      name: definition.name,
      visualRadius: handle.group.userData.visualRadius,
      hoverInfo: expect.objectContaining({
        id: definition.id,
        kicker: '岩质行星 · 1.524 AU',
        detail: '公转 1.9 年 · 自转 1.03 天 · 轴倾角 25.2°'
      }),
      searchText: expect.stringContaining('公转 1.9 年'),
      baseOpacity: 1,
      searchMatch: false
    });
    expect(handle.surface.userData.baseScaleVector.toArray()).toEqual([1, 1, 1]);
    expect(handle.hoverObjects).toContain(handle.surface);
    expect(textures.get('marsAlbedo').anisotropy).toBe(8);
    handle.dispose();
  });

  it('keeps the Moon explicit visual and orbit radii without applying planet mappings', () => {
    const handle = createCelestialBody({
      definition: EARTH_MOON,
      textures: textureSet(requiredTextureKeys(EARTH_MOON)),
      anisotropy: 2
    });
    expect(handle.group.userData.visualRadius).toBe(EARTH_MOON.visualRadius);
    expect(handle.group.userData.orbitRadius).toBe(EARTH_MOON.orbitRadius);
    expect(handle.group.position.toArray()).toEqual([0, 0, 0]);
    expect(handle.surface.userData.hoverInfo).toMatchObject({
      id: EARTH_MOON.id,
      kicker: '天然卫星 · 地月系统',
      detail: '绕地 27.32 天 · 同步自转 · 平均距离 384,400 km'
    });
    expect(handle.surface.userData.searchText).toContain('地月系统');
    handle.dispose();
  });

  it('disposes owned resources once, detaches the group, and preserves shared textures', () => {
    const definition = byId('planet:saturn');
    const textures = textureSet(requiredTextureKeys(definition));
    const sharedTexture = textures.get('saturnAlbedo');
    const sharedDispose = vi.spyOn(sharedTexture, 'dispose');
    const parent = new Group();
    const handle = createCelestialBody({ definition, textures, anisotropy: 4 });
    parent.add(handle.group);
    const ring = handle.hoverObjects.find((object) => object.userData.isRing);
    const surfaceGeometryDispose = vi.spyOn(handle.surface.geometry, 'dispose');
    const surfaceMaterialDispose = vi.spyOn(handle.surface.material, 'dispose');
    const ringTextureDispose = vi.spyOn(ring.material.map, 'dispose');

    handle.dispose();
    handle.dispose();

    expect(handle.group.parent).toBeNull();
    expect(surfaceGeometryDispose).toHaveBeenCalledTimes(1);
    expect(surfaceMaterialDispose).toHaveBeenCalledTimes(1);
    expect(ringTextureDispose).toHaveBeenCalledTimes(1);
    expect(sharedDispose).not.toHaveBeenCalled();
  });
});

describe('Earth layers', () => {
  it('calibrates the texture prime meridian and gives clouds a slight independent drift', () => {
    const definition = byId('planet:earth');
    const textures = textureSet(requiredTextureKeys(definition));
    const handle = createEarth({
      definition,
      textures,
      sunPosition: new Vector3(100, 20, -50),
      anisotropy: 16
    });
    const radius = handle.group.userData.visualRadius;
    const layers = Object.fromEntries(
      handle.group.getObjectByName('axialTiltFrame').children
        .map((child) => [child.userData.layer, child])
    );

    expect([
      layers.surface.geometry.parameters.radius,
      layers.night.geometry.parameters.radius,
      layers.clouds.geometry.parameters.radius,
      layers.atmosphere.geometry.parameters.radius,
      layers.glow.geometry.parameters.radius
    ]).toEqual([
      radius,
      radius * 1.0015,
      radius * 1.012,
      radius * 1.022,
      radius * 1.045
    ]);
    expect(layers.atmosphere.material.uniforms.uOpacity.value)
      .toBeLessThanOrEqual(0.5);
    expect(layers.glow.material.uniforms.uOpacity.value)
      .toBeLessThanOrEqual(0.1);
    expect(handle.surface.userData.hoverInfo).toMatchObject({
      id: definition.id,
      kicker: '岩质行星 · 1 AU',
      detail: '公转 365 天 · 自转 23.9 小时 · 轴倾角 23.4°'
    });
    expect(handle.surface.userData.searchText).toContain('公转 365 天');

    const date = new Date('2026-07-29T00:00:00Z');
    handle.update(0.016, 0, date);
    const texturePhase = earthSurfaceAngleAt(date, definition)
      - spinAngleAt(date, definition);
    expect(texturePhase).toBeGreaterThan(1.5);
    expect(texturePhase).toBeLessThan(2.5);
    expect(layers.night.rotation.y).toBeCloseTo(layers.surface.rotation.y, 12);
    expect(layers.clouds.rotation.y).not.toBeCloseTo(layers.surface.rotation.y, 6);
    expect([...textures.values()].every((texture) => texture.anisotropy === 16)).toBe(true);
    handle.dispose();
  });

  it('uses a restrained roughness range with white water below black land', () => {
    expect(oceanRoughnessAt(1)).toBeGreaterThanOrEqual(0.68);
    expect(oceanRoughnessAt(1)).toBeLessThanOrEqual(0.78);
    expect(oceanRoughnessAt(0)).toBeGreaterThanOrEqual(0.8);
    expect(oceanRoughnessAt(0)).toBeLessThanOrEqual(0.86);
    expect(oceanRoughnessAt(1)).toBeLessThan(oceanRoughnessAt(0));
  });

  it('uses the white-water mask for a filtered deep-blue floor and narrow roughness contrast', () => {
    const definition = byId('planet:earth');
    const textures = textureSet(requiredTextureKeys(definition));
    const handle = createEarth({
      definition,
      textures,
      sunPosition: new Vector3(1, 0, 0),
      anisotropy: 1
    });
    expect(handle.surface.material.roughnessMap).toBeNull();
    expect(handle.surface.material.isMeshPhysicalMaterial).toBe(true);
    expect(handle.surface.material.roughness).toBe(oceanRoughnessAt(0));
    expect(handle.surface.material.specularIntensity).toBeLessThanOrEqual(0.12);
    expect(handle.surface.material.userData.oceanMaskStrategy).toBe(
      'filtered-white-water-floor'
    );
    const shader = {
      uniforms: {},
      fragmentShader: [
        '#include <common>',
        '#include <map_fragment>',
        '#include <roughnessmap_fragment>'
      ].join('\n')
    };
    handle.surface.material.onBeforeCompile(shader);
    expect(shader.uniforms.uOceanMask.value).toBe(
      textures.get('earthOceanMask')
    );
    expect(shader.fragmentShader).toContain(
      'float earthWater = smoothstep(0.18, 0.82, earthMask);'
    );
    expect(shader.fragmentShader).toContain(
      'vec3 liftedOcean = max(diffuseColor.rgb * 2.2, oceanFloor);'
    );
    expect(shader.fragmentShader).toContain(
      'diffuseColor.rgb = mix(diffuseColor.rgb, liftedOcean, earthWater);'
    );
    expect(shader.fragmentShader).toContain(
      'roughnessFactor = mix(0.82, 0.70, earthWater);'
    );
    handle.dispose();
  });

  it('keeps cloud alpha continuous and extracts only warm night luminance', () => {
    expect(cloudsFragmentShader).toContain(
      'sourceAlpha * smoothstep(uCloudLow, uCloudHigh, sourceAlpha)'
    );
    expect(cloudsFragmentShader).toContain(
      'float sunAmount = smoothstep(0.06, 0.62, nDotL);'
    );
    expect(cloudsFragmentShader).toContain('pow(sunAmount, 2.4)');
    expect(cloudsFragmentShader).not.toContain(
      'mix(0.22, 1.0, sunAmount)'
    );
    expect(nightLightsFragmentShader).toContain(
      'float luminance = dot(nightSample'
    );
    expect(nightLightsFragmentShader).toContain(
      'float cityLights = smoothstep(0.08, 0.55, luminance);'
    );
    expect(nightLightsFragmentShader).toContain(
      'cityLights = pow(cityLights, 1.35);'
    );
    expect(nightLightsFragmentShader).toContain('vec3 warmLights');
    expect(nightLightsFragmentShader).not.toContain(
      'nightLights.rgb * alpha'
    );
  });

  it('renders clouds as non-darkening sun-aware scattering', () => {
    const definition = byId('planet:earth');
    const textures = textureSet(requiredTextureKeys(definition));
    const handle = createEarth({
      definition,
      textures,
      sunPosition: new Vector3(1, 0, 0),
      anisotropy: 1
    });
    const clouds = handle.group
      .getObjectByName('axialTiltFrame')
      .children.find((layer) => layer.userData.layer === 'clouds');

    expect(clouds.material.isShaderMaterial).toBe(true);
    expect(clouds.material.blending).toBe(AdditiveBlending);
    expect(clouds.material.transparent).toBe(true);
    expect(clouds.material.depthWrite).toBe(false);
    expect(clouds.material.uniforms.uCloudAlpha.value).toBe(
      textures.get('earthCloudAlpha')
    );
    expect(clouds.material.uniforms.uCloudAlpha.value.wrapS).toBe(
      RepeatWrapping
    );
    expect(clouds.material.uniforms.uOpacity.value).toBeGreaterThanOrEqual(0.12);
    expect(clouds.material.uniforms.uOpacity.value).toBeLessThanOrEqual(0.16);
    expect(clouds.material.uniforms.uCloudLow.value).toBeGreaterThanOrEqual(0.05);
    expect(clouds.material.uniforms.uCloudLow.value).toBeLessThanOrEqual(0.12);
    expect(clouds.material.uniforms.uCloudHigh.value).toBeGreaterThanOrEqual(0.7);
    expect(clouds.material.uniforms.uCloudHigh.value).toBeLessThanOrEqual(0.8);
    handle.dispose();
  });

  it('derives night and atmosphere sun direction from sun world minus body world', () => {
    const definition = byId('planet:earth');
    const textures = textureSet(requiredTextureKeys(definition));
    const sun = new Object3D();
    sun.position.set(20, 5, -10);
    const scene = new Group();
    scene.add(sun);
    const handle = createEarth({
      definition,
      textures,
      sunPosition: sun,
      anisotropy: 1
    });
    handle.group.position.set(4, 1, -2);
    scene.add(handle.group);
    scene.updateMatrixWorld(true);
    handle.update(0.016, 0, new Date('2026-07-29T00:00:00Z'));

    const expected = new Vector3(16, 4, -8).normalize();
    const layers = handle.group.getObjectByName('axialTiltFrame').children;
    const night = layers.find((layer) => layer.userData.layer === 'night');
    const clouds = layers.find((layer) => layer.userData.layer === 'clouds');
    const atmosphere = layers.find((layer) => layer.userData.layer === 'atmosphere');
    for (const actual of [
      night.material.uniforms.uSunDirection.value,
      clouds.material.uniforms.uSunDirection.value,
      atmosphere.material.uniforms.uSunDirection.value
    ]) {
      expect(actual.x).toBeCloseTo(expected.x, 12);
      expect(actual.y).toBeCloseTo(expected.y, 12);
      expect(actual.z).toBeCloseTo(expected.z, 12);
    }
    handle.dispose();
  });
});

describe('seeded radial rings', () => {
  it('creates deterministic 2048-sample bands with primary gaps and microvariation', () => {
    const first = buildRingDensityData('saturn');
    const second = buildRingDensityData('saturn');
    expect(first).toHaveLength(2048 * 4);
    expect([...first]).toEqual([...second]);

    const alphaAt = (normalizedRadius) =>
      first[Math.round(normalizedRadius * 2047) * 4 + 3];
    expect(alphaAt(0.51)).toBeLessThan(20);
    expect(alphaAt(0.32)).toBeLessThan(45);

    const microBand = Array.from({ length: 32 }, (_, index) => alphaAt(0.68 + index / 2048));
    expect(new Set(microBand).size).toBeGreaterThan(8);
  });

  it('samples rings by normalized radius with intentional linear filtering', () => {
    const definition = byId('planet:saturn');
    const handle = createCelestialBody({
      definition,
      textures: textureSet(requiredTextureKeys(definition)),
      anisotropy: 7
    });
    const ring = handle.hoverObjects.find((object) => object.userData.isRing);
    const positions = ring.geometry.attributes.position;
    const uvs = ring.geometry.attributes.uv;
    const innerRadius = ring.userData.innerRadius;
    const outerRadius = ring.userData.outerRadius;

    for (let index = 0; index < positions.count; index += 97) {
      const radius = Math.hypot(positions.getX(index), positions.getY(index));
      const expectedU = (radius - innerRadius) / (outerRadius - innerRadius);
      expect(uvs.getX(index)).toBeCloseTo(expectedU, 5);
    }
    expect(ring.material.map.minFilter).toBe(LinearFilter);
    expect(ring.material.map.magFilter).toBe(LinearFilter);
    expect(ring.material.map.anisotropy).toBe(7);
    expect(ring.rotation.x).toBeCloseTo(Math.PI / 2, 12);
    handle.dispose();
  });
});
