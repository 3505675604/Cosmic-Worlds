import {
  AdditiveBlending,
  AmbientLight,
  BufferGeometry,
  CircleGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  PointLight,
  RGBAFormat,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  UnsignedByteType,
  Vector3
} from 'three';
import {
  bodyVisualRadius,
  createCelestialBody
} from '../celestial/create-body.js';
import { createEarth } from '../celestial/create-earth.js';
import { orbitAngleAt, spinAngleAt } from '../celestial/orbits.js';
import { EARTH_MOON, SOLAR_BODIES } from '../data/bodies.js';
import { auToSceneRadius, scaleLevelToDistance } from '../lib/math.js';
import { buildSearchText } from '../lib/search.js';
import {
  sunFragmentShader,
  sunVertexShader
} from '../shaders/sun.glsl.js';

const HERO_COMPOSITION_DATE = new Date('2026-07-29T00:00:00Z');
const Y_AXIS = new Vector3(0, 1, 0);
const SUN_REFERENCE_DISTANCE = 1400;
const SUN_TARGET_INTENSITY = 2.45;
const SUN_DEFINITION = Object.freeze({
  id: 'star:sun',
  name: '太阳',
  type: '恒星',
  radiusKm: 696340,
  rotationDays: 25.38,
  spinPhaseDeg: 0,
  visualRadius: 32,
  detail: '半径 696,340 km · 自转约 25.38 天 · 太阳系主光源'
});
const SUPPORTING_OFFSETS = Object.freeze({
  'planet:jupiter': Object.freeze([-980, 410, 460]),
  'planet:mars': Object.freeze([850, 460, 300]),
  'moon:luna': Object.freeze([-850, -520, -180]),
  'planet:ceres': Object.freeze([800, -500, 360])
});
const SUPPORTING_PRESENTATION_SCALES = Object.freeze({
  'planet:jupiter': 9,
  'planet:mars': 12,
  'planet:ceres': 10
});

function validateOptions({
  scene,
  textures,
  hoverRegistry,
  maxAnisotropy,
  quality,
  heroShot,
  camera
}) {
  if (!scene?.isObject3D || typeof scene.add !== 'function') {
    throw new TypeError('createSolarSystem requires a Three.js scene.');
  }
  if (!(textures instanceof Map)) {
    throw new TypeError('createSolarSystem textures must be a Map.');
  }
  if (!hoverRegistry || typeof hoverRegistry.register !== 'function') {
    throw new TypeError('createSolarSystem requires a hoverRegistry.');
  }
  if (!Number.isFinite(maxAnisotropy) || maxAnisotropy < 1) {
    throw new TypeError('maxAnisotropy must be a finite positive number.');
  }
  if (!Number.isFinite(quality?.maxAnisotropy) || quality.maxAnisotropy < 1) {
    throw new TypeError('quality.maxAnisotropy must be a finite positive number.');
  }
  if (
    heroShot?.targetBody !== 'planet:earth'
    || !Number.isFinite(heroShot.scaleLevel)
    || !Number.isFinite(heroShot.earthScreenCoverage)
    || heroShot.earthScreenCoverage <= 0
    || !Array.isArray(heroShot.keyLightDirection)
    || heroShot.keyLightDirection.length !== 3
    || !heroShot.keyLightDirection.every(Number.isFinite)
  ) {
    throw new TypeError('heroShot must target planet:earth with valid scale and coverage.');
  }
  if (!camera?.isPerspectiveCamera || !Number.isFinite(camera.fov)) {
    throw new TypeError('createSolarSystem requires a PerspectiveCamera.');
  }
}

function cameraBasis(camera) {
  camera.updateWorldMatrix(true, false);
  const forward = camera.getWorldDirection(new Vector3()).normalize();
  const right = new Vector3().crossVectors(forward, camera.up).normalize();
  const up = new Vector3().crossVectors(right, forward).normalize();
  return { forward, right, up };
}

