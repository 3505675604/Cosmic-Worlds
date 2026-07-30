# Flagship Interactive Universe Visual Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preserve the current interactive, searchable, multiscale Three.js universe while replacing its visual pipeline with desktop-first 2K/4K planetary materials, analytic GPU particles, layered deep space, cinematic camera behavior, and filmic post-processing.

**Architecture:** Migrate the current 2,690-line classic-script page into focused Vite ES modules without changing its public interaction contract, then replace one visual subsystem at a time behind the existing `{ group, hoverObjects, update }` system interface. Real planetary source maps come from NASA/USGS and are prepared locally; stars, dust, nebulae, atmosphere, diffraction, and rings are generated in shaders so the scene retains real parallax.

**Tech Stack:** JavaScript ES modules, Three.js 0.185.1, Vite 8.1.5, Vitest 4.1.10, Playwright 1.62.0, Sharp 0.35.3, GLSL/WebGL2, CSS.

## Global Constraints

- Preserve drag, wheel/pinch zoom, WASD/Space/Ctrl navigation, Shift/Alt speed modifiers, `H` UI toggle, search, hover information, click focus, and multiscale navigation.
- Preserve `window.searchUniverse(rawQuery, focusFirst = false)` and `window.updateUniverseVisibility()` compatibility.
- Keep the shared object metadata keys `hoverInfo`, `searchText`, `namedParticles`, `baseOpacity`, `baseScaleVector`, `searchMatch`, and `visualRadius`.
- Use local, lockfile-pinned runtime dependencies; do not load Three.js or post-processing modules from a CDN.
- Use 4K hero textures and 2K fallback textures; do not JPEG-compress normal, height, roughness, emissive-mask, or alpha data maps.
- Optimize only invisible work. Do not reduce the visible hero planet or discernible foreground-particle quality.
- Use ACES filmic tone mapping, sRGB output, high anisotropy, selective bloom, restrained depth of field, subtle vignette, and subtle film grain.
- Keep Bloom from raising the full-frame black level.
- Ensure every visible stellar particle has analytic core, halo, color temperature, exposure response, individual phase, and distance-aware sizing.
- Required verification sizes are 1920×1080, 2560×1440, and 3840×2160.
- Do not leave critical failures as a silent black screen.

---

## File Structure

The completed project will use these responsibilities:

```text
index.html                         DOM shell and accessible overlays
package.json                       pinned commands and dependencies
package-lock.json                  exact dependency graph
vite.config.js                     local development and production build
playwright.config.js               functional and opt-in visual browser tests
src/main.js                        boot entry and fatal-error boundary
src/styles.css                     all page and overlay styles
src/config/quality.js              immutable flagship quality profile
src/data/catalog.js                visible star, deep-object, and Virgo catalogs
src/data/bodies.js                 Solar System and deep-anchor definitions
src/lib/math.js                    deterministic RNG, noise, damping, scale math
src/lib/search.js                  normalized search index helpers
src/core/create-renderer.js        WebGL2 renderer creation and capability check
src/core/asset-manager.js          typed asset loading and progress/error reporting
src/core/render-loop.js            single owned requestAnimationFrame lifecycle
src/core/universe-app.js           composition root and compatibility APIs
src/post/create-post-pipeline.js   bloom, depth of field, grading, output passes
src/celestial/create-body.js       planet/moon/star/ring assembly
src/celestial/create-atmosphere.js atmospheric shell shader
src/celestial/create-earth.js      day/night/cloud/ocean Earth layers
src/celestial/orbits.js            deterministic real-time orbit and spin updates
src/particles/star-attributes.js   deterministic star buffer generation
src/particles/create-star-field.js analytic star shader and three distance tiers
src/particles/create-dust-field.js instanced anisotropic dust
src/particles/create-nebula-field.js layered procedural nebula impostors
src/space/create-deep-space.js     Milky Way, galaxies, rifts, guides, anchors
src/interaction/camera-controller.js inertial orbit, dolly, and free-flight state
src/interaction/picking-controller.js raycast, point-index, hover, and focus logic
src/interaction/search-controller.js search highlight and focus behavior
src/ui/overlays.js                 loading, error, hover, search, and probe UI
src/shaders/*.glsl.js              exported shader strings
assets/textures/...                prepared 2K/4K local material assets
assets/space/...                   prepared 8K deep-space background
assets/CREDITS.md                  source, license, and transformation record
scripts/prepare-assets.mjs         reproducible image conversion and derived maps
tests/unit/*.test.js               pure data/math/attribute/manifest tests
tests/e2e/legacy-parity.spec.js    pre-refactor behavior characterization
tests/e2e/universe.spec.js         final functional and failure-path checks
tests/visual/universe.visual.spec.js target-machine visual regression checks
```

---

### Task 1: Capture the Baseline and Install a Reproducible Toolchain

**Files:**
- Create: `.gitignore`
- Create: `package.json`
- Create: `vite.config.js`
- Create: `tests/unit/toolchain.test.js`
- Modify: `index.html:331`
- Modify: `index.html:685-691`
- Track: `package-lock.json`

**Interfaces:**
- Produces: commands `npm run dev`, `npm run build`, `npm run test`, `npm run test:e2e`, `npm run test:visual`, and `npm run check`.
- Produces: a recoverable Git baseline containing the current `index.html` and approved design/spec documents.

- [ ] **Step 1: Initialize local history and commit only the current baseline**

Run:

```powershell
git init
git add index.html docs/superpowers/specs/2026-07-29-flagship-universe-visual-design.md docs/superpowers/plans/2026-07-29-flagship-universe-visual-implementation.md
git commit -m "chore: capture legacy universe baseline"
```

Expected: a new local repository with one commit; the existing `index.codex-backup-*.html` files remain untouched and untracked.

- [ ] **Step 2: Add ignore rules**

Create `.gitignore`:

```gitignore
node_modules/
dist/
playwright-report/
test-results/
coverage/
work/source-assets/
*.log
index.codex-backup-*.html
```

- [ ] **Step 3: Add pinned package commands**

Create `package.json`:

```json
{
  "name": "flagship-interactive-universe",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite --host 127.0.0.1",
    "build": "vite build",
    "preview": "vite preview --host 127.0.0.1",
    "test": "vitest run",
    "test:unit": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test tests/e2e --project=chromium",
    "test:visual": "playwright test tests/visual --project=visual-chromium",
    "test:visual:update": "playwright test tests/visual --project=visual-chromium --update-snapshots",
    "check": "npm run test && npm run build && npm run test:e2e"
  },
  "dependencies": {
    "three": "0.185.1"
  },
  "devDependencies": {
    "@playwright/test": "1.62.0",
    "sharp": "0.35.3",
    "vite": "8.1.5",
    "vitest": "4.1.10"
  }
}
```

Create `vite.config.js`:

```js
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 4173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4174, strictPort: true },
  build: { target: 'es2022', sourcemap: true }
});
```

- [ ] **Step 4: Install dependencies and browser**

Run:

```powershell
npm install
npx playwright install chromium
```

Expected: `package-lock.json` is created, and Chromium installation exits with code 0.

- [ ] **Step 5: Make the legacy inline script a Vite-processed module and point it at pinned Three.js**

Change the opening `<script>` at `index.html:331` to `<script type="module">`, then replace the dynamic CDN expression at `index.html:685-691` with:

```js
import('three')
  .then((THREE) => {
```

Vite transforms this bare import while leaving the rest of the legacy script intact.

- [ ] **Step 6: Write and run the toolchain test**

Create `tests/unit/toolchain.test.js`:

```js
import { describe, expect, it } from 'vitest';
import packageJson from '../../package.json';

describe('toolchain pins', () => {
  it('locks the renderer and test stack', () => {
    expect(packageJson.dependencies.three).toBe('0.185.1');
    expect(packageJson.devDependencies.vite).toBe('8.1.5');
    expect(packageJson.devDependencies.vitest).toBe('4.1.10');
    expect(packageJson.devDependencies['@playwright/test']).toBe('1.62.0');
  });
});
```

