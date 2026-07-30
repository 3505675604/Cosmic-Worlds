import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  RGBAFormat,
  RepeatWrapping,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  UnsignedByteType,
  Vector3
} from 'three';
import {
  DEEP_SPACE_ANCHORS,
  UNIVERSE_LAYERS
} from '../data/bodies.js';
import {
  REAL_VISIBLE_CATALOG,
  VIRGO_CLUSTER_MEMBERS,
  buildRealSmallParticleCatalog
} from '../data/catalog.js';
import { buildSearchText } from '../lib/search.js';
import { lyToSceneRadius, mulberry32 } from '../lib/math.js';
import { createDustField } from '../particles/create-dust-field.js';
import { createNebulaField } from '../particles/create-nebula-field.js';
import { createStarField } from '../particles/create-star-field.js';

const BACKGROUND_ROTATION = Object.freeze([0.08, -0.32, 0]);
const DEEP_SPACE_SEED = 0x5eedc0de;

function resolveTexture(textures, key) {
  return textures instanceof Map ? textures.get(key) : textures?.[key];
}

function validateOptions({ textures, quality, maxAnisotropy }) {
  if (!resolveTexture(textures, 'milkyWay')) {
    throw new TypeError('textures.milkyWay is required.');
  }
  if (!quality?.particles) {
    throw new TypeError('quality.particles is required.');
  }
  if (!Number.isInteger(quality.particles.dust) || quality.particles.dust < 0) {
    throw new TypeError('quality.particles.dust must be a non-negative integer.');
  }
  if (!Number.isFinite(maxAnisotropy) || maxAnisotropy < 1) {
    throw new TypeError('maxAnisotropy must be a finite positive number.');
  }
}

function formatLightYears(distanceLy) {
  return `${Number(distanceLy).toLocaleString('zh-CN', {
    maximumFractionDigits: 4
  })} 光年`;
}

function createMetadata(definition, object, {
  distanceLy = definition.distanceLy,
  detail = definition.detail,
  kicker = `${definition.type} · 深空参照`,
  visualRadius
} = {}) {
  const hoverInfo = {
    id: definition.id,
    kicker,
    title: definition.name,
    name: definition.name,
    detail: detail ?? (
      Number.isFinite(distanceLy)
        ? `${formatLightYears(distanceLy)} · 真实距离对数压缩显示`
        : definition.type
    )
  };
  const publicSearchInfo = { ...hoverInfo, id: undefined };
  const opacity = Number.isFinite(object.material?.opacity)
    ? object.material.opacity
    : 1;
  return {
    id: definition.id,
    hoverInfo,
    searchText: buildSearchText({
      ...publicSearchInfo,
      catalog: definition.catalog,
      designation: definition.designation,
      type: definition.type
    }),
    baseOpacity: opacity,
    baseScaleVector: object.scale.clone(),
    visualRadius: visualRadius ?? Math.max(object.scale.x, object.scale.y, object.scale.z),
    distanceLy,
    type: definition.type,
    color: definition.color,
    catalog: definition.catalog,
    morphology: definition.morphology
  };
}

function registerPickable({
  object,
  definition,
  hoverObjects,
  hoverRegistry,
  ownRegistration,
  metadataOptions
}) {
  Object.assign(
    object.userData,
    createMetadata(definition, object, metadataOptions)
  );
  hoverObjects.push(object);
  const unregister = hoverRegistry?.register?.(object, object.userData);
  if (typeof unregister === 'function') ownRegistration?.(unregister);
  return object;
}

