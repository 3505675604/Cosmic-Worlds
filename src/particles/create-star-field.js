import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  GLSL3,
  Group,
  Points,
  ShaderMaterial
} from 'three';
import { buildSearchText } from '../lib/search.js';
import { lyToSceneRadius } from '../lib/math.js';
import {
  starFragmentShader,
  starVertexShader
} from '../shaders/star.glsl.js';
import { buildStarAttributes } from './star-attributes.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const BACKGROUND_BATCHES = Object.freeze([
  Object.freeze({
    tier: 'far',
    seedOffset: 0x1f123bb5,
    radiusMin: 4200,
    radiusMax: 10000,
    minPointSize: 1.25,
    maxPointSize: 7,
    tierMode: 0
  }),
  Object.freeze({
    tier: 'mid',
    seedOffset: 0x5f356495,
    radiusMin: 1800,
    radiusMax: 6500,
    minPointSize: 1.5,
    maxPointSize: 14,
    tierMode: 1
  }),
  Object.freeze({
    tier: 'near',
    seedOffset: 0x2c1b3c6d,
    radiusMin: 650,
    radiusMax: 3200,
    minPointSize: 1.8,
    maxPointSize: 24,
    tierMode: 2
  })
]);

function validateFieldOptions(catalog, quality, seed) {
  if (!catalog || !Array.isArray(catalog.visible) || !Array.isArray(catalog.indexed)) {
    throw new TypeError('catalog must contain visible and indexed arrays.');
  }
  if (!quality?.particles) {
    throw new TypeError('quality.particles is required.');
  }
  for (const tier of ['far', 'mid', 'near']) {
    if (!Number.isInteger(quality.particles[tier]) || quality.particles[tier] < 0) {
      throw new TypeError(`quality.particles.${tier} must be a non-negative integer.`);
    }
  }
  if (!Number.isFinite(seed)) {
    throw new TypeError('seed must be finite.');
  }
}

function createGeometry(attributes) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(attributes.positions, 3));
  geometry.setAttribute('aColor', new BufferAttribute(attributes.colors, 3));
  geometry.setAttribute('aSize', new BufferAttribute(attributes.sizes, 1));
  geometry.setAttribute('aSeed', new BufferAttribute(attributes.seeds, 1));
  geometry.setAttribute('aTemperature', new BufferAttribute(attributes.temperatures, 1));
  geometry.setAttribute('aSpikeCount', new BufferAttribute(attributes.spikeCounts, 1));
  geometry.setAttribute('aTwinkleRate', new BufferAttribute(attributes.twinkleRates, 1));
  return geometry;
}

function createMaterial({ minPointSize, maxPointSize, tierMode }) {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uViewportHeight: { value: 1 },
      uPixelRatio: { value: 1 },
      uMinPointSize: { value: minPointSize },
      uMaxPointSize: { value: maxPointSize },
      uTierMode: { value: tierMode }
    },
    vertexShader: starVertexShader,
    fragmentShader: starFragmentShader,
    glslVersion: GLSL3,
    transparent: true,
    premultipliedAlpha: true,
    blending: AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: true
  });
}

function createPoints(name, attributes, materialOptions) {
  const points = new Points(
    createGeometry(attributes),
    createMaterial(materialOptions)
  );
  points.name = name;
  points.frustumCulled = false;
  return points;
}

function setColorAttribute(attributes, index, colorValue, brightness) {
  const color = new Color(colorValue);
  const offset = index * 3;
  attributes.colors[offset] = color.r * brightness;
  attributes.colors[offset + 1] = color.g * brightness;
  attributes.colors[offset + 2] = color.b * brightness;
}

function setPosition(attributes, index, x, y, z) {
  const offset = index * 3;
  attributes.positions[offset] = x;
  attributes.positions[offset + 1] = y;
  attributes.positions[offset + 2] = z;
}

function formatLightYears(distanceLy) {
  return `${Number(distanceLy).toLocaleString('zh-CN', {
    maximumFractionDigits: 4
  })} 光年`;
}

function placeVisibleStar(attributes, item, index, total) {
  const radius = lyToSceneRadius(item.distanceLy);
  const angle = index * GOLDEN_ANGLE;
  const band = (index / Math.max(1, total - 1)) * 2 - 1;
  const y = band * Math.min(1260, radius * 0.46) + Math.sin(index * 1.91) * 90;
  const horizontal = Math.sqrt(Math.max(0.08, 1 - band * band));
  const x = Math.cos(angle) * radius * horizontal;
  const z = Math.sin(angle) * radius * horizontal;
  const normalization = radius / Math.max(0.000001, Math.hypot(x, y, z));
  setPosition(
    attributes,
    index,
    x * normalization,
    y * normalization,
    z * normalization
  );
  setColorAttribute(attributes, index, item.color, 1.08);
  attributes.sizes[index] = Math.max(2.4, item.scale * 0.28);
}