function cameraSpacePoint(target, basis, [x, y, z]) {
  return target.clone()
    .addScaledVector(basis.right, x)
    .addScaledVector(basis.up, y)
    .addScaledVector(basis.forward, z);
}

function createOrbitGuide(radius, color) {
  const segments = 192;
  const positions = new Float32Array(segments * 3);
  for (let index = 0; index < segments; index += 1) {
    const angle = index / segments * Math.PI * 2;
    positions[index * 3] = Math.cos(angle) * radius;
    positions[index * 3 + 1] = 0;
    positions[index * 3 + 2] = Math.sin(angle) * radius;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const material = new LineBasicMaterial({
    color: new Color(color),
    transparent: true,
    opacity: 0.004,
    depthWrite: false,
    blending: AdditiveBlending
  });
  const guide = new LineLoop(geometry, material);
  guide.name = `orbit-guide:${radius}`;
  guide.renderOrder = -1;
  guide.visible = false;
  return { guide, geometry, material };
}

function createCoronaTexture(size = 128) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const radius = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const innerGate = Math.max(0, Math.min(1, (radius - 0.3) / 0.13));
      const smoothGate = innerGate * innerGate * (3 - 2 * innerGate);
      const halo = Math.exp(-Math.max(0, radius - 0.34) * 4.4)
        * smoothGate;
      const rays = Math.pow(Math.abs(Math.cos(angle * 4)), 28)
        * Math.exp(-Math.max(0, radius - 0.28) * 4.5)
        * smoothGate;
      const edge = 1 - Math.max(0, Math.min(1, (radius - 0.72) / 0.28));
      const alpha = Math.max(
        0,
        Math.min(1, (halo * 0.38 + rays * 0.16) * edge)
      );
      const offset = (y * size + x) * 4;
      data[offset] = 255;
      data[offset + 1] = 238;
      data[offset + 2] = 188;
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
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function createSun(camera) {
  const group = new Group();
  group.name = SUN_DEFINITION.id;
  const geometry = new CircleGeometry(SUN_DEFINITION.visualRadius, 128);
  const material = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uRotation: { value: 0 }
    },
    vertexShader: sunVertexShader,
    fragmentShader: sunFragmentShader,
    toneMapped: true
  });
  const surface = new Mesh(geometry, material);
  surface.name = `${SUN_DEFINITION.id}:surface`;
  const coronaTexture = createCoronaTexture();
  const coronaMaterial = new SpriteMaterial({
    map: coronaTexture,
    color: new Color(1.65, 0.78, 0.24),
    opacity: 0.42,
    transparent: true,
    blending: AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false
  });
  const corona = new Sprite(coronaMaterial);
  corona.name = `${SUN_DEFINITION.id}:corona`;
  corona.scale.set(168, 168, 1);
  corona.renderOrder = -2;
  const hoverInfo = {
    id: SUN_DEFINITION.id,
    title: SUN_DEFINITION.name,
    name: SUN_DEFINITION.name,
    type: SUN_DEFINITION.type,
    kicker: '恒星 · 太阳系主光源',
    detail: SUN_DEFINITION.detail
  };
  const metadata = {
    ...SUN_DEFINITION,
    hoverInfo,
    searchText: buildSearchText(hoverInfo),
    baseOpacity: 1,
    baseScaleVector: surface.scale.clone(),
    searchMatch: false
  };
  surface.userData = metadata;
  group.userData = {
    ...metadata,
    baseScaleVector: group.scale.clone()
  };
  const light = new PointLight(
    0xffefc0,
    SUN_TARGET_INTENSITY * SUN_REFERENCE_DISTANCE ** 2,
    0,
    2
  );
  light.name = 'sun-key-light';
  light.userData.referenceDistance = SUN_REFERENCE_DISTANCE;
  light.userData.targetIntensity = SUN_TARGET_INTENSITY;
  group.add(corona, surface, light);
  let disposed = false;
  return {
    group,
    surface,
    update(_delta, now, date) {
      if (disposed) return;
      surface.quaternion.copy(camera.quaternion);
      material.uniforms.uTime.value = Number.isFinite(now) ? now * 0.001 : 0;
      material.uniforms.uRotation.value = spinAngleAt(date, SUN_DEFINITION);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      geometry.dispose();
      material.dispose();
      coronaMaterial.dispose();
      coronaTexture.dispose();
      group.clear();
    }
  };
}

