import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';

const manifest = JSON.parse(
  await readFile(new URL('../../assets/source-manifest.json', import.meta.url), 'utf8')
);

const mandatoryKeys = [
  'earthDay',
  'earthNight',
  'earthHeight',
  'earthNormal',
  'earthOceanMask',
  'earthCloudAlpha',
  'mercuryAlbedo',
  'venusAlbedo',
  'moonAlbedo',
  'marsAlbedo',
  'ceresAlbedo',
  'jupiterAlbedo',
  'saturnAlbedo',
  'uranusAlbedo',
  'neptuneAlbedo',
  'plutoAlbedo',
  'milkyWay'
];

const colorKeys = [
  'earthDay',
  'earthDayFallback',
  'earthNight',
  'earthNightFallback',
  'mercuryAlbedo',
  'mercuryAlbedoFallback',
  'venusAlbedo',
  'venusAlbedoFallback',
  'moonAlbedo',
  'moonAlbedoFallback',
  'marsAlbedo',
  'marsAlbedoFallback',
  'ceresAlbedo',
  'ceresAlbedoFallback',
  'jupiterAlbedo',
  'jupiterAlbedoFallback',
  'saturnAlbedo',
  'saturnAlbedoFallback',
  'uranusAlbedo',
  'uranusAlbedoFallback',
  'neptuneAlbedo',
  'neptuneAlbedoFallback',
  'plutoAlbedo',
  'plutoAlbedoFallback',
  'milkyWay'
];

const geographicSamples = [
  ['central Pacific', 0, -150, 255],
  ['central Atlantic', 0, -30, 255],
  ['Indian Ocean', -20, 80, 255],
  ['Sahara', 25, 15, 0],
  ['Amazon', -5, -60, 0],
  ['Australia', -25, 135, 0],
  ['Greenland', 72, -40, 0],
  ['Antarctica', -80, 0, 0]
];

describe('texture manifest', () => {
  it('contains every mandatory flagship map at its minimum runtime width', async () => {
    for (const key of mandatoryKeys) {
      expect(manifest, `missing manifest key ${key}`).toHaveProperty(key);
      expect(manifest[key].width).toBeGreaterThanOrEqual(key === 'milkyWay' ? 8192 : 4096);
      await expect(
        access(new URL(`../../${manifest[key].path}`, import.meta.url))
      ).resolves.toBeUndefined();
    }
  });

  it('marks every display texture with the AssetManager color role', () => {
    for (const key of colorKeys) {
      expect(manifest[key].role, `${key} color-space role`).toBe('color');
    }
  });

  it('marks known oceans as water and land or ice as non-water', async () => {
    const maskBytes = await readFile(
      new URL(`../../${manifest.earthOceanMask.path}`, import.meta.url)
    );
    const { data, info } = await sharp(maskBytes)
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const sampleRadius = 10;

    for (const [name, latitude, longitude, expected] of geographicSamples) {
      const centerX = Math.round(((longitude + 180) / 360) * (info.width - 1));
      const centerY = Math.round(((90 - latitude) / 180) * (info.height - 1));
      let matchingPixels = 0;
      let sampledPixels = 0;

      for (let y = centerY - sampleRadius; y <= centerY + sampleRadius; y += 1) {
        for (let x = centerX - sampleRadius; x <= centerX + sampleRadius; x += 1) {
          if (data[y * info.width + x] === expected) matchingPixels += 1;
          sampledPixels += 1;
        }
      }

      expect(matchingPixels / sampledPixels, `${name} mask classification`).toBeGreaterThan(
        0.95
      );
    }

    let waterPixels = 0;
    let binary = true;
    for (const value of data) {
      if (value !== 0 && value !== 255) binary = false;
      if (value === 255) waterPixels += 1;
    }
    expect(binary, 'mask must remain binary').toBe(true);
    const waterCoverage = waterPixels / data.length;
    expect(waterCoverage).toBeGreaterThan(0.6);
    expect(waterCoverage).toBeLessThan(0.75);
  });

  it('records complete local provenance and checksums for every runtime map', async () => {
    for (const [key, asset] of Object.entries(manifest)) {
      expect(asset, `${key} path`).toHaveProperty('path');
      expect(asset, `${key} width`).toHaveProperty('width');
      expect(asset, `${key} height`).toHaveProperty('height');
      expect(asset, `${key} role`).toHaveProperty('role');
      expect(asset, `${key} provenance`).toHaveProperty('provenance');
      expect(asset, `${key} source`).toHaveProperty('source');
      expect(asset, `${key} sha256`).toHaveProperty('sha256');
      expect(asset.path).toMatch(/^assets\//);
      expect(asset.width).toBeGreaterThan(0);
      expect(asset.height).toBeGreaterThan(0);
      expect(asset.role).toMatch(/^(color|data:)/);
      expect(asset.sha256).toMatch(/^[a-f0-9]{64}$/);

      const assetUrl = new URL(`../../${asset.path}`, import.meta.url);
      await expect(access(assetUrl), `${key} file`).resolves.toBeUndefined();
      const actualSha256 = createHash('sha256')
        .update(await readFile(assetUrl))
        .digest('hex');
      expect(actualSha256, `${key} checksum`).toBe(asset.sha256);

      if (asset.provenance === 'downloaded') {
        expect(asset.source).toMatch(/^https:\/\//);
        expect(asset.originalFilename).toEqual(expect.any(String));
        expect(asset.originalFilename.length).toBeGreaterThan(0);
      } else {
        expect(asset.provenance).toBe('generated');
        expect(asset.source).toMatch(/^project:(procedural|imagegen)$/);
      }
    }
  });
});