function hashString(value) {
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function markerShapeKind(definition) {
  const identity = [
    definition.id,
    definition.textureKey,
    definition.morphology
  ].filter(Boolean).join(':').toLowerCase();
  if (identity.includes('nebula')) return 'nebula';
  if (
    identity.includes('galaxy')
    || identity.includes('virgo')
    || definition.morphology
  ) {
    return 'galaxy';
  }
  return 'stellar';
}

function shapedAlpha(kind, x, y, seed) {
  const phase = (seed % 4096) / 4096 * Math.PI * 2;
  if (kind === 'galaxy') {
    const cosine = Math.cos(phase);
    const sine = Math.sin(phase);
    const rotatedX = x * cosine - y * sine;
    const rotatedY = x * sine + y * cosine;
    const radius = Math.hypot(rotatedX / 0.94, rotatedY / 0.42);
    if (radius >= 1) return 0;
    const angle = Math.atan2(rotatedY, rotatedX);
    const arms = Math.pow(
      Math.max(0, 0.5 + 0.5 * Math.cos(angle * 2 - radius * 11 + phase)),
      2.4
    );
    const disk = Math.exp(-radius * radius * 3.4) * (0.42 + arms * 0.58);
    const core = Math.exp(-(
      rotatedX * rotatedX * 34 + rotatedY * rotatedY * 58
    ));
    return Math.min(1, disk * 0.82 + core);
  }

  if (kind === 'nebula') {
    const radius = Math.hypot(x / 0.92, y / 0.76);
    if (radius >= 1) return 0;
    const structure =
      Math.sin(x * 9.7 + phase)
      * Math.sin(y * 11.3 - phase * 0.7)
      + Math.sin((x + y) * 7.1 + phase * 1.3);
    const lobeA = Math.exp(-((x + 0.22) ** 2 * 5.2 + (y - 0.08) ** 2 * 7));
    const lobeB = Math.exp(-((x - 0.28) ** 2 * 8 + (y + 0.14) ** 2 * 5));
    const body = Math.max(0, 1 - radius) * (0.58 + structure * 0.12);
    return Math.min(1, Math.max(0, body + lobeA * 0.42 + lobeB * 0.36));
  }

  const radius = Math.hypot(x / 0.78, y / 0.92);
  if (radius >= 1) return 0;
  const glow = Math.exp(-radius * radius * 4.8);
  const core = Math.exp(-radius * radius * 48);
  const rays = Math.exp(-Math.abs(x) * 24) + Math.exp(-Math.abs(y) * 28);
  return Math.min(1, glow * 0.72 + core + rays * 0.08 * (1 - radius));
}

function createMarkerTexture(kind, seed) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let yIndex = 0; yIndex < size; yIndex += 1) {
    const y = (yIndex + 0.5) / size * 2 - 1;
    for (let xIndex = 0; xIndex < size; xIndex += 1) {
      const x = (xIndex + 0.5) / size * 2 - 1;
      const alpha = shapedAlpha(kind, x, y, seed);
      const offset = (yIndex * size + xIndex) * 4;
      data[offset] = 255;
      data[offset + 1] = 255;
      data[offset + 2] = 255;
      data[offset + 3] = Math.round(alpha * 255);
    }
  }
  const texture = new DataTexture(
    data,
    size,
    size,
    RGBAFormat,
    UnsignedByteType
  );
  texture.name = `generated-marker:${kind}:${seed}`;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.userData.generatedMarker = true;
  texture.userData.shapeKind = kind;
  texture.needsUpdate = true;
  return texture;
}

function createMarker(definition, scale, opacity, markerTextureFor) {
  const material = new SpriteMaterial({
    map: markerTextureFor(definition),
    color: new Color(definition.color),
    transparent: true,
    opacity,
    alphaTest: 0.002,
    depthTest: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: true
  });
  const marker = new Sprite(material);
  marker.name = definition.id;
  marker.scale.set(scale, scale, 1);
  marker.renderOrder = 2;
  return marker;
}

function createVirgoMembers({
  parent,
  hoverObjects,
  hoverRegistry,
  ownRegistration,
  trackVisual,
  markerTextureFor
}) {
  const group = new Group();
  group.name = 'virgo-cluster-members';
  group.scale.setScalar(0.72);

  for (const member of VIRGO_CLUSTER_MEMBERS) {
    const width = member.size * (
      member.morphology.includes('edge')
        ? 1.8
        : member.morphology.includes('interacting')
          ? 1.55
          : 1.15
    );
    const height = member.size * (
      member.morphology.includes('edge')
        ? 0.42
        : member.morphology.includes('elliptical')
          ? 0.95
          : 0.78
    );
    const sprite = createMarker(
      member,
      1,
      member.name === 'M87' ? 0.94 : 0.84,
      markerTextureFor
    );
    sprite.position.set(member.x, member.y, member.z);
    sprite.scale.set(width, height, 1);
    sprite.material.rotation = (
      member.x * 0.013 + member.z * 0.017
    ) % Math.PI;
    trackVisual(sprite);
    registerPickable({
      object: sprite,
      definition: member,
      hoverObjects,
      hoverRegistry,
      ownRegistration,
      metadataOptions: {
        distanceLy: 54000000,
        kicker: `${member.type} · ${member.catalog}`,
        detail: `${member.subgroup} · ${member.detail} · 室女座星系团成员`,
        visualRadius: member.size
      }
    });
    group.add(sprite);
  }

  parent.add(group);
  return group;
}