Run:

```powershell
npm run test -- tests/unit/toolchain.test.js
npm run build
```

Expected: one passing unit test and a successful Vite build in `dist/`.

- [ ] **Step 7: Commit**

```powershell
git add .gitignore package.json package-lock.json vite.config.js index.html tests/unit/toolchain.test.js
git commit -m "build: add pinned Vite and test toolchain"
```

---

### Task 2: Characterize the Legacy Interaction Contract Before Refactoring

**Files:**
- Create: `playwright.config.js`
- Create: `tests/e2e/legacy-parity.spec.js`
- Modify: `package.json`

**Interfaces:**
- Consumes: the legacy DOM IDs and `window.searchUniverse`/`window.updateUniverseVisibility`.
- Produces: executable parity checks that every later task must keep green.

- [ ] **Step 1: Configure deterministic functional browser tests**

Create `playwright.config.js`:

```js
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    video: 'off'
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 60_000
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /visual\//,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }
    },
    {
      name: 'visual-chromium',
      testMatch: /.*\.visual\.spec\.js/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 2560, height: 1440 },
        launchOptions: { args: ['--enable-webgl', '--ignore-gpu-blocklist'] }
      }
    }
  ]
});
```

- [ ] **Step 2: Write the legacy parity checks**

Create `tests/e2e/legacy-parity.spec.js`:

```js
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#loadingScreen')).toHaveClass(/done/);
});

test('publishes the compatibility APIs and searchable catalogs', async ({ page }) => {
  const contract = await page.evaluate(() => ({
    searchType: typeof window.searchUniverse,
    visibilityType: typeof window.updateUniverseVisibility,
    earthMatches: window.searchUniverse('地球', false).length,
    siriusMatches: window.searchUniverse('Sirius', false).length,
    ngcMatches: window.searchUniverse('NGC 1840', false).length
  }));
  expect(contract).toEqual({
    searchType: 'function',
    visibilityType: 'function',
    earthMatches: 1,
    siriusMatches: 1,
    ngcMatches: 1
  });
});

test('keeps search keyboard and UI-toggle semantics', async ({ page }) => {
  const input = page.locator('#searchInput');
  await input.fill('地球');
  await input.press('Enter');
  await input.press('Escape');
  await expect(input).toHaveValue('');
  await page.keyboard.press('h');
  await expect(page.locator('body')).toHaveClass(/ui-hidden/);
  await page.keyboard.press('h');
  await expect(page.locator('body')).not.toHaveClass(/ui-hidden/);
});

test('supports drag, wheel, resize, and a single live canvas', async ({ page }) => {
  const canvas = page.locator('#universeCanvas');
  const before = await canvas.boundingBox();
  expect(before).not.toBeNull();
  await page.mouse.move(720, 450);
  await page.mouse.down();
  await page.mouse.move(820, 500, { steps: 8 });
  await page.mouse.up();
  await page.mouse.wheel(0, -420);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(canvas).toHaveCount(1);
  const after = await canvas.boundingBox();
  expect(Math.round(after.width)).toBe(1280);
  expect(Math.round(after.height)).toBe(800);
});
```

- [ ] **Step 3: Run the tests against the unrefactored page**

Run:

```powershell
npm run test:e2e
```

Expected: all three tests pass. If a count differs, record the observed stable count in the assertion before proceeding; do not relax it to “greater than zero.”

- [ ] **Step 4: Commit**

```powershell
git add playwright.config.js tests/e2e/legacy-parity.spec.js package.json
git commit -m "test: characterize legacy universe interactions"
```

---

### Task 3: Extract Immutable Catalogs, Body Definitions, and Pure Math

**Files:**
- Create: `src/data/catalog.js`
- Create: `src/data/bodies.js`
- Create: `src/config/quality.js`
- Create: `src/lib/math.js`
- Create: `src/lib/search.js`
- Create: `tests/unit/catalog.test.js`
- Create: `tests/unit/math.test.js`
- Modify: `index.html:349-674`

**Interfaces:**
- Produces: `REAL_VISIBLE_CATALOG`, `REAL_SMALL_PARTICLE_CATALOG`, `VIRGO_CLUSTER_MEMBERS`, `SOLAR_BODIES`, `DEEP_SPACE_ANCHORS`.
- Produces: `buildRealSmallParticleCatalog(): CatalogParticle[]`.
- Produces: `mulberry32(seed): () => number`, `clamp`, `damp`, `scaleLevelToDistance`, `auToSceneRadius`, `lyToSceneRadius`, `daysSinceJ2000`, and `angleForCycle`.
- Produces: `normalizeSearchText(value): string` and `buildSearchText(info): string`.

- [ ] **Step 1: Write failing catalog and math tests**

Create `tests/unit/catalog.test.js`:

```js
import { describe, expect, it } from 'vitest';
import {
  REAL_VISIBLE_CATALOG,
  buildRealSmallParticleCatalog
} from '../../src/data/catalog.js';
import { SOLAR_BODIES } from '../../src/data/bodies.js';

describe('catalog extraction', () => {
  it('preserves every named and indexed object', () => {
    expect(REAL_VISIBLE_CATALOG).toHaveLength(62);
    const particles = buildRealSmallParticleCatalog();
    expect(particles).toHaveLength(2510);
    expect(new Set(REAL_VISIBLE_CATALOG.map((item) => item.id)).size).toBe(62);
    expect(new Set(particles.map((item) => item.id)).size).toBe(2510);
    expect(new Set(particles.map((item) => item.designation)).size).toBe(2510);
  });

  it('preserves the Solar System definition order', () => {
    expect(SOLAR_BODIES.map((body) => body.name)).toEqual([
      '水星', '金星', '地球', '火星', '谷神星',
      '木星', '土星', '天王星', '海王星', '冥王星'
    ]);
  });
});
```

Create `tests/unit/math.test.js`:

```js
import { describe, expect, it } from 'vitest';
import {
  angleForCycle,
  mulberry32,
  scaleLevelToDistance
} from '../../src/lib/math.js';

describe('deterministic universe math', () => {
  it('repeats seeded random sequences exactly', () => {
    const left = mulberry32(20260729);
    const right = mulberry32(20260729);
    expect(Array.from({ length: 8 }, left)).toEqual(Array.from({ length: 8 }, right));
  });

  it('keeps the multiscale camera monotonic', () => {
    expect(scaleLevelToDistance(0.01)).toBeLessThan(scaleLevelToDistance(1));
    expect(scaleLevelToDistance(1)).toBeLessThan(scaleLevelToDistance(1000));
  });

  it('reverses retrograde rotation', () => {
    expect(angleForCycle(10, -20, 0)).toBeCloseTo(-Math.PI, 8);
  });
});
```

- [ ] **Step 2: Run tests and verify the modules are missing**

Run:

```powershell
npm run test -- tests/unit/catalog.test.js tests/unit/math.test.js
```

Expected: failure with `Cannot find module '../../src/data/catalog.js'`.

- [ ] **Step 3: Move data literals without changing values**

Move these current definitions verbatim into exports:

- `index.html:349-419` → `src/data/catalog.js`
- `index.html:477-498` → `src/data/catalog.js`
- `index.html:1523-1534` → `src/data/bodies.js`
- `index.html:1610-1616` → `src/data/bodies.js`
- `index.html:1660-1759` → `src/data/bodies.js`

Define the indexed catalog builder in `src/data/catalog.js`:

