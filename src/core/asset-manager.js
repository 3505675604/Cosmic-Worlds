import { SRGBColorSpace } from 'three';

export class AssetLoadError extends Error {
  constructor({ key, path, cause, loadedTextures }) {
    super(`Asset load failed — ${key}: ${path}`, { cause });
    this.name = 'AssetLoadError';
    this.key = key;
    this.path = path;
    this.loadedTextures = loadedTextures;
  }
}

export class AssetManager {
  constructor({ textureLoader, onProgress }) {
    this.textureLoader = textureLoader;
    this.onProgress = onProgress;
  }

  async load(manifest) {
    const assets = Object.entries(manifest);
    const textures = new Map();

    for (const [key, asset] of assets) {
      try {
        const texture = await this.textureLoader.loadAsync(asset.path);
        textures.set(key, texture);
        if (asset.role === 'color') {
          texture.colorSpace = SRGBColorSpace;
        }
        this.onProgress?.({
          loaded: textures.size,
          total: assets.length,
          key,
          path: asset.path
        });
      } catch (cause) {
        throw new AssetLoadError({
          key,
          path: asset.path,
          cause,
          loadedTextures: textures
        });
      }
    }

    return textures;
  }
}
