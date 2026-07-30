import { createHash } from 'node:crypto';
import { access, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { DataUtils } from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';

const HERO_WIDTH = 4096;
const HERO_HEIGHT = 2048;
const FALLBACK_WIDTH = 2048;
const FALLBACK_HEIGHT = 1024;
const MILKY_WAY_WIDTH = 8192;
const MILKY_WAY_HEIGHT = 4096;
const CLOUD_SEED = 0x6d2b79f5;

sharp.cache(false);
sharp.concurrency(1);

const SOURCE_PAGES = Object.freeze({
  earthDay: {
    source: 'https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/',
    originalFilename: 'world.200412.3x21600x10800.jpg'
  },
  earthNight: {
    source: 'https://visibleearth.nasa.gov/images/79765/night-lights-2012-map/79769l',
    originalFilename: 'dnb_land_ocean_ice.2012.13500x6750.jpg'
  },
  earthHeight: {
    source: 'https://visibleearth.nasa.gov/images/73934/topography/83047l',
    originalFilename: 'gebco_08_rev_elev_21600x10800.jpg'
  },
  mercury: {
    source: 'https://astrogeology.usgs.gov/search/map/mercury_messenger_mdis_basemap_enhanced_color_global_mosaic_665m',
    originalFilename: 'mercury_messenger_mdis_basemap_enhancedcolor_mosaic_global_1024.jpg'
  },
  venus: {
    source: 'https://science.nasa.gov/3d-resources/venus/',
    originalFilename: 'Venus.tif'
  },
  moon: {
    source: 'https://astrogeology.usgs.gov/search/map/moon_clementine_uvvis_global_mosaic_118m',
    originalFilename: 'lunar_clementine_uvvis_750nm_global_mosaic_1024.jpg'
  },
  mars: {
    source: 'https://science.nasa.gov/3d-resources/mars/',
    originalFilename: 'Mars.tif'
  },
  ceres: {
    source: 'https://astrogeology.usgs.gov/search/map/ceres_dawn_fc_global_mosaic_140m',
    originalFilename: 'ceres_dawn_fc_dlr_global_feb2016_1024.jpg'
  },
  jupiter: {
    source: 'https://science.nasa.gov/3d-resources/jupiter/',
    originalFilename: 'Jupiter.tif'
  },
  saturn: {
    source: 'https://science.nasa.gov/3d-resources/saturn/',
    originalFilename: 'Saturn.tif'
  },
  uranus: {
    source: 'https://science.nasa.gov/resource/uranus-3d-model/',
    originalFilename: 'Uranus_1_51118.glb'
  },
  neptune: {
    source: 'https://science.nasa.gov/3d-resources/neptune/',
    originalFilename: 'Neptune.tif'
  },
  pluto: {
    source: 'https://science.nasa.gov/3d-resources/pluto/',
    originalFilename: 'Pluto.tif'
  },
  milkyWay: {
    source: 'https://svs.gsfc.nasa.gov/4851/',
    originalFilename: 'milkyway_2020_8k_gal.exr'
  }
});

const manifest = {};

function sourcePath(sourceRoot, filename) {
  return new URL(filename, sourceRoot);
}

function outputPath(outputRoot, relativePath) {
  return new URL(relativePath.replace(/^assets\//, ''), outputRoot);
}

function sharpInput(input) {
  return input instanceof URL ? fileURLToPath(input) : input;
}

async function requireSource(url) {
  await access(url);
  const sourceStat = await stat(url);
  if (sourceStat.size === 0) {
    throw new Error(`Source file is empty: ${fileURLToPath(url)}`);
  }
}

async function ensureOutputDirectory(url) {
  await mkdir(new URL('.', url), { recursive: true });
}

function downloadedRecord(path, role, sourceInfo, transformation) {
  return {
    path,
    width: 0,
    height: 0,
    role,
    provenance: 'downloaded',
    source: sourceInfo.source,
    originalFilename: sourceInfo.originalFilename,
    transformation,
    sha256: ''
  };
}

function generatedRecord(path, role, transformation) {
  return {
    path,
    width: 0,
    height: 0,
    role,
    provenance: 'generated',
    source: 'project:procedural',
    transformation,
    sha256: ''
  };
}

async function writeWebp(input, outputRoot, relativePath, width, height) {
  const destination = outputPath(outputRoot, relativePath);
  await ensureOutputDirectory(destination);
  await sharp(sharpInput(input))
    .resize(width, height, { fit: 'fill', kernel: sharp.kernel.lanczos3 })
    .webp({ quality: 94, smartSubsample: true, effort: 6 })
    .toFile(fileURLToPath(destination));
}

async function prepareColorPair({
  input,
  outputRoot,
  key,
  fallbackKey,
  basename,
  role = 'color',
  sourceInfo
}) {
  const heroPath = `assets/${basename}_4k.webp`;
  const fallbackPath = `assets/${basename}_2k.webp`;
  const transformation =
    'Lanczos3 equirectangular resize; WebP quality 94. Upscaling is used when the authoritative source is smaller than the runtime dimensions.';

  await writeWebp(input, outputRoot, heroPath, HERO_WIDTH, HERO_HEIGHT);
  await writeWebp(input, outputRoot, fallbackPath, FALLBACK_WIDTH, FALLBACK_HEIGHT);

  manifest[key] = downloadedRecord(heroPath, role, sourceInfo, transformation);
  manifest[fallbackKey] = downloadedRecord(
    fallbackPath,
    role,
    sourceInfo,
    transformation
  );
}

async function createLinearHeight(source, outputRoot) {
  const { data } = await sharp(sharpInput(source))
    .resize(HERO_WIDTH, HERO_HEIGHT, {
      fit: 'fill',
      kernel: sharp.kernel.lanczos3
    })
    .greyscale()
    .normalise()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const linear = Buffer.allocUnsafe(data.length);
  for (let index = 0; index < data.length; index += 1) {
    linear[index] = Math.round(255 * Math.pow(data[index] / 255, 2.2));
  }

  const relativePath = 'assets/textures/earth/earth_height_4k.png';
  const destination = outputPath(outputRoot, relativePath);
  await ensureOutputDirectory(destination);
  await sharp(linear, {
    raw: { width: HERO_WIDTH, height: HERO_HEIGHT, channels: 1 }
  })
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toFile(fileURLToPath(destination));

  manifest.earthHeight = downloadedRecord(
    relativePath,
    'data:height-linear',
    SOURCE_PAGES.earthHeight,
    'Lanczos3 resize, grayscale normalization, and inverse-sRGB transfer to an 8-bit linear lossless PNG. The NASA source is shaded relief rather than a metric DEM.'
  );

  return linear;
}

async function createEarthNormal(height, outputRoot) {
  const normal = Buffer.allocUnsafe(HERO_WIDTH * HERO_HEIGHT * 3);
  const strength = 7.5;

  for (let y = 0; y < HERO_HEIGHT; y += 1) {
    const northY = Math.max(0, y - 1);
    const southY = Math.min(HERO_HEIGHT - 1, y + 1);
    for (let x = 0; x < HERO_WIDTH; x += 1) {
      const westX = x === 0 ? HERO_WIDTH - 1 : x - 1;
      const eastX = x === HERO_WIDTH - 1 ? 0 : x + 1;
      const dx =
        (height[y * HERO_WIDTH + eastX] - height[y * HERO_WIDTH + westX]) / 255;
      const dy =
        (height[southY * HERO_WIDTH + x] - height[northY * HERO_WIDTH + x]) / 255;
      const nx = -dx * strength;
      const ny = dy * strength;
      const nz = 1;
      const inverseLength = 1 / Math.hypot(nx, ny, nz);
      const target = (y * HERO_WIDTH + x) * 3;
      normal[target] = Math.round((nx * inverseLength * 0.5 + 0.5) * 255);
      normal[target + 1] = Math.round((ny * inverseLength * 0.5 + 0.5) * 255);
      normal[target + 2] = Math.round((nz * inverseLength * 0.5 + 0.5) * 255);
    }
  }

  const relativePath = 'assets/textures/earth/earth_normal_4k.png';
  const destination = outputPath(outputRoot, relativePath);
  await sharp(normal, {
    raw: { width: HERO_WIDTH, height: HERO_HEIGHT, channels: 3 }
  })
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toFile(fileURLToPath(destination));

  manifest.earthNormal = generatedRecord(
    relativePath,
    'data:normal-tangent-space',
    'Central differences from the prepared linear height map, with longitude wraparound and latitude clamping; encoded as tangent-space RGB.'
  );
}

async function createOceanMask(earthDaySource, outputRoot) {
  const { data } = await sharp(sharpInput(earthDaySource))
    .resize(HERO_WIDTH, HERO_HEIGHT, {
      fit: 'fill',
      kernel: sharp.kernel.lanczos3
    })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const mask = Buffer.allocUnsafe(HERO_WIDTH * HERO_HEIGHT);

  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    const offset = pixel * 3;
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    const blueDominance = blue - Math.max(red * 0.92, green * 0.76);
    const chroma = blue - Math.min(red, green);
    const brightSnowOrIce = red > 190 && green > 200 && blue > 210;
    const water = blueDominance > 6 && chroma > 8 && !brightSnowOrIce;
    mask[pixel] = water ? 255 : 0;
  }

  const relativePath = 'assets/textures/earth/earth_ocean_mask_4k.png';
  const destination = outputPath(outputRoot, relativePath);
  await sharp(mask, {
    raw: { width: HERO_WIDTH, height: HERO_HEIGHT, channels: 1 }
  })
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toFile(fileURLToPath(destination));

  manifest.earthOceanMask = generatedRecord(
    relativePath,
    'data:ocean-specular-mask',
    'Binary water-versus-land/ice classification derived from relative blue dominance and chroma, with bright snow/ice rejection, in the prepared NASA Blue Marble color map.'
  );
}

function seededNoiseGrid(size, octave) {
  const values = new Float32Array(size * size);
  let state = (CLOUD_SEED ^ Math.imul(octave + 1, 0x9e3779b9)) >>> 0;
  for (let index = 0; index < values.length; index += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    values[index] = (state >>> 0) / 0xffffffff;
  }
  return values;
}

function smoothstep(value) {
  return value * value * (3 - 2 * value);
}

async function createCloudAlpha(outputRoot) {
  const accumulated = new Float32Array(HERO_WIDTH * HERO_HEIGHT);
  const octaveSizes = [4, 8, 16, 32, 64, 128, 256, 512];
  let totalWeight = 0;

  for (let octave = 0; octave < octaveSizes.length; octave += 1) {
    const size = octaveSizes[octave];
    const grid = seededNoiseGrid(size, octave);
    const weight = Math.pow(0.54, octave);
    totalWeight += weight;

    for (let y = 0; y < HERO_HEIGHT; y += 1) {
      const gridY = (y * size) / (HERO_HEIGHT - 1);
      const y0 = Math.floor(gridY) % size;
      const y1 = (y0 + 1) % size;
      const fy = smoothstep(gridY - Math.floor(gridY));
      const row0 = y0 * size;
      const row1 = y1 * size;

      for (let x = 0; x < HERO_WIDTH; x += 1) {
        const gridX = (x * size) / (HERO_WIDTH - 1);
        const x0 = Math.floor(gridX) % size;
        const x1 = (x0 + 1) % size;
        const fx = smoothstep(gridX - Math.floor(gridX));
        const top = grid[row0 + x0] * (1 - fx) + grid[row0 + x1] * fx;
        const bottom = grid[row1 + x0] * (1 - fx) + grid[row1 + x1] * fx;
        accumulated[y * HERO_WIDTH + x] +=
          (top * (1 - fy) + bottom * fy) * weight;
      }
    }
  }

  const alpha = Buffer.allocUnsafe(accumulated.length);
  for (let index = 0; index < accumulated.length; index += 1) {
    const density = accumulated[index] / totalWeight;
    const shaped = Math.pow(Math.max(0, (density - 0.43) / 0.45), 1.35);
    alpha[index] = Math.round(Math.min(1, shaped) * 255);
  }

  const relativePath = 'assets/textures/earth/earth_cloud_alpha_4k.png';
  const destination = outputPath(outputRoot, relativePath);
  await sharp(alpha, {
    raw: { width: HERO_WIDTH, height: HERO_HEIGHT, channels: 1 }
  })
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toFile(fileURLToPath(destination));

  manifest.earthCloudAlpha = generatedRecord(
    relativePath,
    'data:cloud-alpha',
    `Eight-octave seeded periodic value noise (seed ${CLOUD_SEED}) with density shaping; both image axes repeat exactly.`
  );
}

function extractGlbImage(glb) {
  if (glb.readUInt32LE(0) !== 0x46546c67 || glb.readUInt32LE(4) !== 2) {
    throw new Error('Uranus source is not a glTF 2.0 binary file');
  }
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'));
  const image = json.images?.[0];
  const view = json.bufferViews?.[image?.bufferView];
  if (!image || !view || image.mimeType !== 'image/png') {
    throw new Error('Uranus GLB does not contain the expected embedded PNG');
  }
  const binaryHeader = 20 + jsonLength;
  const binaryStart = binaryHeader + 8;
  return glb.subarray(
    binaryStart + (view.byteOffset ?? 0),
    binaryStart + (view.byteOffset ?? 0) + view.byteLength
  );
}

function decodeLinearExrToDisplayRgb(exr) {
  const arrayBuffer = exr.buffer.slice(
    exr.byteOffset,
    exr.byteOffset + exr.byteLength
  );
  const parsed = new EXRLoader().parse(arrayBuffer);
  if (
    parsed.width !== MILKY_WAY_WIDTH ||
    parsed.height !== MILKY_WAY_HEIGHT ||
    parsed.data.length !== MILKY_WAY_WIDTH * MILKY_WAY_HEIGHT * 4
  ) {
    throw new Error(
      `Unexpected Milky Way EXR layout: ${parsed.width}x${parsed.height}, ${parsed.data.length} samples`
    );
  }

  const rgb = Buffer.allocUnsafe(MILKY_WAY_WIDTH * MILKY_WAY_HEIGHT * 3);
  for (let pixel = 0; pixel < MILKY_WAY_WIDTH * MILKY_WAY_HEIGHT; pixel += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      const linear = DataUtils.fromHalfFloat(parsed.data[pixel * 4 + channel]);
      const finite = Number.isFinite(linear) ? Math.max(0, linear) : 0;
      const filmic = 0.52 * Math.pow(finite / (finite + 0.22), 1 / 2.2);
      rgb[pixel * 3 + channel] = Math.round(Math.min(1, filmic) * 255);
    }
  }
  return rgb;
}

export async function prepareEarth(sourceRoot, outputRoot) {
  const earthDay = sourcePath(sourceRoot, 'earth_day.jpg');
  const earthNight = sourcePath(sourceRoot, 'earth_night.jpg');
  const earthTopography = sourcePath(sourceRoot, 'earth_topography.jpg');
  await Promise.all([
    requireSource(earthDay),
    requireSource(earthNight),
    requireSource(earthTopography)
  ]);

  await prepareColorPair({
    input: earthDay,
    outputRoot,
    key: 'earthDay',
    fallbackKey: 'earthDayFallback',
    basename: 'textures/earth/earth_day',
    sourceInfo: SOURCE_PAGES.earthDay
  });
  await prepareColorPair({
    input: earthNight,
    outputRoot,
    key: 'earthNight',
    fallbackKey: 'earthNightFallback',
    basename: 'textures/earth/earth_night',
    role: 'color',
    sourceInfo: SOURCE_PAGES.earthNight
  });

  const height = await createLinearHeight(earthTopography, outputRoot);
  await createEarthNormal(height, outputRoot);
  await createOceanMask(earthDay, outputRoot);
  await createCloudAlpha(outputRoot);
}

export async function preparePlanetMaps(sourceRoot, outputRoot) {
  const planets = [
    ['mercury', 'mercury.jpg', SOURCE_PAGES.mercury],
    ['venus', 'venus.tif', SOURCE_PAGES.venus],
    ['moon', 'moon.jpg', SOURCE_PAGES.moon],
    ['mars', 'mars.tif', SOURCE_PAGES.mars],
    ['ceres', 'ceres.jpg', SOURCE_PAGES.ceres],
    ['jupiter', 'jupiter.tif', SOURCE_PAGES.jupiter],
    ['saturn', 'saturn.tif', SOURCE_PAGES.saturn],
    ['neptune', 'neptune.tif', SOURCE_PAGES.neptune],
    ['pluto', 'pluto.tif', SOURCE_PAGES.pluto]
  ];

  for (const [name, filename, sourceInfo] of planets) {
    const source = sourcePath(sourceRoot, filename);
    await requireSource(source);
    await prepareColorPair({
      input: source,
      outputRoot,
      key: `${name}Albedo`,
      fallbackKey: `${name}AlbedoFallback`,
      basename: `textures/planets/${name}_albedo`,
      sourceInfo
    });
  }

  const uranusGlb = sourcePath(sourceRoot, 'uranus.glb');
  await requireSource(uranusGlb);
  const uranusTexture = extractGlbImage(await readFile(uranusGlb));
  await prepareColorPair({
    input: uranusTexture,
    outputRoot,
    key: 'uranusAlbedo',
    fallbackKey: 'uranusAlbedoFallback',
    basename: 'textures/planets/uranus_albedo',
    sourceInfo: SOURCE_PAGES.uranus
  });
}

export async function prepareMilkyWay(sourceRoot, outputRoot) {
  const exrSource = sourcePath(sourceRoot, 'milkyway_2020_8k_gal.exr');
  await requireSource(exrSource);
  const rgb = decodeLinearExrToDisplayRgb(await readFile(exrSource));
  const relativePath = 'assets/space/milkyway_2020_8k.webp';
  const destination = outputPath(outputRoot, relativePath);
  await ensureOutputDirectory(destination);
  await sharp(rgb, {
    raw: {
      width: MILKY_WAY_WIDTH,
      height: MILKY_WAY_HEIGHT,
      channels: 3
    }
  })
    .webp({ quality: 94, smartSubsample: true, effort: 6 })
    .toFile(fileURLToPath(destination));

  manifest.milkyWay = downloadedRecord(
    relativePath,
    'color',
    SOURCE_PAGES.milkyWay,
    'Native 8192x4096 ZIP-compressed half-float OpenEXR decode, restrained filmic compression, linear-to-display gamma, and WebP quality 94.'
  );
}

export async function writeManifestChecksums(outputRoot) {
  for (const [key, asset] of Object.entries(manifest)) {
    const file = outputPath(outputRoot, asset.path);
    const [metadata, bytes] = await Promise.all([
      sharp(fileURLToPath(file)).metadata(),
      readFile(file)
    ]);
    asset.width = metadata.width;
    asset.height = metadata.height;
    asset.sha256 = createHash('sha256').update(bytes).digest('hex');
    console.log(
      `${key}: ${asset.width}x${asset.height} ${asset.sha256} ${asset.path}`
    );
  }

  const manifestUrl = new URL('source-manifest.json', outputRoot);
  await writeFile(manifestUrl, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

const sourceRoot = new URL('../work/source-assets/', import.meta.url);
const outputRoot = new URL('../assets/', import.meta.url);

await prepareEarth(sourceRoot, outputRoot);
await preparePlanetMaps(sourceRoot, outputRoot);
await prepareMilkyWay(sourceRoot, outputRoot);
await writeManifestChecksums(outputRoot);
