import {
  AdditiveBlending,
  Group,
  Matrix3,
  Mesh,
  MeshPhysicalMaterial,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  Vector3
} from 'three';
import { FLAGSHIP_QUALITY } from '../config/quality.js';
import {
  nightLightsFragmentShader,
  nightLightsVertexShader
} from '../shaders/night-lights.glsl.js';
import {
  cloudsFragmentShader,
  cloudsVertexShader
} from '../shaders/clouds.glsl.js';
import { createAtmosphere } from './create-atmosphere.js';
import {
  applyTextureAnisotropy,
  bodyVisualRadius,
  createInteractionMetadata
} from './create-body.js';
import { spinAngleAt } from './orbits.js';

const LAND_ROUGHNESS = 0.82;
const WATER_ROUGHNESS = 0.7;
const NIGHT_SHELL_SCALE = 1.0015;
const EARTH_TEXTURE_PHASE_RAD = 2;
const CLOUD_DRIFT_RATE = 0.035;

export function earthSurfaceAngleAt(date, definition) {
  return spinAngleAt(date, definition) + EARTH_TEXTURE_PHASE_RAD;
}

export function oceanRoughnessAt(oceanMask) {
  const water = Math.min(1, Math.max(0, oceanMask));
  return LAND_ROUGHNESS + (WATER_ROUGHNESS - LAND_ROUGHNESS) * water;
}