function createPresentationScaleRoot(definition, handle) {
  const scale = SUPPORTING_PRESENTATION_SCALES[definition.id];
  if (!scale) return handle.group;

  const scaleRoot = new Group();
  const effectiveRadius = bodyVisualRadius(definition.radiusKm) * scale;
  scaleRoot.name = `${definition.id}:presentation-scale`;
  scaleRoot.scale.setScalar(scale);
  scaleRoot.userData = {
    id: scaleRoot.name,
    bodyId: definition.id,
    presentationScale: scale,
    visualRadius: effectiveRadius
  };
  handle.group.traverse((object) => {
    if (object.userData?.id === definition.id) {
      object.userData.visualRadius = effectiveRadius;
    }
  });
  scaleRoot.add(handle.group);
  return scaleRoot;
}

function heroPositionFor(definition, target, basis) {
  const supporting = SUPPORTING_OFFSETS[definition.id];
  if (supporting) return cameraSpacePoint(target, basis, supporting);
  if (definition.id === 'planet:earth') return target.clone();
  const radius = auToSceneRadius(definition.orbitAu);
  const angle = orbitAngleAt(HERO_COMPOSITION_DATE, definition);
  return target.clone()
    .addScaledVector(basis.right, Math.cos(angle) * radius)
    .addScaledVector(basis.forward, Math.sin(angle) * radius)
    .addScaledVector(basis.up, Math.sin(angle * 0.37) * radius * 0.04);
}

function applyHeroMetadata(earth, scale, effectiveRadius) {
  earth.group.traverse((object) => {
    if (object === earth.group || object.userData?.id === 'planet:earth') {
      object.userData.visualRadius = effectiveRadius;
      object.userData.baseScaleVector = new Vector3(scale, scale, scale);
    }
  });
}

