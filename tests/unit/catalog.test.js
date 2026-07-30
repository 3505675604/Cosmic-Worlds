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
