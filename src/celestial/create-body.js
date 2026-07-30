import {
  ClampToEdgeWrapping,
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  RGBAFormat,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  UnsignedByteType
} from 'three';
import { FLAGSHIP_QUALITY } from '../config/quality.js';
import { auToSceneRadius, clamp, mulberry32 } from '../lib/math.js';
import { buildSearchText } from '../lib/search.js';
import { spinAngleAt } from './orbits.js';

const EARTH_TEXTURE_KEYS = Object.freeze([
  'earthDay',
  'earthNight',
  'earthNormal',
  'earthOceanMask',
  'earthCloudAlpha'
]);

const GIANT_TEXTURE_KEYS = new Set(['jupiter', 'saturn', 'uranus', 'neptune']);

export function bodyVisualRadius(radiusKm) {
  if (!Number.isFinite(radiusKm) || radiusKm <= 0) {
    throw new TypeError('Body radiusKm must be a positive finite number.');
  }
  return clamp(2.8 + Math.log10(radiusKm) * 2.25, 4.2, 31);
}

export function requiredTextureKeys(definition) {
  if (definition?.id === 'planet:earth' || definition?.textureKey === 'earth') {
    return [...EARTH_TEXTURE_KEYS];
  }
  if (definition?.id === 'moon:luna' || definition?.textureKey === 'moon') {
    return ['moonAlbedo'];
  }
  if (!definition?.textureKey) {
    throw new TypeError(
      `${definition?.id ?? definition?.name ?? 'Celestial definition'} requires textureKey.`
    );
  }
  return [`${definition.textureKey}Albedo`];
}

export function applyTextureAnisotropy(texture, anisotropy) {
  if (!texture) return;
  texture.anisotropy = Math.max(1, Number.isFinite(anisotropy) ? anisotropy : 1);
  texture.needsUpdate = true;
}

function formatPeriod(days) {
  if (days < 370) return `${days.toFixed(days < 100 ? 1 : 0)} 天`;
  return `${(days / 365.256).toFixed(1)} 年`;
}

function formatRotation(days) {
  const absoluteDays = Math.abs(days);
  if (absoluteDays < 1) return `${(absoluteDays * 24).toFixed(1)} 小时`;
  return `${absoluteDays.toFixed(absoluteDays < 10 ? 2 : 1)} 天`;
}

function formatDegrees(value) {
  return `${Number(value || 0).toFixed(Math.abs(value || 0) < 10 ? 2 : 1)}°`;
}

function publicHoverContent(definition) {
  if (definition.id === 'moon:luna') {
    return {
      kicker: '天然卫星 · 地月系统',
      detail: [
        `绕地 ${definition.periodDays.toFixed(2)} 天`,
        '同步自转',
        `平均距离 ${definition.orbitKm.toLocaleString('en-US')} km`
      ].join(' · ')
    };
  }

  const kicker = Number.isFinite(definition.orbitAu)
    ? `${definition.type} · ${definition.orbitAu} AU`
    : definition.type;
  const derivedDetail = [
    Number.isFinite(definition.periodDays)
      ? `公转 ${formatPeriod(definition.periodDays)}`
      : null,
    Number.isFinite(definition.rotationDays)
      ? `自转 ${formatRotation(definition.rotationDays)}`
      : null,
    Number.isFinite(definition.axialTiltDeg)
      ? `轴倾角 ${formatDegrees(definition.axialTiltDeg)}`
      : null
  ].filter(Boolean).join(' · ');
  return {
    kicker,
    detail: definition.detail?.trim() || derivedDetail
  };
}

export function createInteractionMetadata(definition, visualRadius) {
  const orbitRadius = definition.orbitRadius ??
    (Number.isFinite(definition.orbitAu)
      ? auToSceneRadius(definition.orbitAu)
      : undefined);
  const { kicker, detail } = publicHoverContent(definition);
  const hoverInfo = {
    id: definition.id,
    title: definition.name,
    name: definition.name,
    type: definition.type,
    kicker,
    detail
  };
  return {
    ...definition,
    id: definition.id,
    name: definition.name,
    type: definition.type,
    detail,
    hoverInfo,
    searchText: buildSearchText(hoverInfo),
    baseOpacity: 1,
    baseScaleVector: null,
    searchMatch: false,
    orbitRadius,
    visualRadius
  };
}

