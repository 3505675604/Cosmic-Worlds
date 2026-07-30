import {
  AdditiveBlending,
  BackSide,
  Color,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3
} from 'three';
import { FLAGSHIP_QUALITY } from '../config/quality.js';
import {
  atmosphereFragmentShader,
  atmosphereVertexShader
} from '../shaders/atmosphere.glsl.js';

export function createAtmosphere({
  radius,
  color,
  density,
  sunPosition,
  opacity = 0.72
}) {
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new TypeError('Atmosphere radius must be a positive finite number.');
  }

  const initialSunDirection = sunPosition?.isVector3
    ? sunPosition.clone().normalize()
    : new Vector3(1, 0, 0);
  const geometry = new SphereGeometry(
    radius,
    FLAGSHIP_QUALITY.sphereSegments[0],
    FLAGSHIP_QUALITY.sphereSegments[1]
  );
  const material = new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(color) },
      uDensity: { value: density },
      uOpacity: { value: opacity },
      uSunDirection: { value: initialSunDirection }
    },
    vertexShader: atmosphereVertexShader,
    fragmentShader: atmosphereFragmentShader,
    side: BackSide,
    blending: AdditiveBlending,
    transparent: true,
    depthTest: true,
    depthWrite: false
  });
  return new Mesh(geometry, material);
}