function createAnchor({
  anchor,
  index,
  hoverObjects,
  hoverRegistry,
  ownRegistration,
  trackVisual,
  markerTextureFor
}) {
  const group = new Group();
  group.name = `deep-space-${anchor.id}`;
  const radius = lyToSceneRadius(anchor.distanceLy);
  const angle = index * 1.31 + 0.45;
  group.position.set(
    Math.cos(angle) * radius,
    (index - 2) * 320,
    Math.sin(angle) * radius
  );

  let pickable;
  if (anchor.blackHole) {
    group.name = 'black-hole-accretion-system';
    const hole = new Mesh(
      new SphereGeometry(42, 32, 16),
      new MeshBasicMaterial({ color: 0x000000, depthWrite: true })
    );
    hole.name = `${anchor.id}:event-horizon`;
    const disk = new Mesh(
      new TorusGeometry(82, 7, 12, 96),
      new MeshBasicMaterial({
        color: new Color(anchor.color),
        transparent: true,
        opacity: 0.86,
        depthTest: true,
        depthWrite: false,
        blending: AdditiveBlending
      })
    );
    disk.name = `${anchor.id}:accretion-disk`;
    disk.rotation.x = Math.PI / 2.7;
    group.add(disk, hole);
    trackVisual(disk);
    trackVisual(hole);
    pickable = disk;
  } else if (anchor.horizon) {
    const shell = new Mesh(
      new SphereGeometry(220, 32, 16),
      new MeshBasicMaterial({
        color: new Color(anchor.color),
        transparent: true,
        opacity: 0.06,
        wireframe: true,
        depthTest: true,
        depthWrite: false,
        blending: AdditiveBlending
      })
    );
    shell.name = `${anchor.id}:horizon`;
    group.add(shell);
    trackVisual(shell);
    pickable = shell;
  } else {
    const marker = createMarker(
      anchor,
      anchor.scale ? Math.max(...anchor.scale) : 96,
      anchor.cluster ? 0.34 : 0.62,
      markerTextureFor
    );
    if (anchor.scale) marker.scale.set(anchor.scale[0], anchor.scale[1], 1);
    group.add(marker);
    trackVisual(marker);
    pickable = marker;
  }

  registerPickable({
    object: pickable,
    definition: anchor,
    hoverObjects,
    hoverRegistry,
    ownRegistration,
    metadataOptions: {
      visualRadius: anchor.scale ? Math.max(...anchor.scale) * 0.5 : 96
    }
  });

  if (anchor.cluster) {
    createVirgoMembers({
      parent: group,
      hoverObjects,
      hoverRegistry,
      ownRegistration,
      trackVisual,
      markerTextureFor
    });
  }
  return group;
}

function layeredPosition(item, index, total, band) {
  const scalarDistance = Number.isFinite(item.distanceLy)
    ? lyToSceneRadius(item.distanceLy)
    : 900 + Math.log10(1 + item.distanceAu) * 640;
  const angle = band * 1.17 + index * Math.PI * 2 / Math.max(1, total);
  return new Vector3(
    Math.cos(angle) * scalarDistance,
    (index - (total - 1) * 0.5) * 86 + band * 55,
    Math.sin(angle) * scalarDistance
  );
}

function createUniverseLayerMarkers({
  parent,
  hoverObjects,
  hoverRegistry,
  ownRegistration,
  trackVisual,
  markerTextureFor
}) {
  const group = new Group();
  group.name = 'universe-layer-markers';
  const bands = Object.values(UNIVERSE_LAYERS);

  bands.forEach((items, bandIndex) => {
    items.forEach((item, itemIndex) => {
      const marker = createMarker(
        item,
        18 + bandIndex * 8 + (itemIndex % 3) * 3,
        0.48 + bandIndex * 0.04,
        markerTextureFor
      );
      marker.position.copy(layeredPosition(item, itemIndex, items.length, bandIndex));
      trackVisual(marker);
      registerPickable({
        object: marker,
        definition: item,
        hoverObjects,
        hoverRegistry,
        ownRegistration,
        metadataOptions: {
          distanceLy: item.distanceLy,
          kicker: `${item.type} · 宇宙层级`,
          detail: item.detail
        }
      });
      group.add(marker);
    });
  });

  parent.add(group);
  return group;
}

