export const sunVertexShader = /* glsl */ `
  varying vec2 vSunUv;

  void main() {
    vSunUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const sunFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uRotation;

  varying vec2 vSunUv;

  float hash21(vec2 point) {
    point = fract(point * vec2(123.34, 456.21));
    point += dot(point, point + 45.32);
    return fract(point.x * point.y);
  }

  float valueNoise(vec2 point) {
    vec2 cell = floor(point);
    vec2 local = fract(point);
    local = local * local * (3.0 - 2.0 * local);
    return mix(
      mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), local.x),
      mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0)), local.x),
      local.y
    );
  }

  float solarGranulation(vec2 point) {
    float detail = valueNoise(point * 46.0);
    detail += valueNoise(point * 103.0 + 7.3) * 0.46;
    detail += valueNoise(point * 211.0 - 3.8) * 0.2;
    return detail / 1.66;
  }

  void main() {
    vec2 disc = vSunUv * 2.0 - 1.0;
    float radius = length(disc);
    if (radius > 1.0) discard;
    mat2 rotation = mat2(
      cos(uRotation),
      -sin(uRotation),
      sin(uRotation),
      cos(uRotation)
    );
    vec2 driftingUv = rotation * disc * 0.5 + 0.5
      + vec2(uTime * 0.00014, -uTime * 0.00009);
    float granulation = solarGranulation(driftingUv);
    float limb = sqrt(max(0.0, 1.0 - radius * radius));
    float faculae = smoothstep(0.62, 0.94, granulation)
      * mix(0.75, 0.22, limb);
    float mottling = 0.9 + granulation * 0.14 + faculae * 0.05;
    vec3 amber = vec3(1.0, 0.76, 0.4);
    vec3 whiteHot = vec3(1.0, 0.9, 0.64);
    vec3 color = mix(amber, whiteHot, pow(limb, 0.42));
    color *= mottling * mix(0.88, 1.08, pow(limb, 0.28));
    gl_FragColor = vec4(color * 1.22, 1.0);
  }
`;
