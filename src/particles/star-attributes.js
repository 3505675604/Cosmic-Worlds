import { mulberry32 } from '../lib/math.js';

const VALID_TIERS = new Set(['far', 'mid', 'near', 'named']);
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const TIER_PROFILE = Object.freeze({
  far: Object.freeze({ sizeMin: 0.72, sizeMax: 1.3, brightnessMin: 0.86, brightnessMax: 1.28 }),
  mid: Object.freeze({ sizeMin: 1.05, sizeMax: 2.05, brightnessMin: 0.94, brightnessMax: 1.42 }),
  near: Object.freeze({ sizeMin: 1.7, sizeMax: 3.7, brightnessMin: 1.02, brightnessMax: 1.68 }),
  named: Object.freeze({ sizeMin: 2.5, sizeMax: 6.2, brightnessMin: 1.16, brightnessMax: 2 })
});

function validateOptions({ count, seed, radiusMin, radiusMax, tier }) {
  if (!Number.isInteger(count) || count < 0) {
    throw new TypeError('count must be a non-negative integer.');
  }
  if (!Number.isFinite(seed)) {
    throw new TypeError('seed must be finite.');
  }
  if (!Number.isFinite(radiusMin) || radiusMin < 0) {
    throw new TypeError('radiusMin must be a finite non-negative number.');
  }
  if (!Number.isFinite(radiusMax) || radiusMax < 0) {
    throw new TypeError('radiusMax must be a finite non-negative number.');
  }
  if (radiusMin > radiusMax) {
    throw new RangeError('radiusMin must be less than or equal to radiusMax.');
  }
  if (!VALID_TIERS.has(tier)) {
    throw new TypeError(`tier must be one of: ${[...VALID_TIERS].join(', ')}.`);
  }
}

export function buildStarAttributes({
  count,
  seed,
  radiusMin,
  radiusMax,
  tier
}) {
  validateOptions({ count, seed, radiusMin, radiusMax, tier });

  const random = mulberry32(seed);
  const profile = TIER_PROFILE[tier];
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const temperatures = new Float32Array(count);
  const spikeCounts = new Float32Array(count);
  const twinkleRates = new Float32Array(count);
  const radialMinCubed = radiusMin ** 3;
  const radialRangeCubed = radiusMax ** 3 - radialMinCubed;
  const rotation = random() * Math.PI * 2;

  for (let index = 0; index < count; index += 1) {
    const normalizedIndex = count === 0 ? 0 : (index + 0.5) / count;
    const y = 1 - normalizedIndex * 2;
    const horizontal = Math.sqrt(Math.max(0, 1 - y * y));
    const angle = rotation + index * GOLDEN_ANGLE;
    const radius = Math.cbrt(radialMinCubed + random() * radialRangeCubed);
    const offset = index * 3;

    positions[offset] = Math.cos(angle) * horizontal * radius;
    positions[offset + 1] = y * radius;
    positions[offset + 2] = Math.sin(angle) * horizontal * radius;

    const brightness = profile.brightnessMin
      + random() * (profile.brightnessMax - profile.brightnessMin);
    const tint = 0.94 + random() * 0.06;
    colors[offset] = brightness;
    colors[offset + 1] = brightness * tint;
    colors[offset + 2] = brightness * (0.96 + random() * 0.08);

    sizes[index] = profile.sizeMin + random() * (profile.sizeMax - profile.sizeMin);
    seeds[index] = count === 0 ? 0 : (index + random()) / count;
    temperatures[index] = 2200 + random() * 9800;
    spikeCounts[index] = random() < 0.68 ? 4 : 6;
    twinkleRates[index] = 0.35 + random() * 1.45;
  }

  return {
    positions,
    colors,
    sizes,
    seeds,
    temperatures,
    spikeCounts,
    twinkleRates
  };
}
