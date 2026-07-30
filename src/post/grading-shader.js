import { Vector2 } from 'three';

export const GRADING_SHADER = {
  name: 'FlagshipFilmicGrade',
  uniforms: {
    tDiffuse: { value: null },
    resolution: { value: new Vector2(1, 1) },
    grainAmount: { value: 0.018 },
    vignetteStrength: { value: 0.14 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;

    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;

    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform float grainAmount;
    uniform float vignetteStrength;

    float stableHash(vec2 pixel) {
      vec3 p3 = fract(vec3(pixel.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 inputColor = texture2D(tDiffuse, vUv);
      vec3 graded = inputColor.rgb;
      float luminance = dot(graded, vec3(0.2126, 0.7152, 0.0722));

      if (luminance <= 0.015) {
        gl_FragColor = inputColor;
        return;
      }

      float liftGate = smoothstep(0.015, 0.08, luminance);
      float highlightGate = smoothstep(0.72, 1.6, luminance);
      graded += vec3(-0.0015, 0.002, 0.006) * liftGate;
      graded += vec3(0.008, 0.003, -0.002) * highlightGate;

      vec2 pixel = floor(vUv * resolution);
      float grain = (stableHash(pixel) - 0.5) * grainAmount;
      float gatedGrain = grain * liftGate;
      graded = max(graded + vec3(gatedGrain), vec3(0.0));

      vec2 centered = vUv * 2.0 - 1.0;
      float edge = smoothstep(0.35, 1.15, dot(centered, centered));
      float vignette = 1.0 - vignetteStrength * edge;
      graded *= vignette;

      gl_FragColor = vec4(graded, inputColor.a);
    }
  `,
};