```js
export function buildRealSmallParticleCatalog() {
  return REAL_SMALL_PARTICLE_CATALOG.flatMap((series) =>
    Array.from({ length: series.total }, (_, index) => {
      const number = index + 1;
      const designation = `${series.prefix} ${number}`;
      return {
        id: `${series.catalog.toLowerCase()}:${number}`,
        name: `${series.catalog} ${designation}`,
        designation,
        catalog: series.catalog,
        type: series.type,
        detail: series.detail
      };
    })
  );
}
```

Name the verbatim 62-entry array `RAW_VISIBLE_CATALOG`, then export stable IDs derived from each canonical Latin name:

```js
export const REAL_VISIBLE_CATALOG = Object.freeze(
  RAW_VISIBLE_CATALOG.map((item) => Object.freeze({
    ...item,
    id: `star:${item.latin.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  }))
);
```

Every body, deep-space anchor, layer, and Virgo member receives a stable explicit ID using the namespaces `planet:`, `moon:`, `anchor:`, `layer:`, and `virgo:`. IDs are ASCII, lowercase, and never derived from scene position.

Define and freeze `SOLAR_BODIES` with the ten current body objects and add exact local texture keys:

```js
export const SOLAR_BODIES = Object.freeze([
  { id: 'planet:mercury', name: '水星', textureKey: 'mercury', radiusKm: 2439.7, orbitAu: 0.387, periodDays: 87.969, rotationDays: 58.646, axialTiltDeg: 0.034, meanLongitudeDeg: 252.25084, type: '岩质行星' },
  { id: 'planet:venus', name: '金星', textureKey: 'venus', radiusKm: 6051.8, orbitAu: 0.723, periodDays: 224.701, rotationDays: -243.025, axialTiltDeg: 177.36, meanLongitudeDeg: 181.97973, type: '岩质行星' },
  { id: 'planet:earth', name: '地球', textureKey: 'earth', radiusKm: 6371, orbitAu: 1, periodDays: 365.256, rotationDays: 0.9972695667, axialTiltDeg: 23.44, meanLongitudeDeg: 100.46646, type: '岩质行星' },
  { id: 'planet:mars', name: '火星', textureKey: 'mars', radiusKm: 3389.5, orbitAu: 1.524, periodDays: 686.98, rotationDays: 1.02595675, axialTiltDeg: 25.19, meanLongitudeDeg: 355.433, type: '岩质行星' },
  { id: 'planet:ceres', name: '谷神星', textureKey: 'ceres', radiusKm: 473, orbitAu: 2.77, periodDays: 1680, rotationDays: 0.3781, axialTiltDeg: 4, meanLongitudeDeg: 95.989, type: '矮行星' },
  { id: 'planet:jupiter', name: '木星', textureKey: 'jupiter', radiusKm: 69911, orbitAu: 5.203, periodDays: 4332.59, rotationDays: 0.41354, axialTiltDeg: 3.13, meanLongitudeDeg: 34.351, type: '气态巨行星' },
  { id: 'planet:saturn', name: '土星', textureKey: 'saturn', radiusKm: 58232, orbitAu: 9.537, periodDays: 10759, rotationDays: 0.444, axialTiltDeg: 26.73, meanLongitudeDeg: 50.077, type: '气态巨行星', ring: 'saturn' },
  { id: 'planet:uranus', name: '天王星', textureKey: 'uranus', radiusKm: 25362, orbitAu: 19.191, periodDays: 30685, rotationDays: -0.71833, axialTiltDeg: 97.77, meanLongitudeDeg: 314.055, type: '冰巨行星', ring: 'uranus' },
  { id: 'planet:neptune', name: '海王星', textureKey: 'neptune', radiusKm: 24622, orbitAu: 30.07, periodDays: 60190, rotationDays: 0.67125, axialTiltDeg: 28.32, meanLongitudeDeg: 304.348, type: '冰巨行星' },
  { id: 'planet:pluto', name: '冥王星', textureKey: 'pluto', radiusKm: 1188.3, orbitAu: 39.48, periodDays: 90560, rotationDays: -6.387, axialTiltDeg: 119.61, meanLongitudeDeg: 238.929, type: '矮行星' }
]);
```

- [ ] **Step 4: Implement pure helpers and the flagship quality profile**

Create `src/lib/math.js` using the current formulas at `index.html:2408-2421` and `2620-2684`, with:

```js
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function damp(current, target, smoothing, delta) {
  return current + (target - current) * (1 - Math.exp(-smoothing * delta));
}

