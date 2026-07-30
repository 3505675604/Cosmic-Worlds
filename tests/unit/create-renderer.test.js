import { expect, it, vi } from 'vitest';

const { MockRenderer } = vi.hoisted(() => ({
  MockRenderer: class {
    constructor(options) {
      this.options = options;
      this.capabilities = { getMaxAnisotropy: () => 8 };
      this.shadowMap = {};
    }
  }
}));

vi.mock('three', () => ({
  ACESFilmicToneMapping: 'aces',
  PCFSoftShadowMap: 'pcf-soft',
  SRGBColorSpace: 'srgb',
  WebGLRenderer: MockRenderer
}));

import { assertWebGL2, createRenderer } from '../../src/core/create-renderer.js';

it('explains the required WebGL2 capability when unavailable', () => {
  const canvas = { getContext: vi.fn(() => null) };

  expect(() => assertWebGL2(canvas))
    .toThrow('此体验需要支持 WebGL2 的独立显卡与现代浏览器。');
});

it('configures the renderer and clamps anisotropy to the device capability', () => {
  const context = {};
  const canvas = { getContext: vi.fn(() => context) };
  const quality = {
    antialias: true,
    powerPreference: 'high-performance',
    toneMappingExposure: 1.08,
    maxAnisotropy: 16
  };

  const { renderer, capabilities } = createRenderer(canvas, quality);

  expect(canvas.getContext).toHaveBeenCalledWith('webgl2', {
    failIfMajorPerformanceCaveat: true
  });
  expect(renderer.options).toEqual({
    canvas,
    context,
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false
  });
  expect(renderer.outputColorSpace).toBe('srgb');
  expect(renderer.toneMapping).toBe('aces');
  expect(renderer.toneMappingExposure).toBe(1.08);
  expect(renderer.shadowMap).toEqual({ enabled: true, type: 'pcf-soft' });
  expect(capabilities).toEqual({ maxAnisotropy: 8 });
});
