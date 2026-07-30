import { describe, expect, it, vi } from 'vitest';
import {
  AssetLoadError,
  AssetManager
} from '../../src/core/asset-manager.js';
import { SRGBColorSpace } from 'three';

it('reports the exact failed asset key and path', async () => {
  const firstTexture = { dispose: vi.fn() };
  const cause = new Error('404');
  const textureLoader = {
    loadAsync: vi.fn(async (path) => {
      if (path.includes('missing')) throw cause;
      return firstTexture;
    })
  };
  const manager = new AssetManager({ textureLoader, onProgress: vi.fn() });
  let failure;
  try {
    await manager.load({
      earthDay: { path: '/ok.webp', role: 'color' },
      earthNight: { path: '/missing.png', role: 'color' }
    });
  } catch (error) {
    failure = error;
  }

  expect(failure).toBeInstanceOf(AssetLoadError);
  expect(failure).toMatchObject({
    key: 'earthNight',
    path: '/missing.png',
    cause
  });
  expect(failure.message).toContain('earthNight: /missing.png');
  expect(failure.loadedTextures).toEqual(new Map([['earthDay', firstTexture]]));
  expect(firstTexture.dispose).not.toHaveBeenCalled();
});

it('keeps the just-loaded texture in the shared partial Map before progress errors', async () => {
  const texture = { dispose: vi.fn() };
  const cause = new Error('overlay detached');
  const manager = new AssetManager({
    textureLoader: { loadAsync: vi.fn(async () => texture) },
    onProgress: vi.fn(() => {
      throw cause;
    })
  });

  await expect(manager.load({
    earthDay: { path: '/earth.webp', role: 'color' }
  })).rejects.toMatchObject({
    key: 'earthDay',
    path: '/earth.webp',
    cause,
    loadedTextures: new Map([['earthDay', texture]])
  });
});

it('keeps the just-loaded texture before color-space post-processing errors', async () => {
  const texture = {};
  const cause = new Error('read-only colorSpace');
  Object.defineProperty(texture, 'colorSpace', {
    set() {
      throw cause;
    }
  });
  const manager = new AssetManager({
    textureLoader: { loadAsync: vi.fn(async () => texture) }
  });

  await expect(manager.load({
    earthDay: { path: '/earth.webp', role: 'color' }
  })).rejects.toMatchObject({
    key: 'earthDay',
    path: '/earth.webp',
    cause,
    loadedTextures: new Map([['earthDay', texture]])
  });
});

it('loads each asset once, reports progress, and color-manages only color assets', async () => {
  const colorTexture = {};
  const dataTexture = {};
  const textureLoader = {
    loadAsync: vi.fn(async (path) => path === '/earth.webp' ? colorTexture : dataTexture)
  };
  const onProgress = vi.fn();
  const manager = new AssetManager({ textureLoader, onProgress });

  const textures = await manager.load({
    earthDay: {
      path: '/earth.webp', role: 'color', required: true, width: 2048, height: 1024,
      provenance: 'NASA', source: 'catalog', sha256: 'day'
    },
    earthNormal: {
      path: '/normal.webp', role: 'normal', required: true, width: 2048, height: 1024,
      provenance: 'NASA', source: 'catalog', sha256: 'normal'
    }
  });

  expect(textures).toEqual(new Map([
    ['earthDay', colorTexture],
    ['earthNormal', dataTexture]
  ]));
  expect(textureLoader.loadAsync).toHaveBeenCalledTimes(2);
  expect(onProgress.mock.calls).toEqual([
    [{ loaded: 1, total: 2, key: 'earthDay', path: '/earth.webp' }],
    [{ loaded: 2, total: 2, key: 'earthNormal', path: '/normal.webp' }]
  ]);
  expect(colorTexture.colorSpace).toBe(SRGBColorSpace);
  expect(dataTexture.colorSpace).toBeUndefined();
});