function patchOceanSurface(material, oceanMask) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uOceanMask = { value: oceanMask };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D uOceanMask;'
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float earthMask = texture2D(uOceanMask, vMapUv).r;
        float earthWater = smoothstep(0.18, 0.82, earthMask);
        vec3 oceanFloor = vec3(0.010, 0.030, 0.065);
        vec3 liftedOcean = max(diffuseColor.rgb * 2.2, oceanFloor);
        diffuseColor.rgb = mix(diffuseColor.rgb, liftedOcean, earthWater);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.82, 0.70, earthWater);`
      );
  };
  material.customProgramCacheKey = () => 'earth-filtered-water-floor-v1';
  material.userData.oceanMaskStrategy = 'filtered-white-water-floor';
}

function attachLayerMetadata(mesh, layer, metadata, overrides = {}) {
  mesh.userData = {
    ...metadata,
    ...overrides,
    layer,
    hoverInfo: metadata.hoverInfo,
    baseScaleVector: mesh.scale.clone()
  };
}

function resolveSunWorldPosition(source, target) {
  if (source?.isObject3D) return source.getWorldPosition(target);
  if (source?.isVector3) return target.copy(source);
  return target.set(1, 0, 0);
}

export function createEarth({ definition, textures, sunPosition, anisotropy }) {
  if (!definition) throw new TypeError('createEarth requires a definition.');
  if (!(textures instanceof Map)) throw new TypeError('createEarth textures must be a Map.');

  const dayMap = textures.get('earthDay');
  const nightMap = textures.get('earthNight');
  const normalMap = textures.get('earthNormal');
  const oceanMask = textures.get('earthOceanMask');
  const cloudAlpha = textures.get('earthCloudAlpha');
  for (const [key, texture] of [
    ['earthDay', dayMap],
    ['earthNight', nightMap],
    ['earthNormal', normalMap],
    ['earthOceanMask', oceanMask],
    ['earthCloudAlpha', cloudAlpha]
  ]) {
    if (!texture) throw new Error(`Missing required Earth texture: ${key}`);
    applyTextureAnisotropy(texture, anisotropy);
  }
  cloudAlpha.wrapS = RepeatWrapping;
  cloudAlpha.needsUpdate = true;

  const visualRadius = definition.visualRadius ?? bodyVisualRadius(definition.radiusKm);
  const cloudDriftDefinition = {
    ...definition,
    rotationDays: definition.rotationDays / CLOUD_DRIFT_RATE,
    spinPhaseDeg: 0
  };
  const metadata = createInteractionMetadata(definition, visualRadius);
  const group = new Group();
  group.name = definition.id;
  group.userData = {
    ...metadata,
    baseScaleVector: group.scale.clone()
  };
  const axialTiltFrame = new Group();
  axialTiltFrame.name = 'axialTiltFrame';
  axialTiltFrame.rotation.z = (definition.axialTiltDeg ?? 0) * Math.PI / 180;
  group.add(axialTiltFrame);

  const surfaceGeometry = new SphereGeometry(
    visualRadius,
    FLAGSHIP_QUALITY.sphereSegments[0],
    FLAGSHIP_QUALITY.sphereSegments[1]
  );
  const surfaceMaterial = new MeshPhysicalMaterial({
    map: dayMap,
    normalMap,
    roughness: LAND_ROUGHNESS,
    metalness: 0,
    specularIntensity: 0.08
  });
  patchOceanSurface(surfaceMaterial, oceanMask);
  const surface = new Mesh(surfaceGeometry, surfaceMaterial);
  surface.name = `${definition.id}:surface`;
  attachLayerMetadata(surface, 'surface', metadata);

  const nightGeometry = new SphereGeometry(
    visualRadius * NIGHT_SHELL_SCALE,
    FLAGSHIP_QUALITY.sphereSegments[0],
    FLAGSHIP_QUALITY.sphereSegments[1]
  );
  const nightMaterial = new ShaderMaterial({
    uniforms: {
      uNightMap: { value: nightMap },
      uSunDirection: { value: new Vector3(1, 0, 0) },
      uWorldNormalMatrix: { value: new Matrix3() },
      uIntensity: { value: 1.2 }
    },
    vertexShader: nightLightsVertexShader,
    fragmentShader: nightLightsFragmentShader,
    blending: AdditiveBlending,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const night = new Mesh(nightGeometry, nightMaterial);
  night.name = `${definition.id}:night`;
  attachLayerMetadata(night, 'night', metadata, { baseOpacity: 1.2 });

  const cloudGeometry = new SphereGeometry(
    visualRadius * 1.012,
    FLAGSHIP_QUALITY.sphereSegments[0],
    FLAGSHIP_QUALITY.sphereSegments[1]
  );
  const cloudMaterial = new ShaderMaterial({
    uniforms: {
      uCloudAlpha: { value: cloudAlpha },
      uSunDirection: { value: new Vector3(1, 0, 0) },
      uOpacity: { value: 0.16 },
      uCloudLow: { value: 0.08 },
      uCloudHigh: { value: 0.74 }
    },
    vertexShader: cloudsVertexShader,
    fragmentShader: cloudsFragmentShader,
    blending: AdditiveBlending,
    transparent: true,
    depthTest: true,
    depthWrite: false
  });
  const clouds = new Mesh(cloudGeometry, cloudMaterial);
  clouds.name = `${definition.id}:clouds`;
  attachLayerMetadata(clouds, 'clouds', metadata, {
    baseOpacity: cloudMaterial.uniforms.uOpacity.value
  });

  const atmosphere = createAtmosphere({
    radius: visualRadius * 1.022,
    color: '#69b7ff',
    density: 0.62,
    sunPosition,
    opacity: 0.42
  });
  atmosphere.name = `${definition.id}:atmosphere`;
  attachLayerMetadata(atmosphere, 'atmosphere', metadata, { baseOpacity: 0.42 });

  const glow = createAtmosphere({
    radius: visualRadius * 1.045,
    color: '#88c9ff',
    density: 0.18,
    sunPosition,
    opacity: 0.08
  });
  glow.name = `${definition.id}:glow`;
  attachLayerMetadata(glow, 'glow', metadata, { baseOpacity: 0.08 });

  axialTiltFrame.add(surface, night, clouds, atmosphere, glow);

  const ownedMeshes = [surface, night, clouds, atmosphere, glow];
  const sunWorld = new Vector3();
  const bodyWorld = new Vector3();
  const sunDirection = new Vector3(1, 0, 0);
  const nightNormalMatrix = nightMaterial.uniforms.uWorldNormalMatrix.value;
  let disposed = false;

  return {
    group,
    surface,
    hoverObjects: [surface],
    update(delta, now, date = new Date()) {
      const surfaceAngle = earthSurfaceAngleAt(date, definition);
      surface.rotation.y = surfaceAngle;
      night.rotation.y = surfaceAngle;
      clouds.rotation.y = surfaceAngle
        + spinAngleAt(date, cloudDriftDefinition);

      group.updateWorldMatrix(true, true);
      resolveSunWorldPosition(sunPosition, sunWorld);
      group.getWorldPosition(bodyWorld);
      sunDirection.subVectors(sunWorld, bodyWorld);
      if (sunDirection.lengthSq() === 0) sunDirection.set(1, 0, 0);
      sunDirection.normalize();
      nightMaterial.uniforms.uSunDirection.value.copy(sunDirection);
      cloudMaterial.uniforms.uSunDirection.value.copy(sunDirection);
      atmosphere.material.uniforms.uSunDirection.value.copy(sunDirection);
      glow.material.uniforms.uSunDirection.value.copy(sunDirection);
      night.updateWorldMatrix(true, false);
      nightNormalMatrix.getNormalMatrix(night.matrixWorld);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      for (const mesh of ownedMeshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      group.clear();
    }
  };
}
