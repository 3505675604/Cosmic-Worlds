import { Vector2 } from 'three';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GRADING_SHADER } from './grading-shader.js';

const DEFAULT_CONSTRUCTORS = Object.freeze({
  EffectComposer,
  RenderPass,
  BokehPass,
  UnrealBloomPass,
  ShaderPass,
  OutputPass,
  SMAAPass,
});

function deepFreeze(value) {
  for (const child of Object.values(value)) {
    if (child && typeof child === 'object' && !Object.isFrozen(child)) {
      deepFreeze(child);
    }
  }
  return Object.freeze(value);
}

function requirePositive(value, label) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be a finite positive number`);
  }
  return value;
}

function materialBlocksDepth(material) {
  const materials = Array.isArray(material) ? material : [material];
  return materials.some(
    (candidate) => candidate?.transparent === true
      || candidate?.depthWrite === false
  );
}

export function withOpaqueDepthParticipants(scene, renderDepth) {
  if (typeof renderDepth !== 'function') {
    throw new TypeError('renderDepth must be a function');
  }
  if (typeof scene?.traverse !== 'function') return renderDepth();

  const hidden = [];
  scene.traverse((object) => {
    if (object?.visible !== true) return;
    const excludedPrimitive = object.isPoints || object.isSprite || object.isLine;
    const excludedMaterial = object.isMesh && materialBlocksDepth(object.material);
    if (!excludedPrimitive && !excludedMaterial) return;
    object.visible = false;
    hidden.push(object);
  });

  try {
    return renderDepth();
  } finally {
    for (const object of hidden) object.visible = true;
  }
}

export function createPostSettings(quality) {
  if (!quality?.bloom || !quality?.depthOfField) {
    throw new TypeError('quality must define bloom and depthOfField settings');
  }

  const { threshold, strength, radius } = quality.bloom;
  if (!Number.isFinite(threshold) || threshold < 1) {
    throw new RangeError('bloom.threshold must be finite and at least 1');
  }
  if (!Number.isFinite(strength) || strength < 0 || strength >= 0.7) {
    throw new RangeError('bloom.strength must be finite and in [0, 0.7)');
  }
  if (!Number.isFinite(radius) || radius < 0 || radius > 0.75) {
    throw new RangeError('bloom.radius must be finite and in [0, 0.75]');
  }

  const { focus, aperture, maxBlur } = quality.depthOfField;
  requirePositive(focus, 'depthOfField.focus');
  requirePositive(aperture, 'depthOfField.aperture');
  requirePositive(maxBlur, 'depthOfField.maxBlur');

  const depthPreset = { focus, aperture, maxBlur };
  const grain = Math.max(
    0,
    Math.min(Number.isFinite(quality.grain) ? quality.grain : 0.018, 0.018),
  );
  const vignette = Math.max(
    0,
    Math.min(
      Number.isFinite(quality.vignette) ? quality.vignette : 0.14,
      0.14,
    ),
  );

  return deepFreeze({
    bloom: { ...quality.bloom },
    depthOfField: {
      free: { ...depthPreset, enabled: false },
      hero: { ...depthPreset, enabled: true },
      focused: { ...depthPreset, enabled: true },
    },
    grain,
    vignette,
    antialias: 'SMAA',
  });
}

export function createPostPipeline({
  renderer,
  scene,
  camera,
  quality,
  size,
  constructors = DEFAULT_CONSTRUCTORS,
}) {
  const width = requirePositive(size?.width, 'size.width');
  const height = requirePositive(size?.height, 'size.height');
  const initialPixelRatio = requirePositive(
    size?.pixelRatio ?? renderer?.getPixelRatio?.() ?? 1,
    'size.pixelRatio',
  );
  const maxPixelRatio = requirePositive(
    quality?.maxPixelRatio,
    'quality.maxPixelRatio',
  );
  const settings = createPostSettings(quality);
  const effectivePixelRatio = Math.min(initialPixelRatio, maxPixelRatio);
  const physicalSize = new Vector2(
    width * effectivePixelRatio,
    height * effectivePixelRatio,
  );
  const cleanupLedger = [];
  let composer;
  let renderPass;
  let bokehPass;
  let bloomPass;
  let gradingPass;
  let smaaPass;
  let outputPass;
  let ownedPasses = [];
  let disposed = false;

  function own(resource) {
    cleanupLedger.push(() => resource?.dispose?.());
    return resource;
  }

  function release({ rethrow = false } = {}) {
    let firstError;
    for (const cleanup of cleanupLedger.splice(0).reverse()) {
      try {
        cleanup();
      } catch (error) {
        firstError ??= error;
      }
    }
    if (rethrow && firstError) throw firstError;
  }

  function resize(nextWidth, nextHeight, pixelRatio) {
    if (disposed) return;

    requirePositive(nextWidth, 'width');
    requirePositive(nextHeight, 'height');
    requirePositive(pixelRatio, 'pixelRatio');

    const effectiveDpr = Math.min(pixelRatio, maxPixelRatio);
    composer.setPixelRatio(effectiveDpr);
    composer.setSize(nextWidth, nextHeight);
    gradingPass.uniforms.resolution.value.set(
      nextWidth * effectiveDpr,
      nextHeight * effectiveDpr,
    );
  }

  function setFocusMode(mode, focusDistance) {
    if (disposed) return;
    if (!Object.hasOwn(settings.depthOfField, mode)) {
      throw new RangeError(`Unknown focus mode: ${mode}`);
    }
    if (focusDistance !== undefined) {
      requirePositive(focusDistance, 'focusDistance');
    }

    const preset = settings.depthOfField[mode];
    bokehPass.enabled = preset.enabled;
    bokehPass.uniforms.focus.value = focusDistance ?? preset.focus;
    bokehPass.uniforms.aperture.value = preset.aperture;
    bokehPass.uniforms.maxblur.value = preset.maxBlur;
  }

  function render() {
    if (!disposed) composer.render();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    release({ rethrow: true });
  }

  try {
    composer = own(new constructors.EffectComposer(renderer));
    renderPass = own(new constructors.RenderPass(scene, camera));
    const freeDepth = settings.depthOfField.free;
    bokehPass = own(new constructors.BokehPass(scene, camera, {
      focus: freeDepth.focus,
      aperture: freeDepth.aperture,
      maxblur: freeDepth.maxBlur,
    }));
    if (typeof bokehPass.render === 'function') {
      const renderBokeh = bokehPass.render.bind(bokehPass);
      bokehPass.render = (...args) =>
        withOpaqueDepthParticipants(scene, () => renderBokeh(...args));
    }
    bokehPass.enabled = false;
    bloomPass = own(new constructors.UnrealBloomPass(
      physicalSize,
      settings.bloom.strength,
      settings.bloom.radius,
      settings.bloom.threshold,
    ));
    gradingPass = own(new constructors.ShaderPass(GRADING_SHADER));
    gradingPass.uniforms.grainAmount.value = settings.grain;
    gradingPass.uniforms.vignetteStrength.value = settings.vignette;
    smaaPass = own(new constructors.SMAAPass());
    outputPass = own(new constructors.OutputPass());
    ownedPasses = [
      renderPass,
      bokehPass,
      bloomPass,
      gradingPass,
      smaaPass,
      outputPass,
    ];

    for (const pass of ownedPasses) composer.addPass(pass);
    resize(width, height, initialPixelRatio);
  } catch (error) {
    disposed = true;
    release();
    throw error;
  }

  return Object.freeze({ render, resize, setFocusMode, dispose });
}
