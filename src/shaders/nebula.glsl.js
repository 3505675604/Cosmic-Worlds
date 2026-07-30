export const nebulaVertexShader = /* glsl */`
in vec3 aWorldPosition;
in vec2 aScale;
in float aRotation;
in float aOpacity;
in float aSeed;
in float aDistortion;
in vec3 aPalette;

out vec2 vUv;
out float vOpacity;
out float vSeed;
out float vDistortion;
out vec3 vPalette;

void main() {
  vec2 corner = position.xy * aScale;
  float cosine = cos(aRotation);
  float sine = sin(aRotation);
  corner = mat2(cosine, -sine, sine, cosine) * corner;
  vec4 viewCenter = modelViewMatrix * vec4(aWorldPosition, 1.0);
  viewCenter.xy += corner;

  vUv = uv;
  vOpacity = aOpacity;
  vSeed = aSeed;
  vDistortion = aDistortion;
  vPalette = aPalette;
  gl_Position = projectionMatrix * viewCenter;
}
`;

export const nebulaFragmentShader = /* glsl */`
uniform float uTime;
uniform bool uHasDepth;
uniform sampler2D uSceneDepth;
uniform vec2 uDepthResolution;
uniform float uCameraNear;
uniform float uCameraFar;

in vec2 vUv;
in float vOpacity;
in float vSeed;
in float vDistortion;
in vec3 vPalette;

out vec4 outColor;

float hash21(vec2 point) {
  point = fract(point * vec2(123.34, 456.21));
  point += dot(point, point + 45.32);
  return fract(point.x * point.y);
}

float noise21(vec2 point) {
  vec2 cell = floor(point);
  vec2 local = fract(point);
  local = local * local * (3.0 - 2.0 * local);
  return mix(
    mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), local.x),
    mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0)), local.x),
    local.y
  );
}

float fbm5(vec2 point) {
  float value = 0.0;
  float amplitude = 0.54;
  mat2 turn = mat2(0.82, -0.57, 0.57, 0.82);
  for (int octave = 0; octave < 5; octave += 1) {
    value += noise21(point) * amplitude;
    point = turn * point * 2.03 + 17.13;
    amplitude *= 0.48;
  }
  return value;
}

float ridged5(vec2 point) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int octave = 0; octave < 5; octave += 1) {
    float ridge = 1.0 - abs(noise21(point) * 2.0 - 1.0);
    value += ridge * ridge * amplitude;
    point = point * 2.17 + vec2(9.7, -13.1);
    amplitude *= 0.46;
  }
  return value;
}

float viewDistanceFromDepth(float depth) {
  float viewZ = (uCameraNear * uCameraFar) /
    ((uCameraFar - uCameraNear) * depth - uCameraFar);
  return -viewZ;
}

void main() {
  vec2 centered = vUv * 2.0 - 1.0;
  float edge = smoothstep(1.0, 0.24, dot(centered, centered));
  vec2 flow = centered * mix(1.7, 3.2, vDistortion);
  flow += vec2(vSeed * 23.1, vSeed * -17.7);
  flow.x += sin(flow.y * 1.8 + uTime * 0.009 + vSeed * 9.0) * vDistortion;

  float body = fbm5(flow);
  float filaments = ridged5(flow * 1.73 + vec2(31.0, -19.0));
  float darkRift = fbm5(flow * 0.78 + vec2(-41.0, 27.0));
  float density = body * 0.72 + filaments * 0.38 - darkRift * 0.54 - 0.34;
  density = clamp(density * edge, 0.0, 0.82);
  if (density < 0.035) discard;

  float depthFade = 1.0;
  if (uHasDepth) {
    vec2 depthUv = gl_FragCoord.xy / max(uDepthResolution, vec2(1.0));
    float sceneDepth = texture(uSceneDepth, depthUv).r;
    float sceneDistance = viewDistanceFromDepth(sceneDepth);
    float nebulaDistance = viewDistanceFromDepth(gl_FragCoord.z);
    depthFade = smoothstep(0.0, 110.0, sceneDistance - nebulaDistance);
  }

  float alpha = min(0.16, density * vOpacity * depthFade);
  if (alpha < 0.002) discard;
  vec3 color = vPalette * mix(0.42, 1.0, filaments);
  outColor = vec4(color * alpha, alpha);
}
`;
