import { describe, expect, it, vi } from 'vitest';
import { Texture, Vector3 } from 'three';
import { createEarth } from '../../src/celestial/create-earth.js';
import { requiredTextureKeys } from '../../src/celestial/create-body.js';
import { SOLAR_BODIES } from '../../src/data/bodies.js';
import { SearchController } from '../../src/interaction/search-controller.js';
import { createDeepSpace } from '../../src/space/create-deep-space.js';

function target(id, title, searchText = title) {
  return { uuid: id, userData: { id, hoverInfo: { id, title }, searchText } };
}

describe('SearchController', () => {
  it('indexes named Points individually so NGC 1840 keeps its catalog point index', () => {
    const points = target('points', 'catalog');
    points.userData.namedParticles = [
      { id: 'star:sirius', pointIndex: 0, hoverInfo: { id: 'star:sirius', title: 'Sirius' }, searchText: 'sirius' },
      { id: 'ngc:1840', pointIndex: 2011, hoverInfo: { id: 'ngc:1840', title: 'NGC 1840' }, searchText: 'ngc 1840' }
    ];
    const focus = vi.fn();
    const search = new SearchController({ targets: [target('earth-a', 'Earth', 'earth'), target('earth-b', 'Earth atmosphere', 'earth'), points], focus });

    const ngc = search.search('NGC 1840', true);

    expect(ngc).toHaveLength(1);
    expect(ngc[0]).toMatchObject({ object: points, pointIndex: 2011, id: 'ngc:1840' });
    expect(focus).toHaveBeenCalledWith(ngc[0]);
    expect(search.search('earth')).toHaveLength(2);
    expect(search.search('Sirius')).toHaveLength(1);
  });

  it('returns deterministic registration then point-index order and resets empty searches', () => {
    const first = target('first', 'Alpha', 'target');
    const points = target('points', 'catalog');
    points.userData.namedParticles = [
      { id: 'late', pointIndex: 7, hoverInfo: { title: 'late' }, searchText: 'target' },
      { id: 'early', pointIndex: 2, hoverInfo: { title: 'early' }, searchText: 'target' }
    ];
    const search = new SearchController({ targets: [first, points], focus: vi.fn() });

    expect(search.search('target').map((result) => result.id)).toEqual(['first', 'early', 'late']);
    expect(search.search('')).toEqual([]);
  });

  it('makes setTargets a no-op after disposal', () => {
    const original = target('original', 'Original');
    const replacement = target('replacement', 'Replacement');
    const search = new SearchController({ targets: [original] });
    search.dispose();

    search.setTargets([replacement]);

    expect(search.search('Replacement')).toEqual([]);
    expect(replacement.userData.searchMatch).toBeUndefined();
  });

  it('preserves exact legacy counts from real Earth and deep-space factory outputs', () => {
    const earthDefinition = SOLAR_BODIES.find(({ id }) => id === 'planet:earth');
    const textures = new Map(
      requiredTextureKeys(earthDefinition).map((key) => [key, new Texture()])
    );
    const earth = createEarth({
      definition: earthDefinition,
      textures,
      sunPosition: new Vector3(1, 0, 0),
      anisotropy: 1
    });
    const milkyWay = new Texture();
    const deepSpace = createDeepSpace({
      textures: { milkyWay },
      quality: {
        maxPixelRatio: 1,
        maxAnisotropy: 1,
        particles: { far: 1, mid: 1, near: 1, dust: 0 }
      },
      maxAnisotropy: 1,
      cameraProvider: () => null
    });
    const namedPoints = deepSpace.hoverObjects.find(
      (object) => object.isPoints && object.userData.namedParticles?.length
    );
    const search = new SearchController({
      targets: [earth.group, earth.surface, namedPoints]
    });

    expect(namedPoints.userData.namedParticles).toHaveLength(2572);
    expect(search.search('地球')).toHaveLength(2);
    expect(search.search('Sirius')).toHaveLength(1);
    const ngc = search.search('NGC 1840');
    expect(ngc).toHaveLength(1);
    expect(ngc[0]).toMatchObject({
      object: namedPoints,
      id: 'ngc:1840',
      pointIndex: 2011
    });

    search.dispose();
    earth.dispose();
    deepSpace.dispose();
    for (const texture of textures.values()) texture.dispose();
    milkyWay.dispose();
  });
});