function createDistantGalaxyMarkers(trackVisual, markerTextureFor) {
  const group = new Group();
  group.name = 'distant-galaxy-markers';
  const random = mulberry32(DEEP_SPACE_SEED + 17);
  const colors = ['#e9f3ff', '#ffe2a6', '#b9d8ff', '#ffd0f1'];

  for (let index = 0; index < 11; index += 1) {
    const marker = createMarker(
      { id: `distant-galaxy:${index}`, color: colors[index % colors.length] },
      1,
      0.2 + random() * 0.22,
      markerTextureFor
    );
    const radius = 3300 + random() * 4300;
    const angle = random() * Math.PI * 2;
    const width = 180 + random() * 460;
    marker.position.set(
      Math.cos(angle) * radius,
      (random() * 2 - 1) * 920,
      Math.sin(angle) * radius
    );
    marker.scale.set(width, width * (0.18 + random() * 0.22), 1);
    marker.material.rotation = random() * Math.PI;
    marker.renderOrder = -2;
    group.add(marker);
    trackVisual(marker);
  }
  return group;
}

function createHeroDeepSpaceAccents(
  trackVisual,
  markerTextureFor,
  cameraProvider
) {
  const group = new Group();
  group.name = 'hero-deep-space-accents';
  const camera = cameraProvider?.();
  const origin = camera?.position?.clone?.() ?? new Vector3();
  const forward = camera?.getWorldDirection
    ? camera.getWorldDirection(new Vector3()).normalize()
    : new Vector3(0, 0, -1);
  const right = new Vector3().crossVectors(
    forward,
    camera?.up ?? new Vector3(0, 1, 0)
  ).normalize();
  const up = new Vector3().crossVectors(right, forward).normalize();
  const accents = [
    {
      id: 'hero-accent:blue-nebula',
      color: [0.7, 1.2, 1.8],
      offset: [6200, -1900, 8800],
      scale: [1150, 1700],
      opacity: 0.11,
      rotation: 0.28
    },
    {
      id: 'hero-accent:blue-stellar-knot',
      color: [2.4, 2.7, 3.1],
      offset: [6250, -2050, 8700],
      scale: [180, 180],
      opacity: 0.62,
      rotation: 0
    },
    {
      id: 'hero-accent:warm-galaxy',
      color: [1.6, 0.95, 0.48],
      offset: [-6200, -900, 9000],
      scale: [720, 180],
      opacity: 0.32,
      rotation: 0.18
    }
  ];

  for (const accent of accents) {
    const marker = createMarker(
      { id: accent.id, color: '#ffffff' },
      1,
      accent.opacity,
      markerTextureFor
    );
    marker.position.copy(origin)
      .addScaledVector(forward, accent.offset[2])
      .addScaledVector(right, accent.offset[0])
      .addScaledVector(up, accent.offset[1]);
    marker.scale.set(accent.scale[0], accent.scale[1], 1);
    marker.material.color.setRGB(...accent.color);
    marker.material.rotation = accent.rotation;
    marker.renderOrder = -3;
    marker.userData.heroAccent = true;
    group.add(marker);
    trackVisual(marker);
  }
  return group;
}