function attachMetadata(object, metadata, overrides = {}) {
  object.userData = {
    ...metadata,
    ...overrides,
    hoverInfo: metadata.hoverInfo,
    baseScaleVector: object.scale.clone()
  };
}

function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function ringDensityAt(type, radius, random) {
  const fineBands =
    Math.sin(radius * Math.PI * 182) * 0.08 +
    Math.sin(radius * Math.PI * 431 + 0.7) * 0.045 +
    (random() - 0.5) * 0.12;

  if (type === 'uranus') {
    const narrowRings = [0.16, 0.27, 0.43, 0.59, 0.76, 0.9]
      .reduce((sum, center, index) => {
        const width = index === 5 ? 0.012 : 0.006;
        const distance = (radius - center) / width;
        return sum + Math.exp(-distance * distance) * (0.48 + index * 0.06);
      }, 0);
    return clamp(0.025 + narrowRings + fineBands * 0.12, 0, 1);
  }

  const broadBands =
    0.52 +
    Math.sin(radius * Math.PI * 7.5 + 0.4) * 0.17 +
    Math.sin(radius * Math.PI * 21) * 0.08;
  const cassiniGap = 1 - 0.985 * Math.exp(-Math.pow((radius - 0.51) / 0.012, 8));
  const enckeStyleGap = 1 - 0.9 * Math.exp(-Math.pow((radius - 0.32) / 0.006, 6));
  const edgeFade =
    smoothstep(0, 0.035, radius) *
    (1 - smoothstep(0.965, 1, radius));
  return clamp((broadBands + fineBands) * cassiniGap * enckeStyleGap * edgeFade, 0, 1);
}

export function buildRingDensityData(type, sampleCount = 2048) {
  if (!Number.isInteger(sampleCount) || sampleCount < 2) {
    throw new TypeError('Ring sampleCount must be an integer of at least 2.');
  }
  const random = mulberry32(type === 'uranus' ? 0x55aa1029 : 0x6ca55111);
  const data = new Uint8Array(sampleCount * 4);
  for (let index = 0; index < sampleCount; index += 1) {
    const radius = index / (sampleCount - 1);
    const density = ringDensityAt(type, radius, random);
    const warm = type === 'saturn';
    const microColor = Math.round(Math.sin(radius * Math.PI * 93) * 8);
    data[index * 4] = clamp((warm ? 218 : 152) + microColor, 0, 255);
    data[index * 4 + 1] = clamp((warm ? 197 : 202) + microColor, 0, 255);
    data[index * 4 + 2] = clamp((warm ? 151 : 213) + microColor, 0, 255);
    data[index * 4 + 3] = Math.round(density * (warm ? 225 : 178));
  }
  return data;
}

