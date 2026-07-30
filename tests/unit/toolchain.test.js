import { describe, expect, it } from 'vitest';
import packageJson from '../../package.json';
import { createPlaywrightConfig } from '../../playwright.config.js';

describe('toolchain pins', () => {
  it('locks the renderer and test stack', () => {
    expect(packageJson.dependencies.three).toBe('0.185.1');
    expect(packageJson.devDependencies.vite).toBe('8.1.5');
    expect(packageJson.devDependencies.vitest).toBe('4.1.10');
    expect(packageJson.devDependencies['@playwright/test']).toBe('1.62.0');
  });

  it('launches system Chrome on D3D11 and never reuses a preview server', () => {
    const development = createPlaywrightConfig({ productionPreview: false });
    const preview = createPlaywrightConfig({ productionPreview: true });
    const expectedArgs = expect.arrayContaining([
      '--enable-gpu',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-angle=d3d11'
    ]);

    expect(development.use.channel).toBe('chrome');
    expect(development.use.launchOptions.args).toEqual(expectedArgs);
    expect(preview.use.channel).toBe('chrome');
    expect(preview.use.launchOptions.args).toEqual(expectedArgs);
    expect(development.webServer.reuseExistingServer).toBe(true);
    expect(preview.webServer.reuseExistingServer).toBe(false);
    expect(preview.webServer.command).toBe('npm run build && npm run preview');
  });
});
