import {
  ACESFilmicToneMapping,
  PCFSoftShadowMap,
  SRGBColorSpace,
  WebGLRenderer
} from 'three';

export function assertWebGL2(canvas) {
  const context = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!context) {
    throw new Error('此体验需要支持 WebGL2 的独立显卡与现代浏览器。');
  }
  return context;
}

export function createRenderer(canvas, quality) {
  const context = assertWebGL2(canvas);
  const renderer = new WebGLRenderer({
    canvas,
    context,
    antialias: quality.antialias,
    powerPreference: quality.powerPreference,
    stencil: false
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = quality.toneMappingExposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const maxAnisotropy = Math.min(
    quality.maxAnisotropy,
    renderer.capabilities.getMaxAnisotropy()
  );
  return { renderer, capabilities: { maxAnisotropy } };
}
