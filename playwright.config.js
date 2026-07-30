import { defineConfig, devices } from '@playwright/test';

const productionPreview = process.argv.some((argument) =>
  argument.includes('production-preview')
);
const chromiumWebGL = {
  args: [
    '--enable-gpu',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--use-angle=d3d11'
  ]
};

export function createPlaywrightConfig({ productionPreview = false } = {}) {
  return defineConfig({
    testDir: './tests',
    timeout: 120_000,
    expect: { timeout: 90_000 },
    snapshotPathTemplate: '{testDir}/visual/__snapshots__/{arg}{ext}',
    fullyParallel: false,
    workers: 1,
    use: {
      baseURL: productionPreview
        ? 'http://127.0.0.1:4174'
        : 'http://127.0.0.1:4173',
      channel: 'chrome',
      trace: 'retain-on-failure',
      video: 'off',
      launchOptions: chromiumWebGL
    },
    webServer: {
      command: productionPreview
        ? 'npm run build && npm run preview'
        : 'npm run dev',
      url: productionPreview
        ? 'http://127.0.0.1:4174'
        : 'http://127.0.0.1:4173',
      reuseExistingServer: !productionPreview,
      timeout: 120_000
    },
    projects: [
      {
        name: 'chromium',
        testIgnore: /visual\//,
        use: {
          ...devices['Desktop Chrome'],
          viewport: { width: 1440, height: 900 },
          launchOptions: chromiumWebGL
        }
      },
      {
        name: 'production-preview',
        testMatch: /e2e\/universe\.spec\.js/,
        use: {
          ...devices['Desktop Chrome'],
          baseURL: 'http://127.0.0.1:4174',
          viewport: { width: 1440, height: 900 },
          launchOptions: chromiumWebGL
        }
      },
      {
        name: 'visual-chromium',
        testMatch: /.*\.visual\.spec\.js/,
        use: {
          ...devices['Desktop Chrome'],
          viewport: { width: 2560, height: 1440 },
          launchOptions: chromiumWebGL
        }
      }
    ]
  });
}

export default createPlaywrightConfig({ productionPreview });