export function createSolarSystem(options) {
  validateOptions(options);
  const {
    scene,
    textures,
    hoverRegistry,
    maxAnisotropy,
    quality,
    heroShot,
    camera
  } = options;
  const anisotropy = Math.min(maxAnisotropy, quality.maxAnisotropy);
  const group = new Group();
  group.name = 'solar-system';
  const hoverObjects = [];
  const childHandles = [];
  const orbitEntries = [];
  const cleanupLedger = [() => group.clear()];
  const target = new Vector3(0, 0, 0);
  const basis = cameraBasis(camera);
  const placements = {};
  let earth = null;
  let disposed = false;

  const distance = scaleLevelToDistance(heroShot.scaleLevel);
  const earthDefinition = SOLAR_BODIES.find(({ id }) => id === heroShot.targetBody);
  const earthBaseVisualRadius = bodyVisualRadius(earthDefinition.radiusKm);
  const requiredRadius = heroShot.earthScreenCoverage * distance
    * Math.tan((camera.fov * Math.PI / 180) / 2);
  const heroScale = requiredRadius / earthBaseVisualRadius;

  function own(cleanup) {
    cleanupLedger.push(cleanup);
  }

  function addOrbitingBody(
    definition,
    handle,
    desiredWorldPosition,
    orbitingObject = handle.group
  ) {
    const pivot = new Group();
    pivot.name = `${definition.id}:orbit-pivot`;
    const orbitRadius = definition.id === EARTH_MOON.id
      ? EARTH_MOON.orbitRadius
      : auToSceneRadius(definition.orbitAu);
    const initialAngle = orbitAngleAt(HERO_COMPOSITION_DATE, definition);
    const orbitVector = new Vector3(orbitRadius, 0, 0)
      .applyAxisAngle(Y_AXIS, initialAngle);
    pivot.position.copy(desiredWorldPosition).sub(orbitVector);
    pivot.rotation.y = initialAngle;
    pivot.userData = {
      id: definition.id,
      orbitRadius,
      anchorId: definition.id === EARTH_MOON.id ? 'planet:earth' : 'star:sun'
    };
    orbitingObject.position.set(orbitRadius, 0, 0);
    pivot.add(orbitingObject);
    group.add(pivot);

    const { guide, geometry, material } = createOrbitGuide(
      orbitRadius,
      definition.color
    );
    guide.position.copy(pivot.position);
    group.add(guide);
    own(() => {
      guide.removeFromParent();
      geometry.dispose();
      material.dispose();
    });
    orbitEntries.push({ definition, pivot, handle });
    return pivot;
  }

  function addEarthMoonPresentation(earthHandle, moonHandle) {
    const presentationRoot = new Group();
    presentationRoot.name = 'earth-moon:presentation-root';
    presentationRoot.userData = {
      id: 'earth-moon:presentation-root',
      anchorId: 'star:sun'
    };

    const earthScaleRoot = new Group();
    earthScaleRoot.name = 'planet:earth:hero-scale';
    earthScaleRoot.scale.setScalar(heroScale);
    earthScaleRoot.userData = {
      id: 'planet:earth:hero-scale',
      baseScaleVector: earthScaleRoot.scale.clone()
    };
    earthScaleRoot.add(earthHandle.group);
    presentationRoot.add(earthScaleRoot);

    const moonHeroOffset = new Group();
    moonHeroOffset.name = 'moon:luna:hero-offset';
    moonHeroOffset.userData = {
      id: 'moon:luna:hero-offset',
      anchorId: 'planet:earth'
    };
    const moonOrbitPlane = new Group();
    moonOrbitPlane.name = 'moon:luna:orbit-plane';
    moonOrbitPlane.rotation.z = EARTH_MOON.orbitTiltDeg * Math.PI / 180;
    const moonPivot = new Group();
    moonPivot.name = 'moon:luna:orbit-pivot';
    const moonAngle = orbitAngleAt(HERO_COMPOSITION_DATE, EARTH_MOON);
    moonPivot.rotation.y = moonAngle;
    moonPivot.userData = {
      id: EARTH_MOON.id,
      orbitRadius: EARTH_MOON.orbitRadius,
      anchorId: 'planet:earth'
    };
    moonHandle.group.position.set(EARTH_MOON.orbitRadius, 0, 0);
    moonPivot.add(moonHandle.group);
    moonOrbitPlane.add(moonPivot);
    moonHeroOffset.add(moonOrbitPlane);
    presentationRoot.add(moonHeroOffset);

    const moonLocalHeroPosition = new Vector3(EARTH_MOON.orbitRadius, 0, 0)
      .applyAxisAngle(Y_AXIS, moonAngle)
      .applyAxisAngle(
        new Vector3(0, 0, 1),
        EARTH_MOON.orbitTiltDeg * Math.PI / 180
      );
    const earthPivot = addOrbitingBody(
      earthDefinition,
      earthHandle,
      placements['planet:earth'],
      presentationRoot
    );
    presentationRoot.rotation.y = -earthPivot.rotation.y;
    orbitEntries.at(-1).counterRotatingRoot = presentationRoot;
    presentationRoot.updateWorldMatrix(true, true);
    const desiredMoonLocal = presentationRoot.worldToLocal(
      placements[EARTH_MOON.id].clone()
    );
    moonHeroOffset.position.copy(desiredMoonLocal).sub(moonLocalHeroPosition);
    presentationRoot.updateWorldMatrix(true, true);

    const { guide, geometry, material } = createOrbitGuide(
      EARTH_MOON.orbitRadius,
      EARTH_MOON.color
    );
    guide.name = 'moon:luna:orbit-guide';
    moonOrbitPlane.add(guide);
    own(() => {
      guide.removeFromParent();
      geometry.dispose();
      material.dispose();
    });
    orbitEntries.push({
      definition: EARTH_MOON,
      pivot: moonPivot,
      handle: moonHandle
    });
    earthPivot.userData.presentationRoot = presentationRoot.name;
  }

  function unwind() {
    for (const cleanup of cleanupLedger.splice(0).reverse()) {
      try {
        cleanup();
      } catch {
        // Continue releasing the remaining independently owned resources.
      }
    }
    childHandles.splice(0);
    hoverObjects.splice(0);
  }

  try {
    const ambient = new AmbientLight(0x6f7d96, 0.5);
    ambient.name = 'solar-ambient-light';
    group.add(ambient);

    const sun = createSun(camera);
    childHandles.push(sun);
    own(() => sun.dispose());
    placements[SUN_DEFINITION.id] = target.clone().add(
      new Vector3(...heroShot.keyLightDirection)
        .normalize()
        .multiplyScalar(SUN_REFERENCE_DISTANCE)
    );
    sun.group.position.copy(placements[SUN_DEFINITION.id]);
    group.add(sun.group);
    hoverObjects.push(sun.surface);

    for (const definition of SOLAR_BODIES) {
      const handle = definition.id === 'planet:earth'
        ? createEarth({
          definition,
          textures,
          sunPosition: sun.surface,
          anisotropy
        })
        : createCelestialBody({ definition, textures, anisotropy });
      childHandles.push(handle);
      own(() => handle.dispose());
      if (definition.id === 'planet:earth') {
        earth = handle;
        applyHeroMetadata(handle, heroScale, requiredRadius);
      }
      placements[definition.id] = heroPositionFor(definition, target, basis);
      if (definition.id !== 'planet:earth') {
        addOrbitingBody(
          definition,
          handle,
          placements[definition.id],
          createPresentationScaleRoot(definition, handle)
        );
      }
      hoverObjects.push(...handle.hoverObjects);
    }

    const moon = createCelestialBody({
      definition: EARTH_MOON,
      textures,
      anisotropy
    });
    childHandles.push(moon);
    own(() => moon.dispose());
    placements[EARTH_MOON.id] = heroPositionFor(EARTH_MOON, target, basis);
    addEarthMoonPresentation(earth, moon);
    hoverObjects.push(...moon.hoverObjects);

    for (const object of hoverObjects) {
      const cleanup = hoverRegistry.register(
        object,
        object.userData,
        { searchable: !object.userData.isRing }
      );
      if (typeof cleanup === 'function') own(cleanup);
    }
    if (typeof hoverRegistry.index === 'function') {
      const cleanup = hoverRegistry.index(earth.group, earth.group.userData);
      if (typeof cleanup === 'function') own(cleanup);
    }

    scene.add(group);
    own(() => group.removeFromParent());
  } catch (error) {
    unwind();
    throw error;
  }

  function update(delta, now, date = new Date()) {
    if (disposed) return;
    for (const {
      definition,
      pivot,
      handle,
      counterRotatingRoot
    } of orbitEntries) {
      pivot.rotation.y = orbitAngleAt(date, definition);
      if (counterRotatingRoot) {
        counterRotatingRoot.rotation.y = -pivot.rotation.y;
      }
      handle.update(delta, now, date);
    }
    childHandles[0]?.update(delta, now, date);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    unwind();
  }

  return {
    group,
    hero: {
      distance,
      earthBaseVisualRadius,
      scale: heroScale,
      effectiveRadius: requiredRadius,
      surfaceFocusDistance: Math.max(1, distance - requiredRadius),
      target,
      placements
    },
    hoverObjects,
    update,
    dispose
  };
}