function createCosmicWeb(trackVisual) {
  const random = mulberry32(DEEP_SPACE_SEED + 29);
  const nodes = Array.from({ length: 48 }, () => {
    const radius = 1800 + random() * 3900;
    const angle = random() * Math.PI * 2;
    return new Vector3(
      Math.cos(angle) * radius,
      (random() * 2 - 1) * 880,
      Math.sin(angle) * radius
    );
  });
  const positions = [];
  for (let index = 0; index < nodes.length; index += 1) {
    for (const step of [1, 7]) {
      const next = nodes[(index + step) % nodes.length];
      positions.push(...nodes[index].toArray(), ...next.toArray());
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const web = new LineSegments(
    geometry,
    new LineBasicMaterial({
      color: new Color('#70b9e6'),
      transparent: true,
      opacity: 0.012,
      depthTest: true,
      depthWrite: false,
      blending: AdditiveBlending
    })
  );
  web.name = 'cosmic-web';
  web.renderOrder = -4;
  web.visible = false;
  trackVisual(web);
  return web;
}

function createPhantomGuides(trackVisual) {
  const group = new Group();
  group.name = 'phantom-depth-guides';
  group.visible = false;
  group.userData.task11Toggleable = true;
  const radii = [720, 1380, 2360, 3720, 5480];
  radii.forEach((radius, index) => {
    const points = [];
    for (let segment = 0; segment < 96; segment += 1) {
      const angle = segment * Math.PI * 2 / 96;
      points.push(
        Math.cos(angle) * radius,
        (index - 2) * 34,
        Math.sin(angle) * radius * 0.62
      );
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    const guide = new LineLoop(
      geometry,
      new LineBasicMaterial({
        color: new Color(index % 2 ? '#9d8dff' : '#79dfff'),
        transparent: true,
        opacity: 0.006 + index * 0.0015,
        depthTest: true,
        depthWrite: false,
        blending: AdditiveBlending
      })
    );
    guide.name = `phantom-depth-guide:${index}`;
    guide.userData.baseOpacity = guide.material.opacity;
    group.add(guide);
    trackVisual(guide);
  });
  group.renderOrder = -8;
  return group;
}

function createBackground(milkyWay, anisotropy) {
  milkyWay.wrapS = RepeatWrapping;
  milkyWay.repeat.set(1, 1);
  milkyWay.offset.set(0, 0);
  milkyWay.anisotropy = anisotropy;
  milkyWay.needsUpdate = true;

  const background = new Mesh(
    new SphereGeometry(12000, 64, 32),
    new MeshBasicMaterial({
      map: milkyWay,
      color: new Color(0.82, 0.92, 1.08),
      side: BackSide,
      fog: false,
      depthTest: false,
      depthWrite: false,
      toneMapped: true
    })
  );
  background.name = 'deep-space-background';
  background.rotation.set(...BACKGROUND_ROTATION);
  background.renderOrder = -100;
  background.frustumCulled = false;
  return background;
}

export function createDeepSpace({
  textures,
  quality,
  hoverRegistry,
  maxAnisotropy,
  cameraProvider
}) {
  validateOptions({ textures, quality, maxAnisotropy });
  const milkyWay = resolveTexture(textures, 'milkyWay');
  const anisotropy = Math.max(
    1,
    Math.min(maxAnisotropy, quality.maxAnisotropy ?? maxAnisotropy)
  );
  const group = new Group();
  group.name = 'deep-space-system';
  const hoverObjects = [];
  const generatedGeometries = new Set();
  const generatedMaterials = new Set();
  const generatedTextures = new Set();
  const markerTextureCache = new Map();
  const cleanupLedger = [];
  let released = false;
  let disposed = false;
  let background;
  let starField;
  let nebulaField;
  let dustField;
  let finiteGroup;
  let anchorsGroup;

  function own(cleanup) {
    cleanupLedger.push(cleanup);
    return cleanup;
  }

  function release() {
    if (released) return;
    released = true;
    for (const cleanup of cleanupLedger.splice(0).reverse()) {
      try {
        cleanup();
      } catch {
        // Preserve the first construction/runtime failure while releasing all owners.
      }
    }
  }

  own(() => {
    group.parent?.remove(group);
    group.clear();
  });
  own(() => {
    for (const object of hoverObjects) object.userData = {};
    hoverObjects.splice(0);
  });
  own(() => markerTextureCache.clear());

  function markerTextureFor(definition) {
    const kind = markerShapeKind(definition);
    const definitionSeed = hashString(
      `${definition.id}:${definition.textureKey ?? ''}:${definition.morphology ?? ''}`
    );
    const semanticKey = definition.textureKey
      ?? definition.morphology
      ?? `variant-${definitionSeed % 4}`;
    const cacheKey = `${kind}:${semanticKey}`;
    let texture = markerTextureCache.get(cacheKey);
    if (!texture) {
      texture = createMarkerTexture(kind, hashString(cacheKey));
      markerTextureCache.set(cacheKey, texture);
      generatedTextures.add(texture);
      own(() => texture.dispose());
    }
    return texture;
  }

  function trackVisual(object) {
    object.traverse((child) => {
      if (child.geometry && !generatedGeometries.has(child.geometry)) {
        generatedGeometries.add(child.geometry);
        own(() => child.geometry.dispose());
      }
      const materials = Array.isArray(child.material)
        ? child.material
        : [child.material];
      for (const material of materials) {
        if (material && !generatedMaterials.has(material)) {
          generatedMaterials.add(material);
          own(() => material.dispose());
        }
      }
    });
  }

  function update(delta, now) {
    if (disposed) return;
    const camera = cameraProvider?.();
    if (camera?.position) background.position.copy(camera.position);
    starField.update(delta, now);
    nebulaField.update(delta, now);
    dustField.update(delta, now);
    const safeDelta = Number.isFinite(delta) ? delta : 0;
    anchorsGroup.rotation.y += safeDelta * 0.00035;
    finiteGroup.getObjectByName('phantom-depth-guides').rotation.y +=
      safeDelta * 0.00042;
  }

  function resize(width, height, pixelRatio) {
    if (disposed) return;
    const clampedPixelRatio = Number.isFinite(pixelRatio) && pixelRatio > 0
      ? Math.min(pixelRatio, quality.maxPixelRatio ?? pixelRatio)
      : 1;
    starField.resize(width, height, clampedPixelRatio);
    nebulaField.resize(width, height, clampedPixelRatio);
    dustField.resize(width, height, clampedPixelRatio);
  }

  function setDepthContext(context) {
    if (disposed) return;
    if (context !== null) {
      if (
        !context?.texture
        || !Number.isFinite(context.cameraNear)
        || !Number.isFinite(context.cameraFar)
        || context.cameraNear <= 0
        || context.cameraFar <= context.cameraNear
      ) {
        throw new TypeError(
          'depth context requires texture and finite cameraNear/cameraFar.'
        );
      }
    }
    nebulaField.setDepthContext(context);
    dustField.setDepthContext(context);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    release();
  }

  try {
    background = createBackground(milkyWay, anisotropy);
    trackVisual(background);
    background.onBeforeRender = (_renderer, _scene, camera) => {
      if (!disposed && camera?.position) background.position.copy(camera.position);
    };
    own(() => {
      background.onBeforeRender = () => {};
    });

    starField = createStarField({
      catalog: {
        visible: REAL_VISIBLE_CATALOG,
        indexed: buildRealSmallParticleCatalog()
      },
      quality,
      seed: DEEP_SPACE_SEED
    });
    own(() => starField.dispose());
    starField.group.renderOrder = -50;
    for (const object of starField.hoverObjects) {
      hoverObjects.push(object);
      const unregister = hoverRegistry?.register?.(object, object.userData);
      if (typeof unregister === 'function') own(unregister);
    }

    nebulaField = createNebulaField({
      count: 28,
      seed: DEEP_SPACE_SEED + 91
    });
    own(() => nebulaField.dispose());
    dustField = createDustField({
      count: quality.particles.dust,
      seed: DEEP_SPACE_SEED + 77
    });
    own(() => dustField.dispose());

    finiteGroup = new Group();
    finiteGroup.name = 'deep-space-finite';
    finiteGroup.renderOrder = 0;
    finiteGroup.add(nebulaField.mesh);

    anchorsGroup = new Group();
    anchorsGroup.name = 'deep-space-anchors';
    DEEP_SPACE_ANCHORS.forEach((anchor, index) => {
      anchorsGroup.add(createAnchor({
        anchor,
        index,
        hoverObjects,
        hoverRegistry,
        ownRegistration: own,
        trackVisual,
        markerTextureFor
      }));
    });
    finiteGroup.add(anchorsGroup);
    createUniverseLayerMarkers({
      parent: finiteGroup,
      hoverObjects,
      hoverRegistry,
      ownRegistration: own,
      trackVisual,
      markerTextureFor
    });
    finiteGroup.add(createDistantGalaxyMarkers(trackVisual, markerTextureFor));
    finiteGroup.add(createHeroDeepSpaceAccents(
      trackVisual,
      markerTextureFor,
      cameraProvider
    ));
    finiteGroup.add(createCosmicWeb(trackVisual));
    finiteGroup.add(createPhantomGuides(trackVisual));

    group.add(background, starField.group, finiteGroup, dustField.mesh);
  } catch (error) {
    disposed = true;
    release();
    throw error;
  }

  return {
    group,
    hoverObjects,
    update,
    resize,
    setDepthContext,
    dispose
  };
}
