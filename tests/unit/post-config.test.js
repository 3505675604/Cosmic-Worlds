import { readFileSync } from 'node:fs';
import {
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  Scene,
  Sprite,
  SpriteMaterial
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FLAGSHIP_QUALITY } from '../../src/config/quality.js';
import {
  createPostPipeline,
  createPostSettings,
  withOpaqueDepthParticipants
} from '../../src/post/create-post-pipeline.js';

describe('post-processing settings', () => {
  it('keeps bloom selective and grading restrained', () => {
    const settings = createPostSettings(FLAGSHIP_QUALITY);

    expect(settings.bloom).toEqual(FLAGSHIP_QUALITY.bloom);
    expect(settings.bloom.threshold).toBeGreaterThanOrEqual(1);
    expect(settings.bloom.strength).toBeLessThan(0.7);
    expect(settings.bloom.radius).toBeLessThanOrEqual(0.75);
    expect(settings.grain).toBe(0.018);
    expect(settings.vignette).toBe(0.14);
    expect(settings.antialias).toBe('SMAA');
    expect(createPostSettings(FLAGSHIP_QUALITY)).toEqual(settings);
  });

  it('returns complete immutable depth-of-field presets', () => {
    const settings = createPostSettings(FLAGSHIP_QUALITY);

    expect(settings.depthOfField.free.enabled).toBe(false);
    for (const mode of ['hero', 'focused']) {
      expect(settings.depthOfField[mode]).toMatchObject({
        enabled: true,
        focus: FLAGSHIP_QUALITY.depthOfField.focus,
        aperture: FLAGSHIP_QUALITY.depthOfField.aperture,
        maxBlur: FLAGSHIP_QUALITY.depthOfField.maxBlur,
      });
      expect(settings.depthOfField[mode].focus).toBeGreaterThan(0);
      expect(settings.depthOfField[mode].aperture).toBeGreaterThan(0);
      expect(settings.depthOfField[mode].maxBlur).toBeGreaterThan(0);
    }

    expect(Object.isFrozen(settings)).toBe(true);
    expect(Object.isFrozen(settings.bloom)).toBe(true);
    expect(Object.isFrozen(settings.depthOfField)).toBe(true);
    expect(Object.isFrozen(settings.depthOfField.hero)).toBe(true);
    expect(settings.depthOfField.hero.focus).toBeCloseTo(
      2018.7254453550374,
      10
    );
    expect(() => {
      settings.bloom.strength = 10;
    }).toThrow(TypeError);
  });

  it('accepts every restrained bloom boundary', () => {
    const bloom = { threshold: 1, strength: 0, radius: 0.75 };
    const settings = createPostSettings({ ...FLAGSHIP_QUALITY, bloom });

    expect(settings.bloom).toEqual(bloom);
  });

  it.each([
    ['non-finite threshold', { threshold: Number.NaN, strength: 0.2, radius: 0.4 }],
    ['low threshold', { threshold: 0.999, strength: 0.2, radius: 0.4 }],
    ['non-finite strength', { threshold: 1, strength: Number.NaN, radius: 0.4 }],
    ['negative strength', { threshold: 1, strength: -0.001, radius: 0.4 }],
    ['strength at the exclusive limit', { threshold: 1, strength: 0.7, radius: 0.4 }],
    ['non-finite radius', { threshold: 1, strength: 0.2, radius: Number.NaN }],
    ['negative radius', { threshold: 1, strength: 0.2, radius: -0.001 }],
    ['radius above the limit', { threshold: 1, strength: 0.2, radius: 0.751 }],
  ])('rejects %s', (_label, bloom) => {
    expect(() =>
      createPostSettings({ ...FLAGSHIP_QUALITY, bloom }),
    ).toThrow(RangeError);
  });
});