export function mulberry32(seed) {
  let value = seed >>> 0;
  return function random() {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function angleForCycle(days, periodDays, startDeg = 0) {
  const direction = periodDays < 0 ? -1 : 1;
  return ((startDeg + direction * (days / Math.abs(periodDays)) * 360) * Math.PI) / 180;
}
```

Create `src/config/quality.js`:

```js
export const FLAGSHIP_QUALITY = Object.freeze({
  maxPixelRatio: 2,
  antialias: true,
  powerPreference: 'high-performance',
  toneMappingExposure: 1.08,
  sphereSegments: [256, 128],
  maxAnisotropy: 16,
  bloom: { threshold: 1.02, strength: 0.58, radius: 0.68 },
  depthOfField: { enabled: true, focus: 420, aperture: 0.000018, maxBlur: 0.007 },
  particles: { far: 18000, mid: 6500, near: 1300, dust: 9000 },
  renderScaleFloor: 1
});
```

Create `src/lib/search.js`:

```js
export function normalizeSearchText(value) {
  return String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function buildSearchText(info) {
  return normalizeSearchText([
    info.id,
    info.title,
    info.name,
    info.latin,
    info.designation,
    info.kicker,
    info.detail
  ].filter(Boolean).join(' '));
}
```

- [ ] **Step 5: Run unit and parity tests**

```powershell
npm run test -- tests/unit/catalog.test.js tests/unit/math.test.js
npm run test:e2e
```

Expected: all unit and legacy parity tests pass.

- [ ] **Step 6: Commit**

```powershell
git add src/config src/data src/lib tests/unit index.html
git commit -m "refactor: extract universe data and deterministic math"
```

---

### Task 4: Create the WebGL2 Renderer, Asset Manager, and Owned Frame Loop

**Files:**
- Create: `src/core/create-renderer.js`
- Create: `src/core/asset-manager.js`
- Create: `src/core/render-loop.js`
- Create: `tests/unit/asset-manager.test.js`
- Create: `tests/unit/render-loop.test.js`

**Interfaces:**
- Produces: `createRenderer(canvas, quality): { renderer, capabilities }`.
- Produces: `new AssetManager({ textureLoader, onProgress })`, with `load(manifest: Record<string, AssetRecord>): Promise<Map<string, Texture>>`, where `AssetRecord` contains `{ path, role, required, width, height, provenance, source, sha256 }`.
- Produces: `new RenderLoop(update, render, requestFrame, cancelFrame)`, with `start()`, `stop()`, and `running`.

- [ ] **Step 1: Write failing lifecycle and asset tests**

Create `tests/unit/render-loop.test.js`:

```js
import { describe, expect, it, vi } from 'vitest';
import { RenderLoop } from '../../src/core/render-loop.js';

it('owns exactly one frame request and cancels it', () => {
  const requestFrame = vi.fn(() => 91);
  const cancelFrame = vi.fn();
  const loop = new RenderLoop(vi.fn(), vi.fn(), requestFrame, cancelFrame);
  loop.start();
  loop.start();
  expect(requestFrame).toHaveBeenCalledTimes(1);
  loop.stop();
  expect(cancelFrame).toHaveBeenCalledWith(91);
  expect(loop.running).toBe(false);
});
```

Create `tests/unit/asset-manager.test.js`:

```js
import { describe, expect, it, vi } from 'vitest';
import { AssetManager } from '../../src/core/asset-manager.js';

it('reports the exact failed asset key and path', async () => {
  const textureLoader = {
    loadAsync: vi.fn(async (path) => {
      if (path.includes('missing')) throw new Error('404');
      return { path };
    })
  };
  const manager = new AssetManager({ textureLoader, onProgress: vi.fn() });
  await expect(manager.load({
    earthDay: { path: '/ok.webp', role: 'color' },
    earthNight: { path: '/missing.png', role: 'color' }
  }))
    .rejects.toThrow('earthNight: /missing.png');
});
```

- [ ] **Step 2: Run tests and verify missing modules**

```powershell
npm run test -- tests/unit/render-loop.test.js tests/unit/asset-manager.test.js
```

Expected: module-resolution failures.

- [ ] **Step 3: Implement the renderer and capability gate**

Create `src/core/create-renderer.js`:

```js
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
```

- [ ] **Step 4: Implement deterministic load/error and loop ownership**

`AssetManager.load()` must:

1. load `Object.entries(manifest)` once and read each `AssetRecord.path`,
2. call `onProgress({ loaded, total, key, path: asset.path })` after each success,
3. set sRGB when `AssetRecord.role === 'color'`,
4. reject with `资源加载失败 — ${key}: ${asset.path}` on the first failure.

`RenderLoop` must clamp delta to `0.05`, call `update(delta, now)` before `render()`, and refuse to schedule a second RAF while `running` is true.

- [ ] **Step 5: Run tests**

```powershell
npm run test -- tests/unit/render-loop.test.js tests/unit/asset-manager.test.js
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```powershell
git add src/core tests/unit
git commit -m "feat: add WebGL2 core asset and frame lifecycle"
```

---

### Task 5: Acquire and Prepare the Local NASA/USGS Texture Set

**Files:**
- Create: `assets/source-manifest.json`
- Create: `assets/CREDITS.md`
- Create: `scripts/prepare-assets.mjs`
- Create: `tests/unit/asset-manifest.test.js`
- Create: `assets/textures/earth/*`
- Create: `assets/textures/planets/*`
- Create: `assets/space/milkyway_2020_8k.webp`

**Interfaces:**
- Produces: `assets/source-manifest.json` mapping every runtime asset key to a local path, dimensions, color/data role, source page, and SHA-256.
- Produces: 4096×2048 hero color maps, lossless 4096×2048 data maps, and 2048×1024 fallback color maps.
- Consumes: source files downloaded under ignored `work/source-assets/`.

- [ ] **Step 1: Write the manifest validation test**

Create `tests/unit/asset-manifest.test.js`:

```js
import { access, readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const manifest = JSON.parse(
  await readFile(new URL('../../assets/source-manifest.json', import.meta.url), 'utf8')
);

describe('texture manifest', () => {
  it('contains the mandatory flagship Earth and deep-space maps', async () => {
    for (const key of [
      'earthDay', 'earthNight', 'earthHeight', 'earthNormal',
      'earthOceanMask', 'earthCloudAlpha', 'mercuryAlbedo',
      'venusAlbedo', 'moonAlbedo', 'marsAlbedo', 'ceresAlbedo',
      'jupiterAlbedo', 'saturnAlbedo', 'uranusAlbedo',
      'neptuneAlbedo', 'plutoAlbedo', 'milkyWay'
    ]) {
      expect(manifest[key].width).toBeGreaterThanOrEqual(key === 'milkyWay' ? 8192 : 4096);
      await expect(access(new URL(`../../${manifest[key].path}`, import.meta.url))).resolves.toBeUndefined();
    }
  });

  it('records a source URL and checksum for every downloaded map', () => {
    for (const asset of Object.values(manifest)) {
      expect(asset.sha256).toMatch(/^[a-f0-9]{64}$/);
      if (asset.provenance === 'downloaded') {
        expect(asset.source).toMatch(/^https:\/\//);
      } else {
        expect(asset.source).toBe('project:procedural');
      }
    }
  });
});
```

- [ ] **Step 2: Run the test and verify the manifest is missing**

```powershell
npm run test -- tests/unit/asset-manifest.test.js
```

Expected: failure reading `assets/source-manifest.json`.

- [ ] **Step 3: Download authoritative source maps**

Resolve and download the highest-resolution global source file offered on each exact source page:

- Earth day: `https://visibleearth.nasa.gov/collection/1484/blue-marble`
- Earth night: `https://visibleearth.nasa.gov/images/79765/night-lights-2012-map/79769l`
- Earth height: `https://visibleearth.nasa.gov/images/73934/topography/83047l`
- Milky Way without baked bright stars: `https://svs.gsfc.nasa.gov/4851/`, asset `milkyway_2020_8k_gal.exr`
- Mercury, Moon, Mars, and Ceres hero mosaics: `https://astrocloud.wr.usgs.gov/index.php?view=map2`
- Venus, Jupiter, Saturn, Uranus, Neptune, and Pluto reference maps: `https://science.nasa.gov/3d-resources/` and `https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures`

For each selected item, verify its own metadata does not mark third-party copyright. Record the final source URL, original filename, and SHA-256 in `assets/source-manifest.json`.

- [ ] **Step 4: Implement reproducible asset preparation**

Create `scripts/prepare-assets.mjs` using Sharp. The script must:

- resize equirectangular color sources to 4096×2048 and 2048×1024 with Lanczos3,
- emit color maps as WebP quality 94,
- emit height, normal, ocean/specular, and alpha maps as PNG,
- derive Earth ocean mask from water-vs-land color classification,
- derive tangent-space normals from the linear height map with wraparound at longitude,
- synthesize a tileable 4096×2048 cloud alpha from eight octaves of seeded noise,
- convert the linear EXR Milky Way to an 8192×4096, low-contrast WebP background,
- print the SHA-256 and dimensions of each output.

The executable entry must be:

```js
const sourceRoot = new URL('../work/source-assets/', import.meta.url);
const outputRoot = new URL('../assets/', import.meta.url);

await prepareEarth(sourceRoot, outputRoot);
await preparePlanetMaps(sourceRoot, outputRoot);
await prepareMilkyWay(sourceRoot, outputRoot);
await writeManifestChecksums(outputRoot);
```

- [ ] **Step 5: Document attribution**

Create `assets/CREDITS.md` with:

- source title and URL for every downloaded item,
- “NASA imagery is generally not copyrighted in the United States; NASA endorsement is not implied,”
- USGS product-specific public-domain/use-constraint statement copied from each selected metadata page,
- transformations applied by `scripts/prepare-assets.mjs`,
- a note that stars, diffraction, dust, nebulae, rings, atmospheric scattering, derived normals, and cloud alpha are project-generated.

Every manifest record contains `path`, `width`, `height`, `role`, `provenance`, `source`, and `sha256`. Compute `sha256` from the final file bytes:

```js
const sha256 = createHash('sha256')
  .update(await readFile(outputPath))
  .digest('hex');
```

For downloaded maps, use the authoritative page URL and `"provenance": "downloaded"`. For project-generated maps, use `"provenance": "generated"` and `"source": "project:procedural"`.

- [ ] **Step 6: Run preparation and validation**

```powershell
node scripts/prepare-assets.mjs
npm run test -- tests/unit/asset-manifest.test.js
```

Expected: the script reports exact dimensions/checksums, and both manifest tests pass.

- [ ] **Step 7: Commit**

```powershell
git add assets scripts/prepare-assets.mjs tests/unit/asset-manifest.test.js
git commit -m "assets: add authoritative flagship celestial textures"
```

---

### Task 6: Build PBR Bodies, Earth Layers, Atmosphere, Rings, and Real-Time Orbits

**Files:**
- Create: `src/celestial/create-body.js`
- Create: `src/celestial/create-earth.js`
- Create: `src/celestial/create-atmosphere.js`
- Create: `src/celestial/orbits.js`
- Create: `src/shaders/atmosphere.glsl.js`
- Create: `src/shaders/night-lights.glsl.js`
- Create: `tests/unit/celestial.test.js`

**Interfaces:**
- Produces: `createCelestialBody({ definition, textures, anisotropy }): CelestialHandle`.
- Produces: `createEarth({ definition, textures, sunPosition, anisotropy }): CelestialHandle`.
- `CelestialHandle` is `{ group, surface, hoverObjects, update(delta, now, date), dispose() }`.
- Produces: `requiredTextureKeys(definition): string[]`.
- Produces: `createAtmosphere({ radius, color, density, sunPosition })`.
- Produces: `orbitAngleAt(date, definition)` and `spinAngleAt(date, definition)`.

- [ ] **Step 1: Write failing celestial tests**

Create `tests/unit/celestial.test.js`:

```js
import { describe, expect, it } from 'vitest';
import { orbitAngleAt, spinAngleAt } from '../../src/celestial/orbits.js';
import { requiredTextureKeys } from '../../src/celestial/create-body.js';
import { SOLAR_BODIES } from '../../src/data/bodies.js';

describe('celestial contracts', () => {
  it('requires all Earth hero layers', () => {
    const earth = SOLAR_BODIES.find((body) => body.name === '地球');
    expect(requiredTextureKeys(earth)).toEqual([
      'earthDay', 'earthNight', 'earthNormal',
      'earthOceanMask', 'earthCloudAlpha'
    ]);
  });

  it('keeps retrograde planets rotating backwards', () => {
    const venus = SOLAR_BODIES.find((body) => body.name === '金星');
    const later = new Date('2026-07-30T00:00:00Z');
    const earlier = new Date('2026-07-29T00:00:00Z');
    expect(spinAngleAt(later, venus)).toBeLessThan(spinAngleAt(earlier, venus));
  });

  it('advances Earth orbit over time', () => {
    const earth = SOLAR_BODIES.find((body) => body.name === '地球');
    expect(orbitAngleAt(new Date('2026-07-30T00:00:00Z'), earth))
      .toBeGreaterThan(orbitAngleAt(new Date('2026-07-29T00:00:00Z'), earth));
  });
});
```

- [ ] **Step 2: Run the test and verify missing modules**

```powershell
npm run test -- tests/unit/celestial.test.js
```

Expected: module-resolution failure.

- [ ] **Step 3: Implement the body factory**

`createCelestialBody` must use:

```js
const geometry = new SphereGeometry(
  visualRadius,
  FLAGSHIP_QUALITY.sphereSegments[0],
  FLAGSHIP_QUALITY.sphereSegments[1]
);
const material = new MeshStandardMaterial({
  map: textures.get(`${key}Albedo`),
  normalMap: textures.get(`${key}Normal`) ?? null,
  roughnessMap: textures.get(`${key}Roughness`) ?? null,
  roughness: definition.type.includes('气态') ? 0.68 : 0.9,
  metalness: 0
});
```

Apply `anisotropy` to every sampled texture. The returned `group.userData` must retain the current hover/search metadata and `visualRadius`.

- [ ] **Step 4: Implement Earth as five independent layers**

`createEarth` must assemble:

1. PBR day surface with normal and ocean-mask-controlled roughness,
2. additive night-light shell using `nightMask = smoothstep(0.18, -0.12, dot(worldNormal, sunDirection))`,
3. transparent cloud shell at radius `1.012 × surfaceRadius`,
4. atmospheric shell at radius `1.035 × surfaceRadius`,
5. a low-opacity outer glow at radius `1.065 × surfaceRadius`.

Clouds rotate at `1.035 ×` Earth’s surface angular speed. Night lights must be absent on the lit hemisphere.

- [ ] **Step 5: Implement physically directed atmosphere and rings**

The atmosphere fragment shader must compute:

```glsl
float fresnel = pow(1.0 - max(dot(normalize(vWorldNormal), normalize(vViewDirection)), 0.0), 3.4);
float day = smoothstep(-0.18, 0.42, dot(normalize(vWorldNormal), normalize(uSunDirection)));
float horizon = fresnel * mix(0.22, 1.0, day);
gl_FragColor = vec4(uColor * horizon * uDensity, horizon * uOpacity);
```

Use additive blending, back-side rendering, depth test enabled, and depth write disabled. Generate Saturn/Uranus rings from a 2048-sample seeded radial density texture with visible Cassini-style gaps and micro-band variation.

- [ ] **Step 6: Run tests and build**

```powershell
npm run test -- tests/unit/celestial.test.js
npm run build
```

Expected: all tests pass and shaders compile during build.

- [ ] **Step 7: Commit**

```powershell
git add src/celestial src/shaders tests/unit
git commit -m "feat: add layered PBR celestial rendering"
```

---

### Task 7: Replace Every Stellar Particle With the Flagship Analytic Shader

**Files:**
- Create: `src/particles/star-attributes.js`
- Create: `src/particles/particle-lod.js`
- Create: `src/particles/create-star-field.js`
- Create: `src/shaders/star.glsl.js`
- Create: `tests/unit/star-attributes.test.js`

**Interfaces:**
- Produces: `buildStarAttributes({ count, seed, radiusMin, radiusMax, tier }): StarAttributeSet`.
- Produces: `classifyParticleTier({ projectedPixels, named }): 'near' | 'mid' | 'far' | 'culled'`.
- Produces: `createStarField({ catalog, quality, seed }): { group, hoverObjects, update, dispose }`.
- `StarAttributeSet` contains equal-length typed arrays: `positions`, `colors`, `sizes`, `seeds`, `temperatures`, `spikeCounts`, `twinkleRates`.

- [ ] **Step 1: Write the failing deterministic-attribute test**

Create `tests/unit/star-attributes.test.js`:

```js
import { describe, expect, it } from 'vitest';
import { buildStarAttributes } from '../../src/particles/star-attributes.js';
import { classifyParticleTier } from '../../src/particles/particle-lod.js';

describe('flagship star attributes', () => {
  it('is deterministic and keeps every attribute in range', () => {
    const options = { count: 256, seed: 7319, radiusMin: 500, radiusMax: 9000, tier: 'mid' };
    const first = buildStarAttributes(options);
    const second = buildStarAttributes(options);
    expect([...first.positions]).toEqual([...second.positions]);
    expect(first.positions).toHaveLength(256 * 3);
    expect(first.colors).toHaveLength(256 * 3);
    expect(first.sizes).toHaveLength(256);
    expect(Math.min(...first.temperatures)).toBeGreaterThanOrEqual(2200);
    expect(Math.max(...first.temperatures)).toBeLessThanOrEqual(12000);
    expect(new Set(first.seeds).size).toBe(256);
    expect([...first.spikeCounts].every((value) => value === 4 || value === 6)).toBe(true);
  });

  it('spends detail only on visible screen contribution', () => {
    expect(classifyParticleTier({ projectedPixels: 4, named: false })).toBe('near');
    expect(classifyParticleTier({ projectedPixels: 1, named: false })).toBe('mid');
    expect(classifyParticleTier({ projectedPixels: 0.2, named: false })).toBe('far');
    expect(classifyParticleTier({ projectedPixels: 0.04, named: false })).toBe('culled');
    expect(classifyParticleTier({ projectedPixels: 0.04, named: true })).toBe('near');
  });
});
```

- [ ] **Step 2: Run the test and verify missing modules**

```powershell
npm run test -- tests/unit/star-attributes.test.js
```

Expected: module-resolution failure.

- [ ] **Step 3: Implement three deterministic star tiers**

Build `far`, `mid`, and `near` attribute sets using counts from `FLAGSHIP_QUALITY`. Implement:

```js
export function classifyParticleTier({ projectedPixels, named }) {
  if (named || projectedPixels >= 3) return 'near';
  if (projectedPixels >= 0.75) return 'mid';
  if (projectedPixels >= 0.12) return 'far';
  return 'culled';
}
```

Named catalog objects must retain an exact point index in `userData.namedParticles`, fixing the legacy stale-`hoverPointIndex` focus bug.

The vertex shader must calculate point size in physical pixels:

```glsl
float distanceScale = uViewportHeight / max(1.0, -mvPosition.z);
gl_PointSize = clamp(aSize * distanceScale * uPixelRatio, uMinPointSize, uMaxPointSize);
```

- [ ] **Step 4: Implement the analytic fragment shader**

The fragment shader must derive, rather than sample, these components from `gl_PointCoord`:

```glsl
vec2 p = gl_PointCoord * 2.0 - 1.0;
float radius = length(p);
float core = exp(-radius * radius * 180.0);
float halo = exp(-radius * radius * 11.0);
float cross4 = pow(max(0.0, 1.0 - min(abs(p.x), abs(p.y)) * 18.0), 5.0);
vec2 diagonal = vec2(p.x + p.y, p.x - p.y) * 0.70710678;
float cross6 = pow(max(0.0, 1.0 - min(abs(diagonal.x), abs(diagonal.y)) * 22.0), 6.0);
float twinkle = 0.94 + 0.06 * sin(uTime * aTwinkleRate + aSeed * 31.4159);
float alpha = smoothstep(1.0, 0.0, radius) * (core + halo * 0.34 + mix(cross4, cross6, step(5.0, aSpikeCount)) * 0.18);
```

Use black-body-approximated RGB from `aTemperature`, premultiplied alpha, depth test enabled, depth write disabled, and additive blending. The far tier suppresses diffraction; the mid tier uses it only above a luminance threshold; the near/named tier always retains a sharp core and individually selected four- or six-ray spikes.

- [ ] **Step 5: Run the unit test and a build**

```powershell
npm run test -- tests/unit/star-attributes.test.js
npm run build
```

Expected: deterministic test passes and shader modules build.

- [ ] **Step 6: Commit**

```powershell
git add src/particles/star-attributes.js src/particles/particle-lod.js src/particles/create-star-field.js src/shaders/star.glsl.js tests/unit/star-attributes.test.js
git commit -m "feat: render every star with analytic GPU optics"
```

---

### Task 8: Add Anisotropic Dust, Layered Nebulae, and a Deep-Space Backdrop

**Files:**
- Create: `src/particles/create-dust-field.js`
- Create: `src/particles/create-nebula-field.js`
- Create: `src/space/create-deep-space.js`
- Create: `src/shaders/dust.glsl.js`
- Create: `src/shaders/nebula.glsl.js`
- Create: `tests/unit/deep-space.test.js`

**Interfaces:**
- Produces: `buildDustDescriptors({ count, seed }): DustDescriptor[]`.
- Produces: `buildNebulaLayers({ count, seed }): NebulaLayer[]`.
- Produces: `createDeepSpace({ textures, quality, hoverRegistry }): UniverseSystem`.
- `UniverseSystem` remains `{ group, hoverObjects, update(delta, now), dispose() }`.

- [ ] **Step 1: Write the failing depth-distribution test**

Create `tests/unit/deep-space.test.js`:

```js
import { describe, expect, it } from 'vitest';
import { buildDustDescriptors } from '../../src/particles/create-dust-field.js';
import { buildNebulaLayers } from '../../src/particles/create-nebula-field.js';

it('creates non-repeating depth layers with stable seeds', () => {
  const dust = buildDustDescriptors({ count: 900, seed: 77 });
  const nebulae = buildNebulaLayers({ count: 28, seed: 91 });
  expect(new Set(dust.map((item) => item.seed)).size).toBe(900);
  expect(new Set(nebulae.map((item) => `${item.depth}:${item.rotation.toFixed(5)}`)).size).toBe(28);
  expect(Math.min(...nebulae.map((item) => item.depth))).toBeLessThan(-2000);
  expect(Math.max(...nebulae.map((item) => item.depth))).toBeGreaterThan(2000);
});
```

- [ ] **Step 2: Run the test and verify missing modules**

```powershell
npm run test -- tests/unit/deep-space.test.js
```

Expected: module-resolution failure.

- [ ] **Step 3: Implement dust with directional scattering**

Use instanced camera-facing quads. Alpha must combine radial falloff, depth fade, and Henyey–Greenstein-style forward scattering:

```glsl
float phase = (1.0 - g * g) /
  pow(max(0.001, 1.0 + g * g - 2.0 * g * dot(viewDir, lightDir)), 1.5);
float alpha = radialMask * depthFade * phase * aOpacity;
```

Use `g = 0.58`, independent size/rotation/opacity, and a world-space distribution that creates foreground parallax without covering the hero planet.

- [ ] **Step 4: Implement 28 non-repeating nebula layers**

Each layer must use:

- five-octave FBM density,
- a second ridged-noise field for filaments,
- an offset dark-rift field,
- per-layer cold-blue, violet, or low-area warm color,
- depth intersection fade from the main depth buffer,
- seeded scale, rotation, depth, distortion, and opacity.

Keep combined median alpha below `0.12` so deep-space black remains black.

- [ ] **Step 5: Assemble the deep-space system**

`createDeepSpace` must:

- wrap `milkyway_2020_8k.webp` on an inward-facing sphere with low exposure,
- create procedural stars above the background but below local dust,
- migrate current deep anchors, phantom guides, Virgo cluster, distant galaxies, cosmic web, and black hole behind the unchanged `{ group, hoverObjects, update }` interface,
- discard only the currently dormant factories after their visual responsibilities have explicit replacements.

- [ ] **Step 6: Run tests and build**

```powershell
npm run test -- tests/unit/deep-space.test.js
npm run build
```

Expected: test passes and all shaders build.

- [ ] **Step 7: Commit**

```powershell
git add src/particles src/space src/shaders tests/unit/deep-space.test.js
git commit -m "feat: add volumetric deep-space layers"
```

---

### Task 9: Add Filmic Post-Processing Without Crushing Detail

**Files:**
- Create: `src/post/create-post-pipeline.js`
- Create: `src/post/grading-shader.js`
- Create: `tests/unit/post-config.test.js`

**Interfaces:**
- Produces: `createPostPipeline({ renderer, scene, camera, quality, size }): PostPipeline`.
- Produces: `createPostSettings(quality): { bloom, depthOfField, grain, vignette }`.
- `PostPipeline` is `{ render(), resize(width, height, pixelRatio), setFocusMode(mode), dispose() }`.
- `setFocusMode('free' | 'hero' | 'focused')` changes only depth-of-field focus/aperture and never changes scene object positions.

- [ ] **Step 1: Write the failing post-profile test**

Create `tests/unit/post-config.test.js`:

```js
import { describe, expect, it } from 'vitest';
import { createPostSettings } from '../../src/post/create-post-pipeline.js';
import { FLAGSHIP_QUALITY } from '../../src/config/quality.js';

it('keeps bloom selective and grading restrained', () => {
  const settings = createPostSettings(FLAGSHIP_QUALITY);
  expect(settings.bloom.threshold).toBeGreaterThanOrEqual(1);
  expect(settings.bloom.strength).toBeLessThan(0.7);
  expect(settings.grain).toBeLessThanOrEqual(0.025);
  expect(settings.vignette).toBeLessThanOrEqual(0.18);
});
```

- [ ] **Step 2: Run the test and verify missing module**

```powershell
npm run test -- tests/unit/post-config.test.js
```

Expected: module-resolution failure.

- [ ] **Step 3: Implement the composer**

Use pinned Three.js example modules:

```js
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
```

The pass order is Render → Bokeh → thresholded Bloom → grading/grain/vignette → Output. `resize()` must resize the composer and all resolution-dependent uniforms. `dispose()` must release render targets and passes.

- [ ] **Step 4: Implement grading**

The grading shader must:

- preserve absolute black when input luminance is zero,
- apply a subtle cool lift only above luminance `0.015`,
- add warm highlights only above luminance `0.72`,
- use vignette strength `0.14`,
- use frame-stable blue-noise-like grain amplitude `0.018`.

- [ ] **Step 5: Run tests and build**

```powershell
npm run test -- tests/unit/post-config.test.js
npm run build
```

Expected: test passes and post-processing imports resolve.

- [ ] **Step 6: Commit**

```powershell
git add src/post tests/unit/post-config.test.js
git commit -m "feat: add restrained filmic post pipeline"
```

---

### Task 10: Extract Camera, Picking, Search, UI, and Listener Disposal

**Files:**
- Create: `src/interaction/camera-controller.js`
- Create: `src/interaction/listener-bag.js`
- Create: `src/interaction/picking-controller.js`
- Create: `src/interaction/search-controller.js`
- Create: `src/ui/overlays.js`
- Create: `tests/unit/camera-controller.test.js`
- Create: `tests/unit/listener-bag.test.js`

**Interfaces:**
- Produces: `new CameraController({ camera, canvas, config })` with `update`, `focus`, `zoomByWheel`, `attach`, `dispose`, and serializable `state`.
- Produces: pure `createCameraState()` and `reduceWheelZoom(state, deltaY)` helpers.
- Produces: `new PickingController({ camera, canvas, overlays })` with `register`, `update`, `selected`, and `dispose`.
- Produces: `new SearchController({ targets, focus })` with `search(query, focusFirst): SearchResult[]` and `reset()`.
- Every `attach()` has a paired idempotent `dispose()`; reinitialization must not duplicate listeners.

- [ ] **Step 1: Write failing camera-state tests**

Create `tests/unit/camera-controller.test.js`:

```js
import { describe, expect, it } from 'vitest';
import { createCameraState, reduceWheelZoom } from '../../src/interaction/camera-controller.js';

describe('camera state', () => {
  it('clamps flagship multiscale zoom continuously', () => {
    const state = createCameraState();
    const closer = reduceWheelZoom(state, -800);
    const farther = reduceWheelZoom(closer, 1600);
    expect(closer.targetScaleLevel).toBeLessThan(state.targetScaleLevel);
    expect(farther.targetScaleLevel).toBeGreaterThan(closer.targetScaleLevel);
    expect(farther.targetScaleLevel).toBeLessThanOrEqual(1000);
  });

  it('initializes the approved cinematic hero pose', () => {
    const state = createCameraState();
    expect(state.yaw).toBeCloseTo(0.34, 5);
    expect(state.pitch).toBeCloseTo(0.12, 5);
    expect(state.targetScaleLevel).toBe(42);
  });
});
```

- [ ] **Step 2: Run test and verify missing module**

```powershell
npm run test -- tests/unit/camera-controller.test.js
```

Expected: module-resolution failure.

- [ ] **Step 3: Extract camera and pointer behavior**

Migrate current behavior from `index.html:766-1015` and `1098-1133`, preserving:

- mouse drag yaw/pitch,
- touch pointer capture and click suppression,
- two-pointer pinch,
- wheel zoom with `{ passive: false }`,
- WASD/Space/Ctrl movement,
- Shift fast and Alt slow modifiers,
- resize projection and renderer/composer sizing,
- `H` UI toggle.

The controller must reuse `Vector3` instances per frame instead of allocating new ones in `moveCamera`.

- [ ] **Step 4: Extract picking/search and fix indexed focus**

Migrate `index.html:500-530`, `721-764`, and `1017-1096`. Store the selected point index with each search result:

```js
{
  object,
  pointIndex,
  identity: `${object.uuid}:${pointIndex}`,
  info,
  searchText
}
```

`focusFirst` must call `focus(object, pointIndex)` from that result, never reuse the current hover index.

- [ ] **Step 5: Add listener-disposal coverage**

Create `tests/unit/listener-bag.test.js`:

```js
import { expect, it, vi } from 'vitest';
import { ListenerBag } from '../../src/interaction/listener-bag.js';

it('removes every listener exactly once', () => {
  const target = {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  };
  const callback = vi.fn();
  const options = { passive: false };
  const bag = new ListenerBag();
  bag.add(target, 'wheel', callback, options);
  bag.dispose();
  bag.dispose();
  expect(target.addEventListener).toHaveBeenCalledWith('wheel', callback, options);
  expect(target.removeEventListener).toHaveBeenCalledTimes(1);
  expect(target.removeEventListener).toHaveBeenCalledWith('wheel', callback, options);
});
```

Every interaction controller must register through `ListenerBag`, so calling its `dispose()` is idempotent.

- [ ] **Step 6: Run unit and parity tests**

```powershell
npm run test -- tests/unit/camera-controller.test.js tests/unit/listener-bag.test.js
npm run test:e2e
```

Expected: all tests pass.

- [ ] **Step 7: Commit**

```powershell
git add src/interaction src/ui tests
git commit -m "refactor: preserve and harden universe interaction"
```

---

### Task 11: Compose the Flagship App and Replace the Legacy Bootstrap

**Files:**
- Create: `src/core/universe-app.js`
- Create: `src/main.js`
- Create: `src/styles.css`
- Modify: `index.html`
- Create: `tests/e2e/universe.spec.js`

**Interfaces:**
- Produces: `createUniverseApp({ canvas, overlays, quality }): Promise<UniverseApp>`.
- `UniverseApp` is `{ start(), stop(), search(query, focusFirst), resize(), dispose(), debugSnapshot() }`.
- `debugSnapshot()` returns serializable counts, camera state, selected ID, renderer memory counters, frame metrics, and readiness.

- [ ] **Step 1: Write failing final integration checks**

Create `tests/e2e/universe.spec.js`:

```js
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__UNIVERSE_READY__ === true);
});

test('boots the flagship systems with local assets', async ({ page }) => {
  const snapshot = await page.evaluate(() => window.__UNIVERSE_DEBUG__.snapshot());
  expect(snapshot.ready).toBe(true);
  expect(snapshot.namedStars).toBe(62);
  expect(snapshot.indexedObjects).toBe(2510);
  expect(snapshot.starTiers).toEqual(['far', 'mid', 'near']);
  expect(snapshot.hasPostPipeline).toBe(true);
  expect(snapshot.assetFailures).toEqual([]);
});

test('searches and focuses a specific indexed point', async ({ page }) => {
  const result = await page.evaluate(() => {
    const matches = window.searchUniverse('NGC 1840', true);
    return {
      count: matches.length,
      selected: window.__UNIVERSE_DEBUG__.snapshot().selectedId
    };
  });
  expect(result.count).toBe(1);
  expect(result.selected).toBe('ngc:1840');
});

test('reports no console or WebGL errors during interaction', async ({ page }) => {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.reload();
  await page.waitForFunction(() => window.__UNIVERSE_READY__ === true);
  const canvas = page.locator('#universeCanvas');
  await canvas.hover({ position: { x: 700, y: 420 } });
  await page.mouse.down();
  await page.mouse.move(850, 510, { steps: 12 });
  await page.mouse.up();
  await page.mouse.wheel(0, -800);
  await page.waitForTimeout(800);
  expect(errors).toEqual([]);
});

test('restarts without duplicating listeners or frame loops', async ({ page }) => {
  const counts = await page.evaluate(async () => {
    const before = window.__UNIVERSE_DEBUG__.listenerCount();
    await window.__UNIVERSE_DEBUG__.restart();
    const after = window.__UNIVERSE_DEBUG__.listenerCount();
    return { before, after, loops: window.__UNIVERSE_DEBUG__.activeLoopCount() };
  });
  expect(counts.after).toBe(counts.before);
  expect(counts.loops).toBe(1);
});
```

- [ ] **Step 2: Run the tests and verify the new readiness API is missing**

```powershell
npm run test:e2e -- tests/e2e/universe.spec.js
```

Expected: timeout waiting for `window.__UNIVERSE_READY__`.

- [ ] **Step 3: Build the composition root**

`createUniverseApp` must:

1. create the renderer, scene, camera, post pipeline, overlays, and asset manager,
2. load the local manifest and update loading progress,
3. create the Solar System, star field, dust, nebulae, deep-space anchors, and guides,
4. register every hover/search object,
5. attach camera, picking, and search controllers,
6. start exactly one frame loop,
7. update orbit/spin/cloud/particle uniforms before `postPipeline.render()`,
8. expose compatibility APIs,
9. resolve readiness only after the first successfully rendered frame,
10. dispose every geometry, material, texture, pass, listener, and RAF it owns.

- [ ] **Step 4: Implement the approved hero composition**

Use these deterministic starting values:

```js
const HERO_SHOT = Object.freeze({
  targetBody: '地球',
  yaw: 0.34,
  pitch: 0.12,
  scaleLevel: 42,
  keyLightDirection: [-0.72, 0.38, 0.58],
  earthScreenCoverage: 0.46,
  backgroundRotation: [0.08, -0.32, 0]
});
```

Place Jupiter in the upper-left depth plane, Mars in the upper-right depth plane, the Moon in the lower-left foreground, and a cool minor planet in the lower-right depth plane. These are real scene objects from the catalog, not a static composite.

- [ ] **Step 5: Replace the classic script and split CSS**

Keep the current accessible DOM elements and IDs, move CSS from `index.html:12-304` into `src/styles.css`, and reduce the page script to:

```html
<script type="module" src="/src/main.js"></script>
```

`src/main.js` must wrap startup:

```js
import './styles.css';
import { FLAGSHIP_QUALITY } from './config/quality.js';
import { createUniverseApp } from './core/universe-app.js';
import { createOverlays } from './ui/overlays.js';

const overlays = createOverlays(document);

try {
  const app = await createUniverseApp({
    canvas: document.querySelector('#universeCanvas'),
    overlays,
    quality: FLAGSHIP_QUALITY
  });
  app.start();
} catch (error) {
  console.error(error);
  overlays.showError(error instanceof Error ? error.message : String(error));
}
```

- [ ] **Step 6: Run all functional checks**

```powershell
npm run test
npm run build
npm run test:e2e
```

Expected: all unit, legacy parity, and final integration tests pass; Vite build succeeds.

- [ ] **Step 7: Commit**

```powershell
git add index.html src tests
git commit -m "feat: integrate flagship interactive universe"
```

---

### Task 12: Add Visual, Error-Path, and Performance Acceptance Gates

**Files:**
- Create: `tests/visual/universe.visual.spec.js`
- Modify: `tests/e2e/universe.spec.js`
- Create: `docs/quality-verification.md`
- Modify: `src/core/universe-app.js`

**Interfaces:**
- Produces: repeatable screenshots at 1080p, 1440p, and 4K with deterministic time.
- Produces: `FrameMetrics` in `debugSnapshot()` with `medianFrameMs`, `p95FrameMs`, `drawCalls`, `textures`, and `geometries`.
- Produces: a tested visible failure state for missing critical assets and absent WebGL2.

- [ ] **Step 1: Write deterministic visual tests**

Create `tests/visual/universe.visual.spec.js`:

```js
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

const sizes = [
  { name: '1080p', width: 1920, height: 1080 },
  { name: '1440p', width: 2560, height: 1440 },
  { name: '4k', width: 3840, height: 2160 }
];

for (const size of sizes) {
  test(`hero composition ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/?deterministic=1');
    await page.waitForFunction(() => window.__UNIVERSE_READY__ === true);
    const canvas = page.locator('#universeCanvas');
    await expect(canvas).toHaveScreenshot(
      `hero-${size.name}.png`,
      { animations: 'disabled', maxDiffPixelRatio: 0.02, threshold: 0.08 }
    );
    const stats = await sharp(await canvas.screenshot()).stats();
    const luma =
      stats.channels[0].mean * 0.2126 +
      stats.channels[1].mean * 0.7152 +
      stats.channels[2].mean * 0.0722;
    expect(luma).toBeGreaterThan(2);
    expect(luma).toBeLessThan(80);
  });
}
```

In deterministic mode, fix the simulation date to `2026-07-29T00:00:00Z`, particle time to `12.5`, and camera pose to `HERO_SHOT`.

- [ ] **Step 2: Add exact error-path checks**

Add to `tests/e2e/universe.spec.js`:

```js
test('shows the exact failed asset instead of a black screen', async ({ page }) => {
  await page.route('**/earth_day_4k.webp', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#loadingScreen')).toContainText(
    '资源加载失败 — earthDay'
  );
  await expect(page.locator('#loadingScreen')).toContainText(
    'earth_day_4k.webp'
  );
});