function placeIndexedParticle(attributes, particle, localIndex, pointIndex) {
  const catalogBand = particle.catalog === 'Messier'
    ? 0
    : particle.catalog === 'NGC'
      ? 1
      : 2;
  const radius = 820 + Math.sqrt(localIndex + 1) * 76 + catalogBand * 240;
  const arm = localIndex % 5;
  const angle = localIndex * GOLDEN_ANGLE + arm * 0.42 + radius * 0.0022;
  const band = ((localIndex % 97) / 96) * 2 - 1;
  const y = band * (260 + catalogBand * 180) + Math.sin(localIndex * 0.37) * 52;
  const wave = Math.sin(angle * 3.1 + catalogBand) * 110;
  setPosition(
    attributes,
    pointIndex,
    Math.cos(angle) * (radius + wave),
    y,
    Math.sin(angle) * (radius + wave)
  );

  const color = particle.catalog === 'Messier'
    ? '#fff0bd'
    : particle.catalog === 'NGC'
      ? (localIndex % 3 === 0 ? '#d9eaff' : '#bfe7ff')
      : (localIndex % 2 === 0 ? '#ffd0f1' : '#c8c3ff');
  const brightness = 0.68 + ((localIndex * 37) % 100) / 230;
  setColorAttribute(attributes, pointIndex, color, brightness);
  attributes.sizes[pointIndex] = particle.catalog === 'Messier'
    ? 5.8
    : 2.45 + ((localIndex * 17) % 10) * 0.22;
}

function createNamedBatch(catalog, seed) {
  const namedCatalog = [...catalog.visible, ...catalog.indexed];
  const attributes = buildStarAttributes({
    count: namedCatalog.length,
    seed: seed + 0x6a09e667,
    radiusMin: 800,
    radiusMax: 9800,
    tier: 'named'
  });
  const namedParticles = new Array(namedCatalog.length);

  catalog.visible.forEach((item, pointIndex) => {
    placeVisibleStar(attributes, item, pointIndex, catalog.visible.length);
    const hoverInfo = {
      id: item.id,
      kicker: `${item.type} · ${item.designation}`,
      title: `${item.name} ${item.latin}`,
      name: item.name,
      latin: item.latin,
      designation: item.designation,
      detail: `${formatLightYears(item.distanceLy)} · ${item.constellation} · 真实恒星名称`
    };
    namedParticles[pointIndex] = {
      id: item.id,
      pointIndex,
      hoverInfo,
      searchText: buildSearchText(hoverInfo)
    };
  });

  catalog.indexed.forEach((particle, localIndex) => {
    const pointIndex = catalog.visible.length + localIndex;
    placeIndexedParticle(attributes, particle, localIndex, pointIndex);
    const hoverInfo = {
      id: particle.id,
      kicker: `${particle.type} · ${particle.designation}`,
      title: particle.designation,
      name: particle.name,
      designation: particle.designation,
      detail: `${particle.detail} · 真实目录小粒子`
    };
    namedParticles[pointIndex] = {
      id: particle.id,
      pointIndex,
      hoverInfo,
      searchText: buildSearchText(hoverInfo)
    };
  });

  const points = createPoints(
    'star-field-named',
    attributes,
    {
      minPointSize: 1.9,
      maxPointSize: 32,
      tierMode: 2
    }
  );
  points.renderOrder = -3;
  points.userData.namedParticles = namedParticles;
  points.userData.raycastThreshold = 16;
  points.userData.searchText = namedParticles.map((item) => item.searchText).join(' ');
  points.userData.hoverInfo = {
    id: 'catalog:stellar-particles',
    kicker: '真实命名与编号目录',
    title: '恒星 / Messier / NGC / IC 星海',
    detail: `${namedParticles.length.toLocaleString('zh-CN')} 个稳定索引粒子`
  };
  return points;
}

export function createStarField({ catalog, quality, seed }) {
  validateFieldOptions(catalog, quality, seed);

  const group = new Group();
  group.name = 'star-field';
  const materials = [];
  const geometries = [];

  for (const batch of BACKGROUND_BATCHES) {
    const attributes = buildStarAttributes({
      count: quality.particles[batch.tier],
      seed: seed + batch.seedOffset,
      radiusMin: batch.radiusMin,
      radiusMax: batch.radiusMax,
      tier: batch.tier
    });
    const points = createPoints(
      `star-field-${batch.tier}`,
      attributes,
      batch
    );
    points.renderOrder = batch.tier === 'far' ? -6 : batch.tier === 'mid' ? -5 : -4;
    points.userData.tier = batch.tier;
    group.add(points);
    materials.push(points.material);
    geometries.push(points.geometry);
  }

  const namedPoints = createNamedBatch(catalog, seed);
  group.add(namedPoints);
  materials.push(namedPoints.material);
  geometries.push(namedPoints.geometry);
  const hoverObjects = [namedPoints];
  let disposed = false;

  function update(delta, now) {
    if (disposed) return;
    const safeNow = Number.isFinite(now) ? now : 0;
    const time = safeNow * 0.001;
    for (const material of materials) {
      material.uniforms.uTime.value = time;
    }
    group.rotation.y = time * 0.00018;
    group.rotation.x = Math.sin(time * 0.00006) * 0.012;
  }

  function resize(width, height, pixelRatio) {
    if (disposed) return;
    const viewportHeight = Number.isFinite(height) && height > 0 ? height : 1;
    const maxPixelRatio = Number.isFinite(quality.maxPixelRatio) && quality.maxPixelRatio > 0
      ? quality.maxPixelRatio
      : 2;
    const safePixelRatio = Number.isFinite(pixelRatio) && pixelRatio > 0
      ? Math.min(pixelRatio, maxPixelRatio)
      : 1;
    for (const material of materials) {
      material.uniforms.uViewportHeight.value = viewportHeight;
      material.uniforms.uPixelRatio.value = safePixelRatio;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.parent?.remove(group);
    for (const geometry of new Set(geometries)) geometry.dispose();
    for (const material of new Set(materials)) material.dispose();
    namedPoints.userData.namedParticles = [];
    namedPoints.userData.searchText = '';
    hoverObjects.splice(0);
    group.clear();
  }

  return {
    group,
    hoverObjects,
    update,
    resize,
    dispose
  };
}