describe('grading shader source contract', () => {
  const source = readFileSync(
    new URL('../../src/post/grading-shader.js', import.meta.url),
    'utf8',
  );

  it('gates every additive grade away from exact black', () => {
    expect(source).toMatch(/smoothstep\(\s*0\.015\s*,[^;]+luminance\s*\)/);
    expect(source).toMatch(/smoothstep\(\s*0\.72\s*,[^;]+luminance\s*\)/);
    expect(source).toMatch(
      /if\s*\(\s*luminance\s*<=\s*0\.015\s*\)\s*\{[\s\S]*?gl_FragColor\s*=\s*inputColor\s*;[\s\S]*?return\s*;/,
    );

    const blackGuardIndex = source.indexOf('luminance <= 0.015');
    const additiveStatements = source.match(/graded\s*\+=\s*[^;]+;/g) ?? [];
    expect(additiveStatements).toHaveLength(2);
    expect(source.match(/graded\s*\+\s*vec3/g)).toHaveLength(1);
    expect(blackGuardIndex).toBeGreaterThan(-1);
    for (const statement of additiveStatements) {
      expect(source.indexOf(statement)).toBeGreaterThan(blackGuardIndex);
      expect(statement).toMatch(/\*\s*(?:liftGate|highlightGate)\s*;/);
    }

    expect(source).toMatch(/grain[^;]*\*\s*liftGate/);
    expect(source).toMatch(
      /graded\s*=\s*max\(\s*graded\s*\+\s*vec3\(\s*gatedGrain\s*\)/,
    );
    expect(source).not.toMatch(/graded\s*=\s*graded\s*\+/);
    expect(source).toMatch(/graded\s*\*=\s*vignette/);
  });

  it('uses frame-stable single-sample grain without channel offsets', () => {
    expect(source).not.toMatch(/uniform\s+float\s+(?:u?Time|time)/i);
    expect(source.match(/texture2D\(\s*tDiffuse\s*,\s*vUv\s*\)/g)).toHaveLength(1);
    expect(source).not.toMatch(/texture2D\([^,]+,\s*vUv\s*[+-]/);
  });
});

function createPostprocessingDoubles(events) {
  class DisposablePass {
    constructor(kind) {
      this.kind = kind;
      this.enabled = true;
      this.dispose = vi.fn(() => events.push(['dispose', kind]));
      events.passes ??= [];
      events.passes.push(this);
    }
  }

  class EffectComposer {
    constructor(renderer) {
      this.renderer = renderer;
      this.passes = [];
      this.render = vi.fn(() => events.push(['render']));
      this.setPixelRatio = vi.fn((value) => events.push(['pixelRatio', value]));
      this.setSize = vi.fn((width, height) => events.push(['size', width, height]));
      this.dispose = vi.fn(() => events.push(['dispose', 'composer']));
      events.composer = this;
      events.push(['construct', 'composer']);
    }

    addPass(pass) {
      this.passes.push(pass);
      events.push(['add', pass.kind]);
    }
  }

  class RenderPass extends DisposablePass {
    constructor(scene, camera) {
      super('render');
      this.scene = scene;
      this.camera = camera;
    }
  }

  class BokehPass extends DisposablePass {
    constructor(scene, camera, params) {
      super('bokeh');
      this.scene = scene;
      this.camera = camera;
      this.uniforms = {
        focus: { value: params.focus },
        aperture: { value: params.aperture },
        maxblur: { value: params.maxblur },
      };
    }
  }

  class UnrealBloomPass extends DisposablePass {
    constructor(resolution, strength, radius, threshold) {
      super('bloom');
      Object.assign(this, { resolution, strength, radius, threshold });
    }
  }

  class ShaderPass extends DisposablePass {
    constructor(shader) {
      super('grading');
      this.uniforms = shader.uniforms;
    }
  }

  class OutputPass extends DisposablePass {
    constructor() {
      super('output');
    }
  }

  class SMAAPass extends DisposablePass {
    constructor() {
      super('smaa');
    }
  }

  return {
    EffectComposer,
    RenderPass,
    BokehPass,
    UnrealBloomPass,
    ShaderPass,
    OutputPass,
    SMAAPass,
  };
}

async function createPipelineFixture() {
  const { createPostPipeline } = await import(
    '../../src/post/create-post-pipeline.js'
  );
  const events = [];
  const renderer = { dispose: vi.fn() };
  const scene = { dispose: vi.fn() };
  const camera = { aspect: 16 / 9, near: 0.1, far: 18_000, dispose: vi.fn() };
  const constructors = createPostprocessingDoubles(events);
  const pipeline = createPostPipeline({
    renderer,
    scene,
    camera,
    quality: FLAGSHIP_QUALITY,
    size: { width: 800, height: 450, pixelRatio: 3 },
    constructors,
  });
  const composer = events.composer;

  return { pipeline, renderer, scene, camera, constructors, events, composer };
}

describe('post-processing pipeline', () => {
  it('excludes only transparent and non-surface renderables from Bokeh depth and restores them', () => {
    const scene = new Scene();
    const group = new Group();
    const opaque = new Mesh(
      new BufferGeometry(),
      new MeshBasicMaterial({ transparent: false, depthWrite: true })
    );
    const transparent = new Mesh(
      new BufferGeometry(),
      new MeshBasicMaterial({ transparent: true })
    );
    const depthless = new Mesh(
      new BufferGeometry(),
      new MeshBasicMaterial({ depthWrite: false })
    );
    const points = new Points(new BufferGeometry(), new PointsMaterial());
    const line = new Line(new BufferGeometry(), new LineBasicMaterial());
    const sprite = new Sprite(new SpriteMaterial());
    const alreadyHidden = new Mesh(
      new BufferGeometry(),
      new MeshBasicMaterial({ transparent: true })
    );
    alreadyHidden.visible = false;
    group.add(opaque, transparent, depthless, points, line, sprite, alreadyHidden);
    scene.add(group);

    const result = withOpaqueDepthParticipants(scene, () => ({
      group: group.visible,
      opaque: opaque.visible,
      transparent: transparent.visible,
      depthless: depthless.visible,
      points: points.visible,
      line: line.visible,
      sprite: sprite.visible,
      alreadyHidden: alreadyHidden.visible
    }));

    expect(result).toEqual({
      group: true,
      opaque: true,
      transparent: false,
      depthless: false,
      points: false,
      line: false,
      sprite: false,
      alreadyHidden: false
    });
    expect([
      group.visible,
      opaque.visible,
      transparent.visible,
      depthless.visible,
      points.visible,
      line.visible,
      sprite.visible,
      alreadyHidden.visible
    ]).toEqual([true, true, true, true, true, true, true, false]);
  });

  it('restores Bokeh depth exclusions even when the depth render throws', () => {
    const scene = new Scene();
    const transparent = new Mesh(
      new BufferGeometry(),
      new MeshBasicMaterial({ transparent: true })
    );
    scene.add(transparent);

    expect(() => withOpaqueDepthParticipants(scene, () => {
      expect(transparent.visible).toBe(false);
      throw new Error('depth render failed');
    })).toThrow('depth render failed');
    expect(transparent.visible).toBe(true);
  });

  it('constructs the exact linear-to-display pass order', async () => {
    const { events } = await createPipelineFixture();

    expect(events.filter(([event]) => event === 'add')).toEqual([
      ['add', 'render'],
      ['add', 'bokeh'],
      ['add', 'bloom'],
      ['add', 'grading'],
      ['add', 'smaa'],
      ['add', 'output'],
    ]);
  });

  it('clamps DPR once and keeps composer size in CSS pixels', async () => {
    const { pipeline, events } = await createPipelineFixture();
    const grading = events.passes.find((pass) => pass.kind === 'grading');
    events.length = 0;

    pipeline.resize(1200, 700, 4);

    expect([...events]).toEqual([
      ['pixelRatio', FLAGSHIP_QUALITY.maxPixelRatio],
      ['size', 1200, 700],
    ]);
    expect(grading.uniforms.resolution.value.toArray()).toEqual([2400, 1400]);
    expect(() => pipeline.resize(0, 700, 1)).toThrow(RangeError);
  });

  it('enables Bokeh only for hero and focused modes', async () => {
    const { pipeline, events } = await createPipelineFixture();
    const bokeh = events.passes.find((pass) => pass.kind === 'bokeh');

    expect(bokeh.enabled).toBe(false);
    pipeline.setFocusMode('hero');
    expect(bokeh.enabled).toBe(true);
    expect(bokeh.uniforms.focus.value).toBe(
      FLAGSHIP_QUALITY.depthOfField.focus,
    );
    pipeline.setFocusMode('focused', 72);
    expect(bokeh.enabled).toBe(true);
    expect(bokeh.uniforms.focus.value).toBe(72);
    pipeline.setFocusMode('free');
    expect(bokeh.enabled).toBe(false);
    expect(() => pipeline.setFocusMode('focused', 0)).toThrow(RangeError);
  });

  it('disposes owned resources once without disposing shared inputs', async () => {
    const { pipeline, renderer, scene, camera, events } =
      await createPipelineFixture();
    events.length = 0;

    pipeline.dispose();
    pipeline.dispose();
    pipeline.render();

    expect([...events]).toEqual([
      ['dispose', 'output'],
      ['dispose', 'smaa'],
      ['dispose', 'grading'],
      ['dispose', 'bloom'],
      ['dispose', 'bokeh'],
      ['dispose', 'render'],
      ['dispose', 'composer'],
    ]);
    expect(renderer.dispose).not.toHaveBeenCalled();
    expect(scene.dispose).not.toHaveBeenCalled();
    expect(camera.dispose).not.toHaveBeenCalled();
  });

  it('unwinds already-created passes in reverse order when construction fails', () => {
    const events = [];
    const constructors = createPostprocessingDoubles(events);
    constructors.ShaderPass = class FailingShaderPass {
      constructor() {
        events.push(['construct', 'grading-failed']);
        throw new Error('grading constructor failed');
      }
    };

    expect(() => createPostPipeline({
      renderer: {},
      scene: {},
      camera: {},
      quality: FLAGSHIP_QUALITY,
      size: { width: 800, height: 450, pixelRatio: 1 },
      constructors
    })).toThrow('grading constructor failed');

    expect(events.filter(([event]) => event === 'dispose')).toEqual([
      ['dispose', 'bloom'],
      ['dispose', 'bokeh'],
      ['dispose', 'render'],
      ['dispose', 'composer']
    ]);
  });
});