test('shows the WebGL2 requirement when no WebGL2 context exists', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(type, options) {
      if (type === 'webgl2') return null;
      return original.call(this, type, options);
    };
  });
  await page.goto('/');
  await expect(page.locator('#loadingScreen')).toContainText(
    '此体验需要支持 WebGL2 的独立显卡与现代浏览器。'
  );
});
```

- [ ] **Step 3: Implement frame and resource metrics**

Collect a rolling 240-frame ring buffer. `debugSnapshot()` must return:

```js
{
  medianFrameMs,
  p95FrameMs,
  drawCalls: renderer.info.render.calls,
  textures: renderer.info.memory.textures,
  geometries: renderer.info.memory.geometries
}
```

Add a development-only focus-cycle test that performs 30 focus/reset cycles and asserts textures/geometries do not grow after the first complete cycle.

- [ ] **Step 4: Capture and inspect baselines on the target machine**

Run:

```powershell
npm run test:visual -- --update-snapshots
npm run test:visual
```

Inspect every saved image at original resolution for:

- sharp star cores without square edges,
- individual star temperature and diffraction variation,
- clean black background outside nebulae,
- no full-screen Bloom fog,
- sharp Earth day map, night mask, clouds, and atmosphere alignment,
- no nebula sheet intersections,
- no ring sorting errors,
- no visible color banding.

Reject and correct the responsible shader/material before accepting a baseline.

- [ ] **Step 5: Record measured acceptance evidence**

Create `docs/quality-verification.md` containing:

- GPU/browser/OS used,
- cold-load time,
- median and p95 frame time for hero, free-flight, and dense-nebula views at 1440p and 4K,
- confirmation that the named high-performance discrete GPU stays at or below 20 ms p95 frame time at 1440p and 33.4 ms p95 at 4K,
- draw-call, texture, and geometry counts,
- screenshot filenames,
- confirmation that all ten design acceptance criteria passed.

- [ ] **Step 6: Run the full release gate**

```powershell
npm run check
npm run test:visual
git status --short
```

Expected:

- all unit and functional tests pass,
- all three visual comparisons pass,
- build succeeds,
- console contains no shader error, texture 404, or unhandled rejection,
- Git status contains only intentional visual baselines and verification documentation.

- [ ] **Step 7: Commit**

```powershell
git add tests docs/quality-verification.md src/core/universe-app.js
git commit -m "test: verify flagship visual quality and runtime health"
```

---

## Plan Completion Criteria

Implementation is complete only when:

1. every task commit exists in local Git history,
2. `npm run check` passes,
3. `npm run test:visual` passes on the target desktop GPU,
4. the three required resolutions have inspected baselines,
5. the original interaction contract remains green,
6. asset credits and checksums are present,
7. the project launches through `npm run dev` with no external runtime CDN,
8. the target discrete GPU meets the 1440p ≤20 ms and 4K ≤33.4 ms p95 frame-time gates,
9. no temporary asset downloads or test servers remain running.