function createRing(definition, visualRadius, metadata, anisotropy) {
  const isSaturn = definition.ring === 'saturn';
  const innerRadius = visualRadius * (isSaturn ? 1.55 : 1.42);
  const outerRadius = visualRadius * (isSaturn ? 2.55 : 1.95);
  const geometry = new RingGeometry(innerRadius, outerRadius, 512, 1);
  const positions = geometry.attributes.position;
  const uvs = geometry.attributes.uv;
  for (let index = 0; index < positions.count; index += 1) {
    const radius = Math.hypot(positions.getX(index), positions.getY(index));
    uvs.setXY(index, (radius - innerRadius) / (outerRadius - innerRadius), 0.5);
  }
  uvs.needsUpdate = true;

  const ringTexture = new DataTexture(
    buildRingDensityData(definition.ring),
    2048,
    1,
    RGBAFormat,
    UnsignedByteType
  );
  ringTexture.colorSpace = SRGBColorSpace;
  ringTexture.wrapS = ClampToEdgeWrapping;
  ringTexture.wrapT = ClampToEdgeWrapping;
  ringTexture.minFilter = LinearFilter;
  ringTexture.magFilter = LinearFilter;
  ringTexture.generateMipmaps = false;
  ringTexture.needsUpdate = true;
  applyTextureAnisotropy(ringTexture, anisotropy);

  const material = new MeshStandardMaterial({
    map: ringTexture,
    transparent: true,
    opacity: isSaturn ? 0.92 : 0.72,
    alphaTest: 0.018,
    depthWrite: false,
    side: DoubleSide,
    roughness: 0.76,
    metalness: 0
  });
  const ring = new Mesh(geometry, material);
  ring.name = `${definition.id}:rings`;
  ring.rotation.x = Math.PI / 2;
  attachMetadata(ring, metadata, {
    isRing: true,
    innerRadius,
    outerRadius,
    visualRadius: outerRadius,
    baseOpacity: material.opacity
  });
  return { ring, ringTexture };
}

export function createCelestialBody({ definition, textures, anisotropy }) {
  if (!definition) throw new TypeError('createCelestialBody requires a definition.');
  if (!(textures instanceof Map)) {
    throw new TypeError('createCelestialBody textures must be a Map.');
  }

  const key = definition.id === 'moon:luna' ? 'moon' : definition.textureKey;
  const albedo = textures.get(`${key}Albedo`);
  if (!albedo) {
    throw new Error(`Missing required celestial texture: ${key}Albedo`);
  }
  const normal = textures.get(`${key}Normal`) ?? null;
  const roughnessMap = textures.get(`${key}Roughness`) ?? null;
  for (const texture of [albedo, normal, roughnessMap]) {
    applyTextureAnisotropy(texture, anisotropy);
  }

  const visualRadius = definition.visualRadius ?? bodyVisualRadius(definition.radiusKm);
  const metadata = createInteractionMetadata(definition, visualRadius);
  const group = new Group();
  group.name = definition.id;
  attachMetadata(group, metadata);

  const axialTiltFrame = new Group();
  axialTiltFrame.name = 'axialTiltFrame';
  axialTiltFrame.rotation.z = (definition.axialTiltDeg ?? 0) * Math.PI / 180;
  group.add(axialTiltFrame);

  const geometry = new SphereGeometry(
    visualRadius,
    FLAGSHIP_QUALITY.sphereSegments[0],
    FLAGSHIP_QUALITY.sphereSegments[1]
  );
  const material = new MeshStandardMaterial({
    map: albedo,
    normalMap: normal,
    roughnessMap,
    roughness: GIANT_TEXTURE_KEYS.has(key) ? 0.68 : 0.9,
    metalness: 0
  });
  const surface = new Mesh(geometry, material);
  surface.name = `${definition.id}:surface`;
  attachMetadata(surface, metadata);
  axialTiltFrame.add(surface);

  const hoverObjects = [surface];
  const ownedGeometries = [geometry];
  const ownedMaterials = [material];
  const ownedTextures = [];
  if (definition.ring) {
    const { ring, ringTexture } = createRing(
      definition,
      visualRadius,
      metadata,
      anisotropy
    );
    axialTiltFrame.add(ring);
    hoverObjects.push(ring);
    ownedGeometries.push(ring.geometry);
    ownedMaterials.push(ring.material);
    ownedTextures.push(ringTexture);
  }

  let disposed = false;
  return {
    group,
    surface,
    hoverObjects,
    update(delta, now, date = new Date()) {
      surface.rotation.y = spinAngleAt(date, definition);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      for (const ownedGeometry of ownedGeometries) ownedGeometry.dispose();
      for (const ownedMaterial of ownedMaterials) ownedMaterial.dispose();
      for (const ownedTexture of ownedTextures) ownedTexture.dispose();
      group.clear();
    }
  };
}
